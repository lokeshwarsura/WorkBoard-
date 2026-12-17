process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const { hashPassword } = require('../services/auth.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  ATTENDANCE_STATUS,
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

describe('Phase 5 — Attendance Management Integration Tests', () => {
  let ctx = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    jest.useRealTimers();
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const [engDept, hrDept] = await Department.create([
      {
        name: 'Engineering',
        code: 'ENG',
        description: 'Core engineering team',
        isActive: true,
      },
      {
        name: 'Human Resources',
        code: 'HR',
        description: 'People operations',
        isActive: true,
      },
    ]);

    const adminUserId = new mongoose.Types.ObjectId();
    const hrUserId = new mongoose.Types.ObjectId();
    const mgrUserId = new mongoose.Types.ObjectId();
    const directUserId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const inactiveUserId = new mongoose.Types.ObjectId();

    const adminEmpId = new mongoose.Types.ObjectId();
    const hrEmpId = new mongoose.Types.ObjectId();
    const mgrEmpId = new mongoose.Types.ObjectId();
    const directEmpId = new mongoose.Types.ObjectId();
    const otherEmpId = new mongoose.Types.ObjectId();
    const inactiveEmpId = new mongoose.Types.ObjectId();

    await User.create([
      {
        _id: adminUserId,
        name: 'Admin User',
        email: 'admin@workboard.io',
        passwordHash,
        role: ROLES.ADMIN,
        employee: adminEmpId,
        isActive: true,
      },
      {
        _id: hrUserId,
        name: 'HR User',
        email: 'hr@workboard.io',
        passwordHash,
        role: ROLES.HR,
        employee: hrEmpId,
        isActive: true,
      },
      {
        _id: mgrUserId,
        name: 'Manager User',
        email: 'manager@workboard.io',
        passwordHash,
        role: ROLES.MANAGER,
        employee: mgrEmpId,
        isActive: true,
      },
      {
        _id: directUserId,
        name: 'Direct Employee',
        email: 'employee@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: directEmpId,
        isActive: true,
      },
      {
        _id: otherUserId,
        name: 'HR Specialist',
        email: 'other@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: otherEmpId,
        isActive: true,
      },
      {
        _id: inactiveUserId,
        name: 'Inactive Employee',
        email: 'inactive@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: inactiveEmpId,
        isActive: true,
      },
    ]);

    const [adminEmp, hrEmp, mgrEmp, directEmp, otherEmp, inactiveEmp] =
      await Employee.create([
        {
          _id: adminEmpId,
          employeeId: 'WB-100',
          user: adminUserId,
          firstName: 'Admin',
          lastName: 'User',
          email: 'admin@workboard.io',
          department: engDept._id,
          designation: 'System Admin',
          employmentType: 'full_time',
          joiningDate: new Date('2024-01-01T00:00:00.000Z'),
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: hrEmpId,
          employeeId: 'WB-101',
          user: hrUserId,
          firstName: 'HR',
          lastName: 'User',
          email: 'hr@workboard.io',
          department: hrDept._id,
          designation: 'HR Lead',
          employmentType: 'full_time',
          joiningDate: new Date('2024-02-01T00:00:00.000Z'),
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: mgrEmpId,
          employeeId: 'WB-102',
          user: mgrUserId,
          firstName: 'Manager',
          lastName: 'User',
          email: 'manager@workboard.io',
          department: engDept._id,
          designation: 'Engineering Manager',
          employmentType: 'full_time',
          joiningDate: new Date('2024-03-01T00:00:00.000Z'),
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: directEmpId,
          employeeId: 'WB-103',
          user: directUserId,
          firstName: 'Direct',
          lastName: 'Employee',
          email: 'employee@workboard.io',
          department: engDept._id,
          designation: 'Software Engineer',
          employmentType: 'full_time',
          joiningDate: new Date('2025-01-10T00:00:00.000Z'),
          reportingManager: mgrEmpId,
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: otherEmpId,
          employeeId: 'WB-104',
          user: otherUserId,
          firstName: 'HR',
          lastName: 'Specialist',
          email: 'other@workboard.io',
          department: hrDept._id,
          designation: 'Recruiter',
          employmentType: 'full_time',
          joiningDate: new Date('2025-02-01T00:00:00.000Z'),
          reportingManager: hrEmpId,
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: inactiveEmpId,
          employeeId: 'WB-105',
          user: inactiveUserId,
          firstName: 'Inactive',
          lastName: 'Employee',
          email: 'inactive@workboard.io',
          department: engDept._id,
          designation: 'Contractor',
          employmentType: 'contract',
          joiningDate: new Date('2024-06-01T00:00:00.000Z'),
          employmentStatus: EMPLOYMENT_STATUS.INACTIVE,
        },
      ]);

    ctx = {
      departments: { engDept, hrDept },
      employees: { adminEmp, hrEmp, mgrEmp, directEmp, otherEmp, inactiveEmp },
    };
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
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password: TEST_PASS });
    return {
      agent,
      csrfToken: res.body?.data?.csrfToken,
    };
  };

  describe('Check-in, Check-out & Timezone Rules', () => {
    it('supports check-in, today summary, duration calculation on check-out, and ignores spoofed payload fields', async () => {
      // 09:15 AM IST == 03:45 AM UTC
      jest.useFakeTimers({
        now: new Date('2026-11-12T03:45:00.000Z'),
        doNotFake: DO_NOT_FAKE_TIMERS,
      });

      const empSession = await loginAs('employee@workboard.io');

      const beforeRes = await empSession.agent.get('/api/attendance/me/today');
      expect(beforeRes.statusCode).toBe(200);
      expect(beforeRes.body.data.workDate).toBe('2026-11-12');
      expect(beforeRes.body.data.timezone).toBe('Asia/Kolkata');
      expect(beforeRes.body.data.attendance).toBeNull();

      // Attempt to spoof employee, status, and workDate in body
      const checkInRes = await empSession.agent
        .post('/api/attendance/check-in')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({
          notes: 'Starting backend sprint',
          employee: ctx.employees.otherEmp._id.toString(),
          status: ATTENDANCE_STATUS.LATE,
          workDate: '2020-01-01',
        });

      expect(checkInRes.statusCode).toBe(201);
      expect(checkInRes.body.data.attendance).toMatchObject({
        workDate: '2026-11-12',
        status: ATTENDANCE_STATUS.PRESENT,
        notes: 'Starting backend sprint',
        workDurationMinutes: 0,
      });
      expect(checkInRes.body.data.attendance.employee.id).toBe(
        ctx.employees.directEmp._id.toString()
      );
      expect(checkInRes.body.data.attendance.checkOutAt).toBeNull();

      // Duplicate check-in on the same workday must be rejected
      const dupCheckIn = await empSession.agent
        .post('/api/attendance/check-in')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({ notes: 'Second try' });
      expect(dupCheckIn.statusCode).toBe(409);
      expect(dupCheckIn.body.errorCode).toBe('ALREADY_CHECKED_IN');

      // Advance clock 2 hours 30 minutes (150 minutes) to 11:45 AM IST == 06:15 AM UTC
      jest.setSystemTime(new Date('2026-11-12T06:15:00.000Z'));

      const checkOutRes = await empSession.agent
        .post('/api/attendance/check-out')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({ notes: 'Completed API task' });

      expect(checkOutRes.statusCode).toBe(200);
      expect(checkOutRes.body.data.attendance.workDurationMinutes).toBe(150);
      expect(checkOutRes.body.data.attendance.checkOutAt).toBeTruthy();
      expect(checkOutRes.body.data.attendance.notes).toContain('Completed API task');

      // Duplicate check-out must be rejected
      const dupCheckOut = await empSession.agent
        .post('/api/attendance/check-out')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({});
      expect(dupCheckOut.statusCode).toBe(409);
      expect(dupCheckOut.body.errorCode).toBe('ALREADY_CHECKED_OUT');
    });

    it('rejects check-out when the employee has not checked in today', async () => {
      const empSession = await loginAs('employee@workboard.io');
      const res = await empSession.agent
        .post('/api/attendance/check-out')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({});

      expect(res.statusCode).toBe(400);
      expect(res.body.errorCode).toBe('NOT_CHECKED_IN');
    });

    it('marks check-in at exactly 09:30 IST as present and 09:31 IST as late', async () => {
      // 09:30 IST == 04:00:00Z
      jest.useFakeTimers({
        now: new Date('2026-11-10T04:00:00.000Z'),
        doNotFake: DO_NOT_FAKE_TIMERS,
      });

      const directSession = await loginAs('employee@workboard.io');
      const onTimeRes = await directSession.agent
        .post('/api/attendance/check-in')
        .set('X-CSRF-Token', directSession.csrfToken)
        .send({});

      expect(onTimeRes.statusCode).toBe(201);
      expect(onTimeRes.body.data.attendance.status).toBe(ATTENDANCE_STATUS.PRESENT);

      // 09:31 IST == 04:01:00Z
      jest.setSystemTime(new Date('2026-11-10T04:01:00.000Z'));
      const otherSession = await loginAs('other@workboard.io');
      const lateRes = await otherSession.agent
        .post('/api/attendance/check-in')
        .set('X-CSRF-Token', otherSession.csrfToken)
        .send({});

      expect(lateRes.statusCode).toBe(201);
      expect(lateRes.body.data.attendance.status).toBe(ATTENDANCE_STATUS.LATE);
    });

    it('derives workDate using Asia/Kolkata across UTC midnight rollover', async () => {
      // 2026-11-15T18:45:00Z == 2026-11-16 00:15 IST
      jest.useFakeTimers({
        now: new Date('2026-11-15T18:45:00.000Z'),
        doNotFake: DO_NOT_FAKE_TIMERS,
      });

      const empSession = await loginAs('employee@workboard.io');
      const res = await empSession.agent
        .post('/api/attendance/check-in')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({});

      expect(res.statusCode).toBe(201);
      expect(res.body.data.attendance.workDate).toBe('2026-11-16');
      expect(res.body.data.attendance.status).toBe(ATTENDANCE_STATUS.PRESENT);
    });

    it('enforces unique { employee, workDate } index at the database level', async () => {
      await Attendance.create({
        employee: ctx.employees.directEmp._id,
        workDate: '2026-11-18',
        checkInAt: new Date('2026-11-18T03:30:00.000Z'),
        status: ATTENDANCE_STATUS.PRESENT,
      });

      await expect(
        Attendance.create({
          employee: ctx.employees.directEmp._id,
          workDate: '2026-11-18',
          checkInAt: new Date('2026-11-18T04:15:00.000Z'),
          status: ATTENDANCE_STATUS.LATE,
        })
      ).rejects.toMatchObject({ code: 11000 });
    });

    it('rejects attendance check-in from inactive employees', async () => {
      const inactiveSession = await loginAs('inactive@workboard.io');
      const res = await inactiveSession.agent
        .post('/api/attendance/check-in')
        .set('X-CSRF-Token', inactiveSession.csrfToken)
        .send({});

      expect(res.statusCode).toBe(403);
      expect(res.body.errorCode).toBe('EMPLOYEE_NOT_ACTIVE');
    });
  });

  describe('History Filtering, Pagination & Role-Based Authorization', () => {
    let directRecord;
    let otherRecord;

    beforeEach(async () => {
      [directRecord, otherRecord] = await Attendance.create([
        {
          employee: ctx.employees.directEmp._id,
          workDate: '2026-11-01',
          checkInAt: new Date('2026-11-01T03:50:00.000Z'),
          checkOutAt: new Date('2026-11-01T12:20:00.000Z'),
          workDurationMinutes: 510,
          status: ATTENDANCE_STATUS.PRESENT,
        },
        {
          employee: ctx.employees.otherEmp._id,
          workDate: '2026-11-02',
          checkInAt: new Date('2026-11-02T04:30:00.000Z'),
          checkOutAt: new Date('2026-11-02T12:30:00.000Z'),
          workDurationMinutes: 480,
          status: ATTENDANCE_STATUS.LATE,
        },
        {
          employee: ctx.employees.directEmp._id,
          workDate: '2026-11-03',
          checkInAt: new Date('2026-11-03T04:05:00.000Z'),
          status: ATTENDANCE_STATUS.LATE,
        },
      ]);
    });

    it('rejects unauthenticated access and invalid IDs', async () => {
      const unauth = await request(app).get('/api/attendance/me');
      expect(unauth.statusCode).toBe(401);

      const empSession = await loginAs('employee@workboard.io');
      const invalidId = await empSession.agent.get('/api/attendance/not-an-id');
      expect(invalidId.statusCode).toBe(400);
      expect(invalidId.body.errorCode).toBe('VALIDATION_ERROR');

      const missingId = new mongoose.Types.ObjectId().toString();
      const notFoundRes = await empSession.agent.get(`/api/attendance/${missingId}`);
      expect(notFoundRes.statusCode).toBe(404);
      expect(notFoundRes.body.errorCode).toBe('ATTENDANCE_NOT_FOUND');

      const badQueryRes = await empSession.agent.get(
        '/api/attendance/me?startDate=not-a-date'
      );
      expect(badQueryRes.statusCode).toBe(400);
      expect(badQueryRes.body.errorCode).toBe('VALIDATION_ERROR');
    });

    it('allows Employee to read own history and denies organization listing or peer records', async () => {
      const empSession = await loginAs('employee@workboard.io');

      const myRes = await empSession.agent.get('/api/attendance/me');
      expect(myRes.statusCode).toBe(200);
      expect(myRes.body.data).toHaveLength(2);

      const orgListRes = await empSession.agent.get('/api/attendance');
      expect(orgListRes.statusCode).toBe(403);

      const ownDetail = await empSession.agent.get(
        `/api/attendance/${directRecord._id.toString()}`
      );
      expect(ownDetail.statusCode).toBe(200);

      const peerDetail = await empSession.agent.get(
        `/api/attendance/${otherRecord._id.toString()}`
      );
      expect(peerDetail.statusCode).toBe(403);
    });

    it('restricts Manager attendance access strictly to direct reports', async () => {
      const mgrSession = await loginAs('manager@workboard.io');

      const teamRes = await mgrSession.agent.get('/api/attendance');
      expect(teamRes.statusCode).toBe(200);
      expect(teamRes.body.data).toHaveLength(2);
      expect(
        teamRes.body.data.every(
          (r) => r.employee.id === ctx.employees.directEmp._id.toString()
        )
      ).toBe(true);

      const directDetail = await mgrSession.agent.get(
        `/api/attendance/${directRecord._id.toString()}`
      );
      expect(directDetail.statusCode).toBe(200);

      const nonReportDetail = await mgrSession.agent.get(
        `/api/attendance/${otherRecord._id.toString()}`
      );
      expect(nonReportDetail.statusCode).toBe(403);

      const nonReportFilter = await mgrSession.agent.get(
        `/api/attendance?employee=${ctx.employees.otherEmp._id.toString()}`
      );
      expect(nonReportFilter.statusCode).toBe(403);
    });

    it('allows HR and Admin to view organization records with date range, department, status filters & pagination', async () => {
      const hrSession = await loginAs('hr@workboard.io');

      const allRes = await hrSession.agent.get('/api/attendance?page=1&limit=2');
      expect(allRes.statusCode).toBe(200);
      expect(allRes.body.data).toHaveLength(2);
      expect(allRes.body.meta).toMatchObject({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const dateFilterRes = await hrSession.agent.get(
        '/api/attendance?startDate=2026-11-02&endDate=2026-11-02'
      );
      expect(dateFilterRes.statusCode).toBe(200);
      expect(dateFilterRes.body.data).toHaveLength(1);
      expect(dateFilterRes.body.data[0].employee.employeeId).toBe('WB-104');

      const adminSession = await loginAs('admin@workboard.io');
      const deptFilterRes = await adminSession.agent.get(
        `/api/attendance?department=${ctx.departments.hrDept._id.toString()}&status=late`
      );
      expect(deptFilterRes.statusCode).toBe(200);
      expect(deptFilterRes.body.data).toHaveLength(1);
      expect(deptFilterRes.body.data[0].status).toBe('late');
    });
  });
});
