process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../app');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const authService = require('../services/auth.service');
const { hashPassword } = authService;
const { signAccessToken } = require('../utils/jwt.utils');
const { ROLES } = require('../config/constants');
const env = require('../config/env');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(25000);

const TEST_PASS = 'TestPass@2026!';

describe('Checkpoint 4 — Auth & RBAC Integration Tests (Isolated Test DB)', () => {
  let seeded = {};

  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
    const passwordHash = await hashPassword(TEST_PASS);

    const [admin, hr, manager, employee, inactive] = await User.create([
      {
        name: 'Test Admin',
        email: 'admin.test@workboard.io',
        passwordHash,
        role: ROLES.ADMIN,
        isActive: true,
      },
      {
        name: 'Test HR',
        email: 'hr.test@workboard.io',
        passwordHash,
        role: ROLES.HR,
        isActive: true,
      },
      {
        name: 'Test Manager',
        email: 'manager.test@workboard.io',
        passwordHash,
        role: ROLES.MANAGER,
        isActive: true,
      },
      {
        name: 'Test Employee',
        email: 'employee.test@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        isActive: true,
      },
      {
        name: 'Inactive Employee',
        email: 'inactive.test@workboard.io',
        passwordHash,
        role: ROLES.EMPLOYEE,
        isActive: false,
      },
    ]);

    seeded = { admin, hr, manager, employee, inactive };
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

  describe('Authentication Lifecycle (Login, Me, Logout, Session Restoration)', () => {
    it('1. logs in with valid credentials, sets HttpOnly/CSRF cookies, updates lastLoginAt, and hides passwordHash', async () => {
      const { res } = await loginAs('  ADMIN.TEST@WorkBoard.io ');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        email: 'admin.test@workboard.io',
        role: ROLES.ADMIN,
        isActive: true,
      });
      expect(res.body.data.user).not.toHaveProperty('passwordHash');
      expect(res.body.data).not.toHaveProperty('accessToken');
      expect(res.body.data.csrfToken).toBeTruthy();

      const setCookies = res.headers['set-cookie'] || [];
      const accessCookie = setCookies.find((c) =>
        c.startsWith(`${env.JWT_COOKIE_NAME}=`)
      );
      const csrfCookie = setCookies.find((c) =>
        c.startsWith(`${env.CSRF_COOKIE_NAME}=`)
      );

      expect(accessCookie).toBeDefined();
      expect(accessCookie).toContain('HttpOnly');
      expect(csrfCookie).toBeDefined();

      const dbAdmin = await User.findById(seeded.admin._id);
      expect(dbAdmin.lastLoginAt).toBeInstanceOf(Date);
    });

    it('2 & 3. rejects invalid password and unknown email with identical safe 401 message', async () => {
      const wrongPassRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin.test@workboard.io', password: 'WrongPassword!' });

      const unknownEmailRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'missing@workboard.io', password: TEST_PASS });

      expect(wrongPassRes.statusCode).toBe(401);
      expect(unknownEmailRes.statusCode).toBe(401);
      expect(wrongPassRes.body.message).toBe('Invalid email or password');
      expect(unknownEmailRes.body.message).toBe('Invalid email or password');
      expect(wrongPassRes.headers['set-cookie']).toBeUndefined();
    });

    it('4. rejects missing or malformed login credentials with 400 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'bad-email', password: '' });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errorCode).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.errors)).toBe(true);
    });

    it('5 & 6. rejects invalid and expired JWT tokens with 401', async () => {
      const invalidRes = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `${env.JWT_COOKIE_NAME}=invalid.jwt.token`);

      expect(invalidRes.statusCode).toBe(401);
      expect(invalidRes.body.errorCode).toBe('INVALID_TOKEN');

      const expiredToken = signAccessToken(
        { userId: seeded.employee._id.toString(), role: ROLES.EMPLOYEE, tokenVersion: 0 },
        { expiresIn: '1ms' }
      );
      await new Promise((r) => setTimeout(r, 20));

      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(expiredRes.statusCode).toBe(401);
      expect(expiredRes.body.errorCode).toBe('TOKEN_EXPIRED');
    });

    it('7 & 8. blocks unauthenticated requests to protected endpoints and restores session with valid cookie', async () => {
      const noTokenMe = await request(app).get('/api/auth/me');
      expect(noTokenMe.statusCode).toBe(401);

      const noTokenCreate = await request(app)
        .post('/api/auth/users')
        .send({ name: 'X', email: 'x@workboard.io', password: TEST_PASS });
      expect(noTokenCreate.statusCode).toBe(401);

      const { agent } = await loginAs('employee.test@workboard.io');
      const meRes = await agent.get('/api/auth/me');
      expect(meRes.statusCode).toBe(200);
      expect(meRes.body.data.user.email).toBe('employee.test@workboard.io');
      expect(meRes.body.data.user).not.toHaveProperty('passwordHash');
    });

    it('14. rejects inactive account login and immediately revokes access when deactivated by Admin', async () => {
      const inactiveLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'inactive.test@workboard.io', password: TEST_PASS });
      expect(inactiveLogin.statusCode).toBe(403);
      expect(inactiveLogin.body.errorCode).toBe('ACCOUNT_INACTIVE');

      const adminSession = await loginAs('admin.test@workboard.io');
      const empSession = await loginAs('employee.test@workboard.io');

      const statusRes = await adminSession.agent
        .patch(`/api/auth/users/${seeded.employee._id}/status`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ isActive: false });
      expect(statusRes.statusCode).toBe(200);
      expect(statusRes.body.data.user.isActive).toBe(false);

      const empAfterDeactivate = await empSession.agent.get('/api/auth/me');
      expect(empAfterDeactivate.statusCode).toBe(403);
      expect(empAfterDeactivate.body.errorCode).toBe('ACCOUNT_INACTIVE');
    });

    it('17. enforces CSRF protection on cookie mutations and invalidates old sessions on logout', async () => {
      const { agent, res: loginRes, csrfToken } = await loginAs(
        'employee.test@workboard.io'
      );
      const capturedCookies = loginRes.headers['set-cookie'];

      // Mutating POST without X-CSRF-Token is blocked
      const noCsrfLogout = await agent.post('/api/auth/logout');
      expect(noCsrfLogout.statusCode).toBe(403);
      expect(noCsrfLogout.body.errorCode).toBe('CSRF_VALIDATION_FAILED');

      // Valid CSRF logout succeeds and clears cookies
      const validLogout = await agent
        .post('/api/auth/logout')
        .set('X-CSRF-Token', csrfToken);
      expect(validLogout.statusCode).toBe(200);

      // Replaying captured pre-logout cookie fails due to tokenVersion increment
      const replayRes = await request(app)
        .get('/api/auth/me')
        .set('Cookie', capturedCookies);
      expect(replayRes.statusCode).toBe(401);
      expect(replayRes.body.errorCode).toBe('SESSION_REVOKED');
    });
  });

  describe('RBAC, Resource Ownership, Public Registration Block & Privilege Escalation', () => {
    it('disables public self-registration (/api/auth/register returns 404)', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Public User',
        email: 'public@workboard.io',
        password: TEST_PASS,
      });
      expect(res.statusCode).toBe(404);
    });

    it('9. allows Admin full user listing, creation, and role updates, and revokes old-role JWTs', async () => {
      const adminSession = await loginAs('admin.test@workboard.io');
      const empSession = await loginAs('employee.test@workboard.io');

      const listRes = await adminSession.agent.get('/api/auth/users');
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.data.length).toBeGreaterThanOrEqual(4);
      listRes.body.data.forEach((u) => {
        expect(u).not.toHaveProperty('passwordHash');
      });

      const createRes = await adminSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({
          name: 'Created By Admin',
          email: 'created.admin@workboard.io',
          password: TEST_PASS,
        });
      expect(createRes.statusCode).toBe(201);
      expect(createRes.body.data.user.role).toBe(ROLES.EMPLOYEE);
      expect(createRes.body.data.user).not.toHaveProperty('passwordHash');

      const roleRes = await adminSession.agent
        .patch(`/api/auth/users/${seeded.employee._id}/role`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ role: ROLES.MANAGER });
      expect(roleRes.statusCode).toBe(200);
      expect(roleRes.body.data.user.role).toBe(ROLES.MANAGER);

      // Employee's old-role session token was invalidated on role update
      const staleSessionRes = await empSession.agent.get('/api/auth/me');
      expect(staleSessionRes.statusCode).toBe(401);
      expect(staleSessionRes.body.errorCode).toBe('SESSION_REVOKED');
    });

    it('10 & 15. allows HR to create default Employee users but blocks Admin/elevated role escalation', async () => {
      const hrSession = await loginAs('hr.test@workboard.io');

      const listRes = await hrSession.agent.get('/api/auth/users');
      expect(listRes.statusCode).toBe(200);

      const createEmployeeRes = await hrSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({
          name: 'HR Onboarding',
          email: 'hire@workboard.io',
          password: TEST_PASS,
        });
      expect(createEmployeeRes.statusCode).toBe(201);
      expect(createEmployeeRes.body.data.user.role).toBe(ROLES.EMPLOYEE);
      expect(createEmployeeRes.body.data.user).not.toHaveProperty('passwordHash');

      // Duplicate email returns 409
      const dupRes = await hrSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({
          name: 'HR Onboarding Dup',
          email: 'hire@workboard.io',
          password: TEST_PASS,
        });
      expect(dupRes.statusCode).toBe(409);

      // HR attempting to create an Admin or Manager account gets 403 PRIVILEGE_ESCALATION
      const escalateCreateRes = await hrSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({
          name: 'Shadow Admin',
          email: 'shadow@workboard.io',
          password: TEST_PASS,
          role: ROLES.ADMIN,
        });
      expect(escalateCreateRes.statusCode).toBe(403);
      expect(escalateCreateRes.body.errorCode).toBe('PRIVILEGE_ESCALATION');

      // HR attempting to promote anyone via role endpoint gets 403
      const escalateRoleRes = await hrSession.agent
        .patch(`/api/auth/users/${seeded.hr._id}/role`)
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({ role: ROLES.ADMIN });
      expect(escalateRoleRes.statusCode).toBe(403);
    });

    it('11, 12 & 13. verifies Manager and Employee access & enforces resource-level 403 guards', async () => {
      const mgrSession = await loginAs('manager.test@workboard.io');
      const empSession = await loginAs('employee.test@workboard.io');

      // Manager can access own /me and own user record, but not Admin/HR routes or other users
      expect((await mgrSession.agent.get('/api/auth/me')).statusCode).toBe(200);
      expect(
        (
          await mgrSession.agent.get(
            `/api/auth/users/${seeded.manager._id}`
          )
        ).statusCode
      ).toBe(200);
      expect(
        (
          await mgrSession.agent.get(
            `/api/auth/users/${seeded.employee._id}`
          )
        ).statusCode
      ).toBe(403);
      expect((await mgrSession.agent.get('/api/auth/users')).statusCode).toBe(
        403
      );
      expect(
        (
          await mgrSession.agent
            .post('/api/auth/users')
            .set('X-CSRF-Token', mgrSession.csrfToken)
            .send({
              name: 'Mgr Try',
              email: 'mgrtry@workboard.io',
              password: TEST_PASS,
            })
        ).statusCode
      ).toBe(403);

      // Employee can access own /me and own user record, but not other users, listing, creating, or role escalation
      expect((await empSession.agent.get('/api/auth/me')).statusCode).toBe(200);
      expect(
        (
          await empSession.agent.get(
            `/api/auth/users/${seeded.employee._id}`
          )
        ).statusCode
      ).toBe(200);
      expect(
        (
          await empSession.agent.get(
            `/api/auth/users/${seeded.admin._id}`
          )
        ).statusCode
      ).toBe(403);
      expect((await empSession.agent.get('/api/auth/users')).statusCode).toBe(
        403
      );
      expect(
        (
          await empSession.agent
            .patch(`/api/auth/users/${seeded.employee._id}/role`)
            .set('X-CSRF-Token', empSession.csrfToken)
            .send({ role: ROLES.ADMIN })
        ).statusCode
      ).toBe(403);
    });

    it('14. provisions linked User + Employee via POST /api/auth/users, filters by department, clears mustChangePassword, and protects Admin', async () => {
      const adminSession = await loginAs('admin.test@workboard.io');
      const hrSession = await loginAs('hr.test@workboard.io');

      const dept = await Department.create({
        name: 'Product Ops',
        code: 'PRD',
        description: 'Product Operations',
        isActive: true,
      });

      // Mark sole seeded admin protected
      await User.findByIdAndUpdate(seeded.admin._id, { isProtected: true });

      // Admin provisions Manager user with department + designation -> creates User & Employee atomically
      // Even if a caller passes mustChangePassword: false, provisioned accounts force mustChangePassword: true
      const tempPass = 'TempOnboard@2026';
      const provRes = await adminSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({
          name: 'Vikram Rao',
          email: 'vikram.mgr@workboard.io',
          password: tempPass,
          role: ROLES.MANAGER,
          department: dept._id.toString(),
          designation: 'Product Manager',
          isActive: true,
          mustChangePassword: false,
        });
      expect(provRes.statusCode).toBe(201);
      expect(provRes.body.data.user.role).toBe(ROLES.MANAGER);
      expect(provRes.body.data.user.mustChangePassword).toBe(true);
      expect(provRes.body.data.employee).toBeTruthy();
      expect(provRes.body.data.employee.employeeId).toMatch(/^WB-\d+$/);

      // Department filter on /api/auth/users returns provisioned user with employeeProfile
      const filteredUsers = await adminSession.agent.get(
        `/api/auth/users?department=${dept._id}&isActive=true`
      );
      expect(filteredUsers.statusCode).toBe(200);
      expect(filteredUsers.body.data).toHaveLength(1);
      expect(filteredUsers.body.data[0].email).toBe('vikram.mgr@workboard.io');
      expect(filteredUsers.body.data[0].employeeProfile.designation).toBe(
        'Product Manager'
      );

      // HR cannot escalate role on /api/auth/users
      const hrTryMgr = await hrSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', hrSession.csrfToken)
        .send({
          name: 'Blocked Mgr',
          email: 'blocked.mgr@workboard.io',
          password: tempPass,
          role: ROLES.MANAGER,
          department: dept._id.toString(),
          designation: 'Ops Manager',
        });
      expect(hrTryMgr.statusCode).toBe(403);

      // Provisioned user logs in with temporary password -> mustChangePassword=true -> clears on change-password
      const agent = request.agent(app);
      const tempLoginRes = await agent
        .post('/api/auth/login')
        .send({ email: 'vikram.mgr@workboard.io', password: tempPass });
      expect(tempLoginRes.statusCode).toBe(200);
      expect(tempLoginRes.body.data.user.mustChangePassword).toBe(true);

      const newPass = 'PermanentPass@2027!';
      const changeRes = await agent
        .patch('/api/auth/change-password')
        .set('X-CSRF-Token', tempLoginRes.body.data.csrfToken)
        .send({
          currentPassword: tempPass,
          newPassword: newPass,
          confirmPassword: newPass,
        });
      expect(changeRes.statusCode).toBe(200);
      expect(changeRes.body.data.user.mustChangePassword).toBe(false);

      // Admin cannot demote self (400) and another Admin cannot demote protected Admin (403)
      const selfDemoteAdmin = await adminSession.agent
        .patch(`/api/auth/users/${seeded.admin._id}/role`)
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({ role: ROLES.EMPLOYEE });
      expect(selfDemoteAdmin.statusCode).toBe(400);

      const secondAdminRes = await adminSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({
          name: 'Second Admin',
          email: 'second.admin@workboard.io',
          password: TEST_PASS,
          role: ROLES.ADMIN,
        });
      expect(secondAdminRes.statusCode).toBe(201);
      const secondAdminSession = await loginAs('second.admin@workboard.io');

      const demoteProtected = await secondAdminSession.agent
        .patch(`/api/auth/users/${seeded.admin._id}/role`)
        .set('X-CSRF-Token', secondAdminSession.csrfToken)
        .send({ role: ROLES.EMPLOYEE });
      expect(demoteProtected.statusCode).toBe(403);
      expect(demoteProtected.body.errorCode).toBe('PROTECTED_ADMIN_ACCOUNT');
    });

    it('15. supports temporary-password login for HR/Manager/Employee, password reset, soft Delete Profile with historical audit preservation, and Admin safeguards', async () => {
      const adminSession = await loginAs('admin.test@workboard.io');
      const hrSession = await loginAs('hr.test@workboard.io');

      const hrDept = await Department.create({
        name: 'People Ops',
        code: 'POP',
        description: 'People Operations',
        isActive: true,
      });

      await User.findByIdAndUpdate(seeded.admin._id, { isProtected: true });

      // Provision a new HR account using mixed case + spaces email & temporary password
      const hrTempPass = 'HrTemp#2026!';
      const hrProvRes = await adminSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({
          name: 'Priya Nair New',
          email: 'Priya.HR@WorkBoard.io',
          password: hrTempPass,
          role: ROLES.HR,
          department: hrDept._id.toString(),
          designation: 'HR Generalist',
          isActive: true,
        });
      expect(hrProvRes.statusCode).toBe(201);
      const newHrUserId = hrProvRes.body.data.user.id;
      const newHrEmpId = hrProvRes.body.data.employee.id;
      expect(hrProvRes.body.data.user.mustChangePassword).toBe(true);

      // Login as newly created HR account using whitespace & uppercase email normalization
      const newHrAgent = request.agent(app);
      const hrLoginRes = await newHrAgent
        .post('/api/auth/login')
        .send({ email: '  priya.hr@workboard.io  ', password: hrTempPass });
      expect(hrLoginRes.statusCode).toBe(200);
      expect(hrLoginRes.body.data.user.role).toBe(ROLES.HR);
      expect(hrLoginRes.body.data.user.mustChangePassword).toBe(true);

      // Change temporary password -> clears mustChangePassword -> subsequent login works seamlessly
      const hrFinalPass = 'HrPerm#2027!';
      const hrPwdChangeRes = await newHrAgent
        .patch('/api/auth/change-password')
        .set('X-CSRF-Token', hrLoginRes.body.data.csrfToken)
        .send({
          currentPassword: hrTempPass,
          newPassword: hrFinalPass,
          confirmPassword: hrFinalPass,
        });
      expect(hrPwdChangeRes.statusCode).toBe(200);
      expect(hrPwdChangeRes.body.data.user.mustChangePassword).toBe(false);

      const postChangeLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'priya.hr@workboard.io', password: hrFinalPass });
      expect(postChangeLogin.statusCode).toBe(200);
      expect(postChangeLogin.body.data.user.mustChangePassword).toBe(false);

      // Record an attendance entry for the new HR employee before deletion to verify history preservation
      const attDoc = await Attendance.create({
        employee: newHrEmpId,
        workDate: '2026-12-17',
        checkInAt: new Date('2026-12-17T03:50:00.000Z'),
        status: 'present',
      });

      // Authorization checks on DELETE /api/auth/users/:id
      const nonAdminDelete = await hrSession.agent
        .delete(`/api/auth/users/${newHrUserId}`)
        .set('X-CSRF-Token', hrSession.csrfToken);
      expect(nonAdminDelete.statusCode).toBe(403);

      const selfDeleteRes = await adminSession.agent
        .delete(`/api/auth/users/${seeded.admin._id}`)
        .set('X-CSRF-Token', adminSession.csrfToken);
      expect(selfDeleteRes.statusCode).toBe(400);
      expect(selfDeleteRes.body.errorCode).toBe('CANNOT_DELETE_SELF');

      // Provision a secondary Admin so we can test primary protected Admin safeguard
      const secAdminRes = await adminSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({
          name: 'Secondary Admin',
          email: 'sec.admin.del@workboard.io',
          password: TEST_PASS,
          role: ROLES.ADMIN,
        });
      expect(secAdminRes.statusCode).toBe(201);
      const secAdminSession = await loginAs('sec.admin.del@workboard.io');

      const deleteProtectedAdmin = await secAdminSession.agent
        .delete(`/api/auth/users/${seeded.admin._id}`)
        .set('X-CSRF-Token', secAdminSession.csrfToken);
      expect(deleteProtectedAdmin.statusCode).toBe(403);
      expect(deleteProtectedAdmin.body.errorCode).toBe(
        'PROTECTED_ADMIN_ACCOUNT'
      );

      // Delete eligible HR user profile -> soft-deleted, excluded from lists, cannot authenticate, history preserved
      const deleteHrRes = await adminSession.agent
        .delete(`/api/auth/users/${newHrUserId}`)
        .set('X-CSRF-Token', adminSession.csrfToken);
      expect(deleteHrRes.statusCode).toBe(200);
      expect(deleteHrRes.body.data.softDeleted).toBe(true);

      const dbDeletedUser = await User.findById(newHrUserId);
      expect(dbDeletedUser.isDeleted).toBe(true);
      expect(dbDeletedUser.isActive).toBe(false);
      expect(dbDeletedUser.deletedAt).toBeInstanceOf(Date);

      const dbDeletedEmp = await Employee.findById(newHrEmpId);
      expect(dbDeletedEmp.isDeleted).toBe(true);
      expect(dbDeletedEmp.employmentStatus).toBe('terminated');

      // Historical attendance record stays intact in DB
      expect(await Attendance.findById(attDoc._id)).not.toBeNull();

      // Deleted user excluded from User Accounts and Employee Directory searches
      const usersListAfter = await adminSession.agent.get(
        '/api/auth/users?search=priya.hr'
      );
      expect(usersListAfter.body.data).toHaveLength(0);

      const empsListAfter = await adminSession.agent.get(
        '/api/employees?search=priya.hr'
      );
      expect(empsListAfter.body.data).toHaveLength(0);

      // Deleted user's existing session is revoked & login is rejected
      const staleHrMe = await newHrAgent.get('/api/auth/me');
      expect(staleHrMe.statusCode).toBe(401);

      const deletedLoginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'priya.hr@workboard.io', password: hrFinalPass });
      expect(deletedLoginRes.statusCode).toBe(401);

      // Verify deleting the last active Admin is blocked (409) even if not marked isProtected
      const opAdminRes = await adminSession.agent
        .post('/api/auth/users')
        .set('X-CSRF-Token', adminSession.csrfToken)
        .send({
          name: 'Operator Admin',
          email: 'op.admin@workboard.io',
          password: TEST_PASS,
          role: ROLES.ADMIN,
          isActive: false,
        });
      expect(opAdminRes.statusCode).toBe(201);
      await User.findByIdAndUpdate(secAdminRes.body.data.user.id, {
        isActive: false,
      });
      await User.findByIdAndUpdate(seeded.admin._id, { isProtected: false });
      await expect(
        authService.deleteUserProfile({
          actor: {
            id: opAdminRes.body.data.user.id,
            role: ROLES.ADMIN,
          },
          targetUserId: seeded.admin._id.toString(),
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: 'PROTECTED_ADMIN_ACCOUNT',
      });
      await User.findByIdAndUpdate(seeded.admin._id, { isProtected: true });
      await User.findByIdAndUpdate(secAdminRes.body.data.user.id, {
        isActive: true,
      });

      const delSecAdmin = await adminSession.agent
        .delete(`/api/auth/users/${secAdminRes.body.data.user.id}`)
        .set('X-CSRF-Token', adminSession.csrfToken);
      expect(delSecAdmin.statusCode).toBe(200);
    });
  });
});
