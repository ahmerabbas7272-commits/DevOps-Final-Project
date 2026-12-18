import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { forbidden, notFound } from './errors';

/** The courses a user may see: all for admins, assigned for teachers, enrolled for students. */
export const courseScope = (user: AuthUser): Prisma.CourseWhereInput => {
  if (user.role === 'ADMIN') return {};
  if (user.role === 'TEACHER') return { teachers: { some: { teacherId: user.teacherId ?? -1 } } };
  return { enrollments: { some: { studentId: user.studentId ?? -1, status: { not: 'DROPPED' } } } };
};

/** The students a user may see. */
export const studentScope = (user: AuthUser): Prisma.StudentWhereInput => {
  if (user.role === 'ADMIN') return {};
  if (user.role === 'TEACHER') {
    return { enrollments: { some: { status: { not: 'DROPPED' }, course: courseScope(user) } } };
  }
  return { id: user.studentId ?? -1 };
};

/** Throws unless the user may see the course (and therefore, for staff, manage its records). */
export const assertCourseAccess = async (user: AuthUser, courseId: number) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw notFound('Course');
  if (user.role !== 'ADMIN' && !(await prisma.course.count({ where: { id: courseId, ...courseScope(user) } }))) {
    throw forbidden('You are not assigned to this course');
  }
  return course;
};
