import { expect, test } from '@playwright/test';

test.describe('Epic Architecture Foundation & Bootstrap Workspace (#182)', () => {
  test('renders ArchitectureFoundationPanel, compiles greenfield foundation, exports planning-only Markdown, and approves foundation', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Foundation Studio ${suffix}`;
    const productSlug = `foundation-studio-${suffix}`;
    const initiativeName = `Orders ${suffix}`;

    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    // Approve baseline product architecture policy so stage 2 can compile foundation
    const archPanel = page.getByTestId('architecture-policy-panel');
    await expect(archPanel).toBeVisible();
    await archPanel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await expect(archPanel.getByTestId('policy-revision-1')).toBeVisible();
    await archPanel.getByLabel('Founder approval rationale').fill('Approved baseline policy');
    await archPanel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(archPanel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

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
    await page.getByLabel('Prospective Repo Slug').fill(`orders-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    const foundationPanel = page.getByTestId('architecture-foundation-panel');
    await expect(foundationPanel).toBeVisible({ timeout: 10_000 });

    // Compile foundation if not already compiled by stage 2
    const compileBtn = foundationPanel.getByRole('button', { name: 'Compile Foundation' });
    if (await compileBtn.isVisible().catch(() => false)) {
      await compileBtn.click();
    }

    await expect(foundationPanel.getByTestId('foundation-planning-only-banner')).toBeVisible({
      timeout: 10_000
    });
    await expect(foundationPanel).toContainText(
      'Operator Pre-Admission Checklist (Manual Outside Studio)'
    );
    await expect(foundationPanel).toContainText('Executable Foundation Stories (Post-Seed Only)');

    // Export portable Markdown bundle
    await foundationPanel.getByRole('button', { name: 'Export Portable Markdown' }).click();
    await expect(foundationPanel).toContainText('Portable Markdown Export');
    await expect(foundationPanel).toContainText('architecture/bootstrap-checklist.md');

    // Approve foundation with rationale -> remains planning-only until seed is verified
    await foundationPanel
      .getByPlaceholder('Founder approval rationale...')
      .fill('Approved greenfield architecture foundation');
    await foundationPanel.getByRole('button', { name: 'Approve Foundation' }).click();
    await expect(foundationPanel).toContainText('APPROVED', { timeout: 10_000 });
    await expect(foundationPanel.getByTestId('foundation-planning-only-banner')).toBeVisible();
  });
});
