import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { requestPasswordReset } from '../src/services/auth.service';
import { client, createWorld, newApp, PASSWORD, prisma, type World } from './helpers';

let world: World;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => prisma.$disconnect());

describe('sign-in', () => {
  it('sets an HttpOnly, SameSite=Strict cookie and never returns the password hash', async () => {
    const res = await request(newApp())
      .post('/api/auth/login')
      .set('X-Requested-With', 'x')
      .send({ email: 'ADMIN@test.edu ', password: PASSWORD })
      .expect(200);
    expect(res.headers['set-cookie'][0]).toMatch(/susms_session=.+HttpOnly.*SameSite=Strict/i);
    expect(res.body.data).toMatchObject({ role: 'ADMIN', email: 'admin@test.edu' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2b\$/);
  });

  it('gives the same answer for a wrong password and an unknown account', async () => {
    const anon = await client(newApp());
    const wrong = await anon.post('/api/auth/login').send({ email: 'admin@test.edu', password: 'nope' });
    const unknown = await anon.post('/api/auth/login').send({ email: 'nobody@test.edu', password: 'nope' });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('refuses inactive accounts and ends their existing sessions', async () => {
    const app = newApp();
    const student = await client(app, world.s3.email);
    await student.get('/api/auth/me').expect(200);
    await prisma.user.update({ where: { id: world.s3.userId }, data: { status: 'INACTIVE' } });
    await student.get('/api/auth/me').expect(401);
    const anon = await client(app);
    await anon.post('/api/auth/login').send({ email: world.s3.email, password: PASSWORD }).expect(403);
    await prisma.user.update({ where: { id: world.s3.userId }, data: { status: 'ACTIVE' } });
  });

  it('blocks repeated failed attempts', async () => {
    const anon = await client(newApp());
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) {
      // Its own address, because the limit is counted per client address.
      statuses.push((await anon.post('/api/auth/login').set('X-Forwarded-For', '203.0.113.9').send({ email: 'a@test.edu', password: 'x' })).status);
    }
    expect(statuses).toEqual([...Array(8).fill(401), 429]);
  });

  it('rejects a forged token', async () => {
    await request(newApp()).get('/api/auth/me').set('Cookie', 'susms_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.').expect(401);
  });

  it('signs out', async () => {
    const admin = await client(newApp(), 'admin@test.edu');
    await admin.post('/api/auth/logout').expect(204);
    await admin.get('/api/auth/me').expect(401);
  });
});

describe('request protection', () => {
  it('requires the app header on writes', async () => {
    await request(newApp()).post('/api/auth/login').send({ email: 'admin@test.edu', password: PASSWORD }).expect(403);
  });

  it('sends security headers and hides the framework', async () => {
    const res = await request(newApp()).get('/api/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('returns tidy errors for malformed JSON and unknown addresses', async () => {
    const admin = await client(newApp(), 'admin@test.edu');
    const bad = await admin.post('/api/departments').set('Content-Type', 'application/json').send('{oops').expect(400);
    expect(bad.body.error.message).toBe('The request could not be read');
    await admin.get('/api/nowhere').expect(404);
  });
});

describe('passwords', () => {
  it('changes the password, keeps this session and ends the others', async () => {
    const app = newApp();
    const here = await client(app, world.s2.email);
    const elsewhere = await client(app, world.s2.email);
    const wrong = await here.post('/api/auth/change-password').send({ currentPassword: 'bad', newPassword: 'NewPassw0rd' }).expect(400);
    expect(wrong.body.error.fields).toHaveProperty('currentPassword');
    await here.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'weak' }).expect(400);
    await here.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'NewPassw0rd' }).expect(204);
    await here.get('/api/auth/me').expect(200);
    await elsewhere.get('/api/auth/me').expect(401);
  });

  it('never reveals through the reset form whether an account exists', async () => {
    const anon = await client(newApp());
    const known = await anon.post('/api/auth/forgot-password').send({ email: world.s1.email }).expect(200);
    const unknown = await anon.post('/api/auth/forgot-password').send({ email: 'nobody@test.edu' }).expect(200);
    expect(known.body).toEqual(unknown.body);
  });

  it('accepts a reset token once, and not after it expires', async () => {
    const anon = await client(newApp());
    const token = await requestPasswordReset(world.s1.email);
    await anon.post('/api/auth/reset-password').send({ token, password: 'Another1pass' }).expect(204);
    await anon.post('/api/auth/reset-password').send({ token, password: 'Another2pass' }).expect(400);
    await anon.post('/api/auth/login').send({ email: world.s1.email, password: 'Another1pass' }).expect(200);

    const expired = await requestPasswordReset(world.s1.email);
    await prisma.user.update({ where: { id: world.s1.userId }, data: { resetTokenExpires: new Date(Date.now() - 1000) } });
    await anon.post('/api/auth/reset-password').send({ token: expired, password: 'Another3pass' }).expect(400);
  });
});

describe('profile', () => {
  it('updates contact details but ignores protected fields', async () => {
    const teacher = await client(newApp(), world.t1.email);
    const res = await teacher
      .patch('/api/auth/me')
      .send({ phone: '+92 300 1234567', address: 'Campus', role: 'ADMIN', fullName: 'Hacker', email: 'x@y.z' })
      .expect(200);
    expect(res.body.data).toMatchObject({ phone: '+92 300 1234567', address: 'Campus', role: 'TEACHER', fullName: 'Teacher 1', email: world.t1.email });
    await teacher.patch('/api/auth/me').send({ phone: 'abc' }).expect(400);
  });
});
