import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from '../src/components/DataTable';
import { validateFields } from '../src/components/Field';
import { FormModal } from '../src/components/FormModal';
import { StatusBadge } from '../src/components/ui';
import { clock, formatDate, formatMoney, fromLocalInput, sentence, toLocalInput } from '../src/utils/format';

const columns = [{ header: 'Name', cell: (r: { id: number; name: string }) => r.name }];
const table = { label: 'People', columns, rowKey: (r: { id: number }) => r.id, empty: <p>Nobody here</p> };

describe('DataTable', () => {
  it('shows rows and moves between pages', async () => {
    const onPage = vi.fn();
    render(<DataTable {...table} rows={[{ id: 1, name: 'Ali' }]} meta={{ page: 1, pageSize: 1, total: 3, totalPages: 3 }} onPage={onPage} />);
    expect(screen.getByRole('table', { name: 'People' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPage).toHaveBeenCalledWith(2);
  });
  it('explains an empty list', () => {
    render(<DataTable {...table} rows={[]} />);
    expect(screen.getByText('Nobody here')).toBeVisible();
  });
});

describe('FormModal', () => {
  it('stays open with the reason when saving fails, and closes when it works', async () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(undefined);
    render(<FormModal title="Room" fields={[{ name: 'room', label: 'Room', required: true }]} initial={{ room: 'R-1' }} submitLabel="Save" onSubmit={onSubmit} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('validation and formatting', () => {
  it('checks number limits and custom rules', () => {
    const fields = [
      { name: 'marks', label: 'Marks', type: 'number' as const, min: 0, max: 50 },
      { name: 'end', label: 'End', validate: (v: unknown, all: Record<string, unknown>) => (String(v) > String(all.start) ? undefined : 'Too early') },
    ];
    expect(validateFields(fields, { marks: '51', start: '10:00', end: '09:00' })).toEqual({ marks: 'Enter 50 or less', end: 'Too early' });
    expect(validateFields(fields, { marks: '0', start: '10:00', end: '11:00' })).toEqual({});
  });
  it('formats values for people', () => {
    expect(formatMoney(45000)).toBe('Rs 45,000');
    expect(formatDate('2026-02-05T00:00:00Z')).toBe('5 Feb 2026');
    expect(sentence('BANK_TRANSFER')).toBe('Bank transfer');
    expect(clock('13:05')).toBe('1:05 PM');
    expect(toLocalInput(fromLocalInput('2026-03-01T09:30'))).toBe('2026-03-01T09:30');
  });
  it('labels statuses in words', () => {
    render(<StatusBadge status="OVERDUE" />);
    expect(screen.getByText('Overdue')).toBeVisible();
  });
});
