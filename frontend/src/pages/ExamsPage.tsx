import { NotebookPen, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable, type Column } from '../components/DataTable';
import { EXAM_TYPES, examFields, examPayload, examValues } from '../components/examForm';
import { FormModal } from '../components/FormModal';
import { Badge, Button, Card, EmptyState, ErrorState, FilterBar, FilterSelect, Meter, PageHeader, Person, SearchInput, Skeleton, Tabs } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { Exam } from '../types';
import { formatDateTime, sentence } from '../utils/format';

interface Performance {
  courses: { id: number; code: string; name: string; results: number; average: number; passRate: number }[];
  students: { id: number; studentNo: string; fullName: string; gpa: number | null; percentage: number }[];
}

const PerformanceView = ({ courseId }: { courseId: string }) => {
  const { data, error, reload } = useApi<Performance>('/exams/performance', { courseId });
  if (error) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <Skeleton className="h-96 rounded-xl" />;
  const empty = <EmptyState icon={NotebookPen} title="No published results" message="Publish examination results to see performance." />;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Card title="By course" description="From published results" flush>
        <DataTable
          bare label="Performance by course" rows={data.courses} rowKey={(c) => c.id} empty={empty}
          columns={[
            { header: 'Course', cell: (c) => <><p className="font-medium">{c.code}</p><p className="text-ink-2 text-[13px]">{c.name}</p></> },
            { header: 'Average', align: 'right', cell: (c) => `${c.average}%` },
            { header: 'Pass rate', cell: (c) => <Meter value={c.passRate} label={`${c.code} pass rate`} /> },
          ]}
        />
      </Card>
      <Card title="Student ranking" description="By overall percentage" flush>
        <DataTable
          bare label="Student ranking" rows={data.students.slice(0, 20)} rowKey={(s) => s.id} empty={empty}
          columns={[
            { header: 'Rank', cell: (s) => <span className="text-ink-2 tabular-nums">{data.students.indexOf(s) + 1}</span> },
            { header: 'Student', cell: (s) => <Person name={s.fullName} detail={s.studentNo} to={`/students/${s.id}`} /> },
            { header: 'Score', align: 'right', cell: (s) => `${s.percentage}%` },
            { header: 'GPA', align: 'right', cell: (s) => s.gpa?.toFixed(2) ?? '–' },
          ]}
        />
      </Card>
    </div>
  );
};

export default function ExamsPage() {
  const isStudent = useUser().role === 'STUDENT';
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['search', 'courseId', 'type', 'when', 'view'] as const);
  const { view, ...filters } = list.filters;
  const exams = useApi<Exam[]>(view ? null : '/exams', { ...filters, page: list.page, pageSize: 10 });
  const [creating, setCreating] = useState(false);

  const columns: Column<Exam>[] = [
    { header: 'Examination', cell: (e) => <>{isStudent ? <p className="font-medium">{e.title}</p> : <Link to={`/exams/${e.id}`} className="hover:text-brand-700 font-medium hover:underline">{e.title}</Link>}<p className="text-ink-2 text-[13px]">{e.course.code} {e.course.name}</p></> },
    { header: 'Type', cell: (e) => sentence(e.type) },
    { header: 'Date', cell: (e) => <><p className="whitespace-nowrap">{formatDateTime(e.examDate)}</p><p className="text-ink-2 text-[13px]">{e.durationMinutes} minutes</p></> },
    { header: 'Room', cell: (e) => e.room ?? '–' },
    { header: 'Marks', align: 'right', cell: (e) => e.maxMarks },
    {
      header: 'Results',
      cell: (e) =>
        e.isPublished ? <Badge tone="good">Published</Badge>
        : new Date(e.examDate) > new Date() ? <Badge tone="info">Upcoming</Badge>
        : isStudent ? <Badge>Awaiting results</Badge>
        : e.resultsEntered ? <Badge tone="warn">Not published</Badge>
        : <Badge tone="warn">Needs marks</Badge>,
    },
  ];
  const courseFilter = <FilterSelect label="Course" all="All courses" options={lookups.courseOptions} value={filters.courseId} onChange={(v) => list.set('courseId', v)} />;

  return (
    <>
      <PageHeader
        title="Examinations"
        description={isStudent ? 'Dates and rooms for your examinations. Marks are on the Results page.' : 'Schedule examinations, enter marks and publish results.'}
        actions={!isStudent && <Button icon={Plus} onClick={() => setCreating(true)} disabled={lookups.loading}>Schedule examination</Button>}
      />
      {!isStudent && <Tabs label="Examination views" value={view || 'list'} onChange={(v) => list.set('view', v === 'list' ? '' : v)} tabs={[{ id: 'list', label: 'Examinations' }, { id: 'performance', label: 'Performance' }]} />}
      {view && !isStudent ? (
        <><FilterBar>{courseFilter}</FilterBar><PerformanceView courseId={filters.courseId} /></>
      ) : (
        <>
          <FilterBar onClear={list.active ? list.clear : undefined}>
            <SearchInput value={filters.search} onChange={(v) => list.set('search', v)} placeholder="Search title or course" />
            {courseFilter}
            <FilterSelect label="Type" all="All types" options={EXAM_TYPES} value={filters.type} onChange={(v) => list.set('type', v)} />
            <FilterSelect label="When" all="Past and upcoming" options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} value={filters.when} onChange={(v) => list.set('when', v)} />
          </FilterBar>
          <DataTable
            label="Examinations" {...exams} rows={exams.data} columns={columns} rowKey={(e) => e.id} onRetry={exams.reload} onPage={list.setPage}
            empty={<EmptyState icon={NotebookPen} title={list.active ? 'No examinations match' : 'No examinations yet'} message={list.active ? 'Try a different search or clear the filters.' : 'Scheduled examinations appear here.'} />}
          />
        </>
      )}
      {creating && (
        <FormModal
          title="Schedule examination" description="Enrolled students are notified." submitLabel="Schedule" fields={examFields(lookups.courseOptions, false)} initial={{ ...examValues(), courseId: filters.courseId }} onClose={() => setCreating(false)}
          onSubmit={async (v) => { await api.post('/exams', examPayload(v)); feedback.success('Examination scheduled'); exams.reload(); }}
        />
      )}
    </>
  );
}
