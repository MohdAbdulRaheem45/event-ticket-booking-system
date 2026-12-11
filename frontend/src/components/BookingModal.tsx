import { Calendar, MapPin, Minus, Plus, Ticket, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, type EventRecord } from '../types/api';
import { formatCurrency, formatDateTime } from '../utils/format';

interface BookingModalProps {
  event: EventRecord;
  onClose: () => void;
  onConfirm: (eventId: number, tickets: number) => Promise<void>;
}

export function BookingModal({ event, onClose, onConfirm }: BookingModalProps) {
  const [tickets, setTickets] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxSeats = Math.max(1, event.seatsAvailable);
  const total = Math.round(event.ticketPrice * tickets * 100) / 100;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await onConfirm(event.id, tickets);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to complete booking.');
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
        aria-labelledby="booking-modal-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-stone-100 px-6 py-4">
          <div>
            <span className="font-mono text-xs font-semibold text-indigo-600">
              {event.eventCode}
            </span>
            <h2 id="booking-modal-title" className="mt-0.5 text-lg font-extrabold text-slate-900">
              Book Tickets
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-stone-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <p className="font-bold text-slate-900">{event.name}</p>
            <div className="mt-2 space-y-1 text-xs text-slate-600">
              <p className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {formatDateTime(event.dateTime)}
              </p>
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {event.venue}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="ticket-count-input" className="text-sm font-semibold text-slate-700">
                Number of tickets
              </label>
              <span className="text-xs font-medium text-slate-500">
                {event.seatsAvailable} available
              </span>
            </div>

            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease tickets"
                disabled={tickets <= 1 || submitting}
                onClick={() => setTickets((prev) => Math.max(1, prev - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-slate-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>

              <input
                id="ticket-count-input"
                type="number"
                min={1}
                max={maxSeats}
                step={1}
                value={tickets}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    setTickets(Math.min(maxSeats, Math.max(1, parsed)));
                  }
                }}
                className="w-20 rounded-xl border border-stone-300 py-2 text-center font-mono text-base font-bold text-slate-900 outline-none focus:border-indigo-500"
              />

              <button
                type="button"
                aria-label="Increase tickets"
                disabled={tickets >= maxSeats || submitting}
                onClick={() => setTickets((prev) => Math.min(maxSeats, prev + 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-white text-slate-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                {tickets} × {formatCurrency(event.ticketPrice)}
              </span>
              <span>Price locked at booking</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-indigo-100 pt-2">
              <span className="text-sm font-bold text-slate-900">Total Payable</span>
              <span
                data-testid="booking-total"
                className="font-mono text-xl font-extrabold text-indigo-700"
              >
                {formatCurrency(total)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <Ticket className="h-4 w-4" />
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
