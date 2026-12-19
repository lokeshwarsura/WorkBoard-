import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import { listProjectsRequest } from '../services/projectService';
import {
  deleteTaskRequest,
  listTasksRequest,
} from '../services/taskService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import TaskFormModal from '../components/projects/TaskFormModal';
import TaskDetailDrawer from '../components/projects/TaskDetailDrawer';
import { ROLES } from '../utils/navigationConfig';
import {
  formatUtcDate,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  TASK_STATUS_LABELS,
  TASK_STATUS_VARIANTS,
} from '../utils/workforceFormatters';

export default function TasksPage() {
  const { user } = useAuth();
  const canCreateTask = [ROLES.ADMIN, ROLES.MANAGER].includes(user?.role);

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [scope, setScope] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warningNotice, setWarningNotice] = useState('');

  const [taskModal, setTaskModal] = useState({
    open: false,
    mode: 'create',
    task: null,
  });
  const [drawerTaskId, setDrawerTaskId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    listProjectsRequest({ limit: 100 })
      .then((res) => setProjects(res.data || []))
      .catch(() => {});
  }, []);

  const filterKey = `${scope}|${debouncedSearch}|${projectFilter}|${statusFilter}|${priorityFilter}|${overdueOnly}`;
  const prevFilterKeyRef = useRef(filterKey);

  const loadTasks = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError('');
      try {
        const res = await listTasksRequest({
          page: targetPage,
          limit: 10,
          scope: scope === 'my' ? 'my' : undefined,
          project: projectFilter || undefined,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          overdue: overdueOnly ? 'true' : undefined,
          search: debouncedSearch.trim() || undefined,
        });
        setTasks(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setError(err.message || 'Failed to load tasks');
      } finally {
        setLoading(false);
      }
    },
    [
      debouncedSearch,
      overdueOnly,
      page,
      priorityFilter,
      projectFilter,
      scope,
      statusFilter,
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
    loadTasks(page);
  }, [filterKey, loadTasks, page]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteTaskRequest(deleteTarget.id);
      setNotice(`Task "${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
      setDrawerTaskId(null);
      await loadTasks(page);
    } catch (err) {
      setError(err.message || 'Failed to delete task');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleClearFilters = () => {
    setSearch('');
    setProjectFilter('');
    setStatusFilter('');
    setPriorityFilter('');
    setOverdueOnly(false);
  };

  const hasFilters =
    search || projectFilter || statusFilter || priorityFilter || overdueOnly;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Tasks Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Filter tasks across accessible projects, review priorities, and
            inspect workloads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                scope === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Project Tasks
            </button>
            <button
              type="button"
              onClick={() => setScope('my')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                scope === 'my'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Assigned to Me
            </button>
          </div>

          {canCreateTask && projects.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setTaskModal({ open: true, mode: 'create', task: null })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Create Task
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {warningNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <span>{warningNotice}</span>
          <button
            type="button"
            onClick={() => setWarningNotice('')}
            aria-label="Dismiss warning"
            className="text-amber-700 hover:text-amber-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadTasks(page)}
            className="text-xs font-medium underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or tags..."
              aria-label="Search tasks"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.projectCode})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by task status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="done">Done</option>
          </select>

          <select
            aria-label="Filter by task priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>

          <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Overdue Only
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Tasks Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Loading tasks...</span>
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <CheckSquare className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No tasks found
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {hasFilters
                ? 'Try clearing active filters.'
                : 'Tasks from your accessible projects will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setDrawerTaskId(task.id)}
                        className="text-left font-medium text-slate-900 hover:text-indigo-600"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-indigo-600">
                      {task.project?.projectCode || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {task.assignee?.fullName || 'Unassigned'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge
                        variant={PRIORITY_VARIANTS[task.priority] || 'neutral'}
                      >
                        {PRIORITY_LABELS[task.priority] || task.priority}
                      </StatusBadge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge
                        variant={TASK_STATUS_VARIANTS[task.status] || 'neutral'}
                      >
                        {TASK_STATUS_LABELS[task.status] || task.status}
                      </StatusBadge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {task.dueDate ? formatUtcDate(task.dueDate) : '—'}
                      {task.isOverdue && (
                        <span className="ml-1.5 text-xs font-semibold text-red-600">
                          Overdue
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDrawerTaskId(task.id)}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        Open →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing page <strong>{meta.page}</strong> of{' '}
              <strong>{meta.totalPages}</strong> ({meta.total} tasks)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <TaskFormModal
        isOpen={taskModal.open}
        mode={taskModal.mode}
        task={taskModal.task}
        projects={projects}
        onClose={() =>
          setTaskModal({ open: false, mode: 'create', task: null })
        }
        onSuccess={(res) => {
          setTaskModal({ open: false, mode: 'create', task: null });
          setNotice('Task saved successfully.');
          if (res?.warnings?.length > 0) {
            setWarningNotice(res.warnings.map((w) => w.message).join(' '));
          }
          loadTasks(1);
        }}
      />

      <TaskDetailDrawer
        taskId={drawerTaskId}
        isOpen={Boolean(drawerTaskId)}
        currentUser={user}
        onClose={() => setDrawerTaskId(null)}
        onTaskUpdated={() => loadTasks(page)}
        onEditClick={(task) => {
          setDrawerTaskId(null);
          setTaskModal({ open: true, mode: 'edit', task });
        }}
        onDeleteClick={(task) => setDeleteTarget(task)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Task"
        message={
          deleteTarget
            ? `Delete task "${deleteTarget.title}" permanently?`
            : ''
        }
        confirmLabel="Delete Task"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
