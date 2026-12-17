import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Briefcase,
  Loader2,
  X,
} from 'lucide-react';
import { getAssigneeInsightsRequest } from '../../services/projectService';
import {
  createTaskRequest,
  updateTaskRequest,
} from '../../services/taskService';
import { formatUtcDate, LEAVE_TYPE_LABELS } from '../../utils/workforceFormatters';

const EMPTY_FORM = {
  project: '',
  title: '',
  description: '',
  assignee: '',
  priority: 'medium',
  status: 'todo',
  dueDate: '',
  estimatedHours: '',
  actualHours: '',
  tags: '',
};

const toDateInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

export default function TaskFormModal({
  isOpen,
  mode = 'create',
  task = null,
  fixedProjectId = '',
  projects = [],
  onClose,
  onSuccess,
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [candidates, setCandidates] = useState([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (mode === 'edit' && task) {
      setForm({
        project: task.project?.id || fixedProjectId || '',
        title: task.title || '',
        description: task.description || '',
        assignee: task.assignee?.id || '',
        priority: task.priority || 'medium',
        status: task.status || 'todo',
        dueDate: toDateInput(task.dueDate),
        estimatedHours:
          task.estimatedHours !== undefined ? String(task.estimatedHours) : '0',
        actualHours:
          task.actualHours !== undefined ? String(task.actualHours) : '0',
        tags: Array.isArray(task.tags) ? task.tags.join(', ') : '',
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        project: fixedProjectId || projects[0]?.id || '',
      });
    }
  }, [isOpen, mode, task, fixedProjectId, projects]);

  // Fetch project member availability, workload, and leave conflict warnings live
  useEffect(() => {
    if (!isOpen || !form.project) {
      setCandidates([]);
      return;
    }

    let active = true;
    setLoadingInsights(true);
    getAssigneeInsightsRequest(form.project, {
      dueDate: form.dueDate || undefined,
    })
      .then((data) => {
        if (active) setCandidates(data?.candidates || []);
      })
      .catch(() => {
        if (active) setCandidates([]);
      })
      .finally(() => {
        if (active) setLoadingInsights(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, form.project, form.dueDate]);

  if (!isOpen) return null;

  const selectedCandidate = candidates.find(
    (c) => c.employee?.id === form.assignee
  );

  const selectedAtLimit = Boolean(
    selectedCandidate?.workload?.isAtLimit &&
      form.status !== 'done' &&
      !(mode === 'edit' && task?.assignee?.id === form.assignee && task?.status !== 'done')
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.project) {
      setError('Please select a project.');
      return;
    }
    if (form.title.trim().length < 2) {
      setError('Task title must be at least 2 characters.');
      return;
    }

    const parsedTags = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      let result;
      if (mode === 'create') {
        result = await createTaskRequest({
          project: form.project,
          title: form.title.trim(),
          description: form.description.trim(),
          assignee: form.assignee || null,
          priority: form.priority,
          status: form.status,
          dueDate: form.dueDate || null,
          estimatedHours: Number(form.estimatedHours) || 0,
          actualHours: Number(form.actualHours) || 0,
          tags: parsedTags,
        });
      } else {
        result = await updateTaskRequest(task.id, {
          title: form.title.trim(),
          description: form.description.trim(),
          assignee: form.assignee || null,
          priority: form.priority,
          status: form.status,
          dueDate: form.dueDate || null,
          estimatedHours: Number(form.estimatedHours) || 0,
          actualHours: Number(form.actualHours) || 0,
          tags: parsedTags,
        });
      }
      onSuccess(result);
    } catch (err) {
      setError(err.message || 'Failed to save task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-form-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2
            id="task-form-title"
            className="text-lg font-semibold text-slate-900"
          >
            {mode === 'create' ? 'Create Task' : 'Edit Task'}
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
          {!fixedProjectId && mode === 'create' && (
            <div>
              <label
                htmlFor="task-project"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Project
              </label>
              <select
                id="task-project"
                required
                value={form.project}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    project: e.target.value,
                    assignee: '',
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Select project...</option>
                {projects
                  .filter((pr) => pr.status !== 'cancelled')
                  .map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name} ({pr.projectCode})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="task-title"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Task Title
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={form.title}
              onChange={(e) =>
                setForm((p) => ({ ...p, title: e.target.value }))
              }
              placeholder="Implement REST endpoint pagination"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="task-priority"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Priority
              </label>
              <select
                id="task-priority"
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

            <div>
              <label
                htmlFor="task-status"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Status
              </label>
              <select
                id="task-status"
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="in_review">In Review</option>
                <option value="done">Done</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="task-assignee"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Assignee (Project Members Only)
              </label>
              <select
                id="task-assignee"
                value={form.assignee}
                onChange={(e) =>
                  setForm((p) => ({ ...p, assignee: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">Unassigned</option>
                {candidates.map((c) => (
                  <option key={c.employee.id} value={c.employee.id}>
                    {c.employee.fullName} ({c.workload.totalActiveTasks}/
                    {c.workload.workloadLimit} active
                    {c.hasLeaveConflict ? ' · Leave conflict' : ''})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-due"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Due Date
              </label>
              <input
                id="task-due"
                type="date"
                value={form.dueDate}
                onChange={(e) =>
                  setForm((p) => ({ ...p, dueDate: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          {/* Unified Workload & Leave Conflict Insights */}
          {loadingInsights && form.project && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking member workload &amp; approved leave availability...
            </div>
          )}

          {selectedCandidate && (
            <div className="space-y-2">
              <div
                className={`rounded-lg border px-3 py-2.5 text-xs ${
                  selectedAtLimit
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : selectedCandidate.workload.isNearLimit
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>
                    Workload: {selectedCandidate.workload.totalActiveTasks} /{' '}
                    {selectedCandidate.workload.workloadLimit} active tasks
                    {selectedAtLimit ? ' (Limit reached)' : ''}
                  </span>
                </div>
                <p className="mt-1 text-[11px]">
                  In Progress: {selectedCandidate.workload.inProgressTasks} · In
                  Review: {selectedCandidate.workload.inReviewTasks} · High/Urgent:{' '}
                  {selectedCandidate.workload.highUrgentTasks} · Overdue:{' '}
                  {selectedCandidate.workload.overdueTasks}
                </p>
              </div>

              {selectedCandidate.hasLeaveConflict && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">
                      Approved Leave Conflict Warning
                    </p>
                    {selectedCandidate.leaveConflicts
                      .filter((l) =>
                        form.dueDate ? l.overlapsDueDate : l.isOnLeaveToday
                      )
                      .map((l) => (
                        <p key={l.id} className="mt-0.5">
                          {LEAVE_TYPE_LABELS[l.leaveType] || l.leaveType}:{' '}
                          {formatUtcDate(l.startDate)} —{' '}
                          {formatUtcDate(l.endDate)} ({l.totalDays}d). Assignment
                          remains permitted.
                        </p>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="task-est"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Estimated Hours
              </label>
              <input
                id="task-est"
                type="number"
                min="0"
                max="1000"
                step="0.5"
                value={form.estimatedHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, estimatedHours: e.target.value }))
                }
                placeholder="8"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label
                htmlFor="task-act"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Actual Hours
              </label>
              <input
                id="task-act"
                type="number"
                min="0"
                max="1000"
                step="0.5"
                value={form.actualHours}
                onChange={(e) =>
                  setForm((p) => ({ ...p, actualHours: e.target.value }))
                }
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label
                htmlFor="task-tags"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Tags
              </label>
              <input
                id="task-tags"
                type="text"
                value={form.tags}
                onChange={(e) =>
                  setForm((p) => ({ ...p, tags: e.target.value }))
                }
                placeholder="api, auth"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="task-desc"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="task-desc"
              rows={3}
              maxLength={4000}
              value={form.description}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Acceptance criteria and implementation notes..."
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
              {mode === 'create' ? 'Create Task' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
