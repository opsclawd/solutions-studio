import {
  BEHAVIORAL_SPEC_SECTION_KEYS,
  UI_BEHAVIORAL_GAP_KINDS,
  type BehavioralSpecTargetContext,
  type ConfirmedDesignObservation,
  type SpecDesignEvidenceRef
} from '@solutions-studio/domain';
import type { loadBehavioralSpecLiveInputs } from '../resolveBehavioralSpecLiveState.js';

export interface BuildBehavioralSpecPromptInput {
  readonly candidateId: string;
  readonly planningMode: 'greenfield-planning-only' | 'brownfield-delta';
  readonly targetContext: BehavioralSpecTargetContext;
  readonly uiApplicability: 'applicable' | 'not-applicable';
  readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
  readonly designRefs: readonly SpecDesignEvidenceRef[];
  readonly confirmedObservations: readonly ConfirmedDesignObservation[];
}

export function buildBehavioralSpecPrompt(input: BuildBehavioralSpecPromptInput): string {
  const allowedBehaviorKinds =
    input.planningMode === 'greenfield-planning-only'
      ? '"new-planned" | "constraint"'
      : '"existing-observed" | "new-planned" | "changed-delta" | "removed-delta" | "constraint"';

  return [
    'EPIC_BEHAVIORAL_SPEC_COMPILATION_V1',
    `Candidate: ${input.candidateId}`,
    `PlanningMode: ${input.planningMode}`,
    `UiApplicability: ${input.uiApplicability}`,
    `TargetContext: ${JSON.stringify(input.targetContext)}`,
    `AcceptedRequirements: ${JSON.stringify(
      input.live.acceptedRequirements.map((r) => ({
        revisionId: r.id,
        requirementId: r.requirementId,
        statement: r.statement,
        evidence: r.evidence
      }))
    )}`,
    `AcceptedPolicies: ${JSON.stringify(
      input.live.acceptedPolicies.map((p) => ({
        revisionId: p.id,
        statement: p.statement
      }))
    )}`,
    `PinnedSources: ${JSON.stringify(input.live.activeSourceRevisions)}`,
    `FounderDecisions: ${JSON.stringify(
      input.live.founderDecisions.map((d) => ({
        id: d.id,
        proposalId: d.proposalId,
        action: d.action,
        decisionContent: d.decisionContent,
        rationale: d.rationale,
        recordedAssumptions: d.recordedAssumptions,
        isAcceptedAssumption: d.isAcceptedAssumption
      }))
    )}`,
    `DesignReferences: ${JSON.stringify(input.designRefs)}`,
    `ConfirmedDesignObservations: ${JSON.stringify(input.confirmedObservations)}`,
    '',
    'Return ONLY a single raw JSON object (no markdown fences, no commentary, no fenced code blocks inside any string) matching this exact schema:',
    '{',
    '  "sections": [',
    '    {',
    `      "sectionKey": ${BEHAVIORAL_SPEC_SECTION_KEYS.map((k) => `"${k}"`).join(' | ')},`,
    '      "applicability": "applicable" | "not-applicable",',
    '      "notApplicableRationale": "required non-empty string if applicability is not-applicable",',
    '      "summary": "concise section summary string",',
    '      "clauses": [',
    '        {',
    '          "clauseId": "short unique id e.g. obj-1",',
    '          "statement": "required non-empty normative statement string",',
    `          "behaviorChangeKind": ${allowedBehaviorKinds},`,
    '          "authorityStatus": "canonical-approved" | "proposed-derived" | "unaccepted-assumption",',
    '          "requirementRevisionIds": ["exact revisionId from AcceptedRequirements"],',
    '          "policyConstraintRevisionIds": ["exact revisionId from AcceptedPolicies"],',
    '          "sourceRefs": [{"sourceRevisionId": "exact revisionId from PinnedSources", "locator": "line:1"}],',
    '          "observedRepoRefs": [],',
    '          "designRefs": [{"designArtifactId": "...", "designRevisionId": "...", "screenId": "..."}],',
    '          "actors": ["actor name"],',
    '          "failureAndRecoveryPaths": ["failure/recovery rule"],',
    '          "isExplicitExclusion": false',
    '        }',
    '      ]',
    '    }',
    '  ],',
    '  "uiContext": {',
    `    "uiApplicability": "${input.uiApplicability}",`,
    '    "notApplicableRationale": "required non-empty string if uiApplicability is not-applicable",',
    '    "knownInteractions": [',
    '      {',
    '        "interactionId": "ui-int-1",',
    '        "screenId": "required non-empty screen id",',
    '        "regionRef": "optional region ref",',
    '        "trigger": "required non-empty trigger string",',
    '        "expectedBehavior": "required non-empty expected behavior string",',
    '        "stateRequirements": ["loading", "empty", "error"],',
    '        "authorityStatus": "canonical-approved" | "proposed-design-observation",',
    '        "requirementRevisionIds": ["exact revisionId from AcceptedRequirements"]',
    '      }',
    '    ],',
    '    "unresolvedBehavioralGaps": [',
    '      {',
    '        "gapId": "ui-gap-1",',
    `        "kind": ${UI_BEHAVIORAL_GAP_KINDS.map((k) => `"${k}"`).join(' | ')},`,
    '        "screenId": "optional screen id",',
    '        "description": "required non-empty gap description"',
    '      }',
    '    ]',
    '  },',
    '  "assumptions": [',
    '    { "assumptionId": "asm-1", "statement": "required non-empty assumption statement" }',
    '  ]',
    '}',
    'Rules: include all 10 sectionKeys; cite only pinned revision IDs from the inputs above; never include fenced code blocks inside string values; treat FounderDecisions as authoritative human decisions already made for this initiative—incorporate them into sections and uiContext.knownInteractions, do NOT re-emit already-decided gaps in uiContext.unresolvedBehavioralGaps (return [] if no genuinely undecided UI gaps remain), and do NOT invent new unaccepted assumptions for matters already decided in FounderDecisions.'
  ].join('\n');
}
