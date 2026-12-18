import { BellRing, CircleAlert, CircleCheck, HandCoins, Pencil, ReceiptText, Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { asText, type FieldDef } from '../../components/Field';
import { FormModal } from '../../components/FormModal';
import { Button, EmptyState, FilterBar, FilterSelect, IconButton, Person, SearchInput, StatCard, StatusBadge } from '../../components/ui';
import { useFeedback } from '../../contexts/FeedbackContext';
import { useApi } from '../../hooks/useApi';
import { semesterOptions, useLookups } from '../../hooks/useLookups';
import { api } from '../../services/api';
import type { FeeRecord, FeeTotals, Student } from '../../types';
import { formatDate, formatMoney, todayIso } from '../../utils/format';
import type { FeeList } from './AdminFees';
import { feeStatus, InvoiceModal } from './InvoiceModal';
import { FEE_STATUSES } from './StudentFees';

const METHODS = [{ value: 'CASH', label: 'Cash' }, { value: 'BANK_TRANSFER', label: 'Bank transfer' }, { value: 'CHEQUE', label: 'Cheque' }, { value: 'CARD', label: 'Card at the counter' }];

const invoiceFields: FieldDef[] = [
  { name: 'title', label: 'Fee', required: true, maxLength: 120, placeholder: 'Semester 3 tuition fee' },
  { name: 'semester', label: 'Semester', type: 'select', required: true, half: true, options: semesterOptions() },
  { name: 'amount', label: 'Amount in rupees', type: 'number', required: true, half: true, min: 1, step: 0.01 },
  { name: 'dueDate', label: 'Due on', type: 'date', required: true, half: true },
];

const NewInvoice = ({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) => {
  const feedback = useFeedback();
  const { programOptions } = useLookups();
  const [programId, setProgramId] = useState('');
  const students = useApi<Student[]>(programId ? '/students' : null, { programId, pageSize: 100 });
  return (
    <FormModal
      title="New invoice" description="The student is notified." submitLabel="Create invoice" initial={{ dueDate: todayIso(30) }} onClose={onClose}
      fields={[
        { name: 'program', label: 'Program', type: 'select', required: true, options: programOptions, onPick: (v) => { setProgramId(String(v)); return { studentId: '' }; } },
        {
          name: 'studentId', label: 'Student', type: 'select', required: true, disabled: !programId || students.fetching,
          placeholder: !programId ? 'Choose a program first' : students.fetching ? 'Loading students…' : 'Choose…',
          options: programId ? (students.data ?? []).map((s) => ({ value: s.id, label: `${s.fullName} (${s.studentNo})` })) : [],
        },
        ...invoiceFields,
      ]}
      onSubmit={async ({ program: _program, ...values }) => { await api.post('/fees', values); feedback.success('Invoice created'); onSaved(); }}
    />
  );
};

export const Invoices = ({ list, creating, onCreated }: { list: FeeList; creating: boolean; onCreated: () => void }) => {
  const feedback = useFeedback();
  const lookups = useLookups();
  const { search, status, departmentId, semester } = list.filters;
  const fees = useApi<FeeRecord[]>('/fees', { search, status, departmentId, semester, page: list.page, pageSize: 10 });
  const totals = (fees.body as { totals?: FeeTotals } | undefined)?.totals;
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState<FeeRecord | null>(null);
  const [paying, setPaying] = useState<FeeRecord | null>(null);
  const filtered = Boolean(search || status || departmentId || semester);
  const money = (value?: number) => (value === undefined ? '…' : formatMoney(value));
  const scope = filtered ? 'In this selection' : 'Across all invoices';

  const remind = (f: FeeRecord) =>
    api.post('/fees/reminders', { feeRecordIds: [f.id] }).then(() => feedback.success(`Reminder sent to ${f.student?.user.fullName}`), feedback.error);
  const remove = async (f: FeeRecord) => {
    const done = await feedback.confirm({
      title: 'Delete invoice', message: <>Delete invoice <strong>{f.invoiceNo}</strong> for {f.student?.user.fullName}? Invoices with payments cannot be deleted.</>,
      confirmLabel: 'Delete invoice', danger: true, action: () => api.delete(`/fees/${f.id}`), success: 'Invoice deleted',
    });
    if (done) fees.reload();
  };

  return (
    <>
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Billed" value={money(totals?.billed)} detail={scope} icon={Wallet} />
        <StatCard label="Collected" value={money(totals?.paid)} detail={totals?.billed ? `${Math.round((totals.paid / totals.billed) * 100)}% of the amount billed` : scope} icon={CircleCheck} />
        <StatCard label="Outstanding" value={money(totals?.outstanding)} detail={scope} icon={CircleAlert} />
      </div>
      <FilterBar onClear={filtered ? list.clear : undefined}>
        <SearchInput value={search} onChange={(v) => list.set('search', v)} placeholder="Search student or invoice" />
        <FilterSelect label="Status" all="All statuses" options={FEE_STATUSES} value={status} onChange={(v) => list.set('status', v)} />
        <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={departmentId} onChange={(v) => list.set('departmentId', v)} />
        <FilterSelect label="Semester" all="All semesters" options={semesterOptions()} value={semester} onChange={(v) => list.set('semester', v)} />
      </FilterBar>
      <DataTable
        label="Invoices" {...fees} rows={fees.data} rowKey={(f) => f.id} onRetry={fees.reload} onPage={list.setPage}
        empty={<EmptyState icon={ReceiptText} title={filtered ? 'No invoices match' : 'No invoices yet'} message={filtered ? 'Try a different search or clear the filters.' : 'Create an invoice, or bill a whole semester from Fee structures.'} />}
        columns={[
          { header: 'Student', cell: (f) => f.student && <Person name={f.student.user.fullName} detail={f.student.studentNo} to={`/students/${f.student.id}`} /> },
          { header: 'Invoice', cell: (f) => <><button type="button" onClick={() => setOpen(f.id)} className="hover:text-brand-700 font-medium whitespace-nowrap underline-offset-2 hover:underline">{f.invoiceNo}</button><p className="text-ink-2 text-[13px]">{f.title}</p></> },
          { header: 'Due on', cell: (f) => <span className="whitespace-nowrap">{formatDate(f.dueDate)}</span> },
          { header: 'Amount', align: 'right', cell: (f) => <span className="whitespace-nowrap">{formatMoney(f.amount)}</span> },
          { header: 'Balance', align: 'right', cell: (f) => <span className="font-medium whitespace-nowrap">{formatMoney(f.balance)}</span> },
          { header: 'Status', cell: (f) => <StatusBadge status={feeStatus(f)} /> },
          {
            header: 'Actions', hideHeader: true, align: 'right',
            cell: (f) => (
              <div className="flex items-center justify-end gap-1">
                {f.status !== 'PAID' && <Button variant="secondary" small icon={HandCoins} onClick={() => setPaying(f)}>Record payment</Button>}
                {f.status !== 'PAID' && <IconButton label={`Send a reminder for ${f.invoiceNo}`} icon={BellRing} onClick={() => remind(f)} />}
                <IconButton label={`Edit ${f.invoiceNo}`} icon={Pencil} onClick={() => setEditing(f)} />
                <IconButton label={`Delete ${f.invoiceNo}`} icon={Trash2} danger onClick={() => remove(f)} />
              </div>
            ),
          },
        ]}
      />
      {creating && <NewInvoice onClose={onCreated} onSaved={fees.reload} />}
      {open && <InvoiceModal id={open} onClose={() => setOpen(null)} />}
      {editing && (
        <FormModal
          title={`Edit ${editing.invoiceNo}`} description={editing.student?.user.fullName} fields={invoiceFields} submitLabel="Save changes" onClose={() => setEditing(null)}
          initial={{ title: editing.title, semester: String(editing.semester), amount: asText(editing.amount), dueDate: editing.dueDate.slice(0, 10) }}
          onSubmit={async (v) => { await api.patch(`/fees/${editing.id}`, v); feedback.success('Invoice saved'); fees.reload(); }}
        />
      )}
      {paying && (
        <FormModal
          title="Record payment" description={`${paying.student?.user.fullName}, ${paying.invoiceNo}. The balance is ${formatMoney(paying.balance)}.`} submitLabel="Record payment" onClose={() => setPaying(null)}
          initial={{ amount: String(paying.balance), method: 'CASH', paidAt: todayIso() }}
          fields={[
            { name: 'amount', label: 'Amount in rupees', type: 'number', required: true, half: true, min: 1, max: paying.balance, step: 0.01 },
            { name: 'method', label: 'Method', type: 'select', required: true, half: true, options: METHODS },
            { name: 'paidAt', label: 'Received on', type: 'date', required: true, half: true, max: todayIso() },
            { name: 'reference', label: 'Reference', half: true, maxLength: 100, placeholder: 'Bank or cheque number' },
          ]}
          onSubmit={async (v) => { await api.post(`/fees/${paying.id}/payments`, v); feedback.success('Payment recorded'); fees.reload(); }}
        />
      )}
    </>
  );
};
