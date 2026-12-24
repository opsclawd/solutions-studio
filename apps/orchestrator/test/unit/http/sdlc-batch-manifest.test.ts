import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  approveArchitecturePolicyRevision,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  computeStoryNormativeHash,
  createActorId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createAuthenticatedActor,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  createBackgroundJob,
  createBackgroundJobId,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicConditionalArtifactPlanId,
  createEpicConditionalArtifactPlanRevision,
  createEpicConditionalArtifactPlanRevisionId,
  createEpicIndependentReview,
  createEpicIndependentReviewId,
  createEpicSharedSolutionDesignId,
  createEpicSharedSolutionDesignRevision,
  createEpicSharedSolutionDesignRevisionId,
  createEpicStorySetId,
  createEpicStorySetRevision,
  createEpicStorySetRevisionId,
  createEvidenceLocator,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductArchitecturePolicy,
  createProductId,
  createRegisteredRepository,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceRevisionId,
  createStory,
  createStoryId,
  evaluateStoryReadiness,
  getArchitecturePolicyProfileTemplate,
  resolveEffectiveArchitecturePolicy,
  sha256Hex
} from '@solutions-studio/domain';
import { composeOrchestratorHttpServer } from '../../../src/http/composition.js';
import { TestAuthenticator } from '../../../src/infrastructure/identity/TestAuthenticator.js';
import { FilesystemArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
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
const PRODUCT_ID = createProductId('prod-http-sbm');
const INITIATIVE_ID = createInitiativeId('init-http-sbm');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-http-sbm');

describe('HTTP Boundary: SDLC Batch Manifest (#150)', () => {
  let tempDir: string;
  let app: FastifyInstance;
  let repo: FilesystemRequirementsRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  let gateway: FakeBacklogExportGateway;
  const scope = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'http-sdlc-batch-manifest-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    epicRepo = new FilesystemEpicCompilationRepository(tempDir, jobRepo);

    await repo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'SDLC Batch Manifest Product',
        slug: 'sdlc-batch-manifest-product',
        createdBy: 'lead-reviewer'
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'SDLC Batch Manifest Initiative',
        slug: 'sdlc-batch-manifest-initiative',
        createdBy: 'lead-reviewer'
      })
    );

    const job = createBackgroundJob({
      id: createBackgroundJobId('job-http-sbm'),
      kind: 'epic-compilation',
      scope: createInitiativeScope(PRODUCT_ID, INITIATIVE_ID),
      totalStages: 1,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: createInitiativeScope(PRODUCT_ID, INITIATIVE_ID),
        inputDigest: 'a'.repeat(64),
        parametersSummary: 'test'
      },
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    });

    const candidate = createEpicCompilationCandidate({
      id: CANDIDATE_ID,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: job.id,
      inputManifest: createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        originKind: 'roadmap-epic',
        approvedBaselineId: 'base-http-sbm' as never,
        approvedBaselineDigest: 'a'.repeat(64),
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          architectureOrigin: 'brownfield',
          repositoryId: createRegisteredRepositoryId('repo-http-sbm'),
          repositorySlug: 'opsclawd/solutions-studio',
          branch: 'main',
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          repositorySnapshotId: createRepositorySnapshotId('snap-http-sbm'),
          repositorySnapshotManifestDigest: 'b'.repeat(64)
        }),
        designBranch: { mode: 'no-design', required: false }
      }),
      readiness: {
        status: 'execution-ready',
        isExecutionReady: true,
        isPlanningOnly: false,
        isPlanningDownloadable: false,
        canApproveForExecution: true,
        blockers: [],
        evaluatedAt: NOW
      },
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    gateway = new FakeBacklogExportGateway('github-issues');
    const composed = await composeOrchestratorHttpServer({
      storeDir: tempDir,
      repository: repo,
      jobRepository: jobRepo,
      startBackgroundWorker: false,
      authenticator: new TestAuthenticator(),
      generationGateway: new FakeGenerationGateway(),
      gherkinValidatorGateway: new FakeGherkinValidatorGateway(),
      linterGateway: new FakeMermaidLinterGateway(),
      sqlValidatorGateway: new FakeSqlValidatorGateway(),
      prototypeValidatorGateway: new FakePrototypeValidatorGateway(),
      backlogGatewayFactory: {
        getGateway: () => gateway
      } as never
    });
    app = composed.app;
  });

  afterEach(async () => {
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated requests with 401 and cross-product scope with 400', async () => {
    const unauth = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/batch-manifest/preview`,
      payload: {}
    });
    expect(unauth.statusCode).toBe(401);

    const wrongScope = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/batch-manifest/preview`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': 'other-product'
      },
      payload: {}
    });
    expect(wrongScope.statusCode).toBe(400);
  });

  it('returns 200 with blockers on preview and 422 SDLC_BATCH_MANIFEST_BLOCKED on generate when unapproved/unexported', async () => {
    const previewRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/batch-manifest/preview`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      },
      payload: {}
    });
    expect(previewRes.statusCode).toBe(200);
    const previewBody = previewRes.json() as {
      isReadyForBatchExecution: boolean;
      blockers: { code: string }[];
    };
    expect(previewBody.isReadyForBatchExecution).toBe(false);
    expect(previewBody.blockers.length).toBeGreaterThan(0);

    const genRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/batch-manifest/generate`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      },
      payload: {}
    });
    expect(genRes.statusCode).toBe(422);
    expect((genRes.json() as { code: string }).code).toBe('SDLC_BATCH_MANIFEST_BLOCKED');

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/batch-manifests`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      }
    });
    expect(listRes.statusCode).toBe(200);
    expect((listRes.json() as { manifests: unknown[] }).manifests).toEqual([]);

    const notFoundRes = await app.inject({
      method: 'GET',
      url: `/api/products/${PRODUCT_ID}/initiatives/${INITIATIVE_ID}/epic-compilation/candidates/${CANDIDATE_ID}/batch-manifests/sbm-missing`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      }
    });
    expect(notFoundRes.statusCode).toBe(404);
    expect((notFoundRes.json() as { code: string }).code).toBe('SDLC_BATCH_MANIFEST_NOT_FOUND');
  });

  it('supports 200 preview, generate, list, get, and /download with digest headers when approved and exported', async () => {
    const readyInitId = createInitiativeId('init-http-sbm-ready');
    const readyScope = createInitiativeScope(PRODUCT_ID, readyInitId);
    await repo.saveInitiative(
      createInitiative({
        id: readyInitId,
        productId: PRODUCT_ID,
        name: 'SDLC Batch Manifest Ready Initiative',
        slug: 'sdlc-batch-manifest-ready-initiative',
        createdBy: 'lead-reviewer'
      })
    );
    const digestA = 'a'.repeat(64);
    const commitSha = '1234567890abcdef1234567890abcdef12345678';
    const baselineId = createRequirementsBaselineId('base-http-sbm-ready');
    const reqRevId = createRequirementRevisionId('req-http-sbm-r1');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: createRequirementId('req-http-sbm'),
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'HTTP batch manifest round-trip must succeed.',
      evidence: [
        { sourceRevisionId: createSourceRevisionId('sr-1'), locator: createEvidenceLocator('L1') }
      ],
      scope: readyScope,
      actorId: createActorId('lead-reviewer')
    });
    await repo.saveRequirementRevision(reqRev);
    const template = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const archPolicyRepo = new FilesystemArchitecturePolicyRepository(tempDir);
    const archPolicyId = createArchitecturePolicyId('pol-http-sbm');
    const archPolicyRevId = createArchitecturePolicyRevisionId('pol-rev-http-sbm');
    const pol = createProductArchitecturePolicy({
      id: archPolicyId,
      productId: PRODUCT_ID,
      slug: 'pol-http-sbm',
      name: 'Policy HTTP SBM',
      createdBy: createActorId('lead-reviewer'),
      createdAt: NOW
    });
    const draftPolicyRev = createArchitecturePolicyRevision({
      id: archPolicyRevId,
      policyId: archPolicyId,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: template.profileKind,
      specification: {
        ...template.defaultSpecification,
        applicability: {
          ...template.defaultSpecification.applicability,
          targetModes: ['greenfield', 'brownfield']
        }
      },
      rationale: 'Clean architecture policy',
      createdBy: createActorId('lead-reviewer'),
      createdAt: NOW
    });
    const adminActor = createAuthenticatedActor({
      id: 'lead-admin',
      name: 'Admin',
      actorType: 'human',
      capabilities: ['product:manage', 'backlog:export']
    });
    const { policy: approvedPol, revision: policyRev } = approveArchitecturePolicyRevision(
      pol,
      draftPolicyRev,
      {
        actor: adminActor,
        rationale: 'Approved',
        approvedAt: NOW
      }
    );
    const effectivePolicyRes = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: {
        mode: 'brownfield',
        repositoryId: createRegisteredRepositoryId('repo-http-sbm')
      } as never,
      initiativeId: readyInitId,
      policy: approvedPol,
      revisions: [policyRev],
      exceptions: [],
      now: NOW
    });
    if (!effectivePolicyRes.effectivePolicyDigest) {
      throw new Error(
        `Expected effectivePolicyDigest: ${JSON.stringify(effectivePolicyRes.blockers)}`
      );
    }
    const effectivePolicyDigest = effectivePolicyRes.effectivePolicyDigest;
    await archPolicyRepo.createPolicyWithInitialRevision({
      policy: approvedPol,
      revision: policyRev,
      idempotency: {
        operation: 'create-policy',
        idempotencyKey: 'k-pol-http-sbm',
        requestDigest: digestA
      }
    });

    const candidateReadyId = createEpicCompilationCandidateId('cand-http-sbm-ready');
    const baseline = createRequirementsBaseline({
      id: baselineId,
      requirements: [reqRev],
      createdAt: NOW,
      createdBy: createReviewerId('lead-reviewer'),
      scope: readyScope
    });
    await repo.saveRequirementsBaseline(baseline);
    const baselineDigest = sha256Hex(
      JSON.stringify({
        id: baseline.id,
        requirementRevisions: [...baseline.requirementRevisions].sort(),
        policyConstraintRevisions: [...baseline.policyConstraintRevisions].sort()
      })
    );

    const baseReadyCandidate = createEpicCompilationCandidate({
      id: candidateReadyId,
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateVersion: 1,
      jobId: 'job-http-sbm-ready',
      inputManifest: createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: readyInitId,
        originKind: 'roadmap-epic',
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          architectureOrigin: 'brownfield',
          repositoryId: createRegisteredRepositoryId('repo-http-sbm'),
          repositorySlug: 'opsclawd/solutions-studio',
          branch: 'main',
          commitSha,
          repositorySnapshotId: createRepositorySnapshotId('snap-http-sbm'),
          repositorySnapshotManifestDigest: 'b'.repeat(64)
        }),
        architecturePolicyRef: {
          policyRevisionId: archPolicyRevId,
          policyDigest: policyRev.policyDigest,
          effectivePolicyDigest,
          approvedExceptionRefs: []
        },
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
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    });
    const readyCandidate = {
      ...baseReadyCandidate,
      stages: baseReadyCandidate.stages.map((s) => ({
        ...s,
        status: 'completed' as const,
        completedAt: NOW
      }))
    };
    const readyJob = createBackgroundJob({
      id: createBackgroundJobId('job-http-sbm-ready'),
      kind: 'epic-compilation',
      scope: readyScope,
      totalStages: 7,
      inputManifest: {
        operationType: 'epic-compilation',
        scope,
        inputDigest: digestA,
        parametersSummary: 'http ready test'
      },
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate: readyCandidate, job: readyJob });

    const regRepoId = createRegisteredRepositoryId('repo-http-sbm');
    const snapId = createRepositorySnapshotId('snap-http-sbm');
    await repo.saveRegisteredRepository(
      createRegisteredRepository({
        id: regRepoId,
        productId: PRODUCT_ID,
        provider: 'github',
        repositorySlug: 'opsclawd/solutions-studio',
        defaultBranch: 'main',
        status: 'ACTIVE',
        refreshStatus: 'VERIFIED',
        lastObservedCommitSha: commitSha,
        lastVerifiedCommitSha: commitSha,
        registeredAt: NOW,
        registeredBy: createActorId('lead-reviewer')
      })
    );
    await repo.saveRepositoryContextSnapshot(
      createRepositoryContextSnapshot({
        id: snapId,
        productId: PRODUCT_ID,
        repositoryId: regRepoId,
        provider: 'github',
        repositorySlug: 'opsclawd/solutions-studio',
        commitSha,
        branch: 'main',
        sequenceNumber: 1,
        manifestDigest: 'b'.repeat(64),
        capturedAt: NOW,
        capturedBy: createActorId('lead-reviewer'),
        manifest: {
          commitSha,
          selectionPolicyVersion: '1.0',
          treeEntryCount: 0,
          treeTruncated: false,
          omittedSecretPathCount: 0,
          collectedFiles: [],
          omissions: [],
          totalBytesRead: 0,
          completeness: 'complete',
          mutableMetadata: {
            capturedAt: NOW,
            issues: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: digestA,
              capturedAt: NOW,
              items: []
            },
            pullRequests: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: digestA,
              capturedAt: NOW,
              items: []
            }
          },
          modelMetadata: { analysisMode: 'structural_only' }
        } as never,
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
          missingSignals: ['no-ui']
        } as never
      })
    );

    const bsDraft = createEpicBehavioralSpecRevision({
      id: createEpicBehavioralSpecRevisionId('bs-rev-http-sbm'),
      specId: createEpicBehavioralSpecId('bs-http-sbm'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: candidateReadyId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-specification',
      planningMode: 'brownfield-delta',
      title: 'Behavioral Spec',
      epicObjective: 'Deliver HTTP batch manifest.',
      targetContext: {
        mode: 'brownfield-delta',
        repositoryId: regRepoId,
        repositorySlug: 'opsclawd/solutions-studio',
        repositorySnapshotId: snapId,
        commitSha,
        repositorySnapshotManifestDigest: 'b'.repeat(64),
        hasObservedImplementation: true,
        observedCapabilityRefs: []
      },
      uiContext: {
        uiApplicability: 'not-applicable',
        notApplicableRationale: 'No design',
        designReferences: [],
        knownInteractions: [],
        unresolvedBehavioralGaps: []
      },
      assumptions: [],
      linkedFindingIds: [],
      linkedProposalIds: [],
      baselineResolution: {
        mode: 'reused-existing',
        pinnedBaselineId: baselineId,
        pinnedBaselineDigest: baselineDigest,
        rationale: 'Reusing baseline'
      },
      pinnedInputs: {
        baselineId,
        baselineDigest,
        pinnedRequirementRevisionIds: [reqRevId],
        pinnedPolicyConstraintRevisionIds: [],
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        repositorySnapshotId: snapId,
        commitSha,
        repositorySnapshotManifestDigest: 'b'.repeat(64),
        designRevisionIds: [],
        confirmedDesignObservations: []
      },
      sections: BEHAVIORAL_SPEC_SECTION_KEYS.map((key) => ({
        sectionKey: key,
        title: BEHAVIORAL_SPEC_SECTION_TITLES[key],
        applicability: 'applicable' as const,
        summary: `Summary for ${key}`,
        clauses: [
          {
            clauseId: `c-${key}`,
            sectionKey: key,
            statement: `Normative ${key} statement.`,
            behaviorChangeKind: 'new-planned' as const,
            authorityStatus: 'canonical-approved' as const,
            requirementRevisionIds: [reqRevId],
            policyConstraintRevisionIds: [],
            sourceRefs: [],
            observedRepoRefs: [],
            designRefs: [],
            actors: ['founder'],
            failureAndRecoveryPaths: ['Fail closed']
          }
        ]
      })),
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    } as never);
    await epicRepo.createBehavioralSpecRevision(
      createEpicBehavioralSpecRevision({
        ...bsDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-specification',
        approvalRecord: {
          approvedBy: createActorId('lead-reviewer'),
          approvedByName: 'Admin',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          exactSpecRevisionId: bsDraft.id,
          exactSpecContentDigest: bsDraft.specContentDigest,
          exactBaselineId: baselineId,
          exactBaselineDigest: baselineDigest
        }
      } as never)
    );

    const afDraft = createEpicArchitectureFoundationRevision({
      id: createEpicArchitectureFoundationRevisionId('af-rev-http-sbm'),
      foundationId: createEpicArchitectureFoundationId('af-http-sbm'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: candidateReadyId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-foundation',
      planningMode: 'greenfield-foundation',
      modelingProfile: 'pragmatic-ddd-clean-architecture',
      pinnedInputs: {
        policyId: archPolicyId,
        policyRevisionId: archPolicyRevId,
        policyRevisionNumber: 1,
        policyDigest: policyRev.policyDigest,
        effectivePolicyDigest,
        policyProfileKind: template.profileKind,
        appliedExceptionRefs: [],
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        targetContext: {
          targetMode: 'registered-execution',
          targetStatus: 'pinned-verified',
          architectureOrigin: 'brownfield',
          repositoryId: regRepoId,
          repositorySlug: 'opsclawd/solutions-studio',
          commitSha,
          repositorySnapshotId: snapId,
          repoEvidenceState: 'observed-clean'
        }
      },
      rationaleSummary: 'Clean architecture',
      modelingSizingRationale: 'Pragmatic DDD',
      technologyChoices: [],
      ubiquitousLanguage: [],
      boundedContexts: [],
      interactionContracts: [],
      domainModel: {
        modelingStyle: 'pragmatic-ddd',
        entities: [],
        valueObjects: [],
        aggregates: [],
        invariants: [],
        ownershipAndTransactionBoundaries: []
      },
      layerArchitecture: {
        layers: [
          {
            layer: 'domain',
            responsibilities: ['Pure logic'],
            allowedDependencies: [],
            forbiddenDependencies: ['infrastructure']
          }
        ],
        applicationPorts: [],
        compositionRoots: [],
        packageModuleDirection: {
          allowedDirections: ['application -> domain'],
          forbiddenDirections: ['domain -> infrastructure']
        },
        dependencyRestrictions: []
      },
      testStrategy: {
        unit: ['Domain'],
        contract: [],
        integration: ['UseCase'],
        boundaryCheck: [],
        adversarialAndRegression: []
      },
      adrDrafts: [],
      bootstrapSpecification: {
        applicable: false,
        planningOnlyDisclaimer: 'Not applicable',
        checklistItems: []
      },
      foundationWorkPlan: {
        operatorPreAdmissionGate: {
          checklistStepIds: [],
          executableInSdlcGraph: false,
          note: 'Not applicable'
        },
        executableFoundationStories: []
      },
      deferredToSdlc: [],
      untrustedEvidenceCitations: [],
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    } as never);
    await epicRepo.createArchitectureFoundationRevision(
      createEpicArchitectureFoundationRevision({
        ...afDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-foundation',
        approvalRecord: {
          approvedBy: createActorId('lead-reviewer'),
          approvedByName: 'Admin',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          exactFoundationRevisionId: afDraft.id,
          exactFoundationContentDigest: afDraft.foundationContentDigest,
          exactEffectivePolicyDigest: effectivePolicyDigest,
          exactPolicyRevisionId: archPolicyRevId,
          exactBaselineId: baselineId,
          exactBaselineDigest: baselineDigest
        }
      } as never)
    );

    const sdDraft = createEpicSharedSolutionDesignRevision({
      id: createEpicSharedSolutionDesignRevisionId('sd-rev-http-sbm'),
      designId: createEpicSharedSolutionDesignId('sd-http-sbm'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: candidateReadyId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-shared-design',
      rationaleSummary: 'Clean shared design',
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        policyId: archPolicyId,
        policyRevisionId: archPolicyRevId,
        policyRevisionNumber: 1,
        policyDigest: policyRev.policyDigest,
        effectivePolicyDigest,
        policyProfileKind: template.profileKind,
        appliedExceptionRefs: [],
        architectureFoundationRevisionId: afDraft.id,
        architectureFoundationContentDigest: afDraft.foundationContentDigest,
        architectureFoundationPlanningMode: afDraft.planningMode,
        architectureFoundationModelingProfile: afDraft.modelingProfile,
        pinnedEngineeringDecisions: [],
        pinnedPolicyConstraints: [],
        pinnedSourceRevisions: [],
        targetContext: {
          kind: 'repository-snapshot',
          repositoryId: regRepoId,
          snapshotId: snapId,
          commitSha,
          manifestDigest: 'b'.repeat(64)
        },
        pinnedDesignArtifacts: {}
      },
      sharedBoundaries: [
        {
          boundaryKey: 'core',
          name: 'Core',
          responsibility: 'Domain',
          dependencyDirectionRules: ['Core is independent'],
          allowedCrossContextContracts: [],
          portsAndCompositionRoots: [],
          applicableInvariants: [],
          policyRuleKeys: [],
          observedRepoRefs: [],
          rationale: 'Clean Architecture'
        }
      ],
      integrationContracts: [],
      migrationConstraints: [],
      securityConstraints: [],
      uiDesignConstraints: {
        applicable: false,
        notApplicableRationale: 'Fixture',
        implementationOwner: 'target-repository',
        observedTokensAndThemes: [],
        observedComponentLibraries: [],
        observedRoutes: [],
        observedAccessibilityAndTestSignals: [],
        surfacedDesignContradictions: [],
        externalReferenceArtifacts: [],
        divergences: []
      },
      designDecisions: [],
      assumptions: [],
      architectureConflicts: [],
      untrustedEvidenceCitations: [],
      deferredToSdlc: [],
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    } as never);
    await epicRepo.createSharedSolutionDesignRevision(
      createEpicSharedSolutionDesignRevision({
        ...sdDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-shared-design',
        approvalRecord: {
          approvedBy: createActorId('lead-reviewer'),
          approvedByName: 'Admin',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          pinnedContentDigest: sdDraft.contentDigest
        }
      } as never)
    );

    const capDraft = createEpicConditionalArtifactPlanRevision({
      id: createEpicConditionalArtifactPlanRevisionId('cap-rev-http-sbm'),
      planId: createEpicConditionalArtifactPlanId('cap-http-sbm'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: candidateReadyId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        behavioralSpecRevisionId: bsDraft.id,
        behavioralSpecDigest: bsDraft.specContentDigest,
        sharedSolutionDesignRevisionId: sdDraft.id,
        sharedSolutionDesignDigest: sdDraft.contentDigest,
        pinnedDecisionRefs: [],
        designBranchMode: 'no-design',
        designRequired: false,
        repositorySnapshotId: snapId,
        repositoryCommitSha: commitSha
      },
      entries: (
        ['process-diagram', 'state-diagram', 'prototype', 'sql-schema', 'openapi'] as const
      ).map((kind) => ({
        artifactKind: kind,
        applicability: 'skipped' as const,
        proposalSource: 'deterministic-rule' as const,
        rationale: `Skipped ${kind}`,
        evidenceSignals: [] as readonly string[]
      })),
      crossArtifactValidation: {
        schemaApiCrossValidation: { status: 'not-applicable', findingSummaries: [] },
        sharedDesignContractAlignment: {
          status: 'not-applicable',
          checkedContractIds: [],
          conflictSummaries: []
        },
        externalDesignReferenceValidation: {
          status: 'not-applicable',
          missingScreenRefs: [],
          invalidAssetRefs: [],
          unresolvedConflictSummaries: []
        },
        prototypeSecurityCheck: { status: 'not-applicable', violationSummaries: [] },
        gherkinScenarioValidation: { status: 'not-applicable', errorSummaries: [] }
      },
      createdAt: NOW,
      createdBy: createActorId('lead-reviewer')
    } as never);
    await epicRepo.createConditionalArtifactPlanRevision(
      createEpicConditionalArtifactPlanRevision({
        ...capDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-artifact-plan',
        approvalRecord: {
          approvedBy: createActorId('lead-reviewer'),
          approvedByName: 'Admin',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          pinnedPlanContentDigest: capDraft.planContentDigest
        }
      } as never)
    );

    const storyId = createStoryId('STORY-HTTP-1');
    const story = createStory({
      id: storyId,
      baselineId,
      title: 'HTTP Foundation Story',
      narrative: { role: 'engineer', feature: 'http', benefit: 'delivery' },
      requirementRevisionIds: [reqRevId],
      scenarios: [
        {
          id: 'SC-1',
          title: 'S1',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'ready' },
            { keyword: 'When', text: 'called' },
            { keyword: 'Then', text: 'ok' }
          ]
        }
      ],
      acceptanceCriteria: ['AC1'],
      gherkinText: 'Feature: S1\nScenario: S1\nGiven ready\nWhen called\nThen ok',
      scope: readyScope,
      richSpecification: {
        objective: 'Deliver HTTP manifest test story.',
        inScope: ['HTTP'],
        outOfScope: ['SDLC runtime'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Enforce strict product scope isolation across all HTTP endpoints.',
            sourceRefIds: [reqRevId],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [
          {
            nfrId: 'NFR-1',
            category: 'reliability',
            normativeText:
              'The system MUST produce deterministic batch manifest digests across identical inputs.',
            measurableTarget:
              '100% deterministic SHA-256 digest match across repeated HTTP requests',
            sourceRefIds: [reqRevId]
          }
        ],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement:
              'Given an approved and exported epic candidate, POST /batch-manifest/generate returns HTTP 200 with a versioned manifest and GET /download returns JSON with digest headers.',
            verificationMethod: 'Automated HTTP route test',
            requirementRevisionIds: [reqRevId]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'authorization',
            trigger: 'Cross-product actor',
            expectedOutcome: 'Fails closed',
            requirementRevisionIds: [reqRevId]
          }
        ],
        prerequisiteLinks: [],
        architectureAc: {
          policyRevisionId: archPolicyRevId,
          policyDigest: policyRev.policyDigest,
          layerScope: ['domain'],
          requiredInvariantIds: [],
          allowedInteractionContractKeys: [],
          adrKeys: [],
          appliedExceptionRefs: [],
          normativeRules: [
            {
              ruleKey: 'DOMAIN_PURE',
              normativeText: 'Domain has no infrastructure imports',
              verificationMechanism: 'pnpm boundaries'
            }
          ],
          verificationCommandsOrTests: [
            {
              kind: 'command' as const,
              target: 'pnpm boundaries',
              description: 'Verify architecture boundaries'
            }
          ],
          seededGateEvidenceNote: 'Seeded gate verified',
          storyAdditionalWork: ['Deliver HTTP foundation'],
          architectureFoundationRevisionId: afDraft.id,
          architectureFoundationContentDigest: afDraft.foundationContentDigest
        }
      },
      createdAt: NOW
    });
    const story2Id = createStoryId('STORY-HTTP-2');
    const story2 = createStory({
      id: story2Id,
      baselineId,
      title: 'HTTP Final Integration Story',
      narrative: { role: 'engineer', feature: 'http-integration', benefit: 'delivery' },
      requirementRevisionIds: [reqRevId],
      dependencies: [storyId],
      scenarios: [
        {
          id: 'SC-2',
          title: 'S2',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'foundation ready' },
            { keyword: 'When', text: 'integrate' },
            { keyword: 'Then', text: 'ok' }
          ]
        }
      ],
      acceptanceCriteria: ['AC2'],
      gherkinText: 'Feature: S2\nScenario: S2\nGiven foundation ready\nWhen integrate\nThen ok',
      scope: readyScope,
      richSpecification: {
        objective: 'Integrate HTTP manifest story.',
        inScope: ['HTTP'],
        outOfScope: ['SDLC runtime'],
        businessRules: [
          {
            ruleId: 'BR-2',
            normativeText: 'Enforce topological order.',
            sourceRefIds: [reqRevId],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [
          {
            nfrId: 'NFR-2',
            category: 'reliability',
            normativeText:
              'The system MUST preserve topological dependency order in the final integration story.',
            measurableTarget: '100% topological order preservation',
            sourceRefIds: [reqRevId]
          }
        ],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-2',
            statement:
              'Given foundation story is exported, integrating the final story links to the foundation GitHub issue.',
            verificationMethod: 'Automated HTTP route test',
            requirementRevisionIds: [reqRevId]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-2',
            category: 'authorization',
            trigger: 'Missing prerequisite mapping',
            expectedOutcome: 'Fails closed',
            requirementRevisionIds: [reqRevId]
          }
        ],
        prerequisiteLinks: [
          {
            storyId,
            dependencyKind: 'domain-foundation',
            rationale: 'Depends on foundation story'
          }
        ],
        architectureAc: {
          policyRevisionId: archPolicyRevId,
          policyDigest: policyRev.policyDigest,
          layerScope: ['domain'],
          requiredInvariantIds: [],
          allowedInteractionContractKeys: [],
          adrKeys: [],
          appliedExceptionRefs: [],
          normativeRules: [
            {
              ruleKey: 'DOMAIN_PURE',
              normativeText: 'Domain has no infrastructure imports',
              verificationMechanism: 'pnpm boundaries'
            }
          ],
          verificationCommandsOrTests: [
            {
              kind: 'command' as const,
              target: 'pnpm boundaries',
              description: 'Verify architecture boundaries'
            }
          ],
          seededGateEvidenceNote: 'Seeded gate verified',
          storyAdditionalWork: ['Deliver HTTP integration'],
          architectureFoundationRevisionId: afDraft.id,
          architectureFoundationContentDigest: afDraft.foundationContentDigest
        }
      },
      createdAt: NOW
    });
    const normativeHash = computeStoryNormativeHash(story);
    const storyWithHash = {
      ...story,
      version: 1,
      contentHash: normativeHash,
      normativeContentHash: normativeHash,
      projectionId: 'proj-http-sbm',
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'story' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: sha256Hex(story.gherkinText),
          verifiedAt: NOW
        }
      }
    };
    const normativeHash2 = computeStoryNormativeHash(story2);
    const story2WithHash = {
      ...story2,
      version: 1,
      contentHash: normativeHash2,
      normativeContentHash: normativeHash2,
      projectionId: 'proj-http-sbm-2',
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'story' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: sha256Hex(story2.gherkinText),
          verifiedAt: NOW
        }
      }
    };
    const sr1 = evaluateStoryReadiness({
      story: storyWithHash,
      baseline,
      requirementRevisions: [reqRev],
      baselineStoryIds: [storyWithHash.id, story2WithHash.id],
      baselineStories: [storyWithHash, story2WithHash],
      architecturePolicy: policyRev,
      architectureFoundation: afDraft
    });
    expect(sr1.failures).toEqual([]);
    await repo.saveStory(storyWithHash);
    await repo.saveStory(story2WithHash);
    await repo.saveProjectionRecord({
      id: 'proj-http-sbm',
      baselineId,
      artifactType: 'stories',
      content: storyWithHash.gherkinText,
      scope: readyScope,
      createdAt: NOW,
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'stories',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'stories' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: sha256Hex(storyWithHash.gherkinText),
          verifiedAt: NOW
        }
      }
    } as never);
    await repo.saveProjectionRecord({
      id: 'proj-http-sbm-2',
      baselineId,
      artifactType: 'stories',
      content: story2WithHash.gherkinText,
      scope: readyScope,
      createdAt: NOW,
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'stories',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'stories' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: sha256Hex(story2WithHash.gherkinText),
          verifiedAt: NOW
        }
      }
    } as never);

    const storySetDraft = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId('essr-http-sbm'),
      storySetId: createEpicStorySetId('ess-http-sbm'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: candidateReadyId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-story-set',
      promotionStatus: 'staged',
      promotedStoryIds: [],
      promotedStorySnapshots: [],
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        inScopeRequirementRevisionIds: [reqRevId],
        behavioralSpecRevisionId: bsDraft.id,
        behavioralSpecDigest: bsDraft.specContentDigest,
        architecturePolicyRevisionId: archPolicyRevId,
        architecturePolicyDigest: policyRev.policyDigest,
        effectivePolicyDigest,
        architectureFoundationRevisionId: afDraft.id,
        architectureFoundationDigest: afDraft.foundationContentDigest,
        sharedSolutionDesignRevisionId: sdDraft.id,
        sharedSolutionDesignDigest: sdDraft.contentDigest,
        conditionalArtifactPlanRevisionId: capDraft.id,
        conditionalArtifactPlanDigest: capDraft.planContentDigest,
        pinnedDecisionRefs: [],
        approvedExceptionRefs: [],
        repositoryCommitSha: commitSha,
        designBranchMode: 'no-design',
        designRequired: false
      },
      decompositionPlan: {
        strategy: 'brownfield-capability-slices',
        slicingRationale: 'Two slices',
        slices: [
          {
            sliceKey: 'slice-1',
            storyId,
            title: story.title,
            sliceKind: 'domain-capability',
            objective: 'Deliver HTTP manifest test story.',
            inScope: ['HTTP'],
            outOfScope: ['SDLC runtime'],
            requirementRevisionIds: [reqRevId],
            prerequisiteSliceKeys: [],
            prerequisiteStoryIds: [],
            independentVerificationSummary: 'HTTP test'
          },
          {
            sliceKey: 'slice-2',
            storyId: story2Id,
            title: story2.title,
            sliceKind: 'domain-capability',
            objective: 'Integrate HTTP manifest story.',
            inScope: ['HTTP'],
            outOfScope: ['SDLC runtime'],
            requirementRevisionIds: [reqRevId],
            prerequisiteSliceKeys: ['slice-1'],
            prerequisiteStoryIds: [storyId],
            independentVerificationSummary: 'HTTP test'
          }
        ],
        uncoveredRequirements: [],
        excludedOperatorSeedTaskIds: [],
        executionOrder: [storyId, story2Id],
        splitDecisions: []
      },
      stagedStories: [
        {
          sliceKey: 'slice-1',
          storyId,
          projectionId: 'proj-http-sbm',
          sliceInputDigest: digestA,
          status: 'generated',
          story: storyWithHash,
          contentHash: normativeHash,
          normativeContentHash: normativeHash,
          attemptCount: 1,
          repairsNeeded: 0,
          declaredBaselineId: baselineId,
          declaredRequirementRevisionIds: [reqRevId],
          declaredPolicyConstraintRevisionIds: [],
          declaredEngineeringDecisionIds: [],
          validationErrors: [],
          verifiedAt: NOW
        },
        {
          sliceKey: 'slice-2',
          storyId: story2Id,
          projectionId: 'proj-http-sbm-2',
          sliceInputDigest: digestA,
          status: 'generated',
          story: story2WithHash,
          contentHash: normativeHash2,
          normativeContentHash: normativeHash2,
          attemptCount: 1,
          repairsNeeded: 0,
          declaredBaselineId: baselineId,
          declaredRequirementRevisionIds: [reqRevId],
          declaredPolicyConstraintRevisionIds: [],
          declaredEngineeringDecisionIds: [],
          validationErrors: [],
          verifiedAt: NOW
        }
      ],
      coverageReport: {
        inScopeRequirementRevisionIds: [reqRevId],
        assignedRequirementRevisionIds: [reqRevId],
        uncoveredRequirementRevisionIds: [],
        silentScopeExpansionIds: [],
        overlappingRequirementIds: [],
        coveredUiScreens: [],
        uncoveredUiScreens: [],
        uncoveredUiStates: [],
        coveragePercentage: 100,
        isComplete: true
      },
      validationReport: { isValid: true, issues: [], validatedAt: NOW },
      createdAt: NOW,
      updatedAt: NOW
    });
    const storySet = createEpicStorySetRevision({
      ...storySetDraft,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-story-set',
      promotionStatus: 'promoted',
      promotedStoryIds: [storyId, story2Id],
      approvalRecord: {
        approvedBy: createActorId('lead-reviewer'),
        approvedByName: 'Admin',
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved story set',
        pinnedStorySetContentDigest: storySetDraft.storySetContentDigest
      }
    } as never);
    await epicRepo.createStorySetRevision(storySet);
    await epicRepo.createIndependentReview(
      createEpicIndependentReview({
        id: createEpicIndependentReviewId('eir-http-sbm'),
        productId: PRODUCT_ID,
        initiativeId: readyInitId,
        candidateId: candidateReadyId,
        scope: readyScope,
        reviewNumber: 1,
        status: 'APPROVED',
        storySetId: storySet.storySetId,
        storySetRevisionId: storySet.id,
        storySetContentDigest: storySet.storySetContentDigest,
        remediatedStorySetRevisionIds: [],
        pinnedInputs: {
          approvedBaselineId: baselineId,
          approvedBaselineDigest: baselineDigest,
          inScopeRequirementRevisionIds: [reqRevId],
          behavioralSpecRevisionId: bsDraft.id,
          behavioralSpecDigest: bsDraft.specContentDigest,
          architecturePolicyRevisionId: archPolicyRevId,
          architecturePolicyDigest: policyRev.policyDigest,
          effectivePolicyDigest,
          architectureFoundationRevisionId: afDraft.id,
          architectureFoundationDigest: afDraft.foundationContentDigest,
          sharedSolutionDesignRevisionId: sdDraft.id,
          sharedSolutionDesignDigest: sdDraft.contentDigest,
          conditionalArtifactPlanRevisionId: capDraft.id,
          conditionalArtifactPlanDigest: capDraft.planContentDigest,
          repositorySnapshotId: snapId,
          repositoryCommitSha: commitSha,
          designBranchMode: 'no-design',
          designRequired: false
        },
        pinnedVisualInspectionRecordIds: [],
        pinnedConfirmedObservationIds: [],
        initialAttempt: {
          attemptId: 'era-http-sbm',
          freshInvocationMarker: 'fresh-http-sbm',
          executedAt: NOW
        },
        initialFindings: [],
        escalations: [],
        maxRemediationAttempts: 2,
        reviewerId: createActorId('lead-reviewer'),
        createdBy: createActorId('lead-reviewer'),
        createdAt: NOW
      } as never)
    );

    const compileRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/acceptance-contract/compile`,
      headers: {
        authorization: 'Bearer test:admin',
        'x-product-id': PRODUCT_ID
      },
      payload: {}
    });
    expect(compileRes.statusCode).toBe(200);
    const compiled = compileRes.json() as {
      candidate: { version: number };
      candidateDigest: string;
      acceptanceContract: { id: string; acceptanceContractDigest: string };
    };

    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/approve`,
      headers: {
        authorization: 'Bearer test:admin',
        'x-product-id': PRODUCT_ID
      },
      payload: {
        expectedCandidateVersion: compiled.candidate.version,
        expectedCandidateDigest: compiled.candidateDigest,
        expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
        expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
        rationale: 'Approve for HTTP #150 test'
      }
    });
    if (approveRes.statusCode !== 200) {
      throw new Error(`approve failed (${approveRes.statusCode}): ${approveRes.body}`);
    }
    expect(approveRes.statusCode).toBe(200);

    const w1 = await gateway.createWorkItem({
      targetContainer: 'opsclawd/solutions-studio',
      payload: {
        story: storyWithHash,
        baseline,
        requirements: [reqRev],
        policyConstraints: [],
        engineeringDecisions: [],
        contentHash: normativeHash,
        targetContainer: 'opsclawd/solutions-studio',
        prerequisites: [],
        exportVersion: 1
      }
    });
    const w2 = await gateway.createWorkItem({
      targetContainer: 'opsclawd/solutions-studio',
      payload: {
        story: story2WithHash,
        baseline,
        requirements: [reqRev],
        policyConstraints: [],
        engineeringDecisions: [],
        contentHash: normativeHash2,
        targetContainer: 'opsclawd/solutions-studio',
        prerequisites: [{ storyId: story.id, externalWorkItemId: '1', title: story.title }],
        exportVersion: 1
      }
    });
    await repo.saveBacklogExportMapping(
      createBacklogExportMapping({
        id: createBacklogExportMappingId('map-http-1'),
        storyId: story.id,
        storyVersion: 1,
        exportVersion: 1,
        baselineId,
        requirementRevisionIds: [reqRevId],
        provider: 'github-issues',
        externalContainer: 'opsclawd/solutions-studio',
        externalWorkItemId: w1.externalWorkItemId,
        externalUrl: w1.externalUrl,
        exportContentHash: normativeHash,
        exportedAt: NOW,
        exportedBy: createActorId('lead-reviewer'),
        scope: readyScope,
        targetRepositoryId: regRepoId
      })
    );
    await repo.saveBacklogExportMapping(
      createBacklogExportMapping({
        id: createBacklogExportMappingId('map-http-2'),
        storyId: story2.id,
        storyVersion: 1,
        exportVersion: 1,
        baselineId,
        requirementRevisionIds: [reqRevId],
        provider: 'github-issues',
        externalContainer: 'opsclawd/solutions-studio',
        externalWorkItemId: w2.externalWorkItemId,
        externalUrl: w2.externalUrl,
        exportContentHash: normativeHash2,
        exportedAt: NOW,
        exportedBy: createActorId('lead-reviewer'),
        scope: readyScope,
        targetRepositoryId: regRepoId
      })
    );

    const exportPreviewRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/export/preview`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      },
      payload: {}
    });
    expect(exportPreviewRes.statusCode).toBe(200);
    const exportPreview = exportPreviewRes.json() as {
      candidateDigest: string;
      disclosurePreviewDigest: string;
      conflictPreviewDigest?: string;
    };

    const exportExecRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/export/execute`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      },
      payload: {
        expectedCandidateDigest: exportPreview.candidateDigest,
        expectedDisclosurePreviewDigest: exportPreview.disclosurePreviewDigest,
        operationMode: 'authorized-update',
        updateRationale: 'Sync #149 epic export lineage for #150 HTTP test',
        expectedConflictPreviewDigest: exportPreview.conflictPreviewDigest,
        acknowledgeExternalConflicts: true
      }
    });
    if (exportExecRes.statusCode !== 200) {
      throw new Error(`exportExec failed (${exportExecRes.statusCode}): ${exportExecRes.body}`);
    }
    expect(exportExecRes.statusCode).toBe(200);

    const previewRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/batch-manifest/preview`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      },
      payload: {}
    });
    expect(previewRes.statusCode).toBe(200);
    expect(
      (previewRes.json() as { isReadyForBatchExecution: boolean }).isReadyForBatchExecution
    ).toBe(true);

    const genRes = await app.inject({
      method: 'POST',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/batch-manifest/generate`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      },
      payload: {}
    });
    expect(genRes.statusCode).toBe(200);
    const genBody = genRes.json() as {
      idempotentReused: boolean;
      record: {
        id: string;
        manifestVersion: number;
        manifestDigest: string;
        manifest: {
          candidateDigest: string;
          handoffPackageDigest: string;
          orderedIssueNumbers: number[];
        };
      };
    };
    const generated = genBody.record;
    expect(generated.manifestVersion).toBe(1);
    expect(generated.manifest.orderedIssueNumbers).toHaveLength(3);

    const getRes = await app.inject({
      method: 'GET',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/batch-manifests/${generated.id}`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      }
    });
    expect(getRes.statusCode).toBe(200);
    expect((getRes.json() as { freshness: { status: string } }).freshness.status).toBe('current');

    const downloadRes = await app.inject({
      method: 'GET',
      url: `/api/products/${PRODUCT_ID}/initiatives/${readyInitId}/epic-compilation/candidates/${candidateReadyId}/batch-manifests/${generated.id}/download`,
      headers: {
        authorization: 'Bearer test:exporter',
        'x-product-id': PRODUCT_ID
      }
    });
    expect(downloadRes.statusCode).toBe(200);
    expect(downloadRes.headers['content-type']).toContain('application/json');
    expect(downloadRes.headers['content-disposition']).toContain(
      `sdlc-batch-manifest-${candidateReadyId}-v1.json`
    );
    expect(downloadRes.headers['x-manifest-digest']).toBe(generated.manifestDigest);
    expect(downloadRes.headers['x-candidate-digest']).toBe(generated.manifest.candidateDigest);
    expect(downloadRes.headers['x-package-digest']).toBe(generated.manifest.handoffPackageDigest);
    expect(JSON.parse(downloadRes.body)).toMatchObject({
      schemaVersion: 'sdlc-batch-manifest/v1',
      candidateId: candidateReadyId
    });
  });
});
