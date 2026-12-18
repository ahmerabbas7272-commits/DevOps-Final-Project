import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SESSION_ENDED } from '../src/services/api';
import { adminDashboard, fail, mockApi, ok, openApp, page, profile, signedIn } from './helpers';

const signedOut = { 'GET /auth/me': fail(401, 'Sign in to continue') };

describe('signing in', () => {
  it('asks for an email and password before contacting the server', async () => {
    const calls = mockApi(signedOut);
    const { user } = openApp('/login');
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Email is required')).toBeVisible();
    expect(screen.getByText('Password is required')).toBeVisible();
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address')).toBeVisible();
    expect(calls.some((c) => c.url === '/auth/login')).toBe(false);
  });

  it('shows the message from the server when the details are wrong', async () => {
    mockApi({ ...signedOut, 'POST /auth/login': fail(401, 'The email or password is incorrect') });
    const { user } = openApp('/login');
    await user.type(await screen.findByLabelText('Email'), 'admin@susms.edu');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is incorrect');
  });

  it('returns to the page that was asked for', async () => {
    const calls = mockApi({
      ...signedIn('ADMIN'), ...signedOut,
      'POST /auth/login': ok(profile('ADMIN')),
      'GET /audit-logs': page([]),
    });
    const { user } = openApp('/activity');
    await user.type(await screen.findByLabelText('Email'), 'admin@susms.edu');
    await user.type(screen.getByLabelText('Password'), 'Admin@123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Activity log' })).toBeVisible();
    expect(calls.find((c) => c.url === '/auth/login')?.body).toEqual({ email: 'admin@susms.edu', password: 'Admin@123' });
  });

  it('can reveal the password', async () => {
    mockApi(signedOut);
    const { user } = openApp('/login');
    const password = await screen.findByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
  });
});

describe('ending a session', () => {
  it('signs out from the account menu', async () => {
    const calls = mockApi({ ...signedIn('ADMIN'), 'GET /dashboard': ok(adminDashboard), 'POST /auth/logout': ok(null) });
    const { user } = openApp('/');
    await user.click(await screen.findByRole('button', { name: 'Account menu' }));
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(calls.some((c) => c.method === 'POST' && c.url === '/auth/logout')).toBe(true);
  });

  it('returns to the sign-in page when the session expires', async () => {
    mockApi({ ...signedIn('ADMIN'), 'GET /dashboard': ok(adminDashboard) });
    openApp('/');
    await screen.findByRole('heading', { name: 'Dashboard' });
    window.dispatchEvent(new Event(SESSION_ENDED));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible());
  });
});
