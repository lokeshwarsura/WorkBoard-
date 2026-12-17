const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const analyticsService = require('../services/analytics.service');

const getDashboardOverview = asyncHandler(async (req, res) => {
  const data = await analyticsService.getDashboardOverview({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Dashboard overview retrieved successfully',
    data,
  });
});

const getReports = asyncHandler(async (req, res) => {
  const data = await analyticsService.getReportsData({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Analytics reports retrieved successfully',
    data,
  });
});

const getWorkforceAnalytics = asyncHandler(async (req, res) => {
  const report = await analyticsService.getReportsData({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workforce analytics retrieved successfully',
    data: { scope: report.scope, employees: report.employees },
  });
});

const getAttendanceAnalytics = asyncHandler(async (req, res) => {
  const report = await analyticsService.getReportsData({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Attendance analytics retrieved successfully',
    data: {
      scope: report.scope,
      dateRange: report.dateRange,
      attendance: report.attendance,
    },
  });
});

const getLeaveAnalytics = asyncHandler(async (req, res) => {
  const report = await analyticsService.getReportsData({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Leave analytics retrieved successfully',
    data: {
      scope: report.scope,
      dateRange: report.dateRange,
      leaves: report.leaves,
    },
  });
});

const getProjectAnalytics = asyncHandler(async (req, res) => {
  const report = await analyticsService.getReportsData({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project and task analytics retrieved successfully',
    data: {
      scope: report.scope,
      projects: report.projects,
      tasks: report.tasks,
    },
  });
});

const getWorkloadAnalytics = asyncHandler(async (req, res) => {
  const report = await analyticsService.getReportsData({
    actor: req.user,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Workload analytics retrieved successfully',
    data: {
      scope: report.scope,
      workload: report.workload,
    },
  });
});

module.exports = {
  getDashboardOverview,
  getReports,
  getWorkforceAnalytics,
  getAttendanceAnalytics,
  getLeaveAnalytics,
  getProjectAnalytics,
  getWorkloadAnalytics,
};
