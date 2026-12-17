import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import * as authService from '../services/authService';

vi.mock('../services/authService', () => ({
  loginRequest: vi.fn(),
  logoutRequest: vi.fn(),
  getCurrentUserRequest: vi.fn(),
  listUsersRequest: vi.fn(),
  createUserRequest: vi.fn(),
  updateUserRoleRequest: vi.fn(),
  updateUserStatusRequest: vi.fn(),
  getAccountSettingsRequest: vi.fn(),
  updateProfileSettingsRequest: vi.fn(),
  changePasswordRequest: vi.fn(),
}));

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

describe('Phase 3 Frontend Auth, Protected Routes & Role Navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('redirects unauthenticated users from /dashboard to /login', async () => {
    authService.getCurrentUserRequest.mockRejectedValueOnce({ status: 401 });

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Sign in to WorkBoard')).toBeInTheDocument();
    });
  });

  it('validates login form, surfaces API error, and signs in cleanly without touching localStorage', async () => {
    authService.getCurrentUserRequest.mockRejectedValueOnce({ status: 401 });
    renderAt('/login');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    });

    // Empty submit validation
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      screen.getByText('Please enter both your work email and password.')
    ).toBeInTheDocument();

    // Invalid credential API error
    authService.loginRequest.mockRejectedValueOnce({
      status: 401,
      message: 'Invalid email or password',
    });

    fireEvent.change(screen.getByLabelText('Work Email'), {
      target: { value: 'admin@workboard.io' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'WrongPassword!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password')).toBeInTheDocument();
    });

    // Successful login redirects to /dashboard
    authService.loginRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Aarav Sharma',
      email: 'admin@workboard.io',
      role: 'admin',
      isActive: true,
    });

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'WorkBoard@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(
        screen.getByText('Welcome back, Aarav Sharma')
      ).toBeInTheDocument();
    });
    expect(window.localStorage.length).toBe(0);
  });

  it('restores session via /auth/me and logs out back to /login', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u2',
      name: 'Priya Nair',
      email: 'hr@workboard.io',
      role: 'hr',
      isActive: true,
    });
    authService.logoutRequest.mockResolvedValueOnce(undefined);

    renderAt('/dashboard');

    await waitFor(() => {
      expect(
        screen.getByText('Welcome back, Priya Nair')
      ).toBeInTheDocument();
    });
    expect(screen.getByText('User Accounts')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));

    await waitFor(() => {
      expect(screen.getByText('Sign in to WorkBoard')).toBeInTheDocument();
    });
    expect(authService.logoutRequest).toHaveBeenCalledTimes(1);
  });

  it('enforces Manager role navigation and shows 403 Access Denied on /users', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u3',
      name: 'Rohan Verma',
      email: 'manager@workboard.io',
      role: 'manager',
      isActive: true,
    });

    renderAt('/users');

    await waitFor(() => {
      expect(screen.getByText('403 – Access Denied')).toBeInTheDocument();
    });
    expect(screen.getByText('All Projects')).toBeInTheDocument();
    expect(screen.getByText('Reports')).toBeInTheDocument();
    expect(screen.queryByText('User Accounts')).not.toBeInTheDocument();
  });

  it('enforces Employee role navigation and shows 403 Access Denied on /reports', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      isActive: true,
    });

    renderAt('/reports');

    await waitFor(() => {
      expect(screen.getByText('403 – Access Denied')).toBeInTheDocument();
    });
    expect(screen.queryByText('User Accounts')).not.toBeInTheDocument();
    expect(screen.queryByText('All Projects')).not.toBeInTheDocument();
    expect(screen.queryByText('Reports')).not.toBeInTheDocument();
    expect(screen.getByText('My Projects')).toBeInTheDocument();
  });

  it('redirects first-login users with mustChangePassword to /settings and unlocks navigation after password change', async () => {
    const lockedUser = {
      id: 'u-temp',
      name: 'Neha Kulkarni',
      email: 'neha@workboard.io',
      role: 'hr',
      isActive: true,
      mustChangePassword: true,
    };
    authService.getCurrentUserRequest.mockResolvedValueOnce(lockedUser);
    authService.getAccountSettingsRequest.mockResolvedValueOnce({
      user: lockedUser,
      employee: null,
      security: { passwordChangedAt: null },
    });
    authService.changePasswordRequest.mockResolvedValueOnce({
      user: { ...lockedUser, mustChangePassword: false },
      passwordChangedAt: '2026-12-17T10:00:00.000Z',
    });

    renderAt('/dashboard');

    await waitFor(() => {
      expect(
        screen.getByText(/Temporary password active — password update required/i)
      ).toBeInTheDocument();
    });

    // Non-settings navigation items are locked (rendered disabled instead of active NavLinks)
    const navDashboard = screen.getAllByText('Dashboard')[0].closest('span[aria-disabled="true"]');
    expect(navDashboard).not.toBeNull();

    fireEvent.change(screen.getByLabelText('Current Password'), {
      target: { value: 'TempPass@123' },
    });
    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'Permanent@2027' },
    });
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'Permanent@2027' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(authService.changePasswordRequest).toHaveBeenCalledWith({
        currentPassword: 'TempPass@123',
        newPassword: 'Permanent@2027',
        confirmPassword: 'Permanent@2027',
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/Temporary password active — password update required/i)
      ).not.toBeInTheDocument();
    });
  });
});
