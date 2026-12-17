const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');

const UNIT_TO_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const getJwtSecret = () => {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new AppError(
      'JWT_SECRET is not securely configured (minimum 32 characters required)',
      500,
      'JWT_CONFIG_ERROR'
    );
  }
  return env.JWT_SECRET;
};

/**
 * Converts JWT expiry string (e.g. '1d', '12h', '30m') or number of seconds into milliseconds.
 */
const parseExpiresInToMs = (expiresIn = env.JWT_EXPIRES_IN) => {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) {
    return expiresIn * 1000;
  }

  const match = /^(\d+)([smhd])$/.exec(String(expiresIn).trim());
  if (!match) {
    return 24 * 60 * 60 * 1000;
  }

  return Number(match[1]) * UNIT_TO_MS[match[2]];
};

/**
 * Signs a short/medium-lived JWT access token containing subject, role, and tokenVersion.
 */
const signAccessToken = (
  { userId, role, tokenVersion = 0 },
  { expiresIn = env.JWT_EXPIRES_IN } = {}
) => {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      sub: String(userId),
      role,
      tv: tokenVersion,
    },
    secret,
    {
      expiresIn,
      algorithm: 'HS256',
    }
  );
};

/**
 * Verifies a JWT access token and normalizes signature/expiration failures to AppError 401.
 */
const verifyAccessToken = (token) => {
  if (!token || typeof token !== 'string') {
    throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
  }

  const secret = getJwtSecret();

  try {
    return jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError('Authentication token expired', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }
};

/**
 * Generates an unpredictable double-submit CSRF token.
 */
const generateCsrfToken = () => crypto.randomBytes(32).toString('hex');

/**
 * Constant-time comparison between CSRF cookie and X-CSRF-Token header.
 */
const verifyCsrfTokenMatch = (cookieToken, headerToken) => {
  if (
    !cookieToken ||
    !headerToken ||
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string'
  ) {
    return false;
  }

  const a = Buffer.from(cookieToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length) {
    return false;
  }

  return crypto.timingSafeEqual(a, b);
};

const isCookieSecure = () =>
  env.isProduction || env.COOKIE_SAME_SITE === 'none';

const buildAccessCookieOptions = () => ({
  httpOnly: true,
  secure: isCookieSecure(),
  sameSite: env.COOKIE_SAME_SITE,
  path: '/',
  maxAge: parseExpiresInToMs(env.JWT_EXPIRES_IN),
});

const buildCsrfCookieOptions = () => ({
  httpOnly: false,
  secure: isCookieSecure(),
  sameSite: env.COOKIE_SAME_SITE,
  path: '/',
  maxAge: parseExpiresInToMs(env.JWT_EXPIRES_IN),
});

const setAuthCookies = (res, { accessToken, csrfToken }) => {
  res.cookie(env.JWT_COOKIE_NAME, accessToken, buildAccessCookieOptions());
  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, buildCsrfCookieOptions());
};

const clearAuthCookies = (res) => {
  const base = {
    secure: isCookieSecure(),
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  };
  res.clearCookie(env.JWT_COOKIE_NAME, { ...base, httpOnly: true });
  res.clearCookie(env.CSRF_COOKIE_NAME, { ...base, httpOnly: false });
};

module.exports = {
  parseExpiresInToMs,
  signAccessToken,
  verifyAccessToken,
  generateCsrfToken,
  verifyCsrfTokenMatch,
  buildAccessCookieOptions,
  buildCsrfCookieOptions,
  setAuthCookies,
  clearAuthCookies,
};
