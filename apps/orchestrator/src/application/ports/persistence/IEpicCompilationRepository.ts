import type {
  ActorId,
  BackgroundJob,
  BackgroundJobId,
  ConfirmedDesignObservation,
  EpicArchitectureFoundationRevision,
  EpicArchitectureFoundationRevisionId,
  EpicBehavioralSpecRevision,
  EpicBehavioralSpecRevisionId,
  EpicCompilationCandidate,
  EpicCompilationCandidateId,
  EpicCompilationInputManifest,
  EpicCompilationLifecycleStatus,
  EpicCompilationReadinessReport,
  EpicCompilationStageKey,
  EpicCompilationStageOutputId,
  EpicCompilationStageOutputRecord,
  EpicCompilationStageStatus,
  EpicSharedSolutionDesignRevision,
  EpicSharedSolutionDesignRevisionId,
  GreenfieldSeedEvidence,
  InitiativeId,
  Instant,
  JobAttemptId,
  JobInputManifest,
  JobResultReference,
  ProductId,
  RegisteredRepositoryId,
  RequirementsBaselineId
} from '@solutions-studio/domain';

export interface CreateEpicCompilationCandidateAndJobInput {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
}

export interface CreateEpicCompilationCandidateAndJobResult {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
  readonly reusedExisting: boolean;
}

export interface CommitEpicStageOutputFencedInput {
  readonly stageOutputId: EpicCompilationStageOutputId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly attemptId: JobAttemptId;
  readonly stageKey: EpicCompilationStageKey;
  readonly stageOrder: number;
  readonly stageInputDigest: string;
  readonly outputDigest: string;
  readonly status: EpicCompilationStageStatus;
  readonly resultRefs: readonly JobResultReference[];
  readonly summary: string;
  readonly now: Instant;
}

export interface TransitionEpicCandidateWaitingFencedInput {
  readonly candidateId: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly attemptId: JobAttemptId;
  readonly lifecycleStatus:
    'waiting-for-decision' | 'waiting-for-design' | 'waiting-for-bootstrap-evidence';
  readonly readiness: EpicCompilationReadinessReport;
  readonly now: Instant;
}

export interface CompleteEpicCandidateFencedInput {
  readonly candidateId: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly attemptId: JobAttemptId;
  readonly lifecycleStatus: 'compiled-ready' | 'compiled-planning-only' | 'compiled-blocked';
  readonly readiness: EpicCompilationReadinessReport;
  readonly candidateDigest: string;
  readonly now: Instant;
}

export interface FailEpicCandidateFencedInput {
  readonly candidateId: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly attemptId: JobAttemptId;
  readonly readiness: EpicCompilationReadinessReport;
  readonly now: Instant;
}

export interface ApplyEpicRefreshAndInvalidationAtomicInput {
  readonly candidateId: EpicCompilationCandidateId;
  readonly productId: ProductId;
  readonly actorId: ActorId;
  readonly nextManifest: EpicCompilationInputManifest;
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
  readonly invalidationReasons: Readonly<Partial<Record<EpicCompilationStageKey, string>>>;
  readonly nextReadiness: EpicCompilationReadinessReport;
  readonly updatedJobManifest: JobInputManifest;
  readonly rationale: string;
  readonly decisionRef?: string;
  readonly now: Instant;
}

export interface ApplyEpicRefreshAndInvalidationAtomicResult {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
}

export interface IEpicCompilationRepository {
  createCandidateAndJobAtomic(
    input: CreateEpicCompilationCandidateAndJobInput
  ): Promise<CreateEpicCompilationCandidateAndJobResult>;

  getCandidate(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicCompilationCandidate | undefined>;

  getCandidateByJobId(
    jobId: BackgroundJobId,
    productId: ProductId
  ): Promise<EpicCompilationCandidate | undefined>;

  listCandidates(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<readonly EpicCompilationCandidate[]>;

  getNextCandidateVersion(productId: ProductId, initiativeId: InitiativeId): Promise<number>;

  listStageOutputs(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicCompilationStageOutputRecord[]>;

  findCommittedStageOutput(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    stageKey: EpicCompilationStageKey,
    stageInputDigest: string
  ): Promise<EpicCompilationStageOutputRecord | undefined>;

  markStageRunningFenced(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly attemptId: JobAttemptId;
    readonly stageKey: EpicCompilationStageKey;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate>;

  commitStageOutputFenced(
    input: CommitEpicStageOutputFencedInput
  ): Promise<EpicCompilationCandidate>;

  transitionCandidateWaitingFenced(
    input: TransitionEpicCandidateWaitingFencedInput
  ): Promise<EpicCompilationCandidate>;

  completeCandidateFenced(
    input: CompleteEpicCandidateFencedInput
  ): Promise<EpicCompilationCandidate>;

  failCandidateFenced(input: FailEpicCandidateFencedInput): Promise<EpicCompilationCandidate>;

  applyRefreshAndSelectiveInvalidationAtomic(
    input: ApplyEpicRefreshAndInvalidationAtomicInput
  ): Promise<ApplyEpicRefreshAndInvalidationAtomicResult>;

  syncCandidateLifecycleStatus(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly lifecycleStatus: EpicCompilationLifecycleStatus;
    readonly readiness?: EpicCompilationReadinessReport;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate>;

  updateCandidateBaselinePin(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate>;

  createBehavioralSpecRevision(
    revision: EpicBehavioralSpecRevision
  ): Promise<EpicBehavioralSpecRevision>;

  getLatestBehavioralSpecRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicBehavioralSpecRevision | undefined>;

  getBehavioralSpecRevision(
    revisionId: EpicBehavioralSpecRevisionId,
    productId: ProductId
  ): Promise<EpicBehavioralSpecRevision | undefined>;

  listBehavioralSpecRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicBehavioralSpecRevision[]>;

  approveBehavioralSpecRevision(input: {
    readonly revisionId: EpicBehavioralSpecRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicBehavioralSpecRevision;
  }): Promise<EpicBehavioralSpecRevision>;

  upsertCandidateConfirmedDesignObservations(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly observations: readonly ConfirmedDesignObservation[];
  }): Promise<void>;

  listCandidateConfirmedDesignObservations(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ConfirmedDesignObservation[]>;

  createArchitectureFoundationRevision(
    revision: EpicArchitectureFoundationRevision
  ): Promise<EpicArchitectureFoundationRevision>;

  getLatestArchitectureFoundationRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicArchitectureFoundationRevision | undefined>;

  getArchitectureFoundationRevision(
    revisionId: EpicArchitectureFoundationRevisionId,
    productId: ProductId
  ): Promise<EpicArchitectureFoundationRevision | undefined>;

  listArchitectureFoundationRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicArchitectureFoundationRevision[]>;

  approveArchitectureFoundationRevision(input: {
    readonly revisionId: EpicArchitectureFoundationRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicArchitectureFoundationRevision;
  }): Promise<EpicArchitectureFoundationRevision>;

  recordGreenfieldSeedEvidence(evidence: GreenfieldSeedEvidence): Promise<GreenfieldSeedEvidence>;

  getLatestGreenfieldSeedEvidence(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly repositoryId?: RegisteredRepositoryId;
  }): Promise<GreenfieldSeedEvidence | undefined>;

  listGreenfieldSeedEvidence(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly GreenfieldSeedEvidence[]>;

  createSharedSolutionDesignRevision(
    revision: EpicSharedSolutionDesignRevision
  ): Promise<EpicSharedSolutionDesignRevision>;

  getLatestSharedSolutionDesignRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicSharedSolutionDesignRevision | undefined>;

  getSharedSolutionDesignRevision(
    revisionId: EpicSharedSolutionDesignRevisionId,
    productId: ProductId
  ): Promise<EpicSharedSolutionDesignRevision | undefined>;

  listSharedSolutionDesignRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicSharedSolutionDesignRevision[]>;

  approveSharedSolutionDesignRevision(input: {
    readonly revisionId: EpicSharedSolutionDesignRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicSharedSolutionDesignRevision;
  }): Promise<EpicSharedSolutionDesignRevision>;
}
