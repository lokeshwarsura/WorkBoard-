export const EMPLOYMENT_TYPE_LABELS = Object.freeze({
  full_time: 'Full-Time',
  part_time: 'Part-Time',
  contract: 'Contract',
  intern: 'Intern',
});

export const EMPLOYMENT_STATUS_LABELS = Object.freeze({
  active: 'Active',
  inactive: 'Inactive',
  terminated: 'Terminated',
});

export const EMPLOYMENT_STATUS_VARIANTS = Object.freeze({
  active: 'success',
  inactive: 'warning',
  terminated: 'danger',
});

export const ATTENDANCE_STATUS_LABELS = Object.freeze({
  present: 'Present',
  late: 'Late',
  half_day: 'Half Day',
});

export const ATTENDANCE_STATUS_VARIANTS = Object.freeze({
  present: 'success',
  late: 'warning',
  half_day: 'neutral',
});

export const LEAVE_TYPE_LABELS = Object.freeze({
  annual: 'Annual Leave',
  sick: 'Sick Leave',
  casual: 'Casual Leave',
  unpaid: 'Unpaid Leave',
  other: 'Other Leave',
});

export const LEAVE_STATUS_LABELS = Object.freeze({
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
});

export const LEAVE_STATUS_VARIANTS = Object.freeze({
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
});

export const PROJECT_STATUS_LABELS = Object.freeze({
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
});

export const PROJECT_STATUS_VARIANTS = Object.freeze({
  planning: 'neutral',
  active: 'brand',
  on_hold: 'warning',
  completed: 'success',
  cancelled: 'danger',
});

export const PRIORITY_LABELS = Object.freeze({
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
});

export const PRIORITY_VARIANTS = Object.freeze({
  low: 'neutral',
  medium: 'brand',
  high: 'warning',
  urgent: 'danger',
});

export const TASK_STATUS_LABELS = Object.freeze({
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
});

export const TASK_STATUS_VARIANTS = Object.freeze({
  todo: 'neutral',
  in_progress: 'brand',
  in_review: 'warning',
  done: 'success',
});

export const PROJECT_MEMBER_ROLE_LABELS = Object.freeze({
  lead: 'Lead',
  member: 'Member',
});

export const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const formatUtcDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

export const formatWorkDate = (workDate) => {
  if (!workDate || typeof workDate !== 'string') return '—';
  const parts = workDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return workDate;
  const utc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return utc.toLocaleDateString('en-IN', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

export const formatTimeInZone = (value, timeZone = 'Asia/Kolkata') => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone,
  });
};

export const formatDurationMinutes = (minutes) => {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return '—';
  }
  const total = Math.max(0, Math.round(Number(minutes)));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
};

export const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export const formatDateTime = (value, timeZone = 'Asia/Kolkata') => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${formatDate(date)} · ${formatTimeInZone(date, timeZone)}`;
};
