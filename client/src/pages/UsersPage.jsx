import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createUserRequest,
  deleteUserRequest,
  listUsersRequest,
  updateUserRoleRequest,
  updateUserStatusRequest,
} from '../services/authService';
import { listDepartmentsRequest } from '../services/departmentService';
import { listEmployeesRequest } from '../services/employeeService';
import ConfirmModal from '../components/common/ConfirmModal';
import StatusBadge from '../components/common/StatusBadge';
import useDebounce from '../hooks/useDebounce';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  ROLES,
} from '../utils/navigationConfig';

const ROLE_OPTIONS = [
  ROLES.EMPLOYEE,
  ROLES.MANAGER,
  ROLES.HR,
  ROLES.ADMIN,
];

const buildInitialCreateForm = (defaultDepartment = '') => ({
  name: '',
  email: '',
  role: ROLES.EMPLOYEE,
  department: defaultDepartment,
  designation: '',
  reportingManager: '',
  isActive: true,
  password: '',
});

const generateTemporaryPassword = () => {
  const chars =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(12);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === ROLES.ADMIN;

  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [roleFilter, setRoleFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [createForm, setCreateForm] = useState(() => buildInitialCreateForm());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [lastProvisioned, setLastProvisioned] = useState(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const managersLoadedRef = useRef(false);

  useEffect(() => {
    listDepartmentsRequest({ limit: 100, isActive: true })
      .catch(() => ({ data: [] }))
      .then((deptRes) => {
        const activeDepts = deptRes?.data || [];
        setDepartments(activeDepts);
        if (activeDepts.length > 0) {
          setCreateForm((prev) =>
            prev.department ? prev : { ...prev, department: activeDepts[0].id }
          );
        }
      });
  }, []);

  useEffect(() => {
    if (!showCreateModal || managersLoadedRef.current) return;
    managersLoadedRef.current = true;
    listEmployeesRequest({ limit: 100, employmentStatus: 'active' })
      .then((empRes) => setManagers(empRes?.data || []))
      .catch(() => {
        managersLoadedRef.current = false;
      });
  }, [showCreateModal]);

  const loadUsers = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await listUsersRequest({
          page,
          limit: 10,
          search: debouncedSearch.trim() || undefined,
          role: roleFilter || undefined,
          department: departmentFilter || undefined,
          isActive: statusFilter || undefined,
        });
        setUsers(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setError(err.message || 'Failed to load user accounts');
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, roleFilter, departmentFilter, statusFilter]
  );

  useEffect(() => {
    loadUsers(1);
  }, [loadUsers]);

  const activeAdminCount = useMemo(
    () =>
      users.filter((item) => item.role === ROLES.ADMIN && item.isActive).length,
    [users]
  );

  const handleOpenCreateModal = () => {
    setCreateError('');
    setShowPassword(false);
    setCreateForm(buildInitialCreateForm(departments[0]?.id || ''));
    setShowCreateModal(true);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateError('');
    setNotice('');
    setCreating(true);
    try {
      const payload = {
        name: createForm.name.trim(),
        email: createForm.email.trim(),
        role: isAdmin ? createForm.role : ROLES.EMPLOYEE,
        password: createForm.password,
        isActive: Boolean(createForm.isActive),
      };
      if (createForm.department) {
        payload.department = createForm.department;
      }
      if (createForm.designation.trim()) {
        payload.designation = createForm.designation.trim();
      }
      if (createForm.reportingManager) {
        payload.reportingManager = createForm.reportingManager;
      }

      const created = await createUserRequest(payload);
      const empIdText = created?.employeeProfile?.employeeId
        ? ` (${created.employeeProfile.employeeId})`
        : '';
      setNotice(
        `Created ${ROLE_LABELS[created?.role] || created?.role || 'User'} account for ${
          created?.name || payload.name
        }${empIdText}. User must set a new password on first login.`
      );
      setLastProvisioned({
        name: created?.name || payload.name,
        email: created?.email || payload.email,
        role: created?.role || payload.role,
        employeeId: created?.employeeProfile?.employeeId || '',
        tempPassword: payload.password,
      });
      setCopiedCredentials(false);
      setCreateForm(buildInitialCreateForm(departments[0]?.id || ''));
      setShowCreateModal(false);
      await loadUsers(1);
    } catch (err) {
      const detail = err.errors?.[0]?.message || err.message;
      setCreateError(detail || 'Unable to create user account');
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (targetId, newRole) => {
    setActionBusyId(targetId);
    setError('');
    setNotice('');
    try {
      const updated = await updateUserRoleRequest(targetId, newRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u))
      );
      setNotice(
        `Updated role for ${updated.name} to ${
          ROLE_LABELS[updated.role] || updated.role
        }.`
      );
    } catch (err) {
      setError(err.message || 'Failed to update user role');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleStatusToggle = async (target) => {
    setActionBusyId(target.id);
    setError('');
    setNotice('');
    try {
      const updated = await updateUserStatusRequest(target.id, !target.isActive);
      setUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u))
      );
      setNotice(
        `${updated.isActive ? 'Activated' : 'Deactivated'} account for ${
          updated.name
        }.`
      );
    } catch (err) {
      setError(err.message || 'Failed to update account status');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      await deleteUserRequest(deleteTarget.id);
      setNotice(
        `Deleted user profile for ${deleteTarget.name} (${deleteTarget.email}). Historical audit records remain preserved.`
      );
      setDeleteTarget(null);
      await loadUsers(1);
    } catch (err) {
      setError(err.message || 'Failed to delete user profile');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!lastProvisioned) return;
    const text = `Email: ${lastProvisioned.email}\nTemporary Password: ${lastProvisioned.tempPassword}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedCredentials(true);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            User Accounts & Access Control
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Provision employee accounts, assign roles, and manage account status.'
              : 'View user accounts and provision new Employee accounts.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add User
        </button>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, employee ID, or designation..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter by role"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
        >
          <option value="">All Roles</option>
          {ROLE_OPTIONS.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>

        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          aria-label="Filter by department"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
        >
          <option value="">All Departments</option>
          {departments.map((dept) => (
            <option key={dept.id} value={dept.id}>
              {dept.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {notice && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
          {lastProvisioned && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
              >
                {copiedCredentials ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Login Credentials
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Dismiss credentials banner"
                onClick={() => setLastProvisioned(null)}
                className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
            Loading user accounts...
          </div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No user accounts matched your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Employee Profile</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Last Login</th>
                  {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {users.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  const isLastActiveAdmin =
                    item.role === ROLES.ADMIN &&
                    item.isActive &&
                    activeAdminCount <= 1;
                  const isProtectedTarget =
                    Boolean(item.isProtected) || isSelf || isLastActiveAdmin;
                  const busy = actionBusyId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-medium text-slate-900">
                            {item.name}
                          </p>
                          {isSelf && (
                            <span className="text-xs font-normal text-slate-400">
                              (You)
                            </span>
                          )}
                          {item.mustChangePassword && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                              <KeyRound className="h-2.5 w-2.5" />
                              Temp Password
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{item.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {item.employeeProfile ? (
                          <div>
                            <p className="font-medium text-slate-800">
                              {item.employeeProfile.employeeId}
                              {item.employeeProfile.designation
                                ? ` · ${item.employeeProfile.designation}`
                                : ''}
                            </p>
                            <p className="text-slate-500">
                              {item.employeeProfile.department?.name || 'Unassigned'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No linked profile</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {isAdmin && !isProtectedTarget ? (
                          <select
                            value={item.role}
                            disabled={busy}
                            onChange={(e) =>
                              handleRoleChange(item.id, e.target.value)
                            }
                            aria-label={`Change role for ${item.name}`}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-brand-600 focus:outline-none disabled:opacity-50"
                          >
                            {ROLE_OPTIONS.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <StatusBadge
                            variant={ROLE_BADGE_VARIANTS[item.role] || 'neutral'}
                          >
                            {ROLE_LABELS[item.role] || item.role}
                          </StatusBadge>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          variant={item.isActive ? 'success' : 'danger'}
                        >
                          {item.isActive ? 'Active' : 'Inactive'}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {item.lastLoginAt
                          ? new Date(item.lastLoginAt).toLocaleString()
                          : 'Never'}
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3.5 text-right">
                          {!isProtectedTarget ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleStatusToggle(item)}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                              >
                                {item.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeleteTarget(item)}
                                aria-label={`Delete profile for ${item.name}`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Profile
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">
                              Protected
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} accounts)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => loadUsers(meta.page - 1)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => loadUsers(meta.page + 1)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete User Profile"
        message={
          deleteTarget
            ? `Are you sure you want to delete the profile for ${deleteTarget.name} (${deleteTarget.email}) — Role: ${
                ROLE_LABELS[deleteTarget.role] || deleteTarget.role
              }? Access will be revoked and any linked employee record will be marked terminated while historical tasks, projects, attendance, and leave records remain preserved.`
            : ''
        }
        confirmLabel="Delete Profile"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />

      {/* Add User Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-user-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-brand-600" />
                <h2
                  id="add-user-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Add User
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close add user modal"
                onClick={() => setShowCreateModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <Shield className="h-4 w-4 shrink-0 text-brand-600" />
              <span>
                {isAdmin
                  ? 'Creates the login account and linked Employee profile atomically with an auto-generated Employee ID.'
                  : 'HR can provision Employee accounts only. Users must update temporary passwords on first login.'}
              </span>
            </div>

            {createError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="user-full-name"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Full Name *
                  </label>
                  <input
                    id="user-full-name"
                    type="text"
                    required
                    minLength={2}
                    value={createForm.name}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="Kavya Reddy"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-email"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Work Email *
                  </label>
                  <input
                    id="user-email"
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        email: e.target.value,
                      }))
                    }
                    placeholder="kavya@workboard.io"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-role"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Role *
                  </label>
                  <select
                    id="user-role"
                    disabled={!isAdmin}
                    value={isAdmin ? createForm.role : ROLES.EMPLOYEE}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        role: e.target.value,
                      }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none disabled:bg-slate-50"
                  >
                    {ROLE_OPTIONS.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="user-department"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Department {departments.length > 0 ? '*' : ''}
                  </label>
                  <select
                    id="user-department"
                    required={departments.length > 0}
                    value={createForm.department}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        department: e.target.value,
                      }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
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
                    htmlFor="user-designation"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Designation {departments.length > 0 ? '*' : ''}
                  </label>
                  <input
                    id="user-designation"
                    type="text"
                    required={departments.length > 0}
                    value={createForm.designation}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        designation: e.target.value,
                      }))
                    }
                    placeholder="Software Engineer"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-reporting-manager"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Reporting Manager
                  </label>
                  <select
                    id="user-reporting-manager"
                    value={createForm.reportingManager}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        reportingManager: e.target.value,
                      }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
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
                    htmlFor="user-status"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Account Status
                  </label>
                  <select
                    id="user-status"
                    value={createForm.isActive ? 'true' : 'false'}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        isActive: e.target.value === 'true',
                      }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                  >
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="user-temp-password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Temporary Password *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateForm((prev) => ({
                          ...prev,
                          password: generateTemporaryPassword(),
                        }));
                        setShowPassword(true);
                      }}
                      className="text-xs font-medium text-brand-600 hover:text-brand-700"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="relative mt-1">
                    <input
                      id="user-temp-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={createForm.password}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          password: e.target.value,
                        }))
                      }
                      placeholder="Minimum 8 characters"
                      className="block w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 text-sm focus:border-brand-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? 'Hide temporary password'
                          : 'Show temporary password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Required to change password on first login.
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
