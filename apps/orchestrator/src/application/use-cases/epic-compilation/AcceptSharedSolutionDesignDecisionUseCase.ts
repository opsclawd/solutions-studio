import { randomUUID } from 'node:crypto';
import {
  createEpicCompilationCandidateId,
  createEpicSharedSolutionDesignRevision,
  createEpicSharedSolutionDesignRevisionId,
  createInitiativeId,
  createProductId,
  deriveSharedSolutionDesignEngineeringDecisionId,
  EpicCompilationCandidateNotFoundError,
  EpicSharedSolutionDesignAuthorityViolationError,
  EpicSharedSolutionDesignNotFoundError,
  EpicSharedSolutionDesignValidationError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type AuthenticatedActor,
  type EngineeringDecision,
  type EpicSharedSolutionDesignRevision,
  type SharedSolutionDesignReadinessReport,
  type SharedSolutionDesignStalenessReport
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { RecordEngineeringDecisionUseCase } from '../RecordEngineeringDecisionUseCase.js';
import type { TransitionEngineeringDecisionUseCase } from '../TransitionEngineeringDecisionUseCase.js';
import {
  computeEngineeringDecisionDigest,
  evaluateSharedSolutionDesignLiveReports,
  loadSharedSolutionDesignLiveInputs
} from './resolveSharedSolutionDesignLiveState.js';

export interface AcceptSharedSolutionDesignDecisionInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly decisionKey: string;
  readonly targetState: 'ACCEPTED' | 'REJECTED';
  readonly rationale: string;
  readonly actor: AuthenticatedActor;
}

export interface AcceptSharedSolutionDesignDecisionResult {
  readonly designRevision: EpicSharedSolutionDesignRevision;
  readonly readiness: SharedSolutionDesignReadinessReport;
  readonly staleness: SharedSolutionDesignStalenessReport;
  readonly engineeringDecisionId: string;
}

export class AcceptSharedSolutionDesignDecisionUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly recordEngineeringDecisionUseCase: RecordEngineeringDecisionUseCase,
    private readonly transitionEngineeringDecisionUseCase: TransitionEngineeringDecisionUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(
    input: AcceptSharedSolutionDesignDecisionInput
  ): Promise<AcceptSharedSolutionDesignDecisionResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicSharedSolutionDesignRevisionId(input.revisionId);

    this.authz.authorize(input.actor, 'requirements:reconcile');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'transition shared solution design engineering decision'
      );
    }

    const rationale = input.rationale.trim();
    if (!rationale) {
      throw new EpicSharedSolutionDesignValidationError(
        'Decision transition rationale must be non-empty'
      );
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
    if (current.status === 'SUPERSEDED') {
      throw new EpicSharedSolutionDesignValidationError(
        `Shared solution design revision '${revisionId}' is already SUPERSEDED`
      );
    }

    const targetItem = current.designDecisions.find((d) => d.decisionKey === input.decisionKey);
    if (!targetItem) {
      throw new EpicSharedSolutionDesignNotFoundError(
        `${revisionId}:${input.decisionKey}`,
        productId
      );
    }

    if (targetItem.requiresFounderDecision || targetItem.decisionClass !== 'engineering-default') {
      throw new EpicSharedSolutionDesignAuthorityViolationError(
        `Decision '${input.decisionKey}' (${targetItem.decisionClass}) requires founder resolution and cannot be accepted as an engineering default`
      );
    }

    const scope = {
      kind: 'initiative' as const,
      productId,
      initiativeId
    };
    const engineeringDecisionId =
      targetItem.linkedEngineeringDecisionId ??
      deriveSharedSolutionDesignEngineeringDecisionId(candidate.id, targetItem.decisionKey);

    let existingDecision: EngineeringDecision | undefined =
      await this.requirementsRepo.getEngineeringDecision(engineeringDecisionId, scope);

    if (!existingDecision) {
      existingDecision = await this.recordEngineeringDecisionUseCase.execute({
        id: engineeringDecisionId,
        baselineId: current.pinnedInputs.approvedBaselineId,
        statement: targetItem.proposedChoice,
        rationale: targetItem.rationale,
        createdBy: input.actor.id,
        scope
      });
    }

    const updatedDecision =
      existingDecision.state === input.targetState
        ? existingDecision
        : await this.transitionEngineeringDecisionUseCase.execute({
            decisionId: engineeringDecisionId,
            newState: input.targetState,
            rationale,
            actorId: input.actor.id,
            scope
          });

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

    const updatedPinnedDecisions = live.engineeringDecisions.map((d) => ({
      decisionId: d.id,
      state: d.state,
      digest: computeEngineeringDecisionDigest(d),
      ...(d.acceptedBy ? { acceptedBy: d.acceptedBy } : {}),
      ...(d.acceptedAt ? { acceptedAt: d.acceptedAt } : {})
    }));
    if (!updatedPinnedDecisions.some((d) => d.decisionId === updatedDecision.id)) {
      updatedPinnedDecisions.push({
        decisionId: updatedDecision.id,
        state: updatedDecision.state,
        digest: computeEngineeringDecisionDigest(updatedDecision),
        ...(updatedDecision.acceptedBy ? { acceptedBy: updatedDecision.acceptedBy } : {}),
        ...(updatedDecision.acceptedAt ? { acceptedAt: updatedDecision.acceptedAt } : {})
      });
    }

    const updatedDesignDecisions = current.designDecisions.map((d) =>
      d.decisionKey === targetItem.decisionKey
        ? Object.freeze({
            ...d,
            status:
              input.targetState === 'ACCEPTED'
                ? ('accepted-engineering-decision' as const)
                : ('rejected' as const),
            linkedEngineeringDecisionId: updatedDecision.id
          })
        : d
    );

    const draftSuccessor = createEpicSharedSolutionDesignRevision({
      id: createEpicSharedSolutionDesignRevisionId(`ssd-rev-${randomUUID()}`),
      designId: current.designId,
      productId: current.productId,
      initiativeId: current.initiativeId,
      candidateId: current.candidateId,
      revisionNumber: current.revisionNumber + 1,
      supersedesRevisionId: current.id,
      status: 'READY_FOR_APPROVAL',
      pinnedInputs: Object.freeze({
        ...current.pinnedInputs,
        pinnedEngineeringDecisions: Object.freeze(updatedPinnedDecisions)
      }),
      rationaleSummary: current.rationaleSummary,
      sharedBoundaries: current.sharedBoundaries,
      integrationContracts: current.integrationContracts,
      migrationConstraints: current.migrationConstraints,
      securityConstraints: current.securityConstraints,
      uiDesignConstraints: current.uiDesignConstraints,
      designDecisions: updatedDesignDecisions,
      assumptions: current.assumptions,
      architectureConflicts: current.architectureConflicts,
      untrustedEvidenceCitations: current.untrustedEvidenceCitations,
      deferredToSdlc: current.deferredToSdlc,
      createdAt: now,
      createdBy: input.actor.id
    });

    const reports = evaluateSharedSolutionDesignLiveReports({
      revision: draftSuccessor,
      live
    });

    const finalSuccessor = createEpicSharedSolutionDesignRevision({
      id: draftSuccessor.id,
      designId: draftSuccessor.designId,
      productId: draftSuccessor.productId,
      initiativeId: draftSuccessor.initiativeId,
      candidateId: draftSuccessor.candidateId,
      revisionNumber: draftSuccessor.revisionNumber,
      supersedesRevisionId: draftSuccessor.supersedesRevisionId,
      status: reports.readiness.isReadyForApproval ? 'READY_FOR_APPROVAL' : 'PENDING_DECISIONS',
      pinnedInputs: draftSuccessor.pinnedInputs,
      rationaleSummary: draftSuccessor.rationaleSummary,
      sharedBoundaries: draftSuccessor.sharedBoundaries,
      integrationContracts: draftSuccessor.integrationContracts,
      migrationConstraints: draftSuccessor.migrationConstraints,
      securityConstraints: draftSuccessor.securityConstraints,
      uiDesignConstraints: draftSuccessor.uiDesignConstraints,
      designDecisions: draftSuccessor.designDecisions,
      assumptions: draftSuccessor.assumptions,
      architectureConflicts: draftSuccessor.architectureConflicts,
      untrustedEvidenceCitations: draftSuccessor.untrustedEvidenceCitations,
      deferredToSdlc: draftSuccessor.deferredToSdlc,
      createdAt: now,
      createdBy: input.actor.id
    });

    const persisted =
      await this.epicCompilationRepo.createSharedSolutionDesignRevision(finalSuccessor);

    return {
      designRevision: persisted,
      readiness: reports.readiness,
      staleness: reports.staleness,
      engineeringDecisionId: updatedDecision.id
    };
  }
}
