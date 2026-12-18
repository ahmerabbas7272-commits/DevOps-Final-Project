import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { assertCourseAccess, courseScope } from '../utils/access';
import { emptyTally, tallyBy } from '../utils/attendance';
import { audit, type Actor } from '../utils/audit';
import { badRequest, conflict, notFound } from '../utils/errors';
import { skipTake, toPage } from '../utils/http';
import type * as v from '../validators';
import { assertNoClasses } from './teacher.service';

const include = {
  department: { select: { id: true, code: true, name: true } },
  teachers: {
    include: {
      teacher: { select: { id: true, employeeNo: true, user: { select: { fullName: true, email: true } } } },
    },
  },
  _count: { select: { enrollments: { where: { status: 'ENROLLED' } } } },
} satisfies Prisma.CourseInclude;

const present = ({ teachers, _count, ...course }: Prisma.CourseGetPayload<{ include: typeof include }>) => ({
  ...course,
  students: _count.enrollments,
  teachers: teachers.map(({ teacher: { user, ...t } }) => ({ ...t, ...user })),
});

export const listCourses = async (user: AuthUser, q: z.output<typeof v.courseQuery>) => {
  const where: Prisma.CourseWhereInput = {
    AND: [
      courseScope(user),
      q.search ? { OR: [{ code: { contains: q.search } }, { name: { contains: q.search } }] } : {},
      q.teacherId ? { teachers: { some: { teacherId: q.teacherId } } } : {},
    ],
    departmentId: q.departmentId,
    semester: q.semester,
  };
  const [rows, total] = await prisma.$transaction([
    prisma.course.findMany({ where, include, orderBy: { code: 'asc' }, ...skipTake(q) }),
    prisma.course.count({ where }),
  ]);
  return toPage(rows.map(present), total, q);
};

export const getCourse = async (user: AuthUser, id: number) => {
  await assertCourseAccess(user, id);
  const [course, timetables] = await Promise.all([
    prisma.course.findUniqueOrThrow({ where: { id }, include }),
    prisma.timetable.findMany({
      where: { courseId: id },
      include: { teacher: { select: { user: { select: { fullName: true } } } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    }),
  ]);
  const base = {
    ...present(course),
    timetables: timetables.map(({ teacher, ...slot }) => ({ ...slot, teacherName: teacher.user.fullName })),
  };
  // Students see the course itself, not their classmates' records.
  if (user.role === 'STUDENT') return { ...base, enrollments: null };

  const [enrollments, attendance] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { courseId: id, status: { not: 'DROPPED' } },
      include: {
        student: {
          include: {
            user: { select: { fullName: true, email: true, status: true } },
            program: { select: { code: true } },
          },
        },
      },
      orderBy: { student: { studentNo: 'asc' } },
    }),
    prisma.attendance.groupBy({ by: ['studentId', 'status'], where: { courseId: id }, _count: { _all: true } }),
  ]);
  const byStudent = tallyBy(attendance, (g) => g.studentId);
  return {
    ...base,
    enrollments: enrollments.map(({ student: { user: account, ...s }, enrolledAt }) => ({
      id: s.id,
      studentNo: s.studentNo,
      semester: s.semester,
      program: s.program.code,
      enrolledAt,
      ...account,
      attendance: byStudent.get(s.id) ?? emptyTally(),
    })),
  };
};

export const createCourse = async (
  user: AuthUser,
  actor: Actor,
  { teacherIds = [], ...input }: z.output<typeof v.courseBody>,
) => {
  const course = await prisma.$transaction(async (tx) => {
    const created = await tx.course.create({
      data: { ...input, teachers: { create: [...new Set(teacherIds)].map((teacherId) => ({ teacherId })) } },
    });
    await audit(actor, 'CREATE', 'Course', created.id, `Created ${created.code} ${created.name}`, tx);
    return created;
  });
  return getCourse(user, course.id);
};

export const updateCourse = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  { teacherIds, ...input }: z.output<typeof v.courseUpdate>,
) => {
  await prisma.$transaction(async (tx) => {
    const course = await tx.course.update({ where: { id }, data: input });
    if (teacherIds) {
      await assertNoClasses(tx, { courseId: id, teacherId: { notIn: teacherIds } });
      await tx.teacherCourseAssignment.deleteMany({ where: { courseId: id, teacherId: { notIn: teacherIds } } });
      await tx.teacherCourseAssignment.createMany({
        data: teacherIds.map((teacherId) => ({ teacherId, courseId: id })),
        skipDuplicates: true,
      });
    }
    await audit(actor, 'UPDATE', 'Course', id, `Updated ${course.code} ${course.name}`, tx);
  });
  return getCourse(user, id);
};

export const deleteCourse = async (actor: Actor, id: number) => {
  const course = await prisma.course.findUnique({
    where: { id },
    include: { _count: { select: { enrollments: true, attendance: true, examinations: true, assignments: true } } },
  });
  if (!course) throw notFound('Course');
  if (Object.values(course._count).some(Boolean)) {
    throw conflict(`${course.code} has enrolments or academic records, so it cannot be deleted`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.course.delete({ where: { id } });
    await audit(actor, 'DELETE', 'Course', id, `Deleted ${course.code} ${course.name}`, tx);
  });
};

export const enrollStudents = async (actor: Actor, courseId: number, studentIds: number[]) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw notFound('Course');
  const unique = [...new Set(studentIds)];
  const active = await prisma.student.count({ where: { id: { in: unique }, user: { status: 'ACTIVE' } } });
  if (active !== unique.length) throw badRequest('Only active students can be enrolled');
  await prisma.$transaction(async (tx) => {
    // Re-enrolling a student who dropped the course restores the earlier row.
    await tx.courseEnrollment.updateMany({
      where: { courseId, studentId: { in: unique }, status: { not: 'ENROLLED' } },
      data: { status: 'ENROLLED', enrolledAt: new Date() },
    });
    await tx.courseEnrollment.createMany({
      data: unique.map((studentId) => ({ studentId, courseId })),
      skipDuplicates: true,
    });
    await audit(actor, 'ENROLL', 'Course', courseId, `Enrolled ${unique.length} student(s) in ${course.code}`, tx);
  });
  return { enrolled: unique.length };
};

export const dropStudent = async (actor: Actor, courseId: number, studentId: number) => {
  const enrollment = await prisma.courseEnrollment.findUnique({
    where: { studentId_courseId: { studentId, courseId } },
    include: { course: true, student: { include: { user: true } } },
  });
  if (!enrollment || enrollment.status === 'DROPPED') throw notFound('Enrolment');
  await prisma.courseEnrollment.update({ where: { id: enrollment.id }, data: { status: 'DROPPED' } });
  await audit(
    actor,
    'DROP',
    'Course',
    courseId,
    `Removed ${enrollment.student.user.fullName} from ${enrollment.course.code}`,
  );
};

/** Everything the forms and filters need to fill their dropdowns, limited to what the user may see. */
export const lookups = async (user: AuthUser) => {
  const courses = await prisma.course.findMany({
    where: courseScope(user),
    select: {
      id: true,
      code: true,
      name: true,
      semester: true,
      departmentId: true,
      teachers: { select: { teacherId: true } },
    },
    orderBy: { code: 'asc' },
  });
  if (user.role !== 'ADMIN') return { courses, departments: [], programs: [], teachers: [] };
  const [departments, programs, teachers] = await Promise.all([
    prisma.department.findMany({ select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.program.findMany({
      select: { id: true, code: true, name: true, departmentId: true, totalSemesters: true },
      orderBy: { name: 'asc' },
    }),
    prisma.teacher.findMany({
      where: { user: { status: 'ACTIVE' } },
      select: { id: true, employeeNo: true, departmentId: true, user: { select: { fullName: true } } },
      orderBy: { user: { fullName: 'asc' } },
    }),
  ]);
  return {
    courses,
    departments,
    programs,
    teachers: teachers.map(({ user: account, ...t }) => ({ ...t, fullName: account.fullName })),
  };
};
