import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Loader2,
  Pencil,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deleteDepartmentRequest,
  getDepartmentByIdRequest,
  updateDepartmentStatusRequest,
} from '../services/departmentService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import DepartmentFormModal from '../components/departments/DepartmentFormModal';
import { ROLES } from '../utils/navigationConfig';
import {
  EMPLOYMENT_STATUS_LABELS,
  EMPLOYMENT_STATUS_VARIANTS,
  EMPLOYMENT_TYPE_LABELS,
} from '../utils/workforceFormatters';

export default function DepartmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isAdmin = user?.role === ROLES.ADMIN;
  const canEdit = [ROLES.ADMIN, ROLES.HR].includes(user?.role);

  const [department, setDepartment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadDepartment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getDepartmentByIdRequest(id);
      setDepartment(data);
    } catch (err) {
      setError(err.message || 'Unable to load department');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDepartment();
  }, [loadDepartment]);

  const handleToggleStatus = async () => {
    if (!department) return;
    setBusy(true);
    setError('');
    try {
      const updated = await updateDepartmentStatusRequest(
        department.id,
        !department.isActive
      );
      setDepartment(updated);
    } catch (err) {
      setError(err.message || 'Failed to update department status');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await deleteDepartmentRequest(id);
      navigate('/departments', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to delete department');
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
        Loading department details...
      </div>
    );
  }

  if (error && !department) {
    return (
      <div className="space-y-4">
        <Link
          to="/departments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Departments
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/departments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Departments
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
          )}
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleToggleStatus}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {department.isActive ? 'Deactivate' : 'Activate'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-1.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-semibold text-slate-900">
                  {department.name}
                </h1>
                <StatusBadge variant="brand">{department.code}</StatusBadge>
                <StatusBadge
                  variant={department.isActive ? 'success' : 'warning'}
                >
                  {department.isActive ? 'Active' : 'Inactive'}
                </StatusBadge>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {department.description || 'No description provided.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
            <div>
              <p className="text-xs text-slate-500">Active Employees</p>
              <p className="text-lg font-semibold text-slate-900">
                {department.activeEmployeeCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Assigned</p>
              <p className="text-lg font-semibold text-slate-900">
                {department.employeeCount}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-slate-200 pt-4 text-sm text-slate-700">
          <UserCheck className="h-4 w-4 text-slate-400" />
          <span className="text-slate-500">Department Head:</span>
          {department.departmentHead ? (
            <Link
              to={`/employees/${department.departmentHead.id}`}
              className="font-medium text-brand-600 hover:underline"
            >
              {department.departmentHead.firstName}{' '}
              {department.departmentHead.lastName} (
              {department.departmentHead.employeeId})
            </Link>
          ) : (
            <span>Unassigned</span>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Assigned Employees ({department.employees?.length || 0})
            </h2>
          </div>
        </div>

        {!department.employees || department.employees.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No employees are currently assigned to this department.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-5 py-3">Designation</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {department.employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <Link
                        to={`/employees/${emp.id}`}
                        className="font-medium text-slate-900 hover:text-brand-600"
                      >
                        {emp.fullName}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {emp.employeeId} · {emp.email}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">
                      {emp.designation}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {EMPLOYMENT_TYPE_LABELS[emp.employmentType]}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge
                        variant={
                          EMPLOYMENT_STATUS_VARIANTS[emp.employmentStatus] ||
                          'neutral'
                        }
                      >
                        {EMPLOYMENT_STATUS_LABELS[emp.employmentStatus]}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DepartmentFormModal
        isOpen={showEdit}
        mode="edit"
        initialDepartment={department}
        onClose={() => setShowEdit(false)}
        onSaved={(updated) => {
          setDepartment(updated);
          setShowEdit(false);
        }}
      />

      <ConfirmModal
        isOpen={confirmDelete}
        title="Delete Department"
        message={`Delete "${department.name}"? Departments containing employees cannot be deleted.`}
        confirmLabel="Delete Department"
        loading={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
