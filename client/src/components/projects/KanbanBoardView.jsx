import { Calendar, Loader2, User } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { ROLES } from '../../utils/navigationConfig';
import {
  formatUtcDate,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  TASK_STATUS_LABELS,
} from '../../utils/workforceFormatters';

const COLUMNS = [
  { key: 'todo', label: 'To Do', accent: 'border-t-slate-400' },
  { key: 'in_progress', label: 'In Progress', accent: 'border-t-indigo-500' },
  { key: 'in_review', label: 'In Review', accent: 'border-t-amber-500' },
  { key: 'done', label: 'Done', accent: 'border-t-emerald-500' },
];

const EMPLOYEE_ALLOWED = ['todo', 'in_progress', 'in_review'];
const ALL_STATUSES = ['todo', 'in_progress', 'in_review', 'done'];

export default function KanbanBoardView({
  tasks = [],
  currentUser,
  canManageProject = false,
  updatingTaskId = null,
  onStatusChange,
  onSelectTask,
}) {
  const isManagerOrAdmin = [ROLES.ADMIN, ROLES.MANAGER].includes(
    currentUser?.role
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((col) => {
        const columnTasks = tasks.filter((t) => t.status === col.key);
        return (
          <section
            key={col.key}
            aria-label={`${col.label} column`}
            className={`flex min-h-[320px] flex-col rounded-xl border border-slate-200 border-t-4 ${col.accent} bg-slate-50/70 p-3`}
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-slate-800">
                {col.label}
              </h3>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 shadow-sm">
                {columnTasks.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5">
              {columnTasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 px-3 py-6 text-center text-xs text-slate-400">
                  No tasks in {col.label}
                </div>
              ) : (
                columnTasks.map((task) => {
                  const isAssignedEmployee = Boolean(
                    currentUser?.role === ROLES.EMPLOYEE &&
                      currentUser?.employee &&
                      task.assignee?.id &&
                      String(currentUser.employee) === String(task.assignee.id)
                  );
                  const canMove = Boolean(
                    (isManagerOrAdmin && (canManageProject || task.canEdit !== false)) ||
                      (isAssignedEmployee && task.status !== 'done')
                  );
                  const statusChoices =
                    currentUser?.role === ROLES.EMPLOYEE
                      ? EMPLOYEE_ALLOWED
                      : ALL_STATUSES;

                  return (
                    <article
                      key={task.id}
                      className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-indigo-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectTask?.(task)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {task.title}
                        </button>
                        <StatusBadge
                          variant={PRIORITY_VARIANTS[task.priority] || 'neutral'}
                        >
                          {PRIORITY_LABELS[task.priority] || task.priority}
                        </StatusBadge>
                      </div>

                      {task.project?.projectCode && (
                        <p className="mt-1 text-[11px] font-medium text-indigo-600">
                          {task.project.projectCode}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5" />
                          {task.assignee?.fullName || 'Unassigned'}
                        </span>
                        {task.dueDate && (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              task.isOverdue ? 'font-semibold text-red-600' : ''
                            }`}
                          >
                            <Calendar className="h-3.5 w-3.5" />
                            {formatUtcDate(task.dueDate)}
                            {task.isOverdue ? ' (Overdue)' : ''}
                          </span>
                        )}
                      </div>

                      {canMove && (
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <label
                            htmlFor={`kanban-move-${task.id}`}
                            className="sr-only"
                          >
                            Move status for {task.title}
                          </label>
                          <select
                            id={`kanban-move-${task.id}`}
                            aria-label={`Move status for ${task.title}`}
                            disabled={updatingTaskId === task.id}
                            value={task.status}
                            onChange={(e) =>
                              onStatusChange?.(task.id, e.target.value)
                            }
                            className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
                          >
                            {statusChoices.map((st) => (
                              <option key={st} value={st}>
                                {TASK_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                          {updatingTaskId === task.id && (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
                          )}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
