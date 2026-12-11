import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors/AppError';
import { EventRepository } from '../../src/repositories/event.repository';
import { EventService } from '../../src/services/event.service';
import {
  parseIncludePast,
  parsePositiveIntId,
  validateSearchQuery
} from '../../src/utils/event.validators';
import { createTestDb } from '../helpers/testDb';

describe('EventService and event validators', () => {
  const cleanups: Array<() => void> = [];

  function setupService(fixedNowIso = '2026-12-11T18:00:00.000Z') {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const repo = new EventRepository(testDb.db);
    const service = new EventService(repo, () => new Date(fixedNowIso));
    return { repo, service };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('rejects non-object/array create payloads, missing fields, impossible calendar dates, and invalid numbers', () => {
    const { service } = setupService();

    const validBase = {
      eventCode: 'EVT-100',
      name: 'Valid Show',
      venue: 'Main Arena',
      category: 'concert',
      dateTime: '2027-01-15T18:00:00.000Z',
      ticketPrice: 500,
      seatsAvailable: 100
    };

    const badPayloads: unknown[] = [
      null,
      [],
      'not-an-object',
      { ...validBase, eventCode: '   ' },
      { ...validBase, name: '' },
      { ...validBase, venue: '  ' },
      { ...validBase, category: '' },
      { ...validBase, dateTime: 'not-a-date' },
      { ...validBase, dateTime: '2026-02-31T10:00:00Z' },
      { ...validBase, dateTime: '2026-04-31T10:00:00Z' },
      { ...validBase, ticketPrice: -10 },
      { ...validBase, ticketPrice: '500' },
      { ...validBase, ticketPrice: Number.NaN },
      { ...validBase, seatsAvailable: -1 },
      { ...validBase, seatsAvailable: 10.5 },
      { ...validBase, seatsAvailable: '100' }
    ];

    for (const payload of badPayloads) {
      expect(() =>
        service.createEvent(payload as Parameters<EventService['createEvent']>[0])
      ).toThrowError(AppError);
      try {
        service.createEvent(payload as Parameters<EventService['createEvent']>[0]);
      } catch (err) {
        expect((err as AppError).statusCode).toBe(400);
        expect((err as AppError).code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('normalizes timezone-offset and timezone-less dateTimes to UTC ISO-8601, rounds ticketPrice, and uppercases eventCode', () => {
    const { service } = setupService();

    const withOffset = service.createEvent({
      eventCode: ' evt-ist-01 ',
      name: 'Mumbai Live',
      venue: 'NCPA',
      category: 'concert',
      dateTime: '2027-01-20T18:00:00+05:30',
      ticketPrice: 999.996,
      seatsAvailable: 50
    });

    expect(withOffset.eventCode).toBe('EVT-IST-01');
    expect(withOffset.dateTime).toBe('2027-01-20T12:30:00.000Z');
    expect(withOffset.ticketPrice).toBe(1000);

    // Timezone-less ISO string must be treated deterministically as UTC, never host-local
    const tzLess = service.createEvent({
      eventCode: 'EVT-UTC-02',
      name: 'UTC Conference',
      venue: 'Convention Hall',
      category: 'conference',
      dateTime: '2027-01-20T18:00:00',
      ticketPrice: 499.124,
      seatsAvailable: 0
    });

    expect(tzLess.dateTime).toBe('2027-01-20T18:00:00.000Z');
    expect(tzLess.ticketPrice).toBe(499.12);
    expect(tzLess.seatsAvailable).toBe(0);
  });

  it('propagates 409 DUPLICATE_EVENT_CODE on createEvent collision', () => {
    const { service } = setupService();

    service.createEvent({
      eventCode: 'EVT-UNIQ',
      name: 'Event A',
      venue: 'Hall A',
      category: 'sports',
      dateTime: '2027-03-01T10:00:00Z',
      ticketPrice: 300,
      seatsAvailable: 20
    });

    try {
      service.createEvent({
        eventCode: 'evt-uniq',
        name: 'Event B',
        venue: 'Hall B',
        category: 'sports',
        dateTime: '2027-03-02T10:00:00Z',
        ticketPrice: 300,
        seatsAvailable: 20
      });
      expect.fail('Expected 409 DUPLICATE_EVENT_CODE');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(409);
      expect((err as AppError).code).toBe('DUPLICATE_EVENT_CODE');
    }
  });

  it('lists upcoming events deterministically using injected clock and supports includePast', () => {
    const { service } = setupService('2026-12-11T18:00:00.000Z');

    const past = service.createEvent({
      eventCode: 'EVT-OLD',
      name: 'Past Show',
      venue: 'Hall 1',
      category: 'theatre',
      dateTime: '2026-12-11T17:59:59.000Z',
      ticketPrice: 200,
      seatsAvailable: 10
    });
    const exactNow = service.createEvent({
      eventCode: 'EVT-NOW',
      name: 'Started Exactly Now',
      venue: 'Hall 2',
      category: 'theatre',
      dateTime: '2026-12-11T18:00:00.000Z',
      ticketPrice: 250,
      seatsAvailable: 10
    });
    const future = service.createEvent({
      eventCode: 'EVT-FUTURE',
      name: 'Future Show',
      venue: 'Hall 3',
      category: 'concert',
      dateTime: '2026-12-11T18:00:01.000Z',
      ticketPrice: 300,
      seatsAvailable: 10
    });

    expect(service.listEvents().map((e) => e.id)).toEqual([future.id]);
    expect(service.listEvents({ includePast: true }).map((e) => e.id)).toEqual([
      past.id,
      exactNow.id,
      future.id
    ]);
  });

  it('validates updateEvent payloads, throws 404 for unknown event, and propagates 409 on code collision', () => {
    const { service } = setupService();

    const first = service.createEvent({
      eventCode: 'EVT-UPD-1',
      name: 'First',
      venue: 'V1',
      category: 'concert',
      dateTime: '2027-05-01T18:00:00Z',
      ticketPrice: 500,
      seatsAvailable: 50
    });
    service.createEvent({
      eventCode: 'EVT-UPD-2',
      name: 'Second',
      venue: 'V2',
      category: 'concert',
      dateTime: '2027-05-02T18:00:00Z',
      ticketPrice: 600,
      seatsAvailable: 50
    });

    // Empty patch rejected
    expect(() => service.updateEvent(first.id, {})).toThrowError(AppError);

    // Unknown id returns 404
    try {
      service.updateEvent(999999, { name: 'Ghost' });
      expect.fail('Expected 404');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe('EVENT_NOT_FOUND');
    }

    // Valid partial update
    const updated = service.updateEvent(first.id, {
      name: 'First Renamed',
      ticketPrice: 750.5,
      dateTime: '2027-05-05T19:30:00+05:30'
    });
    expect(updated.name).toBe('First Renamed');
    expect(updated.ticketPrice).toBe(750.5);
    expect(updated.dateTime).toBe('2027-05-05T14:00:00.000Z');

    // Duplicate event code rejected with 409
    try {
      service.updateEvent(first.id, { eventCode: 'evt-upd-2' });
      expect.fail('Expected 409');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(409);
      expect((err as AppError).code).toBe('DUPLICATE_EVENT_CODE');
    }
  });

  it('deletes existing events and throws 404 EVENT_NOT_FOUND when missing', () => {
    const { service } = setupService();

    const created = service.createEvent({
      eventCode: 'EVT-RM',
      name: 'Removable',
      venue: 'Arena',
      category: 'sports',
      dateTime: '2027-06-01T12:00:00Z',
      ticketPrice: 400,
      seatsAvailable: 25
    });

    expect(service.deleteEvent(created.id)).toEqual({
      message: 'Event deleted successfully',
      id: created.id
    });

    try {
      service.deleteEvent(created.id);
      expect.fail('Expected 404');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe('EVENT_NOT_FOUND');
    }
  });

  it('validates addSeats strictly (whole integer >= 1) and increments seats cleanly', () => {
    const { service } = setupService();

    const created = service.createEvent({
      eventCode: 'EVT-ADD',
      name: 'Seats Show',
      venue: 'Hall',
      category: 'theatre',
      dateTime: '2027-06-15T18:00:00Z',
      ticketPrice: 300,
      seatsAvailable: 10
    });

    for (const invalidSeats of [0, -5, 2.5, '50', null, Number.NaN, undefined]) {
      try {
        service.addSeats(created.id, invalidSeats as unknown as number);
        expect.fail(`Expected ${String(invalidSeats)} to fail`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).statusCode).toBe(400);
        expect((err as AppError).code).toBe('VALIDATION_ERROR');
      }
    }

    const updated = service.addSeats(created.id, 40);
    expect(updated.seatsAvailable).toBe(50);

    try {
      service.addSeats(999999, 10);
      expect.fail('Expected 404');
    } catch (err) {
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe('EVENT_NOT_FOUND');
    }
  });

  it('normalizes date-only and timezone-offset search queries, rejects invalid ranges/arrays, and is idempotent', () => {
    const { service } = setupService('2026-12-11T18:00:00.000Z');

    const ev = service.createEvent({
      eventCode: 'EVT-SRCH',
      name: 'Indie Acoustic',
      venue: 'Royal Opera House',
      category: 'concert',
      dateTime: '2027-02-20T13:00:00.000Z', // 18:30 IST
      ticketPrice: 1200,
      seatsAvailable: 60
    });

    // Timezone offset startDate (18:00 IST = 12:30Z <= 13:00Z) must match
    const normalizedFromRaw = validateSearchQuery({
      name: 'indie',
      startDate: '2027-02-20T18:00:00+05:30',
      endDate: '2027-02-20',
      minPrice: '500',
      maxPrice: '1500',
      includePast: 'false'
    });
    expect(normalizedFromRaw.startDate).toBe('2027-02-20T12:30:00.000Z');
    expect(normalizedFromRaw.endDate).toBe('2027-02-20T23:59:59.999Z');
    expect(normalizedFromRaw.minPrice).toBe(500);
    expect(normalizedFromRaw.maxPrice).toBe(1500);
    expect(normalizedFromRaw.includePast).toBe(false);

    // Idempotent when re-passed into validateSearchQuery / service.searchEvents
    expect(validateSearchQuery(normalizedFromRaw)).toEqual(normalizedFromRaw);
    expect(service.searchEvents(normalizedFromRaw).map((e) => e.id)).toEqual([ev.id]);

    // Invalid ranges, impossible dates, array params, bad includePast rejected with 400
    const badQueries: Array<Record<string, unknown>> = [
      { startDate: '2026-02-31' },
      { endDate: 'not-a-date' },
      { startDate: '2027-05-10', endDate: '2027-05-01' },
      { minPrice: '-5' },
      { maxPrice: 'abc' },
      { minPrice: '2000', maxPrice: '1000' },
      { minPrice: ['10', '20'] },
      { includePast: 'maybe' }
    ];

    for (const bad of badQueries) {
      try {
        validateSearchQuery(bad);
        expect.fail(`Expected invalid query ${JSON.stringify(bad)} to throw`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).statusCode).toBe(400);
        expect((err as AppError).code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('parses positive integer IDs and includePast flags strictly', () => {
    expect(parsePositiveIntId('42')).toBe(42);
    expect(parsePositiveIntId(7)).toBe(7);

    for (const badId of ['abc', '0', '-1', '1.5', '', '12px']) {
      try {
        parsePositiveIntId(badId);
        expect.fail(`Expected ${badId} to fail`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).statusCode).toBe(400);
        expect((err as AppError).code).toBe('INVALID_ID');
      }
    }

    expect(parseIncludePast(undefined)).toBe(false);
    expect(parseIncludePast('')).toBe(false);
    expect(parseIncludePast('false')).toBe(false);
    expect(parseIncludePast(false)).toBe(false);
    expect(parseIncludePast('true')).toBe(true);
    expect(parseIncludePast(true)).toBe(true);
    expect(() => parseIncludePast('maybe')).toThrowError(AppError);
  });
});
