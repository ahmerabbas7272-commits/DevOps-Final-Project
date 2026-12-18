export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';
export type ExamType = 'QUIZ' | 'MIDTERM' | 'FINAL' | 'PRACTICAL';
export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Body<T> {
  data: T;
  meta?: PageMeta;
}

interface Ref {
  id: number;
  code: string;
  name: string;
}

export interface Profile {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  phone: string | null;
  address: string | null;
  status: AccountStatus;
  lastLoginAt: string | null;
  createdAt: string;
  student: {
    id: number;
    studentNo: string;
    semester: number;
    enrollmentDate: string;
    program: { name: string; code: string; department: { name: string; code: string } };
  } | null;
  teacher: {
    id: number;
    employeeNo: string;
    designation: string;
    qualification: string | null;
    joiningDate: string;
    department: { name: string; code: string };
  } | null;
}

export interface Tally {
  total: number;
  present: number;
  late: number;
  absent: number;
  percentage: number;
}

export interface Student {
  id: number;
  studentNo: string;
  fullName: string;
  email: string;
  phone: string | null;
  address: string | null;
  status: AccountStatus;
  semester: number;
  enrollmentDate: string;
  lastLoginAt: string | null;
  program: Ref & { totalSemesters: number };
  department: Ref;
}

export interface ExamResult {
  id: number;
  examinationId: number;
  title: string;
  type: ExamType;
  examDate: string;
  maxMarks: number;
  course: Ref;
  marksObtained: number;
  remarks: string | null;
  percentage: number;
  grade: string;
  passed: boolean;
}

export interface ResultSummary {
  gpa: number | null;
  courses: {
    courseId: number;
    code: string;
    name: string;
    creditHours: number;
    obtained: number;
    maximum: number;
    percentage: number;
    grade: string;
    points: number;
    passed: boolean;
  }[];
  exams: ExamResult[];
}

export interface FeePayment {
  id: number;
  receiptNo: string;
  amount: number;
  method: string;
  reference: string | null;
  paidAt: string;
  receivedBy?: { fullName: string } | null;
}

export interface FeeRecord {
  id: number;
  invoiceNo: string;
  studentId: number;
  semester: number;
  title: string;
  amount: number;
  dueDate: string;
  status: 'UNPAID' | 'PARTIAL' | 'PAID';
  paid: number;
  balance: number;
  overdue: boolean;
  payments: FeePayment[];
  student?: {
    id: number;
    studentNo: string;
    user: { fullName: string };
    program: { code: string; department: { code: string; name: string } };
  };
}

export interface FeeTotals {
  records: number;
  billed: number;
  paid: number;
  outstanding: number;
}

export interface StudentDetail extends Student {
  attendance: Tally;
  courses: (Ref & { creditHours: number; semester: number; enrolledAt: string; attendance: Tally })[];
  results: ResultSummary;
  fees: (Omit<FeeTotals, 'records'> & { records: FeeRecord[] }) | null;
}

export interface TimetableSlot {
  id: number;
  courseId: number;
  teacherId: number;
  room: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  course: Ref & { semester: number; department: { id: number; code: string } };
  teacher: { id: number; fullName: string };
}

export interface Teacher {
  id: number;
  employeeNo: string;
  fullName: string;
  email: string;
  phone: string | null;
  address: string | null;
  status: AccountStatus;
  designation: string;
  qualification: string | null;
  joiningDate: string;
  lastLoginAt: string | null;
  department: Ref;
  courses: (Ref & { creditHours: number; semester: number; students: number })[];
}

export interface TeacherDetail extends Teacher {
  timetables: (Omit<TimetableSlot, 'course' | 'teacher'> & { course: { code: string; name: string } })[];
}

export interface Program extends Ref {
  totalSemesters: number;
  departmentId: number;
  students: number;
}

export interface Department extends Ref {
  description: string | null;
  teachers: number;
  courses: number;
  students: number;
  programs: Program[];
}

export interface DepartmentDetail extends Ref {
  description: string | null;
  programs: Program[];
  courses: (Ref & { semester: number; creditHours: number })[];
  teachers: { id: number; employeeNo: string; designation: string; fullName: string; email: string; status: AccountStatus }[];
  students: {
    id: number;
    studentNo: string;
    semester: number;
    program: string;
    fullName: string;
    email: string;
    status: AccountStatus;
  }[];
}

export interface Course extends Ref {
  description: string | null;
  creditHours: number;
  semester: number;
  departmentId: number;
  department: Ref;
  students: number;
  teachers: { id: number; employeeNo: string; fullName: string; email: string }[];
}

export interface CourseDetail extends Course {
  timetables: { id: number; dayOfWeek: DayOfWeek; startTime: string; endTime: string; room: string; teacherName: string }[];
  enrollments:
    | {
        id: number;
        studentNo: string;
        fullName: string;
        email: string;
        status: AccountStatus;
        semester: number;
        program: string;
        enrolledAt: string;
        attendance: Tally;
      }[]
    | null;
}

export interface Lookups {
  courses: (Ref & { semester: number; departmentId: number; teachers: { teacherId: number }[] })[];
  departments: Ref[];
  programs: (Ref & { departmentId: number; totalSemesters: number })[];
  teachers: { id: number; employeeNo: string; departmentId: number; fullName: string }[];
}

export interface Exam {
  id: number;
  courseId: number;
  course: Ref;
  title: string;
  type: ExamType;
  examDate: string;
  durationMinutes: number;
  room: string | null;
  maxMarks: number;
  isPublished: boolean;
  publishedAt: string | null;
  resultsEntered?: number;
}

export interface ExamDetail extends Exam {
  sheet: {
    studentId: number;
    studentNo: string;
    fullName: string;
    marksObtained: number | null;
    remarks: string | null;
    percentage: number | null;
    grade: string | null;
    passed: boolean | null;
  }[];
  stats: {
    students: number;
    marked: number;
    average: number | null;
    highest: number | null;
    lowest: number | null;
    passRate: number | null;
    grades: { grade: string; count: number }[];
  };
}

export interface Submission {
  id: number;
  content: string | null;
  fileName: string | null;
  hasFile: boolean;
  submittedAt: string;
  isLate: boolean;
  marksObtained: number | null;
  feedback: string | null;
  gradedAt: string | null;
  gradedBy?: { fullName: string } | null;
}

export interface Assignment {
  id: number;
  courseId: number;
  course: Ref;
  title: string;
  description: string;
  dueDate: string;
  maxMarks: number;
  allowLate: boolean;
  attachmentName: string | null;
  hasAttachment: boolean;
  createdAt: string;
  createdBy: { fullName: string } | null;
  submitted?: number;
  graded?: number;
  submission?: Submission | null;
}

export interface AssignmentDetail extends Assignment {
  students?: {
    studentId: number;
    studentNo: string;
    fullName: string;
    email: string;
    submission: Submission | null;
  }[];
}

export interface Notification {
  id: number;
  type: 'ANNOUNCEMENT' | 'ASSIGNMENT' | 'EXAMINATION' | 'FEE' | 'SYSTEM';
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  announcement: { createdBy: { fullName: string; role: Role } | null } | null;
}

export interface Report {
  title: string;
  dateField: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | null>[];
  summary: { label: string; value: number; format?: 'money' | 'percent' }[];
}
