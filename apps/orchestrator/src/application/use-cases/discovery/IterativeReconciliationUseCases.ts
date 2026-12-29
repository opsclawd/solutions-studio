import crypto, { randomUUID } from 'node:crypto';
import {
  ArchivedScopeMutationError,
  createActorId,
  createContextManifestId,
  createDiscoveryReconciliationRun,
  createDiscoveryReconciliationRunId,
  createDiscoverySessionId,
  createProductId,
  createRequirementRevisionId,
  detectConflictingFounderDecisions,
  evaluateInitiativeStaleArtifacts,
  HumanActorRequiredForApprovalError,
  IdempotencyConflictError,
  isLegacyScope,
  now,
  type AuthenticatedActor,
  type ChangedRequirementEntry,
  type ChangedRequirementsSummary,
  type ConfirmedDesignObservation,
  type ContextManifest,
  type DiscoveryReconciliationRun,
  type DiscoverySession,
  type DiscoveryStalenessReport,
  type FindingId,
  type FounderDecisionId,
  type FounderDecisionRecord,
  type InitiativeScope,
  type RequirementEvidenceBasis,
  type RequirementId,
  type RequirementOrigin,
  type RequirementRevision,
  type RequirementRevisionId,
  type RequirementsBaseline,
  type SourceId,
  type SourceRevision
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import {
  DiscoverySessionNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { OperationalLogger } from '../../ports/observability/index.js';
import type { AssembleProductContextUseCase } from '../product/ContextAssemblyUseCases.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import type { CompileRequirementsUseCase } from '../CompileRequirementsUseCase.js';
import type { ReconcileRequirementsUseCase } from '../ReconcileRequirementsUseCase.js';
import type { RecordRequirementsDiscoveryUseCase } from '../RecordRequirementsDiscoveryUseCase.js';
import type { AnalyzeDiscoveryGapsUseCase } from '../AnalyzeDiscoveryGapsUseCase.js';
import type { GenerateClarificationProposalsUseCase } from '../GenerateClarificationProposalsUseCase.js';
import type { CreateRequirementsBaselineUseCase } from '../CreateRequirementsBaselineUseCase.js';
import {
  ConflictingFounderDecisionError,
  StaleReconciliationInputError
} from '../ClarificationProposalErrors.js';
import { OptimisticConcurrencyConflictError } from '../ReconciliationErrors.js';

function sha256Json(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
}

async function authorizeDiscoveryScope(params: {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly authorizationPolicy?: IAuthorizationPolicy;
  readonly productId: string;
  readonly sessionId: string;
  readonly actor: AuthenticatedActor;
  readonly action: 'candidate:approve' | 'baseline:create';
}): Promise<{ readonly session: DiscoverySession; readonly scope: InitiativeScope }> {
  if (params.authorizationPolicy) {
    params.authorizationPolicy.authorize(params.actor, params.action);
  }

  const productId = createProductId(params.productId);
  const product = await params.requirementsRepository.getProduct(productId);
  if (!product) {
    throw new UnknownProductError(productId);
  }
  if (product.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('product', productId, params.action);
  }

  const session = await params.jobRepository.getDiscoverySession(
    createDiscoverySessionId(params.sessionId),
    productId
  );
  if (!session || session.scope.productId !== productId || session.scope.kind !== 'initiative') {
    throw new DiscoverySessionNotFoundError(params.sessionId);
  }
  if (isLegacyScope(session.scope)) {
    throw new DiscoverySessionNotFoundError(params.sessionId);
  }

  const initiative = await params.requirementsRepository.getInitiative(
    session.scope.initiativeId,
    productId
  );
  if (!initiative) {
    throw new UnknownInitiativeError(session.scope.initiativeId, productId);
  }
  if (initiative.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError('initiative', initiative.id, params.action);
  }

  return { session, scope: session.scope };
}

async function loadAllRequirementRevisionsInScope(
  repository: IRequirementsRepository,
  scope: InitiativeScope
): Promise<{
  readonly allRevisions: readonly RequirementRevision[];
  readonly latestRevisions: readonly RequirementRevision[];
}> {
  const requirementIds = await repository.listRequirementIds(scope);
  const allRevisions: RequirementRevision[] = [];
  const latestRevisions: RequirementRevision[] = [];
  const seen = new Set<RequirementRevisionId>();
  for (const reqId of requirementIds) {
    const history = await repository.listRequirementRevisions(reqId, scope);
    if (history.length > 0) {
      latestRevisions.push(history[history.length - 1]);
    }
    for (const rev of history) {
      if (!seen.has(rev.id)) {
        seen.add(rev.id);
        allRevisions.push(rev);
      }
    }
  }
  return { allRevisions, latestRevisions };
}

export interface EvaluateDiscoveryStalenessDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
}

export class EvaluateDiscoveryStalenessUseCase {
  constructor(private readonly deps: EvaluateDiscoveryStalenessDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
  }): Promise<DiscoveryStalenessReport> {
    const productId = createProductId(input.productId);
    const session = await this.deps.jobRepository.getDiscoverySession(
      createDiscoverySessionId(input.sessionId),
      productId
    );
    if (!session || session.scope.productId !== productId || session.scope.kind !== 'initiative') {
      throw new DiscoverySessionNotFoundError(input.sessionId);
    }
    const scope = session.scope;

    const [
      baselines,
      reqData,
      sources,
      productDesignArtifacts,
      proposals,
      projections,
      productContextManifests,
      backlogExportMappings,
      decisions
    ] = await Promise.all([
      this.deps.requirementsRepository.listRequirementsBaselines(scope),
      loadAllRequirementRevisionsInScope(this.deps.requirementsRepository, scope),
      this.deps.requirementsRepository.listSourcesForScope(scope),
      this.deps.requirementsRepository.listDesignArtifacts(scope.productId),
      this.deps.requirementsRepository.listClarificationProposals(scope, {
        sessionId: session.id,
        includeHistory: true
      }),
      this.deps.requirementsRepository.listProjectionRecords(undefined, scope),
      this.deps.requirementsRepository.listContextManifests(scope.productId),
      this.deps.requirementsRepository.listBacklogExportMappings({ scope }),
      this.deps.requirementsRepository.listFounderDecisionRecords(scope, {
        sessionId: session.id
      })
    ]);

    const designArtifacts = productDesignArtifacts.filter(
      (a) => a.scope.kind === 'initiative' && a.scope.initiativeId === scope.initiativeId
    );
    const contextManifests = productContextManifests.filter(
      (m) => m.scope.kind === 'initiative' && m.scope.initiativeId === scope.initiativeId
    );

    const sourceRevisions: SourceRevision[] = [];
    for (const src of sources) {
      const revs = await this.deps.requirementsRepository.listSourceRevisions(src.id, src.scope);
      for (const r of revs) {
        sourceRevisions.push(r);
      }
    }

    const designRevisions = [];
    for (const artifact of designArtifacts) {
      const revs = await this.deps.requirementsRepository.listDesignArtifactRevisions(
        artifact.id,
        artifact.scope
      );
      for (const r of revs) {
        designRevisions.push(r);
      }
    }

    const founderDecisionSourceRevisionIds = decisions
      .map((d) => d.founderEvidenceSourceRevisionId)
      .filter((id): id is NonNullable<typeof id> => id !== undefined);

    return evaluateInitiativeStaleArtifacts({
      baselines,
      allRequirementRevisions: reqData.allRevisions,
      sources,
      sourceRevisions,
      designArtifacts,
      designRevisions,
      proposals,
      projections: projections.map((p) => ({
        id: p.id,
        baselineId: p.baselineId,
        target: p.artifactType,
        status: 'ACTIVE',
        requirementRevisionIds: p.metadata.requirementRevisionIds.map((id) =>
          createRequirementRevisionId(id)
        )
      })),
      contextManifests,
      backlogExportMappings,
      founderDecisionSourceRevisionIds
    });
  }
}

export interface ReconcileDiscoveryDecisionsDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly authorizationPolicy?: IAuthorizationPolicy;
  readonly assembleProductContextUseCase: AssembleProductContextUseCase;
  readonly compileRequirementsUseCase: CompileRequirementsUseCase;
  readonly reconcileRequirementsUseCase: ReconcileRequirementsUseCase;
  readonly recordRequirementsDiscoveryUseCase: RecordRequirementsDiscoveryUseCase;
  readonly analyzeDiscoveryGapsUseCase: AnalyzeDiscoveryGapsUseCase;
  readonly generateClarificationProposalsUseCase: GenerateClarificationProposalsUseCase;
  readonly evaluateDiscoveryStalenessUseCase: EvaluateDiscoveryStalenessUseCase;
}

export interface ReconcileDiscoveryDecisionsInput {
  readonly productId: string;
  readonly sessionId: string;
  readonly actor: AuthenticatedActor;
  readonly decisionIds?: readonly string[];
  readonly expectedSessionVersion?: number;
  readonly idempotencyKey?: string;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
  readonly jobId?: string;
}

export interface ReconcileDiscoveryDecisionsResult {
  readonly run: DiscoveryReconciliationRun;
  readonly changedRequirements: ChangedRequirementsSummary;
  readonly staleArtifacts: DiscoveryStalenessReport;
  readonly resolvedFindingIds: readonly FindingId[];
  readonly reopenedFindingIds: readonly FindingId[];
  readonly idempotentReplay: boolean;
}

export class ReconcileDiscoveryDecisionsUseCase {
  constructor(private readonly deps: ReconcileDiscoveryDecisionsDeps) {}

  async execute(
    input: ReconcileDiscoveryDecisionsInput
  ): Promise<ReconcileDiscoveryDecisionsResult> {
    const { session, scope } = await authorizeDiscoveryScope({
      requirementsRepository: this.deps.requirementsRepository,
      jobRepository: this.deps.jobRepository,
      authorizationPolicy: this.deps.authorizationPolicy,
      productId: input.productId,
      sessionId: input.sessionId,
      actor: input.actor,
      action: 'candidate:approve'
    });

    if (
      input.expectedSessionVersion !== undefined &&
      session.version !== input.expectedSessionVersion
    ) {
      throw new OptimisticConcurrencyConflictError(
        `DiscoverySession '${session.id}' version conflict: expected ${input.expectedSessionVersion}, actual ${session.version}`
      );
    }

    const allDecisions = await this.deps.requirementsRepository.listFounderDecisionRecords(scope, {
      sessionId: session.id
    });
    const targetedDecisions: FounderDecisionRecord[] =
      input.decisionIds !== undefined && input.decisionIds.length > 0
        ? allDecisions.filter((d) => input.decisionIds!.includes(d.id))
        : [...allDecisions];

    const proposals = await this.deps.requirementsRepository.listClarificationProposals(scope, {
      sessionId: session.id,
      includeHistory: true
    });
    const proposalById = new Map(proposals.map((p) => [p.id, p]));

    // 1. Fail-closed conflict detection before any canonical mutation
    const conflicts = detectConflictingFounderDecisions(targetedDecisions, proposals);
    if (conflicts.length > 0) {
      throw new ConflictingFounderDecisionError(
        `Conflicting founder decisions detected: ${conflicts.map((c) => c.reason).join('; ')}`,
        conflicts
      );
    }

    // 2. Fail-closed stale version/evidence detection before any canonical mutation
    const staleReasons: string[] = [];
    const supersededDecisionIds = new Set<FounderDecisionId>();
    for (const d of allDecisions) {
      if (d.supersedesDecisionId !== undefined) {
        supersededDecisionIds.add(d.supersedesDecisionId);
      }
    }
    const activeDecisions = targetedDecisions.filter((d) => !supersededDecisionIds.has(d.id));

    const productDesignArtifacts = await this.deps.requirementsRepository.listDesignArtifacts(
      scope.productId
    );
    const designArtifacts = productDesignArtifacts.filter(
      (a) => a.scope.kind === 'initiative' && a.scope.initiativeId === scope.initiativeId
    );
    const designArtifactById = new Map(designArtifacts.map((a) => [a.id, a]));

    for (const decision of activeDecisions) {
      const proposal = proposalById.get(decision.proposalId);
      if (proposal && (proposal.status === 'STALE' || proposal.status === 'SUPERSEDED')) {
        staleReasons.push(
          `Decision '${decision.id}' references ${proposal.status} proposal '${proposal.id}'`
        );
      }
      if (decision.founderEvidenceSourceId && decision.founderEvidenceSourceRevisionId) {
        const srcRevs = await this.deps.requirementsRepository.listSourceRevisions(
          decision.founderEvidenceSourceId,
          scope
        );
        const latestSrcRev = srcRevs.length > 0 ? srcRevs[srcRevs.length - 1] : undefined;
        if (latestSrcRev && latestSrcRev.id !== decision.founderEvidenceSourceRevisionId) {
          staleReasons.push(
            `Decision '${decision.id}' cites superseded founder source revision '${decision.founderEvidenceSourceRevisionId}'`
          );
        }
      }
      for (const dRef of decision.designReferences) {
        const artifact = designArtifactById.get(dRef.designArtifactId);
        if (
          artifact &&
          artifact.activeRevisionId !== undefined &&
          artifact.activeRevisionId !== dRef.designRevisionId
        ) {
          staleReasons.push(
            `Decision '${decision.id}' references superseded design revision '${dRef.designRevisionId}' (active: '${artifact.activeRevisionId}')`
          );
        }
      }
    }

    if (staleReasons.length > 0) {
      throw new StaleReconciliationInputError(
        `Stale reconciliation inputs detected: ${staleReasons.join('; ')}`,
        staleReasons
      );
    }

    const { latestRevisions: existingLatestRevs } = await loadAllRequirementRevisionsInScope(
      this.deps.requirementsRepository,
      scope
    );
    const inputDigest = sha256Json({
      sessionId: session.id,
      decisionIds: activeDecisions.map((d) => d.id).sort(),
      proposalVersions: activeDecisions
        .map((d) => `${d.proposalId}@${d.proposalVersionAfter}`)
        .sort(),
      activeDesignRevisionIds: designArtifacts
        .map((a) => `${a.id}@${a.activeRevisionId ?? 'none'}`)
        .sort()
    });

    // 3. Idempotency check
    let reusableFailedRun: DiscoveryReconciliationRun | undefined;
    if (input.idempotencyKey) {
      const existingRun =
        await this.deps.requirementsRepository.findDiscoveryReconciliationRunByIdempotencyKey(
          scope,
          session.id,
          input.idempotencyKey
        );
      if (existingRun) {
        if (existingRun.inputDigest !== inputDigest) {
          throw new IdempotencyConflictError(
            input.idempotencyKey,
            `Idempotency key '${input.idempotencyKey}' already used with a different reconciliation input digest`
          );
        }
        if (existingRun.status === 'completed') {
          return {
            run: existingRun,
            changedRequirements: existingRun.changedRequirements,
            staleArtifacts: existingRun.staleArtifacts,
            resolvedFindingIds: [],
            reopenedFindingIds: [],
            idempotentReplay: true
          };
        }
        if (existingRun.status === 'failed') {
          reusableFailedRun = existingRun;
        }
      }
    }

    const actorId = createActorId(input.actor.id);
    const startedAt = now();
    const emptyStaleReport = await this.deps.evaluateDiscoveryStalenessUseCase.execute({
      productId: scope.productId,
      sessionId: session.id
    });

    const runId = reusableFailedRun
      ? reusableFailedRun.id
      : createDiscoveryReconciliationRunId(`recrun-${randomUUID()}`);
    let run = createDiscoveryReconciliationRun({
      id: runId,
      scope,
      sessionId: session.id,
      idempotencyKey: input.idempotencyKey,
      inputDigest,
      decisionIds: activeDecisions.map((d) => d.id),
      changedRequirements: {
        revised: [],
        added: [],
        preservedAccepted: []
      },
      staleArtifacts: emptyStaleReport,
      status: 'running',
      ...(input.jobId !== undefined
        ? { jobId: input.jobId as DiscoveryReconciliationRun['jobId'] }
        : {}),
      actorId,
      createdAt: reusableFailedRun ? reusableFailedRun.createdAt : startedAt
    });
    if (reusableFailedRun) {
      await this.deps.requirementsRepository.updateDiscoveryReconciliationRun(run);
    } else {
      await this.deps.requirementsRepository.saveDiscoveryReconciliationRun(run);
    }

    try {
      // 4. Assemble fresh pinned ContextManifest including immutable founder-decision SourceRevisions
      const founderSourceIds = Array.from(
        new Set(
          activeDecisions
            .map((d) => d.founderEvidenceSourceId)
            .filter((id): id is SourceId => id !== undefined)
        )
      );
      const requiredSourceIds = Array.from(
        new Set([
          ...(session.featureIntentSourceId !== undefined ? [session.featureIntentSourceId] : []),
          ...founderSourceIds
        ])
      );

      const assembled = await this.deps.assembleProductContextUseCase.execute({
        productId: scope.productId,
        request: {
          initiativeId: scope.initiativeId,
          operationType: 'requirements-compile',
          focusQuery: session.featureIntentSummary,
          requireDesignArtifacts: false,
          requireRepositorySnapshot: false,
          relevanceMode: 'deterministic',
          ...(requiredSourceIds.length > 0 ? { requiredSourceIds } : {})
        },
        actorId,
        persist: true
      });

      const manifest: ContextManifest = assembled.manifest;

      const compileSourceRevisionIds = Array.from(
        new Set([
          ...manifest.sources.map((s) => s.revisionId),
          ...activeDecisions
            .map((d) => d.founderEvidenceSourceRevisionId)
            .filter((id): id is NonNullable<typeof id> => id !== undefined)
        ])
      );

      // 5. Non-persisting candidate compilation (fail-closed BEFORE any canonical mutation)
      const compileResult = await this.deps.compileRequirementsUseCase.compile({
        scope,
        sourceRevisionIds: compileSourceRevisionIds,
        contextManifest: manifest,
        resolvedContextEvidence: assembled.evidence,
        featureIntentSourceRevisionId: session.featureIntentSourceRevisionId,
        confirmedDesignObservations: input.confirmedDesignObservations,
        stageAgainstExisting: true,
        failOnInvalidReferences: true,
        persist: false
      });

      // 6. Apply canonical updates exclusively via ReconcileRequirementsUseCase & RecordRequirementsDiscoveryUseCase
      const latestByReqId = new Map<RequirementId, RequirementRevision>(
        existingLatestRevs.map((r) => [r.requirementId, r])
      );
      const latestByRevId = new Map<RequirementRevisionId, RequirementRevision>(
        existingLatestRevs.map((r) => [r.id, r])
      );

      const acceptedDecisions = activeDecisions.filter(
        (d) =>
          d.action === 'approve-recommended' ||
          d.action === 'select-alternative' ||
          d.action === 'modify'
      );

      const revisedEntries: ChangedRequirementEntry[] = [];
      const addedEntries: ChangedRequirementEntry[] = [];
      const touchedReqIds = new Set<RequirementId>();

      for (const staged of compileResult.stagedCandidateRequirements ?? []) {
        const existing = latestByReqId.get(staged.requirementId);
        const matchingDecisions = acceptedDecisions.filter(
          (d) =>
            (existing && d.affectedRequirementRevisionIds.includes(existing.id)) ||
            staged.evidence.some(
              (ev) =>
                d.founderEvidenceSourceRevisionId !== undefined &&
                ev.sourceRevisionId === d.founderEvidenceSourceRevisionId
            )
        );
        const primaryDecision = matchingDecisions[0];
        const isAssumed = matchingDecisions.some((d) => d.isAcceptedAssumption);
        const effectiveOrigin: RequirementOrigin = isAssumed ? 'ASSUMED' : staged.origin;
        const effectiveEvidenceBasis: RequirementEvidenceBasis | undefined = isAssumed
          ? 'assumption'
          : staged.evidenceBasis;

        const combinedEvidence = [...staged.evidence];
        for (const dec of matchingDecisions) {
          if (
            dec.founderEvidenceRef &&
            !combinedEvidence.some(
              (e) =>
                e.sourceRevisionId === dec.founderEvidenceRef!.sourceRevisionId &&
                e.locator === dec.founderEvidenceRef!.locator
            )
          ) {
            combinedEvidence.push(dec.founderEvidenceRef);
          }
        }

        if (existing) {
          const updated = await this.deps.reconcileRequirementsUseCase.reviseRequirement({
            revisionId: existing.id,
            statement: staged.statement,
            category: staged.category,
            origin: effectiveOrigin,
            evidenceBasis: effectiveEvidenceBasis,
            evidence: combinedEvidence,
            affectedActors: staged.affectedActors,
            dependencies: staged.dependencies,
            rationale:
              primaryDecision !== undefined
                ? `Iterative reconciliation from founder decision '${primaryDecision.id}': ${primaryDecision.rationale}`
                : 'Iterative reconciliation from founder decision queue',
            actorId,
            scope
          });
          touchedReqIds.add(updated.requirementId);
          revisedEntries.push({
            requirementId: updated.requirementId,
            previousRevisionId: existing.id,
            newRevisionId: updated.id,
            action: 'revised',
            reviewState: updated.reviewState,
            resolutionState: updated.resolutionState,
            decisionIds: matchingDecisions.map((d) => d.id),
            designReferences: matchingDecisions.flatMap((d) => d.designReferences)
          });
        } else {
          const created =
            await this.deps.recordRequirementsDiscoveryUseCase.recordRequirementDiscovery({
              requirementId: staged.requirementId,
              statement: staged.statement,
              category: staged.category,
              origin: effectiveOrigin,
              evidenceBasis: effectiveEvidenceBasis,
              evidence: combinedEvidence.map((e) => ({
                sourceRevisionId: e.sourceRevisionId,
                locator: e.locator
              })),
              contextManifest: manifest,
              confirmedDesignObservations: input.confirmedDesignObservations,
              affectedActors: staged.affectedActors,
              dependencies: staged.dependencies,
              rationale:
                primaryDecision !== undefined
                  ? `Introduced by founder decision '${primaryDecision.id}': ${primaryDecision.rationale}`
                  : 'Introduced by iterative decision reconciliation',
              actorId,
              scope
            });
          touchedReqIds.add(created.requirementId);
          addedEntries.push({
            requirementId: created.requirementId,
            newRevisionId: created.id,
            action: 'added',
            reviewState: created.reviewState,
            resolutionState: created.resolutionState,
            decisionIds: matchingDecisions.map((d) => d.id),
            designReferences: matchingDecisions.flatMap((d) => d.designReferences)
          });
        }
      }

      // Ensure accepted decisions targeting existing requirements that were NOT re-emitted by compiler
      // still produce traceable revisions if their founderEvidenceSourceRevisionId is not yet cited
      for (const dec of acceptedDecisions) {
        for (const targetRevId of dec.affectedRequirementRevisionIds) {
          const existing = latestByRevId.get(targetRevId);
          if (!existing || touchedReqIds.has(existing.requirementId)) {
            continue;
          }
          const alreadyCitesDecision =
            dec.founderEvidenceSourceRevisionId !== undefined &&
            existing.evidence.some(
              (ev) => ev.sourceRevisionId === dec.founderEvidenceSourceRevisionId
            );
          if (alreadyCitesDecision) {
            continue;
          }
          const nextEvidence = dec.founderEvidenceRef
            ? [...existing.evidence, dec.founderEvidenceRef]
            : [...existing.evidence];
          const isAssumed = dec.isAcceptedAssumption;
          const updated = await this.deps.reconcileRequirementsUseCase.reviseRequirement({
            revisionId: existing.id,
            origin: isAssumed ? 'ASSUMED' : existing.origin,
            evidenceBasis: isAssumed ? 'assumption' : existing.evidenceBasis,
            evidence: nextEvidence,
            rationale: `Updated per founder decision '${dec.id}' (${dec.action}): ${dec.rationale}`,
            actorId,
            scope
          });
          touchedReqIds.add(updated.requirementId);
          revisedEntries.push({
            requirementId: updated.requirementId,
            previousRevisionId: existing.id,
            newRevisionId: updated.id,
            action: 'revised',
            reviewState: updated.reviewState,
            resolutionState: updated.resolutionState,
            decisionIds: [dec.id],
            designReferences: dec.designReferences
          });
        }
      }

      const preservedAccepted = existingLatestRevs
        .filter(
          (r) =>
            !touchedReqIds.has(r.requirementId) &&
            r.reviewState === 'ACCEPTED' &&
            r.resolutionState === 'CLEAR'
        )
        .map((r) => r.id);

      const changedRequirements: ChangedRequirementsSummary = {
        revised: revisedEntries,
        added: addedEntries,
        preservedAccepted
      };

      // 7. Re-run gap analysis & refresh clarification proposals
      await this.deps.analyzeDiscoveryGapsUseCase.execute({
        scope,
        actorId,
        contextManifest: manifest,
        resolvedContextEvidence: assembled.evidence
      });

      await this.deps.generateClarificationProposalsUseCase.execute({
        scope,
        sessionId: session.id,
        actorId,
        contextManifestId: manifest.id
      });

      // 8. Evaluate stale dependent artifacts & commit completed reconciliation run
      const staleArtifacts = await this.deps.evaluateDiscoveryStalenessUseCase.execute({
        productId: scope.productId,
        sessionId: session.id
      });

      run = createDiscoveryReconciliationRun({
        ...run,
        contextManifestId: createContextManifestId(manifest.id),
        contextManifestHash: manifest.contextHash,
        changedRequirements,
        staleArtifacts,
        status: 'completed',
        completedAt: now()
      });
      await this.deps.requirementsRepository.updateDiscoveryReconciliationRun(run);

      OperationalLogger.log('command.executed', {
        command: 'reconcile_discovery_decisions',
        runId: run.id,
        sessionId: session.id,
        revisedCount: revisedEntries.length,
        addedCount: addedEntries.length,
        preservedCount: preservedAccepted.length
      });

      return {
        run,
        changedRequirements,
        staleArtifacts,
        resolvedFindingIds: [],
        reopenedFindingIds: [],
        idempotentReplay: false
      };
    } catch (err) {
      const failedRun = createDiscoveryReconciliationRun({
        ...run,
        status: 'failed',
        completedAt: now()
      });
      await this.deps.requirementsRepository.updateDiscoveryReconciliationRun(failedRun);
      throw err;
    }
  }
}

export interface FreezeSuccessorBaselineDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly authorizationPolicy?: IAuthorizationPolicy;
  readonly createRequirementsBaselineUseCase: CreateRequirementsBaselineUseCase;
  readonly evaluateDiscoveryStalenessUseCase: EvaluateDiscoveryStalenessUseCase;
}

export interface FreezeSuccessorBaselineInput {
  readonly productId: string;
  readonly sessionId: string;
  readonly actor: AuthenticatedActor;
  readonly id?: string;
  readonly requirementRevisions: readonly string[];
  readonly policyConstraintRevisions?: readonly string[];
  readonly supersedesBaselineId: string;
  readonly supersessionRationale: string;
  readonly contextManifestId?: string;
}

export class FreezeSuccessorBaselineUseCase {
  constructor(private readonly deps: FreezeSuccessorBaselineDeps) {}

  async execute(input: FreezeSuccessorBaselineInput): Promise<{
    readonly baseline: RequirementsBaseline;
    readonly staleArtifacts: DiscoveryStalenessReport;
  }> {
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Freezing a successor baseline requires an authenticated human actor, received '${input.actor.actorType}'`
      );
    }

    const { session, scope } = await authorizeDiscoveryScope({
      requirementsRepository: this.deps.requirementsRepository,
      jobRepository: this.deps.jobRepository,
      authorizationPolicy: this.deps.authorizationPolicy,
      productId: input.productId,
      sessionId: input.sessionId,
      actor: input.actor,
      action: 'baseline:create'
    });

    const baseline = await this.deps.createRequirementsBaselineUseCase.create({
      id: input.id,
      requirementRevisionIds: input.requirementRevisions,
      policyConstraintRevisionIds: input.policyConstraintRevisions,
      createdBy: input.actor.id,
      scope,
      supersedesBaselineId: input.supersedesBaselineId,
      supersessionRationale: input.supersessionRationale,
      contextManifestId: input.contextManifestId,
      sessionId: session.id
    });

    const staleArtifacts = await this.deps.evaluateDiscoveryStalenessUseCase.execute({
      productId: scope.productId,
      sessionId: session.id
    });

    return { baseline, staleArtifacts };
  }
}
