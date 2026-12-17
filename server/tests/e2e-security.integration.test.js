process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const { hashPassword } = require('../services/auth.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  PROJECT_STATUS,
  TASK_STATUS,
  NOTIFICATION_TYPES,
} = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(35000);

const TEST_PASS = 'WorkBoardTest@2026';

describe('Phase 9 — Cross-Module End-to-End Scenarios & Security Regression Tests', () => {
  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    jest.useRealTimers();
    await clearTestCollections();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(async () => {
    jest.useRealTimers();
    try {
      if (mongoose.connection.readyState === 1) {
        await clearTestCollections();
      }
    } finally {
      await disconnectTestDB();
    }
  });

  const seedAdminActor = async () => {
    const adminId = new mongoose.Types.ObjectId();
    const adminEmpId = new mongoose.Types.ObjectId();
    const hqDeptId = new mongoose.Types.ObjectId();
    const passwordHash = await hashPassword(TEST_PASS);

    await Department.create({
      _id: hqDeptId,
      name: 'Executive Operations',
      code: 'EXEC',
      isActive: true,
    });

    await User.create({
      _id: adminId,
      name: 'System Admin',
      email: 'admin@workboard.io',
      passwordHash,
      role: ROLES.ADMIN,
      employee: adminEmpId,
      isActive: true,
    });

    await Employee.create({
      _id: adminEmpId,
      employeeId: 'WB-001',
      user: adminId,
      firstName: 'System',
      lastName: 'Admin',
      email: 'admin@workboard.io',
      department: hqDeptId,
      designation: 'Platform Administrator',
      employmentType: 'full_time',
      joiningDate: new Date('2024-01-01T00:00:00.000Z'),
      employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
    });

    return { adminId, adminEmpId, hqDeptId };
  };

  const loginAs = async (email, password = TEST_PASS) => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    return {
      statusCode: res.statusCode,
      agent,
      user: res.body?.data?.user,
      csrfToken: res.body?.data?.csrfToken,
    };
  };

  it('executes Scenarios 1–10 seamlessly across Admin, Manager, and Employee workflows', async () => {
    await seedAdminActor();

    // Scenario 1: Admin logs in, creates Department, hires Manager & Employee (with reportingManager), promotes Manager
    const admin = await loginAs('admin@workboard.io');
    expect(admin.statusCode).toBe(200);

    const deptRes = await admin.agent
      .post('/api/departments')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        name: 'Product Engineering',
        code: 'PROD',
        description: 'Core platform delivery',
      });
    expect(deptRes.statusCode).toBe(201);
    const deptId = deptRes.body.data.department.id;

    const mgrCreateRes = await admin.agent
      .post('/api/employees')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        employeeId: 'WB-201',
        firstName: 'Rohan',
        lastName: 'Verma',
        email: 'rohan.e2e@workboard.io',
        password: TEST_PASS,
        department: deptId,
        designation: 'Engineering Lead',
        employmentType: 'full_time',
        joiningDate: '2025-01-10',
      });
    expect(mgrCreateRes.statusCode).toBe(201);
    const mgrEmpId = mgrCreateRes.body.data.employee.id;
    const mgrUserId = mgrCreateRes.body.data.employee.user.id;
    expect(mgrCreateRes.body.data.employee.user.role).toBe(ROLES.EMPLOYEE);

    const promoteRes = await admin.agent
      .patch(`/api/auth/users/${mgrUserId}/role`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ role: ROLES.MANAGER });
    expect(promoteRes.statusCode).toBe(200);
    expect(promoteRes.body.data.user.role).toBe(ROLES.MANAGER);

    const empCreateRes = await admin.agent
      .post('/api/employees')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        employeeId: 'WB-202',
        firstName: 'Ananya',
        lastName: 'Patel',
        email: 'ananya.e2e@workboard.io',
        password: TEST_PASS,
        department: deptId,
        designation: 'Software Engineer',
        employmentType: 'full_time',
        joiningDate: '2025-02-01',
        reportingManager: mgrEmpId,
      });
    expect(empCreateRes.statusCode).toBe(201);
    const empId = empCreateRes.body.data.employee.id;

    // Scenario 2: Employee checks in, checks out, and views attendance history
    const emp = await loginAs('ananya.e2e@workboard.io');
    expect(emp.statusCode).toBe(200);

    const checkInRes = await emp.agent
      .post('/api/attendance/check-in')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({ notes: 'Starting sprint work' });
    expect(checkInRes.statusCode).toBe(201);

    const checkOutRes = await emp.agent
      .post('/api/attendance/check-out')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({ notes: 'Wrapping up day' });
    expect(checkOutRes.statusCode).toBe(200);
    expect(checkOutRes.body.data.attendance.checkOutAt).toBeTruthy();

    const myAttRes = await emp.agent.get('/api/attendance/me');
    expect(myAttRes.statusCode).toBe(200);
    expect(myAttRes.body.data).toHaveLength(1);

    // Scenario 3: Employee submits leave, Manager receives notification & approves, Employee sees decision & notification
    const leaveRes = await emp.agent
      .post('/api/leaves')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({
        leaveType: 'annual',
        startDate: '2027-01-11',
        endDate: '2027-01-12',
        reason: 'Family travel',
      });
    expect(leaveRes.statusCode).toBe(201);
    const leaveId = leaveRes.body.data.leaveRequest.id;

    const mgr = await loginAs('rohan.e2e@workboard.io');
    expect(mgr.statusCode).toBe(200);

    const mgrNotifsAfterLeave = await mgr.agent.get('/api/notifications');
    expect(
      mgrNotifsAfterLeave.body.data.some(
        (n) => n.type === NOTIFICATION_TYPES.LEAVE_SUBMITTED && n.entityId === leaveId
      )
    ).toBe(true);

    const approveRes = await mgr.agent
      .patch(`/api/leaves/${leaveId}/approve`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ reviewComment: 'Approved for travel' });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.data.leaveRequest.status).toBe('approved');

    const empLeaveAfter = await emp.agent.get(`/api/leaves/${leaveId}`);
    expect(empLeaveAfter.statusCode).toBe(200);
    expect(empLeaveAfter.body.data.leaveRequest.status).toBe('approved');

    // Scenario 4 & 5: Manager creates project, adds employee, assigns task; Employee progresses task; Manager closes & progress = 100%
    const projRes = await mgr.agent
      .post('/api/projects')
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({
        name: 'WorkBoard QA Rollout',
        projectCode: 'WB-QA1',
        department: deptId,
        startDate: '2026-12-01',
        endDate: '2027-04-01',
        status: PROJECT_STATUS.ACTIVE,
        priority: 'high',
      });
    expect(projRes.statusCode).toBe(201);
    const projectId = projRes.body.data.project.id;

    const addMemRes = await mgr.agent
      .post(`/api/projects/${projectId}/members`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ employee: empId, role: 'member' });
    expect(addMemRes.statusCode).toBe(201);

    const taskRes = await mgr.agent
      .post('/api/tasks')
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({
        title: 'Verify Regression Matrix',
        project: projectId,
        assignee: empId,
        priority: 'high',
        dueDate: '2027-03-01',
        estimatedHours: 6,
      });
    expect(taskRes.statusCode).toBe(201);
    const taskId = taskRes.body.data.task.id;

    const empProgress1 = await emp.agent
      .patch(`/api/tasks/${taskId}/status`)
      .set('X-CSRF-Token', emp.csrfToken)
      .send({ status: TASK_STATUS.IN_REVIEW, actualHours: 5 });
    expect(empProgress1.statusCode).toBe(200);
    expect(empProgress1.body.data.projectProgress).toBe(0);

    const mgrDoneRes = await mgr.agent
      .patch(`/api/tasks/${taskId}/status`)
      .set('X-CSRF-Token', mgr.csrfToken)
      .send({ status: TASK_STATUS.DONE });
    expect(mgrDoneRes.statusCode).toBe(200);
    expect(mgrDoneRes.body.data.projectProgress).toBe(100);

    const projDetailAfter = await mgr.agent.get(`/api/projects/${projectId}`);
    expect(projDetailAfter.body.data.project.progress).toBe(100);

    // Scenario 6 & 7: Admin org dashboard & reports vs Employee personal dashboard & blocked reports
    const adminDash = await admin.agent.get('/api/dashboard/overview');
    expect(adminDash.statusCode).toBe(200);
    expect(adminDash.body.data.scope).toBe('organization');
    expect(adminDash.body.data.employees.total).toBe(3);

    const adminReports = await admin.agent.get('/api/analytics/reports');
    expect(adminReports.statusCode).toBe(200);
    expect(adminReports.body.data.projects.total).toBe(1);

    const empDash = await emp.agent.get('/api/dashboard/overview');
    expect(empDash.statusCode).toBe(200);
    expect(empDash.body.data.scope).toBe('personal');
    expect(empDash.body.data.tasks.completed).toBe(1);

    const empReportsDenied = await emp.agent.get('/api/analytics/reports');
    expect(empReportsDenied.statusCode).toBe(403);

    // Scenario 9: Notification received, read, and exposes navigation actionPath
    const empNotifsRes = await emp.agent.get('/api/notifications');
    expect(empNotifsRes.statusCode).toBe(200);
    expect(empNotifsRes.body.data.length).toBeGreaterThanOrEqual(2);
    const notifTarget = empNotifsRes.body.data[0];
    expect(notifTarget.actionPath).toMatch(/^\//);

    const readNotifRes = await emp.agent
      .patch(`/api/notifications/${notifTarget.id}/read`)
      .set('X-CSRF-Token', emp.csrfToken);
    expect(readNotifRes.statusCode).toBe(200);
    expect(readNotifRes.body.data.notification.isRead).toBe(true);

    // Scenario 8 & 10: Employee updates permitted settings, changes password (revoking prior sessions), then logs out
    const profilePatchRes = await emp.agent
      .patch('/api/auth/profile')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({
        firstName: 'Ananya',
        lastName: 'Sharma',
        phone: '+91-9988776655',
      });
    expect(profilePatchRes.statusCode).toBe(200);
    expect(profilePatchRes.body.data.employee.fullName).toBe('Ananya Sharma');

    // Separate stale session before password change
    const staleEmpSession = await loginAs('ananya.e2e@workboard.io');
    const newPass = 'WorkBoardNext@2027';
    const pwdChangeRes = await emp.agent
      .patch('/api/auth/change-password')
      .set('X-CSRF-Token', emp.csrfToken)
      .send({
        currentPassword: TEST_PASS,
        newPassword: newPass,
        confirmPassword: newPass,
      });
    expect(pwdChangeRes.statusCode).toBe(200);
    const freshCsrf = pwdChangeRes.body.data.csrfToken;

    const staleMeRes = await staleEmpSession.agent.get('/api/auth/me');
    expect(staleMeRes.statusCode).toBe(401);

    const logoutRes = await emp.agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', freshCsrf);
    expect(logoutRes.statusCode).toBe(200);

    const postLogoutMe = await emp.agent.get('/api/auth/me');
    expect(postLogoutMe.statusCode).toBe(401);

    // Referential integrity guards added in Phase 9: cannot delete referenced employee or department with project
    const delRefEmp = await admin.agent
      .delete(`/api/employees/${empId}`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(delRefEmp.statusCode).toBe(409);
    expect(delRefEmp.body.errorCode).toBe('EMPLOYEE_HAS_REFERENCES');

    // Move employees elsewhere / check department project deletion block directly: create temp dept only with project?
    // Even simpler: clean check is covered in dedicated security & edge-case test below
  });

  it('enforces Checkpoint 10 security boundaries, validation limits, referential guards, and IST overdue boundary', async () => {
    const { hqDeptId } = await seedAdminActor();
    const admin = await loginAs('admin@workboard.io');

    // Create two departments and two users (one unlinked Manager without Employee profile, one Employee)
    const projDeptRes = await admin.agent
      .post('/api/departments')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ name: 'Platform QA', code: 'PQA' });
    const projDeptId = projDeptRes.body.data.department.id;

    // Unsafe javascript: URI blocked on employee creation
    const xssEmpRes = await admin.agent
      .post('/api/employees')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        employeeId: 'WB-301',
        firstName: 'Dev',
        lastName: 'User',
        email: 'dev@workboard.io',
        password: TEST_PASS,
        department: hqDeptId.toString(),
        designation: 'Developer',
        joiningDate: '2025-03-01',
        profileImage: 'javascript:alert(1)',
      });
    expect(xssEmpRes.statusCode).toBe(400);

    const empRes = await admin.agent
      .post('/api/employees')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        employeeId: 'WB-302',
        firstName: 'Dev',
        lastName: 'Tester',
        email: 'dev.tester@workboard.io',
        password: TEST_PASS,
        department: hqDeptId.toString(),
        designation: 'QA Engineer',
        joiningDate: '2025-03-01',
      });
    expect(empRes.statusCode).toBe(201);
    const devEmpId = empRes.body.data.employee.id;

    // Unlinked Manager account (no linked Employee record)
    const passwordHash = await hashPassword(TEST_PASS);
    await User.create({
      name: 'Unlinked Manager',
      email: 'unlinked.mgr@workboard.io',
      passwordHash,
      role: ROLES.MANAGER,
      employee: null,
      isActive: true,
    });
    const unlinkedMgr = await loginAs('unlinked.mgr@workboard.io');

    // scope=team on /api/employees for unlinked manager must NOT leak directory
    const teamScopeRes = await unlinkedMgr.agent.get('/api/employees?scope=team');
    expect(teamScopeRes.statusCode).toBe(200);
    expect(teamScopeRes.body.data).toHaveLength(0);

    // scope=my on /api/tasks for unlinked Admin must NOT leak all org tasks
    const adminProj = await admin.agent
      .post('/api/projects')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        name: 'Dept Lock Project',
        projectCode: 'WB-DLP',
        department: projDeptId,
        startDate: '2026-12-01',
        endDate: '2027-02-01',
        status: PROJECT_STATUS.ACTIVE,
      });
    expect(adminProj.statusCode).toBe(201);
    const projectId = adminProj.body.data.project.id;

    // Department with zero employees still cannot be deleted while referenced by a project
    const delDeptWithProj = await admin.agent
      .delete(`/api/departments/${projDeptId}`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(delDeptWithProj.statusCode).toBe(409);
    expect(delDeptWithProj.body.errorCode).toBe('DEPARTMENT_HAS_PROJECTS');

    await admin.agent
      .post(`/api/projects/${projectId}/members`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ employee: devEmpId, role: 'member' });

    const doneTaskRes = await admin.agent
      .post('/api/tasks')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        title: 'Completed Security Milestone',
        project: projectId,
        assignee: devEmpId,
        status: TASK_STATUS.DONE,
      });
    expect(doneTaskRes.statusCode).toBe(201);
    const doneTaskId = doneTaskRes.body.data.task.id;

    // Employee CANNOT reopen an already-done task
    const dev = await loginAs('dev.tester@workboard.io');
    const empReopenDenied = await dev.agent
      .patch(`/api/tasks/${doneTaskId}/status`)
      .set('X-CSRF-Token', dev.csrfToken)
      .send({ status: TASK_STATUS.IN_PROGRESS });
    expect(empReopenDenied.statusCode).toBe(403);
    expect(empReopenDenied.body.errorCode).toBe('TASK_COMPLETION_FORBIDDEN');

    // Invalid calendar dates, inverted ranges, and excessive query limit checks
    const [badAttDate, badAnalyticsDate, clampedEmpLimit, badAttLimit, badObjId, missingCsrf] =
      await Promise.all([
        admin.agent.get('/api/attendance?startDate=2026-02-30'),
        admin.agent.get('/api/analytics/reports?endDate=2026-02-30'),
        admin.agent.get('/api/employees?limit=99999'),
        admin.agent.get('/api/attendance?limit=99999'),
        admin.agent.get('/api/projects/not-a-mongo-id'),
        admin.agent.post('/api/departments').send({ name: 'NoCSRF', code: 'NC' }),
      ]);

    expect(badAttDate.statusCode).toBe(400);
    expect(badAnalyticsDate.statusCode).toBe(400);
    expect(clampedEmpLimit.statusCode).toBe(200);
    expect(clampedEmpLimit.body.meta.limit).toBeLessThanOrEqual(100);
    expect(badAttLimit.statusCode).toBe(400);
    expect(badObjId.statusCode).toBe(400);
    expect(missingCsrf.statusCode).toBe(403);
    expect(missingCsrf.body.errorCode).toBe('CSRF_VALIDATION_FAILED');

    // Admin scope=my on /api/tasks when admin has employee only sees own tasks (0 since task assigned to devEmpId)
    const adminMyTasks = await admin.agent.get('/api/tasks?scope=my');
    expect(adminMyTasks.statusCode).toBe(200);
    expect(adminMyTasks.body.data).toHaveLength(0);

    // Cancelled project rejects subsequent task updates & status changes
    await admin.agent
      .patch(`/api/projects/${projectId}/status`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ status: PROJECT_STATUS.CANCELLED });

    const cancelledTaskEdit = await admin.agent
      .patch(`/api/tasks/${doneTaskId}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ title: 'Edited After Cancel' });
    expect(cancelledTaskEdit.statusCode).toBe(400);
    expect(cancelledTaskEdit.body.errorCode).toBe('PROJECT_CANCELLED');

    // Asia/Kolkata boundary for task overdue helper & filtering across UTC midnight (20:00 UTC on Dec 17 = 01:30 IST on Dec 18)
    jest.useFakeTimers({
      doNotFake: [
        'nextTick',
        'setImmediate',
        'clearImmediate',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'hrtime',
        'performance',
        'queueMicrotask',
      ],
    });
    jest.setSystemTime(new Date('2026-12-17T20:00:00.000Z'));

    const activeProj2 = await admin.agent
      .post('/api/projects')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        name: 'IST Boundary Project',
        projectCode: 'WB-IST',
        department: projDeptId,
        startDate: '2026-12-01',
        endDate: '2027-02-01',
        status: PROJECT_STATUS.ACTIVE,
      });
    const istTaskRes = await admin.agent
      .post('/api/tasks')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        title: 'Due Dec 17 IST',
        project: activeProj2.body.data.project.id,
        dueDate: '2026-12-17',
        status: TASK_STATUS.TODO,
      });
    expect(istTaskRes.statusCode).toBe(201);
    expect(istTaskRes.body.data.task.isOverdue).toBe(true);

    jest.useRealTimers();

    // Unauthenticated API probe ensures clean 401
    const unauthAgent = request(app);
    const unauthRes = await unauthAgent.get('/api/notifications');
    expect(unauthRes.statusCode).toBe(401);
  });
});
