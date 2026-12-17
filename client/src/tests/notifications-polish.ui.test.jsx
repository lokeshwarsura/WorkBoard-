import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import * as authService from '../services/authService';
import * as notificationService from '../services/notificationService';
import * as analyticsService from '../services/analyticsService';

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

vi.mock('../services/notificationService', () => ({
  listNotificationsRequest: vi.fn(),
  getUnreadNotificationCountRequest: vi.fn(),
  markNotificationReadRequest: vi.fn(),
  markAllNotificationsReadRequest: vi.fn(),
  deleteNotificationRequest: vi.fn(),
}));

vi.mock('../services/analyticsService', () => ({
  getDashboardOverviewRequest: vi.fn(),
  getAnalyticsReportsRequest: vi.fn(),
}));

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

const EMPLOYEE_USER = {
  id: 'u4',
  name: 'Ananya Patel',
  email: 'employee@workboard.io',
  role: 'employee',
  isActive: true,
};

const NOTIFICATIONS_SAMPLE = [
  {
    id: 'n1',
    recipient: 'u4',
    type: 'task_assigned',
    title: 'Task Assigned to You',
    message: '[WB-1] "Implement Bell UI" has been assigned to you.',
    entityType: 'task',
    entityId: 't1',
    actionPath: '/tasks',
    isRead: false,
    createdAt: '2026-12-17T10:00:00.000Z',
  },
  {
    id: 'n2',
    recipient: 'u4',
    type: 'leave_approved',
    title: 'Leave Request Approved',
    message: 'Your annual leave request has been approved.',
    entityType: 'leave',
    entityId: 'l1',
    actionPath: '/leaves',
    isRead: true,
    createdAt: '2026-12-16T09:00:00.000Z',
  },
];

describe('Phase 8 Checkpoints 5, 7 & 11 — Notification Bell, Navigation & Responsive UI Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.getCurrentUserRequest.mockResolvedValue(EMPLOYEE_USER);
    analyticsService.getDashboardOverviewRequest.mockResolvedValue({
      scope: 'personal',
      hasEmployeeProfile: true,
      dateRange: { startDate: '2026-12-11', endDate: '2026-12-17', timezone: 'Asia/Kolkata' },
      attendance: {
        workDate: '2026-12-17',
        today: { hasCheckedIn: false, hasCheckedOut: false, status: null, workDurationMinutes: 0 },
        summary: { totalDays: 0, presentDays: 0, lateDays: 0, avgDurationMinutes: 0 },
      },
      leaves: { balances: [], statusCounts: {}, recentRequests: [] },
      tasks: { total: 0, completed: 0, activeCount: 0, workloadLimit: 5, utilizationPct: 0, upcomingDeadlines: [] },
      projects: { total: 0, items: [] },
      recentActivity: [],
    });
  });

  it('displays unread badge, opens notification panel, marks single/all read, deletes, and navigates cleanly', async () => {
    notificationService.getUnreadNotificationCountRequest.mockResolvedValue(1);
    notificationService.listNotificationsRequest.mockResolvedValue({
      data: NOTIFICATIONS_SAMPLE,
      meta: { page: 1, limit: 15, total: 2, totalPages: 1, unreadCount: 1 },
    });
    notificationService.markNotificationReadRequest.mockResolvedValue({
      notification: { ...NOTIFICATIONS_SAMPLE[0], isRead: true },
      unreadCount: 0,
    });
    notificationService.markAllNotificationsReadRequest.mockResolvedValue({
      modifiedCount: 1,
      unreadCount: 0,
    });
    notificationService.deleteNotificationRequest.mockResolvedValue({
      deletedId: 'n2',
      unreadCount: 0,
    });

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('1');
    });

    // Open dropdown panel
    fireEvent.click(screen.getByRole('button', { name: /Notifications \(1 unread\)/i }));

    await waitFor(() => {
      expect(screen.getByText('Task Assigned to You')).toBeInTheDocument();
      expect(screen.getByText('Leave Request Approved')).toBeInTheDocument();
    });

    // Mark single unread item read
    fireEvent.click(
      screen.getByRole('button', { name: 'Mark "Task Assigned to You" as read' })
    );
    await waitFor(() => {
      expect(notificationService.markNotificationReadRequest).toHaveBeenCalledWith('n1');
      expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();
    });

    // Delete read notification
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete "Leave Request Approved"' })
    );
    await waitFor(() => {
      expect(notificationService.deleteNotificationRequest).toHaveBeenCalledWith('n2');
      expect(screen.queryByText('Leave Request Approved')).not.toBeInTheDocument();
    });

    // Clicking notification navigates to actionPath (/tasks) and closes dropdown
    fireEvent.click(screen.getByText('Task Assigned to You'));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/tasks');
    });
  });

  it('supports unread filter, mark all read, empty state, and API error retry recovery', async () => {
    notificationService.getUnreadNotificationCountRequest.mockResolvedValue(1);
    notificationService.listNotificationsRequest
      .mockRejectedValueOnce({ status: 500, message: 'Notifications unavailable' })
      .mockResolvedValueOnce({
        data: [NOTIFICATIONS_SAMPLE[0]],
        meta: { page: 1, limit: 15, total: 1, totalPages: 1, unreadCount: 1 },
      })
      .mockResolvedValueOnce({
        data: [],
        meta: { page: 1, limit: 15, total: 0, totalPages: 1, unreadCount: 0 },
      });
    notificationService.markAllNotificationsReadRequest.mockResolvedValue({
      modifiedCount: 1,
      unreadCount: 0,
    });

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Notifications/i })).toBeInTheDocument();
    });

    // First open fails -> Retry recovers cleanly
    fireEvent.click(screen.getByRole('button', { name: /Notifications/i }));
    await waitFor(() => {
      expect(screen.getByText('Notifications unavailable')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('Task Assigned to You')).toBeInTheDocument();
    });

    // Mark all read clears badge
    fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }));
    await waitFor(() => {
      expect(notificationService.markAllNotificationsReadRequest).toHaveBeenCalled();
    });

    // Switch to Unread tab -> empty state rendered cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Unread' }));
    await waitFor(() => {
      expect(screen.getByText('No unread notifications.')).toBeInTheDocument();
    });
  });

  it('handles responsive mobile drawer toggle and keyboard Escape dismissal cleanly', async () => {
    notificationService.getUnreadNotificationCountRequest.mockResolvedValue(0);

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByLabelText('Mobile Navigation')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByLabelText('Mobile Navigation')).not.toBeInTheDocument();
    });
  });
});
