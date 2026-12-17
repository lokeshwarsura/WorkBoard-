import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  FolderKanban,
  LockKeyhole,
  Shield,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
} from '../utils/navigationConfig';
import { getMyTodayAttendanceRequest } from '../services/attendanceService';
import { getLeaveBalancesRequest } from '../services/leaveService';
import { listMyProjectsRequest, listProjectsRequest } from '../services/projectService';
import { listTasksRequest } from '../services/taskService';
import {
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_VARIANTS,
  formatTimeInZone,
} from '../utils/workforceFormatters';

const ROLE_CAPABILITIES = {
  admin: [
    'Manage user accounts, assign roles, and control account status',
    'Manage departments, employees, projects, and company analytics (Phases 4–8)',
    'Approve or reject leave requests across the organization (Phase 5)',
  ],
  hr: [
    'View user directory and provision new Employee accounts',
    'Manage employee profiles, attendance monitoring, and leave approvals (Phases 4–5)',
    'Access workforce, attendance, and leave analytics (Phase 8)',
  ],
  manager: [
    'Create and manage assigned projects and team memberships (Phase 6)',
    'Assign tasks with live employee availability & workload checks (Phase 7)',
    'Review leave requests for direct reports (Phase 5)',
  ],
  employee: [
    'Check in / check out and inspect personal attendance history (Phase 5)',
    'Apply for leave and cancel own pending requests (Phase 5)',
    'View assigned projects/tasks and move tasks up to In Review (Phases 6–7)',
  ],
};

export default function DashboardPage() {
  const { user } = useAuth();
  const capabilities = ROLE_CAPABILITIES[user?.role] || [];
  const canManageUsers = ['admin', 'hr'].includes(user?.role);

  const [todayAttendance, setTodayAttendance] = useState(null);
  const [annualBalance, setAnnualBalance] = useState(null);
  const [projectSummary, setProjectSummary] = useState(null);
  const [taskSummary, setTaskSummary] = useState(null);

  useEffect(() => {
    let active = true;
    getMyTodayAttendanceRequest()
      .then((data) => {
        if (active) setTodayAttendance(data || null);
      })
      .catch(() => {});

    getLeaveBalancesRequest()
      .then((data) => {
        if (!active || !Array.isArray(data?.balances)) return;
        const annual = data.balances.find((b) => b.leaveType === 'annual');
        if (annual) setAnnualBalance(annual);
      })
      .catch(() => {});

    const fetchProjects =
      user?.role === 'employee'
        ? listMyProjectsRequest({ limit: 50 })
        : listProjectsRequest({ limit: 50 });

    fetchProjects
      .then((res) => {
        if (!active || !Array.isArray(res?.data)) return;
        const list = res.data;
        const activeCount = list.filter((p) => p.status === 'active').length;
        setProjectSummary({
          total: res?.meta?.total ?? list.length,
          activeCount,
        });
      })
      .catch(() => {});

    listTasksRequest({
      limit: 100,
      scope: user?.role === 'employee' ? 'my' : undefined,
    })
      .then((res) => {
        if (!active || !Array.isArray(res?.data)) return;
        const list = res.data;
        const openCount = list.filter((t) => t.status !== 'done').length;
        const overdueCount = list.filter((t) => t.isOverdue).length;
        setTaskSummary({
          total: res?.meta?.total ?? list.length,
          openCount,
          overdueCount,
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user?.role]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold text-slate-900">
                Welcome back, {user?.name}
              </h1>
              <StatusBadge
                variant={ROLE_BADGE_VARIANTS[user?.role] || 'neutral'}
              >
                {ROLE_LABELS[user?.role] || user?.role}
              </StatusBadge>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as {user?.email}. Navigation and actions are scoped by
              verified backend role permissions.
            </p>
          </div>

          {canManageUsers && (
            <Link
              to="/users"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
            >
              <Users className="h-4 w-4" />
              Manage User Accounts
            </Link>
          )}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Session Security</span>
            <LockKeyhole className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            HTTP-Only JWT Cookie
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Protected with double-submit CSRF validation and server-side token
            versioning.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Account Status</span>
            <Shield className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3">
            <StatusBadge variant={user?.isActive ? 'success' : 'danger'}>
              {user?.isActive ? 'Active Account' : 'Inactive'}
            </StatusBadge>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Role verified directly from MongoDB on every protected request.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Last Login</span>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            {user?.lastLoginAt
              ? new Date(user.lastLoginAt).toLocaleString()
              : 'Current session'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Company timezone: Asia/Kolkata
          </p>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Today&apos;s Attendance</span>
              <Clock className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {todayAttendance?.attendance ? (
                <>
                  <StatusBadge
                    variant={
                      ATTENDANCE_STATUS_VARIANTS[
                        todayAttendance.attendance.status
                      ] || 'neutral'
                    }
                  >
                    {ATTENDANCE_STATUS_LABELS[
                      todayAttendance.attendance.status
                    ] || todayAttendance.attendance.status}
                  </StatusBadge>
                  <span className="text-sm font-semibold text-slate-900">
                    In:{' '}
                    {formatTimeInZone(
                      todayAttendance.attendance.checkInAt,
                      todayAttendance.timezone
                    )}
                    {todayAttendance.attendance.checkOutAt
                      ? ` · Out: ${formatTimeInZone(
                          todayAttendance.attendance.checkOutAt,
                          todayAttendance.timezone
                        )}`
                      : ' · Active Shift'}
                  </span>
                </>
              ) : (
                <span className="text-sm font-semibold text-slate-800">
                  {todayAttendance?.hasEmployeeProfile === false
                    ? 'Employee profile unlinked'
                    : 'Not checked in yet today'}
                </span>
              )}
            </div>
          </div>
          <div className="mt-4">
            <Link
              to="/attendance"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Open Attendance Portal →
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Leave Balance &amp; Requests</span>
              <CalendarDays className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-3">
              {annualBalance ? (
                <p className="text-sm font-semibold text-slate-900">
                  Annual Leave: {annualBalance.remaining} /{' '}
                  {annualBalance.allocated} days remaining
                  {annualBalance.pending > 0
                    ? ` (${annualBalance.pending}d pending)`
                    : ''}
                </p>
              ) : (
                <p className="text-sm font-semibold text-slate-800">
                  Manage annual, sick &amp; casual leave requests
                </p>
              )}
            </div>
          </div>
          <div className="mt-4">
            <Link
              to="/leaves"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Open Leave Management →
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>
                {user?.role === 'employee'
                  ? 'My Assigned Projects'
                  : 'Workspace Projects'}
              </span>
              <FolderKanban className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-3">
              {projectSummary ? (
                <p className="text-sm font-semibold text-slate-900">
                  {projectSummary.total} project(s) ·{' '}
                  {projectSummary.activeCount} active
                </p>
              ) : (
                <p className="text-sm font-semibold text-slate-800">
                  View project deliverables, members &amp; progress
                </p>
              )}
            </div>
          </div>
          <div className="mt-4">
            <Link
              to={user?.role === 'employee' ? '/projects/my' : '/projects'}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              {user?.role === 'employee'
                ? 'Open My Projects →'
                : 'Open All Projects →'}
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>
                {user?.role === 'employee' ? 'My Tasks & Kanban' : 'Task Overview'}
              </span>
              <CheckSquare className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-3">
              {taskSummary ? (
                <p className="text-sm font-semibold text-slate-900">
                  {taskSummary.openCount} open task(s)
                  {taskSummary.overdueCount > 0
                    ? ` · ${taskSummary.overdueCount} overdue`
                    : ''}
                </p>
              ) : (
                <p className="text-sm font-semibold text-slate-800">
                  Track status updates and Kanban columns
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <Link
              to="/tasks"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Task List →
            </Link>
            <Link
              to="/kanban"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Kanban Board →
            </Link>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          Permitted Capabilities for {ROLE_LABELS[user?.role] || user?.role}
        </h2>
        <ul className="mt-3 space-y-2.5">
          {capabilities.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-sm text-slate-600"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
