const express = require('express');
const projectController = require('../controllers/project.controller');
const taskController = require('../controllers/task.controller');
const { authenticate, csrfProtection } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  projectIdParamValidator,
  removeMemberParamValidator,
  listProjectsQueryValidator,
  createProjectValidator,
  updateProjectValidator,
  updateProjectStatusValidator,
  addProjectMemberValidator,
  assigneeInsightsQueryValidator,
} = require('../validators/project.validator');
const { listTasksQueryValidator } = require('../validators/task.validator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);

// Assigned projects shortcut registered before /:id
router.get(
  '/my',
  listProjectsQueryValidator,
  validateRequest,
  projectController.listMyProjects
);

router.get(
  '/',
  listProjectsQueryValidator,
  validateRequest,
  projectController.listProjects
);

router.post(
  '/',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  createProjectValidator,
  validateRequest,
  projectController.createProject
);

router.get(
  '/:id',
  projectIdParamValidator,
  validateRequest,
  projectController.getProjectById
);

router.patch(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  updateProjectValidator,
  validateRequest,
  projectController.updateProject
);

router.patch(
  '/:id/status',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  updateProjectStatusValidator,
  validateRequest,
  projectController.updateProjectStatus
);

router.delete(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  projectIdParamValidator,
  validateRequest,
  projectController.deleteProject
);

router.get(
  '/:id/members',
  projectIdParamValidator,
  validateRequest,
  projectController.listProjectMembers
);

router.get(
  '/:id/assignee-insights',
  authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER),
  assigneeInsightsQueryValidator,
  validateRequest,
  projectController.getAssigneeInsights
);

router.post(
  '/:id/members',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  addProjectMemberValidator,
  validateRequest,
  projectController.addProjectMember
);

router.delete(
  '/:id/members/:employeeId',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  removeMemberParamValidator,
  validateRequest,
  projectController.removeProjectMember
);

router.get(
  '/:id/activity',
  projectIdParamValidator,
  validateRequest,
  projectController.listProjectActivity
);

router.get(
  '/:id/tasks',
  [...projectIdParamValidator, ...listTasksQueryValidator],
  validateRequest,
  taskController.listProjectTasks
);

module.exports = router;
