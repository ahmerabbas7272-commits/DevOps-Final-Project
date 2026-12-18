import {
  Bell, BookOpen, Building2, CalendarDays, ChartColumn, ClipboardCheck, FileText, GraduationCap, History,
  LayoutDashboard, NotebookPen, Presentation, Trophy, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { Role } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}
interface NavGroup {
  title?: string;
  items: NavItem[];
}

const item = (to: string, label: string, icon: LucideIcon): NavItem => ({ to, label, icon });
const dashboard = item('/', 'Dashboard', LayoutDashboard);
const notifications = item('/notifications', 'Notifications', Bell);

export const NAVIGATION: Record<Role, NavGroup[]> = {
  ADMIN: [
    { items: [dashboard] },
    { title: 'People', items: [item('/students', 'Students', GraduationCap), item('/teachers', 'Teachers', Presentation)] },
    {
      title: 'Academics',
      items: [
        item('/departments', 'Departments', Building2),
        item('/courses', 'Courses', BookOpen),
        item('/timetable', 'Timetable', CalendarDays),
        item('/attendance', 'Attendance', ClipboardCheck),
        item('/assignments', 'Assignments', FileText),
        item('/exams', 'Examinations', NotebookPen),
      ],
    },
    {
      title: 'Administration',
      items: [
        item('/fees', 'Fees', Wallet),
        item('/reports', 'Reports', ChartColumn),
        notifications,
        item('/activity', 'Activity log', History),
      ],
    },
  ],
  TEACHER: [
    { items: [dashboard] },
    {
      title: 'Teaching',
      items: [
        item('/courses', 'My courses', BookOpen),
        item('/students', 'My students', Users),
        item('/timetable', 'Timetable', CalendarDays),
        item('/attendance', 'Attendance', ClipboardCheck),
        item('/assignments', 'Assignments', FileText),
        item('/exams', 'Examinations', NotebookPen),
      ],
    },
    { title: 'Messages', items: [notifications] },
  ],
  STUDENT: [
    { items: [dashboard] },
    {
      title: 'Studies',
      items: [
        item('/courses', 'My courses', BookOpen),
        item('/timetable', 'Timetable', CalendarDays),
        item('/attendance', 'Attendance', ClipboardCheck),
        item('/assignments', 'Assignments', FileText),
        item('/exams', 'Examinations', NotebookPen),
        item('/results', 'Results', Trophy),
      ],
    },
    { title: 'Account', items: [item('/fees', 'Fees', Wallet), notifications] },
  ],
};
