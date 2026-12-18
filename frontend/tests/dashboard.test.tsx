import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { adminDashboard, fail, mockApi, ok, openApp, signedIn } from './helpers';

describe('administrator dashboard', () => {
  it('shows the figures sent by the server', async () => {
    mockApi({ ...signedIn('ADMIN'), 'GET /dashboard': ok(adminDashboard) });
    openApp('/');
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeVisible();
    expect(screen.getByText('29 active')).toBeVisible();
    expect(screen.getByText('Rs 60,000')).toBeVisible();
    expect(screen.getByText('Rs 40,000 outstanding')).toBeVisible();
    expect(screen.getByText('Hamza Khan')).toBeVisible();
    expect(screen.getByText('Added student Hamza Khan')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Notifications, 3 unread' })).toBeVisible();
  });

  it('offers a retry when loading fails, and recovers', async () => {
    let attempts = 0;
    mockApi({ ...signedIn('ADMIN'), 'GET /dashboard': () => (++attempts === 1 ? fail(500, 'The server had a problem') : ok(adminDashboard)) });
    const { user } = openApp('/');
    expect(await screen.findByText('The server had a problem')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('29 active')).toBeVisible();
  });
});
