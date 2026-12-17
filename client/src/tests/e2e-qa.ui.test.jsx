import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import KanbanBoardView from '../components/projects/KanbanBoardView';
import * as authService from '../services/authService';
import * as healthService from '../services/healthService';
import * as attendanceService from '../services/attendanceService';
import * as leaveService from '../services/leaveService';
import * as departmentService from '../services/departmentService';
import * as employeeService from '../services/employeeService';
import * as taskService from '../services/taskService';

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

vi.mock('../services/healthService', () => ({
  fetchHealthStatus: vi.fn(),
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

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

describe('Phase 9 End-to-End QA UI Regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    departmentService.listDepartmentsRequest.mockResolvedValue({
      data: [{ id: 'd1', name: 'Engineering', code: 'ENG' }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    employeeService.listEmployeesRequest.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 },
    });
  });

  it('displays updated WorkBoard v1.0 release badge on SystemStatusPage without stale phase label', async () => {
    authService.getCurrentUserRequest.mockRejectedValue(new Error('Unauth'));
    healthService.fetchHealthStatus.mockResolvedValue({
      success: true,
      data: {
        service: 'WorkBoard API',
        environment: 'test',
        uptimeSeconds: 120,
        database: { status: 'connected', name: 'workboard', replicaSet: true },
        companyPolicy: { timezone: 'Asia/Kolkata', attendanceLateCutoff: '09:30' },
        timestamp: '2026-12-17T12:00:00.000Z',
      },
    });

    renderAt('/status');

    await waitFor(() => {
      expect(screen.getByText('WorkBoard v1.0')).toBeInTheDocument();
    });
    expect(screen.queryByText('Phase 2 Foundation')).not.toBeInTheDocument();
  });

  it('prevents Employees from moving completed (Done) Kanban tasks while keeping In Progress tasks movable', () => {
    const tasks = [
      {
        id: 't-done',
        title: 'Closed Audit Task',
        status: 'done',
        priority: 'high',
        assignee: { id: 'e4', fullName: 'Ananya Patel' },
      },
      {
        id: 't-open',
        title: 'Open UI Task',
        status: 'in_progress',
        priority: 'medium',
        assignee: { id: 'e4', fullName: 'Ananya Patel' },
      },
    ];

    const { rerender } = render(
      <KanbanBoardView
        tasks={tasks}
        currentUser={{ id: 'u4', role: 'employee', employee: 'e4' }}
        canManageProject={false}
      />
    );

    expect(
      screen.queryByLabelText('Move status for Closed Audit Task')
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText('Move status for Open UI Task')
    ).toBeInTheDocument();

    rerender(
      <KanbanBoardView
        tasks={tasks}
        currentUser={{ id: 'u3', role: 'manager', employee: 'e3' }}
        canManageProject
      />
    );
    expect(
      screen.getByLabelText('Move status for Closed Audit Task')
    ).toBeInTheDocument();
  });

  it('automatically switches unlinked Admins to Team views on AttendancePage when /me reports no employee profile', async () => {
    authService.getCurrentUserRequest.mockResolvedValue({
      id: 'u-admin',
      name: 'Unlinked Admin',
      email: 'unlinked.admin@workboard.io',
      role: 'admin',
      employee: null,
      isActive: true,
    });
    attendanceService.getMyTodayAttendanceRequest.mockResolvedValue({
      workDate: '2026-12-17',
      timezone: 'Asia/Kolkata',
      lateCutoff: '09:30',
      hasEmployeeProfile: false,
      attendance: null,
    });
    attendanceService.getMyAttendanceRequest.mockRejectedValue({
      status: 403,
      errorCode: 'EMPLOYEE_PROFILE_REQUIRED',
      message: 'An active linked employee profile is required for attendance operations',
    });
    attendanceService.listAttendanceRequest.mockResolvedValue({
      data: [
        {
          id: 'att1',
          workDate: '2026-12-17',
          status: 'present',
          checkInAt: '2026-12-17T03:45:00.000Z',
          checkOutAt: null,
          workDurationMinutes: 0,
          employee: {
            id: 'e4',
            employeeId: 'WB-004',
            fullName: 'Ananya Patel',
            designation: 'Developer',
          },
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    renderAt('/attendance');

    await waitFor(() => {
      expect(attendanceService.listAttendanceRequest).toHaveBeenCalled();
      expect(screen.getByText('Ananya Patel')).toBeInTheDocument();
    });
    expect(
      screen.queryByText(
        /An active linked employee profile is required for attendance operations/i
      )
    ).not.toBeInTheDocument();
  });

  it('shows read-only completion message to Employees viewing Done task in TaskDetailDrawer', async () => {
    authService.getCurrentUserRequest.mockResolvedValue({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });
    taskService.listTasksRequest.mockResolvedValue({
      data: [
        {
          id: 't1',
          title: 'Finalized Security Checklist',
          status: 'done',
          priority: 'high',
          dueDate: null,
          isOverdue: false,
          project: { id: 'p1', name: 'WorkBoard Core', projectCode: 'WB-CORE' },
          assignee: { id: 'e4', fullName: 'Ananya Patel' },
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
    taskService.getTaskByIdRequest.mockResolvedValue({
      task: {
        id: 't1',
        title: 'Finalized Security Checklist',
        description: 'All tests passed.',
        status: 'done',
        priority: 'high',
        actualHours: 3,
        estimatedHours: 3,
        canEdit: false,
        canComment: true,
        project: { id: 'p1', name: 'WorkBoard Core', projectCode: 'WB-CORE' },
        assignee: { id: 'e4', fullName: 'Ananya Patel' },
        reporter: { id: 'e3', fullName: 'Rohan Verma' },
      },
      workload: { totalActiveTasks: 0, workloadLimit: 5 },
      warnings: [],
    });
    taskService.getTaskCommentsRequest.mockResolvedValue([]);
    taskService.getTaskActivityRequest.mockResolvedValue([]);

    renderAt('/tasks');

    const titleBtn = await screen.findByText('Finalized Security Checklist');
    fireEvent.click(titleBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Completed tasks can only be reopened by a Manager or Admin/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('Move Workflow Status')).not.toBeInTheDocument();
  });
});
