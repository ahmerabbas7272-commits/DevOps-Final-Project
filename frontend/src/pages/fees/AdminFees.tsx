import { BellRing, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, PageHeader, Tabs } from '../../components/ui';
import { useFeedback } from '../../contexts/FeedbackContext';
import { useListParams } from '../../hooks/useListParams';
import { api } from '../../services/api';
import { plural } from '../../utils/format';
import { Invoices } from './Invoices';
import { Payments } from './Payments';
import { Structures } from './Structures';

type View = 'invoices' | 'payments' | 'structures';

export default function AdminFees() {
  const feedback = useFeedback();
  const list = useListParams(['view', 'search', 'status', 'departmentId', 'semester', 'from', 'to'] as const);
  const view = (list.filters.view || 'invoices') as View;
  const [creating, setCreating] = useState(false);
  const remind = async () => {
    let sent = 0;
    const done = await feedback.confirm({
      title: 'Send fee reminders', message: 'Every active student with an unpaid invoice that is overdue or due within a week gets a notification.',
      confirmLabel: 'Send reminders', action: async () => { sent = (await api.post<{ sent: number }>('/fees/reminders')).sent; },
    });
    if (done) feedback.success(sent ? `${plural(sent, 'reminder')} sent` : 'No invoices need a reminder');
  };
  return (
    <>
      <PageHeader
        title="Fees" description="Invoices, payments and the fee set for each semester."
        actions={
          view !== 'payments' && (
            <>
              {view === 'invoices' && <Button variant="secondary" icon={BellRing} onClick={remind}>Send reminders</Button>}
              <Button icon={Plus} onClick={() => setCreating(true)}>{view === 'invoices' ? 'New invoice' : 'New fee structure'}</Button>
            </>
          )
        }
      />
      <Tabs<View>
        label="Fee views" value={view} onChange={(v) => list.reset({ view: v === 'invoices' ? '' : v })}
        tabs={[{ id: 'invoices', label: 'Invoices' }, { id: 'payments', label: 'Payments' }, { id: 'structures', label: 'Fee structures' }]}
      />
      {view === 'invoices' && <Invoices list={list} creating={creating} onCreated={() => setCreating(false)} />}
      {view === 'payments' && <Payments list={list} />}
      {view === 'structures' && <Structures creating={creating} onCreated={() => setCreating(false)} />}
    </>
  );
}

export type FeeList = ReturnType<typeof useListParams<'view' | 'search' | 'status' | 'departmentId' | 'semester' | 'from' | 'to'>>;
