import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Kanban,
  Loader2,
  Pencil,
  Plus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  addProjectMemberRequest,
  getProjectByIdRequest,
  listProjectActivityRequest,
  listProjectMembersRequest,
  removeProjectMemberRequest,
  updateProjectStatusRequest,
} from '../services/projectService';
import {
  deleteTaskRequest,
  listProjectTasksRequest,
  updateTaskStatusRequest,
} from '../services/taskService';
import { listDepartmentsRequest } from '../services/departmentService';
import { listEmployeesRequest } from '../services/employeeService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import ProjectFormModal from '../components/projects/ProjectFormModal';
import TaskFormModal from '../components/projects/TaskFormModal';
import TaskDetailDrawer from '../components/projects/TaskDetailDrawer';
import KanbanBoardView from '../components/projects/KanbanBoardView';
import { ROLES } from '../utils/navigationConfig';
import {
  formatUtcDate,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  PROJECT_MEMBER_ROLE_LABELS,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_VARIANTS,
  TASK_STATUS_LABELS,
  TASK_STATUS_VARIANTS,
} from '../utils/workforceFormatters';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activities, setActivities] = useState([]);

  const [departments, setDepartments] = useState([]);
  const [allEmployees, setAllEmployees] = useState([]);

  const [activeTab, setActiveTab] = useState('tasks');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warningNotice, setWarningNotice] = useState('');

  // Project edit & lifecycle controls
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [updatingProjStatus, setUpdatingProjStatus] = useState(false);

  // Member add/remove state
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('member');
  const [addingMember, setAddingMember] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);

  // Task modal / drawer state
  const [taskModal, setTaskModal] = useState({
    open: false,
    mode: 'create',
    task: null,
  });
  const [drawerTaskId, setDrawerTaskId] = useState(null);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState(null);
  const [deletingTask, setDeletingTask] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projData, membersData, tasksRes, activityRes] = await Promise.all([
        getProjectByIdRequest(id),
        listProjectMembersRequest(id),
        listProjectTasksRequest(id, { limit: 100 }),
        listProjectActivityRequest(id, { limit: 30 }),
      ]);
      setProject(projData);
      setMembers(membersData || []);
      setTasks(tasksRes?.data || []);
      setActivities(activityRes?.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load project workspace');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const departmentsLoadedRef = useRef(false);
  const employeesLoadedRef = useRef(false);

  useEffect(() => {
    if (![ROLES.ADMIN, ROLES.MANAGER].includes(user?.role)) return;

    if (editProjectOpen && !departmentsLoadedRef.current) {
      departmentsLoadedRef.current = true;
      listDepartmentsRequest({ limit: 100 })
        .then((res) => setDepartments(res.data || []))
        .catch(() => {
          departmentsLoadedRef.current = false;
        });
    }

    if ((activeTab === 'members' || editProjectOpen) && !employeesLoadedRef.current) {
      employeesLoadedRef.current = true;
      listEmployeesRequest({ limit: 100, employmentStatus: 'active' })
        .then((res) => setAllEmployees(res.data || []))
        .catch(() => {
          employeesLoadedRef.current = false;
        });
    }
  }, [activeTab, editProjectOpen, user?.role]);

  const handleStatusChange = async (nextStatus) => {
    if (!nextStatus || !project) return;
    setUpdatingProjStatus(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateProjectStatusRequest(project.id, nextStatus);
      setProject(updated);
      setNotice(
        `Project status transitioned to ${
          PROJECT_STATUS_LABELS[updated.status] || updated.status
        }.`
      );
      const actRes = await listProjectActivityRequest(id, { limit: 30 });
      setActivities(actRes?.data || []);
    } catch (err) {
      setError(err.message || 'Failed to update project status');
    } finally {
      setUpdatingProjStatus(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberId) return;
    setAddingMember(true);
    setError('');
    setNotice('');
    try {
      const added = await addProjectMemberRequest(project.id, {
        employee: newMemberId,
        role: newMemberRole,
      });
      setNotice(
        `Added ${added?.employee?.fullName || 'member'} to ${project.name}.`
      );
      setNewMemberId('');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!removeMemberTarget) return;
    setRemovingMember(true);
    setError('');
    setNotice('');
    try {
      await removeProjectMemberRequest(
        project.id,
        removeMemberTarget.employee.id
      );
      setNotice(
        `Removed ${removeMemberTarget.employee.fullName} from project.`
      );
      setRemoveMemberTarget(null);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to remove member');
      setRemoveMemberTarget(null);
    } finally {
      setRemovingMember(false);
    }
  };

  const handleKanbanStatusChange = async (taskId, nextStatus) => {
    setUpdatingTaskId(taskId);
    setError('');
    try {
      await updateTaskStatusRequest(taskId, { status: nextStatus });
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to move task status');
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!deleteTaskTarget) return;
    setDeletingTask(true);
    setError('');
    try {
      await deleteTaskRequest(deleteTaskTarget.id);
      setNotice(`Task "${deleteTaskTarget.title}" deleted.`);
      setDeleteTaskTarget(null);
      setDrawerTaskId(null);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to delete task');
      setDeleteTaskTarget(null);
    } finally {
      setDeletingTask(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
        <span>Loading project workspace...</span>
      </div>
    );
  }

  if (error && !project) {
    return (
      <div className="space-y-4">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects
        </Link>
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (!project) return null;

  const canManage = Boolean(project.canManage);
  const memberIds = new Set(members.map((m) => m.employee?.id));
  const availableToAdd = allEmployees.filter((emp) => !memberIds.has(emp.id));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          All Projects
        </Link>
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

      {/* Header Overview Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                {project.projectCode}
              </span>
              <StatusBadge
                variant={PROJECT_STATUS_VARIANTS[project.status] || 'neutral'}
              >
                {PROJECT_STATUS_LABELS[project.status] || project.status}
              </StatusBadge>
              <StatusBadge
                variant={PRIORITY_VARIANTS[project.priority] || 'neutral'}
              >
                {PRIORITY_LABELS[project.priority] || project.priority} Priority
              </StatusBadge>
            </div>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">
              {project.name}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              {project.description || 'No description provided.'}
            </p>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              {project.allowedNextStatuses?.length > 0 && (
                <select
                  aria-label="Transition project status"
                  disabled={updatingProjStatus}
                  value=""
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Change Status...</option>
                  {project.allowedNextStatuses.map((st) => (
                    <option key={st} value={st}>
                      Move to {PROJECT_STATUS_LABELS[st] || st}
                    </option>
                  ))}
                </select>
              )}

              {project.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => setEditProjectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Project
                </button>
              )}

              {project.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() =>
                    setTaskModal({ open: true, mode: 'create', task: null })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Task
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 text-xs sm:grid-cols-4">
          <div>
            <p className="text-slate-500">Project Owner</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {project.owner?.fullName || '—'} ({project.owner?.employeeId})
            </p>
          </div>
          <div>
            <p className="text-slate-500">Department</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {project.department?.name || '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Timeline</p>
            <p className="mt-0.5 flex items-center gap-1 font-semibold text-slate-900">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              {formatUtcDate(project.startDate)} —{' '}
              {formatUtcDate(project.endDate)}
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between text-slate-500">
              <span>Completion Progress</span>
              <span className="font-semibold text-slate-900">
                {project.progress}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${project.progress}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Tab Controls */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: 'tasks', label: `Tasks (${tasks.length})`, icon: CheckSquare },
          { key: 'kanban', label: 'Kanban Board', icon: Kanban },
          { key: 'members', label: `Members (${members.length})`, icon: Users },
          { key: 'activity', label: 'Activity History', icon: Activity },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                activeTab === tab.key
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab: Tasks Table */}
      {activeTab === 'tasks' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {tasks.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-500">
              No tasks created in this project yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Assignee</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() => setDrawerTaskId(t.id)}
                          className="text-left hover:text-indigo-600"
                        >
                          {t.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {t.assignee?.fullName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          variant={PRIORITY_VARIANTS[t.priority] || 'neutral'}
                        >
                          {PRIORITY_LABELS[t.priority] || t.priority}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          variant={TASK_STATUS_VARIANTS[t.status] || 'neutral'}
                        >
                          {TASK_STATUS_LABELS[t.status] || t.status}
                        </StatusBadge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {t.dueDate ? formatUtcDate(t.dueDate) : '—'}
                        {t.isOverdue && (
                          <span className="ml-1.5 text-xs font-semibold text-red-600">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDrawerTaskId(t.id)}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          Inspect →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Kanban */}
      {activeTab === 'kanban' && (
        <KanbanBoardView
          tasks={tasks}
          currentUser={user}
          canManageProject={canManage}
          updatingTaskId={updatingTaskId}
          onStatusChange={handleKanbanStatusChange}
          onSelectTask={(t) => setDrawerTaskId(t.id)}
        />
      )}

      {/* Tab: Members */}
      {activeTab === 'members' && (
        <div className="space-y-4">
          {canManage && project.status !== 'cancelled' && (
            <form
              onSubmit={handleAddMember}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor="add-member-emp"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Add Active Employee
                </label>
                <select
                  id="add-member-emp"
                  value={newMemberId}
                  onChange={(e) => setNewMemberId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select employee to add...</option>
                  {availableToAdd.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeId}) — {emp.designation}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:w-36">
                <label
                  htmlFor="add-member-role"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Member Role
                </label>
                <select
                  id="add-member-role"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="member">Member</option>
                  <option value="lead">Lead</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={!newMemberId || addingMember}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {addingMember ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Add Member
              </button>
            </form>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Project Role</th>
                    <th className="px-4 py-3">Active Workload</th>
                    <th className="px-4 py-3">Availability Today</th>
                    {canManage && <th className="px-4 py-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {m.employee?.fullName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {m.employee?.employeeId} · {m.employee?.designation}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          variant={m.role === 'lead' ? 'brand' : 'neutral'}
                        >
                          {PROJECT_MEMBER_ROLE_LABELS[m.role] || m.role}
                        </StatusBadge>
                        {m.isProjectOwner && (
                          <span className="ml-1.5 text-[11px] font-medium text-indigo-600">
                            (Owner)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                          <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                          {m.workload?.totalActiveTasks || 0} /{' '}
                          {m.workload?.workloadLimit || 5} active
                        </div>
                        <div className="text-[11px] text-slate-500">
                          High/Urgent: {m.workload?.highUrgentTasks || 0} ·
                          Overdue: {m.workload?.overdueTasks || 0}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {m.onLeaveToday ? (
                          <StatusBadge variant="warning">
                            On Approved Leave Today
                          </StatusBadge>
                        ) : (
                          <StatusBadge variant="success">Available</StatusBadge>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          {!m.isProjectOwner ? (
                            <button
                              type="button"
                              onClick={() => setRemoveMemberTarget(m)}
                              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                            >
                              Remove
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Protected Lead
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Activity History */}
      {activeTab === 'activity' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {activities.length === 0 ? (
            <p className="text-sm text-slate-500">No project activity yet.</p>
          ) : (
            <div className="space-y-3">
              {activities.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-col justify-between gap-1 border-l-2 border-indigo-200 pl-3.5 text-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {act.actor?.fullName || 'System'}:{' '}
                    </span>
                    <span className="text-slate-700">{act.description}</span>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {new Date(act.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ProjectFormModal
        isOpen={editProjectOpen}
        mode="edit"
        project={project}
        departments={departments}
        employees={allEmployees}
        currentUser={user}
        onClose={() => setEditProjectOpen(false)}
        onSuccess={(updated) => {
          setEditProjectOpen(false);
          setProject(updated);
          setNotice('Project details updated.');
          loadAll();
        }}
      />

      <TaskFormModal
        isOpen={taskModal.open}
        mode={taskModal.mode}
        task={taskModal.task}
        fixedProjectId={project.id}
        projects={[project]}
        onClose={() =>
          setTaskModal({ open: false, mode: 'create', task: null })
        }
        onSuccess={(res) => {
          setTaskModal({ open: false, mode: 'create', task: null });
          setNotice('Task saved successfully.');
          if (res?.warnings?.length > 0) {
            setWarningNotice(res.warnings.map((w) => w.message).join(' '));
          }
          loadAll();
        }}
      />

      <TaskDetailDrawer
        taskId={drawerTaskId}
        isOpen={Boolean(drawerTaskId)}
        currentUser={user}
        onClose={() => setDrawerTaskId(null)}
        onTaskUpdated={() => loadAll()}
        onEditClick={(task) => {
          setDrawerTaskId(null);
          setTaskModal({ open: true, mode: 'edit', task });
        }}
        onDeleteClick={(task) => setDeleteTaskTarget(task)}
      />

      <ConfirmModal
        isOpen={Boolean(removeMemberTarget)}
        title="Remove Project Member"
        message={
          removeMemberTarget
            ? `Remove ${removeMemberTarget.employee?.fullName} from ${project.name}? Members with active assigned tasks cannot be removed.`
            : ''
        }
        confirmLabel="Remove Member"
        confirmVariant="danger"
        loading={removingMember}
        onConfirm={handleConfirmRemoveMember}
        onCancel={() => setRemoveMemberTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTaskTarget)}
        title="Delete Task"
        message={
          deleteTaskTarget
            ? `Delete task "${deleteTaskTarget.title}" and all associated comments?`
            : ''
        }
        confirmLabel="Delete Task"
        confirmVariant="danger"
        loading={deletingTask}
        onConfirm={handleConfirmDeleteTask}
        onCancel={() => setDeleteTaskTarget(null)}
      />
    </div>
  );
}
