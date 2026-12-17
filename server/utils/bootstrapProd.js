const mongoose = require('mongoose');
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { ROLES, EMPLOYMENT_STATUS } = require('../config/constants');
const User = require('../models/User.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const { hashPassword } = require('../services/auth.service');
const { runInTransaction } = require('./transaction.utils');
const logger = require('./logger');

const KNOWN_DEV_PASSWORDS = new Set(['workboard@123', 'password123', 'admin123']);

/**
 * Validates operator-supplied production bootstrap passwords.
 * Disallows short passwords, missing character classes, and known development credentials.
 */
const assertStrongProductionPassword = (password, label) => {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new Error(
      `${label} must be 12–128 characters long for production bootstrap.`
    );
  }

  if (KNOWN_DEV_PASSWORDS.has(password.trim().toLowerCase())) {
    throw new Error(
      `${label} cannot reuse known development/demo passwords in production.`
    );
  }

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (!hasUpper || !hasLower || !hasDigit || !hasSymbol) {
    throw new Error(
      `${label} must contain uppercase, lowercase, numeric, and special characters.`
    );
  }
};

/**
 * Builds validated bootstrap account specifications from environment variables.
 * Never provides hardcoded fallback passwords.
 */
const resolveBootstrapSpecs = (sourceEnv = process.env) => {
  const adminEmail = (sourceEnv.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = sourceEnv.BOOTSTRAP_ADMIN_PASSWORD || '';

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are required.'
    );
  }

  assertStrongProductionPassword(adminPassword, 'BOOTSTRAP_ADMIN_PASSWORD');

  const specs = [
    {
      role: ROLES.ADMIN,
      email: adminEmail,
      password: adminPassword,
      name: (sourceEnv.BOOTSTRAP_ADMIN_NAME || 'System Administrator').trim(),
      employeeId: 'WB-P001',
      departmentCode: 'ENG',
      departmentName: 'Engineering',
      designation: 'Platform Administrator',
    },
  ];

  const optionalAccounts = [
    {
      role: ROLES.HR,
      emailKey: 'BOOTSTRAP_HR_EMAIL',
      passwordKey: 'BOOTSTRAP_HR_PASSWORD',
      nameKey: 'BOOTSTRAP_HR_NAME',
      defaultName: 'HR Administrator',
      employeeId: 'WB-P002',
      departmentCode: 'HR',
      departmentName: 'Human Resources',
      designation: 'HR Operations Lead',
    },
    {
      role: ROLES.MANAGER,
      emailKey: 'BOOTSTRAP_MANAGER_EMAIL',
      passwordKey: 'BOOTSTRAP_MANAGER_PASSWORD',
      nameKey: 'BOOTSTRAP_MANAGER_NAME',
      defaultName: 'Engineering Manager',
      employeeId: 'WB-P003',
      departmentCode: 'ENG',
      departmentName: 'Engineering',
      designation: 'Engineering Manager',
      managerEmployeeId: null,
    },
    {
      role: ROLES.EMPLOYEE,
      emailKey: 'BOOTSTRAP_EMPLOYEE_EMAIL',
      passwordKey: 'BOOTSTRAP_EMPLOYEE_PASSWORD',
      nameKey: 'BOOTSTRAP_EMPLOYEE_NAME',
      defaultName: 'Team Member',
      employeeId: 'WB-P004',
      departmentCode: 'ENG',
      departmentName: 'Engineering',
      designation: 'Software Engineer',
      managerEmployeeId: 'WB-P003',
    },
  ];

  for (const item of optionalAccounts) {
    const email = (sourceEnv[item.emailKey] || '').trim().toLowerCase();
    const password = sourceEnv[item.passwordKey] || '';
    if (!email && !password) {
      continue;
    }
    if (!email || !password) {
      throw new Error(
        `Both ${item.emailKey} and ${item.passwordKey} must be provided together.`
      );
    }
    assertStrongProductionPassword(password, item.passwordKey);
    specs.push({
      role: item.role,
      email,
      password,
      name: (sourceEnv[item.nameKey] || item.defaultName).trim(),
      employeeId: item.employeeId,
      departmentCode: item.departmentCode,
      departmentName: item.departmentName,
      designation: item.designation,
      managerEmployeeId: item.managerEmployeeId || null,
    });
  }

  const seenEmails = new Set();
  const seenPasswords = new Set();
  for (const spec of specs) {
    if (seenEmails.has(spec.email)) {
      throw new Error(`Duplicate bootstrap email configured: ${spec.email}`);
    }
    if (seenPasswords.has(spec.password)) {
      throw new Error(
        'Each bootstrapped production account must have a unique password.'
      );
    }
    seenEmails.add(spec.email);
    seenPasswords.add(spec.password);
  }

  return specs;
};

/**
 * Safely provisions initial production accounts using unique operator-provided
 * environment credentials. Never resets non-target accounts or falls back to dev passwords.
 */
const bootstrapProductionAccounts = async ({
  manageConnection = true,
  allowTestDb = false,
  sourceEnv = process.env,
} = {}) => {
  const specs = resolveBootstrapSpecs(sourceEnv);

  if (manageConnection) {
    if (!env.MONGO_URI) {
      throw new Error('MONGO_URI is required to bootstrap production accounts.');
    }
    await connectDB();
  }

  try {
    if (!allowTestDb && mongoose.connection.name.endsWith('_test')) {
      throw new Error(
        `Refusing to run production bootstrap against test database "${mongoose.connection.name}".`
      );
    }

    await Promise.all([
      User.syncIndexes(),
      Department.syncIndexes(),
      Employee.syncIndexes(),
    ]);

    const hashedPasswords = await Promise.all(
      specs.map((spec) => hashPassword(spec.password))
    );

    const summary = await runInTransaction(async (session) => {
      const deptCache = {};
      const employeeByCode = {};
      const results = [];

      for (let i = 0; i < specs.length; i += 1) {
        const spec = specs[i];
        const passwordHash = hashedPasswords[i];

        if (!deptCache[spec.departmentCode]) {
          let dept = await Department.findOne({ code: spec.departmentCode }).session(
            session
          );
          if (!dept) {
            [dept] = await Department.create(
              [
                {
                  name: spec.departmentName,
                  code: spec.departmentCode,
                  description: `${spec.departmentName} department`,
                  isActive: true,
                },
              ],
              { session }
            );
          }
          deptCache[spec.departmentCode] = dept;
        }

        const existingUser = await User.findOne({ email: spec.email }).session(
          session
        );
        if (existingUser) {
          if (existingUser.employee) {
            const linkedEmp = await Employee.findById(existingUser.employee).session(
              session
            );
            if (linkedEmp) {
              employeeByCode[spec.employeeId] = linkedEmp;
            }
          }
          results.push({
            email: existingUser.email,
            role: existingUser.role,
            status: 'already_exists',
          });
          continue;
        }

        const [firstName, ...rest] = spec.name.split(/\s+/);
        const lastName = rest.length ? rest.join(' ') : 'User';

        const userId = new mongoose.Types.ObjectId();
        const employeeId = new mongoose.Types.ObjectId();

        await User.create(
          [
            {
              _id: userId,
              name: spec.name,
              email: spec.email,
              passwordHash,
              role: spec.role,
              employee: employeeId,
              isActive: true,
              isProtected: spec.role === ROLES.ADMIN,
              mustChangePassword: false,
            },
          ],
          { session }
        );

        const managerId =
          spec.managerEmployeeId && employeeByCode[spec.managerEmployeeId]
            ? employeeByCode[spec.managerEmployeeId]._id
            : null;

        const [createdEmp] = await Employee.create(
          [
            {
              _id: employeeId,
              employeeId: spec.employeeId,
              user: userId,
              firstName,
              lastName,
              email: spec.email,
              department: deptCache[spec.departmentCode]._id,
              designation: spec.designation,
              employmentType: 'full_time',
              joiningDate: new Date(),
              reportingManager: managerId,
              employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
            },
          ],
          { session }
        );

        employeeByCode[spec.employeeId] = createdEmp;
        results.push({
          email: spec.email,
          role: spec.role,
          employeeId: createdEmp.employeeId,
          status: 'created',
        });
      }

      return results;
    });

    logger.info('Production bootstrap completed', { accounts: summary });
    return summary;
  } finally {
    if (manageConnection) {
      await disconnectDB();
    }
  }
};

if (require.main === module) {
  bootstrapProductionAccounts()
    .then(() => process.exit(0))
    .catch(async (err) => {
      logger.error('Production bootstrap failed', { message: err.message });
      await disconnectDB();
      process.exit(1);
    });
}

module.exports = {
  assertStrongProductionPassword,
  resolveBootstrapSpecs,
  bootstrapProductionAccounts,
};
