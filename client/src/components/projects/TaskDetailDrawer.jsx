import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Briefcase,
  Calendar,
  Clock,
  Loader2,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  addTaskCommentRequest,
  getTaskActivityRequest,
  getTaskByIdRequest,
  getTaskCommentsRequest,
  updateTaskStatusRequest,
} from '../../services/taskService';
import StatusBadge from '../common/StatusBadge';
import { ROLES } from '../../utils/navigationConfig';
import {
  formatUtcDate,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  TASK_STATUS_LABELS,
  TASK_STATUS_VARIANTS,
} from '../../utils/workforceFormatters';

const ALL_STATUSES = ['todo', 'in_progress', 'in_review', 'done'];
const EMPLOYEE_STATUSES = ['todo', 'in_progress', 'in_review'];

export default function TaskDetailDrawer({
  taskId,
  isOpen,
  currentUser,
  onClose,
  onTaskUpdated,
  onEditClick,
  onDeleteClick,
}) {
  const [taskData, setTaskData] = useState(null);
  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [actualHoursInput, setActualHoursInput] = useState('0');

  const loadDetails = useCallback(async () => {
    if (!isOpen || !taskId) return;
    setLoading(true);
    setError('');
    try {
      const [detailRes, commentsRes, activityRes] = await Promise.all([
        getTaskByIdRequest(taskId),
        getTaskCommentsRequest(taskId),
        getTaskActivityRequest(taskId),
      ]);
      setTaskData(detailRes);
      setActualHoursInput(
        detailRes?.task?.actualHours !== undefined
          ? String(detailRes.task.actualHours)
          : '0'
      );
      setComments(commentsRes || []);
      setActivities(activityRes || []);
    } catch (err) {
      setError(err.message || 'Failed to load task details');
    } finally {
      setLoading(false);
    }
  }, [isOpen, taskId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  if (!isOpen) return null;

  const task = taskData?.task;
  const workload = taskData?.workload;
  const warnings = taskData?.warnings || [];

  const isPrivilegedRole = [ROLES.ADMIN, ROLES.MANAGER].includes(
    currentUser?.role
  );
  const isAssignee = Boolean(
    currentUser?.employee &&
      task?.assignee?.id &&
      String(currentUser.employee) === String(task.assignee.id)
  );
  const canEditMeta = Boolean(task?.canEdit && isPrivilegedRole);
  const canChangeStatus = Boolean(
    (task?.canEdit && isPrivilegedRole) ||
      (currentUser?.role === ROLES.EMPLOYEE && isAssignee && task?.status !== 'done')
  );
  const allowedStatuses =
    currentUser?.role === ROLES.EMPLOYEE ? EMPLOYEE_STATUSES : ALL_STATUSES;

  const handleStatusChange = async (newStatus) => {
    if (!task) return;
    setUpdatingStatus(true);
    setError('');
    try {
      const res = await updateTaskStatusRequest(task.id, {
        status: newStatus,
        actualHours: Number(actualHoursInput) || 0,
      });
      await loadDetails();
      onTaskUpdated?.(res);
    } catch (err) {
      setError(err.message || 'Failed to update task status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean) {
      setError('Comment content cannot be empty.');
      return;
    }
    setPostingComment(true);
    setError('');
    try {
      const created = await addTaskCommentRequest(task.id, clean);
      setComments((prev) => [...prev, created]);
      setCommentText('');
      const refreshedActivity = await getTaskActivityRequest(task.id);
      setActivities(refreshedActivity || []);
    } catch (err) {
      setError(err.message || 'Failed to post comment');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-drawer-title"
    >
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-indigo-600">
              {task?.project?.projectCode || 'TASK'} ·{' '}
              {task?.project?.name || 'Task Details'}
            </p>
            <h2
              id="task-drawer-title"
              className="truncate text-lg font-semibold text-slate-900"
            >
              {task?.title || 'Task Details'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {canEditMeta && task && (
              <>
                <button
                  type="button"
                  onClick={() => onEditClick?.(task)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteClick?.(task)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              Loading task details...
            </div>
          ) : task ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  variant={TASK_STATUS_VARIANTS[task.status] || 'neutral'}
                >
                  {TASK_STATUS_LABELS[task.status] || task.status}
                </StatusBadge>
                <StatusBadge
                  variant={PRIORITY_VARIANTS[task.priority] || 'neutral'}
                >
                  {PRIORITY_LABELS[task.priority] || task.priority} Priority
                </StatusBadge>
                {task.isOverdue && (
                  <StatusBadge variant="danger">Overdue</StatusBadge>
                )}
                {task.tags?.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              {warnings.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Leave Conflict Warning</p>
                    {warnings.map((w, idx) => (
                      <p key={idx} className="mt-0.5">
                        {w.message}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-start gap-2">
                  <User className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-500">Assignee</p>
                    <p className="font-semibold text-slate-900">
                      {task.assignee?.fullName || 'Unassigned'}
                    </p>
                    {workload && (
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        <Briefcase className="mr-1 inline h-3 w-3" />
                        Workload: {workload.totalActiveTasks} /{' '}
                        {workload.workloadLimit} active
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-500">Due Date</p>
                    <p className="font-semibold text-slate-900">
                      {task.dueDate ? formatUtcDate(task.dueDate) : 'No due date'}
                    </p>
                    {task.completedAt && (
                      <p className="mt-0.5 text-[11px] text-emerald-700">
                        Completed: {formatUtcDate(task.completedAt)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-500">Hours</p>
                    <p className="font-semibold text-slate-900">
                      {task.actualHours}h actual / {task.estimatedHours}h est.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <User className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-500">Reporter</p>
                    <p className="font-semibold text-slate-900">
                      {task.reporter?.fullName || '—'}
                    </p>
                  </div>
                </div>
              </div>

              {task.description && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Description
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">
                    {task.description}
                  </p>
                </div>
              )}

              {/* Status transition bar */}
              {canChangeStatus ? (
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Move Workflow Status
                      </h3>
                      {currentUser?.role === ROLES.EMPLOYEE && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          You can move assigned tasks up to In Review; Managers
                          or Admins mark Done.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="drawer-actual-hours"
                        className="text-xs text-slate-600"
                      >
                        Actual h:
                      </label>
                      <input
                        id="drawer-actual-hours"
                        type="number"
                        min="0"
                        max="1000"
                        step="0.5"
                        value={actualHoursInput}
                        onChange={(e) => setActualHoursInput(e.target.value)}
                        className="w-16 rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {allowedStatuses.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updatingStatus || task.status === st}
                        onClick={() => handleStatusChange(st)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                          task.status === st
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        } disabled:opacity-70`}
                      >
                        {TASK_STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ) : currentUser?.role === ROLES.EMPLOYEE &&
                isAssignee &&
                task?.status === 'done' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-800">
                  This task is marked <strong>Done</strong>. Completed tasks can
                  only be reopened by a Manager or Admin.
                </div>
              ) : null}

              {/* Comments Section */}
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Comments ({comments.length})
                </h3>

                <div className="mt-3 space-y-2.5">
                  {comments.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No comments yet on this task.
                    </p>
                  ) : (
                    comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">
                            {c.author?.fullName || 'Team Member'}
                          </span>
                          <span className="text-slate-400">
                            {new Date(c.createdAt).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700">
                          {c.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {task.canComment && (
                  <form onSubmit={handleCommentSubmit} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write a comment..."
                      aria-label="Task comment"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                    <button
                      type="submit"
                      disabled={postingComment}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {postingComment ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Post
                    </button>
                  </form>
                )}
              </div>

              {/* Activity Timeline */}
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Activity className="h-3.5 w-3.5" />
                  Activity History
                </h3>
                <div className="mt-2.5 space-y-2">
                  {activities.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No task activity recorded yet.
                    </p>
                  ) : (
                    activities.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-2 border-l-2 border-indigo-200 pl-3 text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-800">
                            {act.actor?.fullName || 'System'}:{' '}
                          </span>
                          <span className="text-slate-600">
                            {act.description}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {new Date(act.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
