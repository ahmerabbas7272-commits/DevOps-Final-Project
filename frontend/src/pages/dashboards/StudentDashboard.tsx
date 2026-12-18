import { ClipboardCheck, FileText, GraduationCap, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TodayClasses, UpcomingExams } from '../../components/ClassList';
import { Badge, Card, ErrorState, Meter, PageHeader, PageSkeleton, StatCard } from '../../components/ui';
import { useUser } from '../../contexts/AuthContext';
import { useApi } from '../../hooks/useApi';
import type { Exam, ExamResult, Tally, TimetableSlot } from '../../types';
import { formatDate, formatDateTime, formatMoney, plural } from '../../utils/format';

interface Data {
  totals: { courses: number; creditHours: number; pendingAssignments: number; gpa: number | null };
  attendance: Tally;
  courses: { id: number; code: string; name: string; attendance: Tally }[];
  fees: { billed: number; paid: number; outstanding: number; nextDue: string | null; overdue: boolean };
  recentResults: ExamResult[];
  pendingAssignments: { id: number; title: string; dueDate: string; maxMarks: number; course: { code: string; name: string } }[];
  upcomingExams: Exam[];
  todaysClasses: TimetableSlot[];
}

export default function StudentDashboard() {
  const user = useUser();
  const { data, error, reload } = useApi<Data>('/dashboard');
  if (error && !data) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <PageSkeleton />;
  const { totals, attendance, fees } = data;
  return (
    <>
      <PageHeader title={`Welcome, ${user.fullName.split(' ')[0]}`} description={`${user.student?.studentNo} · ${user.student?.program.name}, semester ${user.student?.semester}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Attendance" value={`${attendance.percentage}%`} detail={`${attendance.present + attendance.late} of ${plural(attendance.total, 'class', 'classes')} attended`} icon={ClipboardCheck} to="/attendance" />
        <StatCard label="GPA" value={totals.gpa?.toFixed(2) ?? '–'} detail={totals.gpa === null ? 'No published results yet' : 'From published results'} icon={GraduationCap} to="/results" />
        <StatCard label="Assignments due" value={totals.pendingAssignments} detail="Not submitted yet" icon={FileText} to="/assignments?state=open" />
        <StatCard
          label="Fees to pay"
          value={formatMoney(fees.outstanding)}
          detail={fees.nextDue ? (fees.overdue ? <span className="text-bad font-medium">Overdue since {formatDate(fees.nextDue)}</span> : `Due ${formatDate(fees.nextDue)}`) : 'Everything is paid'}
          icon={Wallet}
          to="/fees"
        />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Today’s classes"><TodayClasses classes={data.todaysClasses} showTeacher /></Card>
        <Card title="Assignments to submit">
          {data.pendingAssignments.length ? (
            <ul className="divide-line divide-y">
              {data.pendingAssignments.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link to={`/assignments/${a.id}`} className="hover:text-brand-700 block truncate font-medium hover:underline">{a.title}</Link>
                    <p className="text-ink-2 truncate text-[13px]">{a.course.code} {a.course.name}</p>
                  </div>
                  <p className="shrink-0 text-right text-[13px]">
                    <span className="block font-medium">{formatDateTime(a.dueDate)}</span>
                    <span className="text-ink-2">{plural(a.maxMarks, 'mark')}</span>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-2 py-8 text-center">You have submitted everything that is open.</p>
          )}
        </Card>
        <Card title="Attendance by course" description="75% is the usual minimum">
          <ul className="space-y-4">
            {data.courses.map((c) => (
              <li key={c.id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[1fr_12rem]">
                <Link to={`/courses/${c.id}`} className="hover:text-brand-700 min-w-0 truncate font-medium hover:underline">{c.code} {c.name}</Link>
                <Meter value={c.attendance.percentage} label={`${c.code} attendance`} />
              </li>
            ))}
          </ul>
          {!data.courses.length && <p className="text-ink-2 py-8 text-center">You are not enrolled in any courses yet.</p>}
        </Card>
        <Card title="Recent results" action={<Link to="/results" className="text-brand-700 text-[13px] font-medium hover:underline">View all</Link>}>
          {data.recentResults.length ? (
            <ul className="divide-line divide-y">
              {data.recentResults.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.title}</p>
                    <p className="text-ink-2 truncate text-[13px]">{r.course.code} {r.course.name}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-ink-2 text-[13px] tabular-nums">{r.marksObtained} / {r.maxMarks}</span>
                    <Badge tone={r.passed ? 'good' : 'bad'}>{r.grade}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-2 py-8 text-center">Results appear here once they are published.</p>
          )}
        </Card>
        <Card title="Upcoming examinations" className="xl:col-span-2"><UpcomingExams exams={data.upcomingExams} /></Card>
      </div>
    </>
  );
}
