import { randomUUID } from 'node:crypto';
import {
  createEpicCompilationCandidateId,
  createEpicSharedSolutionDesignRevision,
  createEpicSharedSolutionDesignRevisionId,
  createInitiativeId,
  createProductId,
  deriveSharedSolutionDesignAssumptionDecisionId,
  deriveSharedSolutionDesignConflictDecisionId,
  EpicCompilationCandidateNotFoundError,
  EpicSharedSolutionDesignNotFoundError,
  EpicSharedSolutionDesignValidationError,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  resolveFinding,
  type AuthenticatedActor,
  type EngineeringDecision,
  type EngineeringDecisionId,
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

export type SharedSolutionDesignBlockerResolutionAction = 'verify' | 'accept' | 'dismiss';

export interface ResolveSharedSolutionDesignAssumptionInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly assumptionKey: string;
  readonly action: SharedSolutionDesignBlockerResolutionAction;
  readonly rationale: string;
  readonly actor: AuthenticatedActor;
}

export interface ResolveSharedSolutionDesignConflictInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly revisionId: string;
  readonly conflictKey: string;
  readonly action: SharedSolutionDesignBlockerResolutionAction;
  readonly rationale: string;
  readonly actor: AuthenticatedActor;
}

export interface ResolveSharedSolutionDesignBlockerResult {
  readonly designRevision: EpicSharedSolutionDesignRevision;
  readonly readiness: SharedSolutionDesignReadinessReport;
  readonly staleness: SharedSolutionDesignStalenessReport;
  readonly engineeringDecisionId: string;
}

export class ResolveSharedSolutionDesignBlockerUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly recordEngineeringDecisionUseCase: RecordEngineeringDecisionUseCase,
    private readonly transitionEngineeringDecisionUseCase: TransitionEngineeringDecisionUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async resolveAssumption(
    input: ResolveSharedSolutionDesignAssumptionInput
  ): Promise<ResolveSharedSolutionDesignBlockerResult> {
    return this.executeResolution({
      ...input,
      kind: 'assumption',
      itemKey: input.assumptionKey
    });
  }

  async resolveConflict(
    input: ResolveSharedSolutionDesignConflictInput
  ): Promise<ResolveSharedSolutionDesignBlockerResult> {
    return this.executeResolution({
      ...input,
      kind: 'conflict',
      itemKey: input.conflictKey
    });
  }

  private async executeResolution(input: {
    readonly kind: 'assumption' | 'conflict';
    readonly productId: string;
    readonly initiativeId: string;
    readonly candidateId: string;
    readonly revisionId: string;
    readonly itemKey: string;
    readonly action: SharedSolutionDesignBlockerResolutionAction;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
  }): Promise<ResolveSharedSolutionDesignBlockerResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const revisionId = createEpicSharedSolutionDesignRevisionId(input.revisionId);

    this.authz.authorize(input.actor, 'requirements:reconcile');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(`resolve shared solution design ${input.kind}`);
    }

    const rationale = input.rationale.trim();
    if (!rationale) {
      throw new EpicSharedSolutionDesignValidationError(
        `Resolution rationale for ${input.kind} must be non-empty`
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
    if (current.status === 'SUPERSEDED' || current.status === 'APPROVED') {
      throw new EpicSharedSolutionDesignValidationError(
        `Shared solution design revision '${revisionId}' is ${current.status} and cannot be modified`
      );
    }

    let decisionId: EngineeringDecisionId;
    let statement: string;

    if (input.kind === 'assumption') {
      const target = current.assumptions.find((a) => a.assumptionKey === input.itemKey);
      if (!target) {
        throw new EpicSharedSolutionDesignNotFoundError(
          `${revisionId}:${input.itemKey}`,
          productId
        );
      }
      decisionId = deriveSharedSolutionDesignAssumptionDecisionId(
        candidate.id,
        target.assumptionKey
      );
      statement = `[${input.action.toUpperCase()}] Assumption (${target.assumptionKey}): ${target.statement}`;
    } else {
      const target = current.architectureConflicts.find((c) => c.conflictKey === input.itemKey);
      if (!target) {
        throw new EpicSharedSolutionDesignNotFoundError(
          `${revisionId}:${input.itemKey}`,
          productId
        );
      }
      decisionId = deriveSharedSolutionDesignConflictDecisionId(candidate.id, target.conflictKey);
      statement = `[${input.action.toUpperCase()}] Conflict (${target.conflictKey}): ${target.description}`;
    }

    const scope = {
      kind: 'initiative' as const,
      productId,
      initiativeId
    };

    let existingDecision: EngineeringDecision | undefined =
      await this.requirementsRepo.getEngineeringDecision(decisionId, scope);

    if (!existingDecision) {
      existingDecision = await this.recordEngineeringDecisionUseCase.execute({
        id: decisionId,
        baselineId: current.pinnedInputs.approvedBaselineId,
        statement,
        rationale,
        createdBy: input.actor.id,
        scope
      });
    }

    const updatedDecision =
      existingDecision.state === 'ACCEPTED'
        ? existingDecision
        : await this.transitionEngineeringDecisionUseCase.execute({
            decisionId,
            newState: 'ACCEPTED',
            rationale,
            actorId: input.actor.id,
            scope
          });

    const now = nowInstant();

    if (
      input.kind === 'conflict' &&
      typeof this.requirementsRepo.listCandidateFindings === 'function' &&
      typeof this.requirementsRepo.transitionCandidateFinding === 'function'
    ) {
      const findingId = `finding-ssd-conflict-${candidate.id}-${input.itemKey}`;
      const existingFindings = await this.requirementsRepo.listCandidateFindings(scope);
      const openConflictFinding = existingFindings.find(
        (f) => f.id === findingId && f.disposition === 'OPEN'
      );
      if (openConflictFinding) {
        const resolvedFinding = resolveFinding(openConflictFinding, rationale);
        await this.requirementsRepo.transitionCandidateFinding(
          resolvedFinding,
          {
            id: randomUUID(),
            entityType: 'finding',
            entityId: openConflictFinding.id,
            previousDisposition: openConflictFinding.disposition,
            newDisposition: 'RESOLVED',
            rationale,
            actorId: input.actor.id,
            recordedAt: now,
            scope
          },
          'OPEN'
        );
      }
    }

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

    const provenanceRef = Object.freeze({
      kind: 'engineering-decision' as const,
      id: updatedDecision.id,
      digest: computeEngineeringDecisionDigest(updatedDecision)
    });

    const assumptionStatusMap = {
      verify: 'verified',
      accept: 'accepted-by-founder',
      dismiss: 'rejected'
    } as const;

    const updatedAssumptions =
      input.kind === 'assumption'
        ? current.assumptions.map((a) =>
            a.assumptionKey === input.itemKey
              ? Object.freeze({
                  ...a,
                  groundedInEvidence: input.action === 'verify' ? true : a.groundedInEvidence,
                  status: assumptionStatusMap[input.action],
                  rationale,
                  resolvedByRef: provenanceRef
                })
              : a
          )
        : current.assumptions;

    const updatedConflicts =
      input.kind === 'conflict'
        ? current.architectureConflicts.map((c) =>
            c.conflictKey === input.itemKey
              ? Object.freeze({
                  ...c,
                  resolutionStatus: 'resolved-by-decision' as const,
                  resolvedByRef: provenanceRef,
                  linkedRefId: updatedDecision.id
                })
              : c
          )
        : current.architectureConflicts;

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
      designDecisions: current.designDecisions,
      assumptions: Object.freeze(updatedAssumptions),
      architectureConflicts: Object.freeze(updatedConflicts),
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
