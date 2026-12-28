// Which view the app opens on: the month, as its owner asked, and after that
// the one tapped last. The clock is fixed at Monday 28 December 2026, 10am in
// Sydney, and the roster is made up.
import { test, expect } from '@playwright/test';
import { showWeek } from './helpers.mjs';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T10:00:00+11:00'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Try a made-up roster' }).click();
  // Set once the roster and its you are saved, so a reload after this keeps them.
  await expect(page.locator('#settings-me')).toHaveText('Casey Hart', { useInnerText: false });
});

async function openAgain(page) {
  await page.reload();
  await expect(page.locator('body[data-ready]')).toBeAttached();
}

async function expectYourMonth(page) {
  await expect(page.getByRole('button', { name: 'Month', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#month-person')).toHaveText('Casey Hart · you ▾');
  await expect(page.locator('.nav-label')).toHaveText('December 2026');
}

test('the app opens on your month, then on whichever of Week and Month was tapped last', async ({ page }) => {
  await expectYourMonth(page);
  await openAgain(page);
  await expectYourMonth(page);

  await showWeek(page);
  await openAgain(page);
  await expect(page.getByRole('button', { name: 'Week', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.nav-label')).toHaveText('Sun 27 Dec – Sat 2 Jan');

  await page.getByRole('button', { name: 'Month', exact: true }).click();
  await expectYourMonth(page);
  await openAgain(page);
  await expectYourMonth(page);
});

test('a device that kept the week while the app opened on the week now opens on the month', async ({ page }) => {
  // What that version wrote when Week was tapped.
  await page.evaluate(async () => {
    const store = await import(new URL('js/store.js', document.baseURI).href);
    await store.setSetting('view', 'week');
  });
  await openAgain(page);
  await expectYourMonth(page);
});
