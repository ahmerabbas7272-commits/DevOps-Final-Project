import { BookOpen, Building2, GraduationCap, Presentation, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChartCard, ColumnChart, RowChart, SERIES, SplitBar, TrendChart } from '../../components/charts';
import { ButtonLink, Card, ErrorState, PageHeader, PageSkeleton, Person, StatCard, StatusBadge } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import type { AccountStatus, Tally } from '../../types';
import { compactMoney, formatDay, formatMoney, formatMonth, formatPercent, plural, timeAgo } from '../../utils/format';

interface Data {
  totals: { students: number; activeStudents: number; teachers: number; courses: number; departments: number };
  attendance: Tally & { trend: { date: string; percentage: number; total: number }[] };
  fees: {
    billed: number; paid: number; outstanding: number; records: number;
    paidInvoices: number; partialInvoices: number; unpaidInvoices: number;
    monthly: { month: string; collected: number }[];
  };
  enrollment: {
    byDepartment: { code: string; name: string; students: number }[];
    byCourse: { code: string; name: string; students: number }[];
    monthly: { month: string; students: number }[];
  };
  recentRegistrations: { id: number; studentNo: string; fullName: string; status: AccountStatus; enrollmentDate: string; program: string }[];
  recentActivities: { id: number; summary: string; createdAt: string; user: { fullName: string } | null }[];
}

export default function AdminDashboard() {
  const { data, error, reload } = useApi<Data>('/dashboard');
  if (error && !data) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <PageSkeleton />;
  const { totals, attendance, fees, enrollment } = data;
  const trend = attendance.trend.map((t) => ({ ...t, day: formatDay(t.date) }));
  const monthly = fees.monthly.map((m) => ({ ...m, label: formatMonth(m.month) }));
  const joined = enrollment.monthly.map((m) => ({ ...m, label: formatMonth(m.month) }));
  const collectedShare = fees.billed ? Math.round((fees.paid / fees.billed) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Students, attendance and fees across the university."
        actions={<ButtonLink to="/students?new=1" icon={UserPlus}>Add student</ButtonLink>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" value={totals.students} detail={`${totals.activeStudents} active`} icon={GraduationCap} to="/students" />
        <StatCard label="Teachers" value={totals.teachers} detail="Across all departments" icon={Presentation} to="/teachers" />
        <StatCard label="Courses" value={totals.courses} detail={plural(enrollment.byCourse.reduce((s, c) => s + c.students, 0), 'enrolment')} icon={BookOpen} to="/courses" />
        <StatCard label="Departments" value={totals.departments} detail={`About ${Math.round(totals.students / Math.max(1, totals.departments))} students in each`} icon={Building2} to="/departments" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Daily attendance"
          description={`Last 30 days. ${attendance.percentage}% attended overall, counting late arrivals.`}
          table={{ headers: ['Date', 'Attendance', 'Marks'], rows: trend.map((t) => [t.day, `${t.percentage}%`, t.total]) }}
          empty="No attendance has been marked in the last 30 days."
        >
          <TrendChart data={trend} x="day" y="percentage" format={formatPercent} domain={[0, 100]} />
        </ChartCard>
        <Card title="Fees" description={`${collectedShare}% of billed fees collected`}>
          <p className="text-[26px] leading-tight font-semibold tracking-tight">{formatMoney(fees.paid)}</p>
          <p className="text-ink-2 mt-1 mb-5">
            collected of {formatMoney(fees.billed)}. <Link to="/fees" className="text-brand-700 font-medium hover:underline">{formatMoney(fees.outstanding)} outstanding</Link>
          </p>
          <SplitBar
            parts={[
              { label: 'Paid invoices', value: fees.paidInvoices, color: SERIES[0] },
              { label: 'Part paid', value: fees.partialInvoices, color: SERIES[3] },
              { label: 'Unpaid', value: fees.unpaidInvoices, color: SERIES[1] },
            ]}
          />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard title="Fee collection" description="Received each month" table={{ headers: ['Month', 'Collected'], rows: monthly.map((m) => [m.label, formatMoney(m.collected)]) }}>
          <ColumnChart data={monthly} x="label" y="collected" format={formatMoney} axisFormat={(v) => compactMoney(v).replace('Rs ', '')} />
        </ChartCard>
        <ChartCard title="New students" description="Registrations each month" table={{ headers: ['Month', 'Students'], rows: joined.map((m) => [m.label, m.students]) }}>
          <ColumnChart data={joined} x="label" y="students" />
        </ChartCard>
        <ChartCard title="Course enrolment" description="Students in each course" table={{ headers: ['Course', 'Students'], rows: enrollment.byCourse.map((c) => [`${c.code} ${c.name}`, c.students]) }}>
          <RowChart data={enrollment.byCourse} x="code" name="name" y="students" height={240} />
        </ChartCard>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Recent registrations" action={<Link to="/students" className="text-brand-700 text-[13px] font-medium hover:underline">View all</Link>}>
          <ul className="space-y-4">
            {data.recentRegistrations.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3">
                <Person name={s.fullName} detail={`${s.studentNo} · ${s.program}`} to={`/students/${s.id}`} />
                <StatusBadge status={s.status} />
              </li>
            ))}
          </ul>
          {!data.recentRegistrations.length && <p className="text-ink-2 py-6 text-center">No students yet.</p>}
        </Card>
        <Card title="Recent activity" action={<Link to="/activity" className="text-brand-700 text-[13px] font-medium hover:underline">View log</Link>}>
          <ul className="space-y-3.5">
            {data.recentActivities.map((a) => (
              <li key={a.id}>
                <p className="line-clamp-2">{a.summary}</p>
                <p className="text-ink-2 text-[13px]">{a.user?.fullName ?? 'System'} · {timeAgo(a.createdAt)}</p>
              </li>
            ))}
          </ul>
          {!data.recentActivities.length && <p className="text-ink-2 py-6 text-center">Changes made in the system appear here.</p>}
        </Card>
        <ChartCard title="Students by department" table={{ headers: ['Department', 'Students'], rows: enrollment.byDepartment.map((d) => [d.name, d.students]) }}>
          <RowChart data={enrollment.byDepartment} x="code" name="name" y="students" height={200} />
        </ChartCard>
      </div>
    </>
  );
}
