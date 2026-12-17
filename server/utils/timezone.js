const env = require('../config/env');
const { ATTENDANCE_STATUS } = require('../config/constants');

/**
 * Extracts calendar and clock parts for a UTC Date inside the configured company timezone.
 * Uses hourCycle 'h23' so midnight hours always resolve to '00' instead of '24'.
 */
const getZonedParts = (date = new Date(), timeZone = env.COMPANY_TIMEZONE) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    throw new Error('Invalid date provided to timezone utility');
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(d).reduce((acc, part) => {
    if (part.type !== 'literal') {
      acc[part.type] = part.value;
    }
    return acc;
  }, {});

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    workDate: `${parts.year}-${parts.month}-${parts.day}`,
    localTime: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
};

/**
 * Returns canonical YYYY-MM-DD workday string in the company timezone.
 */
const getCompanyWorkDate = (
  date = new Date(),
  timeZone = env.COMPANY_TIMEZONE
) => getZonedParts(date, timeZone).workDate;

const WORK_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates whether a string is a real YYYY-MM-DD calendar date.
 */
const isValidWorkDate = (value) => {
  if (typeof value !== 'string' || !WORK_DATE_REGEX.test(value.trim())) {
    return false;
  }
  const [y, m, d] = value.trim().split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
};

/**
 * Returns midnight UTC Date matching the current company-timezone calendar date.
 */
const getCompanyTodayUtcStart = (
  date = new Date(),
  timeZone = env.COMPANY_TIMEZONE
) => {
  const workDate = getCompanyWorkDate(date, timeZone);
  const [y, m, d] = workDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/**
 * Converts HH:MM cutoff string (e.g. '09:30') to total minutes since midnight.
 */
const parseCutoffMinutes = (cutoff = env.ATTENDANCE_LATE_CUTOFF) => {
  const [hours, minutes] = cutoff.split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * Marks check-ins strictly after the HH:MM cutoff minute as 'late',
 * and check-ins at or before the cutoff minute as 'present'.
 */
const evaluateAttendanceStatus = (
  checkInDate = new Date(),
  cutoff = env.ATTENDANCE_LATE_CUTOFF,
  timeZone = env.COMPANY_TIMEZONE
) => {
  const { hour, minute } = getZonedParts(checkInDate, timeZone);
  const checkInMinutes = hour * 60 + minute;
  const cutoffMinutes = parseCutoffMinutes(cutoff);

  return checkInMinutes > cutoffMinutes
    ? ATTENDANCE_STATUS.LATE
    : ATTENDANCE_STATUS.PRESENT;
};

module.exports = {
  getZonedParts,
  getCompanyWorkDate,
  isValidWorkDate,
  getCompanyTodayUtcStart,
  parseCutoffMinutes,
  evaluateAttendanceStatus,
};
