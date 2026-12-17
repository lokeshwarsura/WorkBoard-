const ROLES = Object.freeze({
  ADMIN: 'admin',
  HR: 'hr',
  MANAGER: 'manager',
  EMPLOYEE: 'employee',
});

const ROLE_LIST = Object.freeze(Object.values(ROLES));

const EMPLOYMENT_TYPES = Object.freeze([
  'full_time',
  'part_time',
  'contract',
  'intern',
]);

const EMPLOYMENT_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  TERMINATED: 'terminated',
});

const ATTENDANCE_STATUS = Object.freeze({
  PRESENT: 'present',
  LATE: 'late',
  HALF_DAY: 'half_day',
});

const LEAVE_TYPES = Object.freeze([
  'annual',
  'sick',
  'casual',
  'unpaid',
  'other',
]);

const LEAVE_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
});

const DEFAULT_LEAVE_QUOTAS = Object.freeze({
  annual: 18,
  sick: 10,
  casual: 8,
});

const LEAVE_QUOTA_TYPES = Object.freeze(Object.keys(DEFAULT_LEAVE_QUOTAS));

const PROJECT_STATUS = Object.freeze({
  PLANNING: 'planning',
  ACTIVE: 'active',
  ON_HOLD: 'on_hold',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

const PROJECT_PRIORITIES = Object.freeze([
  'low',
  'medium',
  'high',
  'urgent',
]);

const PROJECT_MEMBER_ROLES = Object.freeze(['lead', 'member']);

const TASK_STATUS = Object.freeze({
  TODO: 'todo',
  IN_PROGRESS: 'in_progress',
  IN_REVIEW: 'in_review',
  DONE: 'done',
});

const EMPLOYEE_ALLOWED_TASK_STATUSES = Object.freeze([
  TASK_STATUS.TODO,
  TASK_STATUS.IN_PROGRESS,
  TASK_STATUS.IN_REVIEW,
]);

const TASK_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent']);

const DEFAULT_WORKLOAD_LIMIT = 5;

const NOTIFICATION_TYPES = Object.freeze({
  LEAVE_SUBMITTED: 'leave_submitted',
  LEAVE_APPROVED: 'leave_approved',
  LEAVE_REJECTED: 'leave_rejected',
  TASK_ASSIGNED: 'task_assigned',
  TASK_STATUS_CHANGED: 'task_status_changed',
  PROJECT_MEMBER_ADDED: 'project_member_added',
  PROJECT_UPDATED: 'project_updated',
});

const NOTIFICATION_TYPE_LIST = Object.freeze(Object.values(NOTIFICATION_TYPES));

const NOTIFICATION_ENTITY_TYPES = Object.freeze({
  LEAVE: 'leave',
  TASK: 'task',
  PROJECT: 'project',
  EMPLOYEE: 'employee',
  SYSTEM: 'system',
});

const NOTIFICATION_ENTITY_TYPE_LIST = Object.freeze(
  Object.values(NOTIFICATION_ENTITY_TYPES)
);

module.exports = {
  ROLES,
  ROLE_LIST,
  EMPLOYMENT_TYPES,
  EMPLOYMENT_STATUS,
  ATTENDANCE_STATUS,
  LEAVE_TYPES,
  LEAVE_STATUS,
  DEFAULT_LEAVE_QUOTAS,
  LEAVE_QUOTA_TYPES,
  PROJECT_STATUS,
  PROJECT_PRIORITIES,
  PROJECT_MEMBER_ROLES,
  TASK_STATUS,
  EMPLOYEE_ALLOWED_TASK_STATUSES,
  TASK_PRIORITIES,
  DEFAULT_WORKLOAD_LIMIT,
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_LIST,
  NOTIFICATION_ENTITY_TYPES,
  NOTIFICATION_ENTITY_TYPE_LIST,
};
