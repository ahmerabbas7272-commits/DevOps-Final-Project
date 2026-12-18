import { BookOpen, ClipboardCheck, ClipboardList, FileText, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TodayClasses, UpcomingExams } from '../../components/ClassList';
import { Badge, ButtonLink, Card, ErrorState, Meter, PageHeader, PageSkeleton, StatCard } from '../../components/ui';
import { useUser } from '../../contexts/AuthContext';
import { useApi } from '../../hooks/useApi';
import type { Exam, Tally, TimetableSlot } from '../../types';
import { plural, timeAgo } from '../../utils/format';

interface Data {
  totals: { courses: number; students: number; openAssignments: number; toGrade: number };
  attendance: Tally;
  courses: { id: number; code: string; name: string; semester: number; students: number; attendance: Tally }[];
  toGrade: { id: number; submittedAt: string; isLate: boolean; student: { user: { fullName: string } }; assignment: { id: number; title: string; course: { code: string } } }[];
  upcomingExams: Exam[];
  todaysClasses: TimetableSlot[];
}

export default function TeacherDashboard() {
  const user = useUser();
  const { data, error, reload } = useApi<Data>('/dashboard');
  if (error && !data) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <PageSkeleton />;
  const { totals } = data;
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${user.fullName}, ${user.teacher?.designation ?? ''} in ${user.teacher?.department.name ?? ''}`}
        actions={<ButtonLink to="/attendance" icon={ClipboardCheck}>Mark attendance</ButtonLink>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My courses" value={totals.courses} detail="Assigned this semester" icon={BookOpen} to="/courses" />
        <StatCard label="My students" value={totals.students} detail={`${data.attendance.percentage}% overall attendance`} icon={Users} to="/students" />
        <StatCard label="To mark" value={totals.toGrade} detail="Submissions waiting for marks" icon={ClipboardList} to="/assignments" />
        <StatCard label="Open assignments" value={totals.openAssignments} detail="Accepting submissions" icon={FileText} to="/assignments?state=open" />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Today’s classes"><TodayClasses classes={data.todaysClasses} /></Card>
        <Card title="Waiting for marks" description={totals.toGrade > 5 ? `The 5 oldest of ${totals.toGrade}` : undefined}>
          {data.toGrade.length ? (
            <ul className="divide-line divide-y">
              {data.toGrade.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link to={`/assignments/${s.assignment.id}`} className="hover:text-brand-700 block truncate font-medium hover:underline">{s.student.user.fullName}</Link>
                    <p className="text-ink-2 truncate text-[13px]">{s.assignment.course.code} · {s.assignment.title}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[13px]">
                    {s.isLate && <Badge tone="warn">Late</Badge>}
                    <span className="text-ink-2">{timeAgo(s.submittedAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-2 py-8 text-center">Everything submitted so far has been marked.</p>
          )}
        </Card>
        <Card title="Attendance by course">
          {data.courses.length ? (
            <ul className="space-y-4">
              {data.courses.map((c) => (
                <li key={c.id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[1fr_12rem]">
                  <div className="min-w-0">
                    <Link to={`/courses/${c.id}`} className="hover:text-brand-700 block truncate font-medium hover:underline">{c.name}</Link>
                    <p className="text-ink-2 text-[13px]">{c.code} · {plural(c.students, 'student')}</p>
                  </div>
                  <Meter value={c.attendance.percentage} label={`${c.code} attendance`} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-2 py-8 text-center">You have no courses yet. The administration assigns them.</p>
          )}
        </Card>
        <Card title="Upcoming examinations"><UpcomingExams exams={data.upcomingExams} /></Card>
      </div>
    </>
  );
}
