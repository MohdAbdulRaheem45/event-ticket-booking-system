import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../../src/api/auth.api';
import { bookingsApi } from '../../src/api/bookings.api';
import { AuthProvider, TOKEN_STORAGE_KEY } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';
import { MyBookingsPage } from '../../src/pages/MyBookingsPage';
import type { BookingWithEvent, PublicUser } from '../../src/types/api';

vi.mock('../../src/api/auth.api', () => ({
  authApi: { login: vi.fn(), register: vi.fn(), me: vi.fn() }
}));

vi.mock('../../src/api/bookings.api', () => ({
  bookingsApi: { book: vi.fn(), listMine: vi.fn(), cancel: vi.fn() }
}));

const demoUser: PublicUser = {
  id: 2,
  name: 'Aarav Patel',
  email: 'user@stagepass.dev',
  role: 'user',
  createdAt: '2026-12-12T00:00:00.000Z'
};

const sampleBookings: BookingWithEvent[] = [
  {
    id: 11,
    userId: 2,
    eventId: 1,
    tickets: 2,
    totalPrice: 2998,
    bookedAt: '2026-12-12T00:10:00.000Z',
    status: 'confirmed',
    event: {
      id: 1,
      eventCode: 'EVT-CONC-01',
      name: 'Prateek Kuhad Live',
      venue: 'NCPA Mumbai',
      category: 'concert',
      dateTime: '2027-06-20T14:00:00.000Z',
      ticketPrice: 1499
    }
  },
  {
    id: 12,
    userId: 2,
    eventId: 8,
    tickets: 2,
    totalPrice: 1900,
    bookedAt: '2026-11-20T00:10:00.000Z',
    status: 'confirmed',
    event: {
      id: 8,
      eventCode: 'EVT-PAST-08',
      name: 'Autumn Jazz Showcase',
      venue: 'Prithvi Theatre',
      category: 'concert',
      dateTime: '2025-11-25T14:00:00.000Z',
      ticketPrice: 950
    }
  },
  {
    id: 13,
    userId: 2,
    eventId: 2,
    tickets: 1,
    totalPrice: 2499,
    bookedAt: '2026-12-10T00:10:00.000Z',
    status: 'cancelled',
    event: {
      id: 2,
      eventCode: 'EVT-CONF-02',
      name: 'CraftConf India',
      venue: 'BIEC Bengaluru',
      category: 'conference',
      dateTime: '2027-07-01T04:00:00.000Z',
      ticketPrice: 2499
    }
  }
];

function renderPage() {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'user-jwt');
  vi.mocked(authApi.me).mockResolvedValue(demoUser);
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider>
          <MyBookingsPage />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('MyBookingsPage and BookingTicketCard', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders bookings with locked-in totals and shows Cancel ONLY on confirmed upcoming bookings', async () => {
    vi.mocked(bookingsApi.listMine).mockResolvedValue(sampleBookings);
    renderPage();

    expect(await screen.findByText('Prateek Kuhad Live')).toBeInTheDocument();
    expect(bookingsApi.listMine).toHaveBeenCalledWith('user-jwt');

    const upcomingCard = screen.getByTestId('booking-card-11');
    const pastCard = screen.getByTestId('booking-card-12');
    const cancelledCard = screen.getByTestId('booking-card-13');

    expect(within(upcomingCard).getByText('₹2,998')).toBeInTheDocument();
    expect(within(upcomingCard).getByRole('button', { name: /cancel booking/i })).toBeEnabled();

    expect(
      within(pastCard).queryByRole('button', { name: /cancel booking/i })
    ).not.toBeInTheDocument();
    expect(
      within(cancelledCard).queryByRole('button', { name: /cancel booking/i })
    ).not.toBeInTheDocument();
  });

  it('cancels an upcoming confirmed booking after confirmation and updates status in-place', async () => {
    vi.mocked(bookingsApi.listMine).mockResolvedValue([sampleBookings[0]]);
    vi.mocked(bookingsApi.cancel).mockResolvedValue({
      booking: { ...sampleBookings[0], status: 'cancelled' },
      seatsAvailable: 70
    });
    const user = userEvent.setup();

    renderPage();
    await screen.findByText('Prateek Kuhad Live');

    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancel/i }));

    await waitFor(() => {
      expect(bookingsApi.cancel).toHaveBeenCalledWith('user-jwt', 11);
    });
    const card = screen.getByTestId('booking-card-11');
    expect(within(card).getByText(/cancelled/i)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
  });

  it('filters ticket stubs across All, Confirmed, and Cancelled tabs', async () => {
    vi.mocked(bookingsApi.listMine).mockResolvedValue(sampleBookings);
    const user = userEvent.setup();

    renderPage();
    await screen.findByText('Prateek Kuhad Live');

    await user.click(screen.getByRole('button', { name: /^cancelled/i }));
    expect(screen.getByText('CraftConf India')).toBeInTheDocument();
    expect(screen.queryByText('Prateek Kuhad Live')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^confirmed/i }));
    expect(screen.getByText('Prateek Kuhad Live')).toBeInTheDocument();
    expect(screen.queryByText('CraftConf India')).not.toBeInTheDocument();
  });
});
