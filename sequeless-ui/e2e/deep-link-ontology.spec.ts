import { test, expect } from './support/test';

// Deep link survives a reload (ontology route).
test('the ontology view survives a reload', async ({ page }) => {
  await page.goto('/ontology');
  const statements = page.locator('[data-way="statements"]');
  await expect(statements).toBeVisible();

  await page.reload();

  await expect(page).toHaveURL(/\/ontology$/);
  await expect(statements).toBeVisible();
});
