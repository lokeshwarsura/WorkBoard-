const Task = require('../models/Task.model');
const Employee = require('../models/Employee.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const env = require('../config/env');
const { getCompanyWorkDate } = require('../utils/timezone');
const {
  TASK_STATUS,
  LEAVE_STATUS,
  DEFAULT_WORKLOAD_LIMIT,
} = require('../config/constants');

const toUtcDayStart = (dateInput) => {
  if (!dateInput) return null;
  const raw = typeof dateInput === 'string' ? dateInput.trim() : dateInput;
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
};

/**
 * Computes active task workload breakdown for an employee against their workloadLimit.
 */
const getEmployeeWorkload = async (
  employeeId,
  { session = null, excludeTaskId = null, now = new Date() } = {}
) => {
  let empQuery = Employee.findById(employeeId).select('workloadLimit employmentStatus');
  if (session) empQuery = empQuery.session(session);
  const employee = await empQuery;

  const workloadLimit = employee?.workloadLimit || DEFAULT_WORKLOAD_LIMIT;
  const companyWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = toUtcDayStart(companyWorkDate);

  const filter = {
    assignee: employeeId,
    status: { $ne: TASK_STATUS.DONE },
  };
  if (excludeTaskId) {
    filter._id = { $ne: excludeTaskId };
  }

  let taskQuery = Task.find(filter).select('status priority dueDate');
  if (session) taskQuery = taskQuery.session(session);
  const activeTasks = await taskQuery;

  let todoTasks = 0;
  let inProgressTasks = 0;
  let inReviewTasks = 0;
  let highUrgentTasks = 0;
  let overdueTasks = 0;

  for (const task of activeTasks) {
    if (task.status === TASK_STATUS.TODO) todoTasks += 1;
    if (task.status === TASK_STATUS.IN_PROGRESS) inProgressTasks += 1;
    if (task.status === TASK_STATUS.IN_REVIEW) inReviewTasks += 1;
    if (task.priority === 'high' || task.priority === 'urgent') {
      highUrgentTasks += 1;
    }
    if (task.dueDate) {
      const dueUtc = toUtcDayStart(task.dueDate);
      if (dueUtc && todayUtc && dueUtc < todayUtc) {
        overdueTasks += 1;
      }
    }
  }

  const totalActiveTasks = activeTasks.length;
  const warningThreshold = Math.max(1, Math.ceil(workloadLimit * 0.8));

  return {
    totalActiveTasks,
    todoTasks,
    inProgressTasks,
    inReviewTasks,
    highUrgentTasks,
    overdueTasks,
    workloadLimit,
    isAtLimit: totalActiveTasks >= workloadLimit,
    isNearLimit: totalActiveTasks >= warningThreshold,
  };
};

/**
 * Checks approved leaves for an employee that overlap the target date window or today.
 */
const getApprovedLeaveConflicts = async (
  employeeId,
  { dueDate = null, startDate = null, session = null, now = new Date() } = {}
) => {
  const companyWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = toUtcDayStart(companyWorkDate);
  const dueUtc = toUtcDayStart(dueDate);
  const startUtc = toUtcDayStart(startDate);

  const checkWindows = [];
  if (dueUtc) {
    const windowStart = startUtc && startUtc < dueUtc ? startUtc : dueUtc;
    checkWindows.push({ start: windowStart, end: dueUtc, reason: 'due_date' });
  }
  if (todayUtc) {
    checkWindows.push({ start: todayUtc, end: todayUtc, reason: 'today' });
  }

  if (checkWindows.length === 0) {
    return [];
  }

  const overallStart = checkWindows.reduce(
    (min, w) => (w.start < min ? w.start : min),
    checkWindows[0].start
  );
  const overallEnd = checkWindows.reduce(
    (max, w) => (w.end > max ? w.end : max),
    checkWindows[0].end
  );

  let leaveQuery = LeaveRequest.find({
    employee: employeeId,
    status: LEAVE_STATUS.APPROVED,
    startDate: { $lte: overallEnd },
    endDate: { $gte: overallStart },
  })
    .select('leaveType startDate endDate totalDays reason')
    .sort({ startDate: 1 });

  if (session) leaveQuery = leaveQuery.session(session);
  const approvedLeaves = await leaveQuery;

  return approvedLeaves.map((leave) => {
    const lStart = new Date(leave.startDate);
    const lEnd = new Date(leave.endDate);
    const overlapsDueDate = dueUtc
      ? lStart <= dueUtc && lEnd >= (startUtc && startUtc < dueUtc ? startUtc : dueUtc)
      : false;
    const isOnLeaveToday = todayUtc ? lStart <= todayUtc && lEnd >= todayUtc : false;

    return {
      id: leave._id.toString(),
      leaveType: leave.leaveType,
      startDate: leave.startDate,
      endDate: leave.endDate,
      totalDays: leave.totalDays,
      overlapsDueDate,
      isOnLeaveToday,
    };
  });
};

module.exports = {
  getEmployeeWorkload,
  getApprovedLeaveConflicts,
};
