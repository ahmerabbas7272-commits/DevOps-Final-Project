import { prisma } from '../config/prisma';
import type { AuthUser } from '../types';
import { courseScope } from '../utils/access';
import { emptyTally, tally, tallyBy } from '../utils/attendance';
import { addDays, isoDay, today, weekdayOf } from '../utils/dates';
import { feeTotals, totalsWhere } from './fee.service';
import { summariseResults } from './exam.service';
import { listTimetable } from './timetable.service';

/** The last `count` months as YYYY-MM, oldest first. */
const recentMonths = (count: number) => {
  const now = today();
  return Array.from({ length: count }, (_, i) =>
    isoDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 1))).slice(0, 7),
  );
};

const todaysClasses = async (user: AuthUser) => {
  const weekday = weekdayOf(today());
  return weekday ? (await listTimetable(user, {})).filter((slot) => slot.dayOfWeek === weekday) : [];
};

const examSelect = {
  id: true,
  title: true,
  type: true,
  examDate: true,
  room: true,
  course: { select: { code: true, name: true } },
} as const;

export const adminDashboard = async () => {
  const months = recentMonths(6);
  const firstMonth = new Date(`${months[0]}-01T00:00:00.000Z`);
  const trendStart = addDays(today(), -29);

  const [
    totalStudents,
    activeStudents,
    totalTeachers,
    totalCourses,
    departments,
    attendanceByDay,
    fees,
    payments,
    feeStatus,
    registrations,
    recentStudents,
    activities,
    courses,
  ] = await Promise.all([
    prisma.student.count(),
    prisma.student.count({ where: { user: { status: 'ACTIVE' } } }),
    prisma.teacher.count(),
    prisma.course.count(),
    prisma.department.findMany({
      select: { code: true, name: true, programs: { select: { _count: { select: { students: true } } } } },
      orderBy: { code: 'asc' },
    }),
    prisma.attendance.groupBy({
      by: ['date', 'status'],
      where: { date: { gte: trendStart } },
      _count: { _all: true },
    }),
    totalsWhere({}),
    prisma.feePayment.findMany({ where: { paidAt: { gte: firstMonth } }, select: { paidAt: true, amount: true } }),
    prisma.feeRecord.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.student.findMany({ where: { enrollmentDate: { gte: firstMonth } }, select: { enrollmentDate: true } }),
    prisma.student.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5,
      select: {
        id: true,
        studentNo: true,
        enrollmentDate: true,
        user: { select: { fullName: true, status: true } },
        program: { select: { code: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { action: { notIn: ['LOGIN', 'LOGIN_FAILED'] } },
      orderBy: { id: 'desc' },
      take: 8,
      select: { id: true, action: true, entity: true, summary: true, createdAt: true, user: { select: { fullName: true } } },
    }),
    prisma.course.findMany({
      select: { code: true, name: true, _count: { select: { enrollments: { where: { status: 'ENROLLED' } } } } },
      orderBy: { code: 'asc' },
    }),
  ]);

  const statusCount = (status: string) => feeStatus.find((f) => f.status === status)?._count._all ?? 0;
  return {
    totals: {
      students: totalStudents,
      activeStudents,
      teachers: totalTeachers,
      courses: totalCourses,
      departments: departments.length,
    },
    attendance: {
      ...tally(attendanceByDay),
      trend: [...tallyBy(attendanceByDay, (g) => isoDay(g.date))]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, t]) => ({ date, percentage: t.percentage, total: t.total })),
    },
    fees: {
      ...fees,
      paidInvoices: statusCount('PAID'),
      partialInvoices: statusCount('PARTIAL'),
      unpaidInvoices: statusCount('UNPAID'),
      monthly: months.map((month) => ({
        month,
        collected: payments
          .filter((p) => isoDay(p.paidAt).startsWith(month))
          .reduce((sum, p) => sum + Number(p.amount), 0),
      })),
    },
    enrollment: {
      byDepartment: departments.map((d) => ({
        code: d.code,
        name: d.name,
        students: d.programs.reduce((sum, p) => sum + p._count.students, 0),
      })),
      byCourse: courses.map((c) => ({ code: c.code, name: c.name, students: c._count.enrollments })),
      monthly: months.map((month) => ({
        month,
        students: registrations.filter((s) => isoDay(s.enrollmentDate).startsWith(month)).length,
      })),
    },
    recentRegistrations: recentStudents.map(({ user, program, ...s }) => ({ ...s, ...user, program: program.code })),
    recentActivities: activities,
  };
};

export const teacherDashboard = async (user: AuthUser) => {
  const scope = courseScope(user);
  const [courses, students, attendance, toGrade, assignments, exams, classes] = await Promise.all([
    prisma.course.findMany({
      where: scope,
      select: {
        id: true,
        code: true,
        name: true,
        semester: true,
        _count: { select: { enrollments: { where: { status: 'ENROLLED' } } } },
      },
      orderBy: { code: 'asc' },
    }),
    prisma.student.count({ where: { enrollments: { some: { status: 'ENROLLED', course: scope } } } }),
    prisma.attendance.groupBy({ by: ['courseId', 'status'], where: { course: scope }, _count: { _all: true } }),
    prisma.assignmentSubmission.findMany({
      where: { gradedAt: null, assignment: { course: scope } },
      select: {
        id: true,
        submittedAt: true,
        isLate: true,
        student: { select: { user: { select: { fullName: true } } } },
        assignment: { select: { id: true, title: true, course: { select: { code: true } } } },
      },
      orderBy: { submittedAt: 'asc' },
    }),
    prisma.assignment.count({ where: { course: scope, dueDate: { gte: new Date() } } }),
    prisma.examination.findMany({
      where: { course: scope, examDate: { gte: new Date() } },
      select: examSelect,
      orderBy: { examDate: 'asc' },
      take: 5,
    }),
    todaysClasses(user),
  ]);
  const perCourse = tallyBy(attendance, (g) => g.courseId);
  return {
    totals: { courses: courses.length, students, openAssignments: assignments, toGrade: toGrade.length },
    attendance: tally(attendance),
    courses: courses.map(({ _count, ...c }) => ({
      ...c,
      students: _count.enrollments,
      attendance: perCourse.get(c.id) ?? emptyTally(),
    })),
    toGrade: toGrade.slice(0, 5),
    upcomingExams: exams,
    todaysClasses: classes,
  };
};

export const studentDashboard = async (user: AuthUser) => {
  const studentId = user.studentId ?? -1;
  const scope = courseScope(user);
  const [courses, attendance, results, fees, assignments, exams, classes] = await Promise.all([
    prisma.course.findMany({
      where: scope,
      select: { id: true, code: true, name: true, creditHours: true },
      orderBy: { code: 'asc' },
    }),
    prisma.attendance.groupBy({ by: ['courseId', 'status'], where: { studentId }, _count: { _all: true } }),
    prisma.examinationResult.findMany({
      where: { studentId, examination: { isPublished: true } },
      include: {
        examination: { include: { course: { select: { id: true, code: true, name: true, creditHours: true } } } },
      },
      orderBy: { examination: { examDate: 'desc' } },
    }),
    prisma.feeRecord.findMany({ where: { studentId }, include: { payments: true }, orderBy: { dueDate: 'asc' } }),
    prisma.assignment.findMany({
      where: { course: scope, dueDate: { gte: new Date() }, submissions: { none: { studentId } } },
      select: {
        id: true,
        title: true,
        dueDate: true,
        maxMarks: true,
        course: { select: { code: true, name: true } },
      },
      orderBy: { dueDate: 'asc' },
    }),
    prisma.examination.findMany({
      where: { course: scope, examDate: { gte: new Date() } },
      select: examSelect,
      orderBy: { examDate: 'asc' },
      take: 5,
    }),
    todaysClasses(user),
  ]);
  const perCourse = tallyBy(attendance, (g) => g.courseId);
  const summary = summariseResults(results);
  const unpaid = fees.filter((f) => f.status !== 'PAID');
  return {
    totals: {
      courses: courses.length,
      creditHours: courses.reduce((sum, c) => sum + c.creditHours, 0),
      pendingAssignments: assignments.length,
      gpa: summary.gpa,
    },
    attendance: tally(attendance),
    courses: courses.map((c) => ({ ...c, attendance: perCourse.get(c.id) ?? emptyTally() })),
    fees: { ...feeTotals(fees), nextDue: unpaid[0]?.dueDate ?? null, overdue: unpaid.some((f) => f.dueDate < today()) },
    recentResults: summary.exams.slice(0, 5),
    pendingAssignments: assignments.slice(0, 5),
    upcomingExams: exams,
    todaysClasses: classes,
  };
};
