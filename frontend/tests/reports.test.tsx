import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, ok, openApp, signedIn } from './helpers';

const lookups = ok({ courses: [], departments: [], programs: [], teachers: [] });

describe('reports', () => {
  // "enrolled" is a date in one report and a count in another.
  it('formats each value by what it is, not by its column', async () => {
    mockApi({
      ...signedIn('ADMIN'), 'GET /lookups': lookups,
      'GET /reports/enrollment': ok({ title: 'Student enrollment', dateField: 'Enrollment date', columns: [{ key: 'enrolled', label: 'Enrolled on' }], rows: [{ enrolled: '2026-09-01' }], summary: [] }),
      'GET /reports/courses': ok({ title: 'Course enrolment list', dateField: 'Course enrollment date', columns: [{ key: 'enrolled', label: 'Enrolled' }], rows: [{ enrolled: 13 }], summary: [{ label: 'Courses', value: 1 }] }),
    });
    const { user } = openApp('/reports');
    expect(await screen.findByRole('cell', { name: '1 Sept 2026' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Course enrollment' }));
    expect(await screen.findByRole('cell', { name: '13' })).toBeVisible();
  });
});
