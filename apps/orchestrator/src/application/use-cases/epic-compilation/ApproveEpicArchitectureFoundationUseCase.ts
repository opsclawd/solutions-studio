import {
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicArchitectureFoundationApprovalBlockedError,
  EpicArchitectureFoundationNotFoundError,
  EpicCompilationCandidateNotFoundError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type ArchitectureFoundationReadinessReport,
  type ArchitectureFoundationStalenessReport,
  type AuthenticatedActor,
  type EpicArchitectureFoundationRevision,
  type EpicCompilationCandidate
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  evaluateArchitectureFoundationLiveReports,
  loadArchitectureFoundationLiveInputs
} from './resolveArchitectureFoundationLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface ApproveEpicArchitectureFoundationInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly actor: AuthenticatedActor;
  readonly rationale: string;
}

export interface ApproveEpicArchitectureFoundationResult {
  readonly foundationRevision: EpicArchitectureFoundationRevision;
  readonly readiness: ArchitectureFoundationReadinessReport;
  readonly staleness: ArchitectureFoundationStalenessReport;
  readonly candidate?: EpicCompilationCandidate;
}

export class ApproveEpicArchitectureFoundationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(
    input: ApproveEpicArchitectureFoundationInput
  ): Promise<ApproveEpicArchitectureFoundationResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicArchitectureFoundationRevisionId(input.revisionId);

    this.authz.authorize(input.actor, 'requirements:reconcile');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError('approve epic architecture foundation');
    }

    const rationale = input.rationale.trim();
    if (!rationale) {
      throw new EpicArchitectureFoundationApprovalBlockedError(revisionId, [
        'Approval rationale is required'
      ]);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const current = await this.epicCompilationRepo.getArchitectureFoundationRevision(
      revisionId,
      productId
    );
    if (!current || current.candidateId !== candidate.id) {
      throw new EpicArchitectureFoundationNotFoundError(revisionId, productId);
    }

    const now = nowInstant();
    const live = await loadArchitectureFoundationLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      now
    });

    const reports = evaluateArchitectureFoundationLiveReports({
      revision: current,
      live
    });

    if (!reports.readiness.isReadyForApproval) {
      throw new EpicArchitectureFoundationApprovalBlockedError(
        revisionId,
        reports.readiness.blockers
      );
    }

    const approvedRevision = createEpicArchitectureFoundationRevision({
      id: current.id,
      foundationId: current.foundationId,
      productId: current.productId,
      initiativeId: current.initiativeId,
      candidateId: current.candidateId,
      revisionNumber: current.revisionNumber,
      ...(current.supersedesRevisionId
        ? { supersedesRevisionId: current.supersedesRevisionId }
        : {}),
      status: 'APPROVED',
      authorityClassification: 'founder-approved-foundation',
      planningMode: current.planningMode,
      modelingProfile: current.modelingProfile,
      pinnedInputs: current.pinnedInputs,
      rationaleSummary: current.rationaleSummary,
      modelingSizingRationale: current.modelingSizingRationale,
      technologyChoices: current.technologyChoices,
      ubiquitousLanguage: current.ubiquitousLanguage,
      boundedContexts: current.boundedContexts,
      interactionContracts: current.interactionContracts,
      domainModel: current.domainModel,
      layerArchitecture: current.layerArchitecture,
      testStrategy: current.testStrategy,
      adrDrafts: current.adrDrafts,
      ...(current.brownfieldDelta ? { brownfieldDelta: current.brownfieldDelta } : {}),
      bootstrapSpecification: current.bootstrapSpecification,
      foundationWorkPlan: current.foundationWorkPlan,
      approvalRecord: {
        approvedBy: input.actor.id,
        actorType: 'human',
        approvedAt: now,
        rationale,
        pinnedFoundationContentDigest: current.foundationContentDigest
      },
      createdBy: current.createdBy,
      createdAt: current.createdAt
    });

    const persisted = await this.epicCompilationRepo.approveArchitectureFoundationRevision({
      revisionId,
      productId,
      updatedRevision: approvedRevision
    });

    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now
    });

    const nextLifecycle =
      candidate.lifecycleStatus === 'compiled-ready' ||
      candidate.lifecycleStatus === 'compiled-planning-only' ||
      candidate.lifecycleStatus === 'compiled-blocked'
        ? liveReadiness.isExecutionReady
          ? ('compiled-ready' as const)
          : liveReadiness.isPlanningOnly
            ? ('compiled-planning-only' as const)
            : ('compiled-blocked' as const)
        : candidate.lifecycleStatus;

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId,
      lifecycleStatus: nextLifecycle,
      readiness: liveReadiness,
      now
    });

    return {
      foundationRevision: persisted,
      readiness: reports.readiness,
      staleness: reports.staleness,
      candidate: updatedCandidate
    };
  }
}
