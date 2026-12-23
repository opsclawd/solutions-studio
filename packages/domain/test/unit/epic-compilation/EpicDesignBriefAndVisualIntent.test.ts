import { describe, expect, it } from 'vitest';
import {
  approveEpicVisualIntentContractRevision,
  computeSelectiveStageInvalidation,
  createAuthenticatedActor,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicDesignBriefRevision,
  createEpicVisualIntentContractRevision,
  createInitiativeScope,
  EpicVisualIntentContractApprovalBlockedError,
  EpicVisualIntentContractAuthorityViolationError,
  evaluateEpicCompilationReadiness,
  evaluateVisualIntentContractStaleness,
  HumanActorRequiredForApprovalError,
  now,
  validateVisualIntentContract
} from '../../../src/index.js';

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const SHA_C = 'c'.repeat(64);

describe('EpicDesignBrief & EpicVisualIntentContract (#161)', () => {
  const scope = createInitiativeScope('prod-1', 'init-1');
  const humanActor = createAuthenticatedActor({
    id: 'founder-1',
    name: 'Founder',
    actorType: 'human',
    capabilities: ['product:manage']
  });
  const systemActor = createAuthenticatedActor({
    id: 'system-1',
    name: 'System',
    actorType: 'system',
    capabilities: ['product:manage']
  });

  it('renders deterministic portable Markdown brief with disclosure preview', () => {
    const brief = createEpicDesignBriefRevision({
      id: 'edbrev-1',
      briefId: 'edb-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      title: 'Checkout Redesign',
      summary: 'Portable brief for checkout flow',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA_A,
        pinnedSourceRevisions: []
      },
      actors: [
        {
          actorKey: 'buyer',
          label: 'Buyer',
          permissionsSummary: 'Can submit order',
          sourceRequirementIds: ['req-1']
        }
      ],
      journeys: [],
      screensAndRoutes: [
        {
          screenKey: 'checkout',
          label: 'Checkout',
          route: '/checkout',
          purpose: 'Review and pay',
          primaryActors: ['buyer'],
          linkedRequirementIds: ['req-1']
        }
      ],
      knownStates: [],
      interactions: [],
      responsiveExpectations: [],
      accessibilityExpectations: [],
      productDesignSystemConstraints: [],
      repositoryUiConventions: [
        {
          conventionKey: 'ui-lib',
          authority: 'observed-repository-convention',
          observation: 'Uses Tailwind buttons',
          evidencePaths: ['src/components/Button.tsx']
        }
      ],
      businessAndPolicyBoundaries: [],
      assumptions: [],
      unresolvedDecisions: [],
      disclosurePreview: {
        includedSections: ['actors', 'screensAndRoutes'],
        includedRevisions: ['baseline:base-1'],
        omittedItems: ['credentials'],
        transferNotice: 'Manual transfer only'
      },
      createdAt: now(),
      createdBy: 'founder-1'
    });

    expect(brief.disclosurePreview.containsCredentials).toBe(false);
    expect(brief.disclosurePreview.safeForExternalManualTransfer).toBe(true);
    expect(brief.briefMarkdown).toContain('External Design Brief: Checkout Redesign');
    expect(brief.briefMarkdown).toContain('observed-repository-convention');
    expect(brief.briefMarkdown).toContain('reference-only');
  });

  it('enforces conditional VisualAnalysisDisclosure invariants and rejects pixel-perfect promises', () => {
    const invalidContract = createEpicVisualIntentContractRevision({
      id: 'evicrev-1',
      contractId: 'evic-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA_A,
        confirmedDesignObservationsDigest: SHA_B,
        visualInspectionRecordIds: []
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'provider-visual-inspection',
        providerName: 'agy-cli',
        providerSupportsImageInput: false,
        inspectedAssets: [
          {
            assetId: 'asset-1',
            relativePath: 'screens/home.png',
            contentHash: SHA_C,
            mimeType: 'image/png',
            byteCount: 1024
          }
        ],
        omittedAssets: [],
        confirmedObservationIds: [],
        limitationsNotice: 'Test'
      },
      screens: [
        {
          screenId: 'home',
          label: 'Home',
          route: '/',
          viewports: ['desktop-1280'],
          states: [{ stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' }],
          layoutExpectations: ['Header + main'],
          interactionExpectations: ['Click CTA'],
          accessibilityExpectations: ['WCAG 2.1 AA'],
          sourceReferences: [
            {
              locator: 'design:art-1@r1:screen:home',
              assetRelativePath: 'screens/home.png',
              contentHash: SHA_C,
              evidenceKind: 'screen-metadata'
            }
          ],
          linkedRequirementRevisionIds: [],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['Must achieve 99% pixel similarity to screenshot']
        }
      ],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviationsAndUnknowns: [],
      reconciliationSummary: {
        linkedFindingIds: [],
        linkedProposalIds: [],
        derivedCandidates: [],
        resolvedSharedDesignDivergenceKeys: [],
        unverifiedVisualClaims: []
      },
      createdAt: now(),
      createdBy: 'founder-1'
    });

    const validation = validateVisualIntentContract(invalidContract);
    expect(validation.valid).toBe(false);
    expect(validation.errors.some((e) => e.includes('providerSupportsImageInput is false'))).toBe(
      true
    );
    expect(validation.errors.some((e) => e.includes('pixel-similarity'))).toBe(true);
  });

  it('requires human actor and scopeBoundaryAck for approval and detects staleness on observation drift', () => {
    const valid = createEpicVisualIntentContractRevision({
      id: 'evicrev-2',
      contractId: 'evic-2',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA_A,
        confirmedDesignObservationsDigest: SHA_B,
        visualInspectionRecordIds: []
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'founder-confirmed-observations',
        providerName: 'agy-cli',
        providerSupportsImageInput: false,
        inspectedAssets: [],
        omittedAssets: [
          { assetId: 'a1', relativePath: 'home.png', reason: 'provider-unsupported' }
        ],
        confirmedObservationIds: ['obs-1'],
        limitationsNotice: 'Text-only provider; confirmed observations used.'
      },
      screens: [
        {
          screenId: 'home',
          label: 'Home',
          route: '/',
          viewports: ['desktop-1280'],
          states: [{ stateKind: 'loading', stateLabel: 'Loading', coverageStatus: 'covered' }],
          layoutExpectations: ['Header + main'],
          interactionExpectations: ['Click CTA'],
          accessibilityExpectations: ['WCAG 2.1 AA'],
          sourceReferences: [
            {
              locator: 'design:art-1@r1:screen:home#observation:obs-1',
              assetRelativePath: 'home.png',
              contentHash: SHA_C,
              evidenceKind: 'founder-confirmed-observation'
            }
          ],
          linkedRequirementRevisionIds: [],
          applicableStoryKeys: [],
          objectiveVerificationCriteria: ['Renders loading, empty, error, success states']
        }
      ],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviationsAndUnknowns: [],
      reconciliationSummary: {
        linkedFindingIds: [],
        linkedProposalIds: [],
        derivedCandidates: [],
        resolvedSharedDesignDivergenceKeys: [],
        unverifiedVisualClaims: []
      },
      createdAt: now(),
      createdBy: 'founder-1'
    });

    expect(validateVisualIntentContract(valid).valid).toBe(true);

    expect(() =>
      approveEpicVisualIntentContractRevision({
        revision: valid,
        actor: systemActor,
        rationale: 'auto',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic',
        approvedAt: now()
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    expect(() =>
      approveEpicVisualIntentContractRevision({
        revision: valid,
        actor: humanActor,
        rationale: 'ok',
        scopeBoundaryAck: 'wrong' as never,
        approvedAt: now()
      })
    ).toThrow(EpicVisualIntentContractAuthorityViolationError);

    const approved = approveEpicVisualIntentContractRevision({
      revision: valid,
      actor: humanActor,
      rationale: 'Approved visual layout only',
      scopeBoundaryAck: 'visual-intent-only-not-business-logic',
      approvedAt: now()
    });
    expect(approved.status).toBe('APPROVED');

    const stale = evaluateVisualIntentContractStaleness(approved, {
      approvedBaselineId: 'base-1',
      approvedBaselineDigest: SHA_A,
      confirmedDesignObservationsDigest: SHA_C,
      openBlockingFindingsCount: 0
    });
    expect(stale.isStale).toBe(true);
    expect(stale.staleReasons[0]).toContain('Confirmed design observations changed');
  });

  it('invalidates Stages 3-6 on confirmedDesignObservationsDigest change while preserving Stages 0-2 and no-design passes readiness', () => {
    const target = createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'my-org-app'
    });
    const m1 = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target,
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA_A,
      designBranch: {
        mode: 'design-first',
        required: true,
        initiativeDesignPackageRevisionId: 'desrev-1' as never,
        initiativeDesignPackageDigest: SHA_B,
        confirmedDesignObservationsDigest: SHA_A
      }
    });
    const m2 = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target,
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA_A,
      designBranch: {
        mode: 'design-first',
        required: true,
        initiativeDesignPackageRevisionId: 'desrev-1' as never,
        initiativeDesignPackageDigest: SHA_B,
        confirmedDesignObservationsDigest: SHA_C
      }
    });

    const inv = computeSelectiveStageInvalidation(m1.stageInputDigests, m2.stageInputDigests);
    expect(inv.preservedStages).toEqual([
      'validate-scope-and-inputs',
      'compile-epic-scope-spec',
      'resolve-architecture-and-foundation'
    ]);
    expect(inv.invalidatedStages).toContain('resolve-design-branch');

    const noDesignManifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target,
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA_A,
      designBranch: { mode: 'no-design', required: false }
    });
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: noDesignManifest,
      visualIntentContractState: {
        exists: false,
        isApproved: false,
        isStale: false
      },
      evaluatedAt: now()
    });
    expect(readiness.blockers.some((b) => b.code.startsWith('VISUAL_INTENT_'))).toBe(false);
  });

  it('blocks approval when unverifiedVisualClaims exist', () => {
    const blocked = createEpicVisualIntentContractRevision({
      id: 'evicrev-3',
      contractId: 'evic-3',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      scope,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      applicability: 'applicable',
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA_A,
        confirmedDesignObservationsDigest: SHA_B,
        visualInspectionRecordIds: []
      },
      visualAnalysisDisclosure: {
        visualEvidenceMode: 'metadata-and-text-only',
        providerName: 'agy-cli',
        providerSupportsImageInput: false,
        inspectedAssets: [],
        omittedAssets: [
          { assetId: 'a1', relativePath: 'home.png', reason: 'provider-unsupported' }
        ],
        confirmedObservationIds: [],
        limitationsNotice: 'Text-only'
      },
      screens: [],
      componentAndTokenRules: {
        rules: [],
        referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
      },
      referenceOnlyAssets: [],
      deviationsAndUnknowns: [],
      reconciliationSummary: {
        linkedFindingIds: [],
        linkedProposalIds: [],
        derivedCandidates: [],
        resolvedSharedDesignDivergenceKeys: [],
        unverifiedVisualClaims: ['Screenshot home.png unverified']
      },
      createdAt: now(),
      createdBy: 'founder-1'
    });

    expect(() =>
      approveEpicVisualIntentContractRevision({
        revision: blocked,
        actor: humanActor,
        rationale: 'Approve',
        scopeBoundaryAck: 'visual-intent-only-not-business-logic',
        approvedAt: now()
      })
    ).toThrow(EpicVisualIntentContractApprovalBlockedError);
  });
});
