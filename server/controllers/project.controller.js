const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const projectService = require('../services/project.service');

const listProjects = asyncHandler(async (req, res) => {
  const result = await projectService.listProjects({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    status: req.query.status,
    priority: req.query.priority,
    department: req.query.department,
    scope: req.query.scope,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Projects retrieved successfully',
    data: result.projects,
    meta: result.meta,
  });
});

const listMyProjects = asyncHandler(async (req, res) => {
  const result = await projectService.listProjects({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    status: req.query.status,
    priority: req.query.priority,
    department: req.query.department,
    scope: 'my',
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Assigned projects retrieved successfully',
    data: result.projects,
    meta: result.meta,
  });
});

const getProjectById = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectById({
    actor: req.user,
    projectId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project retrieved successfully',
    data: { project },
  });
});

const createProject = asyncHandler(async (req, res) => {
  const project = await projectService.createProject({
    actor: req.user,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project created successfully',
    data: { project },
  });
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await projectService.updateProject({
    actor: req.user,
    projectId: req.params.id,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project updated successfully',
    data: { project },
  });
});

const updateProjectStatus = asyncHandler(async (req, res) => {
  const project = await projectService.updateProjectStatus({
    actor: req.user,
    projectId: req.params.id,
    status: req.body.status,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project status updated successfully',
    data: { project },
  });
});

const deleteProject = asyncHandler(async (req, res) => {
  const result = await projectService.deleteProject({
    actor: req.user,
    projectId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project deleted successfully',
    data: result,
  });
});

const listProjectMembers = asyncHandler(async (req, res) => {
  const members = await projectService.listProjectMembers({
    actor: req.user,
    projectId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project members retrieved successfully',
    data: { members },
  });
});

const getAssigneeInsights = asyncHandler(async (req, res) => {
  const insights = await projectService.getAssigneeInsights({
    actor: req.user,
    projectId: req.params.id,
    employeeId: req.query.employeeId,
    dueDate: req.query.dueDate,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Assignee insights retrieved successfully',
    data: insights,
  });
});

const addProjectMember = asyncHandler(async (req, res) => {
  const member = await projectService.addProjectMember({
    actor: req.user,
    projectId: req.params.id,
    employeeId: req.body.employee,
    role: req.body.role,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project member added successfully',
    data: { member },
  });
});

const removeProjectMember = asyncHandler(async (req, res) => {
  const result = await projectService.removeProjectMember({
    actor: req.user,
    projectId: req.params.id,
    employeeId: req.params.employeeId,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project member removed successfully',
    data: result,
  });
});

const listProjectActivity = asyncHandler(async (req, res) => {
  const result = await projectService.listProjectActivity({
    actor: req.user,
    projectId: req.params.id,
    page: req.query.page,
    limit: req.query.limit,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project activity retrieved successfully',
    data: result.activities,
    meta: result.meta,
  });
});

module.exports = {
  listProjects,
  listMyProjects,
  getProjectById,
  createProject,
  updateProject,
  updateProjectStatus,
  deleteProject,
  listProjectMembers,
  getAssigneeInsights,
  addProjectMember,
  removeProjectMember,
  listProjectActivity,
};
