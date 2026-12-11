import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_CREDENTIALS, seedDatabase } from '../../src/db/seed';
import { BookingRepository } from '../../src/repositories/booking.repository';
import { EventRepository } from '../../src/repositories/event.repository';
import { UserRepository } from '../../src/repositories/user.repository';
import { createTestDb } from '../helpers/testDb';

describe('seedDatabase', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('seeds demo admin/user accounts with valid bcrypt hashes, diverse events, and upcoming + past bookings', async () => {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const fixedNow = new Date('2026-12-12T00:00:00.000Z');

    const summary = await seedDatabase(testDb.db, { now: fixedNow });

    expect(summary.usersCreated).toBe(2);
    expect(summary.eventsCreated).toBeGreaterThanOrEqual(7);
    expect(summary.bookingsCreated).toBe(2);

    const userRepo = new UserRepository(testDb.db);
    const admin = userRepo.findByEmail(DEMO_CREDENTIALS.admin.email);
    const user = userRepo.findByEmail(DEMO_CREDENTIALS.user.email);

    expect(admin?.role).toBe('admin');
    expect(user?.role).toBe('user');
    expect(await bcrypt.compare(DEMO_CREDENTIALS.admin.password, admin!.passwordHash)).toBe(true);
    expect(await bcrypt.compare(DEMO_CREDENTIALS.user.password, user!.passwordHash)).toBe(true);

    const eventRepo = new EventRepository(testDb.db);
    const nowIso = fixedNow.toISOString();
    const upcoming = eventRepo.list({ includePast: false, nowIso });
    const allEvents = eventRepo.list({ includePast: true, nowIso });

    expect(upcoming.length).toBeGreaterThanOrEqual(6);
    expect(allEvents.length - upcoming.length).toBeGreaterThanOrEqual(1); // at least 1 past event
    expect(upcoming.some((e) => e.seatsAvailable === 0)).toBe(true); // sold-out event
    expect(upcoming.some((e) => e.seatsAvailable > 0 && e.seatsAvailable <= 10)).toBe(true); // selling fast

    const categories = new Set(upcoming.map((e) => e.category.toLowerCase()));
    expect(categories.has('concert')).toBe(true);
    expect(categories.has('conference')).toBe(true);
    expect(categories.has('sports')).toBe(true);
    expect(categories.has('theatre')).toBe(true);

    const bookingRepo = new BookingRepository(testDb.db);
    const bookings = bookingRepo.findByUserId(user!.id);
    expect(bookings).toHaveLength(2);
    expect(bookings.some((b) => b.event.dateTime > nowIso && b.status === 'confirmed')).toBe(true);
    expect(
      bookings.some(
        (b) => b.event.dateTime <= nowIso && b.status === 'confirmed' && b.bookedAt < b.event.dateTime
      )
    ).toBe(true);
  });

  it('is 100% idempotent across repeated invocations without duplicating rows or double-decrementing seats', async () => {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const fixedNow = new Date('2026-12-12T00:00:00.000Z');

    const first = await seedDatabase(testDb.db, { now: fixedNow });
    const eventRepo = new EventRepository(testDb.db);
    const seatsSnapshot = eventRepo
      .list({ includePast: true, nowIso: fixedNow.toISOString() })
      .map((e) => ({ code: e.eventCode, seats: e.seatsAvailable }));

    const second = await seedDatabase(testDb.db, { now: fixedNow });
    const seatsAfterSecond = eventRepo
      .list({ includePast: true, nowIso: fixedNow.toISOString() })
      .map((e) => ({ code: e.eventCode, seats: e.seatsAvailable }));

    expect(second.usersCreated).toBe(0);
    expect(second.eventsCreated).toBe(0);
    expect(second.bookingsCreated).toBe(0);
    expect(second.totalUsers).toBe(first.totalUsers);
    expect(second.totalEvents).toBe(first.totalEvents);
    expect(second.totalBookings).toBe(first.totalBookings);
    expect(seatsAfterSecond).toEqual(seatsSnapshot);
  });
});
