import { CalendarSearch, CircleCheck, CircleX, Clock, GraduationCap } from 'lucide-react';
import { DataTable } from '../../components/DataTable';
import { Card, DateRange, EmptyState, ErrorState, FilterBar, FilterSelect, Meter, PageHeader, PageSkeleton, StatCard, StatusBadge } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { useListParams } from '../../hooks/useListParams';
import type { AttendanceStatus } from '../../types';
import { formatDate } from '../../utils/format';
import type { Overview } from './AttendanceOverview';

interface Mark {
  id: number;
  date: string;
  status: AttendanceStatus;
  remarks: string | null;
  course: { id: number; code: string; name: string };
}

export default function StudentAttendance() {
  const list = useListParams(['courseId', 'from', 'to'] as const);
  const overview = useApi<Overview>('/attendance/overview');
  const marks = useApi<Mark[]>('/attendance/mine', list.params);
  if (overview.error) return <Card><ErrorState message={overview.error} onRetry={overview.reload} /></Card>;
  if (!overview.data) return <PageSkeleton />;
  const { summary, courses } = overview.data;
  return (
    <>
      <PageHeader title="My attendance" description="Late arrivals count as attended. Courses below 75% are highlighted." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Overall attendance" value={`${summary.percentage}%`} detail={`${summary.total} classes recorded`} icon={GraduationCap} />
        <StatCard label="Present" value={summary.present} detail="Classes on time" icon={CircleCheck} />
        <StatCard label="Late" value={summary.late} detail="Counted as attended" icon={Clock} />
        <StatCard label="Absent" value={summary.absent} detail="Classes missed" icon={CircleX} />
      </div>
      <Card className="mt-5" title="By course">
        <ul className="space-y-4">
          {courses.map((c) => (
            <li key={c.id} className="grid items-center gap-x-6 gap-y-1 sm:grid-cols-[1fr_9rem_16rem]">
              <p className="min-w-0 truncate font-medium">{c.code} <span className="text-ink-2 font-normal">{c.name}</span></p>
              <p className="text-ink-2 text-[13px]">{c.present + c.late} of {c.total} classes</p>
              <Meter value={c.percentage} label={`${c.code} attendance`} />
            </li>
          ))}
        </ul>
        {!courses.length && <p className="text-ink-2 py-6 text-center">You are not enrolled in any courses yet.</p>}
      </Card>
      <h2 className="mt-8 mb-3 text-base font-semibold">Class by class</h2>
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <FilterSelect label="Course" all="All courses" options={courses.map((c) => ({ value: c.id, label: `${c.code} ${c.name}` }))} value={list.filters.courseId} onChange={(v) => list.set('courseId', v)} />
        <DateRange label="Class date" from={list.filters.from} to={list.filters.to} onChange={list.set} />
      </FilterBar>
      <DataTable
        label="Class by class attendance" {...marks} rows={marks.data} rowKey={(m) => m.id} onRetry={marks.reload} onPage={list.setPage}
        empty={<EmptyState icon={CalendarSearch} title="No classes found" message="Nothing has been marked for this selection." />}
        columns={[
          { header: 'Date', cell: (m) => <span className="font-medium whitespace-nowrap">{formatDate(m.date)}</span> },
          { header: 'Course', cell: (m) => <><p>{m.course.code}</p><p className="text-ink-2 text-[13px]">{m.course.name}</p></> },
          { header: 'Status', cell: (m) => <StatusBadge status={m.status} /> },
          { header: 'Remarks', cell: (m) => <span className="text-ink-2">{m.remarks ?? '–'}</span> },
        ]}
      />
    </>
  );
}
