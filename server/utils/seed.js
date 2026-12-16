const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { ROLES } = require('../config/constants');
const User = require('../models/User.model');
const { hashPassword } = require('../services/auth.service');
const logger = require('./logger');

const DEMO_USERS = [
  {
    name: 'Aarav Sharma',
    email: 'admin@workboard.io',
    role: ROLES.ADMIN,
  },
  {
    name: 'Priya Nair',
    email: 'hr@workboard.io',
    role: ROLES.HR,
  },
  {
    name: 'Rohan Verma',
    email: 'manager@workboard.io',
    role: ROLES.MANAGER,
  },
  {
    name: 'Ananya Patel',
    email: 'employee@workboard.io',
    role: ROLES.EMPLOYEE,
  },
];

const seedDemoUsers = async () => {
  if (env.isProduction) {
    throw new Error('Demo seed script cannot be executed in production mode.');
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'WorkBoard@123';
  const passwordHash = await hashPassword(demoPassword);

  await connectDB();

  const summary = [];
  for (const account of DEMO_USERS) {
    const existing = await User.findOne({ email: account.email });
    if (existing) {
      summary.push({ email: account.email, role: existing.role, status: 'exists' });
      continue;
    }

    await User.create({
      name: account.name,
      email: account.email,
      passwordHash,
      role: account.role,
      isActive: true,
    });
    summary.push({ email: account.email, role: account.role, status: 'created' });
  }

  logger.info('Demo user seed completed', { accounts: summary });
  await disconnectDB();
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

module.exports = { seedDemoUsers, DEMO_USERS };
