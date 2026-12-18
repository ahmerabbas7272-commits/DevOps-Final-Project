import type { z } from 'zod';
import { prisma } from '../config/prisma';
import type { Column } from '../utils/csv';
import { emptyTally, tally, tallyBy } from '../utils/attendance';
import { dateColumnRange, instantRange, isoDay, localDate } from '../utils/dates';
import { gradeFor, percentage } from '../utils/grades';
import { skipTake, toPage } from '../utils/http';
import type * as v from '../validators';
import { presentFee } from './fee.service';

type Filters = Omit<z.output<typeof v.reportQuery>, 'format'>;
type Row = Record<string, string | number | null>;

export interface Report {
  title: string;
  /** Explains which date the from/to filter applies to. */
  dateField: string;
  columns: Column[];
  rows: Row[];
  summary: { label: string; value: number; format?: 'money' | 'percent' }[];
}

const columns = (defs: Record<string, string>): Column[] => Object.entries(defs).map(([key, label]) => ({ key, label }));
const total = (rows: Row[], key: string) => rows.reduce((sum, r) => sum + Number(r[key] ?? 0), 0);

const enrollment = async (f: Filters): Promise<Report> => {
  const students = await prisma.student.findMany({
    where: {
      enrollmentDate: dateColumnRange(f.from, f.to),
      ...(f.departmentId && { program: { departmentId: f.departmentId } }),
      ...(f.courseId && { enrollments: { some: { courseId: f.courseId, status: 'ENROLLED' } } }),
    },
    include: { user: true, program: { include: { department: true } } },
    orderBy: [{ enrollmentDate: 'desc' }, { studentNo: 'asc' }],
  });
  const rows = students.map((s) => ({
    studentNo: s.studentNo,
    name: s.user.fullName,
    email: s.user.email,
    department: s.program.department.name,
    program: s.program.code,
    semester: s.semester,
    enrolled: isoDay(s.enrollmentDate),
    status: s.user.status,
  }));
  return {
    title: 'Student enrollment',
    dateField: 'Enrollment date',
    columns: columns({
      studentNo: 'Student ID',
      name: 'Name',
      email: 'Email',
      department: 'Department',
      program: 'Program',
      semester: 'Semester',
      enrolled: 'Enrolled on',
      status: 'Status',
    }),
    rows,
    summary: [
      { label: 'Students', value: rows.length },
      { label: 'Active', value: rows.filter((r) => r.status === 'ACTIVE').length },
      { label: 'Not active', value: rows.filter((r) => r.status !== 'ACTIVE').length },
    ],
  };
};

const attendance = async (f: Filters): Promise<Report> => {
  const groups = await prisma.attendance.groupBy({
    by: ['studentId', 'courseId', 'status'],
    where: {
      date: dateColumnRange(f.from, f.to),
      courseId: f.courseId,
      ...(f.departmentId && { course: { departmentId: f.departmentId } }),
    },
    _count: { _all: true },
  });
  const [students, courses] = await Promise.all([
    prisma.student.findMany({
      where: { id: { in: [...new Set(groups.map((g) => g.studentId))] } },
      select: { id: true, studentNo: true, user: { select: { fullName: true } } },
    }),
    prisma.course.findMany({ select: { id: true, code: true, name: true } }),
  ]);
  const studentById = new Map(students.map((s) => [s.id, s]));
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const rows = [...tallyBy(groups, (g) => `${g.courseId}|${g.studentId}`)]
    .map(([key, t]) => {
      const [courseId, studentId] = key.split('|').map(Number);
      const student = studentById.get(studentId)!;
      const course = courseById.get(courseId)!;
      return {
        studentNo: student.studentNo,
        name: student.user.fullName,
        course: course.code,
        courseName: course.name,
        ...t,
      };
    })
    .sort((a, b) => a.course.localeCompare(b.course) || a.studentNo.localeCompare(b.studentNo));
  const overall = tally(groups);
  return {
    title: 'Attendance',
    dateField: 'Class date',
    columns: columns({
      studentNo: 'Student ID',
      name: 'Name',
      course: 'Course',
      courseName: 'Course name',
      total: 'Classes',
      present: 'Present',
      late: 'Late',
      absent: 'Absent',
      percentage: 'Attendance %',
    }),
    rows,
    summary: [
      { label: 'Marks recorded', value: overall.total },
      { label: 'Overall attendance', value: overall.percentage, format: 'percent' },
      { label: 'Below 75%', value: rows.filter((r) => r.percentage < 75).length },
    ],
  };
};

const fees = async (f: Filters): Promise<Report> => {
  const records = await prisma.feeRecord.findMany({
    where: {
      dueDate: dateColumnRange(f.from, f.to),
      ...(f.departmentId && { student: { program: { departmentId: f.departmentId } } }),
    },
    include: {
      payments: true,
      student: { include: { user: true, program: { include: { department: true } } } },
    },
    orderBy: [{ dueDate: 'desc' }, { invoiceNo: 'asc' }],
  });
  const rows = records.map((record) => {
    const r = presentFee(record);
    return {
      invoiceNo: r.invoiceNo,
      studentNo: r.student.studentNo,
      name: r.student.user.fullName,
      department: r.student.program.department.code,
      title: r.title,
      dueDate: isoDay(r.dueDate),
      amount: Number(r.amount),
      paid: Number(r.paid),
      balance: Number(r.balance),
      status: r.overdue ? 'OVERDUE' : r.status,
    };
  });
  return {
    title: 'Fee invoices and balances',
    dateField: 'Due date',
    columns: columns({
      invoiceNo: 'Invoice',
      studentNo: 'Student ID',
      name: 'Name',
      department: 'Department',
      title: 'Fee',
      dueDate: 'Due on',
      amount: 'Amount',
      paid: 'Paid',
      balance: 'Balance',
      status: 'Status',
    }),
    rows,
    summary: [
      { label: 'Billed', value: total(rows, 'amount'), format: 'money' },
      { label: 'Collected', value: total(rows, 'paid'), format: 'money' },
      { label: 'Outstanding', value: total(rows, 'balance'), format: 'money' },
    ],
  };
};

const payments = async (f: Filters): Promise<Report> => {
  const list = await prisma.feePayment.findMany({
    where: {
      paidAt: dateColumnRange(f.from, f.to),
      ...(f.departmentId && { feeRecord: { student: { program: { departmentId: f.departmentId } } } }),
    },
    include: {
      receivedBy: true,
      feeRecord: { include: { student: { include: { user: true } } } },
    },
    orderBy: [{ paidAt: 'desc' }, { receiptNo: 'desc' }],
  });
  const rows = list.map((p) => ({
    receiptNo: p.receiptNo,
    paidAt: isoDay(p.paidAt),
    invoiceNo: p.feeRecord.invoiceNo,
    studentNo: p.feeRecord.student.studentNo,
    name: p.feeRecord.student.user.fullName,
    method: p.method.replace('_', ' '),
    reference: p.reference,
    amount: Number(p.amount),
    receivedBy: p.receivedBy?.fullName ?? null,
  }));
  return {
    title: 'Fee collection',
    dateField: 'Payment date',
    columns: columns({
      receiptNo: 'Receipt',
      paidAt: 'Paid on',
      invoiceNo: 'Invoice',
      studentNo: 'Student ID',
      name: 'Name',
      method: 'Method',
      reference: 'Reference',
      amount: 'Amount',
      receivedBy: 'Received by',
    }),
    rows,
    summary: [
      { label: 'Payments', value: rows.length },
      { label: 'Collected', value: total(rows, 'amount'), format: 'money' },
      {
        label: 'Average payment',
        value: rows.length ? Math.round(total(rows, 'amount') / rows.length) : 0,
        format: 'money',
      },
    ],
  };
};

const results = async (f: Filters): Promise<Report> => {
  const list = await prisma.examinationResult.findMany({
    where: {
      examination: {
        isPublished: true,
        examDate: instantRange(f.from, f.to),
        courseId: f.courseId,
        ...(f.departmentId && { course: { departmentId: f.departmentId } }),
      },
    },
    include: { examination: { include: { course: true } }, student: { include: { user: true } } },
    orderBy: [{ examination: { examDate: 'desc' } }, { student: { studentNo: 'asc' } }],
  });
  const rows = list.map(({ examination: exam, student, marksObtained }) => {
    const percent = percentage(Number(marksObtained), exam.maxMarks);
    return {
      examDate: localDate(exam.examDate),
      course: exam.course.code,
      exam: exam.title,
      studentNo: student.studentNo,
      name: student.user.fullName,
      marks: Number(marksObtained),
      maximum: exam.maxMarks,
      percentage: percent,
      grade: gradeFor(percent).grade,
      outcome: gradeFor(percent).passed ? 'PASS' : 'FAIL',
    };
  });
  return {
    title: 'Examination results',
    dateField: 'Examination date',
    columns: columns({
      examDate: 'Date',
      course: 'Course',
      exam: 'Examination',
      studentNo: 'Student ID',
      name: 'Name',
      marks: 'Marks',
      maximum: 'Out of',
      percentage: 'Percentage',
      grade: 'Grade',
      outcome: 'Outcome',
    }),
    rows,
    summary: [
      { label: 'Published results', value: rows.length },
      {
        label: 'Average score',
        value: rows.length ? Math.round((total(rows, 'percentage') / rows.length) * 10) / 10 : 0,
        format: 'percent',
      },
      {
        label: 'Pass rate',
        value: percentage(rows.filter((r) => r.outcome === 'PASS').length, rows.length),
        format: 'percent',
      },
    ],
  };
};

const courseEnrollment = async (f: Filters): Promise<Report> => {
  const list = await prisma.course.findMany({
    where: { id: f.courseId, departmentId: f.departmentId },
    include: {
      department: true,
      teachers: { include: { teacher: { include: { user: true } } } },
      enrollments: { where: { enrolledAt: instantRange(f.from, f.to) }, select: { status: true } },
    },
    orderBy: { code: 'asc' },
  });
  const rows = list.map((c) => ({
    code: c.code,
    name: c.name,
    department: c.department.name,
    semester: c.semester,
    creditHours: c.creditHours,
    teachers: c.teachers.map((t) => t.teacher.user.fullName).join('; '),
    enrolled: c.enrollments.filter((e) => e.status === 'ENROLLED').length,
    dropped: c.enrollments.filter((e) => e.status === 'DROPPED').length,
  }));
  return {
    title: 'Course enrollment',
    dateField: 'Course enrollment date',
    columns: columns({
      code: 'Code',
      name: 'Course',
      department: 'Department',
      semester: 'Semester',
      creditHours: 'Credit hours',
      teachers: 'Teachers',
      enrolled: 'Enrolled',
      dropped: 'Dropped',
    }),
    rows,
    summary: [
      { label: 'Courses', value: rows.length },
      { label: 'Enrollments', value: total(rows, 'enrolled') },
      { label: 'Average per course', value: rows.length ? Math.round(total(rows, 'enrolled') / rows.length) : 0 },
    ],
  };
};

const departments = async (f: Filters): Promise<Report> => {
  const range = dateColumnRange(f.from, f.to);
  const [list, marks, paid] = await Promise.all([
    prisma.department.findMany({
      where: { id: f.departmentId },
      include: {
        programs: { include: { _count: { select: { students: true } } } },
        courses: { select: { id: true } },
        _count: { select: { teachers: true } },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.attendance.groupBy({ by: ['courseId', 'status'], where: { date: range }, _count: { _all: true } }),
    prisma.feePayment.findMany({
      where: { paidAt: range },
      select: { amount: true, feeRecord: { select: { student: { select: { program: { select: { departmentId: true } } } } } } },
    }),
  ]);
  const rows = list.map((d) => {
    const courseIds = new Set(d.courses.map((c) => c.id));
    const own = marks.filter((m) => courseIds.has(m.courseId));
    const attended = own.length ? tally(own) : emptyTally();
    return {
      code: d.code,
      name: d.name,
      programs: d.programs.length,
      students: d.programs.reduce((sum, p) => sum + p._count.students, 0),
      teachers: d._count.teachers,
      courses: d.courses.length,
      attendance: attended.percentage,
      collected: paid
        .filter((p) => p.feeRecord.student.program.departmentId === d.id)
        .reduce((sum, p) => sum + Number(p.amount), 0),
    };
  });
  return {
    title: 'Department statistics',
    dateField: 'Attendance and payment dates',
    columns: columns({
      code: 'Code',
      name: 'Department',
      programs: 'Programs',
      students: 'Students',
      teachers: 'Teachers',
      courses: 'Courses',
      attendance: 'Attendance %',
      collected: 'Fees collected',
    }),
    rows,
    summary: [
      { label: 'Departments', value: rows.length },
      { label: 'Students', value: total(rows, 'students') },
      { label: 'Fees collected', value: total(rows, 'collected'), format: 'money' },
    ],
  };
};

const BUILDERS: Record<v.ReportType, (filters: Filters) => Promise<Report>> = {
  enrollment,
  attendance,
  fees,
  payments,
  results,
  courses: courseEnrollment,
  departments,
};

export const buildReport = (type: v.ReportType, filters: Filters) => BUILDERS[type](filters);

export const listAuditLogs = async (q: z.output<typeof v.auditQuery>) => {
  const where = {
    createdAt: instantRange(q.from, q.to),
    ...(q.search && {
      OR: [
        { summary: { contains: q.search } },
        { action: { contains: q.search } },
        { entity: { contains: q.search } },
        { user: { fullName: { contains: q.search } } },
      ],
    }),
  };
  const [rows, count] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { fullName: true, role: true } } },
      orderBy: { id: 'desc' },
      ...skipTake(q),
    }),
    prisma.auditLog.count({ where }),
  ]);
  return toPage(rows, count, q);
};
