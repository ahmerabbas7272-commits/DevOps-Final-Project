import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { courseScope, studentScope } from '../utils/access';
import { emptyTally, tally, tallyBy } from '../utils/attendance';
import { audit, type Actor } from '../utils/audit';
import { badRequest, conflict, notFound } from '../utils/errors';
import { skipTake, toPage } from '../utils/http';
import { hashPassword, temporaryPassword } from '../utils/passwords';
import { nextNumber } from '../utils/sequence';
import type * as v from '../validators';
import { summariseResults } from './exam.service';
import { feeTotals, presentFee } from './fee.service';

const include = {
  user: { select: { fullName: true, email: true, phone: true, address: true, status: true, lastLoginAt: true } },
  program: { include: { department: { select: { id: true, code: true, name: true } } } },
} satisfies Prisma.StudentInclude;

/** Flattens the normalised rows into the single student record the client works with. */
const present = ({ user, program, ...student }: Prisma.StudentGetPayload<{ include: typeof include }>) => ({
  id: student.id,
  studentNo: student.studentNo,
  semester: student.semester,
  enrollmentDate: student.enrollmentDate,
  createdAt: student.createdAt,
  ...user,
  program: { id: program.id, code: program.code, name: program.name, totalSemesters: program.totalSemesters },
  department: program.department,
});

const ORDER: Record<string, Prisma.StudentOrderByWithRelationInput[]> = {
  newest: [{ enrollmentDate: 'desc' }, { id: 'desc' }],
  name: [{ user: { fullName: 'asc' } }, { id: 'asc' }],
  studentNo: [{ studentNo: 'asc' }],
};

export const listStudents = async (user: AuthUser, q: z.output<typeof v.studentQuery>) => {
  const where: Prisma.StudentWhereInput = {
    AND: [
      studentScope(user),
      q.search
        ? {
            OR: [
              { studentNo: { contains: q.search } },
              { user: { fullName: { contains: q.search } } },
              { user: { email: { contains: q.search } } },
            ],
          }
        : {},
      q.status ? { user: { status: q.status } } : {},
      q.courseId ? { enrollments: { some: { courseId: q.courseId, status: 'ENROLLED' } } } : {},
      q.notInCourseId ? { enrollments: { none: { courseId: q.notInCourseId, status: 'ENROLLED' } } } : {},
    ],
    programId: q.programId,
    semester: q.semester,
    ...(q.departmentId && { program: { departmentId: q.departmentId } }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.student.findMany({ where, include, orderBy: ORDER[q.sort], ...skipTake(q) }),
    prisma.student.count({ where }),
  ]);
  return toPage(rows.map(present), total, q);
};

export const getStudent = async (user: AuthUser, id: number) => {
  const student = await prisma.student.findFirst({ where: { AND: [{ id }, studentScope(user)] }, include });
  if (!student) throw notFound('Student');
  const courseWhere = user.role === 'TEACHER' ? courseScope(user) : {};

  const [enrollments, attendance, results, fees] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { studentId: id, status: { not: 'DROPPED' }, course: courseWhere },
      include: { course: { select: { id: true, code: true, name: true, creditHours: true, semester: true } } },
      orderBy: { course: { code: 'asc' } },
    }),
    prisma.attendance.groupBy({
      by: ['courseId', 'status'],
      where: { studentId: id, course: courseWhere },
      _count: { _all: true },
    }),
    prisma.examinationResult.findMany({
      where: { studentId: id, examination: { isPublished: true, course: courseWhere } },
      include: {
        examination: { include: { course: { select: { id: true, code: true, name: true, creditHours: true } } } },
      },
      orderBy: { examination: { examDate: 'desc' } },
    }),
    // Teachers have no access to financial records.
    user.role === 'TEACHER'
      ? null
      : prisma.feeRecord.findMany({
          where: { studentId: id },
          include: { payments: true },
          orderBy: { dueDate: 'desc' },
        }),
  ]);
  const byCourse = tallyBy(attendance, (g) => g.courseId);

  return {
    ...present(student),
    attendance: tally(attendance),
    courses: enrollments.map((e) => ({
      ...e.course,
      status: e.status,
      enrolledAt: e.enrolledAt,
      attendance: byCourse.get(e.courseId) ?? emptyTally(),
    })),
    results: summariseResults(results),
    fees: fees && { ...feeTotals(fees), records: fees.map(presentFee) },
  };
};

const checkSemester = async (programId: number, semester: number) => {
  const program = await prisma.program.findUnique({ where: { id: programId } });
  if (!program) throw badRequest('That program does not exist', { programId: 'Choose a program' });
  if (semester > program.totalSemesters) {
    throw badRequest('That semester is outside the program', {
      semester: `${program.name} has ${program.totalSemesters} semesters`,
    });
  }
};

export const createStudent = async (user: AuthUser, actor: Actor, input: z.output<typeof v.studentBody>) => {
  await checkSemester(input.programId, input.semester);
  const generated = input.password ? null : temporaryPassword();
  const passwordHash = await hashPassword(input.password ?? generated!);
  const id = await prisma.$transaction(async (tx) => {
    const studentNo = await nextNumber(tx, 'STU');
    const created = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        role: 'STUDENT',
        fullName: input.fullName,
        phone: input.phone,
        address: input.address,
        status: input.status,
        student: {
          create: {
            studentNo,
            programId: input.programId,
            semester: input.semester,
            enrollmentDate: input.enrollmentDate,
          },
        },
      },
      include: { student: true },
    });
    await audit(actor, 'CREATE', 'Student', created.student!.id, `Registered ${input.fullName} (${studentNo})`, tx);
    return created.student!.id;
  });
  return { ...(await getStudent(user, id)), temporaryPassword: generated };
};

export const updateStudent = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  input: z.output<typeof v.studentUpdate>,
) => {
  const current = await prisma.student.findUnique({ where: { id }, include });
  if (!current) throw notFound('Student');
  await checkSemester(input.programId ?? current.programId, input.semester ?? current.semester);
  const { programId, semester, enrollmentDate, ...account } = input;
  const who = `${current.user.fullName} (${current.studentNo})`;
  const newStatus = input.status !== current.user.status ? input.status : undefined;
  await prisma.$transaction(async (tx) => {
    await tx.student.update({ where: { id }, data: { programId, semester, enrollmentDate } });
    await tx.user.update({ where: { id: current.userId }, data: account });
    await audit(
      actor,
      newStatus ? 'STATUS_CHANGE' : 'UPDATE',
      'Student',
      id,
      newStatus ? `Set ${who} to ${newStatus.toLowerCase()}` : `Updated ${who}`,
      tx,
    );
  });
  return getStudent(user, id);
};

/** Permanent deletion is limited to students without academic or payment history. */
export const deleteStudent = async (actor: Actor, id: number) => {
  const student = await prisma.student.findUnique({
    where: { id },
    include: { user: true, _count: { select: { attendance: true, results: true, submissions: true } } },
  });
  if (!student) throw notFound('Student');
  const payments = await prisma.feePayment.count({ where: { feeRecord: { studentId: id } } });
  const { attendance, results, submissions } = student._count;
  if (attendance || results || submissions || payments) {
    throw conflict(
      'This student has academic or payment records. Deactivate the account instead so the history is kept',
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id: student.userId } });
    await audit(actor, 'DELETE', 'Student', id, `Deleted ${student.user.fullName} (${student.studentNo})`, tx);
  });
};

/** Issues a temporary password for a student or teacher and signs them out everywhere. */
export const issueTemporaryPassword = async (actor: Actor, userId: number, entity: string, entityId: number) => {
  const password = temporaryPassword();
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(password),
      tokenVersion: { increment: 1 },
      resetTokenHash: null,
      resetTokenExpires: null,
    },
  });
  await audit(actor, 'PASSWORD_RESET', entity, entityId, `Set a temporary password for ${user.fullName}`);
  return { temporaryPassword: password };
};

export const resetStudentPassword = async (actor: Actor, id: number) => {
  const student = await prisma.student.findUnique({ where: { id } });
  if (!student) throw notFound('Student');
  return issueTemporaryPassword(actor, student.userId, 'Student', id);
};
