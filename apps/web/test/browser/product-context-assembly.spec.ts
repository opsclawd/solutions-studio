import { expect, test } from '@playwright/test';

const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test.describe('Product Knowledge Workspace & Context Assembly', () => {
  test('supports intake-to-context journey, design-system & no-design paths, fail-closed errors, historical staleness, and review/handoff navigation', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Context Studio ${suffix}`;
    const productSlug = `context-studio-${suffix}`;
    const initiativeName = `Onboarding ${suffix}`;

    // 1. Create Product & Initiative in browser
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

    await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Knowledge' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/knowledge\?productId=.*&initiativeId=/);
    await expect(page.getByTestId('knowledge-status-bar')).toBeVisible();

    // 2. Add Knowledge Source
    await page.getByTestId('source-title-input').fill('Founder Vision');
    await page.getByTestId('source-category-select').selectOption('business-strategy');
    await page.getByTestId('source-content-input').fill('Vision v1: deliver fast onboarding.');
    await page.getByTestId('create-source-submit').click();
    await expect(page.getByTestId('sources-list')).toContainText('Founder Vision');

    // 3. Verify Repositories & Snapshots tab renders cleanly
    await page.getByTestId('workspace-tab-repositories').click();
    await expect(page.getByTestId('register-repository-form')).toBeVisible();

    // 4. Preview Context on clean no-design path
    await page.getByTestId('workspace-tab-context').click();
    await expect(page.getByTestId('context-assembly-panel')).toBeVisible();
    await page.getByTestId('preview-context-button').click();
    await expect(page.getByTestId('context-manifest-preview')).toBeVisible();
    await expect(page.getByTestId('context-no-design-notice')).toBeVisible();
    await expect(page.getByTestId('context-visual-disclosure')).toBeVisible();

    // 5. Import Product Design System & Initiative Design Package
    await page.getByTestId('workspace-tab-design').click();
    await expect(page.getByTestId('design-packages-panel')).toBeVisible();

    await page.getByTestId('sys-title-input').fill('Studio System');
    await page.getByTestId('sys-tool-select').selectOption('claude-design');
    await page.getByTestId('sys-design-md-textarea').fill('# Studio System\nPrimary: #0f172a');
    await page.getByTestId('sys-submit-btn').click();
    await expect(page.getByTestId('design-artifacts-list')).toContainText('Studio System');

    await page.getByTestId('pkg-title-input').fill('Onboarding Package');
    await page.getByTestId('pkg-tool-select').selectOption('google-stitch');
    await page.getByTestId('pkg-screen-id').fill('scr-onboard');
    await page.getByTestId('pkg-screen-label').fill('Onboarding Screen');
    await page.getByTestId('pkg-files-input').setInputFiles([
      {
        name: 'onboard.png',
        mimeType: 'image/png',
        buffer: Buffer.from(MINIMAL_PNG_BASE64, 'base64')
      },
      {
        name: 'onboard.html',
        mimeType: 'text/html',
        buffer: Buffer.from('<main><h1>Welcome</h1></main>', 'utf8')
      }
    ]);
    await page.getByTestId('pkg-submit-btn').click();
    await expect(page.getByTestId('design-artifacts-list')).toContainText('Onboarding Package');

    // 6. Save combined Context Manifest with required source + design artifacts
    await page.getByTestId('workspace-tab-context').click();
    const firstReqCheckbox = page.locator('[data-testid^="source-require-"]').first();
    await firstReqCheckbox.check();

    await page.getByTestId('save-context-manifest-button').click();
    await expect(page.getByTestId('context-assembly-notice')).toContainText(
      'Saved context manifest'
    );
    await expect(page.getByTestId('context-manifest-preview')).toContainText('scr-onboard');
    await expect(page.getByTestId('context-manifest-preview')).toContainText('onboard.png');
    await expect(page.getByTestId('context-rendered-payload')).toContainText(
      '<main><h1>Welcome</h1></main>'
    );
    await expect(page.getByTestId('context-manifest-history')).toBeVisible();

    // 7. Fail-closed error display when required source exceeds budget
    await page.getByTestId('context-max-total-bytes').fill('10');
    await page.getByTestId('context-max-item-bytes').fill('10');
    await page.getByTestId('context-max-design-bytes').fill('10');
    await page.getByTestId('preview-context-button').click();
    await expect(page.getByTestId('context-assembly-error')).toBeVisible();

    // Reset bounds for normal inspection
    await page.getByTestId('context-max-total-bytes').fill('262144');
    await page.getByTestId('context-max-item-bytes').fill('65536');
    await page.getByTestId('context-max-design-bytes').fill('131072');

    // 8. Append source revision v2 and verify historical manifest shows staleness + v1 evidence
    await page.getByTestId('workspace-tab-sources').click();
    await page.locator('[data-testid^="source-item-"]').first().click();
    await page.getByTestId('append-revision-content-input').fill('Vision v2: updated scope.');
    await page.getByTestId('append-revision-submit').click();
    await expect(page.getByTestId('revision-tab-R2')).toBeVisible();

    await page.getByTestId('workspace-tab-context').click();
    await page.locator('[data-testid^="inspect-manifest-"]').first().click();
    await expect(page.getByTestId('context-staleness-banner')).toBeVisible();
    await expect(page.getByTestId('context-rendered-payload')).toContainText(
      'Vision v1: deliver fast onboarding.'
    );

    // 9. Verify review, handoff, and legacy review navigation links
    await expect(page.getByTestId('knowledge-link-handoff')).toHaveAttribute(
      'href',
      /\/handoff\?productId=/
    );
    await expect(page.getByTestId('knowledge-link-legacy-review')).toHaveAttribute(
      'href',
      '/review'
    );
    await page.getByTestId('knowledge-link-review').click();
    await expect(page).toHaveURL(/\/review/);
  });
});
