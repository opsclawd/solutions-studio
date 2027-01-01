import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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
  createBackgroundJob,
  createBackgroundJobId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createEpicAcceptanceContractRevision,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCandidateApprovalId,
  createEpicCandidateApprovalRecord,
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
  createEpicVisualIntentContractId,
  createEpicVisualIntentContractRevision,
  createEpicVisualIntentContractRevisionId,
  createEvidenceLocator,
  createExternalDesignAssetLocator,
  createGreenfieldSeedEvidence,
  createGreenfieldSeedEvidenceId,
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
  createSourceId,
  createStory,
  createStoryId,
  createVerifiedGreenfieldSeedEvidenceRef,
  EpicHandoffPackageBlockedError,
  evaluateStoryReadiness,
  getArchitecturePolicyProfileTemplate,
  HandoffPackageArtifactIntegrityError,
  HandoffPackageDisclosureMismatchError,
  PLANNING_ONLY_WATERMARK,
  resolveEffectiveArchitecturePolicy,
  type EpicCompilationCandidate,
  type ExternalDesignAssetVerificationOutcome
} from '@solutions-studio/domain';
import {
  ApproveSourceDisclosureExcerptUseCase,
  assembleEpicHandoffPackage,
  CompileEpicAcceptanceContractUseCase,
  ExportPlanningOnlyPackageUseCase,
  extractTarGzEntries,
  GetEpicHandoffPackageUseCase,
  PreviewEpicHandoffPackageUseCase,
  RenderEpicHandoffPackageUseCase
} from '../../../src/application/use-cases/epic-compilation/index.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from '../../../src/application/use-cases/epic-compilation/resolveAcceptanceContractLiveState.js';
import type { IExternalArtifactVerifierPort } from '../../../src/application/ports/epic-compilation/IExternalArtifactVerifierPort.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { FilesystemArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { FilesystemEpicCompilationRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { ExternalArtifactVerifierAdapter } from '../../../src/infrastructure/repository/ExternalArtifactVerifierAdapter.js';
import { GitHubRepositoryReaderAdapter } from '../../../src/infrastructure/repository/GitHubRepositoryReaderAdapter.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-147-asm');
const INITIATIVE_ID = createInitiativeId('init-147-asm');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const ACTOR_ID = createActorId('actor-founder');
const HUMAN_ACTOR = createAuthenticatedActor({
  id: 'actor-founder',
  name: 'Founder',
  actorType: 'human',
  capabilities: ['backlog:export', 'product:manage']
});
const APPROVAL_ACTOR = { ...HUMAN_ACTOR, actorType: 'human' as const };
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const DIGEST_A = 'a'.repeat(64);

function sha256Hex(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

describe('EpicHandoffPackage Assembly, Lifecycle, Conditional Artifacts & Security (#147)', () => {
  let tmpDir: string;
  let reqRepo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let epicRepo: FilesystemEpicCompilationRepository;
  let archPolicyRepo: FilesystemArchitecturePolicyRepository;
  let objectStore: InMemoryObjectStore;
  const authz = new DefaultAuthorizationPolicy();

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-147-asm-'));
    reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    epicRepo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
    archPolicyRepo = new FilesystemArchitecturePolicyRepository(tmpDir);
    objectStore = new InMemoryObjectStore();

    await reqRepo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Product 147 Assembly',
        slug: 'product-147-asm',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Initiative 147 Assembly',
        slug: 'initiative-147-asm',
        createdBy: ACTOR_ID,
        createdAt: NOW
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function seedFullCandidate(opts: {
    readonly suffix: string;
    readonly initiativeId?: ReturnType<typeof createInitiativeId>;
    readonly mode: 'registered-execution' | 'greenfield-planning-only';
    readonly designRequired?: boolean;
    readonly designContent?: {
      readonly relativePath: string;
      readonly mimeType: string;
      readonly bytes: Buffer;
    };
    readonly approveCandidate?: boolean;
    readonly includeArchitecture?: boolean;
    readonly includeConditionalArtifacts?: boolean;
  }): Promise<{
    readonly candidate: EpicCompilationCandidate;
    readonly designRevId?: ReturnType<typeof createDesignArtifactRevisionId>;
    readonly designArtifactId?: ReturnType<typeof createDesignArtifactId>;
    readonly assetHash?: string;
    readonly sourceId: ReturnType<typeof createSourceId>;
    readonly sourceRevisionId: string;
  }> {
    const sfx = opts.suffix;
    const initId = opts.initiativeId ?? INITIATIVE_ID;
    const scope = createInitiativeScope(PRODUCT_ID, initId);
    if (opts.initiativeId) {
      await reqRepo.saveInitiative(
        createInitiative({
          id: initId,
          productId: PRODUCT_ID,
          name: `Initiative ${sfx}`,
          slug: `initiative-${sfx.toLowerCase()}`,
          createdBy: ACTOR_ID,
          createdAt: NOW
        })
      );
    }
    const baselineId = createRequirementsBaselineId(`BASE-${sfx}`);
    const reqId = createRequirementId(`REQ-${sfx}`);
    const reqRevId = createRequirementRevisionId(`REQ-${sfx}-R1`);
    const candidateId = createEpicCompilationCandidateId(`CAND-${sfx}`);
    const jobId = createBackgroundJobId(`JOB-${sfx}`);
    const sourceId = createSourceId(`SRC-${sfx}`);

    const srcRev = await reqRepo.captureSourceRevision({
      sourceId,
      sourceType: 'sop',
      markdownText: '# Private Source\nSECRET_INTERNAL_NOTE=do-not-export-raw',
      scope
    });

    const reqRev = createRequirementRevision({
      id: reqRevId,
      requirementId: reqId,
      revision: 1,
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      statement: 'The system MUST enforce strict product isolation.',
      evidence: [
        {
          sourceRevisionId: srcRev.revision.id,
          locator: createEvidenceLocator('L1-L2')
        }
      ],
      scope
    });
    await reqRepo.saveRequirementRevision(reqRev);

    const baseline = createRequirementsBaseline({
      id: baselineId,
      requirements: [reqRev],
      createdBy: ACTOR_ID as never,
      scope
    });
    await reqRepo.saveRequirementsBaseline(baseline);
    const baselineDigest = sha256Hex(
      JSON.stringify({
        id: baseline.id,
        requirementRevisions: [...baseline.requirementRevisions].sort(),
        policyConstraintRevisions: [...baseline.policyConstraintRevisions].sort()
      })
    );

    const repoId = createRegisteredRepositoryId(`REPO-${sfx}`);
    const snapId = createRepositorySnapshotId(`SNAP-${sfx}`);
    const seedId = createGreenfieldSeedEvidenceId(`SEED-${sfx}`);

    if (opts.mode === 'registered-execution') {
      await reqRepo.saveRegisteredRepository(
        createRegisteredRepository({
          id: repoId,
          productId: PRODUCT_ID,
          provider: 'github',
          repositorySlug: 'acme/web-app',
          defaultBranch: 'main',
          status: 'ACTIVE',
          refreshStatus: 'VERIFIED',
          lastObservedCommitSha: COMMIT_SHA,
          registeredBy: ACTOR_ID,
          registeredAt: NOW
        })
      );
      await reqRepo.saveRepositoryContextSnapshot(
        createRepositoryContextSnapshot({
          id: snapId,
          productId: PRODUCT_ID,
          repositoryId: repoId,
          provider: 'github',
          repositorySlug: 'acme/web-app',
          branch: 'main',
          commitSha: COMMIT_SHA,
          sequenceNumber: 1,
          manifestDigest: DIGEST_A,
          capturedAt: NOW,
          capturedBy: ACTOR_ID,
          manifest: {
            commitSha: COMMIT_SHA,
            selectionPolicyVersion: '1.0',
            treeEntryCount: 0,
            treeTruncated: false,
            omittedSecretPathCount: 0,
            collectedFiles: [
              {
                path: 'src/index.ts',
                blobSha: COMMIT_SHA,
                contentHash: DIGEST_A,
                byteCount: 20,
                lineCount: 1,
                category: 'source',
                untrusted: true,
                content: 'export const ok = true;'
              }
            ],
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
      const seed = createGreenfieldSeedEvidence({
        id: seedId,
        productId: PRODUCT_ID,
        initiativeId: initId,
        candidateId,
        observedFacts: {
          repositoryId: repoId,
          repositorySlug: 'acme/web-app',
          repositorySnapshotId: snapId,
          commitSha: COMMIT_SHA,
          manifestDigest: DIGEST_A,
          observedFiles: ['package.json', 'pnpm-lock.yaml'],
          observedLockfilePresent: true,
          observedTestFilePresent: true,
          observedBoundaryConfigPresent: true
        },
        gateRunEvidence: {
          build: { command: 'pnpm build', passed: true, executedAt: NOW, summary: 'ok' },
          lint: { command: 'pnpm lint', passed: true, executedAt: NOW, summary: 'ok' },
          typecheck: { command: 'pnpm typecheck', passed: true, executedAt: NOW, summary: 'ok' },
          test: {
            command: 'pnpm test',
            passed: true,
            executedAt: NOW,
            summary: 'ok',
            executedTestCount: 1
          },
          boundaryCheck: {
            command: 'pnpm boundaries',
            passed: true,
            executedAt: NOW,
            summary: 'ok'
          },
          boundaryViolationSmokeTest: {
            deliberateViolationCommand: 'pnpm boundaries',
            deliberateViolationFailedAsExpected: true,
            restoredSeedPassed: true,
            summary: 'ok'
          }
        },
        operatorAttestation: {
          attestedBy: ACTOR_ID,
          actorType: 'human',
          attestedAt: NOW,
          ciWorkflowConfigured: true,
          ciRequiredCheckName: 'ci / verify',
          branchProtectionConfigured: true,
          requiredSdlcLabelsPresent: true,
          cleanWorkingTreeVerified: true,
          repositoryRegisteredInSdlc: true
        },
        evidenceLimitations: 'Fixture',
        recordedAt: NOW
      });
      await epicRepo.recordGreenfieldSeedEvidence(seed);
    }

    let designRevId: ReturnType<typeof createDesignArtifactRevisionId> | undefined;
    let designArtifactId: ReturnType<typeof createDesignArtifactId> | undefined;
    let assetHash: string | undefined;

    if (opts.designRequired) {
      designArtifactId = createDesignArtifactId(`DA-${sfx}`);
      designRevId = createDesignArtifactRevisionId(`DAR-${sfx}`);
      const asset = opts.designContent ?? {
        relativePath: 'screens/dashboard.png',
        mimeType: 'image/png',
        bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      };
      assetHash = sha256Hex(asset.bytes);
      const objectKey = `design/${sfx}/${asset.relativePath}`;
      await objectStore.putObject(objectKey, asset.bytes, {
        contentType: asset.mimeType,
        contentHash: assetHash,
        overwrite: true
      });
      await reqRepo.saveDesignArtifact(
        createDesignArtifact({
          id: designArtifactId,
          companionSourceId: sourceId,
          scope: SCOPE,
          artifactKind: 'initiative-design-package',
          title: 'Dashboard Design',
          createdBy: ACTOR_ID,
          createdAt: NOW
        })
      );
      await reqRepo.saveDesignArtifactRevision(
        createDesignArtifactRevision({
          id: designRevId,
          designArtifactId,
          scope: SCOPE,
          artifactKind: 'initiative-design-package',
          revision: 1,
          companionSourceRevisionId: srcRev.revision.id,
          manifestDigest: assetHash,
          sourceAttribution: { sourceTool: 'manual' },
          visualIntentStatus: 'APPROVED_VISUAL_INTENT',
          approvalRecord: {
            approvedBy: ACTOR_ID,
            approvedByName: HUMAN_ACTOR.name,
            approvedAt: NOW,
            rationale: 'Approved design package',
            exactRevisionId: designRevId,
            exactManifestDigest: assetHash,
            scopeBoundaryAck: 'visual-intent-only'
          },
          assets: [
            {
              assetId: 'asset-1',
              relativePath: asset.relativePath,
              assetRole: asset.mimeType.startsWith('image/') ? 'screenshot' : 'design-rules',
              mimeType: asset.mimeType as 'image/png' | 'text/markdown',
              byteCount: asset.bytes.byteLength,
              contentHash: assetHash,
              objectKey
            }
          ],
          screens: [],
          createdBy: ACTOR_ID,
          createdAt: NOW
        })
      );
    }

    const target =
      opts.mode === 'registered-execution'
        ? createEpicCompilationTarget({
            mode: 'registered-execution',
            targetStatus: 'pinned-verified',
            architectureOrigin: 'greenfield-seeded',
            repositoryId: repoId,
            repositorySlug: 'acme/web-app',
            branch: 'main',
            commitSha: COMMIT_SHA,
            repositorySnapshotId: snapId,
            repositorySnapshotManifestDigest: DIGEST_A,
            verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
              seedEvidenceId: seedId,
              seedEvidenceDigest: 'e'.repeat(64),
              repositoryId: repoId,
              repositorySnapshotId: snapId,
              commitSha: COMMIT_SHA,
              manifestDigest: DIGEST_A,
              attestedBy: ACTOR_ID,
              attestedAt: NOW,
              verificationSummary: 'Verified'
            })
          })
        : createEpicCompilationTarget({
            mode: 'greenfield-planning-only',
            targetStatus: 'prospective-unseeded',
            prospectiveRepositorySlug: 'greenfield-new'
          });

    let archPolicyRevId: ReturnType<typeof createArchitecturePolicyRevisionId> | undefined;
    let archPolicyDigest = DIGEST_A;
    let effectivePolicyDigest = DIGEST_A;
    let archFoundation: ReturnType<typeof createEpicArchitectureFoundationRevision> | undefined;
    if (opts.includeArchitecture !== false) {
      const template = getArchitecturePolicyProfileTemplate(
        'clean-architecture-pragmatic-ddd-modular-monolith'
      );
      const archPolicyId = createArchitecturePolicyId(`POL-${sfx}`);
      archPolicyRevId = createArchitecturePolicyRevisionId(`POL-REV-${sfx}`);
      const pol = createProductArchitecturePolicy({
        id: archPolicyId,
        productId: PRODUCT_ID,
        slug: `pol-${sfx.toLowerCase()}`,
        name: `Policy ${sfx}`,
        createdBy: ACTOR_ID,
        createdAt: NOW
      });
      const draftPolicyRev = createArchitecturePolicyRevision({
        id: archPolicyRevId,
        policyId: archPolicyId,
        productId: PRODUCT_ID,
        revisionNumber: 1,
        profileKind: template.profileKind,
        specification: template.defaultSpecification,
        rationale: 'Clean architecture policy',
        createdBy: ACTOR_ID,
        createdAt: NOW
      });
      const { policy: approvedPol, revision: policyRev } = approveArchitecturePolicyRevision(
        pol,
        draftPolicyRev,
        {
          actor: APPROVAL_ACTOR,
          rationale: 'Approved',
          approvedAt: NOW
        }
      );
      archPolicyDigest = policyRev.policyDigest;
      const effectiveRes = resolveEffectiveArchitecturePolicy({
        productId: PRODUCT_ID,
        target: {
          mode: 'greenfield',
          ...(opts.mode === 'registered-execution' ? { repositoryId: repoId } : {})
        } as never,
        initiativeId: initId,
        policy: approvedPol,
        revisions: [policyRev],
        exceptions: [],
        now: NOW
      });
      if (!effectiveRes.effectivePolicyDigest) {
        throw new Error(
          `Expected effectivePolicyDigest, got status=${effectiveRes.status}: ${JSON.stringify(effectiveRes.blockers)}`
        );
      }
      effectivePolicyDigest = effectiveRes.effectivePolicyDigest;
      await archPolicyRepo.createPolicyWithInitialRevision({
        policy: approvedPol,
        revision: policyRev,
        idempotency: {
          operation: 'create-policy',
          idempotencyKey: `k-pol-${sfx}`,
          requestDigest: DIGEST_A
        }
      });

      const foundationDraft = createEpicArchitectureFoundationRevision({
        id: createEpicArchitectureFoundationRevisionId(`AF-REV-${sfx}`),
        foundationId: createEpicArchitectureFoundationId(`AF-${sfx}`),
        productId: PRODUCT_ID,
        initiativeId: initId,
        candidateId,
        revisionNumber: 1,
        status: 'READY_FOR_APPROVAL',
        authorityClassification: 'proposed-foundation',
        planningMode: 'greenfield-foundation',
        modelingProfile: 'pragmatic-ddd-clean-architecture',
        pinnedInputs: {
          policyId: archPolicyId,
          policyRevisionId: archPolicyRevId,
          policyRevisionNumber: 1,
          policyDigest: archPolicyDigest,
          effectivePolicyDigest,
          policyProfileKind: template.profileKind,
          appliedExceptionRefs: [],
          approvedBaselineId: baselineId,
          approvedBaselineDigest: baselineDigest,
          pinnedSourceRevisions: [],
          pinnedDecisionRevisions: [],
          targetContext:
            opts.mode === 'registered-execution'
              ? {
                  targetMode: 'registered-execution',
                  targetStatus: 'pinned-verified',
                  architectureOrigin: 'greenfield-seeded',
                  repositoryId: repoId,
                  repositorySlug: 'acme/web-app',
                  commitSha: COMMIT_SHA,
                  repositorySnapshotId: snapId,
                  repoEvidenceState: 'observed-clean'
                }
              : {
                  targetMode: 'greenfield-planning-only',
                  targetStatus: 'prospective-unseeded',
                  architectureOrigin: 'greenfield',
                  prospectiveRepositorySlug: 'greenfield-new',
                  repoEvidenceState: 'declared-unseeded-empty'
                }
        },
        rationaleSummary: 'Clean architecture foundation',
        modelingSizingRationale: 'Pragmatic DDD',
        technologyChoices: [],
        ubiquitousLanguage: [
          {
            term: 'HandoffPackage',
            definition: 'Portable contract bundle',
            contextKey: 'core',
            requirementRevisionIds: [reqRevId]
          }
        ],
        boundedContexts: [
          {
            contextKey: 'core',
            name: 'Core',
            responsibility: 'Compiles epics',
            ownership: 'Core',
            requirementRevisionIds: [reqRevId]
          }
        ],
        interactionContracts: [],
        domainModel: {
          modelingStyle: 'pragmatic-ddd',
          entities: [],
          valueObjects: [],
          aggregates: [],
          invariants: [
            {
              invariantId: 'inv-1',
              contextKey: 'core',
              statement: 'Package paths must be safe',
              enforcementPoint: 'PathValidator',
              testableCondition: 'Throws',
              requirementRevisionIds: [reqRevId]
            }
          ],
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
          unit: ['Verify path safety'],
          contract: [],
          integration: ['Verify tar extraction'],
          boundaryCheck: ['dependency-cruiser'],
          adversarialAndRegression: []
        },
        adrDrafts: [
          {
            adrKey: 'ADR-001',
            title: 'Deterministic TarGz Packaging',
            status: 'accepted',
            context: 'Need reproducible exports.',
            decision: 'Use fixed-header ustar tar.gz.',
            consequences: ['Bit-for-bit identical archives'],
            materiality: 'material',
            policyRuleKeys: [],
            requirementRevisionIds: [reqRevId],
            requiresFounderApproval: true
          }
        ],
        bootstrapSpecification: {
          applicable: true,
          onboardingGuideReference: 'docs/onboarding.md',
          planningOnlyDisclaimer: PLANNING_ONLY_WATERMARK,
          checklistItems: [
            {
              stepId: 'boot-1',
              order: 1,
              title: 'Create target repo',
              instructions: 'Initialize pnpm workspace',
              onboardingGuideSection: 'docs/onboarding.md#init',
              verificationExpectation: 'pnpm -v succeeds',
              executionOwner: 'operator-manual-outside-studio',
              executableInSdlcGraph: false
            }
          ],
          evidenceLimitations: 'Fixture'
        },
        foundationWorkPlan: {
          operatorPreAdmissionGate: {
            checklistStepIds: ['boot-1'],
            executableInSdlcGraph: false,
            note: 'Manual'
          },
          executableFoundationStories: []
        },
        deferredToSdlc: [],
        untrustedEvidenceCitations: [],
        createdAt: NOW,
        createdBy: ACTOR_ID
      } as never);
      archFoundation = createEpicArchitectureFoundationRevision({
        ...foundationDraft,
        status: 'APPROVED',
        authorityClassification: 'founder-approved-foundation',
        approvalRecord: {
          approvedBy: ACTOR_ID,
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved architecture',
          pinnedFoundationContentDigest: foundationDraft.foundationContentDigest
        }
      } as never);
      await epicRepo.createArchitectureFoundationRevision(archFoundation);
    }

    const bsId = createEpicBehavioralSpecRevisionId(`BS-REV-${sfx}`);
    const bsDraft = createEpicBehavioralSpecRevision({
      id: bsId,
      specId: createEpicBehavioralSpecId(`BS-${sfx}`),
      productId: PRODUCT_ID,
      initiativeId: initId,
      candidateId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-specification',
      planningMode:
        opts.mode === 'registered-execution' ? 'brownfield-delta' : 'greenfield-planning-only',
      targetContext:
        opts.mode === 'registered-execution'
          ? {
              mode: 'brownfield-delta',
              repositoryId: repoId,
              repositorySlug: 'acme/web-app',
              repositorySnapshotId: snapId,
              commitSha: COMMIT_SHA,
              repositorySnapshotManifestDigest: DIGEST_A,
              observedCapabilityRefs: [],
              hasObservedImplementation: true,
              statedLimitations: []
            }
          : {
              mode: 'greenfield-planning-only',
              prospectiveRepositorySlug: 'greenfield-new',
              hasObservedImplementation: false,
              statedLimitations: ['Planning-only']
            },
      uiContext: {
        uiApplicability: opts.designRequired ? 'applicable' : 'not-applicable',
        ...(opts.designRequired ? {} : { notApplicableRationale: 'No design' }),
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
        pinnedSourceRevisions: [
          {
            sourceId,
            revisionId: srcRev.revision.id,
            contentHash: srcRev.revision.contentHash
          }
        ],
        pinnedDecisionRevisions: [],
        ...(opts.mode === 'registered-execution'
          ? {
              repositorySnapshotId: snapId,
              commitSha: COMMIT_SHA,
              repositorySnapshotManifestDigest: DIGEST_A
            }
          : {}),
        designRevisionIds: opts.designRequired && designRevId ? [designRevId] : [],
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
            statement: `Normative ${key} statement for founder actor with recovery fallback.`,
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
      createdBy: ACTOR_ID
    } as never);
    const behavioralSpec = createEpicBehavioralSpecRevision({
      ...bsDraft,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-specification',
      approvalRecord: {
        approvedBy: ACTOR_ID,
        approvedByName: HUMAN_ACTOR.name,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved behavioral spec',
        exactSpecRevisionId: bsDraft.id,
        exactSpecContentDigest: bsDraft.specContentDigest,
        exactBaselineId: baselineId,
        exactBaselineDigest: baselineDigest
      }
    } as never);
    await epicRepo.createBehavioralSpecRevision(behavioralSpec);

    const sharedDesignDraft = createEpicSharedSolutionDesignRevision({
      id: createEpicSharedSolutionDesignRevisionId(`SD-REV-${sfx}`),
      designId: createEpicSharedSolutionDesignId(`SD-${sfx}`),
      productId: PRODUCT_ID,
      initiativeId: initId,
      candidateId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        policyId: archPolicyRevId ? `POL-${sfx}` : 'pol-none',
        policyRevisionId: archPolicyRevId ?? 'pol-rev-none',
        policyRevisionNumber: 1,
        policyDigest: archPolicyDigest,
        effectivePolicyDigest,
        policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
        appliedExceptionRefs: [],
        architectureFoundationRevisionId: archFoundation?.id ?? ('af-none' as never),
        architectureFoundationContentDigest: archFoundation?.foundationContentDigest ?? DIGEST_A,
        architectureFoundationPlanningMode: archFoundation?.planningMode ?? 'greenfield-foundation',
        architectureFoundationModelingProfile:
          archFoundation?.modelingProfile ?? 'pragmatic-ddd-clean-architecture',
        pinnedEngineeringDecisions: [],
        pinnedPolicyConstraints: [],
        pinnedSourceRevisions: [],
        targetContext:
          opts.mode === 'registered-execution'
            ? {
                kind: 'repository-snapshot',
                repositoryId: repoId,
                snapshotId: snapId,
                commitSha: COMMIT_SHA,
                manifestDigest: DIGEST_A
              }
            : {
                kind: 'declared-unseeded-empty',
                prospectiveRepositorySlug: 'greenfield-new'
              },
        pinnedDesignArtifacts:
          opts.designRequired && designRevId && assetHash
            ? {
                initiativeDesignPackageRevisionId: designRevId,
                initiativeDesignPackageDigest: assetHash
              }
            : {}
      },
      sharedBoundaries: [
        {
          boundaryKey: 'core',
          name: 'HandoffAssembler',
          responsibility: 'Assembles deterministic package',
          dependencyDirectionRules: ['Core is independent'],
          allowedCrossContextContracts: [],
          portsAndCompositionRoots: [],
          applicableInvariants: [],
          policyRuleKeys: [],
          observedRepoRefs:
            opts.mode === 'registered-execution'
              ? [{ filePath: 'src/index.ts', locator: 'src/index.ts#L1', summary: 'Entrypoint' }]
              : [],
          rationale: 'Clean Architecture'
        }
      ],
      integrationContracts: [
        {
          contractKey: 'CONTRACT-1',
          kind: 'http-api',
          producerBoundary: 'core',
          consumerBoundaries: ['web'],
          contractSummary: 'GET /preview returns disclosure preview',
          versioningAndCompatibilityRule: 'Backward-compatible JSON',
          compatibilityStatus: 'new-contract',
          alternativesConsidered: [],
          rationale: 'API contract',
          observedRepoRefs: [],
          requirementRevisionIds: [reqRevId]
        }
      ],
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
      rationaleSummary: 'Clean architecture shared design',
      createdAt: NOW,
      createdBy: ACTOR_ID
    } as never);
    const sharedDesign = createEpicSharedSolutionDesignRevision({
      ...sharedDesignDraft,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-shared-design',
      approvalRecord: {
        approvedBy: ACTOR_ID,
        approvedByName: HUMAN_ACTOR.name,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved shared design',
        pinnedContentDigest: sharedDesignDraft.contentDigest
      }
    } as never);
    await epicRepo.createSharedSolutionDesignRevision(sharedDesign);

    let visualContract: ReturnType<typeof createEpicVisualIntentContractRevision> | undefined;
    if (opts.designRequired && designRevId && assetHash) {
      const visualDraft = createEpicVisualIntentContractRevision({
        id: createEpicVisualIntentContractRevisionId(`VIC-REV-${sfx}`),
        contractId: createEpicVisualIntentContractId(`VIC-${sfx}`),
        productId: PRODUCT_ID,
        initiativeId: initId,
        candidateId,
        scope,
        revisionNumber: 1,
        status: 'READY_FOR_APPROVAL',
        applicability: 'applicable',
        pinnedInputs: {
          approvedBaselineId: baselineId,
          approvedBaselineDigest: baselineDigest,
          initiativeDesignPackage: {
            artifactId: designArtifactId!,
            revisionId: designRevId,
            manifestDigest: assetHash
          },
          confirmedDesignObservationsDigest: sha256Hex('[]'),
          visualInspectionRecordIds: []
        },
        visualAnalysisDisclosure: {
          visualEvidenceMode: 'provider-visual-inspection',
          providerName: 'fixture',
          providerSupportsImageInput: true,
          providerMode: 'fixture',
          consentRecordRef: 'visconsent-1' as never,
          inspectedAssets: [],
          omittedAssets: [],
          confirmedObservationIds: [],
          limitationsNotice: 'Fixture'
        },
        screens: [
          {
            screenId: 'SCR-DASH',
            label: 'Dashboard',
            route: '/dashboard',
            viewports: ['desktop-1280'],
            states: [{ stateKind: 'success', stateLabel: 'success', coverageStatus: 'covered' }],
            layoutExpectations: ['Two-column'],
            interactionExpectations: ['Click'],
            accessibilityExpectations: ['AA'],
            sourceReferences: [
              {
                designArtifactId: designArtifactId!,
                designRevisionId: designRevId,
                assetRelativePath: opts.designContent?.relativePath ?? 'screens/dashboard.png',
                locator: opts.designContent?.relativePath ?? 'screens/dashboard.png',
                contentHash: assetHash
              }
            ],
            linkedRequirementRevisionIds: [reqRevId],
            applicableStoryKeys: [createStoryId(`STORY-${sfx}-1`)],
            objectiveVerificationCriteria: ['Matches screenshot']
          }
        ],
        componentAndTokenRules: {
          rules: [],
          referenceHtmlCssPolicy: 'reference-only-never-auto-implement'
        },
        referenceOnlyAssets: [],
        deviationsAndUnknowns: [],
        reconciliationSummary: {
          linkedFindingIds: [],
          linkedProposalIds: [],
          derivedCandidates: [],
          resolvedSharedDesignDivergenceKeys: [],
          unverifiedVisualClaims: []
        },
        createdAt: NOW,
        createdBy: ACTOR_ID
      } as never);
      visualContract = createEpicVisualIntentContractRevision({
        ...visualDraft,
        status: 'APPROVED',
        approvalRecord: {
          approvedBy: ACTOR_ID,
          approvedByName: HUMAN_ACTOR.name,
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved visual contract',
          exactRevisionId: visualDraft.id,
          exactContractContentDigest: visualDraft.contractContentDigest
        }
      } as never);
      await epicRepo.createVisualIntentContractRevision(visualContract);
    }

    // Conditional artifacts (process-diagram, state-diagram, prototype)
    let conditionalEntries = (
      ['process-diagram', 'state-diagram', 'prototype', 'sql-schema', 'openapi'] as const
    ).map((kind) => ({
      artifactKind: kind,
      applicability: 'skipped' as const,
      proposalSource: 'deterministic-rule' as const,
      rationale: `Skipped ${kind}`,
      evidenceSignals: [] as readonly string[]
    }));

    if (opts.includeConditionalArtifacts) {
      const procContent = 'flowchart TD\n  A[Start] --> B[End]\n';
      const stateContent = 'stateDiagram-v2\n  [*] --> Ready\n';
      const protoContent = 'export function Proto() { return null; }\n';
      const makeProj = (id: string, artifactType: 'mermaid' | 'tsx', content: string) => ({
        id,
        baselineId,
        requirementRevisionIds: [reqRevId],
        artifactType,
        content,
        metadata: {
          baselineId,
          requirementRevisionIds: [reqRevId],
          artifactType,
          declaredProvenance: {
            baselineId,
            requirementRevisionIds: [reqRevId],
            engineeringDecisionIds: [],
            policyConstraintRevisionIds: []
          }
        },
        scope,
        createdAt: NOW
      });
      const procProj = makeProj(`PROJ-PROC-${sfx}`, 'mermaid', procContent);
      const stateProj = makeProj(`PROJ-STATE-${sfx}`, 'mermaid', stateContent);
      const protoProj = makeProj(`PROJ-PROTO-${sfx}`, 'tsx', protoContent);
      await reqRepo.saveProjectionRecord(procProj as never);
      await reqRepo.saveProjectionRecord(stateProj as never);
      await reqRepo.saveProjectionRecord(protoProj as never);

      conditionalEntries = [
        {
          artifactKind: 'process-diagram',
          applicability: 'applicable' as const,
          proposalSource: 'deterministic-rule' as const,
          rationale: 'Needed',
          evidenceSignals: ['workflow'],
          generatedArtifact: {
            projectionId: procProj.id,
            contentHash: sha256Hex(procContent),
            validatorType: 'mermaid' as const,
            validationStatus: 'valid' as const,
            repairsNeeded: 0,
            attemptCount: 1,
            declaredBaselineId: baselineId,
            declaredRequirementRevisionIds: [reqRevId],
            validationErrors: []
          }
        },
        {
          artifactKind: 'state-diagram',
          applicability: 'applicable' as const,
          proposalSource: 'deterministic-rule' as const,
          rationale: 'Needed',
          evidenceSignals: ['states'],
          generatedArtifact: {
            projectionId: stateProj.id,
            contentHash: sha256Hex(stateContent),
            validatorType: 'mermaid' as const,
            validationStatus: 'valid' as const,
            repairsNeeded: 0,
            attemptCount: 1,
            declaredBaselineId: baselineId,
            declaredRequirementRevisionIds: [reqRevId],
            validationErrors: []
          }
        },
        {
          artifactKind: 'prototype',
          applicability: 'applicable' as const,
          proposalSource: 'deterministic-rule' as const,
          rationale: 'Needed',
          evidenceSignals: ['ui'],
          generatedArtifact: {
            projectionId: protoProj.id,
            contentHash: sha256Hex(protoContent),
            validatorType: 'babel-tsx' as const,
            validationStatus: 'valid' as const,
            repairsNeeded: 0,
            attemptCount: 1,
            declaredBaselineId: baselineId,
            declaredRequirementRevisionIds: [reqRevId],
            validationErrors: []
          }
        },
        {
          artifactKind: 'sql-schema',
          applicability: 'skipped' as const,
          proposalSource: 'deterministic-rule' as const,
          rationale: 'Skipped',
          evidenceSignals: []
        },
        {
          artifactKind: 'openapi',
          applicability: 'skipped' as const,
          proposalSource: 'deterministic-rule' as const,
          rationale: 'Skipped',
          evidenceSignals: []
        }
      ] as typeof conditionalEntries;
    }

    const conditionalPlanDraft = createEpicConditionalArtifactPlanRevision({
      id: createEpicConditionalArtifactPlanRevisionId(`CAP-REV-${sfx}`),
      planId: createEpicConditionalArtifactPlanId(`CAP-${sfx}`),
      productId: PRODUCT_ID,
      initiativeId: initId,
      candidateId,
      revisionNumber: 1,
      status: 'READY_FOR_APPROVAL',
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        behavioralSpecRevisionId: behavioralSpec.id,
        behavioralSpecDigest: behavioralSpec.specContentDigest,
        sharedSolutionDesignRevisionId: sharedDesign.id,
        sharedSolutionDesignDigest: sharedDesign.contentDigest,
        ...(visualContract
          ? {
              visualIntentContractRevisionId: visualContract.id,
              visualIntentContractDigest: visualContract.contractContentDigest
            }
          : {}),
        pinnedDecisionRefs: [],
        designBranchMode: opts.designRequired ? 'design-first' : 'no-design',
        designRequired: Boolean(opts.designRequired),
        ...(opts.mode === 'registered-execution'
          ? {
              repositorySnapshotId: snapId,
              repositoryCommitSha: COMMIT_SHA
            }
          : {})
      },
      entries: conditionalEntries,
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
      routedDiscoveries: [],
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: ACTOR_ID
    } as never);
    const conditionalPlan = createEpicConditionalArtifactPlanRevision({
      ...conditionalPlanDraft,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-artifact-plan',
      approvalRecord: {
        approvedBy: ACTOR_ID,
        approvedByName: HUMAN_ACTOR.name,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved conditional plan',
        pinnedPlanContentDigest: conditionalPlanDraft.planContentDigest
      }
    } as never);
    await epicRepo.createConditionalArtifactPlanRevision(conditionalPlan);

    const storyId = createStoryId(`STORY-${sfx}-1`);
    const baseStory = createStory({
      id: storyId,
      baselineId,
      title: 'Enforce strict product isolation',
      narrative: {
        role: 'Operator',
        feature: 'isolate product data',
        benefit: 'prevent cross-tenant leakage'
      },
      requirementRevisionIds: [reqRevId],
      scenarios: [
        {
          id: 'SC-1',
          title: 'Product isolation check',
          requirementRevisionIds: [reqRevId],
          steps: [
            { keyword: 'Given', text: 'a valid product scope' },
            { keyword: 'When', text: 'a request arrives' },
            { keyword: 'Then', text: 'only scoped data is returned' }
          ]
        }
      ],
      acceptanceCriteria: ['Only scoped data is returned for the active product.'],
      gherkinText:
        'Feature: Product isolation\n  Scenario: Product isolation check\n    Given a valid product scope\n    When a request arrives\n    Then only scoped data is returned',
      scope,
      richSpecification: {
        objective: 'Enforce product isolation.',
        inScope: ['Scoped reads'],
        outOfScope: ['Cross-product sharing'],
        businessRules: [
          {
            ruleId: 'BR-ISO-1',
            normativeText: 'Reject any request where header productId differs from path productId.',
            sourceRefIds: [reqRevId],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [
          {
            nfrId: 'NFR-1',
            category: 'security',
            normativeText: 'Enforce strict product isolation with zero cross-tenant leakage.',
            measurableTarget: '100% pass rate on cross-product negative route tests',
            sourceRefIds: [reqRevId]
          }
        ],
        sharedContractInputsOutputs: [
          {
            contractKey: 'CONTRACT-1',
            direction: 'produces',
            normativeSummary: 'GET /preview returns disclosure preview'
          }
        ],
        behavioralAc: [
          {
            acId: 'AC-ISO-1',
            statement: 'Mismatched productId returns 403.',
            verificationMethod: 'HTTP route test',
            requirementRevisionIds: [reqRevId]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'authorization',
            trigger: 'Cross-product header',
            expectedOutcome: '403 Forbidden',
            requirementRevisionIds: [reqRevId]
          }
        ],
        prerequisiteLinks: [],
        ...(archPolicyRevId
          ? {
              architectureAc: {
                policyRevisionId: archPolicyRevId,
                policyDigest: archPolicyDigest,
                layerScope: ['domain'],
                requiredInvariantIds: ['inv-1'],
                allowedInteractionContractKeys: [],
                adrKeys: ['ADR-001'],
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
                storyAdditionalWork: ['Enforce product isolation in HTTP routes']
              }
            }
          : {}),
        ...(opts.designRequired && designRevId && assetHash
          ? {
              visualAc: {
                visualIntentContractRevisionId: visualContract!.id,
                visualIntentContractDigest: visualContract!.contractContentDigest,
                initiativeDesignPackageRevisionId: designRevId,
                initiativeDesignPackageDigest: assetHash,
                designAuthorityDisclaimer: 'visual-intent-only-not-business-authority' as const,
                screenTargets: [
                  {
                    screenId: 'SCR-DASH',
                    route: '/dashboard',
                    viewports: ['desktop-1280'],
                    states: ['success'],
                    screenRevisionRef: designRevId,
                    assetRefs: [
                      {
                        locator: opts.designContent?.relativePath ?? 'screens/dashboard.png',
                        assetRelativePath:
                          opts.designContent?.relativePath ?? 'screens/dashboard.png',
                        contentHash: assetHash
                      }
                    ]
                  }
                ],
                componentAndTokenReuse: ['Use shared tokens'],
                responsiveExpectations: ['Desktop 1280'],
                interactionExpectations: ['Click'],
                accessibilityExpectations: ['AA'],
                visualVerificationChecks: [
                  {
                    checkId: 'VIS-1',
                    kind: 'playwright-screenshot-inspection' as const,
                    target: 'SCR-DASH',
                    expectation: 'Matches approved screenshot',
                    meaningfulRationale: 'Visual parity'
                  }
                ]
              }
            }
          : {})
      },
      createdAt: NOW
    });
    const storyHash = computeStoryNormativeHash(baseStory);
    const story = {
      ...baseStory,
      projectionId: `PROJ-${baseStory.id}`,
      contentHash: storyHash,
      version: 1,
      normativeContentHash: storyHash
    };
    const storyReadiness = evaluateStoryReadiness(
      {
        story,
        baseline,
        requirementRevisions: [reqRev],
        baselineStoryIds: [story.id],
        baselineStories: [story],
        isUiStory: Boolean(visualContract),
        architecturePolicy: undefined,
        architectureFoundation: archFoundation,
        visualIntentContract: visualContract,
        excludedOperatorSeedTaskIds: ['seed-1']
      },
      {
        requireRichAcceptanceCriteria: true,
        requireArchitectureAc: Boolean(archPolicyRevId),
        requireDependencyRationale: true
      }
    );
    if (!storyReadiness.isReady) {
      throw new Error(`STORY NOT READY: ${JSON.stringify(storyReadiness)}`);
    }
    await reqRepo.saveStory(story as never);

    const storySetDraft = createEpicStorySetRevision({
      id: createEpicStorySetRevisionId(`SS-REV-${sfx}`),
      storySetId: createEpicStorySetId(`SS-${sfx}`),
      productId: PRODUCT_ID,
      initiativeId: initId,
      candidateId,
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
        behavioralSpecRevisionId: behavioralSpec.id,
        behavioralSpecDigest: behavioralSpec.specContentDigest,
        ...(archPolicyRevId
          ? {
              architecturePolicyRevisionId: archPolicyRevId,
              architecturePolicyDigest: archPolicyDigest,
              effectivePolicyDigest
            }
          : {}),
        ...(archFoundation
          ? {
              architectureFoundationRevisionId: archFoundation.id,
              architectureFoundationDigest: archFoundation.foundationContentDigest
            }
          : {}),
        sharedSolutionDesignRevisionId: sharedDesign.id,
        sharedSolutionDesignDigest: sharedDesign.contentDigest,
        ...(visualContract
          ? {
              visualIntentContractRevisionId: visualContract.id,
              visualIntentContractDigest: visualContract.contractContentDigest
            }
          : {}),
        conditionalArtifactPlanRevisionId: conditionalPlan.id,
        conditionalArtifactPlanDigest: conditionalPlan.planContentDigest,
        pinnedDecisionRefs: [],
        approvedExceptionRefs: [],
        designBranchMode: opts.designRequired ? 'design-first' : 'no-design',
        designRequired: Boolean(opts.designRequired),
        ...(opts.mode === 'registered-execution' ? { repositoryCommitSha: COMMIT_SHA } : {})
      },
      decompositionPlan: {
        strategy: 'brownfield-capability-slices',
        slicingRationale: 'Single slice',
        slices: [
          {
            sliceKey: 'slice-1',
            storyId: story.id,
            title: story.title,
            sliceKind: 'domain-capability',
            objective: 'Enforce product isolation.',
            inScope: ['Scoped reads'],
            outOfScope: ['Cross-product sharing'],
            requirementRevisionIds: [reqRevId],
            prerequisiteSliceKeys: [],
            prerequisiteStoryIds: [],
            independentVerificationSummary: 'HTTP route test',
            ...(opts.designRequired
              ? {
                  coveredUiScreenIds: ['SCR-DASH'],
                  coveredUiStates: ['success'],
                  uiDesignRefs: {
                    visualIntentContractRevisionId: visualContract!.id,
                    visualIntentContractDigest: visualContract!.contractContentDigest,
                    designAuthorityDisclaimer: 'visual-intent-only-not-business-authority' as const,
                    screenRefs: [
                      {
                        screenId: 'SCR-DASH',
                        coveredStates: ['success'],
                        assetHashes: [assetHash!]
                      }
                    ],
                    sharedComponentTokenRuleKeys: []
                  }
                }
              : {})
          }
        ],
        uncoveredRequirements: [],
        excludedOperatorSeedTaskIds: ['seed-1'],
        executionOrder: [story.id],
        splitDecisions: []
      },
      stagedStories: [
        {
          sliceKey: 'slice-1',
          storyId: story.id,
          projectionId: `PROJ-${story.id}`,
          sliceInputDigest: DIGEST_A,
          status: 'generated',
          story,
          contentHash: storyHash,
          normativeContentHash: storyHash,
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
        coveredUiScreens: opts.designRequired ? ['SCR-DASH'] : [],
        uncoveredUiScreens: [],
        uncoveredUiStates: [],
        coveragePercentage: 100,
        isComplete: true
      },
      validationReport: { isValid: true, issues: [], validatedAt: NOW },
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: ACTOR_ID
    } as never);
    const storySet = createEpicStorySetRevision({
      ...storySetDraft,
      status: 'APPROVED',
      authorityClassification: 'founder-approved-story-set',
      promotionStatus: 'promoted',
      promotedStoryIds: [story.id],
      promotedStorySnapshots: [{ storyId: story.id, version: 1, normativeContentHash: storyHash }],
      approvalRecord: {
        approvedBy: ACTOR_ID,
        approvedByName: HUMAN_ACTOR.name,
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Approved story set',
        pinnedStorySetContentDigest: storySetDraft.storySetContentDigest
      }
    } as never);
    await epicRepo.createStorySetRevision(storySet);

    const review = createEpicIndependentReview({
      id: createEpicIndependentReviewId(`REV-${sfx}`),
      productId: PRODUCT_ID,
      initiativeId: initId,
      candidateId,
      scope,
      reviewNumber: 1,
      storySetId: storySet.storySetId,
      storySetRevisionId: storySet.id,
      storySetContentDigest: storySet.storySetContentDigest,
      pinnedInputs: {
        approvedBaselineId: baselineId,
        approvedBaselineDigest: baselineDigest,
        inScopeRequirementRevisionIds: [reqRevId],
        behavioralSpecRevisionId: behavioralSpec.id,
        behavioralSpecDigest: behavioralSpec.specContentDigest,
        ...(archPolicyRevId
          ? {
              architecturePolicyRevisionId: archPolicyRevId,
              architecturePolicyDigest: archPolicyDigest,
              effectivePolicyDigest
            }
          : {}),
        ...(archFoundation
          ? {
              architectureFoundationRevisionId: archFoundation.id,
              architectureFoundationDigest: archFoundation.foundationContentDigest
            }
          : {}),
        sharedSolutionDesignRevisionId: sharedDesign.id,
        sharedSolutionDesignDigest: sharedDesign.contentDigest,
        ...(visualContract
          ? {
              visualIntentContractRevisionId: visualContract.id,
              visualIntentContractDigest: visualContract.contractContentDigest
            }
          : {}),
        conditionalArtifactPlanRevisionId: conditionalPlan.id,
        conditionalArtifactPlanDigest: conditionalPlan.planContentDigest,
        designBranchMode: opts.designRequired ? 'design-first' : 'no-design',
        designRequired: Boolean(opts.designRequired),
        ...(opts.mode === 'registered-execution'
          ? {
              repositorySnapshotId: snapId,
              repositoryCommitSha: COMMIT_SHA
            }
          : {})
      },
      pinnedVisualInspectionRecordIds: [],
      pinnedConfirmedObservationIds: [],
      initialAttempt: {
        attemptId: `era-${sfx}`,
        freshInvocationMarker: `fresh-${sfx}`,
        executedAt: NOW
      },
      initialFindings: [],
      escalations: [],
      maxRemediationAttempts: 2,
      reviewerId: ACTOR_ID,
      createdBy: ACTOR_ID,
      createdAt: NOW
    } as never);
    await epicRepo.createIndependentReview(review);

    const inputManifest = createEpicCompilationInputManifest({
      productId: PRODUCT_ID,
      initiativeId: initId,
      originKind: 'roadmap-epic',
      approvedBaselineId: baselineId,
      approvedBaselineDigest: baselineDigest,
      target,
      ...(archPolicyRevId
        ? {
            architecturePolicyRef: {
              policyId: createArchitecturePolicyId(`POL-${sfx}`),
              policyRevisionId: archPolicyRevId,
              revisionNumber: 1,
              policyDigest: archPolicyDigest,
              effectivePolicyDigest,
              approvedExceptionRefs: []
            }
          }
        : {}),
      pinnedSourceRevisions: [
        {
          sourceId,
          revisionId: srcRev.revision.id,
          contentHash: srcRev.revision.contentHash
        }
      ],
      designBranch: opts.designRequired
        ? {
            mode: 'design-first',
            required: true,
            initiativeDesignPackageRevisionId: designRevId,
            initiativeDesignPackageDigest: assetHash
          }
        : {
            mode: 'no-design',
            required: false
          }
    });

    const baseCandidate = createEpicCompilationCandidate({
      id: candidateId,
      productId: PRODUCT_ID,
      initiativeId: initId,
      candidateVersion: 1,
      jobId,
      inputManifest,
      readiness: {
        status: opts.mode === 'registered-execution' ? 'execution-ready' : 'planning-only',
        isExecutionReady: opts.mode === 'registered-execution',
        isPlanningOnly: opts.mode === 'greenfield-planning-only',
        isPlanningDownloadable: true,
        canApproveForExecution: opts.mode === 'registered-execution',
        blockers: [],
        evaluatedAt: NOW
      },
      createdBy: ACTOR_ID,
      createdAt: NOW
    });
    const candidate: EpicCompilationCandidate = {
      ...baseCandidate,
      lifecycleStatus:
        opts.mode === 'registered-execution' ? 'compiled-ready' : 'compiled-planning-only',
      stages: baseCandidate.stages.map((s) => ({
        ...s,
        status: 'completed' as const,
        attemptCount: 1,
        startedAt: NOW,
        completedAt: NOW
      }))
    };
    const job = {
      ...createBackgroundJob({
        id: jobId,
        kind: 'epic-compilation',
        scope: SCOPE,
        totalStages: 1,
        inputManifest: {
          operationType: 'epic-compilation',
          scope,
          inputDigest: DIGEST_A,
          parametersSummary: 'test'
        },
        createdBy: ACTOR_ID,
        createdAt: NOW
      }),
      status: 'succeeded' as const
    };
    await epicRepo.createCandidateAndJobAtomic({ candidate, job });

    const patchedRepoForContract =
      opts.designRequired && designRevId
        ? new Proxy(epicRepo, {
            get(target, prop, receiver) {
              if (prop === 'createAcceptanceContractRevision') {
                return async (rev: any) => {
                  const visAc = rev.finalIntegrationStory?.story?.richSpecification?.visualAc;
                  if (visAc) {
                    const patched = createEpicAcceptanceContractRevision({
                      ...rev,
                      finalIntegrationStory: {
                        ...rev.finalIntegrationStory,
                        story: {
                          ...rev.finalIntegrationStory.story,
                          richSpecification: {
                            ...rev.finalIntegrationStory.story.richSpecification,
                            visualAc: {
                              ...visAc,
                              screenTargets: visAc.screenTargets.map((t: any) => ({
                                ...t,
                                screenRevisionRef: designRevId
                              }))
                            }
                          }
                        }
                      }
                    });
                    return target.createAcceptanceContractRevision(patched);
                  }
                  return target.createAcceptanceContractRevision(rev);
                };
              }
              const value = Reflect.get(target, prop, receiver);
              return typeof value === 'function' ? value.bind(target) : value;
            }
          })
        : epicRepo;
    const compileContractUc = new CompileEpicAcceptanceContractUseCase(
      patchedRepoForContract as never,
      reqRepo,
      authz,
      archPolicyRepo
    );
    const compiled =
      opts.includeArchitecture !== false
        ? await compileContractUc.execute({
            productId: PRODUCT_ID,
            initiativeId: initId,
            candidateId: candidate.id,
            actor: HUMAN_ACTOR
          })
        : { acceptanceContract: undefined };
    const acceptanceContract = compiled.acceptanceContract;
    if (acceptanceContract) {
      const liveWithContract = await loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: reqRepo,
        epicCompilationRepo: epicRepo,
        architecturePolicyRepo: archPolicyRepo,
        now: NOW
      });
      const digestManifest = buildLiveCandidateDigestManifest({
        live: liveWithContract,
        acceptanceContract
      });

      if (opts.approveCandidate !== false) {
        if (!digestManifest || !acceptanceContract) {
          throw new Error('digestManifest or acceptanceContract is undefined');
        }
        const approvalRecord = createEpicCandidateApprovalRecord({
          id: createEpicCandidateApprovalId(`APPR-${sfx}`),
          productId: PRODUCT_ID,
          initiativeId: initId,
          candidateId: candidate.id,
          candidateVersion: candidate.candidateVersion,
          candidateDigest: digestManifest.candidateDigest,
          digestManifest: digestManifest.manifest,
          acceptanceContractRevisionId: acceptanceContract.id,
          acceptanceContractDigest: acceptanceContract.acceptanceContractDigest,
          actor: APPROVAL_ACTOR,
          rationale: 'Approved for handoff',
          decidedAt: NOW
        });
        await epicRepo.approveCandidateAtomic({
          candidateId: candidate.id,
          productId: PRODUCT_ID,
          expectedCandidateVersion: candidate.candidateVersion,
          expectedCandidateDigest: digestManifest.candidateDigest,
          approvalRecord,
          updatedReadiness: candidate.readiness,
          now: NOW
        });
      }
    }

    return {
      candidate,
      designRevId,
      designArtifactId,
      assetHash,
      sourceId,
      sourceRevisionId: srcRev.revision.id
    };
  }

  it('renders reproducible self-contained package with conditional artifacts, architecture, design assets, and approved excerpts; blocks on archive corruption', async () => {
    const seeded = await seedFullCandidate({
      suffix: 'E2E',
      mode: 'registered-execution',
      designRequired: true,
      includeConditionalArtifacts: true
    });

    const locator = createExternalDesignAssetLocator({
      id: 'edl-e2e-1' as never,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      designArtifactId: seeded.designArtifactId!,
      designRevisionId: seeded.designRevId!,
      assetRelativePath: 'screens/dashboard.png',
      expectedContentHash: seeded.assetHash!,
      target: {
        kind: 'git-commit-path',
        provider: 'github',
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        path: 'docs/design/screens/dashboard.png'
      },
      pinnedBy: APPROVAL_ACTOR,
      pinnedAt: NOW
    });
    await epicRepo.upsertExternalDesignAssetLocators({
      candidateId: seeded.candidate.id,
      productId: PRODUCT_ID,
      locators: [locator]
    });

    const excerptUc = new ApproveSourceDisclosureExcerptUseCase(epicRepo, reqRepo, authz);
    await excerptUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      sourceId: seeded.sourceId,
      sourceRevisionId: seeded.sourceRevisionId,
      locator: 'L1',
      excerptText: 'Approved non-sensitive excerpt for agent.',
      rationale: 'Needed for context',
      actor: HUMAN_ACTOR
    });

    const verifiedVerifier: IExternalArtifactVerifierPort = {
      verifyDesignAssetLocator: async (p): Promise<ExternalDesignAssetVerificationOutcome> => ({
        assetRelativePath: p.locator.assetRelativePath,
        designArtifactId: p.locator.designArtifactId,
        designRevisionId: p.locator.designRevisionId,
        expectedContentHash: p.locator.expectedContentHash,
        status: 'verified',
        locatorRef: p.locator.id,
        target: p.locator.target,
        observedContentHash: p.locator.expectedContentHash,
        observedByteCount: 8,
        message: 'Verified'
      })
    };

    const previewUc = new PreviewEpicHandoffPackageUseCase(
      epicRepo,
      reqRepo,
      authz,
      archPolicyRepo,
      objectStore,
      undefined,
      verifiedVerifier
    );
    const preview = await previewUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      actor: HUMAN_ACTOR
    });
    expect(preview.blockers).toEqual([]);
    expect(preview.isExportReady).toBe(true);
    expect(preview.excludedItems.some((e) => e.category === 'raw-source')).toBe(true);

    const renderUc = new RenderEpicHandoffPackageUseCase(
      epicRepo,
      reqRepo,
      objectStore,
      authz,
      archPolicyRepo,
      undefined,
      verifiedVerifier
    );
    const first = await renderUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      expectedDisclosurePreviewDigest: preview.disclosurePreviewDigest,
      actor: HUMAN_ACTOR
    });
    expect(first.reusedExisting).toBe(false);

    // Repeated render is idempotent with identical digest and archive hash
    const second = await renderUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      actor: HUMAN_ACTOR
    });
    expect(second.reusedExisting).toBe(true);
    expect(second.handoffPackage.packageDigest).toBe(first.handoffPackage.packageDigest);
    expect(second.handoffPackage.archiveSha256).toBe(first.handoffPackage.archiveSha256);

    // Extract .tar.gz and verify self-contained documents & conditional artifacts
    const getUc = new GetEpicHandoffPackageUseCase(epicRepo, objectStore, authz);
    const dl = await getUc.download({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      packageId: first.handoffPackage.id,
      actor: HUMAN_ACTOR
    });
    const extracted = extractTarGzEntries(dl.archiveBuffer);
    const paths = extracted.map((e) => e.path);
    expect(paths).toContain('manifest.json');
    expect(paths).toContain('README.md');
    expect(paths).toContain('architecture/architecture-policy.md');
    expect(paths).toContain('architecture/domain-model.md');
    expect(paths.some((p) => p.startsWith('architecture/ADR-001-'))).toBe(true);
    expect(paths).toContain('architecture/bootstrap-checklist.md');
    expect(paths).toContain('shared-design/artifacts/process-diagram.mmd');
    expect(paths).toContain('shared-design/artifacts/state-diagram.mmd');
    expect(paths).toContain('shared-design/artifacts/prototype.tsx');
    expect(paths).toContain('design/screen-manifest.json');
    expect(paths).toContain('design/initiative/screens/dashboard.png');
    expect(paths).toContain('provenance/approved-source-excerpts.md');
    expect(paths.some((p) => p.startsWith('stories/001-'))).toBe(true);
    expect(paths.some((p) => p.startsWith('stories/002-'))).toBe(true);

    // Raw private source secret must never appear anywhere in the package
    const combinedText = extracted.map((e) => e.data.toString('utf8')).join('\n');
    expect(combinedText).not.toContain('SECRET_INTERNAL_NOTE=do-not-export-raw');
    expect(combinedText).toContain('Approved non-sensitive excerpt for agent.');

    // Disclosure digest mismatch fails closed
    await expect(
      renderUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: seeded.candidate.id,
        expectedDisclosurePreviewDigest: 'f'.repeat(64),
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(HandoffPackageDisclosureMismatchError);

    // Corrupted archive in object store fails closed instead of inserting duplicate package (F-8809b817)
    await objectStore.putObject(first.handoffPackage.archiveObjectKey, Buffer.from('corrupted'), {
      contentType: 'application/gzip',
      overwrite: true
    });
    await expect(
      renderUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: seeded.candidate.id,
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(HandoffPackageArtifactIntegrityError);
  });

  it('scans text-bearing design assets (DESIGN.md / HTML) for secrets and blocks when externalArtifactVerifier is omitted', async () => {
    const seeded = await seedFullCandidate({
      suffix: 'SEC',
      mode: 'registered-execution',
      designRequired: true,
      designContent: {
        relativePath: 'DESIGN.md',
        mimeType: 'text/markdown',
        bytes: Buffer.from('# Design\nToken: github_pat_11AAAAAAABBBBBBBCCCCCCDDDDDD\n', 'utf8')
      }
    });

    const locator = createExternalDesignAssetLocator({
      id: 'edl-sec-1' as never,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      designArtifactId: seeded.designArtifactId!,
      designRevisionId: seeded.designRevId!,
      assetRelativePath: 'DESIGN.md',
      expectedContentHash: seeded.assetHash!,
      target: {
        kind: 'git-commit-path',
        provider: 'github',
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        path: 'DESIGN.md'
      },
      pinnedBy: APPROVAL_ACTOR,
      pinnedAt: NOW
    });
    await epicRepo.upsertExternalDesignAssetLocators({
      candidateId: seeded.candidate.id,
      productId: PRODUCT_ID,
      locators: [locator]
    });

    // Omit externalArtifactVerifier -> must fail closed with EXTERNAL_VISUAL_VERIFIER_UNAVAILABLE (F-1c9c7356)
    // AND secret scanner must catch github_pat_ in DESIGN.md (F-f62ff5f7)
    const assembled = await assembleEpicHandoffPackage({
      candidate: seeded.candidate,
      requestedPackageKind: 'executable-handoff-package',
      epicCompilationRepo: epicRepo,
      requirementsRepo: reqRepo,
      architecturePolicyRepo: archPolicyRepo,
      objectStore
    });

    expect(assembled.isExportReady).toBe(false);
    expect(assembled.blockers.map((b) => b.code)).toContain('EXTERNAL_VISUAL_VERIFIER_UNAVAILABLE');
    expect(assembled.blockers.map((b) => b.code)).toContain('SENSITIVE_DATA_DETECTED');
    expect(assembled.secretFindings.some((f) => f.location.includes('DESIGN.md'))).toBe(true);
  });

  it('blocks unapproved or missing-architecture candidates, and supports watermarked planning-only download for greenfield', async () => {
    const unapproved = await seedFullCandidate({
      suffix: 'UNAPPR',
      mode: 'registered-execution',
      approveCandidate: false,
      includeArchitecture: false
    });

    const renderUc = new RenderEpicHandoffPackageUseCase(
      epicRepo,
      reqRepo,
      objectStore,
      authz,
      archPolicyRepo
    );
    await expect(
      renderUc.execute({
        productId: PRODUCT_ID,
        initiativeId: INITIATIVE_ID,
        candidateId: unapproved.candidate.id,
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicHandoffPackageBlockedError);

    const gfInitId = createInitiativeId('init-147-gf');
    const greenfield = await seedFullCandidate({
      suffix: 'GF',
      initiativeId: gfInitId,
      mode: 'greenfield-planning-only',
      approveCandidate: false
    });

    // Executable render fails closed for unseeded greenfield
    await expect(
      renderUc.execute({
        productId: PRODUCT_ID,
        initiativeId: gfInitId,
        candidateId: greenfield.candidate.id,
        actor: HUMAN_ACTOR
      })
    ).rejects.toThrow(EpicHandoffPackageBlockedError);

    // Planning-only download succeeds with watermark and isExportReady=false
    const planningUc = new ExportPlanningOnlyPackageUseCase(
      epicRepo,
      reqRepo,
      authz,
      archPolicyRepo,
      objectStore
    );
    const planningRes = await planningUc.execute({
      productId: PRODUCT_ID,
      initiativeId: gfInitId,
      candidateId: greenfield.candidate.id,
      actor: HUMAN_ACTOR
    });
    expect(planningRes.isExportReady).toBe(false);
    const extracted = extractTarGzEntries(planningRes.archiveBuffer);
    const manifestJson = JSON.parse(
      extracted.find((e) => e.path === 'manifest.json')!.data.toString('utf8')
    );
    expect(manifestJson.isExportReady).toBe(false);
    expect(manifestJson.executableBatchManifestEligible).toBe(false);
    expect(manifestJson.watermark).toBe(PLANNING_ONLY_WATERMARK);
    const readme = extracted.find((e) => e.path === 'README.md')?.data.toString('utf8') ?? '';
    expect(readme).toContain(PLANNING_ONLY_WATERMARK);
  });

  it('verifies immutable-artifact-uri and streams size limit fail-closed before buffering entire payload', async () => {
    const payload = Buffer.from('hello-immutable-artifact');
    const payloadHash = sha256Hex(payload);
    const reader = new GitHubRepositoryReaderAdapter({
      allowedRepositories: ['acme/web-app'],
      readToken: 'ghp_test',
      fetchImpl: async () => new Response('', { status: 404 })
    });

    const verifier = new ExternalArtifactVerifierAdapter({
      repositoryReader: reader,
      defaultMaxBytes: 100,
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.includes('oversized-stream')) {
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new Uint8Array(60));
              controller.enqueue(new Uint8Array(60));
              controller.close();
            }
          });
          return new Response(stream, { status: 200 });
        }
        return new Response(payload, { status: 200 });
      }
    });

    const locator = createExternalDesignAssetLocator({
      id: 'edl-uri-1' as never,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: createEpicCompilationCandidateId('cand-uri'),
      designArtifactId: createDesignArtifactId('da-uri'),
      designRevisionId: createDesignArtifactRevisionId('dar-uri'),
      assetRelativePath: 'screens/home.png',
      expectedContentHash: payloadHash,
      target: {
        kind: 'immutable-artifact-uri',
        provider: 'immutable-http',
        uri: `https://artifacts.example.com/sha256/${payloadHash}/home.png`
      },
      pinnedBy: APPROVAL_ACTOR,
      pinnedAt: NOW
    });

    const okOutcome = await verifier.verifyDesignAssetLocator({
      locator,
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: [],
      allowedArtifactOrigins: ['https://artifacts.example.com']
    });
    expect(okOutcome.status).toBe('verified');

    const unauthOutcome = await verifier.verifyDesignAssetLocator({
      locator,
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: [],
      allowedArtifactOrigins: ['https://other.example.com']
    });
    expect(unauthOutcome.status).toBe('unauthorized_location');

    const oversizedLocator = createExternalDesignAssetLocator({
      id: 'edl-uri-2' as never,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: createEpicCompilationCandidateId('cand-uri'),
      designArtifactId: createDesignArtifactId('da-uri'),
      designRevisionId: createDesignArtifactRevisionId('dar-uri'),
      assetRelativePath: 'screens/big.png',
      expectedContentHash: payloadHash,
      target: {
        kind: 'immutable-artifact-uri',
        provider: 'immutable-http',
        uri: `https://artifacts.example.com/sha256/${payloadHash}/oversized-stream.png`
      },
      pinnedBy: APPROVAL_ACTOR,
      pinnedAt: NOW
    });

    const sizeOutcome = await verifier.verifyDesignAssetLocator({
      locator: oversizedLocator,
      expectedMimeType: 'image/png',
      allowedRepositorySlugs: [],
      allowedArtifactOrigins: ['https://artifacts.example.com']
    });
    expect(sizeOutcome.status).toBe('size_exceeded');
  });

  it('tracks and verifies pinned external locators for design-first with required=false without hard-blocking when locator is omitted', async () => {
    const seeded = await seedFullCandidate({
      suffix: 'NONREQ',
      mode: 'registered-execution',
      designRequired: true
    });

    const nonRequiredCandidate: EpicCompilationCandidate = {
      ...seeded.candidate,
      inputManifest: {
        ...seeded.candidate.inputManifest,
        designBranch: {
          ...seeded.candidate.inputManifest.designBranch,
          mode: 'design-first',
          required: false
        }
      }
    };

    const excerptUc = new ApproveSourceDisclosureExcerptUseCase(epicRepo, reqRepo, authz);
    await excerptUc.execute({
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      sourceId: seeded.sourceId,
      sourceRevisionId: seeded.sourceRevisionId,
      locator: 'L1',
      excerptText: 'Approved non-sensitive excerpt for agent.',
      rationale: 'Needed for context',
      actor: HUMAN_ACTOR
    });

    // 1. Omitted external locator: tracked in externalDesignVerifications as missing_locator, but NOT a hard blocker
    const withoutLocator = await assembleEpicHandoffPackage({
      candidate: nonRequiredCandidate,
      requestedPackageKind: 'executable-handoff-package',
      requirementsRepo: reqRepo,
      epicCompilationRepo: epicRepo,
      architecturePolicyRepo: archPolicyRepo,
      objectStore
    });
    expect(
      withoutLocator.blockers.some((b) => b.code === 'REQUIRED_EXTERNAL_VISUAL_LOCATOR_MISSING')
    ).toBe(false);
    expect(
      withoutLocator.externalDesignVerifications.some((v) => v.status === 'missing_locator')
    ).toBe(true);

    // 2. Pinned external locator with hash mismatch: still verified and fails closed
    const locator = createExternalDesignAssetLocator({
      id: 'edl-nonreq-1' as never,
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: seeded.candidate.id,
      designArtifactId: seeded.designArtifactId!,
      designRevisionId: seeded.designRevId!,
      assetRelativePath: 'screens/dashboard.png',
      expectedContentHash: seeded.assetHash!,
      target: {
        kind: 'git-commit-path',
        provider: 'github',
        repositorySlug: 'acme/web-app',
        commitSha: COMMIT_SHA,
        path: 'docs/design/screens/dashboard.png'
      },
      pinnedBy: APPROVAL_ACTOR,
      pinnedAt: NOW
    });
    await epicRepo.upsertExternalDesignAssetLocators({
      candidateId: seeded.candidate.id,
      productId: PRODUCT_ID,
      locators: [locator]
    });

    const mismatchVerifier: IExternalArtifactVerifierPort = {
      verifyDesignAssetLocator: async (p): Promise<ExternalDesignAssetVerificationOutcome> => ({
        assetRelativePath: p.locator.assetRelativePath,
        designArtifactId: p.locator.designArtifactId,
        designRevisionId: p.locator.designRevisionId,
        expectedContentHash: p.locator.expectedContentHash,
        status: 'hash_mismatch',
        locatorRef: p.locator.id,
        target: p.locator.target,
        observedContentHash: 'f'.repeat(64),
        message: 'Hash mismatch'
      })
    };

    const withMismatch = await assembleEpicHandoffPackage({
      candidate: nonRequiredCandidate,
      requestedPackageKind: 'executable-handoff-package',
      requirementsRepo: reqRepo,
      epicCompilationRepo: epicRepo,
      architecturePolicyRepo: archPolicyRepo,
      objectStore,
      externalArtifactVerifier: mismatchVerifier
    });
    expect(
      withMismatch.blockers.some((b) => b.code === 'EXTERNAL_VISUAL_ASSET_HASH_MISMATCH')
    ).toBe(true);
  });
});
