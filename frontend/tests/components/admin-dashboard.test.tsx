import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../../src/api/auth.api';
import { eventsApi } from '../../src/api/events.api';
import { AuthProvider, TOKEN_STORAGE_KEY } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';
import { AdminDashboardPage } from '../../src/pages/AdminDashboardPage';
import { ApiError, type EventRecord, type PublicUser } from '../../src/types/api';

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

const adminUser: PublicUser = {
  id: 1,
  name: 'StagePass Admin',
  email: 'admin@stagepass.dev',
  role: 'admin',
  createdAt: '2026-12-12T00:00:00.000Z'
};

const existingEvent: EventRecord = {
  id: 1,
  eventCode: 'EVT-CONC-01',
  name: 'Prateek Kuhad Live',
  venue: 'NCPA Mumbai',
  category: 'concert',
  dateTime: '2027-06-20T14:00:00.000Z',
  ticketPrice: 1499,
  seatsAvailable: 40,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z'
};

function renderAdminPage() {
  localStorage.setItem(TOKEN_STORAGE_KEY, 'admin-jwt');
  vi.mocked(authApi.me).mockResolvedValue(adminUser);
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider>
          <AdminDashboardPage />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('AdminDashboardPage, EventFormModal, and AddSeatsModal', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('loads all events (includePast=true), creates an event, and surfaces 409 DUPLICATE_EVENT_CODE inline without closing modal', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue([existingEvent]);
    vi.mocked(eventsApi.create)
      .mockRejectedValueOnce(
        new ApiError('An event with this event code already exists', 409, 'DUPLICATE_EVENT_CODE')
      )
      .mockResolvedValueOnce({
        id: 2,
        eventCode: 'EVT-NEW-02',
        name: 'CraftConf 2027',
        venue: 'BIEC Bengaluru',
        category: 'conference',
        dateTime: '2027-08-15T10:00:00.000Z',
        ticketPrice: 2000,
        seatsAvailable: 100,
        createdAt: '2026-12-12T00:00:00.000Z',
        updatedAt: '2026-12-12T00:00:00.000Z'
      });

    const user = userEvent.setup();
    renderAdminPage();

    expect(await screen.findByText('Prateek Kuhad Live')).toBeInTheDocument();
    expect(eventsApi.list).toHaveBeenCalledWith('admin-jwt', true);

    await user.click(screen.getByRole('button', { name: /create event/i }));
    const dialog = screen.getByRole('dialog');

    await user.type(within(dialog).getByLabelText(/event code/i), 'EVT-CONC-01');
    await user.type(within(dialog).getByLabelText(/event name/i), 'CraftConf 2027');
    await user.type(within(dialog).getByLabelText(/venue/i), 'BIEC Bengaluru');
    await user.type(within(dialog).getByLabelText(/category/i), 'conference');
    await user.type(within(dialog).getByLabelText(/date & time/i), '2027-08-15T15:30');
    await user.clear(within(dialog).getByLabelText(/ticket price/i));
    await user.type(within(dialog).getByLabelText(/ticket price/i), '2000');
    await user.clear(within(dialog).getByLabelText(/seats available/i));
    await user.type(within(dialog).getByLabelText(/seats available/i), '100');

    await user.click(within(dialog).getByRole('button', { name: /save event/i }));

    // 409 inline error shown, modal remains open
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /event code already exists/i
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Fix code and submit again -> succeeds
    const codeInput = within(dialog).getByLabelText(/event code/i);
    await user.clear(codeInput);
    await user.type(codeInput, 'EVT-NEW-02');
    await user.click(within(dialog).getByRole('button', { name: /save event/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('CraftConf 2027')).toBeInTheDocument();
  });

  it('edits an event, adds seats via AddSeatsModal, and deletes an event after confirmation', async () => {
    vi.mocked(eventsApi.list).mockResolvedValue([existingEvent]);
    vi.mocked(eventsApi.update).mockResolvedValue({
      ...existingEvent,
      name: 'Prateek Kuhad Acoustic'
    });
    vi.mocked(eventsApi.addSeats).mockResolvedValue({
      ...existingEvent,
      name: 'Prateek Kuhad Acoustic',
      seatsAvailable: 90
    });
    vi.mocked(eventsApi.remove).mockResolvedValue({
      message: 'Event deleted successfully',
      id: 1
    });

    const user = userEvent.setup();
    renderAdminPage();
    await screen.findByText('Prateek Kuhad Live');

    // Edit
    await user.click(screen.getByRole('button', { name: /edit/i }));
    const editDialog = screen.getByRole('dialog');
    const nameInput = within(editDialog).getByLabelText(/event name/i);
    expect(nameInput).toHaveValue('Prateek Kuhad Live');
    await user.clear(nameInput);
    await user.type(nameInput, 'Prateek Kuhad Acoustic');
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(eventsApi.update).toHaveBeenCalledWith(
        'admin-jwt',
        1,
        expect.objectContaining({ name: 'Prateek Kuhad Acoustic' })
      );
    });
    expect(screen.getByText('Prateek Kuhad Acoustic')).toBeInTheDocument();

    // Add Seats
    await user.click(screen.getByRole('button', { name: /\+ seats/i }));
    const seatsDialog = screen.getByRole('dialog');
    const seatsInput = within(seatsDialog).getByLabelText(/seats to add/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '50');
    await user.click(within(seatsDialog).getByRole('button', { name: /add seats/i }));

    await waitFor(() => {
      expect(eventsApi.addSeats).toHaveBeenCalledWith('admin-jwt', 1, 50);
    });
    expect(within(screen.getByRole('table')).getByText('90')).toBeInTheDocument();

    // Delete
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(eventsApi.remove).toHaveBeenCalledWith('admin-jwt', 1);
      expect(screen.queryByText('Prateek Kuhad Acoustic')).not.toBeInTheDocument();
    });
  });
});
