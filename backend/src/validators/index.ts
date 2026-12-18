import { z } from 'zod';
import {
  checkRange,
  day,
  email,
  id,
  instant,
  money,
  optionalText,
  paging,
  password,
  phone,
  query,
  range,
  semester,
  status,
  text,
} from './common';

// ---------- Authentication and profile ----------
export const loginBody = z.object({ email, password: z.string().min(1, 'Password is required').max(200) });
export const forgotPasswordBody = z.object({ email });
export const resetPasswordBody = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'This reset link is not valid'),
  password,
});
export const changePasswordBody = z
  .object({ currentPassword: z.string().min(1, 'Enter your current password').max(200), newPassword: password })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ['newPassword'],
    message: 'Choose a password you are not already using',
  });
export const profileBody = z.object({ phone, address: optionalText(255) });

// ---------- People ----------
const person = { fullName: text('Full name', 120, 2), email, phone, address: optionalText(255) };

const studentFields = z.object({ ...person, programId: id, semester, enrollmentDate: day });
export const studentBody = studentFields.extend({ status: status.default('ACTIVE'), password: password.optional() });
export const studentUpdate = studentFields.partial().extend({ status: status.optional() });
export const studentQuery = query({
  ...paging,
  departmentId: id.optional(),
  programId: id.optional(),
  semester: semester.optional(),
  status: status.optional(),
  courseId: id.optional(),
  notInCourseId: id.optional(),
  sort: z.enum(['newest', 'name', 'studentNo']).default('newest'),
});

const teacherFields = z.object({
  ...person,
  departmentId: id,
  designation: text('Designation', 80),
  qualification: optionalText(120),
  joiningDate: day,
});
export const teacherBody = teacherFields.extend({ status: status.default('ACTIVE'), password: password.optional() });
export const teacherUpdate = teacherFields.partial().extend({ status: status.optional() });
export const teacherQuery = query({ ...paging, departmentId: id.optional(), status: status.optional() });
export const courseIdsBody = z.object({ courseIds: z.array(id).max(50) });

// ---------- Academic structure ----------
const code = (max: number) =>
  text('Code', max)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9-]+$/.test(v), 'Use letters, numbers and hyphens only');

export const departmentBody = z.object({ code: code(10), name: text('Name', 120, 2), description: optionalText(500) });
export const departmentUpdate = departmentBody.partial();
export const programBody = z.object({
  code: code(15),
  name: text('Name', 120, 2),
  totalSemesters: semester,
  departmentId: id,
});
export const programUpdate = programBody.partial();
export const moveStudentsBody = z.object({
  studentIds: z.array(id).min(1, 'Choose at least one student').max(500),
  programId: id,
});
export const moveTeachersBody = z.object({ teacherIds: z.array(id).min(1, 'Choose at least one teacher').max(500) });

export const courseBody = z.object({
  code: code(15),
  name: text('Name', 150, 2),
  description: optionalText(1000),
  creditHours: z.coerce
    .number({ invalid_type_error: 'Enter credit hours' })
    .int()
    .min(1, 'At least 1')
    .max(6, 'At most 6'),
  semester,
  departmentId: id,
  teacherIds: z.array(id).max(10).optional(),
});
export const courseUpdate = courseBody.partial();
export const courseQuery = query({
  ...paging,
  departmentId: id.optional(),
  semester: semester.optional(),
  teacherId: id.optional(),
});
export const studentIdsBody = z.object({ studentIds: z.array(id).min(1, 'Choose at least one student').max(500) });

// ---------- Attendance ----------
export const sheetQuery = query({ courseId: id, date: day });
export const sheetBody = z.object({
  courseId: id,
  date: day,
  entries: z
    .array(
      z.object({
        studentId: id,
        status: z.enum(['PRESENT', 'ABSENT', 'LATE'], { errorMap: () => ({ message: 'Mark every student' }) }),
        remarks: optionalText(255),
      }),
    )
    .min(1, 'Mark at least one student')
    .max(1000)
    .refine((list) => new Set(list.map((e) => e.studentId)).size === list.length, 'Each student can appear only once'),
});
export const attendanceQuery = query({
  ...paging,
  ...range,
  courseId: id.optional(),
  departmentId: id.optional(),
}).superRefine(checkRange);

// ---------- Fees ----------
export const feeStructureBody = z.object({ programId: id, semester, title: text('Title', 120), amount: money });
export const feeStructureUpdate = z.object({ title: text('Title', 120), amount: money }).partial();
export const generateFeesBody = z.object({ dueDate: day });
export const feeRecordBody = z.object({
  studentId: id,
  semester,
  title: text('Title', 120),
  amount: money,
  dueDate: day,
});
export const feeRecordUpdate = feeRecordBody.omit({ studentId: true }).partial();
export const feeQuery = query({
  ...paging,
  status: z.enum(['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE']).optional(),
  departmentId: id.optional(),
  semester: semester.optional(),
  studentId: id.optional(),
});
export const paymentBody = z.object({
  amount: money,
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'CARD']),
  reference: optionalText(100),
  paidAt: day,
});
export const paymentQuery = query({ ...paging, ...range }).superRefine(checkRange);
export const remindersBody = z.object({ feeRecordIds: z.array(id).max(500).optional() });

// ---------- Examinations ----------
const wholeMarks = z.coerce
  .number({ invalid_type_error: 'Enter the maximum marks' })
  .int()
  .min(1, 'At least 1')
  .max(1000, 'At most 1000');
// Not coerced: Number(null) is 0, which would turn a blank mark into a zero.
const marks = z
  .number({ invalid_type_error: 'Enter the marks', required_error: 'Enter the marks' })
  .min(0, 'Marks cannot be negative')
  .max(1000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most two decimal places');

const examType = z.enum(['QUIZ', 'MIDTERM', 'FINAL', 'PRACTICAL']);
export const examBody = z.object({
  courseId: id,
  title: text('Title', 150, 2),
  type: examType,
  examDate: instant,
  durationMinutes: z.coerce
    .number({ invalid_type_error: 'Enter the duration' })
    .int()
    .min(5, 'At least 5 minutes')
    .max(600, 'At most 600 minutes'),
  room: optionalText(30),
  maxMarks: wholeMarks,
});
export const examUpdate = examBody.omit({ courseId: true }).partial();
export const examQuery = query({
  ...paging,
  courseId: id.optional(),
  type: examType.optional(),
  when: z.enum(['upcoming', 'past']).optional(),
});
export const resultsBody = z.object({
  results: z
    .array(
      z.object({
        studentId: id,
        // null clears a mark that was entered by mistake
        marksObtained: marks.nullable(),
        remarks: optionalText(255),
      }),
    )
    .min(1, 'Enter at least one mark')
    .max(1000)
    .refine((list) => new Set(list.map((r) => r.studentId)).size === list.length, 'Each student can appear only once'),
});

// ---------- Assignments ----------
// Sent as multipart form data, so booleans arrive as text.
const formBoolean = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);

const assignmentFields = z.object({
  title: text('Title', 150, 2),
  description: text('Description', 10_000),
  dueDate: instant,
  maxMarks: wholeMarks,
});
export const assignmentBody = assignmentFields.extend({ courseId: id, allowLate: formBoolean.default(false) });
export const assignmentUpdate = assignmentFields
  .partial()
  .extend({ allowLate: formBoolean.optional(), removeAttachment: formBoolean.optional() });
export const assignmentQuery = query({
  ...paging,
  courseId: id.optional(),
  state: z.enum(['open', 'closed']).optional(),
});
export const submissionBody = z.object({ content: optionalText(20_000) });
export const gradeBody = z.object({ marksObtained: marks, feedback: optionalText(5000) });

// ---------- Timetable ----------
const clock = z
  .string({ required_error: 'Time is required' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid time');
export const timetableBody = z
  .object({
    courseId: id,
    teacherId: id,
    room: text('Room', 30).transform((v) => v.toUpperCase()),
    dayOfWeek: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']),
    startTime: clock,
    endTime: clock,
  })
  .refine((v) => v.startTime < v.endTime, {
    path: ['endTime'],
    message: 'The end time must be after the start time',
  });
export const timetableQuery = query({
  departmentId: id.optional(),
  semester: semester.optional(),
  teacherId: id.optional(),
  courseId: id.optional(),
});

// ---------- Notifications ----------
export const notificationQuery = query({ ...paging, unread: z.enum(['true', 'false']).optional() });
export const announcementBody = z
  .object({
    title: text('Title', 150, 2),
    message: text('Message', 5000),
    audience: z.enum(['ALL', 'STUDENTS', 'TEACHERS', 'DEPARTMENT', 'COURSE']),
    departmentId: id.optional(),
    courseId: id.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.audience === 'DEPARTMENT' && !v.departmentId) {
      ctx.addIssue({ code: 'custom', path: ['departmentId'], message: 'Choose a department' });
    }
    if (v.audience === 'COURSE' && !v.courseId) {
      ctx.addIssue({ code: 'custom', path: ['courseId'], message: 'Choose a course' });
    }
  });

// ---------- Reports ----------
export const REPORT_TYPES = [
  'enrollment',
  'attendance',
  'fees',
  'payments',
  'results',
  'courses',
  'departments',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const reportType = z.enum(REPORT_TYPES);
export const reportQuery = query({
  ...range,
  departmentId: id.optional(),
  courseId: id.optional(),
  format: z.enum(['json', 'csv']).default('json'),
}).superRefine(checkRange);

export const auditQuery = query({ ...paging, ...range }).superRefine(checkRange);
