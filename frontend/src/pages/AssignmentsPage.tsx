import { FileText, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { assignmentFields, assignmentPayload, assignmentValues } from '../components/assignmentForm';
import { DataTable, type Column } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { Badge, Button, EmptyState, FilterBar, FilterSelect, PageHeader, SearchInput } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { Assignment } from '../types';
import { formatDateTime } from '../utils/format';

export const SubmissionState = ({ assignment: a }: { assignment: Assignment }) => {
  const s = a.submission;
  if (s?.gradedAt) return <Badge tone="good">Marked</Badge>;
  if (s) return <Badge tone="info">{s.isLate ? 'Submitted late' : 'Submitted'}</Badge>;
  return new Date(a.dueDate) < new Date() ? <Badge tone="bad">{a.allowLate ? 'Overdue' : 'Missed'}</Badge> : <Badge tone="warn">To submit</Badge>;
};

export default function AssignmentsPage() {
  const isStudent = useUser().role === 'STUDENT';
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['search', 'courseId', 'state'] as const);
  const assignments = useApi<Assignment[]>('/assignments', list.params);
  const [creating, setCreating] = useState(false);

  const columns: Column<Assignment>[] = [
    { header: 'Assignment', cell: (a) => <><Link to={`/assignments/${a.id}`} className="hover:text-brand-700 font-medium hover:underline">{a.title}</Link><p className="text-ink-2 text-[13px]">{a.course.code} {a.course.name}</p></> },
    { header: 'Deadline', cell: (a) => <span className="whitespace-nowrap">{formatDateTime(a.dueDate)}</span> },
    ...(isStudent
      ? ([
          { header: 'Status', cell: (a) => <SubmissionState assignment={a} /> },
          { header: 'Marks', align: 'right', cell: (a) => <span className="whitespace-nowrap">{a.submission?.marksObtained ?? '–'} / {a.maxMarks}</span> },
        ] satisfies Column<Assignment>[])
      : ([
          { header: 'State', cell: (a) => (new Date(a.dueDate) > new Date() ? <Badge tone="good">Open</Badge> : <Badge>Closed</Badge>) },
          { header: 'Submitted', align: 'right', cell: (a) => a.submitted },
          { header: 'Marked', align: 'right', cell: (a) => `${a.graded} of ${a.submitted}` },
          { header: 'Out of', align: 'right', cell: (a) => a.maxMarks },
        ] satisfies Column<Assignment>[])),
  ];

  return (
    <>
      <PageHeader
        title="Assignments"
        description={isStudent ? 'Work set for your courses, with your marks and feedback.' : 'Set work, collect submissions and give feedback.'}
        actions={!isStudent && <Button icon={Plus} onClick={() => setCreating(true)} disabled={lookups.loading}>New assignment</Button>}
      />
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <SearchInput value={list.filters.search} onChange={(v) => list.set('search', v)} placeholder="Search title or course" />
        <FilterSelect label="Course" all="All courses" options={lookups.courseOptions} value={list.filters.courseId} onChange={(v) => list.set('courseId', v)} />
        <FilterSelect label="State" all="Open and closed" options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} value={list.filters.state} onChange={(v) => list.set('state', v)} />
      </FilterBar>
      <DataTable
        label="Assignments" {...assignments} rows={assignments.data} columns={columns} rowKey={(a) => a.id} onRetry={assignments.reload} onPage={list.setPage}
        empty={<EmptyState icon={FileText} title={list.active ? 'No assignments match' : 'No assignments yet'} message={list.active ? 'Try a different search or clear the filters.' : isStudent ? 'New work appears here when your teachers post it.' : 'Create the first assignment for one of your courses.'} />}
      />
      {creating && (
        <FormModal
          title="New assignment" description="Enrolled students are notified when you post it." submitLabel="Post assignment"
          fields={assignmentFields(lookups.courseOptions)} initial={assignmentValues(undefined, list.filters.courseId)} onClose={() => setCreating(false)}
          onSubmit={async (values) => { await api.post('/assignments', assignmentPayload(values)); feedback.success('Assignment posted'); assignments.reload(); }}
        />
      )}
    </>
  );
}
