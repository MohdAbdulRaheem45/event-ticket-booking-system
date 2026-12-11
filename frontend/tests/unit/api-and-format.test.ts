import { afterEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../../src/api/auth.api';
import { bookingsApi } from '../../src/api/bookings.api';
import { apiRequest } from '../../src/api/client';
import { eventsApi } from '../../src/api/events.api';
import { ApiError } from '../../src/types/api';
import {
  formatCurrency,
  formatDateTime,
  formatRelativeTime,
  fromDateTimeLocalValue,
  isEventStarted,
  toDateTimeLocalValue
} from '../../src/utils/format';

function mockFetchJson(status: number, payload: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('API client and all 12 endpoint wrappers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('apiRequest sends JSON body and Bearer token, parses JSON, and throws ApiError on non-2xx', async () => {
    const okFetch = mockFetchJson(200, { status: 'ok' });
    const okData = await apiRequest<{ status: string }>('/health', {
      method: 'POST',
      body: { ping: true },
      token: 'jwt-123'
    });
    expect(okData).toEqual({ status: 'ok' });
    expect(okFetch).toHaveBeenCalledWith(
      'http://localhost:4000/api/health',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Authorization: 'Bearer jwt-123'
        }),
        body: JSON.stringify({ ping: true })
      })
    );

    mockFetchJson(409, { error: 'Duplicate code', code: 'DUPLICATE_EVENT_CODE' });
    await expect(apiRequest('/events')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'DUPLICATE_EVENT_CODE',
      message: 'Duplicate code'
    });
    await expect(apiRequest('/events')).rejects.toBeInstanceOf(ApiError);
  });

  it('authApi covers register (stripping blank adminInviteCode), login, and me', async () => {
    const sampleUser = {
      id: 1,
      name: 'Alice',
      email: 'alice@stagepass.dev',
      role: 'user',
      createdAt: '2026-12-12T00:00:00.000Z'
    };

    // Blank adminInviteCode MUST be omitted from JSON body
    const regFetch = mockFetchJson(201, { token: 't1', user: sampleUser });
    const regRes = await authApi.register({
      name: 'Alice',
      email: 'alice@stagepass.dev',
      password: 'Password123!',
      adminInviteCode: '   '
    });
    expect(regRes).toEqual({ token: 't1', user: sampleUser });
    const sentBody = JSON.parse((regFetch.mock.calls[0][1] as RequestInit).body as string);
    expect('adminInviteCode' in sentBody).toBe(false);

    // Non-empty adminInviteCode MUST be forwarded trimmed
    const adminRegFetch = mockFetchJson(201, { token: 't2', user: { ...sampleUser, role: 'admin' } });
    await authApi.register({
      name: 'Admin',
      email: 'admin@stagepass.dev',
      password: 'Password123!',
      adminInviteCode: ' SECRET-CODE '
    });
    const sentAdminBody = JSON.parse((adminRegFetch.mock.calls[0][1] as RequestInit).body as string);
    expect(sentAdminBody.adminInviteCode).toBe('SECRET-CODE');

    // Login
    const loginFetch = mockFetchJson(200, { token: 't3', user: sampleUser });
    const loginRes = await authApi.login({
      email: 'alice@stagepass.dev',
      password: 'Password123!'
    });
    expect(loginRes.token).toBe('t3');
    expect(loginFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/auth/login');

    // Me unwraps { user }
    const meFetch = mockFetchJson(200, { user: sampleUser });
    const meUser = await authApi.me('t3');
    expect(meUser).toEqual(sampleUser);
    expect(meFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/auth/me');
    expect((meFetch.mock.calls[0][1] as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer t3'
    });
  });

  it('eventsApi covers list, search, create, update, remove, and addSeats with consistent token-first args', async () => {
    const sampleEvent = {
      id: 10,
      eventCode: 'EVT-01',
      name: 'Jazz Night',
      venue: 'NCPA Mumbai',
      category: 'concert',
      dateTime: '2027-02-01T18:00:00.000Z',
      ticketPrice: 1200,
      seatsAvailable: 50,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z'
    };

    const listFetch = mockFetchJson(200, { events: [sampleEvent] });
    expect(await eventsApi.list('tok', true)).toEqual([sampleEvent]);
    expect(listFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/events?includePast=true');

    const searchFetch = mockFetchJson(200, { events: [sampleEvent] });
    expect(
      await eventsApi.search('tok', {
        name: 'Jazz',
        venue: 'Mumbai',
        category: '',
        minPrice: 500,
        maxPrice: 2000,
        startDate: '2027-02-01',
        includePast: true
      })
    ).toEqual([sampleEvent]);
    expect(searchFetch.mock.calls[0][0]).toBe(
      'http://localhost:4000/api/events/search?name=Jazz&venue=Mumbai&startDate=2027-02-01&minPrice=500&maxPrice=2000&includePast=true'
    );

    const createFetch = mockFetchJson(201, { event: sampleEvent });
    expect(
      await eventsApi.create('tok', {
        eventCode: 'EVT-01',
        name: 'Jazz Night',
        venue: 'NCPA Mumbai',
        category: 'concert',
        dateTime: '2027-02-01T18:00:00.000Z',
        ticketPrice: 1200,
        seatsAvailable: 50
      })
    ).toEqual(sampleEvent);
    expect((createFetch.mock.calls[0][1] as RequestInit).method).toBe('POST');

    const updateFetch = mockFetchJson(200, { event: { ...sampleEvent, ticketPrice: 1500 } });
    const updated = await eventsApi.update('tok', 10, { ticketPrice: 1500 });
    expect(updated.ticketPrice).toBe(1500);
    expect(updateFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/events/10');
    expect((updateFetch.mock.calls[0][1] as RequestInit).method).toBe('PUT');

    const addSeatsFetch = mockFetchJson(200, { event: { ...sampleEvent, seatsAvailable: 100 } });
    const added = await eventsApi.addSeats('tok', 10, 50);
    expect(added.seatsAvailable).toBe(100);
    expect(addSeatsFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/events/10/add-seats');
    expect((addSeatsFetch.mock.calls[0][1] as RequestInit).body).toBe(JSON.stringify({ seats: 50 }));

    const removeFetch = mockFetchJson(200, { message: 'Event deleted successfully', id: 10 });
    expect(await eventsApi.remove('tok', 10)).toEqual({
      message: 'Event deleted successfully',
      id: 10
    });
    expect(removeFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/events/10');
    expect((removeFetch.mock.calls[0][1] as RequestInit).method).toBe('DELETE');
  });

  it('bookingsApi covers book, listMine, and cancel', async () => {
    const sampleBooking = {
      id: 7,
      userId: 1,
      eventId: 10,
      tickets: 2,
      totalPrice: 2400,
      bookedAt: '2026-12-12T00:10:00.000Z',
      status: 'confirmed' as const,
      event: {
        id: 10,
        eventCode: 'EVT-01',
        name: 'Jazz Night',
        venue: 'NCPA Mumbai',
        category: 'concert',
        dateTime: '2027-02-01T18:00:00.000Z',
        ticketPrice: 1200
      }
    };

    const bookFetch = mockFetchJson(201, { booking: sampleBooking, seatsAvailable: 48 });
    expect(await bookingsApi.book('tok', 10, 2)).toEqual({
      booking: sampleBooking,
      seatsAvailable: 48
    });
    expect(bookFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/events/10/book');
    expect((bookFetch.mock.calls[0][1] as RequestInit).body).toBe(JSON.stringify({ tickets: 2 }));

    const listFetch = mockFetchJson(200, { bookings: [sampleBooking] });
    expect(await bookingsApi.listMine('tok')).toEqual([sampleBooking]);
    expect(listFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/bookings/me');

    const cancelFetch = mockFetchJson(200, {
      booking: { ...sampleBooking, status: 'cancelled' },
      seatsAvailable: 50
    });
    const cancelled = await bookingsApi.cancel('tok', 7);
    expect(cancelled.booking.status).toBe('cancelled');
    expect(cancelFetch.mock.calls[0][0]).toBe('http://localhost:4000/api/bookings/7/cancel');
    expect((cancelFetch.mock.calls[0][1] as RequestInit).method).toBe('POST');
  });
});

describe('Format utilities', () => {
  it('formats currency, dateTime, relative time, event-started status, and datetime-local round-trips cleanly', () => {
    expect(formatCurrency(1499)).toBe('₹1,499');
    expect(formatCurrency(1499.5)).toBe('₹1,499.50');
    expect(formatDateTime('2027-02-01T18:00:00.000Z').length).toBeGreaterThan(5);

    const now = new Date('2026-12-12T12:00:00.000Z');
    expect(isEventStarted('2026-12-12T12:00:00.000Z', now)).toBe(true);
    expect(isEventStarted('2026-12-11T12:00:00.000Z', now)).toBe(true);
    expect(isEventStarted('2026-12-15T12:00:00.000Z', now)).toBe(false);

    expect(formatRelativeTime('2026-12-15T12:00:00.000Z', now)).toBe('In 3 days');
    expect(formatRelativeTime('2026-12-11T12:00:00.000Z', now)).toBe('Started');

    const originalIso = '2027-03-15T14:30:00.000Z';
    const localInput = toDateTimeLocalValue(originalIso);
    expect(localInput).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const roundTripped = fromDateTimeLocalValue(localInput);
    expect(roundTripped).toBe(originalIso);
  });
});
