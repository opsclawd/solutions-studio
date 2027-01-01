import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  RefreshRepositorySnapshotRequestDtoSchema,
  type RepositorySnapshotSummaryDto
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
import type {
  CheckRepositorySnapshotStalenessUseCase,
  GetRepositorySnapshotUseCase,
  ListRepositorySnapshotsUseCase,
  RefreshRepositorySnapshotUseCase
} from '../../application/use-cases/product/RepositorySnapshotUseCases.js';
import {
  isAsyncOperationRequested,
  type AsyncOperationRegistry
} from '../asyncOperationRegistry.js';

export interface RepositorySnapshotsRoutesOptions {
  readonly refreshRepositorySnapshotUseCase: RefreshRepositorySnapshotUseCase;
  readonly listRepositorySnapshotsUseCase: ListRepositorySnapshotsUseCase;
  readonly getRepositorySnapshotUseCase: GetRepositorySnapshotUseCase;
  readonly checkRepositorySnapshotStalenessUseCase: CheckRepositorySnapshotStalenessUseCase;
  readonly authorizer?: IAuthorizationPolicy;
  readonly asyncOperationRegistry?: AsyncOperationRegistry;
}

const RepositoryParamsSchema = z.object({
  productId: z.string().min(1),
  repositoryId: z.string().min(1)
});

const SnapshotParamsSchema = z.object({
  productId: z.string().min(1),
  repositoryId: z.string().min(1),
  snapshotId: z.string().min(1)
});

export async function repositorySnapshotsRoutes(
  app: FastifyInstance,
  options: RepositorySnapshotsRoutesOptions
): Promise<void> {
  app.post(
    '/api/products/:productId/repositories/:repositoryId/snapshots',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = RepositoryParamsSchema.parse(request.params);
      const body = RefreshRepositorySnapshotRequestDtoSchema.parse(request.body ?? {});
      const runCapture = () =>
        options.refreshRepositorySnapshotUseCase.execute({
          productId: params.productId,
          repositoryId: params.repositoryId,
          capturedBy: request.actor?.id ?? 'operator',
          ...(body.branch !== undefined ? { branch: body.branch } : {}),
          ...(body.disableGeneration !== undefined
            ? { disableGeneration: body.disableGeneration }
            : {}),
          ...(body.bounds !== undefined ? { bounds: body.bounds } : {})
        });

      if (options.asyncOperationRegistry && isAsyncOperationRequested(request)) {
        const op = await options.asyncOperationRegistry.start({
          productId: params.productId,
          kind: 'repository.snapshot.capture',
          run: runCapture
        });
        return reply.status(202).send(op);
      }

      const result = await runCapture();
      return reply.status(201).send(result);
    }
  );

  app.get(
    '/api/products/:productId/repositories/:repositoryId/snapshots',
    async (request, reply) => {
      const params = RepositoryParamsSchema.parse(request.params);
      const result = await options.listRepositorySnapshotsUseCase.execute({
        productId: params.productId,
        repositoryId: params.repositoryId
      });
      const summaries: RepositorySnapshotSummaryDto[] = result.snapshots.map(
        ({ snapshot, staleness }) => ({
          id: snapshot.id,
          productId: snapshot.productId,
          repositoryId: snapshot.repositoryId,
          repositorySlug: snapshot.repositorySlug,
          branch: snapshot.branch,
          commitSha: snapshot.commitSha,
          sequenceNumber: snapshot.sequenceNumber,
          ...(snapshot.previousSnapshotId !== undefined
            ? { previousSnapshotId: snapshot.previousSnapshotId }
            : {}),
          capturedAt: snapshot.capturedAt,
          capturedBy: snapshot.capturedBy,
          manifestDigest: snapshot.manifestDigest,
          completeness: snapshot.manifest.completeness,
          collectedFileCount: snapshot.manifest.collectedFiles.length,
          omissionCount: snapshot.manifest.omissions.length,
          capabilityCount: snapshot.capabilityMap.entries.length,
          contradictionCount: snapshot.capabilityMap.contradictions.length,
          designEvidenceStatus: snapshot.designEvidence.status,
          analysisMode: snapshot.manifest.modelMetadata.analysisMode,
          staleness: {
            isStale: staleness.isStale,
            reasons: [...staleness.reasons]
          }
        })
      );
      return reply.status(200).send({
        repository: result.repository,
        snapshots: summaries
      });
    }
  );

  app.get(
    '/api/products/:productId/repositories/:repositoryId/snapshots/:snapshotId',
    async (request, reply) => {
      const params = SnapshotParamsSchema.parse(request.params);
      const result = await options.getRepositorySnapshotUseCase.execute({
        productId: params.productId,
        repositoryId: params.repositoryId,
        snapshotId: params.snapshotId
      });
      return reply.status(200).send(result);
    }
  );

  app.post(
    '/api/products/:productId/repositories/:repositoryId/snapshots/:snapshotId/staleness',
    async (request, reply) => {
      if (options.authorizer) {
        options.authorizer.authorize(request.actor!, 'product:manage');
      }
      const params = SnapshotParamsSchema.parse(request.params);
      const result = await options.checkRepositorySnapshotStalenessUseCase.execute({
        productId: params.productId,
        repositoryId: params.repositoryId,
        snapshotId: params.snapshotId
      });
      return reply.status(200).send(result);
    }
  );
}
