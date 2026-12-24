import { createHash } from 'node:crypto';
import {
  applyFounderDecisionToProposal,
  createActorId,
  createCandidateFinding,
  createFindingId,
  createFounderDecisionId,
  createInitiativeId,
  createProductId,
  isActionableClarificationProposalStatus,
  now as nowInstant
} from '@solutions-studio/domain';
import {
  ARCHITECT_TOKEN,
  bootScenarioServer,
  compileAndApproveEpicStages,
  createAndApproveArchitecturePolicy,
  createProductAndInitiative,
  EXPORTER_TOKEN,
  injectJson,
  productHeaders,
  REVIEWER_TOKEN,
  runBackgroundJobsUntilIdle,
  seedApprovedBaseline
} from './harnessHelpers.js';
import type { DesignArtifactOutcome, FounderMvpExitGateAdapter } from './types.js';

const COMMIT_1 = 'a'.repeat(40);
// Minimal valid 1x1 PNG header + IDAT + IEND bytes
const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);
const VALID_PNG_HASH = createHash('sha256').update(VALID_PNG_BYTES).digest('hex');
const INERT_HTML = '<!doctype html><html><body><main><h1>Dashboard Home</h1></main></body></html>';
const DESIGN_MD = '# Design System\nPrimary color: #0F172A\nSpacing scale: 4px/8px/16px\n';

export async function runDesignArtifactScenario(
  adapter: FounderMvpExitGateAdapter,
  log?: (msg: string) => void
): Promise<DesignArtifactOutcome> {
  log?.('[Scenario B] Booting design-first / brief-return UI epic scenario...');
  const ctx = await bootScenarioServer(adapter, {
    useVisualGateway: true,
    initialRepos: [
      {
        repositorySlug: 'acme/ui-portal',
        commitSha: COMMIT_1,
        files: {
          'package.json': JSON.stringify({
            name: 'ui-portal',
            version: '1.0.0',
            dependencies: { react: '^19.0.0', tailwindcss: '^3.4.0' }
          }),
          'tailwind.config.ts':
            'export default { theme: { extend: { colors: { primary: "#1d4ed8" } } } };\n',
          'src/styles/tokens.css': ':root { --color-primary: #1d4ed8; --space-unit: 8px; }\n',
          'design/assets/dashboard.png': VALID_PNG_BYTES,
          'design/ref/dashboard.html': INERT_HTML,
          'design/DESIGN.md': DESIGN_MD
        }
      }
    ]
  });

  try {
    const { app, composed, repoReader } = ctx;
    const { productId, initiativeId } = await createProductAndInitiative(app, {
      productId: 'prod-design-b',
      productName: 'Design UI Product',
      productSlug: 'design-ui-product',
      initiativeId: 'init-design-b',
      initiativeName: 'Design-First Portal Epic',
      initiativeSlug: 'design-first-portal-epic'
    });

    await createAndApproveArchitecturePolicy(app, productId, {
      slug: 'design-ui-policy',
      name: 'Design UI Architecture Policy',
      profileKind: 'custom'
    });

    // Register & snapshot pinned fake repo
    const repoRes = await injectJson<{ repository: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories`,
      headers: productHeaders(productId),
      payload: {
        provider: 'github',
        repositorySlug: 'acme/ui-portal',
        defaultBranch: 'main'
      },
      expectedStatus: 201
    });
    const repositoryId = repoRes.body.repository.id;
    await injectJson(app, {
      method: 'PUT',
      url: `/api/products/${productId}/initiatives/${initiativeId}/repository`,
      headers: productHeaders(productId),
      payload: { repositoryId },
      expectedStatus: 200
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories/${repositoryId}/snapshots`,
      headers: productHeaders(productId),
      payload: { branch: 'main', disableGeneration: true },
      expectedStatus: 201
    });

    // 1. Unsafe design intake rejection checks
    log?.('[Scenario B] Verifying fail-closed unsafe design artifact rejections...');
    const unsafeScriptRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: productHeaders(productId),
      payload: {
        initiativeId,
        artifactKind: 'initiative-design-package',
        title: 'Unsafe Script Design',
        sourceTool: 'figma-export',
        files: [
          {
            relativePath: 'ref/evil.html',
            assetRole: 'reference-html',
            mimeType: 'text/html',
            contentBase64: Buffer.from('<script>alert("xss")</script>', 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: [400, 415, 422]
    });

    const unsafeTraversalRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: productHeaders(productId),
      payload: {
        initiativeId,
        artifactKind: 'initiative-design-package',
        title: 'Traversal Design',
        sourceTool: 'figma-export',
        files: [
          {
            relativePath: '../escape.html',
            assetRole: 'reference-html',
            mimeType: 'text/html',
            contentBase64: Buffer.from(INERT_HTML, 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: [400, 415, 422]
    });

    const unsafeMimeRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: productHeaders(productId),
      payload: {
        initiativeId,
        artifactKind: 'initiative-design-package',
        title: 'Bad MIME Design',
        sourceTool: 'figma-export',
        files: [
          {
            relativePath: 'assets/payload.exe',
            assetRole: 'screenshot',
            mimeType: 'application/x-msdownload',
            contentBase64: Buffer.from('MZ', 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: [400, 415, 422]
    });

    const unsafeContentRejected = [unsafeScriptRes, unsafeTraversalRes, unsafeMimeRes].every(
      (r) => r.statusCode === 400 || r.statusCode === 415 || r.statusCode === 422
    );

    // 2. Valid portable design package import
    log?.('[Scenario B] Importing valid DESIGN.md + PNG + inert HTML design package...');
    const importRes = await injectJson<{
      artifact: { id: string };
      revision: {
        id: string;
        assets: Array<{ assetId: string; relativePath: string; contentHash: string }>;
      };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: productHeaders(productId),
      payload: {
        initiativeId,
        artifactKind: 'initiative-design-package',
        title: 'Dashboard Portal Design',
        sourceTool: 'figma-export',
        screens: [
          {
            screenId: 'dashboard-home',
            label: 'Dashboard Home',
            route: '/dashboard',
            state: 'loading empty error success',
            assetPaths: ['assets/dashboard.png']
          }
        ],
        files: [
          {
            relativePath: 'DESIGN.md',
            assetRole: 'design-rules',
            mimeType: 'text/markdown',
            contentBase64: Buffer.from(DESIGN_MD, 'utf8').toString('base64')
          },
          {
            relativePath: 'assets/dashboard.png',
            assetRole: 'screenshot',
            mimeType: 'image/png',
            contentBase64: VALID_PNG_BYTES.toString('base64')
          },
          {
            relativePath: 'ref/dashboard.html',
            assetRole: 'reference-html',
            mimeType: 'text/html',
            contentBase64: Buffer.from(INERT_HTML, 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: 201
    });
    const designArtifactId = importRes.body.artifact.id;
    const designRevisionId = importRes.body.revision.id;
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts/${designArtifactId}/revisions/${designRevisionId}/approve-visual-intent`,
      headers: productHeaders(productId, REVIEWER_TOKEN, initiativeId),
      payload: {
        rationale: '[SYNTHETIC FIXTURE] Approve visual intent for dashboard design package'
      },
      expectedStatus: 200
    });

    // 3. Start design-first epic compilation
    const approvedBaselineId = await seedApprovedBaseline(
      composed,
      productId,
      initiativeId,
      'DESIGN'
    );
    const startRes = await injectJson<{ candidate: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: productHeaders(productId),
      payload: {
        approvedBaselineId,
        designBranchMode: 'design-first',
        initiativeDesignPackageRevisionId: designRevisionId
      },
      expectedStatus: 201
    });
    const candidateId = startRes.body.candidate.id;
    await runBackgroundJobsUntilIdle(composed);

    // 4. Record founder-confirmed structured design observations (text-only parity + fixture visual consent)
    log?.('[Scenario B] Recording confirmed design observations & reconciling design conflict...');
    const obsRes = await injectJson(app, {
      method: 'PUT',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/design-observations`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        observations: [
          {
            observationId: 'obs-dashboard-1',
            designArtifactId,
            designRevisionId,
            screenId: 'dashboard-home',
            regionRef: 'kpi-grid',
            observedElement: 'Top navigation bar and KPI summary grid',
            behavioralNote: 'Mobile stacking below 640px must preserve card order'
          }
        ]
      },
      expectedStatus: 200
    });
    const confirmedDesignObservationsRecorded = obsRes.statusCode === 200 ? 1 : 0;

    // Plant a material design-vs-behavior conflict finding and verify fail-closed approval blocking until resolved
    const designScope = {
      kind: 'initiative' as const,
      productId: createProductId(productId),
      initiativeId: createInitiativeId(initiativeId)
    };
    const designConflictFindingId = createFindingId('find-design-conflict-1');
    await composed.repository.saveCandidateFinding(
      createCandidateFinding({
        id: designConflictFindingId,
        type: 'design-conflict',
        affectedRequirementRevisions: [],
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        severity: 'blocker',
        impact: 'Material design-vs-behavior conflict on dashboard KPI grid responsive behavior',
        scope: designScope
      })
    );

    const pngAsset = importRes.body.revision.assets.find(
      (a) => a.relativePath === 'assets/dashboard.png'
    );
    const reconcileRes = await injectJson<{
      contractRevision: { id: string };
      liveReport: { openFindingsCount: number };
      visualInspectionRecord?: { providerMode: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/design-reconciliation/reconcile`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        visualTransmissionConsent: {
          consentedAssetHashes: pngAsset ? [pngAsset.contentHash] : [],
          providerName: 'fixture-visual-gateway',
          disclosureSummary:
            '[SYNTHETIC FIXTURE] Authorized fixture visual inspection of assets/dashboard.png'
        }
      },
      expectedStatus: 200
    });

    const fixtureVisualInspectionConsentVerified =
      reconcileRes.body.visualInspectionRecord?.providerMode === 'fixture';
    const visualContractRevId = reconcileRes.body.contractRevision.id;

    // Approval must block while material design-conflict finding is OPEN
    const conflictBlockedApprove = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/visual-intent-contract/${visualContractRevId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        scopeBoundaryAck: 'visual-intent-only-not-business-logic',
        rationale: 'Should be blocked while design-conflict finding is OPEN'
      },
      expectedStatus: [409, 422]
    });

    // Resolve the design conflict finding & any visual reconciliation findings/proposals before approving visual intent contract
    const openDesignFindings = await composed.repository.listCandidateFindings(designScope);
    for (const f of openDesignFindings) {
      if (f.disposition === 'OPEN') {
        await injectJson(app, {
          method: 'POST',
          url: `/api/findings/${f.id}/disposition`,
          headers: productHeaders(productId, REVIEWER_TOKEN, initiativeId),
          payload: {
            disposition: 'RESOLVED',
            rationale: '[SYNTHETIC FIXTURE] Founder resolved design reconciliation finding'
          },
          expectedStatus: 200
        });
      }
    }
    const openDesignProposals = await composed.repository.listClarificationProposals(designScope);
    for (const p of openDesignProposals) {
      if (isActionableClarificationProposalStatus(p.status)) {
        const answered = applyFounderDecisionToProposal(p, {
          action: 'approve-recommended',
          decisionId: createFounderDecisionId(`fdec-${p.id}`),
          rationale: '[SYNTHETIC FIXTURE] Founder resolved design reconciliation proposal',
          actorId: createActorId('lead-reviewer'),
          decidedAt: nowInstant()
        });
        await composed.repository.updateClarificationProposal(answered, p.version);
      }
    }

    // Compile & approve behavioral spec now that all UI behavioral gaps & design findings are resolved,
    // so the subsequent visual intent contract pins the approved behavioral spec without going stale.
    const cleanSpecRes = await injectJson<{
      revision?: { id: string };
      specRevision?: { id: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/behavioral-spec/compile`,
      headers: productHeaders(productId, ARCHITECT_TOKEN),
      payload: {},
      expectedStatus: [200, 201]
    });
    const cleanSpecId = cleanSpecRes.body.revision?.id ?? cleanSpecRes.body.specRevision?.id;
    if (cleanSpecId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/behavioral-spec/revisions/${cleanSpecId}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: {
          rationale: '[SYNTHETIC FIXTURE] Approve behavioral spec after resolving UI gaps'
        },
        expectedStatus: 200
      });
    }

    const reconciledCleanRes = await injectJson<{
      contractRevision: { id: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/design-reconciliation/reconcile`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        forceReconcile: true,
        visualTransmissionConsent: {
          consentedAssetHashes: pngAsset ? [pngAsset.contentHash] : [],
          providerName: 'fixture-visual-gateway',
          disclosureSummary:
            '[SYNTHETIC FIXTURE] Authorized fixture visual inspection after conflict resolution'
        }
      },
      expectedStatus: 200
    });
    const cleanVisualContractRevId = reconciledCleanRes.body.contractRevision.id;

    const approveVisualContractRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/visual-intent-contract/${cleanVisualContractRevId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        scopeBoundaryAck: 'visual-intent-only-not-business-logic',
        rationale: '[SYNTHETIC FIXTURE] Approved visual intent contract'
      },
      expectedStatus: 200
    });

    const designConflictDetectedAndResolved =
      reconcileRes.body.liveReport.openFindingsCount >= 1 &&
      (conflictBlockedApprove.statusCode === 409 || conflictBlockedApprove.statusCode === 422) &&
      approveVisualContractRes.statusCode === 200;

    // First resume pipeline so stages 1..4 (including resolve-design-branch) run
    const preStatus = await injectJson<{ candidate: { lifecycleStatus: string } }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });
    if (
      preStatus.body.candidate.lifecycleStatus === 'waiting-for-decision' ||
      preStatus.body.candidate.lifecycleStatus === 'waiting-for-design'
    ) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/refresh-resume`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: {
          rationale: '[SYNTHETIC FIXTURE] Resume epic compilation after design conflict resolution'
        },
        expectedStatus: [200, 201]
      });
      await runBackgroundJobsUntilIdle(composed);
    }

    // If resolve-design-branch produced a newer visual intent contract revision, approve it
    const latestVicRes = await injectJson<{
      latestRevision?: { id: string; status: string };
    }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/visual-intent-contract`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });
    if (
      latestVicRes.body.latestRevision &&
      latestVicRes.body.latestRevision.status !== 'APPROVED'
    ) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/visual-intent-contract/${latestVicRes.body.latestRevision.id}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: {
          scopeBoundaryAck: 'visual-intent-only-not-business-logic',
          rationale:
            '[SYNTHETIC FIXTURE] Approved latest visual intent contract after pipeline resume'
        },
        expectedStatus: 200
      });
    }

    // Compile & approve remaining sub-artifacts and story set in order
    await compileAndApproveEpicStages(app, productId, initiativeId, candidateId, {
      skipBehavioralSpec: true,
      runIndependentReviewBeforeStorySetApprove: true
    });

    // Resume pipeline so remaining stages (decompose-and-verify-story-set, assemble-handoff-candidate) complete
    for (let attempt = 0; attempt < 3; attempt++) {
      const candStatus = await injectJson<{ candidate: { lifecycleStatus: string } }>(app, {
        method: 'GET',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}`,
        headers: productHeaders(productId),
        expectedStatus: 200
      });
      if (
        candStatus.body.candidate.lifecycleStatus === 'waiting-for-decision' ||
        candStatus.body.candidate.lifecycleStatus === 'waiting-for-design'
      ) {
        await injectJson(app, {
          method: 'POST',
          url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/refresh-resume`,
          headers: productHeaders(productId, REVIEWER_TOKEN),
          payload: {
            rationale: '[SYNTHETIC FIXTURE] Resume epic compilation after sub-artifact approvals'
          },
          expectedStatus: [200, 201]
        });
        await runBackgroundJobsUntilIdle(composed);
      } else {
        break;
      }
    }

    // Ensure latest story-set revision is approved if stage 5 produced a newer revision
    const postStorySetCheck = await injectJson<{
      latestRevision?: { id: string; status: string; storySetContentDigest: string };
    }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });
    if (
      postStorySetCheck.body.latestRevision &&
      postStorySetCheck.body.latestRevision.status !== 'APPROVED'
    ) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set/${postStorySetCheck.body.latestRevision.id}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: {
          expectedStorySetContentDigest:
            postStorySetCheck.body.latestRevision.storySetContentDigest,
          rationale: '[SYNTHETIC FIXTURE] Approve latest story set after pipeline completion'
        },
        expectedStatus: 200
      });
    }

    const storySetRes = await injectJson<{
      latestRevision?: {
        stagedStories?: Array<{ story?: { richSpecification?: { visualAc?: unknown } } }>;
      };
    }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });
    const visualAcPresentInStories =
      storySetRes.body.latestRevision?.stagedStories?.some((s) =>
        Boolean(s.story?.richSpecification?.visualAc)
      ) ?? false;

    const designReview = await injectJson<{
      review: { id: string; escalations: Array<{ id: string; status: string }> };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/independent-review/run`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: { idempotencyKey: 'mvp-design-review-1' },
      expectedStatus: 200
    });
    for (const esc of designReview.body.review.escalations) {
      if (esc.status === 'open') {
        await injectJson(app, {
          method: 'POST',
          url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/independent-review/${designReview.body.review.id}/escalations/${esc.id}/resolve`,
          headers: productHeaders(productId, REVIEWER_TOKEN),
          payload: {
            disposition: 'accepted-by-founder',
            rationale: '[SYNTHETIC FIXTURE] Remediated design review escalation'
          },
          expectedStatus: 200
        });
      }
    }

    // 5. Compile acceptance contract & approve candidate
    const contractRes = await injectJson<{
      candidate: { version: number };
      candidateDigest: string;
      acceptanceContract: { id: string; acceptanceContractDigest: string };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/acceptance-contract/compile`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {},
      expectedStatus: 200
    });

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        expectedCandidateVersion: contractRes.body.candidate.version,
        expectedCandidateDigest: contractRes.body.candidateDigest,
        expectedAcceptanceContractRevisionId: contractRes.body.acceptanceContract.id,
        expectedAcceptanceContractDigest:
          contractRes.body.acceptanceContract.acceptanceContractDigest,
        rationale: '[SYNTHETIC FIXTURE] Approve UI epic candidate'
      },
      expectedStatus: 200
    });

    // 6. Pin immutable external asset locator & test preflight pass, missing fail, mutated fail
    log?.('[Scenario B] Verifying immutable external design asset preflight checks...');
    await injectJson(app, {
      method: 'PUT',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/handoff-package/external-design-locators`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {
        locators: importRes.body.revision.assets.map((a) => ({
          assetRelativePath: a.relativePath,
          designArtifactId,
          designRevisionId,
          expectedContentHash: a.contentHash,
          target: {
            kind: 'git-commit-path',
            provider: 'github',
            repositorySlug: 'acme/ui-portal',
            commitSha: COMMIT_1,
            path: `design/${a.relativePath}`
          }
        }))
      },
      expectedStatus: 200
    });

    // Missing asset preflight check
    repoReader.removeFile('acme/ui-portal', 'design/assets/dashboard.png', COMMIT_1);
    const missingAssetRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: [200, 409, 422]
    });
    const missingExternalAssetBlocked =
      missingAssetRes.statusCode !== 200 ||
      JSON.stringify(missingAssetRes.body).includes('not_found') ||
      JSON.stringify(missingAssetRes.body).includes('blocked');

    // Mutated asset preflight check
    repoReader.mutateFile(
      'acme/ui-portal',
      'design/assets/dashboard.png',
      Buffer.from('mutated-bytes'),
      COMMIT_1
    );
    const mutatedAssetRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: [200, 409, 422]
    });
    const mutatedExternalAssetBlocked =
      mutatedAssetRes.statusCode !== 200 ||
      JSON.stringify(mutatedAssetRes.body).includes('mismatch') ||
      JSON.stringify(mutatedAssetRes.body).includes('blocked');

    // Restore valid immutable asset bytes -> preflight passes & export succeeds
    repoReader.mutateFile(
      'acme/ui-portal',
      'design/assets/dashboard.png',
      VALID_PNG_BYTES,
      COMMIT_1
    );
    const validPreview = await injectJson<{
      candidateDigest: string;
      disclosurePreviewDigest: string;
      conflictPreviewDigest?: string;
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/preview`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });
    const validExternalAssetPreflightPassed = validPreview.statusCode === 200;

    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {
        expectedCandidateDigest: validPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: validPreview.body.disclosurePreviewDigest,
        operationMode: 'initial-or-resume',
        expectedConflictPreviewDigest: validPreview.body.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      },
      expectedStatus: 200
    });

    const manifestRes = await injectJson<{
      record: {
        manifest: {
          designLineage: {
            externalDesignAssetRefs: Array<{
              assetRelativePath?: string;
              contentHash?: string;
            }>;
          };
        };
      };
    }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/batch-manifest/generate`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {},
      expectedStatus: 200
    });
    const exportedWithVerifiedAssetRefs =
      manifestRes.body.record.manifest.designLineage.externalDesignAssetRefs.some(
        (ref) =>
          ref.contentHash === VALID_PNG_HASH || ref.assetRelativePath === 'assets/dashboard.png'
      );

    // 7. Append new design revision -> verify stale design revision blocks export
    log?.('[Scenario B] Appending new design revision & verifying stale design approval...');
    const v2Res = await injectJson<{ revision: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts/${designArtifactId}/revisions`,
      headers: productHeaders(productId, REVIEWER_TOKEN, initiativeId),
      payload: {
        sourceTool: 'figma-export',
        screens: [
          {
            screenId: 'dashboard-home',
            label: 'Dashboard Home v2',
            route: '/dashboard',
            state: 'loading empty error success',
            assetPaths: ['assets/dashboard.png']
          }
        ],
        files: [
          {
            relativePath: 'DESIGN.md',
            assetRole: 'design-rules',
            mimeType: 'text/markdown',
            contentBase64: Buffer.from(`${DESIGN_MD}\nUpdated v2`, 'utf8').toString('base64')
          },
          {
            relativePath: 'assets/dashboard.png',
            assetRole: 'screenshot',
            mimeType: 'image/png',
            contentBase64: VALID_PNG_BYTES.toString('base64')
          }
        ]
      },
      expectedStatus: 201
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts/${designArtifactId}/revisions/${v2Res.body.revision.id}/approve-visual-intent`,
      headers: productHeaders(productId, REVIEWER_TOKEN, initiativeId),
      payload: {
        rationale: '[SYNTHETIC FIXTURE] Approve v2 design revision to trigger staleness'
      },
      expectedStatus: 200
    });

    const staleExportAttempt = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/export/execute`,
      headers: productHeaders(productId, EXPORTER_TOKEN),
      payload: {
        expectedCandidateDigest: validPreview.body.candidateDigest,
        expectedDisclosurePreviewDigest: validPreview.body.disclosurePreviewDigest,
        operationMode: 'authorized-update',
        updateRationale: 'Attempt export after design revision drift',
        expectedConflictPreviewDigest: validPreview.body.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      },
      expectedStatus: [409, 422]
    });
    const staleDesignRevisionBlockedExport =
      staleExportAttempt.statusCode === 409 || staleExportAttempt.statusCode === 422;

    return {
      passed:
        unsafeContentRejected &&
        fixtureVisualInspectionConsentVerified &&
        confirmedDesignObservationsRecorded === 1 &&
        designConflictDetectedAndResolved &&
        visualAcPresentInStories &&
        validExternalAssetPreflightPassed &&
        missingExternalAssetBlocked &&
        mutatedExternalAssetBlocked &&
        exportedWithVerifiedAssetRefs &&
        staleDesignRevisionBlockedExport,
      designArtifactId,
      designRevisionId,
      unsafeContentRejected,
      fixtureVisualInspectionConsentVerified,
      fixtureVisualInspectionMode: 'fixture',
      confirmedDesignObservationsRecorded,
      designConflictDetectedAndResolved,
      visualAcPresentInStories,
      validExternalAssetPreflightPassed,
      missingExternalAssetBlocked,
      mutatedExternalAssetBlocked,
      exportedWithVerifiedAssetRefs,
      staleDesignRevisionBlockedExport
    };
  } finally {
    await ctx.close();
  }
}
