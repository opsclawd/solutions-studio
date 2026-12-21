import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  createActorId,
  createAuthenticatedActor,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  createBackgroundJob,
  createBackgroundJobId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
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
  createRequirementsBaselineId,
  createSourceId,
  createSourceRevisionId,
  createStoryId,
  type JobAttemptId
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import {
  RecordFounderDecisionUseCase,
  ReverseFounderDecisionUseCase
} from '../../../src/application/use-cases/discovery/FounderDecisionUseCases.js';
import {
  EvaluateDiscoveryStalenessUseCase,
  FreezeSuccessorBaselineUseCase,
  ReconcileDiscoveryDecisionsUseCase
} from '../../../src/application/use-cases/discovery/IterativeReconciliationUseCases.js';
import {
  AssembleProductContextUseCase,
  GetContextManifestUseCase
} from '../../../src/application/use-cases/product/ContextAssemblyUseCases.js';
import { DiscoveryCompilationStagePipeline } from '../../../src/application/jobs/DiscoveryCompilationStagePipeline.js';
import { CompileRequirementsUseCase } from '../../../src/application/use-cases/CompileRequirementsUseCase.js';
import { ReconcileRequirementsUseCase } from '../../../src/application/use-cases/ReconcileRequirementsUseCase.js';
import { RecordRequirementsDiscoveryUseCase } from '../../../src/application/use-cases/RecordRequirementsDiscoveryUseCase.js';
import { AnalyzeDiscoveryGapsUseCase } from '../../../src/application/use-cases/AnalyzeDiscoveryGapsUseCase.js';
import { GenerateClarificationProposalsUseCase } from '../../../src/application/use-cases/GenerateClarificationProposalsUseCase.js';
import { CreateRequirementsBaselineUseCase } from '../../../src/application/use-cases/CreateRequirementsBaselineUseCase.js';
import type {
  IGenerationGateway,
  GenerationResult
} from '../../../src/application/ports/generation/IGenerationGateway.js';

const NOW = createInstant('2026-12-21T12:00:00Z');
const PRODUCT_ID = createProductId('prod-1');
const INITIATIVE_ID = createInitiativeId('init-1');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const SESSION_ID = createDiscoverySessionId('dsess-1');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);

const FOUNDER_ACTOR = createAuthenticatedActor({
  id: 'founder-1',
  actorType: 'human',
  name: 'Founder One',
  capabilities: ['candidate:approve', 'baseline:create', 'requirements:reconcile']
});

describe('IterativeReconciliationUseCases', () => {
  let tmpDir: string;
  let repo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let authorizer: DefaultAuthorizationPolicy;
  let recordDecision: RecordFounderDecisionUseCase;
  let reverseDecision: ReverseFounderDecisionUseCase;
  let reconcileRequirements: ReconcileRequirementsUseCase;
  let createBaseline: CreateRequirementsBaselineUseCase;
  let evaluateStaleness: EvaluateDiscoveryStalenessUseCase;
  let freezeSuccessor: FreezeSuccessorBaselineUseCase;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'iter-reconcile-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
    authorizer = new DefaultAuthorizationPolicy();

    await repo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Test Product',
        slug: 'test-product',
        createdAt: NOW,
        createdBy: createActorId('founder-1')
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Test Initiative',
        slug: 'test-initiative',
        createdAt: NOW,
        createdBy: createActorId('founder-1')
      })
    );

    const featureSrc = await repo.captureSourceRevision({
      sourceId: createSourceId('src-intent-1'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      intakeMethod: 'paste',
      title: 'Feature Intent',
      markdownText: '# Checkout\n\nAllow checkout.',
      capturedAt: NOW,
      actorId: createActorId('founder-1'),
      scope: SCOPE
    });

    const session = createDiscoverySession({
      id: SESSION_ID,
      scope: SCOPE,
      title: 'Checkout Discovery',
      featureIntentSummary: 'Allow checkout.',
      featureIntentDigest: DIGEST_A,
      featureIntentSourceId: featureSrc.revision.sourceId,
      featureIntentSourceRevisionId: featureSrc.revision.id,
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-1'),
      kind: 'discovery',
      scope: SCOPE,
      sessionId: SESSION_ID,
      inputManifest: createJobInputManifest({
        operationType: 'discovery',
        scope: SCOPE,
        sessionId: SESSION_ID,
        inputDigest: DIGEST_A,
        parametersSummary: 'Allow checkout.'
      }),
      totalStages: 6,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate scope & pinned context',
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    await jobRepo.createSessionAndJobAtomic({ session, job });

    const req1 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Users can check out.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'PENDING',
      resolutionState: 'UNRESOLVED',
      evidence: [
        createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
      ],
      scope: SCOPE
    });
    await repo.saveRequirementRevision(req1);

    const finding1 = createCandidateFinding({
      id: createFindingId('find-1'),
      type: 'temporal-ambiguity',
      affectedRequirementRevisions: [req1.id],
      evidence: [
        createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
      ],
      discoveredBy: 'model',
      disposition: 'OPEN',
      severity: 'blocker',
      scope: SCOPE
    });
    await repo.saveCandidateFinding(finding1);

    const proposal1 = createClarificationProposal({
      id: createClarificationProposalId('cprop-1'),
      version: 1,
      scope: SCOPE,
      sessionId: SESSION_ID,
      inputDigest: DIGEST_A,
      groupKey: DIGEST_B,
      status: 'OPEN',
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [finding1.id],
      affectedRequirementRevisionIds: [req1.id],
      affectedScopeSummary: 'Checkout',
      question: 'Support guest checkout?',
      whyMaterial: 'Changes auth flow',
      alternatives: [
        {
          id: 'alt-1',
          label: 'Guest allowed',
          description: 'Allow guest checkout',
          tradeoffs: ['More surface']
        },
        {
          id: 'alt-2',
          label: 'Account required',
          description: 'Require user account',
          tradeoffs: ['Higher friction']
        }
      ],
      recommendedAlternativeId: 'alt-1',
      recommendationRationale: 'Reduces friction',
      recommendationTradeoffs: ['More surface'],
      evidence: [
        createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
      ],
      establishedFacts: [
        {
          statement: 'Checkout is required',
          evidence: [
            createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
          ]
        }
      ],
      explicitAssumptions: [],
      isDesignRelated: false,
      designReferences: [],
      createdBy: createActorId('system'),
      createdAt: NOW,
      updatedAt: NOW
    });
    await repo.saveClarificationProposal(proposal1);

    const deps = {
      requirementsRepository: repo,
      jobRepository: jobRepo,
      authorizer
    };
    recordDecision = new RecordFounderDecisionUseCase(deps);
    reverseDecision = new ReverseFounderDecisionUseCase(deps);
    reconcileRequirements = new ReconcileRequirementsUseCase(repo);
    createBaseline = new CreateRequirementsBaselineUseCase(repo);
    evaluateStaleness = new EvaluateDiscoveryStalenessUseCase({
      requirementsRepository: repo,
      jobRepository: jobRepo
    });
    freezeSuccessor = new FreezeSuccessorBaselineUseCase({
      requirementsRepository: repo,
      jobRepository: jobRepo,
      authorizationPolicy: authorizer,
      createRequirementsBaselineUseCase: createBaseline,
      evaluateDiscoveryStalenessUseCase: evaluateStaleness
    });
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  function makeReconcileUseCase(gateway: IGenerationGateway) {
    return new ReconcileDiscoveryDecisionsUseCase({
      requirementsRepository: repo,
      jobRepository: jobRepo,
      authorizationPolicy: authorizer,
      assembleProductContextUseCase: new AssembleProductContextUseCase(repo),
      compileRequirementsUseCase: new CompileRequirementsUseCase(gateway, repo),
      reconcileRequirementsUseCase: reconcileRequirements,
      recordRequirementsDiscoveryUseCase: new RecordRequirementsDiscoveryUseCase(repo),
      analyzeDiscoveryGapsUseCase: new AnalyzeDiscoveryGapsUseCase(repo),
      generateClarificationProposalsUseCase: new GenerateClarificationProposalsUseCase(
        repo,
        gateway
      ),
      evaluateDiscoveryStalenessUseCase: evaluateStaleness
    });
  }

  it('captures immutable source revision, reconciles without partial approval, freezes B1, reverses decision, and freezes successor B2', async () => {
    // 1. Founder approves recommended option -> captures immutable SourceRevision and resolves finding
    const decided = await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_A,
      rationale: 'Allow guest checkout for MVP',
      actor: FOUNDER_ACTOR
    });
    expect(decided.decision.founderEvidenceSourceRevisionId).toBeTruthy();
    expect(decided.resolvedFindingIds).toEqual(['find-1']);

    // 2. Reconcile decisions using fake gateway that returns an impacted candidate revision
    const fakeGateway: IGenerationGateway = {
      generate: async (): Promise<GenerationResult> => ({
        text: JSON.stringify({
          requirements: [
            {
              requirementKey: 'REQ-1',
              statement: 'Users can check out as guests without creating an account.',
              category: 'business-rule',
              origin: 'EXPLICIT',
              evidence: [
                {
                  sourceRevisionId: decided.decision.founderEvidenceSourceRevisionId!,
                  locator: decided.decision.founderEvidenceRef!.locator
                }
              ]
            }
          ],
          findings: []
        }),
        metadata: { provider: 'fake', model: 'fake-1', durationMs: 1 }
      })
    };

    const reconcileUseCase = makeReconcileUseCase(fakeGateway);
    const rec1 = await reconcileUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      idempotencyKey: 'rec-key-1'
    });

    expect(rec1.idempotentReplay).toBe(false);
    expect(rec1.changedRequirements.revised.length).toBe(1);
    const r2Id = rec1.changedRequirements.revised[0].newRevisionId;
    const r2 = await repo.getRequirementRevision(r2Id, SCOPE);
    expect(r2?.reviewState).toBe('PENDING');
    expect(r2?.resolutionState).toBe('UNRESOLVED');

    // Idempotent replay returns identical run without duplicating revisions
    const rec1Replay = await reconcileUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      idempotencyKey: 'rec-key-1'
    });
    expect(rec1Replay.idempotentReplay).toBe(true);
    expect(rec1Replay.run.id).toBe(rec1.run.id);

    // 3. Human explicitly resolves & accepts R2, then freezes B1
    const resolvedR2 = await reconcileRequirements.resolveRequirement({
      revisionId: r2Id,
      rationale: 'Clear after guest checkout decision',
      actorId: 'founder-1',
      scope: SCOPE
    });
    const acceptedR2 = await reconcileRequirements.acceptRequirement({
      revisionId: resolvedR2.id,
      rationale: 'Accepted for MVP baseline',
      actorId: 'founder-1',
      scope: SCOPE
    });

    const b1 = await createBaseline.create({
      id: createRequirementsBaselineId('BASELINE-1'),
      requirementRevisionIds: [acceptedR2.id],
      createdBy: 'founder-1',
      scope: SCOPE,
      sessionId: SESSION_ID
    });
    expect(b1.id).toBe('BASELINE-1');

    // Record an export mapping on B1 to verify identity preservation
    await repo.saveBacklogExportMapping(
      createBacklogExportMapping({
        id: createBacklogExportMappingId('bmap-1'),
        storyId: createStoryId('STORY-1'),
        baselineId: b1.id,
        requirementRevisionIds: [acceptedR2.id],
        provider: 'github',
        externalContainer: 'org/repo',
        externalWorkItemId: 'ISSUE-101',
        externalUrl: 'https://github.com/org/repo/issues/101',
        exportContentHash: DIGEST_A,
        exportedAt: NOW,
        exportedBy: createActorId('founder-1'),
        scope: SCOPE
      })
    );

    // 4. Reverse decision to alt-2 -> creates decisionRevision 2 & superseding SourceRevision
    const reversed = await reverseDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'select-alternative',
      expectedProposalVersion: 2,
      expectedDecisionId: decided.decision.id,
      selectedAlternativeId: 'alt-2',
      rationale: 'Security requires user account for checkout',
      actor: FOUNDER_ACTOR
    });
    expect(reversed.decision.decisionRevision).toBe(2);
    expect(reversed.decision.supersedesDecisionId).toBe(decided.decision.id);
    expect(reversed.decision.founderEvidenceSourceRevisionId).not.toBe(
      decided.decision.founderEvidenceSourceRevisionId
    );

    // 5. Reconcile after reversal -> creates R3 in PENDING/UNRESOLVED
    const fakeGateway2: IGenerationGateway = {
      generate: async (): Promise<GenerationResult> => ({
        text: JSON.stringify({
          requirements: [
            {
              requirementKey: 'REQ-1',
              statement: 'Users must authenticate with an account before checkout.',
              category: 'business-rule',
              origin: 'EXPLICIT',
              evidence: [
                {
                  sourceRevisionId: reversed.decision.founderEvidenceSourceRevisionId!,
                  locator: reversed.decision.founderEvidenceRef!.locator
                }
              ]
            }
          ],
          findings: []
        }),
        metadata: { provider: 'fake', model: 'fake-1', durationMs: 1 }
      })
    };
    const rec2 = await makeReconcileUseCase(fakeGateway2).execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      idempotencyKey: 'rec-key-2'
    });
    const r3Id = (rec2.changedRequirements.revised[0] ?? rec2.changedRequirements.added[0])
      .newRevisionId;

    // 6. Accept R3 & freeze successor baseline B2
    const resolvedR3 = await reconcileRequirements.resolveRequirement({
      revisionId: r3Id,
      rationale: 'Resolved after security reversal',
      actorId: 'founder-1',
      scope: SCOPE
    });
    const acceptedR3 = await reconcileRequirements.acceptRequirement({
      revisionId: resolvedR3.id,
      rationale: 'Accepted for successor baseline',
      actorId: 'founder-1',
      scope: SCOPE
    });

    const frozen = await freezeSuccessor.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      id: 'BASELINE-2',
      requirementRevisions: [acceptedR3.id],
      supersedesBaselineId: 'BASELINE-1',
      supersessionRationale: 'Updated checkout auth per founder reversal'
    });

    expect(frozen.baseline.id).toBe('BASELINE-2');
    expect(frozen.baseline.supersedesBaselineId).toBe('BASELINE-1');
    expect(frozen.staleArtifacts.staleBaselines.length).toBe(1);
    expect(frozen.staleArtifacts.staleBaselines[0].supersededByBaselineId).toBe('BASELINE-2');
    expect(frozen.staleArtifacts.preservedExports[0].externalWorkItemId).toBe('ISSUE-101');
    expect(frozen.staleArtifacts.preservedExports[0].status).toBe('STALE');

    // Historical B1 remains readable and unchanged
    const historicalB1 = await repo.getRequirementsBaseline(b1.id, SCOPE);
    expect(historicalB1?.requirementRevisions).toEqual([acceptedR2.id]);
  });

  it('fails closed on provider error with zero partial requirement revisions', async () => {
    await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_A,
      rationale: 'Approve for MVP',
      actor: FOUNDER_ACTOR
    });

    const failingGateway: IGenerationGateway = {
      generate: async () => {
        throw new Error('Provider timeout');
      }
    };

    const reconcileUseCase = makeReconcileUseCase(failingGateway);
    await expect(
      reconcileUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: FOUNDER_ACTOR,
        idempotencyKey: 'rec-fail-1'
      })
    ).rejects.toThrow();

    const revisions = await repo.listRequirementRevisions(createRequirementId('REQ-1'), SCOPE);
    expect(revisions.length).toBe(1);
    expect(revisions[0].id).toBe('REQ-1-R1');
  });

  it('uses two-step RESOLVED -> OPEN -> RESOLVED finding transition when reversing to another alternative', async () => {
    const first = await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_A,
      rationale: 'Initial SSO choice',
      actor: FOUNDER_ACTOR
    });

    const reversed = await reverseDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'select-alternative',
      selectedAlternativeId: 'alt-2',
      expectedProposalVersion: first.proposal.version,
      expectedDecisionId: first.decision.id,
      rationale: 'Switch to passwordless OTP instead',
      actor: FOUNDER_ACTOR
    });

    expect(reversed.proposal.status).toBe('ANSWERED');
    expect(reversed.proposal.selectedAlternativeId).toBe('alt-2');
    expect(reversed.resolvedFindingIds).toContain(createFindingId('find-1'));

    const finding = await repo.getCandidateFinding(createFindingId('find-1'), SCOPE);
    expect(finding?.disposition).toBe('RESOLVED');
    expect(finding?.rationale).toContain('Switch to passwordless OTP instead');

    const records = await repo.listReconciliationRecords(
      'finding',
      createFindingId('find-1'),
      SCOPE
    );
    expect(records.map((r) => `${r.previousDisposition}->${r.newDisposition}`)).toEqual([
      'OPEN->RESOLVED',
      'RESOLVED->OPEN',
      'OPEN->RESOLVED'
    ]);
  });

  it('derives Stage 4 idempotency key from job id and active decision set so resume after new blockers succeeds', async () => {
    const recordedKeys: string[] = [];
    const fakeReconcileUseCase = {
      execute: async (input: { readonly idempotencyKey?: string }) => {
        recordedKeys.push(input.idempotencyKey ?? '');
        return {
          run: {
            id: 'run-1',
            idempotencyKey: input.idempotencyKey ?? '',
            inputDigest: 'd'.repeat(64)
          },
          changedRequirements: { revised: [], added: [], preservedAccepted: [] },
          staleArtifacts: {
            staleBaselines: [],
            staleProjections: [],
            staleContextManifests: [],
            staleDesignReferences: [],
            preservedExports: []
          },
          resolvedFindingIds: [],
          reopenedFindingIds: [],
          idempotentReplay: false
        };
      }
    } as unknown as ReconcileDiscoveryDecisionsUseCase;

    const fakeGateway: IGenerationGateway = {
      generate: async () => {
        throw new Error('unused');
      }
    };
    const pipeline = new DiscoveryCompilationStagePipeline(
      repo,
      new AssembleProductContextUseCase(repo),
      new GetContextManifestUseCase(repo),
      new CompileRequirementsUseCase(fakeGateway, repo),
      undefined,
      undefined,
      fakeReconcileUseCase
    );

    await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_A,
      rationale: 'First decision',
      actor: FOUNDER_ACTOR
    });

    const job = createBackgroundJob({
      id: createBackgroundJobId('job-stage4-test'),
      kind: 'requirements-compile',
      scope: SCOPE,
      sessionId: SESSION_ID,
      inputManifest: createJobInputManifest({
        operationType: 'requirements-compile',
        scope: SCOPE,
        sessionId: SESSION_ID,
        inputDigest: DIGEST_A,
        parametersSummary: 'Stage 4 test',
        compilationConfig: {
          pauseForDecisions: false,
          reconciliationMode: 'iterative-reconciliation'
        }
      }),
      totalStages: 6,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate scope & pinned context',
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });

    const stage4 = DiscoveryCompilationStagePipeline.STAGES[4];
    const execCtx = {
      job,
      attempt: 1,
      attemptId: 'att-1' as JobAttemptId,
      completedCheckpoints: [],
      signal: new AbortController().signal,
      reportProgress: async () => {},
      assertActive: () => {}
    };

    // Run 1 and retry with same decision set produce identical idempotency key
    await pipeline.executeStage(stage4, execCtx);
    await pipeline.executeStage(stage4, execCtx);
    expect(recordedKeys[0]).toBe(recordedKeys[1]);
    expect(recordedKeys[0]).toMatch(/^job:job-stage4-test:reconcile:[a-f0-9]{16}$/);

    // Add a second decision and resume -> produces a distinct idempotency key
    const existingProposal = await repo.getClarificationProposal(
      createClarificationProposalId('cprop-1'),
      SCOPE
    );
    const proposal2 = createClarificationProposal({
      id: createClarificationProposalId('cprop-2'),
      scope: SCOPE,
      sessionId: SESSION_ID,
      contextManifestId: existingProposal!.contextManifestId,
      contextManifestHash: existingProposal!.contextManifestHash,
      groupKey: DIGEST_B,
      inputDigest: DIGEST_B,
      status: 'OPEN',
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [createFindingId('find-1')],
      affectedRequirementRevisionIds: [],
      affectedScopeSummary: 'Checkout scope',
      question: 'Choose option?',
      whyMaterial: 'Needed for release',
      alternatives: [
        {
          id: 'alt-a',
          label: 'Option A',
          description: 'Use Option A',
          tradeoffs: ['Low']
        },
        {
          id: 'alt-b',
          label: 'Option B',
          description: 'Use Option B',
          tradeoffs: ['Medium']
        }
      ],
      recommendedAlternativeId: 'alt-a',
      recommendationRationale: 'Best fit',
      recommendationTradeoffs: ['Low'],
      evidence: existingProposal!.evidence,
      establishedFacts: existingProposal!.establishedFacts,
      isDesignRelated: false,
      designReferences: [],
      explicitAssumptions: [],
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: createActorId('founder-1')
    });
    await repo.saveClarificationProposal(proposal2);
    await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-2',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_B,
      rationale: 'Second decision after pause',
      actor: FOUNDER_ACTOR
    });

    await pipeline.executeStage(stage4, execCtx);
    expect(recordedKeys[2]).not.toBe(recordedKeys[0]);
    expect(recordedKeys[2]).toMatch(/^job:job-stage4-test:reconcile:[a-f0-9]{16}$/);
  });
});

describe('IterativeReconciliationUseCases (Postgres / PGlite)', () => {
  let pglite: PGlite;
  let db: PGliteDatabaseClient;
  let repo: PostgresRequirementsRepository;
  let jobRepo: PostgresBackgroundJobRepository;
  let authorizer: DefaultAuthorizationPolicy;
  let recordDecision: RecordFounderDecisionUseCase;
  let reverseDecision: ReverseFounderDecisionUseCase;
  let reconcileRequirements: ReconcileRequirementsUseCase;
  let createBaseline: CreateRequirementsBaselineUseCase;
  let evaluateStaleness: EvaluateDiscoveryStalenessUseCase;
  let freezeSuccessor: FreezeSuccessorBaselineUseCase;

  beforeEach(async () => {
    pglite = new PGlite();
    db = new PGliteDatabaseClient({ pgliteInstance: pglite });
    await new SchemaMigrationRunner({ db }).migrate();
    repo = new PostgresRequirementsRepository({
      db,
      objectStore: new InMemoryObjectStore()
    });
    jobRepo = new PostgresBackgroundJobRepository(db);
    authorizer = new DefaultAuthorizationPolicy();

    await repo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        name: 'Test Product',
        slug: 'test-product',
        createdAt: NOW,
        createdBy: createActorId('founder-1')
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        name: 'Test Initiative',
        slug: 'test-initiative',
        createdAt: NOW,
        createdBy: createActorId('founder-1')
      })
    );

    const featureSrc = await repo.captureSourceRevision({
      sourceId: createSourceId('src-intent-1'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      intakeMethod: 'paste',
      title: 'Feature Intent',
      markdownText: '# Checkout\n\nAllow checkout.',
      capturedAt: NOW,
      actorId: createActorId('founder-1'),
      scope: SCOPE
    });

    const session = createDiscoverySession({
      id: SESSION_ID,
      scope: SCOPE,
      title: 'Checkout Discovery',
      featureIntentSummary: 'Allow checkout.',
      featureIntentDigest: DIGEST_A,
      featureIntentSourceId: featureSrc.revision.sourceId,
      featureIntentSourceRevisionId: featureSrc.revision.id,
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-1'),
      kind: 'discovery',
      scope: SCOPE,
      sessionId: SESSION_ID,
      inputManifest: createJobInputManifest({
        operationType: 'discovery',
        scope: SCOPE,
        sessionId: SESSION_ID,
        inputDigest: DIGEST_A,
        parametersSummary: 'Allow checkout.'
      }),
      totalStages: 6,
      initialStageKey: 'validate-scope-and-inputs',
      initialStageLabel: 'Validate scope & pinned context',
      createdBy: createActorId('founder-1'),
      createdAt: NOW
    });
    await jobRepo.createSessionAndJobAtomic({ session, job });

    const req1 = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Users can check out.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'PENDING',
      resolutionState: 'UNRESOLVED',
      evidence: [
        createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
      ],
      scope: SCOPE
    });
    await repo.saveRequirementRevision(req1);

    const finding1 = createCandidateFinding({
      id: createFindingId('find-1'),
      type: 'temporal-ambiguity',
      affectedRequirementRevisions: [req1.id],
      evidence: [
        createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
      ],
      discoveredBy: 'model',
      disposition: 'OPEN',
      severity: 'blocker',
      scope: SCOPE
    });
    await repo.saveCandidateFinding(finding1);

    const proposal1 = createClarificationProposal({
      id: createClarificationProposalId('cprop-1'),
      version: 1,
      scope: SCOPE,
      sessionId: SESSION_ID,
      inputDigest: DIGEST_A,
      groupKey: DIGEST_B,
      status: 'OPEN',
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [finding1.id],
      affectedRequirementRevisionIds: [req1.id],
      affectedScopeSummary: 'Checkout',
      question: 'Support guest checkout?',
      whyMaterial: 'Changes auth flow',
      alternatives: [
        {
          id: 'alt-1',
          label: 'Guest allowed',
          description: 'Allow guest checkout',
          tradeoffs: ['More surface']
        },
        {
          id: 'alt-2',
          label: 'Account required',
          description: 'Require user account',
          tradeoffs: ['Higher friction']
        }
      ],
      recommendedAlternativeId: 'alt-1',
      recommendationRationale: 'Reduces friction',
      recommendationTradeoffs: ['More surface'],
      evidence: [
        createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
      ],
      establishedFacts: [
        {
          statement: 'Checkout is required',
          evidence: [
            createEvidenceReference(featureSrc.revision.id, featureSrc.locatorIndex[0].locator)
          ]
        }
      ],
      isDesignRelated: false,
      designReferences: [],
      explicitAssumptions: [],
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: createActorId('founder-1')
    });
    await repo.saveClarificationProposal(proposal1);

    const deps = {
      requirementsRepository: repo,
      jobRepository: jobRepo,
      authorizer
    };
    reconcileRequirements = new ReconcileRequirementsUseCase(repo);
    recordDecision = new RecordFounderDecisionUseCase(deps);
    reverseDecision = new ReverseFounderDecisionUseCase(deps);
    createBaseline = new CreateRequirementsBaselineUseCase(repo);
    evaluateStaleness = new EvaluateDiscoveryStalenessUseCase({
      requirementsRepository: repo,
      jobRepository: jobRepo
    });
    freezeSuccessor = new FreezeSuccessorBaselineUseCase({
      requirementsRepository: repo,
      jobRepository: jobRepo,
      authorizationPolicy: authorizer,
      createRequirementsBaselineUseCase: createBaseline,
      evaluateDiscoveryStalenessUseCase: evaluateStaleness
    });
  });

  afterEach(async () => {
    await db.close();
    await pglite.close();
  });

  it('retries failed reconciliation run with the same idempotencyKey without Postgres unique violation', async () => {
    const decided = await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_A,
      rationale: 'Allow guest checkout',
      actor: FOUNDER_ACTOR
    });

    const assembleContext = new AssembleProductContextUseCase(repo);

    let callCount = 0;
    const flakyGateway: IGenerationGateway = {
      generate: async (): Promise<GenerationResult> => {
        callCount += 1;
        if (callCount === 1) {
          throw new Error('Transient provider timeout');
        }
        return {
          text: JSON.stringify({
            requirements: [
              {
                requirementKey: 'REQ-1',
                statement: 'Users can check out as guests without creating an account.',
                category: 'business-rule',
                origin: 'EXPLICIT',
                evidence: [
                  {
                    sourceRevisionId: decided.decision.founderEvidenceSourceRevisionId!,
                    locator: decided.decision.founderEvidenceRef!.locator
                  }
                ]
              }
            ],
            findings: []
          })
        };
      }
    };

    const compileRequirements = new CompileRequirementsUseCase(flakyGateway, repo);
    const recordDiscovery = new RecordRequirementsDiscoveryUseCase(repo);
    const analyzeGaps = new AnalyzeDiscoveryGapsUseCase(repo);
    const generateProposals = new GenerateClarificationProposalsUseCase(repo, flakyGateway);

    const reconcileDecisions = new ReconcileDiscoveryDecisionsUseCase({
      requirementsRepository: repo,
      jobRepository: jobRepo,
      authorizationPolicy: authorizer,
      assembleProductContextUseCase: assembleContext,
      compileRequirementsUseCase: compileRequirements,
      reconcileRequirementsUseCase: reconcileRequirements,
      recordRequirementsDiscoveryUseCase: recordDiscovery,
      analyzeDiscoveryGapsUseCase: analyzeGaps,
      generateClarificationProposalsUseCase: generateProposals,
      evaluateDiscoveryStalenessUseCase: evaluateStaleness
    });

    await expect(
      reconcileDecisions.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        actor: FOUNDER_ACTOR,
        idempotencyKey: 'idem-pg-retry-1'
      })
    ).rejects.toThrow('Transient provider timeout');

    // Retry with the exact same idempotencyKey must reuse the failed run row and succeed
    const retried = await reconcileDecisions.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      idempotencyKey: 'idem-pg-retry-1'
    });
    expect(retried.idempotentReplay).toBe(false);
    expect(retried.run.status).toBe('completed');

    // Subsequent call with same key returns idempotent replay
    const replayed = await reconcileDecisions.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      idempotencyKey: 'idem-pg-retry-1'
    });
    expect(replayed.idempotentReplay).toBe(true);
    expect(replayed.run.id).toBe(retried.run.id);

    const runs = await repo.listDiscoveryReconciliationRuns(SCOPE, { sessionId: SESSION_ID });
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');
  });

  it('orders alternative-change reversal finding records deterministically so successor baseline freeze succeeds', async () => {
    await recordDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: DIGEST_A,
      rationale: 'Allow guest checkout',
      actor: FOUNDER_ACTOR
    });

    // Accept R1 (resolve creates R2) and freeze B1
    const resolvedR1 = await reconcileRequirements.resolveRequirement({
      revisionId: createRequirementRevisionId('REQ-1-R1'),
      rationale: 'Cleared after guest checkout decision',
      actorId: 'founder-1',
      scope: SCOPE
    });
    const acceptedR1 = await reconcileRequirements.acceptRequirement({
      revisionId: resolvedR1.id,
      rationale: 'Founder approved R1',
      actorId: 'founder-1',
      scope: SCOPE
    });
    const b1 = await createBaseline.create({
      id: createRequirementsBaselineId('base-pg-1'),
      requirementRevisionIds: [acceptedR1.id],
      createdBy: 'founder-1',
      scope: SCOPE,
      sessionId: SESSION_ID
    });

    // Reverse ANSWERED proposal to another accepted alternative ('alt-2')
    const decisionHistory = await repo.listFounderDecisionRecords(SCOPE, {
      proposalId: createClarificationProposalId('cprop-1')
    });
    await reverseDecision.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: 'cprop-1',
      expectedProposalVersion: 2,
      expectedDecisionId: decisionHistory[0].id,
      action: 'select-alternative',
      selectedAlternativeId: 'alt-2',
      rationale: 'Switch to account-required checkout',
      actor: FOUNDER_ACTOR
    });

    // Verify reconciliation history ends in OPEN -> RESOLVED
    const records = await repo.listReconciliationRecords(
      'finding',
      createFindingId('find-1'),
      SCOPE
    );
    expect(records.length).toBeGreaterThanOrEqual(3);
    const last = records[records.length - 1];
    expect(last.entityType).toBe('finding');
    if (last.entityType === 'finding') {
      expect(last.previousDisposition).toBe('OPEN');
      expect(last.newDisposition).toBe('RESOLVED');
    }

    // Revise REQ-1, review & accept, then freeze successor baseline B2
    const revised = await reconcileRequirements.reviseRequirement({
      revisionId: acceptedR1.id,
      statement: 'Users must sign in before checking out.',
      category: 'business-rule',
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('src-intent-1@r1'),
          createEvidenceLocator('#checkout')
        )
      ],
      rationale: 'Updated after alternative-change reversal',
      actorId: 'founder-1',
      scope: SCOPE
    });
    const resolvedRevised = await reconcileRequirements.resolveRequirement({
      revisionId: revised.id,
      rationale: 'Evidence verified',
      actorId: 'founder-1',
      scope: SCOPE
    });
    const acceptedRevised = await reconcileRequirements.acceptRequirement({
      revisionId: resolvedRevised.id,
      rationale: 'Founder approved revised requirement',
      actorId: 'founder-1',
      scope: SCOPE
    });

    const successor = await freezeSuccessor.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      actor: FOUNDER_ACTOR,
      id: 'base-pg-2',
      requirementRevisions: [acceptedRevised.id],
      supersedesBaselineId: b1.id,
      supersessionRationale: 'Alternative-change decision reversal'
    });
    expect(successor.baseline.supersedesBaselineId).toBe(b1.id);
  });
});
