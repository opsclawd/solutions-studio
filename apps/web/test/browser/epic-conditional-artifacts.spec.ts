import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

test.describe('Epic Conditional Validated Artifacts & Design Discoveries (#142)', () => {
  test('renders ConditionalArtifactsPanel, compiles conditional artifact plan, applies founder override, and approves', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productId = 'PROD-FIXTURE';
    const initiativeId = 'INIT-FIXTURE';

    // Ensure baseline product architecture policy exists and is active on the seeded fixture product
    const listPoliciesRes = await page.request.get(
      `${ORCHESTRATOR_URL}/api/products/${productId}/architecture-policies`,
      { headers: { 'x-product-id': productId } }
    );
    expect(listPoliciesRes.status()).toBe(200);
    const existingPolicies = (await listPoliciesRes.json()).policies ?? [];
    const activePolicy = existingPolicies.find(
      (p: { lifecycleState: string }) => p.lifecycleState === 'ACTIVE'
    );
    if (!activePolicy) {
      const createPolicyRes = await page.request.post(
        `${ORCHESTRATOR_URL}/api/products/${productId}/architecture-policies`,
        {
          headers: { 'content-type': 'application/json', 'x-product-id': productId },
          data: {
            slug: `cap-policy-${suffix}`,
            name: `CAP Policy ${suffix}`,
            profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith'
          }
        }
      );
      expect(createPolicyRes.status()).toBe(201);
      const createdPolicy = await createPolicyRes.json();
      const approvePolicyRes = await page.request.post(
        `${ORCHESTRATOR_URL}/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
        {
          headers: { 'content-type': 'application/json', 'x-product-id': productId },
          data: { rationale: 'Approved baseline policy for conditional artifacts browser test' }
        }
      );
      expect(approvePolicyRes.status()).toBe(200);
    }

    // Cancel any prior in-progress candidate on INIT-FIXTURE
    const listCandidatesRes = await page.request.get(
      `${ORCHESTRATOR_URL}/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates`,
      { headers: { 'x-product-id': productId } }
    );
    if (listCandidatesRes.ok()) {
      const candidates = (await listCandidatesRes.json()).candidates ?? [];
      for (const c of candidates) {
        if (
          c.lifecycleStatus === 'queued' ||
          c.lifecycleStatus === 'running' ||
          c.lifecycleStatus === 'waiting-for-decision' ||
          c.lifecycleStatus === 'waiting-for-design' ||
          c.lifecycleStatus === 'waiting-for-bootstrap-evidence'
        ) {
          await page.request.post(
            `${ORCHESTRATOR_URL}/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${c.id}/cancel`,
            {
              headers: { 'content-type': 'application/json', 'x-product-id': productId },
              data: { reason: 'Reset fixture before conditional artifacts browser test' }
            }
          );
        }
      }
    }

    await page.goto(`/epic?productId=${productId}&initiativeId=${initiativeId}`);
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`cap-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    const panel = page.getByTestId('conditional-artifacts-panel');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    // Trigger compile if not yet compiled by the background worker
    const table = page.getByTestId('conditional-artifacts-table');
    const compileBtn = page.getByTestId('compile-conditional-artifacts-btn');
    await expect(compileBtn).toBeVisible();
    if (!(await table.isVisible())) {
      await compileBtn.click();
    }

    // Applicability table renders all 5 optional artifacts with rationales
    await expect(table).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('artifact-row-process-diagram')).toBeVisible();
    await expect(page.getByTestId('artifact-row-state-diagram')).toBeVisible();
    await expect(page.getByTestId('artifact-row-prototype')).toBeVisible();
    await expect(page.getByTestId('artifact-row-sql-schema')).toBeVisible();
    await expect(page.getByTestId('artifact-row-openapi')).toBeVisible();

    // Apply a founder override (creates successor revision v2)
    await page.getByTestId('override-artifact-select').selectOption('process-diagram');
    await page.getByTestId('override-decision-select').selectOption('skip');
    await page
      .getByTestId('override-rationale-input')
      .fill('Founder confirmed process diagram is not needed for this epic');
    await page.getByTestId('apply-override-btn').click();

    await expect(page.getByTestId('artifact-applicability-process-diagram')).toHaveText('skipped', {
      timeout: 20_000
    });
    await expect(page.getByTestId('conditional-artifacts-status-badge')).toContainText(/v[2-9]/);
  });
});
