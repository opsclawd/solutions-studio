import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

// Minimal valid 1x1 PNG (67 bytes)
const MINIMAL_PNG_1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
// Distinct 1x1 PNG (different pixel color so SHA-256 hash differs)
const MINIMAL_PNG_2_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test.describe('Visual Design Reconciliation UX (#242)', () => {
  test('renders inline authenticated thumbnails, partial per-asset consent, inspection badges, pre-populated per-screen rows, and lightbox', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const pkgTitle = `Checkout Visual Package ${suffix}`;

    const png1Buffer = Buffer.from(MINIMAL_PNG_1_BASE64, 'base64');
    const png2Buffer = Buffer.from(MINIMAL_PNG_2_BASE64, 'base64');
    const hash1 = createHash('sha256').update(png1Buffer).digest('hex');
    const hash2 = createHash('sha256').update(png2Buffer).digest('hex');

    // Create an isolated product & initiative so shared fixture state (PROD-FIXTURE / INIT-FIXTURE) is never mutated
    const createProductRes = await page.request.post(`${ORCHESTRATOR_URL}/api/products`, {
      headers: { 'content-type': 'application/json' },
      data: {
        name: `Visual UX Studio ${suffix}`,
        slug: `visual-ux-${suffix}`
      }
    });
    expect(createProductRes.status()).toBe(201);
    const createdProduct = (await createProductRes.json()) as { id: string };
    const productId = createdProduct.id;

    const createInitiativeRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/initiatives`,
      {
        headers: {
          'content-type': 'application/json',
          'x-product-id': productId
        },
        data: {
          name: `Visual UX Initiative ${suffix}`,
          slug: `visual-ux-init-${suffix}`
        }
      }
    );
    expect(createInitiativeRes.status()).toBe(201);
    const createdInitiative = (await createInitiativeRes.json()) as { id: string };
    const initiativeId = createdInitiative.id;

    // Create and approve baseline product architecture policy on the isolated product
    const createPolicyRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/architecture-policies`,
      {
        headers: {
          'content-type': 'application/json',
          'x-product-id': productId
        },
        data: {
          slug: `visual-ux-policy-${suffix}`,
          name: `Visual UX Policy ${suffix}`,
          profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
        }
      }
    );
    expect(createPolicyRes.status()).toBe(201);
    const createdPolicy = await createPolicyRes.json();
    const approvePolicyRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      {
        headers: {
          'content-type': 'application/json',
          'x-product-id': productId
        },
        data: { rationale: 'Approved baseline policy for visual UX browser test' }
      }
    );
    expect(approvePolicyRes.status()).toBe(200);

    // Seed an accepted + resolved requirement and an approved baseline on the isolated product/initiative
    const scopeHeaders = {
      'content-type': 'application/json',
      'x-product-id': productId,
      'x-initiative-id': initiativeId
    };
    const discoverReqRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/discoveries/requirements`,
      {
        headers: scopeHeaders,
        data: {
          statement: 'Checkout must display itemized summary and empty cart CTA',
          category: 'business-rule',
          rationale: 'Seed requirement for visual reconciliation UX test'
        }
      }
    );
    expect(discoverReqRes.status()).toBe(200);
    const createdReq = (await discoverReqRes.json()) as { id: string };

    const acceptReqRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/requirements/${createdReq.id}/accept`,
      {
        headers: scopeHeaders,
        data: { rationale: 'Accepted for visual UX test' }
      }
    );
    expect(acceptReqRes.status()).toBe(200);
    const acceptedReq = (await acceptReqRes.json()) as { id: string };

    const resolveReqRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/requirements/${acceptedReq.id}/resolve`,
      {
        headers: scopeHeaders,
        data: { rationale: 'Resolved for visual UX test' }
      }
    );
    expect(resolveReqRes.status()).toBe(200);
    const resolvedReq = (await resolveReqRes.json()) as { id: string };

    const createBaselineRes = await page.request.post(`${ORCHESTRATOR_URL}/api/baselines`, {
      headers: scopeHeaders,
      data: {
        requirementRevisions: [resolvedReq.id]
      }
    });
    expect(createBaselineRes.status()).toBe(200);

    await page.goto(`/epic?productId=${productId}&initiativeId=${initiativeId}`);
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`visual-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('design-brief-return');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('design-reconciliation-import-link')).toBeVisible({
      timeout: 15_000
    });

    await page.getByTestId('design-reconciliation-import-link').click();
    await expect(page).toHaveURL(/\/knowledge\?productId=.*section=design/);
    await expect(page.getByTestId('design-packages-panel')).toBeVisible();

    await page.getByTestId('pkg-title-input').fill(pkgTitle);
    await page.getByTestId('pkg-tool-select').selectOption('google-stitch');
    await page.getByTestId('pkg-screen-id').fill('checkout-summary');
    await page.getByTestId('pkg-screen-label').fill('Checkout Summary');
    await page.getByTestId('pkg-files-input').setInputFiles([
      {
        name: 'checkout.png',
        mimeType: 'image/png',
        buffer: png1Buffer
      },
      {
        name: 'empty-cart.png',
        mimeType: 'image/png',
        buffer: png2Buffer
      }
    ]);
    await page.getByTestId('pkg-submit-btn').click();
    await expect(page.getByTestId('design-artifacts-list')).toContainText(pkgTitle);

    await page.getByTestId('knowledge-return-to-epic').click();
    await expect(page).toHaveURL(/\/epic\?productId=.*stage=design/);

    const picker = page.getByTestId('design-revision-picker');
    await expect(picker).toBeVisible({ timeout: 10_000 });
    const optionValue = await picker.locator('option', { hasText: pkgTitle }).getAttribute('value');
    expect(optionValue).toBeTruthy();
    await picker.selectOption(optionValue!);
    await page.getByRole('button', { name: 'Attach & Resume' }).click();

    // 1. Verify authenticated inline thumbnails load as blob: URLs with naturalWidth > 0
    const consentPanel = page.getByTestId('visual-transmission-consent-panel');
    await expect(consentPanel).toBeVisible({ timeout: 10_000 });

    const thumbImgs = consentPanel.locator('img[data-testid^="design-asset-thumbnail-"]');
    await expect(thumbImgs).toHaveCount(2, { timeout: 10_000 });
    for (let i = 0; i < 2; i += 1) {
      const img = thumbImgs.nth(i);
      await expect(img).toHaveAttribute('src', /^blob:/);
      const naturalWidth = await img.evaluate((el: HTMLImageElement) => el.naturalWidth);
      expect(naturalWidth).toBeGreaterThan(0);
    }

    // 2. Verify plain-English guidance blocks and fail-closed consent defaults
    await expect(page.getByTestId('design-reconciliation-guidance-inspection')).toBeVisible();
    await expect(page.getByTestId('design-reconciliation-guidance-observations')).toBeVisible();
    await expect(page.getByTestId('visual-transmission-consent-checkbox')).not.toBeChecked();
    await expect(page.getByRole('button', { name: 'Reconcile Design' })).toBeVisible();

    const perAssetCheckboxes = consentPanel.locator('input[data-testid^="design-asset-consent-"]');
    await expect(perAssetCheckboxes).toHaveCount(2);
    await expect(perAssetCheckboxes.nth(0)).not.toBeChecked();
    await expect(perAssetCheckboxes.nth(1)).not.toBeChecked();

    // 3. Toggle consent on ONLY the first screenshot (checkout.png)
    const firstCard = consentPanel
      .locator('[data-testid^="design-asset-card-"]')
      .filter({ hasText: 'checkout.png' });
    const secondCard = consentPanel
      .locator('[data-testid^="design-asset-card-"]')
      .filter({ hasText: 'empty-cart.png' });
    await firstCard.locator('input[type="checkbox"]').check();
    await expect(page.getByRole('button', { name: 'Inspect Images & Reconcile' })).toBeVisible();

    // 4. Intercept reconcile wire payload and simulate visual-capable disclosure response
    let capturedReconcileBody: Record<string, unknown> | null = null;
    let reconciledOnce = false;

    await page.route('**/design-reconciliation/reconcile', async (route) => {
      if (route.request().method() === 'POST') {
        capturedReconcileBody = route.request().postDataJSON() as Record<string, unknown>;
        reconciledOnce = true;
      }
      await route.continue();
    });

    await page.route('**/epic-compilation/candidates/*', async (route) => {
      if (route.request().method() !== 'GET' || !reconciledOnce) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const json = (await response.json()) as Record<string, unknown>;
      const contract = json.latestVisualIntentContract as Record<string, unknown> | undefined;
      if (contract) {
        const pinnedInputs = contract.pinnedInputs as Record<string, unknown>;
        const pkg = pinnedInputs.initiativeDesignPackage as Record<string, unknown> | undefined;
        if (pkg?.revisionId) {
          const firstStatusTestId = await firstCard
            .locator('[data-testid^="design-asset-status-"]')
            .getAttribute('data-testid');
          const secondStatusTestId = await secondCard
            .locator('[data-testid^="design-asset-status-"]')
            .getAttribute('data-testid');
          const asset1Id = firstStatusTestId?.replace('design-asset-status-', '') ?? 'asset-1';
          const asset2Id = secondStatusTestId?.replace('design-asset-status-', '') ?? 'asset-2';

          contract.visualAnalysisDisclosure = {
            visualEvidenceMode: 'provider-visual-inspection',
            providerName: 'fixture-visual-gateway',
            providerSupportsImageInput: true,
            providerMode: 'fixture',
            consentRecordRef: 'consent-e2e-1',
            inspectedAssets: [
              {
                assetId: asset1Id,
                relativePath: 'checkout.png',
                contentHash: hash1,
                mimeType: 'image/png',
                byteCount: png1Buffer.byteLength
              }
            ],
            omittedAssets: [
              {
                assetId: asset2Id,
                relativePath: 'empty-cart.png',
                reason: 'consent-not-granted'
              }
            ],
            confirmedObservationIds: [],
            limitationsNotice: 'Only consented screenshot checkout.png was inspected.'
          };
        }
      }
      await route.fulfill({ response, json });
    });

    await page.getByRole('button', { name: 'Inspect Images & Reconcile' }).click();
    await expect(firstCard.locator('[data-testid^="design-asset-status-"]')).toHaveText(
      'Inspected',
      { timeout: 15_000 }
    );
    await expect(secondCard.locator('[data-testid^="design-asset-status-"]')).toHaveText(
      'Omitted (consent not granted)'
    );

    expect(capturedReconcileBody).not.toBeNull();
    const consentPayload = (
      capturedReconcileBody as unknown as {
        visualTransmissionConsent?: { consentedAssetHashes: string[] };
      }
    ).visualTransmissionConsent;
    expect(consentPayload?.consentedAssetHashes).toEqual([hash1]);
    expect(consentPayload?.consentedAssetHashes).not.toContain(hash2);

    // 5. Verify pre-populated per-screen observation rows and save an observation for empty-cart
    const checkoutRow = page.getByTestId('design-observation-row-checkout-summary');
    const emptyCartRow = page.getByTestId('design-observation-row-empty-cart');
    await expect(checkoutRow).toBeVisible();
    await expect(emptyCartRow).toBeVisible();

    let capturedObservationPut: Record<string, unknown> | null = null;
    await page.route('**/design-observations', async (route) => {
      if (route.request().method() === 'PUT') {
        capturedObservationPut = route.request().postDataJSON() as Record<string, unknown>;
      }
      await route.continue();
    });

    await page.getByTestId('design-observation-element-empty-cart').fill('Empty state CTA button');
    await page.getByTestId('design-observation-note-empty-cart').fill('Navigates back to catalog');
    await page.getByTestId('design-observation-save-empty-cart').click();

    await expect(page.getByTestId('design-observation-saved-empty-cart')).toBeVisible({
      timeout: 10_000
    });
    expect(capturedObservationPut).not.toBeNull();
    const savedObs = (
      capturedObservationPut as unknown as {
        observations: Array<{
          observationId: string;
          designArtifactId: string;
          designRevisionId: string;
          screenId: string;
          observedElement: string;
        }>;
      }
    ).observations[0];
    expect(savedObs?.screenId).toBe('empty-cart');
    expect(savedObs?.observationId).toBe('obs-empty-cart');
    expect(savedObs?.designArtifactId).not.toBe('design-artifact');
    expect(savedObs?.designRevisionId).not.toBe('design-revision');

    // 6. Verify thumbnail click opens and closes the lightbox
    await firstCard.locator('img').click();
    await expect(page.getByTestId('design-asset-lightbox')).toBeVisible();
    await page.getByTestId('design-asset-lightbox-close').click();
    await expect(page.getByTestId('design-asset-lightbox')).toBeHidden();
  });
});
