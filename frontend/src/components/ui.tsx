import { ArrowLeft, CircleAlert, LoaderCircle, Search, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx, sentence } from '../utils/format';

// ---------- Buttons ----------
const BUTTON = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-sunken',
  ghost: 'text-ink-2 hover:bg-sunken hover:text-ink',
  danger: 'bg-bad text-white hover:brightness-90',
};
type Variant = keyof typeof BUTTON;

const buttonClass = (variant: Variant, small?: boolean) =>
  cx(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-55',
    small ? 'min-h-8 px-3 py-1 text-[13px]' : 'min-h-10 px-4 py-2',
    BUTTON[variant],
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  small?: boolean;
  loading?: boolean;
  icon?: LucideIcon;
}

export const Button = ({ variant = 'primary', small, loading, icon: Icon, children, className, disabled, ...rest }: ButtonProps) => (
  <button
    type="button"
    {...rest}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    className={cx(buttonClass(variant, small), className)}
  >
    {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4" aria-hidden />}
    {children}
  </button>
);

export const ButtonLink = ({ to, variant = 'primary', small, icon: Icon, children }: { to: string; variant?: Variant; small?: boolean; icon?: LucideIcon; children: ReactNode }) => (
  <Link to={to} className={buttonClass(variant, small)}>
    {Icon && <Icon className="size-4" aria-hidden />}
    {children}
  </Link>
);

export const IconButton = ({ label, icon: Icon, danger, ...rest }: { label: string; icon: LucideIcon; danger?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    {...rest}
    className={cx(
      'text-ink-2 inline-flex size-9 items-center justify-center rounded-lg transition-colors disabled:opacity-40',
      danger ? 'hover:bg-bad-bg hover:text-bad' : 'hover:bg-sunken hover:text-ink',
    )}
  >
    <Icon className="size-4" aria-hidden />
  </button>
);

// ---------- Layout ----------
export const Card = ({ title, description, action, children, className, flush }: { title?: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) => (
  <section className={cx('border-line bg-surface min-w-0 rounded-xl border shadow-(--shadow-card)', className)}>
    {(title || action) && (
      <header className={cx('flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-4', flush && 'pb-4')}>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {description && <p className="text-ink-2 mt-0.5 text-[13px]">{description}</p>}
        </div>
        {action}
      </header>
    )}
    <div className={flush ? '' : 'p-5'}>{children}</div>
  </section>
);

export const PageHeader = ({ title, description, actions, back, badge }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { to: string; label: string }; badge?: ReactNode }) => {
  useEffect(() => {
    document.title = `${title} · SUSMS`;
  }, [title]);
  return (
    <div className="mb-6">
      {back && (
        <Link to={back.to} className="text-ink-2 hover:text-ink mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium">
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {badge}
          </div>
          {description && <p className="text-ink-2 mt-1 max-w-[70ch]">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
};

export const Tabs = <T extends string>({ value, onChange, tabs, label }: { value: T; onChange: (tab: T) => void; tabs: { id: T; label: string; count?: number }[]; label: string }) => (
  <div role="group" aria-label={label} className="border-line mb-5 flex gap-6 overflow-x-auto border-b">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        aria-pressed={tab.id === value}
        onClick={() => onChange(tab.id)}
        className={cx(
          'border-b-2 pt-1 pb-2.5 font-medium whitespace-nowrap transition-colors',
          tab.id === value ? 'border-brand-600 text-ink' : 'text-ink-2 hover:text-ink border-transparent',
        )}
      >
        {tab.label}
        {tab.count !== undefined && <span className="text-ink-3 ml-1.5 tabular-nums">{tab.count}</span>}
      </button>
    ))}
  </div>
);

// ---------- Badges ----------
const TONES = {
  good: 'bg-good-bg text-good',
  warn: 'bg-warn-bg text-warn',
  bad: 'bg-bad-bg text-bad',
  info: 'bg-info-bg text-info',
  neutral: 'bg-sunken text-ink-2',
};
export type Tone = keyof typeof TONES;

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone])}>
    <span className="size-1.5 rounded-full bg-current" aria-hidden />
    {children}
  </span>
);

const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: 'good', INACTIVE: 'neutral', SUSPENDED: 'bad',
  PAID: 'good', PARTIAL: 'warn', UNPAID: 'neutral', OVERDUE: 'bad',
  PRESENT: 'good', LATE: 'warn', ABSENT: 'bad',
  PASS: 'good', FAIL: 'bad',
};
export const StatusBadge = ({ status }: { status: string }) => (
  <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{sentence(status)}</Badge>
);

// ---------- People ----------
export const Avatar = ({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) => {
  const words = name.replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s+/i, '').split(/\s+/);
  const initials = `${words[0]?.[0] ?? ''}${words.length > 1 ? words[words.length - 1][0] : ''}`.toUpperCase();
  return (
    <span
      aria-hidden
      className={cx(
        'bg-brand-100 text-brand-700 inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        size === 'lg' ? 'size-16 text-xl' : 'size-9 text-[13px]',
      )}
    >
      {initials}
    </span>
  );
};

export const Person = ({ name, detail, to }: { name: string; detail?: ReactNode; to?: string }) => (
  <div className="flex min-w-0 items-center gap-3">
    <Avatar name={name} />
    <div className="min-w-0">
      {to ? (
        <Link to={to} className="hover:text-brand-700 block truncate font-medium hover:underline">
          {name}
        </Link>
      ) : (
        <p className="truncate font-medium">{name}</p>
      )}
      {detail && <p className="text-ink-2 truncate text-[13px]">{detail}</p>}
    </div>
  </div>
);

// ---------- Loading, empty and error states ----------
export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cx('animate-shimmer bg-line/70 rounded-md', className)} aria-hidden />
);

export const PageSkeleton = () => (
  <div role="status" aria-label="Loading">
    <Skeleton className="mb-2 h-8 w-56" />
    <Skeleton className="mb-6 h-4 w-80 max-w-full" />
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-28 rounded-xl" />
      ))}
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  </div>
);

export const EmptyState = ({ icon: Icon, title, message, action }: { icon: LucideIcon; title: string; message?: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <span className="bg-brand-50 text-brand-600 mb-4 inline-flex size-12 items-center justify-center rounded-xl">
      <Icon className="size-6" aria-hidden />
    </span>
    <p className="font-semibold">{title}</p>
    {message && <p className="text-ink-2 mt-1 max-w-sm">{message}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
    <CircleAlert className="text-bad mb-3 size-8" aria-hidden />
    <p className="font-semibold">This could not be loaded</p>
    <p className="text-ink-2 mt-1 max-w-sm">{message}</p>
    {onRetry && (
      <Button variant="secondary" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

// ---------- Figures ----------
export const StatCard = ({ label, value, detail, icon: Icon, to }: { label: string; value: ReactNode; detail?: ReactNode; icon: LucideIcon; to?: string }) => {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-ink-2 font-medium">{label}</p>
        <Icon className="text-brand-600 size-5 shrink-0" aria-hidden />
      </div>
      <p className="mt-2 text-[26px] leading-tight font-semibold tracking-tight">{value}</p>
      {detail && <div className="text-ink-2 mt-1 text-[13px]">{detail}</div>}
    </>
  );
  const box = 'border-line bg-surface block min-w-0 rounded-xl border p-5 shadow-(--shadow-card)';
  return to ? (
    <Link to={to} className={cx(box, 'hover:border-brand-500 transition-colors')}>
      {content}
    </Link>
  ) : (
    <div className={box}>{content}</div>
  );
};

/** A percentage bar. Colour shows severity, and the number is always printed beside it. */
export const Meter = ({ value, label }: { value: number; label: string }) => (
  <div className="flex min-w-28 items-center gap-2.5">
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx('h-1.5 flex-1 overflow-hidden rounded-full', value >= 75 ? 'bg-brand-100' : value >= 60 ? 'bg-warn-bg' : 'bg-bad-bg')}
    >
      <div
        className={cx('h-full rounded-full', value >= 75 ? 'bg-brand-500' : value >= 60 ? 'bg-gold' : 'bg-bad')}
        style={{ width: `${Math.min(100, value)}%` }}
      />
    </div>
    <span className="w-12 text-right text-[13px] font-medium tabular-nums">{value}%</span>
  </div>
);

export const Details = ({ items }: { items: [label: string, value: ReactNode][] }) => (
  <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
    {items.map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="text-ink-2 text-[13px]">{label}</dt>
        <dd className="mt-0.5 font-medium break-words">{value ?? '–'}</dd>
      </div>
    ))}
  </dl>
);

// ---------- Filters ----------
/** Waits for a pause in typing before searching. */
export const SearchInput = ({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) => {
  const [text, setText] = useState(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => latest.current(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text, value]);
  return (
    <div className="relative w-full sm:w-72">
      <Search className="text-ink-3 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="field pl-9" />
    </div>
  );
};

export interface Option {
  value: string | number;
  label: string;
}

export const FilterSelect = ({ label, value, onChange, options, all }: { label: string; value: string; onChange: (value: string) => void; options: Option[]; all: string }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="field w-full sm:w-auto sm:max-w-60">
    <option value="">{all}</option>
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

export const DateRange = ({ from, to, onChange, label = 'Date' }: { from: string; to: string; onChange: (key: 'from' | 'to', value: string) => void; label?: string }) => (
  <div className="flex w-full items-center gap-2 sm:w-auto">
    <input type="date" aria-label={`${label} from`} value={from} max={to || undefined} onChange={(e) => onChange('from', e.target.value)} className="field sm:w-38" />
    <span className="text-ink-2">to</span>
    <input type="date" aria-label={`${label} to`} value={to} min={from || undefined} onChange={(e) => onChange('to', e.target.value)} className="field sm:w-38" />
  </div>
);

export const FilterBar = ({ children, onClear }: { children: ReactNode; onClear?: () => void }) => (
  <div className="mb-4 flex flex-wrap items-center gap-3">
    {children}
    {onClear && (
      <Button variant="ghost" small icon={X} onClick={onClear}>
        Clear filters
      </Button>
    )}
  </div>
);
