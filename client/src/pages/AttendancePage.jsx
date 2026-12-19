import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  LogIn,
  LogOut,
  RotateCcw,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  checkInRequest,
  checkOutRequest,
  getMyAttendanceRequest,
  getMyTodayAttendanceRequest,
  listAttendanceRequest,
} from '../services/attendanceService';
import { listDepartmentsRequest } from '../services/departmentService';
import { listEmployeesRequest } from '../services/employeeService';
import StatusBadge from '../components/common/StatusBadge';
import { ROLES } from '../utils/navigationConfig';
import {
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_VARIANTS,
  formatDurationMinutes,
  formatTimeInZone,
  formatWorkDate,
} from '../utils/workforceFormatters';

export default function AttendancePage() {
  const { user } = useAuth();
  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(user?.role);
  const isManager = user?.role === ROLES.MANAGER;
  const canViewTeamTab = isPrivileged || isManager;

  const [activeTab, setActiveTab] = useState('my');
  const [todaySummary, setTodaySummary] = useState(null);
  const [loadingToday, setLoadingToday] = useState(true);
  const [actionNotes, setActionNotes] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadTodaySummary = useCallback(async () => {
    setLoadingToday(true);
    try {
      const summary = await getMyTodayAttendanceRequest();
      setTodaySummary(summary);
    } catch (err) {
      setError(err.message || "Failed to load today's attendance status");
    } finally {
      setLoadingToday(false);
    }
  }, []);

  useEffect(() => {
    loadTodaySummary();
  }, [loadTodaySummary]);

  const teamOptionsLoadedRef = useRef(false);

  useEffect(() => {
    if (!canViewTeamTab || activeTab !== 'team' || teamOptionsLoadedRef.current) {
      return;
    }
    teamOptionsLoadedRef.current = true;

    let failed = false;
    const requests = [
      listEmployeesRequest({
        limit: 100,
        scope: isManager ? 'team' : 'all',
      })
        .then((res) => setEmployees(res.data || []))
        .catch(() => {
          failed = true;
        }),
    ];

    if (isPrivileged) {
      requests.push(
        listDepartmentsRequest({ limit: 100 })
          .then((res) => setDepartments(res.data || []))
          .catch(() => {
            failed = true;
          })
      );
    }

    Promise.all(requests).finally(() => {
      if (failed) {
        teamOptionsLoadedRef.current = false;
      }
    });
  }, [activeTab, canViewTeamTab, isPrivileged, isManager]);

  const filterKey = `${activeTab}|${startDate}|${endDate}|${statusFilter}|${departmentFilter}|${employeeFilter}`;
  const prevFilterKeyRef = useRef(filterKey);

  const loadHistory = useCallback(
    async (targetPage = page) => {
      setLoadingList(true);
      setError('');
      try {
        const params = {
          page: targetPage,
          limit: 10,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          status: statusFilter || undefined,
        };

        let res;
        if (activeTab === 'team' && canViewTeamTab) {
          res = await listAttendanceRequest({
            ...params,
            department: departmentFilter || undefined,
            employee: employeeFilter || undefined,
          });
        } else {
          res = await getMyAttendanceRequest(params);
        }

        setRecords(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        if (
          err.errorCode === 'EMPLOYEE_PROFILE_REQUIRED' &&
          canViewTeamTab &&
          activeTab === 'my'
        ) {
          setActiveTab('team');
        } else {
          setError(err.message || 'Failed to load attendance records');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [
      activeTab,
      canViewTeamTab,
      departmentFilter,
      employeeFilter,
      endDate,
      page,
      startDate,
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
    loadHistory(page);
  }, [filterKey, loadHistory, page]);

  const handleCheckIn = async () => {
    setSubmittingAction(true);
    setError('');
    setNotice('');
    try {
      const record = await checkInRequest({
        notes: actionNotes.trim() || undefined,
      });
      setTodaySummary((prev) => ({
        ...(prev || {}),
        hasEmployeeProfile: true,
        attendance: record,
      }));
      setActionNotes('');
      setNotice(
        `Checked in for ${record.workDate} (${ATTENDANCE_STATUS_LABELS[record.status] || record.status}).`
      );
      await loadHistory(1);
    } catch (err) {
      setError(err.message || 'Check-in failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCheckOut = async () => {
    setSubmittingAction(true);
    setError('');
    setNotice('');
    try {
      const record = await checkOutRequest({
        notes: actionNotes.trim() || undefined,
      });
      setTodaySummary((prev) => ({
        ...(prev || {}),
        hasEmployeeProfile: true,
        attendance: record,
      }));
      setActionNotes('');
      setNotice(
        `Checked out successfully. Recorded duration: ${formatDurationMinutes(
          record.workDurationMinutes
        )}.`
      );
      await loadHistory(1);
    } catch (err) {
      setError(err.message || 'Check-out failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleClearFilters = () => {
    setStartDate('');
    setEndDate('');
    setStatusFilter('');
    setDepartmentFilter('');
    setEmployeeFilter('');
  };

  const hasFilters =
    startDate || endDate || statusFilter || departmentFilter || employeeFilter;

  const todayRecord = todaySummary?.attendance || null;
  const timezone = todaySummary?.timezone || 'Asia/Kolkata';
  const lateCutoff = todaySummary?.lateCutoff || '09:30';
  const hasEmployeeProfile = todaySummary?.hasEmployeeProfile !== false;

  const isCheckedIn = Boolean(todayRecord?.checkInAt);
  const isCheckedOut = Boolean(todayRecord?.checkOutAt);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Attendance Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Daily check-in/out in company timezone ({timezone}) with late
            cutoff at {lateCutoff}.
          </p>
        </div>
        {canViewTeamTab && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveTab('my')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                activeTab === 'my'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4" />
              My Attendance
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                activeTab === 'team'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-4 w-4" />
              {isPrivileged ? 'Organization Attendance' : 'Team Attendance'}
            </button>
          </div>
        )}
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
            onClick={() => {
              loadTodaySummary();
              loadHistory(page);
            }}
            className="text-xs font-medium underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Today's Attendance Status Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Calendar className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Today&apos;s Attendance
                </h2>
                <p className="text-xs text-slate-500">
                  {todaySummary?.workDate
                    ? formatWorkDate(todaySummary.workDate)
                    : 'Loading company date...'}{' '}
                  · Cutoff {lateCutoff} ({timezone})
                </p>
              </div>
              {todayRecord ? (
                <StatusBadge
                  variant={
                    ATTENDANCE_STATUS_VARIANTS[todayRecord.status] || 'neutral'
                  }
                >
                  {ATTENDANCE_STATUS_LABELS[todayRecord.status] ||
                    todayRecord.status}
                </StatusBadge>
              ) : (
                !loadingToday && (
                  <StatusBadge variant="neutral">Not Checked In</StatusBadge>
                )
              )}
            </div>

            {loadingToday ? (
              <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Loading today&apos;s attendance...
              </div>
            ) : !hasEmployeeProfile ? (
              <p className="mt-3 text-sm text-amber-700">
                No linked employee profile found for this user account. Contact HR
                or Admin to link your profile for daily attendance check-in.
              </p>
            ) : (
              <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Check-in Time
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {isCheckedIn
                      ? formatTimeInZone(todayRecord.checkInAt, timezone)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Check-out Time
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {isCheckedOut
                      ? formatTimeInZone(todayRecord.checkOutAt, timezone)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Work Duration
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {isCheckedOut
                      ? formatDurationMinutes(todayRecord.workDurationMinutes)
                      : isCheckedIn
                      ? 'Shift in progress'
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Notes</dt>
                  <dd className="mt-0.5 truncate text-sm text-slate-700">
                    {todayRecord?.notes || '—'}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {hasEmployeeProfile && !loadingToday && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:w-auto">
              {!isCheckedOut && (
                <input
                  type="text"
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  maxLength={500}
                  placeholder={
                    isCheckedIn
                      ? 'Optional check-out summary...'
                      : 'Optional check-in note...'
                  }
                  aria-label="Attendance note"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 sm:w-56"
                />
              )}

              {!isCheckedIn && (
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={handleCheckIn}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submittingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  Check In
                </button>
              )}

              {isCheckedIn && !isCheckedOut && (
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={handleCheckOut}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
                >
                  {submittingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  Check Out
                </button>
              )}

              {isCheckedIn && isCheckedOut && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Completed for Today
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="att-start-date"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              From Date
            </label>
            <input
              id="att-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label
              htmlFor="att-end-date"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              To Date
            </label>
            <input
              id="att-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label
              htmlFor="att-status-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Status
            </label>
            <select
              id="att-status-filter"
              aria-label="Filter by attendance status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            >
              <option value="">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
            </select>
          </div>

          {activeTab === 'team' && isPrivileged && (
            <div>
              <label
                htmlFor="att-dept-filter"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Department
              </label>
              <select
                id="att-dept-filter"
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTab === 'team' && canViewTeamTab && (
            <div>
              <label
                htmlFor="att-emp-filter"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Employee
              </label>
              <select
                id="att-emp-filter"
                aria-label="Filter by employee"
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">
                  {isManager ? 'All Direct Reports' : 'All Employees'}
                </option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeId})
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasFilters && (
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Attendance Records Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loadingList ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Loading attendance history...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Clock className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No attendance records found
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {hasFilters
                ? 'Try adjusting your date range or status filters.'
                : 'Attendance logs will appear here once check-ins are recorded.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {activeTab === 'team' && (
                    <th className="px-4 py-3">Employee</th>
                  )}
                  <th className="px-4 py-3">Work Date</th>
                  <th className="px-4 py-3">Check In</th>
                  <th className="px-4 py-3">Check Out</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    {activeTab === 'team' && (
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {rec.employee?.fullName || 'Unknown'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {rec.employee?.employeeId}
                          {rec.employee?.department?.name
                            ? ` · ${rec.employee.department.name}`
                            : ''}
                        </div>
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">
                      {formatWorkDate(rec.workDate)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatTimeInZone(rec.checkInAt, timezone)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {rec.checkOutAt
                        ? formatTimeInZone(rec.checkOutAt, timezone)
                        : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {rec.checkOutAt
                        ? formatDurationMinutes(rec.workDurationMinutes)
                        : 'Open'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge
                        variant={
                          ATTENDANCE_STATUS_VARIANTS[rec.status] || 'neutral'
                        }
                      >
                        {ATTENDANCE_STATUS_LABELS[rec.status] || rec.status}
                      </StatusBadge>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-500">
                      {rec.notes || '—'}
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
              <strong>{meta.totalPages}</strong> ({meta.total} total records)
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
    </div>
  );
}
