import { Calendar, Clock, MapPin, Ticket, Users } from 'lucide-react';
import type { EventRecord } from '../types/api';
import {
  formatCurrency,
  formatDateTime,
  formatRelativeTime,
  isEventStarted
} from '../utils/format';

interface EventCardProps {
  event: EventRecord;
  onBookClick: (event: EventRecord) => void;
}

const CATEGORY_ACCENT: Record<string, { bar: string; badge: string }> = {
  concert: { bar: 'bg-violet-600', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
  conference: { bar: 'bg-sky-600', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  sports: { bar: 'bg-emerald-600', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  theatre: { bar: 'bg-amber-600', badge: 'bg-amber-50 text-amber-700 border-amber-200' }
};

export function EventCard({ event, onBookClick }: EventCardProps) {
  const started = isEventStarted(event.dateTime);
  const soldOut = event.seatsAvailable <= 0;
  const sellingFast = !started && !soldOut && event.seatsAvailable <= 10;
  const disabled = started || soldOut;

  const accent = CATEGORY_ACCENT[event.category.toLowerCase()] ?? {
    bar: 'bg-indigo-600',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  };

  const seatMeterPct = Math.min(100, Math.round((event.seatsAvailable / 120) * 100));

  return (
    <article
      data-testid={`event-card-${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md"
    >
      <div className={`h-1.5 w-full ${accent.bar}`} />

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${accent.badge}`}
            >
              {event.category}
            </span>
            <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
              {event.eventCode}
            </span>
          </div>

          {started ? (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              Event Started
            </span>
          ) : soldOut ? (
            <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
              Sold Out
            </span>
          ) : sellingFast ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Selling Fast
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <Clock className="h-3 w-3" />
              {formatRelativeTime(event.dateTime)}
            </span>
          )}
        </div>

        <h3 className="mt-3 text-lg font-bold leading-snug text-slate-900 group-hover:text-indigo-700">
          {event.name}
        </h3>

        <div className="mt-3 space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <span>{formatDateTime(event.dateTime)}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">{event.venue}</span>
          </div>
        </div>

        <div className="mt-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="inline-flex items-center gap-1 text-slate-600">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              {soldOut ? 'No seats remaining' : `${event.seatsAvailable} seats left`}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {started ? 'Closed' : soldOut ? '0% open' : 'Live inventory'}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className={`h-full rounded-full transition-all ${
                started
                  ? 'bg-slate-300'
                  : soldOut
                    ? 'bg-rose-400'
                    : sellingFast
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
              }`}
              style={{ width: `${soldOut ? 0 : Math.max(8, seatMeterPct)}%` }}
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Per ticket
            </p>
            <p className="font-mono text-lg font-bold text-slate-900">
              {formatCurrency(event.ticketPrice)}
            </p>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onBookClick(event)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              disabled
                ? 'cursor-not-allowed border border-stone-200 bg-stone-100 text-slate-400'
                : 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700'
            }`}
          >
            <Ticket className="h-4 w-4" />
            {started ? 'Event Started' : soldOut ? 'Sold Out' : 'Book Tickets'}
          </button>
        </div>
      </div>
    </article>
  );
}
