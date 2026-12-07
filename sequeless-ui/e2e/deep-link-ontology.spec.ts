import { test, expect } from './support/test';

// Deep link survives a reload (ontology route).
test('the ontology view survives a reload', async ({ page }) => {
  await page.goto('/ontology');
  const toolbar = page.locator('.sq-ontology-toolbar');
  await expect(toolbar).toBeVisible();

  await page.reload();

  await expect(page).toHaveURL(/\/ontology$/);
  await expect(toolbar).toBeVisible();
});
