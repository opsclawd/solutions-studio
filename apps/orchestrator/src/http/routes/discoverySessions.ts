import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AnalyzeDiscoverySessionRequestDtoSchema,
  CompileDiscoverySessionRequestDtoSchema,
  DiscoverySessionStatusSchema,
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
import { mapCandidateFindingToDto } from '../dto-mappers.js';

export interface DiscoverySessionsRoutesOptions {
  readonly startDiscoverySessionUseCase: StartDiscoverySessionUseCase;
  readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
  readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
  readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
  readonly generateDiscoveryProposalsUseCase?: GenerateDiscoveryProposalsUseCase;
  readonly listDiscoveryProposalsUseCase?: ListDiscoveryProposalsUseCase;
  readonly getDiscoveryProposalUseCase?: GetDiscoveryProposalUseCase;
  readonly authorizer?: IAuthorizationPolicy;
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
        const result = await generateProposalsUseCase.execute({
          productId: params.productId,
          sessionId: params.sessionId,
          actor: request.actor!
        });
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
}
