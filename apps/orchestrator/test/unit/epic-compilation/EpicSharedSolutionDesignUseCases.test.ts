import { describe, expect, it } from 'vitest';
import {
  approveArchitecturePolicyRevision,
  createActorId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createAuthenticatedActor,
  createBackgroundJob,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiative,
  createInitiativeId,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductArchitecturePolicy,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRequirementRevision,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  evaluateEpicCompilationReadiness,
  getArchitecturePolicyProfileTemplate,
  EpicSharedSolutionDesignApprovalBlockedError,
  EpicSharedSolutionDesignAuthorityViolationError,
  HumanActorRequiredForApprovalError
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { GetAuthorityBundleUseCase } from '../../../src/application/use-cases/GetAuthorityBundleUseCase.js';
import { RecordEngineeringDecisionUseCase } from '../../../src/application/use-cases/RecordEngineeringDecisionUseCase.js';
import { TransitionEngineeringDecisionUseCase } from '../../../src/application/use-cases/TransitionEngineeringDecisionUseCase.js';
import { CompileEpicArchitectureFoundationUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicArchitectureFoundationUseCase.js';
import { ApproveEpicArchitectureFoundationUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicArchitectureFoundationUseCase.js';
import { CompileEpicSharedSolutionDesignUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicSharedSolutionDesignUseCase.js';
import { GetEpicSharedSolutionDesignUseCase } from '../../../src/application/use-cases/epic-compilation/GetEpicSharedSolutionDesignUseCase.js';
import { AcceptSharedSolutionDesignDecisionUseCase } from '../../../src/application/use-cases/epic-compilation/AcceptSharedSolutionDesignDecisionUseCase.js';
import { ApproveEpicSharedSolutionDesignUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicSharedSolutionDesignUseCase.js';
import { loadSharedSolutionDesignLiveInputs } from '../../../src/application/use-cases/epic-compilation/resolveSharedSolutionDesignLiveState.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { DeterministicFallbackGateway } from '../../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/postgres/PostgresArchitecturePolicyRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA1_A = 'a'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);
const SHA256_C = '3'.repeat(64);

const FOUNDER = createAuthenticatedActor({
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

const AGENT = createAuthenticatedActor({
  id: createActorId('agent-1'),
  name: 'Agent',
  actorType: 'agent',
  capabilities: ['product:manage', 'requirements:reconcile']
});

async function setupHarness(gateway?: IGenerationGateway) {
  const db = new PGliteDatabaseClient();
  await new SchemaMigrationRunner({ db }).migrate();
  const reqRepo = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
  const policyRepo = new PostgresArchitecturePolicyRepository(db);
  const authz = new DefaultAuthorizationPolicy();

  await reqRepo.saveProduct(
    createProduct({
      id: 'prod-1',
      slug: 'prod-1',
      name: 'Product 1',
      createdBy: FOUNDER.id,
      createdAt: NOW
    })
  );
  await reqRepo.saveInitiative(
    createInitiative({
      id: 'init-1',
      productId: 'prod-1',
      slug: 'init-1',
      name: 'Initiative 1',
      createdBy: FOUNDER.id,
      createdAt: NOW
    })
  );

  const scope = {
    kind: 'initiative' as const,
    productId: 'prod-1' as never,
    initiativeId: 'init-1' as never
  };
  const captured = await reqRepo.captureSourceRevision({
    sourceId: createSourceId('src-1'),
    sourceType: 'knowledge-document',
    markdownText: '# Orders Epic\nCreate and list orders with UI theme.',
    capturedAt: NOW,
    actorId: FOUNDER.id,
    scope
  });
  const reqRev = createRequirementRevision({
    id: 'req-rev-1' as never,
    requirementId: 'req-1' as never,
    scope,
    revision: 1,
    statement: 'Users can create and view orders.',
    category: 'business-rule',
    origin: 'EXPLICIT',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    evidence: [{ sourceRevisionId: captured.revision.id, locator: 'line:1' as never }],
    actorId: FOUNDER.id
  });
  await reqRepo.saveRequirementRevision(reqRev);

  await reqRepo.appendReconciliationRecord({
    id: 'rec-req-1',
    entityType: 'requirement',
    entityId: reqRev.requirementId,
    requirementRevisionId: reqRev.id,
    action: 'ACCEPT',
    previousReviewState: undefined,
    newReviewState: 'ACCEPTED',
    rationale: 'Founder accepted initial requirement',
    recordedAt: NOW,
    actorId: FOUNDER.id,
    scope
  });
  const baseline = createRequirementsBaseline({
    id: createRequirementsBaselineId('baseline-1'),
    requirements: [reqRev],
    policyConstraints: [],
    createdBy: createReviewerId('founder-1'),
    createdAt: NOW,
    scope
  });
  await reqRepo.saveRequirementsBaseline(baseline, [reqRev.id]);

  const policy = createProductArchitecturePolicy({
    id: createArchitecturePolicyId('policy-1'),
    productId: 'prod-1',
    slug: 'clean-ddd',
    name: 'Clean DDD',
    createdAt: NOW,
    createdBy: FOUNDER.id
  });
  const template = getArchitecturePolicyProfileTemplate('preserve-existing');
  const policyRevDraft = createArchitecturePolicyRevision({
    id: createArchitecturePolicyRevisionId('policy-rev-1'),
    policyId: policy.id,
    productId: 'prod-1',
    revisionNumber: 1,
    profileKind: 'preserve-existing',
    specification: template.defaultSpecification,
    rationale: 'Initial policy',
    createdAt: NOW,
    createdBy: FOUNDER.id
  });
  const { policy: approvedPolicy, revision: policyRev } = approveArchitecturePolicyRevision(
    policy,
    policyRevDraft,
    {
      actor: FOUNDER,
      approvedAt: NOW,
      rationale: 'Approved'
    }
  );
  await policyRepo.createPolicyWithInitialRevision({
    policy: approvedPolicy,
    revision: policyRev
  });

  const repo = createRegisteredRepository({
    id: 'repo-1',
    productId: 'prod-1',
    repositorySlug: 'acme/orders-repo',
    provider: 'github',
    defaultBranch: 'main',
    status: 'ACTIVE',
    refreshStatus: 'VERIFIED',
    lastObservedCommitSha: SHA1_A,
    registeredBy: FOUNDER.id,
    registeredAt: NOW
  });
  await reqRepo.saveRegisteredRepository(repo);

  const collectedFiles = [
    {
      path: 'src/orders/OrdersService.ts',
      blobSha: SHA1_A,
      contentHash: SHA256_A,
      byteCount: 200,
      lineCount: 20,
      category: 'other' as const,
      untrusted: true as const
    },
    {
      path: 'AGENTS.md',
      blobSha: SHA1_A,
      contentHash: SHA256_B,
      byteCount: 150,
      lineCount: 10,
      category: 'agent_context' as const,
      untrusted: true as const
    },
    {
      path: 'src/styles/tokens.css',
      blobSha: SHA1_A,
      contentHash: SHA256_C,
      byteCount: 162,
      lineCount: 12,
      category: 'other' as const,
      untrusted: true as const
    }
  ];

  const snapshot = createRepositoryContextSnapshot({
    id: 'snap-1',
    productId: 'prod-1',
    repositoryId: repo.id,
    provider: 'github',
    repositorySlug: 'acme/orders-repo',
    branch: 'main',
    commitSha: SHA1_A,
    sequenceNumber: 1,
    capturedAt: NOW,
    capturedBy: FOUNDER.id,
    manifest: {
      commitSha: SHA1_A,
      selectionPolicyVersion: '1.0',
      treeEntryCount: collectedFiles.length,
      treeTruncated: false,
      omittedSecretPathCount: 0,
      collectedFiles,
      omissions: [],
      totalBytesRead: 512,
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
    }
  });
  await reqRepo.saveRepositoryContextSnapshot(snapshot);

  const target = createEpicCompilationTarget({
    mode: 'registered-execution',
    targetStatus: 'pinned-verified',
    repositoryId: repo.id,
    repositorySlug: repo.repositorySlug,
    repositorySnapshotId: snapshot.id,
    commitSha: SHA1_A,
    repositorySnapshotManifestDigest: SHA256_A
  });
  const baselineDigest = (baseline as { readonly baselineHash?: string }).baselineHash ?? SHA256_A;
  const manifest = createEpicCompilationInputManifest({
    productId: createProductId('prod-1'),
    initiativeId: createInitiativeId('init-1'),
    originKind: 'roadmap-epic',
    approvedBaselineId: baseline.id,
    approvedBaselineDigest: baselineDigest,
    pinnedSourceRevisions: [],
    pinnedDecisionRevisions: [],
    target,
    designBranch: { mode: 'no-design', required: false }
  });

  const job = createBackgroundJob({
    id: 'job-1' as never,
    kind: 'epic-compilation',
    scope,
    inputManifest: createJobInputManifest({
      operationType: 'epic-compilation',
      scope,
      inputDigest: manifest.inputDigest,
      parametersSummary: 'Test',
      epicCompilationConfig: {
        candidateId: 'cand-1',
        targetMode: 'registered-execution',
        designBranchMode: 'no-design'
      }
    }),
    totalStages: 7,
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  const candidate = createEpicCompilationCandidate({
    id: 'cand-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateVersion: 1,
    inputManifest: manifest,
    jobId: job.id,
    readiness: evaluateEpicCompilationReadiness({ inputManifest: manifest, evaluatedAt: NOW }),
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  await epicRepo.createCandidateAndJobAtomic({ candidate, job });

  const getAuthorityBundle = new GetAuthorityBundleUseCase(reqRepo);
  const compileFoundation = new CompileEpicArchitectureFoundationUseCase(
    reqRepo,
    epicRepo,
    policyRepo,
    authz,
    jobRepo
  );
  const approveFoundation = new ApproveEpicArchitectureFoundationUseCase(
    reqRepo,
    epicRepo,
    authz,
    policyRepo,
    jobRepo
  );
  const fnd = await compileFoundation.execute({
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: candidate.id,
    actor: FOUNDER
  });
  await approveFoundation.execute({
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: candidate.id,
    revisionId: fnd.foundationRevision.id,
    actor: FOUNDER,
    rationale: 'Approved foundation'
  });

  const recordEng = new RecordEngineeringDecisionUseCase(reqRepo);
  const transitionEng = new TransitionEngineeringDecisionUseCase(reqRepo);

  const compileDesign = new CompileEpicSharedSolutionDesignUseCase(
    reqRepo,
    epicRepo,
    getAuthorityBundle,
    authz,
    policyRepo,
    gateway ?? new DeterministicFallbackGateway()
  );
  const getDesign = new GetEpicSharedSolutionDesignUseCase(reqRepo, epicRepo, authz, policyRepo);
  const acceptDecision = new AcceptSharedSolutionDesignDecisionUseCase(
    reqRepo,
    epicRepo,
    recordEng,
    transitionEng,
    authz,
    policyRepo
  );
  const approveDesign = new ApproveEpicSharedSolutionDesignUseCase(
    reqRepo,
    epicRepo,
    authz,
    policyRepo,
    jobRepo
  );

  return {
    reqRepo,
    epicRepo,
    policyRepo,
    candidate,
    baseline,
    compileDesign,
    getDesign,
    acceptDecision,
    approveDesign
  };
}

describe('EpicSharedSolutionDesign use cases', () => {
  it('forces LLM-proposed engineering-default status to proposed and emits valid deduplicated ClarificationProposals for founder decisions across recompiles', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          provider: 'mock',
          model: 'mock-1',
          text: JSON.stringify({
            rationaleSummary: 'Brownfield design',
            sharedBoundaries: [
              {
                boundaryKey: 'orders-boundary',
                name: 'Orders Boundary',
                responsibility: 'Manage orders',
                observedRepoRefs: [
                  {
                    path: 'src/orders/OrdersService.ts',
                    contentHash: SHA256_A,
                    locator: 'class OrdersService',
                    fileCategory: 'source',
                    authorityClassification: 'observed-repository-convention'
                  }
                ]
              }
            ],
            designDecisions: [
              {
                decisionKey: 'cache-strategy',
                title: 'Use in-memory read cache',
                decisionClass: 'engineering-default',
                proposedChoice: 'TTL 60s',
                status: 'accepted-engineering-decision',
                rationale: 'Low-risk performance default',
                costOrReversibilityNote: 'Easily reversible'
              },
              {
                decisionKey: 'billing-provider',
                title: 'Select payment processor',
                decisionClass: 'business-material',
                proposedChoice: 'Use Stripe Connect',
                alternativesConsidered: [
                  { option: 'Adyen', pros: ['Global'], cons: ['Higher setup cost'] }
                ],
                rationale: 'Material commercial and product choice',
                costOrReversibilityNote: 'High switching cost',
                requiresFounderDecision: false
              }
            ]
          })
        };
      }
    };

    const h = await setupHarness(gateway);
    const first = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    // Must not allow LLM to fabricate 'accepted-engineering-decision'
    const engDefault = first.designRevision.designDecisions.find(
      (d) => d.decisionKey === 'cache-strategy'
    );
    expect(engDefault?.status).toBe('proposed');

    // Must route business-material to founder and emit a valid ClarificationProposal without throwing
    const founderDec = first.designRevision.designDecisions.find(
      (d) => d.decisionKey === 'billing-provider'
    );
    expect(founderDec?.requiresFounderDecision).toBe(true);
    expect(founderDec?.status).toBe('routed-to-founder');
    expect(first.newProposalsCount).toBe(1);
    expect(first.designRevision.status).toBe('PENDING_DECISIONS');

    // Untrusted AGENTS.md is framed as non-executable
    expect(
      first.designRevision.untrustedEvidenceCitations.some(
        (c) => c.path === 'AGENTS.md' && c.executableInstruction === false
      )
    ).toBe(true);

    // Recompile (forceRecompile: true) must not crash on duplicate proposal/finding IDs
    const second = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER,
      forceRecompile: true
    });
    expect(second.designRevision.revisionNumber).toBe(2);
    expect(second.newProposalsCount).toBe(0);
  });

  it('transitions engineering-default decisions with deterministic provenance, blocks founder-required decisions, and gates human approval', async () => {
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          provider: 'mock',
          model: 'mock-1',
          text: JSON.stringify({
            sharedBoundaries: [
              {
                boundaryKey: 'orders-boundary',
                name: 'Orders Boundary',
                responsibility: 'Manage orders',
                observedRepoRefs: [
                  {
                    path: 'src/orders/OrdersService.ts',
                    contentHash: SHA256_A,
                    locator: 'class OrdersService',
                    fileCategory: 'source',
                    authorityClassification: 'observed-repository-convention'
                  }
                ]
              }
            ],
            designDecisions: [
              {
                decisionKey: 'idempotency-ttl',
                title: 'Idempotency key TTL',
                decisionClass: 'engineering-default',
                proposedChoice: '24 hours',
                rationale: 'Matches retry window',
                costOrReversibilityNote: 'Config change only'
              },
              {
                decisionKey: 'irrev-storage',
                title: 'Irreversible storage engine',
                decisionClass: 'engineering-material-irreversible',
                proposedChoice: 'Dedicated ledger store',
                rationale: 'Cannot migrate easily later',
                costOrReversibilityNote: 'Irreversible'
              }
            ]
          })
        };
      }
    };

    const h = await setupHarness(gateway);
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    // Agent cannot transition engineering decision
    await expect(
      h.acceptDecision.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: compiled.designRevision.id,
        decisionKey: 'idempotency-ttl',
        targetState: 'ACCEPTED',
        rationale: 'Agent attempt',
        actor: AGENT
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Cannot transition engineering-material-irreversible via AcceptSharedSolutionDesignDecisionUseCase
    await expect(
      h.acceptDecision.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: compiled.designRevision.id,
        decisionKey: 'irrev-storage',
        targetState: 'ACCEPTED',
        rationale: 'Bypass founder',
        actor: FOUNDER
      })
    ).rejects.toThrow(EpicSharedSolutionDesignAuthorityViolationError);

    // Human accepts engineering-default decision -> creates immutable successor revision
    const transitioned = await h.acceptDecision.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: compiled.designRevision.id,
      decisionKey: 'idempotency-ttl',
      targetState: 'ACCEPTED',
      rationale: 'Verified 24h TTL is sufficient',
      actor: FOUNDER
    });
    expect(transitioned.designRevision.revisionNumber).toBe(2);
    expect(transitioned.designRevision.pinnedInputs.pinnedEngineeringDecisions.length).toBe(1);
    expect(transitioned.designRevision.pinnedInputs.pinnedEngineeringDecisions[0]?.state).toBe(
      'ACCEPTED'
    );

    // Approval still blocked because irrev-storage awaits founder resolution
    await expect(
      h.approveDesign.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: transitioned.designRevision.id,
        actor: FOUNDER,
        rationale: 'Try premature approval'
      })
    ).rejects.toThrow(EpicSharedSolutionDesignApprovalBlockedError);
  });

  it('approves ready shared solution design for human actors and rejects non-human approval', async () => {
    const h = await setupHarness();
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    await expect(
      h.approveDesign.execute({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: compiled.designRevision.id,
        actor: AGENT,
        rationale: 'Agent approval'
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    const approved = await h.approveDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: compiled.designRevision.id,
      actor: FOUNDER,
      rationale: 'Human founder approved shared design'
    });
    expect(approved.designRevision.status).toBe('APPROVED');
    expect(approved.designRevision.approvalRecord?.actorType).toBe('human');

    const fetched = await h.getDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });
    expect(fetched.latestRevision?.status).toBe('APPROVED');
  });

  it('omits repositorySnapshot for registered-unseeded greenfield targets so shared solution design stays declared-unseeded-empty', async () => {
    const h = await setupHarness();
    const unseededCandidate = createEpicCompilationCandidate({
      id: createEpicCompilationCandidateId('cand-unseeded'),
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: 'job-unseeded',
      inputManifest: createEpicCompilationInputManifest({
        productId: 'prod-1',
        initiativeId: 'init-1',
        originKind: 'direct-epic',
        target: createEpicCompilationTarget({
          mode: 'greenfield-planning-only',
          targetStatus: 'registered-unseeded',
          prospectiveRepositorySlug: 'orders-repo',
          repositoryId: createRegisteredRepositoryId('repo-1')
        }),
        approvedBaselineId: h.baseline.id,
        approvedBaselineDigest: h.candidate.inputManifest.approvedBaselineDigest,
        pinnedSourceRevisions: h.candidate.inputManifest.pinnedSourceRevisions,
        pinnedDecisionRevisions: h.candidate.inputManifest.pinnedDecisionRevisions,
        designBranch: h.candidate.inputManifest.designBranch,
        architecturePolicyRef: h.candidate.inputManifest.architecturePolicyRef
      }),
      readiness: h.candidate.readiness,
      createdBy: FOUNDER.id,
      createdAt: NOW
    });

    const live = await loadSharedSolutionDesignLiveInputs({
      candidate: unseededCandidate,
      requirementsRepo: h.reqRepo,
      epicCompilationRepo: h.epicRepo,
      architecturePolicyRepo: h.policyRepo,
      now: NOW
    });
    expect(live.repositorySnapshot).toBeUndefined();
  });

  it('normalizes string and alternate-key assumptions as advisory without fabricating deadlocking placeholders', async () => {
    const gateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          rationaleSummary: 'Design with informal assumptions',
          assumptions: [
            'Target operator machine runs Node 22 and PostgreSQL 16 locally.',
            {
              assumption: 'Tailscale Serve proxies HTTPS to localhost web port.',
              reason: 'Declared in deployment note'
            },
            {
              statement: '   '
            }
          ]
        }),
        model: 'test-model'
      })
    };

    const h = await setupHarness(gateway);
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    expect(compiled.designRevision.assumptions).toHaveLength(2);
    expect(compiled.designRevision.assumptions[0]).toMatchObject({
      assumptionKey: 'assumption-1',
      statement: 'Target operator machine runs Node 22 and PostgreSQL 16 locally.',
      materiality: 'advisory',
      status: 'unverified'
    });
    expect(compiled.designRevision.assumptions[1]).toMatchObject({
      assumptionKey: 'assumption-2',
      statement: 'Tailscale Serve proxies HTTPS to localhost web port.',
      materiality: 'advisory',
      status: 'unverified',
      rationale: 'Declared in deployment note'
    });
    expect(compiled.readiness.isReadyForApproval).toBe(true);
    expect(compiled.readiness.unverifiedAssumptionCount).toBe(0);
  });

  it('still blocks readiness when an assumption is explicitly marked material and unverified', async () => {
    const gateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          rationaleSummary: 'Design with genuine material assumption',
          assumptions: [
            {
              assumptionKey: 'auth-provider-sla',
              statement: 'External SSO provider supports OIDC PKCE without client secret.',
              materiality: 'material',
              status: 'unverified',
              rationale: 'Blocks auth architecture selection until confirmed'
            }
          ]
        }),
        model: 'test-model'
      })
    };

    const h = await setupHarness(gateway);
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    expect(compiled.designRevision.assumptions).toHaveLength(1);
    expect(compiled.designRevision.assumptions[0]?.materiality).toBe('material');
    expect(compiled.readiness.isReadyForApproval).toBe(false);
    expect(compiled.readiness.unverifiedAssumptionCount).toBe(1);
  });

  it('passes target-repo workspace layout gaps into Stage 4 prompt and grounds scaffolding in migrationConstraints (#246)', async () => {
    const prompts: string[] = [];
    const gateway: IGenerationGateway = {
      generate: async (req) => {
        prompts.push(req.prompt);
        return {
          text: JSON.stringify({
            rationaleSummary: 'Grounded shared design'
          }),
          model: 'test-model'
        };
      }
    };

    const h = await setupHarness(gateway);
    const reqWithStack = createRequirementRevision({
      id: 'req-rev-246' as never,
      requirementId: 'req-246' as never,
      scope: {
        kind: 'initiative',
        productId: 'prod-1' as never,
        initiativeId: 'init-1' as never
      },
      revision: 1,
      statement: 'Build cockpit web UI in apps/web with Next.js App Router and Tailwind CSS.',
      category: 'business-rule',
      origin: 'ASSUMED',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      actorId: FOUNDER.id
    });
    await h.reqRepo.saveRequirementRevision(reqWithStack);
    const updatedBaseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('baseline-246'),
      requirements: [reqWithStack],
      policyConstraints: [],
      createdBy: createReviewerId('founder-1'),
      createdAt: NOW,
      scope: {
        kind: 'initiative',
        productId: 'prod-1' as never,
        initiativeId: 'init-1' as never
      }
    });
    await h.reqRepo.saveRequirementsBaseline(updatedBaseline);

    const gapSnapshot = createRepositoryContextSnapshot({
      id: 'snap-246',
      productId: 'prod-1',
      repositoryId: createRegisteredRepositoryId('repo-1'),
      provider: 'github',
      repositorySlug: 'acme/orders-repo',
      branch: 'main',
      commitSha: SHA1_A,
      sequenceNumber: 2,
      capturedAt: NOW,
      capturedBy: FOUNDER.id,
      manifest: {
        commitSha: SHA1_A,
        selectionPolicyVersion: '1.0',
        treeEntryCount: 2,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [
          {
            path: 'packages/domain/src/placeholder.ts',
            blobSha: SHA1_A,
            contentHash: SHA256_A,
            byteCount: 20,
            lineCount: 1,
            category: 'source',
            untrusted: true
          },
          {
            path: 'package.json',
            blobSha: SHA1_A,
            contentHash: SHA256_A,
            byteCount: 50,
            lineCount: 3,
            category: 'package_manifest',
            untrusted: true
          }
        ],
        omissions: [],
        totalBytesRead: 70,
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
        modelMetadata: { analysisMode: 'structural_only' },
        workspaceProfile: {
          topLevelPackages: ['packages/domain'],
          topLevelApps: [],
          workspaceGlobs: ['packages/*'],
          rootScripts: { build: 'pnpm -r build', boundaries: 'depcruise packages' },
          boundaryCheckedRoots: ['packages'],
          ciWorkflows: [
            {
              path: '.github/workflows/ci.yml',
              provisionsPostgres: false,
              provisionsPlaywright: false
            }
          ],
          detectedPlaceholderDomainPaths: ['packages/domain/src/placeholder.ts']
        }
      },
      manifestDigest: SHA256_A,
      capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
      designEvidence: {
        status: 'missing',
        authorityDistinction: 'observed_repository_convention',
        tokensAndThemes: [],
        componentLibraries: [],
        uiRoutes: [],
        designDocs: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: ['no-ui-found']
      }
    });
    await h.reqRepo.saveRepositoryContextSnapshot(gapSnapshot);

    const cand246 = createEpicCompilationCandidate({
      id: h.candidate.id,
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: h.candidate.jobId,
      inputManifest: createEpicCompilationInputManifest({
        productId: createProductId('prod-1'),
        initiativeId: createInitiativeId('init-1'),
        originKind: 'roadmap-epic',
        approvedBaselineId: updatedBaseline.id,
        approvedBaselineDigest:
          (updatedBaseline as { readonly baselineHash?: string }).baselineHash ?? SHA256_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: createRegisteredRepositoryId('repo-1'),
          repositorySlug: 'acme/orders-repo',
          repositorySnapshotId: gapSnapshot.id,
          commitSha: SHA1_A,
          repositorySnapshotManifestDigest: SHA256_A
        }),
        designBranch: { mode: 'no-design', required: false },
        architecturePolicyRef: h.candidate.inputManifest.architecturePolicyRef
      }),
      readiness: h.candidate.readiness,
      createdBy: FOUNDER.id,
      createdAt: NOW
    });
    h.epicRepo.getCandidate = async () => cand246;

    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: cand246.id,
      actor: FOUNDER
    });

    expect(prompts.some((p) => p.includes('gap-missing-apps-web'))).toBe(true);
    expect(
      compiled.designRevision.migrationConstraints.some((m) => m.constraintKey.includes('gap-'))
    ).toBe(true);
  });

  it('triggers repair retry when architectureConflicts or uiDivergences omit materiality and never fabricates blocking material conflicts (#237)', async () => {
    let calls = 0;
    const gateway: IGenerationGateway = {
      generate: async (req) => {
        calls += 1;
        if (calls === 1) {
          return {
            text: JSON.stringify({
              rationaleSummary: 'Initial response with missing materiality',
              architectureConflicts: [{ description: 'Missing materiality conflict' }]
            }),
            model: 'test-model'
          };
        }
        expect(req.prompt).toContain('--- REPAIR REQUIRED ---');
        return {
          text: JSON.stringify({
            rationaleSummary: 'Repaired response without fabricated material conflicts',
            architectureConflicts: [
              {
                conflictKey: 'adv-1',
                conflictType: 'foundation-mismatch',
                description: 'Minor naming note',
                materiality: 'advisory',
                resolutionStatus: 'open'
              }
            ]
          }),
          model: 'test-model'
        };
      }
    };

    const h = await setupHarness(gateway);
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    expect(calls).toBe(2);
    expect(compiled.designRevision.architectureConflicts).toHaveLength(1);
    expect(compiled.designRevision.architectureConflicts[0]?.materiality).toBe('advisory');
    expect(compiled.readiness.isReadyForApproval).toBe(true);
  });
});
