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
  LEAVE_STATUS,
  DEFAULT_LEAVE_QUOTAS,
} = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

const TEST_PASS = 'WorkBoardTest@2026';

describe('Phase 5 — Leave Management Integration Tests', () => {
  let ctx = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const [engDept, hrDept] = await Department.create([
      {
        name: 'Engineering',
        code: 'ENG',
        description: 'Engineering org',
        isActive: true,
      },
      {
        name: 'Human Resources',
        code: 'HR',
        description: 'People ops',
        isActive: true,
      },
    ]);

    const adminUserId = new mongoose.Types.ObjectId();
    const hrUserId = new mongoose.Types.ObjectId();
    const mgrUserId = new mongoose.Types.ObjectId();
    const directUserId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();

    const adminEmpId = new mongoose.Types.ObjectId();
    const hrEmpId = new mongoose.Types.ObjectId();
    const mgrEmpId = new mongoose.Types.ObjectId();
    const directEmpId = new mongoose.Types.ObjectId();
    const otherEmpId = new mongoose.Types.ObjectId();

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
        name: 'Other Employee',
        email: 'other@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: otherEmpId,
        isActive: true,
      },
    ]);

    const [adminEmp, hrEmp, mgrEmp, directEmp, otherEmp] = await Employee.create(
      [
        {
          _id: adminEmpId,
          employeeId: 'WB-200',
          user: adminUserId,
          firstName: 'Admin',
          lastName: 'User',
          email: 'admin@workboard.io',
          department: engDept._id,
          designation: 'Admin Lead',
          employmentType: 'full_time',
          joiningDate: new Date('2024-01-01T00:00:00.000Z'),
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: hrEmpId,
          employeeId: 'WB-201',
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
          employeeId: 'WB-202',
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
          employeeId: 'WB-203',
          user: directUserId,
          firstName: 'Direct',
          lastName: 'Employee',
          email: 'employee@workboard.io',
          department: engDept._id,
          designation: 'Backend Engineer',
          employmentType: 'full_time',
          joiningDate: new Date('2025-01-15T00:00:00.000Z'),
          reportingManager: mgrEmpId,
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
        {
          _id: otherEmpId,
          employeeId: 'WB-204',
          user: otherUserId,
          firstName: 'Other',
          lastName: 'Employee',
          email: 'other@workboard.io',
          department: hrDept._id,
          designation: 'HR Coordinator',
          employmentType: 'full_time',
          joiningDate: new Date('2025-02-10T00:00:00.000Z'),
          reportingManager: hrEmpId,
          employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        },
      ]
    );

    ctx = {
      departments: { engDept, hrDept },
      employees: { adminEmp, hrEmp, mgrEmp, directEmp, otherEmp },
    };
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
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password: TEST_PASS });
    return {
      agent,
      csrfToken: res.body?.data?.csrfToken,
    };
  };

  describe('Leave Application, Overlap Prevention & Balances', () => {
    it('applies for leave, computes inclusive totalDays, updates balances, and blocks overlapping dates', async () => {
      const empSession = await loginAs('employee@workboard.io');

      const applyRes = await empSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({
          leaveType: 'annual',
          startDate: '2026-06-10',
          endDate: '2026-06-12',
          reason: 'Family travel to hometown',
        });

      expect(applyRes.statusCode).toBe(201);
      expect(applyRes.body.data.leaveRequest).toMatchObject({
        leaveType: 'annual',
        totalDays: 3,
        status: LEAVE_STATUS.PENDING,
        reason: 'Family travel to hometown',
      });

      const annualBalance = applyRes.body.data.balances.find(
        (b) => b.leaveType === 'annual'
      );
      expect(annualBalance).toMatchObject({
        allocated: DEFAULT_LEAVE_QUOTAS.annual,
        used: 0,
        pending: 3,
        remaining: DEFAULT_LEAVE_QUOTAS.annual,
        availableAfterPending: DEFAULT_LEAVE_QUOTAS.annual - 3,
      });

      // Exact boundary overlap with pending request must fail with 409
      const overlapRes = await empSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({
          leaveType: 'casual',
          startDate: '2026-06-12',
          endDate: '2026-06-14',
          reason: 'Extended personal trip',
        });

      expect(overlapRes.statusCode).toBe(409);
      expect(overlapRes.body.errorCode).toBe('OVERLAPPING_LEAVE_REQUEST');
    });

    it('rejects invalid date ranges, quota exhaustion for capped types, while allowing unpaid leave beyond quotas', async () => {
      const empSession = await loginAs('employee@workboard.io');

      const badRangeRes = await empSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({
          leaveType: 'casual',
          startDate: '2026-07-10',
          endDate: '2026-07-08',
          reason: 'Invalid range check',
        });
      expect(badRangeRes.statusCode).toBe(400);
      expect(badRangeRes.body.errorCode).toBe('INVALID_DATE_RANGE');

      // Casual quota is 8 days; requesting 9 days should be rejected
      const overQuotaRes = await empSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({
          leaveType: 'casual',
          startDate: '2026-08-01',
          endDate: '2026-08-09',
          reason: 'Long casual absence',
        });
      expect(overQuotaRes.statusCode).toBe(400);
      expect(overQuotaRes.body.errorCode).toBe('INSUFFICIENT_LEAVE_BALANCE');

      // Unpaid leave is uncapped and accepts 20 consecutive days
      const unpaidRes = await empSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', empSession.csrfToken)
        .send({
          leaveType: 'unpaid',
          startDate: '2026-09-01',
          endDate: '2026-09-20',
          reason: 'Extended unpaid sabbatical',
        });
      expect(unpaidRes.statusCode).toBe(201);
      expect(unpaidRes.body.data.leaveRequest.totalDays).toBe(20);
    });
  });

  describe('Approval, Rejection, Cancellation & Reporting-Line RBAC', () => {
    it('enforces self-approval prohibition, Manager direct-report scoping, and HR/Admin approvals', async () => {
      const directSession = await loginAs('employee@workboard.io');
      const otherSession = await loginAs('other@workboard.io');
      const mgrSession = await loginAs('manager@workboard.io');
      const hrSession = await loginAs('hr@workboard.io');
      const adminSession = await loginAs('admin@workboard.io');

      const directApply = await directSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', directSession.csrfToken)
        .send({
          leaveType: 'sick',
          startDate: '2026-05-04',
          endDate: '2026-05-05',
          reason: 'Medical checkup and recovery',
        });
      const directLeaveId = directApply.body.data.leaveRequest.id;

      const otherApply = await otherSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', otherSession.csrfToken)
        .send({
          leaveType: 'casual',
          startDate: '2026-05-06',
          endDate: '2026-05-06',
          reason: 'Personal errand',
        });
      const otherLeaveId = otherApply.body.data.leaveRequest.id;

      const hrSelfApply = await hrSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({
          leaveType: 'annual',
          startDate: '2026-05-11',
          endDate: '2026-05-12',
          reason: 'HR short vacation',
        });
      const hrLeaveId = hrSelfApply.body.data.leaveRequest.id;

      // Employee cannot approve their own leave or anyone else's
      const empApprove = await directSession.agent
        .patch(`/api/leaves/${directLeaveId}/approve`)
        .set('X-CSRF-Token', directSession.csrfToken)
        .send({});
      expect(empApprove.statusCode).toBe(403);

      // HR cannot approve their OWN leave
      const hrSelfApprove = await hrSession.agent
        .patch(`/api/leaves/${hrLeaveId}/approve`)
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({ reviewComment: 'Approving my own leave' });
      expect(hrSelfApprove.statusCode).toBe(403);
      expect(hrSelfApprove.body.errorCode).toBe('SELF_LEAVE_REVIEW_FORBIDDEN');

      // Manager cannot approve or list unrelated employee's leave
      const mgrNonReportApprove = await mgrSession.agent
        .patch(`/api/leaves/${otherLeaveId}/approve`)
        .set('X-CSRF-Token', mgrSession.csrfToken)
        .send({});
      expect(mgrNonReportApprove.statusCode).toBe(403);

      const mgrList = await mgrSession.agent.get('/api/leaves');
      expect(mgrList.statusCode).toBe(200);
      expect(mgrList.body.data).toHaveLength(1);
      expect(mgrList.body.data[0].id).toBe(directLeaveId);

      // Manager CAN approve direct report leave
      const mgrApproveDirect = await mgrSession.agent
        .patch(`/api/leaves/${directLeaveId}/approve`)
        .set('X-CSRF-Token', mgrSession.csrfToken)
        .send({ reviewComment: 'Get well soon' });
      expect(mgrApproveDirect.statusCode).toBe(200);
      expect(mgrApproveDirect.body.data.leaveRequest).toMatchObject({
        status: LEAVE_STATUS.APPROVED,
        reviewComment: 'Get well soon',
      });
      expect(mgrApproveDirect.body.data.leaveRequest.reviewedBy.employeeId).toBe(
        'WB-202'
      );

      // Cannot re-reject an already approved leave
      const doubleReview = await adminSession.agent
        .patch(`/api/leaves/${directLeaveId}/reject`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ reviewComment: 'Too late' });
      expect(doubleReview.statusCode).toBe(409);

      // Employee cannot overlap with an APPROVED leave
      const overlapApproved = await directSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', directSession.csrfToken)
        .send({
          leaveType: 'annual',
          startDate: '2026-05-05',
          endDate: '2026-05-07',
          reason: 'Should fail due to approved sick leave overlap',
        });
      expect(overlapApproved.statusCode).toBe(409);

      // Balance reflects approved sick days under used
      const balRes = await directSession.agent.get('/api/leaves/balances?year=2026');
      expect(balRes.statusCode).toBe(200);
      const sickBal = balRes.body.data.balances.find((b) => b.leaveType === 'sick');
      expect(sickBal).toMatchObject({
        used: 2,
        pending: 0,
        remaining: DEFAULT_LEAVE_QUOTAS.sick - 2,
      });

      // HR rejects otherEmp leave, then Admin approves HR leave
      const hrRejectOther = await hrSession.agent
        .patch(`/api/leaves/${otherLeaveId}/reject`)
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({ reviewComment: 'Critical sprint coverage needed' });
      expect(hrRejectOther.statusCode).toBe(200);
      expect(hrRejectOther.body.data.leaveRequest.status).toBe(
        LEAVE_STATUS.REJECTED
      );

      // After rejection, otherEmp can re-apply on the exact same date
      const reapplyRes = await otherSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', otherSession.csrfToken)
        .send({
          leaveType: 'casual',
          startDate: '2026-05-06',
          endDate: '2026-05-06',
          reason: 'Resubmitted after handoff arrangement',
        });
      expect(reapplyRes.statusCode).toBe(201);

      const adminApproveHr = await adminSession.agent
        .patch(`/api/leaves/${hrLeaveId}/approve`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ reviewComment: 'Approved by Admin' });
      expect(adminApproveHr.statusCode).toBe(200);
      expect(adminApproveHr.body.data.leaveRequest.status).toBe(
        LEAVE_STATUS.APPROVED
      );
    });

    it('allows owner to cancel only pending leave requests and blocks peer cancellations', async () => {
      const directSession = await loginAs('employee@workboard.io');
      const otherSession = await loginAs('other@workboard.io');
      const hrSession = await loginAs('hr@workboard.io');

      const applyRes = await directSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', directSession.csrfToken)
        .send({
          leaveType: 'annual',
          startDate: '2026-10-12',
          endDate: '2026-10-13',
          reason: 'Planned break',
        });
      const leaveId = applyRes.body.data.leaveRequest.id;

      // Another employee cannot cancel someone else's request
      const peerCancel = await otherSession.agent
        .patch(`/api/leaves/${leaveId}/cancel`)
        .set('X-CSRF-Token', otherSession.csrfToken);
      expect(peerCancel.statusCode).toBe(403);

      // Owner cancels pending request
      const cancelRes = await directSession.agent
        .patch(`/api/leaves/${leaveId}/cancel`)
        .set('X-CSRF-Token', directSession.csrfToken);
      expect(cancelRes.statusCode).toBe(200);
      expect(cancelRes.body.data.leaveRequest.status).toBe(
        LEAVE_STATUS.CANCELLED
      );

      // Restores balance and allows reapplying for the same dates
      const annualBal = cancelRes.body.data.balances.find(
        (b) => b.leaveType === 'annual'
      );
      expect(annualBal.pending).toBe(0);

      const secondApply = await directSession.agent
        .post('/api/leaves')
        .set('X-CSRF-Token', directSession.csrfToken)
        .send({
          leaveType: 'annual',
          startDate: '2026-10-12',
          endDate: '2026-10-13',
          reason: 'Rebooked vacation',
        });
      expect(secondApply.statusCode).toBe(201);
      const secondId = secondApply.body.data.leaveRequest.id;

      await hrSession.agent
        .patch(`/api/leaves/${secondId}/approve`)
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({});

      // Cannot cancel once approved
      const cancelApproved = await directSession.agent
        .patch(`/api/leaves/${secondId}/cancel`)
        .set('X-CSRF-Token', directSession.csrfToken);
      expect(cancelApproved.statusCode).toBe(409);
      expect(cancelApproved.body.errorCode).toBe(
        'INVALID_LEAVE_STATUS_TRANSITION'
      );
    });
  });
});
