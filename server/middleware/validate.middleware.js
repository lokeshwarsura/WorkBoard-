const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

/**
 * Evaluates express-validator rules and forwards structured field errors to centralized handler.
 */
const validateRequest = (req, _res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const errors = result.array({ onlyFirstError: true }).map((err) => ({
    field: err.path || err.param,
    message: err.msg,
  }));

  return next(
    new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors)
  );
};

module.exports = { validateRequest };
