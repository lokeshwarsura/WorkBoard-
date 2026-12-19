import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import {
  deleteDepartmentRequest,
  listDepartmentsRequest,
  updateDepartmentStatusRequest,
} from '../services/departmentService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import DepartmentFormModal from '../components/departments/DepartmentFormModal';
import { ROLES } from '../utils/navigationConfig';

export default function DepartmentsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const canEdit = [ROLES.ADMIN, ROLES.HR].includes(user?.role);

  const [departments, setDepartments] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('name');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalState, setModalState] = useState({
    open: false,
    mode: 'create',
    department: null,
  });
  const [confirmAction, setConfirmAction] = useState(null);
  const [processing, setProcessing] = useState(false);

  const filterKey = `${debouncedSearch}|${statusFilter}|${sortBy}`;
  const prevFilterKeyRef = useRef(filterKey);

  const loadDepartments = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError('');
      try {
        const res = await listDepartmentsRequest({
          page: targetPage,
          limit: 12,
          search: debouncedSearch.trim() || undefined,
          isActive: canEdit && statusFilter !== '' ? statusFilter : undefined,
          sortBy,
          sortOrder: 'asc',
        });
        setDepartments(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setError(err.message || 'Failed to load departments');
      } finally {
        setLoading(false);
      }
    },
    [page, debouncedSearch, canEdit, statusFilter, sortBy]
  );

  useEffect(() => {
    if (prevFilterKeyRef.current !== filterKey) {
      prevFilterKeyRef.current = filterKey;
      if (page !== 1) {
        setPage(1);
        return;
      }
    }
    loadDepartments(page);
  }, [filterKey, loadDepartments, page]);

  const handleConfirmExecute = async () => {
    if (!confirmAction) return;
    setProcessing(true);
    setError('');
    setNotice('');
    try {
      const { type, department } = confirmAction;
      if (type === 'delete') {
        await deleteDepartmentRequest(department.id);
        setNotice(`Deleted department ${department.name}.`);
        setConfirmAction(null);
        if (page !== 1) {
          setPage(1);
        } else {
          await loadDepartments(1);
        }
      } else if (type === 'status') {
        const updated = await updateDepartmentStatusRequest(
          department.id,
          !department.isActive
        );
        setNotice(
          `${updated.name} is now ${updated.isActive ? 'active' : 'inactive'}.`
        );
        setConfirmAction(null);
        await loadDepartments(page);
      }
    } catch (err) {
      setError(err.message || 'Department operation failed');
      setConfirmAction(null);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Departments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Organizational units, department heads, and active headcounts.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() =>
              setModalState({ open: true, mode: 'create', department: null })
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Create Department
          </button>
        )}
      </div>

      {/* Search & Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search department name, code, or description..."
            aria-label="Search departments"
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none"
          />
        </div>

        {canEdit && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter department status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        )}

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort departments"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="name">Sort: Name</option>
          <option value="code">Sort: Code</option>
        </select>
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

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-sm text-slate-500 shadow-sm">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
          Loading departments...
        </div>
      ) : departments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white py-14 text-center shadow-sm">
          <Building2 className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            No departments matched your search
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => (
            <div
              key={dept.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/departments/${dept.id}`}
                        className="text-base font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {dept.name}
                      </Link>
                      <StatusBadge variant="brand">{dept.code}</StatusBadge>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                      {dept.description || 'No description added.'}
                    </p>
                  </div>
                  <StatusBadge variant={dept.isActive ? 'success' : 'warning'}>
                    {dept.isActive ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Department Head</span>
                    <span className="font-medium text-slate-800">
                      {dept.departmentHead
                        ? `${dept.departmentHead.firstName} ${dept.departmentHead.lastName}`
                        : 'Unassigned'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-slate-500">
                      <Users className="h-3.5 w-3.5" /> Employees
                    </span>
                    <span className="font-semibold text-slate-900">
                      {dept.activeEmployeeCount} active / {dept.employeeCount}{' '}
                      total
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <Link
                  to={`/departments/${dept.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:text-brand-700"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Details
                </Link>

                <div className="flex items-center gap-1.5">
                  {canEdit && (
                    <button
                      type="button"
                      title="Edit Department"
                      onClick={() =>
                        setModalState({
                          open: true,
                          mode: 'edit',
                          department: dept,
                        })
                      }
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        title={
                          dept.isActive
                            ? 'Deactivate Department'
                            : 'Activate Department'
                        }
                        onClick={() =>
                          setConfirmAction({ type: 'status', department: dept })
                        }
                        className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete Department"
                        onClick={() =>
                          setConfirmAction({ type: 'delete', department: dept })
                        }
                        className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs text-slate-600 shadow-sm">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.total} departments)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      <DepartmentFormModal
        isOpen={modalState.open}
        mode={modalState.mode}
        initialDepartment={modalState.department}
        onClose={() =>
          setModalState({ open: false, mode: 'create', department: null })
        }
        onSaved={async (saved) => {
          setModalState({ open: false, mode: 'create', department: null });
          setNotice(
            modalState.mode === 'edit'
              ? `Updated department ${saved.name}.`
              : `Created department ${saved.name} (${saved.code}).`
          );
          await loadDepartments(modalState.mode === 'edit' ? page : 1);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'delete'
            ? 'Delete Department'
            : confirmAction?.department?.isActive
            ? 'Deactivate Department'
            : 'Activate Department'
        }
        message={
          confirmAction?.type === 'delete'
            ? `Delete "${confirmAction?.department?.name}"? Departments with assigned employees cannot be deleted.`
            : confirmAction?.department?.isActive
            ? `Deactivate "${confirmAction?.department?.name}"? Active employees must be reassigned before deactivating.`
            : `Reactivate "${confirmAction?.department?.name}"?`
        }
        confirmLabel={
          confirmAction?.type === 'delete'
            ? 'Delete'
            : confirmAction?.department?.isActive
            ? 'Deactivate'
            : 'Activate'
        }
        confirmVariant={
          confirmAction?.type === 'delete' ||
          confirmAction?.department?.isActive
            ? 'danger'
            : 'brand'
        }
        loading={processing}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmExecute}
      />
    </div>
  );
}
