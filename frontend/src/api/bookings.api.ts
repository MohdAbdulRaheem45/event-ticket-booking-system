import type { BookingActionResult, BookingWithEvent } from '../types/api';
import { apiRequest } from './client';

export const bookingsApi = {
  async book(token: string, eventId: number, tickets: number): Promise<BookingActionResult> {
    return apiRequest<BookingActionResult>(`/events/${eventId}/book`, {
      method: 'POST',
      token,
      body: { tickets }
    });
  },

  async listMine(token: string): Promise<BookingWithEvent[]> {
    const data = await apiRequest<{ bookings: BookingWithEvent[] }>('/bookings/me', {
      method: 'GET',
      token
    });
    return data.bookings;
  },

  async cancel(token: string, bookingId: number): Promise<BookingActionResult> {
    return apiRequest<BookingActionResult>(`/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token
    });
  }
};
