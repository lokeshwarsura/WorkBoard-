const AppError = require('../utils/AppError');

/**
 * Route-level RBAC middleware enforcing backend role authorization.
 * Never trusts role claims from the frontend; checks req.user.role loaded from DB.
 */
const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        'You do not have permission to perform this action',
        403,
        'FORBIDDEN'
      )
    );
  }

  return next();
};

/**
 * Resource-level ownership guard allowing either the resource owner (:id) or permitted roles.
 */
const authorizeSelfOrRoles = (paramName = 'id', ...allowedRoles) => (
  req,
  _res,
  next
) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  const isOwner =
    req.params?.[paramName] &&
    String(req.user.id) === String(req.params[paramName]);

  if (isOwner || allowedRoles.includes(req.user.role)) {
    return next();
  }

  return next(
    new AppError(
      'You do not have permission to access this resource',
      403,
      'FORBIDDEN'
    )
  );
};

module.exports = {
  authorizeRoles,
  authorizeSelfOrRoles,
};
