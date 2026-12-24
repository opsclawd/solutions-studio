export {
  CrossScopeOwnershipError,
  EpicCompilationCandidateNotFoundError,
  createActorId,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createInitiative,
  createInitiativeScope,
  createInstant,
  createProduct,
  createRegisteredRepository,
  createRepositoryContextSnapshot
} from '@solutions-studio/domain';
import type {
  BackgroundJob,
  JobKind,
  JobStatus,
  PlanningScope,
  Instant
} from '@solutions-studio/domain';

export function createBackgroundJob(params: {
  readonly id: string;
  readonly kind: JobKind;
  readonly status: JobStatus;
  readonly scope: PlanningScope;
  readonly totalStages: number;
  readonly now: Instant;
}): BackgroundJob {
  return {
    id: params.id,
    kind: params.kind,
    status: params.status,
    scope: params.scope,
    progress: {
      completedStages: 1,
      totalStages: params.totalStages,
      currentStageKey: 'stage-1'
    },
    checkpoints: [],
    createdAt: params.now,
    updatedAt: params.now,
    version: 1
  } as unknown as BackgroundJob;
}
