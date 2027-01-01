import { createHash } from 'node:crypto';
import {
  approveEpicStorySetRevision,
  createInitiativeScope,
  EpicCompilationCandidateNotFoundError,
  EpicStorySetApprovalBlockedError,
  EpicStorySetNotFoundError,
  now as nowInstant,
  resolveCompiledLifecycleStatus,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicStorySetReadinessResult,
  type EpicStorySetRevision,
  type EpicStorySetRevisionId,
  type InitiativeId,
  type ProductId,
  type StoryId
} from '@solutions-studio/domain';
import type { ProjectionMetadataDto } from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type {
  IRequirementsRepository,
  ProjectionRecord,
  PromoteStorySetAtomicItem,
  StoryRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';

export interface ApproveEpicStorySetOutput {
  readonly storySetRevision: EpicStorySetRevision;
  readonly liveReport: EpicStorySetReadinessResult;
  readonly promotedStoryIds: readonly StoryId[];
  readonly candidate?: EpicCompilationCandidate;
}

export class ApproveEpicStorySetUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly revisionId: EpicStorySetRevisionId;
    readonly expectedStorySetContentDigest: string;
    readonly rationale?: string;
    readonly actor: AuthenticatedActor;
  }): Promise<ApproveEpicStorySetOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const revision = await this.epicCompilationRepo.getStorySetRevision(
      input.revisionId,
      input.productId
    );
    if (
      !revision ||
      revision.candidateId !== input.candidateId ||
      revision.initiativeId !== input.initiativeId
    ) {
      throw new EpicStorySetNotFoundError(input.revisionId, input.productId);
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      revision.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(revision.candidateId, input.productId);
    }

    const liveState = await resolveStorySetLiveState({
      candidate,
      storySet: revision,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    if (liveState.staleness.isStale) {
      throw new EpicStorySetApprovalBlockedError(revision.id, liveState.staleness.staleReasons);
    }

    const latestReview = await this.epicCompilationRepo.getLatestIndependentReview(
      candidate.id,
      candidate.productId
    );
    if (
      latestReview &&
      (latestReview.finalStorySetRevisionId === revision.id ||
        latestReview.initialStorySetRevisionId === revision.id) &&
      latestReview.status !== 'PASSED'
    ) {
      const openBlocking = latestReview.findings.filter(
        (f) => f.status === 'open' && f.severity === 'blocking'
      );
      const openEscalations = latestReview.escalations.filter(
        (e) => e.status !== 'resolved-accepted'
      );
      throw new EpicStorySetApprovalBlockedError(revision.id, [
        `Independent epic review '${latestReview.id}' is in status '${latestReview.status}' (${openBlocking.length} open blocking finding(s), ${openEscalations.length} unresolved escalation(s))`
      ]);
    }

    const approvedRevision = approveEpicStorySetRevision({
      revision,
      actor: input.actor,
      expectedStorySetContentDigest: input.expectedStorySetContentDigest,
      approvedAt: nowInstant(),
      rationale: input.rationale
    });

    const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);
    const baselineId = revision.pinnedInputs.approvedBaselineId;
    const promoteItems: PromoteStorySetAtomicItem[] = [];

    for (const staged of revision.stagedStories) {
      if (!staged.story) {
        throw new EpicStorySetApprovalBlockedError(revision.id, [
          `Staged story '${staged.storyId}' is missing story payload`
        ]);
      }
      const domainStory = staged.story;
      const contentHash =
        staged.contentHash ?? createHash('sha256').update(domainStory.gherkinText).digest('hex');

      const metadata: ProjectionMetadataDto = {
        baselineId,
        requirementRevisionIds: [...domainStory.requirementRevisionIds],
        policyConstraintRevisionIds: domainStory.policyConstraintRevisionIds
          ? [...domainStory.policyConstraintRevisionIds]
          : undefined,
        engineeringDecisionIds:
          staged.declaredEngineeringDecisionIds.length > 0
            ? [...staged.declaredEngineeringDecisionIds]
            : undefined,
        artifactType: 'stories',
        declaredProvenance: {
          baselineId: staged.declaredBaselineId ?? baselineId,
          requirementRevisionIds: [...staged.declaredRequirementRevisionIds],
          policyConstraintRevisionIds:
            staged.declaredPolicyConstraintRevisionIds.length > 0
              ? [...staged.declaredPolicyConstraintRevisionIds]
              : undefined,
          engineeringDecisionIds:
            staged.declaredEngineeringDecisionIds.length > 0
              ? [...staged.declaredEngineeringDecisionIds]
              : undefined
        },
        configuredExecution: {
          provider: staged.provider ?? 'story-set-compiler',
          model: staged.model,
          artifactType: 'stories'
        },
        measuredVerification: {
          repairsNeeded: staged.repairsNeeded,
          attemptCount: staged.attemptCount,
          contentHash,
          verifiedAt: staged.verifiedAt ?? approvedRevision.updatedAt
        }
      };

      const normativeContentHash = staged.normativeContentHash ?? domainStory.normativeContentHash;
      const storyRecord: StoryRecord = {
        id: domainStory.id,
        baselineId: domainStory.baselineId,
        projectionId: staged.projectionId,
        title: domainStory.title,
        narrative: domainStory.narrative,
        requirementRevisionIds: domainStory.requirementRevisionIds,
        policyConstraintRevisionIds: domainStory.policyConstraintRevisionIds,
        scenarios: domainStory.scenarios,
        acceptanceCriteria: domainStory.acceptanceCriteria,
        gherkinText: domainStory.gherkinText,
        metadata,
        dependencies: domainStory.dependencies,
        ...(domainStory.richSpecification
          ? { richSpecification: domainStory.richSpecification }
          : {}),
        ...(normativeContentHash ? { normativeContentHash } : {}),
        createdAt: domainStory.createdAt,
        scope
      };

      const projectionRecord: ProjectionRecord = {
        id: staged.projectionId,
        baselineId,
        requirementRevisionIds: [...domainStory.requirementRevisionIds],
        policyConstraintRevisionIds: domainStory.policyConstraintRevisionIds,
        engineeringDecisionIds:
          staged.declaredEngineeringDecisionIds.length > 0
            ? [...staged.declaredEngineeringDecisionIds]
            : undefined,
        artifactType: 'stories',
        content: domainStory.gherkinText,
        metadata,
        createdAt: domainStory.createdAt,
        scope
      };

      const [existingStory, existingProj] = await Promise.all([
        this.requirementsRepo.getStory(storyRecord.id, scope),
        this.requirementsRepo.getProjectionRecord(projectionRecord.id, scope)
      ]);

      let mode: 'create' | 'update' | 'noop';
      if (!existingStory && !existingProj) {
        mode = 'create';
      } else if (
        existingStory &&
        existingProj &&
        existingStory.metadata?.measuredVerification?.contentHash === contentHash &&
        existingProj.metadata?.measuredVerification?.contentHash === contentHash &&
        (normativeContentHash === undefined ||
          existingStory.normativeContentHash === normativeContentHash)
      ) {
        mode = 'noop';
      } else {
        mode = 'update';
      }

      promoteItems.push({
        story: storyRecord,
        projection: projectionRecord,
        mode,
        expectedStoryVersion: existingStory?.version,
        expectedProjectionVersion: existingProj?.version
      });
    }

    const promoteResult = await this.requirementsRepo.promoteStorySetAtomic({
      baselineId,
      scope,
      items: promoteItems
    });

    const revisionWithSnapshots: EpicStorySetRevision = promoteResult.promotedStorySnapshots
      ? Object.freeze({
          ...approvedRevision,
          promotedStorySnapshots: promoteResult.promotedStorySnapshots
        })
      : approvedRevision;

    const savedRevision = await this.epicCompilationRepo.approveStorySetRevision({
      revisionId: approvedRevision.id,
      productId: input.productId,
      updatedRevision: revisionWithSnapshots
    });

    const postState = await resolveStorySetLiveState({
      candidate,
      storySet: savedRevision,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    const syncNow = nowInstant();
    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now: syncNow
    });

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId: input.productId,
      lifecycleStatus: resolveCompiledLifecycleStatus(candidate.lifecycleStatus, liveReadiness),
      readiness: liveReadiness,
      now: syncNow
    });

    return {
      storySetRevision: savedRevision,
      liveReport: postState.readiness,
      promotedStoryIds: promoteResult.promotedStoryIds,
      candidate: updatedCandidate
    };
  }
}
