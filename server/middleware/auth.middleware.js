const env = require('../config/env');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const authService = require('../services/auth.service');
const { verifyCsrfTokenMatch } = require('../utils/jwt.utils');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const extractAuthToken = (req) => {
  const cookieToken = req.cookies?.[env.JWT_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      return { token: bearerToken, source: 'bearer' };
    }
  }

  return { token: null, source: null };
};

/**
 * Verifies JWT from HTTP-only cookie (preferred) or Bearer header, ensures user is active,
 * and attaches sanitized req.user without passwordHash.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const { token, source } = extractAuthToken(req);

  if (!token) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const user = await authService.verifyUserSessionFromToken(token);
  req.user = user;
  req.authSource = source;
  next();
});

/**
 * Enforces double-submit CSRF validation on state-changing requests authenticated via cookies.
 */
const csrfProtection = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const hasAuthCookie = Boolean(req.cookies?.[env.JWT_COOKIE_NAME]);
  if (req.authSource === 'cookie' || hasAuthCookie) {
    const csrfCookie = req.cookies?.[env.CSRF_COOKIE_NAME];
    const csrfHeader = req.headers['x-csrf-token'];

    if (!verifyCsrfTokenMatch(csrfCookie, csrfHeader)) {
      return next(
        new AppError(
          'Invalid or missing CSRF token',
          403,
          'CSRF_VALIDATION_FAILED'
        )
      );
    }
  }

  return next();
};

module.exports = {
  extractAuthToken,
  authenticate,
  csrfProtection,
};
