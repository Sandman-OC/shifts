// Roster logic with no browser in it: reading pasted rosters, merging them in,
// formatting times and finding the next shift. Times are 'HH:MM' on a 24-hour
// clock, read as wall-clock times in the device's time zone.

import { addDays, fromIso, parseDate } from './dates.js';

/** A shift: { id, person, date, start, end, type, off }. An off day has off true and no times. */

const OFF_WORDS = /^(off|day off|rdo|rostered day off|-)$/i;

/** '9am', '9:30 pm', '17:30', '0930' -> 'HH:MM'; null when it is not a time. */
export function parseTime(text) {
  const t = String(text).trim().toLowerCase().replace(/\s+/g, '');
  let m = t.match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm|a|p)$/);
  if (m) {
    let h = +m[1];
    const min = m[2] ? +m[2] : 0;
    if (h < 1 || h > 12 || min > 59) return null;
    if (h === 12) h = 0;
    if (m[3].startsWith('p')) h += 12;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  m = t.match(/^(\d{1,2})[:.](\d{2})$/) || t.match(/^(\d{2})(\d{2})$/);
  if (m) {
    const h = +m[1];
    const min = +m[2];
    if (h > 23 || min > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return null;
}

function twelveHour(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return { text: m ? `${hour}:${String(m).padStart(2, '0')}` : String(hour), pm: h >= 12 };
}

/** Week view: '9am – 5:30pm'. */
export function formatRange(start, end) {
  const a = twelveHour(start);
  const b = twelveHour(end);
  return `${a.text}${a.pm ? 'pm' : 'am'} – ${b.text}${b.pm ? 'pm' : 'am'}`;
}

/** Month view, where boxes are narrow: '9–5:30'. */
export function formatShortRange(start, end) {
  return `${twelveHour(start).text}–${twelveHour(end).text}`;
}

/** Splits one line of CSV (quotes allowed) or tab-separated text into cells. */
function splitLine(line, delimiter) {
  if (delimiter === '\t') return line.split('\t').map((c) => c.trim());
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { cells.push(cell.trim()); cell = ''; }
    else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

const HEADER_WORDS = {
  person: ['person', 'name', 'agent', 'employee', 'staff'],
  date: ['date', 'day'],
  start: ['start', 'from', 'begin'],
  end: ['end', 'finish', 'to', 'until'],
  type: ['type', 'note', 'notes', 'activity', 'shift type'],
};

function headerColumns(cells) {
  const lower = cells.map((c) => c.toLowerCase());
  const cols = {};
  for (const [key, words] of Object.entries(HEADER_WORDS)) {
    const i = lower.findIndex((c) => words.includes(c));
    if (i >= 0) cols[key] = i;
  }
  return cols.person !== undefined && cols.date !== undefined ? cols : null;
}

let idCounter = 0;
export function newId() {
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function cleanName(name) {
  return String(name).trim().replace(/\s+/g, ' ');
}

/**
 * Reads pasted text or CSV with the columns person, date, start, end, type.
 * A header row may name the columns in any order; without one they are taken
 * in that order. A CXone Schedule Manager export is recognised by its header.
 * Returns the shifts it read and a reason for each line it skipped.
 */
export function parseRoster(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const first = lines.find((l) => l.trim());
  if (first && cxoneColumns(splitLine(first, ','))) return parseCxoneExport(lines);
  const shifts = [];
  const errors = [];
  let cols = { person: 0, date: 1, start: 2, end: 3, type: 4 };
  let delimiter = null;
  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    if (!line.trim()) return;
    delimiter ??= line.includes('\t') ? '\t' : line.includes(';') && !line.includes(',') ? ';' : ',';
    const cells = splitLine(line, delimiter);
    const header = headerColumns(cells);
    if (header) { cols = { ...cols, ...header }; return; }
    const lineNo = index + 1;
    const cell = (k) => (cols[k] === undefined ? '' : cells[cols[k]] ?? '');
    const person = cleanName(cell('person'));
    if (!person) return errors.push({ line: lineNo, text: line, reason: 'no name' });
    const date = parseDate(cell('date'));
    if (!date) return errors.push({ line: lineNo, text: line, reason: `can't read the date "${cell('date')}"` });
    const startText = cell('start');
    if (OFF_WORDS.test(startText.trim()) || (OFF_WORDS.test(cell('type').trim()) && !startText)) {
      return shifts.push({ id: newId(), person, date, start: '', end: '', type: '', off: true });
    }
    const start = parseTime(startText);
    if (!start) return errors.push({ line: lineNo, text: line, reason: `can't read the start time "${startText}"` });
    const end = parseTime(cell('end'));
    if (!end) return errors.push({ line: lineNo, text: line, reason: `can't read the end time "${cell('end')}"` });
    shifts.push({ id: newId(), person, date, start, end, type: cleanName(cell('type')), off: false });
  });
  return { shifts, errors };
}

// CXone Schedule Manager's Export (Settings > Export, SU Schedule or Agent
// Schedule) is a CSV with one row per segment of a day:
//   Agent Name,Time zone,Scheduled Date,Type,Activity Code,Start Time,End Time,Paid Hours,Duration,Comments
//   Alex Rivera,Australia/Sydney,2026-12-29,Activity/Shift,Live Chat,09:00AM,01:30PM,04:30,04:30,
//   Alex Rivera,Australia/Sydney,2026-12-29,Activity,Lunch,01:30PM,02:10PM,00:00,00:40,
//   Alex Rivera,Australia/Sydney,2026-12-29,Activity/Shift,Live Chat,02:10PM,05:00PM,02:50,02:50,
// A person's segments for a day are listed in time order, so the day's shift
// runs from its first working segment's start to its last one's end. The
// export writes no row for a day without work.
const CXONE_COLUMNS = {
  person: 'agent name', date: 'scheduled date', kind: 'type', activity: 'activity code',
  start: 'start time', end: 'end time',
};
// Breaks sit inside a shift and are not what the shift is.
const CXONE_BREAK = /\b(lunch|break|meal)\b/i;
// The activity CXone gives a shift with nothing particular planned.
const CXONE_NO_TYPE = /^open \(default\)$/i;
// CXone names activities at length, such as "Live Chat and Phone
// Support Shift". One holding one of these names shows as that name, as the
// roster's owner asked; any other shows as written.
const CXONE_SHORT_NAMES = ['Live Chat', 'Outbound', 'Personal Leave', 'Annual Leave'];

function cxoneTypeName(activity) {
  const lower = activity.toLowerCase();
  const found = CXONE_SHORT_NAMES
    .map((name) => ({ name, at: lower.indexOf(name.toLowerCase()) }))
    .filter((m) => m.at >= 0)
    .sort((x, y) => x.at - y.at);
  return found.length ? found[0].name : activity;
}

/** The column of each CXONE_COLUMNS field when cells are an export's header; null otherwise. */
function cxoneColumns(cells) {
  const lower = cells.map((c) => c.toLowerCase());
  const cols = Object.fromEntries(Object.entries(CXONE_COLUMNS).map(([k, name]) => [k, lower.indexOf(name)]));
  return Object.values(cols).every((i) => i >= 0) ? cols : null;
}

function parseCxoneExport(lines) {
  const errors = [];
  const days = new Map();
  let cols = null;
  lines.forEach((raw, index) => {
    if (!raw.trim()) return;
    const cells = splitLine(raw, ',');
    const header = cxoneColumns(cells);
    if (header) { cols = header; return; }
    const line = index + 1;
    const cell = (k) => cells[cols[k]] ?? '';
    const person = cleanName(cell('person'));
    if (!person) return errors.push({ line, text: raw, reason: 'no name' });
    const date = parseDate(cell('date'));
    if (!date) return errors.push({ line, text: raw, reason: `can't read the date "${cell('date')}"` });
    const activity = cleanName(cell('activity'));
    if (CXONE_BREAK.test(activity)) return;
    const start = parseTime(cell('start'));
    if (!start) return errors.push({ line, text: raw, reason: `can't read the start time "${cell('start')}"` });
    const end = parseTime(cell('end'));
    if (!end) return errors.push({ line, text: raw, reason: `can't read the end time "${cell('end')}"` });
    const key = `${person.toLowerCase()}|${date}`;
    if (!days.has(key)) days.set(key, { person, date, segments: [] });
    days.get(key).segments.push({ start, end, activity, shift: /shift/i.test(cell('kind')) });
  });
  const shifts = [...days.values()].map(({ person, date, segments }) => {
    // A shift is named by its own activities, not a meeting inside it; a day of
    // other activities only, such as a whole day of leave, is named by those.
    const naming = segments.some((s) => s.shift) ? segments.filter((s) => s.shift) : segments;
    const types = [...new Set(naming.map((s) => s.activity).filter((a) => a && !CXONE_NO_TYPE.test(a)).map(cxoneTypeName))];
    return {
      id: newId(), person, date, start: segments[0].start, end: segments.at(-1).end,
      type: types.join(' / '), off: false,
    };
  });
  // The export lists every day a person works, so a day between its first and
  // last date with no rows for someone it names is a day off.
  const dates = [...new Set(shifts.map((s) => s.date))].sort();
  const people = [...new Map(shifts.map((s) => [s.person.toLowerCase(), s.person])).values()];
  for (let date = dates[0]; date && date <= dates.at(-1); date = addDays(date, 1)) {
    for (const person of people) {
      if (!days.has(`${person.toLowerCase()}|${date}`)) {
        shifts.push({ id: newId(), person, date, start: '', end: '', type: '', off: true });
      }
    }
  }
  return { shifts, errors };
}

/**
 * Merges an imported roster into the stored one. For every person the import
 * names, it replaces their shifts on every date the import covers; other
 * dates, and people the import leaves out, keep what they had.
 */
export function replaceCovered(existing, imported) {
  const dates = new Set(imported.map((s) => s.date));
  const people = new Set(imported.map((s) => s.person.toLowerCase()));
  const kept = existing.filter((s) => !(dates.has(s.date) && people.has(s.person.toLowerCase())));
  return [...kept, ...imported];
}

export function summarise(shifts) {
  const people = [...new Set(shifts.map((s) => s.person))];
  const dates = [...new Set(shifts.map((s) => s.date))].sort();
  const offs = shifts.filter((s) => s.off).length;
  return { people, dates, first: dates[0], last: dates.at(-1), count: shifts.length - offs, offs };
}

export function samePerson(a, b) {
  return Boolean(a) && Boolean(b) && cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
}

export function peopleIn(shifts) {
  const seen = new Map();
  for (const s of shifts) {
    const key = s.person.toLowerCase();
    if (!seen.has(key)) seen.set(key, s.person);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function shiftsOn(shifts, person, date) {
  return shifts
    .filter((s) => s.date === date && samePerson(s.person, person))
    .sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || a.start.localeCompare(b.start));
}

/** Local Date objects for a shift's start and end; an end at or before the start is the next day. */
export function shiftTimes(shift) {
  const at = (date, hhmm) => {
    const d = fromIso(date);
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  };
  const start = at(shift.date, shift.start);
  const end = at(shift.end <= shift.start ? addDays(shift.date, 1) : shift.date, shift.end);
  return { start, end };
}

/** The person's shift on now, or else their next one; null when the roster has none ahead. */
export function nextShift(shifts, person, now = new Date()) {
  const upcoming = shifts
    .filter((s) => !s.off && samePerson(s.person, person))
    .map((s) => ({ shift: s, ...shiftTimes(s) }))
    .filter((s) => s.end > now)
    .sort((a, b) => a.start - b.start);
  if (!upcoming.length) return null;
  const { shift, start } = upcoming[0];
  return { shift, now: start <= now };
}

/**
 * The colour family of a shift's box, from its type: 'outbound' (yellow),
 * 'chat' (orange) or 'leave' (purple), as the roster's owner asked; '' for
 * any other type.
 */
export function typeColour(type) {
  if (/\b(outbound|ob)\b/i.test(type)) return 'outbound';
  if (/\blive ?chat\b/i.test(type)) return 'chat';
  if (/\b(personal|annual) leave\b/i.test(type)) return 'leave';
  return '';
}
