import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma, type Tx } from '../config/prisma';
import { audit, type Actor } from '../utils/audit';
import { conflict, notFound } from '../utils/errors';
import { skipTake, toPage } from '../utils/http';
import { hashPassword, temporaryPassword } from '../utils/passwords';
import { nextNumber } from '../utils/sequence';
import type * as v from '../validators';
import { issueTemporaryPassword } from './student.service';

const include = {
  user: { select: { fullName: true, email: true, phone: true, address: true, status: true, lastLoginAt: true } },
  department: { select: { id: true, code: true, name: true } },
  courses: {
    include: {
      course: {
        select: {
          id: true,
          code: true,
          name: true,
          creditHours: true,
          semester: true,
          _count: { select: { enrollments: { where: { status: 'ENROLLED' } } } },
        },
      },
    },
    orderBy: { course: { code: 'asc' } },
  },
} satisfies Prisma.TeacherInclude;

const present = ({
  user,
  courses,
  userId: _userId,
  ...teacher
}: Prisma.TeacherGetPayload<{ include: typeof include }>) => ({
  ...teacher,
  ...user,
  courses: courses.map(({ course: { _count, ...course } }) => ({ ...course, students: _count.enrollments })),
});

export const listTeachers = async (q: z.output<typeof v.teacherQuery>) => {
  const where: Prisma.TeacherWhereInput = {
    departmentId: q.departmentId,
    AND: [
      q.status ? { user: { status: q.status } } : {},
      q.search
        ? {
            OR: [
              { employeeNo: { contains: q.search } },
              { user: { fullName: { contains: q.search } } },
              { user: { email: { contains: q.search } } },
            ],
          }
        : {},
    ],
  };
  const [rows, total] = await prisma.$transaction([
    prisma.teacher.findMany({ where, include, orderBy: { employeeNo: 'asc' }, ...skipTake(q) }),
    prisma.teacher.count({ where }),
  ]);
  return toPage(rows.map(present), total, q);
};

export const getTeacher = async (id: number) => {
  const [teacher, timetables] = await Promise.all([
    prisma.teacher.findUnique({ where: { id }, include }),
    prisma.timetable.findMany({
      where: { teacherId: id },
      include: { course: { select: { code: true, name: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    }),
  ]);
  if (!teacher) throw notFound('Teacher');
  return { ...present(teacher), timetables };
};

export const createTeacher = async (actor: Actor, input: z.output<typeof v.teacherBody>) => {
  const generated = input.password ? null : temporaryPassword();
  const passwordHash = await hashPassword(input.password ?? generated!);
  const id = await prisma.$transaction(async (tx) => {
    const employeeNo = await nextNumber(tx, 'EMP');
    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        role: 'TEACHER',
        fullName: input.fullName,
        phone: input.phone,
        address: input.address,
        status: input.status,
        teacher: {
          create: {
            employeeNo,
            departmentId: input.departmentId,
            designation: input.designation,
            qualification: input.qualification,
            joiningDate: input.joiningDate,
          },
        },
      },
      include: { teacher: true },
    });
    await audit(actor, 'CREATE', 'Teacher', user.teacher!.id, `Added ${input.fullName} (${employeeNo})`, tx);
    return user.teacher!.id;
  });
  return { ...(await getTeacher(id)), temporaryPassword: generated };
};

export const updateTeacher = async (actor: Actor, id: number, input: z.output<typeof v.teacherUpdate>) => {
  const { departmentId, designation, qualification, joiningDate, ...account } = input;
  await prisma.$transaction(async (tx) => {
    const { userId, employeeNo } = await tx.teacher.update({
      where: { id },
      data: { departmentId, designation, qualification, joiningDate },
    });
    const user = await tx.user.update({ where: { id: userId }, data: account });
    await audit(actor, 'UPDATE', 'Teacher', id, `Updated ${user.fullName} (${employeeNo})`, tx);
  });
  return getTeacher(id);
};

/** A teacher who still has classes on the timetable cannot lose that course. */
export const assertNoClasses = async (tx: Tx, where: Prisma.TimetableWhereInput) => {
  const slot = await tx.timetable.findFirst({
    where,
    include: {
      course: { select: { code: true } },
      teacher: { include: { user: { select: { fullName: true } } } },
    },
  });
  if (slot) {
    throw conflict(
      `${slot.teacher.user.fullName} still has ${slot.course.code} on the timetable. Reassign those classes first`,
    );
  }
};

export const setTeacherCourses = async (actor: Actor, id: number, courseIds: number[]) => {
  await prisma.$transaction(async (tx) => {
    const teacher = await tx.teacher.findUnique({ where: { id }, include: { user: true } });
    if (!teacher) throw notFound('Teacher');
    await assertNoClasses(tx, { teacherId: id, courseId: { notIn: courseIds } });
    await tx.teacherCourseAssignment.deleteMany({ where: { teacherId: id, courseId: { notIn: courseIds } } });
    await tx.teacherCourseAssignment.createMany({
      data: courseIds.map((courseId) => ({ teacherId: id, courseId })),
      skipDuplicates: true,
    });
    await audit(actor, 'ASSIGN', 'Teacher', id, `Assigned ${courseIds.length} course(s) to ${teacher.user.fullName}`, tx);
  });
  return getTeacher(id);
};

export const deleteTeacher = async (actor: Actor, id: number) => {
  const teacher = await prisma.teacher.findUnique({
    where: { id },
    include: { user: true, _count: { select: { courses: true, timetables: true } } },
  });
  if (!teacher) throw notFound('Teacher');
  if (teacher._count.courses || teacher._count.timetables) {
    throw conflict('This teacher still has courses or classes. Reassign them first, or deactivate the account');
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id: teacher.userId } });
    await audit(actor, 'DELETE', 'Teacher', id, `Deleted ${teacher.user.fullName} (${teacher.employeeNo})`, tx);
  });
};

export const resetTeacherPassword = async (actor: Actor, id: number) => {
  const teacher = await prisma.teacher.findUnique({ where: { id } });
  if (!teacher) throw notFound('Teacher');
  return issueTemporaryPassword(actor, teacher.userId, 'Teacher', id);
};
