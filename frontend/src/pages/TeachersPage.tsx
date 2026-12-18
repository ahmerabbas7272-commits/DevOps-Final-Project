import { Pencil, Presentation, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { personPayload, teacherFields, teacherValues } from '../components/personForms';
import { TemporaryPassword, type NewCredentials } from '../components/TemporaryPassword';
import { Button, EmptyState, FilterBar, FilterSelect, IconButton, PageHeader, Person, SearchInput, StatusBadge } from '../components/ui';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { Teacher } from '../types';

export default function TeachersPage() {
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['search', 'departmentId', 'status'] as const);
  const teachers = useApi<Teacher[]>('/teachers', list.params);
  const [editing, setEditing] = useState<Teacher | 'new' | null>(null);
  const [credentials, setCredentials] = useState<NewCredentials | null>(null);

  const remove = async (t: Teacher) => {
    const done = await feedback.confirm({
      title: 'Delete teacher',
      message: <>Delete <strong>{t.fullName}</strong> ({t.employeeNo}) permanently? Teachers with courses must have them reassigned first.</>,
      confirmLabel: 'Delete teacher',
      danger: true,
      action: () => api.delete(`/teachers/${t.id}`),
      success: `${t.fullName} was deleted`,
    });
    if (done) teachers.reload();
  };

  return (
    <>
      <PageHeader title="Teachers" description="Teaching staff, their departments and their courses." actions={<Button icon={UserPlus} onClick={() => setEditing('new')}>Add teacher</Button>} />
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <SearchInput value={list.filters.search} onChange={(v) => list.set('search', v)} placeholder="Search name, ID or email" />
        <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={list.filters.departmentId} onChange={(v) => list.set('departmentId', v)} />
        <FilterSelect label="Status" all="Any status" options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }, { value: 'SUSPENDED', label: 'Suspended' }]} value={list.filters.status} onChange={(v) => list.set('status', v)} />
      </FilterBar>
      <DataTable
        label="Teachers"
        {...teachers}
        rows={teachers.data}
        onRetry={teachers.reload}
        onPage={list.setPage}
        rowKey={(t) => t.id}
        empty={<EmptyState icon={Presentation} title={list.active ? 'No teachers match' : 'No teachers yet'} message={list.active ? 'Try a different search or clear the filters.' : 'Add the first teacher to get started.'} />}
        columns={[
          { header: 'Teacher', cell: (t) => <Person name={t.fullName} detail={t.email} to={`/teachers/${t.id}`} /> },
          { header: 'Employee ID', cell: (t) => <span className="whitespace-nowrap tabular-nums">{t.employeeNo}</span> },
          { header: 'Department', cell: (t) => <><p>{t.department.name}</p><p className="text-ink-2 text-[13px]">{t.designation}</p></> },
          { header: 'Courses', cell: (t) => t.courses.map((c) => c.code).join(', ') || <span className="text-ink-2">None</span> },
          { header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
          {
            header: 'Actions', hideHeader: true, align: 'right',
            cell: (t) => (
              <div className="flex justify-end">
                <IconButton label={`Edit ${t.fullName}`} icon={Pencil} onClick={() => setEditing(t)} disabled={lookups.loading} />
                <IconButton label={`Delete ${t.fullName}`} icon={Trash2} danger onClick={() => remove(t)} />
              </div>
            ),
          },
        ]}
      />
      {editing && (
        <FormModal
          title={editing === 'new' ? 'Add teacher' : `Edit ${editing.fullName}`}
          description={editing === 'new' ? 'The employee ID is created automatically.' : editing.employeeNo}
          fields={teacherFields(lookups, editing !== 'new')}
          initial={teacherValues(editing === 'new' ? undefined : editing)}
          submitLabel={editing === 'new' ? 'Add teacher' : 'Save changes'}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            const body = personPayload(values, true);
            if (editing === 'new') {
              const created = await api.post<Teacher & { temporaryPassword: string | null }>('/teachers', body);
              feedback.success(`${created.fullName} was added as ${created.employeeNo}`);
              if (created.temporaryPassword) setCredentials({ name: created.fullName, email: created.email, password: created.temporaryPassword });
            } else {
              await api.patch(`/teachers/${editing.id}`, body);
              feedback.success('Teacher saved');
            }
            teachers.reload();
          }}
        />
      )}
      {credentials && <TemporaryPassword credentials={credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}
