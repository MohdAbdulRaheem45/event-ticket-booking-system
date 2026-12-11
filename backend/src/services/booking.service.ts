import type { BookingRepository } from '../repositories/booking.repository';
import type { BookingActionResult, BookingWithEvent } from '../types/models';
import { validateBookTicketsInput } from '../utils/booking.validators';

export class BookingService {
  private readonly bookingRepo: BookingRepository;
  private readonly nowProvider: () => Date;

  constructor(bookingRepo: BookingRepository, nowProvider: () => Date = () => new Date()) {
    this.bookingRepo = bookingRepo;
    this.nowProvider = nowProvider;
  }

  public bookTickets(userId: number, eventId: number, tickets: unknown): BookingActionResult {
    const validatedTickets = validateBookTicketsInput(tickets);
    return this.bookingRepo.bookTicketsAtomic({
      userId,
      eventId,
      tickets: validatedTickets,
      nowIso: this.nowProvider().toISOString()
    });
  }

  public listUserBookings(userId: number): BookingWithEvent[] {
    return this.bookingRepo.findByUserId(userId);
  }

  public cancelBooking(userId: number, bookingId: number): BookingActionResult {
    return this.bookingRepo.cancelBookingAtomic({
      bookingId,
      userId,
      nowIso: this.nowProvider().toISOString()
    });
  }
}
