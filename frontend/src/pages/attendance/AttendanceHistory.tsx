import { CalendarSearch, Pencil } from 'lucide-react';
import { DataTable } from '../../components/DataTable';
import { ButtonLink, DateRange, EmptyState, FilterBar, FilterSelect, Meter } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import type { Tally } from '../../types';
import { formatDate } from '../../utils/format';
import type { AttendanceViewProps } from './StaffAttendance';

type Session = Tally & { date: string; course: { id: number; code: string; name: string } };

export const AttendanceHistory = ({ list, lookups, isAdmin }: AttendanceViewProps) => {
  const { courseId, departmentId, from, to } = list.filters;
  const history = useApi<Session[]>('/attendance/history', { courseId, departmentId, from, to, page: list.page, pageSize: 10 });
  return (
    <>
      <FilterBar>
        {isAdmin && <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={departmentId} onChange={(v) => list.set('departmentId', v)} />}
        <FilterSelect label="Course" all="All courses" options={lookups.courseOptions} value={courseId} onChange={(v) => list.set('courseId', v)} />
        <DateRange label="Class date" from={from} to={to} onChange={list.set} />
      </FilterBar>
      <DataTable
        label="Classes held" {...history} rows={history.data} rowKey={(s) => `${s.date}-${s.course.id}`} onRetry={history.reload} onPage={list.setPage}
        empty={<EmptyState icon={CalendarSearch} title="No classes found" message="No attendance has been marked for this selection." />}
        columns={[
          { header: 'Date', cell: (s) => <span className="font-medium whitespace-nowrap">{formatDate(s.date)}</span> },
          { header: 'Course', cell: (s) => <><p>{s.course.code}</p><p className="text-ink-2 text-[13px]">{s.course.name}</p></> },
          { header: 'Present', align: 'right', cell: (s) => s.present },
          { header: 'Late', align: 'right', cell: (s) => s.late },
          { header: 'Absent', align: 'right', cell: (s) => s.absent },
          { header: 'Attendance', cell: (s) => <Meter value={s.percentage} label="Class attendance" /> },
          { header: 'Actions', hideHeader: true, align: 'right', cell: (s) => <ButtonLink to={`/attendance?view=mark&courseId=${s.course.id}&date=${s.date}`} variant="ghost" small icon={Pencil}>Edit</ButtonLink> },
        ]}
      />
    </>
  );
};
