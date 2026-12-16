const { body, param } = require('express-validator');
const { ROLE_LIST } = require('../config/constants');

// Use trim + toLowerCase instead of express-validator's normalizeEmail() so dots in Gmail addresses are preserved
const normalizeEmailInput = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const loginValidator = [
  body('email')
    .customSanitizer(normalizeEmailInput)
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .isString()
    .withMessage('Password is required')
    .notEmpty()
    .withMessage('Password is required'),
];

const createUserValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('email')
    .customSanitizer(normalizeEmailInput)
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .isString()
    .withMessage('Password is required')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters'),
  body('role')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .toLowerCase()
    .isIn(ROLE_LIST)
    .withMessage(`Role must be one of: ${ROLE_LIST.join(', ')}`),
];

const userIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid user ID format'),
];

const updateRoleValidator = [
  ...userIdParamValidator,
  body('role')
    .isString()
    .withMessage('Role is required')
    .trim()
    .toLowerCase()
    .isIn(ROLE_LIST)
    .withMessage(`Role must be one of: ${ROLE_LIST.join(', ')}`),
];

const updateStatusValidator = [
  ...userIdParamValidator,
  body('isActive')
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean'),
];

module.exports = {
  loginValidator,
  createUserValidator,
  userIdParamValidator,
  updateRoleValidator,
  updateStatusValidator,
};
