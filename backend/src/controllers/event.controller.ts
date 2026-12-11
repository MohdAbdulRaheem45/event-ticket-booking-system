import type { NextFunction, Request, Response } from 'express';
import type { EventService } from '../services/event.service';
import { parsePositiveIntId } from '../utils/common.validators';
import { parseIncludePast, validateSearchQuery } from '../utils/event.validators';

export class EventController {
  private readonly eventService: EventService;

  constructor(eventService: EventService) {
    this.eventService = eventService;
  }

  public create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const event = this.eventService.createEvent(req.body);
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  };

  public list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const includePast = parseIncludePast(req.query.includePast);
      const events = this.eventService.listEvents({ includePast });
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  };

  public search = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const filters = validateSearchQuery(req.query as Record<string, unknown>);
      const events = this.eventService.searchEvents(filters);
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  };

  public update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = parsePositiveIntId(req.params.id);
      const event = this.eventService.updateEvent(id, req.body);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  public remove = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = parsePositiveIntId(req.params.id);
      const result = this.eventService.deleteEvent(id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public addSeats = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = parsePositiveIntId(req.params.id);
      const seats = req.body?.seats;
      const event = this.eventService.addSeats(id, seats);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };
}
