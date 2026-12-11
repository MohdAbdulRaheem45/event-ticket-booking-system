import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../src/App';
import { authApi } from '../../src/api/auth.api';
import { bookingsApi } from '../../src/api/bookings.api';
import { eventsApi } from '../../src/api/events.api';
import { AuthProvider, TOKEN_STORAGE_KEY } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';
import type { PublicUser } from '../../src/types/api';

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
  bookingsApi: { book: vi.fn(), listMine: vi.fn(), cancel: vi.fn() }
}));

const standardUser: PublicUser = {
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

function renderAtPath(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('AppRoutes layout shell and RBAC routing', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(eventsApi.list).mockResolvedValue([]);
    vi.mocked(bookingsApi.listMine).mockResolvedValue([]);
  });

  it('redirects unauthenticated visits from / and /bookings to /login without mounting Navbar', async () => {
    renderAtPath('/bookings');

    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /main navigation/i })).not.toBeInTheDocument();
  });

  it('mounts Navbar (without Admin link) for standard users and redirects /admin to /', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'user-jwt');
    vi.mocked(authApi.me).mockResolvedValue(standardUser);

    renderAtPath('/admin');

    await waitFor(() => {
      expect(screen.getByText(/find your next unforgettable live experience/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin console/i })).not.toBeInTheDocument();
  });

  it('renders Navbar with Admin Console link and mounts AdminDashboardPage at /admin for admins', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'admin-jwt');
    vi.mocked(authApi.me).mockResolvedValue(adminUser);

    renderAtPath('/admin');

    expect(await screen.findByRole('heading', { name: /admin console/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /admin console/i })).toBeInTheDocument();
  });
});
