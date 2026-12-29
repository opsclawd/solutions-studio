import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createAuthenticatedActor,
  createBackgroundJob,
  createBackgroundJobId,
  createCandidateFinding,
  createContextManifest,
  createContextManifestId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createDiscoverySession,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createSourceId,
  createSourceRevisionId,
  DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
  HumanActorRequiredForApprovalError
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { CreateRequirementsBaselineUseCase } from '../../../src/application/use-cases/CreateRequirementsBaselineUseCase.js';
import { EvaluateDiscoveryStalenessUseCase } from '../../../src/application/use-cases/discovery/IterativeReconciliationUseCases.js';
import {
  EvaluateDiscoveryReadinessUseCase,
  FreezeDiscoveryBaselineUseCase,
  ReopenDiscoveryScopeUseCase
} from '../../../src/application/use-cases/discovery/DiscoveryReadinessUseCases.js';
import {
  DiscoveryReadinessBlockedError,
  StaleDiscoveryReadinessError
} from '../../../src/application/use-cases/ClarificationProposalErrors.js';
import { CompileDiscoverySessionUseCase } from '../../../src/application/use-cases/discovery/DiscoverySessionUseCases.js';

const NOW = createInstant('2026-12-21T12:00:00Z');
const DIGEST_A = 'a'.repeat(64);
const PRODUCT_ID = createProductId('prod-ready');
const INITIATIVE_ID = createInitiativeId('init-ready');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const SESSION_ID = createDiscoverySessionId('ds-ready');
const HUMAN_ACTOR = createAuthenticatedActor({
  id: createActorId('founder-1'),
  name: 'Founder One',
  actorType: 'human',
  capabilities: ['product:manage', 'candidate:approve', 'baseline:create']
});
const AGENT_ACTOR = createAuthenticatedActor({
  id: createActorId('agent-1'),
  name: 'Automation Agent',
  actorType: 'agent',
  capabilities: ['baseline:create']
});

describe('DiscoveryReadinessUseCases', () => {
  let tmpDir: string;
  let requirementsRepository: FilesystemRequirementsRepository;
  let jobRepository: FilesystemBackgroundJobRepository;
  let evaluateUseCase: EvaluateDiscoveryReadinessUseCase;
  let freezeUseCase: FreezeDiscoveryBaselineUseCase;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'readiness-uc-'));
    requirementsRepository = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepository = new FilesystemBackgroundJobRepository(tmpDir);

    await requirementsRepository.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        slug: 'prod-ready',
        name: 'Readiness Product',
        createdAt: NOW,
        createdBy: HUMAN_ACTOR.id
      })
    );
    await requirementsRepository.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        slug: 'init-ready',
        name: 'Readiness Initiative',
        lifecycleState: 'ACTIVE',
        createdAt: NOW,
        createdBy: HUMAN_ACTOR.id
      })
    );
    const session = createDiscoverySession({
      id: SESSION_ID,
      scope: SCOPE,
      title: 'Checkout Discovery',
      featureIntentSummary: 'Checkout approval flow',
      featureIntentDigest: DIGEST_A,
      latestJobId: createBackgroundJobId('job-init'),
      createdBy: HUMAN_ACTOR.id,
      createdAt: NOW
    });
    const job = {
      ...createBackgroundJob({
        id: createBackgroundJobId('job-init'),
        kind: 'requirements-compile',
        scope: SCOPE,
        sessionId: SESSION_ID,
        totalStages: 4,
        inputManifest: createJobInputManifest({
          scope: SCOPE,
          operationType: 'requirements-compile',
          inputDigest: DIGEST_A,
          parametersSummary: 'init'
        }),
        createdBy: HUMAN_ACTOR.id,
        createdAt: NOW
      }),
      status: 'succeeded' as const,
      completedAt: NOW
    };
    await jobRepository.createSessionAndJobAtomic({ session, job });

    const srcId = createSourceId('src-1');
    const captured = await requirementsRepository.captureSourceRevision({
      sourceId: srcId,
      sourceType: 'knowledge-document',
      title: 'Intent',
      markdownText: 'Checkout requires founder approval.',
      capturedAt: NOW,
      actorId: HUMAN_ACTOR.id,
      scope: SCOPE
    });
    const srevId = captured.revision.id;

    const reqId = createRequirementId('REQ-1');
    const revId = createRequirementRevisionId('REQ-1-r1');
    await requirementsRepository.saveRequirementRevision(
      createRequirementRevision({
        id: revId,
        requirementId: reqId,
        revision: 1,
        origin: 'EXPLICIT',
        category: 'business-rule',
        statement: 'Checkout requires founder approval.',
        evidence: [createEvidenceReference(srevId, createEvidenceLocator('line:1'))],
        reviewState: 'ACCEPTED',
        resolutionState: 'CLEAR',
        scope: SCOPE
      })
    );
    await requirementsRepository.appendReconciliationRecord({
      id: 'rec-1',
      entityType: 'requirement',
      entityId: reqId,
      requirementRevisionId: revId,
      action: 'ACCEPT',
      previousReviewState: undefined,
      newReviewState: 'ACCEPTED',
      rationale: 'Confirmed by founder',
      actorId: HUMAN_ACTOR.id,
      recordedAt: NOW,
      scope: SCOPE
    });

    const createBaselineUseCase = new CreateRequirementsBaselineUseCase(requirementsRepository);
    const stalenessUseCase = new EvaluateDiscoveryStalenessUseCase({
      requirementsRepository,
      jobRepository
    });
    evaluateUseCase = new EvaluateDiscoveryReadinessUseCase({
      requirementsRepository,
      jobRepository
    });
    freezeUseCase = new FreezeDiscoveryBaselineUseCase({
      requirementsRepository,
      jobRepository,
      evaluateDiscoveryReadinessUseCase: evaluateUseCase,
      createRequirementsBaselineUseCase: createBaselineUseCase,
      evaluateDiscoveryStalenessUseCase: stalenessUseCase
    });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('evaluates readiness and freezes an initial baseline with exact digest confirmation', async () => {
    const report = await evaluateUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR
    });
    expect(report.isReady).toBe(true);
    expect(report.recommendedBaselineAction).toBe('freeze-initial');

    const frozen = await freezeUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR,
      expectedReadinessDigest: report.readinessInputDigest,
      confirmExactBaselineInput: true
    });
    expect(frozen.baseline.requirementRevisions).toEqual(['REQ-1-r1']);
    expect(frozen.baseline.sessionId).toBe(SESSION_ID);
  });

  it('fails closed for non-human actor, stale readiness digest, and open blockers', async () => {
    const report = await evaluateUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR
    });

    await expect(
      freezeUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: AGENT_ACTOR,
        expectedReadinessDigest: report.readinessInputDigest,
        confirmExactBaselineInput: true
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    await expect(
      freezeUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: HUMAN_ACTOR,
        expectedReadinessDigest: 'f'.repeat(64),
        confirmExactBaselineInput: true
      })
    ).rejects.toThrow(StaleDiscoveryReadinessError);

    await requirementsRepository.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('FIND-DESIGN-1'),
        type: 'design-conflict',
        affectedRequirementRevisions: [createRequirementRevisionId('REQ-1-r1')],
        evidence: [
          createEvidenceReference(
            createSourceRevisionId('srev-1'),
            createEvidenceLocator('design:da-1:rev:1:screen:checkout')
          )
        ],
        discoveredBy: 'model',
        disposition: 'OPEN',
        severity: 'blocker',
        scope: SCOPE
      })
    );

    const blockedReport = await evaluateUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR
    });
    expect(blockedReport.isReady).toBe(false);

    await expect(
      freezeUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: HUMAN_ACTOR,
        expectedReadinessDigest: blockedReport.readinessInputDigest,
        confirmExactBaselineInput: true
      })
    ).rejects.toThrow(DiscoveryReadinessBlockedError);
  });

  it('reopens discovery scope without losing the prior frozen baseline', async () => {
    const report = await evaluateUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR
    });
    const frozen = await freezeUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR,
      expectedReadinessDigest: report.readinessInputDigest,
      confirmExactBaselineInput: true
    });

    const compileUseCase = new CompileDiscoverySessionUseCase({
      requirementsRepository,
      jobRepository
    });
    const reopenUseCase = new ReopenDiscoveryScopeUseCase({
      requirementsRepository,
      jobRepository,
      compileDiscoverySessionUseCase: compileUseCase
    });

    const reopened = await reopenUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR,
      featureIntent: 'Checkout requires founder approval and audit log.',
      rationale: 'Add audit log requirement for successor baseline',
      idempotencyKey: 'reopen-1'
    });
    expect(reopened.previousBaselineId).toBe(frozen.baseline.id);
    expect(reopened.job.status).toBe('queued');
    expect(reopened.idempotentReplay).toBe(false);

    const replay = await reopenUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR,
      featureIntent: 'Checkout requires founder approval and audit log.',
      rationale: 'Add audit log requirement for successor baseline',
      idempotencyKey: 'reopen-1'
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.job.id).toBe(reopened.job.id);

    const preserved = await requirementsRepository.getRequirementsBaseline(
      frozen.baseline.id,
      SCOPE
    );
    expect(preserved?.id).toBe(frozen.baseline.id);
  });

  it('fails closed when explicit requirementRevisionIds, policyConstraintRevisionIds, or contextManifestId are missing in scope', async () => {
    await expect(
      evaluateUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: HUMAN_ACTOR,
        requirementRevisionIds: ['REQ-MISSING-r1']
      })
    ).rejects.toThrow('REQ-MISSING-r1');

    await expect(
      evaluateUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: HUMAN_ACTOR,
        policyConstraintRevisionIds: ['POL-MISSING-r1']
      })
    ).rejects.toThrow('POL-MISSING-r1');

    await expect(
      evaluateUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: HUMAN_ACTOR,
        contextManifestId: 'cm-does-not-exist'
      })
    ).rejects.toThrow('cm-does-not-exist');
  });

  it('loads initiative-scoped design artifact revisions using da.scope so readiness does not falsely block', async () => {
    const designArtifactId = createDesignArtifactId('des-init-1');
    const designRevisionId = createDesignArtifactRevisionId('desrev-init-1');
    const companionSourceId = createSourceId('src-des-1');
    const companionSourceRevisionId = createSourceRevisionId('src-des-1-R1');

    const artifact = createDesignArtifact({
      id: designArtifactId,
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      title: 'Initiative Design Package',
      companionSourceId,
      lifecycleState: 'ACTIVE',
      activeRevisionId: designRevisionId,
      latestRevisionNumber: 1,
      createdAt: NOW,
      createdBy: HUMAN_ACTOR.id,
      updatedAt: NOW,
      updatedBy: HUMAN_ACTOR.id
    });
    const designRev = createDesignArtifactRevision({
      id: designRevisionId,
      designArtifactId,
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      revision: 1,
      companionSourceRevisionId,
      manifestDigest: DIGEST_A,
      sourceAttribution: {
        sourceTool: 'manual'
      },
      screens: [],
      assets: [
        {
          assetId: 'asset-rules-1',
          relativePath: 'rules.md',
          mimeType: 'text/markdown',
          assetRole: 'design-rules',
          byteCount: 42,
          contentHash: DIGEST_A,
          objectKey: `design/${DIGEST_A}`
        }
      ],
      evidenceLocators: [],
      visualIntentStatus: 'PROPOSED_REFERENCE',
      createdAt: NOW,
      createdBy: HUMAN_ACTOR.id
    });
    await requirementsRepository.saveDesignArtifact(artifact);
    await requirementsRepository.saveDesignArtifactRevision(designRev);

    const manifest = createContextManifest({
      id: createContextManifestId('cm-design-1'),
      productId: PRODUCT_ID,
      scope: SCOPE,
      operationType: 'discovery',
      contextHash: DIGEST_A,
      bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: NOW
      },
      sources: [],
      designContext: {
        hasDesignArtifacts: true,
        requireDesignArtifacts: false,
        pinnedArtifacts: [
          {
            designArtifactId,
            revisionId: designRevisionId,
            revisionNumber: 1,
            artifactKind: 'initiative-design-package',
            applicability: 'initiative-override',
            title: 'Initiative Design Package',
            manifestDigest: DIGEST_A,
            companionSourceRevisionId,
            required: false,
            selectionRationale: 'Pinned initiative design package',
            visualIntentStatus: 'PROPOSED_REFERENCE',
            authorityClassification: 'proposed-visual-reference',
            sourceAttribution: {
              sourceTool: 'manual'
            },
            screens: [],
            evidenceLocators: [],
            includedTextAssets: [],
            referencedBinaryAssets: []
          }
        ],
        visualInspectionDisclosure: {
          imageAnalysisSupported: false,
          visualInspectionStatus: 'metadata-only-not-inspected',
          requiresFounderStructuredObservationForVisualClaims: true,
          notice: 'No visual inspection performed'
        },
        conflicts: []
      },
      exclusions: [],
      truncations: [],
      createdAt: NOW,
      createdBy: HUMAN_ACTOR.id
    });
    await requirementsRepository.saveContextManifest(manifest);

    // Simulate PostgresRequirementsRepository strict scope_kind filtering
    const originalList =
      requirementsRepository.listDesignArtifactRevisions.bind(requirementsRepository);
    const observedScopes: string[] = [];
    requirementsRepository.listDesignArtifactRevisions = async (id, queryScope) => {
      observedScopes.push(queryScope?.kind ?? 'none');
      const all = await originalList(id, queryScope);
      return all.filter(
        (r) =>
          !queryScope ||
          (r.scope.kind === queryScope.kind &&
            r.scope.productId === queryScope.productId &&
            (queryScope.kind !== 'initiative' ||
              (r.scope.kind === 'initiative' && r.scope.initiativeId === queryScope.initiativeId)))
      );
    };

    const report = await evaluateUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: HUMAN_ACTOR,
      contextManifestId: manifest.id
    });

    expect(observedScopes).toContain('initiative');
    expect(report.blockers.filter((b) => b.code === 'DESIGN_EVIDENCE_BLOCKED')).toHaveLength(0);
    expect(report.isReady).toBe(true);
  });
});
