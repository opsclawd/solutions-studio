import { expect, test } from '@playwright/test';

test.describe('Epic Behavioral Specification Workspace (#140)', () => {
  test('renders BehavioralSpecPanel, compiles specification, and handles fail-closed approval', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Spec Studio ${suffix}`;
    const productSlug = `spec-studio-${suffix}`;
    const initiativeName = `Billing ${suffix}`;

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

    const discoveryHref = await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Discovery' })
      .first()
      .getAttribute('href');
    expect(discoveryHref).toBeTruthy();
    const query = discoveryHref!.split('?')[1];

    await page.goto(`/epic?${query}`);
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`billing-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('behavioral-spec-panel')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('compiled-blocked', {
      timeout: 10_000
    });

    // Behavioral spec should be compiled automatically by stage 1
    await expect(page.getByTestId('behavioral-spec-status')).toHaveText('DRAFT');
    await expect(page.getByTestId('behavioral-spec-authority')).toHaveText(
      'proposed-specification'
    );
    await expect(page.getByTestId('spec-section-objective')).toBeVisible();
    await expect(page.getByTestId('behavioral-spec-readiness-blockers')).toBeVisible();

    // Attempting to approve without an approved baseline fails closed
    await page.getByTestId('approve-behavioral-spec-btn').click();
    await expect(page.getByTestId('behavioral-spec-error')).toBeVisible();
  });
});
