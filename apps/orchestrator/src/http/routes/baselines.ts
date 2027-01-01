import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  CreateRequirementsBaselineRequestDtoSchema,
  GenerateProjectionRequestDtoSchema,
  ListRequirementsBaselinesResponseDtoSchema,
  EngineeringDecisionStateSchema,
  BaselineRequirementCoverageDtoSchema
} from '@solutions-studio/contracts';
import {
  DomainError,
  HumanActorRequiredForApprovalError,
  isLegacyScope
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { CreateRequirementsBaselineUseCase } from '../../application/use-cases/CreateRequirementsBaselineUseCase.js';
import type { ProjectBaselineUseCase } from '../../application/use-cases/ProjectBaselineUseCase.js';
import type { GetRequirementsReviewStateUseCase } from '../../application/use-cases/GetRequirementsReviewStateUseCase.js';
import type { GetAuthorityBundleUseCase } from '../../application/use-cases/GetAuthorityBundleUseCase.js';
import type { RecordEngineeringDecisionUseCase } from '../../application/use-cases/RecordEngineeringDecisionUseCase.js';
import type { GetEngineeringDecisionsUseCase } from '../../application/use-cases/GetEngineeringDecisionsUseCase.js';
import type { ComputeRequirementCoverageUseCase } from '../../application/use-cases/ComputeRequirementCoverageUseCase.js';
import type { EvaluateBaselineSourceStalenessUseCase } from '../../application/use-cases/product/SourceLineageUseCases.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import { AuthenticationError } from '../../application/ports/identity/IdentityErrors.js';
import { UnknownProjectionError } from '../../application/use-cases/DiscoveryErrors.js';
import {
  mapRequirementsBaselineToDto,
  mapProjectionRecordToDto,
  mapAuthorityBundleToDto,
  mapEngineeringDecisionToDto,
  mapBaselineRequirementCoverageToDto
} from '../dto-mappers.js';
import { resolveInitiativeRequestScope } from '../scopeResolver.js';
import {
  isAsyncOperationRequested,
  type AsyncOperationRegistry
} from '../asyncOperationRegistry.js';

export interface BaselinesRoutesOptions {
  readonly baselineUseCase: CreateRequirementsBaselineUseCase;
  readonly projectBaselineUseCase: ProjectBaselineUseCase;
  readonly reviewStateUseCase: GetRequirementsReviewStateUseCase;
  readonly getAuthorityBundleUseCase?: GetAuthorityBundleUseCase;
  readonly recordEngineeringDecisionUseCase?: RecordEngineeringDecisionUseCase;
  readonly getEngineeringDecisionsUseCase?: GetEngineeringDecisionsUseCase;
  readonly computeRequirementCoverageUseCase?: ComputeRequirementCoverageUseCase;
  readonly evaluateBaselineSourceStalenessUseCase?: EvaluateBaselineSourceStalenessUseCase;
  readonly authorizer?: IAuthorizationPolicy;
  readonly repository?: IRequirementsRepository;
  readonly asyncOperationRegistry?: AsyncOperationRegistry;
}

const baselineParamsSchema = z.object({
  baselineId: z.string().min(1)
});

const baselineProjectionParamsSchema = z.object({
  baselineId: z.string().min(1),
  projectionId: z.string().min(1)
});

const createBaselineDecisionBodySchema = z.object({
  id: z.string().min(1).optional(),
  baselineId: z.string().min(1).optional(),
  statement: z.string().min(1),
  rationale: z.string().min(1),
  requirementRevisionIds: z.array(z.string().min(1)).default([]),
  policyConstraintRevisionIds: z.array(z.string().min(1)).default([]),
  createdBy: z.string().min(1).optional(),
  supersedes: z.string().min(1).optional()
});

const listDecisionsQuerySchema = z.object({
  state: EngineeringDecisionStateSchema.optional()
});

export const baselinesRoutes: FastifyPluginAsync<BaselinesRoutesOptions> = async (app, options) => {
  app.post<{
    Body: z.infer<typeof CreateRequirementsBaselineRequestDtoSchema>;
  }>(
    '/api/baselines',
    {
      schema: {
        body: CreateRequirementsBaselineRequestDtoSchema
      }
    },
    async (request, reply) => {
      if (options.authorizer) {
        if (!request.actor) {
          throw new AuthenticationError('Unauthenticated request', { reason: 'NO_ACTOR' });
        }
        options.authorizer.authorize(request.actor, 'baseline:create');
      }

      const scope = await resolveInitiativeRequestScope(request, options.repository, 'mutate');
      if (scope && !isLegacyScope(scope) && request.actor && request.actor.actorType !== 'human') {
        throw new HumanActorRequiredForApprovalError(
          `Creating a baseline in initiative scope requires an authenticated human actor, received '${request.actor.actorType}'`
        );
      }
      const createdBy = request.actor?.id ?? request.body.createdBy ?? 'lead-reviewer';
      const result = await options.baselineUseCase.create({
        id: request.body.id,
        requirementRevisionIds: request.body.requirementRevisions,
        policyConstraintRevisionIds: request.body.policyConstraintRevisions,
        createdBy,
        createdAt: request.body.createdAt,
        scope,
        supersedesBaselineId: request.body.supersedesBaselineId,
        supersessionRationale: request.body.supersessionRationale,
        contextManifestId: request.body.contextManifestId,
        contextManifestHash: request.body.contextManifestHash,
        pinnedDesignRevisions: request.body.pinnedDesignRevisions?.map((p) => ({
          ...p,
          designArtifactId: p.designArtifactId as never,
          designRevisionId: p.designRevisionId as never
        })),
        sessionId: request.body.sessionId
      });
      return reply.status(200).send(mapRequirementsBaselineToDto(result));
    }
  );

  app.get(
    '/api/baselines',
    {
      schema: {
        response: {
          200: ListRequirementsBaselinesResponseDtoSchema
        }
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const baselines = await options.reviewStateUseCase.listBaselines(scope);
      return reply.status(200).send(baselines.map(mapRequirementsBaselineToDto));
    }
  );

  app.get<{
    Params: z.infer<typeof baselineParamsSchema>;
  }>(
    '/api/baselines/:baselineId',
    {
      schema: {
        params: baselineParamsSchema
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const reviewState = await options.reviewStateUseCase.get({
        baselineId: request.params.baselineId,
        scope
      });
      return reply.status(200).send(mapRequirementsBaselineToDto(reviewState.baseline!));
    }
  );

  app.post<{
    Params: z.infer<typeof baselineParamsSchema>;
    Body: z.infer<typeof GenerateProjectionRequestDtoSchema>;
  }>(
    '/api/baselines/:baselineId/projections',
    {
      schema: {
        params: baselineParamsSchema,
        body: GenerateProjectionRequestDtoSchema
      }
    },
    async (request, reply) => {
      if (options.authorizer) {
        if (!request.actor) {
          throw new AuthenticationError('Unauthenticated request', { reason: 'NO_ACTOR' });
        }
        options.authorizer.authorize(request.actor, 'projection:generate');
      }

      const scope = await resolveInitiativeRequestScope(request, options.repository, 'mutate');
      const runProjection = async () => {
        const result = await options.projectBaselineUseCase.project({
          baselineId: request.params.baselineId,
          artifactType: request.body.artifactType,
          prompt: request.body.prompt,
          scope
        });

        return {
          id: result.projectionId,
          baselineId: result.metadata.baselineId,
          requirementRevisionIds: result.metadata.requirementRevisionIds,
          policyConstraintRevisionIds: result.metadata.policyConstraintRevisionIds,
          engineeringDecisionIds: result.metadata.engineeringDecisionIds,
          artifactType: result.metadata.artifactType,
          content: result.content,
          metadata: result.metadata,
          createdAt: result.metadata.measuredVerification.verifiedAt
        };
      };

      if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
        const op = await options.asyncOperationRegistry.start({
          productId: scope.productId,
          kind: `baseline.projection.${request.body.artifactType}`,
          run: runProjection
        });
        return reply.status(202).send(op);
      }

      const payload = await runProjection();
      return reply.status(200).send(payload);
    }
  );

  app.get<{
    Params: z.infer<typeof baselineParamsSchema>;
  }>(
    '/api/baselines/:baselineId/projections',
    {
      schema: {
        params: baselineParamsSchema
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const reviewState = await options.reviewStateUseCase.get({
        baselineId: request.params.baselineId,
        scope
      });
      const baselineScoped = reviewState.projections.filter(
        (p) => p.baselineId === request.params.baselineId
      );
      return reply.status(200).send(baselineScoped.map(mapProjectionRecordToDto));
    }
  );

  app.get<{
    Params: z.infer<typeof baselineProjectionParamsSchema>;
  }>(
    '/api/baselines/:baselineId/projections/:projectionId',
    {
      schema: {
        params: baselineProjectionParamsSchema
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const projection = await options.projectBaselineUseCase.getProjection(
        request.params.projectionId,
        scope
      );
      if (!projection || projection.baselineId !== request.params.baselineId) {
        throw new UnknownProjectionError(request.params.projectionId);
      }
      return reply.status(200).send(mapProjectionRecordToDto(projection));
    }
  );

  if (options.getAuthorityBundleUseCase) {
    const getAuthorityBundleUseCase = options.getAuthorityBundleUseCase;
    app.get<{
      Params: z.infer<typeof baselineParamsSchema>;
    }>(
      '/api/baselines/:baselineId/authority-bundle',
      {
        schema: {
          params: baselineParamsSchema
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const result = await getAuthorityBundleUseCase.execute({
          baselineId: request.params.baselineId,
          scope
        });
        return reply.status(200).send(mapAuthorityBundleToDto(result));
      }
    );
  }

  if (options.recordEngineeringDecisionUseCase) {
    const recordEngineeringDecisionUseCase = options.recordEngineeringDecisionUseCase;
    app.post<{
      Params: z.infer<typeof baselineParamsSchema>;
      Body: z.infer<typeof createBaselineDecisionBodySchema>;
    }>(
      '/api/baselines/:baselineId/decisions',
      {
        schema: {
          params: baselineParamsSchema,
          body: createBaselineDecisionBodySchema
        }
      },
      async (request, reply) => {
        if (options.authorizer) {
          if (!request.actor) {
            throw new AuthenticationError('Unauthenticated request', { reason: 'NO_ACTOR' });
          }
          options.authorizer.authorize(request.actor, 'engineering-decision:author');
        }

        const scope = await resolveInitiativeRequestScope(request, options.repository, 'mutate');
        const baselineId = request.params.baselineId;
        if (request.body.baselineId && request.body.baselineId !== baselineId) {
          throw new DomainError('Baseline ID in request body does not match route parameter');
        }
        const createdBy = request.actor?.id ?? request.body.createdBy ?? 'lead-architect';
        const result = await recordEngineeringDecisionUseCase.execute({
          ...request.body,
          baselineId,
          createdBy,
          scope
        });
        return reply.status(201).send(mapEngineeringDecisionToDto(result));
      }
    );
  }

  if (options.getEngineeringDecisionsUseCase) {
    const getEngineeringDecisionsUseCase = options.getEngineeringDecisionsUseCase;
    app.get<{
      Params: z.infer<typeof baselineParamsSchema>;
      Querystring: z.infer<typeof listDecisionsQuerySchema>;
    }>(
      '/api/baselines/:baselineId/decisions',
      {
        schema: {
          params: baselineParamsSchema,
          querystring: listDecisionsQuerySchema
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const result = await getEngineeringDecisionsUseCase.list({
          baselineId: request.params.baselineId,
          state: request.query.state,
          scope
        });
        return reply.status(200).send(result.map(mapEngineeringDecisionToDto));
      }
    );
  }

  if (options.computeRequirementCoverageUseCase) {
    const computeRequirementCoverageUseCase = options.computeRequirementCoverageUseCase;
    app.get<{
      Params: z.infer<typeof baselineParamsSchema>;
    }>(
      '/api/baselines/:baselineId/coverage',
      {
        schema: {
          params: baselineParamsSchema,
          response: {
            200: BaselineRequirementCoverageDtoSchema
          }
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const result = await computeRequirementCoverageUseCase.execute({
          baselineId: request.params.baselineId,
          scope
        });
        return reply.status(200).send(mapBaselineRequirementCoverageToDto(result));
      }
    );
  }

  if (options.evaluateBaselineSourceStalenessUseCase) {
    const evaluateBaselineSourceStalenessUseCase = options.evaluateBaselineSourceStalenessUseCase;
    app.get<{
      Params: z.infer<typeof baselineParamsSchema>;
    }>(
      '/api/baselines/:baselineId/source-staleness',
      {
        schema: {
          params: baselineParamsSchema
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const result = await evaluateBaselineSourceStalenessUseCase.execute({
          baselineId: request.params.baselineId,
          scope
        });
        return reply.status(200).send(result);
      }
    );
  }
};
