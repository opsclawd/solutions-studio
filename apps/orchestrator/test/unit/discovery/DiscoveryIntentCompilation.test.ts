import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildDesignObservationLocator,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createConfirmedDesignObservation,
  createDiscoverySession,
  createDiscoverySessionId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createJobStageCheckpoint,
  createProduct,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createSourceId,
  DomainError,
  HumanActorRequiredForApprovalError,
  IdempotencyConflictError,
  reviseRequirement,
  syncDiscoverySessionWithJob,
  type AuthenticatedActor
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemObjectStore } from '../../../src/infrastructure/persistence/object-store/FilesystemObjectStore.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { CompileRequirementsUseCase } from '../../../src/application/use-cases/CompileRequirementsUseCase.js';
import {
  FabricatedVisualObservationError,
  IncompleteCompilationContextError,
  InvalidCandidateReferenceError,
  MalformedGenerationOutputError
} from '../../../src/application/use-cases/CompileRequirementsErrors.js';
import { classifyJobFailure } from '../../../src/application/jobs/JobFailureClassifier.js';
import {
  AssembleProductContextUseCase,
  GetContextManifestUseCase
} from '../../../src/application/use-cases/product/ContextAssemblyUseCases.js';
import { DiscoveryCompilationStagePipeline } from '../../../src/application/jobs/DiscoveryCompilationStagePipeline.js';
import {
  CompileDiscoverySessionUseCase,
  GetDiscoverySessionUseCase,
  ListDiscoverySessionsUseCase,
  StartDiscoverySessionUseCase
} from '../../../src/application/use-cases/discovery/DiscoverySessionUseCases.js';
import { buildServer } from '../../../src/http/server.js';
import type {
  GenerationRequest,
  GenerationResult,
  IGenerationGateway
} from '../../../src/application/ports/generation/IGenerationGateway.js';

class StaticGateway implements IGenerationGateway {
  constructor(private readonly responder: (prompt: string) => string) {}

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    return {
      text: this.responder(request.prompt),
      metadata: { provider: 'fake', model: 'static-test', durationMs: 1 }
    };
  }

  async checkHealth() {
    return {
      status: 'healthy' as const,
      provider: 'fake',
      available: true,
      mode: 'fixture' as const,
      model: 'static-test'
    };
  }
}

const FOUNDER_ACTOR: AuthenticatedActor = {
  id: createActorId('actor-founder-1'),
  name: 'Founder One',
  actorType: 'human',
  capabilities: new Set(['product:manage'])
};

const SERVICE_ACTOR: AuthenticatedActor = {
  id: createActorId('actor-service-1'),
  name: 'Automation Bot',
  actorType: 'system',
  capabilities: new Set(['product:manage'])
};

describe('Founder MVP 3.2 — Feature intent & candidate requirements compilation (#128)', () => {
  let tmpDir: string;
  let repo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;

  const productId = createProductId('PROD-128');
  const initiativeId = createInitiativeId('INIT-128');
  const scope = createInitiativeScope(productId, initiativeId);

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-128-'));
    const objectStore = new FilesystemObjectStore({ baseDir: path.join(tmpDir, 'objects') });
    repo = new FilesystemRequirementsRepository({
      baseDir: path.join(tmpDir, 'store'),
      objectStore
    });
    jobRepo = new FilesystemBackgroundJobRepository(path.join(tmpDir, 'jobs'));

    await repo.saveProduct(
      createProduct({
        id: productId,
        slug: 'prod-128',
        name: 'Product 128',
        description: 'Test product',
        createdAt: createInstant('2026-01-01T00:00:00Z'),
        createdBy: FOUNDER_ACTOR.id
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        slug: 'init-128',
        name: 'Initiative 128',
        description: 'Test initiative',
        createdAt: createInstant('2026-01-01T00:00:00Z'),
        createdBy: FOUNDER_ACTOR.id
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('validates ConfirmedDesignObservation, RequirementRevision.evidenceBasis, and syncDiscoverySessionWithJob', () => {
    const obs = createConfirmedDesignObservation({
      observationId: 'obs-1',
      designArtifactId: 'DSN-1',
      designRevisionId: 'DSN-1-R1',
      screenId: 'login-screen',
      regionRef: 'submit-btn',
      observedElement: 'Primary Submit button is disabled until email is valid',
      confirmedBy: FOUNDER_ACTOR.id,
      confirmedAt: createInstant('2026-01-01T00:00:00Z')
    });
    expect(
      buildDesignObservationLocator({
        designArtifactId: obs.designArtifactId,
        revisionNumber: 1,
        screenId: obs.screenId,
        regionRef: obs.regionRef,
        observationId: obs.observationId
      })
    ).toBe('design:DSN-1@r1:screen:login-screen#region:submit-btn#observation:obs-1');

    const r1 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Primary Submit button is disabled until email is valid',
      category: 'business-rule',
      origin: 'EXPLICIT',
      evidenceBasis: 'design-observed-element',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope
    });
    expect(r1.evidenceBasis).toBe('design-observed-element');

    const r2 = reviseRequirement(r1, {
      id: createRequirementRevisionId('REQ-1-R2'),
      statement: 'Primary Submit button is disabled until email and password are valid'
    });
    expect(r2.evidenceBasis).toBe('design-observed-element');
    expect(r2.reviewState).toBe('PENDING');

    const sessionId = createDiscoverySessionId('ds-sync-1');
    const jobId = createBackgroundJobId('job-sync-1');
    const digest = 'a'.repeat(64);
    const manifestHash = 'b'.repeat(64);
    const session = createDiscoverySession({
      id: sessionId,
      scope,
      title: 'Sync test',
      featureIntentSummary: 'Intent',
      featureIntentDigest: digest,
      latestJobId: jobId,
      createdBy: FOUNDER_ACTOR.id,
      createdAt: createInstant('2026-01-01T00:00:00Z')
    });
    const job = createBackgroundJob({
      id: jobId,
      kind: 'discovery',
      scope,
      sessionId,
      inputManifest: createJobInputManifest({
        operationType: 'discovery',
        scope,
        sessionId,
        inputDigest: digest,
        parametersSummary: 'test'
      }),
      totalStages: 3,
      createdBy: FOUNDER_ACTOR.id,
      createdAt: createInstant('2026-01-01T00:00:00Z')
    });
    const updatedJob = {
      ...job,
      status: 'succeeded' as const,
      resultRefs: [{ kind: 'context-manifest' as const, id: 'CM-123', digest: manifestHash }],
      checkpoints: [
        createJobStageCheckpoint({
          stageKey: 'validate-scope-and-inputs',
          stageOrder: 0,
          status: 'completed',
          attemptId: 'att-1' as never,
          committedAt: createInstant('2026-01-01T00:01:00Z'),
          outputDigest: digest,
          resultRefs: [{ kind: 'context-manifest', id: 'CM-123', digest: manifestHash }],
          summary: 'ok'
        })
      ]
    };
    const synced = syncDiscoverySessionWithJob(session, updatedJob);
    expect(synced.contextManifestId).toBe('CM-123');
    expect(synced.contextManifestHash).toBe(manifestHash);
  });

  it('classifies compilation and context errors accurately in JobFailureClassifier', () => {
    const now = createInstant('2026-01-01T00:00:00Z');
    const malformed = classifyJobFailure(new MalformedGenerationOutputError('bad json'), {
      occurredAt: now
    });
    expect(malformed.code).toBe('MALFORMED_GENERATION_OUTPUT');
    expect(malformed.retryable).toBe(true);

    const fabricated = classifyJobFailure(
      new FabricatedVisualObservationError('SRC-1-R1', 'design:D1@r1:file:screen.png'),
      { occurredAt: now }
    );
    expect(fabricated.code).toBe('FABRICATED_VISUAL_OBSERVATION');
    expect(fabricated.retryable).toBe(false);

    const invalidRef = classifyJobFailure(new InvalidCandidateReferenceError('k1', 'bad ref'), {
      occurredAt: now
    });
    expect(invalidRef.code).toBe('INVALID_CANDIDATE_REFERENCE');
    expect(invalidRef.retryable).toBe(false);

    const incomplete = classifyJobFailure(
      new IncompleteCompilationContextError('missing context'),
      { occurredAt: now }
    );
    expect(incomplete.code).toBe('INCOMPLETE_COMPILATION_CONTEXT');
    expect(incomplete.retryable).toBe(false);
  });

  it('compiles greenfield intent, enforces evidenceBasis invariants, and fails closed atomically on invalid output', async () => {
    const src = await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-INTENT-1'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      scope,
      title: 'Billing Intent',
      markdownText: '# Billing\n\nInvoices over $10,000 require CFO sign-off.',
      intakeMethod: 'paste',
      mimeType: 'text/markdown',
      capturedAt: createInstant('2026-01-01T00:00:00Z'),
      actorId: FOUNDER_ACTOR.id
    });

    const loc = src.locatorIndex[0].locator;

    // 1. Atomic fail-closed when second candidate has invalid reference
    const badGateway = new StaticGateway(() =>
      JSON.stringify({
        requirements: [
          {
            requirementKey: 'K1',
            statement: 'Invoices over $10,000 require CFO sign-off.',
            category: 'business-rule',
            origin: 'EXPLICIT',
            evidenceBasis: 'explicit-source',
            evidence: [{ sourceRevisionId: src.revision.id, locator: loc }]
          },
          {
            requirementKey: 'K2',
            statement: 'Bad ref requirement',
            category: 'business-rule',
            origin: 'EXPLICIT',
            evidenceBasis: 'explicit-source',
            evidence: [{ sourceRevisionId: src.revision.id, locator: 'non-existent-locator' }]
          }
        ],
        findings: []
      })
    );
    const badCompiler = new CompileRequirementsUseCase(badGateway, repo);
    await expect(
      badCompiler.compile({
        scope,
        sourceRevisionIds: [src.revision.id],
        failOnInvalidReferences: true
      })
    ).rejects.toThrow();
    expect(await repo.listRequirementIds(scope)).toHaveLength(0);

    // 2. Successful compile persists evidenceBasis and PENDING/UNRESOLVED
    const goodGateway = new StaticGateway(() =>
      JSON.stringify({
        requirements: [
          {
            requirementKey: 'K1',
            statement: 'Invoices over $10,000 require CFO sign-off.',
            category: 'business-rule',
            origin: 'EXPLICIT',
            evidenceBasis: 'explicit-source',
            evidence: [{ sourceRevisionId: src.revision.id, locator: loc }]
          },
          {
            requirementKey: 'K2',
            statement: 'System should log all invoice approval events.',
            category: 'nfr',
            origin: 'GENERATED_PROPOSAL',
            evidenceBasis: 'proposed-default',
            evidence: []
          }
        ],
        findings: []
      })
    );
    const goodCompiler = new CompileRequirementsUseCase(goodGateway, repo);
    const res = await goodCompiler.compile({
      scope,
      sourceRevisionIds: [src.revision.id],
      stageAgainstExisting: true,
      failOnInvalidReferences: true
    });
    expect(res.acceptedRequirementRevisions).toHaveLength(2);
    const rev1 = await repo.getRequirementRevision(res.acceptedRequirementRevisions[0], scope);
    expect(rev1?.evidenceBasis).toBe('explicit-source');
    expect(rev1?.reviewState).toBe('PENDING');
    expect(rev1?.resolutionState).toBe('UNRESOLVED');
  });

  it('preserves ACCEPTED canonical requirements and stages delta successor revisions on repeat compile', async () => {
    const src = await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-DELTA-1'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      scope,
      title: 'Delta Intent',
      markdownText: '# Limits\n\nDaily transfer limit is $5,000.',
      intakeMethod: 'paste',
      mimeType: 'text/markdown',
      capturedAt: createInstant('2026-01-01T00:00:00Z'),
      actorId: FOUNDER_ACTOR.id
    });
    const loc = src.locatorIndex[0].locator;

    // Seed an existing ACCEPTED requirement
    const existingReqId = createRequirementId('REQ-EXISTING-1');
    const existingRevId = createRequirementRevisionId('REQ-EXISTING-1-R1');
    await repo.saveRequirementRevision(
      createRequirementRevision({
        id: existingRevId,
        requirementId: existingReqId,
        revision: 1,
        statement: 'Daily transfer limit is $5,000.',
        category: 'business-rule',
        origin: 'EXPLICIT',
        evidenceBasis: 'explicit-source',
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        evidence: [{ sourceRevisionId: src.revision.id, locator: loc }],
        actorId: FOUNDER_ACTOR.id,
        scope
      })
    );

    // Repeat compile: unchanged match reuses existing ACCEPTED revision; delta stages R2
    const deltaGateway = new StaticGateway(() =>
      JSON.stringify({
        requirements: [
          {
            requirementKey: 'K-UNCHANGED',
            statement: 'Daily transfer limit is $5,000.',
            category: 'business-rule',
            origin: 'EXPLICIT',
            evidenceBasis: 'explicit-source',
            evidence: [{ sourceRevisionId: src.revision.id, locator: loc }]
          }
        ],
        findings: []
      })
    );
    const compiler = new CompileRequirementsUseCase(deltaGateway, repo);
    const unchangedRes = await compiler.compile({
      scope,
      sourceRevisionIds: [src.revision.id],
      stageAgainstExisting: true,
      failOnInvalidReferences: true
    });
    expect(unchangedRes.unchangedRequirementRevisions).toEqual([existingRevId]);
    expect(unchangedRes.stagedRevisionIds).toEqual([]);

    // Now delta update targeting existingReqId
    const updateGateway = new StaticGateway(() =>
      JSON.stringify({
        requirements: [
          {
            requirementKey: 'K-UPDATED',
            targetRequirementId: existingReqId,
            statement: 'Daily transfer limit is $2,500.',
            category: 'business-rule',
            origin: 'EXPLICIT',
            evidenceBasis: 'explicit-source',
            evidence: [{ sourceRevisionId: src.revision.id, locator: loc }]
          }
        ],
        findings: []
      })
    );
    const updateCompiler = new CompileRequirementsUseCase(updateGateway, repo);
    const deltaRes = await updateCompiler.compile({
      scope,
      sourceRevisionIds: [src.revision.id],
      stageAgainstExisting: true,
      failOnInvalidReferences: true
    });
    expect(deltaRes.stagedRevisionIds).toHaveLength(1);
    const stagedRev = await repo.getRequirementRevision(deltaRes.stagedRevisionIds![0], scope);
    expect(stagedRev?.revision).toBe(2);
    expect(stagedRev?.supersedes).toBe(existingRevId);
    expect(stagedRev?.reviewState).toBe('PENDING');

    // Original ACCEPTED revision remains intact
    const original = await repo.getRequirementRevision(existingRevId, scope);
    expect(original?.reviewState).toBe('ACCEPTED');
  });

  it('runs end-to-end initiative discovery session start, compilation, repeat compile, and cross-product isolation', async () => {
    const gateway = new DeterministicFallbackGateway();
    const compileUseCase = new CompileRequirementsUseCase(gateway, repo);
    const assembleUseCase = new AssembleProductContextUseCase(repo);
    const getManifestUseCase = new GetContextManifestUseCase(repo);
    const pipeline = new DiscoveryCompilationStagePipeline(
      repo,
      assembleUseCase,
      getManifestUseCase,
      compileUseCase
    );

    const deps = {
      jobRepository: jobRepo,
      requirementsRepository: repo
    };
    const startUseCase = new StartDiscoverySessionUseCase(deps);
    const compileSessionUseCase = new CompileDiscoverySessionUseCase(deps);
    const listUseCase = new ListDiscoverySessionsUseCase(deps);
    const getUseCase = new GetDiscoverySessionUseCase(deps);

    const app = buildServer(
      {
        repository: repo,
        authenticator: new TestAuthenticator(),
        authorizer: new DefaultAuthorizationPolicy(),
        reviewStateUseCase: {} as never,
        reconcileUseCase: {} as never,
        baselineUseCase: {} as never,
        projectBaselineUseCase: {} as never,
        startDiscoverySessionUseCase: startUseCase,
        compileDiscoverySessionUseCase: compileSessionUseCase,
        listDiscoverySessionsUseCase: listUseCase,
        getDiscoverySessionUseCase: getUseCase
      },
      { logger: false }
    );

    // 1. Start initiative discovery session
    const startRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/discovery-sessions`,
      headers: { authorization: 'Bearer test:reviewer' },
      payload: {
        initiativeId,
        title: 'Checkout MVP',
        featureIntent: '# Checkout\n\nCustomers must enter a shipping address before payment.',
        idempotencyKey: 'checkout-v1'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const startBody = startRes.json();
    expect(startBody.session.featureIntentSourceRevisionId).toBeDefined();

    // 2. Idempotency conflict check (does not create orphan source)
    const sourcesBefore = await repo.listSourcesForScope(scope);
    const conflictRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/discovery-sessions`,
      headers: { authorization: 'Bearer test:reviewer' },
      payload: {
        initiativeId,
        title: 'Checkout MVP Changed',
        featureIntent: '# Checkout\n\nDifferent intent.',
        idempotencyKey: 'checkout-v1'
      }
    });
    expect(conflictRes.statusCode).toBe(409);
    const sourcesAfter = await repo.listSourcesForScope(scope);
    expect(sourcesAfter.length).toBe(sourcesBefore.length);

    // 3. Execute the 3 stages via pipeline directly
    let job = (await jobRepo.getJob(startBody.job.id, productId))!;
    for (const stage of pipeline.stages) {
      const outcome = await pipeline.executeStage(stage, {
        job,
        attemptId: 'att-1' as never,
        completedCheckpoints: job.checkpoints,
        signal: new AbortController().signal,
        assertActive: () => {},
        reportProgress: async () => {}
      });
      if (outcome.kind === 'completed') {
        job = {
          ...job,
          checkpoints: [
            ...job.checkpoints,
            createJobStageCheckpoint({
              stageKey: stage.stageKey,
              stageOrder: stage.stageOrder,
              status: 'completed',
              attemptId: 'att-1' as never,
              committedAt: createInstant('2026-01-01T00:01:00Z'),
              outputDigest: outcome.outputDigest,
              resultRefs: outcome.resultRefs,
              summary: outcome.summary
            })
          ],
          resultRefs: [...job.resultRefs, ...outcome.resultRefs]
        };
      }
    }

    const reqRefs = job.resultRefs.filter((r) => r.kind === 'requirement-revision');
    expect(reqRefs.length).toBeGreaterThan(0);
    const cmRefs = job.resultRefs.filter((r) => r.kind === 'context-manifest');
    expect(cmRefs.length).toBe(1);

    // 4. Repeat compilation via HTTP endpoint
    const recompileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${productId}/discovery-sessions/${startBody.session.id}/compile`,
      headers: { authorization: 'Bearer test:reviewer' },
      payload: {}
    });
    expect(recompileRes.statusCode).toBe(201);
    expect(recompileRes.json().job.kind).toBe('requirements-compile');

    // 5. Cross-product isolation: Product B cannot access Product A's session
    const otherProdId = createProductId('PROD-OTHER');
    await repo.saveProduct(
      createProduct({
        id: otherProdId,
        slug: 'prod-other',
        name: 'Other Product',
        description: 'Other',
        createdAt: createInstant('2026-01-01T00:00:00Z'),
        createdBy: FOUNDER_ACTOR.id
      })
    );
    const crossRes = await app.inject({
      method: 'GET',
      url: `/api/products/${otherProdId}/discovery-sessions/${startBody.session.id}`,
      headers: { authorization: 'Bearer test:reviewer' }
    });
    expect(crossRes.statusCode).toBe(404);

    // 6. Non-human actor cannot submit founder-confirmed observations
    await expect(
      startUseCase.execute({
        productId,
        initiativeId,
        title: 'Bot test',
        featureIntent: 'Intent',
        confirmedDesignObservations: [
          {
            observationId: 'obs-bot',
            designArtifactId: 'DSN-1',
            designRevisionId: 'DSN-1-R1',
            screenId: 's1',
            observedElement: 'Button'
          }
        ],
        actor: SERVICE_ACTOR
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Unused imports guard
    expect(DomainError).toBeDefined();
    expect(IdempotencyConflictError).toBeDefined();
  });

  it('enforces design visual inspection guardrails and conditional evidenceBasis invariants', async () => {
    const companionSrc = await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-DESIGN-COMP-1'),
      sourceType: 'design-package',
      category: 'design',
      scope,
      title: 'Design Companion',
      markdownText: '# Design Rules\n\nPrimary button submits checkout.',
      intakeMethod: 'paste',
      mimeType: 'text/markdown',
      capturedAt: createInstant('2026-01-01T00:00:00Z'),
      actorId: FOUNDER_ACTOR.id
    });

    const obs = createConfirmedDesignObservation({
      observationId: 'obs-checkout-btn',
      designArtifactId: 'DSN-1',
      designRevisionId: 'DSN-1-R1',
      screenId: 'checkout-screen',
      regionRef: 'pay-btn',
      observedElement: 'Pay Now button is primary CTA',
      confirmedBy: FOUNDER_ACTOR.id,
      confirmedAt: createInstant('2026-01-01T00:00:00Z')
    });

    const manifest: any = {
      id: 'CM-DSN-1',
      productId,
      scope,
      operationType: 'requirements-compile',
      contextHash: 'c'.repeat(64),
      completeness: 'partial',
      authorityBoundaryNotice: 'Untrusted evidence',
      sources: [],
      designContext: {
        hasDesignArtifacts: true,
        requireDesignArtifacts: false,
        visualInspectionDisclosure: {
          imageAnalysisSupported: false,
          visualInspectionStatus: 'metadata-only-not-inspected',
          requiresFounderStructuredObservationForVisualClaims: true,
          notice: 'No pixel inspection'
        },
        conflicts: [],
        pinnedArtifacts: [
          {
            designArtifactId: 'DSN-1',
            revisionId: 'DSN-1-R1',
            revisionNumber: 1,
            artifactKind: 'design-package',
            applicability: 'initiative',
            title: 'Checkout Mockup',
            manifestDigest: 'd'.repeat(64),
            companionSourceRevisionId: companionSrc.revision.id,
            required: false,
            selectionRationale: 'Pinned',
            visualIntentStatus: 'approved-reference',
            authorityClassification: 'untrusted-design-evidence',
            sourceAttribution: { tool: 'figma', exportedAt: '2026-01-01T00:00:00Z' },
            screens: [
              {
                screenId: 'checkout-screen',
                label: 'Checkout',
                assetPaths: ['screens/checkout.png'],
                regions: [{ regionRef: 'pay-btn', label: 'Pay Now' }]
              }
            ],
            evidenceLocators: [
              {
                locator: 'design:DSN-1@r1:screen:checkout-screen',
                kind: 'screen',
                screenId: 'checkout-screen'
              }
            ],
            includedTextAssets: [
              {
                assetId: 'asset-1',
                relativePath: 'rules.md',
                assetRole: 'rules',
                mimeType: 'text/markdown',
                contentHash: 'e'.repeat(64),
                locator: 'design:DSN-1@r1:file:rules.md',
                inertOnly: true,
                truncated: false,
                includedByteCount: 20,
                originalByteCount: 20
              }
            ],
            referencedBinaryAssets: [
              {
                assetId: 'bin-1',
                relativePath: 'screens/checkout.png',
                mimeType: 'image/png',
                byteCount: 1024,
                contentHash: 'f'.repeat(64),
                locator: 'design:DSN-1@r1:file:screens/checkout.png',
                screenIds: ['checkout-screen'],
                inlined: false
              }
            ]
          }
        ]
      }
    };

    // 1. Citing uninspected binary PNG fails closed with FabricatedVisualObservationError
    const binaryCitingCompiler = new CompileRequirementsUseCase(
      new StaticGateway(() =>
        JSON.stringify({
          requirements: [
            {
              requirementKey: 'K-BIN',
              statement: 'Button is blue',
              category: 'business-rule',
              origin: 'EXPLICIT',
              evidenceBasis: 'design-observed-element',
              evidence: [
                {
                  sourceRevisionId: companionSrc.revision.id,
                  locator: 'design:DSN-1@r1:file:screens/checkout.png'
                }
              ]
            }
          ],
          findings: []
        })
      ),
      repo
    );
    await expect(
      binaryCitingCompiler.compile({
        scope,
        sourceRevisionIds: [companionSrc.revision.id],
        contextManifest: manifest,
        confirmedDesignObservations: [obs],
        failOnInvalidReferences: true
      })
    ).rejects.toThrow(FabricatedVisualObservationError);

    // 2. Bare screen metadata cannot claim EXPLICIT or design-observed-element
    const bareMetadataCompiler = new CompileRequirementsUseCase(
      new StaticGateway(() =>
        JSON.stringify({
          requirements: [
            {
              requirementKey: 'K-BARE',
              statement: 'Checkout screen exists',
              category: 'business-rule',
              origin: 'EXPLICIT',
              evidenceBasis: 'design-observed-element',
              evidence: [
                {
                  sourceRevisionId: companionSrc.revision.id,
                  locator: 'design:DSN-1@r1:screen:checkout-screen'
                }
              ]
            }
          ],
          findings: []
        })
      ),
      repo
    );
    await expect(
      bareMetadataCompiler.compile({
        scope,
        sourceRevisionIds: [companionSrc.revision.id],
        contextManifest: manifest,
        confirmedDesignObservations: [obs],
        failOnInvalidReferences: true
      })
    ).rejects.toThrow(InvalidCandidateReferenceError);

    // 3. Valid founder-confirmed observation + inert design text succeed
    const validDesignCompiler = new CompileRequirementsUseCase(
      new StaticGateway(() =>
        JSON.stringify({
          requirements: [
            {
              requirementKey: 'K-OBS',
              statement: 'Pay Now button is primary CTA on checkout screen',
              category: 'business-rule',
              origin: 'EXPLICIT',
              evidenceBasis: 'design-observed-element',
              evidence: [
                {
                  sourceRevisionId: companionSrc.revision.id,
                  locator:
                    'design:DSN-1@r1:screen:checkout-screen#region:pay-btn#observation:obs-checkout-btn'
                }
              ]
            }
          ],
          findings: []
        })
      ),
      repo
    );
    const validRes = await validDesignCompiler.compile({
      scope,
      sourceRevisionIds: [companionSrc.revision.id],
      contextManifest: manifest,
      confirmedDesignObservations: [obs],
      failOnInvalidReferences: true
    });
    expect(validRes.acceptedRequirementRevisions).toHaveLength(1);
    const saved = await repo.getRequirementRevision(
      validRes.acceptedRequirementRevisions[0],
      scope
    );
    expect(saved?.evidenceBasis).toBe('design-observed-element');
  });
});
