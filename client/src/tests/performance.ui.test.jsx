import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import App from '../App';
import * as authService from '../services/authService';
import * as departmentService from '../services/departmentService';
import * as employeeService from '../services/employeeService';
import * as attendanceService from '../services/attendanceService';
import * as leaveService from '../services/leaveService';
import * as projectService from '../services/projectService';
import * as taskService from '../services/taskService';
import * as notificationService from '../services/notificationService';

vi.mock('../services/authService', () => ({
  loginRequest: vi.fn(),
  logoutRequest: vi.fn(),
  getCurrentUserRequest: vi.fn(),
  listUsersRequest: vi.fn(),
  createUserRequest: vi.fn(),
  updateUserRoleRequest: vi.fn(),
  updateUserStatusRequest: vi.fn(),
  deleteUserRequest: vi.fn(),
}));

vi.mock('../services/departmentService', () => ({
  listDepartmentsRequest: vi.fn(),
  getDepartmentByIdRequest: vi.fn(),
  createDepartmentRequest: vi.fn(),
  updateDepartmentRequest: vi.fn(),
  updateDepartmentStatusRequest: vi.fn(),
  deleteDepartmentRequest: vi.fn(),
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
  approveLeaveRequest: vi.fn(),
  cancelLeaveRequest: vi.fn(),
  getLeaveBalancesRequest: vi.fn(),
  getMyLeavesRequest: vi.fn(),
  listLeavesRequest: vi.fn(),
  rejectLeaveRequest: vi.fn(),
}));

vi.mock('../services/projectService', () => ({
  listProjectsRequest: vi.fn(),
  listMyProjectsRequest: vi.fn(),
  getProjectByIdRequest: vi.fn(),
  createProjectRequest: vi.fn(),
  updateProjectRequest: vi.fn(),
  updateProjectStatusRequest: vi.fn(),
  deleteProjectRequest: vi.fn(),
  listProjectMembersRequest: vi.fn(),
  getAssigneeInsightsRequest: vi.fn(),
  addProjectMemberRequest: vi.fn(),
  removeProjectMemberRequest: vi.fn(),
  listProjectActivityRequest: vi.fn(),
}));

vi.mock('../services/taskService', () => ({
  listTasksRequest: vi.fn(),
  listProjectTasksRequest: vi.fn(),
  getTaskByIdRequest: vi.fn(),
  createTaskRequest: vi.fn(),
  updateTaskRequest: vi.fn(),
  updateTaskStatusRequest: vi.fn(),
  deleteTaskRequest: vi.fn(),
  getTaskCommentsRequest: vi.fn(),
  addTaskCommentRequest: vi.fn(),
  getTaskActivityRequest: vi.fn(),
}));

vi.mock('../services/notificationService', () => ({
  listNotificationsRequest: vi.fn(),
  getUnreadNotificationCountRequest: vi.fn(),
  markNotificationReadRequest: vi.fn(),
  markAllNotificationsReadRequest: vi.fn(),
  deleteNotificationRequest: vi.fn(),
}));

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

const ADMIN_USER = {
  id: 'u1',
  name: 'Aarav Sharma',
  email: 'admin@workboard.io',
  role: 'admin',
  employee: 'e1',
  isActive: true,
  isProtected: true,
};

describe('Frontend Performance Optimizations & Request Reduction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notificationService.getUnreadNotificationCountRequest.mockResolvedValue(0);
    departmentService.listDepartmentsRequest.mockResolvedValue({
      data: [{ id: 'd1', name: 'Engineering', code: 'ENG', isActive: true }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    employeeService.listEmployeesRequest.mockResolvedValue({
      data: [
        {
          id: 'e1',
          employeeId: 'WB-001',
          fullName: 'Aarav Sharma',
          designation: 'VP Operations',
          employmentStatus: 'active',
        },
      ],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces UsersPage search input and defers manager lookup until Add User opens', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce(ADMIN_USER);
    authService.listUsersRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });

    renderAt('/users');

    await waitFor(() => {
      expect(authService.listUsersRequest).toHaveBeenCalledTimes(1);
    });
    expect(employeeService.listEmployeesRequest).not.toHaveBeenCalled();

    const searchInput = screen.getByPlaceholderText(
      /Search by name, email, employee ID, or designation/i
    );

    vi.useFakeTimers();
    fireEvent.change(searchInput, { target: { value: 'a' } });
    fireEvent.change(searchInput, { target: { value: 'aa' } });
    fireEvent.change(searchInput, { target: { value: 'aarav' } });

    expect(authService.listUsersRequest).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(320);
      await Promise.resolve();
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(authService.listUsersRequest).toHaveBeenCalledTimes(2);
      expect(authService.listUsersRequest).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'aarav', page: 1 })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Add User/i }));
    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledTimes(1);
    });
  });

  it('defers AttendancePage team dropdown fetches and avoids double fetch when changing filter from page 2', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce(ADMIN_USER);
    attendanceService.getMyTodayAttendanceRequest.mockResolvedValue({
      workDate: '2026-12-19',
      timezone: 'Asia/Kolkata',
      lateCutoff: '09:30',
      hasEmployeeProfile: true,
      attendance: null,
    });
    attendanceService.getMyAttendanceRequest.mockImplementation(({ page = 1 }) =>
      Promise.resolve({
        data: [
          {
            id: `att-${page}`,
            workDate: '2026-12-18',
            checkInAt: '2026-12-18T03:50:00.000Z',
            checkOutAt: null,
            workDurationMinutes: 0,
            status: 'present',
          },
        ],
        meta: { page, limit: 10, total: 20, totalPages: 2 },
      })
    );
    attendanceService.listAttendanceRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });

    renderAt('/attendance');

    await waitFor(() => {
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenCalledTimes(1);
    });

    // Deferred on My Attendance tab
    expect(departmentService.listDepartmentsRequest).not.toHaveBeenCalled();
    expect(employeeService.listEmployeesRequest).not.toHaveBeenCalled();

    // Move to page 2
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenCalledTimes(2);
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 })
      );
    });

    // Changing status filter on page 2 should issue ONLY 1 request for page 1 (not 2 requests)
    fireEvent.change(screen.getByLabelText('Filter by attendance status'), {
      target: { value: 'late' },
    });

    await waitFor(() => {
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenCalledTimes(3);
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, status: 'late' })
      );
    });

    // Opening Team/Org tab loads department & employee options once
    fireEvent.click(screen.getByRole('button', { name: 'Organization Attendance' }));
    await waitFor(() => {
      expect(departmentService.listDepartmentsRequest).toHaveBeenCalledTimes(1);
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledTimes(1);
    });
  });

  it('defers ProjectDetailPage option dropdowns until Members tab or Edit Project modal opens', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce(ADMIN_USER);
    projectService.getProjectByIdRequest.mockResolvedValue({
      id: 'p1',
      name: 'WorkBoard Core',
      projectCode: 'WB-1',
      status: 'active',
      priority: 'high',
      progress: 50,
      owner: { id: 'e1', fullName: 'Aarav Sharma', employeeId: 'WB-001' },
      department: { id: 'd1', name: 'Engineering', code: 'ENG' },
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-12-31T00:00:00.000Z',
      canManage: true,
      allowedNextStatuses: ['completed', 'on_hold'],
    });
    projectService.listProjectMembersRequest.mockResolvedValue([]);
    taskService.listProjectTasksRequest.mockResolvedValue({ data: [], meta: { total: 0 } });
    projectService.listProjectActivityRequest.mockResolvedValue({ data: [] });

    renderAt('/projects/p1');

    await waitFor(() => {
      expect(screen.getByText('WorkBoard Core')).toBeInTheDocument();
    });

    expect(departmentService.listDepartmentsRequest).not.toHaveBeenCalled();
    expect(employeeService.listEmployeesRequest).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Members \(0\)/i }));
    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledTimes(1);
    });
    expect(departmentService.listDepartmentsRequest).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Edit Project/i }));
    await waitFor(() => {
      expect(departmentService.listDepartmentsRequest).toHaveBeenCalledTimes(1);
    });
  });

  it('reuses preloaded departments inside EmployeeFormModal without duplicate fetch', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce(ADMIN_USER);
    employeeService.listEmployeesRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });

    renderAt('/employees');

    await waitFor(() => {
      expect(departmentService.listDepartmentsRequest).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Employee/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      // EmployeeFormModal still loads active managers list, NOT duplicate departments list
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledTimes(2);
    });

    expect(departmentService.listDepartmentsRequest).toHaveBeenCalledTimes(1);
  });

  it('retries AttendancePage team dropdown fetch after a failed request', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce(ADMIN_USER);
    attendanceService.getMyTodayAttendanceRequest.mockResolvedValue({
      workDate: '2026-12-19',
      timezone: 'Asia/Kolkata',
      lateCutoff: '09:30',
      hasEmployeeProfile: true,
      attendance: null,
    });
    attendanceService.getMyAttendanceRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    attendanceService.listAttendanceRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    departmentService.listDepartmentsRequest
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: [{ id: 'd1', name: 'Engineering', code: 'ENG', isActive: true }],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      });

    renderAt('/attendance');

    await waitFor(() => {
      expect(attendanceService.getMyAttendanceRequest).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Organization Attendance' }));
    await waitFor(() => {
      expect(departmentService.listDepartmentsRequest).toHaveBeenCalledTimes(1);
    });

    // Switch away and return to retry after failed dropdown fetch
    fireEvent.click(screen.getByRole('button', { name: 'My Attendance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Organization Attendance' }));

    await waitFor(() => {
      expect(departmentService.listDepartmentsRequest).toHaveBeenCalledTimes(2);
    });
  });

  it('retries LeavesPage review dropdown fetch after a failed request', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce(ADMIN_USER);
    leaveService.getLeaveBalancesRequest.mockResolvedValue([]);
    leaveService.getMyLeavesRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    leaveService.listLeavesRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });
    employeeService.listEmployeesRequest
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: [
          {
            id: 'e1',
            employeeId: 'WB-001',
            fullName: 'Aarav Sharma',
            designation: 'VP Operations',
            employmentStatus: 'active',
          },
        ],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      });

    renderAt('/leaves');

    await waitFor(() => {
      expect(leaveService.getMyLeavesRequest).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Approval Queue' }));
    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'My Leaves' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approval Queue' }));

    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledTimes(2);
    });
  });
});
