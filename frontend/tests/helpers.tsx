import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { App } from '../src/App';
import { http } from '../src/services/api';
import type { Profile, Role } from '../src/types';

export interface Call {
  method: string;
  url: string;
  params: Record<string, unknown>;
  body: unknown;
}
type Reply = { status?: number; body: unknown };
type Route = Reply | ((call: Call) => Reply);

/** Replaces the network. Unknown addresses fail with 404, so a missing route is noticed. */
export const mockApi = (routes: Record<string, Route>) => {
  const calls: Call[] = [];
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const call: Call = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      params: (config.params ?? {}) as Record<string, unknown>,
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    };
    calls.push(call);
    const route = routes[`${call.method} ${call.url}`];
    const reply = typeof route === 'function' ? route(call) : (route ?? { status: 404, body: { error: { message: `No mock for ${call.method} ${call.url}` } } });
    const response = { data: reply.body, status: reply.status ?? 200, statusText: '', headers: {}, config };
    if (response.status >= 400) throw new AxiosError('Request failed', undefined, config, null, response);
    return response;
  };
  return calls;
};

export const ok = (data: unknown, extra: object = {}): Reply => ({ body: { data, ...extra } });
export const fail = (status: number, message: string, fields?: Record<string, string>): Reply => ({ status, body: { error: { message, fields } } });
export const page = (rows: unknown[]) => ok(rows, { meta: { page: 1, pageSize: 10, total: rows.length, totalPages: 1 } });

export const profile = (role: Role): Profile => ({
  id: 1, email: `${role.toLowerCase()}@susms.edu`, fullName: 'Nadia Rahman', role, phone: null, address: null,
  status: 'ACTIVE', lastLoginAt: null, createdAt: '2026-01-01T00:00:00Z', student: null, teacher: null,
});

export const signedIn = (role: Role): Record<string, Route> => ({
  'GET /auth/me': ok(profile(role)),
  'GET /notifications/unread-count': ok({ unread: 3 }),
});

export const openApp = (path: string) => {
  window.history.pushState({}, '', path);
  return { user: userEvent.setup(), ...render(<App />) };
};

export const adminDashboard = {
  totals: { students: 30, activeStudents: 29, teachers: 5, courses: 8, departments: 4 },
  attendance: { total: 400, present: 340, late: 20, absent: 40, percentage: 90, trend: [{ date: '2026-12-01', percentage: 90, total: 40 }] },
  fees: {
    billed: 100000, paid: 60000, outstanding: 40000, records: 3, paidInvoices: 1, partialInvoices: 1, unpaidInvoices: 1,
    monthly: [{ month: '2026-12', collected: 60000 }],
  },
  enrollment: {
    byDepartment: [{ code: 'CS', name: 'Computer Science', students: 30 }],
    byCourse: [{ code: 'CS-101', name: 'Programming Fundamentals', students: 12 }],
    monthly: [{ month: '2026-12', students: 4 }],
  },
  recentRegistrations: [{ id: 7, studentNo: 'STU-2026-0007', fullName: 'Hamza Khan', status: 'ACTIVE', enrollmentDate: '2026-09-01', program: 'BSCS' }],
  recentActivities: [{ id: 1, summary: 'Added student Hamza Khan', createdAt: '2026-12-01T10:00:00Z', user: { fullName: 'Nadia Rahman' } }],
};
