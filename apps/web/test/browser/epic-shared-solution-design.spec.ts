import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

test.describe('Epic Shared Solution Design & Contracts Workspace (#141)', () => {
  test('renders SharedSolutionDesignPanel, compiles shared design, transitions engineering decision, and approves', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productId = 'PROD-FIXTURE';
    const initiativeId = 'INIT-FIXTURE';

    // Ensure baseline product architecture policy exists and is approved on the seeded fixture product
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
          headers: {
            'content-type': 'application/json',
            'x-product-id': productId
          },
          data: {
            slug: `ssd-policy-${suffix}`,
            name: `SSD Policy ${suffix}`,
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
          data: { rationale: 'Approved baseline policy for shared solution design browser test' }
        }
      );
      expect(approvePolicyRes.status()).toBe(200);
    }

    // Cancel any prior in-progress candidate on INIT-FIXTURE so Start Compilation does not 409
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
              data: { reason: 'Reset fixture before shared solution design browser test' }
            }
          );
        }
      }
    }

    await page.goto(`/epic?productId=${productId}&initiativeId=${initiativeId}`);
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`ssd-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    // Wait for the newly started candidate to load before interacting with stage panels
    const candidateDetail = page.getByTestId('epic-candidate-detail');
    await expect(candidateDetail).toBeVisible({ timeout: 10_000 });
    await expect(candidateDetail).toContainText(`ssd-svc-${suffix}`, { timeout: 10_000 });

    // Ensure architecture foundation is compiled and approved before compiling shared solution design
    const foundationPanel = page.getByTestId('architecture-foundation-panel');
    await expect(foundationPanel).toBeVisible({ timeout: 10_000 });
    const approveFoundationInput = foundationPanel.getByPlaceholder(
      'Founder approval rationale...'
    );
    const compileFoundationBtn = foundationPanel.getByRole('button', {
      name: 'Compile Foundation'
    });
    if (!(await approveFoundationInput.isVisible().catch(() => false))) {
      await expect(compileFoundationBtn).toBeVisible({ timeout: 10_000 });
      await compileFoundationBtn.click();
    }
    await expect(approveFoundationInput).toBeVisible({ timeout: 15_000 });
    await approveFoundationInput.fill('Approved foundation for shared design');
    await foundationPanel.getByRole('button', { name: 'Approve Foundation' }).click();
    await expect(foundationPanel).toContainText('APPROVED', { timeout: 10_000 });

    const ssdPanel = page.getByTestId('shared-solution-design-panel');
    await expect(ssdPanel).toBeVisible({ timeout: 10_000 });

    const compileSsdBtn = ssdPanel.getByRole('button', { name: 'Compile Shared Design' });
    if (
      !(await ssdPanel
        .getByText('Shared Boundaries')
        .isVisible()
        .catch(() => false))
    ) {
      await expect(compileSsdBtn).toBeVisible({ timeout: 10_000 });
      await compileSsdBtn.click();
    }

    await expect(ssdPanel).toContainText('Shared Boundaries', { timeout: 15_000 });
    await expect(ssdPanel).toContainText('Integration Contracts');
    await expect(ssdPanel).toContainText('Owner: target-repository');

    // Approve shared solution design with human rationale
    const approvalInput = ssdPanel.getByPlaceholder('Human approval rationale...');
    await expect(approvalInput).toBeVisible({ timeout: 10_000 });
    await approvalInput.fill('Approved shared solution design in browser');
    await ssdPanel.getByRole('button', { name: 'Approve Shared Design' }).click();
    await expect(ssdPanel).toContainText('APPROVED', { timeout: 10_000 });
  });
});
