import { Edit3, Loader2, Plus, PlusCircle, Shield, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { eventsApi } from '../api/events.api';
import { AddSeatsModal } from '../components/AddSeatsModal';
import { EventFormModal } from '../components/EventFormModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ApiError,
  type CreateEventPayload,
  type EventRecord,
  type UpdateEventPayload
} from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/format';

export function AdminDashboardPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);
  const [seatsEvent, setSeatsEvent] = useState<EventRecord | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadAllEvents = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await eventsApi.list(token, true);
      setEvents(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAllEvents();
  }, [loadAllEvents]);

  async function handleCreate(payload: CreateEventPayload | UpdateEventPayload) {
    if (!token) return;
    const created = await eventsApi.create(token, payload as CreateEventPayload);
    setEvents((prev) =>
      [...prev, created].sort((a, b) => a.dateTime.localeCompare(b.dateTime) || a.id - b.id)
    );
    showToast(`Created event "${created.name}" (${created.eventCode}).`, 'success');
  }

  async function handleUpdate(payload: CreateEventPayload | UpdateEventPayload) {
    if (!token || !editingEvent) return;
    const updated = await eventsApi.update(token, editingEvent.id, payload as UpdateEventPayload);
    setEvents((prev) => prev.map((ev) => (ev.id === updated.id ? updated : ev)));
    showToast(`Updated event "${updated.name}".`, 'success');
  }

  async function handleAddSeats(eventId: number, seats: number) {
    if (!token) return;
    const updated = await eventsApi.addSeats(token, eventId, seats);
    setEvents((prev) => prev.map((ev) => (ev.id === updated.id ? updated : ev)));
    showToast(`Added ${seats} seats to "${updated.name}".`, 'success');
  }

  async function handleDelete(eventId: number) {
    if (!token) return;
    try {
      await eventsApi.remove(token, eventId);
      setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
      setDeletingId(null);
      showToast('Event deleted.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to delete event.', 'error');
    }
  }

  const metrics = useMemo(() => {
    const upcoming = events.filter((e) => !isEventStarted(e.dateTime)).length;
    const totalSeats = events.reduce((sum, e) => sum + e.seatsAvailable, 0);
    const soldOut = events.filter((e) => !isEventStarted(e.dateTime) && e.seatsAvailable === 0).length;
    return { total: events.length, upcoming, totalSeats, soldOut };
  }, [events]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Shield className="h-3.5 w-3.5" />
            Admin Management
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
            Admin Console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create new listings, update event details, replenish seats, or remove events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create Event
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Events
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900">{metrics.total}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Upcoming</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
            {metrics.upcoming}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Seats Open
          </p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-700">
            {metrics.totalSeats}
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Sold Out</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-rose-600">{metrics.soldOut}</p>
        </div>
      </div>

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
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <p className="text-base font-bold text-slate-900">No events yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;Create Event&rdquo; to publish your first event listing.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
              <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Event</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Date & Time</th>
                  <th className="px-4 py-3.5">Price</th>
                  <th className="px-4 py-3.5">Seats</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {events.map((ev) => {
                  const past = isEventStarted(ev.dateTime);
                  return (
                    <tr key={ev.id} className="hover:bg-stone-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                            {ev.eventCode}
                          </span>
                          {past && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                              Past
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-bold text-slate-900">{ev.name}</p>
                        <p className="text-xs text-slate-500">{ev.venue}</p>
                      </td>
                      <td className="px-4 py-4 capitalize text-slate-700">{ev.category}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
                        {formatDateTime(ev.dateTime)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-mono font-semibold text-slate-900">
                        {formatCurrency(ev.ticketPrice)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                            ev.seatsAvailable === 0
                              ? 'bg-rose-50 text-rose-700'
                              : ev.seatsAvailable <= 10
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {ev.seatsAvailable}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSeatsEvent(ev)}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                          >
                            <PlusCircle className="h-3.5 w-3.5" />+ Seats
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEvent(ev)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-stone-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          {deletingId === ev.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(ev.id)}
                                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingId(null)}
                                className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-stone-50"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeletingId(ev.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {createOpen && (
        <EventFormModal onClose={() => setCreateOpen(false)} onSubmit={handleCreate} />
      )}

      {editingEvent && (
        <EventFormModal
          initialEvent={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSubmit={handleUpdate}
        />
      )}

      {seatsEvent && (
        <AddSeatsModal
          event={seatsEvent}
          onClose={() => setSeatsEvent(null)}
          onSubmit={handleAddSeats}
        />
      )}
    </div>
  );
}
