import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  CancelBackgroundJobRequestDtoSchema,
  JobKindSchema,
  JobStatusSchema,
  ResumeBackgroundJobRequestDtoSchema
} from '@solutions-studio/contracts';
import { InvalidScopeError } from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  CancelBackgroundJobUseCase,
  GetBackgroundJobUseCase,
  ListBackgroundJobsUseCase,
  ResumeBackgroundJobUseCase
} from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';

export interface BackgroundJobsRoutesOptions {
  readonly listBackgroundJobsUseCase: ListBackgroundJobsUseCase;
  readonly getBackgroundJobUseCase: GetBackgroundJobUseCase;
  readonly cancelBackgroundJobUseCase: CancelBackgroundJobUseCase;
  readonly resumeBackgroundJobUseCase: ResumeBackgroundJobUseCase;
  readonly authorizer?: IAuthorizationPolicy;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const JobParamsSchema = z.object({
  productId: z.string().min(1),
  jobId: z.string().min(1)
});

const ListQuerySchema = z.object({
  sessionId: z.string().min(1).optional(),
  initiativeId: z.string().min(1).optional(),
  kind: JobKindSchema.optional(),
  status: JobStatusSchema.optional(),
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

export async function backgroundJobsRoutes(
  app: FastifyInstance,
  options: BackgroundJobsRoutesOptions
): Promise<void> {
  app.get('/api/products/:productId/jobs', async (request, reply) => {
    const params = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const query = ListQuerySchema.parse(request.query ?? {});
    const jobs = await options.listBackgroundJobsUseCase.execute({
      productId: params.productId,
      ...(query.sessionId !== undefined ? { sessionId: query.sessionId } : {}),
      ...(query.initiativeId !== undefined ? { initiativeId: query.initiativeId } : {}),
      ...(query.kind !== undefined ? { kind: query.kind } : {}),
      ...(query.status !== undefined ? { status: query.status } : {}),
      ...(query.limit !== undefined ? { limit: query.limit } : {})
    });
    return reply.status(200).send({ jobs });
  });

  app.get('/api/products/:productId/jobs/:jobId', async (request, reply) => {
    const params = JobParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const detail = await options.getBackgroundJobUseCase.execute({
      productId: params.productId,
      jobId: params.jobId
    });
    return reply.status(200).send(detail);
  });

  app.post('/api/products/:productId/jobs/:jobId/cancel', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = JobParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const body = CancelBackgroundJobRequestDtoSchema.parse(request.body ?? {});
    const job = await options.cancelBackgroundJobUseCase.execute({
      productId: params.productId,
      jobId: params.jobId,
      ...(body.reason !== undefined ? { reason: body.reason } : {}),
      actor: request.actor!
    });
    return reply.status(200).send({ job });
  });

  app.post('/api/products/:productId/jobs/:jobId/resume', async (request, reply) => {
    if (options.authorizer) {
      options.authorizer.authorize(request.actor!, 'product:manage');
    }
    const params = JobParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, params.productId);
    const body = ResumeBackgroundJobRequestDtoSchema.parse(request.body ?? {});
    const job = await options.resumeBackgroundJobUseCase.execute({
      productId: params.productId,
      jobId: params.jobId,
      rationale: body.rationale,
      ...(body.decisionRef !== undefined ? { decisionRef: body.decisionRef } : {}),
      actor: request.actor!
    });
    return reply.status(200).send({ job });
  });
}
