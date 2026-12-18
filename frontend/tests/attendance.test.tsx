import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, ok, openApp, page, signedIn } from './helpers';

const people = [
  { studentId: 1, studentNo: 'STU-2026-0001', fullName: 'Ali Raza', status: null, remarks: null },
  { studentId: 2, studentNo: 'STU-2026-0002', fullName: 'Hina Shah', status: null, remarks: null },
];

describe('attendance', () => {
  it('saves only when every student is marked', async () => {
    const calls = mockApi({
      ...signedIn('TEACHER'),
      'GET /lookups': ok({ courses: [{ id: 5, code: 'CS-101', name: 'Programming', semester: 1, departmentId: 1, teachers: [] }], departments: [], programs: [], teachers: [] }),
      'GET /attendance/sheet': ok({ course: { id: 5, code: 'CS-101', name: 'Programming' }, date: '2026-12-01', saved: false, students: people }),
      'PUT /attendance/sheet': ok(null),
    });
    const { user } = openApp('/attendance?courseId=5&date=2026-12-01');
    const ali = within(await screen.findByRole('group', { name: 'Attendance for Ali Raza' }));
    expect(screen.getByRole('button', { name: 'Mark 2 more students' })).toBeDisabled();
    await user.click(ali.getByRole('radio', { name: 'Present' }));
    await user.click(within(screen.getByRole('group', { name: 'Attendance for Hina Shah' })).getByRole('radio', { name: 'Absent' }));
    await user.click(screen.getByRole('button', { name: 'Save attendance' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
      courseId: 5, date: '2026-12-01', entries: [{ studentId: 1, status: 'PRESENT' }, { studentId: 2, status: 'ABSENT' }],
    }));
  });

  it('shows a student their own record', async () => {
    const tally = { total: 10, present: 7, late: 1, absent: 2, percentage: 80 };
    const course = { id: 5, code: 'CS-101', name: 'Programming' };
    mockApi({
      ...signedIn('STUDENT'),
      'GET /attendance/overview': ok({ summary: tally, trend: [], courses: [{ ...course, ...tally, department: { code: 'CS', name: 'Computer Science' } }] }),
      'GET /attendance/mine': page([{ id: 1, date: '2026-12-01', status: 'LATE', remarks: null, course }]),
    });
    openApp('/attendance');
    expect(await screen.findByRole('heading', { name: 'My attendance' })).toBeVisible();
    expect(screen.getByText('8 of 10 classes')).toBeVisible();
    expect(await screen.findByRole('cell', { name: 'Late' })).toBeVisible();
  });
});
