/** Date and text formatting. Dates are treated as calendar dates in UTC so
 *  that a YYYY-MM-DD never shifts by a day in the reader's timezone. */

const asUTC = (iso) => new Date(`${iso}T00:00:00Z`);

const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});
const mediumDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

export const formatLong = (iso) => longDate.format(asUTC(iso));
export const formatMedium = (iso) => mediumDate.format(asUTC(iso));

export function formatRelative(iso) {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((asUTC(iso).getTime() - today) / 86_400_000);
  if (Math.abs(days) < 31) return relative.format(days, 'day');
  const months = Math.round(days / 30.44);
  if (Math.abs(months) < 18) return relative.format(months, 'month');
  return relative.format(Math.round(days / 365.25), 'year');
}

const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
export const ordinal = (n) => ORDINALS[n] ?? `${n}th`;

/** Sort key for titles: case-folded, with a leading article moved out of the
 *  way, so "The Power Broker" files under P as a library would shelve it. */
export function titleSortKey(title) {
  return title.replace(/^(the|a|an)\s+/i, '').toLocaleLowerCase();
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Seconds as a compact human duration: 45s, 12m 30s, 1h 12m. */
export function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours) return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  return `${rest}s`;
}

/** Weights are stored in pounds throughout; this is the only place that says so. */
export const formatWeight = (pounds) => `${pounds} lb`;

export const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
