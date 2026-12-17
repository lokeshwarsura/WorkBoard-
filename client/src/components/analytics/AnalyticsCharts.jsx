import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  LEAVE_TYPE_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from '../../utils/workforceFormatters';

const PALETTE = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#64748b'];

function ChartCard({ title, subtitle, isEmpty, emptyText, children }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {isEmpty ? (
        <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-400">
          {emptyText || 'No data available for the selected range.'}
        </div>
      ) : (
        <div className="h-60 w-full min-w-0">{children}</div>
      )}
    </div>
  );
}

export function DepartmentDistributionChart({ data = [] }) {
  const formatted = data.map((d) => ({
    name: d.code || d.name,
    Total: d.count || 0,
    Active: d.activeCount || 0,
  }));

  return (
    <ChartCard
      title="Department Distribution"
      subtitle="Headcount grouped by department"
      isEmpty={formatted.length === 0}
      emptyText="No department headcount records found."
    >
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={formatted}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Active" fill="#4f46e5" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Total" fill="#94a3b8" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function AttendanceTrendChart({ data = [] }) {
  const formatted = data.map((item) => ({
    date: item.workDate?.slice(5) || item.workDate,
    Present: item.present || 0,
    Late: item.late || 0,
  }));

  const hasAny = formatted.some((d) => d.Present > 0 || d.Late > 0);

  return (
    <ChartCard
      title="Attendance Trends"
      subtitle="Daily check-ins by Asia/Kolkata status"
      isEmpty={!hasAny && formatted.length === 0}
      emptyText="No attendance logs in the selected window."
    >
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={formatted}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area
            type="monotone"
            dataKey="Present"
            stackId="1"
            stroke="#10b981"
            fill="#d1fae5"
          />
          <Area
            type="monotone"
            dataKey="Late"
            stackId="1"
            stroke="#f59e0b"
            fill="#fef3c7"
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function LeaveTypeChart({ data = [] }) {
  const formatted = data.map((item) => ({
    name: LEAVE_TYPE_LABELS[item.leaveType] || item.leaveType,
    Requests: item.count || 0,
    Days: item.totalDays || 0,
  }));
  const hasAny = formatted.some((d) => d.Requests > 0);

  return (
    <ChartCard
      title="Leave Statistics by Type"
      subtitle="Requests and leave days overlapping date filter"
      isEmpty={!hasAny}
      emptyText="No leave requests overlap this date range."
    >
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={formatted}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Requests" fill="#4f46e5" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Days" fill="#10b981" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function ProjectStatusChart({ data = [] }) {
  const formatted = data
    .filter((d) => d.count > 0)
    .map((d) => ({
      name: PROJECT_STATUS_LABELS[d.status] || d.status,
      value: d.count,
    }));

  return (
    <ChartCard
      title="Project Status Distribution"
      subtitle="Current project lifecycle breakdown"
      isEmpty={formatted.length === 0}
      emptyText="No projects available."
    >
      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie
            data={formatted}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={78}
            label
          >
            {formatted.map((entry, idx) => (
              <Cell
                key={entry.name}
                fill={PALETTE[idx % PALETTE.length]}
              />
            ))}
          </Pie>
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function TaskBreakdownChart({ byStatus = [], byPriority = [] }) {
  const statusData = byStatus.map((s) => ({
    name: TASK_STATUS_LABELS[s.status] || s.status,
    Count: s.count || 0,
  }));
  const priorityData = byPriority.map((p) => ({
    name: PRIORITY_LABELS[p.priority] || p.priority,
    Count: p.count || 0,
  }));

  const hasAny =
    statusData.some((s) => s.Count > 0) ||
    priorityData.some((p) => p.Count > 0);

  return (
    <ChartCard
      title="Task Status & Priority"
      subtitle="Tasks grouped by workflow column and priority"
      isEmpty={!hasAny}
      emptyText="No tasks created yet."
    >
      <div className="grid h-60 grid-cols-1 gap-2 sm:grid-cols-2">
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={statusData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="Count" name="By Status" fill="#4f46e5" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={priorityData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="Count" name="By Priority" fill="#f59e0b" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function WorkloadBarChart({ data = [] }) {
  const formatted = data.slice(0, 8).map((item) => ({
    name: item.employeeId || item.fullName,
    Active: item.totalActiveTasks || 0,
    Limit: item.workloadLimit || 5,
    Overdue: item.overdueTasks || 0,
  }));

  return (
    <ChartCard
      title="Employee Active Workload vs Limit"
      subtitle="Open assigned tasks compared with configured workloadLimit"
      isEmpty={formatted.length === 0}
      emptyText="No active employees found in scope."
    >
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={formatted}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Active" fill="#4f46e5" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Overdue" fill="#ef4444" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Limit" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
