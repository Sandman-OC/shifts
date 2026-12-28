// Steps the browser specs share.
import { expect } from '@playwright/test';

/** Answers "Which name is you?" with a name from its list. */
export async function chooseMe(page, name) {
  // The open question, not its title: a closed dialog keeps the title it last showed.
  const asked = page.getByRole('dialog', { name: 'Which name is you?' });
  await expect(asked).toBeVisible();
  await asked.locator('#person-list').getByRole('button', { name }).click();
  // Set once the choice is saved, so a reload after this keeps it. Settings is
  // closed, so its text is read whether or not it shows.
  await expect(page.locator('#settings-me')).toHaveText(name, { useInnerText: false });
}

/** Switches to the week. The choice is kept, so the app opens on the week from then on. */
export async function showWeek(page) {
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  // Pressed once the choice is saved, so a reload after this keeps it.
  await expect(page.getByRole('button', { name: 'Week', exact: true })).toHaveAttribute('aria-pressed', 'true');
}
