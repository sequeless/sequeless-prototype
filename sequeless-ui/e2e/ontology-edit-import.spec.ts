import { test, expect, e2eEnv, type Locator, type Page } from './support/test';
import { exportOntology, restoreOntology } from './support/ontology-snapshot';

// An edited property label is imported and shows on the ontology editor and the objects column header.
// The file restores the shared ontology after each test, so a label edit does not outlive the run.
// The Project class editor lists only properties declared on Project (property-list.ts:36).
// Title, declared on Deliverable, is not on this page. Owner is on this page, so the label edit uses Owner.
const env = e2eEnv();

// Each test exports the ontology first and restores it afterwards, so the label edit does not outlive the run.
// Tests of one file run in order in one worker (the config sets no fullyParallel), so one variable is safe.
let snapshot: string | undefined;

test.beforeEach(async ({ request }, testInfo) => {
  snapshot = await exportOntology(request);
  await testInfo.attach('ontology-before.ttl', { body: snapshot, contentType: 'text/turtle' });
});

test.afterEach(async ({ request }) => {
  const before = snapshot;
  snapshot = undefined;
  if (before !== undefined) await restoreOntology(request, before);
});

// The editor's label is an input value, not text, so text filters cannot find it: locate it by that value. The
// includes match covers the label the first test renames it to on the shared ontology (see `label` there).
async function ownerEditor(page: Page): Promise<Locator> {
  await expect(page.locator('sq-property-editor').first()).toBeVisible();
  const index = await page.$$eval('sq-property-editor', (editors) =>
    editors.findIndex((e) => ((e.querySelector('[data-field="label"]') as { value?: string } | null)?.value ?? '').includes('Owner')),
  );
  if (index < 0) {
    throw new Error('no property editor on the Project class has a label containing "Owner"');
  }
  return page.locator('sq-property-editor').nth(index);
}

test('an edited property label reaches the objects view after import', async ({ page }) => {
  // Unique per run: the ontology is shared and Import is disabled when nothing changed, so a repeated label hangs.
  const label = `E2E Owner ${Date.now()}`;
  await page.goto('/ontology');
  await page.locator(`[data-type="${env.objectType}"]`).click();

  const ownerLabel = (await ownerEditor(page)).locator('[data-field="label"]');
  await ownerLabel.fill(label);
  await ownerLabel.press('Tab');

  await page.locator('[data-action="import"]').click();
  await page.getByRole('dialog').locator('[data-action="import"]').click();
  await page.getByRole('dialog').locator('[data-action="close"]').click();

  await page.goto(`/objects/${env.objectType}`);
  await expect(page.getByRole('columnheader', { name: label })).toBeVisible();
});

// A 422 report routes an issue on the Owner property onto its editor and an unmatched one into the banner.
// The subject IRI is the reference seed's ex:owner (sequeless-app/src/main/resources/ontology/reference.ttl:189-193),
// which the Project class editor shows; the editor and banner wiring is UNVERIFIED until a live run.
test('a 422 report shows the matched issue on the Owner editor and the unmatched one in the banner', async ({ page }) => {
  const matched = 'Owner must not be blank';
  const unmatched = 'Problem with no editor';
  await page.route('**/api/ontology', (route) => {
    if (route.request().method() !== 'POST') {
      return route.continue();
    }
    return route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        consistent: false,
        issues: [
          { severity: 'error', subjectIri: 'https://sequeless.dev/ns/ref#owner', message: matched },
          { severity: 'error', subjectIri: 'urn:sequeless:unmatched', message: unmatched },
        ],
      }),
    });
  });

  await page.goto('/ontology');
  await page.locator(`[data-type="${env.objectType}"]`).click();

  // Import is disabled until something changes, so stage a label edit first.
  const ownerLabel = (await ownerEditor(page)).locator('[data-field="label"]');
  await ownerLabel.fill(`E2E Owner ${Date.now()}`);
  await ownerLabel.press('Tab');

  await page.locator('[data-action="import"]').click();
  await page.getByRole('dialog').locator('[data-action="import"]').click();

  await expect((await ownerEditor(page)).locator('.sq-server-error')).toHaveText(matched);
  await expect(page.locator('sq-problem-banner')).toContainText(unmatched);
});
