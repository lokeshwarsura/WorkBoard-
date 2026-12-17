process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const Notification = require('../models/Notification.model');
const notificationService = require('../services/notification.service');
const { hashPassword } = require('../services/auth.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  NOTIFICATION_TYPES,
} = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

const TEST_PASS = 'WorkBoardTest@2026';

describe('Phase 8 Checkpoints 3, 4, 6 & 10 — In-App Notifications, Workflows & Ownership Security', () => {
  let ctx = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const engDept = await Department.create({
      name: 'Engineering',
      code: 'ENG',
      description: 'Core engineering',
      isActive: true,
    });

    const ids = {
      adminU: new mongoose.Types.ObjectId(),
      hrU: new mongoose.Types.ObjectId(),
      mgrU: new mongoose.Types.ObjectId(),
      empU: new mongoose.Types.ObjectId(),
      otherU: new mongoose.Types.ObjectId(),
      adminE: new mongoose.Types.ObjectId(),
      hrE: new mongoose.Types.ObjectId(),
      mgrE: new mongoose.Types.ObjectId(),
      empE: new mongoose.Types.ObjectId(),
      otherE: new mongoose.Types.ObjectId(),
    };

    await User.create([
      {
        _id: ids.adminU,
        name: 'Admin User',
        email: 'admin@workboard.io',
        passwordHash,
        role: ROLES.ADMIN,
        employee: ids.adminE,
        isActive: true,
      },
      {
        _id: ids.hrU,
        name: 'HR User',
        email: 'hr@workboard.io',
        passwordHash,
        role: ROLES.HR,
        employee: ids.hrE,
        isActive: true,
      },
      {
        _id: ids.mgrU,
        name: 'Manager User',
        email: 'manager@workboard.io',
        passwordHash,
        role: ROLES.MANAGER,
        employee: ids.mgrE,
        isActive: true,
      },
      {
        _id: ids.empU,
        name: 'Direct Employee',
        email: 'employee@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: ids.empE,
        isActive: true,
      },
      {
        _id: ids.otherU,
        name: 'Other Peer',
        email: 'other@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: ids.otherE,
        isActive: true,
      },
    ]);

    await Employee.create([
      {
        _id: ids.adminE,
        employeeId: 'WB-201',
        user: ids.adminU,
        firstName: 'Admin',
        lastName: 'User',
        email: 'admin@workboard.io',
        department: engDept._id,
        designation: 'VP Ops',
        employmentType: 'full_time',
        joiningDate: new Date('2024-01-01T00:00:00Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      },
      {
        _id: ids.hrE,
        employeeId: 'WB-202',
        user: ids.hrU,
        firstName: 'HR',
        lastName: 'User',
        email: 'hr@workboard.io',
        department: engDept._id,
        designation: 'HRBP',
        employmentType: 'full_time',
        joiningDate: new Date('2024-02-01T00:00:00Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      },
      {
        _id: ids.mgrE,
        employeeId: 'WB-203',
        user: ids.mgrU,
        firstName: 'Manager',
        lastName: 'User',
        email: 'manager@workboard.io',
        department: engDept._id,
        designation: 'Engineering Manager',
        employmentType: 'full_time',
        joiningDate: new Date('2024-03-01T00:00:00Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      },
      {
        _id: ids.empE,
        employeeId: 'WB-204',
        user: ids.empU,
        firstName: 'Direct',
        lastName: 'Employee',
        email: 'employee@workboard.io',
        department: engDept._id,
        designation: 'Developer',
        employmentType: 'full_time',
        joiningDate: new Date('2025-01-01T00:00:00Z'),
        reportingManager: ids.mgrE,
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      },
      {
        _id: ids.otherE,
        employeeId: 'WB-205',
        user: ids.otherU,
        firstName: 'Other',
        lastName: 'Peer',
        email: 'other@workboard.io',
        department: engDept._id,
        designation: 'QA Engineer',
        employmentType: 'full_time',
        joiningDate: new Date('2025-02-01T00:00:00Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      },
    ]);

    ctx = { engDept, ids };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        await clearTestCollections();
      }
    } finally {
      await disconnectTestDB();
    }
  });

  const loginAs = async (email) => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password: TEST_PASS });
    return {
      agent,
      csrfToken: res.body?.data?.csrfToken,
    };
  };

  it('triggers notifications across Leave submission, approval, and rejection workflows while hiding private reason text', async () => {
    const emp = await loginAs('employee@workboard.io');
    const mgr = await loginAs('manager@workboard.io');

    // Submit leave 1 -> notifies reporting manager
    const leave1Res = await emp.agent
      .post('/api/leaves')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({
        leaveType: 'annual',
        startDate: '2026-12-22',
        endDate: '2026-12-23',
        reason: 'Private confidential medical appointment',
      });
    expect(leave1Res.statusCode).toBe(201);
    const leave1Id = leave1Res.body.data.leaveRequest.id;

    // Submit leave 2 -> will be rejected
    const leave2Res = await emp.agent
      .post('/api/leaves')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({
        leaveType: 'casual',
        startDate: '2026-12-27',
        endDate: '2026-12-27',
        reason: 'Personal errand',
      });
    expect(leave2Res.statusCode).toBe(201);
    const leave2Id = leave2Res.body.data.leaveRequest.id;

    const mgrNotifs = await mgr.agent.get('/api/notifications');
    expect(mgrNotifs.statusCode).toBe(200);
    expect(mgrNotifs.body.data).toHaveLength(2);
    expect(mgrNotifs.body.meta.unreadCount).toBe(2);
    expect(mgrNotifs.body.data[0].type).toBe(NOTIFICATION_TYPES.LEAVE_SUBMITTED);
    // Ensure private leave reason is not exposed in notifications
    expect(
      mgrNotifs.body.data.some((n) =>
        n.message.includes('confidential medical appointment')
      )
    ).toBe(false);

    // Manager approves leave 1 and rejects leave 2 -> notifies employee
    const appRes = await mgr.agent
      .patch(`/api/leaves/${leave1Id}/approve`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ reviewComment: 'Approved' });
    expect(appRes.statusCode).toBe(200);

    const rejRes = await mgr.agent
      .patch(`/api/leaves/${leave2Id}/reject`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ reviewComment: 'Coverage needed' });
    expect(rejRes.statusCode).toBe(200);

    const empNotifs = await emp.agent.get('/api/notifications');
    expect(empNotifs.statusCode).toBe(200);
    expect(empNotifs.body.data.map((n) => n.type)).toEqual(
      expect.arrayContaining([
        NOTIFICATION_TYPES.LEAVE_APPROVED,
        NOTIFICATION_TYPES.LEAVE_REJECTED,
      ])
    );
  });

  it('triggers notifications for project membership, project status updates, task assignment, and task milestone status transitions', async () => {
    const admin = await loginAs('admin@workboard.io');
    const mgr = await loginAs('manager@workboard.io');
    const emp = await loginAs('employee@workboard.io');
    const other = await loginAs('other@workboard.io');

    // Admin creates project owned by Manager -> notifies Manager
    const projRes = await admin.agent
      .post('/api/projects')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        name: 'Notification Integration Hub',
        projectCode: 'NIH-1',
        department: ctx.engDept._id.toString(),
        owner: ctx.ids.mgrE.toString(),
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        priority: 'high',
        status: 'planning',
      });
    expect(projRes.statusCode).toBe(201);
    const projectId = projRes.body.data.project.id;

    // Manager adds Direct Employee -> notifies Direct Employee
    const addMemRes = await mgr.agent
      .post(`/api/projects/${projectId}/members`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({
        employee: ctx.ids.empE.toString(),
        role: 'member',
      });
    expect(addMemRes.statusCode).toBe(201);

    // Manager updates project status -> notifies Direct Employee (excluding actor)
    const statusProjRes = await mgr.agent
      .patch(`/api/projects/${projectId}/status`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ status: 'active' });
    expect(statusProjRes.statusCode).toBe(200);

    // Manager creates & assigns task to Direct Employee -> notifies Direct Employee
    const taskRes = await mgr.agent
      .post('/api/tasks')
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({
        title: 'Build Notification Bell',
        project: projectId,
        assignee: ctx.ids.empE.toString(),
        priority: 'high',
        dueDate: '2026-12-28',
      });
    expect(taskRes.statusCode).toBe(201);
    const taskId = taskRes.body.data.task.id;

    // Employee moves task to in_progress (no spam), then in_review (notifies project owner Manager)
    const inProgRes = await emp.agent
      .patch(`/api/tasks/${taskId}/status`)
      .set('X-CSRF-Token', emp.csrfToken)
      .send({ status: 'in_progress' });
    expect(inProgRes.statusCode).toBe(200);

    const reviewRes = await emp.agent
      .patch(`/api/tasks/${taskId}/status`)
      .set('X-CSRF-Token', emp.csrfToken)
      .send({ status: 'in_review' });
    expect(reviewRes.statusCode).toBe(200);

    // Check Manager received project_lead + task in_review notifications (NOT in_progress spam)
    const mgrInbox = await mgr.agent.get('/api/notifications');
    expect(mgrInbox.statusCode).toBe(200);
    const mgrTypes = mgrInbox.body.data.map((n) => n.type);
    expect(mgrTypes).toContain(NOTIFICATION_TYPES.PROJECT_MEMBER_ADDED);
    expect(mgrTypes).toContain(NOTIFICATION_TYPES.TASK_STATUS_CHANGED);
    expect(
      mgrInbox.body.data.filter((n) => n.type === NOTIFICATION_TYPES.TASK_STATUS_CHANGED)
    ).toHaveLength(1);

    // Manager marks task done -> notifies Assignee
    const doneRes = await mgr.agent
      .patch(`/api/tasks/${taskId}/status`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ status: 'done' });
    expect(doneRes.statusCode).toBe(200);

    const empInbox = await emp.agent.get('/api/notifications');
    expect(empInbox.statusCode).toBe(200);
    const empTypes = empInbox.body.data.map((n) => n.type);
    expect(empTypes).toEqual(
      expect.arrayContaining([
        NOTIFICATION_TYPES.PROJECT_MEMBER_ADDED,
        NOTIFICATION_TYPES.PROJECT_UPDATED,
        NOTIFICATION_TYPES.TASK_ASSIGNED,
        NOTIFICATION_TYPES.TASK_STATUS_CHANGED,
      ])
    );

    // Unrelated peer must see zero private project/task notifications
    const otherInbox = await other.agent.get('/api/notifications');
    expect(otherInbox.statusCode).toBe(200);
    expect(otherInbox.body.data).toHaveLength(0);
    expect(otherInbox.body.meta.unreadCount).toBe(0);
  });

  it('supports pagination, unread filtering, read/read-all/delete actions, ownership checks, and ID validation', async () => {
    const emp = await loginAs('employee@workboard.io');
    const other = await loginAs('other@workboard.io');

    // Create 4 notifications for emp + 1 for other cleanly
    for (let i = 1; i <= 4; i += 1) {
      await Notification.create({
        recipient: ctx.ids.empU,
        type: NOTIFICATION_TYPES.TASK_ASSIGNED,
        title: `Task ${i}`,
        message: `Assigned task ${i}`,
        entityType: 'task',
        entityId: new mongoose.Types.ObjectId(),
        actionPath: '/tasks',
        isRead: i === 1,
        readAt: i === 1 ? new Date() : null,
        createdAt: new Date(Date.now() + i * 1000),
      });
    }

    const otherNotif = await Notification.create({
      recipient: ctx.ids.otherU,
      type: NOTIFICATION_TYPES.LEAVE_APPROVED,
      title: 'Private Leave Notification',
      message: 'Private to other user',
      entityType: 'leave',
      entityId: new mongoose.Types.ObjectId(),
      actionPath: '/leaves',
    });

    // Unauthenticated rejected
    expect((await request(app).get('/api/notifications')).statusCode).toBe(401);
    expect((await request(app).get('/api/notifications/unread-count')).statusCode).toBe(401);

    // Unread count
    const countRes = await emp.agent.get('/api/notifications/unread-count');
    expect(countRes.statusCode).toBe(200);
    expect(countRes.body.data.unreadCount).toBe(3);

    // Pagination & newest-first order
    const page1 = await emp.agent.get('/api/notifications?page=1&limit=2');
    expect(page1.statusCode).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 2, total: 4, totalPages: 2 });
    expect(page1.body.data[0].title).toBe('Task 4');

    // Unread filter
    const unreadRes = await emp.agent.get('/api/notifications?unreadOnly=true');
    expect(unreadRes.statusCode).toBe(200);
    expect(unreadRes.body.data).toHaveLength(3);

    // Cross-user access & deletion strictly blocked (403 FORBIDDEN)
    const crossRead = await emp.agent
      .patch(`/api/notifications/${otherNotif._id}/read`)
      .set('X-CSRF-Token', emp.csrfToken);
    expect(crossRead.statusCode).toBe(403);

    const crossDelete = await emp.agent
      .delete(`/api/notifications/${otherNotif._id}`)
      .set('X-CSRF-Token', emp.csrfToken);
    expect(crossDelete.statusCode).toBe(403);

    // Ensure other user's notification still exists untouched
    expect(await Notification.findById(otherNotif._id)).toBeTruthy();

    // Invalid MongoId & missing notification checks
    const badId = await emp.agent
      .patch('/api/notifications/not-a-valid-id/read')
      .set('X-CSRF-Token', emp.csrfToken);
    expect(badId.statusCode).toBe(400);

    const missingId = new mongoose.Types.ObjectId();
    const notFound = await emp.agent
      .delete(`/api/notifications/${missingId}`)
      .set('X-CSRF-Token', emp.csrfToken);
    expect(notFound.statusCode).toBe(404);

    // Mark single notification read
    const targetId = page1.body.data[0].id;
    const readOne = await emp.agent
      .patch(`/api/notifications/${targetId}/read`)
      .set('X-CSRF-Token', emp.csrfToken);
    expect(readOne.statusCode).toBe(200);
    expect(readOne.body.data.notification.isRead).toBe(true);
    expect(readOne.body.data.unreadCount).toBe(2);

    // Delete single notification
    const delOne = await emp.agent
      .delete(`/api/notifications/${targetId}`)
      .set('X-CSRF-Token', emp.csrfToken);
    expect(delOne.statusCode).toBe(200);

    // Mark all remaining read (does not affect other user)
    const readAll = await emp.agent
      .patch('/api/notifications/read-all')
      .set('X-CSRF-Token', emp.csrfToken);
    expect(readAll.statusCode).toBe(200);
    expect(readAll.body.data.unreadCount).toBe(0);

    const otherCountAfter = await other.agent.get('/api/notifications/unread-count');
    expect(otherCountAfter.body.data.unreadCount).toBe(1);
  });

  it('prevents duplicate notifications on repeated triggers and keeps primary workflows working if notification write fails', async () => {
    const emp = await loginAs('employee@workboard.io');
    const sharedEntityId = new mongoose.Types.ObjectId();

    const first = await notificationService.dispatchNotifications([
      {
        recipientUserId: ctx.ids.empU,
        type: NOTIFICATION_TYPES.PROJECT_MEMBER_ADDED,
        title: 'Added to Project Team',
        message: 'You were added once',
        entityType: 'project',
        entityId: sharedEntityId,
        actionPath: `/projects/${sharedEntityId}`,
        dedupeKey: `project_member:${sharedEntityId}:${ctx.ids.empU}`,
      },
    ]);
    expect(first).toHaveLength(1);

    const second = await notificationService.dispatchNotifications([
      {
        recipientUserId: ctx.ids.empU,
        type: NOTIFICATION_TYPES.PROJECT_MEMBER_ADDED,
        title: 'Added to Project Team',
        message: 'You were added once',
        entityType: 'project',
        entityId: sharedEntityId,
        actionPath: `/projects/${sharedEntityId}`,
        dedupeKey: `project_member:${sharedEntityId}:${ctx.ids.empU}`,
      },
    ]);
    expect(second).toHaveLength(0);
    expect(
      await Notification.countDocuments({ recipient: ctx.ids.empU })
    ).toBe(1);

    // Simulate Notification persistence failure during leave application -> leave still succeeds cleanly
    jest
      .spyOn(Notification, 'insertMany')
      .mockRejectedValueOnce(new Error('Simulated notification DB error'));

    const leaveRes = await emp.agent
      .post('/api/leaves')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({
        leaveType: 'sick',
        startDate: '2026-12-29',
        endDate: '2026-12-29',
        reason: 'Recovering at home',
      });
    expect(leaveRes.statusCode).toBe(201);
  });
});
