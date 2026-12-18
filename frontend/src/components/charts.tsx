import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cx } from '../utils/format';
import { Card } from './ui';

/** Checked for colour-blind separation in this order. Use the first colour for a single series. */
export const SERIES = ['#00897b', '#f47230', '#257de0', '#f2a600', '#6a4ce2'];

const AXIS = { fontSize: 12, fill: '#4c5c59' };
const GRID = '#e3e9e7';
const BASELINE = '#c3cdca';

type Datum = Record<string, string | number>;
type Format = (value: number) => string;
const plain: Format = (v) => v.toLocaleString('en-US');

const Tip = ({ active, payload, format, titleKey }: { active?: boolean; payload?: readonly { value?: unknown; payload?: Datum }[]; format: Format; titleKey: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="border-line bg-surface rounded-lg border px-3 py-2 shadow-(--shadow-pop)">
      <p className="text-ink-2 text-xs">{String(payload[0].payload?.[titleKey] ?? '')}</p>
      <p className="font-semibold tabular-nums">{format(Number(payload[0].value))}</p>
    </div>
  );
};

interface ChartProps {
  data: Datum[];
  /** Category shown on the axis. */
  x: string;
  /** Longer name for the tooltip and the table. */
  name?: string;
  y: string;
  format?: Format;
  axisFormat?: Format;
}

export const ColumnChart = ({ data, x, name = x, y, format = plain, axisFormat = format }: ChartProps) => (
  <ResponsiveContainer width="100%" height={240}>
    <BarChart data={data} margin={{ top: 22, right: 4, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: BASELINE }} interval={0} />
      <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={axisFormat} width="auto" allowDecimals={false} />
      <Tooltip cursor={{ fill: '#f0f3f2' }} content={<Tip format={format} titleKey={name} />} />
      <Bar dataKey={y} fill={SERIES[0]} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
        <LabelList dataKey={y} position="top" formatter={(v) => (Number(v) ? axisFormat(Number(v)) : '')} style={{ fontSize: 12, fill: '#14211f', fontWeight: 500 }} />
      </Bar>
    </BarChart>
  </ResponsiveContainer>
);

export const RowChart = ({ data, x, name = x, y, format = plain, height }: ChartProps & { height?: number }) => (
  <ResponsiveContainer width="100%" height={height ?? Math.max(160, data.length * 34 + 16)}>
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 44, left: 0, bottom: 4 }}>
      <XAxis type="number" hide domain={[0, 'dataMax']} />
      <YAxis type="category" dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: BASELINE }} width="auto" interval={0} />
      <Tooltip cursor={{ fill: '#f0f3f2' }} content={<Tip format={format} titleKey={name} />} />
      <Bar dataKey={y} fill={SERIES[0]} maxBarSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
        <LabelList dataKey={y} position="right" formatter={(v) => format(Number(v))} style={{ fontSize: 12, fill: '#14211f', fontWeight: 500 }} />
      </Bar>
    </BarChart>
  </ResponsiveContainer>
);

export const TrendChart = ({ data, x, name = x, y, format = plain, domain }: ChartProps & { domain?: [number, number] }) => (
  <ResponsiveContainer width="100%" height={240}>
    <LineChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: BASELINE }} minTickGap={28} />
      <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={format} width="auto" domain={domain} />
      <Tooltip cursor={{ stroke: BASELINE }} content={<Tip format={format} titleKey={name} />} />
      <Line
        dataKey={y}
        stroke={SERIES[0]}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        dot={data.length < 3 ? { r: 4, fill: SERIES[0] } : false}
        activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
        isAnimationActive={false}
      />
    </LineChart>
  </ResponsiveContainer>
);

/** One whole split into parts. Every part is named with its value in the legend. */
export const SplitBar = ({ parts, format = plain }: { parts: { label: string; value: number; color: string }[]; format?: Format }) => {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  return (
    <div>
      <div className="bg-sunken flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.label} title={`${p.label}: ${format(p.value)}`} style={{ background: p.color, flexGrow: p.value }} />
        ))}
      </div>
      <dl className="mt-3 grid gap-2">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden />
            <dt className="text-ink-2 flex-1">{p.label}</dt>
            <dd className="font-medium tabular-nums">{format(p.value)}</dd>
            <dd className="text-ink-2 w-11 text-right text-[13px] tabular-nums">{total ? Math.round((p.value / total) * 100) : 0}%</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

/** A chart with a switch to the same numbers as a table. */
export const ChartCard = ({ title, description, table, empty, children, className }: { title: string; description?: string; table: { headers: string[]; rows: (string | number)[][] }; empty?: string; children: ReactNode; className?: string }) => {
  const [asTable, setAsTable] = useState(false);
  const hasData = table.rows.length > 0;
  return (
    <Card
      title={title}
      description={description}
      className={className}
      action={
        hasData && (
          <div className="bg-sunken flex rounded-lg p-0.5 text-[13px]" role="group" aria-label={`${title} view`}>
            {(['Chart', 'Table'] as const).map((view) => {
              const on = (view === 'Table') === asTable;
              return (
                <button key={view} type="button" aria-pressed={on} onClick={() => setAsTable(view === 'Table')} className={cx('rounded-md px-2.5 py-1 font-medium', on ? 'bg-surface shadow-(--shadow-card)' : 'text-ink-2')}>
                  {view}
                </button>
              );
            })}
          </div>
        )
      }
    >
      {!hasData ? (
        <p className="text-ink-2 flex h-40 items-center justify-center text-center">{empty ?? 'There is no data yet.'}</p>
      ) : asTable ? (
        <div className="max-h-60 overflow-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-line text-ink-2 border-b text-[13px]">
                {table.headers.map((h, i) => (
                  <th key={h} scope="col" className={cx('py-2 font-medium', i > 0 && 'text-right')}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={String(row[0])} className="border-line border-b last:border-0">
                  {row.map((cell, i) => (
                    <td key={i} className={cx('py-2', i > 0 && 'text-right tabular-nums')}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </Card>
  );
};
