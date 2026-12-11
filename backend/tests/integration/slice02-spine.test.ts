import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { createTempDbPath } from '../helpers/testDb';

describe('Slice 02 End-to-End Spine: Events Lifecycle & Disk Restart Persistence', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('persists Admin-created, updated, and seat-replenished events across restarts and deletes cleanly', async () => {
    const temp = createTempDbPath();
    cleanups.push(temp.cleanup);

    const sharedConfig = {
      dbPath: temp.dbPath,
      jwtSecret: 'slice02-spine-jwt-secret-stagepass',
      jwtExpiresInSeconds: 3600,
      adminInviteCode: 'SPINE-ADMIN-CODE',
      corsOrigin: 'http://localhost:5173'
    };

    // Boot #1: register Admin + User, create, search, update, and add seats
    const app1 = createApp({ config: sharedConfig });

    const adminRes = await request(app1.app).post('/api/auth/register').send({
      name: 'Spine Admin',
      email: 'admin@spine.dev',
      password: 'Password123!',
      adminInviteCode: 'SPINE-ADMIN-CODE'
    });
    const userRes = await request(app1.app).post('/api/auth/register').send({
      name: 'Spine User',
      email: 'user@spine.dev',
      password: 'Password123!'
    });
    const adminToken = adminRes.body.token as string;
    const userToken = userRes.body.token as string;

    const createRes = await request(app1.app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-SPINE-01',
        name: 'Symphony Live',
        venue: 'Jamshed Bhabha Theatre',
        category: 'concert',
        dateTime: '2027-07-15T19:00:00+05:30',
        ticketPrice: 1200,
        seatsAvailable: 30
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as number;

    const listRes = await request(app1.app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.events).toHaveLength(1);

    const updRes = await request(app1.app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 1500 });
    expect(updRes.status).toBe(200);

    const seatsRes = await request(app1.app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 25 });
    expect(seatsRes.status).toBe(200);
    expect(seatsRes.body.event.seatsAvailable).toBe(55);

    app1.close();

    // Boot #2: verify persisted updates via search, then delete and verify removal
    const app2 = createApp({ config: sharedConfig });
    cleanups.push(() => app2.close());

    const searchRes = await request(app2.app)
      .get('/api/events/search?name=symphony&minPrice=1400&maxPrice=1600')
      .set('Authorization', `Bearer ${userToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.events).toHaveLength(1);
    expect(searchRes.body.events[0]).toMatchObject({
      id: eventId,
      eventCode: 'EVT-SPINE-01',
      ticketPrice: 1500,
      seatsAvailable: 55
    });

    const delRes = await request(app2.app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const afterDelList = await request(app2.app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterDelList.status).toBe(200);
    expect(afterDelList.body.events).toHaveLength(0);
  });
});
