import { CircleAlert, CircleCheck, ReceiptText, Wallet } from 'lucide-react';
import { useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { Button, EmptyState, FilterBar, FilterSelect, PageHeader, StatCard, StatusBadge } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { useListParams } from '../../hooks/useListParams';
import type { FeeRecord, FeeTotals } from '../../types';
import { formatDate, formatMoney } from '../../utils/format';
import { feeStatus, InvoiceModal } from './InvoiceModal';

export const FEE_STATUSES = [
  { value: 'UNPAID', label: 'Unpaid' }, { value: 'PARTIAL', label: 'Partly paid' }, { value: 'PAID', label: 'Paid' }, { value: 'OVERDUE', label: 'Overdue' },
];

export default function StudentFees() {
  const list = useListParams(['status'] as const);
  const fees = useApi<FeeRecord[]>('/fees', list.params);
  // The cards always describe the whole account, whatever the list is filtered to.
  const account = useApi<FeeRecord[]>('/fees', { pageSize: 1 });
  const totals = (account.body as { totals?: FeeTotals } | undefined)?.totals;
  const [open, setOpen] = useState<number | null>(null);
  const money = (value?: number) => (value === undefined ? '…' : formatMoney(value));
  return (
    <>
      <PageHeader title="My fees" description="Invoices and receipts. Pay at the accounts office or by bank transfer, quoting your invoice number." />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Outstanding" value={money(totals?.outstanding)} detail={totals?.outstanding ? 'Still to pay' : 'Nothing to pay'} icon={CircleAlert} />
        <StatCard label="Paid" value={money(totals?.paid)} detail="Received so far" icon={CircleCheck} />
        <StatCard label="Total billed" value={money(totals?.billed)} detail={`${totals?.records ?? 0} invoices`} icon={Wallet} />
      </div>
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <FilterSelect label="Status" all="All invoices" options={FEE_STATUSES} value={list.filters.status} onChange={(v) => list.set('status', v)} />
      </FilterBar>
      <DataTable
        label="My invoices" {...fees} rows={fees.data} rowKey={(f) => f.id} onRetry={fees.reload} onPage={list.setPage}
        empty={<EmptyState icon={ReceiptText} title="No invoices" message={list.active ? 'No invoices have this status.' : 'Invoices appear here when the administration issues them.'} />}
        columns={[
          { header: 'Fee', cell: (f) => <><p className="font-medium">{f.title}</p><p className="text-ink-2 text-[13px]">{f.invoiceNo}</p></> },
          { header: 'Due on', cell: (f) => <span className="whitespace-nowrap">{formatDate(f.dueDate)}</span> },
          { header: 'Amount', align: 'right', cell: (f) => <span className="whitespace-nowrap">{formatMoney(f.amount)}</span> },
          { header: 'Paid', align: 'right', cell: (f) => <span className="whitespace-nowrap">{formatMoney(f.paid)}</span> },
          { header: 'Balance', align: 'right', cell: (f) => <span className="font-medium whitespace-nowrap">{formatMoney(f.balance)}</span> },
          { header: 'Status', cell: (f) => <StatusBadge status={feeStatus(f)} /> },
          { header: 'Actions', hideHeader: true, align: 'right', cell: (f) => <Button variant="secondary" small onClick={() => setOpen(f.id)}>View receipts</Button> },
        ]}
      />
      {open && <InvoiceModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
