import { test, expect, e2eEnv, type Locator, type Page } from './support/test';
import { exportOntology, restoreOntology } from './support/ontology-snapshot';

// An edited property label is imported and shows on the ontology editor and the objects column header.
// The file restores the shared ontology after each test, so a label edit does not outlive the run.
// The type editor lists the fields a type declares, each as details.prop with data-prop set to its local name.
// Owner is declared on Project, so the label edit uses Owner.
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

// The Owner field of the type editor. Opening it shows its label input (data-label) and any server message.
function ownerField(page: Page): Locator {
  return page.locator('details[data-prop="owner"]');
}

test('an edited property label reaches the objects view after import', async ({ page }) => {
  // Unique per run: the ontology is shared and Import is disabled when nothing changed, so a repeated label hangs.
  const label = `E2E Owner ${Date.now()}`;
  await page.goto('/ontology');
  await page.locator(`[data-type="${env.objectType}"] [data-way="fields"]`).click();

  const owner = ownerField(page);
  await owner.locator('summary').click();
  const ownerLabel = owner.locator('[data-label]');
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
  const posts: string[] = [];
  // The dry run adds ?mode=dryRun, and a glob without the query would not match it, so the pattern takes both.
  await page.route('**/api/ontology{,?*}', (route) => {
    if (route.request().method() !== 'POST') {
      return route.continue();
    }
    posts.push(route.request().url());
    return route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        consistent: false,
        issues: [
          { severity: 'error', subjectIri: 'https://sequeless.org/ns/ref#owner', message: matched },
          { severity: 'error', subjectIri: 'urn:sequeless:unmatched', message: unmatched },
        ],
      }),
    });
  });

  await page.goto('/ontology');
  await page.locator(`[data-type="${env.objectType}"] [data-way="fields"]`).click();

  // Import is disabled until something changes, so stage a label edit first.
  const owner = ownerField(page);
  await owner.locator('summary').click();
  const ownerLabel = owner.locator('[data-label]');
  await ownerLabel.fill(`E2E Owner ${Date.now()}`);
  await ownerLabel.press('Tab');

  await page.locator('[data-action="import"]').click();

  await expect(ownerField(page).locator('[data-field-error]')).toHaveText(matched);
  await expect(page.locator('sq-problem-banner')).toContainText(unmatched);
  expect(posts[0]).toMatch(/mode=dryRun$/);
});
