const User = require('../models/User.model');
const Employee = require('../models/Employee.model');
const AppError = require('../utils/AppError');
const { runInTransaction } = require('../utils/transaction.utils');
const { sanitizeUser } = require('./auth.service');
const { projectEmployeeForActor } = require('./employee.service');

// Privileged or immutable account/organizational fields that cannot be self-edited
const PRIVILEGED_PROFILE_FIELDS = new Set([
  'role',
  'isActive',
  'email',
  'employeeId',
  'department',
  'designation',
  'reportingManager',
  'employmentType',
  'employmentStatus',
  'joiningDate',
  'workloadLimit',
  'password',
  'passwordHash',
  'tokenVersion',
  'passwordChangedAt',
  'lastLoginAt',
  'user',
  'employee',
  '_id',
  'id',
]);

const PERMITTED_ADDRESS_KEYS = [
  'street',
  'city',
  'state',
  'country',
  'postalCode',
];

const loadPopulatedEmployeeForUser = async (userDoc, session = null) => {
  let query = userDoc.employee
    ? Employee.findById(userDoc.employee)
    : Employee.findOne({ user: userDoc._id });

  query = query
    .populate('department', 'name code isActive')
    .populate('reportingManager', 'employeeId firstName lastName designation')
    .populate('user', 'role isActive');

  if (session) {
    query = query.session(session);
  }
  return query;
};

/**
 * Returns the authenticated caller's account info, linked employee details (if any),
 * and safe security metadata for the /settings view.
 */
const getAccountSettings = async ({ actor }) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const user = await User.findById(actor.id);
  if (!user) {
    throw new AppError('Authenticated user not found', 401, 'UNAUTHORIZED');
  }
  if (!user.isActive) {
    throw new AppError(
      'Account is inactive. Please contact an administrator.',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  const employeeDoc = await loadPopulatedEmployeeForUser(user);

  return {
    user: sanitizeUser(user),
    employee: employeeDoc ? projectEmployeeForActor(employeeDoc, actor) : null,
    security: {
      passwordChangedAt: user.passwordChangedAt || null,
    },
  };
};

/**
 * Updates permitted self-service personal fields (display name, first/last name, phone,
 * profileImage, address) atomically across User & linked Employee without allowing
 * role, active-status, email, or organizational field tampering.
 */
const updateAccountProfile = async ({ actor, payload = {} }) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Invalid profile payload', 400, 'VALIDATION_ERROR');
  }

  const forbiddenAttempt = Object.keys(payload).find((key) =>
    PRIVILEGED_PROFILE_FIELDS.has(key)
  );
  if (forbiddenAttempt) {
    throw new AppError(
      `Field "${forbiddenAttempt}" cannot be modified through self-service profile settings`,
      403,
      'PRIVILEGE_ESCALATION'
    );
  }

  const result = await runInTransaction(async (session) => {
    const user = await User.findById(actor.id).session(session);
    if (!user) {
      throw new AppError('Authenticated user not found', 401, 'UNAUTHORIZED');
    }
    if (!user.isActive) {
      throw new AppError(
        'Account is inactive. Please contact an administrator.',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    const employee = user.employee
      ? await Employee.findById(user.employee).session(session)
      : await Employee.findOne({ user: user._id }).session(session);

    if (employee) {
      if (payload.firstName !== undefined) {
        const trimmedFirst = String(payload.firstName).trim();
        if (!trimmedFirst || trimmedFirst.length > 60) {
          throw new AppError(
            'First name must be between 1 and 60 characters',
            400,
            'VALIDATION_ERROR'
          );
        }
        employee.firstName = trimmedFirst;
      }

      if (payload.lastName !== undefined) {
        const trimmedLast = String(payload.lastName).trim();
        if (!trimmedLast || trimmedLast.length > 60) {
          throw new AppError(
            'Last name must be between 1 and 60 characters',
            400,
            'VALIDATION_ERROR'
          );
        }
        employee.lastName = trimmedLast;
      }

      if (payload.phone !== undefined) {
        employee.phone = String(payload.phone || '').trim();
      }

      if (payload.profileImage !== undefined) {
        const imgUrl = String(payload.profileImage || '').trim();
        if (imgUrl && !/^(https?:\/\/|\/)/i.test(imgUrl)) {
          throw new AppError(
            'Profile image must be a valid http(s) URL or relative path',
            400,
            'VALIDATION_ERROR'
          );
        }
        employee.profileImage = imgUrl;
      }

      if (payload.address !== undefined) {
        const existingAddress = employee.address?.toObject
          ? employee.address.toObject()
          : employee.address || {};
        const nextAddress = { ...existingAddress };
        for (const field of PERMITTED_ADDRESS_KEYS) {
          if (payload.address[field] !== undefined) {
            nextAddress[field] = String(payload.address[field] || '').trim();
          }
        }
        employee.address = nextAddress;
      }

      await employee.save({ session });

      // Keep User display name synced when firstName/lastName changed or name was explicitly passed
      if (payload.firstName !== undefined || payload.lastName !== undefined) {
        user.name = `${employee.firstName} ${employee.lastName}`.trim();
      } else if (payload.name !== undefined) {
        const trimmedName = String(payload.name).trim();
        if (trimmedName.length < 2 || trimmedName.length > 100) {
          throw new AppError(
            'Name must be between 2 and 100 characters',
            400,
            'VALIDATION_ERROR'
          );
        }
        user.name = trimmedName;
      }
    } else {
      if (
        payload.firstName !== undefined ||
        payload.lastName !== undefined ||
        payload.phone !== undefined ||
        payload.profileImage !== undefined ||
        payload.address !== undefined
      ) {
        // Without a linked Employee record, allow updating display name cleanly from first/last or name
        const derivedName =
          payload.name !== undefined
            ? String(payload.name).trim()
            : `${payload.firstName || ''} ${payload.lastName || ''}`.trim();
        if (derivedName) {
          if (derivedName.length < 2 || derivedName.length > 100) {
            throw new AppError(
              'Name must be between 2 and 100 characters',
              400,
              'VALIDATION_ERROR'
            );
          }
          user.name = derivedName;
        }
      } else if (payload.name !== undefined) {
        const trimmedName = String(payload.name).trim();
        if (trimmedName.length < 2 || trimmedName.length > 100) {
          throw new AppError(
            'Name must be between 2 and 100 characters',
            400,
            'VALIDATION_ERROR'
          );
        }
        user.name = trimmedName;
      }
    }

    await user.save({ session });

    const populatedEmployee = employee
      ? await loadPopulatedEmployeeForUser(user, session)
      : null;

    return {
      user: sanitizeUser(user),
      employee: populatedEmployee
        ? projectEmployeeForActor(populatedEmployee, actor)
        : null,
      security: {
        passwordChangedAt: user.passwordChangedAt || null,
      },
    };
  });

  return result;
};

module.exports = {
  getAccountSettings,
  updateAccountProfile,
  PRIVILEGED_PROFILE_FIELDS,
};
