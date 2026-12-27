// A made-up roster for trying the app and for its tests and pictures. Every
// name, time and type here is invented; a real roster never goes in this file.

import { addDays, weekStart } from './dates.js';
import { newId, samePerson } from './roster.js';

export const DEMO_ME = 'Casey Hart';

// One week per row, Sunday to Saturday: [start, end, type], or 'off', or null for no entry.
const D = ['09:00', '17:30'];
const L = ['11:00', '19:30'];
const E = ['07:00', '15:30'];
const N = ['12:00', '20:30'];
const PATTERNS = {
  'Casey Hart': [
    ['off', [...D, 'Live chat'], [...D, ''], [...L, 'Outbound'], [...D, 'Live chat'], 'off', 'off'],
    ['off', [...D, 'Live chat'], [...D, ''], 'off', [...L, 'Outbound'], [...D, 'Live chat'], 'off'],
    [[...E, 'Live chat'], 'off', [...D, ''], [...D, 'Outbound'], 'off', [...L, 'Live chat'], 'off'],
  ],
  'Alex Rivera': [
    ['off', [...['08:00', '16:30'], 'Live chat'], [...E, 'Outbound'], 'off', [...E, ''], [...D, 'Live chat'], 'off'],
    [[...D, 'Outbound'], 'off', [...E, 'Live chat'], [...E, 'Live chat'], 'off', [...D, ''], 'off'],
  ],
  'Priya Nair': [
    ['off', 'off', [...N, ''], [...N, 'Live chat'], 'off', [...N, 'Outbound'], [...N, 'Team meeting']],
    [[...N, 'Live chat'], [...N, 'Outbound'], 'off', 'off', [...N, ''], [...N, 'Live chat'], 'off'],
  ],
  'Sam Okafor': [
    [[...D, 'Outbound'], [...D, 'Outbound'], 'off', 'off', [...D, 'Live chat'], [...D, 'Outbound'], [...E, '']],
  ],
  'Nina Chen': [
    ['off', [...L, 'Live chat'], [...L, 'Live chat'], [...L, 'Coaching'], [...L, 'Live chat'], 'off', 'off'],
    ['off', 'off', [...D, 'Live chat'], [...L, 'Outbound'], [...L, 'Live chat'], [...D, ''], 'off'],
  ],
  'Jordan Blake': [
    [[...E, 'Live chat'], [...E, 'Live chat'], [...E, 'Outbound'], 'off', 'off', [...E, 'Live chat'], [...E, '']],
  ],
};

const PEOPLE = Object.keys(PATTERNS);

export const isMadeUp = (name) => PEOPLE.some((p) => samePerson(p, name));

/**
 * Whether these shifts hold the made-up roster. It only ever loads whole, onto
 * an empty roster, so all its people stay in it until a real roster clears it,
 * and no real unit is expected to name all six. It carries no mark of its own
 * because a device that loaded it before this check has none.
 */
export const holdsMadeUp = (shifts) => PEOPLE.every((p) => shifts.some((s) => samePerson(s.person, p)));

/** Shifts for the weeks around today: five weeks back to six weeks ahead; this week is each person's first row. */
export function demoRoster(today) {
  const thisWeek = weekStart(today);
  const shifts = [];
  for (let w = -5; w <= 6; w++) {
    const sunday = addDays(thisWeek, w * 7);
    for (const [person, weeks] of Object.entries(PATTERNS)) {
      const week = weeks[((w % weeks.length) + weeks.length) % weeks.length];
      week.forEach((entry, i) => {
        const date = addDays(sunday, i);
        if (!entry) return;
        if (entry === 'off') {
          shifts.push({ id: newId(), person, date, start: '', end: '', type: '', off: true });
        } else {
          const [start, end, type] = entry;
          shifts.push({ id: newId(), person, date, start, end, type, off: false });
        }
      });
    }
  }
  return shifts;
}
