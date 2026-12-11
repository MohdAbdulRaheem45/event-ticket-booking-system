import type Database from 'better-sqlite3';
import { AppError } from '../errors/AppError';
import type { BookingActionResult, BookingStatus, BookingWithEvent } from '../types/models';

interface EventBookingRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
}

interface BookingJoinedRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  total_price: number;
  booked_at: string;
  status: BookingStatus;
  event_code: string;
  event_name: string;
  event_venue: string;
  event_category: string;
  event_date_time: string;
  event_ticket_price: number;
  event_seats_available: number;
}

function mapJoinedRow(row: BookingJoinedRow): BookingWithEvent {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    totalPrice: row.total_price,
    bookedAt: row.booked_at,
    status: row.status,
    event: {
      id: row.event_id,
      eventCode: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      dateTime: row.event_date_time,
      ticketPrice: row.event_ticket_price
    }
  };
}

export class BookingRepository {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  public bookTicketsAtomic(params: {
    userId: number;
    eventId: number;
    tickets: number;
    nowIso: string;
  }): BookingActionResult {
    const runTx = this.db.transaction((): BookingActionResult => {
      const event = this.db
        .prepare(
          `SELECT id, event_code, name, venue, category, date_time, ticket_price, seats_available
           FROM events
           WHERE id = ?`
        )
        .get(params.eventId) as EventBookingRow | undefined;

      if (!event) {
        throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
      }

      if (event.date_time <= params.nowIso) {
        throw new AppError(
          'Cannot book tickets for a past or already started event',
          400,
          'EVENT_ALREADY_STARTED'
        );
      }

      if (event.seats_available < params.tickets) {
        throw new AppError(
          `Only ${event.seats_available} seat(s) available for this event`,
          400,
          'INSUFFICIENT_SEATS'
        );
      }

      const updateResult = this.db
        .prepare(
          `UPDATE events
           SET seats_available = seats_available - ?, updated_at = ?
           WHERE id = ? AND seats_available >= ?`
        )
        .run(params.tickets, params.nowIso, params.eventId, params.tickets);

      if (updateResult.changes === 0) {
        throw new AppError('Not enough seats available for this event', 400, 'INSUFFICIENT_SEATS');
      }

      const totalPrice = Math.round(event.ticket_price * params.tickets * 100) / 100;
      const insertResult = this.db
        .prepare(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, booked_at, status)
           VALUES (?, ?, ?, ?, ?, 'confirmed')`
        )
        .run(params.userId, params.eventId, params.tickets, totalPrice, params.nowIso);

      const seatsAvailable = event.seats_available - params.tickets;

      return {
        booking: {
          id: Number(insertResult.lastInsertRowid),
          userId: params.userId,
          eventId: params.eventId,
          tickets: params.tickets,
          totalPrice,
          bookedAt: params.nowIso,
          status: 'confirmed',
          event: {
            id: event.id,
            eventCode: event.event_code,
            name: event.name,
            venue: event.venue,
            category: event.category,
            dateTime: event.date_time,
            ticketPrice: event.ticket_price
          }
        },
        seatsAvailable
      };
    });

    return runTx();
  }

  public findByUserId(userId: number): BookingWithEvent[] {
    const rows = this.db
      .prepare(
        `SELECT
           b.id, b.user_id, b.event_id, b.tickets, b.total_price, b.booked_at, b.status,
           e.event_code, e.name AS event_name, e.venue AS event_venue,
           e.category AS event_category, e.date_time AS event_date_time,
           e.ticket_price AS event_ticket_price, e.seats_available AS event_seats_available
         FROM bookings b
         INNER JOIN events e ON e.id = b.event_id
         WHERE b.user_id = ?
         ORDER BY b.booked_at DESC, b.id DESC`
      )
      .all(userId) as BookingJoinedRow[];

    return rows.map(mapJoinedRow);
  }

  public cancelBookingAtomic(params: {
    bookingId: number;
    userId: number;
    nowIso: string;
  }): BookingActionResult {
    const runTx = this.db.transaction((): BookingActionResult => {
      const row = this.db
        .prepare(
          `SELECT
             b.id, b.user_id, b.event_id, b.tickets, b.total_price, b.booked_at, b.status,
             e.event_code, e.name AS event_name, e.venue AS event_venue,
             e.category AS event_category, e.date_time AS event_date_time,
             e.ticket_price AS event_ticket_price, e.seats_available AS event_seats_available
           FROM bookings b
           INNER JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(params.bookingId) as BookingJoinedRow | undefined;

      if (!row) {
        throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
      }

      if (row.user_id !== params.userId) {
        throw new AppError('You can only cancel your own bookings', 403, 'FORBIDDEN');
      }

      if (row.status === 'cancelled') {
        throw new AppError('Booking has already been cancelled', 400, 'ALREADY_CANCELLED');
      }

      if (row.event_date_time <= params.nowIso) {
        throw new AppError(
          'Cannot cancel a booking after the event has started',
          400,
          'EVENT_ALREADY_STARTED'
        );
      }

      const cancelResult = this.db
        .prepare(
          `UPDATE bookings
           SET status = 'cancelled'
           WHERE id = ? AND status = 'confirmed'`
        )
        .run(params.bookingId);

      if (cancelResult.changes === 0) {
        throw new AppError('Booking has already been cancelled', 400, 'ALREADY_CANCELLED');
      }

      this.db
        .prepare(
          `UPDATE events
           SET seats_available = seats_available + ?, updated_at = ?
           WHERE id = ?`
        )
        .run(row.tickets, params.nowIso, row.event_id);

      const seatsAvailable = row.event_seats_available + row.tickets;

      return {
        booking: mapJoinedRow({ ...row, status: 'cancelled' }),
        seatsAvailable
      };
    });

    return runTx();
  }
}
