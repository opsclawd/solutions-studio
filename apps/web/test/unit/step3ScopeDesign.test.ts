import { describe, expect, it } from 'vitest';
import type { EpicCompilationCandidateDetailResponseDto } from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import {
  deriveProspectiveRepositorySlug,
  deriveStep3BlockerItems,
  deriveStep3PlanningStages,
  deriveStep3ReadinessState,
  extractHydratedConfirmedScreenKeys,
  extractStep3TechnicalDetails,
  isAutoRefreshableBehavioralSpecStaleness
} from '../../src/features/guided/state/step3ScopeDesign';

const NOW = createInstant('2027-01-01T12:00:00.000Z');
const DIGEST = 'a'.repeat(64);
const SHA1 = 'b'.repeat(40);

function makeCandidateDetail(
  overrides: Partial<EpicCompilationCandidateDetailResponseDto> = {}
): EpicCompilationCandidateDetailResponseDto {
  return {
    candidate: {
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-1',
      originKind: 'roadmap-epic',
      lifecycleStatus: 'compiled-ready',
      inputManifest: {
        productId: 'prod-1',
        initiativeId: 'init-1',
        originKind: 'roadmap-epic',
        target: {
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: 'repo-1',
          repositorySlug: 'my-app',
          defaultBranch: 'main'
        },
        designBranch: { mode: 'no-design', required: false },
        inputDigest: DIGEST,
        stageInputDigests: {}
      },
      stages: [],
      readiness: {
        status: 'execution-ready',
        isExecutionReady: true,
        isPlanningOnly: false,
        isPlanningDownloadable: true,
        canApproveForExecution: true,
        blockers: [],
        evaluatedAt: NOW
      },
      approvalStatus: 'unapproved',
      createdBy: 'user-1',
      createdAt: NOW,
      updatedAt: NOW,
      version: 1
    } as unknown as EpicCompilationCandidateDetailResponseDto['candidate'],
    job: {
      id: 'job-1',
      scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
      kind: 'epic-compilation',
      status: 'succeeded',
      createdBy: 'user-1',
      createdAt: NOW,
      updatedAt: NOW
    } as unknown as EpicCompilationCandidateDetailResponseDto['job'],
    attempts: [],
    latestBehavioralSpec: {
      id: 'spec-1',
      specId: 'spec-id-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber: 1,
      status: 'DRAFT',
      authorityClassification: 'derived-spec',
      planningMode: 'registered-execution',
      targetContext: {
        mode: 'registered-execution',
        repositoryId: 'repo-1',
        repositorySlug: 'my-app',
        defaultBranch: 'main'
      },
      sections: [],
      uiContext: {
        hasDesignArtifacts: false,
        designBranchMode: 'no-design',
        linkedScreens: [],
        knownInteractions: [],
        unresolvedBehavioralGaps: [],
        notApplicableRationale: 'No UI designs'
      },
      assumptions: [],
      linkedFindingIds: [],
      linkedProposalIds: [],
      baselineResolution: {
        mode: 'reused-existing',
        rationale: 'Reused',
        pinnedBaselineId: 'base-1',
        pinnedBaselineDigest: DIGEST
      },
      pinnedInputs: {
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        repositorySnapshotId: 'snap-1',
        commitSha: SHA1,
        repositorySnapshotManifestDigest: DIGEST,
        designRevisionIds: [],
        confirmedDesignObservations: []
      },
      specInputDigest: DIGEST,
      specContentDigest: DIGEST,
      createdBy: 'system',
      createdAt: NOW,
      updatedAt: NOW
    } as unknown as EpicCompilationCandidateDetailResponseDto['latestBehavioralSpec'],
    behavioralSpecReadiness: { isReadyForApproval: true, blockers: [] },
    behavioralSpecStaleness: { isStale: false, reasons: [] },
    latestArchitectureFoundation: {
      id: 'arch-1',
      foundationId: 'arch-id-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber: 1,
      status: 'DRAFT',
      authorityClassification: 'derived-architecture',
      planningMode: 'registered-execution',
      pinnedInputs: {
        approvedBaselineId: 'base-1',
        approvedBaselineDigest: DIGEST,
        behavioralSpecRevisionId: 'spec-1',
        behavioralSpecDigest: DIGEST,
        policyRuleKeys: [],
        pinnedDecisionRevisions: []
      },
      moduleBoundaries: [],
      sharedSchemas: [],
      apiEndpoints: [],
      uiIntegrationPoints: [],
      technicalRisks: [],
      contentDigest: DIGEST,
      inputDigest: DIGEST,
      createdBy: 'system',
      createdAt: NOW,
      updatedAt: NOW
    } as unknown as EpicCompilationCandidateDetailResponseDto['latestArchitectureFoundation'],
    architectureFoundationReadiness: { isReadyForApproval: true, blockers: [] },
    architectureFoundationStaleness: { isStale: false, reasons: [] },
    latestSharedSolutionDesign: {
      id: 'ssd-1',
      designId: 'ssd-id-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber: 1,
      status: 'DRAFT',
      authorityClassification: 'derived-solution-design',
      pinnedInputs: {
        approvedBaselineId: 'base-1',
        approvedBaselineDigest: DIGEST,
        behavioralSpecRevisionId: 'spec-1',
        behavioralSpecDigest: DIGEST,
        architectureFoundationRevisionId: 'arch-1',
        architectureFoundationDigest: DIGEST,
        pinnedDecisionRevisions: [],
        designRevisionIds: []
      },
      rationaleSummary: 'Cohesive plan',
      sharedBoundaries: [],
      integrationContracts: [],
      migrationConstraints: [],
      securityConstraints: [],
      uiDesignConstraints: {
        hasDesignArtifacts: false,
        divergences: [],
        screenMappings: [],
        accessibilityRequirements: []
      },
      designDecisions: [],
      assumptions: [],
      architectureConflicts: [],
      untrustedEvidenceCitations: [],
      deferredToSdlc: [],
      downstreamConstraintBundle: {
        storyConstraints: [],
        boundaryRules: [],
        testExpectations: []
      },
      inputDigest: DIGEST,
      contractsDigest: DIGEST,
      uiConstraintsDigest: DIGEST,
      downstreamConstraintBundleDigest: DIGEST,
      contentDigest: DIGEST,
      createdAt: NOW,
      createdBy: 'system'
    } as unknown as EpicCompilationCandidateDetailResponseDto['latestSharedSolutionDesign'],
    sharedSolutionDesignReadiness: {
      isReadyForApproval: true,
      blockers: [],
      blockingDecisionCount: 0,
      openConflictCount: 0,
      incompatibleContractCount: 0,
      unverifiedAssumptionCount: 0,
      openUiDivergenceCount: 0
    },
    sharedSolutionDesignStaleness: { isStale: false, reasons: [] },
    ...overrides
  };
}

describe('step3ScopeDesign pure derivations', () => {
  it('derives 4 unified planning stages and marks Design Alignment skipped for no-design', () => {
    const stages = deriveStep3PlanningStages(makeCandidateDetail(), false);
    expect(stages.map((s) => s.title)).toEqual([
      'Scope Spec',
      'Technical Foundation',
      'Design Alignment',
      'Solution Plan'
    ]);
    expect(stages[0]?.status).toBe('completed');
    expect(stages[1]?.status).toBe('completed');
    expect(stages[2]?.status).toBe('skipped');
    expect(stages[3]?.status).toBe('completed');
  });

  it('extracts and orders founder-decision, material conflict/assumption, and engineering-default items', () => {
    const detail = makeCandidateDetail();
    const ssd = detail.latestSharedSolutionDesign!;
    const updated = makeCandidateDetail({
      latestSharedSolutionDesign: {
        ...ssd,
        designDecisions: [
          {
            decisionKey: 'eng-1',
            title: 'Use Postgres JSONB',
            decisionClass: 'engineering-default',
            proposedChoice: 'Store metadata in JSONB',
            alternativesConsidered: [],
            rationale: 'Flexible schema',
            costOrReversibilityNote: 'Low cost',
            requiresFounderDecision: false,
            status: 'proposed',
            linkedEngineeringDecisionId: 'ed-1',
            provenanceKind: 'engineering-decision'
          },
          {
            decisionKey: 'founder-1',
            title: 'Billing cadence',
            decisionClass: 'business-material',
            proposedChoice: 'Monthly and annual billing',
            alternativesConsidered: [],
            rationale: 'Founder preference',
            costOrReversibilityNote: 'Medium',
            requiresFounderDecision: true,
            status: 'proposed',
            linkedProposalId: 'prop-9',
            provenanceKind: 'founder-business-decision'
          },
          {
            decisionKey: 'founder-resolved',
            title: 'Already resolved',
            decisionClass: 'business-material',
            proposedChoice: 'Done',
            alternativesConsidered: [],
            rationale: 'Done',
            costOrReversibilityNote: 'Low',
            requiresFounderDecision: true,
            status: 'resolved-by-founder',
            provenanceKind: 'founder-business-decision'
          }
        ],
        assumptions: [
          {
            assumptionKey: 'assump-1',
            statement: 'Users sign in with email',
            groundedInEvidence: false,
            materiality: 'material',
            status: 'unverified',
            rationale: 'Needs confirmation'
          }
        ],
        architectureConflicts: [
          {
            conflictKey: 'conf-1',
            conflictType: 'policy-violation',
            description: 'Auth service boundary overlap',
            materiality: 'material',
            resolutionStatus: 'open'
          }
        ]
      }
    });

    const items = deriveStep3BlockerItems(updated);
    expect(items.map((i) => i.key)).toEqual(['founder-1', 'conf-1', 'assump-1', 'eng-1']);
    expect(items[0]?.kind).toBe('founder-decision');
    expect(items[3]?.kind).toBe('engineering-decision');
  });

  it('hydrates confirmed screens from both behavioral spec and visual intent contract', () => {
    const detail = makeCandidateDetail({
      latestBehavioralSpec: {
        ...makeCandidateDetail().latestBehavioralSpec!,
        pinnedInputs: {
          ...makeCandidateDetail().latestBehavioralSpec!.pinnedInputs,
          confirmedDesignObservations: [
            {
              observationId: 'obs-login',
              designArtifactId: 'da-1',
              designRevisionId: 'drev-1',
              screenId: 'login-screen',
              observedElement: 'Login form',
              confirmedBy: 'user-1',
              confirmedAt: NOW
            }
          ]
        }
      },
      latestVisualIntentContract: {
        id: 'vic-1',
        contractId: 'vic-id-1',
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'cand-1',
        scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
        revisionNumber: 1,
        status: 'DRAFT',
        authorityClassification: 'derived-visual-intent',
        applicability: 'applicable',
        pinnedInputs: {
          approvedBaselineId: 'base-1',
          approvedBaselineDigest: DIGEST,
          confirmedDesignObservationsDigest: DIGEST,
          visualInspectionRecordIds: []
        },
        visualAnalysisDisclosure: {
          inspectedAssets: [],
          omittedAssets: [],
          disclosureSummary: 'ok'
        },
        screens: [
          {
            screenId: 'dashboard-screen',
            label: 'Dashboard',
            route: '/dashboard',
            viewports: [],
            states: [],
            layoutExpectations: [],
            interactionExpectations: [],
            accessibilityExpectations: [],
            sourceReferences: [
              {
                locator: 'obs-dashboard',
                assetRelativePath: 'dashboard.png',
                contentHash: DIGEST,
                evidenceKind: 'founder-confirmed-observation'
              }
            ],
            linkedRequirementRevisionIds: [],
            applicableStoryKeys: [],
            objectiveVerificationCriteria: []
          }
        ],
        componentAndTokenRules: {
          rules: [],
          referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
        },
        referenceOnlyAssets: [],
        contentDigest: DIGEST,
        createdAt: NOW,
        createdBy: 'system'
      } as unknown as EpicCompilationCandidateDetailResponseDto['latestVisualIntentContract']
    });

    const keys = extractHydratedConfirmedScreenKeys(detail, ['login-screen', 'dashboard-screen']);
    expect(keys.has('login-screen')).toBe(true);
    expect(keys.has('obs-login')).toBe(true);
    expect(keys.has('dashboard-screen')).toBe(true);
  });

  it('treats unapproved behavioral spec staleness caused solely by DECISION_REVISIONS_CHANGED as auto-refreshable', () => {
    const detail = makeCandidateDetail({
      behavioralSpecStaleness: {
        isStale: true,
        reasons: [{ code: 'DECISION_REVISIONS_CHANGED', message: 'Decision updated' }]
      },
      behavioralSpecReadiness: {
        isReadyForApproval: false,
        blockers: [{ code: 'STALE_SPEC_INPUTS', message: 'Spec inputs changed' }]
      }
    });

    expect(isAutoRefreshableBehavioralSpecStaleness(detail)).toBe(true);

    const readiness = deriveStep3ReadinessState({
      detail,
      isInFlight: false,
      isReadOnly: false,
      hasAttachedDesigns: false,
      allScreensConfirmed: true
    });
    expect(readiness.canApproveAndGenerate).toBe(true);
  });

  it('does not gate readiness on staleness of already-APPROVED stages', () => {
    const base = makeCandidateDetail();
    const detail = makeCandidateDetail({
      latestBehavioralSpec: { ...base.latestBehavioralSpec!, status: 'APPROVED' },
      behavioralSpecStaleness: {
        isStale: true,
        reasons: [{ code: 'REQUIREMENT_REVISIONS_CHANGED', message: 'Changed' }]
      },
      behavioralSpecReadiness: {
        isReadyForApproval: false,
        blockers: [{ code: 'UNRESOLVED_MATERIAL_FINDINGS', message: 'Blocker' }]
      }
    });

    const readiness = deriveStep3ReadinessState({
      detail,
      isInFlight: false,
      isReadOnly: false,
      hasAttachedDesigns: false,
      allScreensConfirmed: true
    });
    expect(readiness.canApproveAndGenerate).toBe(true);
  });

  it('disables CTA when sharedSolutionDesignReadiness.isReadyForApproval is false', () => {
    const detail = makeCandidateDetail({
      sharedSolutionDesignReadiness: {
        isReadyForApproval: false,
        blockers: ['Incompatible integration contract detected'],
        blockingDecisionCount: 0,
        openConflictCount: 0,
        incompatibleContractCount: 1,
        unverifiedAssumptionCount: 0,
        openUiDivergenceCount: 0
      }
    });

    const readiness = deriveStep3ReadinessState({
      detail,
      isInFlight: false,
      isReadOnly: false,
      hasAttachedDesigns: false,
      allScreensConfirmed: true
    });
    expect(readiness.canApproveAndGenerate).toBe(false);
    expect(readiness.disabledHint).toContain('Incompatible integration contract');
  });

  it('derives valid prospective repository slugs and technical details', () => {
    expect(deriveProspectiveRepositorySlug('My New App!', 'fallback')).toBe('my-new-app-');
    expect(deriveProspectiveRepositorySlug('---', '')).toBe('greenfield-app');

    const details = extractStep3TechnicalDetails(makeCandidateDetail(), {
      artifactId: 'da-1',
      revisionId: 'drev-1'
    });
    expect(details?.candidateId).toBe('cand-1');
    expect(details?.pinnedDesignPackageId).toBe('da-1');
  });
});
