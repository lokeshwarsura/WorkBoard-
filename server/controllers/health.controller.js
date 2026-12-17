const env = require('../config/env');
const { getDatabaseStatus } = require('../config/db');

/**
 * Reports service health, configured company time rules, and MongoDB connection state.
 * Returns 200 when connected to MongoDB, or 503 when running in degraded/disconnected state.
 */
const getHealthStatus = (req, res) => {
  const database = getDatabaseStatus();
  const isHealthy = database.status === 'connected';
  const safeDatabase = env.isProduction
    ? {
        status: database.status,
        replicaSet: database.replicaSet,
        configured: database.configured,
      }
    : database;

  return res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    message: isHealthy
      ? 'WorkBoard API is healthy'
      : 'WorkBoard API is running in degraded mode (database disconnected)',
    data: {
      status: isHealthy ? 'ok' : 'degraded',
      environment: env.NODE_ENV,
      companyTimezone: env.COMPANY_TIMEZONE,
      attendanceLateCutoff: env.ATTENDANCE_LATE_CUTOFF,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
      database: safeDatabase,
    },
  });
};

module.exports = {
  getHealthStatus,
};
