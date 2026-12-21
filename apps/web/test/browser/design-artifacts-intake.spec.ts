import { expect, test } from '@playwright/test';

// Minimal valid 1x1 PNG (67 bytes)
const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test.describe('Design System & External Design Package Intake', () => {
  test('supports no-design path, product DESIGN.md import, initiative package with PNG/HTML/CSS previews, unsafe rejection, successor revision, selection, and approval', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Design Studio ${suffix}`;
    const productSlug = `design-studio-${suffix}`;
    const initiativeName = `Checkout Flow ${suffix}`;

    // 1. Create Product and Initiative in the browser (no seeding)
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

    // Extract productId & initiativeId from the page and navigate to Knowledge Workspace
    await page.getByTestId('open-product-knowledge').click();
    await expect(page).toHaveURL(/\/knowledge\?productId=/);
    const currentUrl = new URL(page.url());
    const productId = currentUrl.searchParams.get('productId')!;
    const initListText = await page
      .goto(`/`)
      .then(() => page.getByTestId('initiative-list').innerHTML());
    const initMatch = initListText.match(/initiativeId=([^"&]+)/);
    if (initMatch?.[1]) {
      await page.goto(
        `/knowledge?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(initMatch[1])}`
      );
    } else {
      await page.goto(`/knowledge?productId=${encodeURIComponent(productId)}`);
    }

    // 2. Switch to Design System & Packages tab and verify clean no-design path
    await page.getByRole('button', { name: 'Design System & Packages' }).click();
    await expect(page.getByTestId('design-packages-panel')).toBeVisible();
    await expect(page.getByTestId('no-design-empty-state')).toBeVisible();

    // 3. Import Product Design System (pasted DESIGN.md)
    await page.getByTestId('sys-title-input').fill('Studio Design System');
    await page.getByTestId('sys-tool-select').selectOption('claude-design');
    await page
      .getByTestId('sys-design-md-textarea')
      .fill('# Studio Design System\n\n- Use 8px spacing grid\n- Primary color #1e293b');
    await page.getByTestId('sys-submit-btn').click();

    await expect(page.getByTestId('design-status-banner')).toBeVisible();
    await expect(page.getByTestId('design-artifacts-list')).toContainText('Studio Design System');
    await expect(page.getByTestId('revision-visual-intent-status')).toHaveText(
      'PROPOSED_REFERENCE'
    );

    // 4. Import Initiative Design Package (PNG screenshot + inert HTML + CSS)
    await page.getByTestId('pkg-title-input').fill('Checkout Package');
    await page.getByTestId('pkg-tool-select').selectOption('google-stitch');
    const pinOptions = await page.getByTestId('pkg-pin-select').locator('option').allTextContents();
    if (pinOptions.length > 1) {
      await page.getByTestId('pkg-pin-select').selectOption({ index: 1 });
    }
    await page.getByTestId('pkg-screen-id').fill('checkout-main');
    await page.getByTestId('pkg-screen-label').fill('Checkout Main');
    await page.getByTestId('pkg-files-input').setInputFiles([
      {
        name: 'checkout.png',
        mimeType: 'image/png',
        buffer: Buffer.from(MINIMAL_PNG_BASE64, 'base64')
      },
      {
        name: 'checkout.html',
        mimeType: 'text/html',
        buffer: Buffer.from('<main><h1>Checkout</h1></main>', 'utf8')
      },
      {
        name: 'checkout.css',
        mimeType: 'text/css',
        buffer: Buffer.from('.checkout { padding: 8px; }', 'utf8')
      }
    ]);
    await page.getByTestId('pkg-submit-btn').click();

    await expect(page.getByTestId('design-artifacts-list')).toContainText('Checkout Package');
    await expect(page.getByTestId('design-conflicts-list')).toBeVisible();

    // 5. Inspect safe image preview and inert HTML text preview
    await page.getByTestId('preview-asset-checkout.png').click();
    await expect(page.getByTestId('design-image-preview')).toBeVisible();

    await page.getByTestId('preview-asset-checkout.html').click();
    await expect(page.getByTestId('design-text-preview')).toContainText(
      '<main><h1>Checkout</h1></main>'
    );

    // 6. Reject unsafe SVG upload cleanly without crashing
    await page.getByTestId('rev-files-input').setInputFiles([
      {
        name: 'evil.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from('<svg onload="alert(1)"></svg>', 'utf8')
      }
    ]);
    await page.getByTestId('rev-submit-btn').click();
    await expect(page.getByTestId('design-error-banner')).toBeVisible();

    // 7. Import successor revision r2, select active revision r1, then approve r2
    await page.getByTestId('rev-files-input').setInputFiles([]);
    await page
      .getByTestId('rev-design-md-textarea')
      .fill('# Checkout Package v2\nUpdated spacing and button hierarchy.');
    await page.getByTestId('rev-submit-btn').click();

    await expect(page.getByTestId('design-rev-tab-r1')).toBeVisible();
    await expect(page.getByTestId('design-rev-tab-r2')).toBeVisible();

    await page.getByTestId('design-rev-tab-r1').click();
    await page.getByTestId('select-active-revision-btn').click();
    await expect(page.getByTestId('design-status-banner')).toBeVisible();

    await page.getByTestId('design-rev-tab-r2').click();
    await page
      .getByTestId('approve-visual-intent-rationale')
      .fill('Approved checkout visual intent');
    await page.getByTestId('approve-visual-intent-btn').click();
    await expect(page.getByTestId('revision-visual-intent-status')).toHaveText(
      'APPROVED_VISUAL_INTENT'
    );
  });
});
