import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Kanban,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listProjectsRequest } from '../services/projectService';
import {
  deleteTaskRequest,
  listProjectTasksRequest,
  listTasksRequest,
  updateTaskStatusRequest,
} from '../services/taskService';
import KanbanBoardView from '../components/projects/KanbanBoardView';
import TaskFormModal from '../components/projects/TaskFormModal';
import TaskDetailDrawer from '../components/projects/TaskDetailDrawer';
import ConfirmModal from '../components/common/ConfirmModal';
import { ROLES } from '../utils/navigationConfig';

export default function KanbanPage() {
  const { user } = useAuth();
  const canCreateTask = [ROLES.ADMIN, ROLES.MANAGER].includes(user?.role);

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [tasks, setTasks] = useState([]);

  const [loading, setLoading] = useState(true);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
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

  const loadBoardTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = selectedProjectId
        ? await listProjectTasksRequest(selectedProjectId, { limit: 100 })
        : await listTasksRequest({ limit: 100 });
      setTasks(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load Kanban tasks');
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadBoardTasks();
  }, [loadBoardTasks]);

  const handleStatusChange = async (taskId, nextStatus) => {
    setUpdatingTaskId(taskId);
    setError('');
    setNotice('');
    try {
      await updateTaskStatusRequest(taskId, { status: nextStatus });
      setNotice('Task status updated.');
      await loadBoardTasks();
    } catch (err) {
      setError(err.message || 'Failed to move task status');
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteTaskRequest(deleteTarget.id);
      setNotice(`Task "${deleteTarget.title}" deleted.`);
      setDeleteTarget(null);
      setDrawerTaskId(null);
      await loadBoardTasks();
    } catch (err) {
      setError(err.message || 'Failed to delete task');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Kanban Board</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track workflow across To Do, In Progress, In Review, and Done.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter Kanban by project"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Accessible Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.projectCode})
              </option>
            ))}
          </select>

          {canCreateTask && projects.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setTaskModal({ open: true, mode: 'create', task: null })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Task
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
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Loading Kanban columns...</span>
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Kanban className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No tasks on this board
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Select another project or create a task to populate workflow columns.
          </p>
        </div>
      ) : (
        <KanbanBoardView
          tasks={tasks}
          currentUser={user}
          canManageProject={Boolean(selectedProject?.canManage)}
          updatingTaskId={updatingTaskId}
          onStatusChange={handleStatusChange}
          onSelectTask={(t) => setDrawerTaskId(t.id)}
        />
      )}

      <TaskFormModal
        isOpen={taskModal.open}
        mode={taskModal.mode}
        task={taskModal.task}
        fixedProjectId={selectedProjectId || ''}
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
          loadBoardTasks();
        }}
      />

      <TaskDetailDrawer
        taskId={drawerTaskId}
        isOpen={Boolean(drawerTaskId)}
        currentUser={user}
        onClose={() => setDrawerTaskId(null)}
        onTaskUpdated={() => loadBoardTasks()}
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
