import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

test.describe('Epic Architecture Foundation & Bootstrap Workspace (#182)', () => {
  test('renders ArchitectureFoundationPanel, compiles greenfield foundation, exports planning-only Markdown, and approves foundation', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productId = 'PROD-FIXTURE';
    const initiativeId = 'INIT-FIXTURE';

    // Approve baseline product architecture policy on the seeded fixture product (which already has approved BASE-001)
    const createPolicyRes = await page.request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/architecture-policies`,
      {
        headers: {
          'content-type': 'application/json',
          'x-product-id': productId
        },
        data: {
          slug: `foundation-policy-${suffix}`,
          name: `Foundation Policy ${suffix}`,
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
        data: { rationale: 'Approved baseline policy for foundation browser test' }
      }
    );
    expect(approvePolicyRes.status()).toBe(200);

    await page.goto(`/epic?productId=${productId}&initiativeId=${initiativeId}`);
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
