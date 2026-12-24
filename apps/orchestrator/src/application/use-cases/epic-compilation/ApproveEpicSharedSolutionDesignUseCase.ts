import {
  createEpicCompilationCandidateId,
  createEpicSharedSolutionDesignRevision,
  createEpicSharedSolutionDesignRevisionId,
  createInitiativeId,
  createProductId,
  EpicCompilationCandidateNotFoundError,
  EpicSharedSolutionDesignApprovalBlockedError,
  EpicSharedSolutionDesignNotFoundError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicSharedSolutionDesignRevision,
  type SharedSolutionDesignReadinessReport,
  type SharedSolutionDesignStalenessReport
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';
import {
  evaluateSharedSolutionDesignLiveReports,
  loadSharedSolutionDesignLiveInputs
} from './resolveSharedSolutionDesignLiveState.js';

export interface ApproveEpicSharedSolutionDesignInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly actor: AuthenticatedActor;
  readonly rationale: string;
}

export interface ApproveEpicSharedSolutionDesignResult {
  readonly designRevision: EpicSharedSolutionDesignRevision;
  readonly readiness: SharedSolutionDesignReadinessReport;
  readonly staleness: SharedSolutionDesignStalenessReport;
  readonly candidate?: EpicCompilationCandidate;
}

export class ApproveEpicSharedSolutionDesignUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(
    input: ApproveEpicSharedSolutionDesignInput
  ): Promise<ApproveEpicSharedSolutionDesignResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicSharedSolutionDesignRevisionId(input.revisionId);

    this.authz.authorize(input.actor, 'requirements:reconcile');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError('approve epic shared solution design');
    }

    const rationale = input.rationale.trim();
    if (!rationale) {
      throw new EpicSharedSolutionDesignApprovalBlockedError(revisionId, [
        'Approval rationale is required'
      ]);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const current = await this.epicCompilationRepo.getSharedSolutionDesignRevision(
      revisionId,
      productId
    );
    if (!current || current.candidateId !== candidate.id) {
      throw new EpicSharedSolutionDesignNotFoundError(revisionId, productId);
    }

    const now = nowInstant();
    const live = await loadSharedSolutionDesignLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now
    });

    const reports = evaluateSharedSolutionDesignLiveReports({
      revision: current,
      live
    });

    if (!reports.readiness.isReadyForApproval) {
      throw new EpicSharedSolutionDesignApprovalBlockedError(
        revisionId,
        reports.readiness.blockers
      );
    }

    const approvedRevision = createEpicSharedSolutionDesignRevision({
      id: current.id,
      designId: current.designId,
      productId: current.productId,
      initiativeId: current.initiativeId,
      candidateId: current.candidateId,
      revisionNumber: current.revisionNumber,
      ...(current.supersedesRevisionId
        ? { supersedesRevisionId: current.supersedesRevisionId }
        : {}),
      status: 'APPROVED',
      authorityClassification: 'founder-approved-shared-design',
      pinnedInputs: current.pinnedInputs,
      rationaleSummary: current.rationaleSummary,
      sharedBoundaries: current.sharedBoundaries,
      integrationContracts: current.integrationContracts,
      migrationConstraints: current.migrationConstraints,
      securityConstraints: current.securityConstraints,
      uiDesignConstraints: current.uiDesignConstraints,
      designDecisions: current.designDecisions,
      assumptions: current.assumptions,
      architectureConflicts: current.architectureConflicts,
      untrustedEvidenceCitations: current.untrustedEvidenceCitations,
      deferredToSdlc: current.deferredToSdlc,
      approvalRecord: {
        approvedBy: input.actor.id,
        actorType: 'human',
        approvedAt: now,
        rationale,
        pinnedContentDigest: current.contentDigest
      },
      createdBy: current.createdBy,
      createdAt: current.createdAt
    });

    const persisted = await this.epicCompilationRepo.approveSharedSolutionDesignRevision({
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
        ? liveReadiness.status === 'execution-ready'
          ? ('compiled-ready' as const)
          : liveReadiness.status === 'planning-only'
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
      designRevision: persisted,
      readiness: reports.readiness,
      staleness: reports.staleness,
      candidate: updatedCandidate
    };
  }
}
