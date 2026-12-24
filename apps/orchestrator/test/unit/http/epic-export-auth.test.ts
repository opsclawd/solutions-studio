import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId
} from '@solutions-studio/domain';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FakeBacklogExportGateway } from '../../fakes/FakeBacklogExportGateway.js';
import { FakeGenerationGateway } from '../../fakes/FakeGenerationGateway.js';
import { FakeGherkinValidatorGateway } from '../../fakes/FakeGherkinValidatorGateway.js';
import { FakeMermaidLinterGateway } from '../../fakes/FakeMermaidLinterGateway.js';
import { FakePrototypeValidatorGateway } from '../../fakes/FakePrototypeValidatorGateway.js';
import { FakeSqlValidatorGateway } from '../../fakes/FakeSqlValidatorGateway.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-http-epic-export');
const INITIATIVE_ID = createInitiativeId('init-http-epic-export');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-http-epic-export');

describe('HTTP Boundary: Epic Export Authority (#149)', () => {
  let tempDir: string;
  let app: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-epic-export-auth-'));
    const repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    const epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    await repo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Epic Export Auth Product',
        slug: 'epic-export-auth-product',
        createdBy: 'lead-reviewer'
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Epic Export Auth Initiative',
        slug: 'epic-export-auth-initiative',
        createdBy: 'lead-reviewer'
      })
    );

    const candidate = createEpicCompilationCandidate({
      id: CANDIDATE_ID,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: 'job-http-149',
      inputManifest: createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        originKind: 'roadmap-epic',
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: createRegisteredRepositoryId('repo-http-149'),
          repositorySlug: 'acme/solutions-studio',
          repositorySnapshotId: createRepositorySnapshotId('snap-http-149'),
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          repositorySnapshotManifestDigest: 'a'.repeat(64)
        }),
        designBranch: { mode: 'no-design', required: false }
      }),
      readiness: {
        status: 'execution-ready',
        isExecutionReady: true,
        isPlanningOnly: false,
        isPlanningDownloadable: true,
        canApproveForExecution: true,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-http-149'),
      kind: 'epic-compilation',
      scope: createInitiativeScope(PRODUCT_ID, INITIATIVE_ID),
      totalStages: 1,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: createInitiativeScope(PRODUCT_ID, INITIATIVE_ID),
        inputDigest: 'a'.repeat(64),
        parametersSummary: 'test'
      },
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    const composed = composeOrchestratorHttpServer({
      repository: repo,
      jobRepository: jobRepo,
      generationGateway: new FakeGenerationGateway(),
      linterGateway: new FakeMermaidLinterGateway(),
      prototypeValidatorGateway: new FakePrototypeValidatorGateway(),
      sqlValidatorGateway: new FakeSqlValidatorGateway(),
      gherkinValidatorGateway: new FakeGherkinValidatorGateway(),
      backlogGatewayFactory: {
        getGateway: () => new FakeBacklogExportGateway()
      } as any,
      authenticator: new TestAuthenticator({ allowAnonymousFallback: true })
    });
    app = composed.app;
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const basePath = `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/export`;

  it('rejects anonymous fallback caller with 401 UNAUTHENTICATED on all epic export routes', async () => {
    const routes = [
      { method: 'POST' as const, url: `${basePath}/preview`, payload: {} },
      {
        method: 'POST' as const,
        url: `${basePath}/execute`,
        payload: {
          expectedCandidateDigest: 'a'.repeat(64),
          expectedDisclosurePreviewDigest: 'b'.repeat(64)
        }
      },
      { method: 'GET' as const, url: `${basePath}/runs` },
      { method: 'GET' as const, url: `${basePath}/runs/run-1` },
      { method: 'GET' as const, url: `${basePath}/staleness` }
    ];

    for (const route of routes) {
      const res = await app.inject({
        method: route.method,
        url: route.url,
        ...(route.payload ? { payload: route.payload } : {})
      });
      expect(res.statusCode, `${route.method} ${route.url}`).toBe(401);
      expect(res.json().code).toBe('UNAUTHENTICATED');
    }
  });

  it('rejects authenticated caller lacking backlog:export capability with 403 FORBIDDEN on all epic export routes', async () => {
    const routes = [
      { method: 'POST' as const, url: `${basePath}/preview`, payload: {} },
      {
        method: 'POST' as const,
        url: `${basePath}/execute`,
        payload: {
          expectedCandidateDigest: 'a'.repeat(64),
          expectedDisclosurePreviewDigest: 'b'.repeat(64)
        }
      },
      { method: 'GET' as const, url: `${basePath}/runs` },
      { method: 'GET' as const, url: `${basePath}/runs/run-1` },
      { method: 'GET' as const, url: `${basePath}/staleness` }
    ];

    for (const route of routes) {
      const res = await app.inject({
        method: route.method,
        url: route.url,
        headers: {
          authorization: 'Bearer test:viewer'
        },
        ...(route.payload ? { payload: route.payload } : {})
      });
      expect(res.statusCode, `${route.method} ${route.url}`).toBe(403);
      expect(res.json().code).toBe('FORBIDDEN');
    }
  });
});
