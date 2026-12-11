import type {
  CreateEventPayload,
  DeleteEventResult,
  EventRecord,
  EventSearchParams,
  UpdateEventPayload
} from '../types/api';
import { apiRequest } from './client';

export const eventsApi = {
  async list(token: string, includePast = false): Promise<EventRecord[]> {
    const query = includePast ? '?includePast=true' : '';
    const data = await apiRequest<{ events: EventRecord[] }>(`/events${query}`, {
      method: 'GET',
      token
    });
    return data.events;
  },

  async search(token: string, params: EventSearchParams): Promise<EventRecord[]> {
    const qs = new URLSearchParams();

    const appendText = (key: string, val?: string) => {
      if (val !== undefined && val.trim().length > 0) {
        qs.set(key, val.trim());
      }
    };
    const appendNumeric = (key: string, val?: string | number) => {
      if (val !== undefined && String(val).trim().length > 0) {
        qs.set(key, String(val).trim());
      }
    };

    appendText('name', params.name);
    appendText('venue', params.venue);
    appendText('category', params.category);
    appendText('startDate', params.startDate);
    appendText('endDate', params.endDate);
    appendNumeric('minPrice', params.minPrice);
    appendNumeric('maxPrice', params.maxPrice);

    if (params.includePast) {
      qs.set('includePast', 'true');
    }

    const queryStr = qs.toString();
    const path = queryStr.length > 0 ? `/events/search?${queryStr}` : '/events/search';
    const data = await apiRequest<{ events: EventRecord[] }>(path, {
      method: 'GET',
      token
    });
    return data.events;
  },

  async create(token: string, payload: CreateEventPayload): Promise<EventRecord> {
    const data = await apiRequest<{ event: EventRecord }>('/events', {
      method: 'POST',
      token,
      body: payload
    });
    return data.event;
  },

  async update(token: string, id: number, payload: UpdateEventPayload): Promise<EventRecord> {
    const data = await apiRequest<{ event: EventRecord }>(`/events/${id}`, {
      method: 'PUT',
      token,
      body: payload
    });
    return data.event;
  },

  async remove(token: string, id: number): Promise<DeleteEventResult> {
    return apiRequest<DeleteEventResult>(`/events/${id}`, {
      method: 'DELETE',
      token
    });
  },

  async addSeats(token: string, id: number, seats: number): Promise<EventRecord> {
    const data = await apiRequest<{ event: EventRecord }>(`/events/${id}/add-seats`, {
      method: 'POST',
      token,
      body: { seats }
    });
    return data.event;
  }
};
