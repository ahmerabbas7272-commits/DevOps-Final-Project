import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fail, mockApi, ok, openApp, page, signedIn } from './helpers';

const student = {
  id: 7, studentNo: 'STU-2026-0007', fullName: 'Hamza Khan', email: 'hamza.khan@student.susms.edu', phone: null, address: null, status: 'ACTIVE',
  semester: 3, enrollmentDate: '2026-09-01T00:00:00Z', lastLoginAt: null,
  program: { id: 4, code: 'BSCS', name: 'BS Computer Science', totalSemesters: 8 }, department: { id: 2, code: 'CS', name: 'Computer Science' },
};
const lookups = ok({
  courses: [], teachers: [], departments: [{ id: 2, code: 'CS', name: 'Computer Science' }],
  programs: [{ id: 4, code: 'BSCS', name: 'BS Computer Science', departmentId: 2, totalSemesters: 8 }],
});
const base = { ...signedIn('ADMIN'), 'GET /lookups': lookups, 'GET /students': page([student]) };

const openForm = async () => {
  const { user } = openApp('/students');
  await screen.findByText('Hamza Khan');
  await user.click(screen.getByRole('button', { name: 'Add student' }));
  return { user, dialog: within(await screen.findByRole('dialog', { name: 'Add student' })) };
};

describe('students', () => {
  it('searches on the server and keeps the search in the address', async () => {
    const calls = mockApi(base);
    const { user } = openApp('/students');
    await user.type(await screen.findByPlaceholderText('Search name, ID or email'), 'hamza');
    await waitFor(() => expect(calls.some((c) => c.url === '/students' && c.params.search === 'hamza')).toBe(true));
    expect(window.location.search).toContain('search=hamza');
  });

  it('checks the form before sending it', async () => {
    const calls = mockApi(base);
    const { user, dialog } = await openForm();
    await user.type(dialog.getByLabelText(/^Phone/), 'abc');
    await user.click(dialog.getByRole('button', { name: 'Add student' }));
    expect(dialog.getByText('Full name is required')).toBeVisible();
    expect(dialog.getByText('Email is required')).toBeVisible();
    expect(dialog.getByText('Enter a valid phone number')).toBeVisible();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('adds a student and shows the temporary password once', async () => {
    const calls = mockApi({ ...base, 'POST /students': ok({ ...student, fullName: 'Sara Malik', temporaryPassword: 'Temp-4821x' }) });
    const { user, dialog } = await openForm();
    await user.type(dialog.getByLabelText('Full name'), 'Sara Malik');
    await user.type(dialog.getByLabelText('Email'), 'sara@example.com');
    expect(dialog.getByLabelText('Program')).toBeDisabled();
    await user.selectOptions(dialog.getByLabelText('Department'), 'Computer Science');
    await user.selectOptions(dialog.getByLabelText('Program'), 'BS Computer Science');
    await user.click(dialog.getByRole('button', { name: 'Add student' }));
    expect(await screen.findByText('Temp-4821x')).toBeVisible();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ fullName: 'Sara Malik', programId: '4', status: 'ACTIVE' });
  });

  it('puts server messages beside the matching field', async () => {
    mockApi({ ...base, 'POST /students': fail(409, 'Check the highlighted fields', { email: 'This email is already registered' }) });
    const { user, dialog } = await openForm();
    await user.type(dialog.getByLabelText('Full name'), 'Sara Malik');
    await user.type(dialog.getByLabelText('Email'), 'sara@example.com');
    await user.selectOptions(dialog.getByLabelText('Department'), 'Computer Science');
    await user.selectOptions(dialog.getByLabelText('Program'), 'BS Computer Science');
    await user.click(dialog.getByRole('button', { name: 'Add student' }));
    expect(await dialog.findByText('This email is already registered')).toBeVisible();
    expect(dialog.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('asks before deleting, and keeps the dialog open if the server refuses', async () => {
    const calls = mockApi({ ...base, 'DELETE /students/7': fail(409, 'This student has attendance records') });
    const { user } = openApp('/students');
    await user.click(await screen.findByRole('button', { name: 'Delete Hamza Khan' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete student' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(dialog.getByRole('button', { name: 'Delete student' }));
    expect(await dialog.findByText('This student has attendance records')).toBeVisible();
  });
});
