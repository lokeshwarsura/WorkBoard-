const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { ROLES, ROLE_LIST, EMPLOYMENT_STATUS } = require('../config/constants');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const { hashPassword } = require('../services/auth.service');
const logger = require('./logger');

const DEMO_DEPARTMENTS = [
  {
    name: 'Engineering',
    code: 'ENG',
    description: 'Core software engineering, architecture, and platform reliability.',
  },
  {
    name: 'Human Resources',
    code: 'HR',
    description: 'People operations, onboarding, attendance, and leave governance.',
  },
  {
    name: 'Product Management',
    code: 'PROD',
    description: 'Product strategy, roadmaps, and cross-functional delivery.',
  },
];

const DEMO_USERS = [
  {
    name: 'Aarav Sharma',
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: 'admin@workboard.io',
    role: ROLES.ADMIN,
    employeeId: 'WB-001',
    departmentCode: 'ENG',
    designation: 'VP of Operations',
    employmentType: 'full_time',
    joiningDate: new Date('2024-01-15T00:00:00.000Z'),
    phone: '+91-9800000001',
    city: 'Hyderabad',
  },
  {
    name: 'Priya Nair',
    firstName: 'Priya',
    lastName: 'Nair',
    email: 'hr@workboard.io',
    role: ROLES.HR,
    employeeId: 'WB-002',
    departmentCode: 'HR',
    designation: 'HR Business Partner',
    employmentType: 'full_time',
    joiningDate: new Date('2024-03-01T00:00:00.000Z'),
    phone: '+91-9800000002',
    city: 'Bengaluru',
  },
  {
    name: 'Rohan Verma',
    firstName: 'Rohan',
    lastName: 'Verma',
    email: 'manager@workboard.io',
    role: ROLES.MANAGER,
    employeeId: 'WB-003',
    departmentCode: 'ENG',
    designation: 'Engineering Manager',
    employmentType: 'full_time',
    joiningDate: new Date('2024-04-10T00:00:00.000Z'),
    phone: '+91-9800000003',
    city: 'Hyderabad',
  },
  {
    name: 'Ananya Patel',
    firstName: 'Ananya',
    lastName: 'Patel',
    email: 'employee@workboard.io',
    role: ROLES.EMPLOYEE,
    employeeId: 'WB-004',
    departmentCode: 'ENG',
    designation: 'Full-Stack Developer',
    employmentType: 'full_time',
    joiningDate: new Date('2025-01-20T00:00:00.000Z'),
    managerEmployeeId: 'WB-003',
    phone: '+91-9800000004',
    city: 'Pune',
  },
];

const seedDemoUsers = async ({ manageConnection = true } = {}) => {
  if (env.isProduction) {
    throw new Error('Demo seed script cannot be executed in production mode.');
  }

  for (const account of DEMO_USERS) {
    if (!ROLE_LIST.includes(account.role)) {
      throw new Error(
        `Invalid configured demo role "${account.role}" for ${account.email}`
      );
    }
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'WorkBoard@123';
  const passwordHash = await hashPassword(demoPassword);

  if (manageConnection) {
    await connectDB();
  }
  await Promise.all([User.syncIndexes(), Department.syncIndexes(), Employee.syncIndexes()]);

  // 1. Seed Departments
  const deptByCode = {};
  for (const dept of DEMO_DEPARTMENTS) {
    let doc = await Department.findOne({ code: dept.code });
    if (!doc) {
      doc = await Department.create({
        name: dept.name,
        code: dept.code,
        description: dept.description,
        isActive: true,
      });
    }
    deptByCode[dept.code] = doc;
  }

  // 2. Seed Users and linked Employee profiles idempotently
  const summary = [];
  const employeeByCode = {};

  for (const account of DEMO_USERS) {
    let user = await User.findOne({ email: account.email }).select('+tokenVersion');
    let userStatus = 'exists';
    let userChanged = false;

    if (!user) {
      user = await User.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
        isActive: true,
      });
      userStatus = 'created';
    } else if (user.role !== account.role) {
      // Reconcile drifted demo role without resetting passwords or non-demo records
      user.role = account.role;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      userStatus = 'role_corrected';
      userChanged = true;
    }

    let employee = await Employee.findOne({
      $or: [{ user: user._id }, { employeeId: account.employeeId }],
    });

    if (!employee) {
      employee = await Employee.create({
        _id: new mongoose.Types.ObjectId(),
        employeeId: account.employeeId,
        user: user._id,
        firstName: account.firstName,
        lastName: account.lastName,
        email: account.email,
        phone: account.phone,
        department: deptByCode[account.departmentCode]._id,
        designation: account.designation,
        employmentType: account.employmentType,
        joiningDate: account.joiningDate,
        employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
        address: { city: account.city, country: 'India' },
      });
    }

    if (!user.employee || String(user.employee) !== String(employee._id)) {
      user.employee = employee._id;
      userChanged = true;
    }

    if (userChanged) {
      await user.save();
    }

    employeeByCode[account.employeeId] = employee;
    summary.push({
      email: account.email,
      role: user.role,
      employeeId: employee.employeeId,
      status: userStatus,
    });
  }

  // 3. Link reporting manager and department heads
  for (const account of DEMO_USERS) {
    if (account.managerEmployeeId && employeeByCode[account.managerEmployeeId]) {
      const emp = employeeByCode[account.employeeId];
      const mgrId = employeeByCode[account.managerEmployeeId]._id;
      if (!emp.reportingManager || String(emp.reportingManager) !== String(mgrId)) {
        emp.reportingManager = mgrId;
        await emp.save();
      }
    }
  }

  if (deptByCode.ENG && employeeByCode['WB-003'] && !deptByCode.ENG.departmentHead) {
    deptByCode.ENG.departmentHead = employeeByCode['WB-003']._id;
    await deptByCode.ENG.save();
  }
  if (deptByCode.HR && employeeByCode['WB-002'] && !deptByCode.HR.departmentHead) {
    deptByCode.HR.departmentHead = employeeByCode['WB-002']._id;
    await deptByCode.HR.save();
  }

  logger.info('Demo seed completed', {
    departments: Object.keys(deptByCode),
    accounts: summary,
  });

  if (manageConnection) {
    await disconnectDB();
  }
  return summary;
};

if (require.main === module) {
  seedDemoUsers()
    .then(() => process.exit(0))
    .catch(async (err) => {
      logger.error('Seed script failed', { message: err.message });
      await disconnectDB();
      process.exit(1);
    });
}

module.exports = { seedDemoUsers, DEMO_USERS, DEMO_DEPARTMENTS };
