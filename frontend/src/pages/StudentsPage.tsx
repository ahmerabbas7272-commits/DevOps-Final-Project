import { GraduationCap, Pencil, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DataTable, type Column } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { personPayload, studentFields, studentValues } from '../components/personForms';
import { TemporaryPassword, type NewCredentials } from '../components/TemporaryPassword';
import { Button, EmptyState, FilterBar, FilterSelect, IconButton, PageHeader, Person, SearchInput, StatusBadge } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { semesterOptions, useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { Student } from '../types';
import { formatDate } from '../utils/format';

export default function StudentsPage() {
  const isAdmin = useUser().role === 'ADMIN';
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['search', 'departmentId', 'courseId', 'semester', 'status', 'sort'] as const);
  const students = useApi<Student[]>('/students', list.params);
  const [search, setSearch] = useSearchParams();
  const [editing, setEditing] = useState<Student | 'new' | null>(isAdmin && search.has('new') ? 'new' : null);
  const [credentials, setCredentials] = useState<NewCredentials | null>(null);

  const closeForm = () => {
    setEditing(null);
    if (search.has('new')) setSearch((old) => { old.delete('new'); return old; }, { replace: true });
  };

  const remove = async (s: Student) => {
    const done = await feedback.confirm({
      title: 'Delete student',
      message: <>Delete <strong>{s.fullName}</strong> ({s.studentNo}) permanently? Students with attendance, results or payments cannot be deleted. Set those accounts to inactive instead.</>,
      confirmLabel: 'Delete student',
      danger: true,
      action: () => api.delete(`/students/${s.id}`),
      success: `${s.fullName} was deleted`,
    });
    if (done) students.reload();
  };

  const columns: Column<Student>[] = [
    { header: 'Student', cell: (s) => <Person name={s.fullName} detail={s.email} to={`/students/${s.id}`} /> },
    { header: 'Student ID', cell: (s) => <span className="whitespace-nowrap tabular-nums">{s.studentNo}</span> },
    { header: 'Program', cell: (s) => <><p>{s.program.code}</p><p className="text-ink-2 text-[13px]">{s.department.name}</p></> },
    { header: 'Semester', cell: (s) => s.semester, align: 'right' },
    { header: 'Enrolled', cell: (s) => <span className="whitespace-nowrap">{formatDate(s.enrollmentDate)}</span> },
    { header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
  ];
  if (isAdmin) {
    columns.push({
      header: 'Actions', hideHeader: true, align: 'right',
      cell: (s) => (
        <div className="flex justify-end">
          <IconButton label={`Edit ${s.fullName}`} icon={Pencil} onClick={() => setEditing(s)} disabled={lookups.loading} />
          <IconButton label={`Delete ${s.fullName}`} icon={Trash2} danger onClick={() => remove(s)} />
        </div>
      ),
    });
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Students' : 'My students'}
        description={isAdmin ? 'Register students and keep their records up to date.' : 'Everyone enrolled in your courses.'}
        actions={isAdmin && <Button icon={UserPlus} onClick={() => setEditing('new')}>Add student</Button>}
      />
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <SearchInput value={list.filters.search} onChange={(v) => list.set('search', v)} placeholder="Search name, ID or email" />
        {isAdmin ? (
          <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={list.filters.departmentId} onChange={(v) => list.set('departmentId', v)} />
        ) : (
          <FilterSelect label="Course" all="All my courses" options={lookups.courseOptions} value={list.filters.courseId} onChange={(v) => list.set('courseId', v)} />
        )}
        <FilterSelect label="Semester" all="All semesters" options={semesterOptions()} value={list.filters.semester} onChange={(v) => list.set('semester', v)} />
        <FilterSelect label="Status" all="Any status" options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }, { value: 'SUSPENDED', label: 'Suspended' }]} value={list.filters.status} onChange={(v) => list.set('status', v)} />
        <FilterSelect label="Sort by" all="Newest first" options={[{ value: 'name', label: 'Name, A to Z' }, { value: 'studentNo', label: 'Student ID' }]} value={list.filters.sort} onChange={(v) => list.set('sort', v)} />
      </FilterBar>
      <DataTable
        label="Students"
        columns={columns}
        rows={students.data}
        rowKey={(s) => s.id}
        loading={students.loading}
        fetching={students.fetching}
        error={students.error}
        onRetry={students.reload}
        meta={students.meta}
        onPage={list.setPage}
        empty={
          list.active
            ? <EmptyState icon={GraduationCap} title="No students match" message="Try a different search or clear the filters." />
            : <EmptyState icon={GraduationCap} title="No students yet" message={isAdmin ? 'Add the first student to get started.' : 'Students appear here once they are enrolled in your courses.'} />
        }
      />
      {editing && !lookups.loading && (
        <FormModal
          title={editing === 'new' ? 'Add student' : `Edit ${editing.fullName}`}
          description={editing === 'new' ? 'The student ID is created automatically.' : editing.studentNo}
          fields={studentFields(lookups, editing !== 'new')}
          initial={studentValues(editing === 'new' ? undefined : editing)}
          submitLabel={editing === 'new' ? 'Add student' : 'Save changes'}
          onClose={closeForm}
          onSubmit={async (values) => {
            const body = personPayload(values, false);
            if (editing === 'new') {
              const created = await api.post<Student & { temporaryPassword: string | null }>('/students', body);
              feedback.success(`${created.fullName} was added as ${created.studentNo}`);
              if (created.temporaryPassword) setCredentials({ name: created.fullName, email: created.email, password: created.temporaryPassword });
            } else {
              await api.patch(`/students/${editing.id}`, body);
              feedback.success('Student saved');
            }
            students.reload();
          }}
        />
      )}
      {credentials && <TemporaryPassword credentials={credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}
