import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  evaluateEpicCandidateApprovalStatus,
  now as nowInstant,
  type ArchitectureFoundationReadinessReport,
  type ArchitectureFoundationStalenessReport,
  type AuthenticatedActor,
  type BackgroundJob,
  type BackgroundJobAttempt,
  type CandidateDigestManifest,
  type EpicAcceptanceContractRevision,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type EpicCandidateApprovalEvaluation,
  type EpicCandidateApprovalRecord,
  type EpicCompilationCandidate,
  type EpicCompilationStageKey,
  type EpicConditionalArtifactPlanRevision,
  type EpicStorySetReadinessResult,
  type EpicStorySetRevision,
  type EpicIndependentReview,
  type IndependentReviewReadinessResult,
  type EpicDesignBriefRevision,
  type EpicSharedSolutionDesignRevision,
  type EpicVisualIntentContractRevision,
  type GreenfieldSeedEvidence,
  type SharedSolutionDesignReadinessReport,
  type SharedSolutionDesignStalenessReport
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import {
  BackgroundJobNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from './resolveBehavioralSpecLiveState.js';
import {
  evaluateArchitectureFoundationLiveReports,
  loadArchitectureFoundationLiveInputs
} from './resolveArchitectureFoundationLiveState.js';
import {
  evaluateSharedSolutionDesignLiveReports,
  loadSharedSolutionDesignLiveInputs
} from './resolveSharedSolutionDesignLiveState.js';
import { resolveVisualIntentContractLiveState } from './resolveVisualIntentContractLiveState.js';
import { resolveConditionalArtifactPlanLiveState } from './resolveConditionalArtifactPlanLiveState.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';
import { resolveIndependentReviewLiveState } from './resolveIndependentReviewLiveState.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs,
  resolveAcceptanceContractLiveState
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface EpicCompilationCandidateDetail {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
  readonly attempts: readonly BackgroundJobAttempt[];
  readonly invalidatedStages: readonly EpicCompilationStageKey[];
  readonly latestBehavioralSpec?: EpicBehavioralSpecRevision;
  readonly behavioralSpecReadiness?: EpicBehavioralSpecReadinessReport;
  readonly behavioralSpecStaleness?: EpicBehavioralSpecStalenessReport;
  readonly latestArchitectureFoundation?: EpicArchitectureFoundationRevision;
  readonly architectureFoundationReadiness?: ArchitectureFoundationReadinessReport;
  readonly architectureFoundationStaleness?: ArchitectureFoundationStalenessReport;
  readonly latestSeedEvidence?: GreenfieldSeedEvidence;
  readonly latestSharedSolutionDesign?: EpicSharedSolutionDesignRevision;
  readonly sharedSolutionDesignReadiness?: SharedSolutionDesignReadinessReport;
  readonly sharedSolutionDesignStaleness?: SharedSolutionDesignStalenessReport;
  readonly latestDesignBrief?: EpicDesignBriefRevision;
  readonly latestVisualIntentContract?: EpicVisualIntentContractRevision;
  readonly visualIntentContractLiveReport?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly openFindingsCount: number;
    readonly unverifiedVisualClaimsCount: number;
    readonly readinessBlockerMessages: readonly string[];
  };
  readonly latestConditionalArtifactPlan?: EpicConditionalArtifactPlanRevision;
  readonly conditionalArtifactPlanLiveReport?: {
    readonly exists: boolean;
    readonly isApproved: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationFailureCount: number;
    readonly conflictCount: number;
    readonly unresolvedDiscoveryCount: number;
    readonly externalDesignInvalidCount: number;
    readonly readinessBlockerMessages: readonly string[];
  };
  readonly latestStorySet?: EpicStorySetRevision;
  readonly storySetLiveReport?: EpicStorySetReadinessResult;
  readonly latestIndependentReview?: EpicIndependentReview;
  readonly independentReviewLiveReport?: IndependentReviewReadinessResult;
  readonly latestAcceptanceContract?: EpicAcceptanceContractRevision;
  readonly acceptanceContractLiveReport?: {
    readonly exists: boolean;
    readonly isValid: boolean;
    readonly isStale: boolean;
    readonly staleReasons: readonly string[];
    readonly validationErrors: readonly string[];
    readonly missingTerminalDeps: boolean;
    readonly finalIntegrationStoryInvalid: boolean;
    readonly uncoveredVisualRequirementsCount: number;
  };
  readonly candidateDigestManifest?: CandidateDigestManifest;
  readonly approvalEvaluation?: EpicCandidateApprovalEvaluation;
  readonly approvalHistory?: readonly EpicCandidateApprovalRecord[];
}

export class GetEpicCompilationCandidateUseCase {
  private readonly inFlightDetails = new Map<string, Promise<EpicCompilationCandidateDetail>>();

  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async listCandidates(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly EpicCompilationCandidate[]> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    this.authz.authorize(input.actor, 'product:manage');
    return this.epicCompilationRepo.listCandidates(productId, initiativeId);
  }

  async getCandidateDetail(input: {
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<EpicCompilationCandidateDetail> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const coalescingKey = `${productId}:${initiativeId}:${candidateId}`;
    const existingInFlight = this.inFlightDetails.get(coalescingKey);
    if (existingInFlight) {
      return existingInFlight;
    }

    const promise = this.computeCandidateDetail(productId, initiativeId, candidateId).finally(
      () => {
        if (this.inFlightDetails.get(coalescingKey) === promise) {
          this.inFlightDetails.delete(coalescingKey);
        }
      }
    );
    this.inFlightDetails.set(coalescingKey, promise);
    return promise;
  }

  private async computeCandidateDetail(
    productId: ReturnType<typeof createProductId>,
    initiativeId: ReturnType<typeof createInitiativeId>,
    candidateId: ReturnType<typeof createEpicCompilationCandidateId>
  ): Promise<EpicCompilationCandidateDetail> {
    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const job = await this.jobRepo.getJob(candidate.jobId, productId);
    if (!job) {
      throw new BackgroundJobNotFoundError(candidate.jobId);
    }

    const attempts = await this.jobRepo.listJobAttempts(job.id, productId);
    const now = nowInstant();
    const hasAcceptanceContract = Boolean(
      await this.epicCompilationRepo.getLatestAcceptanceContractRevision(candidate.id, productId)
    );
    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      jobRepo: this.jobRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
      requireWholeEpicArtifacts: hasAcceptanceContract,
      now
    });

    const latestSpec = await this.epicCompilationRepo.getLatestBehavioralSpecRevision(
      candidate.id,
      productId
    );
    let behavioralSpecReadiness: EpicBehavioralSpecReadinessReport | undefined;
    let behavioralSpecStaleness: EpicBehavioralSpecStalenessReport | undefined;
    let displayedLatestSpec: EpicBehavioralSpecRevision | undefined = latestSpec;
    if (latestSpec) {
      const liveSpecInputs = await loadBehavioralSpecLiveInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        jobRepo: this.jobRepo,
        epicCompilationRepo: this.epicCompilationRepo
      });
      const reports = evaluateBehavioralSpecLiveReports({
        spec: latestSpec,
        live: liveSpecInputs
      });
      behavioralSpecReadiness = reports.readiness;
      behavioralSpecStaleness = reports.staleness;
      if (reports.staleness.isStale && latestSpec.status !== 'SUPERSEDED') {
        displayedLatestSpec = Object.freeze({ ...latestSpec, status: 'STALE' as const });
      }
    }

    const latestFoundation = await this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
      candidate.id,
      productId
    );
    let architectureFoundationReadiness: ArchitectureFoundationReadinessReport | undefined;
    let architectureFoundationStaleness: ArchitectureFoundationStalenessReport | undefined;
    let displayedLatestFoundation: EpicArchitectureFoundationRevision | undefined =
      latestFoundation;
    if (latestFoundation) {
      const liveFoundationInputs = await loadArchitectureFoundationLiveInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        ...(this.architecturePolicyRepo
          ? { architecturePolicyRepo: this.architecturePolicyRepo }
          : {}),
        jobRepo: this.jobRepo,
        now: nowInstant()
      });
      const fReports = evaluateArchitectureFoundationLiveReports({
        revision: latestFoundation,
        live: liveFoundationInputs
      });
      architectureFoundationReadiness = fReports.readiness;
      architectureFoundationStaleness = fReports.staleness;
      if (fReports.staleness.isStale && latestFoundation.status !== 'SUPERSEDED') {
        displayedLatestFoundation = Object.freeze({
          ...latestFoundation,
          status: 'STALE' as const,
          staleReasons: fReports.staleness.reasons.map((r) => r.message)
        });
      }
    }

    const latestSeedEvidence = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
      candidateId: candidate.id,
      productId,
      ...(candidate.inputManifest.target.repositoryId
        ? { repositoryId: candidate.inputManifest.target.repositoryId }
        : {})
    });

    const latestDesign = await this.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
      candidate.id,
      productId
    );
    let sharedSolutionDesignReadiness: SharedSolutionDesignReadinessReport | undefined;
    let sharedSolutionDesignStaleness: SharedSolutionDesignStalenessReport | undefined;
    let displayedLatestDesign: EpicSharedSolutionDesignRevision | undefined = latestDesign;
    if (latestDesign) {
      const liveDesignInputs = await loadSharedSolutionDesignLiveInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        ...(this.architecturePolicyRepo
          ? { architecturePolicyRepo: this.architecturePolicyRepo }
          : {}),
        now: nowInstant()
      });
      const dReports = evaluateSharedSolutionDesignLiveReports({
        revision: latestDesign,
        live: liveDesignInputs
      });
      sharedSolutionDesignReadiness = dReports.readiness;
      sharedSolutionDesignStaleness = dReports.staleness;
      if (dReports.staleness.isStale && latestDesign.status !== 'SUPERSEDED') {
        displayedLatestDesign = Object.freeze({
          ...latestDesign,
          status: 'STALE' as const
        });
      }
    }

    const [latestDesignBrief, latestVisualContract, latestConditionalArtifactPlan, latestStorySet] =
      await Promise.all([
        this.epicCompilationRepo.getLatestDesignBriefRevision(candidate.id, productId),
        this.epicCompilationRepo.getLatestVisualIntentContractRevision(candidate.id, productId),
        this.epicCompilationRepo.getLatestConditionalArtifactPlanRevision(candidate.id, productId),
        this.epicCompilationRepo.getLatestStorySetRevision(candidate.id, productId)
      ]);
    let displayedLatestVisualContract = latestVisualContract;
    let visualIntentContractLiveReport: EpicCompilationCandidateDetail['visualIntentContractLiveReport'];
    if (latestVisualContract) {
      const vState = await resolveVisualIntentContractLiveState({
        candidate,
        contract: latestVisualContract,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        ...(this.architecturePolicyRepo
          ? { architecturePolicyRepo: this.architecturePolicyRepo }
          : {})
      });
      if (vState.staleness.isStale && latestVisualContract.status !== 'SUPERSEDED') {
        displayedLatestVisualContract = Object.freeze({
          ...latestVisualContract,
          status: 'STALE' as const
        });
      }
      visualIntentContractLiveReport = {
        exists: true,
        isApproved: displayedLatestVisualContract!.status === 'APPROVED',
        isStale: vState.staleness.isStale,
        staleReasons: vState.staleness.staleReasons,
        openFindingsCount: vState.liveInputs.openBlockingFindingsCount,
        unverifiedVisualClaimsCount:
          displayedLatestVisualContract!.reconciliationSummary.unverifiedVisualClaims.length,
        readinessBlockerMessages: vState.readiness.blockerMessages
      };
    }

    let displayedLatestConditionalArtifactPlan = latestConditionalArtifactPlan;
    let conditionalArtifactPlanLiveReport: EpicCompilationCandidateDetail['conditionalArtifactPlanLiveReport'];
    if (latestConditionalArtifactPlan) {
      const cState = await resolveConditionalArtifactPlanLiveState({
        candidate,
        plan: latestConditionalArtifactPlan,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo
      });
      if (cState.staleness.isStale && latestConditionalArtifactPlan.status !== 'SUPERSEDED') {
        displayedLatestConditionalArtifactPlan = Object.freeze({
          ...latestConditionalArtifactPlan,
          status: 'STALE' as const
        });
      }
      conditionalArtifactPlanLiveReport = {
        exists: true,
        isApproved: displayedLatestConditionalArtifactPlan!.status === 'APPROVED',
        isStale: cState.staleness.isStale,
        staleReasons: cState.staleness.reasons,
        validationFailureCount: cState.readiness.validationFailureCount,
        conflictCount: cState.readiness.conflictCount,
        unresolvedDiscoveryCount: cState.readiness.unresolvedDiscoveryCount,
        externalDesignInvalidCount: cState.readiness.externalDesignInvalidCount,
        readinessBlockerMessages: cState.readiness.blockers
      };
    }

    let displayedLatestStorySet = latestStorySet;
    let storySetLiveReport: EpicStorySetReadinessResult | undefined;
    if (latestStorySet) {
      const sState = await resolveStorySetLiveState({
        candidate,
        storySet: latestStorySet,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        ...(this.architecturePolicyRepo
          ? { architecturePolicyRepo: this.architecturePolicyRepo }
          : {})
      });
      if (sState.staleness.isStale && latestStorySet.status !== 'SUPERSEDED') {
        displayedLatestStorySet = Object.freeze({
          ...latestStorySet,
          status: 'STALE' as const,
          staleReasons:
            latestStorySet.staleReasons.length > 0
              ? latestStorySet.staleReasons
              : sState.staleness.staleReasons
        });
      }
      storySetLiveReport = sState.readiness;
    }

    const latestIndependentReview = await this.epicCompilationRepo.getLatestIndependentReview(
      candidate.id,
      candidate.productId
    );
    let independentReviewLiveReport: IndependentReviewReadinessResult | undefined;
    if (latestIndependentReview) {
      const rState = await resolveIndependentReviewLiveState({
        candidate,
        review: latestIndependentReview,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        ...(this.architecturePolicyRepo
          ? { architecturePolicyRepo: this.architecturePolicyRepo }
          : {})
      });
      independentReviewLiveReport = rState.readiness;
    }

    const invalidatedStages = candidate.stages
      .filter((s) => s.status === 'invalidated')
      .map((s) => s.stageKey);

    const [acceptanceLiveInputs, approvalHistory] = await Promise.all([
      loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        ...(this.architecturePolicyRepo
          ? { architecturePolicyRepo: this.architecturePolicyRepo }
          : {}),
        now
      }),
      this.epicCompilationRepo.listCandidateApprovals(candidate.id, candidate.productId)
    ]);

    const latestAcceptanceContract = acceptanceLiveInputs.latestAcceptanceContract;
    let acceptanceContractLiveReport:
      EpicCompilationCandidateDetail['acceptanceContractLiveReport'] | undefined;
    let candidateDigestManifest: CandidateDigestManifest | undefined;
    let liveCandidateDigest: string | undefined = candidate.candidateDigest;

    if (latestAcceptanceContract) {
      const acState = resolveAcceptanceContractLiveState({
        contract: latestAcceptanceContract,
        live: acceptanceLiveInputs
      });
      acceptanceContractLiveReport = {
        exists: true,
        isValid: acState.validation.isValid,
        isStale: acState.staleness.isStale,
        staleReasons: acState.staleness.reasons,
        validationErrors: acState.validation.issues.map((i) => i.message),
        missingTerminalDeps: acState.validation.issues.some(
          (i) => i.code === 'FINAL_INTEGRATION_MISSING_TERMINAL_DEPENDENCY'
        ),
        finalIntegrationStoryInvalid: acState.validation.issues.some(
          (i) =>
            i.code.startsWith('FINAL_STORY_') ||
            i.code.startsWith('FINAL_INTEGRATION_') ||
            i.code === 'COMBINED_STORY_GRAPH_INVALID'
        ),
        uncoveredVisualRequirementsCount:
          acState.validation.uncoveredVisualScreens.length +
          acState.validation.uncoveredVisualStates.length
      };
      const digestResult = buildLiveCandidateDigestManifest({
        live: acceptanceLiveInputs,
        acceptanceContract: latestAcceptanceContract
      });
      if (digestResult) {
        candidateDigestManifest = digestResult.manifest;
        liveCandidateDigest = digestResult.candidateDigest;
      }
    }

    const approvalEvaluation = evaluateEpicCandidateApprovalStatus({
      candidate,
      liveReadiness,
      liveCandidateDigest,
      latestApproval: approvalHistory[0],
      evaluatedAt: now
    });

    const projectedApprovalStatus =
      approvalEvaluation.disposition === 'STALE_APPROVAL' ||
      approvalEvaluation.disposition === 'REVOKED'
        ? ('stale' as const)
        : approvalEvaluation.disposition === 'APPROVED'
          ? ('approved' as const)
          : candidate.approvalStatus;
    const projectedStaleReason =
      projectedApprovalStatus === 'stale'
        ? (candidate.approvalStaleReason ??
          (approvalEvaluation.staleReasons.length > 0
            ? approvalEvaluation.staleReasons.join('; ')
            : undefined))
        : undefined;

    return {
      candidate: Object.freeze({
        ...candidate,
        approvalStatus: projectedApprovalStatus,
        ...(projectedStaleReason ? { approvalStaleReason: projectedStaleReason } : {}),
        ...(liveCandidateDigest ? { candidateDigest: liveCandidateDigest } : {}),
        readiness: liveReadiness
      }),
      job,
      attempts,
      invalidatedStages,
      ...(displayedLatestSpec ? { latestBehavioralSpec: displayedLatestSpec } : {}),
      ...(behavioralSpecReadiness ? { behavioralSpecReadiness } : {}),
      ...(behavioralSpecStaleness ? { behavioralSpecStaleness } : {}),
      ...(displayedLatestFoundation
        ? { latestArchitectureFoundation: displayedLatestFoundation }
        : {}),
      ...(architectureFoundationReadiness ? { architectureFoundationReadiness } : {}),
      ...(architectureFoundationStaleness ? { architectureFoundationStaleness } : {}),
      ...(latestSeedEvidence ? { latestSeedEvidence } : {}),
      ...(displayedLatestDesign ? { latestSharedSolutionDesign: displayedLatestDesign } : {}),
      ...(sharedSolutionDesignReadiness ? { sharedSolutionDesignReadiness } : {}),
      ...(sharedSolutionDesignStaleness ? { sharedSolutionDesignStaleness } : {}),
      ...(latestDesignBrief ? { latestDesignBrief } : {}),
      ...(displayedLatestVisualContract
        ? { latestVisualIntentContract: displayedLatestVisualContract }
        : {}),
      ...(visualIntentContractLiveReport ? { visualIntentContractLiveReport } : {}),
      ...(displayedLatestConditionalArtifactPlan
        ? { latestConditionalArtifactPlan: displayedLatestConditionalArtifactPlan }
        : {}),
      ...(conditionalArtifactPlanLiveReport ? { conditionalArtifactPlanLiveReport } : {}),
      ...(displayedLatestStorySet ? { latestStorySet: displayedLatestStorySet } : {}),
      ...(storySetLiveReport ? { storySetLiveReport } : {}),
      ...(latestIndependentReview ? { latestIndependentReview } : {}),
      ...(independentReviewLiveReport ? { independentReviewLiveReport } : {}),
      ...(latestAcceptanceContract ? { latestAcceptanceContract } : {}),
      ...(acceptanceContractLiveReport ? { acceptanceContractLiveReport } : {}),
      ...(candidateDigestManifest ? { candidateDigestManifest } : {}),
      approvalEvaluation,
      approvalHistory
    };
  }
}
