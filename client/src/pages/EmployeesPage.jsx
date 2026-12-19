import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import {
  deleteEmployeeRequest,
  listEmployeesRequest,
  updateEmployeeStatusRequest,
} from '../services/employeeService';
import { listDepartmentsRequest } from '../services/departmentService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import EmployeeFormModal from '../components/employees/EmployeeFormModal';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  ROLES,
} from '../utils/navigationConfig';
import {
  EMPLOYMENT_STATUS_LABELS,
  EMPLOYMENT_STATUS_VARIANTS,
  EMPLOYMENT_TYPE_LABELS,
  formatDate,
} from '../utils/workforceFormatters';

export default function EmployeesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const canManage = [ROLES.ADMIN, ROLES.HR].includes(user?.role);
  const isManager = user?.role === ROLES.MANAGER;
  const canCreate = [ROLES.ADMIN, ROLES.HR, ROLES.MANAGER].includes(user?.role);

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [scope, setScope] = useState('all');
  const [sortBy, setSortBy] = useState('joiningDate');
  const [sortOrder, setSortOrder] = useState('desc');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [modalState, setModalState] = useState({
    open: false,
    mode: 'create',
    employee: null,
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    listDepartmentsRequest({ limit: 100 })
      .then((res) => setDepartments(res.data || []))
      .catch(() => {});
  }, []);

  const filterKey = `${debouncedSearch}|${departmentFilter}|${roleFilter}|${statusFilter}|${typeFilter}|${scope}|${sortBy}|${sortOrder}`;
  const prevFilterKeyRef = useRef(filterKey);

  const loadEmployees = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError('');
      try {
        const res = await listEmployeesRequest({
          page: targetPage,
          limit: 10,
          search: debouncedSearch.trim() || undefined,
          department: departmentFilter || undefined,
          role: roleFilter || undefined,
          employmentStatus: statusFilter || undefined,
          employmentType: typeFilter || undefined,
          scope: isManager ? scope : undefined,
          sortBy,
          sortOrder,
        });
        setEmployees(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setError(err.message || 'Failed to load employees');
      } finally {
        setLoading(false);
      }
    },
    [
      page,
      debouncedSearch,
      departmentFilter,
      roleFilter,
      statusFilter,
      typeFilter,
      isManager,
      scope,
      sortBy,
      sortOrder,
    ]
  );

  useEffect(() => {
    if (prevFilterKeyRef.current !== filterKey) {
      prevFilterKeyRef.current = filterKey;
      if (page !== 1) {
        setPage(1);
        return;
      }
    }
    loadEmployees(page);
  }, [filterKey, loadEmployees, page]);

  const handleClearFilters = () => {
    setSearch('');
    setDepartmentFilter('');
    setRoleFilter('');
    setStatusFilter('');
    setTypeFilter('');
    setScope('all');
    setSortBy('joiningDate');
    setSortOrder('desc');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search) ||
    Boolean(departmentFilter) ||
    Boolean(roleFilter) ||
    Boolean(statusFilter) ||
    Boolean(typeFilter) ||
    scope !== 'all';

  const handleStatusChange = async (employee, newStatus) => {
    setBusyId(employee.id);
    setError('');
    setNotice('');
    try {
      const updated = await updateEmployeeStatusRequest(employee.id, newStatus);
      setEmployees((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setNotice(
        `Updated status for ${updated.fullName} to ${EMPLOYMENT_STATUS_LABELS[updated.employmentStatus]}.`
      );
    } catch (err) {
      setError(err.message || 'Failed to update employee status');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      await deleteEmployeeRequest(deleteTarget.id);
      setNotice(`Removed employee ${deleteTarget.fullName}.`);
      setDeleteTarget(null);
      await loadEmployees(1);
      setPage(1);
    } catch (err) {
      setError(err.message || 'Unable to delete employee');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Employee Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and manage workforce records across departments.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() =>
              setModalState({ open: true, mode: 'create', employee: null })
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        )}
      </div>

      {/* Search & Filters */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, employee ID, or role..."
              aria-label="Search employees"
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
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
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by employment status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            {canManage && <option value="terminated">Terminated</option>}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by employment type"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Types</option>
            {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-600 focus:outline-none"
          >
            <option value="">All Roles</option>
            <option value={ROLES.ADMIN}>{ROLE_LABELS[ROLES.ADMIN]}</option>
            <option value={ROLES.HR}>{ROLE_LABELS[ROLES.HR]}</option>
            <option value={ROLES.MANAGER}>{ROLE_LABELS[ROLES.MANAGER]}</option>
            <option value={ROLES.EMPLOYEE}>{ROLE_LABELS[ROLES.EMPLOYEE]}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {isManager && (
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value);
                  setPage(1);
                }}
                aria-label="Directory scope"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="all">Company Directory</option>
                <option value="team">My Direct Reports</option>
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              aria-label="Sort employees by"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="joiningDate">Sort: Joining Date</option>
              <option value="firstName">Sort: Name</option>
              <option value="employeeId">Sort: Employee ID</option>
            </select>

            <select
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                setPage(1);
              }}
              aria-label="Sort direction"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="desc">Newest / Z–A</option>
              <option value="asc">Oldest / A–Z</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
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

      {/* Directory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
            Loading employees...
          </div>
        ) : employees.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <Users className="h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No employees found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try adjusting your search or filter criteria.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {employees.map((emp) => {
                  const isProtectedAdminRow =
                    emp.user?.role === ROLES.ADMIN || Boolean(emp.user?.isProtected);
                  const canMutateRow =
                    isAdmin || (canManage && !isProtectedAdminRow);
                  const canDeleteRow = isAdmin && !isProtectedAdminRow;
                  return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
                          {emp.firstName?.[0]}
                          {emp.lastName?.[0]}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/employees/${emp.id}`}
                              className="font-medium text-slate-900 hover:text-brand-600"
                            >
                              {emp.fullName}
                            </Link>
                            {emp.user?.role && (
                              <StatusBadge
                                variant={
                                  ROLE_BADGE_VARIANTS[emp.user.role] || 'neutral'
                                }
                              >
                                {ROLE_LABELS[emp.user.role] || emp.user.role}
                              </StatusBadge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {emp.employeeId} · {emp.designation}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      {emp.department ? (
                        <Link
                          to={`/departments/${emp.department.id}`}
                          className="font-medium text-slate-700 hover:text-brand-600"
                        >
                          {emp.department.name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {EMPLOYMENT_TYPE_LABELS[emp.employmentType] ||
                        emp.employmentType}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatDate(emp.joiningDate)}
                    </td>
                    <td className="px-5 py-3.5">
                      {canMutateRow ? (
                        <select
                          value={emp.employmentStatus}
                          disabled={busyId === emp.id}
                          onChange={(e) =>
                            handleStatusChange(emp, e.target.value)
                          }
                          aria-label={`Change status for ${emp.fullName}`}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-brand-600 focus:outline-none"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                          <option value="terminated">Terminated</option>
                        </select>
                      ) : (
                        <StatusBadge
                          variant={
                            EMPLOYMENT_STATUS_VARIANTS[emp.employmentStatus] ||
                            'neutral'
                          }
                        >
                          {EMPLOYMENT_STATUS_LABELS[emp.employmentStatus] ||
                            emp.employmentStatus}
                        </StatusBadge>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/employees/${emp.id}`}
                          title="View Details"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        {canMutateRow && (
                          <button
                            type="button"
                            title="Edit Employee"
                            onClick={() =>
                              setModalState({
                                open: true,
                                mode: 'edit',
                                employee: emp,
                              })
                            }
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDeleteRow && (
                          <button
                            type="button"
                            title="Delete Employee"
                            onClick={() => setDeleteTarget(emp)}
                            className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {meta.total > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} employees)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <EmployeeFormModal
        isOpen={modalState.open}
        mode={modalState.mode}
        initialEmployee={modalState.employee}
        preloadedDepartments={departments}
        onClose={() =>
          setModalState({ open: false, mode: 'create', employee: null })
        }
        onSaved={async (saved) => {
          setModalState({ open: false, mode: 'create', employee: null });
          setNotice(
            modalState.mode === 'edit'
              ? `Updated profile for ${saved.fullName}.`
              : `Created employee ${saved.fullName} (${saved.employeeId}).`
          );
          if (modalState.mode === 'create' && page !== 1) {
            setPage(1);
          } else {
            await loadEmployees(modalState.mode === 'edit' ? page : 1);
          }
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Employee Record"
        message={`Are you sure you want to delete ${deleteTarget?.fullName} (${deleteTarget?.employeeId})? This removes both their employee profile and login account. Employees acting as department heads or managers cannot be deleted until reassigned.`}
        confirmLabel="Delete Employee"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
