const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const departmentService = require('../services/department.service');

const listDepartments = asyncHandler(async (req, res) => {
  const result = await departmentService.listDepartments({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    isActive: req.query.isActive,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Departments retrieved successfully',
    data: result.departments,
    meta: result.meta,
  });
});

const getDepartmentById = asyncHandler(async (req, res) => {
  const department = await departmentService.getDepartmentById({
    actor: req.user,
    departmentId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Department retrieved successfully',
    data: { department },
  });
});

const createDepartment = asyncHandler(async (req, res) => {
  const department = await departmentService.createDepartment({
    actor: req.user,
    name: req.body.name,
    code: req.body.code,
    description: req.body.description,
    departmentHead: req.body.departmentHead || null,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Department created successfully',
    data: { department },
  });
});

const updateDepartment = asyncHandler(async (req, res) => {
  const department = await departmentService.updateDepartment({
    actor: req.user,
    departmentId: req.params.id,
    updates: {
      name: req.body.name,
      code: req.body.code,
      description: req.body.description,
      departmentHead: req.body.departmentHead,
      isActive: req.body.isActive,
    },
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Department updated successfully',
    data: { department },
  });
});

const updateDepartmentStatus = asyncHandler(async (req, res) => {
  const department = await departmentService.updateDepartmentStatus({
    actor: req.user,
    departmentId: req.params.id,
    isActive: req.body.isActive,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Department status updated successfully',
    data: { department },
  });
});

const deleteDepartment = asyncHandler(async (req, res) => {
  const result = await departmentService.deleteDepartment({
    actor: req.user,
    departmentId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Department deleted successfully',
    data: result,
  });
});

module.exports = {
  listDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  updateDepartmentStatus,
  deleteDepartment,
};
