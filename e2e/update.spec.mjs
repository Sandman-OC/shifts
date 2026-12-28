// From the plan for updates reaching an installed app: a new version runs by
// the second open after it is published, on a phone still holding the first
// worker the app shipped with, and again on the version after that.
import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const WEB = new URL('../web/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const DAY = 24 * 60 * 60 * 1000;

// The caching half of that first worker, as it shipped. Phones hold it until a
// new version replaces it, so it stays as it was when web/sw.js changes.
const FIRST_WORKER = `
const CACHE = 'shifts-app';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'js/app.js', 'js/dates.js', 'js/roster.js', 'js/store.js', 'js/demo.js',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      const fresh = fetch(event.request)
        .then((response) => {
          if (response.ok) cache.put(event.request, response.clone());
          return response;
        });
      if (cached) {
        event.waitUntil(fresh.catch(() => undefined));
        return cached;
      }
      return fresh;
    }),
  );
});
`;

test.use({ serviceWorkers: 'allow' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'phone', 'the worker does not depend on the screen, so one project runs it'));

test('a new version runs by the second open after it is published', async ({ context }) => {
  // Each version marks its page and its script, so a page running another
  // version's script shows.
  let live = { version: 'v1', age: 30 * DAY, worker: FIRST_WORKER };
  // Like the real host and unlike scripts/serve.mjs: the file's date and no
  // Cache-Control, so the browser takes its own copy as fresh for a tenth of
  // the file's age.
  const server = createServer(async (req, res) => {
    const { version, age, worker } = live;
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/index.html') return res.writeHead(301, { location: './' }).end();
    const file = path === '/' ? 'index.html' : path.slice(1);
    let body = await readFile(new URL(file, WEB)).catch(() => null);
    if (!body) return res.writeHead(404).end();
    if (file === 'sw.js' && worker) body = worker;
    if (file === 'index.html') body = body.toString().replace('<html', `<html data-page="${version}"`);
    if (file === 'js/app.js') body = `${body}\ndocument.documentElement.dataset.script = '${version}';\n`;
    res.writeHead(200, { 'content-type': TYPES[extname(file)], 'last-modified': new Date(Date.now() - age).toUTCString() }).end(body);
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));

  const devtools = await context.newCDPSession(await context.newPage());
  await devtools.send('ServiceWorker.enable');
  let page;
  // Opens the app as from the home screen: no page and no running worker, only
  // what the browser saved. A reload would keep the worker and page memory.
  const open = async () => {
    await page?.close();
    await devtools.send('ServiceWorker.stopAllWorkers');
    page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => document.documentElement.dataset.script && navigator.serviceWorker.controller);
  };
  const running = () => page.evaluate(() => ({ ...document.documentElement.dataset }));
  const saved = () => page.evaluate(async () => {
    const cache = await caches.open('shifts-app');
    const text = async (path) => (await cache.match(path)).text();
    return {
      page: (await text('./')).match(/data-page="(\w+)"/)[1],
      script: (await text('js/app.js')).match(/dataset\.script = '(\w+)'/)[1],
    };
  });

  try {
    await open();
    await open();
    expect(await running()).toEqual({ page: 'v1', script: 'v1' });

    for (const next of [{ version: 'v2', age: 20 * DAY }, { version: 'v3', age: 0 }]) {
      live = next;
      const { version } = next;
      await open();
      await expect.poll(saved, { message: `the first open saves all of ${version}`, timeout: 10_000 }).toEqual({ page: version, script: version });
      await open();
      expect(await running(), `the second open runs ${version}`).toEqual({ page: version, script: version });
    }
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
