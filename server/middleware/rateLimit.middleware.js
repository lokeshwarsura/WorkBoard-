const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const createRateLimiter = ({ windowMs, max, message, errorCode }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message,
        errorCode,
      });
    },
  });

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests from this IP. Please try again later.',
  errorCode: 'RATE_LIMIT_EXCEEDED',
});

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts. Please try again after 15 minutes.',
  errorCode: 'AUTH_RATE_LIMIT_EXCEEDED',
});

module.exports = {
  apiLimiter,
  authLimiter,
};
