import { createHash } from 'node:crypto';
import {
  createActorId,
  createCandidateFinding,
  createFindingId,
  createInitiativeId,
  createProductId
} from '@solutions-studio/domain';
import {
  ARCHITECT_TOKEN,
  bootScenarioServer,
  createAndApproveArchitecturePolicy,
  createProductAndInitiative,
  EXPORTER_TOKEN,
  injectJson,
  productHeaders,
  REVIEWER_TOKEN,
  runBackgroundJobsUntilIdle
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
          'package.json': JSON.stringify({ name: 'ui-portal', version: '1.0.0' }),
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
    const repoRes = await injectJson<{ id: string }>(app, {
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
    await injectJson(app, {
      method: 'PUT',
      url: `/api/products/${productId}/initiatives/${initiativeId}/repository`,
      headers: productHeaders(productId),
      payload: { repositoryId: repoRes.body.id },
      expectedStatus: 200
    });
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/repositories/${repoRes.body.id}/snapshots`,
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
        sourceTool: 'figma',
        files: [
          {
            relativePath: 'ref/evil.html',
            assetRole: 'reference-html',
            mimeType: 'text/html',
            contentBase64: Buffer.from('<script>alert("xss")</script>', 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: [400, 422]
    });

    const unsafeTraversalRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: productHeaders(productId),
      payload: {
        initiativeId,
        artifactKind: 'initiative-design-package',
        title: 'Traversal Design',
        sourceTool: 'figma',
        files: [
          {
            relativePath: '../escape.html',
            assetRole: 'reference-html',
            mimeType: 'text/html',
            contentBase64: Buffer.from(INERT_HTML, 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: [400, 422]
    });

    const unsafeMimeRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts`,
      headers: productHeaders(productId),
      payload: {
        initiativeId,
        artifactKind: 'initiative-design-package',
        title: 'Bad MIME Design',
        sourceTool: 'figma',
        files: [
          {
            relativePath: 'assets/payload.exe',
            assetRole: 'screenshot',
            mimeType: 'application/x-msdownload',
            contentBase64: Buffer.from('MZ', 'utf8').toString('base64')
          }
        ]
      },
      expectedStatus: [400, 422]
    });

    const unsafeContentRejected = [unsafeScriptRes, unsafeTraversalRes, unsafeMimeRes].every(
      (r) => r.statusCode === 400 || r.statusCode === 422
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
        sourceTool: 'figma',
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
            assetRole: 'design-system-doc',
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

    // 3. Start design-first epic compilation
    const startRes = await injectJson<{ candidate: { id: string } }>(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/start`,
      headers: productHeaders(productId),
      payload: {
        designBranchMode: 'design-first',
        designArtifactId,
        designRevisionId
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
            screenId: 'dashboard-home',
            assetRelativePath: 'assets/dashboard.png',
            observedElements: ['Top navigation bar', 'KPI summary grid'],
            potentialIssues: ['Mobile stacking below 640px'],
            confirmedByFounder: true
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
          consentGiven: true,
          providerMode: 'fixture',
          disclosedAssetPaths: ['assets/dashboard.png'],
          rationale: '[SYNTHETIC FIXTURE] Authorized fixture visual inspection'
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
        rationale: 'Should be blocked while design-conflict finding is OPEN'
      },
      expectedStatus: [409, 422]
    });

    // Resolve the design conflict finding via founder decision & approve visual intent contract
    await composed.repository.saveCandidateFinding(
      createCandidateFinding({
        id: designConflictFindingId,
        type: 'design-conflict',
        affectedRequirementRevisions: [],
        discoveredBy: 'heuristic',
        disposition: 'RESOLVED',
        rationale: '[SYNTHETIC FIXTURE] Founder resolved design-vs-behavior conflict',
        actorId: createActorId('lead-reviewer'),
        severity: 'blocker',
        impact: 'Material design-vs-behavior conflict on dashboard KPI grid responsive behavior',
        scope: designScope
      })
    );

    const approveVisualContractRes = await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/visual-intent-contract/${visualContractRevId}/approve`,
      headers: productHeaders(productId, REVIEWER_TOKEN),
      payload: {
        rationale: '[SYNTHETIC FIXTURE] Approved visual intent contract'
      },
      expectedStatus: 200
    });

    const designConflictDetectedAndResolved =
      reconcileRes.body.liveReport.openFindingsCount >= 1 &&
      (conflictBlockedApprove.statusCode === 409 || conflictBlockedApprove.statusCode === 422) &&
      approveVisualContractRes.statusCode === 200;

    // Approve remaining compiled sub-artifacts and story set
    const detail = await injectJson<{
      candidate: {
        behavioralSpecRevisionId?: string;
        architectureFoundationRevisionId?: string;
        sharedSolutionDesignRevisionId?: string;
        conditionalArtifactPlanRevisionId?: string;
        storySetRevisionId?: string;
      };
    }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });

    const c = detail.body.candidate;
    if (c.behavioralSpecRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/behavioral-spec/revisions/${c.behavioralSpecRevisionId}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve behavioral spec' },
        expectedStatus: 200
      });
    }
    if (c.architectureFoundationRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/architecture-foundation/revisions/${c.architectureFoundationRevisionId}/approve`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve architecture foundation' },
        expectedStatus: 200
      });
    }
    if (c.sharedSolutionDesignRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/shared-solution-design/revisions/${c.sharedSolutionDesignRevisionId}/approve`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve shared solution design' },
        expectedStatus: 200
      });
    }
    if (c.conditionalArtifactPlanRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/conditional-artifacts/revisions/${c.conditionalArtifactPlanRevisionId}/approve`,
        headers: productHeaders(productId, ARCHITECT_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve conditional artifacts' },
        expectedStatus: 200
      });
    }
    if (c.storySetRevisionId) {
      await injectJson(app, {
        method: 'POST',
        url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set/revisions/${c.storySetRevisionId}/approve`,
        headers: productHeaders(productId, REVIEWER_TOKEN),
        payload: { rationale: '[SYNTHETIC FIXTURE] Approve UI story set' },
        expectedStatus: 200
      });
    }

    const storySetRes = await injectJson<{
      latestRevision?: { stories?: Array<{ visualAc?: unknown }> };
    }>(app, {
      method: 'GET',
      url: `/api/products/${productId}/initiatives/${initiativeId}/epic-compilation/candidates/${candidateId}/story-set`,
      headers: productHeaders(productId),
      expectedStatus: 200
    });
    const visualAcPresentInStories =
      storySetRes.body.latestRevision?.stories?.some((s) => Boolean(s.visualAc)) ?? false;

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
        locators: [
          {
            assetRelativePath: 'assets/dashboard.png',
            designArtifactId,
            designRevisionId,
            expectedContentHash: VALID_PNG_HASH,
            target: {
              kind: 'git-commit-path',
              repositorySlug: 'acme/ui-portal',
              commitSha: COMMIT_1,
              path: 'design/assets/dashboard.png'
            }
          }
        ]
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
        operationMode: 'create-only',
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
    await injectJson(app, {
      method: 'POST',
      url: `/api/products/${productId}/design-artifacts/${designArtifactId}/revisions`,
      headers: productHeaders(productId),
      payload: {
        title: 'Dashboard Portal Design v2',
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
            assetRole: 'design-system-doc',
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
