import crypto from 'node:crypto';
import {
  ArchivedScopeMutationError,
  createContextManifestId,
  createDiscoverySessionId,
  createSourceRevisionId,
  CrossScopeOwnershipError,
  DomainError,
  evaluateDecisionQueueReadiness,
  type ConfirmedDesignObservation,
  type ContextManifest,
  type JobResultReference,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import type {
  AssembleProductContextUseCase,
  GetContextManifestUseCase
} from '../use-cases/product/ContextAssemblyUseCases.js';
import type { CompileRequirementsUseCase } from '../use-cases/CompileRequirementsUseCase.js';
import type { AnalyzeDiscoveryGapsUseCase } from '../use-cases/AnalyzeDiscoveryGapsUseCase.js';
import type { GenerateClarificationProposalsUseCase } from '../use-cases/GenerateClarificationProposalsUseCase.js';
import type { ReconcileDiscoveryDecisionsUseCase } from '../use-cases/discovery/IterativeReconciliationUseCases.js';
import { IncompleteCompilationContextError } from '../use-cases/CompileRequirementsErrors.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';

function sha256Json(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
}

function assertConfirmedObservationsPinned(
  manifest: ContextManifest,
  observations?: readonly ConfirmedDesignObservation[]
): void {
  if (!observations || observations.length === 0) {
    return;
  }
  for (const obs of observations) {
    const pin = manifest.designContext.pinnedArtifacts.find(
      (p) => p.designArtifactId === obs.designArtifactId && p.revisionId === obs.designRevisionId
    );
    if (!pin) {
      throw new IncompleteCompilationContextError(
        `Confirmed design observation '${obs.observationId}' targets unpinned or stale design artifact '${obs.designArtifactId}' revision '${obs.designRevisionId}'`
      );
    }
    const screen = pin.screens.find((s) => s.screenId === obs.screenId);
    if (!screen) {
      throw new IncompleteCompilationContextError(
        `Confirmed design observation '${obs.observationId}' references unknown screen '${obs.screenId}' on design artifact '${obs.designArtifactId}'`
      );
    }
    if (obs.regionRef) {
      const region = (screen.regions ?? []).find((r) => r.regionRef === obs.regionRef);
      if (!region) {
        throw new IncompleteCompilationContextError(
          `Confirmed design observation '${obs.observationId}' references unknown region '${obs.regionRef}' on screen '${obs.screenId}'`
        );
      }
    }
  }
}

export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
  static readonly STAGES: readonly JobStageDescriptor[] = Object.freeze([
    {
      stageKey: 'validate-scope-and-inputs',
      stageLabel: 'Validate scope & pinned context',
      stageOrder: 0
    },
    {
      stageKey: 'compile-candidate-requirements',
      stageLabel: 'Compile candidate requirements & findings',
      stageOrder: 1
    },
    {
      stageKey: 'analyze-gaps-and-contradictions',
      stageLabel: 'Analyze cross-source gaps & contradictions',
      stageOrder: 2
    },
    {
      stageKey: 'generate-clarification-proposals',
      stageLabel: 'Generate contextual clarification proposals',
      stageOrder: 3
    },
    {
      stageKey: 'reconcile-founder-decisions',
      stageLabel: 'Reconcile founder decisions into canonical requirements',
      stageOrder: 4
    },
    {
      stageKey: 'finalize-session-snapshot',
      stageLabel: 'Finalize discovery session snapshot',
      stageOrder: 5
    }
  ]);

  readonly stages: readonly JobStageDescriptor[] = DiscoveryCompilationStagePipeline.STAGES;

  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly assembleContextUseCase: AssembleProductContextUseCase,
    private readonly getContextManifestUseCase: GetContextManifestUseCase,
    private readonly compileRequirementsUseCase: CompileRequirementsUseCase,
    private readonly analyzeDiscoveryGapsUseCase?: AnalyzeDiscoveryGapsUseCase,
    private readonly generateClarificationProposalsUseCase?: GenerateClarificationProposalsUseCase,
    private readonly reconcileDiscoveryDecisionsUseCase?: ReconcileDiscoveryDecisionsUseCase
  ) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    context.assertActive();
    const { job } = context;

    if (stage.stageKey === 'validate-scope-and-inputs') {
      await context.reportProgress('Validating scope, feature intent, and pinned context manifest');
      const product = await this.requirementsRepo.getProduct(job.scope.productId);
      if (!product) {
        throw new DomainError(`Product '${job.scope.productId}' was not found`);
      }
      if (product.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError('product', product.id, 'run discovery');
      }

      if (job.scope.kind === 'product') {
        if (job.kind === 'requirements-compile') {
          throw new DomainError(
            'Candidate requirements compilation requires an initiative-scoped discovery session'
          );
        }

        const resultRefs: JobResultReference[] = [];
        if (job.inputManifest.contextManifestId) {
          const manifest = await this.requirementsRepo.getContextManifest(
            job.inputManifest.contextManifestId,
            job.scope.productId
          );
          if (!manifest) {
            throw new CrossScopeOwnershipError(
              `Context manifest '${job.inputManifest.contextManifestId}' is unavailable in product '${job.scope.productId}'`
            );
          }
          if (manifest.contextHash !== job.inputManifest.contextManifestHash) {
            throw new DomainError(
              `Context manifest '${manifest.id}' hash mismatch against pinned job manifest`
            );
          }
          resultRefs.push({
            kind: 'context-manifest',
            id: manifest.id,
            digest: manifest.contextHash,
            label: `Pinned context (${manifest.completeness})`
          });
        }

        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            productId: job.scope.productId,
            contextManifestId: job.inputManifest.contextManifestId ?? null
          }),
          resultRefs,
          summary: job.inputManifest.contextManifestId
            ? `Scope verified with pinned context manifest ${job.inputManifest.contextManifestId}`
            : 'Product scope and input manifest verified'
        };
      }

      // Initiative-scoped discovery / requirements-compile
      const initiative = await this.requirementsRepo.getInitiative(
        job.scope.initiativeId,
        job.scope.productId
      );
      if (!initiative) {
        throw new DomainError(`Initiative '${job.scope.initiativeId}' was not found`);
      }
      if (initiative.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'run discovery');
      }

      const cfg = job.inputManifest.compilationConfig;
      const intentRevIdRaw = cfg?.featureIntentSourceRevisionId;
      if (!intentRevIdRaw) {
        throw new IncompleteCompilationContextError(
          'Initiative discovery compilation requires an immutable featureIntentSourceRevisionId'
        );
      }
      const intentRevId = createSourceRevisionId(intentRevIdRaw);
      const intentRecord = await this.requirementsRepo.getSourceRevision(intentRevId, job.scope);
      if (!intentRecord) {
        throw new IncompleteCompilationContextError(
          `Feature intent source revision '${intentRevId}' was not found in initiative scope`
        );
      }

      let manifest: ContextManifest;
      if (job.inputManifest.contextManifestId) {
        const loaded = await this.getContextManifestUseCase.execute({
          productId: job.scope.productId,
          manifestId: job.inputManifest.contextManifestId
        });
        manifest = loaded.manifest;
        if (
          manifest.scope.kind !== 'initiative' ||
          manifest.scope.initiativeId !== job.scope.initiativeId
        ) {
          throw new CrossScopeOwnershipError(
            `Context manifest '${manifest.id}' does not belong to initiative '${job.scope.initiativeId}'`
          );
        }
        if (
          job.inputManifest.contextManifestHash &&
          manifest.contextHash !== job.inputManifest.contextManifestHash
        ) {
          throw new DomainError(
            `Context manifest '${manifest.id}' hash mismatch against pinned job manifest`
          );
        }
      } else {
        const requiredSourceIds = Array.from(
          new Set<string>([
            ...(cfg?.requiredSourceIds ?? []),
            ...(cfg?.featureIntentSourceId ? [cfg.featureIntentSourceId] : [])
          ])
        );
        const assembled = await this.assembleContextUseCase.execute({
          productId: job.scope.productId,
          actorId: job.createdBy,
          persist: true,
          request: {
            initiativeId: job.scope.initiativeId,
            operationType: 'requirements-compile',
            relevanceMode: 'deterministic',
            focusQuery: job.inputManifest.parametersSummary,
            ...(requiredSourceIds.length > 0 ? { requiredSourceIds } : {}),
            ...(cfg?.excludedSourceIds ? { excludedSourceIds: [...cfg.excludedSourceIds] } : {}),
            ...(cfg?.selectedSourceRevisionIds
              ? { selectedSourceRevisionIds: { ...cfg.selectedSourceRevisionIds } }
              : {}),
            ...(cfg?.repositoryId ? { repositoryId: cfg.repositoryId } : {}),
            ...(cfg?.repositorySnapshotId
              ? { repositorySnapshotId: cfg.repositorySnapshotId }
              : {}),
            requireRepositorySnapshot: cfg?.requireRepositorySnapshot ?? false,
            ...(cfg?.productDesignSystemRevisionId
              ? { productDesignSystemRevisionId: cfg.productDesignSystemRevisionId }
              : {}),
            ...(cfg?.initiativeDesignPackageRevisionId
              ? { initiativeDesignPackageRevisionId: cfg.initiativeDesignPackageRevisionId }
              : {}),
            requireDesignArtifacts: cfg?.requireDesignArtifacts ?? false
          }
        });
        manifest = assembled.manifest;
      }

      assertConfirmedObservationsPinned(manifest, cfg?.confirmedDesignObservations);

      const resultRefs: JobResultReference[] = [
        {
          kind: 'source-revision',
          id: intentRevId,
          digest: intentRecord.revision.contentHash,
          revision: intentRecord.revision.revision,
          label: 'Feature intent source revision'
        },
        {
          kind: 'context-manifest',
          id: manifest.id,
          digest: manifest.contextHash,
          label: `Pinned context (${manifest.completeness})`
        }
      ];

      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          productId: job.scope.productId,
          initiativeId: job.scope.initiativeId,
          featureIntentSourceRevisionId: intentRevId,
          contextManifestId: manifest.id,
          contextManifestHash: manifest.contextHash
        }),
        resultRefs,
        summary: `Scope verified with pinned context manifest ${manifest.id}`
      };
    }

    if (stage.stageKey === 'compile-candidate-requirements') {
      if (job.inputManifest.compilationConfig?.reconciliationMode === 'iterative-reconciliation') {
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            skipped: true,
            reason: 'iterative-reconciliation'
          }),
          resultRefs: [],
          summary: 'Skipped initial compilation in iterative-reconciliation mode'
        };
      }
      if (job.scope.kind === 'product') {
        await context.reportProgress('Inspecting product baseline sources');
        const sourceCount = await this.requirementsRepo.countSourcesInProduct(job.scope.productId);
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            productId: job.scope.productId,
            sourceCount
          }),
          resultRefs: [],
          summary: `Product baseline inventory ready (${sourceCount} registered sources)`
        };
      }

      await context.reportProgress(
        'Compiling candidate requirements and findings from pinned context'
      );

      const manifestRef =
        job.checkpoints.flatMap((c) => c.resultRefs).find((r) => r.kind === 'context-manifest') ??
        (job.inputManifest.contextManifestId
          ? { kind: 'context-manifest' as const, id: job.inputManifest.contextManifestId }
          : undefined);

      if (!manifestRef) {
        throw new IncompleteCompilationContextError(
          'No pinned context manifest found from Stage 0 checkpoint'
        );
      }

      const loaded = await this.getContextManifestUseCase.execute({
        productId: job.scope.productId,
        manifestId: createContextManifestId(manifestRef.id)
      });

      const cfg = job.inputManifest.compilationConfig;
      const intentRevIdRaw = cfg?.featureIntentSourceRevisionId;
      if (!intentRevIdRaw) {
        throw new IncompleteCompilationContextError(
          'Missing featureIntentSourceRevisionId in job compilationConfig'
        );
      }
      const featureIntentSourceRevisionId = createSourceRevisionId(intentRevIdRaw);

      const sourceRevisionIds = Array.from(
        new Set<SourceRevisionId>([
          featureIntentSourceRevisionId,
          ...loaded.manifest.sources.map((s) => s.revisionId)
        ])
      );

      const compileResult = await this.compileRequirementsUseCase.compile({
        scope: job.scope,
        sourceRevisionIds,
        selectionMode: 'historical',
        contextManifest: loaded.manifest,
        resolvedContextEvidence: loaded.evidence,
        featureIntentSourceRevisionId,
        confirmedDesignObservations: cfg?.confirmedDesignObservations,
        stageAgainstExisting: true,
        failOnInvalidReferences: true
      });

      const resultRefs: JobResultReference[] = [
        ...compileResult.acceptedRequirementRevisions.map((id) => ({
          kind: 'requirement-revision' as const,
          id,
          label: 'Candidate requirement revision'
        })),
        ...compileResult.acceptedFindingIds.map((id) => ({
          kind: 'candidate-finding' as const,
          id,
          label: 'Candidate finding'
        }))
      ];

      const stagedCount = compileResult.stagedRevisionIds?.length ?? 0;
      const unchangedCount = compileResult.unchangedRequirementRevisions?.length ?? 0;
      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          acceptedRequirementRevisions: compileResult.acceptedRequirementRevisions,
          acceptedFindingIds: compileResult.acceptedFindingIds
        }),
        resultRefs,
        summary: `Compiled ${compileResult.acceptedRequirementRevisions.length} requirements (${stagedCount} staged, ${unchangedCount} unchanged) and ${compileResult.acceptedFindingIds.length} findings`
      };
    }

    if (stage.stageKey === 'analyze-gaps-and-contradictions') {
      if (job.inputManifest.compilationConfig?.reconciliationMode === 'iterative-reconciliation') {
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            skipped: true,
            reason: 'iterative-reconciliation'
          }),
          resultRefs: [],
          summary: 'Skipped standalone gap analysis in iterative-reconciliation mode'
        };
      }
      if (job.scope.kind === 'product' || !this.analyzeDiscoveryGapsUseCase) {
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            skipped: true,
            scopeKind: job.scope.kind
          }),
          resultRefs: [],
          summary: 'Cross-source gap analysis skipped for product-scoped discovery'
        };
      }

      await context.reportProgress(
        'Running cross-source gap, contradiction, and design-conflict analysis'
      );

      const manifestRef =
        job.checkpoints.flatMap((c) => c.resultRefs).find((r) => r.kind === 'context-manifest') ??
        (job.inputManifest.contextManifestId
          ? { kind: 'context-manifest' as const, id: job.inputManifest.contextManifestId }
          : undefined);

      const loaded = manifestRef
        ? await this.getContextManifestUseCase.execute({
            productId: job.scope.productId,
            manifestId: createContextManifestId(manifestRef.id)
          })
        : undefined;

      const cfg = job.inputManifest.compilationConfig;
      const analysis = await this.analyzeDiscoveryGapsUseCase.execute({
        scope: job.scope,
        ...(loaded
          ? { contextManifest: loaded.manifest, resolvedContextEvidence: loaded.evidence }
          : {}),
        ...(cfg?.confirmedDesignObservations
          ? { confirmedDesignObservations: cfg.confirmedDesignObservations }
          : {}),
        actorId: job.createdBy
      });

      const resultRefs: JobResultReference[] = analysis.findings.map((f) => ({
        kind: 'candidate-finding' as const,
        id: f.id,
        label: `Candidate finding (${f.severity ?? 'blocker'})`
      }));

      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          inputDigest: analysis.inputDigest,
          findingIds: analysis.findings.map((f) => f.id)
        }),
        resultRefs,
        summary: `Analyzed cross-source gaps: ${analysis.blockerCount} blocker(s), ${analysis.advisoryCount} advisory (${analysis.createdCount} created, ${analysis.supersededCount} superseded)`
      };
    }

    if (stage.stageKey === 'generate-clarification-proposals') {
      const cfg = job.inputManifest.compilationConfig;
      if (cfg?.reconciliationMode === 'iterative-reconciliation') {
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            skipped: true,
            reason: 'iterative-reconciliation'
          }),
          resultRefs: [],
          summary: 'Skipped initial proposal generation in iterative-reconciliation mode'
        };
      }
      if (job.scope.kind === 'product' || !this.generateClarificationProposalsUseCase) {
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            skipped: true,
            scopeKind: job.scope.kind
          }),
          resultRefs: [],
          summary: 'Clarification proposal generation skipped for product-scoped discovery'
        };
      }

      const sessionId = job.sessionId ? createDiscoverySessionId(job.sessionId) : undefined;
      const priorWaitingCheckpoint = job.checkpoints.find(
        (c) =>
          c.stageKey === 'generate-clarification-proposals' && c.status === 'waiting-for-decision'
      );

      if (priorWaitingCheckpoint) {
        const proposals = await this.requirementsRepo.listClarificationProposals(job.scope, {
          ...(sessionId ? { sessionId } : {}),
          includeHistory: true
        });
        const remediationPaths = await this.requirementsRepo.listClarificationRemediationPaths(
          job.scope,
          { ...(sessionId ? { sessionId } : {}) }
        );
        const readiness = evaluateDecisionQueueReadiness(proposals, remediationPaths);
        const decisionRefs: JobResultReference[] = readiness.blockingProposalIds.map((id) => ({
          kind: 'decision-batch' as const,
          id,
          label: 'Pending founder decision'
        }));

        if (cfg?.pauseForDecisions === true && !readiness.isDecisionQueueClear) {
          return {
            kind: 'waiting-for-decision',
            outputDigest: sha256Json({
              stage: stage.stageKey,
              waiting: true,
              blockingProposalIds: readiness.blockingProposalIds
            }),
            waitingReason:
              readiness.blockingReasons[0] ??
              'Waiting for founder decisions in the clarification queue',
            resultRefs: decisionRefs,
            summary: `Still waiting for ${readiness.blockingProposalIds.length} founder decision(s)`
          };
        }

        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            resumedFromWaiting: true,
            proposalIds: proposals.map((p) => p.id)
          }),
          resultRefs: proposals.map((p) => ({
            kind: 'decision-batch' as const,
            id: p.id,
            digest: p.inputDigest,
            label: `Clarification proposal (${p.status})`
          })),
          summary: 'Founder decision queue cleared; resuming to reconciliation'
        };
      }

      await context.reportProgress(
        'Generating grouped contextual clarification proposals and remediation paths'
      );

      const manifestRef =
        job.checkpoints.flatMap((c) => c.resultRefs).find((r) => r.kind === 'context-manifest') ??
        (job.inputManifest.contextManifestId
          ? { kind: 'context-manifest' as const, id: job.inputManifest.contextManifestId }
          : undefined);

      const generated = await this.generateClarificationProposalsUseCase.execute({
        scope: job.scope,
        ...(sessionId ? { sessionId } : {}),
        ...(manifestRef ? { contextManifestId: createContextManifestId(manifestRef.id) } : {}),
        ...(cfg?.confirmedDesignObservations
          ? { confirmedDesignObservations: cfg.confirmedDesignObservations }
          : {}),
        actorId: job.createdBy
      });

      const resultRefs: JobResultReference[] = [
        ...generated.proposals.map((p) => ({
          kind: 'decision-batch' as const,
          id: p.id,
          digest: p.inputDigest,
          label: `Clarification proposal (${p.status})`
        }))
      ];

      if (cfg?.pauseForDecisions === true) {
        const readiness = evaluateDecisionQueueReadiness(
          generated.proposals,
          generated.remediationPaths
        );
        if (!readiness.isDecisionQueueClear) {
          return {
            kind: 'waiting-for-decision',
            outputDigest: sha256Json({
              stage: stage.stageKey,
              waiting: true,
              blockingProposalIds: readiness.blockingProposalIds
            }),
            waitingReason:
              readiness.blockingReasons[0] ??
              'Paused for founder decisions in the clarification queue',
            resultRefs: readiness.blockingProposalIds.map((id) => ({
              kind: 'decision-batch' as const,
              id,
              label: 'Pending founder decision'
            })),
            summary: `Paused for ${readiness.blockingProposalIds.length} founder decision(s)`
          };
        }
      }

      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          proposalIds: generated.proposals.map((p) => p.id),
          remediationPathIds: generated.remediationPaths.map((r) => r.id)
        }),
        resultRefs,
        summary: `Generated ${generated.createdCount} clarification proposal(s) (${generated.reusedCount} reused, ${generated.supersededCount} superseded, ${generated.remediationPaths.length} remediation path(s))`
      };
    }

    if (stage.stageKey === 'reconcile-founder-decisions') {
      const cfg = job.inputManifest.compilationConfig;
      const shouldReconcile =
        cfg?.pauseForDecisions === true || cfg?.reconciliationMode === 'iterative-reconciliation';
      if (
        job.scope.kind === 'product' ||
        !this.reconcileDiscoveryDecisionsUseCase ||
        !shouldReconcile ||
        !job.sessionId
      ) {
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            skipped: true
          }),
          resultRefs: [],
          summary: 'Iterative decision reconciliation skipped (standard discovery mode)'
        };
      }

      await context.reportProgress('Reconciling founder decisions into canonical requirements');
      const sessionId = createDiscoverySessionId(job.sessionId);
      const sessionDecisions = await this.requirementsRepo.listFounderDecisionRecords(job.scope, {
        sessionId
      });
      const activeDecisionIds =
        cfg?.decisionIds && cfg.decisionIds.length > 0
          ? [...cfg.decisionIds].sort()
          : sessionDecisions.map((d) => d.id).sort();
      const decisionSetDigest = sha256Json({
        decisionIds: activeDecisionIds,
        reconciliationMode: cfg?.reconciliationMode ?? 'standard'
      });
      const reconciled = await this.reconcileDiscoveryDecisionsUseCase.execute({
        productId: job.scope.productId,
        sessionId: job.sessionId,
        actor: {
          id: job.createdBy,
          actorType: 'human',
          name: job.createdBy,
          capabilities: new Set(['candidate:approve'])
        },
        decisionIds: cfg?.decisionIds,
        idempotencyKey: `job:${job.id}:reconcile:${decisionSetDigest.slice(0, 16)}`,
        confirmedDesignObservations: cfg?.confirmedDesignObservations,
        jobId: job.id
      });

      const resultRefs: JobResultReference[] = [
        ...reconciled.changedRequirements.revised.map((r) => ({
          kind: 'requirement-revision' as const,
          id: r.newRevisionId,
          label: 'Revised requirement candidate (PENDING)'
        })),
        ...reconciled.changedRequirements.added.map((r) => ({
          kind: 'requirement-revision' as const,
          id: r.newRevisionId,
          label: 'Added requirement candidate (PENDING)'
        }))
      ];

      if (cfg?.pauseForDecisions === true) {
        const sessionId = createDiscoverySessionId(job.sessionId);
        const proposals = await this.requirementsRepo.listClarificationProposals(job.scope, {
          sessionId,
          includeHistory: true
        });
        const remediationPaths = await this.requirementsRepo.listClarificationRemediationPaths(
          job.scope,
          { sessionId }
        );
        const readiness = evaluateDecisionQueueReadiness(proposals, remediationPaths);
        if (!readiness.isDecisionQueueClear) {
          return {
            kind: 'waiting-for-decision',
            outputDigest: sha256Json({
              stage: stage.stageKey,
              waiting: true,
              blockingProposalIds: readiness.blockingProposalIds
            }),
            waitingReason:
              readiness.blockingReasons[0] ??
              'New blocking decisions surfaced after iterative reconciliation',
            resultRefs: readiness.blockingProposalIds.map((id) => ({
              kind: 'decision-batch' as const,
              id,
              label: 'Pending founder decision'
            })),
            summary: `Reconciled ${reconciled.changedRequirements.revised.length} revised / ${reconciled.changedRequirements.added.length} added; paused for ${readiness.blockingProposalIds.length} decision(s)`
          };
        }
      }

      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          runId: reconciled.run.id,
          revised: reconciled.changedRequirements.revised.map((r) => r.newRevisionId),
          added: reconciled.changedRequirements.added.map((r) => r.newRevisionId)
        }),
        resultRefs,
        summary: `Reconciled founder decisions: ${reconciled.changedRequirements.revised.length} revised, ${reconciled.changedRequirements.added.length} added, ${reconciled.changedRequirements.preservedAccepted.length} preserved`
      };
    }

    if (stage.stageKey === 'finalize-session-snapshot') {
      await context.reportProgress('Finalizing discovery session snapshot');
      const sessionRef: JobResultReference = {
        kind: 'discovery-session',
        id: job.sessionId ?? job.id,
        digest: job.inputManifest.inputDigest,
        label: 'Discovery compilation completed'
      };
      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          sessionId: job.sessionId ?? null,
          inputDigest: job.inputManifest.inputDigest
        }),
        resultRefs: [sessionRef],
        summary: 'Discovery session snapshot finalized'
      };
    }

    throw new DomainError(`Unknown discovery stage '${stage.stageKey}'`);
  }
}
