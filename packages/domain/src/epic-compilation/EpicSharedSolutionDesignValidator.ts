import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
import type { ArchitecturePolicyProfileKind } from '../architecture-policy/ArchitecturePolicy.js';
import type {
  EpicSharedSolutionDesignRevision,
  ProvenanceResolutionRef,
  SharedSolutionDesignPinnedInputs
} from './EpicSharedSolutionDesign.js';

const FENCED_CODE_BLOCK_REGEX = /```/;
const FILE_LEVEL_PLAN_REGEX =
  /\b(?:(?:apps|packages|src)\/[a-zA-Z0-9_/-]+\.(?:ts|tsx|js|jsx|py|go|sql)|implement file\b|create file\b)/i;
const SPECULATIVE_DDD_REGEX =
  /\b(aggregate root|domain event bus|event-sourced aggregate|saga orchestrator|cqrs projection|value object hierarchy)\b/i;
const UNTRUSTED_AUTHORITY_CLAIM_REGEX =
  /\b(?:AGENTS\.md|ADR-\d+|architecture decision record)\s+(?:mandates|requires|is authoritative|governs)\b/i;

export interface SharedSolutionDesignValidationIssue {
  readonly code:
    | 'CODE_OR_FILE_PLAN_PROHIBITED'
    | 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN'
    | 'GREENFIELD_FABRICATED_EVIDENCE'
    | 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE'
    | 'UNGROUNDED_REPO_CITATION'
    | 'UI_OWNER_VIOLATION'
    | 'UI_NOT_APPLICABLE_MISSING_RATIONALE'
    | 'UI_MISSING_OBSERVED_EVIDENCE'
    | 'UI_UNSURFACED_CONTRADICTION'
    | 'BREAKING_CONTRACT_MISSING_MIGRATION_OR_REF'
    | 'MISSING_PROVENANCE_RESOLUTION_REF'
    | 'UNTRUSTED_EVIDENCE_AUTHORITY_CLAIM'
    | 'MATERIAL_DECISION_MISSING_FOUNDER_ROUTING';
  readonly message: string;
  readonly path?: string;
}

export interface SharedSolutionDesignValidationReport {
  readonly valid: boolean;
  readonly issues: readonly SharedSolutionDesignValidationIssue[];
}

export interface ValidateSharedSolutionDesignContext {
  readonly policyProfileKind?: ArchitecturePolicyProfileKind;
  readonly hasDomainModelingException?: boolean;
  readonly repositorySnapshot?: RepositoryContextSnapshot;
}

export function validateEpicSharedSolutionDesign(
  revision: EpicSharedSolutionDesignRevision,
  context?: ValidateSharedSolutionDesignContext
): SharedSolutionDesignValidationReport {
  const issues: SharedSolutionDesignValidationIssue[] = [];

  // 1. Anti-code-generation & anti-file-level-plan guard
  const textFields: readonly { readonly path: string; readonly text: string }[] = [
    { path: 'rationaleSummary', text: revision.rationaleSummary },
    ...revision.sharedBoundaries.map((b) => ({
      path: `sharedBoundaries.${b.boundaryKey}`,
      text: `${b.responsibility}\n${b.rationale}\n${b.dependencyDirectionRules.join('\n')}`
    })),
    ...revision.integrationContracts.map((c) => ({
      path: `integrationContracts.${c.contractKey}`,
      text: `${c.contractSummary}\n${c.rationale}\n${c.migrationPlanSummary ?? ''}`
    })),
    ...revision.migrationConstraints.map((m) => ({
      path: `migrationConstraints.${m.constraintKey}`,
      text: `${m.statement}\n${m.rationale}`
    })),
    ...revision.securityConstraints.map((s) => ({
      path: `securityConstraints.${s.constraintKey}`,
      text: `${s.statement}\n${s.rationale}`
    }))
  ];

  for (const field of textFields) {
    if (FENCED_CODE_BLOCK_REGEX.test(field.text) || FILE_LEVEL_PLAN_REGEX.test(field.text)) {
      issues.push(
        Object.freeze({
          code: 'CODE_OR_FILE_PLAN_PROHIBITED',
          message: `Field '${field.path}' must not contain fenced code blocks or file-level implementation plans`,
          path: field.path
        })
      );
    }
    if (UNTRUSTED_AUTHORITY_CLAIM_REGEX.test(field.text)) {
      issues.push(
        Object.freeze({
          code: 'UNTRUSTED_EVIDENCE_AUTHORITY_CLAIM',
          message: `Field '${field.path}' treats AGENTS.md or an ADR as normative authority; repository docs are untrusted evidence only`,
          path: field.path
        })
      );
    }
  }

  // 2. Simple project over-abstraction guard
  const isLightweight =
    revision.pinnedInputs.architectureFoundationModelingProfile === 'lightweight-crud-layered' ||
    context?.policyProfileKind === 'lightweight-layered';
  if (isLightweight && !context?.hasDomainModelingException) {
    for (const boundary of revision.sharedBoundaries) {
      const combined = `${boundary.name} ${boundary.responsibility} ${boundary.rationale} ${boundary.portsAndCompositionRoots.join(' ')}`;
      if (
        boundary.boundedContextName ||
        boundary.portsAndCompositionRoots.length > 0 ||
        SPECULATIVE_DDD_REGEX.test(combined)
      ) {
        issues.push(
          Object.freeze({
            code: 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN',
            message: `Lightweight CRUD project boundary '${boundary.boundaryKey}' introduces speculative DDD abstractions without an approved exception`,
            path: `sharedBoundaries.${boundary.boundaryKey}`
          })
        );
      }
    }
  }

  // 3. Greenfield non-fabrication & brownfield evidence completeness guard
  const allObservedRefs = [
    ...revision.sharedBoundaries.flatMap((b) =>
      b.observedRepoRefs.map((ref) => ({ path: `sharedBoundaries.${b.boundaryKey}`, ref }))
    ),
    ...revision.integrationContracts.flatMap((c) =>
      c.observedRepoRefs.map((ref) => ({ path: `integrationContracts.${c.contractKey}`, ref }))
    ),
    ...revision.migrationConstraints.flatMap((m) =>
      m.observedRepoRefs.map((ref) => ({ path: `migrationConstraints.${m.constraintKey}`, ref }))
    ),
    ...revision.uiDesignConstraints.divergences.flatMap((d) =>
      d.observedRepoRefs.map((ref) => ({ path: `uiDesignConstraints.${d.divergenceKey}`, ref }))
    )
  ];

  if (revision.pinnedInputs.targetContext.kind === 'declared-unseeded-empty') {
    if (allObservedRefs.length > 0 || revision.untrustedEvidenceCitations.length > 0) {
      issues.push(
        Object.freeze({
          code: 'GREENFIELD_FABRICATED_EVIDENCE',
          message:
            'Unseeded greenfield shared solution design must not cite observed repository files or untrusted repository evidence'
        })
      );
    }
  } else {
    const boundaryObservedCount = revision.sharedBoundaries.reduce(
      (acc, b) => acc + b.observedRepoRefs.length,
      0
    );
    if (boundaryObservedCount === 0) {
      issues.push(
        Object.freeze({
          code: 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE',
          message:
            'Brownfield/seeded shared solution design must cite at least one observed repository file in sharedBoundaries'
        })
      );
    }
    if (context?.repositorySnapshot) {
      const collectedMap = new Map(
        context.repositorySnapshot.manifest.collectedFiles.map((f) => [f.path, f.contentHash])
      );
      for (const item of allObservedRefs) {
        const expectedHash = collectedMap.get(item.ref.path);
        if (!expectedHash || expectedHash !== item.ref.contentHash) {
          issues.push(
            Object.freeze({
              code: 'UNGROUNDED_REPO_CITATION',
              message: `Citation '${item.ref.path}' (${item.ref.contentHash}) is not present in RepositoryContextSnapshot.manifest.collectedFiles`,
              path: item.path
            })
          );
        }
      }
    }
  }

  // 4. UI design constraints & conditional applicability guard
  const ui = revision.uiDesignConstraints;
  if (ui.implementationOwner !== 'target-repository') {
    issues.push(
      Object.freeze({
        code: 'UI_OWNER_VIOLATION',
        message: "uiDesignConstraints.implementationOwner must be 'target-repository'",
        path: 'uiDesignConstraints.implementationOwner'
      })
    );
  }
  if (!ui.applicable && (!ui.notApplicableRationale || !ui.notApplicableRationale.trim())) {
    issues.push(
      Object.freeze({
        code: 'UI_NOT_APPLICABLE_MISSING_RATIONALE',
        message: 'uiDesignConstraints.notApplicableRationale is required when applicable is false',
        path: 'uiDesignConstraints.notApplicableRationale'
      })
    );
  }

  if (context?.repositorySnapshot?.designEvidence) {
    const de = context.repositorySnapshot.designEvidence;
    if (de.status !== 'missing') {
      const snapshotCodeUiSignalCount =
        de.tokensAndThemes.length +
        de.componentLibraries.length +
        de.uiRoutes.length +
        de.visualAndInteractionTests.length;
      if (ui.applicable && snapshotCodeUiSignalCount > 0) {
        const observedUiSignalCount =
          ui.observedTokensAndThemes.length +
          ui.observedComponentLibraries.length +
          ui.observedRoutes.length +
          ui.observedAccessibilityAndTestSignals.length;
        if (observedUiSignalCount === 0) {
          issues.push(
            Object.freeze({
              code: 'UI_MISSING_OBSERVED_EVIDENCE',
              message:
                'uiDesignConstraints must cite observed tokens/themes, component libraries, routes, or visual/interaction tests when repository designEvidence is present',
              path: 'uiDesignConstraints'
            })
          );
        }
      }
      for (const contradiction of de.contradictions) {
        if (!ui.surfacedDesignContradictions.includes(contradiction)) {
          issues.push(
            Object.freeze({
              code: 'UI_UNSURFACED_CONTRADICTION',
              message: `Repository designEvidence contradiction must be surfaced in uiDesignConstraints.surfacedDesignContradictions: '${contradiction}'`,
              path: 'uiDesignConstraints.surfacedDesignContradictions'
            })
          );
        }
      }
      if (
        (de.contradictions.length > 0 || de.status === 'contradictory') &&
        ui.divergences.length === 0 &&
        revision.architectureConflicts.length === 0
      ) {
        issues.push(
          Object.freeze({
            code: 'UI_UNSURFACED_CONTRADICTION',
            message:
              'Repository designEvidence has contradictions or contradictory status, requiring at least one UiDesignDivergence or architecture conflict',
            path: 'uiDesignConstraints.divergences'
          })
        );
      }
    }
  }

  // 5. Breaking-change contracts & provenance conditional invariants
  for (const contract of revision.integrationContracts) {
    if (contract.compatibilityStatus === 'breaking-change-requires-migration') {
      if (
        !contract.migrationPlanSummary ||
        !contract.migrationPlanSummary.trim() ||
        !contract.acceptedExceptionOrDecisionRef
      ) {
        issues.push(
          Object.freeze({
            code: 'BREAKING_CONTRACT_MISSING_MIGRATION_OR_REF',
            message: `Contract '${contract.contractKey}' with breaking-change-requires-migration must specify both migrationPlanSummary and acceptedExceptionOrDecisionRef`,
            path: `integrationContracts.${contract.contractKey}`
          })
        );
      }
    }
  }

  for (const assumption of revision.assumptions) {
    if (assumption.status !== 'unverified' && !assumption.resolvedByRef) {
      issues.push(
        Object.freeze({
          code: 'MISSING_PROVENANCE_RESOLUTION_REF',
          message: `Assumption '${assumption.assumptionKey}' in status '${assumption.status}' must provide resolvedByRef`,
          path: `assumptions.${assumption.assumptionKey}`
        })
      );
    }
  }

  for (const conflict of revision.architectureConflicts) {
    if (conflict.resolutionStatus !== 'open' && !conflict.resolvedByRef) {
      issues.push(
        Object.freeze({
          code: 'MISSING_PROVENANCE_RESOLUTION_REF',
          message: `Architecture conflict '${conflict.conflictKey}' in resolutionStatus '${conflict.resolutionStatus}' must provide resolvedByRef`,
          path: `architectureConflicts.${conflict.conflictKey}`
        })
      );
    }
  }

  for (const div of ui.divergences) {
    if (div.resolutionStatus === 'resolved-by-decision' && !div.resolvedByRef) {
      issues.push(
        Object.freeze({
          code: 'MISSING_PROVENANCE_RESOLUTION_REF',
          message: `UI divergence '${div.divergenceKey}' in resolutionStatus 'resolved-by-decision' must provide resolvedByRef`,
          path: `uiDesignConstraints.divergences.${div.divergenceKey}`
        })
      );
    }
  }

  // 6. Decision separation guard
  for (const dec of revision.designDecisions) {
    if (
      (dec.decisionClass === 'business-material' ||
        dec.decisionClass === 'engineering-material-irreversible') &&
      !dec.requiresFounderDecision
    ) {
      issues.push(
        Object.freeze({
          code: 'MATERIAL_DECISION_MISSING_FOUNDER_ROUTING',
          message: `Decision '${dec.decisionKey}' of class '${dec.decisionClass}' must have requiresFounderDecision: true`,
          path: `designDecisions.${dec.decisionKey}`
        })
      );
    }
  }

  return Object.freeze({
    valid: issues.length === 0,
    issues: Object.freeze(issues)
  });
}

export type SharedSolutionDesignStalenessReason =
  | 'BASELINE_CHANGED'
  | 'BEHAVIORAL_SPEC_CHANGED'
  | 'ARCHITECTURE_POLICY_CHANGED'
  | 'ARCHITECTURE_FOUNDATION_CHANGED'
  | 'REPOSITORY_SNAPSHOT_CHANGED'
  | 'ENGINEERING_DECISIONS_CHANGED'
  | 'POLICY_CONSTRAINTS_CHANGED'
  | 'DESIGN_ARTIFACTS_CHANGED';

export interface EvaluateSharedSolutionDesignStalenessInput {
  readonly pinnedInputs: SharedSolutionDesignPinnedInputs;
  readonly liveApprovedBaselineId?: string;
  readonly liveApprovedBaselineDigest?: string;
  readonly liveBehavioralSpecRevisionId?: string;
  readonly liveBehavioralSpecContentDigest?: string;
  readonly livePolicyRevisionId?: string;
  readonly liveEffectivePolicyDigest?: string;
  readonly liveArchitectureFoundationRevisionId?: string;
  readonly liveArchitectureFoundationContentDigest?: string;
  readonly liveRepositorySnapshotId?: string;
  readonly liveRepositoryCommitSha?: string;
  readonly liveEngineeringDecisions?: readonly {
    readonly decisionId: string;
    readonly state: string;
    readonly digest: string;
  }[];
  readonly livePolicyConstraints?: readonly {
    readonly revisionId: string;
    readonly digest: string;
  }[];
  readonly liveDesignArtifacts?: {
    readonly productDesignSystemRevisionId?: string;
    readonly productDesignSystemDigest?: string;
    readonly initiativeDesignPackageRevisionId?: string;
    readonly initiativeDesignPackageDigest?: string;
  };
}

export interface SharedSolutionDesignStalenessReport {
  readonly isStale: boolean;
  readonly reasons: readonly SharedSolutionDesignStalenessReason[];
}

export function evaluateSharedSolutionDesignStaleness(
  input: EvaluateSharedSolutionDesignStalenessInput
): SharedSolutionDesignStalenessReport {
  const reasons: SharedSolutionDesignStalenessReason[] = [];
  const p = input.pinnedInputs;

  if (
    (input.liveApprovedBaselineId && input.liveApprovedBaselineId !== p.approvedBaselineId) ||
    (input.liveApprovedBaselineDigest &&
      input.liveApprovedBaselineDigest !== p.approvedBaselineDigest)
  ) {
    reasons.push('BASELINE_CHANGED');
  }

  if (
    p.behavioralSpecRevisionId &&
    ((input.liveBehavioralSpecRevisionId &&
      input.liveBehavioralSpecRevisionId !== p.behavioralSpecRevisionId) ||
      (input.liveBehavioralSpecContentDigest &&
        input.liveBehavioralSpecContentDigest !== p.behavioralSpecContentDigest))
  ) {
    reasons.push('BEHAVIORAL_SPEC_CHANGED');
  }

  if (
    (input.livePolicyRevisionId && input.livePolicyRevisionId !== p.policyRevisionId) ||
    (input.liveEffectivePolicyDigest && input.liveEffectivePolicyDigest !== p.effectivePolicyDigest)
  ) {
    reasons.push('ARCHITECTURE_POLICY_CHANGED');
  }

  if (
    (input.liveArchitectureFoundationRevisionId &&
      input.liveArchitectureFoundationRevisionId !== p.architectureFoundationRevisionId) ||
    (input.liveArchitectureFoundationContentDigest &&
      input.liveArchitectureFoundationContentDigest !== p.architectureFoundationContentDigest)
  ) {
    reasons.push('ARCHITECTURE_FOUNDATION_CHANGED');
  }

  if (p.targetContext.kind === 'repository-snapshot') {
    if (
      (input.liveRepositorySnapshotId &&
        input.liveRepositorySnapshotId !== p.targetContext.snapshotId) ||
      (input.liveRepositoryCommitSha && input.liveRepositoryCommitSha !== p.targetContext.commitSha)
    ) {
      reasons.push('REPOSITORY_SNAPSHOT_CHANGED');
    }
  } else if (input.liveRepositorySnapshotId) {
    reasons.push('REPOSITORY_SNAPSHOT_CHANGED');
  }

  if (input.liveEngineeringDecisions !== undefined) {
    const pinnedSet = p.pinnedEngineeringDecisions
      .map((d) => `${d.decisionId}:${d.state}:${d.digest}`)
      .sort()
      .join('|');
    const liveSet = input.liveEngineeringDecisions
      .map((d) => `${d.decisionId}:${d.state}:${d.digest}`)
      .sort()
      .join('|');
    if (pinnedSet !== liveSet) {
      reasons.push('ENGINEERING_DECISIONS_CHANGED');
    }
  }

  if (input.livePolicyConstraints !== undefined) {
    const pinnedSet = p.pinnedPolicyConstraints
      .map((c) => `${c.revisionId}:${c.digest}`)
      .sort()
      .join('|');
    const liveSet = input.livePolicyConstraints
      .map((c) => `${c.revisionId}:${c.digest}`)
      .sort()
      .join('|');
    if (pinnedSet !== liveSet) {
      reasons.push('POLICY_CONSTRAINTS_CHANGED');
    }
  }

  if (input.liveDesignArtifacts !== undefined) {
    const d = input.liveDesignArtifacts;
    if (
      d.productDesignSystemRevisionId !== p.pinnedDesignArtifacts.productDesignSystemRevisionId ||
      d.productDesignSystemDigest !== p.pinnedDesignArtifacts.productDesignSystemDigest ||
      d.initiativeDesignPackageRevisionId !==
        p.pinnedDesignArtifacts.initiativeDesignPackageRevisionId ||
      d.initiativeDesignPackageDigest !== p.pinnedDesignArtifacts.initiativeDesignPackageDigest
    ) {
      reasons.push('DESIGN_ARTIFACTS_CHANGED');
    }
  }

  return Object.freeze({
    isStale: reasons.length > 0,
    reasons: Object.freeze(reasons)
  });
}

export interface EvaluateSharedSolutionDesignReadinessInput {
  readonly revision: EpicSharedSolutionDesignRevision;
  readonly validationContext?: ValidateSharedSolutionDesignContext;
  readonly staleness?: SharedSolutionDesignStalenessReport;
  readonly openBlockingFindingsCount?: number;
  readonly liveAcceptedEngineeringDecisionIds?: ReadonlySet<string>;
  readonly liveApprovedPolicyExceptionIds?: ReadonlySet<string>;
  readonly liveResolvedFounderDecisionIds?: ReadonlySet<string>;
}

export interface SharedSolutionDesignReadinessReport {
  readonly isReadyForApproval: boolean;
  readonly blockers: readonly string[];
  readonly blockingDecisionCount: number;
  readonly openConflictCount: number;
  readonly incompatibleContractCount: number;
  readonly unverifiedAssumptionCount: number;
  readonly openUiDivergenceCount: number;
}

function isProvenanceRefVerified(
  ref: ProvenanceResolutionRef | undefined,
  input: EvaluateSharedSolutionDesignReadinessInput
): boolean {
  if (!ref) {
    return false;
  }
  if (ref.kind === 'engineering-decision') {
    if (!input.liveAcceptedEngineeringDecisionIds) return true;
    return input.liveAcceptedEngineeringDecisionIds.has(ref.id);
  }
  if (ref.kind === 'policy-exception') {
    if (!input.liveApprovedPolicyExceptionIds) return true;
    return input.liveApprovedPolicyExceptionIds.has(ref.id);
  }
  if (ref.kind === 'founder-decision') {
    if (!input.liveResolvedFounderDecisionIds) return true;
    return input.liveResolvedFounderDecisionIds.has(ref.id);
  }
  return false;
}

export function evaluateSharedSolutionDesignReadiness(
  input: EvaluateSharedSolutionDesignReadinessInput
): SharedSolutionDesignReadinessReport {
  const { revision } = input;
  const blockers: string[] = [];

  const validation = validateEpicSharedSolutionDesign(revision, input.validationContext);
  if (!validation.valid) {
    for (const issue of validation.issues) {
      blockers.push(`${issue.code}: ${issue.message}`);
    }
  }

  if (input.staleness?.isStale) {
    blockers.push(`Design is stale (${input.staleness.reasons.join(', ')})`);
  }

  const openConflicts = revision.architectureConflicts.filter(
    (c) =>
      c.materiality === 'material' &&
      (c.resolutionStatus === 'open' || !isProvenanceRefVerified(c.resolvedByRef, input))
  );
  if (openConflicts.length > 0) {
    blockers.push(`${openConflicts.length} unresolved material architecture conflict(s)`);
  }

  const incompatibleContracts = revision.integrationContracts.filter(
    (c) =>
      c.compatibilityStatus === 'incompatible-with-existing-contract' ||
      (c.compatibilityStatus === 'breaking-change-requires-migration' &&
        (!c.migrationPlanSummary?.trim() ||
          !isProvenanceRefVerified(c.acceptedExceptionOrDecisionRef, input)))
  );
  if (incompatibleContracts.length > 0) {
    blockers.push(
      `${incompatibleContracts.length} incompatible or unauthorized breaking-change integration contract(s)`
    );
  }

  const blockingDecisions = revision.designDecisions.filter(
    (d) => d.requiresFounderDecision && d.status !== 'resolved-by-founder'
  );
  if (blockingDecisions.length > 0) {
    blockers.push(`${blockingDecisions.length} material decision(s) awaiting founder resolution`);
  }

  const unverifiedAssumptions = revision.assumptions.filter(
    (a) =>
      a.materiality === 'material' &&
      (a.status === 'unverified' ||
        ((a.status === 'verified' || a.status === 'accepted-by-founder') &&
          !isProvenanceRefVerified(
            a.resolvedByRef
              ? {
                  kind: a.resolvedByRef.kind,
                  id: a.resolvedByRef.id,
                  digest: a.resolvedByRef.digest
                }
              : undefined,
            input
          )))
  );
  if (unverifiedAssumptions.length > 0) {
    blockers.push(`${unverifiedAssumptions.length} unverified material assumption(s)`);
  }

  const openUiDivergences = revision.uiDesignConstraints.divergences.filter(
    (d) =>
      d.materiality === 'material' &&
      (d.resolutionStatus !== 'resolved-by-decision' ||
        !isProvenanceRefVerified(d.resolvedByRef, input))
  );
  if (openUiDivergences.length > 0) {
    blockers.push(
      `${openUiDivergences.length} unresolved material UI design divergence(s) (including any deferred to #161)`
    );
  }

  if ((input.openBlockingFindingsCount ?? 0) > 0) {
    blockers.push(`${input.openBlockingFindingsCount} open blocking candidate finding(s)`);
  }

  return Object.freeze({
    isReadyForApproval: blockers.length === 0,
    blockers: Object.freeze(blockers),
    blockingDecisionCount: blockingDecisions.length,
    openConflictCount: openConflicts.length,
    incompatibleContractCount: incompatibleContracts.length,
    unverifiedAssumptionCount: unverifiedAssumptions.length,
    openUiDivergenceCount: openUiDivergences.length
  });
}
