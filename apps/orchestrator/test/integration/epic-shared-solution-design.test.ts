import { afterEach, describe, expect, it } from 'vitest';
import type {
  ApproveEpicSharedSolutionDesignResponseDto,
  CompileEpicSharedSolutionDesignResponseDto,
  GetEpicSharedSolutionDesignResponseDto,
  StartEpicCompilationResponseDto,
  TransitionSharedSolutionDesignDecisionResponseDto
} from '@solutions-studio/contracts';
import {
  createActorId,
  createAuthenticatedActor,
  createInitiative,
  createInitiativeId,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  createRequirementRevision,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId
} from '@solutions-studio/domain';
import {
  AuthenticationError,
  type IAuthenticator
} from '../../src/application/ports/identity/index.js';
import type { IGenerationGateway } from '../../src/application/ports/generation/IGenerationGateway.js';
import { composeOrchestratorHttpServerAsync } from '../../src/http/composition.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { InMemoryObjectStore } from '../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresBackgroundJobRepository } from '../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { SchemaMigrationRunner } from '../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA1_A = 'a'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);
const SHA256_C = '3'.repeat(64);
const FOUNDER_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-1' };
const AGENT_HEADERS = { authorization: 'Bearer agent-token', 'x-product-id': 'prod-1' };
const OTHER_PRODUCT_HEADERS = { authorization: 'Bearer founder-token', 'x-product-id': 'prod-2' };

describe('Epic shared solution design & contracts integration (#141)', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function setupServer(
    gateway?: IGenerationGateway,
    profileKind:
      | 'preserve-existing'
      | 'clean-architecture-pragmatic-ddd-modular-monolith' = 'preserve-existing'
  ) {
    const db = new PGliteDatabaseClient();
    await new SchemaMigrationRunner({ db }).migrate();

    const authenticator: IAuthenticator = {
      async authenticate(token?: string) {
        if (token === 'Bearer founder-token' || token === 'founder-token') {
          return createAuthenticatedActor({
            id: createActorId('founder-1'),
            name: 'Founder',
            actorType: 'human',
            capabilities: [
              'product:manage',
              'policy-constraint:author',
              'baseline:create',
              'projection:generate',
              'requirements:reconcile',
              'candidate:approve'
            ]
          });
        }
        if (token === 'Bearer agent-token' || token === 'agent-token') {
          return createAuthenticatedActor({
            id: createActorId('agent-1'),
            name: 'Automation Agent',
            actorType: 'agent',
            capabilities: [
              'product:manage',
              'policy-constraint:author',
              'baseline:create',
              'projection:generate',
              'requirements:reconcile',
              'candidate:approve'
            ]
          });
        }
        throw new AuthenticationError('Missing or invalid auth token');
      }
    };

    const composed = await composeOrchestratorHttpServerAsync({
      dbClient: db,
      objectStore: new InMemoryObjectStore(),
      generationGateway: gateway ?? new DeterministicFallbackGateway(),
      authenticator,
      startBackgroundWorker: false
    });
    cleanups.push(async () => {
      await composed.app.close();
      await db.close();
    });

    const productId = createProductId('prod-1');
    const initiativeId = createInitiativeId('init-1');
    await composed.repository.saveProduct(
      createProduct({
        id: productId,
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveProduct(
      createProduct({
        id: createProductId('prod-2'),
        slug: 'prod-2',
        name: 'Product 2',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );
    await composed.repository.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'founder-1',
        createdAt: NOW
      })
    );

    const scope = { kind: 'initiative' as const, productId, initiativeId };
    const captured = await composed.repository.captureSourceRevision({
      sourceId: createSourceId('src-1'),
      sourceType: 'knowledge-document',
      markdownText: '# PRD\nFounder manages invoices with UI tokens.',
      capturedAt: NOW,
      actorId: createActorId('founder-1'),
      scope,
      title: 'PRD.md'
    });

    const reqRev = createRequirementRevision({
      id: 'reqrev-1' as never,
      requirementId: 'REQ-1' as never,
      revision: 1,
      statement: 'Authorized founder creates invoice with atomic state transitions.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      evidence: [{ sourceRevisionId: captured.revision.id, locator: 'line:1' as never }],
      actorId: createActorId('founder-1'),
      scope
    });
    await composed.repository.saveRequirementRevision(reqRev);
    await composed.repository.appendReconciliationRecord({
      id: 'rec-req-1',
      entityType: 'requirement',
      entityId: reqRev.requirementId,
      requirementRevisionId: reqRev.id,
      action: 'ACCEPT',
      previousReviewState: undefined,
      newReviewState: 'ACCEPTED',
      rationale: 'Founder accepted initial requirement',
      recordedAt: NOW,
      actorId: createActorId('founder-1'),
      scope
    });

    const baseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('base-1'),
      requirements: [reqRev],
      policyConstraints: [],
      createdBy: createReviewerId('founder-1'),
      createdAt: NOW,
      scope
    });
    await composed.repository.saveRequirementsBaseline(baseline, [reqRev.id]);

    const policyCreateRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies`,
      headers: FOUNDER_HEADERS,
      payload: {
        slug:
          profileKind === 'preserve-existing'
            ? 'brownfield-policy'
            : 'greenfield-clean-arch-policy',
        name: profileKind === 'preserve-existing' ? 'Brownfield Policy' : 'Greenfield Clean Policy',
        profileKind
      }
    });
    expect(policyCreateRes.statusCode).toBe(201);
    const createdPolicy = policyCreateRes.json();
    const policyApproveRes = await composed.app.inject({
      method: 'POST',
      url: `/api/products/${productId}/architecture-policies/${createdPolicy.policy.id}/revisions/${createdPolicy.revision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: {
        rationale: 'Approved baseline product architecture policy'
      }
    });
    expect(policyApproveRes.statusCode).toBe(200);

    return {
      ...composed,
      jobRepository: new PostgresBackgroundJobRepository(db),
      productId,
      initiativeId,
      scope,
      policyId: createdPolicy.policy.id as string,
      policyRevisionId: createdPolicy.revision.id as string,
      baselineId: baseline.id
    };
  }

  async function seedBrownfieldRepo(ctx: Awaited<ReturnType<typeof setupServer>>) {
    const repo = createRegisteredRepository({
      id: 'repo-1',
      productId: ctx.productId,
      repositorySlug: 'org/brownfield-app',
      provider: 'github',
      defaultBranch: 'main',
      status: 'ACTIVE',
      refreshStatus: 'VERIFIED',
      lastObservedCommitSha: SHA1_A,
      registeredBy: 'founder-1',
      registeredAt: NOW
    });
    await ctx.repository.saveRegisteredRepository(repo);

    const files = [
      {
        path: 'src/invoices/InvoiceService.ts',
        blobSha: SHA1_A,
        contentHash: SHA256_A,
        byteCount: 256,
        lineCount: 24,
        category: 'other' as const,
        untrusted: true as const
      },
      {
        path: 'AGENTS.md',
        blobSha: SHA1_A,
        contentHash: SHA256_B,
        byteCount: 180,
        lineCount: 15,
        category: 'agent_context' as const,
        untrusted: true as const
      },
      {
        path: 'src/styles/tokens.css',
        blobSha: SHA1_A,
        contentHash: SHA256_C,
        byteCount: 120,
        lineCount: 10,
        category: 'other' as const,
        untrusted: true as const
      }
    ];

    const snapshot = createRepositoryContextSnapshot({
      id: 'snap-1',
      productId: ctx.productId,
      repositoryId: repo.id,
      provider: 'github',
      repositorySlug: repo.repositorySlug,
      branch: 'main',
      commitSha: SHA1_A,
      sequenceNumber: 1,
      manifest: {
        commitSha: SHA1_A,
        selectionPolicyVersion: '1.0',
        treeEntryCount: files.length,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: files,
        omissions: [],
        totalBytesRead: 556,
        bounds: {
          maxTreeEntries: 100,
          maxFiles: 40,
          maxFileBytes: 10000,
          maxTotalBytes: 100000,
          maxTrackerItems: 100
        },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: NOW,
          issues: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: SHA256_A,
            capturedAt: NOW,
            items: []
          },
          pullRequests: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: SHA256_A,
            capturedAt: NOW,
            items: []
          }
        },
        modelMetadata: { analysisMode: 'structural_only' }
      },
      manifestDigest: SHA256_A,
      capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
      designEvidence: {
        status: 'present',
        authorityDistinction: 'observed_repository_convention',
        tokensAndThemes: [
          {
            path: 'src/styles/tokens.css',
            contentHash: SHA256_C,
            locator: ':root',
            fileCategory: 'other'
          }
        ],
        componentLibraries: [],
        uiRoutes: [],
        designDocs: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: []
      },
      capturedAt: NOW,
      capturedBy: 'founder-1'
    });
    await ctx.repository.saveRepositoryContextSnapshot(snapshot);
    return { repo, snapshot };
  }

  it('compiles brownfield shared solution design, transitions engineering decisions, enforces authority boundaries, approves, and isolates products', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          provider: 'mock',
          model: 'mock-1',
          text: JSON.stringify({
            rationaleSummary: 'Preserves existing InvoiceService boundary',
            sharedBoundaries: [
              {
                boundaryKey: 'invoices-boundary',
                name: 'Invoices Boundary',
                responsibility: 'Owns invoice creation and state transitions',
                observedRepoRefs: [
                  {
                    path: 'src/invoices/InvoiceService.ts',
                    contentHash: SHA256_A,
                    locator: 'class InvoiceService',
                    fileCategory: 'other',
                    authorityClassification: 'observed-repository-convention'
                  }
                ]
              }
            ],
            designDecisions: [
              {
                decisionKey: 'retry-backoff',
                title: 'Use exponential retry backoff',
                decisionClass: 'engineering-default',
                proposedChoice: '100ms base, 3 retries',
                rationale: 'Standard transient failure handling',
                costOrReversibilityNote: 'Config-only'
              },
              {
                decisionKey: 'pricing-tier-change',
                title: 'Introduce enterprise billing tier',
                decisionClass: 'business-material',
                proposedChoice: 'Usage-based overage',
                alternativesConsidered: [
                  { option: 'Flat tier', pros: ['Simple'], cons: ['Lower margin'] }
                ],
                rationale: 'Material business model choice',
                costOrReversibilityNote: 'Customer-facing billing change'
              }
            ]
          })
        };
      }
    };

    const ctx = await setupServer(gateway);
    const { repo } = await seedBrownfieldRepo(ctx);

    const startRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'registered-execution',
        repositoryId: repo.id,
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json() as StartEpicCompilationResponseDto;

    // Compile foundation first
    const compileFoundationRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileFoundationRes.statusCode).toBe(201);

    // Compile shared solution design
    const compileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(200);
    const compiled = compileRes.json() as CompileEpicSharedSolutionDesignResponseDto;
    expect(compiled.designRevision.status).toBe('PENDING_DECISIONS');
    expect(
      compiled.designRevision.untrustedEvidenceCitations.some(
        (c) => c.path === 'AGENTS.md' && c.executableInstruction === false
      )
    ).toBe(true);

    // GET shared solution design & revisions
    const getRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design`,
      headers: FOUNDER_HEADERS
    });
    expect(getRes.statusCode).toBe(200);
    const fetched = getRes.json() as GetEpicSharedSolutionDesignResponseDto;
    expect(fetched.latestRevision?.id).toBe(compiled.designRevision.id);

    const revsRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/revisions`,
      headers: FOUNDER_HEADERS
    });
    expect(revsRes.statusCode).toBe(200);

    // Cross-product isolation returns 404
    const crossProductRes = await ctx.app.inject({
      method: 'GET',
      url: `/api/products/prod-2/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design`,
      headers: OTHER_PRODUCT_HEADERS
    });
    expect(crossProductRes.statusCode).toBe(404);

    // Non-human cannot transition engineering decision
    const agentTransitionRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/revisions/${compiled.designRevision.id}/decisions/retry-backoff/transition`,
      headers: AGENT_HEADERS,
      payload: { targetState: 'ACCEPTED', rationale: 'Agent attempt' }
    });
    expect(agentTransitionRes.statusCode).toBe(403);

    // Cannot transition business-material decision via engineering decision endpoint
    const materialTransitionRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/revisions/${compiled.designRevision.id}/decisions/pricing-tier-change/transition`,
      headers: FOUNDER_HEADERS,
      payload: { targetState: 'ACCEPTED', rationale: 'Bypass founder' }
    });
    expect(materialTransitionRes.statusCode).toBe(403);

    // Human accepts engineering-default decision -> creates successor revision
    const acceptRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/revisions/${compiled.designRevision.id}/decisions/retry-backoff/transition`,
      headers: FOUNDER_HEADERS,
      payload: { targetState: 'ACCEPTED', rationale: 'Verified exponential backoff' }
    });
    expect(acceptRes.statusCode).toBe(200);
    const accepted = acceptRes.json() as TransitionSharedSolutionDesignDecisionResponseDto;
    expect(accepted.designRevision.revisionNumber).toBe(2);

    // Approval still blocked due to unresolved founder decision
    const blockedApproveRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/revisions/${accepted.designRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Premature approval' }
    });
    expect(blockedApproveRes.statusCode).toBe(409);

    // Recompile with deterministic fallback (no blocking founder decisions) -> ready -> approve
    const ctx2 = await setupServer(new DeterministicFallbackGateway());
    const { repo: repo2 } = await seedBrownfieldRepo(ctx2);
    const start2 = await ctx2.app.inject({
      method: 'POST',
      url: `/api/products/${ctx2.productId}/initiatives/${ctx2.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'registered-execution',
        repositoryId: repo2.id,
        designBranchMode: 'no-design'
      }
    });
    const cand2 = (start2.json() as StartEpicCompilationResponseDto).candidate;
    await ctx2.app.inject({
      method: 'POST',
      url: `/api/products/${ctx2.productId}/initiatives/${ctx2.initiativeId}/epic-compilation/candidates/${cand2.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    const comp2 = (
      await ctx2.app.inject({
        method: 'POST',
        url: `/api/products/${ctx2.productId}/initiatives/${ctx2.initiativeId}/epic-compilation/candidates/${cand2.id}/shared-solution-design/compile`,
        headers: FOUNDER_HEADERS,
        payload: {}
      })
    ).json() as CompileEpicSharedSolutionDesignResponseDto;

    // Non-human approval rejected
    const agentApproveRes = await ctx2.app.inject({
      method: 'POST',
      url: `/api/products/${ctx2.productId}/initiatives/${ctx2.initiativeId}/epic-compilation/candidates/${cand2.id}/shared-solution-design/revisions/${comp2.designRevision.id}/approve`,
      headers: AGENT_HEADERS,
      payload: { rationale: 'Agent approval' }
    });
    expect(agentApproveRes.statusCode).toBe(403);

    // Human approval succeeds
    const humanApproveRes = await ctx2.app.inject({
      method: 'POST',
      url: `/api/products/${ctx2.productId}/initiatives/${ctx2.initiativeId}/epic-compilation/candidates/${cand2.id}/shared-solution-design/revisions/${comp2.designRevision.id}/approve`,
      headers: FOUNDER_HEADERS,
      payload: { rationale: 'Approved shared solution design' }
    });
    expect(humanApproveRes.statusCode).toBe(200);
    const approved = humanApproveRes.json() as ApproveEpicSharedSolutionDesignResponseDto;
    expect(approved.designRevision.status).toBe('APPROVED');
  });

  it('includes requirement statements and JSON schema in Stage 4 prompt, repairs malformed output, and auto-resolves stale validation findings', async () => {
    const prompts: string[] = [];
    let callCount = 0;
    const repairGateway: IGenerationGateway = {
      capabilities: { supportsImageInput: false },
      async generate(req) {
        prompts.push(req.prompt);
        callCount++;
        if (callCount === 1) {
          // Simulate malformed / non-matching first LLM response -> triggers 1-attempt repair
          return { text: '{"summary": "missing boundaries"}', metadata: { model: 'test-model' } };
        }
        return {
          text: JSON.stringify({
            rationaleSummary: 'Tailored invoicing domain architecture',
            sharedBoundaries: [
              {
                boundaryKey: 'invoicing-core',
                name: 'Invoicing Core Domain',
                responsibility: 'Manages invoice lifecycle and atomic state transitions',
                boundedContextName: 'invoicing',
                dependencyDirectionRules: ['Domain logic does not depend on HTTP or DB drivers'],
                allowedCrossContextContracts: ['invoice-api'],
                portsAndCompositionRoots: ['invoice-repository-port'],
                applicableInvariants: ['Invoice transitions are atomic'],
                policyRuleKeys: ['dependency-direction'],
                rationale: 'Isolates core invoice rules'
              }
            ],
            integrationContracts: [
              {
                contractKey: 'invoice-api',
                kind: 'REST-unknown-enum', // should coerce safely to 'api'
                producerBoundary: 'invoicing-core',
                consumerBoundaries: ['web-client'],
                contractSummary: 'Create and query invoices',
                versioningAndCompatibilityRule: 'Additive fields only',
                compatibilityStatus: 'compatible',
                alternativesConsidered: ['GraphQL alternative'],
                rationale: 'Stable HTTP JSON contract',
                requirementRevisionIds: ['reqrev-1', 'nonexistent-req']
              }
            ]
          }),
          metadata: { model: 'test-model' }
        };
      }
    };

    const ctx = await setupServer(
      repairGateway,
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const startRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/start`,
      headers: FOUNDER_HEADERS,
      payload: {
        targetMode: 'greenfield-planning-only',
        prospectiveRepositorySlug: 'invoice-app',
        designBranchMode: 'no-design'
      }
    });
    expect(startRes.statusCode).toBe(201);
    const started = startRes.json() as StartEpicCompilationResponseDto;

    await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/architecture-foundation/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });

    // Seed a stale validation finding from an earlier revision to verify auto-resolution
    const { createCandidateFinding, createFindingId } = await import('@solutions-studio/domain');
    await ctx.repository.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId(`finding-ssd-validation-${started.candidate.id}-1`),
        scope: { kind: 'initiative', productId: ctx.productId, initiativeId: ctx.initiativeId },
        type: 'contradiction',
        severity: 'blocker',
        impact: 'Stale pre-fix brownfield validation failure',
        affectedRequirementRevisions: [],
        evidence: [],
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        missingEvidence: ['Founder decision'],
        analysisSource: 'deterministic',
        baselineId: ctx.baselineId
      })
    );

    const compileRes = await ctx.app.inject({
      method: 'POST',
      url: `/api/products/${ctx.productId}/initiatives/${ctx.initiativeId}/epic-compilation/candidates/${started.candidate.id}/shared-solution-design/compile`,
      headers: FOUNDER_HEADERS,
      payload: {}
    });
    expect(compileRes.statusCode).toBe(200);
    const compiled = compileRes.json() as CompileEpicSharedSolutionDesignResponseDto;

    // Prompt included actual requirement statement and JSON schema
    expect(prompts[0]).toContain(
      'Authorized founder creates invoice with atomic state transitions.'
    );
    expect(prompts[0]).toContain('"sharedBoundaries"');
    expect(callCount).toBe(2);

    // Repaired boundaries and coerced contract enum were preserved
    expect(compiled.designRevision.sharedBoundaries[0]?.boundaryKey).toBe('invoicing-core');
    expect(compiled.designRevision.integrationContracts[0]?.kind).toBe('api');
    expect(compiled.designRevision.integrationContracts[0]?.requirementRevisionIds).toEqual([
      'reqrev-1'
    ]);

    // Stale validation finding was auto-resolved so revision is READY_FOR_APPROVAL
    expect(compiled.designRevision.status).toBe('READY_FOR_APPROVAL');
    expect(compiled.readiness.isReadyForApproval).toBe(true);
  });
});
