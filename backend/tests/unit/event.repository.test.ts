import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors/AppError';
import { EventRepository } from '../../src/repositories/event.repository';
import { createTestDb } from '../helpers/testDb';

describe('EventRepository', () => {
  const cleanups: Array<() => void> = [];

  function setupRepo() {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    return { repo: new EventRepository(testDb.db), db: testDb.db };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('creates an event with normalized uppercase eventCode, trimmed fields, and ISO timestamps', () => {
    const { repo } = setupRepo();

    const created = repo.create({
      eventCode: '  evt-conc-01  ',
      name: '  Arijit Live  ',
      venue: '  DY Patil Stadium  ',
      category: '  concert  ',
      dateTime: '2027-01-15T14:00:00.000Z',
      ticketPrice: 1499.5,
      seatsAvailable: 250
    });

    expect(created.id).toBeGreaterThan(0);
    expect(created.eventCode).toBe('EVT-CONC-01');
    expect(created.name).toBe('Arijit Live');
    expect(created.venue).toBe('DY Patil Stadium');
    expect(created.category).toBe('concert');
    expect(created.dateTime).toBe('2027-01-15T14:00:00.000Z');
    expect(created.ticketPrice).toBe(1499.5);
    expect(created.seatsAvailable).toBe(250);
    expect(Number.isNaN(Date.parse(created.createdAt))).toBe(false);
    expect(Number.isNaN(Date.parse(created.updatedAt))).toBe(false);
    expect(repo.findById(created.id)).toEqual(created);
  });

  it('rejects duplicate eventCode case-insensitively with 409 DUPLICATE_EVENT_CODE', () => {
    const { repo } = setupRepo();

    repo.create({
      eventCode: 'EVT-DUP-01',
      name: 'First Event',
      venue: 'Hall A',
      category: 'conference',
      dateTime: '2027-02-01T10:00:00.000Z',
      ticketPrice: 500,
      seatsAvailable: 100
    });

    try {
      repo.create({
        eventCode: 'evt-dup-01',
        name: 'Second Event',
        venue: 'Hall B',
        category: 'conference',
        dateTime: '2027-02-02T10:00:00.000Z',
        ticketPrice: 600,
        seatsAvailable: 50
      });
      expect.fail('Expected duplicate eventCode to throw AppError');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(409);
      expect((err as AppError).code).toBe('DUPLICATE_EVENT_CODE');
    }
  });

  it('lists upcoming events by default sorted by date_time ASC, id ASC and includes past when requested', () => {
    const { repo } = setupRepo();

    const past = repo.create({
      eventCode: 'EVT-PAST',
      name: 'Old Show',
      venue: 'Old Hall',
      category: 'theatre',
      dateTime: '2026-01-01T10:00:00.000Z',
      ticketPrice: 300,
      seatsAvailable: 10
    });
    const later = repo.create({
      eventCode: 'EVT-LATER',
      name: 'Later Show',
      venue: 'Arena B',
      category: 'concert',
      dateTime: '2027-05-01T18:00:00.000Z',
      ticketPrice: 800,
      seatsAvailable: 100
    });
    const sameTimeA = repo.create({
      eventCode: 'EVT-SOON-A',
      name: 'Soon Show A',
      venue: 'Arena A',
      category: 'sports',
      dateTime: '2027-03-01T18:00:00.000Z',
      ticketPrice: 400,
      seatsAvailable: 50
    });
    const sameTimeB = repo.create({
      eventCode: 'EVT-SOON-B',
      name: 'Soon Show B',
      venue: 'Arena C',
      category: 'sports',
      dateTime: '2027-03-01T18:00:00.000Z',
      ticketPrice: 450,
      seatsAvailable: 50
    });

    const nowIso = '2026-12-11T18:00:00.000Z';
    const upcoming = repo.list({ includePast: false, nowIso });
    expect(upcoming.map((e) => e.id)).toEqual([sameTimeA.id, sameTimeB.id, later.id]);

    const all = repo.list({ includePast: true, nowIso });
    expect(all.map((e) => e.id)).toEqual([past.id, sameTimeA.id, sameTimeB.id, later.id]);
  });

  it('searches by name, venue, category, date range, price range and escapes LIKE wildcards', () => {
    const { repo } = setupRepo();

    const e1 = repo.create({
      eventCode: 'EVT-001',
      name: '100% Indie Rock Night',
      venue: 'Stage_1 Mumbai',
      category: 'concert',
      dateTime: '2027-04-10T18:00:00.000Z',
      ticketPrice: 999,
      seatsAvailable: 80
    });
    const e2 = repo.create({
      eventCode: 'EVT-002',
      name: 'TypeScript Summit',
      venue: 'StageX Mumbai',
      category: 'conference',
      dateTime: '2027-04-20T09:00:00.000Z',
      ticketPrice: 2500,
      seatsAvailable: 200
    });
    const e3 = repo.create({
      eventCode: 'EVT-003',
      name: 'Past Rock Night',
      venue: 'Stage_1 Mumbai',
      category: 'concert',
      dateTime: '2026-01-10T18:00:00.000Z',
      ticketPrice: 500,
      seatsAvailable: 20
    });

    const nowIso = '2026-12-11T18:00:00.000Z';

    // Literal % in name must match ONLY e1, not e2
    expect(repo.search({ name: '100%' }, nowIso).map((e) => e.id)).toEqual([e1.id]);

    // Literal _ in venue must match Stage_1 ONLY, not StageX
    expect(repo.search({ venue: 'stage_1' }, nowIso).map((e) => e.id)).toEqual([e1.id]);

    // Case-insensitive exact category + price range + date range
    expect(
      repo
        .search(
          {
            category: 'CONFERENCE',
            minPrice: 1000,
            maxPrice: 3000,
            startDate: '2027-04-15T00:00:00.000Z',
            endDate: '2027-04-30T23:59:59.999Z'
          },
          nowIso
        )
        .map((e) => e.id)
    ).toEqual([e2.id]);

    // includePast=true returns past matching events in deterministic order
    expect(
      repo.search({ name: 'rock', includePast: true }, nowIso).map((e) => e.id)
    ).toEqual([e3.id, e1.id]);
  });

  it('updates an event, allows keeping its own eventCode, rejects colliding codes, and returns null when missing', () => {
    const { repo } = setupRepo();

    const first = repo.create({
      eventCode: 'EVT-ONE',
      name: 'First',
      venue: 'Venue 1',
      category: 'concert',
      dateTime: '2027-06-01T18:00:00.000Z',
      ticketPrice: 500,
      seatsAvailable: 100
    });
    repo.create({
      eventCode: 'EVT-TWO',
      name: 'Second',
      venue: 'Venue 2',
      category: 'sports',
      dateTime: '2027-06-02T18:00:00.000Z',
      ticketPrice: 700,
      seatsAvailable: 100
    });

    const updated = repo.update(first.id, {
      eventCode: 'evt-one',
      name: 'First Updated',
      ticketPrice: 650
    });
    expect(updated?.eventCode).toBe('EVT-ONE');
    expect(updated?.name).toBe('First Updated');
    expect(updated?.ticketPrice).toBe(650);
    expect(updated?.venue).toBe('Venue 1');

    try {
      repo.update(first.id, { eventCode: 'evt-two' });
      expect.fail('Expected duplicate eventCode on update to throw 409');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(409);
      expect((err as AppError).code).toBe('DUPLICATE_EVENT_CODE');
    }

    expect(repo.update(999999, { name: 'Ghost' })).toBeNull();
  });

  it('deletes an existing event and returns false for missing id', () => {
    const { repo } = setupRepo();

    const created = repo.create({
      eventCode: 'EVT-DEL',
      name: 'To Delete',
      venue: 'Hall Z',
      category: 'theatre',
      dateTime: '2027-07-01T18:00:00.000Z',
      ticketPrice: 200,
      seatsAvailable: 40
    });

    expect(repo.delete(created.id)).toBe(true);
    expect(repo.findById(created.id)).toBeNull();
    expect(repo.delete(created.id)).toBe(false);
  });

  it('atomically increments seatsAvailable via addSeats and returns null when event is missing', () => {
    const { repo } = setupRepo();

    const created = repo.create({
      eventCode: 'EVT-SEATS',
      name: 'Seat Test',
      venue: 'Arena',
      category: 'sports',
      dateTime: '2027-08-01T18:00:00.000Z',
      ticketPrice: 350,
      seatsAvailable: 15
    });

    const afterAdd = repo.addSeats(created.id, 50);
    expect(afterAdd?.seatsAvailable).toBe(65);
    expect(repo.findById(created.id)?.seatsAvailable).toBe(65);
    expect(repo.addSeats(999999, 10)).toBeNull();
  });
});
