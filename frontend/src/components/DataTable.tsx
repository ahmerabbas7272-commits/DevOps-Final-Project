import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PageMeta } from '../types';
import { cx } from '../utils/format';
import { ErrorState, IconButton, Skeleton } from './ui';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'right';
  /** Leave the header for screen readers only, for example above row actions. */
  hideHeader?: boolean;
  className?: string;
}

export const Pagination = ({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) => {
  const first = meta.total ? (meta.page - 1) * meta.pageSize + 1 : 0;
  const last = Math.min(meta.page * meta.pageSize, meta.total);
  return (
    <nav aria-label="Pages" className="border-line text-ink-2 flex items-center justify-between gap-4 border-t px-5 py-2.5 text-[13px]">
      <span className="tabular-nums">
        {first}–{last} of {meta.total.toLocaleString('en-US')}
      </span>
      <div className="flex items-center gap-1">
        <IconButton label="Previous page" icon={ChevronLeft} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} />
        <span className="px-1 tabular-nums">
          Page {meta.page} of {meta.totalPages}
        </span>
        <IconButton label="Next page" icon={ChevronRight} disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)} />
      </div>
    </nav>
  );
};

export const DataTable = <T,>({
  columns,
  rows,
  rowKey,
  loading,
  fetching,
  error,
  onRetry,
  empty,
  meta,
  onPage,
  bare,
  label,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string | number;
  loading?: boolean;
  fetching?: boolean;
  error?: string;
  onRetry?: () => void;
  empty: ReactNode;
  meta?: PageMeta;
  onPage?: (page: number) => void;
  /** Drop the frame when the table already sits inside a card. */
  bare?: boolean;
  label: string;
}) => {
  const frame = bare ? '' : 'border-line bg-surface rounded-xl border shadow-(--shadow-card)';
  if (error) return <div className={frame}><ErrorState message={error} onRetry={onRetry} /></div>;
  if (rows && !rows.length && !loading) return <div className={frame}>{empty}</div>;
  return (
    <div className={cx(frame, 'min-w-0 overflow-hidden')} aria-busy={loading || fetching}>
      {/* relative: keeps the visually hidden header text inside the scrolling area */}
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr className="border-line text-ink-2 border-b text-[13px]">
              {columns.map((c) => (
                <th key={c.header} scope="col" className={cx('px-5 py-3 font-medium whitespace-nowrap', c.align === 'right' && 'text-right')}>
                  {c.hideHeader ? <span className="sr-only">{c.header}</span> : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={cx('transition-opacity', fetching && rows && 'opacity-60')}>
            {loading || !rows
              ? Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-line border-b last:border-0">
                    {columns.map((c) => (
                      <td key={c.header} className="px-5 py-4">
                        <Skeleton className="h-4 w-full max-w-32" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={rowKey(row)} className="border-line hover:bg-canvas/70 border-b last:border-0">
                    {columns.map((c) => (
                      <td key={c.header} className={cx('px-5 py-3 align-middle first:min-w-40', c.align === 'right' && 'text-right tabular-nums', c.className)}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {meta && onPage && meta.total > 0 && <Pagination meta={meta} onPage={onPage} />}
    </div>
  );
};
