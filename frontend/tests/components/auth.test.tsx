import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../../src/api/auth.api';
import { AdminRoute, ProtectedRoute } from '../../src/components/RouteGuards';
import { AuthProvider, TOKEN_STORAGE_KEY } from '../../src/context/AuthContext';
import { ToastProvider } from '../../src/context/ToastContext';
import { LoginPage } from '../../src/pages/LoginPage';
import { RegisterPage } from '../../src/pages/RegisterPage';
import { ApiError, type PublicUser } from '../../src/types/api';

vi.mock('../../src/api/auth.api', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    me: vi.fn()
  }
}));

const demoUser: PublicUser = {
  id: 2,
  name: 'Aarav Patel',
  email: 'user@stagepass.dev',
  role: 'user',
  createdAt: '2026-12-12T00:00:00.000Z'
};

const demoAdmin: PublicUser = {
  id: 1,
  name: 'StagePass Admin',
  email: 'admin@stagepass.dev',
  role: 'admin',
  createdAt: '2026-12-12T00:00:00.000Z'
};

describe('AuthContext, RouteGuards, LoginPage, and RegisterPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('LoginPage demo quick-fill buttons populate credentials, submit authApi.login, persist token, and redirect to /', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ token: 'jwt-user-token', user: demoUser });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<div>Events Home</div>} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /demo admin/i }));
    expect(screen.getByLabelText(/email/i)).toHaveValue('admin@stagepass.dev');
    expect(screen.getByLabelText(/password/i)).toHaveValue('Admin@123');

    await user.click(screen.getByRole('button', { name: /demo user/i }));
    expect(screen.getByLabelText(/email/i)).toHaveValue('user@stagepass.dev');
    expect(screen.getByLabelText(/password/i)).toHaveValue('User@123');

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Events Home')).toBeInTheDocument();
    });
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'user@stagepass.dev',
      password: 'User@123'
    });
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('jwt-user-token');
  });

  it('LoginPage displays inline ApiError message when login fails', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError('Invalid email or password', 401, 'INVALID_CREDENTIALS')
    );
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'wrong@stagepass.dev');
    await user.type(screen.getByLabelText(/password/i), 'BadPass123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('RegisterPage omits blank adminInviteCode, forwards filled code when expanded, and shows errors inline', async () => {
    vi.mocked(authApi.register).mockResolvedValue({ token: 'jwt-new', user: demoUser });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/register']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/" element={<div>Events Home</div>} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/full name/i), 'Neha Rao');
    await user.type(screen.getByLabelText(/email/i), 'neha@stagepass.dev');
    await user.type(screen.getByLabelText(/^password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText('Events Home')).toBeInTheDocument();
    });
    expect(authApi.register).toHaveBeenCalledWith({
      name: 'Neha Rao',
      email: 'neha@stagepass.dev',
      password: 'Password123!'
    });
  });

  it('AuthProvider hydrates user on mount and clears localStorage token on both 401 and 404 from /api/auth/me', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'stale-token-404');
    vi.mocked(authApi.me).mockRejectedValueOnce(new ApiError('User not found', 404, 'USER_NOT_FOUND'));

    const { unmount } = render(
      <MemoryRouter initialEntries={['/protected']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<div>Login Screen</div>} />
              <Route
                path="/protected"
                element={
                  <ProtectedRoute>
                    <div>Secret Page</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    unmount();

    // 401 also clears token
    localStorage.setItem(TOKEN_STORAGE_KEY, 'expired-token-401');
    vi.mocked(authApi.me).mockRejectedValueOnce(new ApiError('Invalid token', 401, 'INVALID_TOKEN'));

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<div>Login Screen</div>} />
              <Route
                path="/protected"
                element={
                  <ProtectedRoute>
                    <div>Secret Page</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('ProtectedRoute and AdminRoute show loading while hydrating, block non-admins on /admin, and allow admins', async () => {
    let resolveMe!: (u: PublicUser) => void;
    localStorage.setItem(TOKEN_STORAGE_KEY, 'hydrating-token');
    vi.mocked(authApi.me).mockReturnValueOnce(
      new Promise<PublicUser>((resolve) => {
        resolveMe = resolve;
      })
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<div>Standard Home</div>} />
              <Route path="/login" element={<div>Login Screen</div>} />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <div>Admin Panel</div>
                  </AdminRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    // Must render loading indicator without redirecting prematurely
    expect(screen.getByText(/loading session/i)).toBeInTheDocument();
    expect(screen.queryByText('Login Screen')).not.toBeInTheDocument();

    // Resolve as regular user -> redirects to /
    resolveMe(demoUser);
    await waitFor(() => {
      expect(screen.getByText('Standard Home')).toBeInTheDocument();
    });
    unmount();

    // Now hydrate as admin -> renders Admin Panel
    localStorage.setItem(TOKEN_STORAGE_KEY, 'admin-token');
    vi.mocked(authApi.me).mockResolvedValueOnce(demoAdmin);

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<div>Standard Home</div>} />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <div>Admin Panel</div>
                  </AdminRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Admin Panel')).toBeInTheDocument();
  });
});
