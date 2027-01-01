import { createHash } from 'node:crypto';
import {
  approveEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  EpicBehavioralSpecApprovalBlockedError,
  EpicBehavioralSpecAuthorityViolationError,
  EpicBehavioralSpecNotFoundError,
  EpicCompilationCandidateNotFoundError,
  now as nowInstant,
  resolveCompiledLifecycleStatus,
  type AuthenticatedActor,
  type BehavioralSpecBaselineResolution,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type EpicCompilationCandidate,
  type InitiativeScope,
  type RequirementsBaselineId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { CreateRequirementsBaselineUseCase } from '../CreateRequirementsBaselineUseCase.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from './resolveBehavioralSpecLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface ApproveEpicBehavioralSpecInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly rationale: string;
  readonly actor: AuthenticatedActor;
}

export interface ApproveEpicBehavioralSpecOutput {
  readonly specRevision: EpicBehavioralSpecRevision;
  readonly readiness: EpicBehavioralSpecReadinessReport;
  readonly staleness: EpicBehavioralSpecStalenessReport;
  readonly frozenBaselineId: RequirementsBaselineId;
  readonly frozenBaselineDigest: string;
  readonly candidate: EpicCompilationCandidate;
}

export class ApproveEpicBehavioralSpecUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly createRequirementsBaselineUseCase: CreateRequirementsBaselineUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: ApproveEpicBehavioralSpecInput): Promise<ApproveEpicBehavioralSpecOutput> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicBehavioralSpecRevisionId(input.revisionId);

    this.authz.authorize(input.actor, 'requirements:reconcile');
    if (input.actor.actorType !== 'human') {
      throw new EpicBehavioralSpecAuthorityViolationError(
        'Only an authenticated human actor can approve an epic behavioral specification'
      );
    }

    const rationale = input.rationale.trim();
    if (!rationale) {
      throw new EpicBehavioralSpecApprovalBlockedError(revisionId, [
        'Approval rationale must be non-empty'
      ]);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const revision = await this.epicCompilationRepo.getBehavioralSpecRevision(
      revisionId,
      productId
    );
    if (
      !revision ||
      revision.candidateId !== candidateId ||
      revision.initiativeId !== initiativeId
    ) {
      throw new EpicBehavioralSpecNotFoundError(revisionId, productId);
    }
    if (revision.status === 'APPROVED') {
      throw new EpicBehavioralSpecApprovalBlockedError(revisionId, [
        'Specification revision is already approved'
      ]);
    }
    if (revision.status === 'SUPERSEDED') {
      throw new EpicBehavioralSpecApprovalBlockedError(revisionId, [
        'Superseded specification revision cannot be approved'
      ]);
    }

    const live = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const preReports = evaluateBehavioralSpecLiveReports({ spec: revision, live });

    if (!preReports.readiness.isReadyForApproval) {
      throw new EpicBehavioralSpecApprovalBlockedError(
        revisionId,
        preReports.readiness.blockers.map((b) => `${b.code}: ${b.message}`)
      );
    }

    const now = nowInstant();
    const scope: InitiativeScope = { kind: 'initiative', productId, initiativeId };

    let frozenBaselineId: RequirementsBaselineId;
    let frozenBaselineDigest: string;
    let nextBaselineResolution: BehavioralSpecBaselineResolution;

    if (
      revision.baselineResolution.mode === 'reused-existing' &&
      revision.baselineResolution.pinnedBaselineId &&
      revision.baselineResolution.pinnedBaselineDigest
    ) {
      frozenBaselineId = revision.baselineResolution.pinnedBaselineId;
      frozenBaselineDigest = revision.baselineResolution.pinnedBaselineDigest;
      nextBaselineResolution = revision.baselineResolution;
    } else {
      const successor = await this.createRequirementsBaselineUseCase.create({
        scope,
        requirementRevisionIds: revision.pinnedInputs.pinnedRequirementRevisionIds,
        policyConstraintRevisionIds: revision.pinnedInputs.pinnedPolicyConstraintRevisionIds,
        ...(revision.baselineResolution.predecessorBaselineId
          ? {
              supersedesBaselineId: revision.baselineResolution.predecessorBaselineId,
              supersessionRationale: rationale
            }
          : {}),
        createdBy: input.actor.id,
        createdAt: now,
        ...(candidate.inputManifest.sessionId
          ? { sessionId: candidate.inputManifest.sessionId }
          : {})
      });
      frozenBaselineId = successor.id;
      frozenBaselineDigest = createHash('sha256')
        .update(
          JSON.stringify({
            id: successor.id,
            requirementRevisions: successor.requirementRevisions,
            policyConstraintRevisions: successor.policyConstraintRevisions,
            createdAt: successor.createdAt
          })
        )
        .digest('hex');
      nextBaselineResolution = {
        mode: 'successor-frozen',
        pinnedBaselineId: frozenBaselineId,
        pinnedBaselineDigest: frozenBaselineDigest,
        ...(revision.baselineResolution.predecessorBaselineId
          ? { predecessorBaselineId: revision.baselineResolution.predecessorBaselineId }
          : {}),
        rationale: revision.baselineResolution.predecessorBaselineId
          ? `Froze successor baseline '${frozenBaselineId}' superseding '${revision.baselineResolution.predecessorBaselineId}' upon behavioral spec approval.`
          : `Froze initial baseline '${frozenBaselineId}' upon behavioral spec approval.`
      };
    }

    const approvedRevision = approveEpicBehavioralSpecRevision({
      revision,
      actor: {
        id: input.actor.id,
        name: input.actor.name,
        actorType: input.actor.actorType
      },
      rationale,
      baselineResolution: nextBaselineResolution,
      exactBaselineId: frozenBaselineId,
      exactBaselineDigest: frozenBaselineDigest,
      approvedAt: now
    });

    await this.epicCompilationRepo.approveBehavioralSpecRevision({
      revisionId: revision.id,
      productId,
      updatedRevision: approvedRevision
    });

    const syncedCandidate = await this.epicCompilationRepo.updateCandidateBaselinePin({
      candidateId,
      productId,
      approvedBaselineId: frozenBaselineId,
      approvedBaselineDigest: frozenBaselineDigest,
      now
    });

    const postLive = await loadBehavioralSpecLiveInputs({
      candidate: syncedCandidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const postReports = evaluateBehavioralSpecLiveReports({
      spec: approvedRevision,
      live: postLive
    });

    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate: syncedCandidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      jobRepo: this.jobRepo,
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now
    });

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: syncedCandidate.id,
      productId,
      lifecycleStatus: resolveCompiledLifecycleStatus(
        syncedCandidate.lifecycleStatus,
        liveReadiness
      ),
      readiness: liveReadiness,
      now
    });

    return {
      specRevision: approvedRevision,
      readiness: postReports.readiness,
      staleness: postReports.staleness,
      frozenBaselineId,
      frozenBaselineDigest,
      candidate: updatedCandidate
    };
  }
}
