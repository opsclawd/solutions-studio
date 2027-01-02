import {
  FOUNDATION_LAYER_KINDS,
  STORY_SET_SLICING_STRATEGIES,
  STORY_SLICE_KINDS,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicCompilationCandidate,
  type EpicDecompositionPlan,
  type EpicSharedSolutionDesignRevision,
  type EpicStorySliceSpec,
  type EpicVisualIntentContractRevision,
  type ObservedTargetRepoLayout,
  type RequirementRevision,
  type StorySetPinnedInputs,
  type TargetRepoLayoutGap
} from '@solutions-studio/domain';

export function buildStorySetDecompositionPrompt(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly pinnedInputs: StorySetPinnedInputs;
  readonly revisions: readonly RequirementRevision[];
  readonly behavioralSpec?: EpicBehavioralSpecRevision;
  readonly architecturePolicy?: ReturnType<typeof Object>;
  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
  readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly visualIntentContract?: EpicVisualIntentContractRevision;
  readonly observedLayout?: ObservedTargetRepoLayout;
  readonly layoutGaps?: readonly TargetRepoLayoutGap[];
}): string {
  const lines = [
    'EPIC_STORY_SET_DECOMPOSITION_V1',
    'Decompose this epic into an independently verifiable, non-overlapping Story Set JSON plan.',
    `Baseline ID: ${params.pinnedInputs.approvedBaselineId}`,
    `In-Scope Requirements (${params.revisions.length}):`,
    ...params.revisions.map((r) => `- ${r.id}: ${r.statement}`)
  ];
  if (params.architectureFoundation) {
    lines.push(
      `Architecture Foundation Mode: ${params.architectureFoundation.planningMode}`,
      `Excluded Operator Seed Tasks: ${params.architectureFoundation.bootstrapSpecification.checklistItems.map((i) => i.stepId).join(', ')}`,
      `Executable Foundation Stories: ${params.architectureFoundation.foundationWorkPlan.executableFoundationStories.map((s) => `${s.storyKey} (${s.boundedContextKey})`).join(', ')}`
    );
  }
  if (params.visualIntentContract && params.visualIntentContract.screens.length > 0) {
    lines.push(
      `Visual Intent Screens: ${params.visualIntentContract.screens.map((s) => `${s.screenId} [${s.states.map((st) => st.stateLabel).join(', ')}]`).join('; ')}`
    );
  }
  if (params.sharedSolutionDesign) {
    lines.push(
      '',
      `Shared Solution Design (${params.sharedSolutionDesign.id}, rev ${params.sharedSolutionDesign.revisionNumber}):`,
      `Boundaries: ${params.sharedSolutionDesign.sharedBoundaries.map((b) => `${b.boundaryKey} (${b.name}${b.boundedContextName ? `, context=${b.boundedContextName}` : ''}): ${b.responsibility}`).join(' | ')}`,
      `Integration Contracts: ${params.sharedSolutionDesign.integrationContracts.map((c) => `${c.contractKey} [${c.kind}] ${c.producerBoundary} -> ${c.consumerBoundaries.join(',')}: ${c.contractSummary}`).join(' | ')}`
    );
  }
  if (params.behavioralSpec) {
    const applicableSections = params.behavioralSpec.sections.filter(
      (s) => s.applicability === 'applicable'
    );
    if (applicableSections.length > 0) {
      lines.push(
        '',
        `Behavioral Spec Sections (${params.behavioralSpec.id}):`,
        ...applicableSections.map(
          (s) => `* [${s.sectionKey}] ${s.title}: ${s.summary.slice(0, 220)}`
        )
      );
    }
  }

  const policyObj = params.architecturePolicy as
    | {
        readonly id?: string;
        readonly profileKind?: string;
        readonly specification?: {
          readonly decisions?: { readonly deploymentTopology?: string };
        };
      }
    | undefined;
  if (policyObj?.id) {
    lines.push(
      '',
      `Architecture Policy: id=${policyObj.id}, profile=${policyObj.profileKind ?? 'unknown'}, topology=${policyObj.specification?.decisions?.deploymentTopology ?? 'unknown'}`
    );
  }

  if (params.observedLayout?.hasSnapshot) {
    lines.push(
      '',
      `Observed Target Repo Workspace Layout: packages=[${params.observedLayout.topLevelPackages.join(', ')}], apps=[${params.observedLayout.topLevelApps.join(', ')}], workspaceGlobs=[${params.observedLayout.workspaceGlobs.join(', ')}], boundaryRoots=[${params.observedLayout.boundaryCheckedRoots.join(', ')}], rootScripts=[${Object.keys(params.observedLayout.rootScripts).join(', ')}]`
    );
  }

  if (params.layoutGaps && params.layoutGaps.length > 0) {
    lines.push(
      '',
      'Detected Target Repo Gaps (MUST be assigned to owning slice inScope and NEVER placed in outOfScope):',
      ...params.layoutGaps.map(
        (g) => `- [${g.ownerRole}] ${g.summary} -> REQUIRED inScope: ${g.requiredInScopeItem}`
      )
    );
  }

  lines.push(
    '',
    'Return ONLY a single valid JSON object (no markdown fences, no commentary) with: strategy, slicingRationale, slices[], uncoveredRequirements[], excludedOperatorSeedTaskIds[], splitDecisions[] (each splitDecision: {"originalSliceKey": "...", "resultingSliceKeys": ["..."], "rationale": "..."}).',
    `Allowed strategy values: ${STORY_SET_SLICING_STRATEGIES.join(' | ')}`,
    `Allowed sliceKind values: ${STORY_SLICE_KINDS.join(' | ')}`,
    `Allowed architectureTraceability.layerScope values: ${FOUNDATION_LAYER_KINDS.join(' | ')}`,
    '',
    'Exact slice object shape:',
    '{',
    '  "sliceKey": "unique-kebab-case-key",',
    '  "title": "Clear story title",',
    '  "sliceKind": "foundation | domain-capability | ui-capability | integration-boundary | crud-capability",',
    '  "postSeedOnly": true, // REQUIRED true on greenfield foundation slices',
    '  "objective": "Unique single-sentence verifiable objective",',
    '  "inScope": ["Bullet 1"],',
    '  "outOfScope": ["Explicit exclusion"],',
    '  "requirementRevisionIds": ["1 to 8 exact requirement IDs from In-Scope Requirements above"],',
    '  "prerequisiteSliceKeys": ["earlier sliceKey values forming a DAG"],',
    '  "independentVerificationSummary": "How this slice is independently verified",',
    '  "architectureTraceability": {',
    '    "executableFoundationStoryKey": "exact storyKey from Executable Foundation Stories (for foundation slices)",',
    '    "boundedContextKey": "bounded-context-key",',
    '    "layerScope": ["domain", "application"],',
    '    "requiredPolicyRuleKeys": ["clean-architecture-boundaries"]',
    '  },',
    '  "sharedDesignRefs": {',
    '    "contractKeys": ["matching Shared Solution Design contractKey"],',
    '    "dataModelKeys": [],',
    '    "integrationBoundaryKeys": ["matching boundaryKey"],',
    '    "adrKeys": []',
    '  },',
    '  "uiDesignRefs": {',
    '    "screenRefs": [{"screenId": "exact screenId from Visual Intent Screens", "coveredStates": ["state1"]}],',
    '    "sharedComponentTokenRuleKeys": []',
    '  }',
    '}',
    '',
    'STRICT VALIDATION RULES:',
    '1. Every single in-scope requirementRevisionId MUST be assigned to at least one slice, with ZERO out-of-scope IDs and ZERO overlap between non-foundation slices (max 8 requirements per slice).',
    '2. Every Executable Foundation Story MUST have a corresponding "foundation" slice (with postSeedOnly: true and matching executableFoundationStoryKey) ordered BEFORE consumer slices, with NO non-foundation prerequisites.',
    '3. excludedOperatorSeedTaskIds MUST include EVERY stepId from Excluded Operator Seed Tasks, and NO slice may include operator bootstrap tasks (creating GitHub repo, branch protection, CI checks).',
    '4. If Visual Intent Screens are listed, assign ALL screens and ALL their states across "ui-capability" slices (max 5 screens per slice, no duplicate screen+state across slices).',
    '5. NEVER include fenced code blocks (```), source file paths (apps/...ts, src/...ts, packages/...ts), or microservice/separate-service proposals under modular-monolith topology.',
    '6. Every slice must have a unique sliceKey and unique objective.'
  );
  return lines.join('\n');
}

export function buildStorySetRefinementPrompt(params: {
  readonly basePrompt: string;
  readonly errorSummary: string;
  readonly previousPlan: EpicDecompositionPlan;
}): string {
  return [
    params.basePrompt,
    '',
    'Previous decomposition plan failed deterministic validation:',
    params.errorSummary,
    '',
    'Previous JSON:',
    JSON.stringify(params.previousPlan, null, 2),
    '',
    'Refine or split slices to resolve all errors. Return ONLY valid JSON.'
  ].join('\n');
}

export function buildStorySliceGenerationPrompt(slice: EpicStorySliceSpec): string {
  const lines = [
    `Slice Key: ${slice.sliceKey}`,
    `Story Title: ${slice.title}`,
    `Objective: ${slice.objective}`,
    `In Scope: ${slice.inScope.join('; ')}`,
    `Out of Scope: ${slice.outOfScope.join('; ')}`,
    `Independent Verification: ${slice.independentVerificationSummary}`
  ];
  if (slice.prerequisiteStoryIds.length > 0) {
    lines.push(`Required Prerequisites (# @depends-on): ${slice.prerequisiteStoryIds.join(', ')}`);
  }
  if (slice.architectureTraceability) {
    lines.push(
      `Architecture Constraints: policy=${slice.architectureTraceability.policyRevisionId}, rules=[${slice.architectureTraceability.requiredPolicyRuleKeys.join(', ')}]`
    );
  }
  if (slice.sharedDesignRefs) {
    lines.push(
      `Shared Solution Design Refs: boundaries=[${slice.sharedDesignRefs.integrationBoundaryKeys.join(', ')}], contracts=[${slice.sharedDesignRefs.contractKeys.join(', ')}]`
    );
  }
  if (slice.uiDesignRefs) {
    lines.push(
      `UI Design Refs (visual-intent-only-not-business-authority): ${slice.uiDesignRefs.screenRefs.map((sr) => `${sr.screenId}(${sr.coveredStates.join(',')})`).join('; ')}`
    );
  }
  return lines.join('\n');
}
