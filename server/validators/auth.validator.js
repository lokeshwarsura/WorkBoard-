const { body, param } = require('express-validator');
const { ROLE_LIST, EMPLOYMENT_TYPES } = require('../config/constants');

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
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('firstName')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('First name must be between 1 and 60 characters'),
  body('lastName')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('Last name must be between 1 and 60 characters'),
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
  body('employeeId')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9_-]{3,20}$/)
    .withMessage('Employee ID must be 3–20 characters (A-Z, 0-9, _ or -)'),
  body('department')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department ID'),
  body('designation')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Designation must be between 2 and 100 characters'),
  body('reportingManager')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid reporting manager ID'),
  body('joiningDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Joining date must be a valid ISO date'),
  body('employmentType')
    .optional({ values: 'falsy' })
    .isIn(EMPLOYMENT_TYPES)
    .withMessage(
      `Employment type must be one of: ${EMPLOYMENT_TYPES.join(', ')}`
    ),
  body('isActive')
    .optional()
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean'),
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

const ADDRESS_FIELD_LIMITS = {
  street: 150,
  city: 80,
  state: 80,
  country: 80,
  postalCode: 20,
};

const updateProfileValidator = [
  body('name')
    .optional()
    .isString()
    .withMessage('Name must be a string')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('firstName')
    .optional()
    .isString()
    .withMessage('First name must be a string')
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('First name must be between 1 and 60 characters'),
  body('lastName')
    .optional()
    .isString()
    .withMessage('Last name must be a string')
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('Last name must be between 1 and 60 characters'),
  body('phone')
    .optional()
    .isString()
    .withMessage('Phone must be a string')
    .trim()
    .isLength({ max: 30 })
    .withMessage('Phone cannot exceed 30 characters'),
  body('profileImage')
    .optional()
    .isString()
    .withMessage('Profile image URL must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Profile image URL cannot exceed 500 characters')
    .custom((value) => {
      if (!value) return true;
      if (!/^(https?:\/\/|\/)/i.test(value)) {
        throw new Error(
          'Profile image must be a valid http(s) URL or relative path'
        );
      }
      return true;
    }),
  body('address')
    .optional()
    .custom((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Address must be an object');
      }
      for (const [key, maxLen] of Object.entries(ADDRESS_FIELD_LIMITS)) {
        if (value[key] !== undefined) {
          if (typeof value[key] !== 'string') {
            throw new Error(`Address ${key} must be a string`);
          }
          if (value[key].trim().length > maxLen) {
            throw new Error(
              `Address ${key} cannot exceed ${maxLen} characters`
            );
          }
        }
      }
      return true;
    }),
];

const changePasswordValidator = [
  body('currentPassword')
    .isString()
    .withMessage('Current password is required')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isString()
    .withMessage('New password is required')
    .isLength({ min: 8, max: 128 })
    .withMessage('New password must be between 8 and 128 characters'),
  body('confirmPassword')
    .isString()
    .withMessage('Password confirmation is required')
    .notEmpty()
    .withMessage('Password confirmation is required')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('New password and confirmation do not match');
      }
      return true;
    }),
];

module.exports = {
  loginValidator,
  createUserValidator,
  userIdParamValidator,
  updateRoleValidator,
  updateStatusValidator,
  updateProfileValidator,
  changePasswordValidator,
};
