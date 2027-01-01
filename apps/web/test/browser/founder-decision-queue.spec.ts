import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

test.describe('Founder Decision Queue & Authenticated Authority', () => {
  test('supports defer, reject, modify, bulk preview with cancel + confirm, persistence, and stale/concurrency recovery', async ({
    page,
    request
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Decision Queue ${suffix}`;
    const productSlug = `decision-queue-${suffix}`;
    const initiativeName = `Checkout ${suffix}`;

    // 1. Create Product & Initiative via UI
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

    // 2. Navigate to Discovery workspace and extract productId & initiativeId from URL
    await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Discovery' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/discovery\?productId=.*&initiativeId=/);
    const currentUrl = new URL(page.url());
    const productId = currentUrl.searchParams.get('productId')!;
    const initiativeId = currentUrl.searchParams.get('initiativeId')!;

    // 3. Intake three distinct sources that deterministically produce >= 3 blocking proposals
    const authHeaders = {
      Authorization: 'Bearer test:reviewer',
      'X-Product-Id': productId,
      'X-Initiative-Id': initiativeId
    };
    const seededSources = [
      {
        title: 'Billing Export',
        markdownText:
          '# Billing Export\n\nOperators can trigger billing export of all customer invoices.'
      },
      {
        title: 'Purge Inactive Accounts',
        markdownText:
          '# Purge Inactive Accounts\n\nOperators can purge inactive accounts on demand.'
      },
      {
        title: 'Revoke API Tokens',
        markdownText: '# Revoke API Tokens\n\nOperators can revoke active API tokens immediately.'
      }
    ];
    for (const src of seededSources) {
      const srcRes = await request.post(`${ORCHESTRATOR_URL}/api/products/${productId}/sources`, {
        headers: authHeaders,
        data: {
          initiativeId,
          category: 'feature-intent',
          intakeMethod: 'paste',
          title: src.title,
          content: src.markdownText
        }
      });
      expect(srcRes.ok()).toBe(true);
    }

    // 4. Start discovery session via UI and wait for completion
    await page.getByTestId('discovery-title-input').fill(`Decision Queue Session ${suffix}`);
    await page
      .getByTestId('discovery-intent-input')
      .fill('Reconcile guest cart preview intent with security policy.');
    await page.getByTestId('start-discovery-submit').click();

    await expect(page.getByTestId('selected-discovery-session')).toBeVisible();
    await expect(page.getByTestId('job-status-badge')).toHaveText('succeeded', { timeout: 15_000 });
    const sessionId = ((await page.getByTestId('session-id').textContent()) ?? '').trim();
    expect(sessionId).not.toBe('');

    // 5. Trigger Compile + Analyze + Generate Proposals if not already populated
    const proposalsList = page.getByTestId('clarification-proposals-list');
    if ((await proposalsList.count()) === 0) {
      await page.getByTestId('generate-proposals-btn').click();
    }
    await expect(proposalsList).toBeVisible({ timeout: 10_000 });

    const proposalItems = proposalsList.locator('> li');
    const count = await proposalItems.count();
    expect(count).toBeGreaterThanOrEqual(3);

    const firstTestId = (await proposalItems.nth(0).getAttribute('data-testid'))!;
    const firstProposalId = firstTestId.replace('clarification-proposal-', '');
    const secondTestId = (await proposalItems.nth(1).getAttribute('data-testid'))!;
    const secondProposalId = secondTestId.replace('clarification-proposal-', '');
    const thirdTestId = (await proposalItems.nth(2).getAttribute('data-testid'))!;
    const thirdProposalId = thirdTestId.replace('clarification-proposal-', '');

    // 6. Individual Defer -> stays blocking & persists across reload
    await page.getByTestId(`rationale-input-${firstProposalId}`).fill('Need security sign-off');
    await page.getByTestId(`defer-btn-${firstProposalId}`).click();
    await expect(page.getByTestId(`proposal-status-${firstProposalId}`)).toHaveText('DEFERRED');
    await expect(page.getByTestId('decision-queue-readiness-banner')).toContainText('Blocked');

    await page.reload();
    await expect(page.getByTestId(`proposal-status-${firstProposalId}`)).toHaveText('DEFERRED');

    // 7. Individual Reject -> stays blocking
    await page.getByTestId(`rationale-input-${firstProposalId}`).fill('Rejecting both options');
    await page.getByTestId(`reject-btn-${firstProposalId}`).click();
    await expect(page.getByTestId(`proposal-status-${firstProposalId}`)).toHaveText('REJECTED');
    await expect(page.getByTestId('decision-queue-readiness-banner')).toContainText('Blocked');

    // 8. Concurrent / stale version test: mutate via API behind the UI's back, then try UI action -> conflict banner -> refresh
    const detailRes = await request.get(
      `${ORCHESTRATOR_URL}/api/products/${productId}/discovery-sessions/${sessionId}/proposals/${secondProposalId}`,
      { headers: authHeaders }
    );
    expect(detailRes.ok()).toBe(true);
    const propJson = (await detailRes.json()).proposal as {
      version: number;
      inputDigest: string;
    };

    const apiDefer = await request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/discovery-sessions/${sessionId}/proposals/${secondProposalId}/decide`,
      {
        headers: authHeaders,
        data: {
          action: 'defer',
          expectedVersion: propJson.version,
          expectedInputDigest: propJson.inputDigest,
          rationale: 'Concurrent tab mutation'
        }
      }
    );
    expect(apiDefer.ok()).toBe(true);

    // UI still holds old version -> attempting approve-recommended triggers conflict banner
    await page.getByTestId(`rationale-input-${secondProposalId}`).fill('Stale UI attempt');
    await page.getByTestId(`approve-recommended-btn-${secondProposalId}`).click();
    await expect(page.getByTestId('decision-queue-conflict-banner')).toBeVisible();
    await page.getByTestId('conflict-refresh-btn').click();
    await expect(page.getByTestId(`proposal-status-${secondProposalId}`)).toHaveText('DEFERRED');

    // 9. Explicit Bulk Preview -> Cancel (zero mutation) -> Reopen -> Confirm Bulk Approve
    await page.getByTestId(`bulk-select-${firstProposalId}`).check();
    await page.getByTestId(`bulk-select-${secondProposalId}`).check();
    await page.getByTestId('bulk-preview-btn').click();
    await expect(page.getByTestId('bulk-preview-modal')).toBeVisible();

    // Cancel leaves both proposals un-answered
    await page.getByTestId('bulk-cancel-btn').click();
    await expect(page.getByTestId('bulk-preview-modal')).toBeHidden();
    await expect(page.getByTestId(`proposal-status-${firstProposalId}`)).toHaveText('REJECTED');

    // Reopen & Confirm
    await page.getByTestId('bulk-preview-btn').click();
    await expect(page.getByTestId('bulk-preview-modal')).toBeVisible();
    await page.getByTestId('bulk-rationale-input').fill('Approved together in founder queue');
    await page.getByTestId('bulk-confirm-btn').click();
    await expect(page.getByTestId('bulk-preview-modal')).toBeHidden();
    await expect(page.getByTestId(`proposal-status-${firstProposalId}`)).toHaveText('ANSWERED');
    await expect(page.getByTestId(`proposal-status-${secondProposalId}`)).toHaveText('ANSWERED');

    // 10. Individual Modify -> captures founder evidence and persists across reload
    await page.getByTestId(`rationale-input-${thirdProposalId}`).fill('Custom founder resolution');
    await page.getByTestId(`modify-toggle-btn-${thirdProposalId}`).click();
    await page
      .getByTestId(`modify-content-input-${thirdProposalId}`)
      .fill('Require explicit admin role and audit log before token revocation.');
    await page.getByTestId(`submit-modify-btn-${thirdProposalId}`).click();
    await expect(page.getByTestId(`proposal-status-${thirdProposalId}`)).toHaveText('ANSWERED');
    await expect(page.getByTestId(`answered-summary-${thirdProposalId}`)).toContainText(
      'Founder Evidence:'
    );

    // 11. Reload and verify decision audit history persists
    await page.reload();
    await expect(page.getByTestId(`proposal-status-${thirdProposalId}`)).toHaveText('ANSWERED');
    await expect(page.getByTestId('decision-audit-history')).toBeVisible();
  });
});
