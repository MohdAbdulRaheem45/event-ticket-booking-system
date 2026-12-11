import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors/AppError';
import { BookingRepository } from '../../src/repositories/booking.repository';
import { EventRepository } from '../../src/repositories/event.repository';
import { UserRepository } from '../../src/repositories/user.repository';
import { BookingService } from '../../src/services/booking.service';
import { validateBookTicketsInput } from '../../src/utils/booking.validators';
import { createTestDb } from '../helpers/testDb';

describe('BookingService and validateBookTicketsInput', () => {
  const cleanups: Array<() => void> = [];

  function setupService(initialNowIso = '2026-12-12T00:00:00.000Z') {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);

    let currentNow = new Date(initialNowIso);
    const userRepo = new UserRepository(testDb.db);
    const eventRepo = new EventRepository(testDb.db);
    const bookingRepo = new BookingRepository(testDb.db);
    const service = new BookingService(bookingRepo, () => currentNow);

    const user = userRepo.create({
      name: 'Riya',
      email: 'riya@stagepass.dev',
      passwordHash: '$2a$10$hash'
    });
    const otherUser = userRepo.create({
      name: 'Karan',
      email: 'karan@stagepass.dev',
      passwordHash: '$2a$10$hash'
    });
    const event = eventRepo.create({
      eventCode: 'EVT-SVC-01',
      name: 'Tech Craft Conf',
      venue: 'Bengaluru Arena',
      category: 'conference',
      dateTime: '2027-01-10T10:00:00.000Z',
      ticketPrice: 1250,
      seatsAvailable: 20
    });

    return {
      eventRepo,
      service,
      user,
      otherUser,
      event,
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

  it('validates ticket counts strictly as safe whole integers >= 1', () => {
    expect(validateBookTicketsInput(1)).toBe(1);
    expect(validateBookTicketsInput(5)).toBe(5);

    const invalidInputs: unknown[] = [
      0,
      -2,
      1.5,
      '2',
      { tickets: 2 },
      [2],
      true,
      null,
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      1e20
    ];

    for (const invalid of invalidInputs) {
      try {
        validateBookTicketsInput(invalid);
        expect.fail(`Expected ${String(invalid)} to fail validation`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).statusCode).toBe(400);
        expect((err as AppError).code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('rejects invalid ticket counts before touching seats and books valid future tickets cleanly', () => {
    const { eventRepo, service, user, event } = setupService();

    expect(() => service.bookTickets(user.id, event.id, 0)).toThrowError(AppError);
    expect(() => service.bookTickets(user.id, event.id, 2.5)).toThrowError(AppError);
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(20);

    const booked = service.bookTickets(user.id, event.id, 3);
    expect(booked.seatsAvailable).toBe(17);
    expect(booked.booking.totalPrice).toBe(3750);
    expect(booked.booking.status).toBe('confirmed');
  });

  it('lists only the requested user bookings with event summaries', () => {
    const { service, user, otherUser, event } = setupService();

    service.bookTickets(user.id, event.id, 2);
    service.bookTickets(otherUser.id, event.id, 1);

    const riyaBookings = service.listUserBookings(user.id);
    expect(riyaBookings).toHaveLength(1);
    expect(riyaBookings[0].userId).toBe(user.id);
    expect(riyaBookings[0].event.eventCode).toBe('EVT-SVC-01');
  });

  it('cancels before event start and rejects cancellation once clock advances past event start', () => {
    const { eventRepo, service, user, event, setNow } = setupService('2026-12-12T00:00:00.000Z');

    const b1 = service.bookTickets(user.id, event.id, 2);
    const b2 = service.bookTickets(user.id, event.id, 3);
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(15);

    const cancelled = service.cancelBooking(user.id, b1.booking.id);
    expect(cancelled.booking.status).toBe('cancelled');
    expect(cancelled.seatsAvailable).toBe(17);

    // Advance clock past event start
    setNow('2027-01-10T10:00:01.000Z');
    try {
      service.cancelBooking(user.id, b2.booking.id);
      expect.fail('Expected 400 EVENT_ALREADY_STARTED');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(400);
      expect((err as AppError).code).toBe('EVENT_ALREADY_STARTED');
    }
    expect(eventRepo.findById(event.id)?.seatsAvailable).toBe(17);
  });
});
