import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors/AppError';
import { BookingRepository } from '../../src/repositories/booking.repository';
import { EventRepository } from '../../src/repositories/event.repository';
import { UserRepository } from '../../src/repositories/user.repository';
import { createTestDb } from '../helpers/testDb';

describe('BookingRepository', () => {
  const cleanups: Array<() => void> = [];

  function setupRepos() {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const userRepo = new UserRepository(testDb.db);
    const eventRepo = new EventRepository(testDb.db);
    const bookingRepo = new BookingRepository(testDb.db);

    const user1 = userRepo.create({
      name: 'Alice',
      email: 'alice@stagepass.dev',
      passwordHash: '$2a$10$hash1'
    });
    const user2 = userRepo.create({
      name: 'Bob',
      email: 'bob@stagepass.dev',
      passwordHash: '$2a$10$hash2'
    });
    const event = eventRepo.create({
      eventCode: 'EVT-BOOK-01',
      name: 'Sunset Symphony',
      venue: 'NCPA Mumbai',
      category: 'concert',
      dateTime: '2027-06-15T18:00:00.000Z',
      ticketPrice: 499.99,
      seatsAvailable: 10
    });

    return { userRepo, eventRepo, bookingRepo, user1, user2, event };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('atomically decrements seats, snapshots totalPrice, persists nowIso as bookedAt, and preserves totalPrice after event price changes', () => {
    const { eventRepo, bookingRepo, user1, event } = setupRepos();
    const nowIso = '2026-12-12T00:10:00.000Z';

    const result = bookingRepo.bookTicketsAtomic({
      userId: user1.id,
      eventId: event.id,
      tickets: 3,
      nowIso
    });

    expect(result.seatsAvailable).toBe(7);
    expect(result.booking).toMatchObject({
      userId: user1.id,
      eventId: event.id,
      tickets: 3,
      totalPrice: 1499.97,
      bookedAt: nowIso,
      status: 'confirmed',
      event: {
        id: event.id,
        eventCode: 'EVT-BOOK-01',
        name: 'Sunset Symphony',
        venue: 'NCPA Mumbai',
        category: 'concert',
        dateTime: '2027-06-15T18:00:00.000Z',
        ticketPrice: 499.99
      }
    });
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(7);

    // Price change after booking must NOT mutate historical booking totalPrice
    eventRepo.update(event.id, { ticketPrice: 999 });
    const loaded = bookingRepo.findByUserId(user1.id);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].totalPrice).toBe(1499.97);
  });

  it('allows booking the exact remaining seats and rejects subsequent booking with 400 INSUFFICIENT_SEATS without mutating seats', () => {
    const { eventRepo, bookingRepo, user1, user2, event } = setupRepos();
    const nowIso = '2026-12-12T00:10:00.000Z';

    const bookedAll = bookingRepo.bookTicketsAtomic({
      userId: user1.id,
      eventId: event.id,
      tickets: 10,
      nowIso
    });
    expect(bookedAll.seatsAvailable).toBe(0);
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(0);

    try {
      bookingRepo.bookTicketsAtomic({
        userId: user2.id,
        eventId: event.id,
        tickets: 1,
        nowIso
      });
      expect.fail('Expected 400 INSUFFICIENT_SEATS');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe('INSUFFICIENT_SEATS');
    }
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(0);
  });

  it('rejects unknown event (404), past/started event (400), and excessive tickets (400) without mutating seats', () => {
    const { eventRepo, bookingRepo, user1, event } = setupRepos();
    const nowIso = '2026-12-12T00:10:00.000Z';

    // Unknown event
    try {
      bookingRepo.bookTicketsAtomic({ userId: user1.id, eventId: 999999, tickets: 1, nowIso });
      expect.fail('Expected 404 EVENT_NOT_FOUND');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe('EVENT_NOT_FOUND');
    }

    // Past event
    const pastEvent = eventRepo.create({
      eventCode: 'EVT-PAST-B1',
      name: 'Past Show',
      venue: 'Hall',
      category: 'theatre',
      dateTime: '2026-12-12T00:10:00.000Z', // exactly now -> already started
      ticketPrice: 200,
      seatsAvailable: 15
    });
    try {
      bookingRepo.bookTicketsAtomic({
        userId: user1.id,
        eventId: pastEvent.id,
        tickets: 2,
        nowIso
      });
      expect.fail('Expected 400 EVENT_ALREADY_STARTED');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe('EVENT_ALREADY_STARTED');
    }
    expect(eventRepo.findById(pastEvent.id)?.seatsAvailable).toBe(15);

    // Exceeding available seats
    try {
      bookingRepo.bookTicketsAtomic({ userId: user1.id, eventId: event.id, tickets: 11, nowIso });
      expect.fail('Expected 400 INSUFFICIENT_SEATS');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe('INSUFFICIENT_SEATS');
    }
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(10);
  });

  it('lists only the specified user bookings sorted newest first (booked_at DESC, id DESC)', () => {
    const { bookingRepo, user1, user2, event } = setupRepos();

    const b1 = bookingRepo.bookTicketsAtomic({
      userId: user1.id,
      eventId: event.id,
      tickets: 1,
      nowIso: '2026-12-12T01:00:00.000Z'
    });
    bookingRepo.bookTicketsAtomic({
      userId: user2.id,
      eventId: event.id,
      tickets: 2,
      nowIso: '2026-12-12T02:00:00.000Z'
    });
    const b2 = bookingRepo.bookTicketsAtomic({
      userId: user1.id,
      eventId: event.id,
      tickets: 1,
      nowIso: '2026-12-12T03:00:00.000Z'
    });

    const user1Bookings = bookingRepo.findByUserId(user1.id);
    expect(user1Bookings.map((b) => b.id)).toEqual([b2.booking.id, b1.booking.id]);
    expect(user1Bookings.every((b) => b.userId === user1.id)).toBe(true);
  });

  it('cancels own upcoming booking atomically, restores seats, and enforces 404 -> 403 -> 400 ALREADY_CANCELLED -> 400 EVENT_ALREADY_STARTED precedence', () => {
    const { eventRepo, bookingRepo, user1, user2, event } = setupRepos();

    const booked = bookingRepo.bookTicketsAtomic({
      userId: user1.id,
      eventId: event.id,
      tickets: 4,
      nowIso: '2026-12-12T01:00:00.000Z'
    });
    expect(booked.seatsAvailable).toBe(6);

    // 404 BOOKING_NOT_FOUND
    try {
      bookingRepo.cancelBookingAtomic({
        bookingId: 999999,
        userId: user1.id,
        nowIso: '2026-12-12T02:00:00.000Z'
      });
      expect.fail('Expected 404 BOOKING_NOT_FOUND');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe('BOOKING_NOT_FOUND');
    }

    // 403 FORBIDDEN for non-owner (even after event start, ownership check takes precedence!)
    try {
      bookingRepo.cancelBookingAtomic({
        bookingId: booked.booking.id,
        userId: user2.id,
        nowIso: '2028-01-01T00:00:00.000Z'
      });
      expect.fail('Expected 403 FORBIDDEN');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(403);
      expect((err as AppError).code).toBe('FORBIDDEN');
    }

    // 400 EVENT_ALREADY_STARTED when owner tries after event start
    try {
      bookingRepo.cancelBookingAtomic({
        bookingId: booked.booking.id,
        userId: user1.id,
        nowIso: '2027-06-15T18:00:00.000Z'
      });
      expect.fail('Expected 400 EVENT_ALREADY_STARTED');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe('EVENT_ALREADY_STARTED');
    }

    // Valid cancel restores seats
    const cancelNow = '2026-12-12T02:00:00.000Z';
    const cancelled = bookingRepo.cancelBookingAtomic({
      bookingId: booked.booking.id,
      userId: user1.id,
      nowIso: cancelNow
    });
    expect(cancelled.booking.status).toBe('cancelled');
    expect(cancelled.seatsAvailable).toBe(10);
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(10);
    expect(eventRepo.findById(event.id)?.updatedAt).toBe(cancelNow);

    // Non-owner still gets 403 FORBIDDEN even after booking is already cancelled (no state leak)
    try {
      bookingRepo.cancelBookingAtomic({
        bookingId: booked.booking.id,
        userId: user2.id,
        nowIso: cancelNow
      });
      expect.fail('Expected 403 FORBIDDEN');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(403);
      expect((err as AppError).code).toBe('FORBIDDEN');
    }

    // Double cancellation rejected with 400 ALREADY_CANCELLED and seats MUST NOT change
    try {
      bookingRepo.cancelBookingAtomic({
        bookingId: booked.booking.id,
        userId: user1.id,
        nowIso: cancelNow
      });
      expect.fail('Expected 400 ALREADY_CANCELLED');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe('ALREADY_CANCELLED');
    }
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(10);
  });
});
