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
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createEvidenceLocator,
  createSourceId
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FakeGenerationGateway } from '../../fakes/FakeGenerationGateway.js';
import { FakeMermaidLinterGateway } from '../../fakes/FakeMermaidLinterGateway.js';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('PROD-HTTP-147');
const INITIATIVE_ID = createInitiativeId('INIT-HTTP-147');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const CANDIDATE_ID = createEpicCompilationCandidateId('CAND-HTTP-147');
const BASELINE_ID = createRequirementsBaselineId('BASE-HTTP-147');
const ACTOR_ID = createActorId('lead-reviewer');
const DIGEST_A = 'a'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';

describe('HTTP Routes: Epic Handoff Package (#147)', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  let app: FastifyInstance;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-147-http-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    await repo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'HTTP 147 Product',
        slug: 'http-147-product',
        createdBy: ACTOR_ID
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'HTTP 147 Initiative',
        slug: 'http-147-initiative',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );

    const srcId = createSourceId('SRC-HTTP-147');
    const srcRev = await repo.captureSourceRevision({
      sourceId: srcId,
      sourceType: 'sop',
      markdownText: '# Private\nRaw evidence text',
      scope: SCOPE
    });
    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-HTTP-147-R1'),
      requirementId: createRequirementId('REQ-HTTP-147'),
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'System must enforce HTTP authorization.',
      evidence: [
        {
          sourceRevisionId: srcRev.revision.id,
          locator: createEvidenceLocator('L1')
        }
      ],
      scope: SCOPE
    });
    await repo.saveRequirementRevision(reqRev);
    await repo.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: BASELINE_ID,
        requirements: [reqRev],
        createdBy: ACTOR_ID as never,
        createdAt: NOW,
        scope: SCOPE
      })
    );

    const candidate = createEpicCompilationCandidate({
      id: CANDIDATE_ID,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: createBackgroundJobId('JOB-HTTP-147'),
      inputManifest: createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        originKind: 'roadmap-epic',
        approvedBaselineId: BASELINE_ID,
        approvedBaselineDigest: DIGEST_A,
        target: createEpicCompilationTarget({
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'greenfield-http-147'
        }),
        designBranch: { mode: 'no-design', required: false }
      }),
      readiness: {
        status: 'planning-only',
        isExecutionReady: false,
        isPlanningOnly: true,
        isPlanningDownloadable: true,
        canApproveForExecution: false,
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('JOB-HTTP-147'),
      kind: 'epic-compilation',
      scope: SCOPE,
      totalStages: 1,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: SCOPE,
        inputDigest: DIGEST_A,
        parametersSummary: 'http-147'
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    const composed = composeOrchestratorHttpServer({
      repository: repo,
      jobRepository: jobRepo,
      storeDir: tempDir,
      generationGateway: new FakeGenerationGateway(),
      linterGateway: new FakeMermaidLinterGateway(),
      authenticator: new TestAuthenticator({ allowAnonymousFallback: false })
    });
    app = composed.app;
    await app.ready();
  });

  afterEach(async () => {
    await app.close().catch(() => {});
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const baseUrl = `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/handoff-package`;

  it('enforces authentication, capability checks, and cross-product header isolation', async () => {
    const unauth = await app.inject({ method: 'GET', url: `${baseUrl}/preview` });
    expect(unauth.statusCode).toBe(401);

    const forbiddenCap = await app.inject({
      method: 'GET',
      url: `${baseUrl}/preview`,
      headers: {
        authorization: 'Bearer test:viewer',
        'x-product-id': PRODUCT_ID
      }
    });
    expect(forbiddenCap.statusCode).toBe(403);

    const crossProduct = await app.inject({
      method: 'GET',
      url: `${baseUrl}/preview`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': 'OTHER-PRODUCT'
      }
    });
    expect(crossProduct.statusCode).toBe(400);
  });

  it('serves disclosure preview, locator pinning, blocked render error mapping, and planning-only .tar.gz download', async () => {
    const headers = {
      authorization: 'Bearer test:exporter',
      'x-product-id': PRODUCT_ID
    };

    const previewRes = await app.inject({
      method: 'GET',
      url: `${baseUrl}/preview`,
      headers
    });
    expect(previewRes.statusCode).toBe(200);
    const previewBody = previewRes.json();
    expect(previewBody.isExportReady).toBe(false);
    expect(previewBody.disclosurePreviewDigest).toHaveLength(64);

    // Pin external design locator fails closed when design revision is not pinned/approved
    const pinRes = await app.inject({
      method: 'PUT',
      url: `${baseUrl}/external-design-locators`,
      headers,
      payload: {
        locators: [
          {
            designArtifactId: 'da-http-1',
            designRevisionId: 'dar-http-1',
            assetRelativePath: 'screens/home.png',
            expectedContentHash: DIGEST_A,
            target: {
              kind: 'git-commit-path',
              provider: 'github',
              repositorySlug: 'acme/web-app',
              commitSha: COMMIT_SHA,
              path: 'design/screens/home.png'
            }
          }
        ]
      }
    });
    expect(pinRes.statusCode).toBe(400);

    const listLocsRes = await app.inject({
      method: 'GET',
      url: `${baseUrl}/external-design-locators`,
      headers
    });
    expect(listLocsRes.statusCode).toBe(200);
    expect(listLocsRes.json().locators).toHaveLength(0);

    // Executable render fails closed for unseeded greenfield planning-only candidate
    const renderRes = await app.inject({
      method: 'POST',
      url: `${baseUrl}/render`,
      headers,
      payload: {}
    });
    expect(renderRes.statusCode).toBe(422);

    // Non-existent package download returns 404
    const missingDl = await app.inject({
      method: 'GET',
      url: `${baseUrl}/ehp-missing/download`,
      headers
    });
    expect(missingDl.statusCode).toBe(404);

    // Planning-only download requires product:manage (403 for backlog:export-only actor) and fails closed (422) when incomplete
    const planningForbidden = await app.inject({
      method: 'GET',
      url: `${baseUrl}/planning-only/download`,
      headers
    });
    expect(planningForbidden.statusCode).toBe(403);

    const planningDl = await app.inject({
      method: 'GET',
      url: `${baseUrl}/planning-only/download`,
      headers: {
        authorization: 'Bearer test:reviewer',
        'x-product-id': PRODUCT_ID
      }
    });
    expect(planningDl.statusCode).toBe(422);
  });
});
