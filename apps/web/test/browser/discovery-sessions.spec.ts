import { expect, test } from '@playwright/test';

test.describe('Persistent Discovery Sessions & Background Job Lifecycle', () => {
  test('starts discovery session, persists across browser reload, and deduplicates idempotent submissions', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Discovery Studio ${suffix}`;
    const productSlug = `discovery-studio-${suffix}`;
    const initiativeName = `Billing ${suffix}`;

    // 1. Create Product & Initiative
    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    const initForm = page.getByTestId('create-initiative-form');
    await initForm.locator('input').nth(0).fill(initiativeName);
    await initForm.getByRole('button', { name: 'Create Initiative' }).click();
    await expect(page.getByTestId('initiative-list')).toContainText(initiativeName);

    // 2. Navigate to Discovery workspace
    await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Discovery' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/discovery\?productId=.*&initiativeId=/);

    // 3. Start discovery session with idempotency key
    const idemKey = `billing-idem-${suffix}`;
    await page.getByTestId('discovery-title-input').fill('Usage Metering Discovery');
    await page
      .getByTestId('discovery-intent-input')
      .fill('Analyze usage-based billing requirements and gaps.');
    await page.getByTestId('discovery-idempotency-input').fill(idemKey);
    await page.getByTestId('start-discovery-submit').click();

    await expect(page.getByTestId('selected-discovery-session')).toBeVisible();
    const sessionId = (await page.getByTestId('session-id').textContent())?.trim();
    const jobId = (await page.getByTestId('job-id').textContent())?.trim();
    expect(sessionId).toBeTruthy();
    expect(jobId).toBeTruthy();

    // Wait for background worker to complete the 3 baseline stages
    await expect(page.getByTestId('job-status-badge')).toHaveText('succeeded', { timeout: 10_000 });
    await expect(page.getByTestId('job-checkpoints-list')).toContainText(
      'validate-scope-and-inputs'
    );
    await expect(page.getByTestId('job-checkpoints-list')).toContainText(
      'finalize-session-snapshot'
    );

    // 4. Reload browser page and verify URL-persisted session & job state survive
    await page.reload();
    await expect(page.getByTestId('session-id')).toHaveText(sessionId!);
    await expect(page.getByTestId('job-id')).toHaveText(jobId!);
    await expect(page.getByTestId('job-status-badge')).toHaveText('succeeded');

    // 5. Resubmit with the same idempotency key -> idempotent replay (same job ID)
    await page.getByTestId('discovery-title-input').fill('Usage Metering Discovery');
    await page
      .getByTestId('discovery-intent-input')
      .fill('Analyze usage-based billing requirements and gaps.');
    await page.getByTestId('discovery-idempotency-input').fill(idemKey);
    await page.getByTestId('start-discovery-submit').click();

    await expect(page.getByTestId('discovery-info-banner')).toContainText('Idempotent replay');
    await expect(page.getByTestId('job-id')).toHaveText(jobId!);
  });
});
