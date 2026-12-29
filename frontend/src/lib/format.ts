/** The API sends UTC times, some without a zone marker. Read those as UTC, not as local time. */
export const parseTime = (value: string) => new Date(/(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);

/** All times in the app are shown in UTC, like the clock in the header. */
export const formatDateTime = (value: string | null | undefined, withYear = true) =>
  value
    ? parseTime(value).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        ...(withYear ? { year: 'numeric' as const } : {}),
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'UTC',
      })
    : '—';

export const formatDate = (value: string) =>
  parseTime(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "in 5 h", "3 days ago" */
export const relativeTime = (value: string) => {
  const minutes = Math.round((parseTime(value).getTime() - Date.now()) / 60_000);
  const size = Math.abs(minutes);
  const text =
    size < 1 ? 'now' : size < 60 ? `${size} min` : size < 2880 ? `${Math.round(size / 60)} h` : `${Math.round(size / 1440)} days`;
  return size < 1 ? text : minutes > 0 ? `in ${text}` : `${text} ago`;
};
