import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  createEpicCompilationCandidateId,
  createInitiativeId,
  createProductId,
  createSdlcBatchManifestId
} from '@solutions-studio/domain';
import {
  GenerateSdlcBatchManifestRequestDtoSchema,
  GetSdlcBatchManifestFreshnessQueryDtoSchema,
  PreviewSdlcBatchManifestRequestDtoSchema
} from '@solutions-studio/contracts';
import {
  assertAuthenticatedNonAnonymousActor,
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicBatchManifestRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
  if (options.previewSdlcBatchManifestUseCase) {
    const previewBatchManifest = options.previewSdlcBatchManifestUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifest/preview',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PreviewSdlcBatchManifestRequestDtoSchema.parse(request.body ?? {});
        return previewBatchManifest.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor,
          repoId: body.repoId,
          sourceBranch: body.sourceBranch,
          inspectRemote: body.inspectRemote,
          trackingIssueNumber: body.trackingIssueNumber,
          humanGateOrTrackerIssueNumbers: body.humanGateOrTrackerIssueNumbers
        });
      }
    );
  }

  if (options.generateSdlcBatchManifestUseCase) {
    const generateBatchManifest = options.generateSdlcBatchManifestUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifest/generate',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = GenerateSdlcBatchManifestRequestDtoSchema.parse(request.body ?? {});
        return generateBatchManifest.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor,
          repoId: body.repoId,
          sourceBranch: body.sourceBranch,
          inspectRemote: body.inspectRemote,
          trackingIssueNumber: body.trackingIssueNumber,
          humanGateOrTrackerIssueNumbers: body.humanGateOrTrackerIssueNumbers
        });
      }
    );
  }

  if (options.getSdlcBatchManifestUseCase) {
    const getBatchManifest = options.getSdlcBatchManifestUseCase;
    const ManifestParamsSchema = CandidateParamsSchema.extend({
      manifestId: z.string().min(1)
    });

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifests',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const query = GetSdlcBatchManifestFreshnessQueryDtoSchema.parse(request.query ?? {});
        const manifests = await getBatchManifest.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor,
          inspectRemote: query.inspectRemote,
          trackingIssueNumber: query.trackingIssueNumber
        });
        return { manifests };
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifests/:manifestId',
      async (request) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId, manifestId } = ManifestParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const query = GetSdlcBatchManifestFreshnessQueryDtoSchema.parse(request.query ?? {});
        return getBatchManifest.get({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          manifestId: createSdlcBatchManifestId(manifestId),
          actor: request.actor,
          inspectRemote: query.inspectRemote,
          trackingIssueNumber: query.trackingIssueNumber
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/batch-manifests/:manifestId/download',
      async (request, reply) => {
        assertAuthenticatedNonAnonymousActor(request.actor);
        const { productId, initiativeId, candidateId, manifestId } = ManifestParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const downloaded = await getBatchManifest.downloadJson({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          manifestId: createSdlcBatchManifestId(manifestId),
          actor: request.actor
        });
        return reply
          .header('Content-Type', 'application/json; charset=utf-8')
          .header('Content-Disposition', `attachment; filename="${downloaded.filename}"`)
          .header('X-Manifest-Digest', downloaded.record.manifestDigest)
          .header('X-Candidate-Digest', downloaded.record.manifest.candidateDigest)
          .header('X-Package-Digest', downloaded.record.manifest.handoffPackageDigest)
          .send(downloaded.json);
      }
    );
  }
}
