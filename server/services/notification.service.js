const mongoose = require('mongoose');
const Notification = require('../models/Notification.model');
const User = require('../models/User.model');
const Employee = require('../models/Employee.model');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const {
  ROLES,
  NOTIFICATION_TYPES,
  NOTIFICATION_ENTITY_TYPES,
} = require('../config/constants');

const DEDUPE_WINDOW_MS = 5 * 60 * 1000;

const formatNotification = (doc) => {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: (obj._id || obj.id).toString(),
    recipient: obj.recipient ? obj.recipient.toString() : null,
    type: obj.type,
    title: obj.title,
    message: obj.message,
    entityType: obj.entityType,
    entityId: obj.entityId ? obj.entityId.toString() : null,
    actionPath: obj.actionPath || '',
    isRead: Boolean(obj.isRead),
    readAt: obj.readAt || null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const toObjectIdString = (val) => {
  if (!val) return null;
  if (typeof val === 'object' && val._id) return val._id.toString();
  return String(val);
};

const resolveUserIdsForEmployees = async (employeeIds = []) => {
  const uniqueIds = Array.from(
    new Set(
      employeeIds
        .map(toObjectIdString)
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
    )
  );
  if (uniqueIds.length === 0) return [];

  const employees = await Employee.find({
    _id: { $in: uniqueIds },
  })
    .select('_id user')
    .lean();

  const userIds = employees
    .map((e) => toObjectIdString(e.user))
    .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

  return Array.from(new Set(userIds));
};

/**
 * Safely persists one or more notifications with duplicate suppression and active-recipient filtering.
 * Notification errors are logged and never allowed to fail the originating primary workflow.
 */
const dispatchNotifications = async (items = []) => {
  try {
    if (!Array.isArray(items) || items.length === 0) {
      return [];
    }

    const normalizedItems = items
      .filter(
        (item) =>
          item &&
          item.recipientUserId &&
          mongoose.Types.ObjectId.isValid(item.recipientUserId) &&
          item.title &&
          item.message
      )
      .map((item) => ({
        recipientIdStr: toObjectIdString(item.recipientUserId),
        type: item.type,
        title: String(item.title).trim().slice(0, 140),
        message: String(item.message).trim().slice(0, 500),
        entityType: item.entityType,
        entityId:
          item.entityId && mongoose.Types.ObjectId.isValid(item.entityId)
            ? new mongoose.Types.ObjectId(item.entityId)
            : null,
        actionPath: String(item.actionPath || '').trim().slice(0, 200),
        dedupeKey: item.dedupeKey ? String(item.dedupeKey).trim().slice(0, 200) : null,
      }));

    if (normalizedItems.length === 0) {
      return [];
    }

    // Only notify active users
    const candidateUserIds = Array.from(
      new Set(normalizedItems.map((i) => i.recipientIdStr))
    );
    const activeUsers = await User.find({
      _id: { $in: candidateUserIds },
      isActive: true,
    }).select('_id');
    const activeUserSet = new Set(activeUsers.map((u) => u._id.toString()));

    const activeItems = normalizedItems.filter((item) =>
      activeUserSet.has(item.recipientIdStr)
    );
    if (activeItems.length === 0) {
      return [];
    }

    // Deduplicate within batch
    const batchSeen = new Set();
    const batchUnique = [];
    for (const item of activeItems) {
      const batchKey = `${item.recipientIdStr}:${item.dedupeKey || `${item.type}:${item.entityId || ''}:${item.message}`}`;
      if (!batchSeen.has(batchKey)) {
        batchSeen.add(batchKey);
        batchUnique.push(item);
      }
    }

    // Suppress DB duplicates (either unread or created within recent dedupe window)
    const dedupeCutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const keyedItems = batchUnique.filter((item) => Boolean(item.dedupeKey));
    const existingKeySet = new Set();

    if (keyedItems.length > 0) {
      const existingDocs = await Notification.find({
        recipient: { $in: keyedItems.map((i) => i.recipientIdStr) },
        dedupeKey: { $in: keyedItems.map((i) => i.dedupeKey) },
        $or: [{ isRead: false }, { createdAt: { $gte: dedupeCutoff } }],
      }).select('recipient dedupeKey');

      for (const doc of existingDocs) {
        existingKeySet.add(`${doc.recipient.toString()}:${doc.dedupeKey}`);
      }
    }

    const toInsert = batchUnique
      .filter(
        (item) =>
          !item.dedupeKey ||
          !existingKeySet.has(`${item.recipientIdStr}:${item.dedupeKey}`)
      )
      .map((item) => ({
        recipient: new mongoose.Types.ObjectId(item.recipientIdStr),
        type: item.type,
        title: item.title,
        message: item.message,
        entityType: item.entityType,
        entityId: item.entityId,
        actionPath: item.actionPath,
        isRead: false,
        readAt: null,
        dedupeKey: item.dedupeKey,
      }));

    if (toInsert.length === 0) {
      return [];
    }

    const created = await Notification.insertMany(toInsert, { ordered: false });
    return created.map(formatNotification);
  } catch (error) {
    logger.warn('Notification dispatch failed silently', {
      message: error?.message || 'Unknown notification error',
    });
    return [];
  }
};

/**
 * Notify all authorized hierarchy approvers when a leave request is submitted:
 * - Employee -> assigned Reporting Manager, active HR, and active Admin
 * - Manager -> active HR and active Admin
 * - HR -> active Admin
 * - Admin -> other active Admins (Admin can self-approve via exception)
 * Never exposes private medical/personal reason strings in notification messages.
 */
const notifyLeaveSubmitted = async ({
  leaveId,
  applicantEmployee,
  applicantRole = null,
  leaveType,
  totalDays,
  actorUserId,
}) => {
  try {
    if (!leaveId || !applicantEmployee) return [];

    let resolvedRole = applicantRole;
    if (!resolvedRole && applicantEmployee._id) {
      const linkedUser = await User.findOne({ employee: applicantEmployee._id }).select(
        'role'
      );
      resolvedRole = linkedUser?.role || ROLES.EMPLOYEE;
    }
    resolvedRole = resolvedRole || ROLES.EMPLOYEE;

    const fullName =
      `${applicantEmployee.firstName || ''} ${applicantEmployee.lastName || ''}`.trim() ||
      'An employee';
    const recipientSet = new Set();
    const actorStr = toObjectIdString(actorUserId);

    const findActiveUsersByRoles = async (roles) => {
      const docs = await User.find({
        role: { $in: roles },
        isActive: true,
        isDeleted: { $ne: true },
        _id: { $ne: actorUserId },
      })
        .select('_id')
        .limit(20);
      return docs.map((u) => u._id.toString());
    };

    if (resolvedRole === ROLES.ADMIN) {
      const otherAdmins = await findActiveUsersByRoles([ROLES.ADMIN]);
      otherAdmins.forEach((id) => recipientSet.add(id));
    } else if (resolvedRole === ROLES.HR) {
      const adminIds = await findActiveUsersByRoles([ROLES.ADMIN]);
      adminIds.forEach((id) => recipientSet.add(id));
    } else if (resolvedRole === ROLES.MANAGER) {
      const reviewerIds = await findActiveUsersByRoles([ROLES.HR, ROLES.ADMIN]);
      reviewerIds.forEach((id) => recipientSet.add(id));
    } else {
      if (applicantEmployee.reportingManager) {
        const mgrUsers = await resolveUserIdsForEmployees([
          applicantEmployee.reportingManager,
        ]);
        mgrUsers
          .filter((id) => id !== actorStr)
          .forEach((id) => recipientSet.add(id));
      }
      const higherIds = await findActiveUsersByRoles([ROLES.HR, ROLES.ADMIN]);
      higherIds.forEach((id) => recipientSet.add(id));
    }

    const recipientUserIds = Array.from(recipientSet);
    if (recipientUserIds.length === 0) return [];

    const daysLabel = `${totalDays || 1} day${Number(totalDays) === 1 ? '' : 's'}`;
    const safeType = String(leaveType || 'leave').toLowerCase();

    return dispatchNotifications(
      recipientUserIds.map((uid) => ({
        recipientUserId: uid,
        type: NOTIFICATION_TYPES.LEAVE_SUBMITTED,
        title: 'New Leave Request',
        message: `${fullName} submitted a ${safeType} leave request (${daysLabel}).`,
        entityType: NOTIFICATION_ENTITY_TYPES.LEAVE,
        entityId: leaveId,
        actionPath: '/leaves',
        dedupeKey: `leave_submitted:${toObjectIdString(leaveId)}`,
      }))
    );
  } catch (error) {
    logger.warn('Failed to prepare leave submission notification', {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Notify the applicant (and reporting manager when decided by HR/Admin) when a leave request is reviewed.
 */
const notifyLeaveReviewed = async ({
  leaveId,
  applicantEmployeeId,
  applicantRole = null,
  reportingManagerId = null,
  leaveType,
  decision,
  actorUserId,
}) => {
  try {
    if (!leaveId || !applicantEmployeeId) return [];
    const actorStr = toObjectIdString(actorUserId);
    const recipientUsers = await resolveUserIdsForEmployees([applicantEmployeeId]);
    const applicantTargets = recipientUsers.filter((id) => id !== actorStr);

    const isApproved = decision === 'approved';
    const type = isApproved
      ? NOTIFICATION_TYPES.LEAVE_APPROVED
      : NOTIFICATION_TYPES.LEAVE_REJECTED;
    const title = isApproved ? 'Leave Request Approved' : 'Leave Request Rejected';
    const safeType = String(leaveType || 'leave').toLowerCase();

    const batch = applicantTargets.map((uid) => ({
      recipientUserId: uid,
      type,
      title,
      message: `Your ${safeType} leave request has been ${decision}.`,
      entityType: NOTIFICATION_ENTITY_TYPES.LEAVE,
      entityId: leaveId,
      actionPath: '/leaves',
      dedupeKey: `leave_${decision}:${toObjectIdString(leaveId)}`,
    }));

    if (
      reportingManagerId &&
      (!applicantRole || applicantRole === ROLES.EMPLOYEE)
    ) {
      const mgrUsers = await resolveUserIdsForEmployees([reportingManagerId]);
      for (const mgrUid of mgrUsers) {
        if (mgrUid !== actorStr && !applicantTargets.includes(mgrUid)) {
          batch.push({
            recipientUserId: mgrUid,
            type,
            title: `Team ${title}`,
            message: `A direct report's ${safeType} leave request has been ${decision}.`,
            entityType: NOTIFICATION_ENTITY_TYPES.LEAVE,
            entityId: leaveId,
            actionPath: '/leaves',
            dedupeKey: `leave_${decision}_mgr:${toObjectIdString(leaveId)}:${mgrUid}`,
          });
        }
      }
    }

    if (batch.length === 0) return [];
    return dispatchNotifications(batch);
  } catch (error) {
    logger.warn('Failed to prepare leave review notification', {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Notify the assignee when a task is assigned or reassigned to them.
 */
const notifyTaskAssigned = async ({
  taskId,
  taskTitle,
  projectCode,
  assigneeEmployeeId,
  actorUserId,
}) => {
  try {
    if (!taskId || !assigneeEmployeeId) return [];
    const recipientUsers = await resolveUserIdsForEmployees([assigneeEmployeeId]);
    const targetUsers = recipientUsers.filter(
      (id) => id !== toObjectIdString(actorUserId)
    );
    if (targetUsers.length === 0) return [];

    const projectTag = projectCode ? `[${projectCode}] ` : '';
    return dispatchNotifications(
      targetUsers.map((uid) => ({
        recipientUserId: uid,
        type: NOTIFICATION_TYPES.TASK_ASSIGNED,
        title: 'Task Assigned to You',
        message: `${projectTag}"${taskTitle}" has been assigned to you.`,
        entityType: NOTIFICATION_ENTITY_TYPES.TASK,
        entityId: taskId,
        actionPath: '/tasks',
        dedupeKey: `task_assigned:${toObjectIdString(taskId)}:${uid}`,
      }))
    );
  } catch (error) {
    logger.warn('Failed to prepare task assignment notification', {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Notify relevant project owner/manager (or assignee upon completion) for milestone task status changes.
 */
const notifyTaskStatusChanged = async ({
  taskId,
  taskTitle,
  projectCode,
  prevStatus,
  nextStatus,
  projectOwnerEmployeeId,
  assigneeEmployeeId,
  actorUserId,
}) => {
  try {
    if (!taskId || !nextStatus || prevStatus === nextStatus) return [];

    // Avoid notification spam on minor intermediate transitions; focus on review & completion milestones
    const notifyOwner = nextStatus === 'in_review' || nextStatus === 'done';
    const notifyAssignee = nextStatus === 'done' || (prevStatus === 'done' && nextStatus !== 'done');

    const candidateEmployeeIds = [];
    if (notifyOwner && projectOwnerEmployeeId) {
      candidateEmployeeIds.push(projectOwnerEmployeeId);
    }
    if (notifyAssignee && assigneeEmployeeId) {
      candidateEmployeeIds.push(assigneeEmployeeId);
    }
    if (candidateEmployeeIds.length === 0) return [];

    const recipientUsers = await resolveUserIdsForEmployees(candidateEmployeeIds);
    const targetUsers = recipientUsers.filter(
      (id) => id !== toObjectIdString(actorUserId)
    );
    if (targetUsers.length === 0) return [];

    const STATUS_TEXT = {
      todo: 'To Do',
      in_progress: 'In Progress',
      in_review: 'In Review',
      done: 'Done',
    };
    const projectTag = projectCode ? `[${projectCode}] ` : '';

    return dispatchNotifications(
      targetUsers.map((uid) => ({
        recipientUserId: uid,
        type: NOTIFICATION_TYPES.TASK_STATUS_CHANGED,
        title: 'Task Status Updated',
        message: `${projectTag}"${taskTitle}" moved from ${STATUS_TEXT[prevStatus] || prevStatus} to ${STATUS_TEXT[nextStatus] || nextStatus}.`,
        entityType: NOTIFICATION_ENTITY_TYPES.TASK,
        entityId: taskId,
        actionPath: '/tasks',
        dedupeKey: `task_status:${toObjectIdString(taskId)}:${prevStatus}->${nextStatus}`,
      }))
    );
  } catch (error) {
    logger.warn('Failed to prepare task status notification', {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Notify an employee when they are added as a member or lead of a project.
 */
const notifyProjectMemberAdded = async ({
  projectId,
  projectName,
  projectCode,
  memberEmployeeId,
  memberRole = 'member',
  actorUserId,
}) => {
  try {
    if (!projectId || !memberEmployeeId) return [];
    const recipientUsers = await resolveUserIdsForEmployees([memberEmployeeId]);
    const targetUsers = recipientUsers.filter(
      (id) => id !== toObjectIdString(actorUserId)
    );
    if (targetUsers.length === 0) return [];

    const projectLabel = projectCode ? `${projectName} (${projectCode})` : projectName;
    return dispatchNotifications(
      targetUsers.map((uid) => ({
        recipientUserId: uid,
        type: NOTIFICATION_TYPES.PROJECT_MEMBER_ADDED,
        title: 'Added to Project Team',
        message: `You have been added to ${projectLabel} as ${memberRole}.`,
        entityType: NOTIFICATION_ENTITY_TYPES.PROJECT,
        entityId: projectId,
        actionPath: `/projects/${toObjectIdString(projectId)}`,
        dedupeKey: `project_member:${toObjectIdString(projectId)}:${uid}`,
      }))
    );
  } catch (error) {
    logger.warn('Failed to prepare project membership notification', {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Notify active project members when project status, priority, timeline, or ownership updates materially.
 */
const notifyProjectUpdated = async ({
  projectId,
  projectName,
  projectCode,
  memberEmployeeIds = [],
  summaryText = 'details updated',
  changeKey = 'update',
  actorUserId,
}) => {
  try {
    if (!projectId || !Array.isArray(memberEmployeeIds) || memberEmployeeIds.length === 0) {
      return [];
    }

    const recipientUsers = await resolveUserIdsForEmployees(memberEmployeeIds);
    const targetUsers = recipientUsers
      .filter((id) => id !== toObjectIdString(actorUserId))
      .slice(0, 50);

    if (targetUsers.length === 0) return [];

    const projectLabel = projectCode ? `${projectName} (${projectCode})` : projectName;
    return dispatchNotifications(
      targetUsers.map((uid) => ({
        recipientUserId: uid,
        type: NOTIFICATION_TYPES.PROJECT_UPDATED,
        title: 'Project Updated',
        message: `${projectLabel}: ${summaryText}.`,
        entityType: NOTIFICATION_ENTITY_TYPES.PROJECT,
        entityId: projectId,
        actionPath: `/projects/${toObjectIdString(projectId)}`,
        dedupeKey: `project_update:${toObjectIdString(projectId)}:${changeKey}`,
      }))
    );
  } catch (error) {
    logger.warn('Failed to prepare project update notification', {
      message: error?.message,
    });
    return [];
  }
};

/**
 * Lists only the authenticated caller's notifications, sorted newest first with pagination & unread filter.
 */
const listMyNotifications = async ({
  actor,
  page = 1,
  limit = 15,
  unreadOnly = false,
}) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 15));
  const filter = { recipient: new mongoose.Types.ObjectId(actor.id) };

  if (unreadOnly === true || unreadOnly === 'true') {
    filter.isRead = false;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({
      recipient: new mongoose.Types.ObjectId(actor.id),
      isRead: false,
    }),
  ]);

  return {
    notifications: notifications.map(formatNotification),
    unreadCount,
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Returns only the authenticated caller's unread notification count.
 */
const getUnreadCount = async ({ actor }) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const unreadCount = await Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(actor.id),
    isRead: false,
  });

  return { unreadCount };
};

/**
 * Marks a single notification read strictly verifying caller ownership.
 */
const markNotificationRead = async ({ actor, notificationId }) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError('Invalid notification ID format', 400, 'INVALID_ID');
  }

  const doc = await Notification.findById(notificationId);
  if (!doc) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  if (doc.recipient.toString() !== String(actor.id)) {
    throw new AppError(
      'Forbidden: you cannot access another user’s notification',
      403,
      'FORBIDDEN'
    );
  }

  if (!doc.isRead) {
    doc.isRead = true;
    doc.readAt = new Date();
    await doc.save();
  }

  const unreadCount = await Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(actor.id),
    isRead: false,
  });

  return {
    notification: formatNotification(doc),
    unreadCount,
  };
};

/**
 * Marks all unread notifications belonging to the authenticated caller as read.
 */
const markAllNotificationsRead = async ({ actor }) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const res = await Notification.updateMany(
    {
      recipient: new mongoose.Types.ObjectId(actor.id),
      isRead: false,
    },
    {
      $set: { isRead: true, readAt: new Date() },
    }
  );

  return {
    modifiedCount: res.modifiedCount || 0,
    unreadCount: 0,
  };
};

/**
 * Deletes a notification strictly verifying caller ownership.
 */
const deleteNotification = async ({ actor, notificationId }) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError('Invalid notification ID format', 400, 'INVALID_ID');
  }

  const doc = await Notification.findById(notificationId);
  if (!doc) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  if (doc.recipient.toString() !== String(actor.id)) {
    throw new AppError(
      'Forbidden: you cannot delete another user’s notification',
      403,
      'FORBIDDEN'
    );
  }

  await Notification.findByIdAndDelete(doc._id);

  const unreadCount = await Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(actor.id),
    isRead: false,
  });

  return {
    deletedId: doc._id.toString(),
    unreadCount,
  };
};

module.exports = {
  dispatchNotifications,
  notifyLeaveSubmitted,
  notifyLeaveReviewed,
  notifyTaskAssigned,
  notifyTaskStatusChanged,
  notifyProjectMemberAdded,
  notifyProjectUpdated,
  listMyNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
};
