const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const logger = require('./utils/logger');

let server;

const startServer = async () => {
  try {
    await connectDB();

    server = app.listen(env.PORT, () => {
      logger.info('WorkBoard server started', {
        port: env.PORT,
        environment: env.NODE_ENV,
        companyTimezone: env.COMPANY_TIMEZONE,
        attendanceLateCutoff: env.ATTENDANCE_LATE_CUTOFF,
      });
    });
  } catch (error) {
    logger.error('Failed to start WorkBoard server', { message: error.message });
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', {
    message: reason instanceof Error ? reason.message : String(reason),
  });
  shutdown('unhandledRejection');
});

startServer();
