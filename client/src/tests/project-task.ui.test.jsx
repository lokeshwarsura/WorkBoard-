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
import * as projectService from '../services/projectService';
import * as taskService from '../services/taskService';
import * as departmentService from '../services/departmentService';
import * as employeeService from '../services/employeeService';
import * as attendanceService from '../services/attendanceService';
import * as leaveService from '../services/leaveService';

vi.mock('../services/authService', () => ({
  loginRequest: vi.fn(),
  logoutRequest: vi.fn(),
  getCurrentUserRequest: vi.fn(),
  listUsersRequest: vi.fn(),
  createUserRequest: vi.fn(),
  updateUserRoleRequest: vi.fn(),
  updateUserStatusRequest: vi.fn(),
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
  getLeaveBalancesRequest: vi.fn(),
  getMyLeavesRequest: vi.fn(),
  listLeavesRequest: vi.fn(),
  getLeaveByIdRequest: vi.fn(),
  approveLeaveRequest: vi.fn(),
  rejectLeaveRequest: vi.fn(),
  cancelLeaveRequest: vi.fn(),
}));

const renderAt = (path) => {
  window.history.pushState({}, 'Test', path);
  return render(<App />);
};

const SAMPLE_PROJECT = {
  id: 'p1',
  name: 'WorkBoard Core API',
  projectCode: 'WB-CORE',
  description: 'Core REST endpoints',
  owner: { id: 'e3', employeeId: 'WB-003', fullName: 'Rohan Verma' },
  department: { id: 'd1', name: 'Engineering', code: 'ENG' },
  startDate: '2026-12-01T00:00:00.000Z',
  endDate: '2027-02-28T00:00:00.000Z',
  status: 'active',
  priority: 'high',
  progress: 50,
  memberCount: 2,
  canManage: true,
  allowedNextStatuses: ['on_hold', 'completed', 'cancelled'],
};

const SAMPLE_MEMBERS = [
  {
    id: 'm1',
    role: 'lead',
    isProjectOwner: true,
    employee: {
      id: 'e3',
      employeeId: 'WB-003',
      fullName: 'Rohan Verma',
      designation: 'Eng Manager',
    },
    workload: {
      totalActiveTasks: 1,
      highUrgentTasks: 0,
      overdueTasks: 0,
      inProgressTasks: 1,
      inReviewTasks: 0,
      workloadLimit: 5,
      isAtLimit: false,
    },
    onLeaveToday: false,
  },
  {
    id: 'm2',
    role: 'member',
    isProjectOwner: false,
    employee: {
      id: 'e4',
      employeeId: 'WB-004',
      fullName: 'Ananya Patel',
      designation: 'Full-Stack Dev',
    },
    workload: {
      totalActiveTasks: 2,
      highUrgentTasks: 1,
      overdueTasks: 0,
      inProgressTasks: 1,
      inReviewTasks: 1,
      workloadLimit: 5,
      isAtLimit: false,
    },
    onLeaveToday: true,
  },
];

const SAMPLE_TASKS = [
  {
    id: 't1',
    title: 'Implement Auth Guard',
    description: 'Protect routes with JWT middleware',
    project: { id: 'p1', name: 'WorkBoard Core API', projectCode: 'WB-CORE' },
    assignee: { id: 'e4', employeeId: 'WB-004', fullName: 'Ananya Patel' },
    reporter: { id: 'e3', employeeId: 'WB-003', fullName: 'Rohan Verma' },
    priority: 'high',
    status: 'in_progress',
    dueDate: '2027-01-16T00:00:00.000Z',
    estimatedHours: 8,
    actualHours: 3,
    tags: ['auth'],
    isOverdue: false,
    canEdit: true,
    canComment: true,
  },
  {
    id: 't2',
    title: 'Database Index Tuning',
    description: 'Verify compound unique indexes',
    project: { id: 'p1', name: 'WorkBoard Core API', projectCode: 'WB-CORE' },
    assignee: { id: 'e3', employeeId: 'WB-003', fullName: 'Rohan Verma' },
    reporter: { id: 'e3', employeeId: 'WB-003', fullName: 'Rohan Verma' },
    priority: 'medium',
    status: 'done',
    dueDate: '2026-12-20T00:00:00.000Z',
    estimatedHours: 4,
    actualHours: 4,
    tags: ['mongodb'],
    isOverdue: false,
    canEdit: true,
    canComment: true,
  },
];

describe('Phase 6 Frontend Project, Membership, Task & Kanban UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    departmentService.listDepartmentsRequest.mockResolvedValue({
      data: [{ id: 'd1', name: 'Engineering', code: 'ENG', isActive: true }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    employeeService.listEmployeesRequest.mockResolvedValue({
      data: [
        {
          id: 'e3',
          employeeId: 'WB-003',
          fullName: 'Rohan Verma',
          designation: 'Eng Manager',
          employmentStatus: 'active',
        },
        {
          id: 'e4',
          employeeId: 'WB-004',
          fullName: 'Ananya Patel',
          designation: 'Developer',
          employmentStatus: 'active',
        },
      ],
      meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
    });
    projectService.listProjectsRequest.mockResolvedValue({
      data: [SAMPLE_PROJECT],
      meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
    });
    projectService.listMyProjectsRequest.mockResolvedValue({
      data: [SAMPLE_PROJECT],
      meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
    });
    projectService.getProjectByIdRequest.mockResolvedValue(SAMPLE_PROJECT);
    projectService.listProjectMembersRequest.mockResolvedValue(SAMPLE_MEMBERS);
    projectService.listProjectActivityRequest.mockResolvedValue({
      data: [
        {
          id: 'a1',
          action: 'PROJECT_CREATED',
          description: 'Project created',
          actor: { fullName: 'Rohan Verma' },
          createdAt: '2026-12-17T10:00:00.000Z',
        },
      ],
    });
    projectService.getAssigneeInsightsRequest.mockResolvedValue({
      candidates: [
        {
          employee: { id: 'e4', fullName: 'Ananya Patel', employeeId: 'WB-004' },
          workload: {
            totalActiveTasks: 2,
            highUrgentTasks: 1,
            overdueTasks: 0,
            inProgressTasks: 1,
            inReviewTasks: 1,
            workloadLimit: 5,
            isAtLimit: false,
            isNearLimit: false,
          },
          leaveConflicts: [
            {
              id: 'lv1',
              leaveType: 'annual',
              startDate: '2027-01-15T00:00:00.000Z',
              endDate: '2027-01-17T00:00:00.000Z',
              totalDays: 3,
              overlapsDueDate: true,
              isOnLeaveToday: false,
            },
          ],
          hasLeaveConflict: true,
        },
      ],
    });
    taskService.listProjectTasksRequest.mockResolvedValue({
      data: SAMPLE_TASKS,
      meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
    });
    taskService.listTasksRequest.mockResolvedValue({
      data: SAMPLE_TASKS,
      meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
    });
    attendanceService.getMyTodayAttendanceRequest.mockResolvedValue(null);
    leaveService.getLeaveBalancesRequest.mockResolvedValue({ balances: [] });
  });

  it('renders Projects directory, filters cleanly, creates a project, and handles API errors', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u3',
      name: 'Rohan Verma',
      email: 'manager@workboard.io',
      role: 'manager',
      employee: 'e3',
      isActive: true,
    });

    projectService.createProjectRequest
      .mockRejectedValueOnce({ status: 409, message: 'Project code already exists' })
      .mockResolvedValueOnce({
        ...SAMPLE_PROJECT,
        id: 'p2',
        name: 'Analytics Pipeline',
        projectCode: 'WB-ANA',
      });

    renderAt('/projects');

    await waitFor(() => {
      expect(screen.getByText('WorkBoard Core API')).toBeInTheDocument();
      expect(screen.getByText('WB-CORE')).toBeInTheDocument();
      expect(screen.getByText('50%')).toBeInTheDocument();
    });

    // Filtering triggers API call
    fireEvent.change(screen.getByLabelText('Filter by project status'), {
      target: { value: 'active' },
    });
    await waitFor(() => {
      expect(projectService.listProjectsRequest).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' })
      );
    });

    // Open New Project modal and trigger API error first
    fireEvent.click(screen.getByRole('button', { name: /New Project/i }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Project Name'), {
      target: { value: 'Analytics Pipeline' },
    });
    fireEvent.change(within(dialog).getByLabelText('Project Code'), {
      target: { value: 'WB-ANA' },
    });
    fireEvent.change(within(dialog).getByLabelText('Department'), {
      target: { value: 'd1' },
    });
    fireEvent.change(within(dialog).getByLabelText('Start Date'), {
      target: { value: '2027-01-01' },
    });
    fireEvent.change(within(dialog).getByLabelText('End Date'), {
      target: { value: '2027-02-15' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Project' }));

    await waitFor(() => {
      expect(screen.getByText('Project code already exists')).toBeInTheDocument();
    });

    // Retry create succeeds
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Project' }));
    await waitFor(() => {
      expect(projectService.createProjectRequest).toHaveBeenCalledTimes(2);
      expect(
        screen.getByText('Project "Analytics Pipeline" created successfully.')
      ).toBeInTheDocument();
    });
  });

  it('displays project details, members workload/availability, and creates task showing leave conflict warning', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u3',
      name: 'Rohan Verma',
      email: 'manager@workboard.io',
      role: 'manager',
      employee: 'e3',
      isActive: true,
    });

    taskService.createTaskRequest.mockResolvedValueOnce({
      task: { id: 't3', title: 'Setup Cron Jobs' },
      warnings: [
        {
          code: 'LEAVE_CONFLICT',
          message: 'Assignee has approved annual leave (2027-01-15 to 2027-01-17).',
        },
      ],
    });

    renderAt('/projects/p1');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'WorkBoard Core API' })
      ).toBeInTheDocument();
      expect(screen.getByText('Implement Auth Guard')).toBeInTheDocument();
    });

    // Switch to Members tab and inspect workload & leave badge
    fireEvent.click(screen.getByRole('button', { name: /Members \(2\)/i }));
    await waitFor(() => {
      expect(screen.getByText('2 / 5 active')).toBeInTheDocument();
      expect(screen.getByText('On Approved Leave Today')).toBeInTheDocument();
    });

    // Create task with live assignee insights & leave conflict warning
    fireEvent.click(screen.getByRole('button', { name: /Add Task/i }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Task Title'), {
      target: { value: 'Setup Cron Jobs' },
    });
    fireEvent.change(within(dialog).getByLabelText('Due Date'), {
      target: { value: '2027-01-16' },
    });

    await waitFor(() => {
      expect(
        within(dialog).getByLabelText(/Assignee/i).querySelectorAll('option').length
      ).toBeGreaterThan(1);
    });

    fireEvent.change(within(dialog).getByLabelText(/Assignee/i), {
      target: { value: 'e4' },
    });

    await waitFor(() => {
      expect(
        within(dialog).getByText('Approved Leave Conflict Warning')
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText(/Workload: 2 \/ 5 active tasks/i)
      ).toBeInTheDocument();
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Task' }));

    await waitFor(() => {
      expect(taskService.createTaskRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          project: 'p1',
          title: 'Setup Cron Jobs',
          assignee: 'e4',
        })
      );
    });
  });

  it('renders Kanban columns, enforces Employee role status boundaries & supports task comments', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });

    taskService.updateTaskStatusRequest.mockResolvedValueOnce({
      task: { ...SAMPLE_TASKS[0], status: 'in_review' },
      projectProgress: 50,
    });
    taskService.getTaskByIdRequest.mockResolvedValueOnce({
      task: { ...SAMPLE_TASKS[0], canEdit: false, canComment: true },
      workload: SAMPLE_MEMBERS[1].workload,
      warnings: [],
    });
    taskService.getTaskCommentsRequest.mockResolvedValueOnce([
      {
        id: 'c1',
        content: 'Initial route setup pushed',
        author: { fullName: 'Ananya Patel' },
        createdAt: '2026-12-17T09:00:00.000Z',
      },
    ]);
    taskService.getTaskActivityRequest.mockResolvedValue([]);
    taskService.addTaskCommentRequest.mockResolvedValueOnce({
      id: 'c2',
      content: 'Moving to In Review for QA',
      author: { fullName: 'Ananya Patel' },
      createdAt: '2026-12-17T10:00:00.000Z',
    });

    renderAt('/kanban');

    await waitFor(() => {
      expect(screen.getByText('Implement Auth Guard')).toBeInTheDocument();
      expect(screen.getByText('Database Index Tuning')).toBeInTheDocument();
    });

    // Employee must NOT see New Task button
    expect(
      screen.queryByRole('button', { name: /New Task/i })
    ).not.toBeInTheDocument();

    // Employee assigned task select excludes 'Done'
    const select = screen.getByLabelText('Move status for Implement Auth Guard');
    const options = Array.from(select.querySelectorAll('option')).map(
      (o) => o.value
    );
    expect(options).toEqual(['todo', 'in_progress', 'in_review']);
    expect(options).not.toContain('done');

    fireEvent.change(select, { target: { value: 'in_review' } });
    await waitFor(() => {
      expect(taskService.updateTaskStatusRequest).toHaveBeenCalledWith('t1', {
        status: 'in_review',
      });
    });

    // Open task drawer and submit a comment
    fireEvent.click(screen.getByText('Implement Auth Guard'));

    await waitFor(() => {
      expect(screen.getByText('Initial route setup pushed')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Task comment'), {
      target: { value: 'Moving to In Review for QA' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Post/i }));

    await waitFor(() => {
      expect(taskService.addTaskCommentRequest).toHaveBeenCalledWith(
        't1',
        'Moving to In Review for QA'
      );
      expect(screen.getByText('Moving to In Review for QA')).toBeInTheDocument();
    });
  });

  it('denies Employee access to /projects while showing assigned projects on /projects/my', async () => {
    authService.getCurrentUserRequest.mockResolvedValue({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      employee: 'e4',
      isActive: true,
    });

    renderAt('/projects');
    await waitFor(() => {
      expect(screen.getByText('403 – Access Denied')).toBeInTheDocument();
    });

    renderAt('/projects/my');
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'My Projects' })
      ).toBeInTheDocument();
      expect(screen.getByText('WorkBoard Core API')).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /New Project/i })
    ).not.toBeInTheDocument();
  });
});
