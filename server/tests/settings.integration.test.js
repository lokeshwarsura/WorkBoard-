process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const { hashPassword } = require('../services/auth.service');
const { ROLES, EMPLOYMENT_STATUS } = require('../config/constants');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

const TEST_PASS = 'WorkBoardTest@2026';

describe('Phase 8 Checkpoint 2 — Account Settings, Profile & Password Revocation Tests', () => {
  let ctx = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const dept = await Department.create({
      name: 'Engineering',
      code: 'ENG',
      description: 'Core platform team',
      isActive: true,
    });

    const mgrUserId = new mongoose.Types.ObjectId();
    const mgrEmpId = new mongoose.Types.ObjectId();
    const empUserId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();

    await User.create([
      {
        _id: mgrUserId,
        name: 'Rohan Verma',
        email: 'manager@workboard.io',
        passwordHash,
        role: ROLES.MANAGER,
        employee: mgrEmpId,
        isActive: true,
      },
      {
        _id: empUserId,
        name: 'Ananya Patel',
        email: 'employee@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        employee: empId,
        isActive: true,
      },
      {
        name: 'Unlinked Admin',
        email: 'unlinked.admin@workboard.io',
        passwordHash,
        role: ROLES.ADMIN,
        employee: null,
        isActive: true,
      },
    ]);

    const [mgrEmp, emp] = await Employee.create([
      {
        _id: mgrEmpId,
        employeeId: 'WB-101',
        user: mgrUserId,
        firstName: 'Rohan',
        lastName: 'Verma',
        email: 'manager@workboard.io',
        department: dept._id,
        designation: 'Engineering Manager',
        employmentType: 'full_time',
        joiningDate: new Date('2024-04-01T00:00:00.000Z'),
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      },
      {
        _id: empId,
        employeeId: 'WB-102',
        user: empUserId,
        firstName: 'Ananya',
        lastName: 'Patel',
        email: 'employee@workboard.io',
        phone: '+91-9800000004',
        department: dept._id,
        designation: 'Full-Stack Developer',
        employmentType: 'full_time',
        joiningDate: new Date('2025-01-15T00:00:00.000Z'),
        reportingManager: mgrEmpId,
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        address: {
          city: 'Pune',
          country: 'India',
        },
      },
    ]);

    ctx = { dept, mgrEmp, emp, empUserId };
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

  const loginAs = async (email, password = TEST_PASS) => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    return {
      agent,
      res,
      csrfToken: res.body?.data?.csrfToken,
    };
  };

  it('rejects unauthenticated requests to settings endpoints', async () => {
    const getRes = await request(app).get('/api/auth/settings');
    expect(getRes.statusCode).toBe(401);

    const profRes = await request(app)
      .patch('/api/auth/profile')
      .send({ phone: '+91-9999999999' });
    expect(profRes.statusCode).toBe(401);

    const pwRes = await request(app)
      .patch('/api/auth/change-password')
      .send({
        currentPassword: TEST_PASS,
        newPassword: 'NewPassword@123',
        confirmPassword: 'NewPassword@123',
      });
    expect(pwRes.statusCode).toBe(401);
  });

  it('reads account settings without exposing passwordHash or tokenVersion', async () => {
    const { agent } = await loginAs('employee@workboard.io');

    const res = await agent.get('/api/auth/settings');
    expect(res.statusCode).toBe(200);
    expect(res.body.data.user).toMatchObject({
      email: 'employee@workboard.io',
      role: ROLES.EMPLOYEE,
      isActive: true,
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.tokenVersion).toBeUndefined();
    expect(res.body.data.employee).toMatchObject({
      employeeId: 'WB-102',
      designation: 'Full-Stack Developer',
    });
    expect(res.body.data.employee.department.code).toBe('ENG');
    expect(res.body.data.employee.reportingManager.fullName).toBe('Rohan Verma');
  });

  it('updates permitted personal fields atomically across Employee and User while enforcing CSRF', async () => {
    const { agent, csrfToken } = await loginAs('employee@workboard.io');

    // Missing CSRF header must be rejected
    const missingCsrf = await agent
      .patch('/api/auth/profile')
      .send({ phone: '+91-9111122222' });
    expect(missingCsrf.statusCode).toBe(403);
    expect(missingCsrf.body.errorCode).toBe('CSRF_VALIDATION_FAILED');

    const res = await agent
      .patch('/api/auth/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({
        firstName: 'Ananya',
        lastName: 'Rao',
        phone: '+91-9111122222',
        profileImage: 'https://cdn.example.com/ananya.png',
        address: {
          street: '100 Tech Park Rd',
          city: 'Hyderabad',
          state: 'Telangana',
          country: 'India',
          postalCode: '500081',
        },
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.user.name).toBe('Ananya Rao');
    expect(res.body.data.employee.fullName).toBe('Ananya Rao');
    expect(res.body.data.employee.phone).toBe('+91-9111122222');
    expect(res.body.data.employee.address.city).toBe('Hyderabad');

    const dbUser = await User.findById(ctx.empUserId);
    const dbEmp = await Employee.findById(ctx.emp._id);
    expect(dbUser.name).toBe('Ananya Rao');
    expect(dbEmp.lastName).toBe('Rao');
    expect(dbEmp.phone).toBe('+91-9111122222');
    expect(dbEmp.address.postalCode).toBe('500081');
  });

  it('allows unlinked users to update display name safely', async () => {
    const { agent, csrfToken } = await loginAs('unlinked.admin@workboard.io');

    const res = await agent
      .patch('/api/auth/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Platform Root Admin' });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.user.name).toBe('Platform Root Admin');
    expect(res.body.data.employee).toBeNull();
  });

  it('blocks employees and users from modifying privileged fields or submitting unsafe values', async () => {
    const { agent, csrfToken } = await loginAs('employee@workboard.io');

    for (const payload of [
      { role: ROLES.ADMIN },
      { isActive: false },
      { email: 'admin@workboard.io' },
      { designation: 'VP Engineering' },
      { department: ctx.dept._id.toString() },
      { employmentStatus: EMPLOYMENT_STATUS.TERMINATED },
      { workloadLimit: 25 },
      { employeeId: 'WB-999' },
      { passwordHash: 'tamper' },
    ]) {
      const blocked = await agent
        .patch('/api/auth/profile')
        .set('X-CSRF-Token', csrfToken)
        .send(payload);
      expect(blocked.statusCode).toBe(403);
      expect(blocked.body.errorCode).toBe('PRIVILEGE_ESCALATION');
    }

    // Verify User role & status remain completely unchanged
    const dbUser = await User.findById(ctx.empUserId);
    expect(dbUser.role).toBe(ROLES.EMPLOYEE);
    expect(dbUser.isActive).toBe(true);

    // Reject unsafe javascript: image URI
    const badUri = await agent
      .patch('/api/auth/profile')
      .set('X-CSRF-Token', csrfToken)
      .send({ profileImage: 'javascript:alert(1)' });
    expect(badUri.statusCode).toBe(400);
  });

  it('validates password changes, hashes cleanly, rotates active cookies, and revokes prior sessions via tokenVersion', async () => {
    const sessionOne = await loginAs('employee@workboard.io');
    const sessionTwo = await loginAs('employee@workboard.io');

    // Wrong current password rejected
    const wrongCurrent = await sessionOne.agent
      .patch('/api/auth/change-password')
      .set('X-CSRF-Token', sessionOne.csrfToken)
      .send({
        currentPassword: 'WrongPassword@1',
        newPassword: 'UpdatedPass@2026!',
        confirmPassword: 'UpdatedPass@2026!',
      });
    expect(wrongCurrent.statusCode).toBe(400);
    expect(wrongCurrent.body.errorCode).toBe('INVALID_CURRENT_PASSWORD');

    // Mismatched confirmation rejected
    const mismatch = await sessionOne.agent
      .patch('/api/auth/change-password')
      .set('X-CSRF-Token', sessionOne.csrfToken)
      .send({
        currentPassword: TEST_PASS,
        newPassword: 'UpdatedPass@2026!',
        confirmPassword: 'DifferentPass@2026!',
      });
    expect(mismatch.statusCode).toBe(400);

    // Same password rejected
    const samePw = await sessionOne.agent
      .patch('/api/auth/change-password')
      .set('X-CSRF-Token', sessionOne.csrfToken)
      .send({
        currentPassword: TEST_PASS,
        newPassword: TEST_PASS,
        confirmPassword: TEST_PASS,
      });
    expect(samePw.statusCode).toBe(400);
    expect(samePw.body.errorCode).toBe('SAME_PASSWORD');

    // Valid password change
    const okRes = await sessionOne.agent
      .patch('/api/auth/change-password')
      .set('X-CSRF-Token', sessionOne.csrfToken)
      .send({
        currentPassword: TEST_PASS,
        newPassword: 'UpdatedPass@2026!',
        confirmPassword: 'UpdatedPass@2026!',
      });

    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.data.sessionsRevoked).toBe(true);
    expect(okRes.body.data.user.passwordHash).toBeUndefined();
    expect(okRes.body.data.user.tokenVersion).toBeUndefined();
    expect(okRes.body.data.passwordChangedAt).toBeTruthy();

    // Verify bcrypt hash & tokenVersion increment in DB
    const refreshedUser = await User.findById(ctx.empUserId).select(
      '+passwordHash +tokenVersion'
    );
    expect(refreshedUser.tokenVersion).toBe(1);
    expect(refreshedUser.passwordHash).not.toBe('UpdatedPass@2026!');
    expect(refreshedUser.passwordHash.startsWith('$2')).toBe(true);

    // Prior session two must immediately fail with SESSION_REVOKED
    const staleSessionCheck = await sessionTwo.agent.get('/api/auth/me');
    expect(staleSessionCheck.statusCode).toBe(401);
    expect(staleSessionCheck.body.errorCode).toBe('SESSION_REVOKED');

    // Active rotated session one continues working with new cookie & CSRF token
    const rotatedSessionCheck = await sessionOne.agent.get('/api/auth/me');
    expect(rotatedSessionCheck.statusCode).toBe(200);

    // Old password cannot sign in; new password signs in cleanly
    const oldLogin = await loginAs('employee@workboard.io', TEST_PASS);
    expect(oldLogin.res.statusCode).toBe(401);

    const newLogin = await loginAs('employee@workboard.io', 'UpdatedPass@2026!');
    expect(newLogin.res.statusCode).toBe(200);
  });
});
