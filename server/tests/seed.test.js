process.env.NODE_ENV = 'test';

const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User.model');
const Employee = require('../models/Employee.model');
const Department = require('../models/Department.model');
const Attendance = require('../models/Attendance.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const { seedDemoUsers, DEMO_USERS } = require('../utils/seed');
const {
  resolveBootstrapSpecs,
  bootstrapProductionAccounts,
} = require('../utils/bootstrapProd');
const { ROLES, ROLE_LIST } = require('../config/constants');
const { hashPassword } = require('../services/auth.service');
const {
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
} = require('./helpers/testDb');

jest.setTimeout(30000);

describe('Demo Seed Script Role Integrity & Idempotency Tests', () => {
  beforeAll(async () => {
    const dbName = await connectTestDB();
    expect(dbName).toMatch(/_test$/);
  });

  beforeEach(async () => {
    await clearTestCollections();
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

  it('defines exact distinct expected roles for all four demo accounts', () => {
    const roleMap = Object.fromEntries(
      DEMO_USERS.map((item) => [item.email, item.role])
    );

    expect(roleMap).toEqual({
      'admin@workboard.io': ROLES.ADMIN,
      'hr@workboard.io': ROLES.HR,
      'manager@workboard.io': ROLES.MANAGER,
      'employee@workboard.io': ROLES.EMPLOYEE,
    });

    for (const account of DEMO_USERS) {
      expect(ROLE_LIST).toContain(account.role);
    }
  });

  it('refuses to run demo seed in production mode', async () => {
    const originalProd = env.isProduction;
    env.isProduction = true;
    try {
      await expect(
        seedDemoUsers({ manageConnection: false })
      ).rejects.toThrow('cannot be executed in production mode');
    } finally {
      env.isProduction = originalProd;
    }
  });

  it('reconciles drifted demo account roles without overwriting employees, departments, attendance, leaves, or custom users', async () => {
    // 1. Run initial seed into isolated test database
    const firstSummary = await seedDemoUsers({ manageConnection: false });
    expect(firstSummary).toHaveLength(4);

    // 2. Simulate role drift on manager & employee demo accounts + add custom org data
    const mgrUser = await User.findOne({ email: 'manager@workboard.io' }).select(
      '+passwordHash +tokenVersion'
    );
    const empUser = await User.findOne({ email: 'employee@workboard.io' }).select(
      '+passwordHash +tokenVersion'
    );

    const originalMgrHash = mgrUser.passwordHash;
    const originalEmpHash = empUser.passwordHash;
    const originalMgrTv = mgrUser.tokenVersion || 0;

    mgrUser.role = ROLES.HR;
    empUser.role = ROLES.HR;
    await mgrUser.save();
    await empUser.save();

    // Custom non-demo department, user, employee, attendance & leave records
    const customDept = await Department.create({
      name: 'Customer Success',
      code: 'CS',
      description: 'Client onboarding team',
      isActive: true,
    });
    const customPasswordHash = await hashPassword('WorkBoard@123');
    const customUser = await User.create({
      name: 'Custom Staff',
      email: 'custom@workboard.io',
      passwordHash: customPasswordHash,
      role: ROLES.EMPLOYEE,
      isActive: true,
    });
    const empProfile = await Employee.findOne({ email: 'employee@workboard.io' });
    empProfile.phone = '+91-9999999999';
    await empProfile.save();

    const attRecord = await Attendance.create({
      employee: empProfile._id,
      workDate: '2026-12-17',
      checkInAt: new Date('2026-12-17T03:45:00.000Z'),
      status: 'present',
      notes: 'Preserved attendance',
    });
    const leaveRecord = await LeaveRequest.create({
      employee: empProfile._id,
      leaveType: 'casual',
      startDate: new Date('2027-01-10T00:00:00.000Z'),
      endDate: new Date('2027-01-10T00:00:00.000Z'),
      totalDays: 1,
      reason: 'Preserved leave record',
      status: 'pending',
    });

    // 3. Re-run seed idempotently
    const rerunSummary = await seedDemoUsers({ manageConnection: false });
    const statusByEmail = Object.fromEntries(
      rerunSummary.map((item) => [item.email, item])
    );

    expect(statusByEmail['admin@workboard.io']).toMatchObject({
      role: ROLES.ADMIN,
      status: 'exists',
    });
    expect(statusByEmail['hr@workboard.io']).toMatchObject({
      role: ROLES.HR,
      status: 'exists',
    });
    expect(statusByEmail['manager@workboard.io']).toMatchObject({
      role: ROLES.MANAGER,
      status: 'role_corrected',
    });
    expect(statusByEmail['employee@workboard.io']).toMatchObject({
      role: ROLES.EMPLOYEE,
      status: 'role_corrected',
    });

    // Verify DB records directly
    const refreshedMgr = await User.findOne({
      email: 'manager@workboard.io',
    }).select('+passwordHash +tokenVersion');
    const refreshedEmp = await User.findOne({
      email: 'employee@workboard.io',
    }).select('+passwordHash +tokenVersion');
    const refreshedCustom = await User.findById(customUser._id);
    const refreshedEmpProfile = await Employee.findById(empProfile._id);

    expect(refreshedMgr.role).toBe(ROLES.MANAGER);
    expect(refreshedEmp.role).toBe(ROLES.EMPLOYEE);
    expect(refreshedMgr.passwordHash).toBe(originalMgrHash);
    expect(refreshedEmp.passwordHash).toBe(originalEmpHash);
    expect(refreshedMgr.tokenVersion).toBe(originalMgrTv + 1);
    expect(refreshedCustom.role).toBe(ROLES.EMPLOYEE);
    expect(refreshedEmpProfile.phone).toBe('+91-9999999999');
    expect(await Department.findById(customDept._id)).toBeTruthy();
    expect(await Attendance.findById(attRecord._id)).toBeTruthy();
    expect(await LeaveRequest.findById(leaveRecord._id)).toBeTruthy();
  });

  it('validates strong unique credentials and safely bootstraps isolated production accounts without dev passwords', async () => {
    expect(() =>
      resolveBootstrapSpecs({
        BOOTSTRAP_ADMIN_EMAIL: 'prod-admin@example.com',
        BOOTSTRAP_ADMIN_PASSWORD: 'WorkBoard@123',
      })
    ).toThrow(/known development\/demo passwords/i);

    expect(() =>
      resolveBootstrapSpecs({
        BOOTSTRAP_ADMIN_EMAIL: 'prod-admin@example.com',
        BOOTSTRAP_ADMIN_PASSWORD: 'Short1!',
      })
    ).toThrow(/12–128 characters/i);

    expect(() =>
      resolveBootstrapSpecs({
        BOOTSTRAP_ADMIN_EMAIL: 'prod-admin@example.com',
        BOOTSTRAP_ADMIN_PASSWORD: 'ProdAdmin!942Strong',
        BOOTSTRAP_HR_EMAIL: 'prod-hr@example.com',
        BOOTSTRAP_HR_PASSWORD: 'ProdAdmin!942Strong',
      })
    ).toThrow(/unique password/i);

    await expect(
      bootstrapProductionAccounts({
        manageConnection: false,
        sourceEnv: {
          BOOTSTRAP_ADMIN_EMAIL: 'prod-admin@example.com',
          BOOTSTRAP_ADMIN_PASSWORD: 'ProdAdmin!942Strong',
        },
      })
    ).rejects.toThrow(/Refusing to run production bootstrap against test database/);

    const envInput = {
      BOOTSTRAP_ADMIN_EMAIL: 'prod-admin@example.com',
      BOOTSTRAP_ADMIN_PASSWORD: 'ProdAdmin!942Strong',
      BOOTSTRAP_MANAGER_EMAIL: 'prod-mgr@example.com',
      BOOTSTRAP_MANAGER_PASSWORD: 'ProdManager!831Strong',
      BOOTSTRAP_EMPLOYEE_EMAIL: 'prod-emp@example.com',
      BOOTSTRAP_EMPLOYEE_PASSWORD: 'ProdEmployee!719Strong',
    };

    const firstRun = await bootstrapProductionAccounts({
      manageConnection: false,
      allowTestDb: true,
      sourceEnv: envInput,
    });
    expect(firstRun.map((r) => [r.role, r.status])).toEqual([
      [ROLES.ADMIN, 'created'],
      [ROLES.MANAGER, 'created'],
      [ROLES.EMPLOYEE, 'created'],
    ]);

    const secondRun = await bootstrapProductionAccounts({
      manageConnection: false,
      allowTestDb: true,
      sourceEnv: envInput,
    });
    expect(secondRun.every((r) => r.status === 'already_exists')).toBe(true);
  });
});
