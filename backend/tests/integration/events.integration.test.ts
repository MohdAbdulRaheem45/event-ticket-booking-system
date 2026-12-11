import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { createTempDbPath } from '../helpers/testDb';

describe('Events HTTP Integration', () => {
  const cleanups: Array<() => void> = [];

  async function bootWithUsers() {
    const temp = createTempDbPath();
    const instance = createApp({
      config: {
        dbPath: temp.dbPath,
        jwtSecret: 'events-integration-jwt-secret-stagepass',
        jwtExpiresInSeconds: 3600,
        adminInviteCode: 'STAGEPASS-ADMIN-KEY',
        corsOrigin: 'http://localhost:5173'
      }
    });

    cleanups.push(() => {
      instance.close();
      temp.cleanup();
    });

    const adminRes = await request(instance.app).post('/api/auth/register').send({
      name: 'Admin Alice',
      email: 'admin@stagepass.dev',
      password: 'Password123!',
      adminInviteCode: 'STAGEPASS-ADMIN-KEY'
    });
    const userRes = await request(instance.app).post('/api/auth/register').send({
      name: 'Regular Bob',
      email: 'bob@stagepass.dev',
      password: 'Password123!'
    });

    return {
      app: instance.app,
      adminToken: adminRes.body.token as string,
      userToken: userRes.body.token as string
    };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('rejects unauthenticated requests to all /api/events endpoints with 401 AUTH_REQUIRED', async () => {
    const { app } = await bootWithUsers();

    const calls = [
      request(app).get('/api/events'),
      request(app).get('/api/events/search?name=rock'),
      request(app).post('/api/events').send({}),
      request(app).put('/api/events/1').send({}),
      request(app).delete('/api/events/1'),
      request(app).post('/api/events/1/add-seats').send({ seats: 10 })
    ];

    for (const call of calls) {
      const res = await call;
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTH_REQUIRED');
    }
  });

  it('rejects non-admin user requests on Admin-only endpoints with 403 FORBIDDEN', async () => {
    const { app, userToken } = await bootWithUsers();

    const calls = [
      request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          eventCode: 'EVT-USER-1',
          name: 'Blocked Event',
          venue: 'Hall',
          category: 'concert',
          dateTime: '2027-06-01T18:00:00Z',
          ticketPrice: 500,
          seatsAvailable: 50
        }),
      request(app)
        .put('/api/events/1')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked' }),
      request(app).delete('/api/events/1').set('Authorization', `Bearer ${userToken}`),
      request(app)
        .post('/api/events/1/add-seats')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 20 })
    ];

    for (const call of calls) {
      const res = await call;
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });

  it('allows Admin to create events and rejects duplicate eventCode (409) and invalid payloads (400)', async () => {
    const { app, adminToken } = await bootWithUsers();

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'evt-live-01',
        name: 'Coldplay Mumbai',
        venue: 'DY Patil Stadium',
        category: 'concert',
        dateTime: '2027-04-12T19:00:00+05:30',
        ticketPrice: 3500,
        seatsAvailable: 120
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.event).toMatchObject({
      eventCode: 'EVT-LIVE-01',
      name: 'Coldplay Mumbai',
      venue: 'DY Patil Stadium',
      category: 'concert',
      dateTime: '2027-04-12T13:30:00.000Z',
      ticketPrice: 3500,
      seatsAvailable: 120
    });

    const dupRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-LIVE-01',
        name: 'Duplicate Show',
        venue: 'Arena',
        category: 'concert',
        dateTime: '2027-05-01T18:00:00Z',
        ticketPrice: 1000,
        seatsAvailable: 50
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe('DUPLICATE_EVENT_CODE');

    const badRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: '',
        name: 'Invalid',
        venue: 'Arena',
        category: 'concert',
        dateTime: '2026-02-31',
        ticketPrice: -5,
        seatsAvailable: 1.5
      });
    expect(badRes.status).toBe(400);
    expect(badRes.body.code).toBe('VALIDATION_ERROR');
  });

  it('lists upcoming events by default and supports ?includePast=true', async () => {
    const { app, adminToken, userToken } = await bootWithUsers();

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-PAST-1',
        name: 'Legacy Concert',
        venue: 'Old Hall',
        category: 'concert',
        dateTime: '2025-01-10T18:00:00Z',
        ticketPrice: 500,
        seatsAvailable: 20
      });

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-UP-2',
        name: 'Later Tech Conf',
        venue: 'BIEC Bengaluru',
        category: 'conference',
        dateTime: '2027-08-20T09:00:00Z',
        ticketPrice: 2000,
        seatsAvailable: 300
      });

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-UP-1',
        name: 'Sooner Theatre Play',
        venue: 'Prithvi Theatre',
        category: 'theatre',
        dateTime: '2027-02-15T18:00:00Z',
        ticketPrice: 600,
        seatsAvailable: 80
      });

    const upcomingRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);
    expect(upcomingRes.status).toBe(200);
    expect(upcomingRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'EVT-UP-1',
      'EVT-UP-2'
    ]);

    const allRes = await request(app)
      .get('/api/events?includePast=true')
      .set('Authorization', `Bearer ${userToken}`);
    expect(allRes.status).toBe(200);
    expect(allRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'EVT-PAST-1',
      'EVT-UP-1',
      'EVT-UP-2'
    ]);

    const badIncludePast = await request(app)
      .get('/api/events?includePast=maybe')
      .set('Authorization', `Bearer ${userToken}`);
    expect(badIncludePast.status).toBe(400);
    expect(badIncludePast.body.code).toBe('VALIDATION_ERROR');
  });

  it('searches events by name, venue, category, date range, and price range without colliding with /:id', async () => {
    const { app, adminToken, userToken } = await bootWithUsers();

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-S1',
        name: 'Jazz Under Stars',
        venue: 'NCPA Mumbai',
        category: 'concert',
        dateTime: '2027-03-15T18:00:00Z',
        ticketPrice: 1200,
        seatsAvailable: 60
      });

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-S2',
        name: 'IPL Derby',
        venue: 'Wankhede Stadium Mumbai',
        category: 'sports',
        dateTime: '2027-04-20T14:00:00Z',
        ticketPrice: 2500,
        seatsAvailable: 500
      });

    const res = await request(app)
      .get(
        '/api/events/search?venue=mumbai&category=concert&minPrice=1000&maxPrice=1500&startDate=2027-03-01&endDate=2027-03-31'
      )
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0].eventCode).toBe('EVT-S1');

    const badRangeRes = await request(app)
      .get('/api/events/search?minPrice=3000&maxPrice=1000')
      .set('Authorization', `Bearer ${userToken}`);
    expect(badRangeRes.status).toBe(400);
    expect(badRangeRes.body.code).toBe('VALIDATION_ERROR');
  });

  it('allows Admin to update events, add seats, and delete events with proper 400/404/409 errors', async () => {
    const { app, adminToken } = await bootWithUsers();

    const firstRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-E1',
        name: 'Event One',
        venue: 'Venue One',
        category: 'conference',
        dateTime: '2027-05-10T10:00:00Z',
        ticketPrice: 900,
        seatsAvailable: 40
      });
    const secondRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-E2',
        name: 'Event Two',
        venue: 'Venue Two',
        category: 'theatre',
        dateTime: '2027-05-12T18:00:00Z',
        ticketPrice: 700,
        seatsAvailable: 30
      });

    const firstId = firstRes.body.event.id as number;
    expect(secondRes.status).toBe(201);

    // Update success
    const updRes = await request(app)
      .put(`/api/events/${firstId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Event One Revised', ticketPrice: 1100 });
    expect(updRes.status).toBe(200);
    expect(updRes.body.event.name).toBe('Event One Revised');
    expect(updRes.body.event.ticketPrice).toBe(1100);

    // Update duplicate code -> 409
    const dupUpdRes = await request(app)
      .put(`/api/events/${firstId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventCode: 'evt-e2' });
    expect(dupUpdRes.status).toBe(409);
    expect(dupUpdRes.body.code).toBe('DUPLICATE_EVENT_CODE');

    // Invalid ID -> 400
    const badIdRes = await request(app)
      .put('/api/events/not-a-number')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Nope' });
    expect(badIdRes.status).toBe(400);
    expect(badIdRes.body.code).toBe('INVALID_ID');

    // Add seats -> 200
    const addSeatsRes = await request(app)
      .post(`/api/events/${firstId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 50 });
    expect(addSeatsRes.status).toBe(200);
    expect(addSeatsRes.body.event.seatsAvailable).toBe(90);

    // Add invalid seats -> 400
    const badSeatsRes = await request(app)
      .post(`/api/events/${firstId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 0 });
    expect(badSeatsRes.status).toBe(400);
    expect(badSeatsRes.body.code).toBe('VALIDATION_ERROR');

    // Delete -> 200 then 404
    const delRes = await request(app)
      .delete(`/api/events/${firstId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({
      message: 'Event deleted successfully',
      id: firstId
    });

    const delAgainRes = await request(app)
      .delete(`/api/events/${firstId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delAgainRes.status).toBe(404);
    expect(delAgainRes.body.code).toBe('EVENT_NOT_FOUND');
  });
});
