import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type {
  EpicIndependentReviewDto,
  IndependentReviewLiveReportDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { IndependentReviewPanel } from '../../src/features/epic/components/IndependentReviewPanel';

const NOW = createInstant('2026-12-23T06:00:00.000Z');
const NOW_PLUS_1 = createInstant('2026-12-23T06:01:00.000Z');
const NOW_PLUS_5 = createInstant('2026-12-23T06:05:00.000Z');

function makeReview(overrides?: Partial<EpicIndependentReviewDto>): EpicIndependentReviewDto {
  return {
    id: 'eir-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    scope: { productId: 'prod-1', initiativeId: 'init-1' },
    reviewNumber: 1,
    storySetId: 'ess-1',
    initialStorySetRevisionId: 'essr-1',
    initialStorySetContentDigest: 'a'.repeat(64),
    initialReviewInputDigest: 'b'.repeat(64),
    finalStorySetRevisionId: 'essr-2',
    finalStorySetContentDigest: 'c'.repeat(64),
    finalReviewInputDigest: 'd'.repeat(64),
    remediatedStorySetRevisionIds: ['essr-2'],
    pinnedInputs: {
      approvedBaselineId: 'base-1',
      approvedBaselineDigest: 'e'.repeat(64),
      inScopeRequirementRevisionIds: ['reqrev-1'],
      designBranchMode: 'design-brief-return',
      designRequired: true
    },
    pinnedVisualInspectionRecordIds: ['vis-1'],
    pinnedConfirmedObservationIds: ['obs-1'],
    status: 'ESCALATED_TO_FOUNDER',
    convergenceStatus: 'escalated-material',
    maxRemediationAttempts: 2,
    reviewAttempts: [
      {
        id: 'era-1',
        attemptNumber: 1,
        freshInvocationMarker: 'marker-1',
        generatorVerdictExcluded: true,
        storySetRevisionId: 'essr-1',
        storySetContentDigest: 'a'.repeat(64),
        deterministicFindingCount: 1,
        semanticFindingCount: 1,
        openBlockingCount: 2,
        findingFingerprints: ['fp-det-1', 'fp-sem-1'],
        executedAt: NOW
      }
    ],
    remediationAttempts: [
      {
        id: 'erem-1',
        attemptNumber: 1,
        sourceStorySetRevisionId: 'essr-1',
        targetStorySetRevisionId: 'essr-2',
        targetedFindingFingerprints: ['fp-1'],
        authorityGuardPassed: true,
        operations: [
          {
            operationKind: 'strip-scope-creep',
            targetSliceKey: 'slice-1',
            targetStoryId: 'story-1',
            description: 'Removed code block',
            findingFingerprints: ['fp-1']
          }
        ],
        executedAt: NOW_PLUS_1
      }
    ],
    findings: [
      {
        id: 'erf-det-1',
        fingerprint: 'fp-det-1',
        category: 'scope-creep',
        origin: 'deterministic-structural',
        visualEvidenceMode: 'deterministic-check',
        ruleCode: 'DET_SCOPE_CREEP',
        severity: 'blocking',
        materiality: 'material',
        remediationEligibility: 'founder-decision-required',
        status: 'open',
        title: 'Deterministic code leakage',
        description: 'File path referenced in story',
        evidence: [
          {
            artifactKind: 'story-slice',
            artifactId: 'slice-1',
            excerpt: 'Found path'
          }
        ],
        targetStoryIds: [],
        targetSliceKeys: ['slice-1'],
        targetRequirementRevisionIds: [],
        targetScreenIds: [],
        targetPolicyRuleKeys: [],
        recommendedAction: 'Remove path',
        firstDetectedAttemptNumber: 1,
        lastDetectedAttemptNumber: 1,
        occurrenceCount: 1
      },
      {
        id: 'erf-sem-1',
        fingerprint: 'fp-sem-1',
        category: 'material-assumption',
        origin: 'semantic-review',
        visualEvidenceMode: 'visual-observation',
        ruleCode: 'SEM_VISUAL_STATE',
        severity: 'blocking',
        materiality: 'material',
        remediationEligibility: 'founder-decision-required',
        status: 'open',
        title: 'Visual observation mismatch',
        description: 'Observed drawer state differs from story',
        evidence: [
          {
            artifactKind: 'visual-evidence',
            artifactId: 'vis-1',
            excerpt: 'Inspected screen',
            visualInspectionRecordId: 'vis-1'
          }
        ],
        targetStoryIds: [],
        targetSliceKeys: ['slice-1'],
        targetRequirementRevisionIds: [],
        targetScreenIds: ['screen-1'],
        targetPolicyRuleKeys: [],
        recommendedAction: 'Confirm with founder',
        firstDetectedAttemptNumber: 1,
        lastDetectedAttemptNumber: 1,
        occurrenceCount: 1
      }
    ],
    escalations: [
      {
        id: 'esc-non-waivable',
        reason: 'material-conflict',
        waivableByFounderDecision: false,
        summary: 'Deterministic structural conflict',
        linkedFindingIds: ['erf-det-1'],
        linkedFindingFingerprints: ['fp-det-1'],
        status: 'open'
      },
      {
        id: 'esc-waivable',
        reason: 'material-conflict',
        waivableByFounderDecision: true,
        summary: 'Semantic judgment assumption',
        linkedFindingIds: ['erf-sem-1'],
        linkedFindingFingerprints: ['fp-sem-1'],
        status: 'open'
      }
    ],
    reviewContentDigest: 'f'.repeat(64),
    createdBy: 'founder-1',
    createdAt: NOW,
    updatedAt: NOW_PLUS_1,
    ...overrides
  };
}

describe('IndependentReviewPanel', () => {
  it('separates deterministic vs semantic findings, renders visual provenance badges, and enforces waivable vs non-waivable escalation controls', () => {
    const liveReport: IndependentReviewLiveReportDto = {
      exists: true,
      isPassed: false,
      isStale: false,
      staleReasons: [],
      openBlockingFindingsCount: 2,
      openEscalationsCount: 2,
      awaitingRerunEscalationsCount: 0,
      isRemediationExhausted: false,
      blockerMessages: ['2 unresolved escalation(s)']
    };

    const html = renderToStaticMarkup(
      <IndependentReviewPanel
        productId="prod-1"
        initiativeId="init-1"
        candidateId="cand-1"
        latestReview={makeReview()}
        liveReport={liveReport}
      />
    );

    expect(html).toContain('Deterministic Structural Findings (1)');
    expect(html).toContain('Semantic Review Findings (1)');
    expect(html).toContain('Deterministic Check');
    expect(html).toContain('Visual Observation');
    expect(html).toContain('Cited Visual Evidence: vis-1');
    expect(html).toContain('essr-1');
    expect(html).toContain('essr-2');
    expect(html).toContain('Readiness Blockers:');

    // Waivable escalation shows Accept Semantic Judgment, non-waivable only shows Require Upstream Fix & Rerun
    const acceptMatches = html.match(/Accept Semantic Judgment/g) ?? [];
    const requireFixMatches = html.match(/Require Upstream Fix &amp; Rerun/g) ?? [];
    expect(acceptMatches).toHaveLength(1);
    expect(requireFixMatches).toHaveLength(2);
  });

  it('hides escalation resolution inputs once escalations are resolved', () => {
    const review = makeReview({
      status: 'PASSED',
      escalations: [
        {
          id: 'esc-waivable',
          reason: 'material-conflict',
          waivableByFounderDecision: true,
          summary: 'Semantic judgment assumption',
          linkedFindingIds: ['erf-sem-1'],
          linkedFindingFingerprints: ['fp-sem-1'],
          status: 'resolved-accepted',
          disposition: 'accepted-by-founder',
          resolutionRationale: 'Approved by founder',
          resolvedBy: 'founder-1',
          resolvedAt: NOW_PLUS_5
        }
      ]
    });

    const html = renderToStaticMarkup(
      <IndependentReviewPanel
        productId="prod-1"
        initiativeId="init-1"
        candidateId="cand-1"
        latestReview={review}
      />
    );

    expect(html).toContain('resolved-accepted (accepted-by-founder)');
    expect(html).not.toContain('Enter founder rationale...');
    expect(html).not.toContain('Accept Semantic Judgment');
  });
});
