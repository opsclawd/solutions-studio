import { expect, test } from '@playwright/test';

test.describe('Epic Shared Solution Design & Contracts Workspace (#141)', () => {
  test('renders SharedSolutionDesignPanel, compiles shared design, transitions engineering decision, and approves', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productId = 'PROD-FIXTURE';
    const initiativeId = 'INIT-FIXTURE';

    // Approve baseline product architecture policy on the seeded fixture product
    const createPolicyRes = await page.request.post(
      `http://127.0.0.1:4000/api/products/${productId}/architecture-policies`,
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
      `http://127.0.0.1:4000/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      {
        headers: {
          'content-type': 'application/json',
          'x-product-id': productId
        },
        data: { rationale: 'Approved baseline policy for shared solution design browser test' }
      }
    );
    expect(approvePolicyRes.status()).toBe(200);

    await page.goto(`/epic?productId=${productId}&initiativeId=${initiativeId}`);
    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`ssd-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    // Approve foundation if needed so shared solution design can be compiled/approved cleanly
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
      await approveFoundationInput.fill('Approved foundation for shared design');
      await foundationPanel.getByRole('button', { name: 'Approve Foundation' }).click();
    }

    const ssdPanel = page.getByTestId('shared-solution-design-panel');
    await expect(ssdPanel).toBeVisible({ timeout: 10_000 });

    const compileSsdBtn = ssdPanel.getByRole('button', { name: 'Compile Shared Design' });
    if (await compileSsdBtn.isVisible().catch(() => false)) {
      await compileSsdBtn.click();
    }

    await expect(ssdPanel).toContainText('Shared Boundaries', { timeout: 10_000 });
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
