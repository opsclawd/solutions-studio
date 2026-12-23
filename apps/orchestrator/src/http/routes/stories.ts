import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  GenerateStoryRequestDtoSchema,
  StoryDtoSchema,
  ListStoriesResponseDtoSchema,
  StoryReadinessPolicyDtoSchema,
  StoryReadinessReportDtoSchema,
  ListStoryReadinessReportsResponseDtoSchema,
  UpdateStoryDependenciesRequestDtoSchema,
  UpdateStoryRequestDtoSchema,
  StoryRevisionSnapshotDtoSchema
} from '@solutions-studio/contracts';
import {
  createStoryId,
  type StoryNarrative,
  type StoryRichSpecification
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { GenerateStoriesProjectionUseCase } from '../../application/use-cases/GenerateStoriesProjectionUseCase.js';
import type { GetStoriesUseCase } from '../../application/use-cases/GetStoriesUseCase.js';
import type { EvaluateStoryReadinessUseCase } from '../../application/use-cases/EvaluateStoryReadinessUseCase.js';
import type { UpdateStoryDependenciesUseCase } from '../../application/use-cases/UpdateStoryDependenciesUseCase.js';
import type { UpdateStoryUseCase } from '../../application/use-cases/UpdateStoryUseCase.js';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import { AuthenticationError } from '../../application/ports/identity/IdentityErrors.js';
import { UnknownStoryError } from '../../application/use-cases/StoryProjectionErrors.js';
import { mapStoryRecordToDto, mapStoryReadinessReportToDto } from '../dto-mappers.js';
import { resolveInitiativeRequestScope } from '../scopeResolver.js';

export interface StoriesRoutesOptions {
  readonly generateStoriesProjectionUseCase: GenerateStoriesProjectionUseCase;
  readonly getStoriesUseCase: GetStoriesUseCase;
  readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase;
  readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
  readonly updateStoryUseCase?: UpdateStoryUseCase;
  readonly authorizer?: IAuthorizationPolicy;
  readonly repository?: IRequirementsRepository;
}

const baselineParamsSchema = z.object({
  baselineId: z.string().min(1)
});

const storyParamsSchema = z.object({
  storyId: z.string().min(1)
});

export const storiesRoutes: FastifyPluginAsync<StoriesRoutesOptions> = async (app, options) => {
  app.post<{
    Params: z.infer<typeof baselineParamsSchema>;
    Body: z.infer<typeof GenerateStoryRequestDtoSchema>;
  }>(
    '/api/baselines/:baselineId/stories',
    {
      schema: {
        params: baselineParamsSchema,
        body: GenerateStoryRequestDtoSchema,
        response: {
          201: StoryDtoSchema
        }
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
      const result = await options.generateStoriesProjectionUseCase.execute({
        baselineId: request.params.baselineId,
        prompt: request.body?.prompt,
        id: request.body?.id,
        autoRecordDiscoveries: request.body?.autoRecordDiscoveries,
        scope
      });
      return reply.status(201).send(mapStoryRecordToDto(result.story));
    }
  );

  app.get<{
    Params: z.infer<typeof baselineParamsSchema>;
  }>(
    '/api/baselines/:baselineId/stories',
    {
      schema: {
        params: baselineParamsSchema,
        response: {
          200: ListStoriesResponseDtoSchema
        }
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const stories = await options.getStoriesUseCase.listStories(request.params.baselineId, scope);
      return reply.status(200).send(stories.map(mapStoryRecordToDto));
    }
  );

  app.get<{
    Params: z.infer<typeof storyParamsSchema>;
  }>(
    '/api/stories/:storyId',
    {
      schema: {
        params: storyParamsSchema,
        response: {
          200: StoryDtoSchema
        }
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const story = await options.getStoriesUseCase.getStory(request.params.storyId, scope);
      if (!story) {
        throw new UnknownStoryError(request.params.storyId);
      }
      return reply.status(200).send(mapStoryRecordToDto(story));
    }
  );

  if (options.evaluateStoryReadinessUseCase) {
    const evaluateStoryReadinessUseCase = options.evaluateStoryReadinessUseCase;

    const readinessQuerySchema = z.object({
      requireSqlProjection: z
        .union([z.boolean(), z.enum(['true', 'false'])])
        .transform((val) => val === true || val === 'true')
        .optional(),
      requireOpenApiProjection: z
        .union([z.boolean(), z.enum(['true', 'false'])])
        .transform((val) => val === true || val === 'true')
        .optional(),
      allowDeferredEngineeringDecisions: z
        .union([z.boolean(), z.enum(['true', 'false'])])
        .transform((val) => val === true || val === 'true')
        .optional()
    });

    app.get<{
      Params: z.infer<typeof storyParamsSchema>;
      Querystring: z.infer<typeof readinessQuerySchema>;
    }>(
      '/api/stories/:storyId/readiness',
      {
        schema: {
          params: storyParamsSchema,
          querystring: readinessQuerySchema,
          response: {
            200: StoryReadinessReportDtoSchema
          }
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const report = await evaluateStoryReadinessUseCase.execute({
          storyId: request.params.storyId,
          policy: request.query,
          scope
        });
        return reply.status(200).send(mapStoryReadinessReportToDto(report));
      }
    );

    app.post<{
      Params: z.infer<typeof storyParamsSchema>;
      Body: z.infer<typeof StoryReadinessPolicyDtoSchema>;
    }>(
      '/api/stories/:storyId/readiness',
      {
        schema: {
          params: storyParamsSchema,
          body: StoryReadinessPolicyDtoSchema.optional(),
          response: {
            200: StoryReadinessReportDtoSchema
          }
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const report = await evaluateStoryReadinessUseCase.execute({
          storyId: request.params.storyId,
          policy: request.body,
          scope
        });
        return reply.status(200).send(mapStoryReadinessReportToDto(report));
      }
    );

    app.get<{
      Params: z.infer<typeof baselineParamsSchema>;
      Querystring: z.infer<typeof readinessQuerySchema>;
    }>(
      '/api/baselines/:baselineId/stories/readiness',
      {
        schema: {
          params: baselineParamsSchema,
          querystring: readinessQuerySchema,
          response: {
            200: ListStoryReadinessReportsResponseDtoSchema
          }
        }
      },
      async (request, reply) => {
        const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
        const reports = await evaluateStoryReadinessUseCase.executeForBaseline(
          request.params.baselineId,
          request.query,
          scope
        );
        return reply.status(200).send(reports.map(mapStoryReadinessReportToDto));
      }
    );
  }

  if (options.updateStoryDependenciesUseCase) {
    const updateStoryDependenciesUseCase = options.updateStoryDependenciesUseCase;
    app.put<{
      Params: z.infer<typeof storyParamsSchema>;
      Body: z.infer<typeof UpdateStoryDependenciesRequestDtoSchema>;
    }>(
      '/api/stories/:storyId/dependencies',
      {
        schema: {
          params: storyParamsSchema,
          body: UpdateStoryDependenciesRequestDtoSchema,
          response: {
            200: StoryDtoSchema
          }
        }
      },
      async (request, reply) => {
        if (options.authorizer) {
          if (!request.actor) {
            throw new AuthenticationError('Unauthenticated request', { reason: 'NO_ACTOR' });
          }
          options.authorizer.authorize(request.actor, 'backlog:export');
        }

        const scope = await resolveInitiativeRequestScope(request, options.repository, 'mutate');
        const updated = await updateStoryDependenciesUseCase.execute({
          storyId: request.params.storyId,
          dependencies: request.body.dependencies,
          prerequisiteLinks: request.body.prerequisiteLinks as Parameters<
            UpdateStoryDependenciesUseCase['execute']
          >[0]['prerequisiteLinks'],
          expectedVersion: request.body.expectedVersion,
          editRationale: request.body.editRationale,
          editedBy: request.actor?.id,
          scope
        });
        return reply.status(200).send(mapStoryRecordToDto(updated));
      }
    );
  }

  if (options.updateStoryUseCase) {
    const updateStoryUseCase = options.updateStoryUseCase;
    app.put<{
      Params: z.infer<typeof storyParamsSchema>;
      Body: z.infer<typeof UpdateStoryRequestDtoSchema>;
    }>(
      '/api/stories/:storyId',
      {
        schema: {
          params: storyParamsSchema,
          body: UpdateStoryRequestDtoSchema,
          response: {
            200: StoryDtoSchema
          }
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
        const updated = await updateStoryUseCase.execute({
          storyId: request.params.storyId,
          title: request.body.title,
          narrative: request.body.narrative as StoryNarrative | undefined,
          acceptanceCriteria: request.body.acceptanceCriteria,
          gherkinText: request.body.gherkinText,
          richSpecification: request.body.richSpecification as StoryRichSpecification | undefined,
          dependencies: request.body.dependencies,
          expectedVersion: request.body.expectedVersion,
          editRationale: request.body.editRationale,
          editedBy: request.actor?.id,
          scope
        });
        return reply.status(200).send(mapStoryRecordToDto(updated));
      }
    );
  }

  app.get<{
    Params: z.infer<typeof storyParamsSchema>;
  }>(
    '/api/stories/:storyId/revisions',
    {
      schema: {
        params: storyParamsSchema,
        response: {
          200: z.array(StoryRevisionSnapshotDtoSchema)
        }
      }
    },
    async (request, reply) => {
      if (!options.repository?.listStoryRevisions) {
        return reply.status(200).send([]);
      }
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const revisions = await options.repository.listStoryRevisions(
        createStoryId(request.params.storyId),
        scope
      );
      return reply.status(200).send(
        revisions.map((r) => ({
          id: r.id,
          storyId: r.storyId,
          version: r.version,
          normativeContentHash: r.normativeContentHash,
          editedBy: r.editedBy,
          editRationale: r.editRationale,
          createdAt: r.createdAt
        }))
      );
    }
  );
};
