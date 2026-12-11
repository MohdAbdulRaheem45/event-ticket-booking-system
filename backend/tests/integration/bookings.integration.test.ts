import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { createTempDbPath } from '../helpers/testDb';

describe('Bookings HTTP Integration', () => {
  const cleanups: Array<() => void> = [];

  async function bootWithUsers(initialNowIso = '2026-12-12T00:00:00.000Z') {
    const temp = createTempDbPath();
    let currentNow = new Date(initialNowIso);

    const instance = createApp({
      config: {
        dbPath: temp.dbPath,
        jwtSecret: 'bookings-integration-jwt-secret-stagepass',
        jwtExpiresInSeconds: 3600,
        adminInviteCode: 'STAGEPASS-ADMIN-KEY',
        corsOrigin: 'http://localhost:5173'
      },
      nowProvider: () => currentNow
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
    const user1Res = await request(instance.app).post('/api/auth/register').send({
      name: 'User Bob',
      email: 'bob@stagepass.dev',
      password: 'Password123!'
    });
    const user2Res = await request(instance.app).post('/api/auth/register').send({
      name: 'User Carol',
      email: 'carol@stagepass.dev',
      password: 'Password123!'
    });

    return {
      app: instance.app,
      adminToken: adminRes.body.token as string,
      user1Token: user1Res.body.token as string,
      user2Token: user2Res.body.token as string,
      setNow: (iso: string) => {
        currentNow = new Date(iso);
      }
    };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('rejects unauthenticated requests to booking endpoints with 401 AUTH_REQUIRED', async () => {
    const { app } = await bootWithUsers();

    const calls = [
      request(app).post('/api/events/1/book').send({ tickets: 1 }),
      request(app).get('/api/bookings/me'),
      request(app).post('/api/bookings/1/cancel')
    ];

    for (const call of calls) {
      const res = await call;
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTH_REQUIRED');
    }
  });

  it('books tickets, snapshots totalPrice, allows booking exact last seat, and rejects invalid/past/excess requests without mutating seats', async () => {
    const { app, adminToken, user1Token } = await bootWithUsers('2026-12-12T00:00:00.000Z');

    const upcomingRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-BK-1',
        name: 'Indie Night',
        venue: 'Blue Frog',
        category: 'concert',
        dateTime: '2027-02-01T18:00:00Z',
        ticketPrice: 750,
        seatsAvailable: 5
      });
    const eventId = upcomingRes.body.event.id as number;

    const pastRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-BK-PAST',
        name: 'Yesterday Show',
        venue: 'Old Stage',
        category: 'theatre',
        dateTime: '2026-12-11T18:00:00Z',
        ticketPrice: 400,
        seatsAvailable: 10
      });
    const pastEventId = pastRes.body.event.id as number;

    // Invalid payloads rejected with 400 VALIDATION_ERROR
    for (const badBody of [{}, { tickets: 0 }, { tickets: -1 }, { tickets: 1.5 }, { tickets: '2' }, { tickets: { tickets: 2 } }]) {
      const badRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send(badBody);
      expect(badRes.status).toBe(400);
      expect(badRes.body.code).toBe('VALIDATION_ERROR');
    }

    // Exceeding available seats -> 400 INSUFFICIENT_SEATS (seats unchanged)
    const tooManyRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 6 });
    expect(tooManyRes.status).toBe(400);
    expect(tooManyRes.body.code).toBe('INSUFFICIENT_SEATS');

    // Past event -> 400 EVENT_ALREADY_STARTED
    const pastBookRes = await request(app)
      .post(`/api/events/${pastEventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 1 });
    expect(pastBookRes.status).toBe(400);
    expect(pastBookRes.body.code).toBe('EVENT_ALREADY_STARTED');

    // Invalid event ID -> 400 INVALID_ID; unknown event -> 404 EVENT_NOT_FOUND
    const badIdRes = await request(app)
      .post('/api/events/abc/book')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 1 });
    expect(badIdRes.status).toBe(400);
    expect(badIdRes.body.code).toBe('INVALID_ID');

    const missingRes = await request(app)
      .post('/api/events/999999/book')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 1 });
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.code).toBe('EVENT_NOT_FOUND');

    // Book 3 tickets -> 2 seats left, totalPrice = 2250
    const book1 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 3 });
    expect(book1.status).toBe(201);
    expect(book1.body.seatsAvailable).toBe(2);
    expect(book1.body.booking.totalPrice).toBe(2250);
    expect(book1.body.booking.status).toBe('confirmed');

    // Admin changes event price -> historical booking totalPrice MUST remain 2250
    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 1200 });

    // Book exact remaining 2 seats -> 0 left, uses new ticketPrice (2400)
    const book2 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 2 });
    expect(book2.status).toBe(201);
    expect(book2.body.seatsAvailable).toBe(0);
    expect(book2.body.booking.totalPrice).toBe(2400);

    // Next booking fails with 400 INSUFFICIENT_SEATS
    const soldOutRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 1 });
    expect(soldOutRes.status).toBe(400);
    expect(soldOutRes.body.code).toBe('INSUFFICIENT_SEATS');

    // Verify historical booking snapshot via /api/bookings/me
    const myRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings).toHaveLength(2);
    const firstBooking = myRes.body.bookings.find(
      (b: { id: number }) => b.id === book1.body.booking.id
    );
    expect(firstBooking.totalPrice).toBe(2250);
  });

  it('lists only the authenticated user bookings on GET /api/bookings/me ordered newest first', async () => {
    const { app, adminToken, user1Token, user2Token, setNow } = await bootWithUsers(
      '2026-12-12T01:00:00.000Z'
    );

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-ME-1',
        name: 'Comedy Club',
        venue: 'Habitat',
        category: 'theatre',
        dateTime: '2027-03-01T18:00:00Z',
        ticketPrice: 500,
        seatsAvailable: 20
      });
    const eventId = evRes.body.event.id as number;

    const b1 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 1 });

    setNow('2026-12-12T02:00:00.000Z');
    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user2Token}`)
      .send({ tickets: 2 });

    setNow('2026-12-12T03:00:00.000Z');
    const b2 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 3 });

    const user1List = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(user1List.status).toBe(200);
    expect(user1List.body.bookings.map((b: { id: number }) => b.id)).toEqual([
      b2.body.booking.id,
      b1.body.booking.id
    ]);

    const user2List = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user2Token}`);
    expect(user2List.status).toBe(200);
    expect(user2List.body.bookings).toHaveLength(1);
    expect(user2List.body.bookings[0].tickets).toBe(2);
  });

  it('cancels own upcoming booking restoring seats, blocks other users/admins, blocks double cancel, and blocks cancel after start', async () => {
    const { app, adminToken, user1Token, user2Token, setNow } = await bootWithUsers(
      '2026-12-12T01:00:00.000Z'
    );

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-CANC-1',
        name: 'Derby Match',
        venue: 'Stadium',
        category: 'sports',
        dateTime: '2027-04-01T15:00:00Z',
        ticketPrice: 1000,
        seatsAvailable: 10
      });
    const eventId = evRes.body.event.id as number;

    const b1 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 4 });
    const b2 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 2 });
    const booking1Id = b1.body.booking.id as number;
    const booking2Id = b2.body.booking.id as number;

    // Invalid ID -> 400 INVALID_ID, missing -> 404 BOOKING_NOT_FOUND
    const badId = await request(app)
      .post('/api/bookings/xyz/cancel')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(badId.status).toBe(400);
    expect(badId.body.code).toBe('INVALID_ID');

    const missing = await request(app)
      .post('/api/bookings/999999/cancel')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('BOOKING_NOT_FOUND');

    // Another user -> 403 FORBIDDEN; Admin (non-owner) -> 403 FORBIDDEN
    const otherUserCancel = await request(app)
      .post(`/api/bookings/${booking1Id}/cancel`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(otherUserCancel.status).toBe(403);
    expect(otherUserCancel.body.code).toBe('FORBIDDEN');

    const adminCancel = await request(app)
      .post(`/api/bookings/${booking1Id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminCancel.status).toBe(403);
    expect(adminCancel.body.code).toBe('FORBIDDEN');

    // Owner cancels b1 -> 200, seats restored from 4 -> 8
    const okCancel = await request(app)
      .post(`/api/bookings/${booking1Id}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(okCancel.status).toBe(200);
    expect(okCancel.body.booking.status).toBe('cancelled');
    expect(okCancel.body.seatsAvailable).toBe(8);

    // Double cancel -> 400 ALREADY_CANCELLED (seats remain 8)
    const doubleCancel = await request(app)
      .post(`/api/bookings/${booking1Id}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(doubleCancel.status).toBe(400);
    expect(doubleCancel.body.code).toBe('ALREADY_CANCELLED');

    // Advance clock past event start -> b2 cannot be cancelled AND event disappears from upcoming GET /api/events
    setNow('2027-04-01T15:00:01.000Z');
    const afterStartCancel = await request(app)
      .post(`/api/bookings/${booking2Id}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(afterStartCancel.status).toBe(400);
    expect(afterStartCancel.body.code).toBe('EVENT_ALREADY_STARTED');

    const upcomingAfterStart = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(upcomingAfterStart.status).toBe(200);
    expect(upcomingAfterStart.body.events).toHaveLength(0);
  });
});
