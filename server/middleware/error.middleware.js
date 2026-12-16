const AppError = require('../utils/AppError');
const env = require('../config/env');
const logger = require('../utils/logger');

const notFoundHandler = (req, res, next) => {
  next(
    new AppError(
      `Route not found: ${req.method} ${req.originalUrl}`,
      404,
      'ROUTE_NOT_FOUND'
    )
  );
};

const normalizeError = (err) => {
  if (err instanceof AppError) {
    return err;
  }

  // Invalid MongoDB ObjectId
  if (err.name === 'CastError') {
    return new AppError(
      `Invalid ${err.path}: ${err.value}`,
      400,
      'INVALID_ID'
    );
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new AppError(
      'Database validation failed',
      400,
      'VALIDATION_ERROR',
      errors
    );
  }

  // MongoDB duplicate key constraint (e.g. unique email or employee/workDate)
  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    return new AppError(
      `Duplicate value for field(s): ${fields.join(', ') || 'unique field'}`,
      409,
      'DUPLICATE_KEY'
    );
  }

  // Malformed JSON request payload
  if (err.type === 'entity.parse.failed') {
    return new AppError(
      'Malformed JSON request body',
      400,
      'INVALID_JSON'
    );
  }

  // JWT verification errors (prepared for Phase 3+)
  if (err.name === 'JsonWebTokenError') {
    return new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }
  if (err.name === 'TokenExpiredError') {
    return new AppError('Authentication token expired', 401, 'TOKEN_EXPIRED');
  }

  return new AppError(
    env.isProduction ? 'Internal server error' : err.message || 'Internal server error',
    err.statusCode || 500,
    err.errorCode || 'INTERNAL_ERROR'
  );
};

// eslint-disable-next-line no-unused-vars
const globalErrorHandler = (err, req, res, next) => {
  const normalized = normalizeError(err);

  if (normalized.statusCode >= 500) {
    logger.error('Unhandled server error', {
      method: req.method,
      path: req.originalUrl,
      statusCode: normalized.statusCode,
      errorCode: normalized.errorCode,
      message: err.message,
      ...(env.isProduction ? {} : { stack: err.stack }),
    });
  }

  const response = {
    success: false,
    message: normalized.message,
    errorCode: normalized.errorCode,
  };

  if (normalized.errors) {
    response.errors = normalized.errors;
  }

  if (!env.isProduction && normalized.statusCode >= 500 && err.stack) {
    response.stack = err.stack;
  }

  return res.status(normalized.statusCode).json(response);
};

module.exports = {
  notFoundHandler,
  globalErrorHandler,
};
