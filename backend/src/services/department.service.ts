import type { z } from 'zod';
import { prisma } from '../config/prisma';
import { audit, type Actor } from '../utils/audit';
import { badRequest, conflict, notFound } from '../utils/errors';
import type * as v from '../validators';

export const listDepartments = async () => {
  const departments = await prisma.department.findMany({
    orderBy: { name: 'asc' },
    include: {
      programs: { orderBy: { name: 'asc' }, include: { _count: { select: { students: true } } } },
      _count: { select: { teachers: true, courses: true } },
    },
  });
  return departments.map(({ _count, programs, ...department }) => ({
    ...department,
    teachers: _count.teachers,
    courses: _count.courses,
    students: programs.reduce((sum, p) => sum + p._count.students, 0),
    programs: programs.map(({ _count: c, ...p }) => ({ ...p, students: c.students })),
  }));
};

export const getDepartment = async (id: number) => {
  const [department, students] = await Promise.all([
    prisma.department.findUnique({
      where: { id },
      include: {
        programs: { orderBy: { name: 'asc' }, include: { _count: { select: { students: true } } } },
        courses: { orderBy: { code: 'asc' } },
        teachers: {
          include: { user: { select: { fullName: true, email: true, status: true } } },
          orderBy: { employeeNo: 'asc' },
        },
      },
    }),
    prisma.student.findMany({
      where: { program: { departmentId: id } },
      include: {
        user: { select: { fullName: true, email: true, status: true } },
        program: { select: { code: true } },
      },
      orderBy: { studentNo: 'asc' },
    }),
  ]);
  if (!department) throw notFound('Department');
  return {
    ...department,
    programs: department.programs.map(({ _count, ...p }) => ({ ...p, students: _count.students })),
    teachers: department.teachers.map(({ user, ...t }) => ({
      id: t.id,
      employeeNo: t.employeeNo,
      designation: t.designation,
      ...user,
    })),
    students: students.map(({ user, program, ...s }) => ({
      id: s.id,
      studentNo: s.studentNo,
      semester: s.semester,
      program: program.code,
      ...user,
    })),
  };
};

export const createDepartment = async (actor: Actor, input: z.output<typeof v.departmentBody>) => {
  const department = await prisma.department.create({ data: input });
  await audit(actor, 'CREATE', 'Department', department.id, `Created ${department.name}`);
  return department;
};

export const updateDepartment = async (actor: Actor, id: number, input: z.output<typeof v.departmentUpdate>) => {
  const department = await prisma.department.update({ where: { id }, data: input });
  await audit(actor, 'UPDATE', 'Department', id, `Updated ${department.name}`);
  return department;
};

export const deleteDepartment = async (actor: Actor, id: number) => {
  const department = await prisma.department.findUnique({
    where: { id },
    include: { _count: { select: { programs: true, teachers: true, courses: true } } },
  });
  if (!department) throw notFound('Department');
  const { programs, teachers, courses } = department._count;
  if (programs || teachers || courses) {
    throw conflict(
      `${department.name} still has ${programs} program(s), ${teachers} teacher(s) and ${courses} course(s). Move or delete them first`,
    );
  }
  await prisma.department.delete({ where: { id } });
  await audit(actor, 'DELETE', 'Department', id, `Deleted ${department.name}`);
};

/** Assigns students to a department by moving them into one of its programs. */
export const assignStudents = async (actor: Actor, id: number, input: z.output<typeof v.moveStudentsBody>) => {
  const program = await prisma.program.findUnique({
    where: { id: input.programId },
    include: { department: true },
  });
  if (!program || program.departmentId !== id) {
    throw badRequest('Choose a program in this department', { programId: 'Choose a program in this department' });
  }
  const tooFar = await prisma.student.count({
    where: { id: { in: input.studentIds }, semester: { gt: program.totalSemesters } },
  });
  if (tooFar) throw badRequest(`${tooFar} student(s) are beyond semester ${program.totalSemesters} of this program`);
  const { count } = await prisma.student.updateMany({
    where: { id: { in: input.studentIds } },
    data: { programId: program.id },
  });
  await audit(actor, 'ASSIGN', 'Department', id, `Moved ${count} student(s) to ${program.name}, ${program.department.name}`);
  return { moved: count };
};

export const assignTeachers = async (actor: Actor, id: number, teacherIds: number[]) => {
  const department = await prisma.department.findUnique({ where: { id } });
  if (!department) throw notFound('Department');
  const { count } = await prisma.teacher.updateMany({
    where: { id: { in: teacherIds } },
    data: { departmentId: id },
  });
  await audit(actor, 'ASSIGN', 'Department', id, `Moved ${count} teacher(s) to ${department.name}`);
  return { moved: count };
};

export const createProgram = async (actor: Actor, input: z.output<typeof v.programBody>) => {
  const program = await prisma.program.create({ data: input });
  await audit(actor, 'CREATE', 'Program', program.id, `Created ${program.name}`);
  return program;
};

export const updateProgram = async (actor: Actor, id: number, input: z.output<typeof v.programUpdate>) => {
  if (input.totalSemesters) {
    const beyond = await prisma.student.count({ where: { programId: id, semester: { gt: input.totalSemesters } } });
    if (beyond) {
      throw conflict(`${beyond} student(s) are already past semester ${input.totalSemesters}`, {
        totalSemesters: 'Students are already past this semester',
      });
    }
  }
  const program = await prisma.program.update({ where: { id }, data: input });
  await audit(actor, 'UPDATE', 'Program', id, `Updated ${program.name}`);
  return program;
};

export const deleteProgram = async (actor: Actor, id: number) => {
  const program = await prisma.program.findUnique({
    where: { id },
    include: { _count: { select: { students: true } } },
  });
  if (!program) throw notFound('Program');
  if (program._count.students) {
    throw conflict(`${program.name} has ${program._count.students} student(s). Move them first`);
  }
  await prisma.program.delete({ where: { id } });
  await audit(actor, 'DELETE', 'Program', id, `Deleted ${program.name}`);
};
