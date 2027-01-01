import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

test.describe('Epic Whole-Epic Story Set & Decomposition Workspace (#143)', () => {
  test('renders StorySetPanel, compiles multi-story set, and approves/promotes atomically', async ({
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
            slug: `ss-policy-${suffix}`,
            name: `Story Set Policy ${suffix}`,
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
          data: { rationale: 'Approved baseline policy for story-set browser test' }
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
              data: { reason: 'Reset fixture before story-set browser test' }
            }
          );
        }
      }
    }

    await page.goto(`/epic?productId=${productId}&initiativeId=${initiativeId}`);
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`story-set-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    // Approve upstream foundation & shared solution design if needed
    const foundationPanel = page.getByTestId('architecture-foundation-panel');
    await expect(foundationPanel).toBeVisible({ timeout: 10_000 });
    const compileFoundationBtn = foundationPanel.getByRole('button', {
      name: 'Compile Foundation'
    });
    if (await compileFoundationBtn.isVisible().catch(() => false)) {
      await compileFoundationBtn.click();
    }
    const approveFoundationInput = foundationPanel.getByPlaceholder(
      'Founder approval rationale...'
    );
    if (await approveFoundationInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await approveFoundationInput.fill('Approved foundation for story set test');
      await foundationPanel.getByRole('button', { name: 'Approve Foundation' }).click();
    }

    const ssdPanel = page.getByTestId('shared-solution-design-panel');
    await expect(ssdPanel).toBeVisible({ timeout: 10_000 });
    const compileSsdBtn = ssdPanel.getByRole('button', { name: 'Compile Shared Design' });
    if (await compileSsdBtn.isVisible().catch(() => false)) {
      await compileSsdBtn.click();
    }
    const approveSsdInput = ssdPanel.getByPlaceholder('Human approval rationale...');
    if (await approveSsdInput.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await approveSsdInput.fill('Approved shared design for story set test');
      await ssdPanel.getByRole('button', { name: 'Approve Shared Design' }).click();
    }

    const storySetPanel = page.getByTestId('story-set-panel');
    await expect(storySetPanel).toBeVisible({ timeout: 10_000 });

    const compileBtn = storySetPanel.getByRole('button', { name: 'Compile Story Set' });
    if (await compileBtn.isVisible().catch(() => false)) {
      await compileBtn.click();
    }

    await expect(storySetPanel).toContainText('READY_FOR_APPROVAL', { timeout: 15_000 });
    await expect(storySetPanel).toContainText('staged');

    const approveBtn = storySetPanel.getByRole('button', { name: 'Approve & Promote Story Set' });
    await expect(approveBtn).toBeEnabled({ timeout: 10_000 });
    await approveBtn.click();

    await expect(storySetPanel).toContainText('APPROVED', { timeout: 10_000 });
    await expect(storySetPanel).toContainText('promoted');
  });
});
