import { expect, test, type Page } from '@playwright/test';

// The demo accounts from the README. Every test only reads data, so it is safe on the live site.
const accounts = {
  admin: { email: 'admin@susms.edu', password: process.env.E2E_ADMIN_PASSWORD ?? 'Admin@123' },
  teacher: { email: 'teacher@susms.edu', password: process.env.E2E_TEACHER_PASSWORD ?? 'Teacher@123' },
};

const signIn = async (page: Page, { email, password }: { email: string; password: string }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"], input#password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

test('the API is healthy and connected to its database', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', database: 'connected' });
});

test('signed-out visitors are sent to the sign-in page', async ({ page }) => {
  await page.goto('/students');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('the API refuses requests without a session', async ({ request }) => {
  const response = await request.get('/api/students', { headers: { 'X-Requested-With': 'susms' } });
  expect(response.ok()).toBe(false);
});

test('a wrong password is rejected', async ({ page }) => {
  await signIn(page, { ...accounts.admin, password: 'not-the-password' });
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('an administrator can open every main page', async ({ page }) => {
  await signIn(page, accounts.admin);
  for (const name of ['Students', 'Teachers', 'Departments', 'Courses', 'Fees', 'Reports']) {
    await page.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}`));
    await expect(page.getByRole('heading', { name }).first()).toBeVisible();
  }
});

test('a teacher does not see administration pages', async ({ page }) => {
  await signIn(page, accounts.teacher);
  const navigation = page.getByRole('navigation').first();
  await expect(navigation.getByRole('link', { name: 'My courses' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Fees' })).toHaveCount(0);
  await expect(navigation.getByRole('link', { name: 'Activity log' })).toHaveCount(0);
});
