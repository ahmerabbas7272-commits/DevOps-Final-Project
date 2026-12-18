import { Download, FileSearch } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type Column } from '../components/DataTable';
import { Button, Card, DateRange, EmptyState, ErrorState, FilterBar, FilterSelect, PageHeader, Skeleton, StatusBadge } from '../components/ui';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { useLookups } from '../hooks/useLookups';
import { download } from '../services/api';
import type { Report } from '../types';
import { cx, formatDate, formatMoney } from '../utils/format';

const TYPES = [
  { id: 'enrollment', label: 'Student enrollment' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'fees', label: 'Fee invoices' },
  { id: 'payments', label: 'Fee collection' },
  { id: 'results', label: 'Examination results' },
  { id: 'courses', label: 'Course enrollment' },
  { id: 'departments', label: 'Departments' },
];
// Fees and departments are not tied to a course.
const BY_COURSE = ['enrollment', 'attendance', 'results', 'courses'];
const MONEY = ['amount', 'paid', 'balance', 'collected'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 15;

type Row = Report['rows'][number] & { _id: number };

const show = (key: string, value: string | number | null) => {
  if (value === null || value === '') return '–';
  if (key === 'status' || key === 'outcome') return <StatusBadge status={String(value)} />;
  if (MONEY.includes(key)) return <span className="whitespace-nowrap">{formatMoney(Number(value))}</span>;
  if (ISO_DATE.test(String(value))) return <span className="whitespace-nowrap">{formatDate(String(value))}</span>;
  // Keep IDs, codes and names on one line; only long text may wrap.
  return String(value).length <= 24 ? <span className="whitespace-nowrap">{value}</span> : value;
};

export default function ReportsPage() {
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['type', 'from', 'to', 'departmentId', 'courseId'] as const);
  const type = TYPES.some((t) => t.id === list.filters.type) ? list.filters.type : 'enrollment';
  const { from, to, departmentId, courseId } = list.filters;
  const params = { from, to, departmentId, courseId: BY_COURSE.includes(type) ? courseId : '' };
  const report = useApi<Report>(`/reports/${type}`, params);
  const [exporting, setExporting] = useState(false);
  const data = report.data;

  const exportCsv = async () => {
    setExporting(true);
    try {
      await download(`/reports/${type}`, `${type}-report.csv`, { ...params, format: 'csv' });
    } catch (error) {
      feedback.error(error);
    } finally {
      setExporting(false);
    }
  };

  const total = data?.rows.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(list.page, totalPages);
  const rows = data?.rows.map((r, i) => ({ ...r, _id: i })).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) as Row[] | undefined;
  const columns: Column<Row>[] = (data?.columns ?? []).map((c) => ({
    header: c.label,
    align: data?.rows.some((r) => typeof r[c.key] === 'number') ? 'right' : undefined,
    cell: (r) => show(c.key, r[c.key]),
  }));

  return (
    <>
      <PageHeader title="Reports" description="Choose a report, narrow it by date, department or course, and export the result." actions={<Button icon={Download} onClick={exportCsv} loading={exporting} disabled={!total}>Export CSV</Button>} />
      <div className="grid items-start gap-5 xl:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Reports" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 xl:flex-col">
          {TYPES.map((t) => (
            <button
              key={t.id} type="button" aria-current={t.id === type ? 'page' : undefined} onClick={() => list.set('type', t.id)}
              className={cx('rounded-lg px-3 py-2 text-left font-medium whitespace-nowrap transition-colors', t.id === type ? 'bg-brand-100 text-brand-800' : 'text-ink-2 hover:bg-sunken hover:text-ink')}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          <FilterBar onClear={from || to || departmentId || params.courseId ? () => list.reset({ type }) : undefined}>
            <DateRange label={data?.dateField ?? 'Date'} from={from} to={to} onChange={list.set} />
            <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={departmentId} onChange={(v) => list.set('departmentId', v)} />
            {BY_COURSE.includes(type) && <FilterSelect label="Course" all="All courses" options={lookups.courseOptions} value={courseId} onChange={(v) => list.set('courseId', v)} />}
          </FilterBar>
          {report.error ? <Card><ErrorState message={report.error} onRetry={report.reload} /></Card> : !data ? <Skeleton className="h-96 rounded-xl" /> : (
            <Card title={data.title} description={from || to ? `Filtered by ${data.dateField.toLowerCase()}` : `All dates. The date filter uses the ${data.dateField.toLowerCase()}.`} flush>
              <dl className="border-line grid gap-4 border-y px-5 py-4 sm:grid-cols-3">
                {data.summary.map((s) => (
                  <div key={s.label}>
                    <dt className="text-ink-2 text-[13px]">{s.label}</dt>
                    <dd className="mt-0.5 text-xl font-semibold">{s.format === 'money' ? formatMoney(s.value) : s.format === 'percent' ? `${s.value}%` : s.value.toLocaleString('en-US')}</dd>
                  </div>
                ))}
              </dl>
              <DataTable
                bare label={data.title} rows={rows} columns={columns} rowKey={(r) => r._id} fetching={report.fetching}
                meta={{ page, pageSize: PAGE_SIZE, total, totalPages }} onPage={list.setPage}
                empty={<EmptyState icon={FileSearch} title="Nothing to report" message="No records match these dates and filters." />}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
