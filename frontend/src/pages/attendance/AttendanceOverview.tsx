import { CircleCheck, CircleX, ClipboardList, Clock, Download } from 'lucide-react';
import { ChartCard, TrendChart } from '../../components/charts';
import { DataTable } from '../../components/DataTable';
import { Button, Card, DateRange, EmptyState, ErrorState, FilterBar, FilterSelect, Meter, PageSkeleton, StatCard } from '../../components/ui';
import { useFeedback } from '../../contexts/FeedbackContext';
import { useApi } from '../../hooks/useApi';
import { download } from '../../services/api';
import type { Tally } from '../../types';
import { formatDay, formatPercent } from '../../utils/format';
import type { AttendanceViewProps } from './StaffAttendance';

export interface Overview {
  summary: Tally;
  courses: (Tally & { id: number; code: string; name: string; department: { code: string; name: string } })[];
  trend: (Tally & { date: string })[];
}

export const AttendanceOverview = ({ list, lookups, isAdmin }: AttendanceViewProps) => {
  const feedback = useFeedback();
  const { courseId, departmentId, from, to } = list.filters;
  const params = { courseId, departmentId, from, to };
  const { data, error, reload } = useApi<Overview>('/attendance/overview', params);
  const exportCsv = () => download('/reports/attendance', 'attendance-report.csv', { ...params, format: 'csv' }).catch(feedback.error);
  const share = (n: number) => (data?.summary.total ? `${Math.round((n / data.summary.total) * 100)}% of marks` : 'No marks yet');
  const trend = data?.trend.map((t) => ({ day: formatDay(t.date), percentage: t.percentage, total: t.total })) ?? [];
  return (
    <>
      <FilterBar>
        {isAdmin && <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={departmentId} onChange={(v) => list.set('departmentId', v)} />}
        <FilterSelect label="Course" all="All courses" options={lookups.courseOptions} value={courseId} onChange={(v) => list.set('courseId', v)} />
        <DateRange label="Class date" from={from} to={to} onChange={list.set} />
        {isAdmin && <Button variant="secondary" icon={Download} onClick={exportCsv}>Export report</Button>}
      </FilterBar>
      {error ? <Card><ErrorState message={error} onRetry={reload} /></Card> : !data ? <PageSkeleton /> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Overall attendance" value={`${data.summary.percentage}%`} detail={`${data.summary.total.toLocaleString('en-US')} marks recorded`} icon={ClipboardList} />
            <StatCard label="Present" value={data.summary.present.toLocaleString('en-US')} detail={share(data.summary.present)} icon={CircleCheck} />
            <StatCard label="Late" value={data.summary.late.toLocaleString('en-US')} detail={share(data.summary.late)} icon={Clock} />
            <StatCard label="Absent" value={data.summary.absent.toLocaleString('en-US')} detail={share(data.summary.absent)} icon={CircleX} />
          </div>
          <ChartCard title="Attendance by day" table={{ headers: ['Date', 'Attendance', 'Marks'], rows: trend.map((t) => [t.day, `${t.percentage}%`, t.total]) }} empty="No attendance has been marked for this selection.">
            <TrendChart data={trend} x="day" y="percentage" format={formatPercent} domain={[0, 100]} />
          </ChartCard>
          <DataTable
            label="Attendance by course" rows={data.courses} rowKey={(c) => c.id} empty={<EmptyState icon={ClipboardList} title="No courses found" />}
            columns={[
              { header: 'Course', cell: (c) => <><p className="font-medium">{c.name}</p><p className="text-ink-2 text-[13px]">{c.code} · {c.department.name}</p></> },
              { header: 'Present', align: 'right', cell: (c) => c.present },
              { header: 'Late', align: 'right', cell: (c) => c.late },
              { header: 'Absent', align: 'right', cell: (c) => c.absent },
              { header: 'Attendance', cell: (c) => (c.total ? <Meter value={c.percentage} label={`${c.code} attendance`} /> : <span className="text-ink-2">Not marked</span>) },
            ]}
          />
        </div>
      )}
    </>
  );
};
