import { CalendarDays, Loader2, Sparkles, Ticket } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { bookingsApi } from '../api/bookings.api';
import { eventsApi } from '../api/events.api';
import { BookingModal } from '../components/BookingModal';
import { EventCard } from '../components/EventCard';
import { SearchFilterBar } from '../components/SearchFilterBar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, type EventRecord, type EventSearchParams } from '../types/api';

export function EventsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EventRecord | null>(null);

  const loadUpcoming = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await eventsApi.list(token, false);
      setEvents(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUpcoming();
  }, [loadUpcoming]);

  async function handleSearch(params: EventSearchParams) {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const hasSearchCriteria = Boolean(
        params.name?.trim() ||
          params.venue?.trim() ||
          params.category?.trim() ||
          params.startDate?.trim() ||
          params.endDate?.trim() ||
          String(params.minPrice ?? '').trim() ||
          String(params.maxPrice ?? '').trim()
      );

      const results = hasSearchCriteria
        ? await eventsApi.search(token, params)
        : await eventsApi.list(token, Boolean(params.includePast));
      setEvents(results);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Search failed. Please check filters.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBookConfirm(eventId: number, tickets: number) {
    if (!token) return;
    const result = await bookingsApi.book(token, eventId, tickets);
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId ? { ...ev, seatsAvailable: result.seatsAvailable } : ev
      )
    );
    showToast(
      `Booked ${tickets} ticket${tickets > 1 ? 's' : ''} for ${result.booking.event.name}!`,
      'success'
    );
  }

  const stats = useMemo(() => {
    const totalSeats = events.reduce((acc, ev) => acc + ev.seatsAvailable, 0);
    const categories = new Set(events.map((ev) => ev.category.toLowerCase())).size;
    return { count: events.length, totalSeats, categories };
  }, [events]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-8 text-white shadow-sm sm:px-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-indigo-500/25 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" />
              Live Event Discovery
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Find your next unforgettable live experience.
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              Browse verified seats across concerts, conferences, sports, and theatre with instant
              confirmation.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Events
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{stats.count}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Open Seats
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{stats.totalSeats}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Categories
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold">{stats.categories}</p>
            </div>
          </div>
        </div>
      </section>

      <SearchFilterBar onSearch={handleSearch} onClear={loadUpcoming} isLoading={loading} />

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm font-medium text-slate-500">
          <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-600" />
          Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-slate-400">
            <CalendarDays className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">No events match your filters</h3>
          <p className="mt-1 text-sm text-slate-500">
            Try widening your price or date range, or clear filters to browse all upcoming events.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onBookClick={setSelectedEvent} />
          ))}
        </div>
      )}

      {selectedEvent && (
        <BookingModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onConfirm={handleBookConfirm}
        />
      )}

      {!loading && events.length > 0 && (
        <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-slate-400">
          <Ticket className="h-3.5 w-3.5" />
          Showing {events.length} event{events.length === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}
