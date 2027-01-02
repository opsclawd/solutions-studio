import type { FastifyInstance } from 'fastify';
import {
  createEpicCompilationCandidateId,
  createEpicHandoffPackageId,
  createInitiativeId,
  createProductId
} from '@solutions-studio/domain';
import {
  ApproveSourceDisclosureExcerptRequestDtoSchema,
  AutoPinExternalDesignAssetLocatorsResponseDtoSchema,
  PinExternalDesignAssetLocatorsRequestDtoSchema,
  PreviewSdlcGitHubIssuesRequestDtoSchema,
  RenderEpicHandoffPackageRequestDtoSchema
} from '@solutions-studio/contracts';
import {
  assertHeaderProductMatchesPath,
  CandidateParamsSchema,
  PackageParamsSchema,
  type EpicCompilationRoutesOptions
} from './shared.js';

export function registerEpicHandoffRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): void {
  if (options.pinExternalDesignAssetLocatorsUseCase) {
    const pinLocators = options.pinExternalDesignAssetLocatorsUseCase;
    app.put(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/external-design-locators',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PinExternalDesignAssetLocatorsRequestDtoSchema.parse(request.body ?? {});
        return pinLocators.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          locators: body.locators,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/external-design-locators',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return pinLocators.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );

    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/external-design-locators/auto-pin',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const result = await pinLocators.autoPinFromTargetRepository({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        return AutoPinExternalDesignAssetLocatorsResponseDtoSchema.parse(result);
      }
    );
  }

  if (options.approveSourceDisclosureExcerptUseCase) {
    const approveExcerpt = options.approveSourceDisclosureExcerptUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/source-excerpts',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = ApproveSourceDisclosureExcerptRequestDtoSchema.parse(request.body ?? {});
        return approveExcerpt.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          sourceId: body.sourceId,
          sourceRevisionId: body.sourceRevisionId,
          locator: body.locator,
          excerptText: body.excerptText,
          rationale: body.rationale,
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/source-excerpts',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return approveExcerpt.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );
  }

  if (options.previewEpicHandoffPackageUseCase) {
    const previewPkg = options.previewEpicHandoffPackageUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/preview',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return previewPkg.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );
  }

  if (options.previewSdlcGitHubIssuesUseCase) {
    const previewSdlcIssues = options.previewSdlcGitHubIssuesUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/sdlc-issues/preview',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = PreviewSdlcGitHubIssuesRequestDtoSchema.parse(request.body ?? {});
        return previewSdlcIssues.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!,
          mode: body.mode,
          targetContainer: body.targetContainer,
          prerequisiteIssueNumberMap: body.prerequisiteIssueNumberMap,
          trackingIssueNumber: body.trackingIssueNumber
        });
      }
    );
  }

  if (options.renderEpicHandoffPackageUseCase) {
    const renderPkg = options.renderEpicHandoffPackageUseCase;
    app.post(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/render',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const body = RenderEpicHandoffPackageRequestDtoSchema.parse(request.body ?? {});
        return renderPkg.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          ...(body.expectedDisclosurePreviewDigest
            ? { expectedDisclosurePreviewDigest: body.expectedDisclosurePreviewDigest }
            : {}),
          actor: request.actor!
        });
      }
    );
  }

  if (options.exportPlanningOnlyPackageUseCase) {
    const exportPlanningPkg = options.exportPlanningOnlyPackageUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/planning-only/download',
      async (request, reply) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const res = await exportPlanningPkg.execute({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
        reply.header('Content-Type', res.contentType);
        reply.header('Content-Disposition', `attachment; filename="${res.filename}"`);
        reply.header('X-Package-Digest', res.packageDigest);
        reply.header('X-Package-Export-Ready', 'false');
        return res.archiveBuffer;
      }
    );
  }

  if (options.getEpicHandoffPackageUseCase) {
    const getPkg = options.getEpicHandoffPackageUseCase;
    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package',
      async (request) => {
        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getPkg.list({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/:packageId',
      async (request) => {
        const { productId, initiativeId, candidateId, packageId } = PackageParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        return getPkg.get({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          packageId: createEpicHandoffPackageId(packageId),
          actor: request.actor!
        });
      }
    );

    app.get(
      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/handoff-package/:packageId/download',
      async (request, reply) => {
        const { productId, initiativeId, candidateId, packageId } = PackageParamsSchema.parse(
          request.params
        );
        assertHeaderProductMatchesPath(request, productId);
        const res = await getPkg.download({
          productId: createProductId(productId),
          initiativeId: createInitiativeId(initiativeId),
          candidateId: createEpicCompilationCandidateId(candidateId),
          packageId: createEpicHandoffPackageId(packageId),
          actor: request.actor!
        });
        reply.header('Content-Type', res.contentType);
        reply.header('Content-Disposition', `attachment; filename="${res.filename}"`);
        reply.header('X-Package-Digest', res.handoffPackage.packageDigest);
        reply.header('X-Archive-Sha256', res.handoffPackage.archiveSha256);
        return res.archiveBuffer;
      }
    );
  }
}
