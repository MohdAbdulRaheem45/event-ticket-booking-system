import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { DEMO_CREDENTIALS, seedDatabase } from '../../src/db/seed';
import { createTempDbPath } from '../helpers/testDb';

describe('Slice 03 End-to-End Spine: Seeded Booking, Restart Persistence & Cancellation', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('seeds DB, books 2 tickets on an available upcoming event, persists across restart, cancels restoring seats, and blocks double cancel', async () => {
    const temp = createTempDbPath();
    cleanups.push(temp.cleanup);

    const sharedConfig = {
      dbPath: temp.dbPath,
      jwtSecret: 'slice03-spine-jwt-secret-stagepass',
      jwtExpiresInSeconds: 3600,
      corsOrigin: 'http://localhost:5173'
    };

    // Boot #1: seed, login as demo user, pick upcoming event with >= 2 seats, book 2 tickets
    const app1 = createApp({ config: sharedConfig });
    await seedDatabase(app1.db);

    const login1 = await request(app1.app).post('/api/auth/login').send({
      email: DEMO_CREDENTIALS.user.email,
      password: DEMO_CREDENTIALS.user.password
    });
    expect(login1.status).toBe(200);
    const token1 = login1.body.token as string;

    const eventsRes = await request(app1.app)
      .get('/api/events')
      .set('Authorization', `Bearer ${token1}`);
    expect(eventsRes.status).toBe(200);

    const targetEvent = (
      eventsRes.body.events as Array<{
        id: number;
        ticketPrice: number;
        seatsAvailable: number;
      }>
    ).find((ev) => ev.seatsAvailable >= 2);
    expect(targetEvent).toBeDefined();

    const initialSeats = targetEvent!.seatsAvailable;
    const expectedTotal = Math.round(targetEvent!.ticketPrice * 2 * 100) / 100;

    const bookRes = await request(app1.app)
      .post(`/api/events/${targetEvent!.id}/book`)
      .set('Authorization', `Bearer ${token1}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.seatsAvailable).toBe(initialSeats - 2);
    expect(bookRes.body.booking.totalPrice).toBe(expectedTotal);
    const bookingId = bookRes.body.booking.id as number;

    app1.close();

    // Boot #2: verify persisted booking, cancel restoring seats, reject second cancel
    const app2 = createApp({ config: sharedConfig });
    cleanups.push(() => app2.close());

    const login2 = await request(app2.app).post('/api/auth/login').send({
      email: DEMO_CREDENTIALS.user.email,
      password: DEMO_CREDENTIALS.user.password
    });
    const token2 = login2.body.token as string;

    const myRes = await request(app2.app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${token2}`);
    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings.some((b: { id: number }) => b.id === bookingId)).toBe(true);

    const cancelRes = await request(app2.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token2}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');
    expect(cancelRes.body.seatsAvailable).toBe(initialSeats);

    const doubleCancelRes = await request(app2.app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token2}`);
    expect(doubleCancelRes.status).toBe(400);
    expect(doubleCancelRes.body.code).toBe('ALREADY_CANCELLED');
  });
});
