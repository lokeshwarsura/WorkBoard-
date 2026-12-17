import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  CheckSquare,
  Clock,
  FolderKanban,
  Loader2,
  Users,
} from 'lucide-react';
import KpiStatCard from './KpiStatCard';
import StatusBadge from '../common/StatusBadge';

const DepartmentDistributionChart = lazy(() =>
  import('./AnalyticsCharts').then((m) => ({
    default: m.DepartmentDistributionChart,
  }))
);
const AttendanceTrendChart = lazy(() =>
  import('./AnalyticsCharts').then((m) => ({
    default: m.AttendanceTrendChart,
  }))
);

function ChartSuspenseFallback() {
  return (
    <div className="flex h-72 items-center justify-center rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-500 shadow-sm">
      <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand-600" />
      Loading chart...
    </div>
  );
}
import {
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_VARIANTS,
  formatDurationMinutes,
  formatTimeInZone,
  formatUtcDate,
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  LEAVE_TYPE_LABELS,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_VARIANTS,
  TASK_STATUS_LABELS,
  TASK_STATUS_VARIANTS,
} from '../../utils/workforceFormatters';

function RecentActivityCard({ items = [], emptyText }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Activity className="h-4 w-4 text-indigo-600" />
          Recent Activity
        </h3>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">
          {emptyText || 'No recent activity logged.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          {items.map((act) => (
            <div
              key={act.id}
              className="flex items-start justify-between gap-2 border-l-2 border-indigo-200 pl-3 text-xs"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {act.actorName}:{' '}
                </span>
                <span className="text-slate-600">{act.description}</span>
                {act.project?.projectCode && (
                  <span className="ml-1.5 font-medium text-indigo-600">
                    ({act.project.projectCode})
                  </span>
                )}
              </div>
              <span className="shrink-0 text-[11px] text-slate-400">
                {new Date(act.createdAt).toLocaleDateString('en-IN')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrganizationDashboardView({ data }) {
  const { employees, attendance, leaves, projects, tasks, workload, recentActivity } =
    data;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiStatCard
          title="Total Employees"
          value={employees.total}
          subtitle={`${employees.active} active · ${employees.inactive} inactive`}
          icon={Users}
          tone="indigo"
          to="/employees"
          linkLabel="Manage Employees →"
        />
        <KpiStatCard
          title="Attendance Today"
          value={`${attendance.attendancePercentage}%`}
          subtitle={`${attendance.presentToday} present · ${attendance.lateToday} late · ${attendance.checkedOutToday} checked out · ${attendance.notCheckedInToday} pending`}
          icon={CalendarClock}
          tone="emerald"
          to="/attendance"
          linkLabel="Open Attendance →"
        />
        <KpiStatCard
          title="Pending Leave Requests"
          value={leaves.pendingRequests}
          subtitle={`${leaves.onLeaveToday} on leave today · ${leaves.byStatus?.approved || 0} approved`}
          icon={CalendarOff}
          tone="amber"
          to="/leaves"
          linkLabel="Review Leave Queue →"
        />
        <KpiStatCard
          title="Projects & Tasks"
          value={`${projects.active} Active`}
          subtitle={`${projects.completed} done · ${projects.overdue} overdue projects · ${tasks.overdue} overdue tasks`}
          icon={FolderKanban}
          tone={projects.overdue > 0 || tasks.overdue > 0 ? 'red' : 'indigo'}
          to="/projects"
          linkLabel="Open Projects →"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Suspense fallback={<ChartSuspenseFallback />}>
          <DepartmentDistributionChart data={employees.byDepartment || []} />
          <AttendanceTrendChart data={attendance.trends || []} />
        </Suspense>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Briefcase className="h-4 w-4 text-indigo-600" />
              Organization Workload Overview
            </h3>
            <Link
              to="/reports"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Full Analytics &amp; Reports →
            </Link>
          </div>
          {workload.length === 0 ? (
            <p className="text-xs text-slate-400">No active employees found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Employee</th>
                    <th className="px-3 py-2">Active / Limit</th>
                    <th className="px-3 py-2">Overdue</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workload.slice(0, 6).map((w) => (
                    <tr key={w.id}>
                      <td className="px-3 py-2.5">
                        <Link
                          to={`/employees/${w.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {w.fullName}
                        </Link>
                        <div className="text-[11px] text-slate-500">
                          {w.employeeId} · {w.designation}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        {w.totalActiveTasks} / {w.workloadLimit} (
                        {w.utilizationPct}%)
                      </td>
                      <td className="px-3 py-2.5">
                        {w.overdueTasks > 0 ? (
                          <span className="font-semibold text-red-600">
                            {w.overdueTasks}
                          </span>
                        ) : (
                          '0'
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {w.onLeaveToday ? (
                          <StatusBadge variant="warning">On Leave</StatusBadge>
                        ) : w.atOrOverLimit ? (
                          <StatusBadge variant="danger">At Limit</StatusBadge>
                        ) : (
                          <StatusBadge variant="success">Available</StatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <RecentActivityCard items={recentActivity || []} />
      </section>
    </div>
  );
}

export function ManagerDashboardView({ data }) {
  const { employees, attendance, leaves, projects, tasks, workload, recentActivity } =
    data;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiStatCard
          title="Direct Report Team"
          value={employees.total}
          subtitle={`${employees.active} active direct reports`}
          icon={Users}
          tone="indigo"
          to="/employees"
          linkLabel="Team Directory →"
        />
        <KpiStatCard
          title="Team Attendance Today"
          value={`${attendance.attendancePercentage}%`}
          subtitle={`${attendance.presentToday} present · ${attendance.lateToday} late · ${attendance.notCheckedInToday} pending`}
          icon={CalendarClock}
          tone="emerald"
          to="/attendance"
          linkLabel="Team Attendance →"
        />
        <KpiStatCard
          title="Pending Team Leaves"
          value={leaves.pendingRequests}
          subtitle={`${leaves.onLeaveToday} direct reports on leave today`}
          icon={CalendarOff}
          tone="amber"
          to="/leaves"
          linkLabel="Review Team Leaves →"
        />
        <KpiStatCard
          title="Team Tasks & Projects"
          value={`${tasks.total} Tasks`}
          subtitle={`${tasks.overdue} overdue tasks · ${projects.active} active projects`}
          icon={CheckSquare}
          tone={tasks.overdue > 0 ? 'red' : 'indigo'}
          to="/kanban"
          linkLabel="Open Kanban Board →"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Briefcase className="h-4 w-4 text-indigo-600" />
              Direct Reports Workload &amp; Availability
            </h3>
            <Link
              to="/reports"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Team Reports →
            </Link>
          </div>
          {workload.length === 0 ? (
            <p className="text-xs text-slate-400">
              No direct reports currently assigned.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Member</th>
                    <th className="px-3 py-2">Today</th>
                    <th className="px-3 py-2">Active Tasks</th>
                    <th className="px-3 py-2">Leave</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workload.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {m.fullName}
                      </td>
                      <td className="px-3 py-2.5">
                        {m.checkedInToday ? (
                          <StatusBadge
                            variant={
                              ATTENDANCE_STATUS_VARIANTS[
                                m.attendanceStatusToday
                              ] || 'neutral'
                            }
                          >
                            {ATTENDANCE_STATUS_LABELS[
                              m.attendanceStatusToday
                            ] || 'Checked In'}
                          </StatusBadge>
                        ) : (
                          <StatusBadge variant="neutral">Not In</StatusBadge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        {m.totalActiveTasks} / {m.workloadLimit}
                        {m.overdueTasks > 0 && (
                          <span className="ml-1 text-red-600">
                            ({m.overdueTasks} overdue)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {m.onLeaveToday ? (
                          <StatusBadge variant="warning">On Leave</StatusBadge>
                        ) : (
                          <StatusBadge variant="success">Available</StatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FolderKanban className="h-4 w-4 text-indigo-600" />
              Managed Project Progress
            </h3>
            <Link
              to="/projects"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All Projects →
            </Link>
          </div>
          {!projects.items || projects.items.length === 0 ? (
            <p className="text-xs text-slate-400">
              No managed or assigned projects found.
            </p>
          ) : (
            <div className="space-y-3">
              {projects.items.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <Link
                      to={`/projects/${p.id}`}
                      className="font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {p.name} ({p.projectCode})
                    </Link>
                    <StatusBadge
                      variant={PROJECT_STATUS_VARIANTS[p.status] || 'neutral'}
                    >
                      {PROJECT_STATUS_LABELS[p.status] || p.status}
                    </StatusBadge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Due {formatUtcDate(p.endDate)}</span>
                    <span className="font-semibold text-slate-800">
                      {p.progress}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <RecentActivityCard items={recentActivity || []} />
    </div>
  );
}

export function EmployeeDashboardView({ data }) {
  const { attendance, leaves, tasks, projects, recentActivity, hasEmployeeProfile } =
    data;

  if (!hasEmployeeProfile) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
        Your user account is not linked to an Employee profile yet. Contact HR
        to enable personal attendance, leave, and task metrics.
      </div>
    );
  }

  const annual = leaves?.balances?.find((b) => b.leaveType === 'annual');
  const today = attendance?.today;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiStatCard
          title="Today's Attendance"
          value={
            today?.hasCheckedIn
              ? ATTENDANCE_STATUS_LABELS[today.status] || 'Checked In'
              : 'Not Checked In'
          }
          subtitle={
            today?.hasCheckedIn
              ? `In: ${formatTimeInZone(
                  today.checkInAt,
                  attendance.timezone
                )}${
                  today.hasCheckedOut
                    ? ` · Out: ${formatTimeInZone(
                        today.checkOutAt,
                        attendance.timezone
                      )}`
                    : ' · Active shift'
                }`
              : `Cutoff ${attendance?.lateCutoff || '09:30'} (${attendance?.timezone || 'Asia/Kolkata'})`
          }
          icon={Clock}
          tone={today?.status === 'late' ? 'amber' : 'emerald'}
          to="/attendance"
          linkLabel="Attendance Portal →"
        />
        <KpiStatCard
          title="Attendance Summary"
          value={`${attendance?.summary?.totalDays || 0} Day(s)`}
          subtitle={`${attendance?.summary?.presentDays || 0} present · ${
            attendance?.summary?.lateDays || 0
          } late · avg ${formatDurationMinutes(
            attendance?.summary?.avgDurationMinutes || 0
          )}`}
          icon={CalendarClock}
          tone="indigo"
          to="/attendance"
          linkLabel="Attendance History →"
        />
        <KpiStatCard
          title="Annual Leave Balance"
          value={
            annual ? `${annual.remaining} / ${annual.allocated}d` : '—'
          }
          subtitle={`Pending: ${leaves?.statusCounts?.pending || 0} · Approved: ${
            leaves?.statusCounts?.approved || 0
          }`}
          icon={CalendarDays}
          tone="amber"
          to="/leaves"
          linkLabel="Manage Leaves →"
        />
        <KpiStatCard
          title="Personal Workload"
          value={`${tasks?.activeCount || 0} / ${tasks?.workloadLimit || 5}`}
          subtitle={`${tasks?.overdue || 0} overdue · ${tasks?.completed || 0} done`}
          icon={CheckSquare}
          tone={tasks?.overdue > 0 ? 'red' : 'indigo'}
          to="/kanban"
          linkLabel="Open My Kanban →"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CheckSquare className="h-4 w-4 text-indigo-600" />
              Upcoming Assigned Deadlines
            </h3>
            <Link
              to="/tasks"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All Tasks →
            </Link>
          </div>
          {!tasks?.upcomingDeadlines || tasks.upcomingDeadlines.length === 0 ? (
            <p className="text-xs text-slate-400">No open assigned tasks.</p>
          ) : (
            <div className="space-y-2.5">
              {tasks.upcomingDeadlines.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t.project?.projectCode || 'Task'} ·{' '}
                      {t.dueDate ? formatUtcDate(t.dueDate) : 'No due date'}
                      {t.isOverdue ? ' (Overdue)' : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StatusBadge
                      variant={PRIORITY_VARIANTS[t.priority] || 'neutral'}
                    >
                      {PRIORITY_LABELS[t.priority] || t.priority}
                    </StatusBadge>
                    <StatusBadge
                      variant={TASK_STATUS_VARIANTS[t.status] || 'neutral'}
                    >
                      {TASK_STATUS_LABELS[t.status] || t.status}
                    </StatusBadge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FolderKanban className="h-4 w-4 text-indigo-600" />
              My Assigned Projects
            </h3>
            <Link
              to="/projects/my"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              My Projects →
            </Link>
          </div>
          {!projects?.items || projects.items.length === 0 ? (
            <p className="text-xs text-slate-400">
              You are not currently assigned to any project.
            </p>
          ) : (
            <div className="space-y-2.5">
              {projects.items.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      to={`/projects/${p.id}`}
                      className="font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {p.name} ({p.projectCode})
                    </Link>
                    <span className="font-semibold text-indigo-600">
                      {p.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CalendarOff className="h-4 w-4 text-indigo-600" />
            Recent Leave Requests
          </h3>
          {!leaves?.recentRequests || leaves.recentRequests.length === 0 ? (
            <p className="text-xs text-slate-400">No leave requests submitted.</p>
          ) : (
            <div className="space-y-2">
              {leaves.recentRequests.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                >
                  <span>
                    <strong>
                      {LEAVE_TYPE_LABELS[l.leaveType] || l.leaveType}
                    </strong>{' '}
                    · {formatUtcDate(l.startDate)} — {formatUtcDate(l.endDate)}{' '}
                    ({l.totalDays}d)
                  </span>
                  <StatusBadge
                    variant={LEAVE_STATUS_VARIANTS[l.status] || 'neutral'}
                  >
                    {LEAVE_STATUS_LABELS[l.status] || l.status}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </div>

        <RecentActivityCard items={recentActivity || []} />
      </section>
    </div>
  );
}
