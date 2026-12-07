import { test, expect } from './support/test';

// The design-system page shows the state graph and the theme picker, and the shell folds its menu on a phone.
// Edited by reading only: this journey is not run in CI.

test('the state graph draws readable boxes, labels and arrows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/design-system');
  await page.locator('[data-demo="state-graph"] g[data-state]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);

  const problems = await page.evaluate(() => {
    const root = document.querySelector('[data-demo="state-graph"]')!;
    const svgBox = root.querySelector('svg')!.getBoundingClientRect();
    const tolerance = 1;
    const inside = (inner: DOMRect, outer: DOMRect): boolean =>
      inner.left >= outer.left - tolerance &&
      inner.top >= outer.top - tolerance &&
      inner.right <= outer.right + tolerance &&
      inner.bottom <= outer.bottom + tolerance;
    const found: string[] = [];

    for (const group of Array.from(root.querySelectorAll('g[data-state]'))) {
      const name = group.getAttribute('data-state');
      const rect = group.querySelector('rect')!;
      const rectBox = rect.getBoundingClientRect();
      const fill = getComputedStyle(rect).fill;
      if (fill === 'rgb(0, 0, 0)' || fill === 'none') {
        found.push(`state ${name} has fill ${fill}`);
      }
      if (!inside(rectBox, svgBox)) {
        found.push(`state ${name} is outside the graph`);
      }
      for (const text of Array.from(group.querySelectorAll('text'))) {
        if (!inside(text.getBoundingClientRect(), rectBox)) {
          found.push(`a label of state ${name} is outside its box`);
        }
      }
    }

    for (const edge of Array.from(root.querySelectorAll('g[data-edge]'))) {
      const marker = edge.querySelector('path')?.getAttribute('marker-end') ?? '';
      if (!marker.startsWith('url(#')) {
        found.push(`edge ${edge.getAttribute('data-edge')} has no arrow head`);
      }
    }

    for (const label of Array.from(root.querySelectorAll('text.sq-edge-label'))) {
      if (!(label.textContent ?? '').trim()) {
        found.push('an edge label is empty');
      }
    }

    return found;
  });

  expect(problems).toEqual([]);
});

test('the theme picker changes the theme', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/design-system');
  await page.locator('[data-demo="state-graph"] g[data-state]').first().waitFor();

  const buttons = page.locator('.ds-theme-picker button');
  const count = await buttons.count();
  expect(count).toBeGreaterThan(0);

  for (let index = 0; index < count; index++) {
    const button = buttons.nth(index);
    const id = await button.getAttribute('data-theme-id');
    await button.click();

    await expect(page.locator('html')).toHaveAttribute('data-brand', id ?? '');
    const fill = await page
      .locator('[data-demo="state-graph"] g[data-state] rect')
      .first()
      .evaluate((rect) => getComputedStyle(rect).fill);
    expect(fill).not.toBe('rgb(0, 0, 0)');
  }
});

test('the shell folds its menu on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/design-system');

  await expect(page.locator('header.topbar')).toBeVisible();
  await page.getByRole('button', { name: 'Open the menu' }).click();
  const link = page.locator('a[mat-list-item]', { hasText: 'Design system' });
  await expect(link).toBeVisible();

  await link.click();
  await expect(page.locator('mat-sidenav')).not.toHaveClass(/mat-drawer-opened/);
});
