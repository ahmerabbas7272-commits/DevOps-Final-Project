import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, createWorld, dayFromNow, instantFromNow, newApp, prisma, type Client, type World } from './helpers';

let world: World;
let admin: Client, teacher: Client, otherTeacher: Client, student: Client, student3: Client;
const app = newApp();
beforeAll(async () => {
  world = await createWorld();
  admin = await client(app, 'admin@test.edu');
  teacher = await client(app, world.t1.email);
  otherTeacher = await client(app, world.t2.email);
  student = await client(app, world.s1.email);
  student3 = await client(app, world.s3.email);
});
afterAll(() => prisma.$disconnect());

describe('attendance', () => {
  const sheet = (status1 = 'PRESENT', status2 = 'ABSENT', date = dayFromNow(-1)) => ({
    courseId: world.courseA.id,
    date,
    entries: [
      { studentId: world.s1.id, status: status1 },
      { studentId: world.s2.id, status: status2 },
    ],
  });

  it('marks a class, then updates it without creating duplicates', async () => {
    const blank = await teacher
      .get(`/api/attendance/sheet?courseId=${world.courseA.id}&date=${dayFromNow(-1)}`)
      .expect(200);
    expect(blank.body.data).toMatchObject({ saved: false });
    expect(blank.body.data.students).toHaveLength(2);
    await teacher.put('/api/attendance/sheet').send(sheet()).expect(200);
    const again = await teacher.put('/api/attendance/sheet').send(sheet('LATE', 'PRESENT')).expect(200);
    expect(again.body.data.students.map((s: { status: string }) => s.status)).toEqual(['LATE', 'PRESENT']);
    expect(await prisma.attendance.count()).toBe(2);
  });

  it('has a database constraint against duplicates', async () => {
    const data = {
      courseId: world.courseA.id,
      studentId: world.s1.id,
      date: new Date(dayFromNow(-1)),
      status: 'PRESENT' as const,
    };
    await expect(prisma.attendance.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('rejects future dates, repeated students, outsiders and other teachers', async () => {
    await teacher.put('/api/attendance/sheet').send(sheet('PRESENT', 'PRESENT', dayFromNow(1))).expect(400);
    const twice = sheet();
    twice.entries[1].studentId = world.s1.id;
    await teacher.put('/api/attendance/sheet').send(twice).expect(400);
    const outsider = sheet();
    outsider.entries[1].studentId = world.s3.id;
    await teacher.put('/api/attendance/sheet').send(outsider).expect(400);
    await otherTeacher.put('/api/attendance/sheet').send(sheet()).expect(403);
    await student.put('/api/attendance/sheet').send(sheet()).expect(403);
  });

  it('calculates percentages and counts late as attended', async () => {
    await teacher.put('/api/attendance/sheet').send(sheet('ABSENT', 'PRESENT', dayFromNow(-3))).expect(200);
    const mine = (await student.get('/api/attendance/overview').expect(200)).body.data;
    expect(mine.summary).toMatchObject({ total: 2, late: 1, absent: 1, percentage: 50 });
    expect((await student.get('/api/attendance/mine').expect(200)).body.meta.total).toBe(2);
    const history = (await teacher.get('/api/attendance/history').expect(200)).body;
    expect(history.data.map((h: { date: string }) => h.date)).toEqual([dayFromNow(-1), dayFromNow(-3)]);
    const filtered = await admin.get(
      `/api/attendance/overview?from=${dayFromNow(-1)}&departmentId=${world.deptA.id}`,
    );
    expect(filtered.body.data.summary.total).toBe(2);
    await admin.get(`/api/attendance/overview?from=${dayFromNow(0)}&to=${dayFromNow(-1)}`).expect(400);
  });
});

describe('fees', () => {
  let id: number;
  const pay = (amount: number, over = {}) =>
    admin.post(`/api/fees/${id}/payments`).send({ amount, method: 'CASH', paidAt: dayFromNow(0), ...over });

  it('creates an invoice and refuses a duplicate', async () => {
    const body = { studentId: world.s1.id, semester: 1, title: 'Tuition', amount: 1000.5, dueDate: dayFromNow(-2) };
    const res = await admin.post('/api/fees').send(body).expect(201);
    id = res.body.data.id;
    expect(res.body.data).toMatchObject({
      status: 'UNPAID',
      amount: 1000.5,
      paid: 0,
      balance: 1000.5,
      overdue: true,
    });
    await admin.post('/api/fees').send(body).expect(409);
    await admin.post('/api/fees').send({ ...body, title: 'B', amount: -5 }).expect(400);
  });

  it('moves from unpaid to partial to paid, and never past the balance', async () => {
    expect((await pay(400.25).expect(201)).body.data).toMatchObject({ status: 'PARTIAL', balance: 600.25 });
    await pay(600.26).expect(400);
    await pay(10, { paidAt: dayFromNow(1) }).expect(400);
    await admin.patch(`/api/fees/${id}`).send({ amount: 300 }).expect(400);
    await admin.delete(`/api/fees/${id}`).expect(409);
    expect((await pay(600.25).expect(201)).body.data).toMatchObject({ status: 'PAID', balance: 0, overdue: false });
    await pay(1).expect(409);
  });

  it('never overpays when payments arrive together', async () => {
    const res = await admin
      .post('/api/fees')
      .send({ studentId: world.s2.id, semester: 1, title: 'Race', amount: 100, dueDate: dayFromNow(3) })
      .expect(201);
    id = res.body.data.id;
    await Promise.all([pay(60), pay(60), pay(60)]);
    expect((await admin.get(`/api/fees/${id}`)).body.data).toMatchObject({ paid: 60, balance: 40, status: 'PARTIAL' });
  });

  it('bills a semester once per student', async () => {
    const structure = await admin
      .post('/api/fees/structures')
      .send({ programId: world.programA.id, semester: 1, title: 'Lab', amount: 50 })
      .expect(201);
    const url = `/api/fees/structures/${structure.body.data.id}/generate`;
    const generate = async () =>
      (await admin.post(url).send({ dueDate: dayFromNow(10) }).expect(201)).body.data.created;
    expect(await generate()).toBe(2);
    expect(await generate()).toBe(0);
  });

  it('shows students only their own fees and totals', async () => {
    const mine = (await student.get('/api/fees').expect(200)).body;
    expect(mine.meta.total).toBe(2);
    expect(mine.totals).toMatchObject({ billed: 1050.5, paid: 1000.5, outstanding: 50 });
    await student.get(`/api/fees/${id}`).expect(404);
    expect((await student.get('/api/fees/payments')).body.meta.total).toBe(2);
    await student.post(`/api/fees/${id}/payments`).send({}).expect(403);
  });

  it('sends reminders for invoices due within a week', async () => {
    expect((await admin.post('/api/fees/reminders').send({}).expect(200)).body.data.sent).toBe(1);
  });
});

describe('examinations', () => {
  let id: number;
  const marks = (a: number | null, b: number | null) => ({
    results: [
      { studentId: world.s1.id, marksObtained: a },
      { studentId: world.s2.id, marksObtained: b },
    ],
  });
  const exam = (over = {}) => ({
    courseId: world.courseA.id,
    title: 'Midterm',
    type: 'MIDTERM',
    examDate: instantFromNow(-1),
    durationMinutes: 60,
    maxMarks: 50,
    ...over,
  });

  it('schedules an exam for the teacher’s own course only', async () => {
    id = (await teacher.post('/api/exams').send(exam()).expect(201)).body.data.id;
    await otherTeacher.post('/api/exams').send(exam()).expect(403);
    await otherTeacher.get(`/api/exams/${id}`).expect(404);
    await teacher.post(`/api/exams/${id}/publish`).expect(409);
  });

  it('validates marks and calculates grades', async () => {
    const url = `/api/exams/${id}/results`;
    const over = await teacher.put(url).send(marks(51, 20)).expect(400);
    expect(over.body.error.fields).toHaveProperty(`student-${world.s1.id}`);
    await teacher.put(url).send(marks(-1, 20)).expect(400);
    const saved = (await teacher.put(url).send(marks(45, 20)).expect(200)).body.data;
    expect(saved.sheet.map((s: { grade: string }) => s.grade)).toEqual(['A+', 'F']);
    expect(saved.stats).toMatchObject({ marked: 2, average: 65, passRate: 50 });
    await teacher.patch(`/api/exams/${id}`).send({ maxMarks: 40 }).expect(400);
  });

  it('keeps results hidden until they are published, then locks them', async () => {
    const results = async (who: Client) => (await who.get('/api/exams/my-results').expect(200)).body.data;
    expect((await results(student)).exams).toHaveLength(0);
    await teacher.post(`/api/exams/${id}/publish`).expect(200);
    expect(await results(student)).toMatchObject({ gpa: 4, exams: [{ grade: 'A+' }] });
    expect((await results(student3)).exams).toHaveLength(0);
    await teacher.put(`/api/exams/${id}/results`).send(marks(10, 10)).expect(409);
    await teacher.post(`/api/exams/${id}/withdraw`).expect(200);
    expect((await results(student)).exams).toHaveLength(0);
    await teacher.put(`/api/exams/${id}/results`).send(marks(40, null)).expect(200);
    expect(await prisma.examinationResult.count()).toBe(1);
  });

  it('does not accept marks before the exam takes place', async () => {
    const future = await admin
      .post('/api/exams')
      .send(exam({ title: 'Final', examDate: instantFromNow(5) }))
      .expect(201);
    await admin.put(`/api/exams/${future.body.data.id}/results`).send(marks(1, 1)).expect(409);
    await admin.delete(`/api/exams/${future.body.data.id}`).expect(204);
    await admin.delete(`/api/exams/${id}`).expect(409);
  });
});

describe('assignments', () => {
  let id: number;
  let submissionId: number;
  const pdf = Buffer.from('%PDF-1.4 test');

  it('creates an assignment with an attachment that enrolled students can download', async () => {
    const res = await teacher
      .post('/api/assignments')
      .field({
        courseId: world.courseA.id,
        title: 'Essay',
        description: 'Write it',
        dueDate: instantFromNow(2),
        maxMarks: 10,
      })
      .attach('file', pdf, 'Bríef.pdf')
      .expect(201);
    id = res.body.data.id;
    expect(res.body.data).toMatchObject({ attachmentName: 'Bríef.pdf', hasAttachment: true });
    expect(JSON.stringify(res.body)).not.toContain('attachmentKey');
    const file = await student.get(`/api/assignments/${id}/attachment`).buffer().expect(200);
    expect(file.headers['content-disposition']).toMatch(/^attachment/);
    expect(file.body.toString()).toBe(pdf.toString());
    await student3.get(`/api/assignments/${id}/attachment`).expect(404);
  });

  it('refuses unsafe, disguised and oversized files', async () => {
    const send = (data: Buffer, name: string) =>
      student.post(`/api/assignments/${id}/submission`).attach('file', data, name);
    await send(Buffer.from('<script>'), 'page.html').expect(400);
    await send(Buffer.from('MZ program'), 'report.pdf').expect(400);
    await send(Buffer.alloc(1024 * 1024 + 1, 0x25), 'big.pdf').expect(413);
    await student.post(`/api/assignments/${id}/submission`).send({ content: '' }).expect(400);
  });

  it('lets students submit and replace work, privately', async () => {
    const url = `/api/assignments/${id}/submission`;
    await student.post(url).field('content', 'Draft').expect(201);
    const res = await student.post(url).field('content', 'Done').attach('file', pdf, '../../evil.pdf').expect(201);
    submissionId = res.body.data.submission.id;
    expect(res.body.data.submission).toMatchObject({ content: 'Done', fileName: 'evil.pdf', isLate: false });
    expect(await prisma.assignmentSubmission.count()).toBe(1);
    await student3.post(url).field('content', 'x').expect(404);
    const fileUrl = `/api/assignments/submissions/${submissionId}/file`;
    const classmate = await client(app, world.s2.email);
    await classmate.get(fileUrl).expect(404);
    await teacher.get(fileUrl).expect(200);
    await otherTeacher.get(fileUrl).expect(404);
  });

  it('marks work with feedback, notifies the student, and locks the submission', async () => {
    const url = `/api/assignments/submissions/${submissionId}/grade`;
    await teacher.put(url).send({ marksObtained: 11 }).expect(400);
    await teacher.put(url).send({ marksObtained: null }).expect(400);
    await student.put(url).send({ marksObtained: 10 }).expect(403);
    await teacher.put(url).send({ marksObtained: 8.5, feedback: 'Good' }).expect(200);
    const seen = (await student.get(`/api/assignments/${id}`)).body.data.submission;
    expect(seen).toMatchObject({ marksObtained: 8.5, feedback: 'Good' });
    await student.post(`/api/assignments/${id}/submission`).field('content', 'late edit').expect(409);
    expect((await student.get('/api/notifications?search=marked')).body.meta.total).toBe(1);
    await teacher.delete(`/api/assignments/${id}`).expect(409);
  });

  it('enforces the deadline unless late work is allowed', async () => {
    const submitTo = async (allowLate: boolean) => {
      const past = await prisma.assignment.create({
        data: {
          courseId: world.courseA.id,
          title: 'Old',
          description: 'd',
          dueDate: new Date(Date.now() - 1000),
          maxMarks: 5,
          allowLate,
        },
      });
      return student.post(`/api/assignments/${past.id}/submission`).field('content', 'x');
    };
    expect((await submitTo(false)).status).toBe(409);
    const late = await submitTo(true);
    expect(late.status).toBe(201);
    expect(late.body.data.submission.isLate).toBe(true);
  });
});

describe('notifications', () => {
  it('delivers announcements to the right audience', async () => {
    const send = (who: Client, over = {}) =>
      who.post('/api/announcements').send({ title: 'Hello', message: 'Text', audience: 'ALL', ...over });
    const all = await send(admin).expect(201);
    expect(all.body.data.recipients).toBe(5);
    const dept = await send(admin, { audience: 'DEPARTMENT', departmentId: world.deptB.id }).expect(201);
    expect(dept.body.data.recipients).toBe(2);
    const course = await send(teacher, { audience: 'COURSE', courseId: world.courseA.id }).expect(201);
    expect(course.body.data.recipients).toBe(2);
    await send(teacher).expect(403);
    await send(teacher, { audience: 'COURSE', courseId: world.courseB.id }).expect(403);
    await teacher.delete(`/api/announcements/${all.body.data.id}`).expect(404);
    await send(student).expect(403);
  });

  it('tracks read state per person', async () => {
    const list = (await student3.get('/api/notifications')).body;
    const unread = async () => (await student3.get('/api/notifications/unread-count')).body.data.unread;
    expect(await unread()).toBe(list.meta.total);
    await student3.post(`/api/notifications/${list.data[0].id}/read`).expect(204);
    expect(await unread()).toBe(list.meta.total - 1);
    await student.post(`/api/notifications/${list.data[0].id}/read`).expect(404);
    await student3.post('/api/notifications/read-all').expect(204);
    expect(await unread()).toBe(0);
  });
});

describe('reports and dashboards', () => {
  it.each(['enrollment', 'attendance', 'fees', 'payments', 'results', 'courses', 'departments'])(
    'builds the %s report as JSON and CSV',
    async (type) => {
      if (type === 'results') await prisma.examination.updateMany({ data: { isPublished: true } });
      const json = (await admin.get(`/api/reports/${type}`).expect(200)).body.data;
      expect(json.rows.length).toBeGreaterThan(0);
      for (const row of json.rows) for (const c of json.columns) expect(row).toHaveProperty(c.key);
      const csv = await admin.get(`/api/reports/${type}?format=csv`).expect(200);
      expect(csv.headers['content-type']).toContain('text/csv');
      expect(csv.headers['content-disposition']).toContain(`${type}-report-`);
      expect(csv.text.trim().split('\r\n')).toHaveLength(json.rows.length + 1);
    },
  );

  it('applies date filters', async () => {
    const res = await admin
      .get(`/api/reports/payments?from=${dayFromNow(-10)}&to=${dayFromNow(-5)}`)
      .expect(200);
    expect(res.body.data.rows).toHaveLength(0);
    await admin.get('/api/reports/unknown').expect(400);
  });

  it('counts real records on the admin dashboard', async () => {
    const data = (await admin.get('/api/dashboard').expect(200)).body.data;
    expect(data.totals).toEqual({ students: 3, activeStudents: 3, teachers: 2, courses: 2, departments: 2 });
    expect(data.fees).toMatchObject({ billed: 1200.5, paid: 1060.5, outstanding: 140 });
    expect(data.attendance.total).toBe(4);
    expect(data.recentActivities.length).toBeGreaterThan(0);
  });

  it('records payments in the audit log', async () => {
    const res = await admin.get('/api/audit-logs?search=PAYMENT').expect(200);
    expect(res.body.meta.total).toBe(3);
  });
});
