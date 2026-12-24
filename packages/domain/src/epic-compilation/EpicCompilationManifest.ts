import type {
  Instant,
  RequirementsBaselineId,
  SourceId,
  SourceRevisionId
} from '../requirements/ids.js';
import type { JobAttemptId, JobResultReference } from '../jobs/index.js';
import type {
  ContextManifestId,
  DesignArtifactRevisionId,
  InitiativeId,
  ProductId
} from '../product/ids.js';
import { createInitiativeId, createProductId } from '../product/ids.js';
import type { VisualIntentStatus } from '../product/DesignArtifact.js';
import type {
  InitiativeSelectionId,
  RoadmapEpicId,
  RoadmapId,
  RoadmapRevisionId
} from '../roadmap/ids.js';
import type { InitiativeSelectionOriginKind } from '../roadmap/InitiativeSelection.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type { EpicCompilationTarget } from './EpicCompilationTarget.js';
import { createEpicCompilationTarget } from './EpicCompilationTarget.js';
import { EpicCompilationInvalidStateError } from './errors.js';
import type { EpicDesignBriefRevisionId } from './ids.js';
import type {
  ArchitecturePolicyExceptionId,
  ArchitecturePolicyId,
  ArchitecturePolicyProfileKind,
  ArchitecturePolicyRevisionId
} from '../architecture-policy/index.js';

const SHA256_64_REGEX = /^[0-9a-f]{64}$/;

export const EPIC_DESIGN_BRANCH_MODES = [
  'no-design',
  'design-first',
  'design-brief-return'
] as const;
export type EpicDesignBranchMode = (typeof EPIC_DESIGN_BRANCH_MODES)[number];

export interface EpicDesignBranchConfig {
  readonly mode: EpicDesignBranchMode;
  readonly required: boolean;
  readonly applicabilityRationale?: string;
  readonly productDesignSystemRevisionId?: DesignArtifactRevisionId;
  readonly productDesignSystemDigest?: string;
  readonly initiativeDesignPackageRevisionId?: DesignArtifactRevisionId;
  readonly initiativeDesignPackageDigest?: string;
  readonly visualIntentStatus?: VisualIntentStatus;
  readonly designBriefRef?: string;
  readonly designBriefRevisionId?: EpicDesignBriefRevisionId;
  readonly designBriefDigest?: string;
  readonly confirmedDesignObservationsDigest?: string;
  readonly waitingSince?: Instant;
}

export interface PinnedSourceRevisionRef {
  readonly sourceId: SourceId;
  readonly revisionId: SourceRevisionId;
  readonly contentHash: string;
}

export interface PinnedDecisionRevisionRef {
  readonly kind: 'founder-decision' | 'engineering-decision' | 'policy-constraint';
  readonly id: string;
  readonly revision?: number;
  readonly digest: string;
}

export interface ArchitecturePolicyExceptionRef {
  readonly exceptionId: ArchitecturePolicyExceptionId | string;
  readonly exceptionDigest: string;
}

export interface ArchitecturePolicyRef {
  readonly policyId?: ArchitecturePolicyId | string;
  readonly policyRevisionId: ArchitecturePolicyRevisionId | string;
  readonly revisionNumber?: number;
  readonly policyDigest: string;
  readonly effectivePolicyDigest?: string;
  readonly profileKind?: ArchitecturePolicyProfileKind;
  readonly approvedExceptionRefs?: readonly ArchitecturePolicyExceptionRef[];
}

export const EPIC_COMPILATION_STAGE_KEYS = [
  'validate-scope-and-inputs',
  'compile-epic-scope-spec',
  'resolve-architecture-and-foundation',
  'resolve-design-branch',
  'compile-shared-design-and-artifacts',
  'decompose-and-verify-story-set',
  'assemble-handoff-candidate'
] as const;
export type EpicCompilationStageKey = (typeof EPIC_COMPILATION_STAGE_KEYS)[number];

export const EPIC_COMPILATION_STAGE_STATUSES = [
  'pending',
  'running',
  'completed',
  'skipped',
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence',
  'invalidated',
  'failed'
] as const;
export type EpicCompilationStageStatus = (typeof EPIC_COMPILATION_STAGE_STATUSES)[number];

export interface EpicCompilationStageRecord {
  readonly stageKey: EpicCompilationStageKey;
  readonly stageOrder: number;
  readonly status: EpicCompilationStageStatus;
  readonly stageInputDigest: string;
  readonly outputDigest?: string;
  readonly attemptId?: JobAttemptId;
  readonly resultRefs: readonly JobResultReference[];
  readonly summary: string;
  readonly updatedAt: Instant;
  readonly invalidationReason?: string;
}

export interface EpicCompilationStageDefinition {
  readonly stageKey: EpicCompilationStageKey;
  readonly stageLabel: string;
  readonly stageOrder: number;
  readonly upstreamStages: readonly EpicCompilationStageKey[];
}

export const EPIC_COMPILATION_STAGES: readonly EpicCompilationStageDefinition[] = Object.freeze([
  Object.freeze({
    stageKey: 'validate-scope-and-inputs',
    stageLabel: 'Validate Scope & Inputs',
    stageOrder: 0,
    upstreamStages: Object.freeze([] as readonly EpicCompilationStageKey[])
  }),
  Object.freeze({
    stageKey: 'compile-epic-scope-spec',
    stageLabel: 'Compile Epic Scope Spec',
    stageOrder: 1,
    upstreamStages: Object.freeze([
      'validate-scope-and-inputs'
    ] as readonly EpicCompilationStageKey[])
  }),
  Object.freeze({
    stageKey: 'resolve-architecture-and-foundation',
    stageLabel: 'Resolve Architecture & Foundation',
    stageOrder: 2,
    upstreamStages: Object.freeze(['compile-epic-scope-spec'] as readonly EpicCompilationStageKey[])
  }),
  Object.freeze({
    stageKey: 'resolve-design-branch',
    stageLabel: 'Resolve Design Branch',
    stageOrder: 3,
    upstreamStages: Object.freeze(['compile-epic-scope-spec'] as readonly EpicCompilationStageKey[])
  }),
  Object.freeze({
    stageKey: 'compile-shared-design-and-artifacts',
    stageLabel: 'Compile Shared Design & Artifacts',
    stageOrder: 4,
    upstreamStages: Object.freeze([
      'resolve-architecture-and-foundation',
      'resolve-design-branch'
    ] as readonly EpicCompilationStageKey[])
  }),
  Object.freeze({
    stageKey: 'decompose-and-verify-story-set',
    stageLabel: 'Decompose & Verify Story Set',
    stageOrder: 5,
    upstreamStages: Object.freeze([
      'compile-epic-scope-spec',
      'resolve-design-branch',
      'compile-shared-design-and-artifacts'
    ] as readonly EpicCompilationStageKey[])
  }),
  Object.freeze({
    stageKey: 'assemble-handoff-candidate',
    stageLabel: 'Assemble Handoff Candidate',
    stageOrder: 6,
    upstreamStages: Object.freeze([
      'validate-scope-and-inputs',
      'compile-epic-scope-spec',
      'resolve-architecture-and-foundation',
      'resolve-design-branch',
      'compile-shared-design-and-artifacts',
      'decompose-and-verify-story-set'
    ] as readonly EpicCompilationStageKey[])
  })
]);

export interface EpicCompilationInputManifest {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly originKind: InitiativeSelectionOriginKind;
  readonly selectionId?: InitiativeSelectionId;
  readonly roadmapId?: RoadmapId;
  readonly roadmapRevisionId?: RoadmapRevisionId;
  readonly roadmapEpicId?: RoadmapEpicId;
  readonly sessionId?: string;
  readonly target: EpicCompilationTarget;
  readonly approvedBaselineId?: RequirementsBaselineId;
  readonly approvedBaselineDigest?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly pinnedDecisionRevisions: readonly PinnedDecisionRevisionRef[];
  readonly designBranch: EpicDesignBranchConfig;
  readonly architecturePolicyRef?: ArchitecturePolicyRef;
  readonly pauseForBootstrapEvidence?: boolean;
  readonly inputDigest: string;
  readonly stageInputDigests: Readonly<Record<EpicCompilationStageKey, string>>;
}

export interface CreateEpicCompilationInputManifestParams {
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly originKind: InitiativeSelectionOriginKind;
  readonly selectionId?: InitiativeSelectionId;
  readonly roadmapId?: RoadmapId;
  readonly roadmapRevisionId?: RoadmapRevisionId;
  readonly roadmapEpicId?: RoadmapEpicId;
  readonly sessionId?: string;
  readonly target: EpicCompilationTarget;
  readonly approvedBaselineId?: RequirementsBaselineId;
  readonly approvedBaselineDigest?: string;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly pinnedSourceRevisions?: readonly PinnedSourceRevisionRef[];
  readonly pinnedDecisionRevisions?: readonly PinnedDecisionRevisionRef[];
  readonly designBranch: EpicDesignBranchConfig;
  readonly architecturePolicyRef?: ArchitecturePolicyRef;
  readonly pauseForBootstrapEvidence?: boolean;
}

function canonicalizeSourceRevisions(
  refs: readonly PinnedSourceRevisionRef[]
): readonly PinnedSourceRevisionRef[] {
  return Object.freeze(
    [...refs]
      .map((r) =>
        Object.freeze({
          sourceId: r.sourceId,
          revisionId: r.revisionId,
          contentHash: r.contentHash
        })
      )
      .sort((a, b) =>
        a.sourceId === b.sourceId
          ? a.revisionId.localeCompare(b.revisionId)
          : a.sourceId.localeCompare(b.sourceId)
      )
  );
}

function canonicalizeDecisionRevisions(
  refs: readonly PinnedDecisionRevisionRef[]
): readonly PinnedDecisionRevisionRef[] {
  return Object.freeze(
    [...refs]
      .map((r) =>
        Object.freeze({
          kind: r.kind,
          id: r.id,
          ...(r.revision !== undefined ? { revision: r.revision } : {}),
          digest: r.digest
        })
      )
      .sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind.localeCompare(b.kind)))
  );
}

export function normalizeDesignBranchConfig(
  config: EpicDesignBranchConfig
): EpicDesignBranchConfig {
  if (!EPIC_DESIGN_BRANCH_MODES.includes(config.mode)) {
    throw new EpicCompilationInvalidStateError(
      `Invalid EpicDesignBranchMode '${String(config.mode)}'`
    );
  }
  if (config.designBriefDigest !== undefined && !SHA256_64_REGEX.test(config.designBriefDigest)) {
    throw new EpicCompilationInvalidStateError(
      'designBranch.designBriefDigest must be a 64-char lowercase SHA-256 hex digest'
    );
  }
  if (
    config.confirmedDesignObservationsDigest !== undefined &&
    !SHA256_64_REGEX.test(config.confirmedDesignObservationsDigest)
  ) {
    throw new EpicCompilationInvalidStateError(
      'designBranch.confirmedDesignObservationsDigest must be a 64-char lowercase SHA-256 hex digest'
    );
  }
  return Object.freeze({
    mode: config.mode,
    required: config.mode === 'no-design' ? false : Boolean(config.required),
    ...(config.applicabilityRationale?.trim()
      ? { applicabilityRationale: config.applicabilityRationale.trim() }
      : {}),
    ...(config.productDesignSystemRevisionId
      ? { productDesignSystemRevisionId: config.productDesignSystemRevisionId }
      : {}),
    ...(config.productDesignSystemDigest
      ? { productDesignSystemDigest: config.productDesignSystemDigest }
      : {}),
    ...(config.initiativeDesignPackageRevisionId
      ? { initiativeDesignPackageRevisionId: config.initiativeDesignPackageRevisionId }
      : {}),
    ...(config.initiativeDesignPackageDigest
      ? { initiativeDesignPackageDigest: config.initiativeDesignPackageDigest }
      : {}),
    ...(config.visualIntentStatus ? { visualIntentStatus: config.visualIntentStatus } : {}),
    ...(config.designBriefRef ? { designBriefRef: config.designBriefRef } : {}),
    ...(config.designBriefRevisionId
      ? { designBriefRevisionId: config.designBriefRevisionId }
      : {}),
    ...(config.designBriefDigest ? { designBriefDigest: config.designBriefDigest } : {}),
    ...(config.confirmedDesignObservationsDigest
      ? { confirmedDesignObservationsDigest: config.confirmedDesignObservationsDigest }
      : {}),
    ...(config.waitingSince ? { waitingSince: config.waitingSince } : {})
  });
}

export function computeStageInputDigests(input: {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly originKind: InitiativeSelectionOriginKind;
  readonly selectionId?: InitiativeSelectionId;
  readonly approvedBaselineId?: RequirementsBaselineId;
  readonly approvedBaselineDigest?: string;
  readonly contextManifestHash?: string;
  readonly pinnedSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly pinnedDecisionRevisions: readonly PinnedDecisionRevisionRef[];
  readonly target: EpicCompilationTarget;
  readonly designBranch: EpicDesignBranchConfig;
  readonly architecturePolicyRef?: ArchitecturePolicyRef;
  readonly pauseForBootstrapEvidence?: boolean;
}): Readonly<Record<EpicCompilationStageKey, string>> {
  const d0 = sha256Hex(
    JSON.stringify({
      stage: 'validate-scope-and-inputs',
      productId: input.productId,
      initiativeId: input.initiativeId,
      originKind: input.originKind,
      selectionId: input.selectionId ?? null,
      approvedBaselineId: input.approvedBaselineId ?? null,
      approvedBaselineDigest: input.approvedBaselineDigest ?? null,
      contextManifestHash: input.contextManifestHash ?? null
    })
  );

  const d1 = sha256Hex(
    JSON.stringify({
      stage: 'compile-epic-scope-spec',
      approvedBaselineId: input.approvedBaselineId ?? null,
      approvedBaselineDigest: input.approvedBaselineDigest ?? null,
      pinnedSourceRevisions: input.pinnedSourceRevisions,
      pinnedDecisionRevisions: input.pinnedDecisionRevisions.filter(
        (r) => r.kind !== 'engineering-decision'
      ),
      upstream: [d0]
    })
  );

  const d2 = sha256Hex(
    JSON.stringify({
      stage: 'resolve-architecture-and-foundation',
      target: input.target,
      architecturePolicyRef: input.architecturePolicyRef ?? null,
      pauseForBootstrapEvidence: Boolean(input.pauseForBootstrapEvidence),
      upstream: [d1]
    })
  );

  const d3 = sha256Hex(
    JSON.stringify({
      stage: 'resolve-design-branch',
      designBranch: input.designBranch,
      upstream: [d1]
    })
  );

  const d4 = sha256Hex(
    JSON.stringify({
      stage: 'compile-shared-design-and-artifacts',
      pinnedDecisionRevisions: input.pinnedDecisionRevisions,
      upstream: [d2, d3]
    })
  );

  const d5 = sha256Hex(
    JSON.stringify({
      stage: 'decompose-and-verify-story-set',
      approvedBaselineDigest: input.approvedBaselineDigest ?? null,
      designBranch: input.designBranch,
      upstream: [d1, d3, d4]
    })
  );

  const d6 = sha256Hex(
    JSON.stringify({
      stage: 'assemble-handoff-candidate',
      target: input.target,
      designBranch: input.designBranch,
      approvedBaselineDigest: input.approvedBaselineDigest ?? null,
      upstream: [d0, d1, d2, d3, d4, d5]
    })
  );

  return Object.freeze({
    'validate-scope-and-inputs': d0,
    'compile-epic-scope-spec': d1,
    'resolve-architecture-and-foundation': d2,
    'resolve-design-branch': d3,
    'compile-shared-design-and-artifacts': d4,
    'decompose-and-verify-story-set': d5,
    'assemble-handoff-candidate': d6
  });
}

function normalizeArchitecturePolicyRef(
  ref: ArchitecturePolicyRef | undefined
): ArchitecturePolicyRef | undefined {
  if (!ref) {
    return undefined;
  }
  if (!ref.policyRevisionId || ref.policyRevisionId.trim().length === 0) {
    throw new EpicCompilationInvalidStateError(
      'architecturePolicyRef.policyRevisionId must be a non-empty string'
    );
  }
  if (!SHA256_64_REGEX.test(ref.policyDigest)) {
    throw new EpicCompilationInvalidStateError(
      'architecturePolicyRef.policyDigest must be a 64-char lowercase SHA-256 hex digest'
    );
  }
  if (ref.effectivePolicyDigest !== undefined && !SHA256_64_REGEX.test(ref.effectivePolicyDigest)) {
    throw new EpicCompilationInvalidStateError(
      'architecturePolicyRef.effectivePolicyDigest must be a 64-char lowercase SHA-256 hex digest'
    );
  }
  let approvedExceptionRefs: readonly ArchitecturePolicyExceptionRef[] | undefined;
  if (ref.approvedExceptionRefs !== undefined) {
    approvedExceptionRefs = Object.freeze(
      [...ref.approvedExceptionRefs]
        .map((exc) => {
          if (!exc.exceptionId || exc.exceptionId.trim().length === 0) {
            throw new EpicCompilationInvalidStateError(
              'architecturePolicyRef.approvedExceptionRefs[].exceptionId must be non-empty'
            );
          }
          if (!SHA256_64_REGEX.test(exc.exceptionDigest)) {
            throw new EpicCompilationInvalidStateError(
              'architecturePolicyRef.approvedExceptionRefs[].exceptionDigest must be a 64-char lowercase SHA-256 hex digest'
            );
          }
          return Object.freeze({
            exceptionId: exc.exceptionId.trim(),
            exceptionDigest: exc.exceptionDigest
          });
        })
        .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
    );
    if (approvedExceptionRefs.length > 0 && !ref.effectivePolicyDigest) {
      throw new EpicCompilationInvalidStateError(
        'architecturePolicyRef.effectivePolicyDigest is required when approvedExceptionRefs are present'
      );
    }
  }
  return Object.freeze({
    ...(ref.policyId !== undefined ? { policyId: ref.policyId } : {}),
    policyRevisionId: ref.policyRevisionId.trim(),
    ...(ref.revisionNumber !== undefined ? { revisionNumber: ref.revisionNumber } : {}),
    policyDigest: ref.policyDigest,
    ...(ref.effectivePolicyDigest !== undefined
      ? { effectivePolicyDigest: ref.effectivePolicyDigest }
      : {}),
    ...(ref.profileKind !== undefined ? { profileKind: ref.profileKind } : {}),
    ...(approvedExceptionRefs !== undefined ? { approvedExceptionRefs } : {})
  });
}

export function createEpicCompilationInputManifest(
  params: CreateEpicCompilationInputManifestParams
): EpicCompilationInputManifest {
  const productId = createProductId(params.productId);
  const initiativeId = createInitiativeId(params.initiativeId);
  const target = createEpicCompilationTarget(params.target);
  const designBranch = normalizeDesignBranchConfig(params.designBranch);
  const pinnedSourceRevisions = canonicalizeSourceRevisions(params.pinnedSourceRevisions ?? []);
  const pinnedDecisionRevisions = canonicalizeDecisionRevisions(
    params.pinnedDecisionRevisions ?? []
  );
  const architecturePolicyRef = normalizeArchitecturePolicyRef(params.architecturePolicyRef);

  if (params.approvedBaselineDigest && !SHA256_64_REGEX.test(params.approvedBaselineDigest)) {
    throw new EpicCompilationInvalidStateError(
      'approvedBaselineDigest must be a 64-char lowercase SHA-256 hex digest'
    );
  }
  if (params.contextManifestHash && !SHA256_64_REGEX.test(params.contextManifestHash)) {
    throw new EpicCompilationInvalidStateError(
      'contextManifestHash must be a 64-char lowercase SHA-256 hex digest'
    );
  }

  const stageInputDigests = computeStageInputDigests({
    productId,
    initiativeId,
    originKind: params.originKind,
    ...(params.selectionId ? { selectionId: params.selectionId } : {}),
    ...(params.approvedBaselineId ? { approvedBaselineId: params.approvedBaselineId } : {}),
    ...(params.approvedBaselineDigest
      ? { approvedBaselineDigest: params.approvedBaselineDigest }
      : {}),
    ...(params.contextManifestHash ? { contextManifestHash: params.contextManifestHash } : {}),
    pinnedSourceRevisions,
    pinnedDecisionRevisions,
    target,
    designBranch,
    ...(architecturePolicyRef ? { architecturePolicyRef } : {}),
    ...(params.pauseForBootstrapEvidence !== undefined
      ? { pauseForBootstrapEvidence: params.pauseForBootstrapEvidence }
      : {})
  });

  const inputDigest = sha256Hex(
    JSON.stringify({
      productId,
      initiativeId,
      originKind: params.originKind,
      selectionId: params.selectionId ?? null,
      roadmapId: params.roadmapId ?? null,
      roadmapRevisionId: params.roadmapRevisionId ?? null,
      roadmapEpicId: params.roadmapEpicId ?? null,
      sessionId: params.sessionId ?? null,
      target,
      approvedBaselineId: params.approvedBaselineId ?? null,
      approvedBaselineDigest: params.approvedBaselineDigest ?? null,
      contextManifestId: params.contextManifestId ?? null,
      contextManifestHash: params.contextManifestHash ?? null,
      pinnedSourceRevisions,
      pinnedDecisionRevisions,
      designBranch,
      architecturePolicyRef: architecturePolicyRef ?? null,
      pauseForBootstrapEvidence: Boolean(params.pauseForBootstrapEvidence),
      stageInputDigests
    })
  );

  return Object.freeze({
    productId,
    initiativeId,
    originKind: params.originKind,
    ...(params.selectionId ? { selectionId: params.selectionId } : {}),
    ...(params.roadmapId ? { roadmapId: params.roadmapId } : {}),
    ...(params.roadmapRevisionId ? { roadmapRevisionId: params.roadmapRevisionId } : {}),
    ...(params.roadmapEpicId ? { roadmapEpicId: params.roadmapEpicId } : {}),
    ...(params.sessionId ? { sessionId: params.sessionId } : {}),
    target,
    ...(params.approvedBaselineId ? { approvedBaselineId: params.approvedBaselineId } : {}),
    ...(params.approvedBaselineDigest
      ? { approvedBaselineDigest: params.approvedBaselineDigest }
      : {}),
    ...(params.contextManifestId ? { contextManifestId: params.contextManifestId } : {}),
    ...(params.contextManifestHash ? { contextManifestHash: params.contextManifestHash } : {}),
    pinnedSourceRevisions,
    pinnedDecisionRevisions,
    designBranch,
    ...(architecturePolicyRef ? { architecturePolicyRef } : {}),
    ...(params.pauseForBootstrapEvidence !== undefined
      ? { pauseForBootstrapEvidence: params.pauseForBootstrapEvidence }
      : {}),
    inputDigest,
    stageInputDigests
  });
}

export interface SelectiveInvalidationResult {
  readonly preservedStages: readonly EpicCompilationStageKey[];
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
  readonly invalidationReasons: Readonly<Partial<Record<EpicCompilationStageKey, string>>>;
}

/**
 * Computes which stages must be invalidated when the input manifest changes,
 * preserving unaffected committed stages and propagating transitive invalidation
 * down the stage DAG.
 */
export function computeSelectiveStageInvalidation(
  previousStageDigests: Readonly<Record<EpicCompilationStageKey, string>>,
  nextStageDigests: Readonly<Record<EpicCompilationStageKey, string>>
): SelectiveInvalidationResult {
  const invalidatedSet = new Set<EpicCompilationStageKey>();
  const reasons: Partial<Record<EpicCompilationStageKey, string>> = {};

  for (const stage of EPIC_COMPILATION_STAGES) {
    const prevDigest = previousStageDigests[stage.stageKey];
    const nextDigest = nextStageDigests[stage.stageKey];
    const invalidatedUpstream = stage.upstreamStages.find((up) => invalidatedSet.has(up));

    if (prevDigest !== nextDigest) {
      invalidatedSet.add(stage.stageKey);
      reasons[stage.stageKey] = invalidatedUpstream
        ? `Stage input and upstream '${invalidatedUpstream}' changed`
        : 'Direct stage input changed';
    } else if (invalidatedUpstream) {
      invalidatedSet.add(stage.stageKey);
      reasons[stage.stageKey] = `Upstream stage '${invalidatedUpstream}' invalidated`;
    }
  }

  const preservedStages: EpicCompilationStageKey[] = [];
  const invalidatedStages: EpicCompilationStageKey[] = [];
  for (const stage of EPIC_COMPILATION_STAGES) {
    if (invalidatedSet.has(stage.stageKey)) {
      invalidatedStages.push(stage.stageKey);
    } else {
      preservedStages.push(stage.stageKey);
    }
  }

  return Object.freeze({
    preservedStages: Object.freeze(preservedStages),
    invalidatedStages: Object.freeze(invalidatedStages),
    invalidationReasons: Object.freeze(reasons)
  });
}
