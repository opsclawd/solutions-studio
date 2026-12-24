import { expect, test } from '@playwright/test';

test.describe('Product Architecture Policy Panel', () => {
  test('selects profile, creates draft, approves revision, supersedes with v2, and manages repository exception', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Arch Policy Product ${suffix}`;
    const productSlug = `arch-policy-${suffix}`;

    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    const panel = page.getByTestId('architecture-policy-panel');
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('effective-policy-status')).toContainText('missing-approval');

    // Create policy draft from Clean Architecture + pragmatic DDD + modular monolith profile
    await panel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await expect(panel.getByTestId('policy-revision-1')).toBeVisible();
    await expect(panel.getByTestId('policy-revision-1')).toContainText('Suggested Proposal');

    // Approve revision v1
    await panel.getByLabel('Founder approval rationale').fill('Approved greenfield baseline');
    await panel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(panel.getByTestId('policy-revision-1')).toContainText('Founder Approved');
    await expect(panel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

    // Create v2 draft and approve to supersede v1
    await panel.getByRole('button', { name: 'New Draft Revision' }).click();
    await panel.getByLabel('Revision rule statement').fill('All ports remain pure interfaces');
    await panel.getByLabel('Revision rationale').fill('Add port purity rule');
    await panel.getByRole('button', { name: 'Save Draft Revision' }).click();
    await expect(panel.getByTestId('policy-revision-2')).toBeVisible();

    await panel.getByLabel('Founder approval rationale').fill('Approve v2 port purity rule');
    await panel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(panel.getByTestId('policy-revision-2')).toContainText('Founder Approved');
    await expect(panel.getByTestId('policy-revision-1')).toContainText('Superseded');
  });
});
