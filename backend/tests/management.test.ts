import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, createWorld, dayFromNow, newApp, PASSWORD, prisma, type Client, type World } from './helpers';

let world: World;
let admin: Client;
const app = newApp();
beforeAll(async () => {
  world = await createWorld();
  admin = await client(app, 'admin@test.edu');
});
afterAll(() => prisma.$disconnect());

const newStudent = (over = {}) => ({
  fullName: 'New Student',
  email: 'new@test.edu',
  phone: '+92 300 0000000',
  programId: world.programA.id,
  semester: 2,
  enrollmentDate: dayFromNow(0),
  address: 'Somewhere',
  ...over,
});

describe('students', () => {
  let id: number;

  it('creates a student with a generated ID and a working temporary password', async () => {
    const res = await admin.post('/api/students').send(newStudent()).expect(201);
    id = res.body.data.id;
    expect(res.body.data.studentNo).toMatch(/^STU-\d{4}-0001$/);
    expect(res.body.data.department.code).toBe('AA');
    const anon = await client(app);
    await anon
      .post('/api/auth/login')
      .send({ email: 'new@test.edu', password: res.body.data.temporaryPassword })
      .expect(200);
  });

  it('gives simultaneous registrations different IDs', async () => {
    const all = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        admin.post('/api/students').send(newStudent({ email: `many${n}@test.edu`, password: PASSWORD })),
      ),
    );
    expect(all.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(all.map((r) => r.body.data.studentNo)).size).toBe(5);
  });

  it('reports every invalid field', async () => {
    const res = await admin
      .post('/api/students')
      .send({ fullName: '', email: 'nope', phone: 'x', programId: '', semester: 0, enrollmentDate: '2026-02-31' })
      .expect(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual([
      'email',
      'enrollmentDate',
      'fullName',
      'phone',
      'programId',
      'semester',
    ]);
  });

  it('rejects duplicate emails, unknown programs and semesters beyond the program', async () => {
    const dup = await admin.post('/api/students').send(newStudent()).expect(409);
    expect(dup.body.error.fields).toHaveProperty('email');
    await admin.post('/api/students').send(newStudent({ email: 'z@test.edu', programId: 999_999 })).expect(400);
    await admin.post('/api/students').send(newStudent({ email: 'z@test.edu', semester: 9 })).expect(400);
  });

  it('searches and filters', async () => {
    const find = async (qs: string) => (await admin.get(`/api/students?${qs}`).expect(200)).body.meta.total;
    expect(await find('search=New%20Student')).toBe(6);
    expect(await find('search=S-3')).toBe(1);
    expect(await find(`departmentId=${world.deptB.id}`)).toBe(1);
    expect(await find('semester=2&status=ACTIVE&departmentId=')).toBe(6);
    expect(await find(`notInCourseId=${world.courseA.id}&semester=1`)).toBe(1);
    expect(await find(`search=${encodeURIComponent("' OR 1=1 --")}`)).toBe(0);
  });

  it('updates, deactivates and shows a profile', async () => {
    const res = await admin.patch(`/api/students/${id}`).send({ fullName: 'Renamed', semester: 3 }).expect(200);
    expect(res.body.data).toMatchObject({
      fullName: 'Renamed',
      semester: 3,
      status: 'ACTIVE',
      email: 'new@test.edu',
    });
    await admin.patch(`/api/students/${id}`).send({ status: 'INACTIVE' }).expect(200);
    expect((await admin.get(`/api/students/${id}`).expect(200)).body.data.status).toBe('INACTIVE');
  });

  it('deletes a student without history but protects one with attendance', async () => {
    await admin.delete(`/api/students/${id}`).expect(204);
    await admin.get(`/api/students/${id}`).expect(404);
    await prisma.attendance.create({
      data: { courseId: world.courseA.id, studentId: world.s1.id, date: new Date('2026-01-05'), status: 'PRESENT' },
    });
    await admin.delete(`/api/students/${world.s1.id}`).expect(409);
  });
});

describe('teachers', () => {
  let id: number;

  it('creates, updates and assigns courses', async () => {
    const res = await admin
      .post('/api/teachers')
      .send({
        fullName: 'New Teacher',
        email: 'nt@test.edu',
        departmentId: world.deptA.id,
        designation: 'Lecturer',
        joiningDate: dayFromNow(-5),
      })
      .expect(201);
    id = res.body.data.id;
    expect(res.body.data.employeeNo).toMatch(/^EMP-\d{4}-0001$/);
    await admin
      .patch(`/api/teachers/${id}`)
      .send({ departmentId: world.deptB.id, designation: 'Professor' })
      .expect(200);
    const courses = await admin
      .put(`/api/teachers/${id}/courses`)
      .send({ courseIds: [world.courseA.id, world.courseB.id] })
      .expect(200);
    expect(courses.body.data.courses).toHaveLength(2);
    expect(courses.body.data.department.code).toBe('BB');
  });

  it('protects teachers who still have courses, then deletes them', async () => {
    await admin.delete(`/api/teachers/${id}`).expect(409);
    await admin.put(`/api/teachers/${id}/courses`).send({ courseIds: [] }).expect(200);
    await admin.delete(`/api/teachers/${id}`).expect(204);
    await admin.get(`/api/teachers/${id}`).expect(404);
  });
});

describe('departments and programs', () => {
  it('creates, updates, and deletes only when empty', async () => {
    const dept = await admin.post('/api/departments').send({ code: 'cc', name: 'Gamma' }).expect(201);
    expect(dept.body.data.code).toBe('CC');
    const dup = await admin.post('/api/departments').send({ code: 'CC', name: 'Other' }).expect(409);
    expect(dup.body.error.fields).toHaveProperty('code');
    const id = dept.body.data.id;
    await admin.patch(`/api/departments/${id}`).send({ name: 'Gamma Two' }).expect(200);
    const program = await admin
      .post('/api/programs')
      .send({ code: 'BSC', name: 'BS Gamma', totalSemesters: 8, departmentId: id })
      .expect(201);
    await admin.delete(`/api/departments/${id}`).expect(409);
    await admin.delete(`/api/programs/${program.body.data.id}`).expect(204);
    await admin.delete(`/api/departments/${id}`).expect(204);
    await admin.delete(`/api/departments/${world.deptA.id}`).expect(409);
  });

  it('moves students and teachers between departments', async () => {
    const url = `/api/departments/${world.deptA.id}`;
    await admin
      .post(`${url}/students`)
      .send({ studentIds: [world.s3.id], programId: world.programB.id })
      .expect(400);
    await admin
      .post(`${url}/students`)
      .send({ studentIds: [world.s3.id], programId: world.programA.id })
      .expect(200);
    await admin.post(`${url}/teachers`).send({ teacherIds: [world.t2.id] }).expect(200);
    const dept = (await admin.get(url).expect(200)).body.data;
    expect(dept.students.map((s: { id: number }) => s.id)).toContain(world.s3.id);
    expect(dept.teachers).toHaveLength(2);
  });
});

describe('courses', () => {
  let id: number;

  it('creates with teachers, updates, and validates credit hours', async () => {
    const body = {
      code: 'aa-202',
      name: 'Alpha Two',
      creditHours: 3,
      semester: 2,
      departmentId: world.deptA.id,
      teacherIds: [world.t1.id],
    };
    const res = await admin.post('/api/courses').send(body).expect(201);
    id = res.body.data.id;
    expect(res.body.data).toMatchObject({ code: 'AA-202', students: 0 });
    expect(res.body.data.teachers).toHaveLength(1);
    await admin.post('/api/courses').send(body).expect(409);
    await admin.post('/api/courses').send({ ...body, code: 'AA-9', creditHours: 9 }).expect(400);
    const updated = await admin
      .patch(`/api/courses/${id}`)
      .send({ name: 'Alpha Two B', teacherIds: [] })
      .expect(200);
    expect(updated.body.data).toMatchObject({ name: 'Alpha Two B', teachers: [] });
  });

  it('enrolls, drops and re-enrolls students', async () => {
    const url = `/api/courses/${id}`;
    await admin.post(`${url}/enrollments`).send({ studentIds: [world.s1.id, world.s2.id] }).expect(201);
    await admin.delete(`${url}/enrollments/${world.s1.id}`).expect(204);
    expect((await admin.get(url)).body.data.enrollments).toHaveLength(1);
    await admin.post(`${url}/enrollments`).send({ studentIds: [world.s1.id] }).expect(201);
    expect((await admin.get(url)).body.data.students).toBe(2);
    expect(await prisma.courseEnrollment.count({ where: { courseId: id } })).toBe(2);
  });

  it('protects courses that have enrolments', async () => {
    await admin.delete(`/api/courses/${id}`).expect(409);
    const empty = await admin
      .post('/api/courses')
      .send({ code: 'TMP-1', name: 'Temp', creditHours: 1, semester: 1, departmentId: world.deptA.id })
      .expect(201);
    await admin.delete(`/api/courses/${empty.body.data.id}`).expect(204);
  });
});

describe('timetable', () => {
  const slot = (over = {}) => ({
    courseId: world.courseA.id,
    teacherId: world.t1.id,
    room: 'r-1',
    dayOfWeek: 'MONDAY',
    startTime: '09:00',
    endTime: '10:00',
    ...over,
  });

  it('blocks room, teacher and class-group clashes', async () => {
    const first = await admin.post('/api/timetable').send(slot()).expect(201);
    const all = await admin.post('/api/timetable').send(slot({ startTime: '09:30', endTime: '10:30' })).expect(409);
    expect(Object.keys(all.body.error.fields).sort()).toEqual(['courseId', 'room', 'teacherId']);
    const room = await admin
      .post('/api/timetable')
      .send(slot({ courseId: world.courseB.id, teacherId: world.t2.id, startTime: '09:59', endTime: '11:00' }))
      .expect(409);
    expect(Object.keys(room.body.error.fields)).toEqual(['room']);
    // Back-to-back classes are fine, and a class does not clash with itself.
    await admin.post('/api/timetable').send(slot({ startTime: '10:00', endTime: '11:00' })).expect(201);
    const url = `/api/timetable/${first.body.data.id}`;
    await admin.put(url).send(slot({ startTime: '08:45', endTime: '09:45' })).expect(200);
    await admin.put(url).send(slot({ endTime: '10:15' })).expect(409);
  });

  it('lets only one of several simultaneous bookings through', async () => {
    const body = slot({ dayOfWeek: 'FRIDAY', room: 'R-9' });
    const responses = await Promise.all([1, 2, 3].map(() => admin.post('/api/timetable').send(body)));
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(2);
  });

  it('validates times and teacher assignment', async () => {
    await admin.post('/api/timetable').send(slot({ startTime: '11:00', endTime: '10:00' })).expect(400);
    await admin.post('/api/timetable').send(slot({ teacherId: world.t2.id, dayOfWeek: 'TUESDAY' })).expect(400);
  });

  it('shows each person their own classes and keeps scheduled teachers assigned', async () => {
    const student = await client(app, world.s1.email);
    const other = await client(app, world.t2.email);
    expect((await student.get('/api/timetable')).body.data).toHaveLength(3);
    expect((await other.get('/api/timetable')).body.data).toHaveLength(0);
    await admin.patch(`/api/courses/${world.courseA.id}`).send({ teacherIds: [] }).expect(409);
  });
});
