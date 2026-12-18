import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FormModal } from '../components/FormModal';
import { asText, type FieldDef } from '../components/Field';
import { Button, Card, EmptyState, ErrorState, IconButton, PageHeader, PageSkeleton } from '../components/ui';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import type { Department } from '../types';

export const departmentFields: FieldDef[] = [
  { name: 'code', label: 'Code', required: true, half: true, maxLength: 10, placeholder: 'CS' },
  { name: 'name', label: 'Name', required: true, half: true, maxLength: 120, placeholder: 'Computer Science' },
  { name: 'description', label: 'Description', type: 'textarea', maxLength: 500 },
];

export default function DepartmentsPage() {
  const feedback = useFeedback();
  const { data, error, reload } = useApi<Department[]>('/departments');
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  if (error && !data) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <PageSkeleton />;

  const remove = async (d: Department) => {
    const done = await feedback.confirm({
      title: 'Delete department',
      message: <>Delete <strong>{d.name}</strong>? Only departments without programs, teachers or courses can be deleted.</>,
      confirmLabel: 'Delete department',
      danger: true,
      action: () => api.delete(`/departments/${d.id}`),
      success: `${d.name} was deleted`,
    });
    if (done) reload();
  };

  return (
    <>
      <PageHeader title="Departments" description="Departments and the programs they offer." actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add department</Button>} />
      {data.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {data.map((d) => (
            <article key={d.id} className="border-line bg-surface rounded-xl border p-5 shadow-(--shadow-card)">
              <div className="flex items-start gap-4">
                <span className="bg-brand-900 flex h-11 min-w-11 items-center justify-center rounded-lg px-2 font-semibold text-white">{d.code}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold"><Link to={`/departments/${d.id}`} className="hover:text-brand-700 hover:underline">{d.name}</Link></h2>
                  <p className="text-ink-2 mt-0.5">{d.description ?? 'No description'}</p>
                </div>
                <div className="-mt-1 -mr-2 flex">
                  <IconButton label={`Edit ${d.name}`} icon={Pencil} onClick={() => setEditing(d)} />
                  <IconButton label={`Delete ${d.name}`} icon={Trash2} danger onClick={() => remove(d)} />
                </div>
              </div>
              <dl className="border-line mt-5 grid grid-cols-4 border-t pt-4">
                {([['Students', d.students], ['Teachers', d.teachers], ['Courses', d.courses], ['Programs', d.programs.length]] as const).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-ink-2 text-[13px]">{label}</dt>
                    <dd className="text-lg font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-ink-2 mt-3 text-[13px]">{d.programs.map((p) => p.name).join(', ') || 'No programs yet'}</p>
            </article>
          ))}
        </div>
      ) : (
        <Card><EmptyState icon={Building2} title="No departments yet" message="Add a department, then give it programs, teachers and courses." /></Card>
      )}
      {editing && (
        <FormModal
          title={editing === 'new' ? 'Add department' : `Edit ${editing.name}`}
          fields={departmentFields}
          initial={editing === 'new' ? {} : { code: editing.code, name: editing.name, description: asText(editing.description) }}
          submitLabel={editing === 'new' ? 'Add department' : 'Save changes'}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            if (editing === 'new') await api.post('/departments', values);
            else await api.patch(`/departments/${editing.id}`, values);
            feedback.success('Department saved');
            reload();
          }}
        />
      )}
    </>
  );
}
