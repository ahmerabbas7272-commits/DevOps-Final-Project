import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, createWorld, newApp, prisma, type Client, type World } from './helpers';

let world: World;
let anon: Client, teacher: Client, student: Client;
beforeAll(async () => {
  world = await createWorld();
  const app = newApp();
  [anon, teacher, student] = [await client(app), await client(app, world.t1.email), await client(app, world.s1.email)];
});
afterAll(() => prisma.$disconnect());

describe('role-based access', () => {
  it.each(['/dashboard', '/students', '/courses', '/fees', '/notifications', '/reports/fees', '/lookups'])(
    'requires sign-in for GET %s',
    (url) => anon.get(`/api${url}`).expect(401).then(() => undefined),
  );

  it.each(['/students', '/students/1', '/teachers', '/departments', '/reports/fees', '/audit-logs', '/announcements', '/attendance/sheet', '/exams/1', '/fees/structures'])(
    'forbids students from GET %s',
    (url) => student.get(`/api${url}`).expect(403).then(() => undefined),
  );

  it.each(['/teachers', '/departments', '/fees', '/fees/payments', '/reports/fees', '/audit-logs', '/attendance/mine'])(
    'forbids teachers from GET %s',
    (url) => teacher.get(`/api${url}`).expect(403).then(() => undefined),
  );

  it.each(['/students', '/courses', '/timetable', '/programs', '/fees'])('forbids teachers from POST %s', (url) =>
    teacher.post(`/api${url}`).send({}).expect(403).then(() => undefined),
  );
});

describe('record ownership', () => {
  it('limits teachers to their own courses and students', async () => {
    const courses = await teacher.get('/api/courses').expect(200);
    expect(courses.body.data.map((c: { code: string }) => c.code)).toEqual(['AA-101']);
    const students = await teacher.get('/api/students').expect(200);
    expect(students.body.meta.total).toBe(2);
    await teacher.get(`/api/courses/${world.courseB.id}`).expect(403);
    await teacher.get(`/api/students/${world.s3.id}`).expect(404);
    const own = await teacher.get(`/api/students/${world.s1.id}`).expect(200);
    expect(own.body.data.fees).toBeNull();
  });

  it('shows students their own courses without the class list', async () => {
    const res = await student.get(`/api/courses/${world.courseA.id}`).expect(200);
    expect(res.body.data.enrollments).toBeNull();
    await student.get(`/api/courses/${world.courseB.id}`).expect(403);
  });

  it('ignores a student filter that points at someone else', async () => {
    await prisma.feeRecord.create({
      data: { invoiceNo: 'X-1', studentId: world.s2.id, semester: 1, title: 'Tuition', amount: 100, dueDate: new Date() },
    });
    const res = await student.get(`/api/fees?studentId=${world.s2.id}`).expect(200);
    expect(res.body.meta.total).toBe(0);
  });

  it('serves each role its own dashboard', async () => {
    expect((await teacher.get('/api/dashboard').expect(200)).body.data.totals).toMatchObject({ courses: 1, students: 2 });
    expect((await student.get('/api/dashboard').expect(200)).body.data.totals).toMatchObject({ courses: 1, gpa: null });
  });
});
