import { useEffect, useState } from 'react';
import { Building2, Loader2, X } from 'lucide-react';
import {
  createDepartmentRequest,
  updateDepartmentRequest,
} from '../../services/departmentService';
import { listEmployeesRequest } from '../../services/employeeService';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../utils/navigationConfig';

const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
  departmentHead: '',
};

export default function DepartmentFormModal({
  isOpen,
  mode = 'create',
  initialDepartment = null,
  onClose,
  onSaved,
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;
  const isEdit = mode === 'edit' && Boolean(initialDepartment);

  const [form, setForm] = useState(EMPTY_FORM);
  const [employees, setEmployees] = useState([]);
  const [loadingHeads, setLoadingHeads] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');

    if (isEdit && initialDepartment) {
      setForm({
        name: initialDepartment.name || '',
        code: initialDepartment.code || '',
        description: initialDepartment.description || '',
        departmentHead: initialDepartment.departmentHead?.id || '',
      });
    } else {
      setForm(EMPTY_FORM);
    }

    setLoadingHeads(true);
    listEmployeesRequest({ limit: 100, employmentStatus: 'active' })
      .then((res) => setEmployees(res.data || []))
      .catch(() => {})
      .finally(() => setLoadingHeads(false));
  }, [isOpen, isEdit, initialDepartment]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        departmentHead: form.departmentHead || null,
      };
      if (!isEdit || isAdmin) {
        payload.code = form.code.trim().toUpperCase();
      }

      const saved = isEdit
        ? await updateDepartmentRequest(initialDepartment.id, payload)
        : await createDepartmentRequest(payload);

      onSaved(saved);
    } catch (err) {
      const detail = err.errors?.[0]?.message || err.message;
      setError(detail || 'Unable to save department');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dept-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-brand-600" />
            <h2
              id="dept-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {isEdit ? 'Edit Department' : 'Create Department'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close department dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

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
                htmlFor="dept-name"
                className="block text-xs font-medium text-slate-700"
              >
                Department Name *
              </label>
              <input
                id="dept-name"
                type="text"
                required
                minLength={2}
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Engineering"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="dept-code"
                className="block text-xs font-medium text-slate-700"
              >
                Department Code *
              </label>
              <input
                id="dept-code"
                type="text"
                required
                disabled={isEdit && !isAdmin}
                value={form.code}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, code: e.target.value }))
                }
                placeholder="ENG"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:bg-slate-100 disabled:text-slate-500 focus:border-brand-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="dept-head"
              className="block text-xs font-medium text-slate-700"
            >
              Department Head
            </label>
            <select
              id="dept-head"
              disabled={loadingHeads}
              value={form.departmentHead}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, departmentHead: e.target.value }))
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            >
              <option value="">No department head assigned</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dept-desc"
              className="block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="dept-desc"
              rows={3}
              maxLength={500}
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Core responsibilities and functional scope..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            />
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
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? 'Save Department' : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
