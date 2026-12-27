// Steps the browser specs share.
import { expect } from '@playwright/test';

/** Answers "Which name is you?" with a name from its list. */
export async function chooseMe(page, name) {
  // The open question, not its title: a closed dialog keeps the title it last showed.
  const asked = page.getByRole('dialog', { name: 'Which name is you?' });
  await expect(asked).toBeVisible();
  await asked.locator('#person-list').getByRole('button', { name }).click();
  // Drawn once the choice is saved, so a reload after this keeps it.
  await expect(page.locator('.rowhead').first()).toHaveAttribute('title', name);
}
