import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type {
  EpicAcceptanceContractRevisionDto,
  EpicCandidateApprovalEvaluationDto,
  EpicCompilationCandidateDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { EpicAcceptanceContractPanel } from '../../src/features/epic/components/EpicAcceptanceContractPanel';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);

function makeCandidate(
  status: 'execution-ready' | 'planning-only' | 'blocked',
  blockers: EpicCompilationCandidateDto['readiness']['blockers'] = []
): EpicCompilationCandidateDto {
  return {
    id: 'cand-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateVersion: 1,
    jobId: 'job-1',
    originKind: 'roadmap-epic',
    lifecycleStatus:
      status === 'execution-ready'
        ? 'compiled-ready'
        : status === 'planning-only'
          ? 'compiled-planning-only'
          : 'compiled-blocked',
    inputManifest: {
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'roadmap-epic',
      approvedBaselineId: 'base-1',
      approvedBaselineDigest: DIGEST_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      target:
        status === 'planning-only'
          ? {
              mode: 'greenfield-planning-only',
              targetStatus: 'prospective-unseeded',
              prospectiveRepositorySlug: 'greenfield-app'
            }
          : {
              mode: 'registered-execution',
              targetStatus: 'pinned-verified',
              repositoryId: 'repo-1',
              repositorySlug: 'org/repo',
              repositorySnapshotId: 'snap-1',
              commitSha: '1234567890abcdef1234567890abcdef12345678',
              snapshotManifestDigest: DIGEST_A
            },
      designBranch: { mode: 'no-design', required: false },
      inputDigest: DIGEST_A,
      stageInputDigests: {
        'behavioral-spec': DIGEST_A,
        'architecture-foundation': DIGEST_A,
        'shared-solution-design': DIGEST_A,
        'conditional-artifacts': DIGEST_A,
        'story-decomposition': DIGEST_A,
        'independent-review': DIGEST_A,
        'assemble-handoff-candidate': DIGEST_A
      }
    } as EpicCompilationCandidateDto['inputManifest'],
    stages: [],
    readiness: {
      status,
      isExecutionReady: status === 'execution-ready',
      isPlanningOnly: status === 'planning-only',
      isPlanningDownloadable: status === 'planning-only' || status === 'execution-ready',
      canApproveForExecution: status === 'execution-ready',
      blockers,
      evaluatedAt: NOW
    },
    approvalStatus: 'unapproved',
    candidateDigest: DIGEST_B,
    createdBy: 'founder-1',
    createdAt: NOW,
    updatedAt: NOW,
    version: 1
  };
}

function makeContract(): EpicAcceptanceContractRevisionDto {
  return {
    id: 'eacr-1',
    contractId: 'eac-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    scope: { kind: 'initiative', productId: 'prod-1', initiativeId: 'init-1' },
    revisionNumber: 1,
    status: 'READY',
    pinnedInputs: {
      approvedBaselineId: 'base-1',
      approvedBaselineDigest: DIGEST_A,
      inScopeRequirementRevisionIds: ['req-rev-1'],
      pinnedSourceRevisionIds: [],
      pinnedDecisionRefs: [],
      compilationTarget: makeCandidate('execution-ready').inputManifest.target,
      approvedExceptionRefs: [],
      designBranchMode: 'no-design',
      designRequired: false,
      approvedVisualAssetHashes: [],
      validatedArtifactHashes: [],
      storySetId: 'ess-1',
      storySetRevisionId: 'essr-1',
      storySetContentDigest: DIGEST_A,
      orderedImplementationStoryIds: ['STORY-1'],
      orderedImplementationStoryHashes: [{ storyId: 'STORY-1', normativeContentHash: DIGEST_A }],
      independentReviewId: 'eir-1',
      independentReviewDigest: DIGEST_B
    },
    measurableOutcomes: [
      {
        outcomeId: 'OUT-1',
        category: 'business-journey',
        title: 'E2E Journey',
        statement: 'All stories pass end-to-end.',
        measurableTarget: '100% pass',
        verificationMethod: 'Integration suite',
        requirementRevisionIds: ['req-rev-1'],
        coveringStoryIds: ['STORY-1']
      }
    ],
    endToEndJourneys: [],
    sharedContractVerifications: [],
    failureAndRegressionChecks: [],
    architectureVerification: {
      applicable: false,
      adrKeys: [],
      approvedExceptionRefs: [],
      domainInvariants: [],
      boundaryChecks: [],
      verificationProtocol: 'Automated tests'
    },
    visualVerification: {
      applicable: false,
      rationale: 'Non-UI epic (no-design)'
    },
    finalIntegrationStory: {
      story: {
        id: 'STORY-INT-1',
        baselineId: 'base-1',
        title: 'Final Integration Verification',
        narrative: { role: 'Eng', feature: 'verify', benefit: 'ready' },
        requirementRevisionIds: ['req-rev-1'],
        scenarios: [],
        acceptanceCriteria: ['E2E integration suite passes'],
        gherkinText: 'Scenario: E2E',
        createdAt: NOW
      },
      terminalPrerequisiteStoryIds: ['STORY-1'],
      prerequisiteLinks: [],
      combinedExecutionOrder: ['STORY-1', 'STORY-INT-1'],
      normativeContentHash: DIGEST_A,
      generationMode: 'deterministic-compiled'
    },
    acceptanceContractDigest: DIGEST_A,
    createdAt: NOW,
    createdBy: 'founder-1'
  };
}

describe('EpicAcceptanceContractPanel', () => {
  it('renders planning-only state with downloadable spec and no execution approval form', () => {
    const html = renderToStaticMarkup(
      <EpicAcceptanceContractPanel
        productId="prod-1"
        initiativeId="init-1"
        candidate={makeCandidate('planning-only', [
          { code: 'UNSEEDED_GREENFIELD_TARGET', message: 'Unseeded greenfield target' }
        ])}
        latestAcceptanceContract={makeContract()}
        approvalEvaluation={{
          disposition: 'PLANNING_ONLY',
          isApprovedForExecution: false,
          staleReasons: [],
          evaluatedAt: NOW
        }}
        onUpdated={() => undefined}
      />
    );
    expect(html).toContain('planning-only');
    expect(html).toContain('Download Planning Spec (Markdown)');
    expect(html).not.toContain('Approve Exact Candidate Revision');
  });

  it('renders execution-ready state with founder approval form and exact candidate digest', () => {
    const html = renderToStaticMarkup(
      <EpicAcceptanceContractPanel
        productId="prod-1"
        initiativeId="init-1"
        candidate={makeCandidate('execution-ready')}
        latestAcceptanceContract={makeContract()}
        approvalEvaluation={{
          disposition: 'UNAPPROVED',
          isApprovedForExecution: false,
          staleReasons: [],
          evaluatedAt: NOW
        }}
        onUpdated={() => undefined}
      />
    );
    expect(html).toContain('execution-ready');
    expect(html).toContain('Approve Exact Candidate Revision');
    expect(html).toContain(DIGEST_B);
    expect(html).toContain('STORY-INT-1');
  });

  it('renders stale approval banner when disposition is STALE_APPROVAL', () => {
    const evalStale: EpicCandidateApprovalEvaluationDto = {
      disposition: 'STALE_APPROVAL',
      isApprovedForExecution: false,
      staleReasons: ['Pinned candidate digest changed'],
      evaluatedAt: NOW
    };
    const html = renderToStaticMarkup(
      <EpicAcceptanceContractPanel
        productId="prod-1"
        initiativeId="init-1"
        candidate={makeCandidate('blocked', [
          { code: 'STALE_ARCHITECTURE_POLICY', message: 'Policy changed' }
        ])}
        latestAcceptanceContract={makeContract()}
        approvalEvaluation={evalStale}
        onUpdated={() => undefined}
      />
    );
    expect(html).toContain('Approval Stale:');
    expect(html).toContain('Pinned candidate digest changed');
  });
});
