import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '../src/types';
import { adminDashboard, mockApi, ok, openApp, page, signedIn } from './helpers';

const menu = async () => within(await screen.findByRole('navigation', { name: 'Main' }));

describe('navigation', () => {
  it.each<[Role, string[], string[]]>([
    ['ADMIN', ['Students', 'Teachers', 'Departments', 'Fees', 'Reports', 'Activity log'], ['Results']],
    ['TEACHER', ['My courses', 'My students', 'Attendance', 'Assignments'], ['Fees', 'Reports', 'Teachers']],
    ['STUDENT', ['My courses', 'Results', 'Fees'], ['Students', 'Reports', 'Activity log']],
  ])('shows %s only the areas they can use', async (role, shown, hidden) => {
    mockApi({ ...signedIn(role), 'GET /notifications': page([]) });
    openApp('/notifications');
    const nav = await menu();
    for (const name of shown) expect(nav.getByRole('link', { name })).toBeInTheDocument();
    for (const name of hidden) expect(nav.queryByRole('link', { name })).not.toBeInTheDocument();
  });

  it('moves between pages and marks the current one', async () => {
    mockApi({ ...signedIn('ADMIN'), 'GET /dashboard': ok(adminDashboard), 'GET /audit-logs': page([]) });
    const { user } = openApp('/');
    const nav = await menu();
    await user.click(nav.getByRole('link', { name: 'Activity log' }));
    expect(await screen.findByRole('heading', { name: 'Activity log' })).toBeVisible();
    expect(nav.getByRole('link', { name: 'Activity log' })).toHaveAttribute('aria-current', 'page');
  });

  it('refuses a page meant for another role without loading its data', async () => {
    const calls = mockApi(signedIn('STUDENT'));
    openApp('/students');
    expect(await screen.findByText('You do not have access to this page')).toBeVisible();
    expect(calls.some((c) => c.url === '/students')).toBe(false);
  });

  it('explains when an address does not exist', async () => {
    mockApi(signedIn('ADMIN'));
    openApp('/nowhere');
    expect(await screen.findByText('Page not found')).toBeVisible();
  });
});
