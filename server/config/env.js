const path = require('path');
const dotenv = require('dotenv');

// Load server/.env first; if absent, fallback gracefully without crashing tests/dev
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const validateTimezone = (tz) => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return tz;
  } catch {
    throw new Error(`Invalid COMPANY_TIMEZONE configured: "${tz}"`);
  }
};

const validateCutoff = (cutoff) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(cutoff);
  if (!match) {
    throw new Error(
      `Invalid ATTENDANCE_LATE_CUTOFF configured: "${cutoff}". Expected 24-hour HH:MM format (e.g. 09:30).`
    );
  }
  return cutoff;
};

const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = Number(process.env.PORT) || 5000;
const CLIENT_URL =
  process.env.CLIENT_URL ||
  'http://localhost:5173,http://localhost:5174,http://localhost:5175';
const MONGO_URI = process.env.MONGO_URI || '';
const JWT_SECRET = process.env.JWT_SECRET || '';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';
const JWT_COOKIE_NAME = process.env.JWT_COOKIE_NAME || 'wb_access_token';
const CSRF_COOKIE_NAME = process.env.CSRF_COOKIE_NAME || 'wb_csrf_token';
const COOKIE_SAME_SITE = String(process.env.COOKIE_SAME_SITE || 'lax')
  .trim()
  .toLowerCase();
const COMPANY_TIMEZONE = validateTimezone(
  process.env.COMPANY_TIMEZONE || 'Asia/Kolkata'
);
const ATTENDANCE_LATE_CUTOFF = validateCutoff(
  process.env.ATTENDANCE_LATE_CUTOFF || '09:30'
);

if (NODE_ENV === 'production') {
  if (!MONGO_URI) {
    throw new Error('MONGO_URI is required in production environment.');
  }
  if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error(
      'JWT_SECRET (at least 32 characters) is required in production environment.'
    );
  }
}

module.exports = {
  NODE_ENV,
  PORT,
  CLIENT_URL,
  MONGO_URI,
  JWT_SECRET,
  JWT_EXPIRES_IN,
  JWT_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  COOKIE_SAME_SITE,
  COMPANY_TIMEZONE,
  ATTENDANCE_LATE_CUTOFF,
  isProduction: NODE_ENV === 'production',
  isTest: NODE_ENV === 'test',
};
