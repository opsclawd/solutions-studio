import { randomUUID } from 'node:crypto';
import {
  assertProductCanInitiateWork,
  createBackgroundJob,
  createBackgroundJobId,
  createConfirmedDesignObservation,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createIdempotencyKey,
  createInitiativeId,
  createJobInputManifest,
  createProductId,
  createRegisteredRepositoryId,
  createRequirementsBaselineId,
  EPIC_COMPILATION_STAGES,
  EpicDesignBriefValidationError,
  evaluateEpicCompilationReadiness,
  now as nowInstant,
  type ArchitecturePolicyRef,
  type AuthenticatedActor,
  type BackgroundJob,
  type ConfirmedDesignObservation,
  type EpicCompilationCandidate,
  type EpicDesignBranchMode,
  type InitiativeId,
  type InitiativeSelectionRecord,
  type ProductId
} from '@solutions-studio/domain';
import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { IRoadmapRepository } from '../../ports/persistence/IRoadmapRepository.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import {
  computeArchitecturePolicyReadinessState,
  resolveArchitecturePolicyRefForCompilation,
  resolveBaselineAndPinnedRefs,
  resolveDesignBranchConfig,
  resolveExecutionTarget
} from './resolveEpicCompilationInputs.js';
import { computeConfirmedObservationsDigest } from './resolveVisualIntentContractLiveState.js';
import type { ConfirmedDesignObservationInput } from './UpsertCandidateDesignObservationsUseCase.js';

export interface StartEpicCompilationInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly actor: AuthenticatedActor;
  readonly idempotencyKey?: string;
  readonly selectionId?: string;
  readonly targetMode?: 'registered-execution' | 'greenfield-planning-only';
  readonly repositoryId?: string;
  readonly prospectiveRepositorySlug?: string;
  readonly pauseForBootstrapEvidence?: boolean;
  readonly approvedBaselineId?: string;
  readonly sessionId?: string;
  readonly designBranchMode?: EpicDesignBranchMode;
  readonly requireDesignArtifacts?: boolean;
  readonly designApplicabilityRationale?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly designBriefRef?: string;
  readonly designBriefRevisionId?: string;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservationInput[];
  readonly architecturePolicyRef?: ArchitecturePolicyRef;
}

export interface StartEpicCompilationResult {
  readonly candidate: EpicCompilationCandidate;
  readonly job: BackgroundJob;
  readonly reusedExisting: boolean;
}

export class StartEpicCompilationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly roadmapRepo: IRoadmapRepository | undefined,
    private readonly authz: IAuthorizationPolicy,
    private readonly worker?: BackgroundJobWorker,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: StartEpicCompilationInput): Promise<StartEpicCompilationResult> {
    const productId: ProductId = createProductId(input.productId);
    const initiativeId: InitiativeId = createInitiativeId(input.initiativeId);
    this.authz.authorize(input.actor, 'product:manage');

    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    assertProductCanInitiateWork(product, 'start epic compilation');

    const initiative = await this.requirementsRepo.getInitiative(initiativeId, productId);
    if (!initiative) {
      throw new UnknownInitiativeError(initiativeId, productId);
    }

    // Resolve roadmap selection provenance if available
    let selection: InitiativeSelectionRecord | undefined;
    if (this.roadmapRepo) {
      if (input.selectionId) {
        const allSelections = await this.roadmapRepo.listInitiativeSelectionsByInitiative(
          productId,
          initiativeId
        );
        selection = allSelections.find((s) => s.id === input.selectionId);
      } else {
        selection = await this.roadmapRepo.getLatestInitiativeSelection(productId, initiativeId);
      }
    }

    const now = nowInstant();
    const targetMode = input.targetMode ?? 'registered-execution';
    const effectiveRepositoryId =
      input.repositoryId !== undefined
        ? createRegisteredRepositoryId(input.repositoryId)
        : (initiative.selectedRepositoryId ?? selection?.targetRepositoryId);

    const target = await resolveExecutionTarget({
      requirementsRepo: this.requirementsRepo,
      productId,
      targetMode,
      ...(effectiveRepositoryId ? { repositoryId: effectiveRepositoryId } : {}),
      ...(input.prospectiveRepositorySlug
        ? { prospectiveRepositorySlug: input.prospectiveRepositorySlug }
        : {})
    });

    const baselineData = await resolveBaselineAndPinnedRefs({
      requirementsRepo: this.requirementsRepo,
      productId,
      initiativeId,
      ...(input.approvedBaselineId
        ? { approvedBaselineId: createRequirementsBaselineId(input.approvedBaselineId) }
        : {})
    });

    const initialObservations: ConfirmedDesignObservation[] = (
      input.confirmedDesignObservations ?? []
    ).map((o) => {
      if (input.actor.actorType !== 'human') {
        throw new EpicDesignBriefValidationError(
          'Only an authenticated human actor may supply confirmedDesignObservations'
        );
      }
      return createConfirmedDesignObservation({
        observationId: o.observationId,
        designArtifactId: o.designArtifactId,
        designRevisionId: o.designRevisionId,
        screenId: o.screenId,
        ...(o.regionRef ? { regionRef: o.regionRef } : {}),
        observedElement: o.observedElement,
        ...(o.behavioralNote ? { behavioralNote: o.behavioralNote } : {}),
        confirmedBy: input.actor.id,
        confirmedAt: now
      });
    });

    const designBranch = await resolveDesignBranchConfig({
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      productId,
      initiativeId,
      mode: input.designBranchMode ?? 'no-design',
      ...(input.requireDesignArtifacts !== undefined
        ? { requireDesignArtifacts: input.requireDesignArtifacts }
        : {}),
      ...(input.designApplicabilityRationale
        ? { applicabilityRationale: input.designApplicabilityRationale }
        : {}),
      ...(input.productDesignSystemRevisionId
        ? { productDesignSystemRevisionId: input.productDesignSystemRevisionId }
        : {}),
      ...(input.initiativeDesignPackageRevisionId
        ? { initiativeDesignPackageRevisionId: input.initiativeDesignPackageRevisionId }
        : {}),
      ...(input.designBriefRef ? { designBriefRef: input.designBriefRef } : {}),
      ...(input.designBriefRevisionId
        ? { designBriefRevisionId: input.designBriefRevisionId }
        : {}),
      ...(initialObservations.length > 0
        ? {
            confirmedDesignObservationsDigest:
              computeConfirmedObservationsDigest(initialObservations)
          }
        : {}),
      now
    });

    const resolvedPolicyRef = await resolveArchitecturePolicyRefForCompilation({
      architecturePolicyRepo: this.architecturePolicyRepo,
      productId,
      initiativeId,
      target,
      explicitRef: input.architecturePolicyRef,
      now
    });

    const inputManifest = createEpicCompilationInputManifest({
      productId,
      initiativeId,
      originKind: selection?.originKind ?? 'direct-epic',
      ...(selection ? { selectionId: selection.id } : {}),
      ...(selection?.roadmapId ? { roadmapId: selection.roadmapId } : {}),
      ...(selection?.roadmapRevisionId ? { roadmapRevisionId: selection.roadmapRevisionId } : {}),
      ...(selection?.roadmapEpicId ? { roadmapEpicId: selection.roadmapEpicId } : {}),
      ...((input.sessionId ?? baselineData.baselineSessionId)
        ? { sessionId: input.sessionId ?? baselineData.baselineSessionId }
        : {}),
      target,
      ...(baselineData.approvedBaselineId
        ? { approvedBaselineId: baselineData.approvedBaselineId }
        : {}),
      ...(baselineData.approvedBaselineDigest
        ? { approvedBaselineDigest: baselineData.approvedBaselineDigest }
        : {}),
      pinnedSourceRevisions: baselineData.pinnedSourceRevisions,
      pinnedDecisionRevisions: baselineData.pinnedDecisionRevisions,
      designBranch,
      ...(resolvedPolicyRef ? { architecturePolicyRef: resolvedPolicyRef } : {}),
      ...(input.pauseForBootstrapEvidence !== undefined
        ? { pauseForBootstrapEvidence: input.pauseForBootstrapEvidence }
        : {})
    });

    const candidateVersion = await this.epicCompilationRepo.getNextCandidateVersion(
      productId,
      initiativeId
    );
    const existingCandidates = await this.epicCompilationRepo.listCandidates(
      productId,
      initiativeId
    );
    const previousCandidate = existingCandidates[0];

    const candidateId = createEpicCompilationCandidateId(`epcand-${randomUUID()}`);
    const jobId = createBackgroundJobId(`job-${randomUUID()}`);

    const architecturePolicyState = this.architecturePolicyRepo
      ? await computeArchitecturePolicyReadinessState({
          architecturePolicyRepo: this.architecturePolicyRepo,
          productId,
          initiativeId,
          target,
          pinnedRef: resolvedPolicyRef,
          now
        })
      : undefined;

    const initialReadiness = evaluateEpicCompilationReadiness({
      inputManifest,
      ...(architecturePolicyState ? { architecturePolicyState } : {}),
      evaluatedAt: now
    });

    const candidate = createEpicCompilationCandidate({
      id: candidateId,
      productId,
      initiativeId,
      candidateVersion,
      ...(previousCandidate ? { supersedesCandidateId: previousCandidate.id } : {}),
      jobId,
      inputManifest,
      readiness: initialReadiness,
      createdBy: input.actor.id,
      createdAt: now
    });

    const jobManifest = createJobInputManifest({
      operationType: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      inputDigest: inputManifest.inputDigest,
      parametersSummary: `Epic compilation v${candidateVersion} (${target.mode}, design=${designBranch.mode})`,
      epicCompilationConfig: {
        candidateId,
        targetMode: target.mode,
        designBranchMode: designBranch.mode,
        ...(baselineData.approvedBaselineId
          ? { approvedBaselineId: baselineData.approvedBaselineId }
          : {}),
        stageInputDigests: inputManifest.stageInputDigests
      }
    });

    const job = createBackgroundJob({
      id: jobId,
      kind: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      ...(input.idempotencyKey
        ? { idempotencyKey: createIdempotencyKey(input.idempotencyKey) }
        : {}),
      inputManifest: jobManifest,
      totalStages: EPIC_COMPILATION_STAGES.length,
      initialStageKey: EPIC_COMPILATION_STAGES[0]!.stageKey,
      initialStageLabel: EPIC_COMPILATION_STAGES[0]!.stageLabel,
      createdBy: input.actor.id,
      createdAt: now
    });

    const result = await this.epicCompilationRepo.createCandidateAndJobAtomic({
      candidate,
      job
    });

    if (!result.reusedExisting && initialObservations.length > 0) {
      await this.epicCompilationRepo.upsertCandidateConfirmedDesignObservations({
        candidateId: result.candidate.id,
        productId: result.candidate.productId,
        observations: initialObservations
      });
    }

    if (!result.reusedExisting) {
      this.worker?.nudge();
    }

    return result;
  }
}
