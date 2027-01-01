import { createHash, randomUUID } from 'node:crypto';
import {
  computeCandidateDigest,
  createAuthenticatedActor,
  createEpicCompilationStageOutputId,
  EPIC_COMPILATION_STAGES,
  evaluateDesignBranchPolicy,
  evaluateEpicCompilationReadiness,
  isBlockingCandidateFinding,
  now as nowInstant,
  type BackgroundJob,
  type EpicCompilationCandidate,
  type EpicCompilationStageKey,
  type InitiativeScope,
  type Instant,
  type JobAttemptId,
  type JobResultReference,
  type TypedJobFailure
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import {
  computeArchitectureFoundationReadinessState,
  computeArchitecturePolicyReadinessState,
  computeConditionalArtifactPlanReadinessState,
  computeGreenfieldSeedReadinessState,
  computeIndependentReviewReadinessState,
  computeSharedSolutionDesignReadinessState,
  computeVisualIntentContractReadinessState
} from '../use-cases/epic-compilation/resolveEpicCompilationInputs.js';
import type { CompileEpicBehavioralSpecUseCase } from '../use-cases/epic-compilation/CompileEpicBehavioralSpecUseCase.js';
import type { CompileEpicArchitectureFoundationUseCase } from '../use-cases/epic-compilation/CompileEpicArchitectureFoundationUseCase.js';
import type { CompileEpicSharedSolutionDesignUseCase } from '../use-cases/epic-compilation/CompileEpicSharedSolutionDesignUseCase.js';
import type { CompileEpicConditionalArtifactsUseCase } from '../use-cases/epic-compilation/CompileEpicConditionalArtifactsUseCase.js';
import type { CompileEpicStorySetUseCase } from '../use-cases/epic-compilation/CompileEpicStorySetUseCase.js';
import type { RunIndependentEpicReviewUseCase } from '../use-cases/epic-compilation/RunIndependentEpicReviewUseCase.js';
import { resolveStorySetLiveState } from '../use-cases/epic-compilation/resolveStorySetLiveState.js';
import type { GenerateEpicDesignBriefUseCase } from '../use-cases/epic-compilation/GenerateEpicDesignBriefUseCase.js';
import type { ReconcileEpicDesignUseCase } from '../use-cases/epic-compilation/ReconcileEpicDesignUseCase.js';
import type { CompileEpicAcceptanceContractUseCase } from '../use-cases/epic-compilation/CompileEpicAcceptanceContractUseCase.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from '../use-cases/epic-compilation/resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from '../use-cases/epic-compilation/resolveEpicCompilationInputs.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs
} from '../use-cases/epic-compilation/resolveBehavioralSpecLiveState.js';
import type { GetAuthorityBundleUseCase } from '../use-cases/GetAuthorityBundleUseCase.js';
import type { GetEngineeringHandoffBundleUseCase } from '../use-cases/GetEngineeringHandoffBundleUseCase.js';
import type { GetStoriesUseCase } from '../use-cases/GetStoriesUseCase.js';
import type { ProjectBaselineUseCase } from '../use-cases/ProjectBaselineUseCase.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';

function sha256(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export interface EpicCompilationStagePipelineDeps {
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly jobRepo?: IBackgroundJobRepository;
  readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
  readonly compileEpicSharedSolutionDesignUseCase?: CompileEpicSharedSolutionDesignUseCase;
  readonly compileEpicConditionalArtifactsUseCase?: CompileEpicConditionalArtifactsUseCase;
  readonly compileEpicStorySetUseCase?: CompileEpicStorySetUseCase;
  readonly runIndependentEpicReviewUseCase?: RunIndependentEpicReviewUseCase;
  readonly compileEpicAcceptanceContractUseCase?: CompileEpicAcceptanceContractUseCase;
  readonly generateEpicDesignBriefUseCase?: GenerateEpicDesignBriefUseCase;
  readonly reconcileEpicDesignUseCase?: ReconcileEpicDesignUseCase;
  readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
  readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
  readonly getStoriesUseCase: GetStoriesUseCase;
  readonly projectBaselineUseCase?: ProjectBaselineUseCase;
}

export class EpicCompilationStagePipeline implements IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[] = Object.freeze(
    EPIC_COMPILATION_STAGES.map((s) =>
      Object.freeze({
        stageKey: s.stageKey,
        stageLabel: s.stageLabel,
        stageOrder: s.stageOrder
      })
    )
  );

  constructor(private readonly deps: EpicCompilationStagePipelineDeps) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    context.assertActive();
    const productId = context.job.scope.productId;
    const candidate = await this.deps.epicCompilationRepo.getCandidateByJobId(
      context.job.id,
      productId
    );
    if (!candidate) {
      throw new Error(
        `EpicCompilationCandidate not found for job '${context.job.id}' in product '${productId}'`
      );
    }

    const stageKey = stage.stageKey as EpicCompilationStageKey;
    const stageInputDigest = candidate.inputManifest.stageInputDigests[stageKey];
    const now = nowInstant();

    const initiativeScope: InitiativeScope = {
      kind: 'initiative',
      productId,
      initiativeId: candidate.initiativeId
    };

    // Idempotent reuse of committed stage output for exact same (candidateId, stageKey, stageInputDigest)
    // Check BEFORE markStageRunningFenced so a reused stage is never left stuck in 'running'.
    const existingOutput = await this.deps.epicCompilationRepo.findCommittedStageOutput(
      candidate.id,
      productId,
      stageKey,
      stageInputDigest
    );
    if (
      existingOutput &&
      (existingOutput.status === 'completed' || existingOutput.status === 'skipped')
    ) {
      const syncedCandidate = await this.deps.epicCompilationRepo.commitStageOutputFenced({
        stageOutputId: existingOutput.id,
        candidateId: candidate.id,
        productId,
        initiativeId: candidate.initiativeId,
        attemptId: context.attemptId,
        stageKey,
        stageOrder: stage.stageOrder,
        stageInputDigest,
        outputDigest: existingOutput.outputDigest,
        status: existingOutput.status,
        resultRefs: existingOutput.resultRefs,
        summary: existingOutput.summary,
        now
      });

      if (
        stageKey === 'assemble-handoff-candidate' &&
        syncedCandidate.lifecycleStatus !== 'compiled-ready' &&
        syncedCandidate.lifecycleStatus !== 'compiled-planning-only' &&
        syncedCandidate.lifecycleStatus !== 'compiled-blocked'
      ) {
        return this.finalizeHandoffCandidate(
          syncedCandidate,
          existingOutput.outputDigest,
          initiativeScope,
          context,
          now
        );
      }

      return {
        kind: existingOutput.status === 'skipped' ? 'skipped' : 'completed',
        outputDigest: existingOutput.outputDigest,
        resultRefs: existingOutput.resultRefs,
        summary: `${existingOutput.summary} (reused)`
      };
    }

    // Attempt-fenced mark running
    const runningCandidate = await this.deps.epicCompilationRepo.markStageRunningFenced({
      candidateId: candidate.id,
      productId,
      attemptId: context.attemptId,
      stageKey,
      now
    });

    switch (stageKey) {
      case 'validate-scope-and-inputs':
        return this.runValidateScopeAndInputs(runningCandidate, stage, stageInputDigest, context);

      case 'compile-epic-scope-spec':
        return this.runCompileEpicScopeSpec(
          runningCandidate,
          stage,
          stageInputDigest,
          initiativeScope,
          context
        );

      case 'resolve-architecture-and-foundation':
        return this.runResolveArchitectureAndFoundation(
          runningCandidate,
          stage,
          stageInputDigest,
          context
        );

      case 'resolve-design-branch':
        return this.runResolveDesignBranch(runningCandidate, stage, stageInputDigest, context);

      case 'compile-shared-design-and-artifacts':
        return this.runCompileSharedDesignAndArtifacts(
          runningCandidate,
          stage,
          stageInputDigest,
          initiativeScope,
          context
        );

      case 'decompose-and-verify-story-set':
        return this.runDecomposeAndVerifyStorySet(
          runningCandidate,
          stage,
          stageInputDigest,
          initiativeScope,
          context
        );

      case 'assemble-handoff-candidate':
        return this.runAssembleHandoffCandidate(
          runningCandidate,
          stage,
          stageInputDigest,
          initiativeScope,
          context
        );
    }
  }

  private async commitCompletedStage(input: {
    readonly candidate: EpicCompilationCandidate;
    readonly stage: JobStageDescriptor;
    readonly stageInputDigest: string;
    readonly outputDigest: string;
    readonly resultRefs: readonly JobResultReference[];
    readonly summary: string;
    readonly status?: 'completed' | 'skipped';
    readonly context: JobStageExecutionContext;
  }): Promise<JobStageOutcome> {
    const status = input.status ?? 'completed';
    await this.deps.epicCompilationRepo.commitStageOutputFenced({
      stageOutputId: `ecso-${randomUUID()}` as never,
      candidateId: input.candidate.id,
      productId: input.candidate.productId,
      initiativeId: input.candidate.initiativeId,
      attemptId: input.context.attemptId,
      stageKey: input.stage.stageKey as EpicCompilationStageKey,
      stageOrder: input.stage.stageOrder,
      stageInputDigest: input.stageInputDigest,
      outputDigest: input.outputDigest,
      status,
      resultRefs: input.resultRefs,
      summary: input.summary,
      now: nowInstant()
    });

    return {
      kind: status,
      outputDigest: input.outputDigest,
      resultRefs: input.resultRefs,
      summary: input.summary
    };
  }

  private async runValidateScopeAndInputs(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const product = await this.deps.requirementsRepo.getProduct(candidate.productId);
    if (!product || product.lifecycleState === 'ARCHIVED') {
      throw new Error(`Product '${candidate.productId}' is missing or archived`);
    }
    const initiative = await this.deps.requirementsRepo.getInitiative(
      candidate.initiativeId,
      candidate.productId
    );
    if (!initiative || initiative.lifecycleState === 'ARCHIVED') {
      throw new Error(`Initiative '${candidate.initiativeId}' is missing or archived`);
    }

    const refs: JobResultReference[] = [
      {
        kind: 'epic-compilation-candidate',
        id: candidate.id,
        digest: candidate.inputManifest.inputDigest,
        revision: candidate.candidateVersion
      }
    ];
    if (candidate.inputManifest.contextManifestId) {
      refs.push({
        kind: 'context-manifest',
        id: candidate.inputManifest.contextManifestId,
        ...(candidate.inputManifest.contextManifestHash
          ? { digest: candidate.inputManifest.contextManifestHash }
          : {})
      });
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      productId: product.id,
      initiativeId: initiative.id,
      originKind: candidate.originKind
    });

    return this.commitCompletedStage({
      candidate,
      stage,
      stageInputDigest,
      outputDigest,
      resultRefs: refs,
      summary: `Validated scope for initiative '${initiative.name}' (${candidate.originKind})`,
      context
    });
  }

  private async runCompileEpicScopeSpec(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    scope: InitiativeScope,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const refs: JobResultReference[] = [];
    let authorityDigest = 'no-baseline';

    if (candidate.inputManifest.approvedBaselineId) {
      const baseline = await this.deps.requirementsRepo.getRequirementsBaseline(
        candidate.inputManifest.approvedBaselineId,
        scope
      );
      if (!baseline) {
        throw new Error(
          `Pinned baseline '${candidate.inputManifest.approvedBaselineId}' not found in scope`
        );
      }
      const authorityBundle = await this.deps.getAuthorityBundleUseCase.execute({
        baselineId: baseline.id,
        scope
      });
      authorityDigest = sha256({
        baselineId: baseline.id,
        requirementCount: authorityBundle.requirements.length,
        policyCount: authorityBundle.policyConstraints.length
      });
      refs.push({
        kind: 'baseline',
        id: baseline.id,
        digest: authorityDigest
      });
    }

    let specSummary = candidate.inputManifest.approvedBaselineId
      ? `Bound approved baseline '${candidate.inputManifest.approvedBaselineId}' and authority bundle`
      : 'Compiled unapproved scope spec (baseline approval pending)';
    let specDigest = 'no-spec';

    const target = candidate.inputManifest.target;
    const isUnverifiedBrownfieldTarget =
      target.mode === 'registered-execution' &&
      (!target.repositorySnapshotId ||
        !target.commitSha ||
        !target.repositorySnapshotManifestDigest);

    if (isUnverifiedBrownfieldTarget) {
      specSummary =
        'Deferred behavioral spec compilation (brownfield target missing verified repository snapshot)';
    } else if (this.deps.compileEpicBehavioralSpecUseCase) {
      const existingLatestSpec =
        await this.deps.epicCompilationRepo.getLatestBehavioralSpecRevision(
          candidate.id,
          candidate.productId
        );
      let canReuseApprovedSpec = false;
      if (existingLatestSpec && existingLatestSpec.status === 'APPROVED') {
        const liveSpecInputs = await loadBehavioralSpecLiveInputs({
          candidate,
          requirementsRepo: this.deps.requirementsRepo,
          jobRepo: this.deps.jobRepo,
          epicCompilationRepo: this.deps.epicCompilationRepo
        });
        const reports = evaluateBehavioralSpecLiveReports({
          spec: existingLatestSpec,
          live: liveSpecInputs
        });
        canReuseApprovedSpec = !reports.staleness.isStale;
      }

      if (canReuseApprovedSpec && existingLatestSpec) {
        specDigest = existingLatestSpec.specContentDigest;
        refs.push({
          kind: 'epic-behavioral-spec',
          id: existingLatestSpec.id,
          digest: existingLatestSpec.specContentDigest,
          revision: existingLatestSpec.revisionNumber
        });
        specSummary = `Reused founder-approved behavioral spec rev ${existingLatestSpec.revisionNumber}`;
      } else {
        const pipelineActor = createAuthenticatedActor({
          id: candidate.createdBy,
          name: 'Epic Compilation Pipeline',
          actorType: 'system',
          capabilities: ['product:manage']
        });
        const specResult = await this.deps.compileEpicBehavioralSpecUseCase.execute({
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          candidateId: candidate.id,
          actor: pipelineActor
        });
        specDigest = specResult.specRevision.specContentDigest;
        refs.push({
          kind: 'epic-behavioral-spec',
          id: specResult.specRevision.id,
          digest: specResult.specRevision.specContentDigest,
          revision: specResult.specRevision.revisionNumber
        });
        specSummary = `Compiled behavioral spec rev ${specResult.specRevision.revisionNumber} (${specResult.specRevision.status})`;

        if (specResult.specRevision.status === 'PENDING_DECISIONS') {
          const now = nowInstant();
          const waitingReason = `Behavioral specification '${specResult.specRevision.id}' has unresolved material findings or decisions requiring founder resolution`;
          const outputDigest = sha256({
            stageKey: stage.stageKey,
            stageInputDigest,
            authorityDigest,
            specDigest,
            waiting: 'waiting-for-decision'
          });

          await this.deps.epicCompilationRepo.commitStageOutputFenced({
            stageOutputId: `ecso-${randomUUID()}` as never,
            candidateId: candidate.id,
            productId: candidate.productId,
            initiativeId: candidate.initiativeId,
            attemptId: context.attemptId,
            stageKey: stage.stageKey as EpicCompilationStageKey,
            stageOrder: stage.stageOrder,
            stageInputDigest,
            outputDigest,
            status: 'waiting-for-decision',
            resultRefs: refs,
            summary: waitingReason,
            now
          });

          const readiness = evaluateEpicCompilationReadiness({
            inputManifest: candidate.inputManifest,
            behavioralSpecState: {
              exists: true,
              isApproved: false,
              isStale: specResult.staleness.isStale,
              staleReasons: specResult.staleness.reasons.map((r) => r.message),
              openFindingsCount: specResult.specRevision.linkedFindingIds.length,
              unacceptedAssumptionsCount: specResult.specRevision.assumptions.filter(
                (a) => a.status !== 'accepted-by-founder'
              ).length,
              readinessBlockerMessages: specResult.readiness.blockers.map((b) => b.message)
            },
            evaluatedAt: now
          });

          await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
            candidateId: candidate.id,
            productId: candidate.productId,
            attemptId: context.attemptId,
            lifecycleStatus: 'waiting-for-decision',
            readiness,
            now
          });

          return {
            kind: 'waiting-for-decision',
            outputDigest,
            waitingReason,
            resultRefs: refs,
            summary: waitingReason
          };
        }
      }
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      authorityDigest,
      specDigest,
      pinnedSources: candidate.inputManifest.pinnedSourceRevisions.length,
      pinnedDecisions: candidate.inputManifest.pinnedDecisionRevisions.length
    });

    return this.commitCompletedStage({
      candidate,
      stage,
      stageInputDigest,
      outputDigest,
      resultRefs: refs,
      summary: specSummary,
      context
    });
  }

  private async runResolveArchitectureAndFoundation(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const target = candidate.inputManifest.target;

    if (this.deps.architecturePolicyRepo) {
      const checkNow = nowInstant();
      const policyState = await computeArchitecturePolicyReadinessState({
        architecturePolicyRepo: this.deps.architecturePolicyRepo,
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        target,
        pinnedRef: candidate.inputManifest.architecturePolicyRef,
        now: checkNow
      });

      const policyBlockReasons: string[] = [];
      if (!policyState.hasApprovedPolicy) {
        policyBlockReasons.push(
          'An approved product architecture policy is required before resolving architecture & foundation.'
        );
      }
      if (policyState.isApplicable === false) {
        policyBlockReasons.push(
          ...(policyState.inapplicableMessages ?? [
            'Architecture policy is inapplicable to this target.'
          ])
        );
      }
      if (policyState.isStale) {
        policyBlockReasons.push(
          ...(policyState.staleReasons ?? ['Pinned architecture policy is stale.'])
        );
      }
      if (policyState.hasInvalidOrStaleException) {
        policyBlockReasons.push(
          ...(policyState.exceptionMessages ?? [
            'Scoped architecture policy exception is stale or expired.'
          ])
        );
      }
      if (policyState.hasConflict) {
        policyBlockReasons.push(
          ...(policyState.conflictMessages ?? [
            'Conflicting architecture policy exceptions block compilation.'
          ])
        );
      }

      if (policyBlockReasons.length > 0) {
        const waitingReason = policyBlockReasons.join('; ');
        const outputDigest = sha256({
          stageKey: stage.stageKey,
          stageInputDigest,
          waiting: 'waiting-for-decision',
          waitingReason
        });

        await this.deps.epicCompilationRepo.commitStageOutputFenced({
          stageOutputId: `ecso-${randomUUID()}` as never,
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: context.attemptId,
          stageKey: stage.stageKey as EpicCompilationStageKey,
          stageOrder: stage.stageOrder,
          stageInputDigest,
          outputDigest,
          status: 'waiting-for-decision',
          resultRefs: [],
          summary: waitingReason,
          now: checkNow
        });

        const readiness = evaluateEpicCompilationReadiness({
          inputManifest: candidate.inputManifest,
          architecturePolicyState: policyState,
          evaluatedAt: checkNow
        });

        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
          candidateId: candidate.id,
          productId: candidate.productId,
          attemptId: context.attemptId,
          lifecycleStatus: 'waiting-for-decision',
          readiness,
          now: checkNow
        });

        return {
          kind: 'waiting-for-decision',
          outputDigest,
          waitingReason,
          resultRefs: [],
          summary: waitingReason
        };
      }
    }

    const foundationResultRefs: JobResultReference[] = [];
    let foundationDigest: string | undefined;
    let foundationSummary = '';

    if (
      target.mode === 'registered-execution' &&
      target.architectureOrigin === 'greenfield-seeded' &&
      target.verifiedSeedEvidenceRef
    ) {
      foundationResultRefs.push({
        kind: 'greenfield-seed-evidence',
        id: target.verifiedSeedEvidenceRef.seedEvidenceId,
        digest: target.verifiedSeedEvidenceRef.seedEvidenceDigest,
        label: target.repositorySlug
      });
    } else if (target.mode === 'greenfield-planning-only' && target.seedEvidenceRef) {
      foundationResultRefs.push({
        kind: 'greenfield-seed-evidence',
        id: target.seedEvidenceRef.seedEvidenceId,
        digest: target.seedEvidenceRef.seedEvidenceDigest,
        label: target.prospectiveRepositorySlug
      });
    }

    if (
      this.deps.compileEpicArchitectureFoundationUseCase &&
      candidate.inputManifest.approvedBaselineId &&
      candidate.inputManifest.approvedBaselineDigest
    ) {
      const pipelineActor = createAuthenticatedActor({
        id: candidate.createdBy,
        name: 'Epic Compilation Pipeline',
        actorType: 'system',
        capabilities: ['product:manage']
      });
      const compiledFoundation = await this.deps.compileEpicArchitectureFoundationUseCase.execute({
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        candidateId: candidate.id,
        actor: pipelineActor
      });
      foundationDigest = compiledFoundation.foundationRevision.foundationContentDigest;
      foundationResultRefs.push({
        kind: 'epic-architecture-foundation',
        id: compiledFoundation.foundationRevision.id,
        digest: compiledFoundation.foundationRevision.foundationContentDigest,
        revision: compiledFoundation.foundationRevision.revisionNumber,
        label: compiledFoundation.foundationRevision.planningMode
      });
      foundationSummary = ` | Foundation rev ${compiledFoundation.foundationRevision.revisionNumber} (${compiledFoundation.foundationRevision.status})`;

      if (compiledFoundation.foundationRevision.status === 'PENDING_DECISIONS') {
        const now = nowInstant();
        const waitingReason = `Architecture foundation '${compiledFoundation.foundationRevision.id}' has material policy conflicts or unknown repository evidence requiring founder decision`;
        const outputDigest = sha256({
          stageKey: stage.stageKey,
          stageInputDigest,
          foundationDigest,
          waiting: 'waiting-for-decision'
        });

        await this.deps.epicCompilationRepo.commitStageOutputFenced({
          stageOutputId: `ecso-${randomUUID()}` as never,
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: context.attemptId,
          stageKey: stage.stageKey as EpicCompilationStageKey,
          stageOrder: stage.stageOrder,
          stageInputDigest,
          outputDigest,
          status: 'waiting-for-decision',
          resultRefs: foundationResultRefs,
          summary: waitingReason,
          now
        });

        const readiness = evaluateEpicCompilationReadiness({
          inputManifest: candidate.inputManifest,
          architectureFoundationState: {
            exists: true,
            isApproved: false,
            isStale: compiledFoundation.staleness.isStale,
            staleReasons: compiledFoundation.staleness.reasons.map((r) => r.message),
            openConflictsCount:
              compiledFoundation.foundationRevision.brownfieldDelta?.policyConflicts.filter(
                (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
              ).length ?? 0,
            readinessBlockerMessages: compiledFoundation.readiness.blockers
          },
          evaluatedAt: now
        });

        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
          candidateId: candidate.id,
          productId: candidate.productId,
          attemptId: context.attemptId,
          lifecycleStatus: 'waiting-for-decision',
          readiness,
          now
        });

        return {
          kind: 'waiting-for-decision',
          outputDigest,
          waitingReason,
          resultRefs: foundationResultRefs,
          summary: waitingReason
        };
      }
    }

    if (
      target.mode === 'greenfield-planning-only' &&
      candidate.inputManifest.pauseForBootstrapEvidence === true &&
      !target.seedEvidenceRef
    ) {
      const now = nowInstant();
      const waitingReason = `Waiting for operator repository seed/bootstrap evidence for '${target.prospectiveRepositorySlug}'`;
      const outputDigest = sha256({
        stageKey: stage.stageKey,
        stageInputDigest,
        foundationDigest: foundationDigest ?? null,
        waiting: 'waiting-for-bootstrap-evidence'
      });

      await this.deps.epicCompilationRepo.commitStageOutputFenced({
        stageOutputId: `ecso-${randomUUID()}` as never,
        candidateId: candidate.id,
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        attemptId: context.attemptId,
        stageKey: stage.stageKey as EpicCompilationStageKey,
        stageOrder: stage.stageOrder,
        stageInputDigest,
        outputDigest,
        status: 'waiting-for-bootstrap-evidence',
        resultRefs: foundationResultRefs,
        summary: waitingReason,
        now
      });

      const readiness = evaluateEpicCompilationReadiness({
        inputManifest: candidate.inputManifest,
        evaluatedAt: now
      });

      await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
        candidateId: candidate.id,
        productId: candidate.productId,
        attemptId: context.attemptId,
        lifecycleStatus: 'waiting-for-bootstrap-evidence',
        readiness,
        now
      });

      return {
        kind: 'waiting-for-bootstrap-evidence',
        outputDigest,
        waitingReason,
        resultRefs: foundationResultRefs,
        summary: waitingReason
      };
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      targetMode: target.mode,
      targetStatus: target.targetStatus,
      architecturePolicyRef: candidate.inputManifest.architecturePolicyRef ?? null,
      foundationDigest: foundationDigest ?? null
    });

    const summary =
      (target.mode === 'greenfield-planning-only'
        ? `Resolved greenfield planning-only foundation for '${target.prospectiveRepositorySlug}' (${target.targetStatus})`
        : `Resolved registered execution target '${target.repositorySlug}' (${target.targetStatus})`) +
      foundationSummary;

    return this.commitCompletedStage({
      candidate,
      stage,
      stageInputDigest,
      outputDigest,
      resultRefs: foundationResultRefs,
      summary,
      context
    });
  }

  private async runResolveDesignBranch(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const designBranch = candidate.inputManifest.designBranch;
    const systemActor = createAuthenticatedActor({
      id: 'system-epic-compiler',
      name: 'System Epic Compiler',
      actorType: 'system',
      capabilities: ['product:manage']
    });

    const designPolicy = evaluateDesignBranchPolicy(designBranch);
    if (!designPolicy.isDesignActive) {
      const rationale =
        designBranch.applicabilityRationale || 'Design branch skipped (no-design mode)';
      const outputDigest = sha256({
        stageKey: stage.stageKey,
        stageInputDigest,
        mode: 'no-design',
        rationale
      });
      return this.commitCompletedStage({
        candidate,
        stage,
        stageInputDigest,
        outputDigest,
        resultRefs: [],
        summary: rationale,
        status: 'skipped',
        context
      });
    }

    const resultRefs: JobResultReference[] = [];
    if (this.deps.generateEpicDesignBriefUseCase && candidate.inputManifest.approvedBaselineId) {
      const briefOutcome = await this.deps.generateEpicDesignBriefUseCase.execute({
        productId: candidate.productId,
        candidateId: candidate.id,
        actor: systemActor
      });
      resultRefs.push({
        kind: 'epic-design-brief',
        id: briefOutcome.designBrief.id,
        digest: briefOutcome.designBrief.briefContentDigest,
        revision: briefOutcome.designBrief.revisionNumber
      });
    }

    if (designPolicy.isWaitingForDesignReturn) {
      const now = nowInstant();
      const waitingReason = 'Waiting for external design package revision to be attached/returned';
      const outputDigest = sha256({
        stageKey: stage.stageKey,
        stageInputDigest,
        waiting: 'waiting-for-design',
        resultRefs
      });

      await this.deps.epicCompilationRepo.commitStageOutputFenced({
        stageOutputId: `ecso-${randomUUID()}` as never,
        candidateId: candidate.id,
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        attemptId: context.attemptId,
        stageKey: stage.stageKey as EpicCompilationStageKey,
        stageOrder: stage.stageOrder,
        stageInputDigest,
        outputDigest,
        status: 'waiting-for-design',
        resultRefs,
        summary: waitingReason,
        now
      });

      const readiness = evaluateEpicCompilationReadiness({
        inputManifest: candidate.inputManifest,
        evaluatedAt: now
      });

      await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
        candidateId: candidate.id,
        productId: candidate.productId,
        attemptId: context.attemptId,
        lifecycleStatus: 'waiting-for-design',
        readiness,
        now
      });

      return {
        kind: 'waiting-for-design',
        outputDigest,
        waitingReason,
        resultRefs,
        summary: waitingReason
      };
    }

    if (this.deps.reconcileEpicDesignUseCase && candidate.inputManifest.approvedBaselineId) {
      const reconciled = await this.deps.reconcileEpicDesignUseCase.execute({
        productId: candidate.productId,
        candidateId: candidate.id,
        actor: systemActor
      });
      resultRefs.push({
        kind: 'epic-visual-intent-contract',
        id: reconciled.contractRevision.id,
        digest: reconciled.contractRevision.contractContentDigest,
        revision: reconciled.contractRevision.revisionNumber
      });

      if (reconciled.contractRevision.status === 'PENDING_DECISIONS') {
        const now = nowInstant();
        const waitingReason = `External design reconciliation requires founder decisions (${reconciled.liveReport.openFindingsCount} open findings, ${reconciled.liveReport.unverifiedVisualClaimsCount} unverified visual claims)`;
        const outputDigest = sha256({
          stageKey: stage.stageKey,
          stageInputDigest,
          contractRevisionId: reconciled.contractRevision.id,
          waiting: 'waiting-for-decision'
        });

        await this.deps.epicCompilationRepo.commitStageOutputFenced({
          stageOutputId: `ecso-${randomUUID()}` as never,
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: context.attemptId,
          stageKey: stage.stageKey as EpicCompilationStageKey,
          stageOrder: stage.stageOrder,
          stageInputDigest,
          outputDigest,
          status: 'waiting-for-decision',
          resultRefs,
          summary: waitingReason,
          now
        });

        const readiness = evaluateEpicCompilationReadiness({
          inputManifest: candidate.inputManifest,
          evaluatedAt: now
        });

        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
          candidateId: candidate.id,
          productId: candidate.productId,
          attemptId: context.attemptId,
          lifecycleStatus: 'waiting-for-decision',
          readiness,
          now
        });

        return {
          kind: 'waiting-for-decision',
          outputDigest,
          waitingReason,
          resultRefs,
          summary: waitingReason
        };
      }
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      productDesignSystemRevisionId: designBranch.productDesignSystemRevisionId ?? null,
      initiativeDesignPackageRevisionId: designBranch.initiativeDesignPackageRevisionId ?? null,
      resultRefs
    });

    return this.commitCompletedStage({
      candidate,
      stage,
      stageInputDigest,
      outputDigest,
      resultRefs,
      summary: `Resolved design branch (${designBranch.mode})`,
      context
    });
  }

  private async runCompileSharedDesignAndArtifacts(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    scope: InitiativeScope,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const refs: JobResultReference[] = [];
    const baselineId = candidate.inputManifest.approvedBaselineId;
    const isUnverifiedBrownfield =
      candidate.inputManifest.target.mode === 'registered-execution' &&
      (candidate.inputManifest.target.targetStatus === 'blocked-unknown' ||
        candidate.inputManifest.target.targetStatus === 'blocked-stale');

    if (this.deps.compileEpicSharedSolutionDesignUseCase && baselineId && !isUnverifiedBrownfield) {
      await context.reportProgress('Compiling repository-aware shared solution design');
      const latestFoundation =
        await this.deps.epicCompilationRepo.getLatestArchitectureFoundationRevision(
          candidate.id,
          candidate.productId
        );
      if (latestFoundation) {
        const systemActor = createAuthenticatedActor({
          id: 'system-epic-compiler',
          name: 'System Epic Compiler',
          actorType: 'system',
          capabilities: ['product:manage']
        });
        const compiled = await this.deps.compileEpicSharedSolutionDesignUseCase.execute({
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          candidateId: candidate.id,
          actor: systemActor
        });
        refs.push({
          kind: 'epic-shared-solution-design',
          id: compiled.designRevision.id,
          digest: compiled.designRevision.contentDigest,
          revision: compiled.designRevision.revisionNumber
        });

        if (compiled.designRevision.status === 'PENDING_DECISIONS') {
          const now = nowInstant();
          const waitingReason = `Shared solution design requires decision resolution (${compiled.readiness.blockers.join('; ')})`;
          const outputDigest = sha256({
            stageKey: stage.stageKey,
            stageInputDigest,
            designRevisionId: compiled.designRevision.id,
            status: compiled.designRevision.status
          });
          await this.deps.epicCompilationRepo.commitStageOutputFenced({
            stageOutputId: createEpicCompilationStageOutputId(`stage-out-${randomUUID()}`),
            candidateId: candidate.id,
            productId: candidate.productId,
            initiativeId: candidate.initiativeId,
            attemptId: context.attemptId,
            stageKey: stage.stageKey as EpicCompilationStageKey,
            stageOrder: stage.stageOrder,
            stageInputDigest,
            outputDigest,
            status: 'waiting-for-decision',
            resultRefs: refs,
            summary: waitingReason,
            now
          });
          const readiness = evaluateEpicCompilationReadiness({
            inputManifest: candidate.inputManifest,
            sharedSolutionDesignState: {
              exists: true,
              isApproved: false,
              isStale: compiled.staleness.isStale,
              staleReasons: compiled.staleness.reasons,
              openConflictsCount: compiled.readiness.openConflictCount,
              unacceptedAssumptionsCount: compiled.readiness.unverifiedAssumptionCount,
              incompatibleContractsCount: compiled.readiness.incompatibleContractCount,
              readinessBlockerMessages: compiled.readiness.blockers
            },
            evaluatedAt: now
          });
          await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
            candidateId: candidate.id,
            productId: candidate.productId,
            attemptId: context.attemptId,
            lifecycleStatus: 'waiting-for-decision',
            readiness,
            now
          });
          return {
            kind: 'waiting-for-decision',
            waitingReason,
            summary: waitingReason,
            outputDigest,
            resultRefs: refs
          };
        }
      }
    }

    if (baselineId && this.deps.compileEpicConditionalArtifactsUseCase) {
      await context.reportProgress('Compiling conditional validated artifacts');
      const systemActor = createAuthenticatedActor({
        id: 'system-epic-compiler',
        name: 'System Epic Compiler',
        actorType: 'system',
        capabilities: ['product:manage']
      });
      const compiledPlan = await this.deps.compileEpicConditionalArtifactsUseCase.execute({
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        candidateId: candidate.id,
        actor: systemActor
      });
      refs.push({
        kind: 'epic-conditional-artifact-plan',
        id: compiledPlan.planRevision.id,
        digest: compiledPlan.planRevision.downstreamBundleDigest,
        revision: compiledPlan.planRevision.revisionNumber
      });
      for (const entry of compiledPlan.planRevision.entries) {
        if (entry.generatedArtifact?.projectionId) {
          refs.push({
            kind: 'projection',
            id: entry.generatedArtifact.projectionId,
            label: entry.artifactKind
          });
        }
      }

      if (compiledPlan.planRevision.status === 'PENDING_DECISIONS') {
        const now = nowInstant();
        const waitingReason = `Conditional artifact validation requires founder decision resolution (${compiledPlan.liveReport.readinessBlockerMessages.join('; ')})`;
        const outputDigest = sha256({
          stageKey: stage.stageKey,
          stageInputDigest,
          planRevisionId: compiledPlan.planRevision.id,
          status: compiledPlan.planRevision.status
        });
        await this.deps.epicCompilationRepo.commitStageOutputFenced({
          stageOutputId: createEpicCompilationStageOutputId(`stage-out-${randomUUID()}`),
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: context.attemptId,
          stageKey: stage.stageKey as EpicCompilationStageKey,
          stageOrder: stage.stageOrder,
          stageInputDigest,
          outputDigest,
          status: 'waiting-for-decision',
          resultRefs: refs,
          summary: waitingReason,
          now
        });
        const readiness = evaluateEpicCompilationReadiness({
          inputManifest: candidate.inputManifest,
          conditionalArtifactPlanState: {
            exists: true,
            isApproved: false,
            isStale: compiledPlan.liveReport.isStale,
            staleReasons: compiledPlan.liveReport.staleReasons,
            validationFailureCount: compiledPlan.liveReport.validationFailureCount,
            conflictCount: compiledPlan.liveReport.conflictCount,
            unresolvedDiscoveryCount: compiledPlan.liveReport.unresolvedDiscoveryCount,
            externalDesignInvalidCount: compiledPlan.liveReport.externalDesignInvalidCount,
            readinessBlockerMessages: compiledPlan.liveReport.readinessBlockerMessages
          },
          evaluatedAt: now
        });
        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
          candidateId: candidate.id,
          productId: candidate.productId,
          attemptId: context.attemptId,
          lifecycleStatus: 'waiting-for-decision',
          readiness,
          now
        });
        return {
          kind: 'waiting-for-decision',
          waitingReason,
          summary: waitingReason,
          outputDigest,
          resultRefs: refs
        };
      }
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      projectionIds: refs.map((r) => r.id)
    });

    return this.commitCompletedStage({
      candidate,
      stage,
      stageInputDigest,
      outputDigest,
      resultRefs: refs,
      summary:
        refs.length > 0
          ? `Compiled/reused ${refs.length} shared artifact projection(s)`
          : 'No baseline projections required at this stage',
      context
    });
  }

  private async runDecomposeAndVerifyStorySet(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    scope: InitiativeScope,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const refs: JobResultReference[] = [];
    const baselineId = candidate.inputManifest.approvedBaselineId;

    if (baselineId && this.deps.compileEpicStorySetUseCase) {
      await context.reportProgress('Decomposing epic into verified story set');
      const systemActor = createAuthenticatedActor({
        id: 'system-epic-compiler',
        name: 'System Epic Compiler',
        actorType: 'system',
        capabilities: ['product:manage']
      });
      const compiled = await this.deps.compileEpicStorySetUseCase.execute({
        productId: candidate.productId,
        initiativeId: candidate.initiativeId,
        candidateId: candidate.id,
        actor: systemActor
      });
      refs.push({
        kind: 'epic-story-set',
        id: compiled.storySetRevision.id,
        digest: compiled.storySetRevision.storySetContentDigest,
        revision: compiled.storySetRevision.revisionNumber
      });

      if (
        compiled.storySetRevision.status === 'PENDING_DECISIONS' ||
        !compiled.storySetRevision.validationReport.isValid
      ) {
        const now = nowInstant();
        const waitingReason = `Story set compilation requires decision resolution (${compiled.liveReport.blockerMessages.join('; ')})`;
        const outputDigest = sha256({
          stageKey: stage.stageKey,
          stageInputDigest,
          storySetRevisionId: compiled.storySetRevision.id,
          status: compiled.storySetRevision.status
        });
        await this.deps.epicCompilationRepo.commitStageOutputFenced({
          stageOutputId: createEpicCompilationStageOutputId(`stage-out-${randomUUID()}`),
          candidateId: candidate.id,
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          attemptId: context.attemptId,
          stageKey: stage.stageKey as EpicCompilationStageKey,
          stageOrder: stage.stageOrder,
          stageInputDigest,
          outputDigest,
          status: 'waiting-for-decision',
          resultRefs: refs,
          summary: waitingReason,
          now
        });
        const readiness = evaluateEpicCompilationReadiness({
          inputManifest: candidate.inputManifest,
          storySetState: {
            exists: true,
            isApproved: false,
            isStale: compiled.liveReport.isStale,
            staleReasons: compiled.liveReport.staleReasons,
            isPartialOrInvalid: compiled.liveReport.isPartialOrInvalid,
            uncoveredCount: compiled.liveReport.uncoveredCount,
            hasOverlapOrOversized: compiled.liveReport.hasOverlapOrOversized,
            readinessBlockerMessages: compiled.liveReport.blockerMessages
          },
          evaluatedAt: now
        });
        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
          candidateId: candidate.id,
          productId: candidate.productId,
          attemptId: context.attemptId,
          lifecycleStatus: 'waiting-for-decision',
          readiness,
          now
        });
        return {
          kind: 'waiting-for-decision',
          waitingReason,
          summary: waitingReason,
          outputDigest,
          resultRefs: refs
        };
      }

      let verifiedStorySetRevision = compiled.storySetRevision;
      let reviewSummarySuffix = '';
      if (this.deps.runIndependentEpicReviewUseCase) {
        await context.reportProgress(
          'Running independent whole-epic review and bounded remediation'
        );
        const reviewResult = await this.deps.runIndependentEpicReviewUseCase.execute({
          productId: candidate.productId,
          initiativeId: candidate.initiativeId,
          candidateId: candidate.id,
          actor: systemActor
        });
        if (reviewResult.latestStorySet) {
          verifiedStorySetRevision = reviewResult.latestStorySet;
        }
        refs.push({
          kind: 'epic-independent-review',
          id: reviewResult.review.id,
          digest: reviewResult.review.reviewContentDigest,
          revision: reviewResult.review.reviewNumber
        });
        reviewSummarySuffix = `; independent review #${reviewResult.review.reviewNumber} status=${reviewResult.review.status}`;

        if (!reviewResult.liveReport.isPassed) {
          const now = nowInstant();
          const waitingReason = `Independent epic review blocked (${reviewResult.liveReport.blockerMessages.join('; ')})`;
          const outputDigest = sha256({
            stageKey: stage.stageKey,
            stageInputDigest,
            storySetRevisionId: verifiedStorySetRevision.id,
            reviewId: reviewResult.review.id,
            reviewStatus: reviewResult.review.status
          });
          await this.deps.epicCompilationRepo.commitStageOutputFenced({
            stageOutputId: createEpicCompilationStageOutputId(`stage-out-${randomUUID()}`),
            candidateId: candidate.id,
            productId: candidate.productId,
            initiativeId: candidate.initiativeId,
            attemptId: context.attemptId,
            stageKey: stage.stageKey as EpicCompilationStageKey,
            stageOrder: stage.stageOrder,
            stageInputDigest,
            outputDigest,
            status: 'waiting-for-decision',
            resultRefs: refs,
            summary: waitingReason,
            now
          });
          const readiness = evaluateEpicCompilationReadiness({
            inputManifest: candidate.inputManifest,
            independentReviewState: {
              exists: true,
              isPassed: false,
              isStale: reviewResult.liveReport.isStale,
              staleReasons: reviewResult.liveReport.staleReasons,
              openBlockingFindingsCount: reviewResult.liveReport.openBlockingFindingsCount,
              openEscalationsCount: reviewResult.liveReport.openEscalationsCount,
              awaitingRerunEscalationsCount: reviewResult.liveReport.awaitingRerunEscalationsCount,
              isRemediationExhausted: reviewResult.liveReport.isRemediationExhausted,
              readinessBlockerMessages: reviewResult.liveReport.blockerMessages
            },
            evaluatedAt: now
          });
          await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
            candidateId: candidate.id,
            productId: candidate.productId,
            attemptId: context.attemptId,
            lifecycleStatus: 'waiting-for-decision',
            readiness,
            now
          });
          return {
            kind: 'waiting-for-decision',
            waitingReason,
            summary: waitingReason,
            outputDigest,
            resultRefs: refs
          };
        }
      }

      const outputDigest = sha256({
        stageKey: stage.stageKey,
        stageInputDigest,
        storySetRevisionId: verifiedStorySetRevision.id,
        storySetContentDigest: verifiedStorySetRevision.storySetContentDigest
      });

      return this.commitCompletedStage({
        candidate,
        stage,
        stageInputDigest,
        outputDigest,
        resultRefs: refs,
        summary: `Compiled story set revision ${verifiedStorySetRevision.revisionNumber} (${verifiedStorySetRevision.stagedStories.length} slice(s))${reviewSummarySuffix}`,
        context
      });
    }

    if (baselineId) {
      let stories = await this.deps.getStoriesUseCase.listStories(baselineId, scope);
      if (stories.length === 0 && this.deps.projectBaselineUseCase) {
        await context.reportProgress('Decomposing epic into verified story set');
        await this.deps.projectBaselineUseCase.project({
          baselineId,
          artifactType: 'stories',
          scope
        });
        stories = await this.deps.getStoriesUseCase.listStories(baselineId, scope);
      }
      if (stories.length > 0) {
        refs.push({
          kind: 'story-set',
          id: `${baselineId}:stories:${stories.length}`,
          digest: sha256(stories.map((s) => s.id))
        });
      }
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      storyRefs: refs.map((r) => r.digest ?? r.id)
    });

    return this.commitCompletedStage({
      candidate,
      stage,
      stageInputDigest,
      outputDigest,
      resultRefs: refs,
      summary:
        refs.length > 0
          ? `Verified story set (${refs[0]!.id})`
          : 'Story decomposition deferred until scope baseline is approved',
      context
    });
  }

  async onJobCancelled(input: {
    readonly job: BackgroundJob;
    readonly attemptId: JobAttemptId;
    readonly now: Instant;
    readonly reason?: string;
  }): Promise<void> {
    const candidate = await this.deps.epicCompilationRepo.getCandidateByJobId(
      input.job.id,
      input.job.scope.productId
    );
    if (
      candidate &&
      candidate.lifecycleStatus !== 'cancelled' &&
      candidate.lifecycleStatus !== 'superseded'
    ) {
      await this.deps.epicCompilationRepo.syncCandidateLifecycleStatus({
        candidateId: candidate.id,
        productId: candidate.productId,
        lifecycleStatus: 'cancelled',
        now: input.now
      });
    }
  }

  async onJobFailed(input: {
    readonly job: BackgroundJob;
    readonly attemptId: JobAttemptId;
    readonly now: Instant;
    readonly failure: TypedJobFailure;
    readonly willRetry: boolean;
  }): Promise<void> {
    const candidate = await this.deps.epicCompilationRepo.getCandidateByJobId(
      input.job.id,
      input.job.scope.productId
    );
    if (!candidate || candidate.lifecycleStatus === 'superseded') {
      return;
    }
    await this.deps.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId: candidate.productId,
      lifecycleStatus: input.willRetry ? 'queued' : 'failed',
      now: input.now
    });
  }

  private async runAssembleHandoffCandidate(
    candidate: EpicCompilationCandidate,
    stage: JobStageDescriptor,
    stageInputDigest: string,
    scope: InitiativeScope,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    const now = nowInstant();
    const baselineId = candidate.inputManifest.approvedBaselineId;
    let isHandoffReady = false;

    if (baselineId) {
      const bundle = await this.deps.getEngineeringHandoffBundleUseCase.execute({
        baselineId,
        scope
      });
      isHandoffReady = bundle.summary.isHandoffReady;
    }

    const outputDigest = sha256({
      stageKey: stage.stageKey,
      stageInputDigest,
      handoffReady: isHandoffReady
    });

    const updatedCandidate = await this.deps.epicCompilationRepo.commitStageOutputFenced({
      stageOutputId: `ecso-${randomUUID()}` as never,
      candidateId: candidate.id,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      attemptId: context.attemptId,
      stageKey: stage.stageKey as EpicCompilationStageKey,
      stageOrder: stage.stageOrder,
      stageInputDigest,
      outputDigest,
      status: 'completed',
      resultRefs: [],
      summary: 'Assembled versioned engineering handoff candidate',
      now
    });

    return this.finalizeHandoffCandidate(updatedCandidate, outputDigest, scope, context, now);
  }

  private async finalizeHandoffCandidate(
    updatedCandidate: EpicCompilationCandidate,
    outputDigest: string,
    scope: InitiativeScope,
    context: JobStageExecutionContext,
    now: Instant
  ): Promise<JobStageOutcome> {
    const baselineId = updatedCandidate.inputManifest.approvedBaselineId;

    let handoffBundleCheck:
      { readonly isHandoffReady: boolean; readonly reason?: string } | undefined;
    let openBlockingFindingsCount = 0;

    if (baselineId) {
      const bundle = await this.deps.getEngineeringHandoffBundleUseCase.execute({
        baselineId,
        scope
      });
      openBlockingFindingsCount = bundle.blockingFindings.filter(isBlockingCandidateFinding).length;
      handoffBundleCheck = {
        isHandoffReady: bundle.summary.isHandoffReady,
        ...(bundle.summary.isHandoffReady
          ? {}
          : {
              reason: `Handoff bundle incomplete (${bundle.summary.readyStories}/${bundle.summary.totalStories} ready stories, ${bundle.summary.coveredRequirements}/${bundle.summary.totalRequirements} covered requirements)`
            })
      };
    }

    // Check live repository state if registered-execution
    let liveRepositoryState:
      | {
          readonly exists: boolean;
          readonly status?: 'ACTIVE' | 'ARCHIVED';
          readonly refreshStatus?: 'PENDING' | 'VERIFIED' | 'STALE' | 'FAILED';
          readonly latestSnapshotId?: string;
          readonly latestCommitSha?: string;
          readonly lastObservedCommitSha?: string;
        }
      | undefined;

    if (updatedCandidate.inputManifest.target.mode === 'registered-execution') {
      const repo = await this.deps.requirementsRepo.getRegisteredRepository(
        updatedCandidate.inputManifest.target.repositoryId,
        updatedCandidate.productId
      );
      if (!repo) {
        liveRepositoryState = { exists: false };
      } else {
        const latestSnap = await this.deps.requirementsRepo.getLatestRepositoryContextSnapshot(
          updatedCandidate.productId,
          repo.id
        );
        liveRepositoryState = {
          exists: true,
          status: repo.status,
          refreshStatus: repo.refreshStatus,
          ...(latestSnap
            ? { latestSnapshotId: latestSnap.id, latestCommitSha: latestSnap.commitSha }
            : {}),
          ...(repo.lastObservedCommitSha
            ? { lastObservedCommitSha: repo.lastObservedCommitSha }
            : {})
        };
      }
    }

    const latestSpec = await this.deps.epicCompilationRepo.getLatestBehavioralSpecRevision(
      updatedCandidate.id,
      updatedCandidate.productId
    );
    let behavioralSpecState:
      | {
          readonly exists: boolean;
          readonly isApproved: boolean;
          readonly isStale: boolean;
          readonly staleReasons?: readonly string[];
          readonly openFindingsCount?: number;
          readonly unacceptedAssumptionsCount?: number;
          readonly readinessBlockerMessages?: readonly string[];
        }
      | undefined;

    if (latestSpec) {
      const liveSpecInputs = await loadBehavioralSpecLiveInputs({
        candidate: updatedCandidate,
        requirementsRepo: this.deps.requirementsRepo,
        ...(this.deps.jobRepo ? { jobRepo: this.deps.jobRepo } : {}),
        epicCompilationRepo: this.deps.epicCompilationRepo
      });
      const reports = evaluateBehavioralSpecLiveReports({
        spec: latestSpec,
        live: liveSpecInputs
      });
      behavioralSpecState = {
        exists: true,
        isApproved: latestSpec.status === 'APPROVED' && !reports.staleness.isStale,
        isStale: reports.staleness.isStale,
        staleReasons: reports.staleness.reasons.map((r) => r.message),
        openFindingsCount: liveSpecInputs.findings.filter(isBlockingCandidateFinding).length,
        unacceptedAssumptionsCount: latestSpec.assumptions.filter(
          (a) => a.status !== 'accepted-by-founder'
        ).length,
        readinessBlockerMessages: reports.readiness.blockers.map((b) => b.message)
      };
    }

    const architecturePolicyState = this.deps.architecturePolicyRepo
      ? await computeArchitecturePolicyReadinessState({
          architecturePolicyRepo: this.deps.architecturePolicyRepo,
          productId: updatedCandidate.productId,
          initiativeId: updatedCandidate.initiativeId,
          target: updatedCandidate.inputManifest.target,
          pinnedRef: updatedCandidate.inputManifest.architecturePolicyRef,
          now
        })
      : undefined;

    const architectureFoundationState = await computeArchitectureFoundationReadinessState({
      candidate: updatedCandidate,
      epicCompilationRepo: this.deps.epicCompilationRepo,
      requirementsRepo: this.deps.requirementsRepo,
      ...(this.deps.architecturePolicyRepo
        ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
        : {}),
      ...(this.deps.jobRepo ? { jobRepo: this.deps.jobRepo } : {}),
      now
    });

    const greenfieldSeedState = await computeGreenfieldSeedReadinessState({
      candidate: updatedCandidate,
      target: updatedCandidate.inputManifest.target,
      ...(liveRepositoryState ? { liveRepositoryState } : {}),
      epicCompilationRepo: this.deps.epicCompilationRepo
    });

    const sharedSolutionDesignState = await computeSharedSolutionDesignReadinessState({
      candidate: updatedCandidate,
      epicCompilationRepo: this.deps.epicCompilationRepo,
      requirementsRepo: this.deps.requirementsRepo,
      ...(this.deps.architecturePolicyRepo
        ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
        : {}),
      now
    });

    const visualIntentContractState = await computeVisualIntentContractReadinessState({
      candidate: updatedCandidate,
      epicCompilationRepo: this.deps.epicCompilationRepo,
      requirementsRepo: this.deps.requirementsRepo,
      ...(this.deps.architecturePolicyRepo
        ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
        : {})
    });

    const conditionalArtifactPlanState = await computeConditionalArtifactPlanReadinessState({
      candidate: updatedCandidate,
      epicCompilationRepo: this.deps.epicCompilationRepo,
      requirementsRepo: this.deps.requirementsRepo
    });

    const latestStorySet = await this.deps.epicCompilationRepo.getLatestStorySetRevision(
      updatedCandidate.id,
      updatedCandidate.productId
    );
    const storySetState = latestStorySet
      ? await (async () => {
          const sLive = await resolveStorySetLiveState({
            candidate: updatedCandidate,
            storySet: latestStorySet,
            requirementsRepo: this.deps.requirementsRepo,
            epicCompilationRepo: this.deps.epicCompilationRepo,
            ...(this.deps.architecturePolicyRepo
              ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
              : {})
          });
          return {
            exists: true,
            isApproved: sLive.readiness.isApproved && !sLive.staleness.isStale,
            isStale: sLive.staleness.isStale,
            staleReasons: sLive.staleness.staleReasons,
            isPartialOrInvalid: sLive.readiness.isPartialOrInvalid,
            uncoveredCount: sLive.readiness.uncoveredCount,
            hasOverlapOrOversized: sLive.readiness.hasOverlapOrOversized,
            readinessBlockerMessages: sLive.readiness.blockerMessages
          };
        })()
      : undefined;

    const independentReviewState = latestStorySet
      ? await computeIndependentReviewReadinessState({
          candidate: updatedCandidate,
          epicCompilationRepo: this.deps.epicCompilationRepo,
          requirementsRepo: this.deps.requirementsRepo,
          ...(this.deps.architecturePolicyRepo
            ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
            : {})
        })
      : undefined;

    let compiledCandidateDigest: string | undefined;
    if (
      this.deps.compileEpicAcceptanceContractUseCase &&
      latestStorySet &&
      independentReviewState?.exists
    ) {
      try {
        const compiled = await this.deps.compileEpicAcceptanceContractUseCase.execute({
          productId: updatedCandidate.productId,
          initiativeId: updatedCandidate.initiativeId,
          candidateId: updatedCandidate.id,
          actor: createAuthenticatedActor({
            id: 'system-epic-compiler',
            name: 'System Epic Compiler',
            actorType: 'system',
            capabilities: ['product:manage']
          })
        });
        compiledCandidateDigest = compiled.candidateDigest;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        await context.reportProgress(
          `Acceptance contract compilation failed during finalization: ${reason}`
        );
        // Readiness evaluation below will fail closed if acceptance contract is missing/invalid
      }
    }

    const useWholeEpicStrict = Boolean(this.deps.compileEpicAcceptanceContractUseCase);
    const readiness = useWholeEpicStrict
      ? await evaluateLiveCandidateReadiness({
          candidate: updatedCandidate,
          requirementsRepo: this.deps.requirementsRepo,
          epicCompilationRepo: this.deps.epicCompilationRepo,
          architecturePolicyRepo: this.deps.architecturePolicyRepo,
          getEngineeringHandoffBundleUseCase: this.deps.getEngineeringHandoffBundleUseCase,
          requireWholeEpicArtifacts: true,
          now
        })
      : evaluateEpicCompilationReadiness({
          inputManifest: updatedCandidate.inputManifest,
          stages: updatedCandidate.stages,
          ...(baselineId
            ? {
                liveBaselineState: {
                  isApprovedBaselineActive: true,
                  openBlockingFindingsCount
                }
              }
            : {}),
          ...(liveRepositoryState ? { liveRepositoryState } : {}),
          ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
          ...(behavioralSpecState ? { behavioralSpecState } : {}),
          ...(architecturePolicyState ? { architecturePolicyState } : {}),
          ...(architectureFoundationState ? { architectureFoundationState } : {}),
          ...(greenfieldSeedState ? { greenfieldSeedState } : {}),
          ...(sharedSolutionDesignState ? { sharedSolutionDesignState } : {}),
          ...(visualIntentContractState ? { visualIntentContractState } : {}),
          ...(conditionalArtifactPlanState ? { conditionalArtifactPlanState } : {}),
          ...(storySetState ? { storySetState } : {}),
          ...(independentReviewState ? { independentReviewState } : {}),
          evaluatedAt: now
        });

    const lifecycleStatus =
      readiness.status === 'execution-ready'
        ? 'compiled-ready'
        : readiness.status === 'planning-only'
          ? 'compiled-planning-only'
          : 'compiled-blocked';

    let candidateDigest = compiledCandidateDigest;
    if (!candidateDigest) {
      const liveInputs = await loadLiveEpicAcceptanceInputs({
        candidate: updatedCandidate,
        requirementsRepo: this.deps.requirementsRepo,
        epicCompilationRepo: this.deps.epicCompilationRepo,
        architecturePolicyRepo: this.deps.architecturePolicyRepo,
        now
      });
      if (liveInputs.latestAcceptanceContract) {
        candidateDigest = buildLiveCandidateDigestManifest({
          live: liveInputs,
          acceptanceContract: liveInputs.latestAcceptanceContract
        })?.candidateDigest;
      }
    }
    if (!candidateDigest) {
      candidateDigest = computeCandidateDigest({
        inputManifest: updatedCandidate.inputManifest,
        stages: updatedCandidate.stages,
        readiness
      });
    }

    await this.deps.epicCompilationRepo.completeCandidateFenced({
      candidateId: updatedCandidate.id,
      productId: updatedCandidate.productId,
      attemptId: context.attemptId,
      lifecycleStatus,
      readiness,
      candidateDigest,
      now
    });

    return {
      kind: 'completed',
      outputDigest,
      resultRefs: [
        {
          kind: 'epic-compilation-candidate',
          id: updatedCandidate.id,
          digest: candidateDigest,
          revision: updatedCandidate.candidateVersion
        }
      ],
      summary: `Assembled candidate v${updatedCandidate.candidateVersion} (${lifecycleStatus})`
    };
  }
}
