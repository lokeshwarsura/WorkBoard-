import { useEffect, useState } from 'react';
import { Loader2, Shield, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createEmployeeRequest,
  getMyEmployeeProfileRequest,
  listEmployeesRequest,
  updateEmployeeRequest,
} from '../../services/employeeService';
import { listDepartmentsRequest } from '../../services/departmentService';
import { ROLE_LABELS, ROLES } from '../../utils/navigationConfig';
import {
  EMPLOYMENT_TYPE_LABELS,
  toDateInputValue,
} from '../../utils/workforceFormatters';

const EMPTY_FORM = {
  employeeId: '',
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  role: ROLES.EMPLOYEE,
  phone: '',
  department: '',
  designation: '',
  employmentType: 'full_time',
  joiningDate: new Date().toISOString().slice(0, 10),
  reportingManager: '',
  city: '',
  country: '',
};

const ROLE_OPTIONS = [
  ROLES.EMPLOYEE,
  ROLES.MANAGER,
  ROLES.HR,
  ROLES.ADMIN,
];

export default function EmployeeFormModal({
  isOpen,
  mode = 'create',
  initialEmployee = null,
  preloadedDepartments = null,
  onClose,
  onSaved,
}) {
  const { user } = useAuth();
  const isEdit = mode === 'edit' && Boolean(initialEmployee);
  const isAdmin = user?.role === ROLES.ADMIN;
  const isManager = user?.role === ROLES.MANAGER;

  const [form, setForm] = useState(EMPTY_FORM);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    setError('');
    if (isEdit && initialEmployee) {
      setForm({
        employeeId: initialEmployee.employeeId || '',
        firstName: initialEmployee.firstName || '',
        lastName: initialEmployee.lastName || '',
        email: initialEmployee.email || '',
        password: '',
        role: initialEmployee.user?.role || ROLES.EMPLOYEE,
        phone: initialEmployee.phone || '',
        department: initialEmployee.department?.id || '',
        designation: initialEmployee.designation || '',
        employmentType: initialEmployee.employmentType || 'full_time',
        joiningDate: toDateInputValue(initialEmployee.joiningDate),
        reportingManager: initialEmployee.reportingManager?.id || '',
        city: initialEmployee.address?.city || '',
        country: initialEmployee.address?.country || '',
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        reportingManager:
          isManager && user?.employee ? String(user.employee) : '',
      });
    }

    const loadDropdownOptions = async () => {
      setLoadingOptions(true);
      try {
        const cachedActiveDepts =
          Array.isArray(preloadedDepartments) && preloadedDepartments.length > 0
            ? preloadedDepartments.filter((d) => d.isActive !== false)
            : null;
        const [deptRes, empRes, myProfile] = await Promise.all([
          cachedActiveDepts
            ? Promise.resolve({ data: cachedActiveDepts })
            : listDepartmentsRequest({ limit: 100, isActive: true }),
          listEmployeesRequest({ limit: 100, employmentStatus: 'active' }),
          isManager && !isEdit
            ? getMyEmployeeProfileRequest().catch(() => null)
            : Promise.resolve(null),
        ]);
        const activeDepts = deptRes.data || [];
        const activeEmps = empRes.data || [];
        const managerProfile =
          myProfile ||
          activeEmps.find((emp) => String(emp.id) === String(user?.employee));
        const mergedManagers =
          isManager &&
          managerProfile &&
          !activeEmps.some(
            (emp) => String(emp.id) === String(managerProfile.id)
          )
            ? [managerProfile, ...activeEmps]
            : activeEmps;
        setDepartments(activeDepts);
        setManagers(
          mergedManagers.filter(
            (emp) => !isEdit || emp.id !== initialEmployee?.id
          )
        );
        if (!isEdit) {
          const managerDeptId = managerProfile?.department?.id || '';
          if (isManager && managerProfile) {
            setForm((prev) => ({
              ...prev,
              department: managerDeptId || prev.department,
              reportingManager: String(managerProfile.id),
              role: ROLES.EMPLOYEE,
            }));
          } else if (activeDepts.length > 0) {
            setForm((prev) =>
              prev.department ? prev : { ...prev, department: activeDepts[0].id }
            );
          }
        }
      } catch (err) {
        setError(err.message || 'Failed to load department or manager options');
      } finally {
        setLoadingOptions(false);
      }
    };

    loadDropdownOptions();
  }, [isOpen, isEdit, initialEmployee, isManager, user?.employee]);

  if (!isOpen) return null;

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        department: form.department,
        designation: form.designation.trim(),
        employmentType: form.employmentType,
        joiningDate: form.joiningDate,
        reportingManager: form.reportingManager || null,
        address: {
          city: form.city.trim(),
          country: form.country.trim(),
        },
      };

      const normalizedEmployeeId = form.employeeId.trim().toUpperCase();
      if (normalizedEmployeeId) {
        payload.employeeId = normalizedEmployeeId;
      }

      if (!isEdit) {
        payload.password = form.password;
        payload.role = isAdmin ? form.role : ROLES.EMPLOYEE;
      }

      const saved = isEdit
        ? await updateEmployeeRequest(initialEmployee.id, payload)
        : await createEmployeeRequest(payload);

      onSaved(saved);
    } catch (err) {
      const detail = err.errors?.[0]?.message || err.message;
      setError(detail || 'Unable to save employee record');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-brand-600" />
            <h2
              id="employee-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {isEdit ? 'Edit Employee Profile' : 'Add New Employee'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close employee form"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isEdit && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <Shield className="h-4 w-4 shrink-0 text-brand-600" />
            <span>
              {isManager
                ? 'Creates an Employee profile and login account assigned directly to your team.'
                : isAdmin
                ? 'Creates the Employee profile and linked User account atomically.'
                : 'Creates the Employee profile and linked User account atomically with the Employee role.'}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="emp-id"
                className="block text-xs font-medium text-slate-700"
              >
                {isEdit ? 'Employee ID *' : 'Employee ID (optional)'}
              </label>
              <input
                id="emp-id"
                type="text"
                required={isEdit}
                value={form.employeeId}
                onChange={handleChange('employeeId')}
                placeholder="Auto-generated if blank (e.g. WB-010)"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-joining"
                className="block text-xs font-medium text-slate-700"
              >
                Joining Date *
              </label>
              <input
                id="emp-joining"
                type="date"
                required
                value={form.joiningDate}
                onChange={handleChange('joiningDate')}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-first-name"
                className="block text-xs font-medium text-slate-700"
              >
                First Name *
              </label>
              <input
                id="emp-first-name"
                type="text"
                required
                value={form.firstName}
                onChange={handleChange('firstName')}
                placeholder="Kavya"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-last-name"
                className="block text-xs font-medium text-slate-700"
              >
                Last Name *
              </label>
              <input
                id="emp-last-name"
                type="text"
                required
                value={form.lastName}
                onChange={handleChange('lastName')}
                placeholder="Reddy"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-email"
                className="block text-xs font-medium text-slate-700"
              >
                Work Email *
              </label>
              <input
                id="emp-email"
                type="email"
                required
                value={form.email}
                onChange={handleChange('email')}
                placeholder="kavya.reddy@workboard.io"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-phone"
                className="block text-xs font-medium text-slate-700"
              >
                Phone
              </label>
              <input
                id="emp-phone"
                type="text"
                value={form.phone}
                onChange={handleChange('phone')}
                placeholder="+91-9876543210"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            {!isEdit && (
              <>
                <div>
                  <label
                    htmlFor="emp-role"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Account Role *
                  </label>
                  <select
                    id="emp-role"
                    disabled={!isAdmin}
                    value={isAdmin ? form.role : ROLES.EMPLOYEE}
                    onChange={handleChange('role')}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none disabled:bg-slate-50"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="emp-password"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Temporary Password * (min 8 characters)
                  </label>
                  <input
                    id="emp-password"
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={handleChange('password')}
                    placeholder="Temporary onboarding password"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="emp-department"
                className="block text-xs font-medium text-slate-700"
              >
                Department *
              </label>
              <select
                id="emp-department"
                required
                disabled={loadingOptions || (isManager && !isEdit)}
                value={form.department}
                onChange={handleChange('department')}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none disabled:bg-slate-50"
              >
                <option value="">Select department</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name} ({dept.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="emp-designation"
                className="block text-xs font-medium text-slate-700"
              >
                Designation *
              </label>
              <input
                id="emp-designation"
                type="text"
                required
                value={form.designation}
                onChange={handleChange('designation')}
                placeholder="Software Engineer"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-type"
                className="block text-xs font-medium text-slate-700"
              >
                Employment Type
              </label>
              <select
                id="emp-type"
                value={form.employmentType}
                onChange={handleChange('employmentType')}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              >
                {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="emp-manager"
                className="block text-xs font-medium text-slate-700"
              >
                Reporting Manager
              </label>
              <select
                id="emp-manager"
                disabled={loadingOptions || (isManager && !isEdit)}
                value={form.reportingManager}
                onChange={handleChange('reportingManager')}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none disabled:bg-slate-50"
              >
                <option value="">No reporting manager</option>
                {managers.map((mgr) => (
                  <option key={mgr.id} value={mgr.id}>
                    {mgr.fullName} ({mgr.employeeId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="emp-city"
                className="block text-xs font-medium text-slate-700"
              >
                City
              </label>
              <input
                id="emp-city"
                type="text"
                value={form.city}
                onChange={handleChange('city')}
                placeholder="Hyderabad"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="emp-country"
                className="block text-xs font-medium text-slate-700"
              >
                Country
              </label>
              <input
                id="emp-country"
                type="text"
                value={form.country}
                onChange={handleChange('country')}
                placeholder="India"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || loadingOptions}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            >
              {(submitting || loadingOptions) && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {isEdit ? 'Save Changes' : 'Create Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
