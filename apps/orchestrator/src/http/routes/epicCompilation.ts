import type { FastifyInstance } from 'fastify';
import type { EpicCompilationRoutesOptions } from './epicCompilation/shared.js';
import { registerEpicCandidateRoutes } from './epicCompilation/candidates.js';
import { registerEpicDesignRoutes } from './epicCompilation/design.js';
import { registerEpicConditionalArtifactRoutes } from './epicCompilation/conditionalArtifacts.js';
import { registerEpicStoryRoutes } from './epicCompilation/stories.js';
import { registerEpicHandoffRoutes } from './epicCompilation/handoff.js';
import { registerEpicExportRoutes } from './epicCompilation/export.js';
import { registerEpicBatchManifestRoutes } from './epicCompilation/batchManifest.js';

export type { EpicCompilationRoutesOptions } from './epicCompilation/shared.js';

export async function epicCompilationRoutes(
  app: FastifyInstance,
  options: EpicCompilationRoutesOptions
): Promise<void> {
  registerEpicCandidateRoutes(app, options);
  registerEpicDesignRoutes(app, options);
  registerEpicConditionalArtifactRoutes(app, options);
  registerEpicStoryRoutes(app, options);
  registerEpicHandoffRoutes(app, options);
  registerEpicExportRoutes(app, options);
  registerEpicBatchManifestRoutes(app, options);
}
