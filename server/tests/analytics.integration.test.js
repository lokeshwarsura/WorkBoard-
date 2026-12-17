process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const Project = require('../models/Project.model');
const ProjectMember = require('../models/ProjectMember.model');
const Task = require('../models/Task.model');
const ActivityLog = require('../models/ActivityLog.model');
const { hashPassword } = require('../services/auth.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  ATTENDANCE_STATUS,
  LEAVE_STATUS,
  PROJECT_STATUS,
  TASK_STATUS,
} = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

const TEST_PASS = 'WorkBoardTest@2026';

const DO_NOT_FAKE_TIMERS = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
];

describe('Phase 7 — Dashboard & Analytics Aggregation & RBAC Tests', () => {
  let ctx = {};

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

  const loginAs = async (email) => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password: TEST_PASS });
    return agent;
  };

  const seedRealisticDataset = async () => {
    const passwordHash = await hashPassword(TEST_PASS);
    const [engDept, hrDept] = await Department.create([
      { name: 'Engineering', code: 'ENG', description: 'Tech', isActive: true },
      { name: 'Human Resources', code: 'HR', description: 'People', isActive: true },
    ]);

    const ids = {
      adminU: new mongoose.Types.ObjectId(),
      hrU: new mongoose.Types.ObjectId(),
      mgrU: new mongoose.Types.ObjectId(),
      directU: new mongoose.Types.ObjectId(),
      otherU: new mongoose.Types.ObjectId(),
      adminE: new mongoose.Types.ObjectId(),
      hrE: new mongoose.Types.ObjectId(),
      mgrE: new mongoose.Types.ObjectId(),
      directE: new mongoose.Types.ObjectId(),
      otherE: new mongoose.Types.ObjectId(),
    };

    await User.create([
      { _id: ids.adminU, name: 'Admin', email: 'admin@workboard.io', passwordHash, role: ROLES.ADMIN, employee: ids.adminE, isActive: true },
      { _id: ids.hrU, name: 'HR', email: 'hr@workboard.io', passwordHash, role: ROLES.HR, employee: ids.hrE, isActive: true },
      { _id: ids.mgrU, name: 'Manager', email: 'manager@workboard.io', passwordHash, role: ROLES.MANAGER, employee: ids.mgrE, isActive: true },
      { _id: ids.directU, name: 'Direct', email: 'employee@workboard.io', passwordHash, role: ROLES.EMPLOYEE, employee: ids.directE, isActive: true },
      { _id: ids.otherU, name: 'Other', email: 'other@workboard.io', passwordHash, role: ROLES.EMPLOYEE, employee: ids.otherE, isActive: true },
    ]);

    const [adminEmp, hrEmp, mgrEmp, directEmp, otherEmp] = await Employee.create([
      { _id: ids.adminE, employeeId: 'WB-501', user: ids.adminU, firstName: 'Admin', lastName: 'One', email: 'admin@workboard.io', department: engDept._id, designation: 'VP', employmentType: 'full_time', joiningDate: new Date('2024-01-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
      { _id: ids.hrE, employeeId: 'WB-502', user: ids.hrU, firstName: 'HR', lastName: 'Lead', email: 'hr@workboard.io', department: hrDept._id, designation: 'HRBP', employmentType: 'full_time', joiningDate: new Date('2024-02-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
      { _id: ids.mgrE, employeeId: 'WB-503', user: ids.mgrU, firstName: 'Rohan', lastName: 'Verma', email: 'manager@workboard.io', department: engDept._id, designation: 'Manager', employmentType: 'full_time', joiningDate: new Date('2024-03-01T00:00:00Z'), employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
      { _id: ids.directE, employeeId: 'WB-504', user: ids.directU, firstName: 'Ananya', lastName: 'Patel', email: 'employee@workboard.io', department: engDept._id, designation: 'Engineer', employmentType: 'full_time', joiningDate: new Date('2025-01-10T00:00:00Z'), reportingManager: ids.mgrE, workloadLimit: 5, employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
      { _id: ids.otherE, employeeId: 'WB-505', user: ids.otherU, firstName: 'Inactive', lastName: 'Contractor', email: 'other@workboard.io', department: hrDept._id, designation: 'Contractor', employmentType: 'contract', joiningDate: new Date('2025-02-01T00:00:00Z'), reportingManager: ids.hrE, employmentStatus: EMPLOYMENT_STATUS.INACTIVE },
    ]);

    // Mock clock: 2026-12-17T06:30:00.000Z (12:00 PM IST on 2026-12-17)
    await Attendance.create([
      {
        employee: directEmp._id,
        workDate: '2026-12-17',
        checkInAt: new Date('2026-12-17T03:45:00.000Z'),
        checkOutAt: new Date('2026-12-17T12:15:00.000Z'),
        workDurationMinutes: 510,
        status: ATTENDANCE_STATUS.PRESENT,
      },
      {
        employee: hrEmp._id,
        workDate: '2026-12-17',
        checkInAt: new Date('2026-12-17T04:15:00.000Z'),
        status: ATTENDANCE_STATUS.LATE,
      },
      {
        employee: directEmp._id,
        workDate: '2026-12-16',
        checkInAt: new Date('2026-12-16T03:50:00.000Z'),
        checkOutAt: new Date('2026-12-16T11:50:00.000Z'),
        workDurationMinutes: 480,
        status: ATTENDANCE_STATUS.PRESENT,
      },
    ]);

    await LeaveRequest.create([
      {
        employee: directEmp._id,
        leaveType: 'annual',
        startDate: new Date('2026-12-20T00:00:00.000Z'),
        endDate: new Date('2026-12-21T00:00:00.000Z'),
        totalDays: 2,
        reason: 'Direct report holiday',
        status: LEAVE_STATUS.PENDING,
      },
      {
        employee: hrEmp._id,
        leaveType: 'sick',
        startDate: new Date('2026-12-18T00:00:00.000Z'),
        endDate: new Date('2026-12-18T00:00:00.000Z'),
        totalDays: 1,
        reason: 'HR personal leave',
        status: LEAVE_STATUS.PENDING,
      },
      {
        employee: hrEmp._id,
        leaveType: 'casual',
        startDate: new Date('2026-12-15T00:00:00.000Z'),
        endDate: new Date('2026-12-15T00:00:00.000Z'),
        totalDays: 1,
        reason: 'Approved break',
        status: LEAVE_STATUS.APPROVED,
      },
    ]);

    const [engProj, hrProj, doneProj] = await Project.create([
      {
        name: 'Team Overdue Sprint',
        projectCode: 'ENG-1',
        owner: mgrEmp._id,
        department: engDept._id,
        startDate: new Date('2026-10-01T00:00:00.000Z'),
        endDate: new Date('2026-12-10T00:00:00.000Z'), // overdue on 2026-12-17
        status: PROJECT_STATUS.ACTIVE,
        priority: 'high',
        progress: 50,
      },
      {
        name: 'HR Compliance Initiative',
        projectCode: 'HR-1',
        owner: hrEmp._id,
        department: hrDept._id,
        startDate: new Date('2026-11-01T00:00:00.000Z'),
        endDate: new Date('2027-01-30T00:00:00.000Z'),
        status: PROJECT_STATUS.ACTIVE,
        priority: 'medium',
        progress: 0,
      },
      {
        name: 'Delivered Infrastructure',
        projectCode: 'ENG-0',
        owner: mgrEmp._id,
        department: engDept._id,
        startDate: new Date('2026-08-01T00:00:00.000Z'),
        endDate: new Date('2026-11-30T00:00:00.000Z'),
        status: PROJECT_STATUS.COMPLETED,
        priority: 'low',
        progress: 100,
      },
    ]);

    await ProjectMember.create([
      { project: engProj._id, employee: mgrEmp._id, role: 'lead', isActive: true },
      { project: engProj._id, employee: directEmp._id, role: 'member', isActive: true },
      { project: hrProj._id, employee: hrEmp._id, role: 'lead', isActive: true },
      { project: doneProj._id, employee: mgrEmp._id, role: 'lead', isActive: true },
    ]);

    await Task.create([
      {
        title: 'Overdue Auth Endpoint',
        project: engProj._id,
        assignee: directEmp._id,
        reporter: mgrEmp._id,
        priority: 'urgent',
        status: TASK_STATUS.IN_PROGRESS,
        dueDate: new Date('2026-12-10T00:00:00.000Z'),
      },
      {
        title: 'Completed Migration',
        project: engProj._id,
        assignee: directEmp._id,
        reporter: mgrEmp._id,
        priority: 'low',
        status: TASK_STATUS.DONE,
        dueDate: new Date('2026-12-08T00:00:00.000Z'),
        completedAt: new Date('2026-12-07T00:00:00.000Z'),
      },
      {
        title: 'HR Policy Audit',
        project: hrProj._id,
        assignee: hrEmp._id,
        reporter: hrEmp._id,
        priority: 'high',
        status: TASK_STATUS.TODO,
        dueDate: new Date('2027-01-20T00:00:00.000Z'),
      },
    ]);

    await ActivityLog.create([
      {
        actor: mgrEmp._id,
        project: engProj._id,
        action: 'PROJECT_CREATED',
        description: 'Created Team Overdue Sprint',
      },
      {
        actor: hrEmp._id,
        project: hrProj._id,
        action: 'PROJECT_CREATED',
        description: 'Created HR Compliance Initiative',
      },
    ]);

    ctx = { engDept, hrDept, adminEmp, hrEmp, mgrEmp, directEmp, otherEmp };
  };

  it('handles completely empty datasets safely without divide-by-zero errors', async () => {
    const passwordHash = await hashPassword(TEST_PASS);
    await User.create({
      name: 'Solo Admin',
      email: 'admin@workboard.io',
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
    });

    const admin = await loginAs('admin@workboard.io');
    const dashRes = await admin.get('/api/dashboard/overview');
    expect(dashRes.statusCode).toBe(200);
    expect(dashRes.body.data).toMatchObject({
      scope: 'organization',
      employees: { total: 0, active: 0, inactive: 0 },
      attendance: {
        presentToday: 0,
        lateToday: 0,
        checkedOutToday: 0,
        notCheckedInToday: 0,
        attendancePercentage: 0,
      },
      leaves: { pendingRequests: 0, onLeaveToday: 0 },
      projects: { total: 0, active: 0, completed: 0, overdue: 0, averageProgress: 0 },
      tasks: { total: 0, completed: 0, overdue: 0 },
    });
  });

  it('computes accurate organization metrics for Admin and HR across all modules', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-17T06:30:00.000Z'),
      doNotFake: DO_NOT_FAKE_TIMERS,
    });

    await seedRealisticDataset();
    const admin = await loginAs('admin@workboard.io');
    const hr = await loginAs('hr@workboard.io');

    const res = await admin.get(
      '/api/dashboard/overview?startDate=2026-12-15&endDate=2026-12-21'
    );
    expect(res.statusCode).toBe(200);

    const data = res.body.data;
    expect(data.scope).toBe('organization');
    expect(data.employees).toMatchObject({
      total: 5,
      active: 4,
      inactive: 1,
    });
    expect(data.employees.byDepartment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'ENG', count: 3, activeCount: 3 }),
        expect.objectContaining({ code: 'HR', count: 2, activeCount: 1 }),
      ])
    );

    // 4 active employees; 1 present (checked out) + 1 late today = 2 checked in = 50%
    expect(data.attendance).toMatchObject({
      workDate: '2026-12-17',
      timezone: 'Asia/Kolkata',
      activeEmployees: 4,
      presentToday: 1,
      lateToday: 1,
      checkedOutToday: 1,
      notCheckedInToday: 2,
      attendancePercentage: 50,
    });
    expect(data.attendance.trends).toHaveLength(7);

    // 2 pending leaves org-wide (directEmp + hrEmp), 1 approved in range
    expect(data.leaves).toMatchObject({
      pendingRequests: 2,
      onLeaveToday: 0,
      byStatus: { pending: 2, approved: 1, rejected: 0, cancelled: 0 },
    });

    // 3 projects total: 2 active, 1 completed, 1 overdue (engProj)
    expect(data.projects).toMatchObject({
      total: 3,
      active: 2,
      completed: 1,
      overdue: 1,
      averageProgress: 50,
    });

    // 3 tasks total: 1 done, 1 overdue (engProj task due 12-10)
    expect(data.tasks).toMatchObject({
      total: 3,
      completed: 1,
      overdue: 1,
    });

    // HR gets identical organization-wide reports access
    const hrReport = await hr.get('/api/analytics/reports');
    expect(hrReport.statusCode).toBe(200);
    expect(hrReport.body.data.scope).toBe('organization');
    expect(hrReport.body.data.employees.total).toBe(5);
  });

  it('strictly scopes Manager dashboard and reports to direct reports and accessible projects', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-17T06:30:00.000Z'),
      doNotFake: DO_NOT_FAKE_TIMERS,
    });

    await seedRealisticDataset();
    const mgr = await loginAs('manager@workboard.io');

    const res = await mgr.get(
      '/api/dashboard/overview?startDate=2026-12-15&endDate=2026-12-21'
    );
    expect(res.statusCode).toBe(200);

    const data = res.body.data;
    expect(data.scope).toBe('team');
    // Only directEmp (WB-504) reports to mgrEmp; excludes hrEmp, otherEmp, adminEmp
    expect(data.employees).toMatchObject({ total: 1, active: 1, inactive: 0 });
    expect(data.attendance).toMatchObject({
      activeEmployees: 1,
      presentToday: 1,
      lateToday: 0,
      notCheckedInToday: 0,
      attendancePercentage: 100,
    });
    // Excludes hrEmp's pending leave; sees ONLY direct report's 1 pending leave
    expect(data.leaves.pendingRequests).toBe(1);
    // Excludes hrProj; sees ONLY engProj & doneProj
    expect(data.projects).toMatchObject({
      total: 2,
      active: 1,
      completed: 1,
      overdue: 1,
    });
    // Excludes HR Policy Audit task
    expect(data.tasks).toMatchObject({
      total: 2,
      completed: 1,
      overdue: 1,
    });
    // Activity feed only includes mgr's projects (1 event, not HR event)
    expect(data.recentActivity).toHaveLength(1);
    expect(data.recentActivity[0].project.projectCode).toBe('ENG-1');

    const mgrReports = await mgr.get('/api/analytics/projects');
    expect(mgrReports.statusCode).toBe(200);
    expect(mgrReports.body.data.scope).toBe('team');
    expect(mgrReports.body.data.projects.total).toBe(2);
  });

  it('scopes Employee dashboard strictly to personal data and blocks Employee from /api/analytics/* reports', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-17T06:30:00.000Z'),
      doNotFake: DO_NOT_FAKE_TIMERS,
    });

    await seedRealisticDataset();
    const emp = await loginAs('employee@workboard.io');

    const res = await emp.get('/api/dashboard/overview');
    expect(res.statusCode).toBe(200);
    const data = res.body.data;
    expect(data.scope).toBe('personal');
    expect(data.attendance.today).toMatchObject({
      hasCheckedIn: true,
      hasCheckedOut: true,
      status: 'present',
      workDurationMinutes: 510,
    });
    expect(data.attendance.summary.totalDays).toBe(2);
    expect(data.leaves.balances).toHaveLength(5);
    expect(data.tasks).toMatchObject({
      total: 2,
      completed: 1,
      activeCount: 1,
      overdue: 1,
      workloadLimit: 5,
    });
    expect(data.projects.total).toBe(1);
    expect(data.projects.items[0].projectCode).toBe('ENG-1');

    // Employee denied on ALL analytics report endpoints
    for (const ep of [
      '/api/analytics/reports',
      '/api/analytics/workforce',
      '/api/analytics/attendance',
      '/api/analytics/leaves',
      '/api/analytics/projects',
      '/api/analytics/workload',
    ]) {
      const denied = await emp.get(ep);
      expect(denied.statusCode).toBe(403);
    }
  });

  it('respects Asia/Kolkata workday boundary across UTC midnight and rejects invalid date ranges / unauthenticated calls', async () => {
    // 2026-12-17T18:45:00.000Z == 2026-12-18 00:15 IST
    jest.useFakeTimers({
      now: new Date('2026-12-17T18:45:00.000Z'),
      doNotFake: DO_NOT_FAKE_TIMERS,
    });

    await seedRealisticDataset();
    await Attendance.create({
      employee: ctx.directEmp._id,
      workDate: '2026-12-18',
      checkInAt: new Date('2026-12-17T18:45:00.000Z'),
      status: ATTENDANCE_STATUS.PRESENT,
    });

    const unauth = await request(app).get('/api/dashboard/overview');
    expect(unauth.statusCode).toBe(401);

    const admin = await loginAs('admin@workboard.io');
    const tzRes = await admin.get('/api/dashboard/overview');
    expect(tzRes.statusCode).toBe(200);
    expect(tzRes.body.data.attendance.workDate).toBe('2026-12-18');
    expect(tzRes.body.data.attendance.presentToday).toBe(1);

    // Date filtering & validation guards
    const badFormat = await admin.get('/api/analytics/reports?startDate=invalid');
    expect(badFormat.statusCode).toBe(400);

    const invertedRange = await admin.get(
      '/api/analytics/reports?startDate=2026-12-20&endDate=2026-12-10'
    );
    expect(invertedRange.statusCode).toBe(400);
    expect(invertedRange.body.errorCode).toBe('INVALID_DATE_RANGE');

    const tooWide = await admin.get(
      '/api/analytics/reports?startDate=2025-01-01&endDate=2026-12-31'
    );
    expect(tooWide.statusCode).toBe(400);
    expect(tooWide.body.errorCode).toBe('INVALID_DATE_RANGE');

    const exactWindow = await admin.get(
      '/api/analytics/attendance?startDate=2026-12-16&endDate=2026-12-18'
    );
    expect(exactWindow.statusCode).toBe(200);
    expect(exactWindow.body.data.attendance.trends).toHaveLength(3);
  });
});
