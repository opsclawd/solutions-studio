import type { ArchitecturePolicyProfileKind } from '../architecture-policy/ArchitecturePolicy.js';
import type {
  DomainModelingIntensity,
  DeploymentTopology
} from '../architecture-policy/ArchitecturePolicy.js';
import type {
  EpicArchitectureFoundationRevision,
  GreenfieldSeedEvidence
} from './EpicArchitectureFoundation.js';

const FENCED_CODE_BLOCK_REGEX =
  /```(?:ts|typescript|tsx|js|javascript|jsx|sql|python|py|go|rust|rs|java|c|cpp|csharp|cs|ruby|rb|php|bash|sh|zsh|kotlin|swift)\b/i;
const FILE_LEVEL_PLAN_REGEX = /\b(?:src\/[a-zA-Z0-9_/-]+\.(?:ts|tsx|js|py|go)|implement file\b)/i;
const MICROSERVICE_REGEX =
  /\b(microservice|microservices|separate service per|distributed services)\b/i;
const SHA1_40_REGEX = /^[0-9a-f]{40}$/;

export interface FoundationValidationIssue {
  readonly code:
    | 'GREENFIELD_FABRICATED_EVIDENCE'
    | 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE'
    | 'BROWNFIELD_SILENT_REDESIGN'
    | 'CODE_OR_FILE_PLAN_PROHIBITED'
    | 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN'
    | 'PREMATURE_MICROSERVICES'
    | 'MISSING_MODELING_RATIONALE'
    | 'MISSING_TRACEABILITY'
    | 'OPERATOR_TASK_IN_EXECUTABLE_GRAPH'
    | 'INVALID_STORY_PREREQUISITE'
    | 'CYCLIC_FOUNDATION_STORY_GRAPH';
  readonly message: string;
  readonly path?: string;
}

export interface FoundationValidationReport {
  readonly valid: boolean;
  readonly issues: readonly FoundationValidationIssue[];
}

export interface ValidateFoundationPolicyContext {
  readonly profileKind?: ArchitecturePolicyProfileKind;
  readonly deploymentTopology?: DeploymentTopology;
  readonly domainModelingIntensity?: DomainModelingIntensity;
  readonly hasDeploymentTopologyException?: boolean;
  readonly hasDomainModelingException?: boolean;
  readonly hasBrownfieldRedesignDecisionOrException?: boolean;
}

export function validateEpicArchitectureFoundation(
  revision: EpicArchitectureFoundationRevision,
  policyContext?: ValidateFoundationPolicyContext
): FoundationValidationReport {
  const issues: FoundationValidationIssue[] = [];

  if (!revision.modelingSizingRationale.trim()) {
    issues.push(
      Object.freeze({
        code: 'MISSING_MODELING_RATIONALE',
        message:
          'modelingSizingRationale must explain why the chosen modeling complexity fits the domain'
      })
    );
  }

  // 1. No fenced code blocks or file-level implementation plans
  const textFieldsToScan: readonly { readonly path: string; readonly text: string }[] = [
    { path: 'rationaleSummary', text: revision.rationaleSummary },
    { path: 'modelingSizingRationale', text: revision.modelingSizingRationale },
    ...revision.adrDrafts.map((a) => ({
      path: `adrDrafts.${a.adrKey}`,
      text: `${a.context}\n${a.decision}\n${a.consequences.join('\n')}`
    })),
    ...revision.foundationWorkPlan.executableFoundationStories.map((s) => ({
      path: `foundationWorkPlan.${s.storyKey}`,
      text: `${s.intent}\n${s.acceptanceCriteriaSeeds.join('\n')}`
    }))
  ];

  for (const item of textFieldsToScan) {
    if (FENCED_CODE_BLOCK_REGEX.test(item.text)) {
      issues.push(
        Object.freeze({
          code: 'CODE_OR_FILE_PLAN_PROHIBITED',
          message: `Foundation specification '${item.path}' must not contain fenced implementation code blocks`,
          path: item.path
        })
      );
    }
    if (FILE_LEVEL_PLAN_REGEX.test(item.text)) {
      issues.push(
        Object.freeze({
          code: 'CODE_OR_FILE_PLAN_PROHIBITED',
          message: `Foundation specification '${item.path}' must not prescribe file-level implementation plans`,
          path: item.path
        })
      );
    }
  }

  // 2. Unseeded greenfield must not fabricate commit/repo evidence
  if (revision.pinnedInputs.targetContext.repoEvidenceState === 'declared-unseeded-empty') {
    if (
      revision.pinnedInputs.targetContext.commitSha !== undefined ||
      revision.pinnedInputs.targetContext.repositorySnapshotId !== undefined ||
      revision.pinnedInputs.targetContext.repositorySnapshotManifestDigest !== undefined
    ) {
      issues.push(
        Object.freeze({
          code: 'GREENFIELD_FABRICATED_EVIDENCE',
          message:
            'Unseeded greenfield foundation must not record commitSha, repositorySnapshotId, or manifestDigest'
        })
      );
    }
  }

  // 3. Brownfield delta evidence grounding
  if (revision.planningMode === 'brownfield-delta') {
    const delta = revision.brownfieldDelta;
    if (!delta) {
      issues.push(
        Object.freeze({
          code: 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE',
          message: 'Brownfield delta mode requires brownfieldDelta'
        })
      );
    } else {
      if (!SHA1_40_REGEX.test(delta.observedSnapshotRef.commitSha)) {
        issues.push(
          Object.freeze({
            code: 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE',
            message: 'Brownfield observedSnapshotRef.commitSha must be a 40-char commit SHA'
          })
        );
      }
      if (delta.observedRepoRefs.length === 0) {
        const permittedPartialEmpty =
          delta.observedSnapshotRef.completeness === 'partial' &&
          delta.unknownEvidenceFlags.length > 0 &&
          revision.status === 'PENDING_DECISIONS';
        if (!permittedPartialEmpty) {
          issues.push(
            Object.freeze({
              code: 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE',
              message:
                'Brownfield delta requires non-empty observedRepoRefs unless partial snapshot yielded zero files with unknownEvidenceFlags and PENDING_DECISIONS status'
            })
          );
        }
      }
      const proposesReplacement = delta.deltaChanges.some((change) =>
        /\b(replace existing architecture|full rewrite|migrate all modules to)\b/i.test(change)
      );
      if (proposesReplacement && !policyContext?.hasBrownfieldRedesignDecisionOrException) {
        issues.push(
          Object.freeze({
            code: 'BROWNFIELD_SILENT_REDESIGN',
            message:
              'Brownfield delta must preserve existing architecture unless an explicit founder decision or policy exception authorizes replacement'
          })
        );
      }
    }
  }

  // 4. Simple CRUD / lightweight modeling guard
  const isLightweight =
    revision.modelingProfile === 'lightweight-crud-layered' ||
    policyContext?.profileKind === 'lightweight-layered' ||
    policyContext?.domainModelingIntensity === 'lightweight-invariants' ||
    policyContext?.domainModelingIntensity === 'transaction-script';

  if (isLightweight && !policyContext?.hasDomainModelingException) {
    if (revision.domainModel.aggregates.length > 0) {
      issues.push(
        Object.freeze({
          code: 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN',
          message:
            'Lightweight/CRUD domain profile must not introduce tactical DDD aggregates without an approved policy exception'
        })
      );
    }
    if (revision.boundedContexts.length > 2) {
      issues.push(
        Object.freeze({
          code: 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN',
          message:
            'Lightweight/CRUD domain profile must not invent excessive bounded contexts (>2) without an approved policy exception'
        })
      );
    }
  }

  // 5. Premature microservices guard
  const isMonolithPolicy =
    policyContext?.deploymentTopology === 'modular-monolith' ||
    policyContext?.deploymentTopology === 'single-service';
  if (isMonolithPolicy && !policyContext?.hasDeploymentTopologyException) {
    const combinedArch = `${revision.rationaleSummary}\n${revision.adrDrafts
      .map((a) => `${a.title} ${a.decision}`)
      .join('\n')}`;
    if (MICROSERVICE_REGEX.test(combinedArch)) {
      issues.push(
        Object.freeze({
          code: 'PREMATURE_MICROSERVICES',
          message: `Deployment topology '${policyContext.deploymentTopology}' prohibits premature microservices decomposition without an approved exception`
        })
      );
    }
  }

  // 6. Requirement / policy traceability
  for (const ctx of revision.boundedContexts) {
    if (ctx.requirementRevisionIds.length === 0) {
      issues.push(
        Object.freeze({
          code: 'MISSING_TRACEABILITY',
          message: `Bounded context '${ctx.contextKey}' must trace to at least one pinned requirementRevisionId`,
          path: `boundedContexts.${ctx.contextKey}`
        })
      );
    }
  }
  for (const inv of revision.domainModel.invariants) {
    if (inv.requirementRevisionIds.length === 0) {
      issues.push(
        Object.freeze({
          code: 'MISSING_TRACEABILITY',
          message: `Domain invariant '${inv.invariantId}' must trace to at least one requirementRevisionId`,
          path: `domainModel.invariants.${inv.invariantId}`
        })
      );
    }
  }
  for (const adr of revision.adrDrafts) {
    if (
      adr.materiality === 'material' &&
      adr.requirementRevisionIds.length === 0 &&
      adr.policyRuleKeys.length === 0
    ) {
      issues.push(
        Object.freeze({
          code: 'MISSING_TRACEABILITY',
          message: `Material ADR '${adr.adrKey}' must reference at least one requirementRevisionId or policyRuleKey`,
          path: `adrDrafts.${adr.adrKey}`
        })
      );
    }
  }

  // 7. Foundation work plan DAG & operator checklist separation
  const operatorStepIds = new Set(
    revision.bootstrapSpecification.checklistItems.map((item) => item.stepId)
  );
  for (const gateId of revision.foundationWorkPlan.operatorPreAdmissionGate.checklistStepIds) {
    operatorStepIds.add(gateId);
  }
  const storyKeys = new Set(
    revision.foundationWorkPlan.executableFoundationStories.map((s) => s.storyKey)
  );

  for (const story of revision.foundationWorkPlan.executableFoundationStories) {
    if (operatorStepIds.has(story.storyKey)) {
      issues.push(
        Object.freeze({
          code: 'OPERATOR_TASK_IN_EXECUTABLE_GRAPH',
          message: `Operator checklist item '${story.storyKey}' must never appear in executableFoundationStories`,
          path: `foundationWorkPlan.${story.storyKey}`
        })
      );
    }
    for (const prereq of story.prerequisites) {
      if (operatorStepIds.has(prereq)) {
        issues.push(
          Object.freeze({
            code: 'OPERATOR_TASK_IN_EXECUTABLE_GRAPH',
            message: `Executable story '${story.storyKey}' prerequisite '${prereq}' references an operator checklist task`,
            path: `foundationWorkPlan.${story.storyKey}.prerequisites`
          })
        );
      } else if (!storyKeys.has(prereq)) {
        issues.push(
          Object.freeze({
            code: 'INVALID_STORY_PREREQUISITE',
            message: `Executable story '${story.storyKey}' prerequisite '${prereq}' does not exist in executableFoundationStories`,
            path: `foundationWorkPlan.${story.storyKey}.prerequisites`
          })
        );
      }
    }
  }

  // Acyclic check via DFS
  const visitState = new Map<string, 'visiting' | 'visited'>();
  const storyMap = new Map(
    revision.foundationWorkPlan.executableFoundationStories.map((s) => [s.storyKey, s])
  );
  const hasCycle = (key: string): boolean => {
    const state = visitState.get(key);
    if (state === 'visiting') return true;
    if (state === 'visited') return false;
    visitState.set(key, 'visiting');
    const story = storyMap.get(key);
    if (story) {
      for (const prereq of story.prerequisites) {
        if (storyMap.has(prereq) && hasCycle(prereq)) {
          return true;
        }
      }
    }
    visitState.set(key, 'visited');
    return false;
  };
  for (const story of revision.foundationWorkPlan.executableFoundationStories) {
    if (hasCycle(story.storyKey)) {
      issues.push(
        Object.freeze({
          code: 'CYCLIC_FOUNDATION_STORY_GRAPH',
          message: `Executable foundation story graph contains a cycle involving '${story.storyKey}'`
        })
      );
      break;
    }
  }

  return Object.freeze({
    valid: issues.length === 0,
    issues: Object.freeze(issues)
  });
}

export interface GreenfieldSeedEvidenceValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export function validateGreenfieldSeedEvidence(
  evidence: GreenfieldSeedEvidence,
  expectedSnapshot?: {
    readonly repositoryId: string;
    readonly repositorySnapshotId: string;
    readonly commitSha: string;
    readonly manifestDigest: string;
  }
): GreenfieldSeedEvidenceValidationResult {
  const errors: string[] = [];

  if (!evidence.observedFacts.observedLockfilePresent) {
    errors.push('Observed repository snapshot must include a committed lockfile');
  }
  if (!evidence.observedFacts.observedTestFilePresent) {
    errors.push('Observed repository snapshot must include at least one real test file');
  }
  if (!evidence.observedFacts.observedBoundaryConfigPresent) {
    errors.push('Observed repository snapshot must include deterministic boundary checker config');
  }

  const gates = evidence.gateRunEvidence;
  if (!gates.build.passed) errors.push('Build gate must pass on seed commit');
  if (!gates.lint.passed) errors.push('Lint gate must pass on seed commit');
  if (!gates.typecheck.passed) errors.push('Typecheck gate must pass on seed commit');
  if (!gates.test.passed) errors.push('Test gate must pass on seed commit');
  if (!Number.isInteger(gates.test.executedTestCount) || gates.test.executedTestCount <= 0) {
    errors.push('Test gate must execute at least 1 non-vacuous test (executedTestCount > 0)');
  }
  if (!gates.boundaryCheck.passed) errors.push('Boundary check gate must pass on seed commit');
  if (
    !gates.boundaryViolationSmokeTest.deliberateViolationFailedAsExpected ||
    !gates.boundaryViolationSmokeTest.restoredSeedPassed
  ) {
    errors.push(
      'Deliberate boundary-violation smoke test must fail when violated and pass after restoring seed'
    );
  }

  const att = evidence.operatorAttestation;
  if (!att.ciWorkflowConfigured || !att.ciRequiredCheckName.trim()) {
    errors.push('Operator attestation must confirm CI workflow and required check name');
  }
  if (
    att.branchProtectionConfigured &&
    att.branchProtectionAttestationMode === 'private-repo-free-tier-unavailable'
  ) {
    errors.push(
      'Operator attestation cannot mark branchProtectionConfigured=true alongside private-repo-free-tier-unavailable mode'
    );
  } else if (
    !att.branchProtectionConfigured &&
    att.branchProtectionAttestationMode !== 'private-repo-free-tier-unavailable'
  ) {
    errors.push(
      'Operator attestation must confirm branch protection configuration or explicitly attest private-repo-free-tier-unavailable'
    );
  }
  if (!att.requiredSdlcLabelsPresent) {
    errors.push('Operator attestation must confirm required SDLC labels exist');
  }
  if (!att.cleanWorkingTreeVerified) {
    errors.push('Operator attestation must confirm clean working tree');
  }
  if (!att.repositoryRegisteredInSdlc) {
    errors.push('Operator attestation must confirm repository registration in SDLC');
  }

  if (expectedSnapshot) {
    if (evidence.observedFacts.repositoryId !== expectedSnapshot.repositoryId) {
      errors.push('Seed evidence repositoryId does not match target repository');
    }
    if (evidence.observedFacts.repositorySnapshotId !== expectedSnapshot.repositorySnapshotId) {
      errors.push('Seed evidence repositorySnapshotId does not match latest verified snapshot');
    }
    if (evidence.observedFacts.commitSha !== expectedSnapshot.commitSha) {
      errors.push('Seed evidence commitSha does not match latest verified snapshot commitSha');
    }
    if (evidence.observedFacts.manifestDigest !== expectedSnapshot.manifestDigest) {
      errors.push('Seed evidence manifestDigest does not match latest verified snapshot');
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
}

export type ArchitectureFoundationStalenessReasonCode =
  | 'POLICY_REVISION_CHANGED'
  | 'POLICY_EXCEPTIONS_CHANGED'
  | 'BASELINE_CHANGED'
  | 'BEHAVIORAL_SPEC_CHANGED'
  | 'REPOSITORY_SNAPSHOT_CHANGED'
  | 'SEED_EVIDENCE_CHANGED'
  | 'DECISION_REVISIONS_CHANGED';

export interface ArchitectureFoundationStalenessReason {
  readonly code: ArchitectureFoundationStalenessReasonCode;
  readonly message: string;
  readonly refId?: string;
}

export interface ArchitectureFoundationStalenessReport {
  readonly isStale: boolean;
  readonly reasons: readonly ArchitectureFoundationStalenessReason[];
}

export function evaluateArchitectureFoundationStaleness(input: {
  readonly revision: EpicArchitectureFoundationRevision;
  readonly livePolicyRevisionId?: string;
  readonly liveEffectivePolicyDigest?: string;
  readonly liveApprovedBaselineId?: string;
  readonly liveApprovedBaselineDigest?: string;
  readonly liveBehavioralSpecRevisionId?: string;
  readonly liveBehavioralSpecContentDigest?: string;
  readonly liveTargetSnapshotId?: string;
  readonly liveTargetCommitSha?: string;
  readonly liveSeedEvidenceDigest?: string;
  readonly liveDecisionDigests?: Readonly<Record<string, string>>;
}): ArchitectureFoundationStalenessReport {
  const reasons: ArchitectureFoundationStalenessReason[] = [];
  const pinned = input.revision.pinnedInputs;

  if (input.livePolicyRevisionId && input.livePolicyRevisionId !== pinned.policyRevisionId) {
    reasons.push(
      Object.freeze({
        code: 'POLICY_REVISION_CHANGED',
        message: `Pinned policy revision '${pinned.policyRevisionId}' superseded by '${input.livePolicyRevisionId}'`,
        refId: input.livePolicyRevisionId
      })
    );
  }
  if (
    input.liveEffectivePolicyDigest &&
    input.liveEffectivePolicyDigest !== pinned.effectivePolicyDigest
  ) {
    reasons.push(
      Object.freeze({
        code: 'POLICY_EXCEPTIONS_CHANGED',
        message:
          'Effective architecture policy digest changed (policy or scoped exceptions modified)',
        refId: pinned.policyRevisionId
      })
    );
  }
  if (
    (input.liveApprovedBaselineId && input.liveApprovedBaselineId !== pinned.approvedBaselineId) ||
    (input.liveApprovedBaselineDigest &&
      input.liveApprovedBaselineDigest !== pinned.approvedBaselineDigest)
  ) {
    reasons.push(
      Object.freeze({
        code: 'BASELINE_CHANGED',
        message: `Pinned requirements baseline '${pinned.approvedBaselineId}' changed`,
        refId: input.liveApprovedBaselineId ?? pinned.approvedBaselineId
      })
    );
  }
  if (
    pinned.behavioralSpecRevisionId &&
    ((input.liveBehavioralSpecRevisionId &&
      input.liveBehavioralSpecRevisionId !== pinned.behavioralSpecRevisionId) ||
      (input.liveBehavioralSpecContentDigest &&
        input.liveBehavioralSpecContentDigest !== pinned.behavioralSpecContentDigest))
  ) {
    reasons.push(
      Object.freeze({
        code: 'BEHAVIORAL_SPEC_CHANGED',
        message: `Pinned behavioral spec '${pinned.behavioralSpecRevisionId}' changed`,
        refId: input.liveBehavioralSpecRevisionId ?? pinned.behavioralSpecRevisionId
      })
    );
  }
  if (pinned.targetContext.repoEvidenceState === 'verified-snapshot') {
    if (
      (input.liveTargetSnapshotId &&
        input.liveTargetSnapshotId !== pinned.targetContext.repositorySnapshotId) ||
      (input.liveTargetCommitSha && input.liveTargetCommitSha !== pinned.targetContext.commitSha)
    ) {
      reasons.push(
        Object.freeze({
          code: 'REPOSITORY_SNAPSHOT_CHANGED',
          message: `Pinned repository snapshot '${pinned.targetContext.repositorySnapshotId ?? ''}' changed`,
          refId: input.liveTargetSnapshotId ?? pinned.targetContext.repositorySnapshotId
        })
      );
    }
  }
  if (
    pinned.targetContext.seedEvidenceDigest &&
    input.liveSeedEvidenceDigest &&
    input.liveSeedEvidenceDigest !== pinned.targetContext.seedEvidenceDigest
  ) {
    reasons.push(
      Object.freeze({
        code: 'SEED_EVIDENCE_CHANGED',
        message: 'Pinned greenfield seed evidence changed'
      })
    );
  }
  if (input.liveDecisionDigests) {
    for (const ref of pinned.pinnedDecisionRevisions) {
      const liveDigest = input.liveDecisionDigests[ref.id];
      if (liveDigest && liveDigest !== ref.digest) {
        reasons.push(
          Object.freeze({
            code: 'DECISION_REVISIONS_CHANGED',
            message: `Pinned decision '${ref.id}' changed`,
            refId: ref.id
          })
        );
      }
    }
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}

export interface ArchitectureFoundationReadinessReport {
  readonly isReadyForApproval: boolean;
  readonly blockers: readonly string[];
}

export function evaluateArchitectureFoundationReadiness(input: {
  readonly revision: EpicArchitectureFoundationRevision;
  readonly staleness: ArchitectureFoundationStalenessReport;
  readonly openConflictsCount?: number;
  readonly policyContext?: ValidateFoundationPolicyContext;
}): ArchitectureFoundationReadinessReport {
  const blockers: string[] = [];
  const { revision, staleness } = input;

  if (staleness.isStale) {
    blockers.push(...staleness.reasons.map((r) => r.message));
  }
  if ((input.openConflictsCount ?? 0) > 0) {
    blockers.push(
      `${input.openConflictsCount} unresolved material architecture finding(s)/conflict(s)`
    );
  }
  if (revision.brownfieldDelta) {
    const openConflicts = revision.brownfieldDelta.policyConflicts.filter(
      (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
    );
    for (const c of openConflicts) {
      blockers.push(`Open material policy conflict '${c.conflictKey}': ${c.description}`);
    }
    if (
      revision.brownfieldDelta.unknownEvidenceFlags.length > 0 &&
      revision.status === 'PENDING_DECISIONS'
    ) {
      blockers.push('Partial or unknown repository evidence requires founder decision');
    }
  }
  const validation = validateEpicArchitectureFoundation(revision, input.policyContext);
  if (!validation.valid) {
    blockers.push(...validation.issues.map((i) => i.message));
  }

  return Object.freeze({
    isReadyForApproval: blockers.length === 0,
    blockers: Object.freeze(blockers)
  });
}
