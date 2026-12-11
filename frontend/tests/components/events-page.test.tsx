import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../../src/api/auth.api';
import { bookingsApi } from '../../src/api/bookings.api';
import { eventsApi } from '../../src/api/events.api';
import { Navbar } from '../../src/components/Navbar';
import { AuthProvider, TOKEN_STORAGE_KEY } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';
import { EventsPage } from '../../src/pages/EventsPage';
import type { EventRecord, PublicUser } from '../../src/types/api';

vi.mock('../../src/api/auth.api', () => ({
  authApi: { login: vi.fn(), register: vi.fn(), me: vi.fn() }
}));

vi.mock('../../src/api/events.api', () => ({
  eventsApi: {
    list: vi.fn(),
    search: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    addSeats: vi.fn()
  }
}));

vi.mock('../../src/api/bookings.api', () => ({
  bookingsApi: {
    book: vi.fn(),
    listMine: vi.fn(),
    cancel: vi.fn()
  }
}));

const regularUser: PublicUser = {
  id: 2,
  name: 'Aarav Patel',
  email: 'user@stagepass.dev',
  role: 'user',
  createdAt: '2026-12-12T00:00:00.000Z'
};

const adminUser: PublicUser = {
  id: 1,
  name: 'StagePass Admin',
  email: 'admin@stagepass.dev',
  role: 'admin',
  createdAt: '2026-12-12T00:00:00.000Z'
};

const sampleEvents: EventRecord[] = [
  {
    id: 1,
    eventCode: 'EVT-CONC-01',
    name: 'Prateek Kuhad Live',
    venue: 'NCPA Mumbai',
    category: 'concert',
    dateTime: '2027-06-20T14:00:00.000Z',
    ticketPrice: 1500,
    seatsAvailable: 20,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z'
  },
  {
    id: 2,
    eventCode: 'EVT-SOLD-02',
    name: 'Rahman Symphony',
    venue: 'DY Patil Stadium',
    category: 'concert',
    dateTime: '2027-07-10T14:00:00.000Z',
    ticketPrice: 3000,
    seatsAvailable: 0,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z'
  },
  {
    id: 3,
    eventCode: 'EVT-PAST-03',
    name: 'Past Jazz Night',
    venue: 'Prithvi Theatre',
    category: 'concert',
    dateTime: '2025-01-10T14:00:00.000Z',
    ticketPrice: 800,
    seatsAvailable: 15,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z'
  }
];

function renderWithAuth(ui: React.ReactNode, user: PublicUser = regularUser) {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'valid-jwt');
  vi.mocked(authApi.me).mockResolvedValue(user);
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('EventsPage, SearchFilterBar, EventCard, BookingModal, and Navbar', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('loads events and disables Book button for sold-out and already-started events while enabling available ones', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue(sampleEvents);

    renderWithAuth(<EventsPage />);

    expect(await screen.findByText('Prateek Kuhad Live')).toBeInTheDocument();
    expect(eventsApi.list).toHaveBeenCalledWith('valid-jwt', false);

    const availableCard = screen.getByTestId('event-card-1');
    const soldOutCard = screen.getByTestId('event-card-2');
    const pastCard = screen.getByTestId('event-card-3');

    expect(within(availableCard).getByRole('button', { name: /book tickets/i })).toBeEnabled();
    expect(within(soldOutCard).getByRole('button', { name: /sold out/i })).toBeDisabled();
    expect(within(pastCard).getByRole('button', { name: /event started/i })).toBeDisabled();
  });

  it('searches with separate name, venue, category, price, and date filters and resets cleanly', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue(sampleEvents);
    vi.mocked(eventsApi.search).mockResolvedValue([sampleEvents[0]]);
    const user = userEvent.setup();

    renderWithAuth(<EventsPage />);
    await screen.findByText('Prateek Kuhad Live');

    await user.type(screen.getByLabelText(/event name/i), 'Prateek');
    await user.type(screen.getByLabelText(/venue/i), 'Mumbai');
    await user.click(screen.getByRole('button', { name: /^concert$/i }));
    await user.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(eventsApi.search).toHaveBeenCalledWith(
        'valid-jwt',
        expect.objectContaining({
          name: 'Prateek',
          venue: 'Mumbai',
          category: 'concert'
        })
      );
    });

    await user.click(screen.getByRole('button', { name: /clear/i }));
    await waitFor(() => {
      expect(eventsApi.list).toHaveBeenCalledTimes(2);
    });
  });

  it('opens BookingModal, updates live total price on ticket increment, books via bookingsApi, and updates seats live', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue([sampleEvents[0]]);
    vi.mocked(bookingsApi.book).mockResolvedValue({
      booking: {
        id: 101,
        userId: 2,
        eventId: 1,
        tickets: 2,
        totalPrice: 3000,
        bookedAt: '2026-12-12T00:30:00.000Z',
        status: 'confirmed',
        event: {
          id: 1,
          eventCode: 'EVT-CONC-01',
          name: 'Prateek Kuhad Live',
          venue: 'NCPA Mumbai',
          category: 'concert',
          dateTime: '2027-06-20T14:00:00.000Z',
          ticketPrice: 1500
        }
      },
      seatsAvailable: 18
    });

    const user = userEvent.setup();
    renderWithAuth(<EventsPage />);
    await screen.findByText('Prateek Kuhad Live');

    await user.click(screen.getByRole('button', { name: /book tickets/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('₹1,500');

    await user.click(within(dialog).getByRole('button', { name: /increase tickets/i }));
    expect(within(dialog).getByTestId('booking-total')).toHaveTextContent('₹3,000');

    await user.click(within(dialog).getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => {
      expect(bookingsApi.book).toHaveBeenCalledWith('valid-jwt', 1, 2);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/18 seats left/i)).toBeInTheDocument();
  });

  it('Navbar renders Admin Console link only for admin users', async () => {
    const { unmount } = renderWithAuth(<Navbar />, regularUser);
    expect(await screen.findByText('Aarav Patel')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin console/i })).not.toBeInTheDocument();
    unmount();

    renderWithAuth(<Navbar />, adminUser);
    expect(await screen.findByRole('link', { name: /admin console/i })).toBeInTheDocument();
  });
});
