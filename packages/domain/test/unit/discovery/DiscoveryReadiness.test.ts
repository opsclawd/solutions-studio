import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifest,
  createContextManifestId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createDiscoveryReconciliationRun,
  createDiscoveryReconciliationRunId,
  createDiscoverySession,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createFounderDecisionId,
  createFounderDecisionRecord,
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
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSource,
  createSourceId,
  createSourceRevision,
  createSourceRevisionId,
  DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  evaluateDiscoveryReadiness,
  type DiscoveryReadinessEvaluationContext
} from '../../../src/index.js';

const NOW = createInstant('2026-12-21T12:00:00Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const GROUP_A = 'c'.repeat(64);
const PRODUCT_ID = createProductId('prod-1');
const INITIATIVE_ID = createInitiativeId('init-1');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const SESSION_ID = createDiscoverySessionId('ds-1');
const ACTOR_ID = createActorId('founder-1');

function buildBaseContext(): DiscoveryReadinessEvaluationContext {
  const product = createProduct({
    id: PRODUCT_ID,
    slug: 'test-product',
    name: 'Test Product',
    createdAt: NOW,
    createdBy: ACTOR_ID
  });
  const initiative = createInitiative({
    id: INITIATIVE_ID,
    productId: PRODUCT_ID,
    slug: 'test-init',
    name: 'Test Initiative',
    lifecycleState: 'ACTIVE',
    createdAt: NOW,
    createdBy: ACTOR_ID
  });
  const session = createDiscoverySession({
    id: SESSION_ID,
    scope: SCOPE,
    title: 'Checkout Discovery',
    featureIntentSummary: 'Add checkout approval workflow',
    featureIntentDigest: DIGEST_A,
    createdBy: ACTOR_ID,
    createdAt: NOW
  });
  const rev = createRequirementRevision({
    id: createRequirementRevisionId('REQ-1-r1'),
    requirementId: createRequirementId('REQ-1'),
    revision: 1,
    origin: 'EXPLICIT',
    category: 'business-rule',
    statement: 'Checkout must require human approval.',
    evidence: [
      createEvidenceReference(createSourceRevisionId('srev-1'), createEvidenceLocator('section:1'))
    ],
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    scope: SCOPE
  });

  return {
    actor: {
      actorId: ACTOR_ID,
      actorType: 'human',
      hasBaselineCreateCapability: true
    },
    product,
    initiative,
    session,
    candidateRequirementRevisions: [rev],
    latestRequirementRevisionIdByRequirementId: {
      'REQ-1': rev.id
    },
    reconciliationRecords: [
      {
        entityType: 'requirement',
        entityId: rev.requirementId,
        requirementRevisionId: rev.id,
        newReviewState: 'ACCEPTED'
      }
    ],
    candidateFindings: [],
    clarificationProposals: [],
    remediationPaths: [],
    founderDecisions: []
  };
}

describe('evaluateDiscoveryReadiness', () => {
  it('returns ready-with-advisories in ordinary no-design mode when all blocker rules pass', () => {
    const report = evaluateDiscoveryReadiness(buildBaseContext(), NOW);
    expect(report.blockers).toEqual([]);
    expect(report.isReady).toBe(true);
    expect(report.status).toBe('ready-with-advisories');
    expect(report.blockers).toHaveLength(0);
    expect(report.designSummary.designMode).toBe('no-design');
    expect(report.advisories.some((a) => a.ruleId === 'no-design-path-active')).toBe(true);
    expect(report.recommendedBaselineAction).toBe('freeze-initial');
    expect(report.readinessInputDigest).toMatch(/^[a-f0-9]{64}$/);
  });

  it('blocks non-human actors and missing baseline:create capability', () => {
    const base = buildBaseContext();
    const nonHuman = evaluateDiscoveryReadiness(
      {
        ...base,
        actor: {
          actorId: createActorId('agent-1'),
          actorType: 'agent',
          hasBaselineCreateCapability: true
        }
      },
      NOW
    );
    expect(nonHuman.isReady).toBe(false);
    expect(nonHuman.blockers[0]?.ruleId).toBe('authenticated-human-authority');
    expect(nonHuman.blockers[0]?.code).toBe('HUMAN_ACTOR_REQUIRED');

    const noCap = evaluateDiscoveryReadiness(
      {
        ...base,
        actor: {
          actorId: ACTOR_ID,
          actorType: 'human',
          hasBaselineCreateCapability: false
        }
      },
      NOW
    );
    expect(noCap.isReady).toBe(false);
    expect(noCap.blockers[0]?.code).toBe('MISSING_BASELINE_CREATE_CAPABILITY');
  });

  it('blocks in-flight or failed discovery jobs', () => {
    const base = buildBaseContext();
    const runningJob = createBackgroundJob({
      id: createBackgroundJobId('job-1'),
      kind: 'requirements-compile',
      scope: SCOPE,
      sessionId: SESSION_ID,
      totalStages: 4,
      inputManifest: createJobInputManifest({
        scope: SCOPE,
        operationType: 'requirements-compile',
        inputDigest: DIGEST_B,
        parametersSummary: 'compile'
      }),
      createdBy: ACTOR_ID,
      createdAt: NOW
    });

    const report = evaluateDiscoveryReadiness({ ...base, latestJob: runningJob }, NOW);
    expect(report.isReady).toBe(false);
    expect(report.blockers.some((b) => b.ruleId === 'no-in-flight-discovery-job')).toBe(true);
  });

  it('blocks unresolved material design-derived findings and tags category=design', () => {
    const base = buildBaseContext();
    const designFinding = createCandidateFinding({
      id: createFindingId('FIND-DESIGN-1'),
      type: 'design-conflict',
      affectedRequirementRevisions: [base.candidateRequirementRevisions[0]!.id],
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
    });

    const report = evaluateDiscoveryReadiness({ ...base, candidateFindings: [designFinding] }, NOW);
    expect(report.isReady).toBe(false);
    expect(report.designSummary.unresolvedDesignFindingIds).toEqual(['FIND-DESIGN-1']);
    expect(report.blockers.some((b) => b.category === 'design')).toBe(true);
  });

  it('surfaces open advisory findings without blocking readiness', () => {
    const base = buildBaseContext();
    const advisoryFinding = createCandidateFinding({
      id: createFindingId('FIND-ADV-1'),
      type: 'nfr-gap',
      affectedRequirementRevisions: [base.candidateRequirementRevisions[0]!.id],
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('srev-1'),
          createEvidenceLocator('section:1')
        )
      ],
      discoveredBy: 'model',
      disposition: 'OPEN',
      severity: 'advisory',
      scope: SCOPE
    });

    const report = evaluateDiscoveryReadiness(
      { ...base, candidateFindings: [advisoryFinding] },
      NOW
    );
    expect(report.isReady).toBe(true);
    expect(report.advisories.some((a) => a.ruleId === 'advisory-findings-present')).toBe(true);
  });

  it('blocks unresolved material clarification proposals', () => {
    const base = buildBaseContext();
    const proposal = createClarificationProposal({
      id: createClarificationProposalId('PROP-1'),
      scope: SCOPE,
      sessionId: SESSION_ID,
      findingIds: [createFindingId('FIND-1')],
      affectedRequirementRevisionIds: [base.candidateRequirementRevisions[0]!.id],
      question: 'Which approval timeout should apply?',
      affectedScopeSummary: 'Checkout timeout',
      whyMaterial: 'Changes SLA',
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      recommendedAlternativeId: 'opt-1',
      recommendationRationale: 'Balances risk and UX',
      recommendationTradeoffs: ['Standard SLA'],
      alternatives: [
        {
          id: 'opt-1',
          label: '24h',
          description: '24 hours',
          tradeoffs: ['Standard SLA']
        },
        {
          id: 'opt-2',
          label: '48h',
          description: '48 hours',
          tradeoffs: ['Longer SLA']
        }
      ],
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('srev-1'),
          createEvidenceLocator('section:1')
        )
      ],
      establishedFacts: [
        {
          statement: 'Checkout requires approval',
          evidence: [
            createEvidenceReference(
              createSourceRevisionId('srev-1'),
              createEvidenceLocator('section:1')
            )
          ]
        }
      ],
      groupKey: GROUP_A,
      inputDigest: DIGEST_B,
      isDesignRelated: false,
      createdBy: ACTOR_ID,
      createdAt: NOW,
      updatedAt: NOW
    });

    const report = evaluateDiscoveryReadiness({ ...base, clarificationProposals: [proposal] }, NOW);
    expect(report.isReady).toBe(false);
    expect(report.blockers.some((b) => b.ruleId === 'no-unresolved-material-decisions')).toBe(true);
  });

  it('identifies accepted assumptions and successor baseline requirement', () => {
    const base = buildBaseContext();
    const assumedRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-2-r1'),
      requirementId: createRequirementId('REQ-2'),
      revision: 1,
      origin: 'ASSUMED',
      category: 'nfr',
      statement: 'Assume single-currency USD for MVP.',
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('srev-1'),
          createEvidenceLocator('section:1')
        )
      ],
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope: SCOPE
    });
    const priorBaseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-001'),
      requirements: [base.candidateRequirementRevisions[0]!],
      createdBy: createReviewerId('founder-1'),
      createdAt: NOW,
      scope: SCOPE
    });

    const report = evaluateDiscoveryReadiness(
      {
        ...base,
        candidateRequirementRevisions: [base.candidateRequirementRevisions[0]!, assumedRev],
        latestRequirementRevisionIdByRequirementId: {
          'REQ-1': base.candidateRequirementRevisions[0]!.id,
          'REQ-2': assumedRev.id
        },
        reconciliationRecords: [
          ...base.reconciliationRecords!,
          {
            entityType: 'requirement',
            entityId: assumedRev.requirementId,
            requirementRevisionId: assumedRev.id,
            newReviewState: 'ACCEPTED'
          }
        ],
        existingBaselines: [priorBaseline]
      },
      NOW
    );

    expect(report.isReady).toBe(true);
    expect(report.acceptedAssumptions).toHaveLength(1);
    expect(report.acceptedAssumptions[0]?.id).toBe('REQ-2-r1');
    expect(report.recommendedBaselineAction).toBe('freeze-successor');
    expect(report.advisories.some((a) => a.ruleId === 'accepted-assumptions-present')).toBe(true);
    expect(report.advisories.some((a) => a.ruleId === 'successor-baseline-required')).toBe(true);
  });

  it('blocks DRAFT or ARCHIVED initiative and ARCHIVED product in scope-active-and-valid', () => {
    const base = buildBaseContext();
    const draftInitiative = createInitiative({
      id: INITIATIVE_ID,
      productId: PRODUCT_ID,
      slug: 'draft-init',
      name: 'Draft Initiative',
      lifecycleState: 'DRAFT',
      createdAt: NOW,
      createdBy: ACTOR_ID
    });
    const draftReport = evaluateDiscoveryReadiness({ ...base, initiative: draftInitiative }, NOW);
    expect(draftReport.isReady).toBe(false);
    expect(draftReport.blockers.some((b) => b.ruleId === 'scope-active-and-valid')).toBe(true);

    const archivedInitiative = createInitiative({
      id: INITIATIVE_ID,
      productId: PRODUCT_ID,
      slug: 'arch-init',
      name: 'Archived Initiative',
      lifecycleState: 'ARCHIVED',
      archivedAt: NOW,
      archivedBy: ACTOR_ID,
      createdAt: NOW,
      createdBy: ACTOR_ID
    });
    const archivedReport = evaluateDiscoveryReadiness(
      { ...base, initiative: archivedInitiative },
      NOW
    );
    expect(archivedReport.isReady).toBe(false);
    expect(archivedReport.blockers.some((b) => b.ruleId === 'scope-active-and-valid')).toBe(true);
  });

  it('blocks empty, unaccepted, stale, or unaudited candidate revisions in valid-candidate-revisions', () => {
    const base = buildBaseContext();
    const emptyReport = evaluateDiscoveryReadiness(
      { ...base, candidateRequirementRevisions: [] },
      NOW
    );
    expect(emptyReport.isReady).toBe(false);
    expect(emptyReport.blockers.some((b) => b.ruleId === 'valid-candidate-revisions')).toBe(true);

    const pendingRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-r1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      origin: 'EXPLICIT',
      category: 'business-rule',
      statement: 'Checkout must require human approval.',
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('srev-1'),
          createEvidenceLocator('section:1')
        )
      ],
      reviewState: 'PENDING',
      resolutionState: 'CLEAR',
      scope: SCOPE
    });
    const pendingReport = evaluateDiscoveryReadiness(
      { ...base, candidateRequirementRevisions: [pendingRev] },
      NOW
    );
    expect(pendingReport.isReady).toBe(false);
    expect(pendingReport.blockers.some((b) => b.ruleId === 'valid-candidate-revisions')).toBe(true);

    const unauditedReport = evaluateDiscoveryReadiness({ ...base, reconciliationRecords: [] }, NOW);
    expect(unauditedReport.isReady).toBe(false);
    expect(unauditedReport.blockers.some((b) => b.ruleId === 'valid-candidate-revisions')).toBe(
      true
    );
  });

  it('blocks missing, archived, or superseded evidence in valid-scoped-evidence', () => {
    const base = buildBaseContext();
    const emptySourcesReport = evaluateDiscoveryReadiness(
      { ...base, sources: [], sourceRevisions: [] },
      NOW
    );
    expect(emptySourcesReport.isReady).toBe(false);
    expect(emptySourcesReport.blockers.some((b) => b.ruleId === 'valid-scoped-evidence')).toBe(
      true
    );

    const sourceId = createSourceId('src-1');
    const sourceActive = createSource({
      id: sourceId,
      sourceType: 'knowledge-document',
      title: 'Spec',
      lifecycleState: 'ACTIVE',
      scope: SCOPE
    });
    const sr1 = createSourceRevision({
      id: createSourceRevisionId('srev-1'),
      sourceId,
      revision: 1,
      contentHash: DIGEST_A,
      capturedAt: NOW,
      scope: SCOPE
    });
    const sr2 = createSourceRevision({
      id: createSourceRevisionId('srev-2'),
      sourceId,
      revision: 2,
      contentHash: DIGEST_B,
      capturedAt: NOW,
      scope: SCOPE
    });
    const supersededReport = evaluateDiscoveryReadiness(
      { ...base, sources: [sourceActive], sourceRevisions: [sr1, sr2] },
      NOW
    );
    expect(supersededReport.isReady).toBe(false);
    expect(supersededReport.blockers.some((b) => b.ruleId === 'valid-scoped-evidence')).toBe(true);

    const sourceArchived = createSource({
      id: sourceId,
      sourceType: 'knowledge-document',
      title: 'Spec',
      lifecycleState: 'ARCHIVED',
      archivedAt: NOW,
      archivedBy: ACTOR_ID,
      scope: SCOPE
    });
    const archivedSourceReport = evaluateDiscoveryReadiness(
      { ...base, sources: [sourceArchived], sourceRevisions: [sr1] },
      NOW
    );
    expect(archivedSourceReport.isReady).toBe(false);
    expect(archivedSourceReport.blockers.some((b) => b.ruleId === 'valid-scoped-evidence')).toBe(
      true
    );
  });

  it('blocks unreconciled decisions or missing founderEvidenceSourceRevisionId in targeted revisions', () => {
    const base = buildBaseContext();
    const propId = createClarificationProposalId('PROP-1');
    const founderRevId = createSourceRevisionId('srev-founder-1');
    const decision = createFounderDecisionRecord({
      id: createFounderDecisionId('DEC-1'),
      scope: SCOPE,
      sessionId: SESSION_ID,
      proposalId: propId,
      authorityClass: 'material-product-decision',
      decisionRevision: 1,
      proposalVersionBefore: 1,
      proposalVersionAfter: 2,
      proposalInputDigest: DIGEST_B,
      action: 'approve-recommended',
      selectedAlternativeId: 'opt-1',
      decisionContent: 'Approve standard 24h SLA',
      rationale: 'Approve standard SLA',
      recordedAssumptions: [],
      findingIds: [],
      affectedRequirementRevisionIds: [],
      evidence: [],
      designReferences: [],
      isAcceptedAssumption: false,
      actorId: ACTOR_ID,
      actorType: 'human',
      actorName: 'Founder',
      decidedAt: NOW,
      founderEvidenceSourceId: createSourceId('src-founder-1'),
      founderEvidenceSourceRevisionId: founderRevId,
      founderEvidenceRef: createEvidenceReference(
        founderRevId,
        createEvidenceLocator('decision:DEC-1')
      )
    });

    // Unreconciled decision blocks readiness
    const unreconciled = evaluateDiscoveryReadiness(
      { ...base, founderDecisions: [decision], reconciliationRuns: [] },
      NOW
    );
    expect(unreconciled.isReady).toBe(false);
    expect(
      unreconciled.blockers.some((b) => b.ruleId === 'no-conflicting-or-unreconciled-decisions')
    ).toBe(true);

    // Reconciled run exists, but founderEvidenceSourceRevisionId is missing from targeted candidateRequirementRevisions
    const run = createDiscoveryReconciliationRun({
      id: createDiscoveryReconciliationRunId('RUN-1'),
      scope: SCOPE,
      sessionId: SESSION_ID,
      decisionIds: [decision.id],
      inputDigest: DIGEST_B,
      changedRequirements: {
        revised: [],
        added: [],
        preservedAccepted: [base.candidateRequirementRevisions[0]!.id]
      },
      staleArtifacts: {
        staleBaselines: [],
        staleProjections: [],
        staleContextManifests: [],
        staleDesignReferences: [],
        preservedExports: [],
        hasStaleArtifacts: false
      },
      status: 'completed',
      actorId: ACTOR_ID,
      createdAt: NOW,
      completedAt: NOW
    });
    const missingTargetEvidence = evaluateDiscoveryReadiness(
      { ...base, founderDecisions: [decision], reconciliationRuns: [run] },
      NOW
    );
    expect(missingTargetEvidence.isReady).toBe(false);
    expect(
      missingTargetEvidence.blockers.some(
        (b) => b.ruleId === 'no-conflicting-or-unreconciled-decisions'
      )
    ).toBe(true);

    // When targeted revision includes founderEvidenceSourceRevisionId, rule passes
    const revWithFounderEv = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-r1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      origin: 'EXPLICIT',
      category: 'business-rule',
      statement: 'Checkout must require human approval.',
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('srev-1'),
          createEvidenceLocator('section:1')
        ),
        createEvidenceReference(founderRevId, createEvidenceLocator('decision:DEC-1'))
      ],
      reviewState: 'ACCEPTED',
      resolutionState: 'CLEAR',
      scope: SCOPE
    });
    const reconciled = evaluateDiscoveryReadiness(
      {
        ...base,
        candidateRequirementRevisions: [revWithFounderEv],
        founderDecisions: [decision],
        reconciliationRuns: [run]
      },
      NOW
    );
    expect(reconciled.isReady).toBe(true);
  });

  it('evaluates design-first pinned revisions, PROPOSED_REFERENCE advisory, and archived/superseded design blockers', () => {
    const base = buildBaseContext();
    const daId = createDesignArtifactId('da-1');
    const dr1Id = createDesignArtifactRevisionId('drev-1');
    const dr2Id = createDesignArtifactRevisionId('drev-2');
    const companionSourceId = createSourceId('src-design-1');
    const companionSourceRevId = createSourceRevisionId('srev-design-1');

    const artifact = createDesignArtifact({
      id: daId,
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      title: 'Checkout Design',
      companionSourceId,
      createdAt: NOW,
      createdBy: ACTOR_ID
    });
    const dr1 = createDesignArtifactRevision({
      id: dr1Id,
      designArtifactId: daId,
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      revision: 1,
      companionSourceRevisionId: companionSourceRevId,
      manifestDigest: DIGEST_A,
      sourceAttribution: { sourceTool: 'manual' },
      assets: [
        {
          assetId: 'asset-1',
          relativePath: 'DESIGN.md',
          assetRole: 'design-rules',
          mimeType: 'text/markdown',
          byteCount: 120,
          contentHash: DIGEST_A,
          objectKey: 'design/da-1/DESIGN.md'
        }
      ],
      visualIntentStatus: 'PROPOSED_REFERENCE',
      screens: [{ screenId: 's1', label: 'Checkout', assetPaths: ['DESIGN.md'] }],
      createdAt: NOW,
      createdBy: ACTOR_ID
    });
    const manifest = createContextManifest({
      id: createContextManifestId('cm-1'),
      productId: PRODUCT_ID,
      scope: SCOPE,
      operationType: 'requirements-compile',
      contextHash: DIGEST_A,
      bounds: DEFAULT_CONTEXT_ASSEMBLY_BOUNDS,
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: NOW
      },
      sources: [],
      exclusions: [],
      truncations: [],
      designContext: {
        hasDesignArtifacts: true,
        requireDesignArtifacts: false,
        visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
        pinnedArtifacts: [
          {
            designArtifactId: daId,
            revisionId: dr1Id,
            revisionNumber: 1,
            artifactKind: 'initiative-design-package',
            applicability: 'initiative-override',
            title: 'Checkout Design',
            manifestDigest: DIGEST_A,
            companionSourceRevisionId: companionSourceRevId,
            required: false,
            selectionRationale: 'Pinned for checkout discovery',
            visualIntentStatus: 'PROPOSED_REFERENCE',
            authorityClassification: 'proposed-visual-reference',
            sourceAttribution: { sourceTool: 'manual' },
            screens: [{ screenId: 's1', label: 'Checkout', assetPaths: ['DESIGN.md'] }],
            evidenceLocators: [],
            includedTextAssets: [],
            referencedBinaryAssets: []
          }
        ],
        conflicts: []
      },
      createdAt: NOW,
      createdBy: ACTOR_ID
    });

    const proposedReport = evaluateDiscoveryReadiness(
      {
        ...base,
        contextManifest: manifest,
        designArtifacts: [artifact],
        designRevisions: [dr1]
      },
      NOW
    );
    expect(proposedReport.isReady).toBe(true);
    expect(proposedReport.designSummary.designMode).toBe('design-first');
    expect(
      proposedReport.advisories.some((a) => a.ruleId === 'proposed-visual-intent-unapproved')
    ).toBe(true);

    // Superseded design revision blocks readiness
    const dr2 = createDesignArtifactRevision({
      id: dr2Id,
      designArtifactId: daId,
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      revision: 2,
      companionSourceRevisionId: companionSourceRevId,
      manifestDigest: DIGEST_B,
      sourceAttribution: { sourceTool: 'manual' },
      assets: [
        {
          assetId: 'asset-2',
          relativePath: 'DESIGN.md',
          assetRole: 'design-rules',
          mimeType: 'text/markdown',
          byteCount: 140,
          contentHash: DIGEST_B,
          objectKey: 'design/da-1/v2/DESIGN.md'
        }
      ],
      visualIntentStatus: 'APPROVED_VISUAL_INTENT',
      approvalRecord: {
        approvedBy: ACTOR_ID,
        approvedByName: 'Founder',
        approvedAt: NOW,
        rationale: 'Founder approved visual intent',
        exactRevisionId: dr2Id,
        exactManifestDigest: DIGEST_B,
        scopeBoundaryAck: 'visual-intent-only'
      },
      screens: [{ screenId: 's1', label: 'Checkout', assetPaths: ['DESIGN.md'] }],
      createdAt: NOW,
      createdBy: ACTOR_ID
    });
    const supersededDesignReport = evaluateDiscoveryReadiness(
      {
        ...base,
        contextManifest: manifest,
        designArtifacts: [artifact],
        designRevisions: [dr1, dr2]
      },
      NOW
    );
    expect(supersededDesignReport.isReady).toBe(false);
    expect(supersededDesignReport.blockers.some((b) => b.ruleId === 'design-evidence-valid')).toBe(
      true
    );

    // Archived design artifact blocks readiness
    const archivedArtifact = createDesignArtifact({
      id: daId,
      scope: SCOPE,
      artifactKind: 'initiative-design-package',
      title: 'Checkout Design',
      companionSourceId,
      lifecycleState: 'ARCHIVED',
      archivedAt: NOW,
      archivedBy: ACTOR_ID,
      createdAt: NOW,
      createdBy: ACTOR_ID
    });
    const archivedDesignReport = evaluateDiscoveryReadiness(
      {
        ...base,
        contextManifest: manifest,
        designArtifacts: [archivedArtifact],
        designRevisions: [dr1]
      },
      NOW
    );
    expect(archivedDesignReport.isReady).toBe(false);
    expect(archivedDesignReport.blockers.some((b) => b.ruleId === 'design-evidence-valid')).toBe(
      true
    );
  });

  it('produces deterministic readinessInputDigest sensitive to candidate inputs', () => {
    const base = buildBaseContext();
    const r1 = evaluateDiscoveryReadiness(base, NOW);
    const r2 = evaluateDiscoveryReadiness(base, NOW);
    expect(r1.readinessInputDigest).toBe(r2.readinessInputDigest);

    const priorBaseline = createRequirementsBaseline({
      id: createRequirementsBaselineId('BASE-001'),
      requirements: [base.candidateRequirementRevisions[0]!],
      createdBy: createReviewerId('founder-1'),
      createdAt: NOW,
      scope: SCOPE
    });
    const r3 = evaluateDiscoveryReadiness({ ...base, existingBaselines: [priorBaseline] }, NOW);
    expect(r3.readinessInputDigest).not.toBe(r1.readinessInputDigest);
  });
});
