import type {
  ActorId,
  FindingId,
  Instant,
  PolicyConstraintRevisionId,
  RequirementRevisionId,
  RequirementsBaselineId
} from '../requirements/ids.js';
import {
  createActorId,
  createRequirementsBaselineId,
  isValidInstant
} from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import type {
  ContextManifestId,
  DesignArtifactId,
  DesignArtifactRevisionId,
  InitiativeId,
  ProductId,
  RegisteredRepositoryId,
  RepositorySnapshotId
} from '../product/ids.js';
import {
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createInitiativeId,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId
} from '../product/ids.js';
import type {
  DesignVisualInspectionDisclosure,
  VisualIntentStatus
} from '../product/DesignArtifact.js';
import { DEFAULT_VISUAL_INSPECTION_DISCLOSURE } from '../product/DesignArtifact.js';
import type { ConfirmedDesignObservation } from '../discovery/ConfirmedDesignObservation.js';
import type { ClarificationProposalId, FounderDecisionId } from '../discovery/ids.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type {
  EpicBehavioralSpecId,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidateId
} from './ids.js';
import {
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId
} from './ids.js';
import type {
  PinnedDecisionRevisionRef,
  PinnedSourceRevisionRef
} from './EpicCompilationManifest.js';
import {
  EpicBehavioralSpecApprovalBlockedError,
  EpicBehavioralSpecAuthorityViolationError,
  EpicBehavioralSpecValidationError
} from './errors.js';

const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
const SHA256_64_REGEX = /^[0-9a-f]{64}$/;
const FENCED_CODE_BLOCK_REGEX =
  /```(?:ts|typescript|tsx|js|javascript|jsx|sql|python|py|go|rust|rs|java|c|cpp|csharp|cs|ruby|rb|php|bash|sh|zsh|kotlin|swift)\b/i;

export const BEHAVIORAL_SPEC_SECTION_KEYS = [
  'objective',
  'actors',
  'journeys',
  'business-rules',
  'functional-requirements',
  'scope-and-exclusions',
  'state-data-permission-error-recovery',
  'nfrs',
  'risks',
  'measurable-outcomes'
] as const;
export type BehavioralSpecSectionKey = (typeof BEHAVIORAL_SPEC_SECTION_KEYS)[number];

export const CORE_BEHAVIORAL_SPEC_SECTION_KEYS: readonly BehavioralSpecSectionKey[] = Object.freeze(
  [
    'objective',
    'actors',
    'functional-requirements',
    'scope-and-exclusions',
    'state-data-permission-error-recovery'
  ]
);

export const BEHAVIORAL_SPEC_SECTION_TITLES: Readonly<Record<BehavioralSpecSectionKey, string>> =
  Object.freeze({
    objective: 'Objective',
    actors: 'Actors & Roles',
    journeys: 'User Journeys',
    'business-rules': 'Business Rules',
    'functional-requirements': 'Functional Requirements',
    'scope-and-exclusions': 'Scope & Exclusions',
    'state-data-permission-error-recovery': 'State, Data, Permission, Error & Recovery Behavior',
    nfrs: 'Non-Functional Requirements',
    risks: 'Risks & Mitigations',
    'measurable-outcomes': 'Measurable Outcomes'
  });

export const BEHAVIORAL_SPEC_STATUSES = [
  'DRAFT',
  'PENDING_DECISIONS',
  'READY_FOR_APPROVAL',
  'APPROVED',
  'STALE',
  'SUPERSEDED'
] as const;
export type BehavioralSpecStatus = (typeof BEHAVIORAL_SPEC_STATUSES)[number];

export const BEHAVIORAL_SPEC_AUTHORITY_CLASSIFICATIONS = [
  'proposed-specification',
  'founder-approved-specification',
  'superseded-specification'
] as const;
export type BehavioralSpecAuthorityClassification =
  (typeof BEHAVIORAL_SPEC_AUTHORITY_CLASSIFICATIONS)[number];

export const BEHAVIORAL_SPEC_PLANNING_MODES = [
  'greenfield-planning-only',
  'brownfield-delta'
] as const;
export type BehavioralSpecPlanningMode = (typeof BEHAVIORAL_SPEC_PLANNING_MODES)[number];

export const BEHAVIOR_CHANGE_KINDS = [
  'existing-observed',
  'new-planned',
  'changed-delta',
  'removed-delta',
  'constraint'
] as const;
export type BehaviorChangeKind = (typeof BEHAVIOR_CHANGE_KINDS)[number];

export const CLAUSE_AUTHORITY_STATUSES = [
  'canonical-approved',
  'proposed-derived',
  'unaccepted-assumption'
] as const;
export type ClauseAuthorityStatus = (typeof CLAUSE_AUTHORITY_STATUSES)[number];

export const UI_BEHAVIORAL_GAP_KINDS = [
  'missing-loading-state',
  'missing-empty-state',
  'missing-error-state',
  'missing-permission-state',
  'missing-destructive-confirmation',
  'ungrounded-design-behavior',
  'design-behavior-conflict'
] as const;
export type UiBehavioralGapKind = (typeof UI_BEHAVIORAL_GAP_KINDS)[number];

export const ASSUMPTION_STATUSES = ['unaccepted', 'accepted-by-founder', 'rejected'] as const;
export type AssumptionStatus = (typeof ASSUMPTION_STATUSES)[number];

export const BASELINE_RESOLUTION_MODES = [
  'reused-existing',
  'pending-successor',
  'successor-frozen',
  'pending-baseline'
] as const;
export type BaselineResolutionMode = (typeof BASELINE_RESOLUTION_MODES)[number];

export interface SpecObservedRepoRef {
  readonly snapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly filePath: string;
  readonly contentHash?: string;
  readonly locator?: string;
}

export interface SpecDesignEvidenceRef {
  readonly designArtifactId: DesignArtifactId;
  readonly designRevisionId: DesignArtifactRevisionId;
  readonly revisionNumber: number;
  readonly manifestDigest: string;
  readonly screenId?: string;
  readonly regionRef?: string;
  readonly assetPath?: string;
  readonly visualIntentStatus: VisualIntentStatus;
}

export interface NormativeSpecClause {
  readonly clauseId: string;
  readonly sectionKey: BehavioralSpecSectionKey;
  readonly statement: string;
  readonly behaviorChangeKind: BehaviorChangeKind;
  readonly authorityStatus: ClauseAuthorityStatus;
  readonly observedBehaviorSummary?: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
  readonly policyConstraintRevisionIds: readonly PolicyConstraintRevisionId[];
  readonly sourceRefs: readonly EvidenceReference[];
  readonly observedRepoRefs: readonly SpecObservedRepoRef[];
  readonly designRefs: readonly SpecDesignEvidenceRef[];
  readonly actors?: readonly string[];
  readonly failureAndRecoveryPaths?: readonly string[];
  readonly isExplicitExclusion?: boolean;
}

export interface BehavioralSpecSection {
  readonly sectionKey: BehavioralSpecSectionKey;
  readonly title: string;
  readonly applicability: 'applicable' | 'not-applicable';
  readonly notApplicableRationale?: string;
  readonly summary: string;
  readonly clauses: readonly NormativeSpecClause[];
}

export interface SpecUiInteraction {
  readonly interactionId: string;
  readonly screenId: string;
  readonly regionRef?: string;
  readonly trigger: string;
  readonly expectedBehavior: string;
  readonly stateRequirements: readonly string[];
  readonly authorityStatus: 'canonical-approved' | 'proposed-design-observation';
  readonly confirmedObservationId?: string;
  readonly requirementRevisionIds: readonly RequirementRevisionId[];
}

export interface SpecUiBehavioralGap {
  readonly gapId: string;
  readonly kind: UiBehavioralGapKind;
  readonly screenId?: string;
  readonly description: string;
  readonly linkedFindingId?: FindingId;
}

export interface BehavioralSpecUiContext {
  readonly uiApplicability: 'applicable' | 'not-applicable';
  readonly notApplicableRationale?: string;
  readonly designReferences: readonly SpecDesignEvidenceRef[];
  readonly knownInteractions: readonly SpecUiInteraction[];
  readonly unresolvedBehavioralGaps: readonly SpecUiBehavioralGap[];
  readonly visualInspectionDisclosure?: DesignVisualInspectionDisclosure;
}

export interface BehavioralSpecAssumption {
  readonly assumptionId: string;
  readonly statement: string;
  readonly status: AssumptionStatus;
  readonly founderDecisionId?: FounderDecisionId;
  readonly acceptedBy?: ActorId;
  readonly acceptedAt?: Instant;
  readonly rationale?: string;
}

export interface BehavioralSpecBaselineResolution {
  readonly mode: BaselineResolutionMode;
  readonly pinnedBaselineId?: RequirementsBaselineId;
  readonly pinnedBaselineDigest?: string;
  readonly predecessorBaselineId?: RequirementsBaselineId;
  readonly rationale: string;
}

export interface BehavioralSpecGreenfieldTargetContext {
  readonly mode: 'greenfield-planning-only';
  readonly prospectiveRepositorySlug: string;
  readonly repositoryId?: RegisteredRepositoryId;
  readonly hasObservedImplementation: boolean;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly commitSha?: string;
  readonly repositorySnapshotManifestDigest?: string;
  readonly seedAttestedBy?: ActorId;
  readonly seedAttestedAt?: Instant;
  readonly statedLimitations: readonly string[];
}

export interface BehavioralSpecBrownfieldTargetContext {
  readonly mode: 'brownfield-delta';
  readonly repositoryId: RegisteredRepositoryId;
  readonly repositorySlug: string;
  readonly repositorySnapshotId: RepositorySnapshotId;
  readonly commitSha: string;
  readonly repositorySnapshotManifestDigest: string;
  readonly hasObservedImplementation: true;
  readonly observedCapabilityRefs: readonly string[];
}

export type BehavioralSpecTargetContext =
  BehavioralSpecGreenfieldTargetContext | BehavioralSpecBrownfieldTargetContext;

export interface BehavioralSpecPinnedInputs {
  readonly baselineId?: RequirementsBaselineId;
  readonly baselineDigest?: string;
  readonly pinnedRequirementRevisionIds: readonly RequirementRevisionId[];
  readonly pinnedPolicyConstraintRevisionIds: readonly PolicyConstraintRevisionId[];
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly pinnedDecisionRevisions: readonly PinnedDecisionRevisionRef[];
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestDigest?: string;
  readonly repositorySnapshotId?: RepositorySnapshotId;
  readonly commitSha?: string;
  readonly repositorySnapshotManifestDigest?: string;
  readonly designRevisionIds: readonly DesignArtifactRevisionId[];
  readonly confirmedDesignObservations: readonly ConfirmedDesignObservation[];
}

export interface BehavioralSpecApprovalRecord {
  readonly approvedBy: ActorId;
  readonly approvedByName: string;
  readonly actorType: 'human';
  readonly approvedAt: Instant;
  readonly rationale: string;
  readonly exactSpecRevisionId: EpicBehavioralSpecRevisionId;
  readonly exactSpecContentDigest: string;
  readonly exactBaselineId: RequirementsBaselineId;
  readonly exactBaselineDigest: string;
}

export interface EpicBehavioralSpecRevision {
  readonly id: EpicBehavioralSpecRevisionId;
  readonly specId: EpicBehavioralSpecId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicBehavioralSpecRevisionId;
  readonly status: BehavioralSpecStatus;
  readonly authorityClassification: BehavioralSpecAuthorityClassification;
  readonly planningMode: BehavioralSpecPlanningMode;
  readonly targetContext: BehavioralSpecTargetContext;
  readonly sections: readonly BehavioralSpecSection[];
  readonly uiContext: BehavioralSpecUiContext;
  readonly assumptions: readonly BehavioralSpecAssumption[];
  readonly linkedFindingIds: readonly FindingId[];
  readonly linkedProposalIds: readonly ClarificationProposalId[];
  readonly baselineResolution: BehavioralSpecBaselineResolution;
  readonly pinnedInputs: BehavioralSpecPinnedInputs;
  readonly specInputDigest: string;
  readonly specContentDigest: string;
  readonly approvalRecord?: BehavioralSpecApprovalRecord;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
}

export function assertNoImplementationCodeInPlanningText(text: string, fieldName: string): void {
  if (FENCED_CODE_BLOCK_REGEX.test(text)) {
    throw new EpicBehavioralSpecValidationError(
      `${fieldName} must not contain fenced implementation code blocks`
    );
  }
}

function assertSha1(value: string, fieldName: string): string {
  const trimmed = value.trim();
  if (!SHA1_40_REGEX.test(trimmed)) {
    throw new EpicBehavioralSpecValidationError(
      `${fieldName} must be a 40-char lowercase hex commit SHA`
    );
  }
  return trimmed;
}

function assertSha256(value: string, fieldName: string): string {
  const trimmed = value.trim();
  if (!SHA256_64_REGEX.test(trimmed)) {
    throw new EpicBehavioralSpecValidationError(
      `${fieldName} must be a 64-char lowercase SHA-256 hex digest`
    );
  }
  return trimmed;
}

export function computeBehavioralSpecInputDigest(input: {
  readonly planningMode: BehavioralSpecPlanningMode;
  readonly uiApplicability: 'applicable' | 'not-applicable';
  readonly pinnedInputs: BehavioralSpecPinnedInputs;
}): string {
  const { pinnedInputs } = input;
  return sha256Hex(
    JSON.stringify({
      planningMode: input.planningMode,
      uiApplicability: input.uiApplicability,
      baselineId: pinnedInputs.baselineId ?? null,
      baselineDigest: pinnedInputs.baselineDigest ?? null,
      pinnedRequirementRevisionIds: [...pinnedInputs.pinnedRequirementRevisionIds].sort(),
      pinnedPolicyConstraintRevisionIds: [...pinnedInputs.pinnedPolicyConstraintRevisionIds].sort(),
      pinnedSourceRevisions: [...pinnedInputs.pinnedSourceRevisions]
        .map((s) => `${s.sourceId}:${s.revisionId}:${s.contentHash}`)
        .sort(),
      pinnedDecisionRevisions: [...pinnedInputs.pinnedDecisionRevisions]
        .map((d) => `${d.kind}:${d.id}:${d.revision ?? 0}:${d.digest}`)
        .sort(),
      contextManifestId: pinnedInputs.contextManifestId ?? null,
      contextManifestDigest: pinnedInputs.contextManifestDigest ?? null,
      repositorySnapshotId: pinnedInputs.repositorySnapshotId ?? null,
      commitSha: pinnedInputs.commitSha ?? null,
      repositorySnapshotManifestDigest: pinnedInputs.repositorySnapshotManifestDigest ?? null,
      designRevisionIds: [...pinnedInputs.designRevisionIds].sort(),
      confirmedDesignObservations: [...pinnedInputs.confirmedDesignObservations]
        .map(
          (o) =>
            `${o.observationId}:${o.designRevisionId}:${o.screenId}:${o.regionRef ?? ''}:${o.observedElement}:${o.behavioralNote ?? ''}`
        )
        .sort()
    })
  );
}

export function computeBehavioralSpecContentDigest(input: {
  readonly specId: EpicBehavioralSpecId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly revisionNumber: number;
  readonly planningMode: BehavioralSpecPlanningMode;
  readonly targetContext: BehavioralSpecTargetContext;
  readonly sections: readonly BehavioralSpecSection[];
  readonly uiContext: BehavioralSpecUiContext;
  readonly assumptions: readonly BehavioralSpecAssumption[];
  readonly baselineResolution: BehavioralSpecBaselineResolution;
  readonly specInputDigest: string;
}): string {
  // Exclude baselineResolution so specContentDigest remains invariant when
  // pending-successor transitions to successor-frozen upon human approval.
  // Use canonicalJsonStringify so Postgres jsonb key reordering cannot alter the digest.
  return sha256Hex(
    canonicalJsonStringify({
      specId: input.specId,
      productId: input.productId,
      initiativeId: input.initiativeId,
      candidateId: input.candidateId,
      revisionNumber: input.revisionNumber,
      planningMode: input.planningMode,
      targetContext: input.targetContext,
      sections: input.sections,
      uiContext: input.uiContext,
      assumptions: input.assumptions,
      specInputDigest: input.specInputDigest
    })
  );
}

function validateTargetContext(
  planningMode: BehavioralSpecPlanningMode,
  raw: BehavioralSpecTargetContext
): BehavioralSpecTargetContext {
  if (raw.mode !== planningMode) {
    throw new EpicBehavioralSpecValidationError(
      `targetContext.mode '${raw.mode}' must match planningMode '${planningMode}'`
    );
  }

  if (raw.mode === 'greenfield-planning-only') {
    const slug = raw.prospectiveRepositorySlug.trim();
    if (!slug) {
      throw new EpicBehavioralSpecValidationError(
        'Greenfield targetContext.prospectiveRepositorySlug must be non-empty'
      );
    }
    const statedLimitations = raw.statedLimitations.map((l) => l.trim()).filter(Boolean);
    if (statedLimitations.length === 0) {
      throw new EpicBehavioralSpecValidationError(
        'Greenfield targetContext.statedLimitations must contain at least one explicit limitation'
      );
    }
    const repositoryId =
      raw.repositoryId !== undefined ? createRegisteredRepositoryId(raw.repositoryId) : undefined;

    if (!raw.hasObservedImplementation) {
      if (
        raw.repositorySnapshotId !== undefined ||
        raw.commitSha !== undefined ||
        raw.repositorySnapshotManifestDigest !== undefined ||
        raw.seedAttestedBy !== undefined ||
        raw.seedAttestedAt !== undefined
      ) {
        throw new EpicBehavioralSpecValidationError(
          'Unseeded greenfield targetContext (hasObservedImplementation=false) must not contain repository snapshot or seed attestation fields'
        );
      }
      return Object.freeze({
        mode: 'greenfield-planning-only',
        prospectiveRepositorySlug: slug,
        ...(repositoryId ? { repositoryId } : {}),
        hasObservedImplementation: false,
        statedLimitations: Object.freeze(statedLimitations)
      });
    }

    if (
      !raw.repositorySnapshotId ||
      !raw.commitSha ||
      !raw.repositorySnapshotManifestDigest ||
      !raw.seedAttestedBy ||
      !raw.seedAttestedAt
    ) {
      throw new EpicBehavioralSpecValidationError(
        'Seeded greenfield targetContext (hasObservedImplementation=true) requires repositorySnapshotId, commitSha, repositorySnapshotManifestDigest, seedAttestedBy, and seedAttestedAt'
      );
    }
    if (!isValidInstant(raw.seedAttestedAt)) {
      throw new EpicBehavioralSpecValidationError('seedAttestedAt must be a valid Instant');
    }
    return Object.freeze({
      mode: 'greenfield-planning-only',
      prospectiveRepositorySlug: slug,
      ...(repositoryId ? { repositoryId } : {}),
      hasObservedImplementation: true,
      repositorySnapshotId: createRepositorySnapshotId(raw.repositorySnapshotId),
      commitSha: assertSha1(raw.commitSha, 'targetContext.commitSha'),
      repositorySnapshotManifestDigest: assertSha256(
        raw.repositorySnapshotManifestDigest,
        'targetContext.repositorySnapshotManifestDigest'
      ),
      seedAttestedBy: createActorId(raw.seedAttestedBy),
      seedAttestedAt: raw.seedAttestedAt,
      statedLimitations: Object.freeze(statedLimitations)
    });
  }

  const repositorySlug = raw.repositorySlug.trim();
  if (!repositorySlug) {
    throw new EpicBehavioralSpecValidationError('Brownfield targetContext.repositorySlug is empty');
  }
  return Object.freeze({
    mode: 'brownfield-delta',
    repositoryId: createRegisteredRepositoryId(raw.repositoryId),
    repositorySlug,
    repositorySnapshotId: createRepositorySnapshotId(raw.repositorySnapshotId),
    commitSha: assertSha1(raw.commitSha, 'targetContext.commitSha'),
    repositorySnapshotManifestDigest: assertSha256(
      raw.repositorySnapshotManifestDigest,
      'targetContext.repositorySnapshotManifestDigest'
    ),
    hasObservedImplementation: true,
    observedCapabilityRefs: Object.freeze(
      raw.observedCapabilityRefs.map((r) => r.trim()).filter(Boolean)
    )
  });
}

function validateSections(
  rawSections: readonly BehavioralSpecSection[],
  targetContext: BehavioralSpecTargetContext
): readonly BehavioralSpecSection[] {
  const byKey = new Map<BehavioralSpecSectionKey, BehavioralSpecSection>();
  for (const section of rawSections) {
    if (!BEHAVIORAL_SPEC_SECTION_KEYS.includes(section.sectionKey)) {
      throw new EpicBehavioralSpecValidationError(
        `Unknown behavioral spec sectionKey '${String(section.sectionKey)}'`
      );
    }
    if (byKey.has(section.sectionKey)) {
      throw new EpicBehavioralSpecValidationError(
        `Duplicate behavioral spec section '${section.sectionKey}'`
      );
    }

    assertNoImplementationCodeInPlanningText(
      section.summary,
      `sections[${section.sectionKey}].summary`
    );

    if (section.applicability === 'not-applicable') {
      const rationale = section.notApplicableRationale?.trim() ?? '';
      if (!rationale) {
        throw new EpicBehavioralSpecValidationError(
          `Section '${section.sectionKey}' marked not-applicable must include notApplicableRationale`
        );
      }
      if (section.clauses.length > 0) {
        throw new EpicBehavioralSpecValidationError(
          `Section '${section.sectionKey}' marked not-applicable must have empty clauses`
        );
      }
      byKey.set(
        section.sectionKey,
        Object.freeze({
          sectionKey: section.sectionKey,
          title: section.title.trim() || BEHAVIORAL_SPEC_SECTION_TITLES[section.sectionKey],
          applicability: 'not-applicable',
          notApplicableRationale: rationale,
          summary: section.summary.trim(),
          clauses: Object.freeze([])
        })
      );
      continue;
    }

    const validatedClauses = section.clauses.map((clause) => {
      if (clause.sectionKey !== section.sectionKey) {
        throw new EpicBehavioralSpecValidationError(
          `Clause '${clause.clauseId}' sectionKey '${clause.sectionKey}' does not match parent section '${section.sectionKey}'`
        );
      }
      const statement = clause.statement.trim();
      if (!statement) {
        throw new EpicBehavioralSpecValidationError(
          `Clause '${clause.clauseId}' statement must be non-empty`
        );
      }
      assertNoImplementationCodeInPlanningText(statement, `clause[${clause.clauseId}].statement`);
      if (clause.observedBehaviorSummary) {
        assertNoImplementationCodeInPlanningText(
          clause.observedBehaviorSummary,
          `clause[${clause.clauseId}].observedBehaviorSummary`
        );
      }

      if (targetContext.mode === 'greenfield-planning-only') {
        if (!targetContext.hasObservedImplementation) {
          if (clause.behaviorChangeKind === 'existing-observed') {
            throw new EpicBehavioralSpecValidationError(
              `Unseeded greenfield clause '${clause.clauseId}' cannot have behaviorChangeKind 'existing-observed'`
            );
          }
          if (clause.observedRepoRefs.length > 0) {
            throw new EpicBehavioralSpecValidationError(
              `Unseeded greenfield clause '${clause.clauseId}' must not contain observedRepoRefs`
            );
          }
        } else {
          for (const repoRef of clause.observedRepoRefs) {
            if (
              repoRef.snapshotId !== targetContext.repositorySnapshotId ||
              repoRef.commitSha !== targetContext.commitSha
            ) {
              throw new EpicBehavioralSpecValidationError(
                `Seeded greenfield clause '${clause.clauseId}' observedRepoRef must match pinned seed snapshot '${targetContext.repositorySnapshotId}' and commit '${targetContext.commitSha}'`
              );
            }
          }
        }
      } else {
        for (const repoRef of clause.observedRepoRefs) {
          if (
            repoRef.snapshotId !== targetContext.repositorySnapshotId ||
            repoRef.commitSha !== targetContext.commitSha
          ) {
            throw new EpicBehavioralSpecValidationError(
              `Brownfield clause '${clause.clauseId}' observedRepoRef must match pinned snapshot '${targetContext.repositorySnapshotId}' and commit '${targetContext.commitSha}'`
            );
          }
        }
        if (
          (clause.behaviorChangeKind === 'changed-delta' ||
            clause.behaviorChangeKind === 'removed-delta') &&
          (!clause.observedBehaviorSummary?.trim() || clause.observedRepoRefs.length === 0)
        ) {
          throw new EpicBehavioralSpecValidationError(
            `Brownfield delta clause '${clause.clauseId}' (${clause.behaviorChangeKind}) must include observedBehaviorSummary and observedRepoRefs`
          );
        }
      }

      return Object.freeze({
        ...clause,
        clauseId: clause.clauseId.trim(),
        statement,
        ...(clause.observedBehaviorSummary
          ? { observedBehaviorSummary: clause.observedBehaviorSummary.trim() }
          : {}),
        requirementRevisionIds: Object.freeze([...clause.requirementRevisionIds]),
        policyConstraintRevisionIds: Object.freeze([...clause.policyConstraintRevisionIds]),
        sourceRefs: Object.freeze([...clause.sourceRefs]),
        observedRepoRefs: Object.freeze(
          clause.observedRepoRefs.map((r) => Object.freeze({ ...r }))
        ),
        designRefs: Object.freeze(
          clause.designRefs.map((d) =>
            Object.freeze({
              ...d,
              designArtifactId: createDesignArtifactId(d.designArtifactId),
              designRevisionId: createDesignArtifactRevisionId(d.designRevisionId)
            })
          )
        ),
        ...(clause.actors ? { actors: Object.freeze([...clause.actors]) } : {}),
        ...(clause.failureAndRecoveryPaths
          ? { failureAndRecoveryPaths: Object.freeze([...clause.failureAndRecoveryPaths]) }
          : {})
      });
    });

    byKey.set(
      section.sectionKey,
      Object.freeze({
        sectionKey: section.sectionKey,
        title: section.title.trim() || BEHAVIORAL_SPEC_SECTION_TITLES[section.sectionKey],
        applicability: 'applicable',
        summary: section.summary.trim(),
        clauses: Object.freeze(validatedClauses)
      })
    );
  }

  const ordered: BehavioralSpecSection[] = [];
  for (const key of BEHAVIORAL_SPEC_SECTION_KEYS) {
    const found = byKey.get(key);
    if (!found) {
      throw new EpicBehavioralSpecValidationError(
        `Missing required behavioral spec section '${key}'`
      );
    }
    ordered.push(found);
  }
  return Object.freeze(ordered);
}

function validateUiContext(raw: BehavioralSpecUiContext): BehavioralSpecUiContext {
  if (raw.uiApplicability === 'not-applicable') {
    const rationale = raw.notApplicableRationale?.trim() ?? '';
    if (!rationale) {
      throw new EpicBehavioralSpecValidationError(
        'Non-UI behavioral spec (uiApplicability=not-applicable) must provide notApplicableRationale'
      );
    }
    return Object.freeze({
      uiApplicability: 'not-applicable',
      notApplicableRationale: rationale,
      designReferences: Object.freeze(raw.designReferences.map((d) => Object.freeze({ ...d }))),
      knownInteractions: Object.freeze(
        raw.knownInteractions.map((i) =>
          Object.freeze({
            ...i,
            stateRequirements: Object.freeze([...i.stateRequirements]),
            requirementRevisionIds: Object.freeze([...i.requirementRevisionIds])
          })
        )
      ),
      unresolvedBehavioralGaps: Object.freeze(
        raw.unresolvedBehavioralGaps.map((g) => Object.freeze({ ...g }))
      ),
      ...(raw.designReferences.length > 0
        ? {
            visualInspectionDisclosure:
              raw.visualInspectionDisclosure ?? DEFAULT_VISUAL_INSPECTION_DISCLOSURE
          }
        : {})
    });
  }

  for (const interaction of raw.knownInteractions) {
    if (
      interaction.authorityStatus === 'canonical-approved' &&
      interaction.requirementRevisionIds.length === 0
    ) {
      throw new EpicBehavioralSpecAuthorityViolationError(
        `UI interaction '${interaction.interactionId}' cannot be 'canonical-approved' without requirementRevisionIds; design observations must remain 'proposed-design-observation'`
      );
    }
  }

  return Object.freeze({
    uiApplicability: 'applicable',
    designReferences: Object.freeze(raw.designReferences.map((d) => Object.freeze({ ...d }))),
    knownInteractions: Object.freeze(
      raw.knownInteractions.map((i) =>
        Object.freeze({
          ...i,
          stateRequirements: Object.freeze([...i.stateRequirements]),
          requirementRevisionIds: Object.freeze([...i.requirementRevisionIds])
        })
      )
    ),
    unresolvedBehavioralGaps: Object.freeze(
      raw.unresolvedBehavioralGaps.map((g) => Object.freeze({ ...g }))
    ),
    visualInspectionDisclosure:
      raw.visualInspectionDisclosure ?? DEFAULT_VISUAL_INSPECTION_DISCLOSURE
  });
}

function validateAssumptions(
  raw: readonly BehavioralSpecAssumption[]
): readonly BehavioralSpecAssumption[] {
  return Object.freeze(
    raw.map((a) => {
      const statement = a.statement.trim();
      if (!statement) {
        throw new EpicBehavioralSpecValidationError(
          `Assumption '${a.assumptionId}' statement must be non-empty`
        );
      }
      if (a.status === 'accepted-by-founder' || a.status === 'rejected') {
        if (
          !a.founderDecisionId ||
          !a.acceptedBy ||
          !a.acceptedAt ||
          !isValidInstant(a.acceptedAt) ||
          !a.rationale?.trim()
        ) {
          throw new EpicBehavioralSpecValidationError(
            `Assumption '${a.assumptionId}' with status '${a.status}' requires founderDecisionId, acceptedBy, valid acceptedAt, and rationale`
          );
        }
      }
      return Object.freeze({
        ...a,
        assumptionId: a.assumptionId.trim(),
        statement,
        ...(a.rationale ? { rationale: a.rationale.trim() } : {})
      });
    })
  );
}

export interface CreateEpicBehavioralSpecRevisionInput {
  readonly id: EpicBehavioralSpecRevisionId | string;
  readonly specId: EpicBehavioralSpecId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateId: EpicCompilationCandidateId | string;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: EpicBehavioralSpecRevisionId | string;
  readonly status: BehavioralSpecStatus;
  readonly authorityClassification: BehavioralSpecAuthorityClassification;
  readonly planningMode: BehavioralSpecPlanningMode;
  readonly targetContext: BehavioralSpecTargetContext;
  readonly sections: readonly BehavioralSpecSection[];
  readonly uiContext: BehavioralSpecUiContext;
  readonly assumptions: readonly BehavioralSpecAssumption[];
  readonly linkedFindingIds: readonly FindingId[];
  readonly linkedProposalIds: readonly ClarificationProposalId[];
  readonly baselineResolution: BehavioralSpecBaselineResolution;
  readonly pinnedInputs: BehavioralSpecPinnedInputs;
  readonly approvalRecord?: Omit<BehavioralSpecApprovalRecord, 'actorType'> & {
    readonly actorType: ActorType;
  };
  readonly createdBy: ActorId | string;
  readonly createdAt: Instant;
  readonly updatedAt?: Instant;
}

export function createEpicBehavioralSpecRevision(
  input: CreateEpicBehavioralSpecRevisionInput
): EpicBehavioralSpecRevision {
  if (!Number.isInteger(input.revisionNumber) || input.revisionNumber < 1) {
    throw new EpicBehavioralSpecValidationError('revisionNumber must be a positive integer');
  }
  if (!isValidInstant(input.createdAt)) {
    throw new EpicBehavioralSpecValidationError('createdAt must be a valid Instant');
  }
  const updatedAt = input.updatedAt ?? input.createdAt;
  if (!isValidInstant(updatedAt)) {
    throw new EpicBehavioralSpecValidationError('updatedAt must be a valid Instant');
  }

  const id = createEpicBehavioralSpecRevisionId(input.id);
  const specId = createEpicBehavioralSpecId(input.specId);
  const productId = createProductId(input.productId);
  const initiativeId = createInitiativeId(input.initiativeId);
  const candidateId = createEpicCompilationCandidateId(input.candidateId);
  const createdBy = createActorId(input.createdBy);
  const supersedesRevisionId = input.supersedesRevisionId
    ? createEpicBehavioralSpecRevisionId(input.supersedesRevisionId)
    : undefined;

  const targetContext = validateTargetContext(input.planningMode, input.targetContext);
  const sections = validateSections(input.sections, targetContext);
  const uiContext = validateUiContext(input.uiContext);
  const assumptions = validateAssumptions(input.assumptions);

  if (
    input.authorityClassification === 'founder-approved-specification' &&
    input.status !== 'APPROVED'
  ) {
    throw new EpicBehavioralSpecAuthorityViolationError(
      'founder-approved-specification authorityClassification is only valid when status is APPROVED'
    );
  }
  if (input.status === 'APPROVED') {
    if (input.authorityClassification !== 'founder-approved-specification') {
      throw new EpicBehavioralSpecAuthorityViolationError(
        'APPROVED specification must have founder-approved-specification authorityClassification'
      );
    }
    if (!input.approvalRecord) {
      throw new EpicBehavioralSpecAuthorityViolationError(
        'APPROVED specification requires an approvalRecord'
      );
    }
    if (input.approvalRecord.actorType !== 'human') {
      throw new EpicBehavioralSpecAuthorityViolationError(
        'Only an authenticated human actor can approve an epic behavioral specification'
      );
    }
    if (
      !input.approvalRecord.rationale.trim() ||
      !isValidInstant(input.approvalRecord.approvedAt) ||
      input.approvalRecord.exactSpecRevisionId !== id
    ) {
      throw new EpicBehavioralSpecAuthorityViolationError(
        'approvalRecord must include valid approvedAt, rationale, and exactSpecRevisionId matching the revision'
      );
    }
  } else if (input.approvalRecord !== undefined) {
    throw new EpicBehavioralSpecAuthorityViolationError(
      'Non-APPROVED specification must not carry an approvalRecord'
    );
  }

  const pinnedInputs: BehavioralSpecPinnedInputs = Object.freeze({
    ...(input.pinnedInputs.baselineId
      ? { baselineId: createRequirementsBaselineId(input.pinnedInputs.baselineId) }
      : {}),
    ...(input.pinnedInputs.baselineDigest
      ? { baselineDigest: input.pinnedInputs.baselineDigest }
      : {}),
    pinnedRequirementRevisionIds: Object.freeze([
      ...input.pinnedInputs.pinnedRequirementRevisionIds
    ]),
    pinnedPolicyConstraintRevisionIds: Object.freeze([
      ...input.pinnedInputs.pinnedPolicyConstraintRevisionIds
    ]),
    pinnedSourceRevisions: Object.freeze(
      input.pinnedInputs.pinnedSourceRevisions.map((s) => Object.freeze({ ...s }))
    ),
    pinnedDecisionRevisions: Object.freeze(
      input.pinnedInputs.pinnedDecisionRevisions.map((d) => Object.freeze({ ...d }))
    ),
    ...(input.pinnedInputs.contextManifestId
      ? { contextManifestId: input.pinnedInputs.contextManifestId }
      : {}),
    ...(input.pinnedInputs.contextManifestDigest
      ? { contextManifestDigest: input.pinnedInputs.contextManifestDigest }
      : {}),
    ...(input.pinnedInputs.repositorySnapshotId
      ? { repositorySnapshotId: input.pinnedInputs.repositorySnapshotId }
      : {}),
    ...(input.pinnedInputs.commitSha ? { commitSha: input.pinnedInputs.commitSha } : {}),
    ...(input.pinnedInputs.repositorySnapshotManifestDigest
      ? {
          repositorySnapshotManifestDigest: input.pinnedInputs.repositorySnapshotManifestDigest
        }
      : {}),
    designRevisionIds: Object.freeze([...input.pinnedInputs.designRevisionIds]),
    confirmedDesignObservations: Object.freeze(
      input.pinnedInputs.confirmedDesignObservations.map((o) => Object.freeze({ ...o }))
    )
  });

  const baselineResolution: BehavioralSpecBaselineResolution = Object.freeze({
    ...input.baselineResolution,
    rationale: input.baselineResolution.rationale.trim()
  });

  const specInputDigest = computeBehavioralSpecInputDigest({
    planningMode: input.planningMode,
    uiApplicability: uiContext.uiApplicability,
    pinnedInputs
  });

  const specContentDigest = computeBehavioralSpecContentDigest({
    specId,
    productId,
    initiativeId,
    candidateId,
    revisionNumber: input.revisionNumber,
    planningMode: input.planningMode,
    targetContext,
    sections,
    uiContext,
    assumptions,
    baselineResolution,
    specInputDigest
  });

  const approvalRecord = input.approvalRecord
    ? Object.freeze({
        approvedBy: createActorId(input.approvalRecord.approvedBy),
        approvedByName: input.approvalRecord.approvedByName.trim(),
        actorType: 'human' as const,
        approvedAt: input.approvalRecord.approvedAt,
        rationale: input.approvalRecord.rationale.trim(),
        exactSpecRevisionId: id,
        exactSpecContentDigest: specContentDigest,
        exactBaselineId: createRequirementsBaselineId(input.approvalRecord.exactBaselineId),
        exactBaselineDigest: input.approvalRecord.exactBaselineDigest
      })
    : undefined;

  return Object.freeze({
    id,
    specId,
    productId,
    initiativeId,
    candidateId,
    revisionNumber: input.revisionNumber,
    ...(supersedesRevisionId ? { supersedesRevisionId } : {}),
    status: input.status,
    authorityClassification: input.authorityClassification,
    planningMode: input.planningMode,
    targetContext,
    sections,
    uiContext,
    assumptions,
    linkedFindingIds: Object.freeze([...input.linkedFindingIds]),
    linkedProposalIds: Object.freeze([...input.linkedProposalIds]),
    baselineResolution,
    pinnedInputs,
    specInputDigest,
    specContentDigest,
    ...(approvalRecord ? { approvalRecord } : {}),
    createdBy,
    createdAt: input.createdAt,
    updatedAt
  });
}

export interface ApproveEpicBehavioralSpecRevisionInput {
  readonly revision: EpicBehavioralSpecRevision;
  readonly actor: {
    readonly id: ActorId | string;
    readonly name: string;
    readonly actorType: ActorType;
  };
  readonly rationale: string;
  readonly baselineResolution: BehavioralSpecBaselineResolution;
  readonly exactBaselineId: RequirementsBaselineId | string;
  readonly exactBaselineDigest: string;
  readonly approvedAt: Instant;
}

/**
 * Transitions an existing behavioral specification revision to APPROVED without
 * recomputing or mutating specInputDigest / specContentDigest (preserving digest
 * invariance across Postgres jsonb round-trips and legacy revisions).
 */
export function approveEpicBehavioralSpecRevision(
  input: ApproveEpicBehavioralSpecRevisionInput
): EpicBehavioralSpecRevision {
  const { revision } = input;
  if (revision.status === 'APPROVED' || revision.status === 'SUPERSEDED') {
    throw new EpicBehavioralSpecApprovalBlockedError(revision.id, [
      `Specification revision in status '${revision.status}' cannot be approved`
    ]);
  }
  if (input.actor.actorType !== 'human') {
    throw new EpicBehavioralSpecAuthorityViolationError(
      'Only an authenticated human actor can approve an epic behavioral specification'
    );
  }
  const rationale = input.rationale.trim();
  if (!rationale) {
    throw new EpicBehavioralSpecAuthorityViolationError(
      'approvalRecord must include a non-empty rationale'
    );
  }
  if (!isValidInstant(input.approvedAt)) {
    throw new EpicBehavioralSpecAuthorityViolationError(
      'approvalRecord must include a valid approvedAt instant'
    );
  }

  const nextBaselineResolution: BehavioralSpecBaselineResolution = Object.freeze({
    ...input.baselineResolution,
    rationale: input.baselineResolution.rationale.trim()
  });

  const approvalRecord: BehavioralSpecApprovalRecord = Object.freeze({
    approvedBy: createActorId(input.actor.id),
    approvedByName: input.actor.name.trim(),
    actorType: 'human' as const,
    approvedAt: input.approvedAt,
    rationale,
    exactSpecRevisionId: revision.id,
    exactSpecContentDigest: revision.specContentDigest,
    exactBaselineId: createRequirementsBaselineId(input.exactBaselineId),
    exactBaselineDigest: assertSha256(
      input.exactBaselineDigest,
      'approvalRecord.exactBaselineDigest'
    )
  });

  return Object.freeze({
    ...revision,
    status: 'APPROVED' as const,
    authorityClassification: 'founder-approved-specification' as const,
    baselineResolution: nextBaselineResolution,
    approvalRecord,
    updatedAt: input.approvedAt
  });
}
