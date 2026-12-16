class AppError extends Error {
  /**
   * Operational application error with HTTP status code and machine-readable error code.
   */
  constructor(
    message,
    statusCode = 500,
    errorCode = 'INTERNAL_ERROR',
    errors = null
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
