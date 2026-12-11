import { AppError } from '../errors/AppError';
import type { EventRepository } from '../repositories/event.repository';
import type {
  CreateEventInput,
  EventRecord,
  EventSearchFilters,
  UpdateEventInput
} from '../types/models';
import {
  validateAddSeatsInput,
  validateCreateEventInput,
  validateSearchQuery,
  validateUpdateEventInput
} from '../utils/event.validators';

export class EventService {
  private readonly eventRepo: EventRepository;
  private readonly nowProvider: () => Date;

  constructor(eventRepo: EventRepository, nowProvider: () => Date = () => new Date()) {
    this.eventRepo = eventRepo;
    this.nowProvider = nowProvider;
  }

  public createEvent(input: CreateEventInput): EventRecord {
    const validated = validateCreateEventInput(input);
    return this.eventRepo.create(validated);
  }

  public listEvents(options: { includePast?: boolean } = {}): EventRecord[] {
    return this.eventRepo.list({
      includePast: options.includePast === true,
      nowIso: this.nowProvider().toISOString()
    });
  }

  public searchEvents(filters: EventSearchFilters): EventRecord[] {
    const validated = validateSearchQuery(filters);
    return this.eventRepo.search(validated, this.nowProvider().toISOString());
  }

  public updateEvent(id: number, input: UpdateEventInput): EventRecord {
    const validated = validateUpdateEventInput(input);
    const updated = this.eventRepo.update(id, validated);
    if (!updated) {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }
    return updated;
  }

  public deleteEvent(id: number): { message: string; id: number } {
    const deleted = this.eventRepo.delete(id);
    if (!deleted) {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }
    return {
      message: 'Event deleted successfully',
      id
    };
  }

  public addSeats(id: number, seats: number): EventRecord {
    const validatedSeats = validateAddSeatsInput(seats);
    const updated = this.eventRepo.addSeats(id, validatedSeats);
    if (!updated) {
      throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
    }
    return updated;
  }
}
