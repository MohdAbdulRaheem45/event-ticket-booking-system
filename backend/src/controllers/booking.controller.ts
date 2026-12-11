import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import type { BookingService } from '../services/booking.service';
import { parsePositiveIntId } from '../utils/common.validators';

export class BookingController {
  private readonly bookingService: BookingService;

  constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  public book = (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const eventId = parsePositiveIntId(req.params.id);
      const tickets = req.body?.tickets;
      const result = this.bookingService.bookTickets(req.user.sub, eventId, tickets);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  public listMyBookings = (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const bookings = this.bookingService.listUserBookings(req.user.sub);
      res.status(200).json({ bookings });
    } catch (err) {
      next(err);
    }
  };

  public cancel = (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const bookingId = parsePositiveIntId(req.params.id);
      const result = this.bookingService.cancelBooking(req.user.sub, bookingId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
