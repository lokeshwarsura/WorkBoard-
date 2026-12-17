import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import App from '../App';
import * as authService from '../services/authService';
import * as attendanceService from '../services/attendanceService';
import * as leaveService from '../services/leaveService';
import * as employeeService from '../services/employeeService';
import * as departmentService from '../services/departmentService';

vi.mock('../services/authService', () => ({
  loginRequest: vi.fn(),
  logoutRequest: vi.fn(),
  getCurrentUserRequest: vi.fn(),
  listUsersRequest: vi.fn(),
  createUserRequest: vi.fn(),
  updateUserRoleRequest: vi.fn(),
  updateUserStatusRequest: vi.fn(),
}));

vi.mock('../services/attendanceService', () => ({
  checkInRequest: vi.fn(),
  checkOutRequest: vi.fn(),
  getMyTodayAttendanceRequest: vi.fn(),
  getMyAttendanceRequest: vi.fn(),
  listAttendanceRequest: vi.fn(),
  getAttendanceByIdRequest: vi.fn(),
}));

vi.mock('../services/leaveService', () => ({
  applyLeaveRequest: vi.fn(),
  getLeaveBalancesRequest: vi.fn(),
  getMyLeavesRequest: vi.fn(),
  listLeavesRequest: vi.fn(),
  getLeaveByIdRequest: vi.fn(),
  approveLeaveRequest: vi.fn(),
  rejectLeaveRequest: vi.fn(),
  cancelLeaveRequest: vi.fn(),
}));

vi.mock('../services/employeeService', () => ({
  listEmployeesRequest: vi.fn(),
  getMyEmployeeProfileRequest: vi.fn(),
  getEmployeeByIdRequest: vi.fn(),
  createEmployeeRequest: vi.fn(),
  updateEmployeeRequest: vi.fn(),
  updateEmployeeStatusRequest: vi.fn(),
  deleteEmployeeRequest: vi.fn(),
}));

vi.mock('../services/departmentService', () => ({
  listDepartmentsRequest: vi.fn(),
  getDepartmentByIdRequest: vi.fn(),
  createDepartmentRequest: vi.fn(),
  updateDepartmentRequest: vi.fn(),
  updateDepartmentStatusRequest: vi.fn(),
  deleteDepartmentRequest: vi.fn(),
}));

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

const SAMPLE_BALANCES = [
  {
    leaveType: 'annual',
    year: 2026,
    allocated: 18,
    used: 2,
    pending: 1,
    remaining: 16,
    availableAfterPending: 15,
    isCapped: true,
  },
  {
    leaveType: 'sick',
    year: 2026,
    allocated: 10,
    used: 0,
    pending: 0,
    remaining: 10,
    availableAfterPending: 10,
    isCapped: true,
  },
  {
    leaveType: 'casual',
    year: 2026,
    allocated: 8,
    used: 1,
    pending: 0,
    remaining: 7,
    availableAfterPending: 7,
    isCapped: true,
  },
  {
    leaveType: 'unpaid',
    year: 2026,
    allocated: null,
    used: 0,
    pending: 0,
    remaining: null,
    availableAfterPending: null,
    isCapped: false,
  },
  {
    leaveType: 'other',
    year: 2026,
    allocated: null,
    used: 0,
    pending: 0,
    remaining: null,
    availableAfterPending: null,
    isCapped: false,
  },
];

describe('Phase 5 Frontend Attendance & Leave Management UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    departmentService.listDepartmentsRequest.mockResolvedValue({
      data: [{ id: 'd1', name: 'Engineering', code: 'ENG' }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    employeeService.listEmployeesRequest.mockResolvedValue({
      data: [
        {
          id: 'e4',
          employeeId: 'WB-004',
          fullName: 'Ananya Patel',
          designation: 'Full-Stack Developer',
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
  });

  it('displays today attendance, performs check-in & check-out, surfaces errors, and hides team tab for Employee role', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });

    attendanceService.getMyTodayAttendanceRequest.mockResolvedValueOnce({
      workDate: '2026-12-17',
      timezone: 'Asia/Kolkata',
      lateCutoff: '09:30',
      hasEmployeeProfile: true,
      attendance: null,
    });

    attendanceService.getMyAttendanceRequest.mockResolvedValue({
      data: [
        {
          id: 'att-prev',
          workDate: '2026-12-16',
          checkInAt: '2026-12-16T03:50:00.000Z',
          checkOutAt: '2026-12-16T12:20:00.000Z',
          workDurationMinutes: 510,
          status: 'present',
          notes: 'Sprint day',
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    attendanceService.checkInRequest.mockResolvedValueOnce({
      id: 'att-today',
      workDate: '2026-12-17',
      checkInAt: '2026-12-17T03:45:00.000Z',
      checkOutAt: null,
      workDurationMinutes: 0,
      status: 'present',
      notes: 'Remote check-in',
    });

    attendanceService.checkOutRequest.mockResolvedValueOnce({
      id: 'att-today',
      workDate: '2026-12-17',
      checkInAt: '2026-12-17T03:45:00.000Z',
      checkOutAt: '2026-12-17T12:15:00.000Z',
      workDurationMinutes: 510,
      status: 'present',
      notes: 'Remote check-in | Check-out: Wrapped sprint',
    });

    renderAt('/attendance');

    await waitFor(() => {
      expect(screen.getByText('Attendance Management')).toBeInTheDocument();
      expect(screen.getByText('Not Checked In')).toBeInTheDocument();
    });

    // Employee role must NOT see Team or Organization tabs
    expect(screen.queryByText('Team Attendance')).not.toBeInTheDocument();
    expect(screen.queryByText('Organization Attendance')).not.toBeInTheDocument();

    // Check in
    fireEvent.change(screen.getByLabelText('Attendance note'), {
      target: { value: 'Remote check-in' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Check In/i }));

    await waitFor(() => {
      expect(attendanceService.checkInRequest).toHaveBeenCalledWith({
        notes: 'Remote check-in',
      });
      expect(screen.getByRole('button', { name: /Check Out/i })).toBeInTheDocument();
    });

    // Check out
    fireEvent.click(screen.getByRole('button', { name: /Check Out/i }));

    await waitFor(() => {
      expect(attendanceService.checkOutRequest).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Completed for Today')).toBeInTheDocument();
    });

    // Filter triggers API query cleanly
    fireEvent.change(screen.getByLabelText('Filter by attendance status'), {
      target: { value: 'late' },
    });

    await waitFor(() => {
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'late' })
      );
    });
  });

  it('shows API error alerts safely when attendance check-in fails', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });

    attendanceService.getMyTodayAttendanceRequest.mockResolvedValueOnce({
      workDate: '2026-12-17',
      timezone: 'Asia/Kolkata',
      lateCutoff: '09:30',
      hasEmployeeProfile: true,
      attendance: null,
    });
    attendanceService.getMyAttendanceRequest.mockResolvedValueOnce({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    attendanceService.checkInRequest.mockRejectedValueOnce({
      status: 409,
      message: 'Attendance already checked in for 2026-12-17',
    });

    renderAt('/attendance');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Check In/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Check In/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Attendance already checked in for 2026-12-17')
      ).toBeInTheDocument();
    });
  });

  it('renders Manager Team Attendance tab and Leave approval queue with Approve action', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u3',
      name: 'Rohan Verma',
      email: 'manager@workboard.io',
      role: 'manager',
      employee: 'e2',
      isActive: true,
    });

    leaveService.getLeaveBalancesRequest.mockResolvedValue({
      year: 2026,
      employeeId: 'e2',
      balances: SAMPLE_BALANCES,
    });

    leaveService.getMyLeavesRequest.mockResolvedValue({
      data: [
        {
          id: 'my-l1',
          employee: { id: 'e2', fullName: 'Rohan Verma', employeeId: 'WB-003' },
          leaveType: 'annual',
          startDate: '2026-12-22T00:00:00.000Z',
          endDate: '2026-12-23T00:00:00.000Z',
          totalDays: 2,
          reason: 'Holiday break',
          status: 'pending',
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    leaveService.listLeavesRequest.mockResolvedValue({
      data: [
        {
          id: 'team-l1',
          employee: {
            id: 'e4',
            fullName: 'Ananya Patel',
            employeeId: 'WB-004',
            department: { id: 'd1', name: 'Engineering' },
          },
          leaveType: 'sick',
          startDate: '2026-12-18T00:00:00.000Z',
          endDate: '2026-12-19T00:00:00.000Z',
          totalDays: 2,
          reason: 'Fever and rest',
          status: 'pending',
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    leaveService.approveLeaveRequest.mockResolvedValueOnce({
      id: 'team-l1',
      status: 'approved',
      reviewComment: 'Approved by manager',
    });

    renderAt('/leaves');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Leave Management' })
      ).toBeInTheDocument();
      expect(screen.getByText('2026 Leave Balances')).toBeInTheDocument();
      expect(screen.getByText('Holiday break')).toBeInTheDocument();
    });

    // Switch to Team Approvals tab
    fireEvent.click(screen.getByRole('button', { name: /Team Approvals/i }));

    await waitFor(() => {
      expect(screen.getByText('Ananya Patel')).toBeInTheDocument();
      expect(screen.getByText('Fever and rest')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Approve/i }));

    await waitFor(() => {
      expect(screen.getByText('Approve Leave Request')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Review Remarks/i), {
      target: { value: 'Approved by manager' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Approval/i }));

    await waitFor(() => {
      expect(leaveService.approveLeaveRequest).toHaveBeenCalledWith(
        'team-l1',
        'Approved by manager'
      );
    });
  });

  it('allows Employee to apply for leave and cancel a pending leave request', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });

    leaveService.getLeaveBalancesRequest.mockResolvedValue({
      year: 2026,
      employeeId: 'e4',
      balances: SAMPLE_BALANCES,
    });

    leaveService.getMyLeavesRequest
      .mockResolvedValueOnce({
        data: [],
        meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
      })
      .mockResolvedValue({
        data: [
          {
            id: 'l-new',
            employee: { id: 'e4', fullName: 'Ananya Patel', employeeId: 'WB-004' },
            leaveType: 'casual',
            startDate: '2026-12-28T00:00:00.000Z',
            endDate: '2026-12-29T00:00:00.000Z',
            totalDays: 2,
            reason: 'Family event out of town',
            status: 'pending',
          },
        ],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });

    leaveService.applyLeaveRequest.mockResolvedValueOnce({
      leaveRequest: {
        id: 'l-new',
        leaveType: 'casual',
        totalDays: 2,
        status: 'pending',
      },
      balances: SAMPLE_BALANCES,
    });

    leaveService.cancelLeaveRequest.mockResolvedValueOnce({
      leaveRequest: { id: 'l-new', status: 'cancelled' },
      balances: SAMPLE_BALANCES,
    });

    renderAt('/leaves');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Apply Leave/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Apply Leave/i }));

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Leave Type'), {
      target: { value: 'casual' },
    });
    fireEvent.change(within(dialog).getByLabelText('Start Date'), {
      target: { value: '2026-12-28' },
    });
    fireEvent.change(within(dialog).getByLabelText('End Date'), {
      target: { value: '2026-12-29' },
    });
    fireEvent.change(within(dialog).getByLabelText('Reason'), {
      target: { value: 'Family event out of town' },
    });

    expect(
      within(dialog).getByText('Total duration: 2 calendar day(s)')
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Submit Request/i }));

    await waitFor(() => {
      expect(leaveService.applyLeaveRequest).toHaveBeenCalledWith({
        leaveType: 'casual',
        startDate: '2026-12-28',
        endDate: '2026-12-29',
        reason: 'Family event out of town',
      });
      expect(screen.getByText('Family event out of town')).toBeInTheDocument();
    });

    // Cancel pending leave via ConfirmModal
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    await waitFor(() => {
      expect(screen.getByText('Cancel Leave Request')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Leave' }));

    await waitFor(() => {
      expect(leaveService.cancelLeaveRequest).toHaveBeenCalledWith('l-new');
    });
  });

  it('separates Approval Queue and Organization Oversight for Admin and hides Approve/Reject when canReview is false', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Lokeshwar Sura',
      email: 'admin@workboard.io',
      role: 'admin',
      employee: 'e1',
      isActive: true,
    });

    leaveService.getLeaveBalancesRequest.mockResolvedValue({
      year: 2026,
      employeeId: 'e1',
      balances: SAMPLE_BALANCES,
    });
    leaveService.getMyLeavesRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    leaveService.listLeavesRequest.mockImplementation(async ({ scope }) => {
      if (scope === 'oversight') {
        return {
          data: [
            {
              id: 'ov-1',
              employee: {
                id: 'e4',
                fullName: 'Ananya Patel',
                employeeId: 'WB-004',
                role: 'employee',
                department: { id: 'd1', name: 'Engineering' },
              },
              leaveType: 'annual',
              startDate: '2026-12-01T00:00:00.000Z',
              endDate: '2026-12-02T00:00:00.000Z',
              totalDays: 2,
              reason: 'Manager approved leave',
              status: 'approved',
              canReview: false,
              requiredApprover: 'Reporting Manager',
            },
          ],
          meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
        };
      }
      return {
        data: [
          {
            id: 'ap-hr-1',
            employee: {
              id: 'e2',
              fullName: 'Priya Nair',
              employeeId: 'WB-002',
              role: 'hr',
              department: { id: 'd2', name: 'Human Resources' },
            },
            leaveType: 'sick',
            startDate: '2026-12-20T00:00:00.000Z',
            endDate: '2026-12-20T00:00:00.000Z',
            totalDays: 1,
            reason: 'Clinic visit',
            status: 'pending',
            canReview: true,
            requiredApprover: 'Admin',
          },
          {
            id: 'ap-admin-self',
            employee: {
              id: 'e1',
              fullName: 'Lokeshwar Sura',
              employeeId: 'WB-001',
              role: 'admin',
              department: { id: 'd1', name: 'Engineering' },
            },
            leaveType: 'casual',
            startDate: '2026-12-22T00:00:00.000Z',
            endDate: '2026-12-22T00:00:00.000Z',
            totalDays: 1,
            reason: 'Admin self-approval leave',
            status: 'pending',
            canReview: true,
            requiredApprover: 'Admin',
          },
        ],
        meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
      };
    });

    renderAt('/leaves');

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Approval Queue/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Organization Oversight/i })
      ).toBeInTheDocument();
    });

    // Approval Queue loads scope='approvals' and shows Approve/Reject for HR leave AND Admin self-approval leave
    fireEvent.click(screen.getByRole('button', { name: /Approval Queue/i }));
    await waitFor(() => {
      expect(leaveService.listLeavesRequest).toHaveBeenCalledWith(
        expect.objectContaining({ scope: 'approvals' })
      );
      expect(screen.getByText('Priya Nair')).toBeInTheDocument();
      expect(screen.getByText('Admin self-approval leave')).toBeInTheDocument();
      expect(
        screen.getAllByRole('button', { name: /Approve/i })
      ).toHaveLength(2);
    });

    // Organization Oversight loads scope='oversight' and never displays Approve/Reject buttons
    fireEvent.click(
      screen.getByRole('button', { name: /Organization Oversight/i })
    );
    await waitFor(() => {
      expect(leaveService.listLeavesRequest).toHaveBeenCalledWith(
        expect.objectContaining({ scope: 'oversight' })
      );
      expect(screen.getByText('Ananya Patel')).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /Approve/i })
    ).not.toBeInTheDocument();
  });
});
