import { test, expect } from '@playwright/test';

test.describe('Product Knowledge Intake and Source Management', () => {
  test('creates an empty product, ingests pasted and uploaded sources (including DESIGN.md), reloads, edits metadata, appends revisions, renders inert text, and isolates products', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productAName = `Knowledge Alpha ${suffix}`;
    const productASlug = `knowledge-alpha-${suffix}`;
    const productBName = `Knowledge Beta ${suffix}`;
    const productBSlug = `knowledge-beta-${suffix}`;

    // 1. Create a brand-new empty Product A in the browser (no seeding)
    await page.goto('/');
    const createFormA = page.getByTestId('create-product-form');
    await createFormA.locator('input').nth(0).fill(productAName);
    await createFormA.locator('input').nth(1).fill(productASlug);
    await createFormA.getByRole('button', { name: 'Create Product' }).click();

    await expect(page.getByTestId('selected-product-name')).toHaveText(productAName);

    // 2. Open Knowledge Workspace for Product A
    await page.getByTestId('open-product-knowledge').click();
    await expect(page).toHaveURL(/\/knowledge\?productId=/);
    await expect(page.getByTestId('knowledge-page-title')).toBeVisible();
    await expect(page.getByTestId('sources-empty-state')).toBeVisible();

    // 3. Paste a business strategy source with XSS/script payload to verify inert rendering
    const xssPayload =
      '# Vision\n<script>window.__xssExecuted = true;</script>\n<img src=x onerror="window.__xssExecuted = true">';
    await page.getByTestId('source-title-input').fill('Founder Vision');
    await page.getByTestId('source-category-select').selectOption('business-strategy');
    await page.getByTestId('source-content-input').fill(xssPayload);
    await page.getByTestId('create-source-submit').click();

    await expect(page.getByTestId('detail-source-title')).toHaveText('Founder Vision');
    await expect(page.getByTestId('source-inert-content')).toContainText(
      '<script>window.__xssExecuted = true;</script>'
    );
    const xssExecuted = await page.evaluate(
      () => (window as unknown as { __xssExecuted?: boolean }).__xssExecuted
    );
    expect(xssExecuted).toBeUndefined();

    // 4. Upload DESIGN.md with design category
    await page.getByTestId('intake-mode-upload').click();
    await page.getByTestId('source-category-select').selectOption('design');
    await page.getByTestId('source-file-input').setInputFiles({
      name: 'DESIGN.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# Design Guidelines\nPrimary color: #0F172A\n', 'utf8')
    });
    await page.getByTestId('create-source-submit').click();

    await expect(page.getByTestId('detail-source-title')).toHaveText('DESIGN.md');
    await expect(page.getByTestId('source-inert-content')).toContainText('Primary color: #0F172A');
    const r1Hash = (await page.getByTestId('active-revision-hash').textContent())?.trim();
    expect(r1Hash).toBeTruthy();

    // 5. Reject unsupported file format (.pdf) in client-side upload UX
    await page.getByTestId('intake-mode-upload').click();
    await page.getByTestId('source-file-input').setInputFiles({
      name: 'spec.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4', 'utf8')
    });
    await expect(page.getByTestId('knowledge-error')).toContainText('Unsupported file format');

    // 6. Reload the page and verify persisted sources survive reload
    await page.reload();
    await expect(page.getByTestId('sources-list')).toContainText('Founder Vision');
    await expect(page.getByTestId('sources-list')).toContainText('DESIGN.md');

    // Select DESIGN.md again after reload
    await page.getByTestId('sources-list').getByText('DESIGN.md', { exact: true }).first().click();
    await expect(page.getByTestId('detail-source-title')).toHaveText('DESIGN.md');
    await expect(page.getByTestId('active-revision-hash')).toHaveText(r1Hash!);

    // 7. Edit metadata without altering historical revision content or hash
    await page.getByTestId('edit-metadata-title').fill('Design System Guidelines');
    await page.getByTestId('edit-metadata-description').fill('Canonical design notes');
    await page.getByTestId('edit-metadata-submit').click();

    await expect(page.getByTestId('detail-source-title')).toHaveText('Design System Guidelines');
    await expect(page.getByTestId('active-revision-hash')).toHaveText(r1Hash!);
    await expect(page.getByTestId('source-inert-content')).toContainText('Primary color: #0F172A');

    // 8. Append revision R2 and switch between R1 and R2
    await page
      .getByTestId('append-revision-content-input')
      .fill('# Design Guidelines v2\nPrimary color: #1E293B');
    await page.getByTestId('append-revision-submit').click();

    await expect(page.getByTestId('revision-tab-R2')).toBeVisible();
    await expect(page.getByTestId('source-inert-content')).toContainText('Primary color: #1E293B');

    await page.getByTestId('revision-tab-R1').click();
    await expect(page.getByTestId('active-revision-hash')).toHaveText(r1Hash!);
    await expect(page.getByTestId('source-inert-content')).toContainText('Primary color: #0F172A');

    // 9. Create a second Product B and verify complete isolation
    await page.goto('/');
    const createFormB = page.getByTestId('create-product-form');
    await createFormB.locator('input').nth(0).fill(productBName);
    await createFormB.locator('input').nth(1).fill(productBSlug);
    await createFormB.getByRole('button', { name: 'Create Product' }).click();

    await expect(page.getByTestId('selected-product-name')).toHaveText(productBName);
    await page.getByTestId('open-product-knowledge').click();
    await expect(page.getByTestId('sources-empty-state')).toBeVisible();
    await expect(page.getByText('Design System Guidelines')).toHaveCount(0);
    await expect(page.getByText('Founder Vision')).toHaveCount(0);
  });
});
