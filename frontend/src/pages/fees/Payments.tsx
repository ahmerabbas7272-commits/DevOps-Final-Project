import { ReceiptText } from 'lucide-react';
import { DataTable } from '../../components/DataTable';
import { DateRange, EmptyState, FilterBar, Person, SearchInput } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import type { FeePayment } from '../../types';
import { formatDate, formatMoney, sentence } from '../../utils/format';
import type { FeeList } from './AdminFees';

type PaymentRow = FeePayment & { feeRecord: { id: number; invoiceNo: string; title: string; student: { id: number; studentNo: string; user: { fullName: string } } } };

export const Payments = ({ list }: { list: FeeList }) => {
  const { search, from, to } = list.filters;
  const payments = useApi<PaymentRow[]>('/fees/payments', { search, from, to, page: list.page, pageSize: 10 });
  return (
    <>
      <FilterBar>
        <SearchInput value={search} onChange={(v) => list.set('search', v)} placeholder="Search receipt, invoice or student" />
        <DateRange label="Payment date" from={from} to={to} onChange={list.set} />
      </FilterBar>
      <DataTable
        label="Payments" {...payments} rows={payments.data} rowKey={(p) => p.id} onRetry={payments.reload} onPage={list.setPage}
        empty={<EmptyState icon={ReceiptText} title="No payments found" message="Payments recorded against invoices appear here." />}
        columns={[
          { header: 'Receipt', cell: (p) => <span className="font-medium whitespace-nowrap">{p.receiptNo}</span> },
          { header: 'Student', cell: ({ feeRecord: { student: s } }) => <Person name={s.user.fullName} detail={s.studentNo} to={`/students/${s.id}`} /> },
          { header: 'Invoice', cell: (p) => <><p className="whitespace-nowrap">{p.feeRecord.invoiceNo}</p><p className="text-ink-2 text-[13px]">{p.feeRecord.title}</p></> },
          { header: 'Received on', cell: (p) => <><p className="whitespace-nowrap">{formatDate(p.paidAt)}</p>{p.receivedBy && <p className="text-ink-2 text-[13px]">by {p.receivedBy.fullName}</p>}</> },
          { header: 'Method', cell: (p) => <><p>{sentence(p.method)}</p>{p.reference && <p className="text-ink-2 text-[13px]">{p.reference}</p>}</> },
          { header: 'Amount', align: 'right', cell: (p) => <span className="font-medium whitespace-nowrap">{formatMoney(p.amount)}</span> },
        ]}
      />
    </>
  );
};
