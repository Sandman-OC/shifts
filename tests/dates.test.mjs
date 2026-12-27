// Covers the approved plan's rule that both views run Sunday to Saturday,
// and that ‹ › move a whole week or month.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, monthWeeks, parseDate, weekLabel, weekStart } from '../web/js/dates.js';

test('a week starts on the Sunday on or before the day', () => {
  assert.equal(weekStart('2026-12-26'), '2026-12-20'); // a Saturday
  assert.equal(weekStart('2026-12-27'), '2026-12-27'); // a Sunday
  assert.equal(weekStart('2027-01-01'), '2026-12-27');
});

test('the week label runs Sunday to Saturday across a month end', () => {
  assert.equal(weekLabel('2026-12-27'), 'Sun 27 Dec – Sat 2 Jan');
});

test('December 2026 is five Sunday-to-Saturday weeks, from 29 Nov to 2 Jan', () => {
  const weeks = monthWeeks('2026-12-15');
  assert.equal(weeks.length, 5);
  assert.equal(weeks[0][0], '2026-11-29');
  assert.equal(weeks.at(-1)[6], '2027-01-02');
});

test('weeks stay seven days long across the April daylight-saving change in Sydney', () => {
  // Holds in any time zone; in Australia/Sydney, 5 April 2026 is 25 hours long.
  const weeks = monthWeeks('2026-04-10');
  assert.deepEqual(weeks.map((w) => w[0]), ['2026-03-29', '2026-04-05', '2026-04-12', '2026-04-19', '2026-04-26']);
});

test('moving a month lands on the first of the month', () => {
  assert.equal(addMonths('2026-12-31', 1), '2027-01-01');
  assert.equal(addMonths('2026-03-31', -1), '2026-02-01');
});

test('reads the date formats a roster uses, and refuses impossible dates', () => {
  assert.equal(parseDate('28/12/2026'), '2026-12-28');
  assert.equal(parseDate('28/12/26'), '2026-12-28');
  assert.equal(parseDate('2026-12-28'), '2026-12-28');
  assert.equal(parseDate('Monday, 28 December 2026'), '2026-12-28');
  assert.equal(parseDate('30/02/2026'), null);
});
