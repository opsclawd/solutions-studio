import { expect, test } from '@playwright/test';

const ORCHESTRATOR_URL = process.env.NEXT_PUBLIC_ORCHESTRATOR_URL ?? 'http://127.0.0.1:4100';

/**
 * Deterministic synthetic browser/API end-to-end verification for #133:
 * Uses the `fake` generation provider and `test` auth provider fixtures.
 * This is a synthetic CI verification suite and makes no claim of a real human pilot.
 */
test.describe('Integrated Founder Discovery Readiness & Baseline Workspace (#133)', () => {
  test('exercises intake, reload recovery, grouped decisions, grouped requirements, initial freeze, reopen scope, and successor baseline', async ({
    page,
    request
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Readiness Studio ${suffix}`;
    const productSlug = `readiness-studio-${suffix}`;
    const initiativeName = `Checkout Flow ${suffix}`;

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

    await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Discovery' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/discovery\?productId=.*&initiativeId=/);
    const discoveryUrl = new URL(page.url());
    const productId = discoveryUrl.searchParams.get('productId')!;
    const initiativeId = discoveryUrl.searchParams.get('initiativeId')!;

    const authHeaders = {
      Authorization: 'Bearer test:reviewer',
      'X-Product-Id': productId,
      'X-Initiative-Id': initiativeId
    };

    // Activate initiative so scope-active-and-valid passes
    const activateRes = await request.patch(
      `${ORCHESTRATOR_URL}/api/products/${productId}/initiatives/${initiativeId}`,
      {
        headers: authHeaders,
        data: { toState: 'ACTIVE' }
      }
    );
    expect(activateRes.ok()).toBe(true);

    // Seed knowledge source
    const srcRes = await request.post(`${ORCHESTRATOR_URL}/api/products/${productId}/sources`, {
      headers: authHeaders,
      data: {
        initiativeId,
        category: 'feature-intent',
        intakeMethod: 'paste',
        title: 'Checkout Approval Policy',
        content: '# Checkout Approval\n\nHigh-value checkouts require human approval.'
      }
    });
    expect(srcRes.ok()).toBe(true);

    // 2. Open integrated /review workspace on Discovery tab and submit feature intent
    await page.goto(`/review?productId=${productId}&initiativeId=${initiativeId}&tab=discovery`);
    const discoveryPanel = page.getByRole('main').getByTestId('discovery-context-panel');
    await expect(page.getByRole('main').getByTestId('review-workspace')).toBeVisible();
    await expect(discoveryPanel).toBeVisible();

    await discoveryPanel.getByTestId('discovery-title-input').fill(`Checkout Discovery ${suffix}`);
    await discoveryPanel
      .getByTestId('discovery-intent-input')
      .fill('Implement checkout approval workflow with audit trail.');
    await discoveryPanel.getByTestId('start-discovery-submit').click();

    await expect(page.getByTestId('job-status-badge')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('job-status-badge')).toHaveText(
      /succeeded|waiting-for-decision/,
      {
        timeout: 20_000
      }
    );

    const urlAfterStart = new URL(page.url());
    const sessionId = urlAfterStart.searchParams.get('sessionId');
    expect(sessionId).toBeTruthy();

    // 3. Reload browser mid-flow and confirm session resumes without duplicate jobs
    await page.reload();
    await expect(page.getByRole('main').getByTestId('review-workspace')).toBeVisible();
    await expect(page.getByRole('main').getByTestId('discovery-context-panel')).toBeVisible();
    await expect(page.getByTestId('active-session-status')).toBeVisible();

    // 4. Inspect Readiness tab while blocked and verify fail-closed API freeze
    await page.getByTestId('tab-readiness-btn').click();
    await expect(page.getByTestId('discovery-readiness-panel')).toBeVisible();
    await expect(page.getByTestId('readiness-status-badge')).toHaveText('BLOCKED');
    await expect(page.getByTestId('freeze-discovery-baseline-submit')).toBeDisabled();

    const digestText = (
      (await page.getByTestId('readiness-input-digest').textContent()) ?? ''
    ).trim();
    const blockedFreezeRes = await request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/discovery-sessions/${sessionId}/baselines/freeze`,
      {
        headers: authHeaders,
        data: {
          expectedReadinessDigest: digestText,
          confirmExactBaselineInput: true
        }
      }
    );
    expect(blockedFreezeRes.status()).toBe(409);

    // 5. Resolve any open decisions in Decision Queue and reconcile
    await page.getByTestId('tab-decisions-btn').click();
    await expect(page.getByTestId('clarification-proposals-section')).toBeVisible();
    const approveButtons = page.locator('[data-testid^="approve-recommended-btn-"]');
    const approveCount = await approveButtons.count();
    for (let i = 0; i < approveCount; i++) {
      const btn = approveButtons.first();
      const testId = (await btn.getAttribute('data-testid')) ?? '';
      const proposalId = testId.replace('approve-recommended-btn-', '');
      await page.getByTestId(`rationale-input-${proposalId}`).fill('Approved in browser E2E');
      await btn.click();
      await expect(page.getByTestId(`proposal-status-${proposalId}`)).toHaveText('ANSWERED');
    }
    if (approveCount > 0) {
      const reconcileBtn = page.getByTestId('reconcile-discovery-decisions-btn');
      await reconcileBtn.click();
      await expect(reconcileBtn).toHaveText('Reconcile Decisions', { timeout: 15_000 });
      await expect(reconcileBtn).toBeEnabled({ timeout: 15_000 });
    }

    // 6. Review & accept routine requirements in grouped Requirements tab
    await page.getByTestId('view-by-requirement-btn').click();
    await expect(page.getByTestId('requirement-list')).toBeVisible();
    await page.getByTestId('group-by-reviewState').click();
    const acceptPendingGroupBtn = page.getByTestId('accept-group-PENDING');
    if ((await acceptPendingGroupBtn.count()) > 0) {
      await page
        .getByTestId('group-accept-rationale')
        .fill('Routine candidate requirements accepted in grouped review');
      await acceptPendingGroupBtn.click();
      await expect(acceptPendingGroupBtn).toHaveCount(0, { timeout: 15_000 });
    }

    // 7. Return to Readiness tab and explicitly freeze initial baseline
    await page.getByTestId('tab-readiness-btn').click();
    await expect(page.getByTestId('readiness-input-references')).toBeVisible();
    await expect(page.getByTestId('readiness-approval-references')).toBeVisible();
    await expect(page.getByTestId('readiness-status-badge')).toHaveText(/READY/);

    await page.getByTestId('confirm-exact-baseline-input').check();
    await page.getByTestId('freeze-discovery-baseline-submit').click();
    await expect(page.locator('[data-testid^="historical-baseline-"]').first()).toBeVisible({
      timeout: 10_000
    });
    const firstBaselineCount = await page.locator('[data-testid^="historical-baseline-"]').count();
    expect(firstBaselineCount).toBe(1);

    // 8. Reopen scope without losing historical baseline, then freeze successor baseline
    await page.getByTestId('tab-discovery-btn').click();
    await page.getByTestId('toggle-reopen-scope-button').click();
    await page
      .getByTestId('reopen-intent-input')
      .fill('Checkout approval workflow with post-MVP refund audit.');
    await page.getByTestId('reopen-rationale-input').fill('Add post-MVP refund audit');
    const [reopenResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/reopen') && res.request().method() === 'POST'
      ),
      page.getByTestId('reopen-scope-submit').click()
    ]);
    expect(reopenResponse.ok()).toBe(true);
    const reopenPayload = (await reopenResponse.json()) as { job?: { id?: string } };
    const reopenedJobId = reopenPayload.job?.id;
    expect(reopenedJobId).toBeTruthy();

    await expect(page.getByTestId('reopen-scope-submit')).toBeHidden({ timeout: 10_000 });
    await expect
      .poll(
        async () => {
          const detailRes = await request.get(
            `${ORCHESTRATOR_URL}/api/products/${productId}/discovery-sessions/${sessionId}`,
            { headers: authHeaders }
          );
          const detail = (await detailRes.json()) as {
            latestJob?: { id?: string; status?: string };
          };
          return detail.latestJob?.id === reopenedJobId ? detail.latestJob?.status : 'stale';
        },
        { timeout: 20_000 }
      )
      .toMatch(/^(succeeded|waiting-for-decision)$/);

    await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/api/requirements/review-state') && res.status() === 200
      ),
      page.getByTestId('view-by-requirement-btn').click()
    ]);
    await page.getByTestId('group-by-reviewState').click();
    const acceptReopenedBtn = page.getByTestId('accept-group-PENDING');
    if ((await acceptReopenedBtn.count()) > 0) {
      await page.getByTestId('group-accept-rationale').fill('Accepted reopened scope revisions');
      await acceptReopenedBtn.click();
      await expect(acceptReopenedBtn).toHaveCount(0, { timeout: 15_000 });
    }

    await page.getByTestId('tab-readiness-btn').click();
    await expect(page.getByTestId('readiness-status-badge')).toHaveText(/READY/, {
      timeout: 15_000
    });
    await page
      .getByTestId('freeze-supersession-rationale')
      .fill('Supersedes initial baseline with refund audit');
    await page.getByTestId('confirm-exact-baseline-input').check();
    await page.getByTestId('freeze-discovery-baseline-submit').click();

    await expect(page.locator('[data-testid^="historical-baseline-"]')).toHaveCount(2, {
      timeout: 10_000
    });
  });

  test('supports explicit no-design path, /discovery readiness bridge, and fail-closed stale/unauthorized API checks', async ({
    page,
    request
  }) => {
    const suffix = `${Date.now().toString(36)}-nd`;
    const authHeaders = {
      Authorization: 'Bearer test:reviewer'
    };

    const prodRes = await request.post(`${ORCHESTRATOR_URL}/api/products`, {
      headers: authHeaders,
      data: { name: `NoDesign ${suffix}`, slug: `nodesign-${suffix}` }
    });
    expect(prodRes.ok()).toBe(true);
    const productId = (await prodRes.json()).id as string;

    const initRes = await request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/initiatives`,
      {
        headers: authHeaders,
        data: { name: `Init ${suffix}`, slug: `init-${suffix}` }
      }
    );
    expect(initRes.ok()).toBe(true);
    const initiativeId = (await initRes.json()).id as string;

    await request.patch(
      `${ORCHESTRATOR_URL}/api/products/${productId}/initiatives/${initiativeId}`,
      {
        headers: authHeaders,
        data: { toState: 'ACTIVE' }
      }
    );

    await page.goto(`/review?productId=${productId}&initiativeId=${initiativeId}&tab=discovery`);
    const discoveryPanel = page.getByRole('main').getByTestId('discovery-context-panel');
    await expect(discoveryPanel).toBeVisible();
    await discoveryPanel.getByTestId('discovery-title-input').fill(`No-Design Session ${suffix}`);
    await discoveryPanel
      .getByTestId('discovery-intent-input')
      .fill('Standard API rate limiting rules.');
    await discoveryPanel.getByTestId('start-discovery-submit').click();

    await expect(page.getByTestId('job-status-badge')).toHaveText(
      /succeeded|waiting-for-decision/,
      {
        timeout: 20_000
      }
    );

    const sessionId = new URL(page.url()).searchParams.get('sessionId')!;

    await page.getByTestId('tab-readiness-btn').click();
    await expect(page.getByTestId('readiness-design-mode-badge')).toHaveText('No-Design Path');

    // Stale digest fails closed with 409 STALE_DISCOVERY_READINESS
    const staleRes = await request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/discovery-sessions/${sessionId}/baselines/freeze`,
      {
        headers: authHeaders,
        data: {
          expectedReadinessDigest: '0'.repeat(64),
          confirmExactBaselineInput: true
        }
      }
    );
    expect(staleRes.status()).toBe(409);
    expect((await staleRes.json()).code).toBe('STALE_DISCOVERY_READINESS');

    // Non-human / viewer actor fails closed with 403
    const viewerRes = await request.post(
      `${ORCHESTRATOR_URL}/api/products/${productId}/discovery-sessions/${sessionId}/baselines/freeze`,
      {
        headers: { Authorization: 'Bearer test:viewer' },
        data: {
          expectedReadinessDigest: '0'.repeat(64),
          confirmExactBaselineInput: true
        }
      }
    );
    expect(viewerRes.status()).toBe(403);

    // /discovery bridge displays session-aware /review link and compact readiness badge
    await page.goto(
      `/discovery?productId=${productId}&initiativeId=${initiativeId}&sessionId=${sessionId}`
    );
    await expect(page.getByTestId('open-review-workspace-link')).toHaveAttribute(
      'href',
      new RegExp(`sessionId=${sessionId}`)
    );
    await expect(page.getByTestId('discovery-compact-readiness-badge')).toBeVisible();
  });
});
