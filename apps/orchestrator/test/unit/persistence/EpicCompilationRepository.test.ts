import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  computeSelectiveStageInvalidation,
  createBackgroundJob,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecRevision,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicIndependentReview,
  createEpicIndependentReviewId,
  createEpicSharedSolutionDesignRevision,
  createEpicStorySetId,
  createEpicStorySetRevisionId,
  createGreenfieldSeedEvidence,
  createGreenfieldSeedEvidenceId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createVerifiedGreenfieldSeedEvidenceRef,
  evaluateEpicCompilationReadiness,
  recordRemediationAndReReview,
  type BehavioralSpecSection,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type ProductId
} from '@solutions-studio/domain';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);

function makeSections(): BehavioralSpecSection[] {
  return BEHAVIORAL_SPEC_SECTION_KEYS.map((key) => ({
    sectionKey: key,
    title: BEHAVIORAL_SPEC_SECTION_TITLES[key],
    applicability: 'applicable',
    summary: `Summary for ${key}`,
    clauses: [
      {
        clauseId: `c-${key}`,
        sectionKey: key,
        statement: `Canonical clause for ${key} by founder actor with recovery fallback.`,
        behaviorChangeKind: 'new-planned',
        authorityStatus: 'canonical-approved',
        requirementRevisionIds: ['reqrev-1' as never],
        policyConstraintRevisionIds: [],
        sourceRefs: [],
        observedRepoRefs: [],
        designRefs: [],
        actors: ['founder'],
        failureAndRecoveryPaths: ['Rollback on error']
      }
    ]
  }));
}

function makeSpec(
  id: string,
  revisionNumber: number,
  supersedesRevisionId?: string
): EpicBehavioralSpecRevision {
  return createEpicBehavioralSpecRevision({
    id,
    specId: 'ebspec-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    revisionNumber,
    ...(supersedesRevisionId ? { supersedesRevisionId } : {}),
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-specification',
    planningMode: 'greenfield-planning-only',
    targetContext: {
      mode: 'greenfield-planning-only',
      prospectiveRepositorySlug: 'repo-green',
      hasObservedImplementation: false,
      statedLimitations: ['Planning-only spec']
    },
    sections: makeSections(),
    uiContext: {
      uiApplicability: 'not-applicable',
      notApplicableRationale: 'Backend only',
      designReferences: [],
      knownInteractions: [],
      unresolvedBehavioralGaps: []
    },
    assumptions: [],
    linkedFindingIds: [],
    linkedProposalIds: [],
    baselineResolution: {
      mode: 'reused-existing',
      pinnedBaselineId: 'base-1' as never,
      pinnedBaselineDigest: SHA256_A,
      rationale: 'Reusing base-1'
    },
    pinnedInputs: {
      baselineId: 'base-1' as never,
      baselineDigest: SHA256_A,
      pinnedRequirementRevisionIds: ['reqrev-1' as never],
      pinnedPolicyConstraintRevisionIds: [],
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      designRevisionIds: [],
      confirmedDesignObservations: []
    },
    createdBy: 'actor-1',
    createdAt: NOW
  });
}

describe('EpicCompilationRepository behavioral spec persistence contract', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function seedCandidate(repo: IEpicCompilationRepository) {
    const productId = createProductId('prod-1');
    const initiativeId = createInitiativeId('init-1');
    const target = createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'repo-green'
    });
    const manifest = createEpicCompilationInputManifest({
      productId,
      initiativeId,
      originKind: 'direct-epic',
      target,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      designBranch: { mode: 'no-design', required: false }
    });
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });
    const job = createBackgroundJob({
      id: 'job-1' as never,
      kind: 'epic-compilation',
      scope: { kind: 'initiative', productId, initiativeId },
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope: { kind: 'initiative', productId, initiativeId },
        inputDigest: manifest.inputDigest,
        parametersSummary: 'Test',
        epicCompilationConfig: {
          candidateId: 'cand-1',
          targetMode: 'greenfield-planning-only',
          designBranchMode: 'no-design'
        }
      }),
      totalStages: 7,
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: 'cand-1',
      productId,
      initiativeId,
      candidateVersion: 1,
      jobId: job.id,
      inputManifest: manifest,
      readiness,
      createdBy: 'actor-1',
      createdAt: NOW
    });
    await repo.createCandidateAndJobAtomic({ candidate, job });
  }

  async function runContractTests(repo: IEpicCompilationRepository) {
    await seedCandidate(repo);
    const rev1 = makeSpec('ebsrev-1', 1);
    await repo.createBehavioralSpecRevision(rev1);

    const rev2 = makeSpec('ebsrev-2', 2, 'ebsrev-1');
    await repo.createBehavioralSpecRevision(rev2);

    const latest = await repo.getLatestBehavioralSpecRevision(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(latest?.id).toBe('ebsrev-2');

    const history = await repo.listBehavioralSpecRevisions(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(history).toHaveLength(2);
    expect(history[1]?.status).toBe('SUPERSEDED');
    expect(history[1]?.authorityClassification).toBe('superseded-specification');

    // Cross-product scope isolation
    expect(
      await repo.getBehavioralSpecRevision('ebsrev-2' as never, 'prod-other' as ProductId)
    ).toBeUndefined();

    // Approve rev2 & synchronize candidate baseline pin
    const approved = createEpicBehavioralSpecRevision({
      ...rev2,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-specification',
      approvalRecord: {
        approvedBy: 'actor-1' as never,
        approvedByName: 'Founder',
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved',
        exactSpecRevisionId: rev2.id,
        exactSpecContentDigest: rev2.specContentDigest,
        exactBaselineId: 'base-2' as never,
        exactBaselineDigest: SHA256_B
      }
    });
    await repo.approveBehavioralSpecRevision({
      revisionId: rev2.id,
      productId: 'prod-1' as ProductId,
      updatedRevision: approved
    });

    const fetched = await repo.getBehavioralSpecRevision(rev2.id, 'prod-1' as ProductId);
    expect(fetched?.status).toBe('APPROVED');
    expect(fetched?.approvalRecord?.exactBaselineId).toBe('base-2');

    // Double-approval is rejected atomically by the repository
    await expect(
      repo.approveBehavioralSpecRevision({
        revisionId: rev2.id,
        productId: 'prod-1' as ProductId,
        updatedRevision: approved
      })
    ).rejects.toThrow(/cannot be approved/);

    const syncedCandidate = await repo.updateCandidateBaselinePin({
      candidateId: 'cand-1' as never,
      productId: 'prod-1' as ProductId,
      approvedBaselineId: 'base-2' as never,
      approvedBaselineDigest: SHA256_B,
      now: NOW
    });
    expect(syncedCandidate.inputManifest.approvedBaselineId).toBe('base-2');
    expect(syncedCandidate.inputManifest.approvedBaselineDigest).toBe(SHA256_B);
    expect(syncedCandidate.inputManifest.inputDigest).not.toBe('1'.repeat(64));
    expect(
      syncedCandidate.inputManifest.stageInputDigests['compile-epic-scope-spec']
    ).toBeDefined();

    // Confirmed design observations persistence and scope isolation
    await repo.upsertCandidateConfirmedDesignObservations({
      candidateId: 'cand-1' as never,
      productId: 'prod-1' as ProductId,
      observations: [
        {
          observationId: 'obs-1',
          designArtifactId: 'da-1' as never,
          designRevisionId: 'drev-1' as never,
          screenId: 'scr-1',
          observedElement: 'Button',
          confirmedBy: 'actor-1' as never,
          confirmedAt: NOW
        }
      ]
    });
    const loadedObs = await repo.listCandidateConfirmedDesignObservations(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(loadedObs).toHaveLength(1);
    expect(loadedObs[0]?.observationId).toBe('obs-1');
    expect(
      await repo.listCandidateConfirmedDesignObservations(
        'cand-1' as never,
        'prod-other' as ProductId
      )
    ).toHaveLength(0);
  }

  it('satisfies behavioral spec persistence contract on Postgres (PGlite)', async () => {
    const db = new PGliteDatabaseClient();
    cleanups.push(() => db.close());
    await new SchemaMigrationRunner({ db }).migrate();

    const reqRepo = new PostgresRequirementsRepository({
      db,
      objectStore: new InMemoryObjectStore()
    });
    await reqRepo.saveProduct(
      createProduct({
        id: 'prod-1',
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );

    const jobRepo = new PostgresBackgroundJobRepository(db);
    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
    await runContractTests(repo);
  });

  it('satisfies behavioral spec persistence contract on Filesystem', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-spec-fs-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    await runContractTests(repo);
  });

  function makeFoundationRevision(
    id: string,
    revisionNumber: number,
    supersedesRevisionId?: string
  ): EpicArchitectureFoundationRevision {
    return createEpicArchitectureFoundationRevision({
      id: createEpicArchitectureFoundationRevisionId(id),
      foundationId: createEpicArchitectureFoundationId('eaf-1'),
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber,
      ...(supersedesRevisionId
        ? { supersedesRevisionId: createEpicArchitectureFoundationRevisionId(supersedesRevisionId) }
        : {}),
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-foundation',
      planningMode: 'greenfield-foundation',
      modelingProfile: 'pragmatic-ddd-clean-architecture',
      pinnedInputs: {
        policyId: 'pol-1',
        policyRevisionId: 'polrev-1',
        policyRevisionNumber: 1,
        policyDigest: SHA256_A,
        effectivePolicyDigest: SHA256_B,
        policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
        appliedExceptionRefs: [],
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        targetContext: {
          targetMode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          architectureOrigin: 'greenfield',
          prospectiveRepositorySlug: 'repo-green',
          repoEvidenceState: 'declared-unseeded-empty'
        }
      },
      rationaleSummary: 'Modular monolith for core billing.',
      modelingSizingRationale: 'Pragmatic DDD fits multi-invariant billing.',
      technologyChoices: [
        {
          choiceKey: 'lang-ts',
          category: 'language',
          selection: 'TypeScript',
          rationale: 'Policy default',
          materiality: 'advisory',
          alignedWithPolicy: true,
          requiresFounderApproval: false,
          policyRuleKeys: ['dependency-direction']
        }
      ],
      ubiquitousLanguage: [
        {
          term: 'Invoice',
          definition: 'Billing document.',
          contextKey: 'billing',
          requirementRevisionIds: ['reqrev-1' as never]
        }
      ],
      boundedContexts: [
        {
          contextKey: 'billing',
          name: 'Billing',
          responsibility: 'Manages invoices.',
          ownership: 'Core',
          requirementRevisionIds: ['reqrev-1' as never]
        }
      ],
      interactionContracts: [],
      domainModel: {
        modelingStyle: 'pragmatic-ddd',
        entities: [
          {
            name: 'Invoice',
            contextKey: 'billing',
            responsibility: 'Tracks invoice state.',
            keyAttributes: ['id', 'status'],
            requirementRevisionIds: ['reqrev-1' as never]
          }
        ],
        valueObjects: [],
        aggregates: [],
        invariants: [
          {
            invariantId: 'inv-1',
            contextKey: 'billing',
            statement: 'Paid invoice cannot revert to draft.',
            enforcementPoint: 'Invoice',
            testableCondition: 'Throws DomainError.',
            requirementRevisionIds: ['reqrev-1' as never]
          }
        ],
        ownershipAndTransactionBoundaries: []
      },
      layerArchitecture: {
        layers: [
          {
            layer: 'domain',
            responsibilities: ['Pure domain logic'],
            allowedDependencies: [],
            forbiddenDependencies: ['infrastructure', 'presentation']
          }
        ],
        applicationPorts: [],
        compositionRoots: [],
        packageModuleDirection: {
          allowedDirections: ['presentation -> application -> domain'],
          forbiddenDirections: ['domain -> infrastructure']
        },
        dependencyRestrictions: [
          {
            restrictionKey: 'domain-purity',
            rule: 'Domain has no infrastructure imports.',
            policyRuleKeys: ['dependency-direction'],
            deterministicCheckable: true
          }
        ]
      },
      testStrategy: {
        unit: ['Domain invariant tests'],
        contract: ['Repository contract tests'],
        integration: ['API tests'],
        boundaryCheck: ['dependency-cruiser'],
        adversarialAndRegression: ['Invalid state tests']
      },
      adrDrafts: [
        {
          adrKey: 'ADR-001',
          title: 'Adopt modular monolith',
          status: 'proposed',
          context: 'Single deployable.',
          decision: 'Modular monolith.',
          consequences: ['Simple ops'],
          materiality: 'material',
          policyRuleKeys: ['dependency-direction'],
          requirementRevisionIds: ['reqrev-1' as never],
          requiresFounderApproval: true
        }
      ],
      bootstrapSpecification: {
        applicable: true,
        onboardingGuideReference: 'docs/onboarding-a-repository.md',
        planningOnlyDisclaimer: 'PLANNING-ONLY — NOT EXECUTION-READY',
        checklistItems: [
          {
            stepId: 'op-step-1-workspace-lockfile',
            order: 1,
            title: 'Initialize workspace',
            instructions: 'Run pnpm init and commit pnpm-lock.yaml.',
            onboardingGuideSection: 'docs/onboarding-a-repository.md#workspace',
            verificationExpectation: 'Lockfile committed.',
            executionOwner: 'operator-manual-outside-studio',
            executableInSdlcGraph: false
          }
        ],
        evidenceLimitations: 'Snapshots observe committed files only.'
      },
      foundationWorkPlan: {
        operatorPreAdmissionGate: {
          checklistStepIds: ['op-step-1-workspace-lockfile'],
          executableInSdlcGraph: false,
          note: 'Manual operator steps only.'
        },
        executableFoundationStories: [
          {
            storyKey: 'story-1',
            title: 'Implement billing domain',
            intent: 'Build Invoice entity and invariants.',
            boundedContextKey: 'billing',
            layerScope: ['domain'],
            prerequisites: [],
            requiredPolicyRuleKeys: ['dependency-direction'],
            requiredInvariantIds: ['inv-1'],
            acceptanceCriteriaSeeds: ['Unit tests pass.'],
            postSeedOnly: true
          }
        ]
      },
      createdBy: 'actor-1',
      createdAt: NOW
    });
  }

  function makeSeedEvidence(id: string, commitSha: string, snapshotId: string, recordedAt = NOW) {
    return createGreenfieldSeedEvidence({
      id: createGreenfieldSeedEvidenceId(id),
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      observedFacts: {
        repositoryId: 'repo-1',
        repositorySlug: 'repo-green',
        repositorySnapshotId: snapshotId,
        commitSha,
        manifestDigest: SHA256_A,
        observedFiles: [
          'package.json',
          'pnpm-lock.yaml',
          '.dependency-cruiser.cjs',
          '.ai-orchestrator.json'
        ],
        observedLockfilePresent: true,
        observedTestFilePresent: true,
        observedBoundaryConfigPresent: true
      },
      gateRunEvidence: {
        build: { command: 'pnpm build', passed: true, executedAt: NOW, summary: 'Build passed' },
        lint: { command: 'pnpm lint', passed: true, executedAt: NOW, summary: 'Lint passed' },
        typecheck: {
          command: 'pnpm typecheck',
          passed: true,
          executedAt: NOW,
          summary: 'Typecheck passed'
        },
        test: {
          command: 'pnpm test',
          passed: true,
          executedAt: NOW,
          summary: '3 tests passed',
          executedTestCount: 3
        },
        boundaryCheck: {
          command: 'pnpm boundaries',
          passed: true,
          executedAt: NOW,
          summary: 'Boundaries passed'
        },
        boundaryViolationSmokeTest: {
          deliberateViolationCommand: 'pnpm boundaries',
          deliberateViolationFailedAsExpected: true,
          restoredSeedPassed: true,
          summary: 'Verified boundary violation failed then restored seed passed'
        }
      },
      operatorAttestation: {
        attestedBy: 'founder-1',
        actorType: 'human',
        attestedAt: NOW,
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'ci / verify',
        branchProtectionConfigured: true,
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true
      },
      evidenceLimitations: 'External CI/branch protection attested by operator.',
      recordedAt
    });
  }

  async function runFoundationAndSeedContractTests(
    repo: IEpicCompilationRepository,
    jobRepo: PostgresBackgroundJobRepository | FilesystemBackgroundJobRepository
  ) {
    const SHA1_A = 'a'.repeat(40);
    const SHA1_B = 'b'.repeat(40);

    await seedCandidate(repo);

    // 1. Architecture foundation revisions: append-only history, supersession, approval, product isolation
    const fRev1 = makeFoundationRevision('eafrev-1', 1);
    await repo.createArchitectureFoundationRevision(fRev1);

    const fRev2 = makeFoundationRevision('eafrev-2', 2, 'eafrev-1');
    await repo.createArchitectureFoundationRevision(fRev2);

    const fLatest = await repo.getLatestArchitectureFoundationRevision(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(fLatest?.id).toBe('eafrev-2');
    expect(fLatest?.revisionNumber).toBe(2);

    const fHistory = await repo.listArchitectureFoundationRevisions(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(fHistory.map((r) => r.id)).toEqual(['eafrev-2', 'eafrev-1']);
    expect(fHistory[1]?.status).toBe('SUPERSEDED');

    // Product isolation
    expect(
      await repo.getLatestArchitectureFoundationRevision(
        'cand-1' as never,
        'prod-other' as ProductId
      )
    ).toBeUndefined();
    expect(
      await repo.getArchitectureFoundationRevision('eafrev-2' as never, 'prod-other' as ProductId)
    ).toBeUndefined();

    // Approval & double-approval rejection
    const approvedFRev2 = createEpicArchitectureFoundationRevision({
      ...fRev2,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-foundation',
      approvalRecord: {
        approvedBy: 'founder-1' as never,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved greenfield foundation',
        pinnedFoundationContentDigest: fRev2.foundationContentDigest
      }
    });
    await repo.approveArchitectureFoundationRevision({
      revisionId: fRev2.id,
      productId: 'prod-1' as ProductId,
      updatedRevision: approvedFRev2
    });
    const fetchedApproved = await repo.getArchitectureFoundationRevision(
      fRev2.id,
      'prod-1' as ProductId
    );
    expect(fetchedApproved?.status).toBe('APPROVED');
    expect(fetchedApproved?.approvalRecord?.rationale).toBe('Approved greenfield foundation');

    await expect(
      repo.approveArchitectureFoundationRevision({
        revisionId: fRev2.id,
        productId: 'prod-1' as ProductId,
        updatedRevision: approvedFRev2
      })
    ).rejects.toThrow(/cannot be approved/);

    // 2. GreenfieldSeedEvidence persistence + product isolation
    const seed1 = makeSeedEvidence(
      'gfseed-1',
      SHA1_A,
      'rsnap-1',
      createInstant('2026-12-22T12:00:00.000Z')
    );
    const seed2 = makeSeedEvidence(
      'gfseed-2',
      SHA1_B,
      'rsnap-2',
      createInstant('2026-12-22T12:05:00.000Z')
    );
    await repo.recordGreenfieldSeedEvidence(seed1);
    await repo.recordGreenfieldSeedEvidence(seed2);

    const latestSeed = await repo.getLatestGreenfieldSeedEvidence({
      candidateId: 'cand-1' as never,
      productId: 'prod-1' as ProductId,
      repositoryId: 'repo-1' as never
    });
    expect(latestSeed?.id).toBe('gfseed-2');
    expect(latestSeed?.observedFacts.commitSha).toBe(SHA1_B);

    const allSeeds = await repo.listGreenfieldSeedEvidence(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(allSeeds).toHaveLength(2);
    expect(
      await repo.listGreenfieldSeedEvidence('cand-1' as never, 'prod-other' as ProductId)
    ).toHaveLength(0);

    // 3. Greenfield-seeded target round-trip
    const seededManifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        architectureOrigin: 'greenfield-seeded',
        repositoryId: 'repo-1' as never,
        repositorySlug: 'repo-green',
        commitSha: SHA1_B,
        repositorySnapshotId: 'rsnap-2' as never,
        repositorySnapshotManifestDigest: SHA256_A,
        verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
          seedEvidenceId: seed2.id,
          seedEvidenceDigest: seed2.seedEvidenceDigest,
          repositoryId: 'repo-1',
          repositorySnapshotId: 'rsnap-2',
          commitSha: SHA1_B,
          manifestDigest: SHA256_A,
          attestedBy: 'founder-1',
          attestedAt: NOW,
          verificationSummary: 'Seeded at commit b'
        })
      }),
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      designBranch: { mode: 'no-design', required: false }
    });
    const claimed = await jobRepo.claimNextQueuedJob({
      workerId: 'worker-test',
      attemptId: 'att-1' as never,
      now: NOW,
      leaseExpiresAt: '2026-12-22T12:05:00.000Z' as never
    });
    expect(claimed?.id).toBe('job-1');
    await jobRepo.transitionJobToWaiting({
      waitingStatus: 'waiting-for-bootstrap-evidence',
      jobId: 'job-1' as never,
      productId: 'prod-1' as ProductId,
      attemptId: 'att-1' as never,
      workerId: 'worker-test',
      now: NOW,
      progress: {
        currentStageKey: 'resolve-architecture-and-foundation',
        currentStageLabel: 'Resolve Architecture & Foundation',
        completedStages: 1,
        totalStages: 7,
        percent: 14,
        message: 'Waiting for bootstrap evidence',
        updatedAt: NOW
      },
      waitingReason: 'Waiting for seed evidence'
    });

    const candBefore = await repo.getCandidate('cand-1' as never, 'prod-1' as ProductId);
    const inv = computeSelectiveStageInvalidation(
      candBefore!.inputManifest.stageInputDigests,
      seededManifest.stageInputDigests
    );
    const seededReadiness = evaluateEpicCompilationReadiness({
      inputManifest: seededManifest,
      evaluatedAt: NOW
    });
    await repo.applyRefreshAndSelectiveInvalidationAtomic({
      candidateId: 'cand-1' as never,
      productId: 'prod-1' as ProductId,
      actorId: 'actor-1' as never,
      nextManifest: seededManifest,
      invalidatedStages: inv.invalidatedStages,
      invalidationReasons: inv.invalidationReasons,
      nextReadiness: seededReadiness,
      updatedJobManifest: claimed!.inputManifest,
      rationale: 'Reconcile greenfield seed evidence',
      now: NOW
    });
    const loadedSeeded = await repo.getCandidate('cand-1' as never, 'prod-1' as ProductId);
    expect(loadedSeeded?.inputManifest.target.mode).toBe('registered-execution');
    if (loadedSeeded?.inputManifest.target.mode === 'registered-execution') {
      expect(loadedSeeded.inputManifest.target.architectureOrigin).toBe('greenfield-seeded');
      expect(loadedSeeded.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId).toBe(
        seed2.id
      );
    }
  }

  it('satisfies architecture foundation & seed evidence persistence contract on Postgres (PGlite) with backup/restore', async () => {
    const db = new PGliteDatabaseClient();
    cleanups.push(() => db.close());
    await new SchemaMigrationRunner({ db }).migrate();

    const objectStore = new InMemoryObjectStore();
    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
    await reqRepo.saveProduct(
      createProduct({
        id: 'prod-1',
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );

    const jobRepo = new PostgresBackgroundJobRepository(db);
    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
    await runFoundationAndSeedContractTests(repo, jobRepo);

    // Verify BackupService + RestoreService round-trip preserves foundation revisions, seed evidence, and greenfield-seeded target
    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-foundation-backup-'));
    cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));

    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
    await backupService.createBackup();

    const restoreDb = new PGliteDatabaseClient();
    cleanups.push(() => restoreDb.close());
    await new SchemaMigrationRunner({ db: restoreDb }).migrate();
    const restoreObjectStore = new InMemoryObjectStore();
    const restoreRepo = new PostgresRequirementsRepository({
      db: restoreDb,
      objectStore: restoreObjectStore
    });
    const restoreService = new RestoreService({
      db: restoreDb,
      objectStore: restoreObjectStore,
      backupDir,
      repo: restoreRepo
    });
    await restoreService.restore();

    const restoredRepo = new PostgresEpicCompilationRepository(
      restoreDb,
      new PostgresBackgroundJobRepository(restoreDb)
    );
    const restoredFoundations = await restoredRepo.listArchitectureFoundationRevisions(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restoredFoundations.map((r) => r.id)).toEqual(['eafrev-2', 'eafrev-1']);
    expect(restoredFoundations[0]?.status).toBe('APPROVED');

    const restoredSeeds = await restoredRepo.listGreenfieldSeedEvidence(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restoredSeeds).toHaveLength(2);

    const restoredSeededCandidate = await restoredRepo.getCandidate(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restoredSeededCandidate?.inputManifest.target.mode).toBe('registered-execution');
    if (restoredSeededCandidate?.inputManifest.target.mode === 'registered-execution') {
      expect(restoredSeededCandidate.inputManifest.target.architectureOrigin).toBe(
        'greenfield-seeded'
      );
      expect(
        restoredSeededCandidate.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId
      ).toBe('gfseed-2');
    }
  });

  it('satisfies architecture foundation & seed evidence persistence contract on Filesystem', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-foundation-fs-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    await runFoundationAndSeedContractTests(repo, jobRepo);
  });

  async function runSharedSolutionDesignContractTests(
    repo: IEpicCompilationRepository,
    jobRepo: IBackgroundJobRepository
  ) {
    const manifest = createEpicCompilationInputManifest({
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      originKind: 'roadmap-epic',
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'acme-greenfield'
      }),
      designBranch: { mode: 'no-design', required: false }
    });
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });
    const job = createBackgroundJob({
      id: 'job-ssd-1' as never,
      kind: 'epic-compilation',
      scope: {
        kind: 'initiative',
        productId: createProductId('prod-1'),
        initiativeId: createInitiativeId('init-1')
      },
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope: {
          kind: 'initiative',
          productId: createProductId('prod-1'),
          initiativeId: createInitiativeId('init-1')
        },
        inputDigest: manifest.inputDigest,
        parametersSummary: 'Test SSD',
        epicCompilationConfig: {
          candidateId: 'cand-1',
          targetMode: 'greenfield-planning-only',
          designBranchMode: 'no-design'
        }
      }),
      totalStages: 7,
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: 'cand-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateVersion: 1,
      jobId: job.id,
      inputManifest: manifest,
      readiness,
      createdBy: 'actor-1',
      createdAt: NOW
    });
    await repo.createCandidateAndJobAtomic({ candidate, job });
    await expect(jobRepo.getJob(job.id, 'prod-1' as ProductId)).resolves.toBeDefined();

    const makeSsdParams = (revisionNumber: number, supersedesRevisionId?: string) => ({
      id: `ssdrev-${revisionNumber}`,
      designId: 'ssd-1',
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      revisionNumber,
      ...(supersedesRevisionId ? { supersedesRevisionId } : {}),
      status: 'READY_FOR_APPROVAL' as const,
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        policyId: 'pol-1',
        policyRevisionId: 'pol-rev-1',
        policyRevisionNumber: 1,
        policyDigest: SHA256_A,
        effectivePolicyDigest: SHA256_B,
        policyProfileKind: 'lightweight-layered' as const,
        appliedExceptionRefs: [],
        architectureFoundationRevisionId: 'eaf-rev-1' as never,
        architectureFoundationContentDigest: SHA256_A,
        architectureFoundationPlanningMode: 'greenfield-foundation' as const,
        architectureFoundationModelingProfile: 'lightweight-crud-layered' as const,
        pinnedEngineeringDecisions: [],
        pinnedPolicyConstraints: [],
        pinnedSourceRevisions: [],
        targetContext: {
          kind: 'declared-unseeded-empty' as const,
          prospectiveRepositorySlug: 'acme-greenfield'
        },
        pinnedDesignArtifacts: {}
      },
      rationaleSummary: `Shared solution design rev ${revisionNumber}`,
      sharedBoundaries: [
        {
          boundaryKey: 'core',
          name: 'Core',
          responsibility: 'Core rules',
          dependencyDirectionRules: ['Core is independent'],
          allowedCrossContextContracts: [],
          portsAndCompositionRoots: [],
          applicableInvariants: [],
          policyRuleKeys: [],
          observedRepoRefs: [],
          rationale: 'Lightweight'
        }
      ],
      integrationContracts: [],
      migrationConstraints: [],
      securityConstraints: [],
      uiDesignConstraints: {
        applicable: false,
        notApplicableRationale: 'Backend only',
        implementationOwner: 'target-repository' as const,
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
      deferredToSdlc: ['File layout'],
      createdAt: NOW,
      createdBy: 'actor-1'
    });

    const rev1 = createEpicSharedSolutionDesignRevision(makeSsdParams(1));
    await repo.createSharedSolutionDesignRevision(rev1);

    const rev2 = createEpicSharedSolutionDesignRevision(makeSsdParams(2, rev1.id));
    await repo.createSharedSolutionDesignRevision(rev2);

    const list = await repo.listSharedSolutionDesignRevisions(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(list.map((r) => r.id)).toEqual(['ssdrev-2', 'ssdrev-1']);
    expect(list[1]?.status).toBe('SUPERSEDED');
    expect(list[1]?.supersededByRevisionId).toBe('ssdrev-2');

    // Cross-product isolation
    expect(
      await repo.getLatestSharedSolutionDesignRevision('cand-1' as never, 'prod-other' as ProductId)
    ).toBeUndefined();

    const approved = createEpicSharedSolutionDesignRevision({
      ...makeSsdParams(2, rev1.id),
      status: 'APPROVED',
      authorityClassification: 'founder-approved-shared-design',
      approvalRecord: {
        approvedBy: 'human-1',
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Founder approved',
        pinnedContentDigest: rev2.contentDigest
      }
    });
    await repo.approveSharedSolutionDesignRevision({
      revisionId: rev2.id,
      productId: 'prod-1' as ProductId,
      updatedRevision: approved
    });

    const fetched = await repo.getSharedSolutionDesignRevision(rev2.id, 'prod-1' as ProductId);
    expect(fetched?.status).toBe('APPROVED');

    await expect(
      repo.approveSharedSolutionDesignRevision({
        revisionId: rev2.id,
        productId: 'prod-1' as ProductId,
        updatedRevision: approved
      })
    ).rejects.toThrow(/cannot be approved/);
  }

  it('satisfies shared solution design persistence contract + backup/restore on Postgres (PGlite)', async () => {
    const db = new PGliteDatabaseClient();
    cleanups.push(() => db.close());
    await new SchemaMigrationRunner({ db }).migrate();

    const objectStore = new InMemoryObjectStore();
    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
    await reqRepo.saveProduct(
      createProduct({
        id: 'prod-1',
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );

    const jobRepo = new PostgresBackgroundJobRepository(db);
    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
    await runSharedSolutionDesignContractTests(repo, jobRepo);

    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-ssd-backup-'));
    cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));

    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
    await backupService.createBackup();

    const restoreDb = new PGliteDatabaseClient();
    cleanups.push(() => restoreDb.close());
    await new SchemaMigrationRunner({ db: restoreDb }).migrate();
    const restoreObjectStore = new InMemoryObjectStore();
    const restoreRepo = new PostgresRequirementsRepository({
      db: restoreDb,
      objectStore: restoreObjectStore
    });
    const restoreService = new RestoreService({
      db: restoreDb,
      objectStore: restoreObjectStore,
      backupDir,
      repo: restoreRepo
    });
    await restoreService.restore();

    const restoredRepo = new PostgresEpicCompilationRepository(
      restoreDb,
      new PostgresBackgroundJobRepository(restoreDb)
    );
    const restored = await restoredRepo.listSharedSolutionDesignRevisions(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restored.map((r) => r.id)).toEqual(['ssdrev-2', 'ssdrev-1']);
    expect(restored[0]?.status).toBe('APPROVED');
  });

  it('satisfies shared solution design persistence contract on Filesystem', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-ssd-fs-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    await runSharedSolutionDesignContractTests(repo, jobRepo);
  });

  async function runIndependentReviewContractTests(repo: IEpicCompilationRepository) {
    const manifest = createEpicCompilationInputManifest({
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      originKind: 'roadmap-epic',
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'acme-greenfield'
      }),
      designBranch: { mode: 'no-design', required: false }
    });
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });
    const job = createBackgroundJob({
      id: 'job-eir-1' as never,
      kind: 'epic-compilation',
      totalStages: 7,
      scope: createInitiativeScope('prod-1', 'init-1'),
      idempotencyKey: 'idem-eir-1' as never,
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope: createInitiativeScope('prod-1', 'init-1'),
        parametersSummary: 'test',
        inputDigest: SHA256_A
      }),
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });
    const candidate = createEpicCompilationCandidate({
      id: 'cand-1',
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      candidateVersion: 1,
      jobId: job.id,
      inputManifest: manifest,
      readiness,
      createdBy: 'actor-1',
      createdAt: NOW
    });
    await repo.createCandidateAndJobAtomic({ candidate, job });

    const rev1Id = createEpicStorySetRevisionId('essr-1');
    const rev2Id = createEpicStorySetRevisionId('essr-2');
    const review1 = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-1'),
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      candidateId: candidate.id,
      scope: createInitiativeScope('prod-1', 'init-1'),
      reviewNumber: 1,
      idempotencyKey: 'idem-rev-1',
      storySetId: createEpicStorySetId('ess-1'),
      storySetRevisionId: rev1Id,
      storySetContentDigest: SHA256_A,
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        inScopeRequirementRevisionIds: ['reqrev-1' as never],
        designBranchMode: 'no-design',
        designRequired: false
      },
      initialAttempt: {
        attemptId: 'era-1',
        freshInvocationMarker: 'marker-1',
        executedAt: NOW
      },
      initialFindings: [
        {
          category: 'scope-creep',
          origin: 'deterministic-structural',
          visualEvidenceMode: 'deterministic-check',
          ruleCode: 'DET_SCOPE_CREEP',
          severity: 'blocking',
          materiality: 'minor',
          remediationEligibility: 'auto-remediable-in-scope',
          title: 'Code block in story',
          description: 'Remove code block',
          evidence: [],
          targetSliceKeys: ['slice-1'],
          recommendedAction: 'Strip code block',
          attemptNumber: 1
        }
      ],
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });

    await repo.createIndependentReview(review1);
    const fetched = await repo.getIndependentReview(review1.id, 'prod-1' as ProductId);
    expect(fetched?.id).toBe(review1.id);

    // Product-scoping: querying with another productId returns undefined
    const wrongProduct = await repo.getIndependentReview(review1.id, 'prod-other' as ProductId);
    expect(wrongProduct).toBeUndefined();

    const byIdem = await repo.findIndependentReviewByIdempotencyKey(
      candidate.id,
      'prod-1' as ProductId,
      'idem-rev-1'
    );
    expect(byIdem?.id).toBe(review1.id);

    // Unique constraint: duplicate (candidateId, reviewNumber) is rejected
    const duplicateNumReview = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-dup-num'),
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      candidateId: candidate.id,
      scope: createInitiativeScope('prod-1', 'init-1'),
      reviewNumber: 1,
      storySetId: createEpicStorySetId('ess-1'),
      storySetRevisionId: rev1Id,
      storySetContentDigest: SHA256_A,
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        inScopeRequirementRevisionIds: ['reqrev-1' as never],
        designBranchMode: 'no-design',
        designRequired: false
      },
      initialAttempt: {
        attemptId: 'era-dup-1',
        freshInvocationMarker: 'marker-dup-1',
        executedAt: NOW
      },
      initialFindings: [],
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });
    await expect(repo.createIndependentReview(duplicateNumReview)).rejects.toThrow();

    const updated = recordRemediationAndReReview({
      review: review1,
      remediation: {
        remediationAttemptId: 'erem-1',
        sourceStorySetRevisionId: rev1Id,
        targetStorySetRevisionId: rev2Id,
        targetStorySetContentDigest: SHA256_B,
        targetedFindingFingerprints: [review1.findings[0]!.fingerprint],
        operations: [
          {
            operationKind: 'strip-scope-creep',
            targetSliceKey: 'slice-1',
            targetStoryId: 'story-1' as never,
            description: 'Removed code block',
            findingFingerprints: [review1.findings[0]!.fingerprint]
          }
        ],
        executedAt: NOW
      },
      reReview: {
        attemptId: 'era-2',
        freshInvocationMarker: 'marker-2',
        executedAt: NOW,
        findings: []
      },
      convergenceDecision: {
        status: 'PASSED',
        convergenceStatus: 'converged'
      }
    });
    await repo.updateIndependentReview({
      reviewId: review1.id,
      productId: 'prod-1' as ProductId,
      updatedReview: updated
    });

    // Matches both initial and final storySetRevisionId + reviewInputDigest
    const byInitialDigest = await repo.findIndependentReviewByInputDigest(
      candidate.id,
      'prod-1' as ProductId,
      rev1Id,
      review1.initialReviewInputDigest
    );
    expect(byInitialDigest?.id).toBe(review1.id);

    const byFinalDigest = await repo.findIndependentReviewByInputDigest(
      candidate.id,
      'prod-1' as ProductId,
      rev2Id,
      updated.finalReviewInputDigest
    );
    expect(byFinalDigest?.id).toBe(review1.id);

    const latest = await repo.getLatestIndependentReview(candidate.id, 'prod-1' as ProductId);
    expect(latest?.status).toBe('PASSED');
    expect(latest?.finalStorySetRevisionId).toBe(rev2Id);

    const listed = await repo.listIndependentReviews(candidate.id, 'prod-1' as ProductId);
    expect(listed).toHaveLength(1);
  }

  it('satisfies independent review persistence contract + backup/restore on Postgres (PGlite)', async () => {
    const db = new PGliteDatabaseClient();
    cleanups.push(() => db.close());
    await new SchemaMigrationRunner({ db }).migrate();

    const objectStore = new InMemoryObjectStore();
    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
    await reqRepo.saveProduct(
      createProduct({
        id: 'prod-1',
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: 'init-1',
        productId: 'prod-1',
        slug: 'init-1',
        name: 'Initiative 1',
        createdBy: 'actor-1',
        createdAt: NOW
      })
    );

    const jobRepo = new PostgresBackgroundJobRepository(db);
    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
    await runIndependentReviewContractTests(repo);

    // Postgres partial unique index: duplicate (candidateId, idempotencyKey) is rejected
    const duplicateIdemReview = createEpicIndependentReview({
      id: createEpicIndependentReviewId('eir-dup-idem'),
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      candidateId: 'cand-1' as never,
      scope: createInitiativeScope('prod-1', 'init-1'),
      reviewNumber: 99,
      idempotencyKey: 'idem-rev-1',
      storySetId: createEpicStorySetId('ess-1'),
      storySetRevisionId: createEpicStorySetRevisionId('essr-1'),
      storySetContentDigest: SHA256_A,
      pinnedInputs: {
        approvedBaselineId: 'base-1' as never,
        approvedBaselineDigest: SHA256_A,
        inScopeRequirementRevisionIds: ['reqrev-1' as never],
        designBranchMode: 'no-design',
        designRequired: false
      },
      initialAttempt: {
        attemptId: 'era-dup-2',
        freshInvocationMarker: 'marker-dup-2',
        executedAt: NOW
      },
      initialFindings: [],
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });
    await expect(repo.createIndependentReview(duplicateIdemReview)).rejects.toThrow();

    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-eir-backup-'));
    cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));

    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
    await backupService.createBackup();

    const restoreDb = new PGliteDatabaseClient();
    cleanups.push(() => restoreDb.close());
    await new SchemaMigrationRunner({ db: restoreDb }).migrate();
    const restoreObjectStore = new InMemoryObjectStore();
    const restoreRepo = new PostgresRequirementsRepository({
      db: restoreDb,
      objectStore: restoreObjectStore
    });
    const restoreService = new RestoreService({
      db: restoreDb,
      objectStore: restoreObjectStore,
      backupDir,
      repo: restoreRepo
    });
    await restoreService.restore();

    const restoredRepo = new PostgresEpicCompilationRepository(
      restoreDb,
      new PostgresBackgroundJobRepository(restoreDb)
    );
    const restored = await restoredRepo.listIndependentReviews(
      'cand-1' as never,
      'prod-1' as ProductId
    );
    expect(restored).toHaveLength(1);
    expect(restored[0]?.status).toBe('PASSED');
    expect(restored[0]?.finalStorySetRevisionId).toBe('essr-2');
  });

  it('satisfies independent review persistence contract on Filesystem', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-eir-fs-'));
    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));

    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    await runIndependentReviewContractTests(repo);
  });
});
