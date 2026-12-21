import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
import type { GetRequirementsReviewStateUseCase } from '../../application/use-cases/GetRequirementsReviewStateUseCase.js';
import { mapReviewStateToDto } from '../dto-mappers.js';
import { resolveInitiativeRequestScope } from '../scopeResolver.js';

export interface ReviewRoutesOptions {
  readonly reviewStateUseCase: GetRequirementsReviewStateUseCase;
  readonly repository?: IRequirementsRepository;
}

export const reviewRoutes: FastifyPluginAsync<ReviewRoutesOptions> = async (app, options) => {
  const querySchema = z.object({
    baselineId: z.string().min(1).optional(),
    productId: z.string().min(1).optional(),
    initiativeId: z.string().min(1).optional()
  });

  app.get<{ Querystring: z.infer<typeof querySchema> }>(
    '/api/requirements/review-state',
    {
      schema: {
        querystring: querySchema
      }
    },
    async (request, reply) => {
      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
      const result = await options.reviewStateUseCase.get({
        baselineId: request.query.baselineId,
        scope
      });
      return reply.status(200).send(mapReviewStateToDto(result));
    }
  );
};
