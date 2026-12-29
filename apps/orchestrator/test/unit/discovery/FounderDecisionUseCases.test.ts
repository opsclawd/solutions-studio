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
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifest,
  createContextManifestId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createDiscoverySession,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createIdempotencyKey,
  createInitiative,
  createJobInputManifest,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProduct,
  createProductId,
  createRequirementRevision,
  createRequirementId,
  createRequirementRevisionId,
  createReviewerId,
  createSourceId,
  createSourceRevisionId,
  DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
  ArchivedScopeMutationError,
  HumanActorRequiredForApprovalError
} from '@solutions-studio/domain';
import { ForbiddenError } from '../../../src/application/ports/identity/index.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { FilesystemBackgroundJobRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemBackgroundJobRepository.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import {
  BulkApproveFounderDecisionsUseCase,
  ListFounderDecisionsUseCase,
  PreviewBulkFounderDecisionsUseCase,
  RecordFounderDecisionUseCase
} from '../../../src/application/use-cases/discovery/FounderDecisionUseCases.js';
import {
  GetDiscoverySessionUseCase,
  ListDiscoveryProposalsUseCase
} from '../../../src/application/use-cases/discovery/DiscoverySessionUseCases.js';
import {
  BlockedByUnresolvedDecisionsError,
  StaleClarificationProposalError
} from '../../../src/application/use-cases/ClarificationProposalErrors.js';
import { OptimisticConcurrencyConflictError } from '../../../src/application/use-cases/ReconciliationErrors.js';
import { CreateRequirementsBaselineUseCase } from '../../../src/application/use-cases/CreateRequirementsBaselineUseCase.js';
import { GenerateClarificationProposalsUseCase } from '../../../src/application/use-cases/GenerateClarificationProposalsUseCase.js';

const NOW = createInstant('2026-12-21T12:00:00Z');
const PRODUCT_ID = createProductId('prod-1');
const INITIATIVE_ID = createInitiativeId('init-1');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const SESSION_ID = createDiscoverySessionId('sess-1');
const FOUNDER = createAuthenticatedActor({
  id: 'founder-1',
  name: 'Alice Founder',
  actorType: 'human',
  capabilities: ['candidate:approve', 'requirements:reconcile']
});
const AGENT = createAuthenticatedActor({
  id: 'agent-1',
  name: 'Compiler Agent',
  actorType: 'agent',
  capabilities: ['candidate:approve']
});
const VIEWER = createAuthenticatedActor({
  id: 'viewer-1',
  name: 'Bob Viewer',
  actorType: 'human',
  capabilities: []
});
const ENGINEER = createAuthenticatedActor({
  id: 'eng-1',
  name: 'Eve Engineer',
  actorType: 'human',
  capabilities: ['engineering-decision:approve']
});

describe('FounderDecisionUseCases', () => {
  let tempDir: string;
  let reqRepo: FilesystemRequirementsRepository;
  let jobRepo: FilesystemBackgroundJobRepository;
  let authorizer: DefaultAuthorizationPolicy;
  let recordUseCase: RecordFounderDecisionUseCase;
  let previewBulkUseCase: PreviewBulkFounderDecisionsUseCase;
  let approveBulkUseCase: BulkApproveFounderDecisionsUseCase;
  let listUseCase: ListFounderDecisionsUseCase;
  let sourceRevId: ReturnType<typeof createSourceRevisionId>;
  let manifestId: ReturnType<typeof createContextManifestId>;
  let manifestHash: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'founder-dec-uc-'));
    reqRepo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    jobRepo = new FilesystemBackgroundJobRepository(tempDir);
    authorizer = new DefaultAuthorizationPolicy();
    const deps = {
      requirementsRepository: reqRepo,
      jobRepository: jobRepo,
      authorizer
    };
    recordUseCase = new RecordFounderDecisionUseCase(deps);
    previewBulkUseCase = new PreviewBulkFounderDecisionsUseCase(deps);
    approveBulkUseCase = new BulkApproveFounderDecisionsUseCase(deps);
    listUseCase = new ListFounderDecisionsUseCase(deps);

    await reqRepo.saveProduct(
      createProduct({
        id: PRODUCT_ID,
        slug: 'prod-1',
        name: 'Product 1',
        createdBy: createActorId(FOUNDER.id),
        createdAt: NOW,
        updatedAt: NOW
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: INITIATIVE_ID,
        productId: PRODUCT_ID,
        slug: 'init-1',
        name: 'Init 1',
        createdBy: createActorId(FOUNDER.id),
        createdAt: NOW,
        updatedAt: NOW
      })
    );
    const session = createDiscoverySession({
      id: SESSION_ID,
      scope: SCOPE,
      title: 'Discovery 1',
      featureIntentSummary: 'Checkout flow',
      featureIntentDigest: 'a'.repeat(64),
      createdBy: createActorId(FOUNDER.id),
      createdAt: NOW
    });
    const job = createBackgroundJob({
      id: createBackgroundJobId('job-1'),
      kind: 'discovery',
      scope: SCOPE,
      sessionId: SESSION_ID,
      totalStages: 3,
      idempotencyKey: createIdempotencyKey('idem-1'),
      inputManifest: createJobInputManifest({
        operationType: 'discovery',
        scope: SCOPE,
        inputDigest: 'b'.repeat(64),
        parametersSummary: 'Discovery compile'
      }),
      createdBy: createActorId(FOUNDER.id),
      createdAt: NOW
    });
    await jobRepo.createSessionAndJobAtomic({ session, job });

    const captured = await reqRepo.captureSourceRevision({
      sourceId: createSourceId('src-1'),
      sourceType: 'knowledge-document',
      category: 'feature-intent',
      intakeMethod: 'paste',
      markdownText: '# Checkout\nUsers can preview cart.',
      capturedAt: NOW,
      actorId: createActorId(FOUNDER.id),
      scope: SCOPE
    });
    sourceRevId = captured.revision.id;

    manifestId = createContextManifestId('cm-1');
    manifestHash = 'e'.repeat(64);
    await reqRepo.saveContextManifest(
      createContextManifest({
        id: manifestId,
        productId: PRODUCT_ID,
        scope: SCOPE,
        operationType: 'discovery',
        contextHash: manifestHash,
        bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
        modelRuntime: {
          requestedMode: 'deterministic',
          effectiveMode: 'deterministic',
          advisoryApplied: false,
          recordedAt: NOW
        },
        sources: [],
        designContext: {
          hasDesignArtifacts: false,
          requireDesignArtifacts: false,
          pinnedArtifacts: [],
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
        createdBy: createActorId(FOUNDER.id),
        createdAt: NOW
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  async function seedFindingAndProposal(
    id: string,
    findingIdStr: string,
    overrides: Record<string, unknown> = {}
  ) {
    const ev = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    const finding = createCandidateFinding({
      id: createFindingId(findingIdStr),
      type: 'contradiction',
      severity: 'blocker',
      impact: `Finding ${findingIdStr}`,
      affectedRequirementRevisions: [],
      evidence: [ev],
      discoveredBy: 'heuristic',
      disposition: 'OPEN',
      scope: SCOPE
    });
    await reqRepo.saveCandidateFinding(finding);

    const proposal = createClarificationProposal({
      id: createClarificationProposalId(id),
      scope: SCOPE,
      sessionId: SESSION_ID,
      contextManifestId: manifestId,
      contextManifestHash: manifestHash,
      inputDigest: '1'.repeat(64),
      groupKey: '2'.repeat(64),
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [finding.id],
      affectedRequirementRevisionIds: [],
      affectedScopeSummary: 'Checkout',
      question: `Question for ${id}?`,
      whyMaterial: 'Material choice',
      alternatives: [
        { id: 'alt-1', label: 'Option A', description: 'Use Option A', tradeoffs: ['T1'] },
        { id: 'alt-2', label: 'Option B', description: 'Use Option B', tradeoffs: ['T2'] }
      ],
      recommendedAlternativeId: 'alt-1',
      recommendationRationale: 'Option A is safer',
      recommendationTradeoffs: ['Minor friction'],
      evidence: [ev],
      establishedFacts: [{ statement: 'Cart exists', evidence: [ev] }],
      explicitAssumptions: ['Assumes single currency'],
      isDesignRelated: false,
      designReferences: [],
      createdBy: createActorId('agent-1'),
      createdAt: NOW,
      updatedAt: NOW,
      ...overrides
    });
    await reqRepo.saveClarificationProposal(proposal);
    return { finding, proposal };
  }

  it('executes defer -> reject -> modify (capturing founder evidence) and preserves assumptions', async () => {
    const { proposal, finding } = await seedFindingAndProposal('prop-1', 'find-1');

    // 1. Defer
    const deferRes = await recordUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: proposal.id,
      action: 'defer',
      expectedVersion: 1,
      expectedInputDigest: proposal.inputDigest,
      rationale: 'Waiting for tax team input',
      actor: FOUNDER
    });
    expect(deferRes.proposal.status).toBe('DEFERRED');
    expect(deferRes.decision.isAcceptedAssumption).toBe(false);
    expect(deferRes.readiness.isDecisionQueueClear).toBe(false);
    expect((await reqRepo.getCandidateFinding(finding.id, SCOPE))?.disposition).toBe('OPEN');

    // 2. Reject
    const rejectRes = await recordUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: proposal.id,
      action: 'reject',
      expectedVersion: 2,
      expectedInputDigest: proposal.inputDigest,
      rationale: 'Neither option is acceptable',
      actor: FOUNDER
    });
    expect(rejectRes.proposal.status).toBe('REJECTED');
    expect(rejectRes.decision.decisionRevision).toBe(2);
    expect(rejectRes.decision.supersedesDecisionId).toBe(deferRes.decision.id);
    expect(rejectRes.readiness.isDecisionQueueClear).toBe(false);

    // 3. Modify -> captures immutable SourceRevision founder evidence
    const modifyRes = await recordUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: proposal.id,
      action: 'modify',
      expectedVersion: 3,
      expectedInputDigest: proposal.inputDigest,
      modifiedDecisionContent: 'Require auth only when cart exceeds $50.',
      rationale: 'Balances conversion and fraud risk',
      actor: FOUNDER
    });
    expect(modifyRes.proposal.status).toBe('ANSWERED');
    expect(modifyRes.decision.isAcceptedAssumption).toBe(true);
    expect(modifyRes.decision.recordedAssumptions).toEqual(['Assumes single currency']);
    expect(modifyRes.decision.founderEvidenceSourceRevisionId).toBeDefined();
    expect(modifyRes.resolvedFindingIds).toEqual([finding.id]);
    expect(modifyRes.readiness.isDecisionQueueClear).toBe(true);

    const capturedRev = await reqRepo.getSourceRevision(
      modifyRes.decision.founderEvidenceSourceRevisionId!,
      SCOPE
    );
    expect(capturedRev?.rawText).toContain('Require auth only when cart exceeds $50.');

    const history = await listUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: proposal.id
    });
    expect(history.decisions).toHaveLength(3);
  });

  it('enforces authenticated human actor and capability policy', async () => {
    const { proposal } = await seedFindingAndProposal('prop-auth', 'find-auth');

    await expect(
      recordUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        proposalId: proposal.id,
        action: 'approve-recommended',
        expectedVersion: 1,
        expectedInputDigest: proposal.inputDigest,
        rationale: 'Agent attempt',
        actor: AGENT
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    await expect(
      recordUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        proposalId: proposal.id,
        action: 'approve-recommended',
        expectedVersion: 1,
        expectedInputDigest: proposal.inputDigest,
        rationale: 'Viewer attempt',
        actor: VIEWER
      })
    ).rejects.toThrow(ForbiddenError);

    // Engineering default proposal allows engineering-decision:approve
    const { proposal: engProp } = await seedFindingAndProposal('prop-eng', 'find-eng', {
      authorityClass: 'engineering-default-proposal',
      requiresFounderDecision: false
    });
    const engRes = await recordUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: engProp.id,
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: engProp.inputDigest,
      rationale: 'Standard engineering default',
      actor: ENGINEER
    });
    expect(engRes.proposal.status).toBe('ANSWERED');
  });

  it('blocks baseline creation on open/deferred/rejected material proposals and unblocks when resolved or STALE', async () => {
    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('rrev-1'),
      requirementId: createRequirementId('req-1'),
      revision: 1,
      category: 'business-rule',
      statement: 'System shall support checkout.',
      origin: 'ASSUMED',
      evidenceBasis: 'assumption',
      evidence: [],
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope: SCOPE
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
      rationale: 'Accepted for baseline test',
      actorId: createActorId(FOUNDER.id),
      recordedAt: NOW,
      scope: SCOPE
    });

    const { proposal, finding } = await seedFindingAndProposal('prop-bl', 'find-bl', {
      affectedRequirementRevisionIds: [reqRev.id]
    });

    // Deferring keeps finding OPEN and proposal DEFERRED -> baseline blocked
    await recordUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: proposal.id,
      action: 'defer',
      expectedVersion: 1,
      expectedInputDigest: proposal.inputDigest,
      rationale: 'Deferred',
      actor: FOUNDER
    });

    const baselineUc = new CreateRequirementsBaselineUseCase(reqRepo);
    // Resolve finding manually? No, even if finding is still OPEN it's blocked; let's resolve finding first to verify BlockedByUnresolvedDecisionsError specifically!
    const { resolveFinding } = await import('@solutions-studio/domain');
    await reqRepo.transitionCandidateFinding(
      resolveFinding(finding, 'Manual resolve'),
      {
        id: 'rec-manual-1',
        entityType: 'finding',
        entityId: finding.id,
        previousDisposition: 'OPEN',
        newDisposition: 'RESOLVED',
        rationale: 'Manual resolve',
        actorId: createActorId(FOUNDER.id),
        recordedAt: NOW,
        scope: SCOPE
      },
      'OPEN'
    );

    await expect(
      baselineUc.create({
        requirementRevisionIds: [reqRev.id],
        createdBy: createReviewerId(FOUNDER.id),
        scope: SCOPE
      })
    ).rejects.toThrow(BlockedByUnresolvedDecisionsError);

    // Refreshing proposals when 0 blocking findings remain transitions DEFERRED -> STALE and unblocks baseline!
    const genUc = new GenerateClarificationProposalsUseCase(reqRepo, {
      generateClarificationProposals: async () => ({ proposals: [] })
    } as never);
    await genUc.execute({ scope: SCOPE, sessionId: SESSION_ID });

    const baseline = await baselineUc.create({
      requirementRevisionIds: [reqRev.id],
      createdBy: createReviewerId(FOUNDER.id),
      scope: SCOPE
    });
    expect(baseline.requirementRevisions).toHaveLength(1);
    // Accepted/assumed requirement origin remains ASSUMED
    expect((await reqRepo.getRequirementRevision(reqRev.id, SCOPE))?.origin).toBe('ASSUMED');
  });

  it('rejects concurrent decisions and stale source/design revisions', async () => {
    const { proposal } = await seedFindingAndProposal('prop-occ', 'find-occ');

    const results = await Promise.allSettled([
      recordUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        proposalId: proposal.id,
        action: 'approve-recommended',
        expectedVersion: 1,
        expectedInputDigest: proposal.inputDigest,
        rationale: 'Winner 1',
        actor: FOUNDER
      }),
      recordUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        proposalId: proposal.id,
        action: 'select-alternative',
        selectedAlternativeId: 'alt-2',
        expectedVersion: 1,
        expectedInputDigest: proposal.inputDigest,
        rationale: 'Winner 2',
        actor: FOUNDER
      })
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Design artifact staleness + synthetic design: evidence handling
    const designArtId = createDesignArtifactId('design-1');
    const designRev1 = createDesignArtifactRevisionId('drev-1');
    const designRev2 = createDesignArtifactRevisionId('drev-2');
    await reqRepo.saveDesignArtifact(
      createDesignArtifact({
        id: designArtId,
        scope: SCOPE,
        title: 'Checkout UI',
        artifactKind: 'initiative-design-package',
        companionSourceId: createSourceId('src-design-1'),
        activeRevisionId: designRev1,
        createdBy: createActorId(FOUNDER.id),
        createdAt: NOW,
        updatedAt: NOW
      })
    );

    const syntheticEv = createEvidenceReference(
      createSourceRevisionId(`design:${designArtId}`),
      createEvidenceLocator('#screen:cart')
    );
    const { proposal: designProp } = await seedFindingAndProposal('prop-des', 'find-des', {
      evidence: [syntheticEv],
      establishedFacts: [{ statement: 'Screen exists', evidence: [syntheticEv] }],
      isDesignRelated: true,
      designResolutionImpact: 'both',
      designReferences: [
        { designArtifactId: designArtId, designRevisionId: designRev1, revisionNumber: 1 }
      ],
      alternatives: [
        {
          id: 'alt-1',
          label: 'Update UI',
          description: 'Update UI',
          tradeoffs: ['T1'],
          designAction: 'change-design'
        },
        {
          id: 'alt-2',
          label: 'Keep UI',
          description: 'Keep UI',
          tradeoffs: ['T2'],
          designAction: 'no-design-change'
        }
      ]
    });

    // Advance design artifact activeRevisionId -> prop-des must fail with StaleClarificationProposalError
    const art = await reqRepo.getDesignArtifact(designArtId, PRODUCT_ID);
    await reqRepo.updateDesignArtifact({
      ...art!,
      activeRevisionId: designRev2,
      updatedAt: NOW
    });

    await expect(
      recordUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        proposalId: designProp.id,
        action: 'approve-recommended',
        expectedVersion: 1,
        expectedInputDigest: designProp.inputDigest,
        rationale: 'Approve stale design',
        actor: FOUNDER
      })
    ).rejects.toThrow(StaleClarificationProposalError);
  });

  it('previews and atomically bulk-approves explicit items, aborting all on conflict', async () => {
    const { proposal: p1, finding: sharedFinding } = await seedFindingAndProposal(
      'prop-b1',
      'find-shared'
    );
    const p2 = createClarificationProposal({
      ...p1,
      id: createClarificationProposalId('prop-b2'),
      groupKey: '3'.repeat(64),
      findingIds: [sharedFinding.id],
      question: 'Question for prop-b2?'
    });
    await reqRepo.saveClarificationProposal(p2);

    const preview = await previewBulkUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      items: [
        {
          proposalId: p1.id,
          expectedVersion: 1,
          expectedInputDigest: p1.inputDigest,
          expectedRecommendedAlternativeId: p1.recommendedAlternativeId
        },
        {
          proposalId: p2.id,
          expectedVersion: 1,
          expectedInputDigest: p2.inputDigest,
          expectedRecommendedAlternativeId: p2.recommendedAlternativeId
        }
      ],
      actor: FOUNDER
    });
    expect(preview.eligible).toBe(true);
    expect(preview.impactSummary.findingsToResolveCount).toBe(1);
    expect(preview.assumptionsSummary.proposalsWithAssumptionsCount).toBe(2);

    // Abort all when p2 has wrong version
    await expect(
      approveBulkUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        items: [
          {
            proposalId: p1.id,
            expectedVersion: 1,
            expectedInputDigest: p1.inputDigest,
            expectedRecommendedAlternativeId: p1.recommendedAlternativeId
          },
          {
            proposalId: p2.id,
            expectedVersion: 99,
            expectedInputDigest: p2.inputDigest,
            expectedRecommendedAlternativeId: p2.recommendedAlternativeId
          }
        ],
        rationale: 'Should abort',
        actor: FOUNDER
      })
    ).rejects.toThrow(OptimisticConcurrencyConflictError);

    expect((await reqRepo.getClarificationProposal(p1.id, SCOPE))?.status).toBe('OPEN');

    // Commit with valid versions and previewDigest
    const bulkRes = await approveBulkUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      items: [
        {
          proposalId: p1.id,
          expectedVersion: 1,
          expectedInputDigest: p1.inputDigest,
          expectedRecommendedAlternativeId: p1.recommendedAlternativeId
        },
        {
          proposalId: p2.id,
          expectedVersion: 1,
          expectedInputDigest: p2.inputDigest,
          expectedRecommendedAlternativeId: p2.recommendedAlternativeId
        }
      ],
      rationale: 'Batch approved by founder',
      previewDigest: preview.previewDigest,
      actor: FOUNDER
    });
    expect(bulkRes.proposals).toHaveLength(2);
    expect(bulkRes.decisions.every((d) => d.bulkBatchId === bulkRes.bulkBatchId)).toBe(true);
    expect(bulkRes.resolvedFindingIds).toEqual(['find-shared']);
    expect(bulkRes.readiness.isDecisionQueueClear).toBe(true);
  });

  it('rejects decisions on archived product/initiative scopes', async () => {
    const { proposal } = await seedFindingAndProposal('prop-arch', 'find-arch');
    const prod = await reqRepo.getProduct(PRODUCT_ID);
    await reqRepo.updateProduct({
      ...prod!,
      lifecycleState: 'ARCHIVED',
      archivedAt: NOW,
      archivedBy: createActorId(FOUNDER.id),
      archiveRationale: 'Archived for test'
    });

    await expect(
      recordUseCase.execute({
        productId: PRODUCT_ID,
        sessionId: SESSION_ID,
        proposalId: proposal.id,
        action: 'approve-recommended',
        expectedVersion: 1,
        expectedInputDigest: proposal.inputDigest,
        rationale: 'Should fail',
        actor: FOUNDER
      })
    ).rejects.toThrow(ArchivedScopeMutationError);
  });

  it('surfaces and decides initiative-scoped proposals without a sessionId (e.g. from epic behavioral spec) in the session decision queue', async () => {
    const { proposal } = await seedFindingAndProposal('prop-epic-1', 'find-epic-1', {
      sessionId: undefined
    });

    const detailUseCase = new GetDiscoverySessionUseCase({
      requirementsRepository: reqRepo,
      jobRepository: jobRepo
    });
    const listProposalsUseCase = new ListDiscoveryProposalsUseCase({
      requirementsRepository: reqRepo,
      jobRepository: jobRepo
    });

    const detail = await detailUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID
    });
    expect(detail.clarificationProposals?.map((p) => p.id)).toContain(proposal.id);
    expect(detail.decisionReadiness?.isDecisionQueueClear).toBe(false);

    const listed = await listProposalsUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID
    });
    expect(listed.proposals.map((p) => p.id)).toContain(proposal.id);

    const preview = await previewBulkUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      items: [
        {
          proposalId: proposal.id,
          expectedVersion: 1,
          expectedInputDigest: proposal.inputDigest,
          expectedRecommendedAlternativeId: proposal.recommendedAlternativeId
        }
      ],
      actor: FOUNDER
    });
    expect(preview.eligible).toBe(true);

    const decided = await recordUseCase.execute({
      productId: PRODUCT_ID,
      sessionId: SESSION_ID,
      proposalId: proposal.id,
      action: 'approve-recommended',
      expectedVersion: 1,
      expectedInputDigest: proposal.inputDigest,
      rationale: 'Confirmed epic behavioral spec decision',
      actor: FOUNDER
    });
    expect(decided.proposal.status).toBe('ANSWERED');
    expect(decided.readiness.isDecisionQueueClear).toBe(true);
  });
});
