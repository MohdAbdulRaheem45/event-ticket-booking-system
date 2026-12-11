import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { createTempDbPath } from '../helpers/testDb';

describe('Auth HTTP Integration', () => {
  const cleanups: Array<() => void> = [];

  function bootApp(adminInviteCode?: string) {
    const temp = createTempDbPath();
    const instance = createApp({
      config: {
        dbPath: temp.dbPath,
        jwtSecret: 'integration-test-jwt-secret-stagepass',
        jwtExpiresInSeconds: 3600,
        adminInviteCode,
        corsOrigin: 'http://localhost:5173'
      }
    });

    cleanups.push(() => {
      instance.close();
      temp.cleanup();
    });

    return instance;
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('GET /api/health returns 200 ok', async () => {
    const { app } = bootApp();

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/register creates a standard user and returns 201 token + PublicUser', async () => {
    const { app } = bootApp();

    const res = await request(app).post('/api/auth/register').send({
      name: 'Neha Verma',
      email: 'neha@example.com',
      password: 'Password123!'
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({
      name: 'Neha Verma',
      email: 'neha@example.com',
      role: 'user'
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('POST /api/auth/register supports adminInviteCode and rejects invalid codes with 403', async () => {
    const { app } = bootApp('ADMIN-PASS-2026');

    const adminRes = await request(app).post('/api/auth/register').send({
      name: 'Site Admin',
      email: 'admin@stagepass.dev',
      password: 'AdminPassword123!',
      adminInviteCode: 'ADMIN-PASS-2026'
    });
    expect(adminRes.status).toBe(201);
    expect(adminRes.body.user.role).toBe('admin');

    const rejectedRes = await request(app).post('/api/auth/register').send({
      name: 'Fake Admin',
      email: 'fakeadmin@stagepass.dev',
      password: 'AdminPassword123!',
      adminInviteCode: 'WRONG-PASS'
    });
    expect(rejectedRes.status).toBe(403);
    expect(rejectedRes.body.code).toBe('INVALID_ADMIN_CODE');
  });

  it('POST /api/auth/register rejects duplicate email with 409 and invalid body with 400', async () => {
    const { app } = bootApp();

    await request(app).post('/api/auth/register').send({
      name: 'Sam',
      email: 'sam@example.com',
      password: 'Password123!'
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Sam Clone',
      email: 'SAM@example.com',
      password: 'Password123!'
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe('EMAIL_EXISTS');

    const invalidRes = await request(app).post('/api/auth/register').send({
      name: '',
      email: 'bad-email',
      password: '123'
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/auth/login returns 200 for valid credentials, 400 for invalid input, and 401 for wrong password', async () => {
    const { app } = bootApp();

    await request(app).post('/api/auth/register').send({
      name: 'Arjun',
      email: 'arjun@example.com',
      password: 'StrongPassword!'
    });

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'ARJUN@example.com',
      password: 'StrongPassword!'
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.token).toBeTypeOf('string');
    expect(okRes.body.user.email).toBe('arjun@example.com');

    const invalidRes = await request(app).post('/api/auth/login').send({
      email: 'not-valid',
      password: ''
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.code).toBe('VALIDATION_ERROR');

    const wrongPassRes = await request(app).post('/api/auth/login').send({
      email: 'arjun@example.com',
      password: 'WrongPassword!'
    });
    expect(wrongPassRes.status).toBe(401);
    expect(wrongPassRes.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('GET /api/auth/me enforces JWT auth and returns PublicUser for valid Bearer token', async () => {
    const { app } = bootApp();

    const noAuthRes = await request(app).get('/api/auth/me');
    expect(noAuthRes.status).toBe(401);
    expect(noAuthRes.body.code).toBe('AUTH_REQUIRED');

    const badTokenRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.valid.token');
    expect(badTokenRes.status).toBe(401);
    expect(badTokenRes.body.code).toBe('INVALID_TOKEN');

    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Zoya Khan',
      email: 'zoya@example.com',
      password: 'Password123!'
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${registerRes.body.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toEqual(registerRes.body.user);
  });

  it('returns 400 INVALID_JSON on malformed JSON and 404 NOT_FOUND on unknown routes', async () => {
    const { app } = bootApp();

    const badJsonRes = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.code).toBe('INVALID_JSON');

    const notFoundRes = await request(app).get('/api/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.code).toBe('NOT_FOUND');
  });
});
