import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import {
  createProjectRequest,
  updateProjectRequest,
} from '../../services/projectService';
import { ROLES } from '../../utils/navigationConfig';

const EMPTY_FORM = {
  name: '',
  projectCode: '',
  department: '',
  owner: '',
  startDate: '',
  endDate: '',
  priority: 'medium',
  status: 'planning',
  description: '',
};

const toDateInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

export default function ProjectFormModal({
  isOpen,
  mode = 'create',
  project = null,
  departments = [],
  employees = [],
  currentUser,
  onClose,
  onSuccess,
}) {
  const isAdmin = currentUser?.role === ROLES.ADMIN;
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (mode === 'edit' && project) {
      setForm({
        name: project.name || '',
        projectCode: project.projectCode || '',
        department: project.department?.id || '',
        owner: project.owner?.id || '',
        startDate: toDateInput(project.startDate),
        endDate: toDateInput(project.endDate),
        priority: project.priority || 'medium',
        status: project.status || 'planning',
        description: project.description || '',
      });
    } else {
      const activeDept = departments.find((d) => d.isActive !== false);
      setForm({
        ...EMPTY_FORM,
        department: activeDept?.id || '',
        owner: currentUser?.employee || '',
      });
    }
  }, [isOpen, mode, project, departments, currentUser]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.name.trim().length < 2) {
      setError('Project name must be at least 2 characters.');
      return;
    }
    if (!form.projectCode.trim()) {
      setError('Project code is required.');
      return;
    }
    if (!form.department) {
      setError('Please select a department.');
      return;
    }
    if (!form.startDate || !form.endDate) {
      setError('Please select both start date and end date.');
      return;
    }
    if (form.endDate < form.startDate) {
      setError('End date must be on or after start date.');
      return;
    }

    setSubmitting(true);
    try {
      let saved;
      if (mode === 'create') {
        const payload = {
          name: form.name.trim(),
          projectCode: form.projectCode.trim().toUpperCase(),
          department: form.department,
          startDate: form.startDate,
          endDate: form.endDate,
          priority: form.priority,
          status: form.status,
          description: form.description.trim(),
        };
        if (isAdmin && form.owner) {
          payload.owner = form.owner;
        }
        saved = await createProjectRequest(payload);
      } else {
        const payload = {
          name: form.name.trim(),
          department: form.department,
          startDate: form.startDate,
          endDate: form.endDate,
          priority: form.priority,
          description: form.description.trim(),
        };
        if (isAdmin && form.owner) {
          payload.owner = form.owner;
        }
        saved = await updateProjectRequest(project.id, payload);
      }
      onSuccess(saved);
    } catch (err) {
      setError(err.message || 'Failed to save project');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-form-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2
            id="project-form-title"
            className="text-lg font-semibold text-slate-900"
          >
            {mode === 'create' ? 'Create Project' : 'Edit Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="proj-name"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Project Name
              </label>
              <input
                id="proj-name"
                type="text"
                required
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="WorkBoard Core API"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label
                htmlFor="proj-code"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Project Code
              </label>
              <input
                id="proj-code"
                type="text"
                required
                disabled={mode === 'edit'}
                value={form.projectCode}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    projectCode: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="WB-CORE"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="proj-dept"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Department
              </label>
              <select
                id="proj-dept"
                required
                value={form.department}
                onChange={(e) =>
                  setForm((p) => ({ ...p, department: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Select department...</option>
                {departments
                  .filter((d) => d.isActive !== false || d.id === form.department)
                  .map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="proj-priority"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Priority
              </label>
              <select
                id="proj-priority"
                value={form.priority}
                onChange={(e) =>
                  setForm((p) => ({ ...p, priority: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          {isAdmin && employees.length > 0 && (
            <div>
              <label
                htmlFor="proj-owner"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Project Owner (Lead)
              </label>
              <select
                id="proj-owner"
                value={form.owner}
                onChange={(e) =>
                  setForm((p) => ({ ...p, owner: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Default to current account</option>
                {employees
                  .filter((emp) => emp.employmentStatus === 'active')
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeId})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="proj-start"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Start Date
              </label>
              <input
                id="proj-start"
                type="date"
                required
                value={form.startDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, startDate: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label
                htmlFor="proj-end"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                End Date
              </label>
              <input
                id="proj-end"
                type="date"
                required
                value={form.endDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, endDate: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          {mode === 'create' && (
            <div>
              <label
                htmlFor="proj-status"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Initial Status
              </label>
              <select
                id="proj-status"
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="proj-desc"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={3}
              maxLength={3000}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Scope, milestones, and deliverables..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'create' ? 'Create Project' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
