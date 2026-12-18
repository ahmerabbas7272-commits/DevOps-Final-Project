import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma, type Tx } from '../config/prisma';
import type { AuthUser } from '../types';
import { courseScope } from '../utils/access';
import { audit, type Actor } from '../utils/audit';
import { badRequest, conflict, notFound } from '../utils/errors';
import type * as v from '../validators';

const include = {
  course: { select: { id: true, code: true, name: true, semester: true, department: { select: { id: true, code: true } } } },
  teacher: { select: { id: true, user: { select: { fullName: true } } } },
} satisfies Prisma.TimetableInclude;

const present = ({ teacher, ...slot }: Prisma.TimetableGetPayload<{ include: typeof include }>) => ({
  ...slot,
  teacher: { id: teacher.id, fullName: teacher.user.fullName },
});

/** Admins see every class; teachers see the classes they teach; students see their enrolled courses. */
export const listTimetable = async (user: AuthUser, q: Partial<z.output<typeof v.timetableQuery>>) => {
  const rows = await prisma.timetable.findMany({
    where: {
      courseId: q.courseId,
      teacherId: user.role === 'TEACHER' ? (user.teacherId ?? -1) : q.teacherId,
      course: {
        AND: [user.role === 'TEACHER' ? {} : courseScope(user)],
        departmentId: q.departmentId,
        semester: q.semester,
      },
    },
    include,
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
  return rows.map(present);
};

type Slot = z.output<typeof v.timetableBody>;

/** Rejects a class that overlaps another for the same room, teacher or class group. */
const assertNoConflict = async (tx: Tx, slot: Slot, ignoreId?: number) => {
  const course = await tx.course.findUnique({
    where: { id: slot.courseId },
    include: { teachers: { where: { teacherId: slot.teacherId } } },
  });
  if (!course) throw badRequest('Choose a course', { courseId: 'Choose a course' });
  if (!course.teachers.length) {
    throw badRequest('That teacher does not teach this course', {
      teacherId: `Assign this teacher to ${course.code} first`,
    });
  }
  const overlapping = await tx.timetable.findMany({
    where: {
      id: { not: ignoreId },
      dayOfWeek: slot.dayOfWeek,
      startTime: { lt: slot.endTime },
      endTime: { gt: slot.startTime },
      OR: [
        { room: slot.room },
        { teacherId: slot.teacherId },
        { course: { departmentId: course.departmentId, semester: course.semester } },
      ],
    },
    include: { ...include, course: true },
  });
  if (!overlapping.length) return;
  const fields: Record<string, string> = {};
  for (const o of overlapping) {
    const when = `${o.course.code}, ${o.startTime}–${o.endTime}`;
    if (o.room === slot.room) fields.room ??= `Room in use (${when})`;
    if (o.teacherId === slot.teacherId) fields.teacherId ??= `Teacher is busy (${when})`;
    if (o.course.departmentId === course.departmentId && o.course.semester === course.semester) {
      fields.courseId ??= `Semester ${course.semester} already has a class (${when})`;
    }
  }
  throw conflict('This class clashes with the existing timetable', fields);
};

// Serializable isolation stops two admins from booking overlapping slots at the same moment.
const inTransaction = <T>(work: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

export const createSlot = (actor: Actor, input: Slot) =>
  inTransaction(async (tx) => {
    await assertNoConflict(tx, input);
    const slot = await tx.timetable.create({ data: input, include });
    await audit(actor, 'CREATE', 'Timetable', slot.id, `Scheduled ${slot.course.code} on ${slot.dayOfWeek.toLowerCase()} at ${slot.startTime}`, tx);
    return present(slot);
  });

export const updateSlot = (actor: Actor, id: number, input: Slot) =>
  inTransaction(async (tx) => {
    if (!(await tx.timetable.count({ where: { id } }))) throw notFound('Class');
    await assertNoConflict(tx, input, id);
    const slot = await tx.timetable.update({ where: { id }, data: input, include });
    await audit(actor, 'UPDATE', 'Timetable', id, `Moved ${slot.course.code} to ${slot.dayOfWeek.toLowerCase()} at ${slot.startTime}`, tx);
    return present(slot);
  });

export const deleteSlot = async (actor: Actor, id: number) => {
  const slot = await prisma.timetable.delete({ where: { id }, include });
  await audit(actor, 'DELETE', 'Timetable', id, `Removed ${slot.course.code} from ${slot.dayOfWeek.toLowerCase()} at ${slot.startTime}`);
};
