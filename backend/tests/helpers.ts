import { Prisma } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { addDays, isoDay, today } from '../src/utils/dates';
import { hashPassword } from '../src/utils/passwords';

export { prisma };
export const PASSWORD = 'Passw0rd!';
export const dayFromNow = (n: number) => isoDay(addDays(today(), n));
export const instantFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export const resetDatabase = async () => {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET FOREIGN_KEY_CHECKS = 0`;
    for (const model of Prisma.dmmf.datamodel.models) {
      await tx.$executeRawUnsafe(`DELETE FROM \`${model.dbName}\``);
    }
    await tx.$executeRaw`SET FOREIGN_KEY_CHECKS = 1`;
  });
};

export const newApp = createApp;

/** A signed-in (or anonymous) client that sends the app header on every request. */
export const client = async (app: ReturnType<typeof createApp>, email?: string) => {
  const agent = request.agent(app).set('X-Requested-With', 'XMLHttpRequest');
  if (email) await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return agent;
};
export type Client = Awaited<ReturnType<typeof client>>;

/**
 * Two departments. Teacher one teaches course A to students one and two;
 * teacher two teaches course B to student three.
 */
export const createWorld = async () => {
  await resetDatabase();
  const passwordHash = await hashPassword(PASSWORD);
  const base = { passwordHash, status: 'ACTIVE' as const };

  const admin = await prisma.user.create({ data: { ...base, email: 'admin@test.edu', role: 'ADMIN', fullName: 'Admin' } });
  const deptA = await prisma.department.create({
    data: { code: 'AA', name: 'Alpha', programs: { create: { code: 'BSA', name: 'BS Alpha' } } },
    include: { programs: true },
  });
  const deptB = await prisma.department.create({
    data: { code: 'BB', name: 'Beta', programs: { create: { code: 'BSB', name: 'BS Beta' } } },
    include: { programs: true },
  });
  const teacher = async (n: number, departmentId: number) => {
    const user = await prisma.user.create({
      data: {
        ...base,
        email: `teacher${n}@test.edu`,
        role: 'TEACHER',
        fullName: `Teacher ${n}`,
        teacher: { create: { employeeNo: `T-${n}`, departmentId, designation: 'Lecturer', joiningDate: today() } },
      },
      include: { teacher: true },
    });
    return { userId: user.id, id: user.teacher!.id, email: user.email };
  };
  const student = async (n: number, programId: number) => {
    const user = await prisma.user.create({
      data: {
        ...base,
        email: `student${n}@test.edu`,
        role: 'STUDENT',
        fullName: `Student ${n}`,
        student: { create: { studentNo: `S-${n}`, programId, semester: 1, enrollmentDate: today() } },
      },
      include: { student: true },
    });
    return { userId: user.id, id: user.student!.id, email: user.email };
  };
  const t1 = await teacher(1, deptA.id);
  const t2 = await teacher(2, deptB.id);
  const s1 = await student(1, deptA.programs[0].id);
  const s2 = await student(2, deptA.programs[0].id);
  const s3 = await student(3, deptB.programs[0].id);
  const courseA = await prisma.course.create({
    data: {
      code: 'AA-101',
      name: 'Alpha One',
      creditHours: 3,
      semester: 1,
      departmentId: deptA.id,
      teachers: { create: { teacherId: t1.id } },
      enrollments: { create: [{ studentId: s1.id }, { studentId: s2.id }] },
    },
  });
  const courseB = await prisma.course.create({
    data: {
      code: 'BB-101',
      name: 'Beta One',
      creditHours: 3,
      semester: 1,
      departmentId: deptB.id,
      teachers: { create: { teacherId: t2.id } },
      enrollments: { create: [{ studentId: s3.id }] },
    },
  });
  return { admin, deptA, deptB, programA: deptA.programs[0], programB: deptB.programs[0], t1, t2, s1, s2, s3, courseA, courseB };
};
export type World = Awaited<ReturnType<typeof createWorld>>;
