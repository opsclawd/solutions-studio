import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  assertRemediationAuthorityGuard,
  computeReviewInputDigest,
  computeSliceInputDigest,
  computeStorySetCoverageReport,
  createEpicIndependentReview,
  createEpicIndependentReviewId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createInitiativeScope,
  createStory,
  DEFAULT_MAX_EPIC_REMEDIATION_ATTEMPTS,
  EPIC_REVIEW_FINDING_CATEGORIES,
  EPIC_REVIEW_FINDING_MATERIALITIES,
  EPIC_REVIEW_FINDING_SEVERITIES,
  EPIC_REMEDIATION_ELIGIBILITIES,
  EpicCompilationCandidateNotFoundError,
  EpicIndependentReviewValidationError,
  EpicStorySetNotFoundError,
  escalateEpicIndependentReview,
  evaluateConvergenceAndEscalation,
  MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP,
  now as nowInstant,
  recordRemediationAndReReview,
  runDeterministicEpicReview,
  validateEpicStorySet,
  type ArchitecturePolicyException,
  type ArchitecturePolicyRevision,
  type AuthenticatedActor,
  type CreateEpicReviewFindingInput,
  type EpicArchitectureFoundationRevision,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicIndependentReview,
  type EpicRemediationOperation,
  type EpicReviewFindingCategory,
  type EpicReviewFindingEvidence,
  type EpicReviewPinnedInputs,
  type EpicReviewVisualEvidenceMode,
  type EpicSharedSolutionDesignRevision,
  type EpicStorySetRevision,
  type EpicStorySliceSpec,
  type EpicVisualIntentContractRevision,
  type IndependentReviewReadinessResult,
  type InitiativeId,
  type Instant,
  type ProductId,
  type RequirementRevisionId,
  type StagedCompiledStory,
  type StoryId,
  type VisualInspectionRecordId
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IOperationalLogger } from '../../ports/observability/index.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  StructuredGenerationExhaustedError,
  StructuredGenerationRunner
} from '../../generation/index.js';
import { resolveIndependentReviewLiveState } from './resolveIndependentReviewLiveState.js';
import { resolveStorySetLiveState } from './resolveStorySetLiveState.js';

export interface RunIndependentEpicReviewOutput {
  readonly review: EpicIndependentReview;
  readonly liveReport: IndependentReviewReadinessResult;
  readonly reusedExisting: boolean;
  readonly latestStorySet?: EpicStorySetRevision;
}

const SemanticReviewFindingEvidenceSchema = z
  .object({
    artifactKind: z.string().optional(),
    artifactId: z.string().optional(),
    fieldPath: z.string().optional(),
    excerpt: z.string().optional(),
    visualInspectionRecordId: z.string().optional(),
    confirmedObservationId: z.string().optional(),
    designAssetContentHash: z.string().optional()
  })
  .passthrough();

const SemanticReviewFindingSchema = z
  .object({
    category: z.enum(EPIC_REVIEW_FINDING_CATEGORIES),
    ruleCode: z.string().optional(),
    severity: z.enum(EPIC_REVIEW_FINDING_SEVERITIES),
    materiality: z.enum(EPIC_REVIEW_FINDING_MATERIALITIES),
    remediationEligibility: z.enum(EPIC_REMEDIATION_ELIGIBILITIES),
    title: z.string().trim().min(1),
    description: z.string().optional(),
    recommendedAction: z.string().optional(),
    visualEvidenceMode: z
      .enum(['visual-observation', 'visual-inference', 'not-applicable'])
      .optional(),
    targetStoryIds: z.array(z.string()).optional(),
    targetSliceKeys: z.array(z.string()).optional(),
    targetRequirementRevisionIds: z.array(z.string()).optional(),
    targetScreenIds: z.array(z.string()).optional(),
    targetPolicyRuleKeys: z.array(z.string()).optional(),
    evidence: z.array(SemanticReviewFindingEvidenceSchema).optional()
  })
  .passthrough();

const SemanticReviewResponseSchema = z
  .object({
    findings: z.array(SemanticReviewFindingSchema)
  })
  .passthrough();

type SemanticReviewResponsePayload = z.infer<typeof SemanticReviewResponseSchema>;

export class RunIndependentEpicReviewUseCase {
  private readonly structuredRunner: StructuredGenerationRunner;

  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly generationGateway: IGenerationGateway,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly operationalLogger?: IOperationalLogger
  ) {
    this.structuredRunner = new StructuredGenerationRunner(
      this.generationGateway,
      this.operationalLogger
    );
  }

  async execute(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly forceRerun?: boolean;
    readonly maxRemediationAttempts?: number;
    readonly idempotencyKey?: string;
    readonly actor: AuthenticatedActor;
  }): Promise<RunIndependentEpicReviewOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    const maxRemediationAttempts =
      input.maxRemediationAttempts ?? DEFAULT_MAX_EPIC_REMEDIATION_ATTEMPTS;
    if (
      !Number.isInteger(maxRemediationAttempts) ||
      maxRemediationAttempts < 0 ||
      maxRemediationAttempts > MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP
    ) {
      throw new EpicIndependentReviewValidationError(
        `maxRemediationAttempts must be an integer between 0 and ${MAX_EPIC_REMEDIATION_ATTEMPTS_HARD_CAP}`
      );
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const latestStorySet = await this.epicCompilationRepo.getLatestStorySetRevision(
      candidate.id,
      candidate.productId
    );
    if (!latestStorySet) {
      throw new EpicStorySetNotFoundError(candidate.id, candidate.productId);
    }

    if (input.idempotencyKey && !input.forceRerun) {
      const byKey = await this.epicCompilationRepo.findIndependentReviewByIdempotencyKey(
        candidate.id,
        candidate.productId,
        input.idempotencyKey
      );
      if (byKey) {
        const liveState = await resolveIndependentReviewLiveState({
          candidate,
          review: byKey,
          requirementsRepo: this.requirementsRepo,
          epicCompilationRepo: this.epicCompilationRepo,
          architecturePolicyRepo: this.architecturePolicyRepo
        });
        return {
          review: byKey,
          liveReport: liveState.readiness,
          reusedExisting: true,
          latestStorySet
        };
      }
    }

    const [
      storySetLive,
      latestBehavioralSpec,
      latestFoundation,
      latestSharedDesign,
      latestVisualContract,
      confirmedObservations,
      visualInspectionRecords,
      existingReviews
    ] = await Promise.all([
      resolveStorySetLiveState({
        candidate,
        storySet: latestStorySet,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo
      }),
      this.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
      this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.getLatestVisualIntentContractRevision(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.listCandidateConfirmedDesignObservations(
        candidate.id,
        candidate.productId
      ),
      this.epicCompilationRepo.listVisualInspectionRecords(candidate.id, candidate.productId),
      this.epicCompilationRepo.listIndependentReviews(candidate.id, candidate.productId)
    ]);

    const pinnedVisualInspectionRecordIds: VisualInspectionRecordId[] = visualInspectionRecords
      .filter((r) => Boolean(r.consent))
      .map((r) => r.id);
    const pinnedConfirmedObservationIds: string[] = confirmedObservations.map(
      (o) => o.observationId
    );

    const pinnedInputs: EpicReviewPinnedInputs = {
      approvedBaselineId: latestStorySet.pinnedInputs.approvedBaselineId,
      approvedBaselineDigest: latestStorySet.pinnedInputs.approvedBaselineDigest,
      inScopeRequirementRevisionIds: latestStorySet.pinnedInputs.inScopeRequirementRevisionIds,
      behavioralSpecRevisionId: latestStorySet.pinnedInputs.behavioralSpecRevisionId,
      behavioralSpecDigest: latestStorySet.pinnedInputs.behavioralSpecDigest,
      architecturePolicyRevisionId: latestStorySet.pinnedInputs.architecturePolicyRevisionId,
      architecturePolicyDigest: latestStorySet.pinnedInputs.architecturePolicyDigest,
      effectivePolicyDigest: latestStorySet.pinnedInputs.effectivePolicyDigest,
      architectureFoundationRevisionId:
        latestStorySet.pinnedInputs.architectureFoundationRevisionId,
      architectureFoundationDigest: latestStorySet.pinnedInputs.architectureFoundationDigest,
      sharedSolutionDesignRevisionId: latestStorySet.pinnedInputs.sharedSolutionDesignRevisionId,
      sharedSolutionDesignDigest: latestStorySet.pinnedInputs.sharedSolutionDesignDigest,
      visualIntentContractRevisionId: latestStorySet.pinnedInputs.visualIntentContractRevisionId,
      visualIntentContractDigest: latestStorySet.pinnedInputs.visualIntentContractDigest,
      conditionalArtifactPlanRevisionId:
        latestStorySet.pinnedInputs.conditionalArtifactPlanRevisionId,
      conditionalArtifactPlanDigest: latestStorySet.pinnedInputs.conditionalArtifactPlanDigest,
      designBranchMode: latestStorySet.pinnedInputs.designBranchMode,
      designRequired: latestStorySet.pinnedInputs.designRequired,
      repositorySnapshotId: latestStorySet.pinnedInputs.repositorySnapshotId,
      repositoryCommitSha: latestStorySet.pinnedInputs.repositoryCommitSha
    };

    const reviewInputDigest = computeReviewInputDigest({
      storySetRevisionId: latestStorySet.id,
      storySetContentDigest: latestStorySet.storySetContentDigest,
      pinnedInputs,
      pinnedVisualInspectionRecordIds,
      pinnedConfirmedObservationIds
    });

    const visualIntentContractStale = storySetLive.staleness.staleReasons.some((r) =>
      r.toLowerCase().includes('visual')
    );

    if (!input.forceRerun) {
      const existingByDigest = await this.epicCompilationRepo.findIndependentReviewByInputDigest(
        candidate.id,
        candidate.productId,
        latestStorySet.id,
        reviewInputDigest
      );
      const blockedOnlyByNowApprovedDesignArtifact =
        Boolean(existingByDigest) &&
        existingByDigest!.status !== 'PASSED' &&
        existingByDigest!.findings.some(
          (f) => f.status === 'open' && f.ruleCode === 'DET_INVALID_REQUIRED_DESIGN_ARTIFACT'
        ) &&
        latestVisualContract?.status === 'APPROVED' &&
        !visualIntentContractStale;
      if (existingByDigest && !blockedOnlyByNowApprovedDesignArtifact) {
        const liveState = await resolveIndependentReviewLiveState({
          candidate,
          review: existingByDigest,
          requirementsRepo: this.requirementsRepo,
          epicCompilationRepo: this.epicCompilationRepo,
          architecturePolicyRepo: this.architecturePolicyRepo
        });
        return {
          review: existingByDigest,
          liveReport: liveState.readiness,
          reusedExisting: true,
          latestStorySet
        };
      }
    }

    const nextReviewNumber =
      existingReviews.reduce((max, r) => Math.max(max, r.reviewNumber), 0) + 1;
    const reviewId = createEpicIndependentReviewId(`eir-${randomUUID()}`);
    const now = nowInstant();

    // Initial fresh independent review attempt (attempt 1)
    const initialAttemptEval = await this.executeSingleReviewAttempt({
      candidate,
      storySet: latestStorySet,
      pinnedInputs,
      pinnedVisualInspectionRecordIds: new Set(pinnedVisualInspectionRecordIds),
      pinnedConfirmedObservationIds: new Set(pinnedConfirmedObservationIds),
      effectivePolicy: storySetLive.effectivePolicy,
      activePolicyExceptions: storySetLive.activePolicyExceptions,
      architectureFoundation: latestFoundation,
      sharedSolutionDesign: latestSharedDesign,
      visualIntentContract: latestVisualContract,
      visualIntentContractStale,
      behavioralSpecSummary: latestBehavioralSpec?.id,
      attemptNumber: 1,
      evaluatedAt: now
    });

    let review = createEpicIndependentReview({
      id: reviewId,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      scope: createInitiativeScope(candidate.productId, candidate.initiativeId),
      reviewNumber: nextReviewNumber,
      supersedesReviewId: existingReviews[0]?.id,
      idempotencyKey: input.idempotencyKey,
      storySetId: latestStorySet.storySetId,
      storySetRevisionId: latestStorySet.id,
      storySetContentDigest: latestStorySet.storySetContentDigest,
      pinnedInputs,
      pinnedVisualInspectionRecordIds,
      pinnedConfirmedObservationIds,
      maxRemediationAttempts,
      initialAttempt: {
        attemptId: `era-${randomUUID()}`,
        freshInvocationMarker: initialAttemptEval.freshInvocationMarker,
        provider: initialAttemptEval.provider,
        model: initialAttemptEval.model,
        executedAt: now
      },
      initialFindings: initialAttemptEval.findings,
      createdBy: input.actor.id,
      createdAt: now
    });

    review = await this.epicCompilationRepo.createIndependentReview(review);

    // Bounded remediation loop
    let currentStorySet = latestStorySet;
    let currentAttemptCount = 0;

    while (
      review.status === 'BLOCKED_FINDINGS' &&
      currentAttemptCount < review.maxRemediationAttempts
    ) {
      const openBlocking = review.findings.filter(
        (f) => f.status === 'open' && f.severity === 'blocking'
      );
      const autoRemediable = openBlocking.filter(
        (f) => f.remediationEligibility === 'auto-remediable-in-scope'
      );
      if (autoRemediable.length === 0) {
        break;
      }

      currentAttemptCount += 1;
      const previousBlockingFingerprints = openBlocking.map((f) => f.fingerprint);
      const targetedFingerprints = autoRemediable.map((f) => f.fingerprint);

      const remediationResult = await this.applyBoundedRemediation({
        candidate,
        sourceStorySet: currentStorySet,
        targetedFindings: autoRemediable,
        pinnedInputs,
        effectivePolicy: storySetLive.effectivePolicy,
        activePolicyExceptions: storySetLive.activePolicyExceptions,
        architectureFoundation: latestFoundation,
        sharedSolutionDesign: latestSharedDesign,
        visualIntentContract: latestVisualContract,
        evaluatedAt: nowInstant()
      });

      if (!remediationResult.applied) {
        review = escalateEpicIndependentReview({
          review,
          reason: 'nonconvergent-repeated-findings',
          summary:
            'No automated bounded remediation operations apply to the remaining blocking findings; escalating to founder review.',
          linkedFindings: autoRemediable,
          convergenceStatus: 'nonconvergent-repeated-findings',
          updatedAt: nowInstant()
        });
        review = await this.epicCompilationRepo.updateIndependentReview({
          reviewId: review.id,
          productId: candidate.productId,
          updatedReview: review
        });
        break;
      }

      assertRemediationAuthorityGuard({
        sourceStorySet: currentStorySet,
        remediatedStorySet: remediationResult.remediatedStorySet,
        pinnedInputs
      });

      const persistedSuccessor = await this.epicCompilationRepo.createStorySetRevision(
        remediationResult.remediatedStorySet
      );
      currentStorySet = persistedSuccessor;

      const reReviewNow = nowInstant();
      const reReviewEval = await this.executeSingleReviewAttempt({
        candidate,
        storySet: currentStorySet,
        pinnedInputs,
        pinnedVisualInspectionRecordIds: new Set(pinnedVisualInspectionRecordIds),
        pinnedConfirmedObservationIds: new Set(pinnedConfirmedObservationIds),
        effectivePolicy: storySetLive.effectivePolicy,
        activePolicyExceptions: storySetLive.activePolicyExceptions,
        architectureFoundation: latestFoundation,
        sharedSolutionDesign: latestSharedDesign,
        visualIntentContract: latestVisualContract,
        visualIntentContractStale: storySetLive.staleness.staleReasons.some((r) =>
          r.toLowerCase().includes('visual')
        ),
        behavioralSpecSummary: latestBehavioralSpec?.id,
        attemptNumber: review.reviewAttempts.length + 1,
        evaluatedAt: reReviewNow
      });

      // Compute hypothetical post-re-review findings for convergence evaluation
      const nextReviewDraft = recordRemediationAndReReview({
        review,
        remediation: {
          remediationAttemptId: `erem-${randomUUID()}`,
          sourceStorySetRevisionId: remediationResult.sourceStorySetRevisionId,
          targetStorySetRevisionId: currentStorySet.id,
          targetStorySetContentDigest: currentStorySet.storySetContentDigest,
          targetedFindingFingerprints: targetedFingerprints,
          operations: remediationResult.operations,
          provider: remediationResult.provider,
          model: remediationResult.model,
          executedAt: remediationResult.executedAt
        },
        reReview: {
          attemptId: `era-${randomUUID()}`,
          freshInvocationMarker: reReviewEval.freshInvocationMarker,
          provider: reReviewEval.provider,
          model: reReviewEval.model,
          executedAt: reReviewNow,
          findings: reReviewEval.findings
        },
        convergenceDecision: {
          status: 'BLOCKED_FINDINGS',
          convergenceStatus: 'in-progress'
        }
      });

      const convergence = evaluateConvergenceAndEscalation({
        previousBlockingFingerprints,
        targetedFingerprints,
        currentFindings: nextReviewDraft.findings,
        remediationAttemptsUsed: currentAttemptCount,
        maxRemediationAttempts: review.maxRemediationAttempts
      });

      review = recordRemediationAndReReview({
        review,
        remediation: {
          remediationAttemptId:
            nextReviewDraft.remediationAttempts[nextReviewDraft.remediationAttempts.length - 1]!.id,
          sourceStorySetRevisionId: remediationResult.sourceStorySetRevisionId,
          targetStorySetRevisionId: currentStorySet.id,
          targetStorySetContentDigest: currentStorySet.storySetContentDigest,
          targetedFindingFingerprints: targetedFingerprints,
          operations: remediationResult.operations,
          provider: remediationResult.provider,
          model: remediationResult.model,
          executedAt: remediationResult.executedAt
        },
        reReview: {
          attemptId: nextReviewDraft.reviewAttempts[nextReviewDraft.reviewAttempts.length - 1]!.id,
          freshInvocationMarker: reReviewEval.freshInvocationMarker,
          provider: reReviewEval.provider,
          model: reReviewEval.model,
          executedAt: reReviewNow,
          findings: reReviewEval.findings
        },
        convergenceDecision: {
          status: convergence.status,
          convergenceStatus: convergence.convergenceStatus,
          newEscalations: convergence.newEscalations
        }
      });

      review = await this.epicCompilationRepo.updateIndependentReview({
        reviewId: review.id,
        productId: candidate.productId,
        updatedReview: review
      });

      if (!convergence.shouldContinueRemediation) {
        break;
      }
    }

    if (currentStorySet.id !== latestStorySet.id && candidate.approvalStatus === 'approved') {
      await this.epicCompilationRepo.invalidateCandidateApproval({
        candidateId: candidate.id,
        productId: candidate.productId,
        staleReason: `Bounded remediation produced new story set revision '${currentStorySet.id}'`,
        now: nowInstant()
      });
    }

    const finalLive = await resolveIndependentReviewLiveState({
      candidate,
      review,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo
    });

    return {
      review,
      liveReport: finalLive.readiness,
      reusedExisting: false,
      latestStorySet: currentStorySet
    };
  }

  private async executeSingleReviewAttempt(params: {
    readonly candidate: EpicCompilationCandidate;
    readonly storySet: EpicStorySetRevision;
    readonly pinnedInputs: EpicReviewPinnedInputs;
    readonly pinnedVisualInspectionRecordIds: ReadonlySet<string>;
    readonly pinnedConfirmedObservationIds: ReadonlySet<string>;
    readonly effectivePolicy?: ArchitecturePolicyRevision;
    readonly activePolicyExceptions: readonly ArchitecturePolicyException[];
    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
    readonly visualIntentContract?: EpicVisualIntentContractRevision;
    readonly visualIntentContractStale: boolean;
    readonly behavioralSpecSummary?: string;
    readonly attemptNumber: number;
    readonly evaluatedAt: Instant;
  }): Promise<{
    readonly freshInvocationMarker: string;
    readonly provider?: string;
    readonly model?: string;
    readonly findings: readonly CreateEpicReviewFindingInput[];
  }> {
    const detResult = runDeterministicEpicReview({
      storySet: params.storySet,
      inScopeRequirementRevisionIds: params.pinnedInputs.inScopeRequirementRevisionIds,
      architecturePolicy: params.effectivePolicy,
      activePolicyExceptions: params.activePolicyExceptions,
      architectureFoundation: params.architectureFoundation,
      sharedSolutionDesign: params.sharedSolutionDesign,
      visualIntentContract: params.visualIntentContract,
      visualIntentContractStale: params.visualIntentContractStale,
      designBranchMode: params.pinnedInputs.designBranchMode,
      designRequired: params.pinnedInputs.designRequired,
      attemptNumber: params.attemptNumber,
      evaluatedAt: params.evaluatedAt
    });

    const freshInvocationMarker = `fresh-review-${randomUUID()}`;
    const prompt = [
      'EPIC_INDEPENDENT_REVIEW_V1',
      `freshInvocationMarker: ${freshInvocationMarker}`,
      'generatorVerdictExcluded: true',
      `candidateId: ${params.candidate.id}`,
      `storySetRevisionId: ${params.storySet.id}`,
      `storySetContentDigest: ${params.storySet.storySetContentDigest}`,
      `approvedBaselineId: ${params.pinnedInputs.approvedBaselineId}`,
      `inScopeRequirementRevisionIds: ${params.pinnedInputs.inScopeRequirementRevisionIds.join(', ')}`,
      `behavioralSpecRevisionId: ${params.behavioralSpecSummary ?? 'none'}`,
      `architecturePolicyRevisionId: ${params.effectivePolicy?.id ?? 'none'}`,
      `architectureFoundationRevisionId: ${params.architectureFoundation?.id ?? 'none'}`,
      `visualIntentContractRevisionId: ${params.visualIntentContract?.id ?? 'none'}`,
      `pinnedVisualInspectionRecordIds: ${[...params.pinnedVisualInspectionRecordIds].join(', ')}`,
      `pinnedConfirmedObservationIds: ${[...params.pinnedConfirmedObservationIds].join(', ')}`,
      `sharedSolutionDesignBoundaries: ${
        params.sharedSolutionDesign
          ? params.sharedSolutionDesign.sharedBoundaries
              .map((b) => `${b.boundaryKey} (${b.name})`)
              .join(', ')
          : 'none'
      }`,
      `slices: ${JSON.stringify(
        params.storySet.decompositionPlan.slices.map((s) => ({
          sliceKey: s.sliceKey,
          storyId: s.storyId,
          title: s.title,
          sliceKind: s.sliceKind,
          objective: s.objective,
          requirementRevisionIds: s.requirementRevisionIds,
          prerequisiteSliceKeys: s.prerequisiteSliceKeys
        }))
      )}`,
      '',
      'Return ONLY a valid JSON object: {"findings": [...]}. Return {"findings": []} if no genuine semantic defects exist.',
      'Each finding object must use exact allowed enum values:',
      `  category: ${EPIC_REVIEW_FINDING_CATEGORIES.join(' | ')}`,
      `  severity: ${EPIC_REVIEW_FINDING_SEVERITIES.join(' | ')}`,
      `  materiality: ${EPIC_REVIEW_FINDING_MATERIALITIES.join(' | ')}`,
      `  remediationEligibility: ${EPIC_REMEDIATION_ELIGIBILITIES.join(' | ')}`,
      '  visualEvidenceMode: visual-observation | visual-inference | not-applicable',
      '  title, description, affectedSliceKeys[], affectedStoryIds[], evidence: [{artifactKind, artifactId, excerpt, visualInspectionRecordId?, confirmedObservationId?}]'
    ].join('\n');

    let semanticFindings: CreateEpicReviewFindingInput[] = [];
    let provider: string | undefined;
    let model: string | undefined;

    try {
      const runResult = await this.structuredRunner.run({
        operation: 'epic-independent-review',
        prompt,
        systemPrompt:
          'You are an independent whole-epic reviewer. Do not rely on generator verdicts. Return JSON {"findings": [...]} distinguishing visual-observation (only with pinned visualInspectionRecordId/confirmedObservationId) from visual-inference and not-applicable.',
        maxRepairAttempts: 1,
        repairHints: [
          `Allowed category values: ${EPIC_REVIEW_FINDING_CATEGORIES.join(', ')}`,
          `Allowed severity values: ${EPIC_REVIEW_FINDING_SEVERITIES.join(', ')}`,
          `Allowed materiality values: ${EPIC_REVIEW_FINDING_MATERIALITIES.join(', ')}`,
          `Allowed remediationEligibility values: ${EPIC_REMEDIATION_ELIGIBILITIES.join(', ')}`
        ],
        schema: SemanticReviewResponseSchema
      });
      if (runResult.status === 'ok') {
        provider = runResult.metadata?.provider;
        model = runResult.metadata?.model;
        semanticFindings = this.buildSemanticFindings({
          parsed: runResult.data,
          storySetId: params.storySet.id,
          attemptNumber: params.attemptNumber,
          pinnedVisualInspectionRecordIds: params.pinnedVisualInspectionRecordIds,
          pinnedConfirmedObservationIds: params.pinnedConfirmedObservationIds
        });
      }
    } catch (err) {
      if (err instanceof StructuredGenerationExhaustedError) {
        // Degrade explicitly without fabricating blocking findings when semantic review
        // output remains invalid after repair retry.
        semanticFindings = [];
      } else {
        throw err;
      }
    }

    return {
      freshInvocationMarker,
      provider,
      model,
      findings: [...detResult.findings, ...semanticFindings]
    };
  }

  private buildSemanticFindings(params: {
    readonly parsed: SemanticReviewResponsePayload;
    readonly storySetId: string;
    readonly attemptNumber: number;
    readonly pinnedVisualInspectionRecordIds: ReadonlySet<string>;
    readonly pinnedConfirmedObservationIds: ReadonlySet<string>;
  }): CreateEpicReviewFindingInput[] {
    const out: CreateEpicReviewFindingInput[] = [];
    for (const raw of params.parsed.findings) {
      const category = raw.category;
      const severity = raw.severity;
      const materiality = raw.materiality;
      const remediationEligibility = raw.remediationEligibility;

      const evidenceList: EpicReviewFindingEvidence[] = Array.isArray(raw.evidence)
        ? raw.evidence.map((ev) => ({
            artifactKind: ev.artifactKind?.trim() || 'epic-story-set',
            artifactId: ev.artifactId?.trim() || params.storySetId,
            ...(ev.fieldPath ? { fieldPath: ev.fieldPath.trim() } : {}),
            excerpt: ev.excerpt?.trim() || raw.description?.trim() || raw.title!.trim(),
            ...(ev.visualInspectionRecordId
              ? {
                  visualInspectionRecordId: ev.visualInspectionRecordId as VisualInspectionRecordId
                }
              : {}),
            ...(ev.confirmedObservationId
              ? { confirmedObservationId: ev.confirmedObservationId }
              : {}),
            ...(ev.designAssetContentHash
              ? { designAssetContentHash: ev.designAssetContentHash }
              : {})
          }))
        : [
            {
              artifactKind: 'epic-story-set',
              artifactId: params.storySetId,
              excerpt: raw.description?.trim() || raw.title.trim()
            }
          ];

      const hasVerifiedPinnedVisualRef = evidenceList.some(
        (ev) =>
          (ev.visualInspectionRecordId &&
            params.pinnedVisualInspectionRecordIds.has(ev.visualInspectionRecordId)) ||
          (ev.confirmedObservationId &&
            params.pinnedConfirmedObservationIds.has(ev.confirmedObservationId))
      );

      let visualEvidenceMode: EpicReviewVisualEvidenceMode = 'not-applicable';
      if (raw.visualEvidenceMode === 'visual-observation') {
        visualEvidenceMode = hasVerifiedPinnedVisualRef ? 'visual-observation' : 'visual-inference';
      } else if (raw.visualEvidenceMode === 'visual-inference') {
        visualEvidenceMode = 'visual-inference';
      }

      out.push({
        category,
        origin: 'semantic-review',
        visualEvidenceMode,
        ruleCode: raw.ruleCode?.trim() || `SEM_${category.toUpperCase().replace(/-/g, '_')}`,
        severity,
        materiality,
        remediationEligibility,
        title: raw.title.trim(),
        description: raw.description?.trim() || raw.title.trim(),
        evidence: evidenceList,
        targetStoryIds: (raw.targetStoryIds ?? []) as StoryId[],
        targetSliceKeys: raw.targetSliceKeys ?? [],
        targetRequirementRevisionIds: (raw.targetRequirementRevisionIds ??
          []) as RequirementRevisionId[],
        targetScreenIds: raw.targetScreenIds ?? [],
        targetPolicyRuleKeys: raw.targetPolicyRuleKeys ?? [],
        recommendedAction:
          raw.recommendedAction?.trim() ||
          'Review and resolve the semantic finding within approved authority.',
        attemptNumber: params.attemptNumber
      });
    }

    return out;
  }

  private async applyBoundedRemediation(params: {
    readonly candidate: EpicCompilationCandidate;
    readonly sourceStorySet: EpicStorySetRevision;
    readonly targetedFindings: readonly {
      readonly fingerprint: string;
      readonly category: EpicReviewFindingCategory;
      readonly ruleCode: string;
      readonly targetSliceKeys: readonly string[];
      readonly targetStoryIds: readonly StoryId[];
      readonly description: string;
    }[];
    readonly pinnedInputs: EpicReviewPinnedInputs;
    readonly effectivePolicy?: ArchitecturePolicyRevision;
    readonly activePolicyExceptions: readonly ArchitecturePolicyException[];
    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
    readonly visualIntentContract?: EpicVisualIntentContractRevision;
    readonly evaluatedAt: Instant;
  }): Promise<
    | { readonly applied: false }
    | {
        readonly applied: true;
        readonly sourceStorySetRevisionId: EpicStorySetRevision['id'];
        readonly remediatedStorySet: EpicStorySetRevision;
        readonly operations: readonly EpicRemediationOperation[];
        readonly provider?: string;
        readonly model?: string;
        readonly executedAt: Instant;
      }
  > {
    const operations: EpicRemediationOperation[] = [];
    const slices: EpicStorySliceSpec[] = params.sourceStorySet.decompositionPlan.slices.map(
      (s) => ({
        ...s,
        prerequisiteSliceKeys: [...s.prerequisiteSliceKeys],
        prerequisiteStoryIds: [...s.prerequisiteStoryIds]
      })
    );
    const stagedStories: StagedCompiledStory[] = params.sourceStorySet.stagedStories.map((st) => ({
      ...st
    }));

    const foundationSlice = slices.find((s) => s.sliceKind === 'foundation');

    for (const finding of params.targetedFindings) {
      for (const sliceKey of finding.targetSliceKeys) {
        const sliceIdx = slices.findIndex((s) => s.sliceKey === sliceKey);
        const stagedIdx = stagedStories.findIndex((st) => st.sliceKey === sliceKey);
        if (sliceIdx === -1 || stagedIdx === -1) continue;
        const slice = slices[sliceIdx]!;
        const staged = stagedStories[stagedIdx]!;

        if (finding.category === 'missing-foundation-prerequisite' && foundationSlice) {
          if (!slice.prerequisiteSliceKeys.includes(foundationSlice.sliceKey)) {
            slices[sliceIdx] = {
              ...slice,
              prerequisiteSliceKeys: [...slice.prerequisiteSliceKeys, foundationSlice.sliceKey],
              prerequisiteStoryIds: slice.prerequisiteStoryIds.includes(foundationSlice.storyId)
                ? slice.prerequisiteStoryIds
                : [...slice.prerequisiteStoryIds, foundationSlice.storyId]
            };
          }
          if (staged.story) {
            const deps = staged.story.dependencies ?? [];
            const nextDeps = deps.includes(foundationSlice.storyId)
              ? deps
              : [...deps, foundationSlice.storyId];
            const prevRich = staged.story.richSpecification;
            const nextRich = prevRich
              ? {
                  ...prevRich,
                  prerequisiteLinks: prevRich.prerequisiteLinks.some(
                    (l) => l.storyId === foundationSlice.storyId
                  )
                    ? prevRich.prerequisiteLinks
                    : [
                        ...prevRich.prerequisiteLinks,
                        {
                          storyId: foundationSlice.storyId,
                          dependencyKind: 'domain-foundation' as const,
                          rationale: `Depends on foundation slice '${foundationSlice.sliceKey}'`
                        }
                      ]
                }
              : undefined;
            const nextStory = createStory({
              ...staged.story,
              dependencies: nextDeps,
              ...(nextRich ? { richSpecification: nextRich } : {})
            });
            stagedStories[stagedIdx] = {
              ...staged,
              story: nextStory,
              normativeContentHash: nextStory.normativeContentHash
            };
          }
          operations.push({
            operationKind: 'add-foundation-prerequisite',
            targetSliceKey: slice.sliceKey,
            targetStoryId: slice.storyId,
            description: `Added foundation prerequisite '${foundationSlice.sliceKey}'`,
            findingFingerprints: [finding.fingerprint]
          });
        } else if (finding.category === 'missing-exact-design-ref' && params.visualIntentContract) {
          const vic = params.visualIntentContract;
          const firstScreen = vic.screens[0];
          const firstHash = firstScreen?.sourceReferences[0]?.contentHash ?? vic.screensDigest;
          slices[sliceIdx] = {
            ...slice,
            uiDesignRefs: {
              visualIntentContractRevisionId: vic.id,
              visualIntentContractDigest: vic.contractContentDigest,
              designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
              screenRefs:
                slice.uiDesignRefs && slice.uiDesignRefs.screenRefs.length > 0
                  ? slice.uiDesignRefs.screenRefs.map((sr) => ({
                      ...sr,
                      assetHashes: sr.assetHashes.length > 0 ? sr.assetHashes : [firstHash]
                    }))
                  : firstScreen
                    ? [
                        {
                          screenId: firstScreen.screenId,
                          coveredStates: firstScreen.states.map((st) => st.stateLabel),
                          assetHashes: [firstHash]
                        }
                      ]
                    : [],
              sharedComponentTokenRuleKeys:
                slice.uiDesignRefs?.sharedComponentTokenRuleKeys ??
                vic.componentAndTokenRules.rules.map((r) => r.ruleKey)
            }
          };
          operations.push({
            operationKind: 'populate-design-ref',
            targetSliceKey: slice.sliceKey,
            targetStoryId: slice.storyId,
            description: `Populated exact visualIntentContractRevisionId '${vic.id}' and digest`,
            findingFingerprints: [finding.fingerprint]
          });
        } else if (
          finding.category === 'missing-boundary-ac' &&
          staged.story &&
          slice.architectureTraceability
        ) {
          const trace = slice.architectureTraceability;
          const prevRich = staged.story.richSpecification;
          if (prevRich) {
            const nextStory = createStory({
              ...staged.story,
              richSpecification: {
                ...prevRich,
                architectureAc: {
                  policyRevisionId: trace.policyRevisionId,
                  policyDigest: trace.policyDigest,
                  layerScope:
                    trace.layerScope.length > 0 ? trace.layerScope : ['domain', 'application'],
                  requiredInvariantIds: trace.requiredInvariantIds,
                  allowedInteractionContractKeys: trace.allowedInteractionContractKeys,
                  adrKeys: trace.adrKeys,
                  appliedExceptionRefs: [],
                  normativeRules: prevRich.architectureAc?.normativeRules.length
                    ? prevRich.architectureAc.normativeRules
                    : [
                        {
                          ruleKey: trace.requiredPolicyRuleKeys[0] ?? 'ARCH-BOUNDARY-1',
                          normativeText:
                            'Enforce domain/application layer boundaries and pinned policy constraints',
                          verificationMechanism: 'pnpm boundaries'
                        }
                      ],
                  verificationCommandsOrTests: prevRich.architectureAc?.verificationCommandsOrTests
                    .length
                    ? prevRich.architectureAc.verificationCommandsOrTests
                    : [
                        {
                          kind: 'boundary-check' as const,
                          target: 'pnpm boundaries',
                          description: 'Zero layer dependency violations'
                        }
                      ],
                  storyAdditionalWork: prevRich.architectureAc?.storyAdditionalWork ?? []
                }
              }
            });
            stagedStories[stagedIdx] = {
              ...staged,
              story: nextStory,
              normativeContentHash: nextStory.normativeContentHash
            };
            operations.push({
              operationKind: 'add-boundary-ac',
              targetSliceKey: slice.sliceKey,
              targetStoryId: slice.storyId,
              description:
                'Populated architectureAc boundary rules and verification checks from pinned policy',
              findingFingerprints: [finding.fingerprint]
            });
          }
        } else if (finding.category === 'scope-creep' && staged.story) {
          const cleanedAc = staged.story.acceptanceCriteria.map((ac) =>
            ac
              .replace(/```[\s\S]*?```/g, '[removed-code-block]')
              .replace(
                /(?:apps|packages|src)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|jsx|sql)/gi,
                '[component]'
              )
          );
          const cleanedGherkin = staged.story.gherkinText
            .replace(/```[\s\S]*?```/g, '[removed-code-block]')
            .replace(
              /(?:apps|packages|src)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|jsx|sql)/gi,
              '[component]'
            );
          const nextStory = createStory({
            ...staged.story,
            acceptanceCriteria: cleanedAc,
            gherkinText: cleanedGherkin
          });
          stagedStories[stagedIdx] = {
            ...staged,
            story: nextStory,
            normativeContentHash: nextStory.normativeContentHash
          };
          operations.push({
            operationKind: 'strip-scope-creep',
            targetSliceKey: slice.sliceKey,
            targetStoryId: slice.storyId,
            description: 'Removed code blocks and file paths from story planning text',
            findingFingerprints: [finding.fingerprint]
          });
        }
      }
    }

    if (operations.length === 0) {
      return { applied: false };
    }

    const updatedPlan = {
      ...params.sourceStorySet.decompositionPlan,
      slices
    };
    const slicesByKey = new Map(slices.map((s) => [s.sliceKey, s]));
    const updatedStagedStories = stagedStories.map((staged) => {
      const slice = slicesByKey.get(staged.sliceKey);
      return slice
        ? {
            ...staged,
            sliceInputDigest: computeSliceInputDigest(slice, params.sourceStorySet.pinnedInputs)
          }
        : staged;
    });
    const coverageReport = computeStorySetCoverageReport(
      params.pinnedInputs.inScopeRequirementRevisionIds,
      updatedPlan,
      params.visualIntentContract
    );

    const successorId = createEpicStorySetRevisionId(`essr-${randomUUID()}`);
    const nextStorySetBase = {
      id: successorId,
      storySetId: params.sourceStorySet.storySetId,
      productId: params.sourceStorySet.productId,
      initiativeId: params.sourceStorySet.initiativeId,
      candidateId: params.sourceStorySet.candidateId,
      revisionNumber: params.sourceStorySet.revisionNumber + 1,
      supersedesRevisionId: params.sourceStorySet.id,
      status: 'READY_FOR_APPROVAL' as const,
      authorityClassification: 'proposed-story-set' as const,
      promotionStatus: 'staged' as const,
      pinnedInputs: params.sourceStorySet.pinnedInputs,
      decompositionPlan: updatedPlan,
      stagedStories: updatedStagedStories,
      coverageReport,
      validationReport: validateEpicStorySet(
        {
          pinnedInputs: params.sourceStorySet.pinnedInputs,
          decompositionPlan: updatedPlan,
          stagedStories: updatedStagedStories
        },
        {
          inScopeRequirementRevisionIds: params.pinnedInputs.inScopeRequirementRevisionIds,
          architecturePolicy: params.effectivePolicy,
          activePolicyExceptions: params.activePolicyExceptions,
          architectureFoundation: params.architectureFoundation,
          sharedSolutionDesign: params.sharedSolutionDesign,
          visualIntentContract: params.visualIntentContract,
          designBranchMode: params.pinnedInputs.designBranchMode,
          validatedAt: params.evaluatedAt
        }
      ),
      createdAt: params.evaluatedAt,
      updatedAt: params.evaluatedAt
    };

    const remediatedStorySet = createEpicStorySetRevision(nextStorySetBase);
    return {
      applied: true,
      sourceStorySetRevisionId: params.sourceStorySet.id,
      remediatedStorySet,
      operations,
      executedAt: params.evaluatedAt
    };
  }
}
