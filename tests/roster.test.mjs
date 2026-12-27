// Covers the roster rules from the approved plan: Update roster reads pasted
// text or CSV (person, date, start, end, type) and replaces only the dates it
// covers; week boxes read like 9am – 5:30pm and month boxes like 9–5:30; the
// type is the shift's note as written; a Next shift line shows the next shift.
// Every name below is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRange, formatShortRange, nextShift, parseRoster, parseTime, replaceCovered, typeColour,
} from '../web/js/roster.js';

const strip = ({ id, ...rest }) => rest;

test('reads a pasted CSV in person, date, start, end, type order', () => {
  const { shifts, errors } = parseRoster([
    'Alex Rivera, 28/12/2026, 9am, 5:30pm, Live chat',
    'Alex Rivera, 29/12/2026, 11:00, 19:30, Outbound',
    'Alex Rivera, 30/12/2026, 9:00 am, 5:30 pm,',
    'Alex Rivera, 31/12/2026, off',
  ].join('\n'));
  assert.deepEqual(errors, []);
  assert.deepEqual(shifts.map(strip), [
    { person: 'Alex Rivera', date: '2026-12-28', start: '09:00', end: '17:30', type: 'Live chat', off: false },
    { person: 'Alex Rivera', date: '2026-12-29', start: '11:00', end: '19:30', type: 'Outbound', off: false },
    { person: 'Alex Rivera', date: '2026-12-30', start: '09:00', end: '17:30', type: '', off: false },
    { person: 'Alex Rivera', date: '2026-12-31', start: '', end: '', type: '', off: true },
  ]);
});

test('reads tab-separated text copied from a spreadsheet, with a header in another order', () => {
  const { shifts, errors } = parseRoster([
    'Date\tName\tType\tStart\tEnd',
    'Mon 28 Dec 2026\tPriya Nair\tTeam meeting\t12pm\t8:30pm',
  ].join('\r\n'));
  assert.deepEqual(errors, []);
  assert.deepEqual(shifts.map(strip), [
    { person: 'Priya Nair', date: '2026-12-28', start: '12:00', end: '20:30', type: 'Team meeting', off: false },
  ]);
});

test('keeps quoted CSV cells whole and keeps any other note as written', () => {
  const { shifts } = parseRoster('"Okafor, Sam",2026-12-28,9am,5:30pm,"Coaching, room 2"');
  assert.equal(shifts[0].person, 'Okafor, Sam');
  assert.equal(shifts[0].type, 'Coaching, room 2');
});

test('skips lines it cannot read and says why', () => {
  const { shifts, errors } = parseRoster([
    'Nina Chen, 31/02/2026, 9am, 5pm, Live chat',
    'Nina Chen, 28/12/2026, soon, 5pm',
    'Nina Chen, 28/12/2026, 9am, 5pm',
  ].join('\n'));
  assert.equal(shifts.length, 1);
  assert.deepEqual(errors.map((e) => [e.line, e.reason]), [
    [1, 'can\'t read the date "31/02/2026"'],
    [2, 'can\'t read the start time "soon"'],
  ]);
});

test('parseTime reads 12-hour and 24-hour times', () => {
  assert.equal(parseTime('12am'), '00:00');
  assert.equal(parseTime('12:30pm'), '12:30');
  assert.equal(parseTime('7 AM'), '07:00');
  assert.equal(parseTime('0930'), '09:30');
  assert.equal(parseTime('13pm'), null);
});

test('formats week boxes as 9am – 5:30pm and month boxes as 9–5:30', () => {
  assert.equal(formatRange('09:00', '17:30'), '9am – 5:30pm');
  assert.equal(formatRange('12:00', '20:30'), '12pm – 8:30pm');
  assert.equal(formatShortRange('09:00', '17:30'), '9–5:30');
  assert.equal(formatShortRange('11:00', '19:30'), '11–7:30');
});

test('replaces only the covered dates, for the people the import names', () => {
  const existing = parseRoster([
    'Alex Rivera, 27/12/2026, 9am, 5pm',
    'Alex Rivera, 28/12/2026, 9am, 5pm, Live chat',
    'Priya Nair, 28/12/2026, 12pm, 8:30pm',
  ].join('\n')).shifts;
  const imported = parseRoster('Alex Rivera, 28/12/2026, 11am, 7:30pm, Outbound').shifts;
  const merged = replaceCovered(existing, imported).map(strip);
  assert.deepEqual(merged, [
    { person: 'Alex Rivera', date: '2026-12-27', start: '09:00', end: '17:00', type: '', off: false },
    { person: 'Priya Nair', date: '2026-12-28', start: '12:00', end: '20:30', type: '', off: false },
    { person: 'Alex Rivera', date: '2026-12-28', start: '11:00', end: '19:30', type: 'Outbound', off: false },
  ]);
});

test('Next shift is the shift on now, then the next one, skipping days off and other people', () => {
  const shifts = parseRoster([
    'Casey Hart, 28/12/2026, 9am, 5:30pm, Live chat',
    'Casey Hart, 29/12/2026, off',
    'Alex Rivera, 30/12/2026, 7am, 3:30pm',
    'Casey Hart, 30/12/2026, 11am, 7:30pm, Outbound',
  ].join('\n')).shifts;
  const during = nextShift(shifts, 'casey hart', new Date(2026, 11, 28, 10, 0));
  assert.equal(during.now, true);
  assert.equal(during.shift.date, '2026-12-28');
  const after = nextShift(shifts, 'Casey Hart', new Date(2026, 11, 28, 18, 0));
  assert.equal(after.now, false);
  assert.equal(after.shift.date, '2026-12-30');
  assert.equal(after.shift.type, 'Outbound');
  assert.equal(nextShift(shifts, 'Casey Hart', new Date(2026, 11, 31)), null);
});

test('an overnight shift ends the next day, so it is still on after midnight', () => {
  const shifts = parseRoster('Jordan Blake, 28/12/2026, 10pm, 6am').shifts;
  const next = nextShift(shifts, 'Jordan Blake', new Date(2026, 11, 29, 2, 0));
  assert.equal(next.now, true);
});

// The roster comes from CXone Schedule Manager's Export (SU Schedule),
// read as start, end and the shift's type. This made-up file copies the
// export's real columns and segment layout: a shift split around Lunch, the
// Open (Default) activity for no particular type, a meeting inside a shift and
// a whole day of leave.
const CXONE_EXPORT = [
  'Agent Name,Time zone,Scheduled Date,Type,Activity Code,Start Time,End Time,Paid Hours,Duration,Comments',
  'Casey Hart,Australia/Sydney,2026-12-29,Activity/Shift,Live Chat,09:00AM,01:30PM,04:30,04:30,',
  'Casey Hart,Australia/Sydney,2026-12-29,Activity,Lunch,01:30PM,02:10PM,00:00,00:40,',
  'Casey Hart,Australia/Sydney,2026-12-29,Activity/Shift,Live Chat,02:10PM,05:00PM,02:50,02:50,',
  'Casey Hart,Australia/Sydney,2026-12-30,Activity/Shift,Outbound,11:00AM,02:00PM,03:00,03:00,',
  'Casey Hart,Australia/Sydney,2026-12-30,Activity,Team Meeting,02:00PM,03:00PM,01:00,01:00,',
  'Casey Hart,Australia/Sydney,2026-12-30,Activity/Shift,Outbound,03:00PM,07:30PM,04:30,04:30,',
  'Alex Rivera,Australia/Sydney,2026-12-29,Activity/Shift,Open (Default),09:00AM,12:30PM,03:30,03:30,',
  'Alex Rivera,Australia/Sydney,2026-12-29,Activity,Lunch,12:30PM,01:10PM,00:00,00:40,',
  'Alex Rivera,Australia/Sydney,2026-12-29,Activity/Shift,Open (Default),01:10PM,05:00PM,03:50,03:50,',
  'Priya Nair,Australia/Sydney,2026-12-31,Activity,Annual Leave,09:00AM,05:00PM,08:00,08:00,',
  'Priya Nair,Australia/Sydney,2027-01-02,Activity/Shift,Live Chat,10:00PM,06:00AM,08:00,08:00,',
].join('\r\n');

test('reads a CXone Schedule Manager export as one shift per person per day', () => {
  const { shifts, errors } = parseRoster(CXONE_EXPORT);
  assert.deepEqual(errors, []);
  assert.deepEqual(shifts.filter((s) => !s.off).map(strip), [
    { person: 'Casey Hart', date: '2026-12-29', start: '09:00', end: '17:00', type: 'Live Chat', off: false },
    { person: 'Casey Hart', date: '2026-12-30', start: '11:00', end: '19:30', type: 'Outbound', off: false },
    { person: 'Alex Rivera', date: '2026-12-29', start: '09:00', end: '17:00', type: '', off: false },
    { person: 'Priya Nair', date: '2026-12-31', start: '09:00', end: '17:00', type: 'Annual Leave', off: false },
    { person: 'Priya Nair', date: '2027-01-02', start: '22:00', end: '06:00', type: 'Live Chat', off: false },
  ]);
});

test('a CXone export day with no rows for a person it names, inside its dates, is a day off', () => {
  const offs = parseRoster(CXONE_EXPORT).shifts.filter((s) => s.off).map((s) => `${s.person} ${s.date}`);
  assert.deepEqual(offs, [
    'Priya Nair 2026-12-29',
    'Alex Rivera 2026-12-30', 'Priya Nair 2026-12-30',
    'Casey Hart 2026-12-31', 'Alex Rivera 2026-12-31',
    'Casey Hart 2027-01-01', 'Alex Rivera 2027-01-01', 'Priya Nair 2027-01-01',
    'Casey Hart 2027-01-02', 'Alex Rivera 2027-01-02',
  ]);
});

test('a CXone export row it cannot read is skipped with its line number', () => {
  const { shifts, errors } = parseRoster([
    CXONE_EXPORT.split('\r\n')[0],
    'Casey Hart,Australia/Sydney,2026-12-29,Activity/Shift,Live Chat,09:00AM,later,04:30,04:30,',
    'Casey Hart,Australia/Sydney,2026-12-30,Activity/Shift,Live Chat,09:00AM,05:00PM,08:00,08:00,',
  ].join('\n'));
  assert.equal(shifts.length, 1);
  assert.deepEqual(errors.map((e) => [e.line, e.reason]), [[2, 'can\'t read the end time "later"']]);
});

// The roster's owner asked for CXone's long activity names to show as Live
// Chat, Outbound, Personal Leave and Annual Leave; any other stays as written.
test('a CXone activity holding one of the short names shows as that name', () => {
  const { shifts } = parseRoster([
    CXONE_EXPORT.split('\r\n')[0],
    'Casey Hart,Australia/Sydney,2027-01-04,Activity/Shift,Live Chat and Phone Support Shift,09:00AM,05:00PM,08:00,08:00,',
    'Casey Hart,Australia/Sydney,2027-01-05,Activity/Shift,Outbound Calls Shift,09:00AM,05:00PM,08:00,08:00,',
    'Casey Hart,Australia/Sydney,2027-01-06,Activity,Personal Leave,09:00AM,05:00PM,08:00,08:00,',
    'Casey Hart,Australia/Sydney,2027-01-07,Activity,Annual Leave (Half Day),09:00AM,01:00PM,04:00,04:00,',
    'Casey Hart,Australia/Sydney,2027-01-08,Activity,Training Day,09:00AM,05:00PM,08:00,08:00,',
    'Casey Hart,Australia/Sydney,2027-01-09,Activity/Shift,Outbound and Live Chat Shift,09:00AM,05:00PM,08:00,08:00,',
  ].join('\n'));
  assert.deepEqual(shifts.map((s) => s.type), [
    'Live Chat', 'Outbound', 'Personal Leave', 'Annual Leave', 'Training Day', 'Outbound',
  ]);
});

// The roster's owner asked for Outbound (OB) boxes yellow, Live Chat orange,
// and Personal and Annual Leave purple; other types keep the plain box.
test('typeColour gives Outbound, Live Chat and leave their own colour', () => {
  assert.deepEqual(
    ['Outbound', 'OB', 'Live Chat', 'Live chat', 'Personal Leave', 'Annual Leave', 'Training Day', ''].map(typeColour),
    ['outbound', 'outbound', 'chat', 'chat', 'leave', 'leave', '', ''],
  );
});
