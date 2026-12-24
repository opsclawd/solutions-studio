import type {
  ApprovedSourceDisclosureExcerpt,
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
  EpicDesignBriefRevision,
  EpicDesignBriefRevisionId,
  EpicHandoffPackageId,
  EpicHandoffPackageRecord,
  EpicExportRun,
  EpicExportRunId,
  SdlcBatchManifestId,
  SdlcBatchManifestRecord,
  EpicSharedSolutionDesignRevision,
  EpicSharedSolutionDesignRevisionId,
  EpicVisualIntentContractRevision,
  EpicVisualIntentContractRevisionId,
  EpicConditionalArtifactPlanRevision,
  EpicConditionalArtifactPlanRevisionId,
  EpicStorySetRevision,
  EpicStorySetRevisionId,
  EpicIndependentReview,
  EpicIndependentReviewId,
  EpicAcceptanceContractRevision,
  EpicAcceptanceContractRevisionId,
  EpicCandidateApprovalRecord,
  ExternalDesignAssetLocator,
  GreenfieldSeedEvidence,
  InitiativeId,
  Instant,
  JobAttemptId,
  JobInputManifest,
  JobResultReference,
  ProductId,
  RegisteredRepositoryId,
  RequirementsBaselineId,
  VisualInspectionRecord,
  VisualInspectionRecordId,
  VisualTransmissionConsent,
  VisualTransmissionConsentId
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

  createDesignBriefRevision(revision: EpicDesignBriefRevision): Promise<EpicDesignBriefRevision>;

  getLatestDesignBriefRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicDesignBriefRevision | undefined>;

  getDesignBriefRevision(
    revisionId: EpicDesignBriefRevisionId,
    productId: ProductId
  ): Promise<EpicDesignBriefRevision | undefined>;

  listDesignBriefRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicDesignBriefRevision[]>;

  recordVisualInspection(record: VisualInspectionRecord): Promise<VisualInspectionRecord>;

  getVisualInspectionRecord(
    recordId: VisualInspectionRecordId,
    productId: ProductId
  ): Promise<VisualInspectionRecord | undefined>;

  listVisualInspectionRecords(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly VisualInspectionRecord[]>;

  findVisualTransmissionConsent(
    consentId: VisualTransmissionConsentId,
    productId: ProductId
  ): Promise<VisualTransmissionConsent | undefined>;

  createVisualIntentContractRevision(
    revision: EpicVisualIntentContractRevision
  ): Promise<EpicVisualIntentContractRevision>;

  getLatestVisualIntentContractRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicVisualIntentContractRevision | undefined>;

  getVisualIntentContractRevision(
    revisionId: EpicVisualIntentContractRevisionId,
    productId: ProductId
  ): Promise<EpicVisualIntentContractRevision | undefined>;

  listVisualIntentContractRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicVisualIntentContractRevision[]>;

  approveVisualIntentContractRevision(input: {
    readonly revisionId: EpicVisualIntentContractRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicVisualIntentContractRevision;
  }): Promise<EpicVisualIntentContractRevision>;

  createConditionalArtifactPlanRevision(
    revision: EpicConditionalArtifactPlanRevision
  ): Promise<EpicConditionalArtifactPlanRevision>;

  getLatestConditionalArtifactPlanRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicConditionalArtifactPlanRevision | undefined>;

  getConditionalArtifactPlanRevision(
    revisionId: EpicConditionalArtifactPlanRevisionId,
    productId: ProductId
  ): Promise<EpicConditionalArtifactPlanRevision | undefined>;

  listConditionalArtifactPlanRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicConditionalArtifactPlanRevision[]>;

  approveConditionalArtifactPlanRevision(input: {
    readonly revisionId: EpicConditionalArtifactPlanRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicConditionalArtifactPlanRevision;
  }): Promise<EpicConditionalArtifactPlanRevision>;

  createStorySetRevision(revision: EpicStorySetRevision): Promise<EpicStorySetRevision>;

  updateStagedStorySetRevision(input: {
    readonly revisionId: EpicStorySetRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicStorySetRevision;
  }): Promise<EpicStorySetRevision>;

  getLatestStorySetRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicStorySetRevision | undefined>;

  getStorySetRevision(
    revisionId: EpicStorySetRevisionId,
    productId: ProductId
  ): Promise<EpicStorySetRevision | undefined>;

  listStorySetRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicStorySetRevision[]>;

  approveStorySetRevision(input: {
    readonly revisionId: EpicStorySetRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicStorySetRevision;
  }): Promise<EpicStorySetRevision>;

  invalidateCandidateApproval(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly staleReason: string;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate | undefined>;

  createIndependentReview(review: EpicIndependentReview): Promise<EpicIndependentReview>;

  updateIndependentReview(input: {
    readonly reviewId: EpicIndependentReviewId;
    readonly productId: ProductId;
    readonly updatedReview: EpicIndependentReview;
  }): Promise<EpicIndependentReview>;

  getIndependentReview(
    reviewId: EpicIndependentReviewId,
    productId: ProductId
  ): Promise<EpicIndependentReview | undefined>;

  getLatestIndependentReview(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicIndependentReview | undefined>;

  findIndependentReviewByIdempotencyKey(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    idempotencyKey: string
  ): Promise<EpicIndependentReview | undefined>;

  findIndependentReviewByInputDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    storySetRevisionId: EpicStorySetRevisionId,
    reviewInputDigest: string
  ): Promise<EpicIndependentReview | undefined>;

  listIndependentReviews(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicIndependentReview[]>;

  createAcceptanceContractRevision(
    revision: EpicAcceptanceContractRevision
  ): Promise<EpicAcceptanceContractRevision>;

  getAcceptanceContractRevision(
    revisionId: EpicAcceptanceContractRevisionId,
    productId: ProductId
  ): Promise<EpicAcceptanceContractRevision | undefined>;

  getLatestAcceptanceContractRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicAcceptanceContractRevision | undefined>;

  listAcceptanceContractRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicAcceptanceContractRevision[]>;

  findAcceptanceContractByIdempotencyKey(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    idempotencyKey: string
  ): Promise<EpicAcceptanceContractRevision | undefined>;

  approveCandidateAtomic(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly expectedCandidateVersion: number;
    readonly expectedCandidateDigest: string;
    readonly approvalRecord: EpicCandidateApprovalRecord;
    readonly updatedReadiness: EpicCompilationReadinessReport;
    readonly now: Instant;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly candidate: EpicCompilationCandidate;
  }>;

  revokeCandidateApprovalAtomic(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly revokedApproval: EpicCandidateApprovalRecord;
    readonly staleReason: string;
    readonly now: Instant;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly candidate: EpicCompilationCandidate;
  }>;

  getLatestCandidateApproval(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicCandidateApprovalRecord | undefined>;

  listCandidateApprovals(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicCandidateApprovalRecord[]>;

  upsertExternalDesignAssetLocators(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly locators: readonly ExternalDesignAssetLocator[];
  }): Promise<readonly ExternalDesignAssetLocator[]>;

  listExternalDesignAssetLocators(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ExternalDesignAssetLocator[]>;

  saveApprovedSourceDisclosureExcerpt(
    excerpt: ApprovedSourceDisclosureExcerpt
  ): Promise<ApprovedSourceDisclosureExcerpt>;

  listApprovedSourceDisclosureExcerpts(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ApprovedSourceDisclosureExcerpt[]>;

  saveHandoffPackage(record: EpicHandoffPackageRecord): Promise<EpicHandoffPackageRecord>;

  getHandoffPackage(
    packageId: EpicHandoffPackageId,
    productId: ProductId
  ): Promise<EpicHandoffPackageRecord | undefined>;

  getHandoffPackageByDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    packageDigest: string
  ): Promise<EpicHandoffPackageRecord | undefined>;

  listHandoffPackages(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicHandoffPackageRecord[]>;

  getNextHandoffPackageVersion(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<number>;

  saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun>;

  getEpicExportRun(
    runId: EpicExportRunId,
    productId: ProductId
  ): Promise<EpicExportRun | undefined>;

  listEpicExportRuns(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicExportRun[]>;

  saveSdlcBatchManifest(record: SdlcBatchManifestRecord): Promise<SdlcBatchManifestRecord>;

  getSdlcBatchManifest(
    manifestId: SdlcBatchManifestId,
    productId: ProductId
  ): Promise<SdlcBatchManifestRecord | undefined>;

  getSdlcBatchManifestByDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    manifestDigest: string
  ): Promise<SdlcBatchManifestRecord | undefined>;

  listSdlcBatchManifests(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly SdlcBatchManifestRecord[]>;

  getNextSdlcBatchManifestVersion(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<number>;
}
