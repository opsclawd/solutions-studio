import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));

function seedActiveRepository(productId: string, repoId: string, repositorySlug: string): void {
  const repoDir = path.resolve(
    CURRENT_DIR,
    '../../../orchestrator/.review-fixture-store/registered-repositories'
  );
  mkdirSync(repoDir, { recursive: true });
  const nowIso = new Date().toISOString();
  writeFileSync(
    path.join(repoDir, `${repoId}.json`),
    JSON.stringify(
      {
        id: repoId,
        productId,
        provider: 'github',
        repositorySlug,
        defaultBranch: 'main',
        visibility: 'private',
        accessMode: 'read-only',
        status: 'ACTIVE',
        registeredAt: nowIso,
        registeredBy: 'lead-reviewer',
        lastVerifiedAt: nowIso,
        lastVerifiedCommitSha: '1111111111111111111111111111111111111111'
      },
      null,
      2
    )
  );
}

test.describe('Founder Roadmap Review, Approval, and Initiative Selection (#138)', () => {
  test('imports wish list, modifies priorities, edits & approves exact roadmap, selects epic, and preserves selection on later edits', async ({
    page
  }) => {
    test.setTimeout(60_000);
    const suffix = Date.now().toString(36);
    const productName = `Roadmap Studio ${suffix}`;
    const productSlug = `roadmap-studio-${suffix}`;

    // 1. Create Product & Seed Active Repository (test server keeps GITHUB_ALLOWED_REPOS fail-closed)
    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    const [createProdRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/products') && res.request().method() === 'POST'
      ),
      createForm.getByRole('button', { name: 'Create Product' }).click()
    ]);
    expect(createProdRes.ok()).toBe(true);
    const createdProd = (await createProdRes.json()) as { id: string };
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    seedActiveRepository(createdProd.id, `repo-roadmap-${suffix}`, `org/roadmap-${suffix}`);
    await page.reload();
    await page.getByRole('button', { name: productName }).click();
    await expect(page.getByTestId('repository-list')).toContainText(`org/roadmap-${suffix}`);

    // 2. Open Roadmap workspace
    await page.getByTestId('open-product-roadmap').click();
    await expect(page).toHaveURL(/\/roadmap\?productId=/);

    // 3. Import wish list -> extract features -> accept features
    await page
      .getByTestId('wishlist-content-input')
      .fill(
        '- Multi-tenant SSO login\n- Automated billing webhooks\n- Custom CSV reporting export'
      );
    await page.getByTestId('import-wishlist-btn').click();
    await expect(page.getByTestId('roadmap-success-banner')).toContainText(
      'Wish list imported and feature inventory extracted',
      { timeout: 15_000 }
    );

    const acceptButtons = page.locator('[data-testid^="accept-feature-"]');
    await expect(acceptButtons.first()).toBeVisible({ timeout: 10_000 });
    const featureCount = await acceptButtons.count();
    expect(featureCount).toBeGreaterThan(0);
    for (let i = 0; i < featureCount; i++) {
      await acceptButtons.first().click();
      await expect(acceptButtons).toHaveCount(featureCount - i - 1, { timeout: 10_000 });
    }

    // 4. Priorities & Goals -> run prioritization -> modify priority -> generate roadmap
    await page.getByTestId('roadmap-tab-priorities').click();
    await page.getByTestId('run-prioritization-btn').click();
    await expect(page.getByTestId('roadmap-success-banner')).toContainText(
      'Feature prioritization completed',
      { timeout: 15_000 }
    );

    const moveDownBtn = page.locator('[data-testid^="move-priority-down-"]').nth(1);
    if (await moveDownBtn.isEnabled()) {
      await moveDownBtn.click();
      await expect(page.getByTestId('roadmap-success-banner')).toContainText(
        'Priority order updated',
        { timeout: 10_000 }
      );
    }

    const generateBtn = page.getByTestId('generate-roadmap-btn');
    await expect(generateBtn).toBeEnabled();
    const [generateRoadmapRes, roadmapAfterGenerateRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().endsWith(`/api/products/${createdProd.id}/roadmap/generate`) &&
          res.request().method() === 'POST'
      ),
      page.waitForResponse(
        (res) =>
          res.url().endsWith(`/api/products/${createdProd.id}/roadmap`) &&
          res.request().method() === 'GET' &&
          res.status() === 200
      ),
      generateBtn.click()
    ]);
    expect(generateRoadmapRes.ok()).toBe(true);
    expect(roadmapAfterGenerateRes.ok()).toBe(true);
    await expect(page.getByTestId('roadmap-authority-badge')).toHaveText('AI ADVISORY', {
      timeout: 15_000
    });

    // 5. Edit sequence -> creates founder-revised revision -> Approve exact revision
    await page.getByTestId('edit-roadmap-btn').click();
    await expect(page.getByTestId('roadmap-edit-modal')).toBeVisible();
    await page.getByTestId('save-roadmap-edit-btn').click();
    await expect(page.getByTestId('roadmap-revision-summary')).toContainText('founder-revised');

    await page.getByTestId('approval-rationale-input').fill('Founder verified wave 1');
    const [approveRoadmapRes, roadmapAfterApproveRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes(`/api/products/${createdProd.id}/roadmap/revisions/`) &&
          res.url().endsWith('/approve') &&
          res.request().method() === 'POST'
      ),
      page.waitForResponse(
        (res) =>
          res.url().endsWith(`/api/products/${createdProd.id}/roadmap`) &&
          res.request().method() === 'GET' &&
          res.status() === 200
      ),
      page.getByTestId('approve-roadmap-btn').click()
    ]);
    expect(approveRoadmapRes.ok()).toBe(true);
    expect(roadmapAfterApproveRes.ok()).toBe(true);
    await expect(page.getByTestId('roadmap-authority-badge')).toHaveText('FOUNDER APPROVED', {
      timeout: 10_000
    });

    // 6. Select one executable epic -> creates scoped initiative
    const selectBtn = page.locator('[data-testid^="select-epic-btn-"]').first();
    await selectBtn.click();
    await expect(page.getByTestId('epic-selection-modal')).toBeVisible();
    await page.getByTestId('selection-rationale-input').fill('Start with wave 1 epic');
    await page.getByTestId('confirm-epic-selection-btn').click();
    await expect(page.getByTestId('roadmap-success-banner')).toContainText('pinned to roadmap', {
      timeout: 10_000
    });

    // 7. Verify History & Approvals tab shows immutable revisions, audit log, and pinned selection
    await page.getByTestId('roadmap-tab-history').click();
    await expect(page.getByTestId('history-revision-1')).toBeVisible();
    await expect(page.getByTestId('history-revision-2')).toBeVisible();
    await expect(page.getByTestId('history-revision-3')).toBeVisible();
    await expect(page.locator('[data-testid^="approval-audit-"]').first()).toBeVisible();
    const selCard = page.locator('[data-testid^="selection-record-"]').first();
    await expect(selCard).toContainText('Pinned Roadmap Rev #3');

    // 8. Perform a subsequent edit -> verify selected initiative still references Rev #3
    await page.getByTestId('roadmap-tab-roadmap').click();
    await page.getByTestId('edit-roadmap-btn').click();
    await page.getByTestId('save-roadmap-edit-btn').click();
    await expect(page.getByTestId('roadmap-revision-summary')).toContainText('Revision #4');

    await page.getByTestId('roadmap-tab-history').click();
    await expect(selCard).toContainText('Pinned Roadmap Rev #3');
  });

  test('supports direct one-off epic creation without wish list or roadmap', async ({ page }) => {
    const suffix = Date.now().toString(36);
    const productName = `Direct Epic Studio ${suffix}`;
    const productSlug = `direct-epic-studio-${suffix}`;

    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    const [createProdRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/products') && res.request().method() === 'POST'
      ),
      createForm.getByRole('button', { name: 'Create Product' }).click()
    ]);
    expect(createProdRes.ok()).toBe(true);
    const createdProd = (await createProdRes.json()) as { id: string };
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    seedActiveRepository(createdProd.id, `repo-direct-${suffix}`, `org/direct-${suffix}`);
    await page.reload();
    await page.getByRole('button', { name: productName }).click();
    await expect(page.getByTestId('repository-list')).toContainText(`org/direct-${suffix}`);

    await page.getByTestId('open-direct-epic-modal').click();
    await expect(page.getByTestId('direct-epic-modal')).toBeVisible();
    await page.getByTestId('direct-epic-name-input').fill(`Emergency SSO ${suffix}`);
    await page
      .getByTestId('direct-epic-intent-input')
      .fill('Fix SAML callback signature validation immediately.');
    await page.getByTestId('direct-epic-submit-btn').click();

    await expect(page).toHaveURL(/\/discovery\?productId=.*&initiativeId=/, { timeout: 10_000 });
  });
});
