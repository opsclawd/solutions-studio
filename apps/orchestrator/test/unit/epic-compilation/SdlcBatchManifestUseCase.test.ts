import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  approveArchitecturePolicyRevision,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  buildSdlcBatchCommand,
  computeSdlcBatchManifestDigest,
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
  createSdlcBatchManifestId,
  createStory,
  createStoryId,
  evaluateStoryReadiness,
  getArchitecturePolicyProfileTemplate,
  resolveEffectiveArchitecturePolicy,
  SDLC_BATCH_MANIFEST_SCHEMA_VERSION,
  SdlcBatchManifestBlockedError,
  SdlcBatchManifestNotFoundError,
  sha256Hex,
  type SdlcBatchManifest,
  type SdlcBatchManifestRecord
} from '@solutions-studio/domain';
import { BuildStoryDependencyGraphUseCase } from '../../../src/application/use-cases/BuildStoryDependencyGraphUseCase.js';
import { EvaluateExportStalenessUseCase } from '../../../src/application/use-cases/EvaluateExportStalenessUseCase.js';
import { EvaluateStoryReadinessUseCase } from '../../../src/application/use-cases/EvaluateStoryReadinessUseCase.js';
import { ExportBacklogUseCase } from '../../../src/application/use-cases/ExportBacklogUseCase.js';
import { GetAuthorityBundleUseCase } from '../../../src/application/use-cases/GetAuthorityBundleUseCase.js';
import { ApproveEpicCompilationCandidateUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicCompilationCandidateUseCase.js';
import { CompileEpicAcceptanceContractUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicAcceptanceContractUseCase.js';
import { GenerateSdlcBatchManifestUseCase } from '../../../src/application/use-cases/epic-compilation/GenerateSdlcBatchManifestUseCase.js';
import { GetSdlcBatchManifestUseCase } from '../../../src/application/use-cases/epic-compilation/GetSdlcBatchManifestUseCase.js';
import { PreviewSdlcBatchManifestUseCase } from '../../../src/application/use-cases/epic-compilation/PreviewSdlcBatchManifestUseCase.js';
import { ProviderServerUnavailableError } from '../../../src/application/ports/backlog/index.js';
import { ForbiddenError } from '../../../src/application/ports/identity/index.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { FilesystemArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { FakeBacklogExportGateway } from '../../fakes/FakeBacklogExportGateway.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const PRODUCT_ID = createProductId('prod-150-uc');
const INITIATIVE_ID = createInitiativeId('init-150-uc');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);

const FOUNDER_ACTOR = createAuthenticatedActor({
  id: 'actor-founder',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['backlog:export', 'product:manage']
});

const VIEWER_ACTOR = createAuthenticatedActor({
  id: 'actor-viewer',
  name: 'Viewer',
  actorType: 'human',
  capabilities: []
});

describe('SdlcBatchManifest Use Cases (#150)', () => {
  let tmpDir: string;
  let reqRepo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  let archPolicyRepo: FilesystemArchitecturePolicyRepository;
  let gateway: FakeBacklogExportGateway;
  const authz = new DefaultAuthorizationPolicy();

  const createUseCases = () => {
    const getAuthorityBundle = new GetAuthorityBundleUseCase(reqRepo);
    const buildGraph = new BuildStoryDependencyGraphUseCase(reqRepo);
    const evalStaleness = new EvaluateExportStalenessUseCase(
      reqRepo,
      getAuthorityBundle,
      buildGraph,
      authz,
      undefined,
      undefined,
      epicRepo,
      archPolicyRepo,
      gateway
    );
    const previewUseCase = new PreviewSdlcBatchManifestUseCase(
      epicRepo,
      reqRepo,
      authz,
      evalStaleness,
      buildGraph,
      archPolicyRepo
    );
    const generateUseCase = new GenerateSdlcBatchManifestUseCase(
      epicRepo,
      reqRepo,
      authz,
      evalStaleness,
      buildGraph,
      archPolicyRepo
    );
    const getUseCase = new GetSdlcBatchManifestUseCase(
      epicRepo,
      reqRepo,
      authz,
      evalStaleness,
      archPolicyRepo
    );
    return { previewUseCase, generateUseCase, getUseCase };
  };

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-150-uc-'));
    reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    archPolicyRepo = new FilesystemArchitecturePolicyRepository(tmpDir);
    gateway = new FakeBacklogExportGateway('github-issues');

    await reqRepo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Product 150',
        slug: 'product-150',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Initiative 150',
        slug: 'initiative-150',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );

    const reqRevId = createRequirementRevisionId('REQ-150-R1');
    const baselineId = createRequirementsBaselineId('BASE-150');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: createRequirementId('REQ-150'),
      revision: 1,
      category: 'business-rule',
      origin: 'ASSUMED',
      statement: 'Batch manifest must be deterministic.',
      rationale: 'MVP',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      actorId: createActorId('actor-founder'),
      scope: SCOPE
    });
    await reqRepo.saveRequirementRevision(reqRev);
    await reqRepo.saveRequirementsBaseline(
      createRequirementsBaseline({
        id: baselineId,
        requirements: [reqRev],
        policyConstraints: [],
        createdAt: NOW,
        createdBy: createReviewerId('LEAD'),
        scope: SCOPE
      })
    );

    const story1 = createStory({
      id: createStoryId('STORY-01'),
      baselineId,
      title: 'Foundation',
      narrative: { role: 'engineer', feature: 'domain', benefit: 'safety' },
      requirementRevisionIds: [reqRevId],
      scenarios: [
        {
          title: 'S1',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'ready' },
            { keyword: 'When', text: 'run' },
            { keyword: 'Then', text: 'ok' }
          ]
        }
      ],
      acceptanceCriteria: ['AC1'],
      gherkinText: 'Feature: S1\nScenario: S1\nGiven ready\nWhen run\nThen ok',
      scope: SCOPE
    });
    await reqRepo.saveStory({
      ...story1,
      projectionId: 'proj-150',
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'story' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: DIGEST_A,
          verifiedAt: NOW
        }
      }
    });

    const candidate = createEpicCompilationCandidate({
      id: createEpicCompilationCandidateId('cand-150'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: 'job-150',
      inputManifest: createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        originKind: 'roadmap-epic',
        approvedBaselineId: baselineId,
        approvedBaselineDigest: DIGEST_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: createRegisteredRepositoryId('repo-1'),
          repositorySlug: 'opsclawd/solutions-studio',
          repositorySnapshotId: createRepositorySnapshotId('snap-1'),
          commitSha: COMMIT_SHA,
          repositorySnapshotManifestDigest: DIGEST_A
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
      createdBy: createActorId('actor-founder')
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-150'),
      kind: 'epic-compilation',
      scope: SCOPE,
      totalStages: 1,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: SCOPE,
        inputDigest: DIGEST_A,
        parametersSummary: 'test'
      },
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('enforces backlog:export capability and fail-closed blocking on unapproved/unexported candidates', async () => {
    const { previewUseCase, generateUseCase, getUseCase } = createUseCases();

    await expect(
      previewUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: createEpicCompilationCandidateId('cand-150'),
        actor: VIEWER_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);

    const preview = await previewUseCase.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: createEpicCompilationCandidateId('cand-150'),
      actor: FOUNDER_ACTOR
    });
    expect(preview.isReadyForBatchExecution).toBe(false);
    expect(preview.blockers.some((b) => b.code === 'CANDIDATE_NOT_APPROVED')).toBe(true);

    await expect(
      generateUseCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: createEpicCompilationCandidateId('cand-150'),
        actor: FOUNDER_ACTOR
      })
    ).rejects.toThrow(SdlcBatchManifestBlockedError);

    await expect(
      getUseCase.get({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: createEpicCompilationCandidateId('cand-150'),
        manifestId: 'sbm-nonexistent' as never,
        actor: FOUNDER_ACTOR
      })
    ).rejects.toThrow(SdlcBatchManifestNotFoundError);
  });

  it('supports approved+exported happy path, idempotent re-generation, version incrementing, freshness drift warnings, and downloadJson', async () => {
    const readyInitId = createInitiativeId('init-150-ready');
    const readyScope = createInitiativeScope(PRODUCT_ID, readyInitId);
    await reqRepo.saveInitiative(
      createInitiative({
        id: readyInitId,
        productId: PRODUCT_ID,
        name: 'Initiative 150 Ready',
        slug: 'initiative-150-ready',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );
    const repoId = createRegisteredRepositoryId('repo-1');
    const snapId = createRepositorySnapshotId('snap-1');
    const repo = createRegisteredRepository({
      id: repoId,
      productId: PRODUCT_ID,
      provider: 'github',
      repositorySlug: 'opsclawd/solutions-studio',
      defaultBranch: 'main',
      status: 'ACTIVE',
      refreshStatus: 'VERIFIED',
      lastObservedCommitSha: COMMIT_SHA,
      lastVerifiedCommitSha: COMMIT_SHA,
      registeredAt: NOW,
      registeredBy: createActorId('actor-founder')
    });
    await reqRepo.saveRegisteredRepository(repo);
    await reqRepo.saveRepositoryContextSnapshot(
      createRepositoryContextSnapshot({
        id: snapId,
        productId: PRODUCT_ID,
        repositoryId: repoId,
        provider: 'github',
        repositorySlug: 'opsclawd/solutions-studio',
        commitSha: COMMIT_SHA,
        branch: 'main',
        sequenceNumber: 1,
        manifestDigest: DIGEST_A,
        capturedAt: NOW,
        capturedBy: createActorId('actor-founder'),
        manifest: {
          commitSha: COMMIT_SHA,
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
              snapshotHash: DIGEST_A,
              capturedAt: NOW,
              items: []
            },
            pullRequests: {
              available: true,
              itemCount: 0,
              truncated: false,
              snapshotHash: DIGEST_A,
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

    const baselineId = createRequirementsBaselineId('BASE-150-READY');
    const reqRevId = createRequirementRevisionId('REQ-150-READY-R1');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: createRequirementId('REQ-150-READY'),
      revision: 1,
      category: 'business-rule',
      origin: 'ASSUMED',
      statement: 'Batch manifest must be deterministic.',
      rationale: 'MVP',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      actorId: createActorId('actor-founder'),
      scope: readyScope
    });
    await reqRepo.saveRequirementRevision(reqRev);
    const baseline = createRequirementsBaseline({
      id: baselineId,
      requirements: [reqRev],
      policyConstraints: [],
      createdAt: NOW,
      createdBy: createReviewerId('LEAD'),
      scope: readyScope
    });
    await reqRepo.saveRequirementsBaseline(baseline);
    const baselineDigest = sha256Hex(
      JSON.stringify({
        id: baseline.id,
        requirementRevisions: [...baseline.requirementRevisions].sort(),
        policyConstraintRevisions: [...baseline.policyConstraintRevisions].sort()
      })
    );
    const template = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const archPolicyId = createArchitecturePolicyId('pol-150');
    const archPolicyRevId = createArchitecturePolicyRevisionId('pol-rev-150');
    const pol = createProductArchitecturePolicy({
      id: archPolicyId,
      productId: PRODUCT_ID,
      slug: 'pol-150',
      name: 'Policy 150',
      createdBy: createActorId('actor-founder'),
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
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    });
    const { policy: approvedPol, revision: policyRev } = approveArchitecturePolicyRevision(
      pol,
      draftPolicyRev,
      {
        actor: FOUNDER_ACTOR,
        rationale: 'Approved',
        approvedAt: NOW
      }
    );
    const effectivePolicyRes = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: { mode: 'brownfield', repositoryId: repoId } as never,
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
        idempotencyKey: 'k-pol-150',
        requestDigest: DIGEST_A
      }
    });

    const readyCandidateId = createEpicCompilationCandidateId('cand-150-ready');
    const baseReadyCandidate = createEpicCompilationCandidate({
      id: readyCandidateId,
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateVersion: 1,
      jobId: 'job-150-ready',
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
          repositoryId: repoId,
          repositorySlug: 'opsclawd/solutions-studio',
          branch: 'main',
          repositorySnapshotId: snapId,
          commitSha: COMMIT_SHA,
          repositorySnapshotManifestDigest: DIGEST_A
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
      createdBy: createActorId('actor-founder')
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
      id: createBackgroundJobId('job-150-ready'),
      kind: 'epic-compilation',
      scope: readyScope,
      totalStages: 7,
      inputManifest: {
        operationType: 'epic-compilation',
        scope: SCOPE,
        inputDigest: DIGEST_A,
        parametersSummary: 'ready test'
      },
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    });
    await epicRepo.createCandidateAndJobAtomic({ candidate: readyCandidate, job: readyJob });

    const bsDraft = createEpicBehavioralSpecRevision({
      id: createEpicBehavioralSpecRevisionId('bs-rev-150'),
      specId: createEpicBehavioralSpecId('bs-150'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-specification',
      planningMode: 'brownfield-delta',
      title: 'Behavioral Spec',
      epicObjective: 'Deliver batch manifest.',
      targetContext: {
        mode: 'brownfield-delta',
        repositoryId: repoId,
        repositorySlug: 'opsclawd/solutions-studio',
        repositorySnapshotId: snapId,
        commitSha: COMMIT_SHA,
        repositorySnapshotManifestDigest: DIGEST_A,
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
        commitSha: COMMIT_SHA,
        repositorySnapshotManifestDigest: DIGEST_A,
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
      createdBy: createActorId('actor-founder')
    } as never);
    await epicRepo.createBehavioralSpecRevision(
      createEpicBehavioralSpecRevision({
        ...bsDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-specification',
        approvalRecord: {
          approvedBy: createActorId('actor-founder'),
          approvedByName: FOUNDER_ACTOR.name,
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
      id: createEpicArchitectureFoundationRevisionId('af-rev-150'),
      foundationId: createEpicArchitectureFoundationId('af-150'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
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
          repositoryId: repoId,
          repositorySlug: 'opsclawd/solutions-studio',
          commitSha: COMMIT_SHA,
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
      createdBy: createActorId('actor-founder')
    } as never);
    await epicRepo.createArchitectureFoundationRevision(
      createEpicArchitectureFoundationRevision({
        ...afDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-foundation',
        approvalRecord: {
          approvedBy: createActorId('actor-founder'),
          approvedByName: FOUNDER_ACTOR.name,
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
      id: createEpicSharedSolutionDesignRevisionId('sd-rev-150'),
      designId: createEpicSharedSolutionDesignId('sd-150'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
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
          repositoryId: repoId,
          snapshotId: snapId,
          commitSha: COMMIT_SHA,
          manifestDigest: DIGEST_A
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
      createdBy: createActorId('actor-founder')
    } as never);
    await epicRepo.createSharedSolutionDesignRevision(
      createEpicSharedSolutionDesignRevision({
        ...sdDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-shared-design',
        approvalRecord: {
          approvedBy: createActorId('actor-founder'),
          approvedByName: FOUNDER_ACTOR.name,
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          pinnedContentDigest: sdDraft.contentDigest
        }
      } as never)
    );

    const capDraft = createEpicConditionalArtifactPlanRevision({
      id: createEpicConditionalArtifactPlanRevisionId('cap-rev-150'),
      planId: createEpicConditionalArtifactPlanId('cap-150'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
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
        repositoryCommitSha: COMMIT_SHA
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
      createdBy: createActorId('actor-founder')
    } as never);
    await epicRepo.createConditionalArtifactPlanRevision(
      createEpicConditionalArtifactPlanRevision({
        ...capDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-artifact-plan',
        approvalRecord: {
          approvedBy: createActorId('actor-founder'),
          approvedByName: FOUNDER_ACTOR.name,
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          pinnedPlanContentDigest: capDraft.planContentDigest
        }
      } as never)
    );

    const storyId = createStoryId('STORY-01-READY');
    const story = createStory({
      id: storyId,
      baselineId,
      title: 'Foundation',
      narrative: { role: 'engineer', feature: 'domain', benefit: 'safety' },
      requirementRevisionIds: [reqRevId],
      scenarios: [
        {
          id: 'SC-1',
          title: 'S1',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'ready' },
            { keyword: 'When', text: 'run' },
            { keyword: 'Then', text: 'ok' }
          ]
        }
      ],
      acceptanceCriteria: ['AC1'],
      gherkinText: 'Feature: S1\nScenario: S1\nGiven ready\nWhen run\nThen ok',
      scope: readyScope,
      richSpecification: {
        objective: 'Deliver foundation capability.',
        inScope: ['Domain'],
        outOfScope: ['SDLC runtime'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Enforce scope isolation.',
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
            measurableTarget: '100% deterministic SHA-256 digest match across repeated executions',
            sourceRefIds: [reqRevId]
          }
        ],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement:
              'Given an approved and exported epic candidate, generating a batch manifest persists version 1 and returns an identical digest on repeat calls.',
            verificationMethod: 'Automated use-case unit test',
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
          storyAdditionalWork: ['Deliver foundation'],
          architectureFoundationRevisionId: afDraft.id,
          architectureFoundationContentDigest: afDraft.foundationContentDigest
        }
      },
      createdAt: NOW
    });
    const story2Id = createStoryId('STORY-02-INT');
    const story2 = createStory({
      id: story2Id,
      baselineId,
      title: 'Final Integration',
      narrative: { role: 'engineer', feature: 'integration', benefit: 'delivery' },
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
        objective: 'Integrate foundation capability.',
        inScope: ['Integration'],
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
            verificationMethod: 'Automated use-case unit test',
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
          storyAdditionalWork: ['Deliver integration'],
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
      projectionId: 'proj-150',
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'story' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: normativeHash,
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
      projectionId: 'proj-150-2',
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: { baselineId, requirementRevisionIds: [reqRevId] },
        configuredExecution: { provider: 'test', artifactType: 'story' },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: normativeHash2,
          verifiedAt: NOW
        }
      }
    };
    const storyReadiness = evaluateStoryReadiness({
      story: storyWithHash,
      baseline,
      requirementRevisions: [reqRev],
      baselineStoryIds: [storyWithHash.id, story2WithHash.id],
      baselineStories: [storyWithHash, story2WithHash]
    });
    expect(storyReadiness.failures).toEqual([]);
    await reqRepo.saveStory(storyWithHash);
    await reqRepo.saveStory(story2WithHash);

    const storySetDraft = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId('essr-150'),
      storySetId: createEpicStorySetId('ess-150'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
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
        repositoryCommitSha: COMMIT_SHA,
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
            objective: 'Deliver foundation capability.',
            inScope: ['Domain'],
            outOfScope: ['SDLC runtime'],
            requirementRevisionIds: [reqRevId],
            prerequisiteSliceKeys: [],
            prerequisiteStoryIds: [],
            independentVerificationSummary: 'Unit test'
          },
          {
            sliceKey: 'slice-2',
            storyId: story2Id,
            title: story2.title,
            sliceKind: 'domain-capability',
            objective: 'Integrate foundation capability.',
            inScope: ['Integration'],
            outOfScope: ['SDLC runtime'],
            requirementRevisionIds: [reqRevId],
            prerequisiteSliceKeys: ['slice-1'],
            prerequisiteStoryIds: [storyId],
            independentVerificationSummary: 'Unit test'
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
          projectionId: 'proj-150',
          sliceInputDigest: DIGEST_A,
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
          projectionId: 'proj-150-2',
          sliceInputDigest: DIGEST_A,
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
        approvedBy: createActorId('actor-founder'),
        approvedByName: FOUNDER_ACTOR.name,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved story set',
        pinnedStorySetContentDigest: storySetDraft.storySetContentDigest
      }
    } as never);
    await epicRepo.createStorySetRevision(storySet);

    const review = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-150'),
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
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
        repositoryCommitSha: COMMIT_SHA,
        designBranchMode: 'no-design',
        designRequired: false
      },
      pinnedVisualInspectionRecordIds: [],
      pinnedConfirmedObservationIds: [],
      initialAttempt: {
        attemptId: 'era-150',
        freshInvocationMarker: 'fresh-150',
        executedAt: NOW
      },
      initialFindings: [],
      escalations: [],
      maxRemediationAttempts: 2,
      reviewerId: createActorId('actor-founder'),
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    } as never);
    await epicRepo.createIndependentReview(review);

    const compileUc = new CompileEpicAcceptanceContractUseCase(
      epicRepo,
      reqRepo,
      authz,
      archPolicyRepo
    );
    const compiled = await compileUc.execute({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    expect(compiled.liveReport.isValid).toBe(true);

    const approveUc = new ApproveEpicCompilationCandidateUseCase(
      epicRepo,
      reqRepo,
      authz,
      archPolicyRepo
    );
    await approveUc.execute({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      expectedCandidateVersion: compiled.candidate!.version,
      expectedCandidateDigest: compiled.candidateDigest,
      expectedAcceptanceContractRevisionId: compiled.acceptanceContract.id,
      expectedAcceptanceContractDigest: compiled.acceptanceContract.acceptanceContractDigest,
      rationale: 'Approved for #150 manifest generation',
      actor: FOUNDER_ACTOR
    });

    const getAuthorityBundle = new GetAuthorityBundleUseCase(reqRepo);
    const evaluateReadiness = new EvaluateStoryReadinessUseCase(reqRepo);
    const buildGraph = new BuildStoryDependencyGraphUseCase(reqRepo);
    const evalStaleness = new EvaluateExportStalenessUseCase(
      reqRepo,
      getAuthorityBundle,
      buildGraph,
      authz,
      undefined,
      undefined,
      epicRepo,
      archPolicyRepo,
      gateway
    );
    const exportUseCase = new ExportBacklogUseCase(
      reqRepo,
      gateway,
      authz,
      getAuthorityBundle,
      evaluateReadiness,
      buildGraph,
      evalStaleness,
      undefined,
      epicRepo,
      archPolicyRepo
    );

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
    await reqRepo.saveBacklogExportMapping(
      createBacklogExportMapping({
        id: createBacklogExportMappingId('map-150-1'),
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
        exportedBy: createActorId('actor-founder'),
        scope: readyScope,
        targetRepositoryId: repoId
      })
    );
    await reqRepo.saveBacklogExportMapping(
      createBacklogExportMapping({
        id: createBacklogExportMappingId('map-150-2'),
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
        exportedBy: createActorId('actor-founder'),
        scope: readyScope,
        targetRepositoryId: repoId
      })
    );

    const exportPreview = await exportUseCase.previewEpicExport({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    expect(exportPreview.blockers).toEqual([]);
    expect(exportPreview.isReadyToExport).toBe(true);

    const exportRun = await exportUseCase.executeEpicExport({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      expectedCandidateDigest: exportPreview.candidateDigest,
      expectedDisclosurePreviewDigest: exportPreview.disclosurePreviewDigest,
      operationMode: 'authorized-update',
      updateRationale: 'Sync #149 epic export lineage for #150 manifest test',
      expectedConflictPreviewDigest: exportPreview.conflictPreviewDigest,
      acknowledgeExternalConflicts: true,
      actor: FOUNDER_ACTOR
    });
    expect(exportRun.status).toBe('completed');

    const { previewUseCase, generateUseCase, getUseCase } = createUseCases();

    const preview = await previewUseCase.execute({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    expect(preview.blockers).toEqual([]);
    expect(preview.isReadyForBatchExecution).toBe(true);
    expect(preview.batchCommand?.command).toContain(
      'pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues '
    );

    // Generate v1
    const v1Res = await generateUseCase.execute({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    const v1 = v1Res.record;
    expect(v1.manifestVersion).toBe(1);

    // Idempotent re-generation returns same record & digest
    const v1RepeatRes = await generateUseCase.execute({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    const v1Repeat = v1RepeatRes.record;
    expect(v1Repeat.id).toBe(v1.id);
    expect(v1Repeat.manifestVersion).toBe(1);
    expect(v1Repeat.manifestDigest).toBe(v1.manifestDigest);

    // Operator override creates v2 while preserving targetRepo.verifiedBranch
    const v2Res = await generateUseCase.execute({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      sourceBranch: 'release/v1',
      actor: FOUNDER_ACTOR
    });
    const v2 = v2Res.record;
    expect(v2.manifestVersion).toBe(2);
    expect(v2.manifest.targetRepo.verifiedBranch).toBe('main');
    expect(v2.manifest.command.sourceBranch).toBe('release/v1');
    expect(v2.manifest.command.sourceBranchSource).toBe('operator-override');

    // List, get, and downloadJson
    const listed = await getUseCase.list({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    expect(listed).toHaveLength(2);
    expect(listed[0]?.freshness.status).toBe('current');

    const downloaded = await getUseCase.downloadJson({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      manifestId: v1.id,
      actor: FOUNDER_ACTOR
    });
    expect(downloaded.filename).toBe(`sdlc-batch-manifest-${v1.candidateId}-v1.json`);
    expect(JSON.parse(downloaded.json)).toMatchObject({
      schemaVersion: SDLC_BATCH_MANIFEST_SCHEMA_VERSION,
      candidateId: v1.candidateId
    });

    // Drift target SHA and edit remote GitHub issue -> freshness becomes stale with both warnings
    await reqRepo.updateRegisteredRepository({
      ...repo,
      lastObservedCommitSha: 'f'.repeat(40)
    });
    const mapping = (await reqRepo.listBacklogExportMappings({ scope: readyScope }))[0]!;
    gateway.editRemoteIssue(mapping.externalWorkItemId, { body: 'Edited externally' });

    const staleList = await getUseCase.list({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    expect(staleList[0]?.freshness.status).toBe('stale');
    expect(staleList[0]?.freshness.warnings.some((w) => w.code === 'TARGET_COMMIT_SHA_DRIFT')).toBe(
      true
    );
    expect(
      staleList[0]?.freshness.warnings.some((w) => w.code === 'EXPORT_MAPPING_CONFLICTED')
    ).toBe(true);

    // Remote inspection error still preserves local SHA drift warnings
    gateway.setGetWorkItemError(new ProviderServerUnavailableError('GitHub 500'));
    const remoteErrList = await getUseCase.list({
      productId: PRODUCT_ID,
      initiativeId: readyInitId,
      candidateId: readyCandidateId,
      actor: FOUNDER_ACTOR
    });
    expect(remoteErrList[0]?.freshness.status).toBe('stale');
    expect(
      remoteErrList[0]?.freshness.warnings.some((w) => w.code === 'REMOTE_INSPECTION_FAILED')
    ).toBe(true);
    expect(
      remoteErrList[0]?.freshness.warnings.some((w) => w.code === 'TARGET_COMMIT_SHA_DRIFT')
    ).toBe(true);
    gateway.setGetWorkItemError(undefined);
  });

  it('maintains Postgres/PGlite and Filesystem persistence parity and survives Backup/Restore', async () => {
    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-150-bkp-'));
    const pglite = new PGlite();
    const db = new PGliteDatabaseClient({ pgliteInstance: pglite });
    try {
      const runner = new SchemaMigrationRunner({ db });
      await runner.migrate();

      const objectStore = new InMemoryObjectStore();
      const pgReqRepo = new PostgresRequirementsRepository({ db, objectStore });
      const pgJobRepo = new PostgresBackgroundJobRepository(db);
      const pgEpicRepo = new PostgresEpicCompilationRepository(db, pgJobRepo);

      await pgReqRepo.saveProduct(
        createProduct({
          id: PRODUCT_ID,
          name: 'Product 150 PG',
          slug: 'product-150-pg',
          createdBy: 'actor-founder',
          createdAt: NOW
        })
      );
      await pgReqRepo.saveInitiative(
        createInitiative({
          id: INITIATIVE_ID,
          productId: PRODUCT_ID,
          name: 'Initiative 150 PG',
          slug: 'initiative-150-pg',
          createdBy: 'actor-founder',
          createdAt: NOW
        })
      );

      const cand = await epicRepo.getCandidate(
        createEpicCompilationCandidateId('cand-150'),
        PRODUCT_ID
      );
      const job = createBackgroundJob({
        id: createBackgroundJobId('job-150'),
        kind: 'epic-compilation',
        scope: SCOPE,
        totalStages: 1,
        inputManifest: {
          operationType: 'epic-compilation',
          scope: SCOPE,
          inputDigest: DIGEST_A,
          parametersSummary: 'test'
        },
        createdBy: createActorId('actor-founder'),
        createdAt: NOW
      });
      await pgEpicRepo.createCandidateAndJobAtomic({ candidate: cand!, job });

      const manifest: SdlcBatchManifest = {
        schemaVersion: SDLC_BATCH_MANIFEST_SCHEMA_VERSION,
        candidateId: cand!.id,
        candidateVersion: 1,
        candidateDigest: DIGEST_A,
        handoffPackageDigest: 'b'.repeat(64),
        baselineRef: {
          approvedBaselineId: createRequirementsBaselineId('BASE-150'),
          approvedBaselineDigest: DIGEST_A
        },
        targetRepo: {
          repositoryId: 'repo-1',
          owner: 'opsclawd',
          repo: 'solutions-studio',
          repositorySlug: 'opsclawd/solutions-studio',
          verifiedBranch: 'main',
          commitSha: COMMIT_SHA,
          repositorySnapshotId: 'snap-1',
          repositorySnapshotManifestDigest: DIGEST_A,
          architectureOrigin: 'brownfield'
        },
        architectureLineage: {
          policyRevisionId: 'pol-1',
          effectivePolicyDigest: DIGEST_A,
          appliedPolicyExceptionRefs: [],
          architectureFoundationRevisionId: 'arch-1',
          architectureFoundationContentDigest: DIGEST_A
        },
        designLineage: {
          designRequired: false,
          externalDesignAssetRefs: []
        },
        orderedIssueNumbers: [101],
        issues: [
          {
            order: 1,
            storyId: 'STORY-01',
            title: 'Foundation',
            issueNumber: 101,
            exportVersion: 1,
            renderedContentHash: DIGEST_A,
            directPrerequisiteStoryIds: [],
            directPrerequisiteIssueNumbers: [],
            isFinalIntegrationStory: true
          }
        ],
        directDependencyMap: { '101': [] },
        finalIntegrationIssue: {
          storyId: 'STORY-01',
          issueNumber: 101
        },
        command: buildSdlcBatchCommand({
          repoId: 'opsclawd/solutions-studio',
          repoIdSource: 'verified-repository',
          sourceBranch: 'main',
          sourceBranchSource: 'verified-repository',
          issueNumbers: [101]
        })
      };

      const record: SdlcBatchManifestRecord = {
        id: createSdlcBatchManifestId('sbm-pg-1'),
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: cand!.id,
        candidateVersion: 1,
        manifestVersion: 1,
        manifestDigest: computeSdlcBatchManifestDigest(manifest),
        excludedTrackingIssueNumber: 115,
        excludedHumanGateOrTrackerIssueNumbers: [116],
        manifest,
        createdAt: NOW,
        createdBy: createActorId('actor-founder')
      };

      // Save in both Postgres and Filesystem
      await Promise.all([
        pgEpicRepo.saveSdlcBatchManifest(record),
        epicRepo.saveSdlcBatchManifest(record)
      ]);

      for (const repoAdapter of [pgEpicRepo, epicRepo]) {
        const fetched = await repoAdapter.getSdlcBatchManifest(record.id, PRODUCT_ID);
        expect(fetched?.manifestDigest).toBe(record.manifestDigest);
        expect(fetched?.excludedTrackingIssueNumber).toBe(115);

        const byDigest = await repoAdapter.getSdlcBatchManifestByDigest(
          cand!.id,
          PRODUCT_ID,
          record.manifestDigest
        );
        expect(byDigest?.id).toBe(record.id);

        const nextVer = await repoAdapter.getNextSdlcBatchManifestVersion(cand!.id, PRODUCT_ID);
        expect(nextVer).toBe(2);
      }

      // Backup & Restore round-trip
      const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
      await backupService.createBackup();

      const pglite2 = new PGlite();
      const db2 = new PGliteDatabaseClient({ pgliteInstance: pglite2 });
      const objectStore2 = new InMemoryObjectStore();
      try {
        await new SchemaMigrationRunner({ db: db2 }).migrate();
        const restoreRepo = new PostgresRequirementsRepository({
          db: db2,
          objectStore: objectStore2
        });
        const restoreService = new RestoreService({
          db: db2,
          objectStore: objectStore2,
          backupDir,
          repo: restoreRepo
        });
        await restoreService.restore();

        const pgJobRepo2 = new PostgresBackgroundJobRepository(db2);
        const pgEpicRepo2 = new PostgresEpicCompilationRepository(db2, pgJobRepo2);
        const restored = await pgEpicRepo2.getSdlcBatchManifest(record.id, PRODUCT_ID);
        expect(restored?.manifestDigest).toBe(record.manifestDigest);
        expect(restored?.manifest.orderedIssueNumbers).toEqual([101]);
      } finally {
        await db2.close().catch(() => {});
        await pglite2.close().catch(() => {});
      }
    } finally {
      await db.close().catch(() => {});
      await pglite.close().catch(() => {});
      await fs.rm(backupDir, { recursive: true, force: true });
    }
  });
});
