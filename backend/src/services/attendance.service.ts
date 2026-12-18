import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { assertCourseAccess, courseScope } from '../utils/access';
import { emptyTally, tally, tallyBy } from '../utils/attendance';
import { audit, type Actor } from '../utils/audit';
import { badRequest } from '../utils/errors';
import { dateColumnRange, isoDay, today } from '../utils/dates';
import type * as v from '../validators';

/** The class list for one course and date, with any marks already saved. */
export const getSheet = async (user: AuthUser, q: z.output<typeof v.sheetQuery>) => {
  const course = await assertCourseAccess(user, q.courseId);
  const [students, marks] = await Promise.all([
    prisma.student.findMany({
      where: {
        OR: [
          { enrollments: { some: { courseId: q.courseId, status: 'ENROLLED' } } },
          { attendance: { some: { courseId: q.courseId, date: q.date } } },
        ],
      },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { studentNo: 'asc' },
    }),
    prisma.attendance.findMany({ where: { courseId: q.courseId, date: q.date } }),
  ]);
  const byStudent = new Map(marks.map((m) => [m.studentId, m]));
  return {
    course: { id: course.id, code: course.code, name: course.name },
    date: q.date,
    saved: marks.length > 0,
    students: students.map((s) => ({
      studentId: s.id,
      studentNo: s.studentNo,
      fullName: s.user.fullName,
      email: s.user.email,
      status: byStudent.get(s.id)?.status ?? null,
      remarks: byStudent.get(s.id)?.remarks ?? null,
    })),
  };
};

/**
 * Saves a class list. The unique key on (course, student, date) makes a duplicate
 * entry impossible: saving the same date again updates the existing marks.
 */
export const saveSheet = async (user: AuthUser, actor: Actor, input: z.output<typeof v.sheetBody>) => {
  const course = await assertCourseAccess(user, input.courseId);
  if (input.date > today()) {
    throw badRequest('Attendance cannot be marked for a future date', { date: 'Choose today or an earlier date' });
  }
  const ids = input.entries.map((e) => e.studentId);
  const allowed = await prisma.student.count({
    where: {
      id: { in: ids },
      OR: [
        { enrollments: { some: { courseId: input.courseId, status: 'ENROLLED' } } },
        { attendance: { some: { courseId: input.courseId, date: input.date } } },
      ],
    },
  });
  if (allowed !== ids.length) throw badRequest('Some of these students are not enrolled in this course');

  await prisma.$transaction(
    async (tx) => {
      for (const { studentId, status, remarks = null } of input.entries) {
        const key = { courseId: input.courseId, studentId, date: input.date };
        await tx.attendance.upsert({
          where: { courseId_studentId_date: key },
          create: { ...key, status, remarks, markedById: user.id },
          update: { status, remarks, markedById: user.id },
        });
      }
      await audit(
        actor,
        'MARK',
        'Attendance',
        input.courseId,
        `Marked ${course.code} attendance for ${isoDay(input.date)} (${ids.length} students)`,
        tx,
      );
    },
    { timeout: 30_000 },
  );
  return getSheet(user, { courseId: input.courseId, date: input.date });
};

const filters = (user: AuthUser, q: z.output<typeof v.attendanceQuery>): Prisma.AttendanceWhereInput => ({
  date: dateColumnRange(q.from, q.to),
  courseId: q.courseId,
  course: { AND: [courseScope(user), q.departmentId ? { departmentId: q.departmentId } : {}] },
  ...(user.role === 'STUDENT' && { studentId: user.studentId ?? -1 }),
});

/** One row per class held, newest first. */
export const history = async (user: AuthUser, q: z.output<typeof v.attendanceQuery>) => {
  const groups = await prisma.attendance.groupBy({
    by: ['courseId', 'date', 'status'],
    where: filters(user, q),
    _count: { _all: true },
  });
  const courses = await prisma.course.findMany({
    where: { id: { in: [...new Set(groups.map((g) => g.courseId))] } },
    select: { id: true, code: true, name: true },
  });
  const byId = new Map(courses.map((c) => [c.id, c]));
  const sessions = [...tallyBy(groups, (g) => `${isoDay(g.date)}|${g.courseId}`)]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, counts]) => {
      const [date, courseId] = key.split('|');
      return { date, course: byId.get(Number(courseId))!, ...counts };
    });
  const start = (q.page - 1) * q.pageSize;
  return {
    data: sessions.slice(start, start + q.pageSize),
    meta: {
      page: q.page,
      pageSize: q.pageSize,
      total: sessions.length,
      totalPages: Math.max(1, Math.ceil(sessions.length / q.pageSize)),
    },
  };
};

/** Overall figures with a per-course breakdown and a daily trend. */
export const overview = async (user: AuthUser, q: z.output<typeof v.attendanceQuery>) => {
  const where = filters(user, q);
  const [byCourse, byDate, courses] = await Promise.all([
    prisma.attendance.groupBy({ by: ['courseId', 'status'], where, _count: { _all: true } }),
    prisma.attendance.groupBy({ by: ['date', 'status'], where, _count: { _all: true } }),
    prisma.course.findMany({
      where: {
        id: q.courseId,
        AND: [courseScope(user), q.departmentId ? { departmentId: q.departmentId } : {}],
      },
      select: { id: true, code: true, name: true, department: { select: { code: true, name: true } } },
      orderBy: { code: 'asc' },
    }),
  ]);
  const perCourse = tallyBy(byCourse, (g) => g.courseId);
  return {
    summary: tally(byCourse),
    courses: courses.map((c) => ({ ...c, ...(perCourse.get(c.id) ?? emptyTally()) })),
    trend: [...tallyBy(byDate, (g) => isoDay(g.date))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({ date, ...counts })),
  };
};

/** A student's own class-by-class record. */
export const myRecords = async (user: AuthUser, q: z.output<typeof v.attendanceQuery>) => {
  const where = filters(user, q);
  const [rows, total] = await prisma.$transaction([
    prisma.attendance.findMany({
      where,
      select: {
        id: true,
        date: true,
        status: true,
        remarks: true,
        course: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.attendance.count({ where }),
  ]);
  return {
    data: rows,
    meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
  };
};
