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
  deleteUserRequest: vi.fn(),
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

  it('allows Admin on /users to add a new HR user with linked department & temporary password and protects Admin accounts', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Lokeshwar Sura',
      email: 'admin@workboard.io',
      role: 'admin',
      isProtected: true,
      isActive: true,
    });

    authService.listUsersRequest.mockResolvedValue({
      data: [
        {
          id: 'u1',
          name: 'Lokeshwar Sura',
          email: 'admin@workboard.io',
          role: 'admin',
          isActive: true,
          isProtected: true,
          mustChangePassword: false,
          employeeProfile: {
            id: 'e1',
            employeeId: 'WB-001',
            designation: 'System Administrator',
            department: { id: 'd1', name: 'Engineering', code: 'ENG' },
          },
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });

    authService.createUserRequest.mockResolvedValueOnce({
      id: 'u5',
      name: 'Priya Nair',
      email: 'priya.hr@workboard.io',
      role: 'hr',
      isActive: true,
      mustChangePassword: true,
      employeeProfile: {
        id: 'e5',
        employeeId: 'WB-005',
        designation: 'HR Generalist',
      },
    });

    renderAt('/users');

    await waitFor(() => {
      expect(screen.getByText('WB-001 · System Administrator')).toBeInTheDocument();
      expect(screen.getByText('Protected')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Add User/i }));

    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByLabelText(/Department/i)).toHaveValue('d1');
    });
    fireEvent.change(within(dialog).getByLabelText(/Full Name/i), {
      target: { value: 'Priya Nair' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Work Email/i), {
      target: { value: 'priya.hr@workboard.io' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Role/i), {
      target: { value: 'hr' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Designation/i), {
      target: { value: 'HR Generalist' },
    });
    fireEvent.change(
      within(dialog).getByLabelText('Temporary Password *'),
      {
        target: { value: 'StrongTemp@2026' },
      }
    );

    fireEvent.click(within(dialog).getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(authService.createUserRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Priya Nair',
          email: 'priya.hr@workboard.io',
          role: 'hr',
          designation: 'HR Generalist',
          department: 'd1',
          isActive: true,
          password: 'StrongTemp@2026',
        })
      );
      expect(
        screen.getByText(/Created HR account for Priya Nair \(WB-005\)/i)
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Copy Login Credentials/i })
      ).toBeInTheDocument();
    });
  });

  it('allows Admin on /users to delete an eligible profile via confirmation dialog showing name, email, and role', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u1',
      name: 'Lokeshwar Sura',
      email: 'admin@workboard.io',
      role: 'admin',
      isProtected: true,
      isActive: true,
    });

    authService.listUsersRequest
      .mockResolvedValueOnce({
        data: [
          {
            id: 'u1',
            name: 'Lokeshwar Sura',
            email: 'admin@workboard.io',
            role: 'admin',
            isActive: true,
            isProtected: true,
            employeeProfile: {
              id: 'e1',
              employeeId: 'WB-001',
              designation: 'Administrator',
              department: { id: 'd1', name: 'Engineering', code: 'ENG' },
            },
          },
          {
            id: 'u2',
            name: 'Priya Nair',
            email: 'priya.hr@workboard.io',
            role: 'hr',
            isActive: true,
            isProtected: false,
            employeeProfile: {
              id: 'e2',
              employeeId: 'WB-002',
              designation: 'HR Business Partner',
              department: { id: 'd1', name: 'Engineering', code: 'ENG' },
            },
          },
        ],
        meta: { page: 1, limit: 10, total: 2, totalPages: 1 },
      })
      .mockResolvedValue({
        data: [
          {
            id: 'u1',
            name: 'Lokeshwar Sura',
            email: 'admin@workboard.io',
            role: 'admin',
            isActive: true,
            isProtected: true,
          },
        ],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });

    authService.deleteUserRequest.mockResolvedValueOnce({
      deleted: true,
      softDeleted: true,
      id: 'u2',
    });

    renderAt('/users');

    await waitFor(() => {
      expect(screen.getByText('Priya Nair')).toBeInTheDocument();
    });

    // Protected Admin stays protected; eligible user exposes Delete Profile
    expect(screen.getByText('Protected')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Delete profile for Priya Nair/i })
    );

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(/Priya Nair \(priya\.hr@workboard\.io\) — Role: HR/i)
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Delete Profile/i }));

    await waitFor(() => {
      expect(authService.deleteUserRequest).toHaveBeenCalledWith('u2');
      expect(
        screen.getByText(/Deleted user profile for Priya Nair/i)
      ).toBeInTheDocument();
    });
  });

  it('supports Role filter and allows Manager to add direct-report Employee with auto-generated Employee ID', async () => {
    authService.getCurrentUserRequest.mockResolvedValueOnce({
      id: 'u3',
      name: 'Rohan Verma',
      email: 'manager@workboard.io',
      role: 'manager',
      employee: 'e2',
      isActive: true,
    });
    employeeService.getMyEmployeeProfileRequest.mockResolvedValueOnce({
      id: 'e2',
      employeeId: 'WB-003',
      fullName: 'Rohan Verma',
      department: { id: 'd1', name: 'Engineering', code: 'ENG' },
    });
    employeeService.createEmployeeRequest.mockResolvedValueOnce({
      id: 'e6',
      employeeId: 'WB-006',
      fullName: 'Karan Mehta',
    });

    renderAt('/employees');

    await waitFor(() => {
      expect(screen.getByText('Ananya Patel')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Filter by role'), {
      target: { value: 'manager' },
    });

    await waitFor(() => {
      expect(employeeService.listEmployeesRequest).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'manager' })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Employee/i }));
    const dialog = screen.getByRole('dialog');

    await waitFor(() => {
      expect(within(dialog).getByLabelText(/Department/i)).toHaveValue('d1');
      expect(
        within(dialog).getByLabelText(/Reporting Manager/i)
      ).toHaveValue('e2');
    });

    fireEvent.change(within(dialog).getByLabelText(/First Name/i), {
      target: { value: 'Karan' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Last Name/i), {
      target: { value: 'Mehta' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Work Email/i), {
      target: { value: 'karan.mehta@workboard.io' },
    });
    fireEvent.change(
      within(dialog).getByPlaceholderText('Temporary onboarding password'),
      {
        target: { value: 'StrongTemp@2026' },
      }
    );
    fireEvent.change(within(dialog).getByLabelText(/Designation/i), {
      target: { value: 'Frontend Engineer' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /Create Employee/i }));

    await waitFor(() => {
      expect(employeeService.createEmployeeRequest).toHaveBeenCalled();
      const submittedPayload =
        employeeService.createEmployeeRequest.mock.calls[0][0];
      expect(submittedPayload.employeeId).toBeUndefined();
      expect(submittedPayload.role).toBe('employee');
      expect(submittedPayload.reportingManager).toBe('e2');
      expect(submittedPayload.department).toBe('d1');
    });
  });
});
