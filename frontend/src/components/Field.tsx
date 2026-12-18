import { Check, Eye, EyeOff, Paperclip } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cx } from '../utils/format';
import type { Option } from './ui';

export type FieldValue = string | boolean | string[] | File | null | undefined;
export type FormValues = Record<string, FieldValue>;

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'password' | 'number' | 'date' | 'datetime-local' | 'time' | 'textarea' | 'select' | 'multi' | 'checkbox' | 'file';
  options?: Option[];
  required?: boolean;
  placeholder?: string;
  help?: ReactNode;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  /** Takes half the row on wider screens. */
  half?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  maxLength?: number;
  /** Values to change along with this one, such as clearing a dependent choice. */
  onPick?: (value: FieldValue) => FormValues;
  validate?: (value: FieldValue, values: FormValues) => string | undefined;
}

export const PASSWORD_RULE = 'At least 8 characters, with upper and lower case letters and a number.';
export const passwordProblem = (value: FieldValue) =>
  typeof value === 'string' && value && !(value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value))
    ? PASSWORD_RULE
    : undefined;

const isBlank = (value: FieldValue) =>
  value === undefined || value === null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length);

export const validateFields = (fields: FieldDef[], values: FormValues) => {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const value = values[f.name];
    let problem: string | undefined;
    if (isBlank(value)) {
      if (f.required) problem = f.type === 'select' ? 'Choose an option' : `${f.label} is required`;
    } else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())) {
      problem = 'Enter a valid email address';
    } else if (f.type === 'number') {
      const n = Number(value);
      if (Number.isNaN(n)) problem = 'Enter a number';
      else if (f.min !== undefined && n < Number(f.min)) problem = `Enter ${f.min} or more`;
      else if (f.max !== undefined && n > Number(f.max)) problem = `Enter ${f.max} or less`;
    }
    problem ??= isBlank(value) ? undefined : f.validate?.(value, values);
    if (problem) errors[f.name] = problem;
  }
  return errors;
};

const MultiSelect = ({ id, options, value, onChange }: { id: string; options: Option[]; value: string[]; onChange: (v: string[]) => void }) => {
  const [search, setSearch] = useState('');
  const shown = options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()));
  const allShown = shown.length > 0 && shown.every((o) => value.includes(String(o.value)));
  const toggleAll = () => {
    const ids = shown.map((o) => String(o.value));
    onChange(allShown ? value.filter((v) => !ids.includes(v)) : [...new Set([...value, ...ids])]);
  };
  return (
    <div className="border-line-strong rounded-lg border">
      <div className="border-line flex items-center gap-3 border-b p-2">
        <input id={id} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search the list" className="field" />
        {shown.length > 1 && (
          <button type="button" onClick={toggleAll} className="text-brand-700 shrink-0 px-2 text-[13px] font-medium hover:underline">
            {allShown ? 'Clear all' : 'Select all'}
          </button>
        )}
      </div>
      <div className="max-h-56 overflow-y-auto p-1.5">
        {shown.map((o) => {
          const checked = value.includes(String(o.value));
          return (
            <label key={o.value} className="hover:bg-sunken flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onChange(checked ? value.filter((v) => v !== String(o.value)) : [...value, String(o.value)])}
                className="accent-brand-600 size-4"
              />
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
            </label>
          );
        })}
        {!shown.length && <p className="text-ink-2 px-2.5 py-3">{options.length ? 'Nothing matches your search.' : 'There is nothing to choose from.'}</p>}
      </div>
      <p className="border-line text-ink-2 border-t px-3 py-2 text-[13px]">{value.length} selected</p>
    </div>
  );
};

const PasswordInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className="field pr-11" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="text-ink-2 hover:text-ink absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg"
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </div>
  );
};

/** A labelled control with its help text and error message. */
export const Field = ({ id, def, value, error, onChange }: { id: string; def: FieldDef; value: FieldValue; error?: string; onChange: (value: FieldValue) => void }) => {
  const { type = 'text', label, required, help, options = [] } = def;
  const noteId = `${id}-note`;
  const common = {
    id,
    name: def.name,
    disabled: def.disabled,
    required,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || help ? noteId : undefined,
  };
  const note = (error || help) && (
    <p id={noteId} className={cx('mt-1.5 text-[13px]', error ? 'text-bad' : 'text-ink-2')}>
      {error ?? help}
    </p>
  );

  if (type === 'checkbox') {
    return (
      <div>
        <label htmlFor={id} className="flex items-center gap-3 py-1 font-medium">
          <input {...common} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="accent-brand-600 size-4" />
          {label}
        </label>
        {note}
      </div>
    );
  }

  const text = typeof value === 'string' ? value : '';
  let control: ReactNode;
  if (type === 'select') {
    control = (
      <select {...common} value={text} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="">{def.placeholder ?? 'Choose…'}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  } else if (type === 'multi') {
    control = <MultiSelect id={id} options={options} value={Array.isArray(value) ? value : []} onChange={onChange} />;
  } else if (type === 'textarea') {
    control = <textarea {...common} rows={4} maxLength={def.maxLength} value={text} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} className="field resize-y" />;
  } else if (type === 'password') {
    control = <PasswordInput {...common} value={text} autoComplete={def.autoComplete} onChange={(e) => onChange(e.target.value)} />;
  } else if (type === 'file') {
    const file = value instanceof File ? value : null;
    control = (
      <label
        htmlFor={id}
        className="border-line-strong hover:border-brand-500 hover:bg-brand-50 focus-within:border-brand-500 flex items-center gap-3 rounded-lg border border-dashed px-4 py-3 transition-colors"
      >
        {file ? <Check className="text-good size-5 shrink-0" aria-hidden /> : <Paperclip className="text-ink-2 size-5 shrink-0" aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : 'Choose a file'}</span>
        <input
          {...common}
          type="file"
          accept=".pdf,.doc,.docx,.xlsx,.pptx,.txt,.png,.jpg,.jpeg,.zip"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
          className="sr-only"
        />
      </label>
    );
  } else {
    control = (
      <input
        {...common}
        type={type}
        value={text}
        min={def.min}
        max={def.max}
        step={def.step}
        maxLength={def.maxLength}
        placeholder={def.placeholder}
        autoComplete={def.autoComplete ?? 'off'}
        onChange={(e) => onChange(e.target.value)}
        className="field"
      />
    );
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
        {!required && <span className="text-ink-3 ml-1.5 font-normal">Optional</span>}
      </label>
      {control}
      {note}
    </div>
  );
};

/** A nullable value from the server → text for an input. */
export const asText = (value: string | number | null | undefined) => (value === null || value === undefined ? '' : String(value));
