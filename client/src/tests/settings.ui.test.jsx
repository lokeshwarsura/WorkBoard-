import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const SAMPLE_SETTINGS = {
  user: {
    id: 'u4',
    name: 'Ananya Patel',
    email: 'employee@workboard.io',
    role: 'employee',
    isActive: true,
    lastLoginAt: '2026-12-17T06:00:00.000Z',
  },
  employee: {
    id: 'e4',
    employeeId: 'WB-004',
    firstName: 'Ananya',
    lastName: 'Patel',
    fullName: 'Ananya Patel',
    email: 'employee@workboard.io',
    phone: '+91-9800000004',
    profileImage: '',
    designation: 'Full-Stack Developer',
    employmentType: 'full_time',
    employmentStatus: 'active',
    department: { id: 'd1', name: 'Engineering', code: 'ENG' },
    reportingManager: { id: 'e3', fullName: 'Rohan Verma' },
    address: {
      street: 'MG Road',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      postalCode: '411001',
    },
  },
  security: {
    passwordChangedAt: null,
  },
};

describe('Phase 8 Checkpoint 2 — Account Settings UI Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.getCurrentUserRequest.mockResolvedValue(SAMPLE_SETTINGS.user);
    authService.getAccountSettingsRequest.mockResolvedValue(SAMPLE_SETTINGS);
  });

  it('renders read-only account details and saves validated profile settings updates', async () => {
    authService.updateProfileSettingsRequest.mockResolvedValueOnce({
      ...SAMPLE_SETTINGS,
      user: { ...SAMPLE_SETTINGS.user, name: 'Ananya Rao' },
      employee: {
        ...SAMPLE_SETTINGS.employee,
        lastName: 'Rao',
        fullName: 'Ananya Rao',
        phone: '+91-9900112233',
      },
    });

    renderAt('/settings');

    await waitFor(() => {
      expect(screen.getByText('WB-004')).toBeInTheDocument();
      expect(screen.getByText('Engineering (ENG)')).toBeInTheDocument();
      expect(screen.getByText('Active Account')).toBeInTheDocument();
      expect(screen.getByText('Rohan Verma')).toBeInTheDocument();
    });

    // Reject empty required firstName client-side
    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: '  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));
    expect(
      screen.getByText('First name and last name are required.')
    ).toBeInTheDocument();
    expect(authService.updateProfileSettingsRequest).not.toHaveBeenCalled();

    // Submit valid changes
    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Ananya' },
    });
    fireEvent.change(screen.getByLabelText('Last Name'), {
      target: { value: 'Rao' },
    });
    fireEvent.change(screen.getByLabelText(/Phone/i), {
      target: { value: '+91-9900112233' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Profile settings updated successfully.')
      ).toBeInTheDocument();
    });

    expect(authService.updateProfileSettingsRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Ananya',
        lastName: 'Rao',
        phone: '+91-9900112233',
      })
    );
  });

  it('validates password management form and surfaces API success and error states', async () => {
    authService.changePasswordRequest
      .mockRejectedValueOnce({
        status: 400,
        message: 'Current password is incorrect',
      })
      .mockResolvedValueOnce({
        user: SAMPLE_SETTINGS.user,
        passwordChangedAt: '2026-12-17T12:30:00.000Z',
        sessionsRevoked: true,
      });

    renderAt('/settings');

    await waitFor(() => {
      expect(screen.getByText('Password Management')).toBeInTheDocument();
    });

    // Empty fields validation
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
    expect(
      screen.getByText('Please fill in all password fields.')
    ).toBeInTheDocument();

    // Short password validation
    fireEvent.change(screen.getByLabelText('Current Password'), {
      target: { value: 'WorkBoard@123' },
    });
    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'short' },
    });
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'short' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
    expect(
      screen.getByText('New password must be between 8 and 128 characters.')
    ).toBeInTheDocument();

    // Mismatch validation
    fireEvent.change(screen.getByLabelText('New Password'), {
      target: { value: 'StrongNew@123' },
    });
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'DifferentNew@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
    expect(
      screen.getByText('New password and confirmation do not match.')
    ).toBeInTheDocument();

    // First API attempt returns error
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'StrongNew@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Current password is incorrect')
      ).toBeInTheDocument();
    });

    // Retry succeeds and clears password fields
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));
    await waitFor(() => {
      expect(
        screen.getByText(
          'Password changed successfully. Other active sessions have been revoked.'
        )
      ).toBeInTheDocument();
    });

    expect(screen.getByLabelText('Current Password').value).toBe('');
    expect(screen.getByLabelText('New Password').value).toBe('');
    expect(screen.getByLabelText('Confirm New Password').value).toBe('');
  });

  it('shows retry error state when account settings fail to load initially', async () => {
    authService.getAccountSettingsRequest
      .mockRejectedValueOnce({ status: 500, message: 'Settings service error' })
      .mockResolvedValueOnce(SAMPLE_SETTINGS);

    renderAt('/settings');

    await waitFor(() => {
      expect(screen.getByText('Settings service error')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('Profile Settings')).toBeInTheDocument();
    });
  });
});
