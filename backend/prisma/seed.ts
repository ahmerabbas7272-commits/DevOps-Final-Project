import type { AttendanceStatus, DayOfWeek, PaymentMethod } from '@prisma/client';
import { prisma } from '../src/config/prisma';
import { addDays, isoDay, today, weekdayOf } from '../src/utils/dates';
import { hashPassword } from '../src/utils/passwords';
import { nextNumber, nextNumbers } from '../src/utils/sequence';

/*
 * Demo data for a fresh database.
 * It runs on every start, but does nothing once any user exists, so real records are never touched.
 */

const PASSWORDS = { admin: 'Admin@123', teacher: 'Teacher@123', student: 'Student@123' };

// A small seeded generator, so every fresh install gets the same demo data.
let state = 20_261_218;
const random = () => {
  state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
  return state / 2_147_483_648;
};
const between = (min: number, max: number) => Math.floor(random() * (max - min + 1)) + min;

const DEPARTMENTS = [
  { code: 'CS', name: 'Computer Science', description: 'Software, data and computing systems.', program: { code: 'BSCS', name: 'BS Computer Science' }, fee: 95_000 },
  { code: 'SE', name: 'Software Engineering', description: 'Design, construction and quality of software products.', program: { code: 'BSSE', name: 'BS Software Engineering' }, fee: 92_000 },
  { code: 'BBA', name: 'Business Administration', description: 'Management, finance and marketing.', program: { code: 'BBA-H', name: 'Bachelor of Business Administration' }, fee: 80_000 },
  { code: 'EE', name: 'Electrical Engineering', description: 'Power, electronics and communication systems.', program: { code: 'BSEE', name: 'BS Electrical Engineering' }, fee: 98_000 },
];

const TEACHERS = [
  { fullName: 'Dr. Ayesha Siddiqui', email: 'teacher@susms.edu', department: 'CS', designation: 'Associate Professor', qualification: 'PhD Computer Science' },
  { fullName: 'Dr. Bilal Hashmi', email: 'bilal.hashmi@susms.edu', department: 'SE', designation: 'Assistant Professor', qualification: 'PhD Software Engineering' },
  { fullName: 'Sana Mirza', email: 'sana.mirza@susms.edu', department: 'BBA', designation: 'Senior Lecturer', qualification: 'MBA Finance' },
  { fullName: 'Dr. Usman Tariq', email: 'usman.tariq@susms.edu', department: 'EE', designation: 'Professor', qualification: 'PhD Electrical Engineering' },
  { fullName: 'Hira Qureshi', email: 'hira.qureshi@susms.edu', department: 'CS', designation: 'Lecturer', qualification: 'MS Data Science' },
];

type Slot = [DayOfWeek, string, string, string];
const COURSES: {
  code: string; name: string; department: string; semester: number; creditHours: number; teacher: number; slots: Slot[]; description: string;
}[] = [
  { code: 'CS-101', name: 'Programming Fundamentals', department: 'CS', semester: 1, creditHours: 4, teacher: 0, description: 'Problem solving, control flow, functions and arrays.', slots: [['MONDAY', '09:00', '10:30', 'LAB-1'], ['WEDNESDAY', '09:00', '10:30', 'LAB-1']] },
  { code: 'CS-301', name: 'Database Systems', department: 'CS', semester: 3, creditHours: 3, teacher: 0, description: 'Relational design, SQL, transactions and indexing.', slots: [['TUESDAY', '09:00', '10:30', 'R-201'], ['THURSDAY', '09:00', '10:30', 'R-201']] },
  { code: 'SE-201', name: 'Software Requirements Engineering', department: 'SE', semester: 1, creditHours: 3, teacher: 1, description: 'Eliciting, analysing and documenting requirements.', slots: [['MONDAY', '11:00', '12:30', 'R-202'], ['WEDNESDAY', '11:00', '12:30', 'R-202']] },
  { code: 'SE-305', name: 'Web Engineering', department: 'SE', semester: 3, creditHours: 3, teacher: 4, description: 'Modern web applications from interface to database.', slots: [['TUESDAY', '11:00', '12:30', 'LAB-2'], ['THURSDAY', '11:00', '12:30', 'LAB-2']] },
  { code: 'BBA-110', name: 'Principles of Management', department: 'BBA', semester: 1, creditHours: 3, teacher: 2, description: 'Planning, organising, leading and controlling.', slots: [['MONDAY', '13:30', '15:00', 'R-105'], ['WEDNESDAY', '13:30', '15:00', 'R-105']] },
  { code: 'BBA-320', name: 'Financial Accounting', department: 'BBA', semester: 3, creditHours: 3, teacher: 2, description: 'Recording, reporting and interpreting financial data.', slots: [['TUESDAY', '13:30', '15:00', 'R-105'], ['THURSDAY', '13:30', '15:00', 'R-105']] },
  { code: 'EE-115', name: 'Circuit Analysis', department: 'EE', semester: 1, creditHours: 4, teacher: 3, description: 'Resistive, capacitive and inductive circuits.', slots: [['MONDAY', '15:15', '16:45', 'LAB-3'], ['FRIDAY', '09:00', '10:30', 'LAB-3']] },
  { code: 'EE-330', name: 'Digital Logic Design', department: 'EE', semester: 3, creditHours: 3, teacher: 3, description: 'Combinational and sequential logic.', slots: [['TUESDAY', '15:15', '16:45', 'LAB-3'], ['FRIDAY', '11:00', '12:30', 'LAB-3']] },
];

const STUDENT_NAMES = [
  'Ali Raza', 'Fatima Noor', 'Hamza Khalid', 'Zainab Ahmed', 'Omar Farooq', 'Maryam Iqbal', 'Saad Malik', 'Iqra Javed',
  'Taha Hussain', 'Noor Fatima', 'Danish Ali', 'Areeba Shah', 'Hassan Nawaz', 'Laiba Aslam', 'Fahad Mehmood', 'Mahnoor Khan',
  'Ibrahim Yousaf', 'Sadia Rehman', 'Junaid Akram', 'Amna Riaz', 'Shahzaib Butt', 'Kinza Waheed', 'Rayyan Sheikh', 'Hafsa Saleem',
  'Moiz Anwar', 'Eman Zahid', 'Arslan Ghani', 'Rabia Nadeem', 'Waleed Asif', 'Nimra Shafiq',
];
const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Faisalabad', 'Multan', 'Rawalpindi'];

const instantAt = (daysFromNow: number, hourUtc: number) =>
  new Date(addDays(today(), daysFromNow).getTime() + hourUtc * 3_600_000);

const seed = async () => {
  if (await prisma.user.count()) {
    console.log('Seed skipped: the database already contains data.');
    return;
  }
  const [adminHash, teacherHash, studentHash] = await Promise.all(Object.values(PASSWORDS).map(hashPassword));

  // One transaction: an interrupted seed leaves an empty database, never half the demo data.
  await prisma.$transaction(
    async (tx) => {
      const admin = await tx.user.create({
        data: { email: 'admin@susms.edu', passwordHash: adminHash, role: 'ADMIN', fullName: 'System Administrator', phone: '+92 300 1112233', address: 'Administration Block' },
      });

      const departments = new Map<string, { id: number; programId: number; fee: number }>();
      for (const { program, fee, ...data } of DEPARTMENTS) {
        const created = await tx.department.create({
          data: { ...data, programs: { create: { ...program, totalSemesters: 8 } } },
          include: { programs: true },
        });
        departments.set(data.code, { id: created.id, programId: created.programs[0].id, fee });
      }

      const teachers: { id: number; userId: number }[] = [];
      for (const [i, t] of TEACHERS.entries()) {
        const user = await tx.user.create({
          data: {
            email: t.email,
            passwordHash: teacherHash,
            role: 'TEACHER',
            fullName: t.fullName,
            phone: `+92 321 55500${10 + i}`,
            address: `Faculty Residence ${i + 1}, ${CITIES[i]}`,
            teacher: {
              create: {
                employeeNo: await nextNumber(tx, 'EMP'),
                departmentId: departments.get(t.department)!.id,
                designation: t.designation,
                qualification: t.qualification,
                joiningDate: addDays(today(), -365 * (i + 2)),
              },
            },
          },
          include: { teacher: true },
        });
        teachers.push({ id: user.teacher!.id, userId: user.id });
      }

      const courses: { id: number; code: string; name: string; department: string; semester: number; teacherUserId: number; days: DayOfWeek[] }[] = [];
      for (const c of COURSES) {
        const teacherId = teachers[c.teacher].id;
        const created = await tx.course.create({
          data: {
            code: c.code,
            name: c.name,
            description: c.description,
            creditHours: c.creditHours,
            semester: c.semester,
            departmentId: departments.get(c.department)!.id,
            teachers: { create: { teacherId } },
            timetables: {
              create: c.slots.map(([dayOfWeek, startTime, endTime, room]) => ({ dayOfWeek, startTime, endTime, room, teacherId })),
            },
          },
        });
        courses.push({ id: created.id, code: c.code, name: c.name, department: c.department, semester: c.semester, teacherUserId: teachers[c.teacher].userId, days: c.slots.map(([d]) => d) });
      }

      // ---------- Students ----------
      const studentNos = await nextNumbers(tx, 'STU', STUDENT_NAMES.length);
      const students: { id: number; userId: number; semester: number; department: string; ability: number; active: boolean; fullName: string }[] = [];
      for (const [i, fullName] of STUDENT_NAMES.entries()) {
        const department = DEPARTMENTS[i % 4].code;
        const semester = Math.floor(i / 4) % 2 === 0 ? 1 : 3;
        const active = i !== 22 && i !== 27;
        const user = await tx.user.create({
          data: {
            email: i === 0 ? 'student@susms.edu' : `${fullName.toLowerCase().replace(' ', '.')}@student.susms.edu`,
            passwordHash: studentHash,
            role: 'STUDENT',
            fullName,
            phone: `+92 333 44400${String(i + 10)}`,
            address: `House ${between(1, 240)}, Street ${between(1, 30)}, ${CITIES[i % CITIES.length]}`,
            status: active ? 'ACTIVE' : 'INACTIVE',
            student: {
              create: {
                studentNo: studentNos[i],
                programId: departments.get(department)!.programId,
                semester,
                enrollmentDate: addDays(today(), semester === 1 ? -between(50, 110) : -between(115, 165)),
              },
            },
          },
          include: { student: true },
        });
        students.push({ id: user.student!.id, userId: user.id, semester, department, ability: 0.55 + random() * 0.4, active, fullName });
      }

      // Every student takes their department's course for the semester, plus two from other departments.
      const enrolled = new Map<number, typeof students>(courses.map((c) => [c.id, []]));
      for (const [i, student] of students.entries()) {
        const sameSemester = courses.filter((c) => c.semester === student.semester);
        const own = sameSemester.findIndex((c) => c.department === student.department);
        for (const offset of [0, 1, i % 3 === 0 ? 3 : 2]) {
          enrolled.get(sameSemester[(own + offset) % sameSemester.length].id)!.push(student);
        }
      }
      await tx.courseEnrollment.createMany({
        data: courses.flatMap((c) => enrolled.get(c.id)!.map((s) => ({ courseId: c.id, studentId: s.id, enrolledAt: instantAt(-between(44, 50), 6) }))),
      });

      // ---------- Attendance: every scheduled class in the last six weeks ----------
      const attendance: { courseId: number; studentId: number; date: Date; status: AttendanceStatus; markedById: number }[] = [];
      for (let ago = 42; ago >= 1; ago--) {
        const date = addDays(today(), -ago);
        const weekday = weekdayOf(date);
        for (const course of courses.filter((c) => weekday && c.days.includes(weekday))) {
          for (const student of enrolled.get(course.id)!) {
            const roll = random();
            const presence = 0.66 + student.ability * 0.28;
            const status: AttendanceStatus = roll < presence ? 'PRESENT' : roll < presence + 0.05 ? 'LATE' : 'ABSENT';
            attendance.push({ courseId: course.id, studentId: student.id, date, status, markedById: course.teacherUserId });
          }
        }
      }
      await tx.attendance.createMany({ data: attendance });

      // ---------- Fees ----------
      for (const { programId, fee } of departments.values()) {
        await tx.feeStructure.createMany({
          data: [1, 2, 3, 4].map((semester) => ({ programId, semester, title: `Semester ${semester} Tuition Fee`, amount: fee })),
        });
      }
      const invoiceNos = await nextNumbers(tx, 'INV', students.length * 2);
      const methods: PaymentMethod[] = ['BANK_TRANSFER', 'CASH', 'CHEQUE', 'CARD'];
      const payments: { feeRecordId: number; amount: number; method: PaymentMethod; paidAt: Date; reference: string | null }[] = [];
      for (const [i, student] of students.entries()) {
        const fee = departments.get(student.department)!.fee;
        const plan = [1, 0, 2, 1, 1, 0, 1, 2, 1, 1][i % 10]; // 0 unpaid, 1 paid, 2 part paid
        const tuition = await tx.feeRecord.create({
          data: {
            invoiceNo: invoiceNos[i * 2],
            studentId: student.id,
            semester: student.semester,
            title: `Semester ${student.semester} Tuition Fee`,
            amount: fee,
            dueDate: addDays(today(), i % 10 === 5 ? -12 : 18),
            status: plan === 1 ? 'PAID' : plan === 2 ? 'PARTIAL' : 'UNPAID',
          },
        });
        if (plan) {
          const method = methods[i % 4];
          payments.push({
            feeRecordId: tuition.id,
            amount: plan === 1 ? fee : fee / 2,
            method,
            paidAt: addDays(today(), -between(2, 75)),
            reference: method === 'CASH' ? null : `TXN-${between(100_000, 999_999)}`,
          });
        }
        const services = await tx.feeRecord.create({
          data: {
            invoiceNo: invoiceNos[i * 2 + 1],
            studentId: student.id,
            semester: student.semester,
            title: 'Library and Lab Charges',
            amount: 7_500,
            dueDate: addDays(today(), -40),
            status: i % 6 === 0 ? 'UNPAID' : 'PAID',
          },
        });
        if (i % 6) {
          payments.push({ feeRecordId: services.id, amount: 7_500, method: 'CASH', paidAt: addDays(today(), -between(41, 130)), reference: null });
        }
      }
      payments.sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
      const receiptNos = await nextNumbers(tx, 'RCP', payments.length);
      await tx.feePayment.createMany({
        data: payments.map((p, i) => ({ ...p, receiptNo: receiptNos[i], receivedById: admin.id })),
      });

      // ---------- Examinations ----------
      for (const [i, course] of courses.entries()) {
        const exams = [
          { title: 'Quiz 1', type: 'QUIZ' as const, maxMarks: 20, durationMinutes: 30, examDate: instantAt(-30 + (i % 4), 5), published: true, marked: true },
          { title: 'Midterm Examination', type: 'MIDTERM' as const, maxMarks: 50, durationMinutes: 90, examDate: instantAt(-14 + (i % 4), 5), published: i % 4 !== 1, marked: true },
          { title: 'Final Examination', type: 'FINAL' as const, maxMarks: 100, durationMinutes: 180, examDate: instantAt(20 + i, 5), published: false, marked: false },
        ];
        for (const { published, marked, ...exam } of exams) {
          await tx.examination.create({
            data: {
              ...exam,
              courseId: course.id,
              room: exam.type === 'QUIZ' ? COURSES[i].slots[0][3] : 'MAIN HALL',
              createdById: course.teacherUserId,
              isPublished: published,
              publishedAt: published ? addDays(exam.examDate, 4) : null,
              results: marked
                ? {
                    create: enrolled.get(course.id)!.map((s) => ({
                      studentId: s.id,
                      marksObtained: Math.round(exam.maxMarks * Math.min(0.98, Math.max(0.3, s.ability + (random() - 0.5) * 0.24)) * 2) / 2,
                    })),
                  }
                : undefined,
            },
          });
        }
      }

      // ---------- Assignments ----------
      for (const [i, course] of courses.entries()) {
        const class_ = enrolled.get(course.id)!.filter((s) => s.active);
        await tx.assignment.create({
          data: {
            courseId: course.id,
            title: 'Assignment 1: Core concepts',
            description: `Summarise the main ideas covered so far in ${course.name}. Support each idea with one worked example of your own.\n\nLength: two to three pages.`,
            dueDate: instantAt(-8 + (i % 3), 18),
            maxMarks: 20,
            createdById: course.teacherUserId,
            submissions: {
              create: class_.filter((_, n) => n % 6 !== 5).map((s, n) => {
                const graded = n % 4 !== 3;
                return {
                  studentId: s.id,
                  content: `My summary of the core concepts in ${course.name}, with a worked example for each topic.`,
                  submittedAt: instantAt(-10 + (i % 3), 10),
                  marksObtained: graded ? Math.round(20 * s.ability) : null,
                  feedback: graded ? (s.ability > 0.8 ? 'Excellent work with clear examples.' : 'Good effort. Explain your examples in more detail.') : null,
                  gradedAt: graded ? instantAt(-4 + (i % 3), 9) : null,
                  gradedById: graded ? course.teacherUserId : null,
                };
              }),
            },
          },
        });
        await tx.assignment.create({
          data: {
            courseId: course.id,
            title: 'Assignment 2: Applied project',
            description: `Apply what you have learned in ${course.name} to a small project of your choice. Submit a short report that explains your approach, the result, and what you would improve.`,
            dueDate: instantAt(6 + i, 18),
            maxMarks: 30,
            allowLate: i % 2 === 0,
            createdById: course.teacherUserId,
          },
        });
      }

      // ---------- Announcements and notifications ----------
      const everyone = [...teachers.map((t) => t.userId), ...students.filter((s) => s.active).map((s) => s.userId)];
      const announce = async (title: string, message: string, audience: 'ALL' | 'STUDENTS', users: number[], daysAgo: number) => {
        const createdAt = instantAt(-daysAgo, 7);
        await tx.announcement.create({
          data: {
            title,
            message,
            audience,
            createdById: admin.id,
            createdAt,
            notifications: {
              createMany: {
                data: users.map((userId) => ({ userId, type: 'ANNOUNCEMENT' as const, title, message, createdAt, readAt: daysAgo > 5 ? addDays(createdAt, 1) : null })),
              },
            },
          },
        });
      };
      const activeStudents = students.filter((s) => s.active);
      await announce('Welcome to the new semester', 'Your courses, timetable, attendance and fees are all available here. Please check that your contact details are correct.', 'ALL', everyone, 40);
      await announce('Final examination schedule released', 'The final examination schedule is available under Examinations. Report any clash to your department within one week.', 'STUDENTS', activeStudents.map((s) => s.userId), 2);

      const unpaid = await tx.feeRecord.findMany({
        where: { status: { not: 'PAID' }, student: { user: { status: 'ACTIVE' } } },
        include: { student: true },
      });
      await tx.notification.createMany({
        data: [
          ...unpaid.map((f) => ({
            userId: f.student.userId,
            type: 'FEE' as const,
            title: 'Fee payment reminder',
            message: `${f.title} (${f.invoiceNo}) has a balance to pay. The due date is ${isoDay(f.dueDate)}.`,
            link: '/fees',
            createdAt: instantAt(-1, 6),
          })),
          ...courses.flatMap((c) =>
            enrolled.get(c.id)!.filter((s) => s.active).map((s) => ({
              userId: s.userId,
              type: 'ASSIGNMENT' as const,
              title: `${c.code}: new assignment`,
              message: `"Assignment 2: Applied project" has been posted for ${c.name}. It carries 30 marks.`,
              link: '/assignments',
              createdAt: instantAt(-3, 8),
            })),
          ),
        ],
      });

      // ---------- Audit trail ----------
      const latest = [...students].reverse().slice(0, 4);
      await tx.auditLog.createMany({
        data: [
          ...courses.slice(0, 3).map((c) => ({ userId: c.teacherUserId, action: 'PUBLISH', entity: 'Examination', entityId: null, summary: `Published results of Quiz 1 (${c.code})`, createdAt: instantAt(-25, 8) })),
          ...latest.map((s, i) => ({ userId: admin.id, action: 'CREATE', entity: 'Student', entityId: s.id, summary: `Registered ${s.fullName}`, createdAt: instantAt(-6 + i, 6) })),
          { userId: admin.id, action: 'CREATE', entity: 'Announcement', entityId: null, summary: 'Sent "Final examination schedule released" to all students', createdAt: instantAt(-2, 7) },
        ],
      });
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
  console.log('Seed complete: 1 admin, 5 teachers, 30 students, 4 departments, 8 courses.');
};

seed()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
