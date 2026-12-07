import { test, expect, e2eEnv } from './support/test';

const env = e2eEnv();

// Deep links survive a reload ([OBJ-QSTATE]).
test('the browse query survives a reload', async ({ page }) => {
  await page.goto(`/objects/${env.objectType}?page=1`);
  // The page header renders the type label as the level 1 heading.
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toContainText(env.objectType);

  await page.reload();

  await expect(page).toHaveURL(/page=1/);
  await expect(heading).toContainText(env.objectType);
});
