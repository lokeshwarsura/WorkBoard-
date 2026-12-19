import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  applyLeaveRequest,
  approveLeaveRequest,
  cancelLeaveRequest,
  getLeaveBalancesRequest,
  getMyLeavesRequest,
  listLeavesRequest,
  rejectLeaveRequest,
} from '../services/leaveService';
import { listDepartmentsRequest } from '../services/departmentService';
import { listEmployeesRequest } from '../services/employeeService';
import StatusBadge from '../components/common/StatusBadge';
import ConfirmModal from '../components/common/ConfirmModal';
import { ROLES } from '../utils/navigationConfig';
import {
  formatUtcDate,
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  LEAVE_TYPE_LABELS,
} from '../utils/workforceFormatters';

const LEAVE_TYPE_OPTIONS = ['annual', 'sick', 'casual', 'unpaid', 'other'];

const computePreviewDays = (startDate, endDate) => {
  if (!startDate || !endDate) return null;
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (end < start) return 0;
  return Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
};

export default function LeavesPage() {
  const { user } = useAuth();
  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(user?.role);
  const isManager = user?.role === ROLES.MANAGER;
  const canReviewLeaves = isPrivileged || isManager;

  const [activeTab, setActiveTab] = useState('my');
  const [balances, setBalances] = useState([]);
  const [balanceYear, setBalanceYear] = useState(new Date().getFullYear());
  const [hasEmployeeProfile, setHasEmployeeProfile] = useState(true);

  const [leaveRequests, setLeaveRequests] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [statusFilter, setStatusFilter] = useState('');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Apply modal state
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({
    leaveType: 'annual',
    startDate: '',
    endDate: '',
    reason: '',
  });
  const [applyError, setApplyError] = useState('');
  const [submittingApply, setSubmittingApply] = useState(false);

  // Cancel confirmation modal state
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  // Approve / Reject modal state
  const [reviewModal, setReviewModal] = useState({
    open: false,
    action: 'approve',
    leave: null,
  });
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadBalances = useCallback(async () => {
    try {
      const data = await getLeaveBalancesRequest();
      setBalances(data?.balances || []);
      if (data?.year) setBalanceYear(data.year);
      setHasEmployeeProfile(Boolean(data?.employeeId));
    } catch {
      // Errors on list endpoints surface through main alert banner
    }
  }, []);

  useEffect(() => {
    loadBalances();
  }, [loadBalances]);

  const reviewOptionsLoadedRef = useRef(false);

  useEffect(() => {
    if (
      !canReviewLeaves ||
      (activeTab !== 'team' && activeTab !== 'oversight') ||
      reviewOptionsLoadedRef.current
    ) {
      return;
    }
    reviewOptionsLoadedRef.current = true;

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
        reviewOptionsLoadedRef.current = false;
      }
    });
  }, [activeTab, canReviewLeaves, isPrivileged, isManager]);

  const filterKey = `${activeTab}|${statusFilter}|${leaveTypeFilter}|${startDateFilter}|${endDateFilter}|${departmentFilter}|${employeeFilter}`;
  const prevFilterKeyRef = useRef(filterKey);

  const loadLeaves = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      setError('');
      try {
        const params = {
          page: targetPage,
          limit: 10,
          status: statusFilter || undefined,
          leaveType: leaveTypeFilter || undefined,
          startDate: startDateFilter || undefined,
          endDate: endDateFilter || undefined,
        };

        let res;
        if ((activeTab === 'team' || activeTab === 'oversight') && canReviewLeaves) {
          res = await listLeavesRequest({
            ...params,
            scope: activeTab === 'oversight' ? 'oversight' : 'approvals',
            department: departmentFilter || undefined,
            employee: employeeFilter || undefined,
          });
        } else {
          res = await getMyLeavesRequest(params);
        }

        setLeaveRequests(res.data || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        if (
          err.errorCode === 'EMPLOYEE_PROFILE_REQUIRED' &&
          canReviewLeaves &&
          activeTab === 'my'
        ) {
          setActiveTab('team');
        } else {
          setError(err.message || 'Failed to load leave requests');
        }
      } finally {
        setLoading(false);
      }
    },
    [
      activeTab,
      canReviewLeaves,
      departmentFilter,
      employeeFilter,
      endDateFilter,
      leaveTypeFilter,
      page,
      startDateFilter,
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
    loadLeaves(page);
  }, [filterKey, loadLeaves, page]);

  const handleOpenApplyModal = () => {
    setApplyForm({
      leaveType: 'annual',
      startDate: '',
      endDate: '',
      reason: '',
    });
    setApplyError('');
    setApplyModalOpen(true);
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    setApplyError('');

    const preview = computePreviewDays(applyForm.startDate, applyForm.endDate);
    if (!applyForm.startDate || !applyForm.endDate) {
      setApplyError('Please select both start date and end date.');
      return;
    }
    if (preview === 0) {
      setApplyError('End date must be on or after start date.');
      return;
    }
    if (applyForm.reason.trim().length < 3) {
      setApplyError('Please enter a reason (at least 3 characters).');
      return;
    }

    setSubmittingApply(true);
    try {
      const result = await applyLeaveRequest({
        leaveType: applyForm.leaveType,
        startDate: applyForm.startDate,
        endDate: applyForm.endDate,
        reason: applyForm.reason.trim(),
      });
      if (result?.balances) {
        setBalances(result.balances);
      } else {
        await loadBalances();
      }
      setApplyModalOpen(false);
      setNotice('Leave request submitted successfully.');
      setActiveTab('my');
      await loadLeaves(1);
    } catch (err) {
      setApplyError(err.message || 'Failed to submit leave request');
    } finally {
      setSubmittingApply(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError('');
    setNotice('');
    try {
      const result = await cancelLeaveRequest(cancelTarget.id);
      if (result?.balances) {
        setBalances(result.balances);
      } else {
        await loadBalances();
      }
      setCancelTarget(null);
      setNotice('Leave request cancelled and pending balance restored.');
      await loadLeaves(page);
    } catch (err) {
      setError(err.message || 'Failed to cancel leave request');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const handleOpenReviewModal = (action, leave) => {
    setReviewComment('');
    setReviewModal({ open: true, action, leave });
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewModal.leave) return;
    setSubmittingReview(true);
    setError('');
    setNotice('');
    try {
      if (reviewModal.action === 'approve') {
        await approveLeaveRequest(reviewModal.leave.id, reviewComment.trim());
        setNotice(
          `Approved leave request for ${
            reviewModal.leave.employee?.fullName || 'employee'
          }.`
        );
      } else {
        await rejectLeaveRequest(reviewModal.leave.id, reviewComment.trim());
        setNotice(
          `Rejected leave request for ${
            reviewModal.leave.employee?.fullName || 'employee'
          }.`
        );
      }
      setReviewModal({ open: false, action: 'approve', leave: null });
      await loadLeaves(page);
      await loadBalances();
    } catch (err) {
      setError(err.message || 'Failed to process leave review');
      setReviewModal({ open: false, action: 'approve', leave: null });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleClearFilters = () => {
    setStatusFilter('');
    setLeaveTypeFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setDepartmentFilter('');
    setEmployeeFilter('');
  };

  const hasFilters =
    statusFilter ||
    leaveTypeFilter ||
    startDateFilter ||
    endDateFilter ||
    departmentFilter ||
    employeeFilter;

  const previewDays = computePreviewDays(applyForm.startDate, applyForm.endDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Leave Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Apply for leave, monitor annual quota balances, and manage
            approvals across reporting lines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canReviewLeaves && (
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
                <FileText className="h-4 w-4" />
                My Leaves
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
                {isPrivileged ? 'Approval Queue' : 'Team Approvals'}
              </button>
              {isPrivileged && (
                <button
                  type="button"
                  onClick={() => setActiveTab('oversight')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    activeTab === 'oversight'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  Organization Oversight
                </button>
              )}
            </div>
          )}

          {hasEmployeeProfile && (
            <button
              type="button"
              onClick={handleOpenApplyModal}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Apply Leave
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
            onClick={() => loadLeaves(page)}
            className="text-xs font-medium underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Annual Leave Quota Balance Cards */}
      {activeTab === 'my' && balances.length > 0 && (
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {balanceYear} Leave Balances
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {balances.map((item) => {
              const pct = item.isCapped && item.allocated
                ? Math.min(100, Math.round((item.used / item.allocated) * 100))
                : 0;
              return (
                <div
                  key={item.leaveType}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      {LEAVE_TYPE_LABELS[item.leaveType] || item.leaveType}
                    </span>
                    <CalendarDays className="h-4 w-4 text-slate-400" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    {item.isCapped ? (
                      <>
                        <span className="text-2xl font-semibold text-slate-900">
                          {item.remaining}
                        </span>
                        <span className="text-xs text-slate-500">
                          / {item.allocated} days left
                        </span>
                      </>
                    ) : (
                      <span className="text-lg font-semibold text-slate-800">
                        Uncapped
                      </span>
                    )}
                  </div>
                  {item.isCapped && (
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Used: <strong>{item.used}</strong>d · Pending:{' '}
                    <strong>{item.pending}</strong>d
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="leave-status-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Status
            </label>
            <select
              id="leave-status-filter"
              aria-label="Filter by leave status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="leave-type-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Leave Type
            </label>
            <select
              id="leave-type-filter"
              aria-label="Filter by leave type"
              value={leaveTypeFilter}
              onChange={(e) => setLeaveTypeFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            >
              <option value="">All Types</option>
              {LEAVE_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {LEAVE_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="leave-start-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Overlap From
            </label>
            <input
              id="leave-start-filter"
              type="date"
              value={startDateFilter}
              onChange={(e) => setStartDateFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label
              htmlFor="leave-end-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Overlap To
            </label>
            <input
              id="leave-end-filter"
              type="date"
              value={endDateFilter}
              onChange={(e) => setEndDateFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {(activeTab === 'team' || activeTab === 'oversight') && isPrivileged && (
            <div>
              <label
                htmlFor="leave-dept-filter"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Department
              </label>
              <select
                id="leave-dept-filter"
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

          {(activeTab === 'team' || activeTab === 'oversight') && canReviewLeaves && (
            <div>
              <label
                htmlFor="leave-emp-filter"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Employee
              </label>
              <select
                id="leave-emp-filter"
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

      {/* Leave Requests Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span>Loading leave requests...</span>
          </div>
        ) : leaveRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <CalendarDays className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No leave requests found
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {hasFilters
                ? 'Try clearing or adjusting your active filters.'
                : activeTab === 'team'
                ? 'No leave requests require your approval right now.'
                : activeTab === 'oversight'
                ? 'No decided organization leave requests match this view.'
                : 'Submit a leave request using the Apply Leave button above.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {(activeTab === 'team' || activeTab === 'oversight') && (
                    <th className="px-4 py-3">Employee</th>
                  )}
                  <th className="px-4 py-3">Leave Type</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Reason & Review</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {leaveRequests.map((req) => {
                  const isOwnRequest =
                    user?.employee &&
                    req.employee?.id &&
                    String(user.employee) === String(req.employee.id);
                  const isAdminSelfException =
                    user?.role === ROLES.ADMIN && isOwnRequest;
                  const isAuthorizedApprover =
                    req.canReview !== undefined ? Boolean(req.canReview) : true;
                  const canApproveOrReject =
                    activeTab === 'team' &&
                    canReviewLeaves &&
                    req.status === 'pending' &&
                    (!isOwnRequest || isAdminSelfException) &&
                    isAuthorizedApprover;
                  const canCancel =
                    activeTab === 'my' && req.status === 'pending';

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      {(activeTab === 'team' || activeTab === 'oversight') && (
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {req.employee?.fullName || 'Unknown'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {req.employee?.employeeId}
                            {req.employee?.department?.name
                              ? ` · ${req.employee.department.name}`
                              : ''}
                            {req.employee?.role
                              ? ` · ${req.employee.role.toUpperCase()}`
                              : ''}
                          </div>
                        </td>
                      )}
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">
                        {LEAVE_TYPE_LABELS[req.leaveType] || req.leaveType}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatUtcDate(req.startDate)} —{' '}
                        {formatUtcDate(req.endDate)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                        {req.totalDays}d
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="truncate text-slate-700" title={req.reason}>
                          {req.reason}
                        </p>
                        {(req.reviewedBy || req.reviewedByRole || req.reviewComment) && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {req.reviewedBy?.fullName
                              ? `Reviewed by ${req.reviewedBy.fullName}`
                              : 'Reviewed'}
                            {req.reviewedByRole
                              ? ` (${req.reviewedByRole.toUpperCase()})`
                              : ''}
                            {req.reviewComment ? `: "${req.reviewComment}"` : ''}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          variant={
                            LEAVE_STATUS_VARIANTS[req.status] || 'neutral'
                          }
                        >
                          {LEAVE_STATUS_LABELS[req.status] || req.status}
                        </StatusBadge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(req)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        )}
                        {canApproveOrReject && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenReviewModal('approve', req)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenReviewModal('reject', req)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                        {activeTab === 'team' &&
                          req.status === 'pending' &&
                          isOwnRequest &&
                          !isAdminSelfException && (
                            <span className="text-xs text-slate-400">
                              Self-review blocked
                            </span>
                          )}
                        {!canCancel &&
                          !canApproveOrReject &&
                          !(
                            activeTab === 'team' &&
                            req.status === 'pending' &&
                            isOwnRequest &&
                            !isAdminSelfException
                          ) && (
                            <span className="text-xs text-slate-400">
                              {req.status === 'pending' && req.requiredApprover
                                ? `Approver: ${req.requiredApprover}`
                                : '—'}
                            </span>
                          )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {meta.total > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing page <strong>{meta.page}</strong> of{' '}
              <strong>{meta.totalPages}</strong> ({meta.total} total requests)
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

      {/* Apply Leave Modal */}
      {applyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-leave-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2
                id="apply-leave-title"
                className="text-lg font-semibold text-slate-900"
              >
                Apply for Leave
              </h2>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {applyError && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{applyError}</span>
              </div>
            )}

            <form onSubmit={handleApplySubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="apply-leave-type"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Leave Type
                </label>
                <select
                  id="apply-leave-type"
                  value={applyForm.leaveType}
                  onChange={(e) =>
                    setApplyForm((prev) => ({
                      ...prev,
                      leaveType: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                >
                  {LEAVE_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {LEAVE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="apply-start-date"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Start Date
                  </label>
                  <input
                    id="apply-start-date"
                    type="date"
                    required
                    value={applyForm.startDate}
                    onChange={(e) =>
                      setApplyForm((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="apply-end-date"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    End Date
                  </label>
                  <input
                    id="apply-end-date"
                    type="date"
                    required
                    value={applyForm.endDate}
                    onChange={(e) =>
                      setApplyForm((prev) => ({
                        ...prev,
                        endDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>

              {previewDays !== null && (
                <p
                  className={`text-xs font-medium ${
                    previewDays > 0 ? 'text-indigo-700' : 'text-red-600'
                  }`}
                >
                  {previewDays > 0
                    ? `Total duration: ${previewDays} calendar day(s)`
                    : 'End date must be on or after start date.'}
                </p>
              )}

              <div>
                <label
                  htmlFor="apply-reason"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Reason
                </label>
                <textarea
                  id="apply-reason"
                  rows={3}
                  required
                  minLength={3}
                  maxLength={1000}
                  value={applyForm.reason}
                  onChange={(e) =>
                    setApplyForm((prev) => ({
                      ...prev,
                      reason: e.target.value,
                    }))
                  }
                  placeholder="Provide context for your manager / HR..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingApply}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submittingApply && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Leave Confirmation */}
      <ConfirmModal
        isOpen={Boolean(cancelTarget)}
        title="Cancel Leave Request"
        message={
          cancelTarget
            ? `Are you sure you want to cancel your ${
                LEAVE_TYPE_LABELS[cancelTarget.leaveType] || cancelTarget.leaveType
              } request (${formatUtcDate(
                cancelTarget.startDate
              )} — ${formatUtcDate(cancelTarget.endDate)})?`
            : ''
        }
        confirmLabel="Cancel Leave"
        confirmVariant="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Approve / Reject Leave Modal */}
      {reviewModal.open && reviewModal.leave && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-leave-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2
              id="review-leave-title"
              className="text-lg font-semibold text-slate-900"
            >
              {reviewModal.action === 'approve'
                ? 'Approve Leave Request'
                : 'Reject Leave Request'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {reviewModal.leave.employee?.fullName} requested{' '}
              <strong>{reviewModal.leave.totalDays} day(s)</strong> of{' '}
              {LEAVE_TYPE_LABELS[reviewModal.leave.leaveType] ||
                reviewModal.leave.leaveType}{' '}
              ({formatUtcDate(reviewModal.leave.startDate)} —{' '}
              {formatUtcDate(reviewModal.leave.endDate)}).
            </p>

            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="review-comment"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Review Remarks (optional)
                </label>
                <textarea
                  id="review-comment"
                  rows={3}
                  maxLength={500}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Optional note for the employee..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setReviewModal({ open: false, action: 'approve', leave: null })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                    reviewModal.action === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {submittingReview && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {reviewModal.action === 'approve'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
