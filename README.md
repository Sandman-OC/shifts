# Shifts

A phone-first web app for contact-centre staff who are rostered in NICE CXone.
You export your team's schedule from CXone, choose the file in Shifts, and it
shows your week and your colleagues' at a glance: who is on, when, and on what.
Everything stays in your browser on your own device.

**Live demo:** <https://shifts-demo.pages.dev/> - press **Try a made-up roster**.
Every name and shift in the demo, the code and the tests is invented.

| Week | Month | Load a CXone export |
| --- | --- | --- |
| ![Week view: one row per person, shift boxes coloured by type](docs/images/week.png) | ![Month view: one person's month as rows of days and shift boxes](docs/images/month.png) | ![Update roster: a chosen CXone export previewed before saving](docs/images/update.png) |

## Why it exists

CXone's own schedule pages are built for a desk: they show a long grid, hide
each shift's type behind a hover note, and sit behind a work sign-in. On a
phone you usually want three things - when your next shift is, what kind of
work it is, and who else is on. Shifts answers those in one screen and keeps
working offline once it is on your home screen.

## What it does

Shifts opens on the month, and after that on whichever of **Week** and
**Month** you tapped last.

- **Week** shows Sunday to Saturday as a grid: one row per person, yours
  first. Each shift is a box with its start and end (9am - 5:30pm) and its type
  underneath; a day off reads *off*. On a phone it shows five days and swipes
  for the rest.
- **Month** shows one person at a time, you by default. Tap a day to see
  everyone you picked.
- **Next shift** at the top shows your next shift, or the one you are on now.
- **+ Add colleague** lists every name in the roster, with search. Picks are
  remembered.
- **Update roster** reads a CXone export file, pasted text or any CSV,
  previews it, and replaces only the dates it covers. Tap any box to edit a
  shift by hand.
- Shift boxes are coloured by type: Outbound yellow, Live Chat orange,
  Personal Leave and Annual Leave purple.

## How a roster gets in

The whole pipeline runs in the browser. Nothing is uploaded anywhere.

```mermaid
flowchart LR
  A["CXone WFM<br/>Schedule Manager"] -- "you sign in and<br/>Export > SU Schedule" --> B["CSV file<br/>on your device"]
  B -- "Update roster:<br/>choose the file" --> C["Reader<br/>web/js/roster.js"]
  C --> D["Preview<br/>shifts, days off, errors"]
  D -- "Replace these dates" --> E["IndexedDB<br/>in this browser"]
  E --> F["Week, Month,<br/>Next shift"]
```

1. **Export.** In CXone's WFM **Schedule Manager**, choose **Settings >
   Export > SU Schedule**, your scheduling unit and **One Week** or **One
   Month**. CXone downloads a CSV.
2. **Choose the file.** In Shifts, **Update roster** reads the file with
   `FileReader`; the file never leaves the device.
3. **Read.** The reader recognises the export by its header and turns its
   segment rows into one shift per person per day:
   - a shift runs from its first segment's start to its last segment's end;
     lunch, breaks and meals inside it are left out;
   - its type is the **Activity Code** of the shift's own segments, not a
     meeting inside it; **Open (Default)** shows no type, and a day of leave
     shows the leave;
   - long activity names are shortened, so "Live Chat and Phone Support
     Shift" reads *Live Chat*;
   - between the export's first and last date, a person with no rows on a day
     is *off*.
4. **Preview.** You see how many shifts, days off and people the file holds,
   and every line it could not read, before anything is saved.
5. **Save.** For each person in the file, their shifts on the dates it covers
   are replaced; other dates and other people stay as they were.

Any other roster works too, one shift per line, comma or tab separated:

```
person, date, start, end, type
Alex Rivera, 28/12/2026, 9am, 5:30pm, Live chat
Alex Rivera, 29/12/2026, off
```

A header row may name the columns in any order. Dates may be written
28/12/2026, 2026-12-28 or Mon 28 Dec 2026; times 9am, 5:30pm or 17:30. An end
at or before the start ends the next day.

## Design considerations

**Privacy first.** A roster holds colleagues' names and working hours, so the
app is built so that it cannot leak them:

- The roster, your name and your picks live only in the browser's IndexedDB.
  There is no server-side storage, no account and no analytics.
- A Content-Security-Policy in `web/index.html` locks the page: it may load
  only its own files and may connect nowhere (`connect-src 'none'`), so even a
  bug could not send the roster off the device. A browser test checks that
  fetches, beacons and images to other addresses are all refused.
- **Settings > Erase everything** removes the roster and settings in one tap.
- Only made-up rosters belong in code, tests and pictures. Real exports go in
  a `private/` folder that git ignores, and `npm run check` fails if any
  tracked file holds a full name found there. It prints file paths, never the
  name.

**Sign-in stays with you.** Shifts never signs in to CXone and never sees your
CXone account. You sign in yourself, in your own browser, as you already do,
and hand Shifts only the file you exported.

**No load on CXone.** Shifts makes no requests to CXone at all, so it cannot
hit a rate limit or look like automated traffic. One export a week or a month
is all it needs.

**Nothing running in the background.** The app does work only while it is
open. There is no scheduled job or helper program, so nothing competes with
games or other heavy software on your PC.

**Works offline.** A service worker caches the app's own files, so it opens
with no connection once it has been added to the home screen.

## Making it more automated

This repository is the manual version on purpose: you export, you choose the
file. If your workplace allows it, there are ways to take steps out of that
routine. **Check each one against your company's IT and privacy policies, and
CXone's terms, before you try it**; this repository includes no code for them.

- **Sign in through your own browser and export on a routine.** Keep a
  bookmark to Schedule Manager's export and set a weekly reminder; you stay
  signed in yourself and the file goes straight into Shifts.
- **Ask for API access.** NICE offers a documented schedule export API. Your
  CXone administrator would register an app and grant access, after which a
  small service could fetch the roster on a schedule.
- **Share the file the way your team already shares documents.** If a team
  lead already exports the roster, Shifts can read that file too.

## Future plans

- **Calendar sync:** a possibility, not built yet. Your shifts could appear in
  the calendar you already use, such as Google Calendar, Apple Calendar or
  Outlook, each with its start, end and type. The simplest version is a
  calendar file (`.ics`) that you export from Shifts and import yourself, so
  the app still connects nowhere. Keeping a calendar up to date by itself
  would need a connection the app does not make today, so it would have to be
  something you choose to turn on.
- **Sharing:** share a roster with a colleague.
- **A year in one go:** load several monthly exports at once, so up to twelve
  months of roster arrive in one step.

## Running it

Needs Node 24. The app is plain HTML, CSS and JavaScript modules with no build
step.

```sh
npm install          # Playwright, for the browser tests and icons
npm start            # the app on http://localhost:8790/, this PC only
npm run check        # private-name check and unit tests
npm run test:e2e     # browser tests on a phone-sized and a PC-sized screen
```

On the empty screen, **Try a made-up roster** fills the app with invented
colleagues around today's date. To use it on a phone, host the `web/` folder
on any static host over HTTPS and use the browser's **Add to Home Screen**.

## Project layout

```
web/                 the app: index.html, styles.css, service worker, manifest
web/js/roster.js     reading rosters and CXone exports, merging, formatting
web/js/dates.js      calendar arithmetic in the device's time zone
web/js/store.js      IndexedDB storage
web/js/app.js        the views and dialogs
web/js/demo.js       the made-up roster
tests/               unit tests (node --test)
e2e/                 browser tests (Playwright, phone and PC screens)
scripts/             local server, private-name check, icon drawing
```

## Built with

Vanilla JavaScript (ES modules), IndexedDB, a service worker and a
Content-Security-Policy; Node's built-in test runner and Playwright for tests;
GitHub Actions for CI; Cloudflare Pages for the demo.
