import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { assertCourseAccess, courseScope } from '../utils/access';
import { audit, type Actor } from '../utils/audit';
import { badRequest, conflict, notFound } from '../utils/errors';
import { gpa, gradeFor, percentage, type CourseMarks } from '../utils/grades';
import { skipTake, toPage } from '../utils/http';
import type * as v from '../validators';
import { notifyCourse } from './notification.service';

const courseSelect = { select: { id: true, code: true, name: true, creditHours: true } } as const;

type ResultRow = Prisma.ExaminationResultGetPayload<{
  include: { examination: { include: { course: typeof courseSelect } } };
}>;

/** Turns published marks into exam grades, course grades and a GPA. */
export const summariseResults = (rows: ResultRow[]) => {
  const courses = new Map<number, CourseMarks & { code: string; name: string }>();
  for (const { examination: exam, marksObtained } of rows) {
    const entry = courses.get(exam.courseId) ?? {
      courseId: exam.courseId,
      code: exam.course.code,
      name: exam.course.name,
      creditHours: exam.course.creditHours,
      obtained: 0,
      maximum: 0,
    };
    entry.obtained += Number(marksObtained);
    entry.maximum += exam.maxMarks;
    courses.set(exam.courseId, entry);
  }
  const list = [...courses.values()];
  return {
    gpa: gpa(list),
    courses: list
      .map((c) => {
        const percent = percentage(c.obtained, c.maximum);
        return { ...c, percentage: percent, ...gradeFor(percent) };
      })
      .sort((a, b) => a.code.localeCompare(b.code)),
    exams: rows.map(({ examination: exam, marksObtained, remarks, id }) => {
      const percent = percentage(Number(marksObtained), exam.maxMarks);
      return {
        id,
        examinationId: exam.id,
        title: exam.title,
        type: exam.type,
        examDate: exam.examDate,
        maxMarks: exam.maxMarks,
        course: { id: exam.course.id, code: exam.course.code, name: exam.course.name },
        marksObtained,
        remarks,
        percentage: percent,
        ...gradeFor(percent),
      };
    }),
  };
};

const examScope = (user: AuthUser): Prisma.ExaminationWhereInput => ({ course: courseScope(user) });

export const listExams = async (user: AuthUser, q: z.output<typeof v.examQuery>) => {
  const where: Prisma.ExaminationWhereInput = {
    AND: [
      examScope(user),
      q.search
        ? {
            OR: [
              { title: { contains: q.search } },
              { course: { code: { contains: q.search } } },
              { course: { name: { contains: q.search } } },
            ],
          }
        : {},
    ],
    courseId: q.courseId,
    type: q.type,
    ...(q.when && { examDate: q.when === 'upcoming' ? { gte: new Date() } : { lt: new Date() } }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.examination.findMany({
      where,
      include: { course: courseSelect, _count: { select: { results: true } } },
      orderBy: { examDate: q.when === 'upcoming' ? 'asc' : 'desc' },
      ...skipTake(q),
    }),
    prisma.examination.count({ where }),
  ]);
  return toPage(
    rows.map(({ _count, ...exam }) => ({ ...exam, resultsEntered: user.role === 'STUDENT' ? undefined : _count.results })),
    total,
    q,
  );
};

/** One exam with its mark sheet, for staff only. */
export const getExam = async (user: AuthUser, id: number) => {
  const exam = await prisma.examination.findFirst({
    where: { AND: [{ id }, examScope(user)] },
    include: { course: courseSelect, results: true },
  });
  if (!exam) throw notFound('Examination');
  const students = await prisma.student.findMany({
    where: {
      OR: [
        { enrollments: { some: { courseId: exam.courseId, status: 'ENROLLED' } } },
        { results: { some: { examinationId: id } } },
      ],
    },
    include: { user: { select: { fullName: true } } },
    orderBy: { studentNo: 'asc' },
  });
  const byStudent = new Map(exam.results.map((r) => [r.studentId, r]));
  const sheet = students.map((s) => {
    const result = byStudent.get(s.id);
    const percent = result ? percentage(Number(result.marksObtained), exam.maxMarks) : null;
    return {
      studentId: s.id,
      studentNo: s.studentNo,
      fullName: s.user.fullName,
      marksObtained: result?.marksObtained ?? null,
      remarks: result?.remarks ?? null,
      percentage: percent,
      grade: percent === null ? null : gradeFor(percent).grade,
      passed: percent === null ? null : gradeFor(percent).passed,
    };
  });
  const percents = sheet.flatMap((s) => (s.percentage === null ? [] : [s.percentage]));
  const grades = new Map<string, number>();
  for (const s of sheet) if (s.grade) grades.set(s.grade, (grades.get(s.grade) ?? 0) + 1);
  const { results: _results, ...details } = exam;
  return {
    ...details,
    sheet,
    stats: {
      students: sheet.length,
      marked: percents.length,
      average: percents.length ? Math.round((percents.reduce((a, b) => a + b, 0) / percents.length) * 10) / 10 : null,
      highest: percents.length ? Math.max(...percents) : null,
      lowest: percents.length ? Math.min(...percents) : null,
      passRate: percents.length ? percentage(sheet.filter((s) => s.passed).length, percents.length) : null,
      grades: ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F'].map((grade) => ({
        grade,
        count: grades.get(grade) ?? 0,
      })),
    },
  };
};

export const createExam = async (user: AuthUser, actor: Actor, input: z.output<typeof v.examBody>) => {
  const course = await assertCourseAccess(user, input.courseId);
  const exam = await prisma.$transaction(async (tx) => {
    const created = await tx.examination.create({ data: { ...input, createdById: user.id } });
    await notifyCourse(tx, course.id, {
      type: 'EXAMINATION',
      title: `${course.code}: ${input.title} scheduled`,
      message: `${input.title} for ${course.name} has been scheduled${input.room ? ` in ${input.room}` : ''}. See your examinations for the date and time.`,
      link: '/exams',
    });
    await audit(actor, 'CREATE', 'Examination', created.id, `Scheduled ${input.title} for ${course.code}`, tx);
    return created;
  });
  return getExam(user, exam.id);
};

const findManaged = async (user: AuthUser, id: number) => {
  const exam = await prisma.examination.findFirst({
    where: { AND: [{ id }, examScope(user)] },
    include: { course: true, _count: { select: { results: true } } },
  });
  if (!exam) throw notFound('Examination');
  return exam;
};

export const updateExam = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  input: z.output<typeof v.examUpdate>,
) => {
  const exam = await findManaged(user, id);
  if (input.maxMarks !== undefined && input.maxMarks !== exam.maxMarks) {
    if (exam.isPublished) throw conflict('Withdraw the published results before changing the maximum marks');
    const above = await prisma.examinationResult.count({
      where: { examinationId: id, marksObtained: { gt: input.maxMarks } },
    });
    if (above) {
      throw badRequest('Some marks are above that maximum', { maxMarks: `${above} student(s) scored more than this` });
    }
  }
  await prisma.examination.update({ where: { id }, data: input });
  await audit(actor, 'UPDATE', 'Examination', id, `Updated ${exam.title} for ${exam.course.code}`);
  return getExam(user, id);
};

export const deleteExam = async (user: AuthUser, actor: Actor, id: number) => {
  const exam = await findManaged(user, id);
  if (exam._count.results) throw conflict('Marks have been entered for this examination, so it cannot be deleted');
  await prisma.examination.delete({ where: { id } });
  await audit(actor, 'DELETE', 'Examination', id, `Deleted ${exam.title} for ${exam.course.code}`);
};

export const saveResults = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  { results }: z.output<typeof v.resultsBody>,
) => {
  const exam = await findManaged(user, id);
  if (exam.isPublished) throw conflict('These results are published. Withdraw them before changing marks');
  if (exam.examDate > new Date()) throw conflict('Marks can be entered once the examination has taken place');

  const fields: Record<string, string> = {};
  for (const r of results) {
    if (r.marksObtained !== null && r.marksObtained > exam.maxMarks) {
      fields[`student-${r.studentId}`] = `At most ${exam.maxMarks}`;
    }
  }
  if (Object.keys(fields).length) throw badRequest(`Marks can be at most ${exam.maxMarks}`, fields);

  const ids = results.map((r) => r.studentId);
  const allowed = await prisma.student.count({
    where: {
      id: { in: ids },
      OR: [
        { enrollments: { some: { courseId: exam.courseId, status: 'ENROLLED' } } },
        { results: { some: { examinationId: id } } },
      ],
    },
  });
  if (allowed !== ids.length) throw badRequest('Some of these students are not enrolled in this course');

  await prisma.$transaction(
    async (tx) => {
      const cleared = results.filter((r) => r.marksObtained === null).map((r) => r.studentId);
      if (cleared.length) {
        await tx.examinationResult.deleteMany({ where: { examinationId: id, studentId: { in: cleared } } });
      }
      for (const { studentId, marksObtained, remarks = null } of results) {
        if (marksObtained === null) continue;
        await tx.examinationResult.upsert({
          where: { examinationId_studentId: { examinationId: id, studentId } },
          create: { examinationId: id, studentId, marksObtained, remarks },
          update: { marksObtained, remarks },
        });
      }
      await audit(actor, 'MARK', 'Examination', id, `Entered marks for ${exam.title} (${exam.course.code})`, tx);
    },
    { timeout: 30_000 },
  );
  return getExam(user, id);
};

export const setPublished = async (user: AuthUser, actor: Actor, id: number, publish: boolean) => {
  const exam = await findManaged(user, id);
  if (publish && !exam._count.results) throw conflict('Enter marks before publishing the results');
  if (publish !== exam.isPublished) {
    await prisma.$transaction(async (tx) => {
      await tx.examination.update({
        where: { id },
        data: { isPublished: publish, publishedAt: publish ? new Date() : null },
      });
      if (publish) {
        await notifyCourse(tx, exam.courseId, {
          type: 'EXAMINATION',
          title: `${exam.course.code}: results published`,
          message: `Results for ${exam.title} are now available.`,
          link: '/results',
        });
      }
      await audit(
        actor,
        publish ? 'PUBLISH' : 'WITHDRAW',
        'Examination',
        id,
        `${publish ? 'Published' : 'Withdrew'} results of ${exam.title} (${exam.course.code})`,
        tx,
      );
    });
  }
  return getExam(user, id);
};

export const myResults = async (user: AuthUser) =>
  summariseResults(
    await prisma.examinationResult.findMany({
      where: { studentId: user.studentId ?? -1, examination: { isPublished: true } },
      include: { examination: { include: { course: courseSelect } } },
      orderBy: { examination: { examDate: 'desc' } },
    }),
  );

/** Published performance per course, with the strongest students. */
export const performance = async (user: AuthUser, courseId?: number) => {
  const rows = await prisma.examinationResult.findMany({
    where: { examination: { isPublished: true, courseId, course: courseScope(user) } },
    include: {
      examination: { include: { course: courseSelect } },
      student: { select: { id: true, studentNo: true, user: { select: { fullName: true } } } },
    },
  });
  const students = new Map<number, typeof rows>();
  const courses = new Map<number, { code: string; name: string; percents: number[] }>();
  for (const row of rows) {
    students.set(row.studentId, [...(students.get(row.studentId) ?? []), row]);
    const { course, maxMarks } = row.examination;
    const entry = courses.get(course.id) ?? { code: course.code, name: course.name, percents: [] };
    entry.percents.push(percentage(Number(row.marksObtained), maxMarks));
    courses.set(course.id, entry);
  }
  return {
    courses: [...courses]
      .map(([id, c]) => ({
        id,
        code: c.code,
        name: c.name,
        results: c.percents.length,
        average: Math.round((c.percents.reduce((a, b) => a + b, 0) / c.percents.length) * 10) / 10,
        passRate: percentage(c.percents.filter((p) => gradeFor(p).passed).length, c.percents.length),
      }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    students: [...students.values()]
      .map((own) => {
        const summary = summariseResults(own);
        const obtained = summary.courses.reduce((total, c) => total + c.obtained, 0);
        const maximum = summary.courses.reduce((total, c) => total + c.maximum, 0);
        return {
          id: own[0].student.id,
          studentNo: own[0].student.studentNo,
          fullName: own[0].student.user.fullName,
          gpa: summary.gpa,
          percentage: percentage(obtained, maximum),
        };
      })
      .sort((a, b) => b.percentage - a.percentage),
  };
};
