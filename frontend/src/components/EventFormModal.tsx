import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  ApiError,
  type CreateEventPayload,
  type EventRecord,
  type UpdateEventPayload
} from '../types/api';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../utils/format';

const CATEGORY_PRESETS = ['concert', 'conference', 'sports', 'theatre'];

interface EventFormModalProps {
  initialEvent?: EventRecord | null;
  onClose: () => void;
  onSubmit: (payload: CreateEventPayload | UpdateEventPayload) => Promise<void>;
}

export function EventFormModal({ initialEvent, onClose, onSubmit }: EventFormModalProps) {
  const isEditing = Boolean(initialEvent);

  const [eventCode, setEventCode] = useState(initialEvent?.eventCode ?? '');
  const [name, setName] = useState(initialEvent?.name ?? '');
  const [venue, setVenue] = useState(initialEvent?.venue ?? '');
  const [category, setCategory] = useState(initialEvent?.category ?? '');
  const [dateTimeLocal, setDateTimeLocal] = useState(
    initialEvent ? toDateTimeLocalValue(initialEvent.dateTime) : ''
  );
  const [ticketPrice, setTicketPrice] = useState(
    initialEvent !== undefined && initialEvent !== null ? String(initialEvent.ticketPrice) : '999'
  );
  const [seatsAvailable, setSeatsAvailable] = useState(
    initialEvent !== undefined && initialEvent !== null ? String(initialEvent.seatsAvailable) : '50'
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const dateTimeIso = fromDateTimeLocalValue(dateTimeLocal);
    if (!dateTimeIso) {
      setError('Please choose a valid event date and time.');
      return;
    }

    const parsedPrice = Number(ticketPrice);
    const parsedSeats = Number(seatsAvailable);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Ticket price must be a non-negative number.');
      return;
    }
    if (!Number.isInteger(parsedSeats) || parsedSeats < 0) {
      setError('Seats available must be a whole number of at least 0.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        eventCode: eventCode.trim().toUpperCase(),
        name: name.trim(),
        venue: venue.trim(),
        category: category.trim(),
        dateTime: dateTimeIso,
        ticketPrice: Math.round(parsedPrice * 100) / 100,
        seatsAvailable: parsedSeats
      });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save event.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-form-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-100 px-6 py-4">
          <h2 id="event-form-title" className="text-lg font-extrabold text-slate-900">
            {isEditing ? 'Edit Event' : 'Create New Event'}
          </h2>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-stone-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-code" className="block text-xs font-semibold text-slate-700">
                Event Code
              </label>
              <input
                id="ev-code"
                type="text"
                required
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value)}
                placeholder="EVT-CONC-09"
                className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm uppercase text-slate-900 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="ev-category" className="block text-xs font-semibold text-slate-700">
                Category
              </label>
              <input
                id="ev-category"
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="concert, conference..."
                className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {CATEGORY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCategory(preset)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize transition ${
                      category.toLowerCase() === preset
                        ? 'bg-indigo-600 text-white'
                        : 'bg-stone-100 text-slate-600 hover:bg-stone-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="ev-name" className="block text-xs font-semibold text-slate-700">
              Event Name
            </label>
            <input
              id="ev-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Live Acoustic Night"
              className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="ev-venue" className="block text-xs font-semibold text-slate-700">
              Venue
            </label>
            <input
              id="ev-venue"
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="NCPA Tata Theatre, Mumbai"
              className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="ev-datetime" className="block text-xs font-semibold text-slate-700">
              Date & Time
            </label>
            <input
              id="ev-datetime"
              type="datetime-local"
              required
              value={dateTimeLocal}
              onChange={(e) => setDateTimeLocal(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-price" className="block text-xs font-semibold text-slate-700">
                Ticket Price (₹)
              </label>
              <input
                id="ev-price"
                type="number"
                required
                min="0"
                step="0.01"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="ev-seats" className="block text-xs font-semibold text-slate-700">
                Seats Available
              </label>
              <input
                id="ev-seats"
                type="number"
                required
                min="0"
                step="1"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-stone-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
