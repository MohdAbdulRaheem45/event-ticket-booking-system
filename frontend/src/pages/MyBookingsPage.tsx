import { Compass, Loader2, Ticket } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { bookingsApi } from '../api/bookings.api';
import { BookingTicketCard } from '../components/BookingTicketCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, type BookingWithEvent } from '../types/api';

type BookingFilterTab = 'all' | 'confirmed' | 'cancelled';

export function MyBookingsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BookingFilterTab>('all');

  const loadBookings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await bookingsApi.listMine(token);
      setBookings(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load your bookings.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  async function handleCancel(bookingId: number) {
    if (!token) return;
    try {
      const res = await bookingsApi.cancel(token, bookingId);
      setBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? res.booking : item))
      );
      showToast('Booking cancelled and seats returned to inventory.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not cancel booking.', 'error');
    }
  }

  const counts = useMemo(() => {
    const confirmed = bookings.filter((b) => b.status === 'confirmed').length;
    const cancelled = bookings.filter((b) => b.status === 'cancelled').length;
    return { all: bookings.length, confirmed, cancelled };
  }, [bookings]);

  const filtered = useMemo(() => {
    if (activeTab === 'all') return bookings;
    return bookings.filter((b) => b.status === activeTab);
  }, [bookings, activeTab]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">My Bookings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Your confirmed passes and booking history, with self-service cancellation before
            showtime.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-sm">
          {(['all', 'confirmed', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                activeTab === tab
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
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
          Loading your bookings...
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Ticket className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            {bookings.length === 0 ? 'No bookings yet' : `No ${activeTab} bookings`}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Explore upcoming events and grab your passes before seats fill up.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Compass className="h-4 w-4" />
            Discover Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((booking) => (
            <BookingTicketCard key={booking.id} booking={booking} onCancel={handleCancel} />
          ))}
        </div>
      )}
    </div>
  );
}
