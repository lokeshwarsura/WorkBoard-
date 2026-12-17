const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const attendanceService = require('../services/attendance.service');

const checkIn = asyncHandler(async (req, res) => {
  const attendance = await attendanceService.checkIn({
    actor: req.user,
    notes: req.body?.notes || '',
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Checked in successfully',
    data: { attendance },
  });
});

const checkOut = asyncHandler(async (req, res) => {
  const attendance = await attendanceService.checkOut({
    actor: req.user,
    notes: req.body?.notes,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Checked out successfully',
    data: { attendance },
  });
});

const getMyTodayAttendance = asyncHandler(async (req, res) => {
  const summary = await attendanceService.getMyTodayAttendance({
    actor: req.user,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: "Today's attendance status retrieved successfully",
    data: summary,
  });
});

const getMyAttendance = asyncHandler(async (req, res) => {
  const result = await attendanceService.getMyAttendance({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    status: req.query.status,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Attendance history retrieved successfully',
    data: result.records,
    meta: result.meta,
  });
});

const listAttendance = asyncHandler(async (req, res) => {
  const result = await attendanceService.listAttendance({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    status: req.query.status,
    employee: req.query.employee,
    department: req.query.department,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Attendance records retrieved successfully',
    data: result.records,
    meta: result.meta,
  });
});

const getAttendanceById = asyncHandler(async (req, res) => {
  const attendance = await attendanceService.getAttendanceById({
    actor: req.user,
    attendanceId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Attendance record retrieved successfully',
    data: { attendance },
  });
});

module.exports = {
  checkIn,
  checkOut,
  getMyTodayAttendance,
  getMyAttendance,
  listAttendance,
  getAttendanceById,
};
