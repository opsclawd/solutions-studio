import { expect, test } from '@playwright/test';

const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test.describe('Founder MVP 6.6 — Cumulative Browser Exit Gate (#152)', () => {
  test('proves two-product isolation, policy approval, knowledge & design intake with unsafe rejection, greenfield bootstrap checklist, and reload recovery', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productAName = `MVP Alpha ${suffix}`;
    const productASlug = `mvp-alpha-${suffix}`;
    const productBName = `MVP Beta ${suffix}`;
    const productBSlug = `mvp-beta-${suffix}`;

    await page.goto('/');

    // 1. Create Product A and Product B from empty state
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productAName);
    await createForm.locator('input').nth(1).fill(productASlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productAName);

    await createForm.locator('input').nth(0).fill(productBName);
    await createForm.locator('input').nth(1).fill(productBSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productBName);

    // Product B starts with missing policy even if Product A is later approved; switch back to Product A
    await expect(page.getByTestId('workflow-policy-badge')).toContainText('missing');
    const productSwitcher = page.getByRole('combobox', { name: 'Active Product' });
    await expect(productSwitcher.locator('option:checked')).toHaveText(productBName);
    await productSwitcher.selectOption({ label: productAName });
    await expect(page.getByTestId('selected-product-name')).toHaveText(productAName);

    // 2. Approve architecture policy for Product A
    const policyPanel = page.getByTestId('architecture-policy-panel');
    await policyPanel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await expect(policyPanel.getByTestId('policy-revision-1')).toBeVisible();
    await policyPanel
      .getByLabel('Founder approval rationale')
      .fill('[SYNTHETIC FIXTURE] Approve MVP policy');
    await policyPanel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(policyPanel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

    // 3. Navigate to Knowledge Workspace -> verify design artifact intake + unsafe SVG rejection
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Knowledge' })
      .click();
    await expect(page).toHaveURL(/\/knowledge\?productId=/);
    await page.getByTestId('workspace-tab-design').click();
    await expect(page.getByTestId('design-packages-panel')).toBeVisible();

    await page.getByTestId('sys-title-input').fill('MVP Design System');
    await page.getByTestId('sys-tool-select').selectOption('claude-design');
    await page
      .getByTestId('sys-design-md-textarea')
      .fill('# MVP Design System\n\n- 8px grid\n- Primary #0F172A');
    await page.getByTestId('sys-submit-btn').click();
    await expect(page.getByTestId('design-artifacts-list')).toContainText('MVP Design System');

    // Unsafe SVG upload rejected cleanly without crashing
    await page.getByTestId('rev-files-input').setInputFiles([
      {
        name: 'unsafe.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from('<svg onload="alert(1)"></svg>', 'utf8')
      }
    ]);
    await page.getByTestId('rev-submit-btn').click();
    await expect(page.getByTestId('design-error-banner')).toBeVisible();

    // Valid PNG + inert HTML upload
    await page.getByTestId('rev-files-input').setInputFiles([
      {
        name: 'screen.png',
        mimeType: 'image/png',
        buffer: Buffer.from(MINIMAL_PNG_BASE64, 'base64')
      },
      {
        name: 'screen.html',
        mimeType: 'text/html',
        buffer: Buffer.from('<main><h1>MVP Screen</h1></main>', 'utf8')
      }
    ]);
    await page.getByTestId('rev-design-md-textarea').fill('# MVP Design System v2');
    await page.getByTestId('rev-submit-btn').click();
    await expect(page.getByTestId('design-rev-tab-r2')).toBeVisible();

    // 4. Launch greenfield planning-only direct epic, test reload recovery, bootstrap checklist, and no-design resume
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Overview' })
      .click();
    await page.getByTestId('open-direct-epic-modal').click();
    await page.getByTestId('direct-epic-mode-greenfield').click();
    await page.getByTestId('direct-epic-name-input').fill(`MVP Greenfield ${suffix}`);
    await page
      .getByTestId('direct-epic-intent-input')
      .fill('Cumulative exit gate greenfield check');
    await page.getByTestId('direct-epic-submit-btn').click();
    await expect(page).toHaveURL(/\/epic\?productId=.*mode=greenfield-planning-only/);

    await page.getByLabel('Prospective Repo Slug').fill(`mvp-gf-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('design-brief-return');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('epic-candidate-detail')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('waiting-for-design', {
      timeout: 10_000
    });

    await page.reload();
    await expect(page.getByTestId('job-recovery-drawer')).toBeVisible({ timeout: 10_000 });

    await expect(page.getByText('PLANNING-ONLY — NOT EXECUTION-READY').first()).toBeVisible({
      timeout: 10_000
    });
    await expect(
      page.getByRole('button', { name: 'Download Planning-Only Bundle (.tar.gz)' })
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Render Immutable Package' })).toBeDisabled();

    const seedOnboarding = page.getByTestId('greenfield-seed-onboarding');
    await expect(seedOnboarding).toBeVisible({ timeout: 10_000 });
    await seedOnboarding.locator('summary').click();
    await expect(page.getByTestId('seed-gate-build-passed')).not.toBeChecked();
    await expect(page.getByTestId('seed-ci-workflow-configured')).not.toBeChecked();

    // Resume via no-design path
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Refresh & Resume' }).click();
    await expect(page.getByTestId('candidate-lifecycle-status')).not.toHaveText(
      'waiting-for-design',
      {
        timeout: 15_000
      }
    );
  });
});
