import { History } from 'lucide-react';
import { DataTable } from '../components/DataTable';
import { DateRange, EmptyState, FilterBar, PageHeader, SearchInput } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import type { Role } from '../types';
import { formatDateTime, sentence } from '../utils/format';

interface LogEntry {
  id: number;
  action: string;
  entity: string;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
  user: { fullName: string; role: Role } | null;
}

export default function ActivityPage() {
  const list = useListParams(['search', 'from', 'to'] as const, 15);
  const logs = useApi<LogEntry[]>('/audit-logs', list.params);
  return (
    <>
      <PageHeader title="Activity log" description="Who changed what, and when. Entries cannot be edited or deleted." />
      <FilterBar onClear={list.active ? list.clear : undefined}>
        <SearchInput value={list.filters.search} onChange={(v) => list.set('search', v)} placeholder="Search activity or person" />
        <DateRange label="Activity date" from={list.filters.from} to={list.filters.to} onChange={list.set} />
      </FilterBar>
      <DataTable
        label="Activity" {...logs} rows={logs.data} rowKey={(l) => l.id} onRetry={logs.reload} onPage={list.setPage}
        empty={<EmptyState icon={History} title={list.active ? 'No activity matches' : 'No activity yet'} message={list.active ? 'Try a different search or clear the filters.' : 'Changes made by staff appear here.'} />}
        columns={[
          { header: 'When', cell: (l) => <span className="whitespace-nowrap">{formatDateTime(l.createdAt)}</span> },
          { header: 'Person', cell: (l) => <><p className="font-medium whitespace-nowrap">{l.user?.fullName ?? 'Unknown'}</p>{l.user && <p className="text-ink-2 text-[13px]">{sentence(l.user.role)}</p>}</> },
          { header: 'Activity', cell: (l) => l.summary },
          { header: 'Address', cell: (l) => <span className="text-ink-2 whitespace-nowrap">{l.ipAddress ?? '–'}</span> },
        ]}
      />
    </>
  );
}
