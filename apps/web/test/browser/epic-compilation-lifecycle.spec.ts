import { expect, test } from '@playwright/test';

test.describe('Epic Compilation Lifecycle Workspace', () => {
  test('starts greenfield compilation, pauses at waiting-for-design, and resumes via refresh-resume', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Epic Studio ${suffix}`;
    const productSlug = `epic-studio-${suffix}`;
    const initiativeName = `Checkout ${suffix}`;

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

    // Extract productId and initiativeId from the Discovery link
    const discoveryHref = await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Discovery' })
      .first()
      .getAttribute('href');
    expect(discoveryHref).toBeTruthy();
    const query = discoveryHref!.split('?')[1];

    // 2. Navigate to Epic Compilation Workspace
    await page.goto(`/epic?${query}`);
    await expect(page.getByRole('heading', { name: 'Epic Compilation Lifecycle' })).toBeVisible();

    // 3. Start greenfield compilation with design-brief-return
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`checkout-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('design-brief-return');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('epic-candidate-detail')).toBeVisible();
    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('waiting-for-design', {
      timeout: 10_000
    });
    await expect(page.getByTestId('stage-row-resolve-design-branch')).toContainText(
      'waiting-for-design'
    );

    // 4. Switch to no-design and trigger Refresh & Resume
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByLabel('Resume Rationale').fill('Proceed without external design');
    await page.getByRole('button', { name: 'Refresh & Resume' }).click();

    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('compiled-blocked', {
      timeout: 10_000
    });
    await expect(page.getByTestId('candidate-readiness-status')).toHaveText('blocked');
    await expect(page.getByTestId('epic-candidate-detail')).toContainText('MISSING_SCOPE_APPROVAL');
    await expect(page.getByTestId('epic-candidate-detail')).toContainText(
      'UNSEEDED_GREENFIELD_TARGET'
    );
    await expect(page.getByTestId('stage-row-assemble-handoff-candidate')).toContainText(
      'completed'
    );
  });
});
