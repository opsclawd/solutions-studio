import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AnalyzeDiscoverySessionRequestDtoSchema,
  BulkApproveDecisionsRequestDtoSchema,
  BulkDecisionPreviewRequestDtoSchema,
  CompileDiscoverySessionRequestDtoSchema,
  DiscoverySessionStatusSchema,
  FreezeDiscoveryBaselineRequestDtoSchema,
  FreezeSuccessorBaselineRequestDtoSchema,
  ReconcileDiscoverySessionRequestDtoSchema,
  RecordFounderDecisionRequestDtoSchema,
  ReopenDiscoveryScopeRequestDtoSchema,
  ReverseFounderDecisionRequestDtoSchema,
  StartDiscoverySessionRequestDtoSchema
} from '@solutions-studio/contracts';
import { InvalidScopeError } from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  AnalyzeDiscoverySessionUseCase,
  CompileDiscoverySessionUseCase,
  GenerateDiscoveryProposalsUseCase,
  GetDiscoveryProposalUseCase,
  GetDiscoverySessionUseCase,
  ListDiscoveryProposalsUseCase,
  ListDiscoverySessionsUseCase,
  StartDiscoverySessionUseCase
} from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';
import type {
  BulkApproveFounderDecisionsUseCase,
  ListFounderDecisionsUseCase,
  PreviewBulkFounderDecisionsUseCase,
  RecordFounderDecisionUseCase,
  ReverseFounderDecisionUseCase
} from '../../application/use-cases/discovery/FounderDecisionUseCases.js';
import type {
  EvaluateDiscoveryStalenessUseCase,
  FreezeSuccessorBaselineUseCase,
  ReconcileDiscoveryDecisionsUseCase
} from '../../application/use-cases/discovery/IterativeReconciliationUseCases.js';
import type {
  EvaluateDiscoveryReadinessUseCase,
  FreezeDiscoveryBaselineUseCase,
  ReopenDiscoveryScopeUseCase
} from '../../application/use-cases/discovery/DiscoveryReadinessUseCases.js';
import { mapCandidateFindingToDto, mapRequirementsBaselineToDto } from '../dto-mappers.js';
import {
  isAsyncOperationRequested,
  type AsyncOperationRegistry
} from '../asyncOperationRegistry.js';

export interface DiscoverySessionsRoutesOptions {
  readonly startDiscoverySessionUseCase: StartDiscoverySessionUseCase;
  readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
  readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
  readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
  readonly generateDiscoveryProposalsUseCase?: GenerateDiscoveryProposalsUseCase;
  readonly listDiscoveryProposalsUseCase?: ListDiscoveryProposalsUseCase;
  readonly getDiscoveryProposalUseCase?: GetDiscoveryProposalUseCase;
  readonly recordFounderDecisionUseCase?: RecordFounderDecisionUseCase;
  readonly previewBulkFounderDecisionsUseCase?: PreviewBulkFounderDecisionsUseCase;
  readonly bulkApproveFounderDecisionsUseCase?: BulkApproveFounderDecisionsUseCase;
  readonly listFounderDecisionsUseCase?: ListFounderDecisionsUseCase;
  readonly reverseFounderDecisionUseCase?: ReverseFounderDecisionUseCase;
  readonly reconcileDiscoveryDecisionsUseCase?: ReconcileDiscoveryDecisionsUseCase;
  readonly evaluateDiscoveryStalenessUseCase?: EvaluateDiscoveryStalenessUseCase;
  readonly freezeSuccessorBaselineUseCase?: FreezeSuccessorBaselineUseCase;
  readonly evaluateDiscoveryReadinessUseCase?: EvaluateDiscoveryReadinessUseCase;
  readonly freezeDiscoveryBaselineUseCase?: FreezeDiscoveryBaselineUseCase;
  readonly reopenDiscoveryScopeUseCase?: ReopenDiscoveryScopeUseCase;
  readonly authorizer?: IAuthorizationPolicy;
  readonly asyncOperationRegistry?: AsyncOperationRegistry;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const SessionParamsSchema = z.object({
  productId: z.string().min(1),
  sessionId: z.string().min(1)
});

const ProposalParamsSchema = z.object({
  productId: z.string().min(1),
  sessionId: z.string().min(1),
  proposalId: z.string().min(1)
});

const ListQuerySchema = z.object({
  initiativeId: z.string().min(1).optional(),
  status: DiscoverySessionStatusSchema.optional(),
  limit: z.coerce.number().int().positive().max(200).optional()
});

function readOptionalHeader(request: FastifyRequest, headerName: string): string | undefined {
  const raw = request.headers[headerName];
  if (raw === undefined) {
    return undefined;
  }
  if (Array.isArray(raw)) {
    throw new InvalidScopeError(`Multiple values provided for header '${headerName}'`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new InvalidScopeError(`Header '${headerName}' must not be empty`);
  }
  return trimmed;
}

function assertHeaderProductMatchesPath(request: FastifyRequest, productId: string): void {
  const headerProductId = readOptionalHeader(request, 'x-product-id');
  if (headerProductId !== undefined && headerProductId !== productId) {
    throw new InvalidScopeError(
      `X-Product-Id header ('${headerProductId}') does not match route productId ('${productId}')`
    );
  }
}

export async function discoverySessionsRoutes(
  app: FastifyInstance,
  options: DiscoverySessionsRoutesOptions
): Promise<void> {
  app.post('/api/products/:productId/discovery-sessions', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const body = StartDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
    const result = await options.startDiscoverySessionUseCase.execute({
      productId: params.productId,
      ...(body.initiativeId !== undefined ? { initiativeId: body.initiativeId } : {}),
      title: body.title,
      ...(body.featureIntent !== undefined ? { featureIntent: body.featureIntent } : {}),
      ...(body.featureIntentSummary !== undefined
        ? { featureIntentSummary: body.featureIntentSummary }
        : {}),
      ...(body.featureIntentSourceId !== undefined
        ? { featureIntentSourceId: body.featureIntentSourceId }
        : {}),
      ...(body.contextManifestId !== undefined
        ? { contextManifestId: body.contextManifestId }
        : {}),
      ...(body.repositoryId !== undefined ? { repositoryId: body.repositoryId } : {}),
      ...(body.repositorySnapshotId !== undefined
        ? { repositorySnapshotId: body.repositorySnapshotId }
        : {}),
      ...(body.requiredSourceIds !== undefined
        ? { requiredSourceIds: body.requiredSourceIds }
        : {}),
      ...(body.excludedSourceIds !== undefined
        ? { excludedSourceIds: body.excludedSourceIds }
        : {}),
      ...(body.selectedSourceRevisionIds !== undefined
        ? { selectedSourceRevisionIds: body.selectedSourceRevisionIds }
        : {}),
      ...(body.productDesignSystemRevisionId !== undefined
        ? { productDesignSystemRevisionId: body.productDesignSystemRevisionId }
        : {}),
      ...(body.initiativeDesignPackageRevisionId !== undefined
        ? { initiativeDesignPackageRevisionId: body.initiativeDesignPackageRevisionId }
        : {}),
      ...(body.requireDesignArtifacts !== undefined
        ? { requireDesignArtifacts: body.requireDesignArtifacts }
        : {}),
      ...(body.requireRepositorySnapshot !== undefined
        ? { requireRepositorySnapshot: body.requireRepositorySnapshot }
        : {}),
      ...(body.confirmedDesignObservations !== undefined
        ? { confirmedDesignObservations: body.confirmedDesignObservations }
        : {}),
      ...(body.pauseForDecisions !== undefined
        ? { pauseForDecisions: body.pauseForDecisions }
        : {}),
      ...(body.idempotencyKey !== undefined ? { idempotencyKey: body.idempotencyKey } : {}),
      actor: request.actor!
    });
    return reply.status(result.idempotentReplay ? 200 : 201).send(result);
  });

  app.post(
    '/api/products/:productId/discovery-sessions/:sessionId/compile',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = SessionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, params.productId);
      const body = CompileDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
      const result = await options.compileDiscoverySessionUseCase.execute({
        productId: params.productId,
        sessionId: params.sessionId,
        ...(body.featureIntent !== undefined ? { featureIntent: body.featureIntent } : {}),
        ...(body.featureIntentSummary !== undefined
          ? { featureIntentSummary: body.featureIntentSummary }
          : {}),
        ...(body.contextManifestId !== undefined
          ? { contextManifestId: body.contextManifestId }
          : {}),
        ...(body.repositoryId !== undefined ? { repositoryId: body.repositoryId } : {}),
        ...(body.repositorySnapshotId !== undefined
          ? { repositorySnapshotId: body.repositorySnapshotId }
          : {}),
        ...(body.requiredSourceIds !== undefined
          ? { requiredSourceIds: body.requiredSourceIds }
          : {}),
        ...(body.excludedSourceIds !== undefined
          ? { excludedSourceIds: body.excludedSourceIds }
          : {}),
        ...(body.selectedSourceRevisionIds !== undefined
          ? { selectedSourceRevisionIds: body.selectedSourceRevisionIds }
          : {}),
        ...(body.productDesignSystemRevisionId !== undefined
          ? { productDesignSystemRevisionId: body.productDesignSystemRevisionId }
          : {}),
        ...(body.initiativeDesignPackageRevisionId !== undefined
          ? { initiativeDesignPackageRevisionId: body.initiativeDesignPackageRevisionId }
          : {}),
        ...(body.requireDesignArtifacts !== undefined
          ? { requireDesignArtifacts: body.requireDesignArtifacts }
          : {}),
        ...(body.requireRepositorySnapshot !== undefined
          ? { requireRepositorySnapshot: body.requireRepositorySnapshot }
          : {}),
        ...(body.confirmedDesignObservations !== undefined
          ? { confirmedDesignObservations: body.confirmedDesignObservations }
          : {}),
        ...(body.pauseForDecisions !== undefined
          ? { pauseForDecisions: body.pauseForDecisions }
          : {}),
        ...(body.reconciliationMode !== undefined
          ? { reconciliationMode: body.reconciliationMode }
          : {}),
        ...(body.decisionIds !== undefined ? { decisionIds: body.decisionIds } : {}),
        ...(body.idempotencyKey !== undefined ? { idempotencyKey: body.idempotencyKey } : {}),
        actor: request.actor!
      });
      return reply.status(result.idempotentReplay ? 200 : 201).send(result);
    }
  );

  app.get('/api/products/:productId/discovery-sessions', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const query = ListQuerySchema.parse(request.query ?? {});
    const sessions = await options.listDiscoverySessionsUseCase.execute({
      productId: params.productId,
      ...(query.initiativeId !== undefined ? { initiativeId: query.initiativeId } : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.limit !== undefined ? { limit: query.limit } : {})
    });
    return reply.status(200).send({ sessions });
  });

  app.get('/api/products/:productId/discovery-sessions/:sessionId', async (request, reply) => {
    const params = SessionParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const detail = await options.getDiscoverySessionUseCase.execute({
      productId: params.productId,
      sessionId: params.sessionId
    });
    return reply.status(200).send({
      ...detail,
      ...(detail.compiledFindings !== undefined
        ? { compiledFindings: detail.compiledFindings.map(mapCandidateFindingToDto) }
        : {}),
      ...(detail.supersededFindings !== undefined
        ? { supersededFindings: detail.supersededFindings.map(mapCandidateFindingToDto) }
        : {})
    });
  });

  if (options.analyzeDiscoverySessionUseCase) {
    const analyzeUseCase = options.analyzeDiscoverySessionUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/analyze',
      async (request, reply) => {
        if (options.authorizer) {
          options.authorizer.authorize(request.actor!, 'product:manage');
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = AnalyzeDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
        const result = await analyzeUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          ...(body.runIndependentPass !== undefined
            ? { runIndependentPass: body.runIndependentPass }
            : {}),
          actor: request.actor!
        });
        return reply.status(200).send({
          sessionId: result.sessionId,
          scope: result.scope,
          inputDigest: result.inputDigest,
          findings: result.findings.map(mapCandidateFindingToDto),
          supersededFindings: result.supersededFindings.map(mapCandidateFindingToDto),
          createdCount: result.createdCount,
          reusedCount: result.reusedCount,
          supersededCount: result.supersededCount,
          respectedResolvedCount: result.respectedResolvedCount,
          blockerCount: result.blockerCount,
          advisoryCount: result.advisoryCount
        });
      }
    );
  }

  if (options.generateDiscoveryProposalsUseCase) {
    const generateProposalsUseCase = options.generateDiscoveryProposalsUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/proposals/generate',
      async (request, reply) => {
        if (options.authorizer) {
          options.authorizer.authorize(request.actor!, 'product:manage');
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const execInput = {
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor!
        };
        if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
          const op = await options.asyncOperationRegistry.start({
            productId: params.productId,
            kind: 'discovery.proposals.generate',
            run: () => generateProposalsUseCase.execute(execInput)
          });
          return reply.status(202).send(op);
        }
        const result = await generateProposalsUseCase.execute(execInput);
        return reply.status(200).send(result);
      }
    );
  }

  if (options.listDiscoveryProposalsUseCase) {
    const listProposalsUseCase = options.listDiscoveryProposalsUseCase;
    app.get(
      '/api/products/:productId/discovery-sessions/:sessionId/proposals',
      async (request, reply) => {
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const result = await listProposalsUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.getDiscoveryProposalUseCase) {
    const getProposalUseCase = options.getDiscoveryProposalUseCase;
    app.get(
      '/api/products/:productId/discovery-sessions/:sessionId/proposals/:proposalId',
      async (request, reply) => {
        const params = ProposalParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const result = await getProposalUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          proposalId: params.proposalId
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.recordFounderDecisionUseCase) {
    const recordDecisionUseCase = options.recordFounderDecisionUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/proposals/:proposalId/decide',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to record founder decisions'
          });
        }
        const params = ProposalParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = RecordFounderDecisionRequestDtoSchema.parse(request.body ?? {});
        const result = await recordDecisionUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          proposalId: params.proposalId,
          action: body.action,
          expectedVersion: body.expectedVersion,
          expectedInputDigest: body.expectedInputDigest,
          ...(body.selectedAlternativeId !== undefined
            ? { selectedAlternativeId: body.selectedAlternativeId }
            : {}),
          ...(body.modifiedDecisionContent !== undefined
            ? { modifiedDecisionContent: body.modifiedDecisionContent }
            : {}),
          rationale: body.rationale,
          actor: request.actor
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.previewBulkFounderDecisionsUseCase) {
    const previewBulkUseCase = options.previewBulkFounderDecisionsUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/decisions/bulk-preview',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to preview bulk founder decisions'
          });
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = BulkDecisionPreviewRequestDtoSchema.parse(request.body ?? {});
        const result = await previewBulkUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          items: body.items,
          actor: request.actor
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.bulkApproveFounderDecisionsUseCase) {
    const bulkApproveUseCase = options.bulkApproveFounderDecisionsUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/decisions/bulk-approve',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to approve bulk founder decisions'
          });
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = BulkApproveDecisionsRequestDtoSchema.parse(request.body ?? {});
        const result = await bulkApproveUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          items: body.items,
          rationale: body.rationale,
          ...(body.previewDigest !== undefined ? { previewDigest: body.previewDigest } : {}),
          actor: request.actor
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.listFounderDecisionsUseCase) {
    const listDecisionsUseCase = options.listFounderDecisionsUseCase;
    app.get(
      '/api/products/:productId/discovery-sessions/:sessionId/decisions',
      async (request, reply) => {
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const query = z
          .object({ proposalId: z.string().min(1).optional() })
          .parse(request.query ?? {});
        const result = await listDecisionsUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          ...(query.proposalId !== undefined ? { proposalId: query.proposalId } : {})
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.reverseFounderDecisionUseCase) {
    const reverseUseCase = options.reverseFounderDecisionUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/proposals/:proposalId/reverse',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to reverse a founder decision'
          });
        }
        const params = ProposalParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = ReverseFounderDecisionRequestDtoSchema.parse(request.body ?? {});
        const result = await reverseUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          proposalId: params.proposalId,
          action: body.action,
          expectedProposalVersion: body.expectedProposalVersion,
          expectedDecisionId: body.expectedDecisionId,
          selectedAlternativeId: body.selectedAlternativeId,
          modifiedDecisionContent: body.modifiedDecisionContent,
          rationale: body.rationale,
          actor: request.actor
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.reconcileDiscoveryDecisionsUseCase) {
    const reconcileUseCase = options.reconcileDiscoveryDecisionsUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/reconcile',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to reconcile founder decisions'
          });
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = ReconcileDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
        const result = await reconcileUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor,
          decisionIds: body.decisionIds,
          expectedSessionVersion: body.expectedSessionVersion,
          idempotencyKey: body.idempotencyKey
        });
        return reply.status(200).send(result);
      }
    );
  }

  if (options.evaluateDiscoveryStalenessUseCase) {
    const stalenessUseCase = options.evaluateDiscoveryStalenessUseCase;
    app.get(
      '/api/products/:productId/discovery-sessions/:sessionId/staleness',
      async (request, reply) => {
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const report = await stalenessUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId
        });
        return reply.status(200).send(report);
      }
    );
  }

  if (options.freezeSuccessorBaselineUseCase) {
    const freezeSuccessorUseCase = options.freezeSuccessorBaselineUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/baselines/successor',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to freeze a successor baseline'
          });
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = FreezeSuccessorBaselineRequestDtoSchema.parse(request.body ?? {});
        const result = await freezeSuccessorUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor,
          id: body.id,
          requirementRevisions: body.requirementRevisions,
          policyConstraintRevisions: body.policyConstraintRevisions,
          supersedesBaselineId: body.supersedesBaselineId,
          supersessionRationale: body.supersessionRationale,
          contextManifestId: body.contextManifestId
        });
        return reply.status(201).send({
          baseline: mapRequirementsBaselineToDto(result.baseline),
          staleArtifacts: result.staleArtifacts
        });
      }
    );
  }

  if (options.evaluateDiscoveryReadinessUseCase) {
    const readinessUseCase = options.evaluateDiscoveryReadinessUseCase;
    app.get(
      '/api/products/:productId/discovery-sessions/:sessionId/readiness',
      async (request, reply) => {
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const query = z
          .object({
            requireDesignArtifacts: z
              .enum(['true', 'false'])
              .transform((v) => v === 'true')
              .optional()
          })
          .parse(request.query ?? {});
        const report = await readinessUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor,
          requireDesignArtifacts: query.requireDesignArtifacts
        });
        return reply.status(200).send(report);
      }
    );
  }

  if (options.freezeDiscoveryBaselineUseCase) {
    const freezeDiscoveryUseCase = options.freezeDiscoveryBaselineUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/baselines/freeze',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to freeze a discovery baseline'
          });
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = FreezeDiscoveryBaselineRequestDtoSchema.parse(request.body ?? {});
        const result = await freezeDiscoveryUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor,
          id: body.id,
          requirementRevisions: body.requirementRevisions,
          policyConstraintRevisions: body.policyConstraintRevisions,
          supersedesBaselineId: body.supersedesBaselineId,
          supersessionRationale: body.supersessionRationale,
          expectedReadinessDigest: body.expectedReadinessDigest,
          confirmExactBaselineInput: body.confirmExactBaselineInput,
          contextManifestId: body.contextManifestId
        });
        return reply.status(201).send({
          baseline: mapRequirementsBaselineToDto(result.baseline),
          readiness: result.readiness,
          staleArtifacts: result.staleArtifacts
        });
      }
    );
  }

  if (options.reopenDiscoveryScopeUseCase) {
    const reopenUseCase = options.reopenDiscoveryScopeUseCase;
    app.post(
      '/api/products/:productId/discovery-sessions/:sessionId/reopen',
      async (request, reply) => {
        if (!request.actor) {
          return reply.status(401).send({
            code: 'UNAUTHENTICATED',
            message: 'Authentication is required to reopen discovery scope'
          });
        }
        const params = SessionParamsSchema.parse(request.params);
        assertHeaderProductMatchesPath(request, params.productId);
        const body = ReopenDiscoveryScopeRequestDtoSchema.parse(request.body ?? {});
        const result = await reopenUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor,
          featureIntent: body.featureIntent,
          featureIntentSummary: body.featureIntentSummary,
          rationale: body.rationale,
          contextManifestId: body.contextManifestId,
          productDesignSystemRevisionId: body.productDesignSystemRevisionId,
          initiativeDesignPackageRevisionId: body.initiativeDesignPackageRevisionId,
          requireDesignArtifacts: body.requireDesignArtifacts,
          confirmedDesignObservations: body.confirmedDesignObservations,
          pauseForDecisions: body.pauseForDecisions,
          idempotencyKey: body.idempotencyKey
        });
        return reply.status(result.idempotentReplay ? 200 : 202).send(result);
      }
    );
  }
}
