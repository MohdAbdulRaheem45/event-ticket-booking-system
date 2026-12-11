import { Calendar, CheckCircle2, Clock, MapPin, Ticket, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { BookingWithEvent } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/format';

interface BookingTicketCardProps {
  booking: BookingWithEvent;
  onCancel: (bookingId: number) => Promise<void>;
}

export function BookingTicketCard({ booking, onCancel }: BookingTicketCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const started = isEventStarted(booking.event.dateTime);
  const isConfirmed = booking.status === 'confirmed';
  const canCancel = isConfirmed && !started;

  async function handleConfirmCancel() {
    setCancelling(true);
    try {
      await onCancel(booking.id);
      setConfirming(false);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <article
      data-testid={`booking-card-${booking.id}`}
      className={`relative overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
        isConfirmed ? 'border-stone-200' : 'border-stone-200/80 opacity-85'
      }`}
    >
      <div className="grid md:grid-cols-12">
        <div className="p-5 sm:p-6 md:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
              #SP-{String(booking.id).padStart(4, '0')}
            </span>
            <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {booking.event.eventCode}
            </span>
            <span className="rounded-full border border-stone-200 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-600">
              {booking.event.category}
            </span>
            {isConfirmed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirmed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                <XCircle className="h-3.5 w-3.5" />
                Cancelled
              </span>
            )}
          </div>

          <h3 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900">
            {booking.event.name}
          </h3>

          <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
            <p className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
              <span>{formatDateTime(booking.event.dateTime)}</span>
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="truncate">{booking.event.venue}</span>
            </p>
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Booked on {formatDateTime(booking.bookedAt)}
          </p>
        </div>

        <div className="flex flex-col justify-between border-t border-dashed border-stone-300 bg-stone-50/70 p-5 sm:p-6 md:col-span-4 md:border-l md:border-t-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Passes
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-slate-900">
                <Ticket className="h-4 w-4 text-indigo-600" />
                {booking.tickets} {booking.tickets === 1 ? 'Ticket' : 'Tickets'}
              </span>
            </div>

            <div className="flex items-baseline justify-between border-t border-stone-200 pt-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Paid
                </p>
                <p className="text-[11px] text-slate-400">Locked at booking</p>
              </div>
              <p className="font-mono text-2xl font-extrabold text-slate-900">
                {formatCurrency(booking.totalPrice)}
              </p>
            </div>
          </div>

          <div className="mt-5 pt-2">
            {canCancel ? (
              confirming ? (
                <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <p className="text-xs font-semibold text-rose-900">
                    Cancel and return {booking.tickets} seat{booking.tickets === 1 ? '' : 's'}?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={handleConfirmCancel}
                      className="flex-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                    >
                      {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => setConfirming(false)}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-50"
                    >
                      Keep
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="w-full rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  Cancel Booking
                </button>
              )
            ) : (
              <p className="rounded-xl border border-stone-200 bg-white/80 px-3 py-2 text-center text-xs font-medium text-slate-500">
                {!isConfirmed ? 'Seats returned to inventory' : 'Event already started'}
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
