import { Layers, Pencil, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { asText, type FieldDef } from '../../components/Field';
import { FormModal } from '../../components/FormModal';
import { Button, EmptyState, IconButton } from '../../components/ui';
import { useFeedback } from '../../contexts/FeedbackContext';
import { useApi } from '../../hooks/useApi';
import { semesterOptions, useLookups } from '../../hooks/useLookups';
import { api } from '../../services/api';
import { formatMoney, plural, todayIso } from '../../utils/format';

interface Structure {
  id: number;
  semester: number;
  title: string;
  amount: number;
  program: { id: number; code: string; name: string };
}

const common: FieldDef[] = [
  { name: 'title', label: 'Fee', required: true, half: true, maxLength: 120, placeholder: 'Tuition fee' },
  { name: 'amount', label: 'Amount in rupees', type: 'number', required: true, half: true, min: 1, step: 0.01 },
];

export const Structures = ({ creating, onCreated }: { creating: boolean; onCreated: () => void }) => {
  const feedback = useFeedback();
  const { programs, programOptions } = useLookups();
  const structures = useApi<Structure[]>('/fees/structures');
  const [editing, setEditing] = useState<Structure | null>(null);
  const [billing, setBilling] = useState<Structure | null>(null);
  const remove = async (s: Structure) => {
    const done = await feedback.confirm({
      title: 'Delete fee structure', message: <>Delete <strong>{s.title}</strong> for {s.program.code} semester {s.semester}? Invoices already issued are not affected.</>,
      confirmLabel: 'Delete', danger: true, action: () => api.delete(`/fees/structures/${s.id}`), success: 'Fee structure deleted',
    });
    if (done) structures.reload();
  };
  return (
    <>
      <DataTable
        label="Fee structures" {...structures} rows={structures.data} rowKey={(s) => s.id} onRetry={structures.reload}
        empty={<EmptyState icon={Layers} title="No fee structures yet" message="Set the fee for a program and semester, then bill every student at once." />}
        columns={[
          { header: 'Program', cell: (s) => <><p className="font-medium">{s.program.name}</p><p className="text-ink-2 text-[13px]">{s.program.code}</p></> },
          { header: 'Semester', cell: (s) => s.semester },
          { header: 'Fee', cell: (s) => s.title },
          { header: 'Amount', align: 'right', cell: (s) => <span className="font-medium whitespace-nowrap">{formatMoney(s.amount)}</span> },
          {
            header: 'Actions', hideHeader: true, align: 'right',
            cell: (s) => (
              <div className="flex items-center justify-end gap-1">
                <Button variant="secondary" small icon={Send} onClick={() => setBilling(s)}>Bill students</Button>
                <IconButton label={`Edit ${s.title} for ${s.program.code} semester ${s.semester}`} icon={Pencil} onClick={() => setEditing(s)} />
                <IconButton label={`Delete ${s.title} for ${s.program.code} semester ${s.semester}`} icon={Trash2} danger onClick={() => remove(s)} />
              </div>
            ),
          },
        ]}
      />
      {creating && (
        <FormModal
          title="New fee structure" submitLabel="Create" initial={{}} onClose={onCreated}
          fields={(v) => [
            { name: 'programId', label: 'Program', type: 'select', required: true, options: programOptions, onPick: () => ({ semester: '' }) },
            { name: 'semester', label: 'Semester', type: 'select', required: true, options: semesterOptions(programs.find((p) => String(p.id) === v.programId)?.totalSemesters) },
            ...common,
          ]}
          onSubmit={async (v) => { await api.post('/fees/structures', v); feedback.success('Fee structure created'); structures.reload(); }}
        />
      )}
      {editing && (
        <FormModal
          title="Edit fee structure" description={`${editing.program.name}, semester ${editing.semester}. Invoices already issued keep their amount.`} submitLabel="Save changes"
          initial={{ title: editing.title, amount: asText(editing.amount) }} fields={common} onClose={() => setEditing(null)}
          onSubmit={async (v) => { await api.patch(`/fees/structures/${editing.id}`, v); feedback.success('Fee structure saved'); structures.reload(); }}
        />
      )}
      {billing && (
        <FormModal
          title="Bill students" submitLabel="Create invoices" initial={{ dueDate: todayIso(30) }} onClose={() => setBilling(null)}
          description={`${formatMoney(billing.amount)} for every active ${billing.program.code} semester ${billing.semester} student who has not been billed for ${billing.title}.`}
          fields={[{ name: 'dueDate', label: 'Due on', type: 'date', required: true }]}
          onSubmit={async (v) => {
            const { created } = await api.post<{ created: number }>(`/fees/structures/${billing.id}/generate`, v);
            feedback.success(created ? `${plural(created, 'invoice')} created` : 'Every student already has this invoice');
          }}
        />
      )}
    </>
  );
};
