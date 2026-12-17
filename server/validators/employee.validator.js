const { body, param } = require('express-validator');
const {
  EMPLOYMENT_STATUS,
  EMPLOYMENT_TYPES,
  ROLE_LIST,
} = require('../config/constants');

const EMPLOYMENT_STATUS_LIST = Object.values(EMPLOYMENT_STATUS);
const ADDRESS_FIELD_LIMITS = {
  street: 150,
  city: 80,
  state: 80,
  country: 80,
  postalCode: 20,
};

const validateProfileImageUrl = (value) => {
  if (!value) return true;
  if (!/^(https?:\/\/|\/)/i.test(value)) {
    throw new Error(
      'Profile image must be a valid http(s) URL or relative path'
    );
  }
  return true;
};

const validateAddressObject = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Address must be an object');
  }
  for (const [key, maxLen] of Object.entries(ADDRESS_FIELD_LIMITS)) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== 'string') {
        throw new Error(`Address ${key} must be a string`);
      }
      if (value[key].trim().length > maxLen) {
        throw new Error(`Address ${key} cannot exceed ${maxLen} characters`);
      }
    }
  }
  return true;
};

const normalizeEmailInput = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const employeeIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid employee ID format'),
];

const createEmployeeValidator = [
  body('employeeId')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9_-]{3,20}$/)
    .withMessage('Employee ID must be 3–20 characters (A-Z, 0-9, _ or -)'),
  body('firstName')
    .trim()
    .notEmpty()
    .withMessage('First name is required')
    .isLength({ min: 1, max: 60 })
    .withMessage('First name must be between 1 and 60 characters'),
  body('lastName')
    .trim()
    .notEmpty()
    .withMessage('Last name is required')
    .isLength({ min: 1, max: 60 })
    .withMessage('Last name must be between 1 and 60 characters'),
  body('email')
    .customSanitizer(normalizeEmailInput)
    .notEmpty()
    .withMessage('Work email is required')
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .isString()
    .withMessage('Initial password is required')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters'),
  body('role')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .toLowerCase()
    .isIn(ROLE_LIST)
    .withMessage(`Role must be one of: ${ROLE_LIST.join(', ')}`),
  body('isActive')
    .optional()
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean'),
  body('department')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department ID'),
  body('designation')
    .trim()
    .notEmpty()
    .withMessage('Designation is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Designation must be between 2 and 100 characters'),
  body('employmentType')
    .optional()
    .isIn(EMPLOYMENT_TYPES)
    .withMessage(
      `Employment type must be one of: ${EMPLOYMENT_TYPES.join(', ')}`
    ),
  body('employmentStatus')
    .optional()
    .isIn(EMPLOYMENT_STATUS_LIST)
    .withMessage(
      `Employment status must be one of: ${EMPLOYMENT_STATUS_LIST.join(', ')}`
    ),
  body('joiningDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Joining date must be a valid ISO date'),
  body('reportingManager')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid reporting manager ID'),
  body('phone')
    .optional()
    .isString()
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
    .custom(validateProfileImageUrl),
  body('workloadLimit')
    .optional()
    .isInt({ min: 1, max: 25 })
    .withMessage('Workload limit must be an integer between 1 and 25'),
  body('address').optional().custom(validateAddressObject),
];

const updateEmployeeValidator = [
  ...employeeIdParamValidator,
  body('employeeId')
    .optional()
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9_-]{3,20}$/)
    .withMessage('Employee ID must be 3–20 characters (A-Z, 0-9, _ or -)'),
  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('First name must be between 1 and 60 characters'),
  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage('Last name must be between 1 and 60 characters'),
  body('email')
    .optional()
    .customSanitizer(normalizeEmailInput)
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('department')
    .optional()
    .isMongoId()
    .withMessage('Invalid department ID'),
  body('designation')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Designation must be between 2 and 100 characters'),
  body('employmentType')
    .optional()
    .isIn(EMPLOYMENT_TYPES)
    .withMessage(
      `Employment type must be one of: ${EMPLOYMENT_TYPES.join(', ')}`
    ),
  body('joiningDate')
    .optional()
    .isISO8601()
    .withMessage('Joining date must be a valid ISO date'),
  body('reportingManager')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid reporting manager ID'),
  body('phone')
    .optional()
    .isString()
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
    .custom(validateProfileImageUrl),
  body('workloadLimit')
    .optional()
    .isInt({ min: 1, max: 25 })
    .withMessage('Workload limit must be an integer between 1 and 25'),
  body('address').optional().custom(validateAddressObject),
];

const updateEmployeeStatusValidator = [
  ...employeeIdParamValidator,
  body('employmentStatus')
    .isString()
    .trim()
    .toLowerCase()
    .isIn(EMPLOYMENT_STATUS_LIST)
    .withMessage(
      `Employment status must be one of: ${EMPLOYMENT_STATUS_LIST.join(', ')}`
    ),
];

module.exports = {
  employeeIdParamValidator,
  createEmployeeValidator,
  updateEmployeeValidator,
  updateEmployeeStatusValidator,
};
