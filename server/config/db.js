const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let replicaSetSupported = null;

/**
 * Connect to MongoDB Atlas (replica set required for multi-document ACID transactions).
 * In non-production mode without MONGO_URI, logs a warning so health checks report degraded mode cleanly.
 */
const connectDB = async () => {
  mongoose.set('strictQuery', true);
  // Prevent indefinite buffering timeouts when DB is not connected
  mongoose.set('bufferCommands', false);

  if (!env.MONGO_URI) {
    logger.warn(
      'MONGO_URI is not set. Copy server/.env.example to server/.env and add your MongoDB Atlas URI.'
    );
    return { connected: false, reason: 'MONGO_URI is not configured' };
  }

  try {
    const conn = await mongoose.connect(env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 20,
      minPoolSize: 2,
      maxIdleTimeMS: 60000,
      socketTimeoutMS: 45000,
    });

    // Probe replica-set capability to confirm multi-document ACID transaction readiness
    try {
      const hello = await conn.connection.db.admin().command({ hello: 1 });
      replicaSetSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
    } catch {
      replicaSetSupported = null;
    }

    logger.info('MongoDB connected', {
      host: conn.connection.host,
      database: conn.connection.name,
      replicaSet: replicaSetSupported,
    });

    if (replicaSetSupported === false) {
      logger.warn(
        'Connected MongoDB instance is not running as a replica set. Multi-document transactions require MongoDB Atlas or a local replica set.'
      );
    }

    return {
      connected: true,
      host: conn.connection.host,
      name: conn.connection.name,
      replicaSet: replicaSetSupported,
    };
  } catch (error) {
    logger.error('MongoDB connection failed', { message: error.message });
    throw error;
  }
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    replicaSetSupported = null;
    logger.info('MongoDB connection closed');
  }
};

const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;
  const status = READY_STATES[readyState] || 'unknown';

  return {
    status,
    host: readyState === 1 ? mongoose.connection.host : null,
    name: readyState === 1 ? mongoose.connection.name : null,
    replicaSet: readyState === 1 ? replicaSetSupported : null,
    configured: Boolean(env.MONGO_URI),
  };
};

module.exports = {
  connectDB,
  disconnectDB,
  getDatabaseStatus,
};
