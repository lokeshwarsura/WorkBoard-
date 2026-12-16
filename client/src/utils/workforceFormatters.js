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

export const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};
