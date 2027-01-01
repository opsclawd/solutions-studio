import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createAuthenticatedActor,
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
  createRepositorySnapshotId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createStory,
  createStoryId,
  EpicCompilationCandidateNotFoundError
} from '@solutions-studio/domain';
import { ForbiddenError } from '../../../src/application/ports/identity/index.js';
import { PreviewSdlcGitHubIssuesUseCase } from '../../../src/application/use-cases/epic-compilation/PreviewSdlcGitHubIssuesUseCase.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const PRODUCT_ID = createProductId('prod-148-uc');
const INITIATIVE_ID = createInitiativeId('init-148-uc');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);

const AUTHORIZED_ACTOR = createAuthenticatedActor({
  id: 'actor-founder',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['backlog:export']
});

const UNAUTHORIZED_ACTOR = createAuthenticatedActor({
  id: 'actor-viewer',
  name: 'Viewer',
  actorType: 'human',
  capabilities: []
});

describe('PreviewSdlcGitHubIssuesUseCase (#148)', () => {
  let tmpDir: string;
  let reqRepo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  const authz = new DefaultAuthorizationPolicy();

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-148-uc-'));
    reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);

    await reqRepo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Product 148',
        slug: 'product-148',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Initiative 148',
        slug: 'initiative-148',
        createdBy: 'actor-founder',
        createdAt: NOW
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('enforces authorization and product/initiative scope isolation', async () => {
    const useCase = new PreviewSdlcGitHubIssuesUseCase(epicRepo, reqRepo, authz);
    const candidateId = createEpicCompilationCandidateId('cand-missing');

    await expect(
      useCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId,
        actor: UNAUTHORIZED_ACTOR
      })
    ).rejects.toThrow(ForbiddenError);

    await expect(
      useCase.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId,
        actor: AUTHORIZED_ACTOR
      })
    ).rejects.toThrow(EpicCompilationCandidateNotFoundError);
  });

  it('renders read-only SDLC issue preview with prerequisite mapping and privacy summary', async () => {
    const reqId = createRequirementId('REQ-148');
    const reqRevId = createRequirementRevisionId('REQ-148-R1');
    const baselineId = createRequirementsBaselineId('BASE-148');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: reqId,
      revision: 1,
      category: 'business-rule',
      origin: 'ASSUMED',
      statement: 'Users must verify MFA with TOTP.',
      rationale: 'Security',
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
      title: 'Foundation Auth',
      narrative: {
        role: 'engineer',
        feature: 'TOTP domain module',
        benefit: 'enable MFA'
      },
      requirementRevisionIds: [reqRevId],
      scenarios: [
        {
          title: 'Verify',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'secret' },
            { keyword: 'When', text: 'code' },
            { keyword: 'Then', text: 'ok' }
          ]
        }
      ],
      acceptanceCriteria: ['TOTP verification is deterministic'],
      gherkinText: 'Feature: Auth\nScenario: Verify\nGiven secret\nWhen code\nThen ok',
      scope: SCOPE,
      richSpecification: {
        objective: 'Implement TOTP domain module.',
        inScope: ['TOTP'],
        outOfScope: ['SMS'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Reject invalid codes.',
            sourceRefIds: [reqRevId],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'Valid code succeeds.',
            verificationMethod: 'Unit test',
            requirementRevisionIds: [reqRevId]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'validation',
            trigger: 'Invalid code',
            expectedOutcome: 'Rejected',
            requirementRevisionIds: [reqRevId]
          }
        ],
        prerequisiteLinks: []
      }
    });

    await reqRepo.saveStory({
      ...story1,
      projectionId: 'proj-148',
      metadata: {
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: {
          baselineId,
          requirementRevisionIds: [reqRevId]
        },
        configuredExecution: {
          provider: 'test',
          artifactType: 'story'
        },
        measuredVerification: {
          repairsNeeded: 0,
          attemptCount: 1,
          contentHash: DIGEST_A,
          verifiedAt: NOW
        }
      }
    });

    const candidate = createEpicCompilationCandidate({
      id: createEpicCompilationCandidateId('cand-148'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: 'job-148',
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
        isPlanningDownloadable: true,
        canApproveForExecution: true,
        blockers: [],
        evaluatedAt: NOW
      },
      createdAt: NOW,
      createdBy: createActorId('actor-founder')
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-148'),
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

    const useCase = new PreviewSdlcGitHubIssuesUseCase(epicRepo, reqRepo, authz);
    const result = await useCase.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: candidate.id,
      actor: AUTHORIZED_ACTOR,
      mode: 'preview',
      trackingIssueNumber: 115
    });

    expect(result.targetContainer).toBe('opsclawd/solutions-studio');
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.storyId).toBe('STORY-01');
    expect(result.issues[0]!.isRenderableForExport).toBe(true);
    expect(result.issues[0]!.body).toContain('Tracking issue #115 (not an execution dependency).');
  });

  it('propagates layer-scoped stack constraints from Architecture Foundation into downstream presentation issues (#246)', async () => {
    const reqRevId = createRequirementRevisionId('req-rev-246');
    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: createRequirementId('req-246'),
      revision: 1,
      statement: 'Render operator dashboard UI.',
      category: 'business-rule',
      origin: 'ASSUMED',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope: SCOPE
    });
    await reqRepo.saveRequirementRevision(reqRev);
    const baseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('base-246'),
      requirements: [reqRev],
      policyConstraints: [],
      createdBy: createReviewerId('actor-founder'),
      createdAt: NOW,
      scope: SCOPE
    });
    await reqRepo.saveRequirementsBaseline(baseline);

    const uiStory = createStory({
      id: createStoryId('STORY-02'),
      baselineId: baseline.id,
      title: 'Operator Dashboard UI',
      narrative: {
        role: 'operator',
        feature: 'dashboard UI',
        benefit: 'view operations'
      },
      requirementRevisionIds: [reqRevId],
      scenarios: [
        {
          title: 'View dashboard',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'apps/web is running' },
            { keyword: 'When', text: 'operator opens /' },
            { keyword: 'Then', text: 'dashboard renders' }
          ]
        }
      ],
      acceptanceCriteria: ['Dashboard renders'],
      gherkinText: 'Feature: Dashboard\nScenario: View\nGiven running\nWhen open\nThen renders',
      scope: SCOPE,
      richSpecification: {
        objective: 'Render operator dashboard.',
        inScope: ['Dashboard page'],
        outOfScope: ['Backend migrations'],
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Render in apps/web.',
            sourceRefIds: [reqRevId],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'Dashboard renders.',
            verificationMethod: 'Playwright test',
            requirementRevisionIds: [reqRevId]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'error-handling',
            trigger: 'API error',
            expectedOutcome: 'Shows error banner',
            requirementRevisionIds: [reqRevId]
          }
        ],
        prerequisiteLinks: [],
        architectureAc: {
          policyRevisionId: 'pol-rev-1' as never,
          policyDigest: DIGEST_A,
          layerScope: ['presentation'],
          requiredInvariantIds: [],
          allowedInteractionContractKeys: [],
          adrKeys: [],
          appliedExceptionRefs: [],
          normativeRules: [],
          verificationCommandsOrTests: [],
          storyAdditionalWork: []
        }
      }
    });

    await reqRepo.saveStory({
      ...uiStory,
      projectionId: 'proj-246',
      metadata: {
        baselineId: baseline.id,
        requirementRevisionIds: [reqRevId],
        artifactType: 'story',
        declaredProvenance: { baselineId: baseline.id, requirementRevisionIds: [reqRevId] },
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
      id: createEpicCompilationCandidateId('cand-246'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateVersion: 1,
      jobId: 'job-246',
      inputManifest: createEpicCompilationInputManifest({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        originKind: 'roadmap-epic',
        approvedBaselineId: baseline.id,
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
        isPlanningDownloadable: true,
        canApproveForExecution: true,
        blockers: [],
        evaluatedAt: NOW
      },
      createdAt: NOW,
      createdBy: createActorId('actor-founder')
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-246'),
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

    await epicRepo.createArchitectureFoundationRevision({
      id: 'found-rev-246' as never,
      foundationId: 'found-246' as never,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: candidate.id,
      revisionNumber: 1,
      status: 'APPROVED',
      planningMode: 'brownfield-delta',
      pinnedInputs: {
        policyId: 'pol-1',
        policyRevisionId: 'pol-rev-1',
        policyRevisionNumber: 1,
        policyDigest: DIGEST_A,
        effectivePolicyDigest: DIGEST_A,
        policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
        appliedExceptionRefs: [],
        approvedBaselineId: baseline.id,
        approvedBaselineDigest: DIGEST_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        targetContext: {
          targetMode: 'registered-execution',
          targetStatus: 'pinned-verified',
          architectureOrigin: 'brownfield',
          repoEvidenceState: 'verified-snapshot',
          repositoryId: createRegisteredRepositoryId('repo-1'),
          repositorySlug: 'opsclawd/solutions-studio',
          repositorySnapshotId: createRepositorySnapshotId('snap-1'),
          commitSha: COMMIT_SHA,
          repositorySnapshotManifestDigest: DIGEST_A
        }
      },
      modelingProfile: 'pragmatic-ddd-clean-architecture',
      modelingSizingRationale: 'Clean layered architecture.',
      authorityClassification: 'founder-approved-foundation',
      rationaleSummary: 'Foundation',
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
      testStrategy: {
        unit: ['vitest'],
        contract: ['vitest'],
        integration: ['pglite'],
        boundaryCheck: ['pnpm boundaries'],
        adversarialAndRegression: ['vitest']
      },
      domainModelDigest: DIGEST_A,
      adrBundleDigest: DIGEST_A,
      bootstrapSpecDigest: DIGEST_A,
      layerArchitecture: {
        layers: [],
        applicationPorts: [],
        compositionRoots: [],
        packageModuleDirection: {
          allowedDirections: [],
          forbiddenDirections: []
        },
        dependencyRestrictions: []
      },
      technologyChoices: [
        {
          choiceKey: 'framework-web',
          category: 'framework',
          selection: 'Next.js App Router + Tailwind CSS in apps/web',
          rationale: 'Mandated web UI stack.',
          materiality: 'advisory',
          alignedWithPolicy: true,
          requiresFounderApproval: false,
          policyRuleKeys: []
        },
        {
          choiceKey: 'storage-db',
          category: 'storage',
          selection: 'PostgreSQL + Prisma',
          rationale: 'Mandated persistence stack.',
          materiality: 'advisory',
          alignedWithPolicy: true,
          requiresFounderApproval: false,
          policyRuleKeys: []
        }
      ],
      adrDrafts: [],
      bootstrapSpecification: {
        applicable: true,
        onboardingGuideReference: 'docs/onboarding.md',
        planningOnlyDisclaimer: 'Planning only',
        checklistItems: [],
        evidenceLimitations: 'None'
      },
      foundationWorkPlan: {
        operatorPreAdmissionGate: {
          checklistStepIds: [],
          executableInSdlcGraph: false,
          note: 'Operator gate'
        },
        executableFoundationStories: []
      },
      foundationInputDigest: DIGEST_A,
      foundationContentDigest: DIGEST_A,
      createdBy: createActorId('actor-founder'),
      createdAt: NOW
    });

    const useCase = new PreviewSdlcGitHubIssuesUseCase(epicRepo, reqRepo, authz);
    const result = await useCase.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: candidate.id,
      actor: AUTHORIZED_ACTOR,
      mode: 'preview'
    });

    expect(result.issues).toHaveLength(1);
    const body = result.issues[0]!.body;
    expect(body).toContain('### Applicable Technology & Entrypoint Constraints');
    expect(body).toContain('Next.js App Router + Tailwind CSS in apps/web');
    expect(body).not.toContain('PostgreSQL + Prisma');
  });
});
