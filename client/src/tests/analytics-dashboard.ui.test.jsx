import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import * as authService from '../services/authService';
import * as analyticsService from '../services/analyticsService';

vi.mock('../services/authService', () => ({
  loginRequest: vi.fn(),
  logoutRequest: vi.fn(),
  getCurrentUserRequest: vi.fn(),
  listUsersRequest: vi.fn(),
  createUserRequest: vi.fn(),
  updateUserRoleRequest: vi.fn(),
  updateUserStatusRequest: vi.fn(),
}));

vi.mock('../services/analyticsService', () => ({
  getDashboardOverviewRequest: vi.fn(),
  getAnalyticsReportsRequest: vi.fn(),
  getWorkforceAnalyticsRequest: vi.fn(),
  getAttendanceAnalyticsRequest: vi.fn(),
  getLeaveAnalyticsRequest: vi.fn(),
  getProjectAnalyticsRequest: vi.fn(),
  getWorkloadAnalyticsRequest: vi.fn(),
}));

// Polyfill ResizeObserver for Recharts ResponsiveContainer in JSDOM
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

const ORG_DATA = {
  scope: 'organization',
  dateRange: { startDate: '2026-12-11', endDate: '2026-12-17', timezone: 'Asia/Kolkata' },
  employees: {
    total: 12,
    active: 11,
    inactive: 1,
    byDepartment: [
      { departmentId: 'd1', name: 'Engineering', code: 'ENG', count: 8, activeCount: 8 },
      { departmentId: 'd2', name: 'Human Resources', code: 'HR', count: 4, activeCount: 3 },
    ],
    byEmploymentType: [],
  },
  attendance: {
    workDate: '2026-12-17',
    timezone: 'Asia/Kolkata',
    lateCutoff: '09:30',
    presentToday: 8,
    lateToday: 2,
    checkedOutToday: 1,
    notCheckedInToday: 1,
    attendancePercentage: 91,
    trends: [
      { workDate: '2026-12-16', present: 9, late: 1, halfDay: 0, total: 10 },
      { workDate: '2026-12-17', present: 8, late: 2, halfDay: 0, total: 10 },
    ],
  },
  leaves: {
    pendingRequests: 3,
    onLeaveToday: 1,
    byStatus: { pending: 3, approved: 4, rejected: 1, cancelled: 0 },
    byType: [
      { leaveType: 'annual', count: 4, totalDays: 8 },
      { leaveType: 'sick', count: 2, totalDays: 3 },
    ],
  },
  projects: {
    total: 4,
    active: 2,
    completed: 1,
    overdue: 1,
    averageProgress: 65,
    byStatus: [
      { status: 'active', count: 2 },
      { status: 'completed', count: 1 },
      { status: 'planning', count: 1 },
    ],
    byPriority: [{ priority: 'high', count: 2 }],
  },
  tasks: {
    total: 20,
    completed: 8,
    overdue: 2,
    byStatus: [
      { status: 'todo', count: 5 },
      { status: 'in_progress', count: 4 },
      { status: 'in_review', count: 3 },
      { status: 'done', count: 8 },
    ],
    byPriority: [
      { priority: 'high', count: 6 },
      { priority: 'urgent', count: 2 },
    ],
  },
  workload: [
    {
      id: 'e4',
      employeeId: 'WB-004',
      fullName: 'Ananya Patel',
      designation: 'Full-Stack Developer',
      workloadLimit: 5,
      totalActiveTasks: 3,
      highUrgentTasks: 1,
      overdueTasks: 1,
      utilizationPct: 60,
      atOrOverLimit: false,
      onLeaveToday: false,
    },
  ],
  recentActivity: [
    {
      id: 'act1',
      action: 'PROJECT_CREATED',
      description: 'Created Core Platform',
      actorName: 'Aarav Sharma',
      project: { id: 'p1', projectCode: 'WB-CORE', name: 'Core Platform' },
      createdAt: '2026-12-17T09:00:00.000Z',
    },
  ],
};

const MANAGER_DATA = {
  ...ORG_DATA,
  scope: 'team',
  employees: { total: 3, active: 3, inactive: 0, byDepartment: [], byEmploymentType: [] },
  attendance: {
    ...ORG_DATA.attendance,
    presentToday: 2,
    lateToday: 0,
    notCheckedInToday: 1,
    attendancePercentage: 67,
  },
  leaves: { ...ORG_DATA.leaves, pendingRequests: 1, onLeaveToday: 0 },
  projects: {
    total: 1,
    active: 1,
    completed: 0,
    overdue: 0,
    averageProgress: 45,
    items: [
      {
        id: 'p1',
        name: 'Team Sprint',
        projectCode: 'ENG-1',
        status: 'active',
        priority: 'high',
        progress: 45,
        endDate: '2027-01-30T00:00:00.000Z',
      },
    ],
  },
  tasks: { ...ORG_DATA.tasks, total: 5, overdue: 1 },
  workload: [
    {
      id: 'e4',
      employeeId: 'WB-004',
      fullName: 'Ananya Patel',
      checkedInToday: true,
      attendanceStatusToday: 'present',
      totalActiveTasks: 2,
      workloadLimit: 5,
      overdueTasks: 1,
      onLeaveToday: false,
    },
  ],
};

const EMPLOYEE_DATA = {
  scope: 'personal',
  hasEmployeeProfile: true,
  dateRange: { startDate: '2026-12-11', endDate: '2026-12-17', timezone: 'Asia/Kolkata' },
  attendance: {
    workDate: '2026-12-17',
    timezone: 'Asia/Kolkata',
    lateCutoff: '09:30',
    today: {
      hasCheckedIn: true,
      hasCheckedOut: false,
      status: 'present',
      checkInAt: '2026-12-17T03:45:00.000Z',
      checkOutAt: null,
      workDurationMinutes: 0,
    },
    summary: {
      totalDays: 5,
      presentDays: 4,
      lateDays: 1,
      avgDurationMinutes: 480,
    },
  },
  leaves: {
    year: 2026,
    balances: [
      { leaveType: 'annual', allocated: 18, used: 2, pending: 1, remaining: 16 },
    ],
    statusCounts: { pending: 1, approved: 1, rejected: 0, cancelled: 0 },
    recentRequests: [
      {
        id: 'l1',
        leaveType: 'annual',
        startDate: '2026-12-22T00:00:00.000Z',
        endDate: '2026-12-22T00:00:00.000Z',
        totalDays: 1,
        status: 'pending',
      },
    ],
  },
  tasks: {
    total: 4,
    completed: 1,
    activeCount: 3,
    overdue: 1,
    workloadLimit: 5,
    upcomingDeadlines: [
      {
        id: 't1',
        title: 'Finalize Analytics Charts',
        status: 'in_progress',
        priority: 'high',
        dueDate: '2026-12-19T00:00:00.000Z',
        isOverdue: false,
        project: { id: 'p1', name: 'Team Sprint', projectCode: 'ENG-1' },
      },
    ],
  },
  projects: {
    total: 1,
    items: [
      {
        id: 'p1',
        name: 'Team Sprint',
        projectCode: 'ENG-1',
        progress: 45,
        status: 'active',
        endDate: '2027-01-30T00:00:00.000Z',
      },
    ],
  },
  recentActivity: ORG_DATA.recentActivity,
};

describe('Phase 7 Frontend Role-Based Dashboards & Reports UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Admin Organization Dashboard with real metrics, charts, workload table, and navigation links', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Aarav Sharma',
      email: 'admin@workboard.io',
      role: 'admin',
      isActive: true,
    });
    analyticsService.getDashboardOverviewRequest.mockResolvedValueOnce(ORG_DATA);

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Total Employees')).toBeInTheDocument();
      expect(screen.getByText('12')).toBeInTheDocument();
      expect(screen.getByText('91%')).toBeInTheDocument();
      expect(screen.getByText('2 Active')).toBeInTheDocument();
      expect(screen.getByText('Ananya Patel')).toBeInTheDocument();
      expect(screen.getByText('Department Distribution')).toBeInTheDocument();
      expect(screen.getByText('Attendance Trends')).toBeInTheDocument();
    });
  });

  it('renders Manager Team Dashboard scoped strictly to direct reports and managed projects', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u3',
      name: 'Rohan Verma',
      email: 'manager@workboard.io',
      role: 'manager',
      employee: 'e3',
      isActive: true,
    });
    analyticsService.getDashboardOverviewRequest.mockResolvedValueOnce(MANAGER_DATA);

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Direct Report Team')).toBeInTheDocument();
      expect(screen.getByText('67%')).toBeInTheDocument();
      expect(screen.getByText('Pending Team Leaves')).toBeInTheDocument();
      expect(screen.getByText('Team Sprint (ENG-1)')).toBeInTheDocument();
    });
    expect(screen.queryByText('Total Employees')).not.toBeInTheDocument();
  });

  it('renders Employee Personal Dashboard with personal metrics and blocks Employee from /reports', async () => {
    authService.getCurrentUserRequest.mockResolvedValue({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });
    analyticsService.getDashboardOverviewRequest.mockResolvedValueOnce(EMPLOYEE_DATA);

    renderAt('/dashboard');

    await waitFor(() => {
      expect(screen.getByText("Today's Attendance")).toBeInTheDocument();
      expect(screen.getByText('16 / 18d')).toBeInTheDocument();
      expect(screen.getByText('3 / 5')).toBeInTheDocument();
      expect(screen.getByText('Finalize Analytics Charts')).toBeInTheDocument();
    });

    renderAt('/reports');
    await waitFor(() => {
      expect(screen.getByText('403 – Access Denied')).toBeInTheDocument();
    });
  });

  it('renders Reports page with Recharts panels, date filter validation, API error recovery, and refetching', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u2',
      name: 'Priya Nair',
      email: 'hr@workboard.io',
      role: 'hr',
      isActive: true,
    });

    analyticsService.getAnalyticsReportsRequest
      .mockRejectedValueOnce({ status: 500, message: 'Aggregation timeout' })
      .mockResolvedValue(ORG_DATA);

    renderAt('/reports');

    await waitFor(() => {
      expect(screen.getByText('Aggregation timeout')).toBeInTheDocument();
    });

    // Retry loads full Recharts reports view
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.getByText('Department Distribution')).toBeInTheDocument();
      expect(screen.getByText('Attendance Trends')).toBeInTheDocument();
      expect(screen.getByText('Leave Statistics by Type')).toBeInTheDocument();
      expect(screen.getByText('Project Status Distribution')).toBeInTheDocument();
      expect(screen.getByText('Task Status & Priority')).toBeInTheDocument();
      expect(screen.getByText('Employee Active Workload vs Limit')).toBeInTheDocument();
    });

    // Client-side inverted date range rejected before API request
    fireEvent.change(screen.getByLabelText('Start Date'), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByLabelText('End Date'), {
      target: { value: '2026-12-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Start date must be on or before end date.')
      ).toBeInTheDocument();
    });

    // Valid date range calls API cleanly
    fireEvent.change(screen.getByLabelText('Start Date'), {
      target: { value: '2026-12-11' },
    });
    fireEvent.change(screen.getByLabelText('End Date'), {
      target: { value: '2026-12-17' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply/i }));

    await waitFor(() => {
      expect(analyticsService.getAnalyticsReportsRequest).toHaveBeenCalledWith({
        startDate: '2026-12-11',
        endDate: '2026-12-17',
      });
    });
  });
});
