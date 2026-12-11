import type Database from 'better-sqlite3';
import { AppError } from '../errors/AppError';
import type {
  CreateEventInput,
  EventRecord,
  EventSearchFilters,
  UpdateEventInput
} from '../types/models';

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
  created_at: string;
  updated_at: string;
}

function isUniqueConstraintError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const code = (err as { code?: string }).code;
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT';
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function mapRowToEvent(row: EventRow): EventRecord {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.date_time,
    ticketPrice: row.ticket_price,
    seatsAvailable: row.seats_available,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class EventRepository {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  public create(input: CreateEventInput): EventRecord {
    const eventCode = input.eventCode.trim().toUpperCase();
    const name = input.name.trim();
    const venue = input.venue.trim();
    const category = input.category.trim();
    const now = new Date().toISOString();

    try {
      const result = this.db
        .prepare(
          `INSERT INTO events (
             event_code, name, venue, category, date_time,
             ticket_price, seats_available, created_at, updated_at
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          eventCode,
          name,
          venue,
          category,
          input.dateTime,
          input.ticketPrice,
          input.seatsAvailable,
          now,
          now
        );

      return {
        id: Number(result.lastInsertRowid),
        eventCode,
        name,
        venue,
        category,
        dateTime: input.dateTime,
        ticketPrice: input.ticketPrice,
        seatsAvailable: input.seatsAvailable,
        createdAt: now,
        updatedAt: now
      };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError(
          'An event with this event code already exists',
          409,
          'DUPLICATE_EVENT_CODE'
        );
      }
      throw err;
    }
  }

  public findById(id: number): EventRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, event_code, name, venue, category, date_time,
                ticket_price, seats_available, created_at, updated_at
         FROM events
         WHERE id = ?`
      )
      .get(id) as EventRow | undefined;

    return row ? mapRowToEvent(row) : null;
  }

  public list(options: { includePast?: boolean; nowIso?: string } = {}): EventRecord[] {
    const includePast = options.includePast === true;
    const nowIso = options.nowIso ?? new Date().toISOString();

    const rows = includePast
      ? (this.db
          .prepare(
            `SELECT id, event_code, name, venue, category, date_time,
                    ticket_price, seats_available, created_at, updated_at
             FROM events
             ORDER BY date_time ASC, id ASC`
          )
          .all() as EventRow[])
      : (this.db
          .prepare(
            `SELECT id, event_code, name, venue, category, date_time,
                    ticket_price, seats_available, created_at, updated_at
             FROM events
             WHERE date_time > ?
             ORDER BY date_time ASC, id ASC`
          )
          .all(nowIso) as EventRow[]);

    return rows.map(mapRowToEvent);
  }

  public search(filters: EventSearchFilters, nowIso: string = new Date().toISOString()): EventRecord[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!filters.includePast) {
      conditions.push('date_time > ?');
      params.push(nowIso);
    }

    if (filters.name !== undefined && filters.name.trim().length > 0) {
      conditions.push("LOWER(name) LIKE LOWER(?) ESCAPE '\\'");
      params.push(`%${escapeLikePattern(filters.name.trim())}%`);
    }

    if (filters.venue !== undefined && filters.venue.trim().length > 0) {
      conditions.push("LOWER(venue) LIKE LOWER(?) ESCAPE '\\'");
      params.push(`%${escapeLikePattern(filters.venue.trim())}%`);
    }

    if (filters.category !== undefined && filters.category.trim().length > 0) {
      conditions.push('category = ? COLLATE NOCASE');
      params.push(filters.category.trim());
    }

    if (filters.startDate !== undefined) {
      conditions.push('date_time >= ?');
      params.push(filters.startDate);
    }

    if (filters.endDate !== undefined) {
      conditions.push('date_time <= ?');
      params.push(filters.endDate);
    }

    if (filters.minPrice !== undefined) {
      conditions.push('ticket_price >= ?');
      params.push(filters.minPrice);
    }

    if (filters.maxPrice !== undefined) {
      conditions.push('ticket_price <= ?');
      params.push(filters.maxPrice);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT id, event_code, name, venue, category, date_time,
             ticket_price, seats_available, created_at, updated_at
      FROM events
      ${whereClause}
      ORDER BY date_time ASC, id ASC
    `;

    const rows = this.db.prepare(sql).all(...params) as EventRow[];
    return rows.map(mapRowToEvent);
  }

  public update(id: number, input: UpdateEventInput): EventRecord | null {
    const existing = this.findById(id);
    if (!existing) {
      return null;
    }

    const nextEventCode =
      input.eventCode !== undefined ? input.eventCode.trim().toUpperCase() : existing.eventCode;
    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    const nextVenue = input.venue !== undefined ? input.venue.trim() : existing.venue;
    const nextCategory = input.category !== undefined ? input.category.trim() : existing.category;
    const nextDateTime = input.dateTime !== undefined ? input.dateTime : existing.dateTime;
    const nextTicketPrice =
      input.ticketPrice !== undefined ? input.ticketPrice : existing.ticketPrice;
    const nextSeatsAvailable =
      input.seatsAvailable !== undefined ? input.seatsAvailable : existing.seatsAvailable;
    const updatedAt = new Date().toISOString();

    try {
      this.db
        .prepare(
          `UPDATE events
           SET event_code = ?, name = ?, venue = ?, category = ?,
               date_time = ?, ticket_price = ?, seats_available = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          nextEventCode,
          nextName,
          nextVenue,
          nextCategory,
          nextDateTime,
          nextTicketPrice,
          nextSeatsAvailable,
          updatedAt,
          id
        );

      return {
        id: existing.id,
        eventCode: nextEventCode,
        name: nextName,
        venue: nextVenue,
        category: nextCategory,
        dateTime: nextDateTime,
        ticketPrice: nextTicketPrice,
        seatsAvailable: nextSeatsAvailable,
        createdAt: existing.createdAt,
        updatedAt
      };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError(
          'An event with this event code already exists',
          409,
          'DUPLICATE_EVENT_CODE'
        );
      }
      throw err;
    }
  }

  public delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM events WHERE id = ?').run(id);
    return result.changes > 0;
  }

  public addSeats(id: number, seats: number): EventRecord | null {
    const updatedAt = new Date().toISOString();
    const result = this.db
      .prepare(
        `UPDATE events
         SET seats_available = seats_available + ?, updated_at = ?
         WHERE id = ?`
      )
      .run(seats, updatedAt, id);

    if (result.changes === 0) {
      return null;
    }
    return this.findById(id);
  }
}
