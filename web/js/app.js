import {
  addDays, addMonths, dayName, dayNumber, longDate, monthLabel, monthWeeks,
  sameMonth, shortDate, todayIso, weekDays, weekLabel, weekStart,
} from './dates.js';
import {
  cleanName, formatRange, formatShortRange, newId, nextShift, parseRoster,
  peopleIn, replaceCovered, samePerson, shiftsOn, summarise, typeColour,
} from './roster.js';
import * as store from './store.js';
import { DEMO_ME, demoRoster, holdsMadeUp, isMadeUp } from './demo.js';

// The view used last, kept when Week or Month is tapped. The key is not 'view':
// the app opened on the week when it wrote that one, so a week kept there may
// only be the old default tapped back to, and would hide the month.
const LAST_VIEW = 'lastView';

const state = {
  shifts: [],
  me: null,
  picks: [],
  view: 'month',
  anchor: todayIso(),
  monthPerson: null,
  pending: null,
};

const $ = (id) => document.getElementById(id);

/** Builds an element; props starting with 'on' are listeners, the rest attributes. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Me first, then the picked colleagues still worth showing. */
function rowPeople() {
  const people = state.me ? [state.me] : [];
  for (const p of state.picks) if (!people.some((q) => samePerson(q, p))) people.push(p);
  return people;
}

function initials(name) {
  const parts = name.split(' ').filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : name.slice(0, 2)).toUpperCase();
}

/** Short row labels for narrow screens; falls back to first names when initials clash. */
function shortLabels(people) {
  const labels = people.map(initials);
  return labels.map((l, i) => (labels.indexOf(l) !== labels.lastIndexOf(l) ? people[i].split(' ')[0] : l));
}

function shiftBox(shift, short) {
  if (shift.off) return h('span', { class: 'box off' }, 'off');
  const colour = typeColour(shift.type);
  return h('span', { class: colour ? `box ${colour}` : 'box' },
    h('span', { class: 'time' }, short ? formatShortRange(shift.start, shift.end) : formatRange(shift.start, shift.end)),
    shift.type ? h('span', { class: 'type' }, shift.type) : null);
}

// ---------- rendering ----------

function render() {
  for (const b of document.querySelectorAll('.switch button')) {
    b.setAttribute('aria-pressed', String(b.dataset.view === state.view));
  }
  renderNext();
  const view = $('view');
  view.replaceChildren();
  if (!state.shifts.length) return view.append(emptyState());
  if (!state.me) view.append(whoAreYou());
  if (state.view === 'week') view.append(...weekView());
  else view.append(...monthView());
  if (state.view === 'week') scrollToToday();
}

function renderNext() {
  const el = $('next-shift');
  if (!state.me || !state.shifts.length) { el.hidden = true; return; }
  el.hidden = false;
  const next = nextShift(state.shifts, state.me, new Date());
  if (!next) { el.replaceChildren(h('b', {}, 'Next shift'), ' · none in the roster yet'); return; }
  const { shift, now } = next;
  el.replaceChildren(
    h('b', {}, now ? 'On now' : 'Next shift'),
    ` · ${shortDate(shift.date)} · ${formatRange(shift.start, shift.end)}`,
    shift.type ? ` · ${shift.type}` : '',
  );
}

function emptyState() {
  return h('section', { class: 'empty' },
    h('h2', {}, 'No roster yet'),
    h('p', {}, 'Choose the Schedule Manager export from CXone in Update roster, or try the app with a made-up one first.'),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'primary', onclick: openRoster }, 'Update roster'),
      h('button', { type: 'button', id: 'try-demo', onclick: loadDemo }, 'Try a made-up roster')));
}

function whoAreYou() {
  return h('section', { class: 'notice' },
    h('span', {}, 'Which name in the roster is you? The app opens on you.'),
    h('button', { type: 'button', class: 'primary', onclick: chooseMe }, 'Choose your name'));
}

function navBar(label, step) {
  return h('nav', { class: 'nav', 'aria-label': 'Move' },
    h('button', { type: 'button', class: 'quiet icon', 'aria-label': 'Previous', onclick: () => step(-1) }, '‹'),
    h('button', { type: 'button', class: 'nav-label', title: 'Back to today', onclick: () => { state.anchor = todayIso(); render(); } }, label),
    h('button', { type: 'button', class: 'quiet icon', 'aria-label': 'Next', onclick: () => step(1) }, '›'));
}

function peopleChips() {
  const chips = rowPeople().map((p) =>
    h('span', { class: `chip${samePerson(p, state.me) ? ' me' : ''}` },
      samePerson(p, state.me) ? `${p} · you` : p,
      samePerson(p, state.me) ? null
        : h('button', { type: 'button', class: 'chip-x', 'aria-label': `Remove ${p}`, onclick: () => togglePick(p) }, '×')));
  return h('div', { class: 'chips' }, ...chips,
    h('button', { type: 'button', id: 'add-colleague', class: 'chip add', onclick: openPicker }, '+ Add colleague'));
}

function weekView() {
  const start = weekStart(state.anchor);
  const days = weekDays(start);
  const today = todayIso();
  const people = rowPeople();
  const labels = shortLabels(people);
  const grid = h('div', { class: 'grid', role: 'table', 'aria-label': `Shifts, ${weekLabel(start)}` });
  grid.append(h('div', { class: 'corner', role: 'columnheader' }));
  for (const d of days) {
    grid.append(h('div', { class: `dayhead${d === today ? ' today' : ''}`, role: 'columnheader', 'data-date': d },
      h('span', { class: 'dname' }, dayName(d)), h('span', { class: 'dnum' }, dayNumber(d))));
  }
  people.forEach((person, i) => {
    grid.append(h('div', { class: `rowhead${samePerson(person, state.me) ? ' me' : ''}`, role: 'rowheader', title: person, 'aria-label': person },
      labels[i]));
    for (const d of days) {
      const list = shiftsOn(state.shifts, person, d);
      grid.append(h('button', {
        type: 'button',
        class: `cell${d === today ? ' today' : ''}`,
        'data-person': person,
        'data-date': d,
        'aria-label': `${person}, ${shortDate(d)}`,
        onclick: () => (list.length === 1 ? openEdit(list[0]) : list.length ? openDay(d) : openEdit({ person, date: d })),
      }, ...list.map((s) => shiftBox(s, false))));
    }
  });
  const hidden = days.slice(5).map((d) => `${dayName(d)} ${dayNumber(d)}`).join(', ');
  return [
    peopleChips(),
    navBar(weekLabel(start), (n) => { state.anchor = addDays(start, 7 * n); render(); }),
    h('div', { class: 'grid-scroll', id: 'week-scroll' }, grid),
    h('p', { class: 'swipe-hint muted' }, `${hidden}: swipe left`),
  ];
}

function scrollToToday() {
  const scroller = $('week-scroll');
  const head = scroller?.querySelector('.dayhead.today');
  if (!head) return;
  const nameW = scroller.querySelector('.corner').offsetWidth;
  // Measured from the scroller's own edge: offsetLeft counts from the centred
  // body instead, which would scroll every week past today.
  const left = head.getBoundingClientRect().left - scroller.getBoundingClientRect().left - scroller.clientLeft + scroller.scrollLeft;
  const overflow = left + head.offsetWidth - scroller.clientWidth;
  if (overflow > 0) scroller.scrollLeft = left - nameW;
}

function monthView() {
  const person = state.monthPerson ?? state.me ?? rowPeople()[0] ?? peopleIn(state.shifts)[0];
  const weeks = monthWeeks(state.anchor);
  const today = todayIso();
  const month = h('div', { class: 'month', role: 'table', 'aria-label': `${person}, ${monthLabel(state.anchor)}` });
  for (const week of weeks) {
    month.append(h('div', { class: 'mhead', role: 'row' }, ...week.map((d) =>
      h('div', { class: `mday${sameMonth(d, state.anchor) ? '' : ' outside'}${d === today ? ' today' : ''}`, role: 'columnheader' },
        h('span', { class: 'dname' }, dayName(d)), h('span', { class: 'dnum' }, dayNumber(d))))));
    month.append(h('div', { class: 'mrow', role: 'row' }, ...week.map((d) =>
      h('button', {
        type: 'button',
        class: `mcell${sameMonth(d, state.anchor) ? '' : ' outside'}${d === today ? ' today' : ''}`,
        'data-date': d,
        'aria-label': `${shortDate(d)}, everyone`,
        onclick: () => openDay(d),
      }, ...shiftsOn(state.shifts, person, d).map((s) => shiftBox(s, true))))));
  }
  return [
    h('div', { class: 'month-person' },
      h('button', { type: 'button', id: 'month-person', class: 'chip me', onclick: chooseMonthPerson },
        samePerson(person, state.me) ? `${person} · you ▾` : `${person} ▾`)),
    navBar(monthLabel(state.anchor), (n) => { state.anchor = addMonths(state.anchor, n); render(); }),
    month,
    h('p', { class: 'muted hint' }, 'Tap a day to see everyone you picked.'),
  ];
}

// ---------- dialogs ----------

function openSheet(id) {
  const d = $(id);
  if (!d.open) d.showModal();
  return d;
}

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

function openDay(date) {
  $('day-title').textContent = longDate(date);
  const people = rowPeople().length ? rowPeople() : peopleIn(state.shifts);
  $('day-list').replaceChildren(...people.map((person) => {
    const list = shiftsOn(state.shifts, person, date);
    return h('li', {},
      h('span', { class: 'who' }, samePerson(person, state.me) ? `${person} · you` : person),
      h('span', { class: 'what' },
        ...(list.length ? list.map((s) => h('button', { type: 'button', class: 'box-btn', onclick: () => openEdit(s) }, shiftBox(s, false)))
          : [h('button', { type: 'button', class: 'box-btn blank', onclick: () => openEdit({ person, date }) }, 'not rostered · add')])));
  }));
  openSheet('day-dialog');
}

let editing = null;

function openEdit(shift) {
  editing = shift;
  const isNew = !shift.id;
  $('edit-title').textContent = isNew ? 'Add shift' : 'Edit shift';
  $('edit-who').textContent = `${shift.person} · ${longDate(shift.date)}`;
  $('edit-off').checked = Boolean(shift.off);
  $('edit-start').value = shift.start || '';
  $('edit-end').value = shift.end || '';
  $('edit-type').value = shift.type || '';
  $('edit-delete').hidden = isNew;
  $('edit-error').hidden = true;
  syncOff();
  const types = [...new Set(state.shifts.map((s) => s.type).filter(Boolean))].sort();
  $('type-options').replaceChildren(...types.map((t) => h('option', { value: t })));
  openSheet('edit-dialog');
}

function syncOff() {
  const off = $('edit-off').checked;
  for (const id of ['edit-start', 'edit-end', 'edit-type']) $(id).disabled = off;
}
$('edit-off').addEventListener('change', syncOff);

$('edit-save').addEventListener('click', async () => {
  const off = $('edit-off').checked;
  const start = $('edit-start').value;
  const end = $('edit-end').value;
  if (!off && (!start || !end)) {
    $('edit-error').textContent = 'Give a start and an end, or tick Day off.';
    $('edit-error').hidden = false;
    return;
  }
  const shift = {
    id: editing.id ?? newId(),
    person: editing.person,
    date: editing.date,
    start: off ? '' : start,
    end: off ? '' : end,
    type: off ? '' : cleanName($('edit-type').value),
    off,
  };
  await store.putShift(shift);
  state.shifts = [...state.shifts.filter((s) => s.id !== shift.id), shift];
  $('edit-dialog').close();
  refreshDay(shift.date);
  render();
});

$('edit-delete').addEventListener('click', async () => {
  await store.deleteShift(editing.id);
  state.shifts = state.shifts.filter((s) => s.id !== editing.id);
  $('edit-dialog').close();
  refreshDay(editing.date);
  render();
});

function refreshDay(date) {
  if ($('day-dialog').open) openDay(date);
}

// Colleague picker: every name in the roster but yours, with search.
function openPicker() {
  $('picker-search').value = '';
  renderPicker();
  openSheet('picker-dialog');
  $('picker-search').focus();
}

function renderPicker() {
  const q = $('picker-search').value.trim().toLowerCase();
  const names = peopleIn(state.shifts).filter((p) => !samePerson(p, state.me) && p.toLowerCase().includes(q));
  $('picker-list').replaceChildren(...(names.length ? names.map((p) => {
    const checked = state.picks.some((x) => samePerson(x, p));
    return h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked, onchange: () => togglePick(p) }), p));
  }) : [h('li', { class: 'muted' }, q ? 'No name matches.' : 'The roster has no colleagues yet.')]));
}
$('picker-search').addEventListener('input', renderPicker);

async function togglePick(person) {
  state.picks = state.picks.some((p) => samePerson(p, person))
    ? state.picks.filter((p) => !samePerson(p, person))
    : [...state.picks, person];
  await store.setSetting('picks', state.picks);
  render();
}

// One-person chooser, used for "who are you" and the month view's name button.
let personChosen = null;

function choosePerson({ title, hint, allowNew, names }, onChosen) {
  personChosen = onChosen;
  $('person-title').textContent = title;
  $('person-hint').textContent = hint ?? '';
  $('person-hint').hidden = !hint;
  $('person-search').value = '';
  const render = () => {
    const q = cleanName($('person-search').value);
    const matches = names.filter((p) => p.toLowerCase().includes(q.toLowerCase()));
    const items = matches.map((p) => h('li', {}, h('button', { type: 'button', onclick: () => pick(p) }, p)));
    if (allowNew && q && !names.some((p) => samePerson(p, q))) {
      items.push(h('li', {}, h('button', { type: 'button', onclick: () => pick(q) }, `Use “${q}”`)));
    }
    $('person-list').replaceChildren(...items);
  };
  const pick = async (name) => { $('person-dialog').close(); await personChosen(name); };
  $('person-search').oninput = render;
  render();
  openSheet('person-dialog');
}

function chooseMe() {
  choosePerson({
    title: 'Which name is you?',
    hint: 'Pick your name as the roster writes it. It is kept on this device only.',
    allowNew: true,
    names: peopleIn(state.shifts),
  }, async (name) => {
    state.me = name;
    state.monthPerson = null;
    state.picks = state.picks.filter((p) => !samePerson(p, name));
    await store.setSetting('me', name);
    await store.setSetting('picks', state.picks);
    $('settings-me').textContent = name;
    render();
  });
}

function chooseMonthPerson() {
  const names = rowPeople();
  for (const p of peopleIn(state.shifts)) if (!names.some((q) => samePerson(q, p))) names.push(p);
  choosePerson({ title: 'Show whose month?', names }, (name) => {
    state.monthPerson = samePerson(name, state.me) ? null : name;
    render();
  });
}

// Update roster: read, preview, then replace only the dates it covers.
function openRoster() {
  $('roster-text').value = '';
  $('roster-file').value = '';
  $('roster-preview').hidden = true;
  $('roster-save').hidden = true;
  state.pending = null;
  openSheet('roster-dialog');
}

$('roster-file').addEventListener('change', async () => {
  const file = $('roster-file').files[0];
  if (!file) return;
  $('roster-text').value = await file.text();
  previewRoster();
});
$('roster-text').addEventListener('input', () => { $('roster-save').hidden = true; state.pending = null; });
$('roster-preview-btn').addEventListener('click', previewRoster);

function previewRoster() {
  const { shifts, errors } = parseRoster($('roster-text').value);
  const box = $('roster-preview');
  box.hidden = false;
  state.pending = shifts.length ? shifts : null;
  $('roster-save').hidden = !shifts.length;
  if (!shifts.length) {
    box.replaceChildren(h('p', { class: 'error' }, errors.length ? 'No line could be read.' : 'Paste a roster first.'),
      ...errorList(errors));
    return;
  }
  const sum = summarise(shifts);
  const rows = [...shifts].sort((a, b) => a.date.localeCompare(b.date) || a.person.localeCompare(b.person));
  box.replaceChildren(
    h('p', { class: 'summary' },
      `${sum.count} ${sum.count === 1 ? 'shift' : 'shifts'}${sum.offs ? ` and ${sum.offs} ${sum.offs === 1 ? 'day' : 'days'} off` : ''} for ${sum.people.length} ${sum.people.length === 1 ? 'person' : 'people'}, `,
      `${shortDate(sum.first)} to ${shortDate(sum.last)} (${sum.dates.length} ${sum.dates.length === 1 ? 'day' : 'days'}).`),
    h('p', { class: 'muted' }, 'Saving replaces these people’s shifts on these dates only. Other dates stay as they are.'),
    h('div', { class: 'preview-table' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Person'), h('th', {}, 'Shift'), h('th', {}, 'Type'))),
      h('tbody', {}, ...rows.map((s) => h('tr', {},
        h('td', {}, shortDate(s.date)), h('td', {}, s.person),
        h('td', {}, s.off ? 'off' : formatRange(s.start, s.end)), h('td', {}, s.type))))))
    , ...errorList(errors));
}

function errorList(errors) {
  if (!errors.length) return [];
  return [h('details', { class: 'errors', open: true },
    h('summary', {}, `${errors.length} ${errors.length === 1 ? 'line' : 'lines'} skipped`),
    h('ul', {}, ...errors.map((e) => h('li', {}, `Line ${e.line}: ${e.reason}`))))];
}

$('roster-save').addEventListener('click', async () => {
  if (!state.pending) return;
  await saveRoster(state.pending);
  const first = summarise(state.pending).first;
  state.pending = null;
  $('roster-dialog').close();
  if (first && !state.shifts.some((s) => s.date === state.anchor)) state.anchor = first;
  render();
  if (!state.me) chooseMe();
});

/**
 * Saves a roster from CXone or Update roster over the stored one. On a device
 * that tried the made-up roster, that roster goes first and whole: every shift
 * of its people, and its names among you and the picks, unless the saved
 * roster names them too.
 */
async function saveRoster(imported) {
  const clearing = holdsMadeUp(state.shifts);
  const merged = replaceCovered(clearing ? state.shifts.filter((s) => !isMadeUp(s.person)) : state.shifts, imported);
  await store.saveAllShifts(merged);
  state.shifts = merged;
  if (!clearing) return;
  const real = (name) => !isMadeUp(name) || imported.some((s) => samePerson(s.person, name));
  state.picks = state.picks.filter(real);
  state.monthPerson = null;
  await store.setSetting('picks', state.picks);
  if (state.me && !real(state.me)) {
    state.me = null;
    await store.setSetting('me', null);
  }
}

async function loadDemo() {
  const shifts = demoRoster(todayIso());
  await store.saveAllShifts(replaceCovered(state.shifts, shifts));
  state.shifts = await store.loadShifts();
  if (!state.me) { state.me = DEMO_ME; await store.setSetting('me', DEMO_ME); }
  if (!state.picks.length) { state.picks = ['Alex Rivera', 'Priya Nair']; await store.setSetting('picks', state.picks); }
  $('settings-me').textContent = state.me;
  render();
}

// Settings
$('open-settings').addEventListener('click', () => {
  $('settings-me').textContent = state.me ?? 'Not chosen yet';
  openSheet('settings-dialog');
});
$('settings-me').addEventListener('click', () => { $('settings-dialog').close(); chooseMe(); });
$('settings-erase').addEventListener('click', async () => {
  if (!confirm('Erase the roster, your name and your picks from this device?')) return;
  await store.eraseEverything();
  Object.assign(state, { shifts: [], me: null, picks: [], monthPerson: null });
  $('settings-dialog').close();
  render();
});

$('open-roster').addEventListener('click', openRoster);

for (const b of document.querySelectorAll('.switch button')) {
  b.addEventListener('click', async () => {
    state.view = b.dataset.view;
    await store.setSetting(LAST_VIEW, state.view);
    render();
  });
}

async function start() {
  const [shifts, me, picks, view] = await Promise.all([
    store.loadShifts(), store.getSetting('me'), store.getSetting('picks'), store.getSetting(LAST_VIEW),
  ]);
  Object.assign(state, { shifts, me: me ?? null, picks: picks ?? [], view: view ?? state.view });
  render();
  document.body.dataset.ready = 'true';
}

start();

// The service worker only serves the app's own files from cache, so the app
// opens offline; it is skipped where browsers refuse it (plain http off localhost).
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js');
}
