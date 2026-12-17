const express = require('express');
const taskController = require('../controllers/task.controller');
const { authenticate, csrfProtection } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  taskIdParamValidator,
  listTasksQueryValidator,
  createTaskValidator,
  updateTaskValidator,
  updateTaskStatusValidator,
  addCommentValidator,
} = require('../validators/task.validator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  listTasksQueryValidator,
  validateRequest,
  taskController.listTasks
);

router.post(
  '/',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  createTaskValidator,
  validateRequest,
  taskController.createTask
);

router.get(
  '/:id',
  taskIdParamValidator,
  validateRequest,
  taskController.getTaskById
);

router.patch(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  updateTaskValidator,
  validateRequest,
  taskController.updateTask
);

router.patch(
  '/:id/status',
  csrfProtection,
  updateTaskStatusValidator,
  validateRequest,
  taskController.updateTaskStatus
);

router.delete(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  taskIdParamValidator,
  validateRequest,
  taskController.deleteTask
);

router.get(
  '/:id/comments',
  taskIdParamValidator,
  validateRequest,
  taskController.getTaskComments
);

router.post(
  '/:id/comments',
  csrfProtection,
  addCommentValidator,
  validateRequest,
  taskController.addTaskComment
);

router.get(
  '/:id/activity',
  taskIdParamValidator,
  validateRequest,
  taskController.getTaskActivity
);

module.exports = router;
