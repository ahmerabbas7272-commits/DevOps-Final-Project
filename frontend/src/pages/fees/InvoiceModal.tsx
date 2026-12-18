import { Modal } from '../../components/Modal';
import { Button, Details, ErrorState, Skeleton, StatusBadge } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import type { FeeRecord } from '../../types';
import { formatDate, formatMoney, sentence } from '../../utils/format';

export const feeStatus = (fee: FeeRecord) => (fee.overdue ? 'OVERDUE' : fee.status);

/** One invoice with every payment made against it. */
export const InvoiceModal = ({ id, onClose }: { id: number; onClose: () => void }) => {
  const { data: fee, error, reload } = useApi<FeeRecord>(`/fees/${id}`);
  return (
    <Modal title={fee ? `Invoice ${fee.invoiceNo}` : 'Invoice'} onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {error ? <ErrorState message={error} onRetry={reload} /> : !fee ? <Skeleton className="h-64" /> : (
        <>
          <Details
            items={[
              ['Student', fee.student ? `${fee.student.user.fullName} (${fee.student.studentNo})` : null],
              ['Fee', fee.title], ['Semester', fee.semester], ['Due on', formatDate(fee.dueDate)], ['Status', <StatusBadge key="status" status={feeStatus(fee)} />],
              ['Amount', formatMoney(fee.amount)], ['Paid', formatMoney(fee.paid)], ['Balance', formatMoney(fee.balance)],
            ]}
          />
          <h3 className="mt-6 mb-2 font-semibold">Payments</h3>
          {!fee.payments.length && <p className="text-ink-2">No payments have been recorded.</p>}
          <ul>
            {fee.payments.map((p) => (
              <li key={p.id} className="border-line flex items-start justify-between gap-4 border-t py-3">
                <div className="min-w-0">
                  <p className="font-medium">{p.receiptNo}</p>
                  <p className="text-ink-2 text-[13px]">{formatDate(p.paidAt)} · {sentence(p.method)}{p.reference && ` · ${p.reference}`}</p>
                  {p.receivedBy && <p className="text-ink-2 text-[13px]">Received by {p.receivedBy.fullName}</p>}
                </div>
                <p className="font-medium whitespace-nowrap tabular-nums">{formatMoney(p.amount)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
};
