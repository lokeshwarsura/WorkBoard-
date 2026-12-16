const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'csrfToken',
  'wb_access_token',
  'wb_csrf_token',
  'cookie',
  'set-cookie',
  'MONGO_URI',
  'JWT_SECRET',
  'authorization',
]);

const sanitizeMeta = (meta) => {
  if (!meta || typeof meta !== 'object') {
    return meta;
  }

  return Object.entries(meta).reduce((acc, [key, value]) => {
    if (REDACTED_KEYS.has(key)) {
      acc[key] = '[REDACTED]';
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      acc[key] = sanitizeMeta(value);
    } else {
      acc[key] = value;
    }
    return acc;
  }, {});
};

const log = (level, message, meta) => {
  if (process.env.NODE_ENV === 'test' && level !== 'error') {
    return;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta !== undefined ? { meta: sanitizeMeta(meta) } : {}),
  };

  const output = JSON.stringify(entry);
  if (level === 'error') {
    console.error(output);
  } else if (level === 'warn') {
    console.warn(output);
  } else {
    console.log(output);
  }
};

module.exports = {
  info: (message, meta) => log('info', message, meta),
  warn: (message, meta) => log('warn', message, meta),
  error: (message, meta) => log('error', message, meta),
  debug: (message, meta) => log('debug', message, meta),
};
