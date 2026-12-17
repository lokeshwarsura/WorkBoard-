const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const leaveService = require('../services/leave.service');
const { LEAVE_STATUS } = require('../config/constants');

const applyLeave = asyncHandler(async (req, res) => {
  const result = await leaveService.applyLeave({
    actor: req.user,
    leaveType: req.body.leaveType,
    startDate: req.body.startDate,
    endDate: req.body.endDate,
    reason: req.body.reason,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Leave request submitted successfully',
    data: result,
  });
});

const getLeaveBalances = asyncHandler(async (req, res) => {
  const result = await leaveService.getLeaveBalances({
    actor: req.user,
    employeeId: req.query.employeeId,
    year: req.query.year,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave balances retrieved successfully',
    data: result,
  });
});

const getMyLeaves = asyncHandler(async (req, res) => {
  const result = await leaveService.getMyLeaves({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    status: req.query.status,
    leaveType: req.query.leaveType,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Personal leave requests retrieved successfully',
    data: result.leaveRequests,
    meta: result.meta,
  });
});

const listLeaves = asyncHandler(async (req, res) => {
  const result = await leaveService.listLeaves({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    status: req.query.status,
    leaveType: req.query.leaveType,
    employee: req.query.employee,
    department: req.query.department,
    scope: req.query.scope,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave requests retrieved successfully',
    data: result.leaveRequests,
    meta: result.meta,
  });
});

const getLeaveById = asyncHandler(async (req, res) => {
  const leaveRequest = await leaveService.getLeaveById({
    actor: req.user,
    leaveId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave request retrieved successfully',
    data: { leaveRequest },
  });
});

const approveLeave = asyncHandler(async (req, res) => {
  const leaveRequest = await leaveService.reviewLeaveRequest({
    actor: req.user,
    leaveId: req.params.id,
    decision: LEAVE_STATUS.APPROVED,
    reviewComment: req.body?.reviewComment || '',
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave request approved successfully',
    data: { leaveRequest },
  });
});

const rejectLeave = asyncHandler(async (req, res) => {
  const leaveRequest = await leaveService.reviewLeaveRequest({
    actor: req.user,
    leaveId: req.params.id,
    decision: LEAVE_STATUS.REJECTED,
    reviewComment: req.body?.reviewComment || '',
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave request rejected successfully',
    data: { leaveRequest },
  });
});

const cancelLeave = asyncHandler(async (req, res) => {
  const result = await leaveService.cancelLeaveRequest({
    actor: req.user,
    leaveId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave request cancelled successfully',
    data: result,
  });
});

module.exports = {
  applyLeave,
  getLeaveBalances,
  getMyLeaves,
  listLeaves,
  getLeaveById,
  approveLeave,
  rejectLeave,
  cancelLeave,
};
