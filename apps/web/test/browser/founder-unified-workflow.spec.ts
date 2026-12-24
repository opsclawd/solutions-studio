import { expect, test } from '@playwright/test';

const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test.describe('Unified Founder Workflow, Navigation and Recovery (#151)', () => {
  test('navigates from empty product through policy, knowledge, direct greenfield epic, bootstrap checklist download, reload recovery, and accessibility', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Unified Founder ${suffix}`;
    const productSlug = `unified-founder-${suffix}`;

    await page.goto('/');

    // Accessibility landmarks and skip link
    await expect(page.locator('a[href="#main-content"]')).toBeAttached();
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('main#main-content')).toBeVisible();

    // Create product
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    // Unified workflow status banner shows missing policy blocker
    await expect(page.getByTestId('workflow-status-banner')).toBeVisible();
    await expect(page.getByTestId('workflow-policy-badge')).toContainText('missing');

    // Approve architecture policy
    const policyPanel = page.getByTestId('architecture-policy-panel');
    await policyPanel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await expect(policyPanel.getByTestId('policy-revision-1')).toBeVisible();
    await policyPanel.getByLabel('Founder approval rationale').fill('Approve unified test policy');
    await policyPanel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(policyPanel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

    // Reload browser and confirm selected product is retained via URL/sessionState
    await page.reload();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);
    await expect(page.getByTestId('workflow-policy-badge')).toContainText('approved');

    // Navigate via unified shell to Knowledge and verify section URL sync
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Knowledge' })
      .click();
    await expect(page).toHaveURL(/\/knowledge\?productId=/);
    await page.getByTestId('workspace-tab-design').click();
    await expect(page).toHaveURL(/section=design/);

    // Return to Overview and test Escape-to-close on DirectEpicModal
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Overview' })
      .click();
    await page.getByTestId('open-direct-epic-modal').click();
    await expect(page.getByTestId('direct-epic-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('direct-epic-modal')).toBeHidden();

    // Launch greenfield planning-only direct epic without roadmap
    await page.getByTestId('open-direct-epic-modal').click();
    await page.getByTestId('direct-epic-mode-greenfield').click();
    await page.getByTestId('direct-epic-name-input').fill(`Greenfield Epic ${suffix}`);
    await page
      .getByTestId('direct-epic-intent-input')
      .fill('Build greenfield planning-only workflow');
    await page.getByTestId('direct-epic-submit-btn').click();
    await expect(page).toHaveURL(/\/epic\?productId=.*mode=greenfield-planning-only/);

    // Start greenfield compilation with design-brief-return and verify candidateId/jobId URL sync + reload retention
    await page.getByLabel('Prospective Repo Slug').fill(`unified-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('design-brief-return');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('epic-candidate-detail')).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveURL(/candidateId=.*jobId=/);
    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('waiting-for-design', {
      timeout: 10_000
    });

    // Reload browser and confirm candidateId is retained and JobRecoveryDrawer surfaces waiting-for-design
    await page.reload();
    await expect(page.getByTestId('epic-candidate-detail')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('job-recovery-drawer')).toBeVisible({ timeout: 10_000 });
    await page
      .getByTestId('job-recovery-drawer')
      .getByRole('button', { name: 'Supply Input & Resume' })
      .click();
    await expect(page).toHaveURL(/stage=design/);

    // Keyboard arrow-key navigation on Epic stage tablist
    const allStagesTab = page.getByTestId('epic-stage-tab-all');
    await allStagesTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(/stage=spec/);
    await page.getByTestId('epic-stage-tab-all').click();

    // Verify Planning-Only Bootstrap Checklist download control & unchecked-by-default seed attestations
    const downloadChecklistBtn = page.getByTestId('download-bootstrap-checklist-btn');
    if (await downloadChecklistBtn.isVisible().catch(() => false)) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        downloadChecklistBtn.click()
      ]);
      expect(download.suggestedFilename()).toContain('bootstrap-checklist');
    }

    const seedOnboarding = page.getByTestId('greenfield-seed-onboarding');
    if (await seedOnboarding.isVisible().catch(() => false)) {
      await seedOnboarding.locator('summary').click();
      await expect(page.getByTestId('seed-gate-build-passed')).not.toBeChecked();
      await expect(page.getByTestId('seed-ci-workflow-configured')).not.toBeChecked();
    }

    // Resume from waiting-for-design with no-design and verify stage completion
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByLabel('Resume Rationale').fill('Proceed after brief-return check');
    await page.getByRole('button', { name: 'Refresh & Resume' }).click();
    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('compiled-blocked', {
      timeout: 10_000
    });
  });

  test('completes full empty-product-to-export journey through knowledge, discovery grouped approval, epic compilation, and export preview', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `E2E Journey ${suffix}`;
    const productSlug = `e2e-journey-${suffix}`;
    const initiativeName = `Checkout Initiative ${suffix}`;

    // 1. Create empty product and initiative in UI (no seeding scripts)
    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    const policyPanel = page.getByTestId('architecture-policy-panel');
    await policyPanel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await expect(policyPanel.getByTestId('policy-revision-1')).toBeVisible();
    await policyPanel.getByLabel('Founder approval rationale').fill('Approve E2E policy');
    await policyPanel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(policyPanel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

    const initForm = page.getByTestId('create-initiative-form');
    await initForm.locator('input').nth(0).fill(initiativeName);
    await initForm.getByRole('button', { name: 'Create Initiative' }).click();
    await expect(page.getByTestId('initiative-list')).toContainText(initiativeName);

    // 2. Intake Knowledge source in UI
    await page
      .getByTestId('initiative-list')
      .getByRole('link', { name: 'Open Knowledge' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/knowledge\?productId=.*&initiativeId=/);

    await page.getByTestId('source-title-input').fill('Billing Export');
    await page.getByTestId('source-category-select').selectOption('feature-intent');
    await page
      .getByTestId('source-content-input')
      .fill('# Billing Export\n\nOperators can trigger billing export of all customer invoices.');
    await page.getByTestId('create-source-submit').click();
    await expect(page.getByTestId('detail-source-title')).toHaveText('Billing Export');

    // 3. Navigate to Discovery, run discovery session, and perform grouped decision approval
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Discovery' })
      .click();
    await expect(page).toHaveURL(/\/discovery\?productId=/);

    await page.getByTestId('discovery-title-input').fill(`Discovery ${suffix}`);
    await page
      .getByTestId('discovery-intent-input')
      .fill('Compile billing export requirements with founder approval.');
    await page.getByTestId('start-discovery-submit').click();
    await expect(page.getByTestId('selected-discovery-session')).toBeVisible();
    await expect(page.getByTestId('job-status-badge')).toHaveText('succeeded', { timeout: 15_000 });

    const proposalsList = page.getByTestId('clarification-proposals-list');
    if ((await proposalsList.count()) === 0) {
      const genBtn = page.getByTestId('generate-proposals-btn');
      if (await genBtn.isVisible().catch(() => false)) {
        await genBtn.click();
      }
    }
    if ((await proposalsList.count()) > 0) {
      const firstProposal = proposalsList.locator('> li').first();
      const firstId = ((await firstProposal.getAttribute('data-testid')) ?? '').replace(
        'clarification-proposal-',
        ''
      );
      if (firstId) {
        await page.getByTestId(`bulk-select-${firstId}`).check();
        await page.getByTestId('bulk-preview-btn').click();
        await expect(page.getByTestId('bulk-preview-modal')).toBeVisible();
        await page.getByTestId('bulk-rationale-input').fill('Grouped approval in E2E journey');
        await page.getByTestId('bulk-confirm-btn').click();
        await expect(page.getByTestId('bulk-preview-modal')).toBeHidden();
        await expect(page.getByTestId(`proposal-status-${firstId}`)).toHaveText('ANSWERED');
      }
    }

    // 4. Navigate to Epic & Delivery via unified shell, compile epic, and verify handoff/export panels
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Epic & Delivery' })
      .click();
    await expect(page).toHaveURL(/\/epic\?productId=/);

    await page.getByLabel('Target Mode').selectOption('greenfield-planning-only');
    await page.getByLabel('Prospective Repo Slug').fill(`e2e-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('epic-candidate-detail')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('epic-acceptance-contract-panel')).toBeVisible({
      timeout: 10_000
    });
    await expect(page.getByTestId('epic-handoff-package-panel')).toBeVisible();
    await expect(page.getByTestId('epic-github-export-panel')).toBeVisible();

    // Verify fail-closed handoff package render gate & planning-only bundle surface
    await expect(page.getByTestId('render-handoff-package-btn')).toBeDisabled();
    await expect(page.getByTestId('planning-only-bundle-banner')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('download-planning-only-bundle-link')).toBeVisible();

    // Preview GitHub export (surfaces actionable blocked status when unseeded/unapproved)
    await page
      .getByTestId('epic-github-export-panel')
      .getByRole('button', { name: 'Preview Epic Export' })
      .click();
    await expect(page.getByTestId('epic-github-export-panel')).toContainText(
      /Target Repository|blocked|not approved|unseeded|authentication required/i,
      { timeout: 10_000 }
    );
  });

  test('supports greenfield seed evidence 3-step sequence (refresh snapshot -> record evidence -> transition & resume) without invalidating snapshot', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Seed Flow ${suffix}`;
    const productSlug = `seed-flow-${suffix}`;
    const repoId = 'repo-seed-1';
    const snapshotId = 'snap-seed-verified-1';
    const callSequence: string[] = [];
    let seedRecorded = false;

    await page.route('**/api/products/*/repositories**', async (route) => {
      const url = new URL(route.request().url());
      if (route.request().method() === 'GET' && url.pathname.endsWith('/repositories')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            repositories: [
              {
                id: repoId,
                productId: url.pathname.split('/')[3],
                repositorySlug: `org/seed-svc-${suffix}`,
                defaultBranch: 'main',
                status: 'ACTIVE',
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z'
              }
            ]
          })
        });
        return;
      }
      if (route.request().method() === 'POST' && url.pathname.endsWith('/snapshots')) {
        callSequence.push('refresh-snapshot');
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            snapshot: {
              id: snapshotId,
              repositoryId: repoId,
              commitSha: 'abcdef1234567890abcdef1234567890abcdef12',
              manifestDigest: 'sha256:seedmanifest1234',
              capturedAt: '2026-01-01T00:00:00.000Z'
            }
          })
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/epic-compilation/candidates/*/seed-evidence', async (route) => {
      callSequence.push('record-seed-evidence');
      seedRecorded = true;
      const body = route.request().postDataJSON() as Record<string, unknown>;
      expect(body.repositoryId).toBe(repoId);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          seedEvidence: {
            id: 'seed-ev-1',
            repositoryId: repoId,
            observedFacts: {
              repositorySnapshotId: snapshotId,
              commitSha: 'abcdef1234567890abcdef1234567890abcdef12',
              manifestDigest: 'sha256:seedmanifest1234'
            },
            verifiedAt: '2026-01-01T00:01:00.000Z',
            verifiedBy: 'founder-test'
          }
        })
      });
    });

    await page.route('**/epic-compilation/candidates/*/refresh-resume', async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      if (body.transitionGreenfieldToRegistered) {
        callSequence.push('transition-resume');
        expect(body.repositoryId).toBe(repoId);
        expect(seedRecorded).toBe(true);
      }
      await route.fallback();
    });

    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    const policyPanel = page.getByTestId('architecture-policy-panel');
    await policyPanel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await policyPanel.getByLabel('Founder approval rationale').fill('Approve seed test policy');
    await policyPanel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(policyPanel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

    await page.getByTestId('open-direct-epic-modal').click();
    await page.getByTestId('direct-epic-mode-greenfield').click();
    await page.getByTestId('direct-epic-name-input').fill(`Seed Epic ${suffix}`);
    await page.getByTestId('direct-epic-intent-input').fill('Test greenfield seed transition');
    await page.getByTestId('direct-epic-submit-btn').click();

    await page.getByLabel('Prospective Repo Slug').fill(`seed-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('no-design');
    await page.getByRole('button', { name: 'Start Compilation' }).click();
    await expect(page.getByTestId('architecture-foundation-panel')).toBeVisible({
      timeout: 10_000
    });

    const seedOnboarding = page.getByTestId('greenfield-seed-onboarding');
    await expect(seedOnboarding).toBeVisible({ timeout: 10_000 });
    await seedOnboarding.locator('summary').click();

    // Step 1: Refresh Target Snapshot
    await page.getByTestId('seed-step-1-refresh-snapshot').click();
    await expect(page.getByTestId('architecture-foundation-panel')).toContainText(snapshotId);

    // Step 2: Confirm attestations and Record Operator Seed Evidence
    await page.getByTestId('seed-gate-build-passed').check();
    await page.getByTestId('seed-gate-lint-passed').check();
    await page.getByTestId('seed-gate-typecheck-passed').check();
    await page.getByTestId('seed-gate-test-passed').check();
    await page.getByTestId('seed-gate-boundaries-passed').check();
    await page.getByTestId('seed-smoke-violation-failed').check();
    await page.getByTestId('seed-smoke-restored-passed').check();
    await page.getByTestId('seed-ci-workflow-configured').check();
    await page.getByTestId('seed-branch-protection-configured').check();
    await page.getByTestId('seed-sdlc-labels-present').check();
    await page.getByTestId('seed-clean-tree-verified').check();
    await page.getByTestId('seed-repo-registered-sdlc').check();

    await page.getByTestId('seed-step-2-record-evidence').click();
    await expect.poll(() => callSequence).toEqual(['refresh-snapshot', 'record-seed-evidence']);

    // Step 3: Transition to Registered Execution & Resume (must NOT call refresh-snapshot again)
    await page.getByTestId('seed-step-3-transition-resume').click();
    await expect
      .poll(() => callSequence)
      .toEqual(['refresh-snapshot', 'record-seed-evidence', 'transition-resume']);
  });

  test('completes design brief-return journey by importing design package, selecting revision, attaching & resuming, and viewing visual disclosure', async ({
    page
  }) => {
    const suffix = Date.now().toString(36);
    const productName = `Design Return ${suffix}`;
    const productSlug = `design-return-${suffix}`;

    await page.goto('/');
    const createForm = page.getByTestId('create-product-form');
    await createForm.locator('input').nth(0).fill(productName);
    await createForm.locator('input').nth(1).fill(productSlug);
    await createForm.getByRole('button', { name: 'Create Product' }).click();
    await expect(page.getByTestId('selected-product-name')).toHaveText(productName);

    const policyPanel = page.getByTestId('architecture-policy-panel');
    await policyPanel.getByRole('button', { name: 'Create Policy Draft' }).click();
    await policyPanel.getByLabel('Founder approval rationale').fill('Approve design test policy');
    await policyPanel.getByRole('button', { name: 'Approve Revision' }).click();
    await expect(policyPanel.getByTestId('effective-policy-status')).toContainText('Effective: r1');

    await page.getByTestId('open-direct-epic-modal').click();
    await page.getByTestId('direct-epic-mode-greenfield').click();
    await page.getByTestId('direct-epic-name-input').fill(`Design Epic ${suffix}`);
    await page.getByTestId('direct-epic-intent-input').fill('Checkout UI with brief return');
    await page.getByTestId('direct-epic-submit-btn').click();

    await page.getByLabel('Prospective Repo Slug').fill(`design-svc-${suffix}`);
    await page.getByLabel('Design Branch Mode').selectOption('design-brief-return');
    await page.getByRole('button', { name: 'Start Compilation' }).click();

    await expect(page.getByTestId('candidate-lifecycle-status')).toHaveText('waiting-for-design', {
      timeout: 10_000
    });

    // Jump to Knowledge Design Packages preserving candidateId & initiativeId
    await page.getByTestId('design-reconciliation-import-link').click();
    await expect(page).toHaveURL(/\/knowledge\?productId=.*section=design/);
    await expect(page.getByTestId('design-packages-panel')).toBeVisible();

    // Import an Initiative Design Package
    await page.getByTestId('pkg-title-input').fill('Checkout Brief Return Package');
    await page.getByTestId('pkg-tool-select').selectOption('google-stitch');
    await page.getByTestId('pkg-screen-id').fill('checkout-summary');
    await page.getByTestId('pkg-screen-label').fill('Checkout Summary');
    await page.getByTestId('pkg-files-input').setInputFiles([
      {
        name: 'checkout.png',
        mimeType: 'image/png',
        buffer: Buffer.from(MINIMAL_PNG_BASE64, 'base64')
      }
    ]);
    await page.getByTestId('pkg-submit-btn').click();
    await expect(page.getByTestId('design-artifacts-list')).toContainText(
      'Checkout Brief Return Package'
    );

    // Return to Epic Compilation & select the imported revision from design-revision-picker
    await page.getByTestId('knowledge-return-to-epic').click();
    await expect(page).toHaveURL(/\/epic\?productId=.*stage=design/);

    const picker = page.getByTestId('design-revision-picker');
    await expect(picker).toBeVisible({ timeout: 10_000 });
    await picker.selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Attach & Resume' }).click();

    await expect(page.getByTestId('candidate-lifecycle-status')).not.toHaveText(
      'waiting-for-design',
      {
        timeout: 10_000
      }
    );

    // Verify visual-analysis limitation disclosure and approve visual intent if ready
    await expect(page.getByRole('heading', { name: /Visual Intent Contract/i })).toBeVisible({
      timeout: 10_000
    });
    const approveVisualBtn = page.getByRole('button', { name: 'Approve Visual Intent' });
    if (await approveVisualBtn.isVisible().catch(() => false)) {
      await page
        .getByPlaceholder('Approval rationale (visual intent only, not business logic)')
        .fill('Visual intent matches brief-return package');
      await approveVisualBtn.click();
    }
  });

  test('supports JobRecoveryDrawer retry, resume, cancel after reload and fails closed on tampered routes', async ({
    page
  }) => {
    const productId = 'PROD-FIXTURE';
    const initiativeId = 'INIT-FIXTURE';
    const recoveredActions: string[] = [];
    let cancelTriggered = false;

    await page.route(`**/api/products/${productId}/workflow-status*`, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as Record<string, unknown>;
      body.activeJobs = [
        {
          jobId: 'job-epic-failed-1',
          kind: 'epic-compilation',
          status: 'failed',
          progress: { completedStages: 2, totalStages: 7, currentStage: 'shared-solution-design' },
          initiativeId,
          candidateId: 'cand-failed-1',
          failure: {
            category: 'provider',
            message: 'Transient compilation failure',
            retryable: true
          },
          canCancel: false,
          canRetry: true,
          canResume: false,
          recoveryMode: 'epic-retry'
        },
        {
          jobId: 'job-disc-resume-1',
          kind: 'discovery',
          status: 'failed',
          progress: { completedStages: 1, totalStages: 3, currentStage: 'analyze' },
          initiativeId,
          sessionId: 'sess-resume-1',
          failure: { category: 'provider', message: 'Discovery interrupted', retryable: true },
          canCancel: false,
          canRetry: false,
          canResume: true,
          recoveryMode: 'job-resume'
        },
        {
          jobId: 'job-disc-running-1',
          kind: 'discovery',
          status: cancelTriggered ? 'cancelled' : 'running',
          progress: { completedStages: 1, totalStages: 3, currentStage: 'compile' },
          initiativeId,
          sessionId: 'sess-running-1',
          canCancel: !cancelTriggered,
          canRetry: false,
          canResume: false,
          recoveryMode: cancelTriggered ? 'start-new-run' : 'none'
        }
      ];
      await route.fulfill({ response, json: body });
    });

    await page.route(
      `**/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/cand-failed-1/retry`,
      async (route) => {
        recoveredActions.push('epic-retry');
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
    );
    await page.route(
      `**/api/products/${productId}/jobs/job-disc-resume-1/resume`,
      async (route) => {
        recoveredActions.push('job-resume');
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
    );
    await page.route(
      `**/api/products/${productId}/jobs/job-disc-running-1/cancel`,
      async (route) => {
        recoveredActions.push('job-cancel');
        cancelTriggered = true;
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
    );

    // 1. Navigate to Discovery on seeded fixture, reload, and exercise Retry / Resume / Cancel
    await page.goto(
      `/discovery?productId=${productId}&initiativeId=${initiativeId}&jobId=job-epic-failed-1`
    );
    await page.reload();
    const drawer = page.getByTestId('job-recovery-drawer');
    await expect(drawer).toBeVisible({ timeout: 10_000 });

    await page
      .getByTestId('recovery-job-job-epic-failed-1')
      .getByRole('button', { name: 'Retry' })
      .click();
    await page
      .getByTestId('recovery-job-job-disc-resume-1')
      .getByRole('button', { name: 'Resume', exact: true })
      .click();
    await page
      .getByTestId('recovery-job-job-disc-running-1')
      .getByRole('button', { name: 'Cancel' })
      .click();

    await expect.poll(() => recoveredActions).toEqual(['epic-retry', 'job-resume', 'job-cancel']);

    // Cancelled terminal job shows Start New Run and no Retry/Resume buttons
    const cancelledRow = page.getByTestId('recovery-job-job-disc-running-1');
    await expect(cancelledRow.getByRole('link', { name: 'Start New Run' })).toBeVisible();
    await expect(cancelledRow.getByRole('button', { name: 'Retry' })).toHaveCount(0);
    await expect(cancelledRow.getByRole('button', { name: 'Resume' })).toHaveCount(0);

    // 2. Navigate to Contextual Review and verify no nested <main> landmark
    await page
      .getByRole('navigation', { name: 'Founder workflow navigation' })
      .getByRole('link', { name: 'Requirements Review' })
      .click();
    await expect(page).toHaveURL(/\/review\?productId=PROD-FIXTURE/);
    await expect(page.locator('main')).toHaveCount(1);

    // 3. Fail-closed on cross-product / unknown initiative URL tampering on / and /review
    await page.goto('/?productId=PROD-FIXTURE&initiativeId=INIT-DOES-NOT-EXIST');
    await expect(page.getByTestId('workflow-scope-error')).toBeVisible();
    await expect(page.getByTestId('workflow-scope-error')).toContainText(
      'Scope Blocked (Fail-Closed)'
    );
    await expect(page.getByTestId('create-product-form')).toBeHidden();

    await page.goto('/review?productId=PROD-FIXTURE&initiativeId=INIT-DOES-NOT-EXIST');
    await expect(page.getByTestId('workflow-scope-error')).toBeVisible();
    await expect(page.getByTestId('workflow-scope-error')).toContainText(
      'Scope Blocked (Fail-Closed)'
    );
  });
});
