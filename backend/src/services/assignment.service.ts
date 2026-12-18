import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { assertCourseAccess, courseScope } from '../utils/access';
import { audit, type Actor } from '../utils/audit';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { removeFile, withStoredFile } from '../utils/files';
import { skipTake, toPage } from '../utils/http';
import type * as v from '../validators';
import { notifyCourse, notifyUsers } from './notification.service';

type Upload = Express.Multer.File | undefined;

const include = {
  course: { select: { id: true, code: true, name: true } },
  createdBy: { select: { fullName: true } },
} satisfies Prisma.AssignmentInclude;

/** Storage keys are internal; the client only needs to know whether a file exists. */
const hideKey = <T extends { attachmentKey: string | null }>({ attachmentKey, ...assignment }: T) => ({
  ...assignment,
  hasAttachment: Boolean(attachmentKey),
});
const hideFileKey = <T extends { fileKey: string | null }>({ fileKey, ...submission }: T) => ({
  ...submission,
  hasFile: Boolean(fileKey),
});

const scope = (user: AuthUser): Prisma.AssignmentWhereInput => ({ course: courseScope(user) });

const find = async (user: AuthUser, id: number) => {
  const assignment = await prisma.assignment.findFirst({ where: { AND: [{ id }, scope(user)] }, include });
  if (!assignment) throw notFound('Assignment');
  return assignment;
};

export const listAssignments = async (user: AuthUser, q: z.output<typeof v.assignmentQuery>) => {
  const where: Prisma.AssignmentWhereInput = {
    AND: [
      scope(user),
      q.search
        ? { OR: [{ title: { contains: q.search } }, { course: { code: { contains: q.search } } }, { course: { name: { contains: q.search } } }] }
        : {},
    ],
    courseId: q.courseId,
    ...(q.state && { dueDate: q.state === 'open' ? { gte: new Date() } : { lt: new Date() } }),
  };
  const isStudent = user.role === 'STUDENT';
  const [rows, total] = await prisma.$transaction([
    prisma.assignment.findMany({
      where,
      include: {
        ...include,
        submissions: {
          where: isStudent ? { studentId: user.studentId ?? -1 } : {},
          select: { id: true, submittedAt: true, isLate: true, marksObtained: true, gradedAt: true },
        },
      },
      orderBy: { dueDate: q.state === 'open' ? 'asc' : 'desc' },
      ...skipTake(q),
    }),
    prisma.assignment.count({ where }),
  ]);
  return toPage(
    rows.map(({ submissions, ...assignment }) => ({
      ...hideKey(assignment),
      ...(isStudent
        ? { submission: submissions[0] ?? null }
        : { submitted: submissions.length, graded: submissions.filter((s) => s.gradedAt).length }),
    })),
    total,
    q,
  );
};

export const getAssignment = async (user: AuthUser, id: number) => {
  const assignment = hideKey(await find(user, id));
  if (user.role === 'STUDENT') {
    const submission = await prisma.assignmentSubmission.findUnique({
      where: { assignmentId_studentId: { assignmentId: id, studentId: user.studentId ?? -1 } },
      include: { gradedBy: { select: { fullName: true } } },
    });
    return { ...assignment, submission: submission && hideFileKey(submission) };
  }
  const students = await prisma.student.findMany({
    where: {
      OR: [
        { enrollments: { some: { courseId: assignment.courseId, status: 'ENROLLED' } } },
        { submissions: { some: { assignmentId: id } } },
      ],
    },
    include: { user: { select: { fullName: true, email: true } }, submissions: { where: { assignmentId: id } } },
    orderBy: { studentNo: 'asc' },
  });
  return {
    ...assignment,
    students: students.map((s) => ({
      studentId: s.id,
      studentNo: s.studentNo,
      fullName: s.user.fullName,
      email: s.user.email,
      submission: s.submissions[0] ? hideFileKey(s.submissions[0]) : null,
    })),
  };
};

export const createAssignment = async (
  user: AuthUser,
  actor: Actor,
  input: z.output<typeof v.assignmentBody>,
  file: Upload,
) => {
  const course = await assertCourseAccess(user, input.courseId);
  if (input.dueDate <= new Date()) {
    throw badRequest('The deadline must be in the future', { dueDate: 'Choose a time in the future' });
  }
  const created = await withStoredFile(file, (stored) =>
    prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: { ...input, attachmentName: stored?.name, attachmentKey: stored?.key, createdById: user.id },
      });
      await notifyCourse(tx, course.id, {
        type: 'ASSIGNMENT',
        title: `${course.code}: new assignment`,
        message: `"${input.title}" has been posted for ${course.name}. It carries ${input.maxMarks} marks.`,
        link: `/assignments/${assignment.id}`,
      });
      await audit(actor, 'CREATE', 'Assignment', assignment.id, `Posted "${input.title}" for ${course.code}`, tx);
      return assignment;
    }),
  );
  return getAssignment(user, created.id);
};

export const updateAssignment = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  { removeAttachment, ...input }: z.output<typeof v.assignmentUpdate>,
  file: Upload,
) => {
  const current = await find(user, id);
  if (input.maxMarks !== undefined && input.maxMarks < current.maxMarks) {
    const above = await prisma.assignmentSubmission.count({
      where: { assignmentId: id, marksObtained: { gt: input.maxMarks } },
    });
    if (above) {
      throw badRequest('Some marks are above that maximum', { maxMarks: `${above} student(s) scored more than this` });
    }
  }
  await withStoredFile(file, (stored) =>
    prisma.assignment.update({
      where: { id },
      data: {
        ...input,
        ...(stored && { attachmentName: stored.name, attachmentKey: stored.key }),
        ...(!stored && removeAttachment && { attachmentName: null, attachmentKey: null }),
      },
    }),
  );
  if (file || removeAttachment) await removeFile(current.attachmentKey);
  await audit(actor, 'UPDATE', 'Assignment', id, `Updated "${current.title}" for ${current.course.code}`);
  return getAssignment(user, id);
};

export const deleteAssignment = async (user: AuthUser, actor: Actor, id: number) => {
  const assignment = await find(user, id);
  if (await prisma.assignmentSubmission.count({ where: { assignmentId: id } })) {
    throw conflict('Students have submitted work for this assignment, so it cannot be deleted');
  }
  await prisma.assignment.delete({ where: { id } });
  await removeFile(assignment.attachmentKey);
  await audit(actor, 'DELETE', 'Assignment', id, `Deleted "${assignment.title}" for ${assignment.course.code}`);
};

export const getAttachment = async (user: AuthUser, id: number) => {
  const { attachmentKey, attachmentName } = await find(user, id);
  if (!attachmentKey || !attachmentName) throw notFound('Attachment');
  return { key: attachmentKey, name: attachmentName };
};

/** Creates a submission, or replaces it until it has been marked. */
export const submit = async (
  user: AuthUser,
  actor: Actor,
  assignmentId: number,
  { content }: z.output<typeof v.submissionBody>,
  file: Upload,
) => {
  const studentId = user.studentId;
  if (!studentId) throw forbidden();
  const assignment = await find(user, assignmentId);
  const enrolled = await prisma.courseEnrollment.count({
    where: { studentId, courseId: assignment.courseId, status: 'ENROLLED' },
  });
  if (!enrolled) throw forbidden('You are not enrolled in this course');
  const isLate = assignment.dueDate < new Date();
  if (isLate && !assignment.allowLate) throw conflict('The deadline for this assignment has passed');

  const key = { assignmentId_studentId: { assignmentId, studentId } };
  const existing = await prisma.assignmentSubmission.findUnique({ where: key });
  if (existing?.gradedAt) throw conflict('This submission has been marked and can no longer be changed');
  if (!content && !file && !existing?.fileKey) {
    throw badRequest('Add a file or write an answer', { content: 'Write an answer or attach a file' });
  }
  await withStoredFile(file, async (stored) => {
    const data = {
      content: content ?? null,
      submittedAt: new Date(),
      isLate,
      ...(stored && { fileName: stored.name, fileKey: stored.key }),
    };
    if (!existing) return prisma.assignmentSubmission.create({ data: { assignmentId, studentId, ...data } });
    // Conditional, so work that is marked at this very moment is not overwritten.
    const { count } = await prisma.assignmentSubmission.updateMany({ where: { id: existing.id, gradedAt: null }, data });
    if (!count) throw conflict('This submission has been marked and can no longer be changed');
    return null;
  });
  if (file) await removeFile(existing?.fileKey);
  await audit(actor, 'SUBMIT', 'Assignment', assignmentId, `${user.fullName} submitted "${assignment.title}"`);
  return getAssignment(user, assignmentId);
};

const findSubmission = async (user: AuthUser, id: number) => {
  const submission = await prisma.assignmentSubmission.findFirst({
    where: {
      AND: [
        { id, assignment: scope(user) },
        user.role === 'STUDENT' ? { studentId: user.studentId ?? -1 } : {},
      ],
    },
    include: { assignment: { include: { course: true } }, student: { include: { user: true } } },
  });
  if (!submission) throw notFound('Submission');
  return submission;
};

export const getSubmissionFile = async (user: AuthUser, id: number) => {
  const { fileKey, fileName } = await findSubmission(user, id);
  if (!fileKey || !fileName) throw notFound('File');
  return { key: fileKey, name: fileName };
};

export const grade = async (user: AuthUser, actor: Actor, id: number, input: z.output<typeof v.gradeBody>) => {
  const { assignment, student } = await findSubmission(user, id);
  if (input.marksObtained > assignment.maxMarks) {
    throw badRequest(`Marks can be at most ${assignment.maxMarks}`, { marksObtained: `At most ${assignment.maxMarks}` });
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignmentSubmission.update({
      where: { id },
      data: { ...input, gradedAt: new Date(), gradedById: user.id },
    });
    await notifyUsers(tx, [student.userId], {
      type: 'ASSIGNMENT',
      title: `${assignment.course.code}: assignment marked`,
      message: `You scored ${input.marksObtained} out of ${assignment.maxMarks} for "${assignment.title}".`,
      link: `/assignments/${assignment.id}`,
    });
    await audit(actor, 'MARK', 'Assignment', assignment.id, `Marked ${student.user.fullName}'s "${assignment.title}"`, tx);
    return hideFileKey(updated);
  });
};
