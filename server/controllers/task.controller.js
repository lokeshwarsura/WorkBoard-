const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const taskService = require('../services/task.service');

const listTasks = asyncHandler(async (req, res) => {
  const result = await taskService.listTasks({
    actor: req.user,
    project: req.query.project,
    assignee: req.query.assignee,
    priority: req.query.priority,
    status: req.query.status,
    overdue: req.query.overdue,
    dueBefore: req.query.dueBefore,
    dueAfter: req.query.dueAfter,
    search: req.query.search,
    scope: req.query.scope,
    page: req.query.page,
    limit: req.query.limit,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Tasks retrieved successfully',
    data: result.tasks,
    meta: result.meta,
  });
});

const listProjectTasks = asyncHandler(async (req, res) => {
  const result = await taskService.listTasks({
    actor: req.user,
    project: req.params.id,
    assignee: req.query.assignee,
    priority: req.query.priority,
    status: req.query.status,
    overdue: req.query.overdue,
    dueBefore: req.query.dueBefore,
    dueAfter: req.query.dueAfter,
    search: req.query.search,
    scope: req.query.scope,
    page: req.query.page,
    limit: req.query.limit,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Project tasks retrieved successfully',
    data: result.tasks,
    meta: result.meta,
  });
});

const getTaskById = asyncHandler(async (req, res) => {
  const result = await taskService.getTaskById({
    actor: req.user,
    taskId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task retrieved successfully',
    data: result,
  });
});

const createTask = asyncHandler(async (req, res) => {
  const result = await taskService.createTask({
    actor: req.user,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task created successfully',
    data: result,
  });
});

const updateTask = asyncHandler(async (req, res) => {
  const result = await taskService.updateTask({
    actor: req.user,
    taskId: req.params.id,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task updated successfully',
    data: result,
  });
});

const updateTaskStatus = asyncHandler(async (req, res) => {
  const result = await taskService.updateTaskStatus({
    actor: req.user,
    taskId: req.params.id,
    status: req.body.status,
    actualHours: req.body.actualHours,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task status updated successfully',
    data: result,
  });
});

const deleteTask = asyncHandler(async (req, res) => {
  const result = await taskService.deleteTask({
    actor: req.user,
    taskId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task deleted successfully',
    data: result,
  });
});

const getTaskComments = asyncHandler(async (req, res) => {
  const comments = await taskService.getTaskComments({
    actor: req.user,
    taskId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task comments retrieved successfully',
    data: { comments },
  });
});

const addTaskComment = asyncHandler(async (req, res) => {
  const comment = await taskService.addTaskComment({
    actor: req.user,
    taskId: req.params.id,
    content: req.body.content,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Comment added successfully',
    data: { comment },
  });
});

const getTaskActivity = asyncHandler(async (req, res) => {
  const activities = await taskService.getTaskActivity({
    actor: req.user,
    taskId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Task activity retrieved successfully',
    data: { activities },
  });
});

module.exports = {
  listTasks,
  listProjectTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getTaskComments,
  addTaskComment,
  getTaskActivity,
};
