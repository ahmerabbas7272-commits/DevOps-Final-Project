import type { NotificationType, Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma, type Tx } from '../config/prisma';
import type { AuthUser } from '../types';
import { assertCourseAccess } from '../utils/access';
import { audit, type Actor } from '../utils/audit';
import { forbidden, notFound } from '../utils/errors';
import { skipTake, toPage, type PageInput } from '../utils/http';
import type * as v from '../validators';

interface Message {
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  announcementId?: number;
}

export const notifyUsers = (tx: Tx, userIds: number[], message: Message) =>
  tx.notification.createMany({ data: [...new Set(userIds)].map((userId) => ({ userId, ...message })) });

/** Notifies every active student enrolled in a course. */
export const notifyCourse = async (tx: Tx, courseId: number, message: Message) => {
  const students = await tx.student.findMany({
    where: { enrollments: { some: { courseId, status: 'ENROLLED' } }, user: { status: 'ACTIVE' } },
    select: { userId: true },
  });
  return notifyUsers(
    tx,
    students.map((s) => s.userId),
    message,
  );
};

export const listNotifications = async (userId: number, q: z.output<typeof v.notificationQuery>) => {
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(q.unread === 'true' && { readAt: null }),
    ...(q.search && { OR: [{ title: { contains: q.search } }, { message: { contains: q.search } }] }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...skipTake(q),
      include: { announcement: { select: { createdBy: { select: { fullName: true, role: true } } } } },
    }),
    prisma.notification.count({ where }),
  ]);
  return toPage(rows, total, q);
};

export const unreadCount = (userId: number) => prisma.notification.count({ where: { userId, readAt: null } });

export const setRead = async (userId: number, id: number, read: boolean) => {
  const { count } = await prisma.notification.updateMany({
    where: { id, userId },
    data: { readAt: read ? new Date() : null },
  });
  if (!count) throw notFound('Notification');
};

export const readAll = (userId: number) =>
  prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });

export const deleteNotification = async (userId: number, id: number) => {
  const { count } = await prisma.notification.deleteMany({ where: { id, userId } });
  if (!count) throw notFound('Notification');
};

export const listAnnouncements = async (user: AuthUser, q: PageInput) => {
  const where: Prisma.AnnouncementWhereInput = user.role === 'ADMIN' ? {} : { createdById: user.id };
  const [rows, total] = await prisma.$transaction([
    prisma.announcement.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...skipTake(q),
      include: {
        createdBy: { select: { fullName: true, role: true } },
        department: { select: { name: true } },
        course: { select: { code: true, name: true } },
        _count: { select: { notifications: true } },
      },
    }),
    prisma.announcement.count({ where }),
  ]);
  return toPage(rows, total, q);
};

const recipients = (input: z.output<typeof v.announcementBody>): Prisma.UserWhereInput => {
  const inDepartment = { departmentId: input.departmentId };
  switch (input.audience) {
    case 'ALL':
      return {};
    case 'STUDENTS':
      return { role: 'STUDENT' };
    case 'TEACHERS':
      return { role: 'TEACHER' };
    case 'DEPARTMENT':
      return { OR: [{ student: { program: inDepartment } }, { teacher: inDepartment }] };
    case 'COURSE':
      return { student: { enrollments: { some: { courseId: input.courseId, status: 'ENROLLED' } } } };
  }
};

export const createAnnouncement = async (
  user: AuthUser,
  actor: Actor,
  input: z.output<typeof v.announcementBody>,
) => {
  if (user.role === 'TEACHER' && input.audience !== 'COURSE') {
    throw forbidden('Teachers can send announcements to their own courses only');
  }
  if (input.audience === 'COURSE') await assertCourseAccess(user, input.courseId!);
  return prisma.$transaction(async (tx) => {
    const announcement = await tx.announcement.create({
      data: {
        title: input.title,
        message: input.message,
        audience: input.audience,
        departmentId: input.audience === 'DEPARTMENT' ? input.departmentId : null,
        courseId: input.audience === 'COURSE' ? input.courseId : null,
        createdById: user.id,
      },
    });
    const users = await tx.user.findMany({
      where: { status: 'ACTIVE', id: { not: user.id }, ...recipients(input) },
      select: { id: true },
    });
    await notifyUsers(
      tx,
      users.map((u) => u.id),
      { type: 'ANNOUNCEMENT', title: input.title, message: input.message, announcementId: announcement.id },
    );
    await audit(actor, 'CREATE', 'Announcement', announcement.id, `Sent "${input.title}" to ${users.length} people`, tx);
    return { ...announcement, recipients: users.length };
  });
};

export const deleteAnnouncement = async (user: AuthUser, actor: Actor, id: number) => {
  const announcement = await prisma.announcement.findUnique({ where: { id } });
  if (!announcement || (user.role !== 'ADMIN' && announcement.createdById !== user.id)) throw notFound('Announcement');
  await prisma.announcement.delete({ where: { id } });
  await audit(actor, 'DELETE', 'Announcement', id, `Withdrew "${announcement.title}"`);
};
