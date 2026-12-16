import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deleteEmployeeRequest,
  getEmployeeByIdRequest,
  updateEmployeeStatusRequest,
} from '../services/employeeService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import EmployeeFormModal from '../components/employees/EmployeeFormModal';
import { ROLES } from '../utils/navigationConfig';
import {
  EMPLOYMENT_STATUS_LABELS,
  EMPLOYMENT_STATUS_VARIANTS,
  EMPLOYMENT_TYPE_LABELS,
  formatDate,
} from '../utils/workforceFormatters';

export default function EmployeeDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const isAdmin = user?.role === ROLES.ADMIN;
  const canManage = [ROLES.ADMIN, ROLES.HR].includes(user?.role);

  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadEmployee = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getEmployeeByIdRequest(id);
      setEmployee(data);
    } catch (err) {
      setError(err.message || 'Unable to load employee profile');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadEmployee();
  }, [loadEmployee]);

  const handleStatusChange = async (nextStatus) => {
    setBusy(true);
    setError('');
    try {
      const updated = await updateEmployeeStatusRequest(id, nextStatus);
      setEmployee(updated);
    } catch (err) {
      setError(err.message || 'Failed to update status');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await deleteEmployeeRequest(id);
      navigate('/employees', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to delete employee');
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
        Loading employee profile...
      </div>
    );
  }

  if (error && !employee) {
    return (
      <div className="space-y-4">
        <Link
          to="/employees"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Employees
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error}
        </div>
      </div>
    );
  }

  const hasPrivateScope = ['full', 'self', 'direct_report'].includes(
    employee?.accessScope
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/employees"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Employees
        </Link>

        {canManage && employee && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={employee.employmentStatus}
              disabled={busy}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Update employment status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="terminated">Terminated</option>
            </select>
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-1.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-lg font-semibold text-brand-700">
              {employee.firstName?.[0]}
              {employee.lastName?.[0]}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold text-slate-900">
                  {employee.fullName}
                </h1>
                <StatusBadge
                  variant={
                    EMPLOYMENT_STATUS_VARIANTS[employee.employmentStatus] ||
                    'neutral'
                  }
                >
                  {EMPLOYMENT_STATUS_LABELS[employee.employmentStatus]}
                </StatusBadge>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {employee.designation} ·{' '}
                <span className="font-mono text-xs">{employee.employeeId}</span>
              </p>
            </div>
          </div>

          <StatusBadge variant="neutral">
            {EMPLOYMENT_TYPE_LABELS[employee.employmentType]}
          </StatusBadge>
        </div>

        <dl className="mt-6 grid gap-5 border-t border-slate-200 pt-6 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Mail className="h-3.5 w-3.5" /> Work Email
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">
              {employee.email}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Building2 className="h-3.5 w-3.5" /> Department
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">
              {employee.department ? (
                <Link
                  to={`/departments/${employee.department.id}`}
                  className="text-brand-600 hover:underline"
                >
                  {employee.department.name} ({employee.department.code})
                </Link>
              ) : (
                '—'
              )}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="h-3.5 w-3.5" /> Joining Date
            </dt>
            <dd className="mt-1 text-sm text-slate-800">
              {formatDate(employee.joiningDate)}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <UserCheck className="h-3.5 w-3.5" /> Reporting Manager
            </dt>
            <dd className="mt-1 text-sm text-slate-800">
              {employee.reportingManager ? (
                <Link
                  to={`/employees/${employee.reportingManager.id}`}
                  className="text-brand-600 hover:underline"
                >
                  {employee.reportingManager.fullName} (
                  {employee.reportingManager.employeeId})
                </Link>
              ) : (
                'None assigned'
              )}
            </dd>
          </div>

          {hasPrivateScope && (
            <>
              <div>
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Phone className="h-3.5 w-3.5" /> Phone
                </dt>
                <dd className="mt-1 text-sm text-slate-800">
                  {employee.phone || 'Not provided'}
                </dd>
              </div>

              <div>
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <MapPin className="h-3.5 w-3.5" /> Location
                </dt>
                <dd className="mt-1 text-sm text-slate-800">
                  {[
                    employee.address?.city,
                    employee.address?.state,
                    employee.address?.country,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Not provided'}
                </dd>
              </div>
            </>
          )}
        </dl>
      </section>

      {!hasPrivateScope && (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
          <Shield className="h-4 w-4 shrink-0 text-slate-400" />
          <span>
            Showing public directory view. Personal phone and address fields are
            restricted to HR, Admin, the employee, and their reporting manager.
          </span>
        </div>
      )}

      <EmployeeFormModal
        isOpen={showEdit}
        mode="edit"
        initialEmployee={employee}
        onClose={() => setShowEdit(false)}
        onSaved={(updated) => {
          setEmployee(updated);
          setShowEdit(false);
        }}
      />

      <ConfirmModal
        isOpen={confirmDelete}
        title="Delete Employee Record"
        message={`Delete ${employee.fullName} (${employee.employeeId}) and their linked user account?`}
        confirmLabel="Delete Employee"
        loading={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
