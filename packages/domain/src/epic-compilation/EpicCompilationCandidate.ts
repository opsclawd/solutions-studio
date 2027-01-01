import type { ActorId, Instant } from '../requirements/ids.js';
import { createActorId } from '../requirements/ids.js';
import type { BackgroundJobId, JobAttemptId, JobResultReference } from '../jobs/index.js';
import { createBackgroundJobId } from '../jobs/ids.js';
import type { InitiativeId, ProductId } from '../product/ids.js';
import { createInitiativeId, createProductId } from '../product/ids.js';
import type { InitiativeSelectionId } from '../roadmap/ids.js';
import type { InitiativeSelectionOriginKind } from '../roadmap/InitiativeSelection.js';
import { sha256Hex } from '../roadmap/sha256.js';
import type { EpicCompilationCandidateId, EpicCompilationStageOutputId } from './ids.js';
import { createEpicCompilationCandidateId } from './ids.js';
import type {
  EpicCompilationInputManifest,
  EpicCompilationStageKey,
  EpicCompilationStageRecord,
  EpicCompilationStageStatus
} from './EpicCompilationManifest.js';
import { EPIC_COMPILATION_STAGES } from './EpicCompilationManifest.js';
import type { EpicCompilationReadinessReport } from './EpicCompilationReadiness.js';
import { EpicCompilationInvalidStateError } from './errors.js';

export const EPIC_COMPILATION_LIFECYCLE_STATUSES = [
  'queued',
  'running',
  'waiting-for-decision',
  'waiting-for-design',
  'waiting-for-bootstrap-evidence',
  'compiled-planning-only',
  'compiled-blocked',
  'compiled-ready',
  'failed',
  'cancelled',
  'superseded'
] as const;
export type EpicCompilationLifecycleStatus = (typeof EPIC_COMPILATION_LIFECYCLE_STATUSES)[number];

export const EPIC_COMPILATION_APPROVAL_STATUSES = ['unapproved', 'approved', 'stale'] as const;
export type EpicCompilationApprovalStatus = (typeof EPIC_COMPILATION_APPROVAL_STATUSES)[number];

export interface EpicCompilationStageOutputRecord {
  readonly id: EpicCompilationStageOutputId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly stageKey: EpicCompilationStageKey;
  readonly stageOrder: number;
  readonly stageInputDigest: string;
  readonly outputDigest: string;
  readonly status: EpicCompilationStageStatus;
  readonly attemptId: JobAttemptId;
  readonly resultRefs: readonly JobResultReference[];
  readonly summary: string;
  readonly committedAt: Instant;
}

export interface EpicCompilationCandidate {
  readonly id: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateVersion: number;
  readonly supersedesCandidateId?: EpicCompilationCandidateId;
  readonly jobId: BackgroundJobId;
  readonly originKind: InitiativeSelectionOriginKind;
  readonly selectionId?: InitiativeSelectionId;
  readonly lifecycleStatus: EpicCompilationLifecycleStatus;
  readonly inputManifest: EpicCompilationInputManifest;
  readonly stages: readonly EpicCompilationStageRecord[];
  readonly readiness: EpicCompilationReadinessReport;
  readonly approvalStatus: EpicCompilationApprovalStatus;
  readonly approvalRef?: string;
  readonly approvalStaleReason?: string;
  readonly candidateDigest?: string;
  readonly activeAttemptId?: JobAttemptId;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly version: number;
}

export function isActiveEpicCompilationLifecycleStatus(
  status: EpicCompilationLifecycleStatus
): boolean {
  return (
    status === 'queued' ||
    status === 'running' ||
    status === 'waiting-for-decision' ||
    status === 'waiting-for-design' ||
    status === 'waiting-for-bootstrap-evidence'
  );
}

export function createInitialEpicCompilationStages(
  inputManifest: EpicCompilationInputManifest,
  now: Instant
): readonly EpicCompilationStageRecord[] {
  return Object.freeze(
    EPIC_COMPILATION_STAGES.map((stage) =>
      Object.freeze({
        stageKey: stage.stageKey,
        stageOrder: stage.stageOrder,
        status: 'pending' as const,
        stageInputDigest: inputManifest.stageInputDigests[stage.stageKey],
        resultRefs: Object.freeze([]),
        summary: 'Pending',
        updatedAt: now
      })
    )
  );
}

export function createEpicCompilationCandidate(input: {
  readonly id: EpicCompilationCandidateId | string;
  readonly productId: ProductId | string;
  readonly initiativeId: InitiativeId | string;
  readonly candidateVersion: number;
  readonly supersedesCandidateId?: EpicCompilationCandidateId;
  readonly jobId: BackgroundJobId | string;
  readonly inputManifest: EpicCompilationInputManifest;
  readonly readiness: EpicCompilationReadinessReport;
  readonly createdBy: ActorId | string;
  readonly createdAt: Instant;
}): EpicCompilationCandidate {
  if (!Number.isInteger(input.candidateVersion) || input.candidateVersion < 1) {
    throw new EpicCompilationInvalidStateError('candidateVersion must be a positive integer');
  }
  const id = createEpicCompilationCandidateId(input.id);
  const productId = createProductId(input.productId);
  const initiativeId = createInitiativeId(input.initiativeId);
  const jobId = createBackgroundJobId(input.jobId);
  const createdBy = createActorId(input.createdBy);

  if (
    input.inputManifest.productId !== productId ||
    input.inputManifest.initiativeId !== initiativeId
  ) {
    throw new EpicCompilationInvalidStateError(
      'inputManifest scope must match candidate productId and initiativeId'
    );
  }

  return Object.freeze({
    id,
    productId,
    initiativeId,
    candidateVersion: input.candidateVersion,
    ...(input.supersedesCandidateId ? { supersedesCandidateId: input.supersedesCandidateId } : {}),
    jobId,
    originKind: input.inputManifest.originKind,
    ...(input.inputManifest.selectionId ? { selectionId: input.inputManifest.selectionId } : {}),
    lifecycleStatus: 'queued',
    inputManifest: input.inputManifest,
    stages: createInitialEpicCompilationStages(input.inputManifest, input.createdAt),
    readiness: input.readiness,
    approvalStatus: 'unapproved',
    createdBy,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    version: 1
  });
}

export function computeCandidateDigest(input: {
  readonly inputManifest: EpicCompilationInputManifest;
  readonly stages: readonly EpicCompilationStageRecord[];
  readonly readiness: EpicCompilationReadinessReport;
}): string {
  return sha256Hex(
    JSON.stringify({
      inputDigest: input.inputManifest.inputDigest,
      stages: input.stages.map((s) => ({
        stageKey: s.stageKey,
        status: s.status,
        stageInputDigest: s.stageInputDigest,
        outputDigest: s.outputDigest ?? null
      })),
      readinessStatus: input.readiness.status,
      blockerCodes: input.readiness.blockers.map((b) => b.code)
    })
  );
}

export function applySelectiveInvalidationToCandidate(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly nextManifest: EpicCompilationInputManifest;
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
  readonly invalidationReasons: Readonly<Partial<Record<EpicCompilationStageKey, string>>>;
  readonly nextReadiness: EpicCompilationReadinessReport;
  readonly now: Instant;
}): EpicCompilationCandidate {
  const invalidatedSet = new Set(input.invalidatedStages);
  const nextStages = input.candidate.stages.map((stage) => {
    const nextDigest = input.nextManifest.stageInputDigests[stage.stageKey];
    if (invalidatedSet.has(stage.stageKey)) {
      return Object.freeze({
        ...stage,
        status: 'invalidated' as const,
        stageInputDigest: nextDigest,
        invalidationReason: input.invalidationReasons[stage.stageKey] ?? 'Input changed',
        updatedAt: input.now
      });
    }
    return stage;
  });

  const approvalStale =
    input.candidate.approvalStatus === 'approved' && input.invalidatedStages.length > 0;

  return Object.freeze({
    ...input.candidate,
    lifecycleStatus: 'queued',
    inputManifest: input.nextManifest,
    stages: Object.freeze(nextStages),
    readiness: input.nextReadiness,
    approvalStatus: approvalStale ? 'stale' : input.candidate.approvalStatus,
    ...(approvalStale
      ? {
          approvalStaleReason: `Invalidated stages: ${input.invalidatedStages.join(', ')}`
        }
      : input.candidate.approvalStaleReason
        ? { approvalStaleReason: input.candidate.approvalStaleReason }
        : {}),
    updatedAt: input.now,
    version: input.candidate.version + 1
  });
}

export function resolveCompiledLifecycleStatus(
  current: EpicCompilationLifecycleStatus,
  readiness: EpicCompilationReadinessReport
): EpicCompilationLifecycleStatus {
  if (
    current !== 'compiled-ready' &&
    current !== 'compiled-planning-only' &&
    current !== 'compiled-blocked'
  ) {
    return current;
  }
  if (readiness.status === 'execution-ready') {
    return 'compiled-ready';
  }
  if (readiness.status === 'planning-only') {
    return 'compiled-planning-only';
  }
  return 'compiled-blocked';
}
