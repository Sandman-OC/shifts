// Calendar dates are 'YYYY-MM-DD' strings in the device's own time zone.
// Date objects are only made at local midnight, through new Date(y, m, d), so
// adding days never drifts across a daylight-saving change.

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad = (n) => String(n).padStart(2, '0');

export function toIso(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(now = new Date()) {
  return toIso(now);
}

export function addDays(iso, n) {
  const d = fromIso(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** The Sunday that starts the week holding iso. */
export function weekStart(iso) {
  return addDays(iso, -fromIso(iso).getDay());
}

export function weekDays(startIso) {
  return Array.from({ length: 7 }, (_, i) => addDays(startIso, i));
}

export function addMonths(iso, n) {
  const d = fromIso(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

/** Sunday-to-Saturday weeks covering the month holding iso, as arrays of 7 dates. */
export function monthWeeks(iso) {
  const d = fromIso(iso);
  const first = toIso(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = toIso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const weeks = [];
  for (let start = weekStart(first); start <= last; start = addDays(start, 7)) {
    weeks.push(weekDays(start));
  }
  return weeks;
}

export function dayName(iso) {
  return DAY_NAMES[fromIso(iso).getDay()];
}

export function dayNumber(iso) {
  return fromIso(iso).getDate();
}

export function sameMonth(a, b) {
  return a.slice(0, 7) === b.slice(0, 7);
}

const SHORT_MONTH = MONTH_NAMES.map((m) => m.slice(0, 3));

/** 'Sun 27 Dec – Sat 2 Jan' */
export function weekLabel(startIso) {
  const end = addDays(startIso, 6);
  const part = (iso) => `${dayName(iso)} ${dayNumber(iso)} ${SHORT_MONTH[fromIso(iso).getMonth()]}`;
  return `${part(startIso)} – ${part(end)}`;
}

/** 'December 2026' */
export function monthLabel(iso) {
  const d = fromIso(iso);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/** 'Mon 28 Dec' */
export function shortDate(iso) {
  return `${dayName(iso)} ${dayNumber(iso)} ${SHORT_MONTH[fromIso(iso).getMonth()]}`;
}

/** 'Monday 28 December 2026' */
export function longDate(iso) {
  const d = fromIso(iso);
  const long = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `${long[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/** Parses the date formats a roster is likely to use; null when it cannot. */
export function parseDate(text) {
  const t = String(text).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  // Day first, as Australian rosters write it: 28/12/2026 or 28/12/26.
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  // 28 Dec 2026, Mon 28 Dec 2026, Monday, 28 December 2026
  m = t.match(/^(?:[A-Za-z]+,?\s+)?(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})$/);
  if (m) {
    const month = SHORT_MONTH.findIndex((s) => s.toLowerCase() === m[2].slice(0, 3).toLowerCase());
    if (month >= 0) return valid(+m[3], month + 1, +m[1]);
  }
  return null;
}

function valid(y, m, d) {
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return toIso(date);
}
