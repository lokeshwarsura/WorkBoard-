import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import * as authService from '../services/authService';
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

const SAMPLE_DEPTS = [
  {
    id: 'd1',
    name: 'Engineering',
    code: 'ENG',
    description: 'Platform engineering',
    isActive: true,
    employeeCount: 3,
    activeEmployeeCount: 3,
    departmentHead: {
      id: 'e2',
      firstName: 'Rohan',
      lastName: 'Verma',
      employeeId: 'WB-003',
    },
  },
];

const SAMPLE_EMPS = [
  {
    id: 'e4',
    employeeId: 'WB-004',
    firstName: 'Ananya',
    lastName: 'Patel',
    fullName: 'Ananya Patel',
    email: 'employee@workboard.io',
    designation: 'Full-Stack Developer',
    employmentType: 'full_time',
    employmentStatus: 'active',
    joiningDate: '2025-01-20T00:00:00.000Z',
    department: { id: 'd1', name: 'Engineering', code: 'ENG' },
  },
];

describe('Phase 4 Frontend Employee & Department UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    departmentService.listDepartmentsRequest.mockResolvedValue({
      data: SAMPLE_DEPTS,
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 },
    });
    employeeService.listEmployeesRequest.mockResolvedValue({
      data: SAMPLE_EMPS,
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });

  it('renders Employee Directory with search, filters, and Admin Add/Delete controls', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Aarav Sharma',
      email: 'admin@workboard.io',
      role: 'admin',
      isActive: true,
    });

    renderAt('/employees');

    await waitFor(() => {
      expect(screen.getByText('Ananya Patel')).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: /Add Employee/i })
    ).toBeInTheDocument();
    expect(screen.getByTitle('Delete Employee')).toBeInTheDocument();

    // Filter by employment type triggers updated request and enables Clear filters
    fireEvent.change(screen.getByLabelText('Filter by employment type'), {
      target: { value: 'contract' },
    });

    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledWith(
        expect.objectContaining({ employmentType: 'contract' })
      );
    });

    expect(screen.getByText('Clear filters')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clear filters'));

    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenLastCalledWith(
        expect.objectContaining({ employmentType: undefined })
      );
    });
  });

  it('hides Admin/HR Employee mutation controls when signed in as Employee and shows empty state', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u4',
      name: 'Ananya Patel',
      email: 'employee@workboard.io',
      role: 'employee',
      isActive: true,
    });
    employeeService.listEmployeesRequest.mockResolvedValueOnce({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    });

    renderAt('/employees');

    await waitFor(() => {
      expect(screen.getByText('No employees found')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('button', { name: /Add Employee/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle('Delete Employee')).not.toBeInTheDocument();
  });

  it('renders Departments with headcounts and Admin confirmation modal before deletion', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Aarav Sharma',
      email: 'admin@workboard.io',
      role: 'admin',
      isActive: true,
    });

    renderAt('/departments');

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeInTheDocument();
    });
    expect(screen.getByText('3 active / 3 total')).toBeInTheDocument();
    expect(screen.getByText('Rohan Verma')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Delete Department'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText(/Departments with assigned employees cannot be deleted/i)
    ).toBeInTheDocument();
  });

  it('allows HR to edit department metadata while hiding Admin-only Create/Delete department buttons', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u2',
      name: 'Priya Nair',
      email: 'hr@workboard.io',
      role: 'hr',
      isActive: true,
    });

    renderAt('/departments');

    await waitFor(() => {
      expect(screen.getByText('Engineering')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('button', { name: /Create Department/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByTitle('Delete Department')).not.toBeInTheDocument();
    expect(screen.getByTitle('Edit Department')).toBeInTheDocument();
  });
});
