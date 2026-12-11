import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { createTempDbPath } from '../helpers/testDb';

describe('Slice 01 End-to-End Spine: Disk Restart Persistence & Auth Flow', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('persists registered account across app restarts and authenticates GET /api/auth/me', async () => {
    const temp = createTempDbPath();
    cleanups.push(temp.cleanup);

    const sharedConfig = {
      dbPath: temp.dbPath,
      jwtSecret: 'slice01-spine-jwt-secret-stagepass',
      jwtExpiresInSeconds: 3600,
      corsOrigin: 'http://localhost:5173'
    };

    // Boot #1: register a user and close the app + SQLite WAL handle
    const app1 = createApp({ config: sharedConfig });
    const registerRes = await request(app1.app).post('/api/auth/register').send({
      name: 'Kabir Rao',
      email: 'kabir@stagepass.dev',
      password: 'SpinePassword123!'
    });
    expect(registerRes.status).toBe(201);
    app1.close();

    // Boot #2: fresh app instance pointing at the same SQLite file on disk
    const app2 = createApp({ config: sharedConfig });
    cleanups.push(() => app2.close());

    const healthRes = await request(app2.app).get('/api/health');
    expect(healthRes.status).toBe(200);

    const loginRes = await request(app2.app).post('/api/auth/login').send({
      email: 'KABIR@stagepass.dev',
      password: 'SpinePassword123!'
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user).toEqual(registerRes.body.user);

    const meRes = await request(app2.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toEqual(registerRes.body.user);
  });
});
