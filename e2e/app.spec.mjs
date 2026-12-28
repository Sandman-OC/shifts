// End-to-end journeys from the approved Shifts plan, run on a phone-sized and
// a PC-sized screen. The clock is fixed at Monday 28 December 2026, 10am in
// Sydney, and every roster is made up.
import { test, expect } from '@playwright/test';
import { chooseMe, showWeek } from './helpers.mjs';

const MONDAY_10AM = new Date('2026-12-28T10:00:00+11:00');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(MONDAY_10AM);
  await page.goto('./');
  await expect(page.locator('body[data-ready]')).toBeAttached();
  // The app opens on the month (e2e/opening.spec.mjs); these journeys read the week.
  await showWeek(page);
});

const cell = (page, person, date) => page.locator(`.cell[data-person="${person}"][data-date="${date}"]`);

async function loadDemo(page) {
  await page.getByRole('button', { name: 'Try a made-up roster' }).click();
  await expect(page.locator('.rowhead').first()).toBeVisible();
}

async function pasteRoster(page, lines) {
  await page.getByRole('button', { name: 'Update roster' }).first().click();
  await page.getByLabel('Roster', { exact: true }).fill(lines.join('\n'));
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.getByRole('button', { name: 'Replace these dates' }).click();
}

test('the week shows your row first, Sunday to Saturday, start–end and type in each box', async ({ page }) => {
  await loadDemo(page);
  await expect(page.locator('.nav-label')).toHaveText('Sun 27 Dec – Sat 2 Jan');
  await expect(page.locator('.dayhead .dname')).toHaveText(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  await expect(page.locator('.rowhead').nth(0)).toHaveAttribute('title', 'Casey Hart');
  await expect(page.locator('.rowhead').nth(1)).toHaveAttribute('title', 'Alex Rivera');
  await expect(cell(page, 'Casey Hart', '2026-12-28')).toHaveText('9am – 5:30pmLive chat');
  await expect(cell(page, 'Casey Hart', '2026-12-29')).toHaveText('9am – 5:30pm');
  await expect(cell(page, 'Casey Hart', '2026-12-27')).toHaveText('off');
  await expect(page.locator('#next-shift')).toHaveText('On now · Mon 28 Dec · 9am – 5:30pm · Live chat');
});

test('‹ › move a whole week', async ({ page }) => {
  await loadDemo(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.nav-label')).toHaveText('Sun 3 Jan – Sat 9 Jan');
  await page.getByRole('button', { name: 'Previous' }).click();
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.locator('.nav-label')).toHaveText('Sun 20 Dec – Sat 26 Dec');
});

// A PC shows the phone's view, as the habit tracker does, by the owner's ask:
// one column at most 480px wide, five days and a swipe for the rest.
test('the week shows five days and swipes for the rest, on a PC as on a phone', async ({ page }) => {
  await loadDemo(page);
  const scroller = page.locator('#week-scroll');
  const box = await scroller.boundingBox();
  const viewport = page.viewportSize().width;
  expect(box.width).toBeLessThanOrEqual(480 - 2 * 12);
  expect(Math.abs(box.x + box.width / 2 - viewport / 2)).toBeLessThanOrEqual(1);
  const visible = async () => {
    const heads = await page.locator('.dayhead').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    return heads.filter((r) => r.left >= box.x - 1 && r.right <= box.x + box.width + 1).length;
  };
  expect(await visible()).toBe(5);
  // Monday is among the first five days, so the week opens at Sunday.
  await expect(page.locator('.dayhead').first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.swipe-hint')).toHaveText('Fri 1, Sat 2: swipe left');
  await scroller.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await expect.poll(async () => page.locator('.dayhead').last().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return r.right <= document.getElementById('week-scroll').getBoundingClientRect().right + 1;
  })).toBe(true);
});

// From the Shifts plan: the week scrolls to today when today is past the first five days.
test('on a Friday the week opens scrolled to show Friday', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T10:00:00+11:00'));
  await page.reload();
  await loadDemo(page);
  await expect(page.locator('.dayhead[data-date="2027-01-01"]')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.dayhead[data-date="2026-12-27"]')).not.toBeInViewport({ ratio: 1 });
});

test('the colleague picker searches names, adds a row and is remembered', async ({ page }) => {
  await loadDemo(page);
  await page.getByRole('button', { name: '+ Add colleague' }).click();
  await page.getByLabel('Search names').fill('nina');
  const list = page.locator('#picker-list li');
  await expect(list).toHaveText(['Nina Chen']);
  await page.getByLabel('Nina Chen').check();
  await page.locator('#picker-dialog').getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.rowhead').nth(3)).toHaveAttribute('title', 'Nina Chen');
  await page.reload();
  await expect(page.locator('.rowhead')).toHaveCount(4);
  await expect(page.locator('.rowhead').nth(3)).toHaveAttribute('title', 'Nina Chen');
});

test('month view shows one person by weeks of days and boxes, and a tapped day shows everyone picked', async ({ page }) => {
  await loadDemo(page);
  await page.getByRole('button', { name: 'Month' }).click();
  await expect(page.locator('.nav-label')).toHaveText('December 2026');
  await expect(page.locator('#month-person')).toHaveText('Casey Hart · you ▾');
  await expect(page.locator('.mhead')).toHaveCount(5);
  await expect(page.locator('.mhead').first().locator('.dname')).toHaveText(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  await expect(page.locator('.mcell[data-date="2026-12-28"]')).toHaveText('9–5:30Live chat');
  await expect(page.locator('.mcell[data-date="2026-12-30"]')).toHaveText('11–7:30Outbound');

  await page.locator('.mcell[data-date="2026-12-28"]').click();
  await expect(page.locator('#day-title')).toHaveText('Monday 28 December 2026');
  await expect(page.locator('#day-list .who')).toHaveText(['Casey Hart · you', 'Alex Rivera', 'Priya Nair']);
  await expect(page.locator('#day-list li').nth(1)).toContainText('8am – 4:30pmLive chat');
  await page.locator('#day-dialog').getByRole('button', { name: 'Close' }).click();

  await page.locator('#month-person').click();
  await page.locator('#person-list').getByRole('button', { name: 'Alex Rivera' }).click();
  await expect(page.locator('#month-person')).toHaveText('Alex Rivera ▾');
  await expect(page.locator('.mcell[data-date="2026-12-28"]')).toHaveText('8–4:30Live chat');
});

test('Update roster previews a paste and replaces only the dates it covers', async ({ page }) => {
  // Over a pasted roster, as saving one clears the made-up roster whole.
  await pasteRoster(page, [
    'Rowan Ellery, 28/12/2026, 9am, 5:30pm, Live chat',
    'Rowan Ellery, 30/12/2026, 11am, 7:30pm, Outbound',
    'Tess Moreau, 28/12/2026, 8am, 4:30pm, Live chat',
  ]);
  await chooseMe(page, 'Rowan Ellery');
  await page.getByRole('button', { name: '+ Add colleague' }).click();
  await page.locator('#picker-list').getByLabel('Tess Moreau').check();
  await page.locator('#picker-dialog').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Update roster' }).click();
  await page.getByLabel('Roster', { exact: true }).fill([
    'Rowan Ellery, 28/12/2026, 7am, 3:30pm, Outbound',
    'Rowan Ellery, 29/12/2026, off',
    'Rowan Ellery, 30/12/2026, sometime, 5pm',
  ].join('\n'));
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.locator('.preview .summary')).toHaveText('1 shift and 1 day off for 1 person, Mon 28 Dec to Tue 29 Dec (2 days).');
  await expect(page.locator('.errors')).toContainText('Line 3: can\'t read the start time "sometime"');
  await page.getByRole('button', { name: 'Replace these dates' }).click();
  await expect(cell(page, 'Rowan Ellery', '2026-12-28')).toHaveText('7am – 3:30pmOutbound');
  await expect(cell(page, 'Rowan Ellery', '2026-12-29')).toHaveText('off');
  await expect(cell(page, 'Rowan Ellery', '2026-12-30')).toHaveText('11am – 7:30pmOutbound');
  await expect(cell(page, 'Tess Moreau', '2026-12-28')).toHaveText('8am – 4:30pmLive chat');
});

// Asked for once the roster came from CXone: a device that tried the made-up
// roster shows only real names once a roster is saved, in the week and the
// pickers.
test('a roster saved in Update roster clears the made-up one, its people and its picks', async ({ page }) => {
  await loadDemo(page);
  await pasteRoster(page, [
    'person,date,start,end,type',
    'Rowan Ellery,28/12/2026,9am,5:30pm,Live chat',
    'Tess Moreau,28/12/2026,11am,7:30pm,',
  ]);
  await expect(page.getByRole('dialog', { name: 'Which name is you?' }).locator('#person-list li'))
    .toHaveText(['Rowan Ellery', 'Tess Moreau']);
  await chooseMe(page, 'Tess Moreau');
  await page.reload();
  await expect(page.locator('body[data-ready]')).toBeAttached();
  await expect(page.locator('.rowhead')).toHaveCount(1);
  await page.getByRole('button', { name: '+ Add colleague' }).click();
  await expect(page.locator('#picker-list li')).toHaveText(['Rowan Ellery']);
});

// The roster arrives as CXone Schedule Manager's Export (SU Schedule): one row
// per segment of a day, split around Lunch. This made-up file copies its columns.
const CXONE_EXPORT = [
  'Agent Name,Time zone,Scheduled Date,Type,Activity Code,Start Time,End Time,Paid Hours,Duration,Comments',
  'Casey Hart,Australia/Sydney,2026-12-28,Activity/Shift,Live Chat and Phone Support Shift,09:00AM,01:30PM,04:30,04:30,',
  'Casey Hart,Australia/Sydney,2026-12-28,Activity,Lunch,01:30PM,02:10PM,00:00,00:40,',
  'Casey Hart,Australia/Sydney,2026-12-28,Activity/Shift,Live Chat and Phone Support Shift,02:10PM,05:00PM,02:50,02:50,',
  'Casey Hart,Australia/Sydney,2026-12-31,Activity/Shift,Outbound,10:00AM,06:30PM,08:30,08:30,',
  'Alex Rivera,Australia/Sydney,2026-12-28,Activity/Shift,Open (Default),09:00AM,12:30PM,03:30,03:30,',
  'Alex Rivera,Australia/Sydney,2026-12-28,Activity,Lunch,12:30PM,01:10PM,00:00,00:40,',
  'Alex Rivera,Australia/Sydney,2026-12-28,Activity/Shift,Open (Default),01:10PM,05:00PM,03:50,03:50,',
  'Alex Rivera,Australia/Sydney,2026-12-29,Activity,Annual Leave,09:00AM,05:00PM,08:00,08:00,',
].join('\r\n');

test('Update roster reads a CXone Schedule Manager export file without sending anything', async ({ page }) => {
  await loadDemo(page);
  const outside = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:')) outside.push(r.url()); });
  await page.getByRole('button', { name: 'Update roster' }).click();
  await page.locator('#roster-file').setInputFiles({
    name: 'schedule-export.csv', mimeType: 'text/csv', buffer: Buffer.from(CXONE_EXPORT),
  });
  await expect(page.locator('.preview .summary')).toHaveText('4 shifts and 4 days off for 2 people, Mon 28 Dec to Thu 31 Dec (4 days).');
  await expect(page.locator('.errors')).toHaveCount(0);
  await page.getByRole('button', { name: 'Replace these dates' }).click();
  await expect(cell(page, 'Casey Hart', '2026-12-28')).toHaveText('9am – 5pmLive Chat');
  await expect(cell(page, 'Casey Hart', '2026-12-31')).toHaveText('10am – 6:30pmOutbound');
  // The export has no rows for Casey on the 29th and 30th, between its first
  // and last dates, so those days read off.
  await expect(cell(page, 'Casey Hart', '2026-12-29')).toHaveText('off');
  await expect(cell(page, 'Casey Hart', '2026-12-30')).toHaveText('off');
  await expect(cell(page, 'Alex Rivera', '2026-12-28')).toHaveText('9am – 5pm');
  await expect(cell(page, 'Alex Rivera', '2026-12-29')).toHaveText('9am – 5pmAnnual Leave');
  // Asked for by the roster's owner: Outbound yellow, Live Chat orange, leave purple.
  await expect(cell(page, 'Casey Hart', '2026-12-28').locator('.box')).toHaveCSS('background-color', 'rgb(253, 208, 168)');
  await expect(cell(page, 'Casey Hart', '2026-12-31').locator('.box')).toHaveCSS('background-color', 'rgb(251, 231, 161)');
  await expect(cell(page, 'Alex Rivera', '2026-12-29').locator('.box')).toHaveCSS('background-color', 'rgb(220, 205, 243)');
  await page.getByRole('button', { name: 'Month' }).click();
  await expect(page.locator('.mcell[data-date="2026-12-28"]')).toHaveText('9–5Live Chat');
  await expect(page.locator('.mcell[data-date="2026-12-31"]')).toHaveText('10–6:30Outbound');
  expect(outside).toEqual([]);
});

test('a shift can be edited by hand, and the edit is kept', async ({ page }) => {
  await loadDemo(page);
  await cell(page, 'Casey Hart', '2026-12-29').click();
  await expect(page.locator('#edit-who')).toHaveText('Casey Hart · Tuesday 29 December 2026');
  await page.getByLabel('Type', { exact: true }).fill('Live chat');
  await page.getByLabel('End', { exact: true }).fill('18:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(cell(page, 'Casey Hart', '2026-12-29')).toHaveText('9am – 6pmLive chat');
  await page.reload();
  await expect(cell(page, 'Casey Hart', '2026-12-29')).toHaveText('9am – 6pmLive chat');
});

test('a first paste asks which name is you, then opens on you', async ({ page }) => {
  await page.getByRole('button', { name: 'Update roster' }).first().click();
  await page.getByLabel('Roster', { exact: true }).fill([
    'person,date,start,end,type',
    'Rowan Ellery,28/12/2026,9am,5:30pm,Live chat',
    'Tess Moreau,28/12/2026,11am,7:30pm,',
  ].join('\n'));
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.getByRole('button', { name: 'Replace these dates' }).click();
  await expect(page.locator('#person-title')).toHaveText('Which name is you?');
  await page.locator('#person-list').getByRole('button', { name: 'Tess Moreau' }).click();
  await expect(page.locator('#settings-me')).toHaveText('Tess Moreau', { useInnerText: false });
  await page.reload();
  await expect(page.locator('.rowhead')).toHaveCount(1);
  await expect(page.locator('.rowhead')).toHaveAttribute('title', 'Tess Moreau');
  await expect(page.locator('#next-shift')).toHaveText('Next shift · Mon 28 Dec · 11am – 7:30pm');
});

// The page may reach nothing over the network: the roster comes in by paste or
// file and stays in the browser, so no address, not even its own, is let through.
test('the network lock stops the page sending anything off the device', async ({ page, baseURL }) => {
  await loadDemo(page);
  const home = new URL(baseURL).origin;
  // Any request that got past the lock would reach this route; none may.
  const outside = [];
  await page.context().route((url) => url.origin !== home, (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  const port = new URL(baseURL).port;
  const result = await page.evaluate(async (port) => {
    const blocked = [];
    document.addEventListener('securitypolicyviolation', (e) => blocked.push(`${e.effectiveDirective} ${e.blockedURI}`));
    const tryFetch = (url, init) => fetch(url, init).then(() => 'sent', () => 'refused');
    const fetches = {
      home: await tryFetch('/index.html'),
      otherSite: await tryFetch('https://example.com/roster', { method: 'POST', body: 'x' }),
      otherPort: await tryFetch(`http://localhost:${Number(port) + 1}/`),
    };
    navigator.sendBeacon('https://example.com/beacon', 'x');
    const img = new Image();
    img.src = 'https://example.com/pixel.png';
    try { new WebSocket('wss://example.com/socket'); } catch { /* also refused by connect-src */ }
    await new Promise((r) => setTimeout(r, 300));
    return { fetches, blocked: blocked.sort() };
  }, port);
  expect(result.fetches).toEqual({ home: 'refused', otherSite: 'refused', otherPort: 'refused' });
  expect(result.blocked).toEqual(expect.arrayContaining([
    'connect-src https://example.com/beacon',
    'img-src https://example.com/pixel.png',
    `connect-src http://localhost:${Number(port) + 1}/`,
  ]));
  expect(outside).toEqual([]);
});
