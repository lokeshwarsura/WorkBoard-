const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const employeeService = require('../services/employee.service');

const listEmployees = asyncHandler(async (req, res) => {
  const result = await employeeService.listEmployees({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    department: req.query.department,
    employmentStatus: req.query.employmentStatus,
    employmentType: req.query.employmentType,
    role: req.query.role,
    scope: req.query.scope,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employees retrieved successfully',
    data: result.employees,
    meta: result.meta,
  });
});

const getMyEmployeeProfile = asyncHandler(async (req, res) => {
  const employee = await employeeService.getMyEmployeeProfile({
    actor: req.user,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee profile retrieved successfully',
    data: { employee },
  });
});

const getEmployeeById = asyncHandler(async (req, res) => {
  const employee = await employeeService.getEmployeeById({
    actor: req.user,
    employeeId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee retrieved successfully',
    data: { employee },
  });
});

const createEmployee = asyncHandler(async (req, res) => {
  const employee = await employeeService.createEmployee({
    actor: req.user,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Employee and linked user account created successfully',
    data: { employee },
  });
});

const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await employeeService.updateEmployee({
    actor: req.user,
    employeeId: req.params.id,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee updated successfully',
    data: { employee },
  });
});

const updateEmployeeStatus = asyncHandler(async (req, res) => {
  const employee = await employeeService.updateEmployeeStatus({
    actor: req.user,
    employeeId: req.params.id,
    employmentStatus: req.body.employmentStatus,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee status updated successfully',
    data: { employee },
  });
});

const deleteEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.deleteEmployee({
    actor: req.user,
    employeeId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Employee deleted successfully',
    data: result,
  });
});

module.exports = {
  listEmployees,
  getMyEmployeeProfile,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
  deleteEmployee,
};
