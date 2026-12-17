import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  CalendarClock,
  CalendarOff,
  FolderKanban,
  Loader2,
  RotateCcw,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAnalyticsReportsRequest } from '../services/analyticsService';
import KpiStatCard from '../components/analytics/KpiStatCard';
import {
  AttendanceTrendChart,
  DepartmentDistributionChart,
  LeaveTypeChart,
  ProjectStatusChart,
  TaskBreakdownChart,
  WorkloadBarChart,
} from '../components/analytics/AnalyticsCharts';
import StatusBadge from '../components/common/StatusBadge';
import { ROLES } from '../utils/navigationConfig';

export default function ReportsPage() {
  const { user } = useAuth();
  const isManager = user?.role === ROLES.MANAGER;

  const [report, setReport] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async (start = startDate, end = endDate) => {
    setError('');
    if (start && end && start > end) {
      setError('Start date must be on or before end date.');
      return;
    }

    setLoading(true);
    try {
      const data = await getAnalyticsReportsRequest({
        startDate: start || undefined,
        endDate: end || undefined,
      });
      setReport(data);
    } catch (err) {
      setError(err.message || 'Failed to load analytics reports');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadReports('', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApplyFilter = (e) => {
    e.preventDefault();
    loadReports(startDate, endDate);
  };

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    loadReports('', '');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-slate-900">
              Analytics &amp; Reports
            </h1>
            <StatusBadge variant={isManager ? 'warning' : 'brand'}>
              {isManager ? 'Team Scope' : 'Organization Scope'}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {isManager
              ? 'Aggregated telemetry scoped strictly to your direct reports and authorized projects.'
              : 'Live MongoDB aggregation pipelines across workforce, attendance, leaves, projects, and workloads.'}
          </p>
        </div>

        <form
          onSubmit={handleApplyFilter}
          className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
        >
          <div>
            <label
              htmlFor="report-start"
              className="mb-1 block text-[11px] font-medium text-slate-600"
            >
              Start Date
            </label>
            <input
              id="report-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="report-end"
              className="mb-1 block text-[11px] font-medium text-slate-600"
            >
              End Date
            </label>
            <input
              id="report-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Apply
          </button>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </form>
      </div>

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
            onClick={() => loadReports(startDate, endDate)}
            className="text-xs font-medium underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Running analytics aggregations...</span>
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiStatCard
              title={isManager ? 'Team Headcount' : 'Total Employees'}
              value={report.employees?.total || 0}
              subtitle={`${report.employees?.active || 0} active · ${
                report.employees?.inactive || 0
              } inactive`}
              icon={Users}
              tone="indigo"
              to="/employees"
            />
            <KpiStatCard
              title="Attendance Today"
              value={`${report.attendance?.attendancePercentage || 0}%`}
              subtitle={`${report.attendance?.presentToday || 0} present · ${
                report.attendance?.lateToday || 0
              } late`}
              icon={CalendarClock}
              tone="emerald"
              to="/attendance"
            />
            <KpiStatCard
              title="Leave Requests"
              value={report.leaves?.pendingRequests || 0}
              subtitle={`Pending · ${
                report.leaves?.byStatus?.approved || 0
              } approved · ${report.leaves?.byStatus?.rejected || 0} rejected`}
              icon={CalendarOff}
              tone="amber"
              to="/leaves"
            />
            <KpiStatCard
              title="Project Progress Avg"
              value={`${report.projects?.averageProgress || 0}%`}
              subtitle={`${report.projects?.active || 0} active · ${
                report.projects?.overdue || 0
              } overdue · ${report.tasks?.overdue || 0} overdue tasks`}
              icon={FolderKanban}
              tone="indigo"
              to="/projects"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DepartmentDistributionChart
              data={report.employees?.byDepartment || []}
            />
            <AttendanceTrendChart data={report.attendance?.trends || []} />
            <LeaveTypeChart data={report.leaves?.byType || []} />
            <ProjectStatusChart data={report.projects?.byStatus || []} />
            <TaskBreakdownChart
              byStatus={report.tasks?.byStatus || []}
              byPriority={report.tasks?.byPriority || []}
            />
            <WorkloadBarChart data={report.workload || []} />
          </div>

          {/* Workload Details Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Briefcase className="h-4 w-4 text-indigo-600" />
                Employee Workload &amp; Availability Breakdown
              </h2>
              <span className="text-xs text-slate-500">
                Window: {report.dateRange?.startDate} to{' '}
                {report.dateRange?.endDate} ({report.dateRange?.timezone})
              </span>
            </div>
            {!report.workload || report.workload.length === 0 ? (
              <p className="text-xs text-slate-400">
                No active employees match this scope.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Employee</th>
                      <th className="px-3 py-2.5">Active / Limit</th>
                      <th className="px-3 py-2.5">High / Urgent</th>
                      <th className="px-3 py-2.5">Overdue</th>
                      <th className="px-3 py-2.5">Availability Today</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.workload.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-slate-900">
                            {row.fullName}
                          </span>{' '}
                          <span className="text-slate-400">
                            ({row.employeeId})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium">
                          {row.totalActiveTasks} / {row.workloadLimit} (
                          {row.utilizationPct}%)
                        </td>
                        <td className="px-3 py-2.5">{row.highUrgentTasks}</td>
                        <td className="px-3 py-2.5">
                          {row.overdueTasks > 0 ? (
                            <span className="font-semibold text-red-600">
                              {row.overdueTasks}
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {row.onLeaveToday ? (
                            <StatusBadge variant="warning">On Leave</StatusBadge>
                          ) : row.atOrOverLimit ? (
                            <StatusBadge variant="danger">Overloaded</StatusBadge>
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
        </>
      ) : null}
    </div>
  );
}
