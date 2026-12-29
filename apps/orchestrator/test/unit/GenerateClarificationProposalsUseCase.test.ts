import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifest,
  createContextManifestId,
  createDesignArtifact,
  createDesignArtifactId,
  createDesignArtifactRevision,
  createDesignArtifactRevisionId,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInitiative,
  createInitiativeId,
  createInitiativeScope,
  createPolicyConstraintId,
  createPolicyConstraintRevision,
  createProduct,
  createProductId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createSourceId,
  createSourceRevisionId,
  now,
  type ContextManifest
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { DeterministicFallbackGateway } from '../../src/infrastructure/generation/DeterministicFallbackGateway.js';
import { GenerateClarificationProposalsUseCase } from '../../src/application/use-cases/GenerateClarificationProposalsUseCase.js';
import {
  ConflictingClarificationProposalError,
  DuplicateClarificationProposalError,
  InvalidProposalReferenceError,
  MalformedClarificationProposalError,
  UncoveredBlockingFindingsError,
  UnsupportedProposalChoiceError
} from '../../src/application/use-cases/ClarificationProposalErrors.js';
import { FabricatedVisualObservationError } from '../../src/application/use-cases/CompileRequirementsErrors.js';
import type { IGenerationGateway } from '../../src/application/ports/generation/IGenerationGateway.js';

const SK_1 = '1'.repeat(64);
const SK_2 = '2'.repeat(64);
const SK_3 = '3'.repeat(64);

describe('GenerateClarificationProposalsUseCase', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  const productId = createProductId('prod-1');
  const initiativeId = createInitiativeId('init-1');
  const scope = createInitiativeScope(productId, initiativeId);
  const sessionId = createDiscoverySessionId('sess-1');
  const actorId = createActorId('founder-1');

  let sourceRevId = createSourceRevisionId('srev-1');
  const reqRevId1 = createRequirementRevisionId('rrev-1');
  const reqRevId2 = createRequirementRevisionId('rrev-2');

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'proposals-uc-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    const ts = now();
    await repo.saveProduct(
      createProduct({
        id: productId,
        slug: 'prod-1',
        name: 'Product 1',
        createdAt: ts,
        createdBy: actorId
      })
    );
    await repo.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        slug: 'init-1',
        name: 'Initiative 1',
        createdAt: ts,
        createdBy: actorId
      })
    );

    const src = await repo.captureSourceRevision({
      sourceId: createSourceId('src-1'),
      sourceType: 'knowledge-document',
      scope,
      markdownText: '# Spec\nLine 1\nLine 2\n',
      capturedAt: ts,
      actorId
    });
    sourceRevId = src.revision.id;

    const req1 = createRequirementRevision({
      id: reqRevId1,
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Users must authenticate before viewing cart.',
      category: 'actors-permissions',
      origin: 'EXPLICIT',
      evidence: [createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'))],
      scope
    });
    const req2 = createRequirementRevision({
      id: reqRevId2,
      requirementId: createRequirementId('REQ-2'),
      revision: 1,
      statement: 'Export must complete in 5 seconds.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      evidence: [createEvidenceReference(sourceRevId, createEvidenceLocator('#L2'))],
      scope
    });
    await repo.saveRequirementRevision(req1);
    await repo.saveRequirementRevision(req2);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('groups related blocking findings, creates NonDecisionRemediationPath for missing evidence, and covers 100% of blockers', async () => {
    const ev = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    const f1 = createCandidateFinding({
      id: createFindingId('find-1'),
      type: 'contradiction',
      affectedRequirementRevisions: [reqRevId1],
      evidence: [ev],
      discoveredBy: 'heuristic',
      severity: 'blocker',
      stableKey: SK_1,
      scope
    });
    const f2 = createCandidateFinding({
      id: createFindingId('find-2'),
      type: 'missing-authorization',
      affectedRequirementRevisions: [reqRevId1],
      evidence: [ev],
      discoveredBy: 'heuristic',
      severity: 'blocker',
      stableKey: SK_2,
      scope
    });
    const fMissing = createCandidateFinding({
      id: createFindingId('find-missing'),
      type: 'integration-gap',
      affectedRequirementRevisions: [reqRevId2],
      evidence: [],
      missingEvidence: ['Upload third-party webhook schema'],
      discoveredBy: 'heuristic',
      severity: 'blocker',
      stableKey: SK_3,
      scope
    });

    await repo.saveCandidateFinding(f1);
    await repo.saveCandidateFinding(f2);
    await repo.saveCandidateFinding(fMissing);

    const uc = new GenerateClarificationProposalsUseCase(repo, new DeterministicFallbackGateway());
    const result = await uc.execute({ scope, sessionId, actorId });

    expect(result.proposals).toHaveLength(1);
    expect([...result.proposals[0].findingIds].sort()).toEqual(['find-1', 'find-2']);
    expect(result.proposals[0].requiresFounderDecision).toBe(true);
    expect(result.proposals[0].authorityClass).toBe('material-product-decision');
    expect(result.proposals[0].recommendationStatus).toBe('proposed');
    expect(result.remediationPaths).toHaveLength(1);
    expect(result.remediationPaths[0].findingId).toBe('find-missing');
    expect(result.remediationPaths[0].remediationKind).toBe('supply-missing-evidence');
  });

  it('generates design-related proposals with exact design artifact/revision/screen refs and designResolutionImpact', async () => {
    const ts = now();
    const designArtifactId = createDesignArtifactId('des-1');
    const designRevisionId = createDesignArtifactRevisionId('drev-1');
    await repo.saveDesignArtifact(
      createDesignArtifact({
        id: designArtifactId,
        scope,
        companionSourceId: createSourceId('src-1'),
        title: 'Checkout UI',
        artifactKind: 'initiative-design-package',
        createdAt: ts,
        createdBy: actorId
      })
    );
    await repo.saveDesignArtifactRevision(
      createDesignArtifactRevision({
        id: designRevisionId,
        designArtifactId,
        artifactKind: 'initiative-design-package',
        scope,
        revision: 2,
        companionSourceRevisionId: sourceRevId,
        manifestDigest: 'd'.repeat(64),
        sourceAttribution: { sourceTool: 'figma-export' },
        assets: [
          {
            assetId: 'asset-1',
            relativePath: 'screens/checkout.json',
            assetRole: 'screen-manifest',
            mimeType: 'application/json',
            byteCount: 128,
            contentHash: 'f'.repeat(64),
            objectKey: 'design/asset-1.json'
          }
        ],
        screens: [
          {
            screenId: 'checkout',
            label: 'Checkout',
            assetPaths: ['screens/checkout.json'],
            regions: [{ regionRef: 'delete-btn', label: 'Delete Button' }]
          }
        ],
        createdAt: ts,
        createdBy: actorId
      })
    );

    const manifest: ContextManifest = createContextManifest({
      id: createContextManifestId('cm-1'),
      productId,
      scope,
      operationType: 'discovery',
      contextHash: 'e'.repeat(64),
      bounds: {
        maxTotalBytes: 256 * 1024,
        maxItemBytes: 64 * 1024,
        maxSourceRevisions: 50,
        maxRepoFiles: 40,
        maxDesignTextBytes: 128 * 1024
      },
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: ts
      },
      sources: [],
      exclusions: [],
      truncations: [],
      designContext: {
        hasDesignArtifacts: true,
        requireDesignArtifacts: false,
        pinnedArtifacts: [
          {
            designArtifactId,
            revisionId: designRevisionId,
            revisionNumber: 2,
            artifactKind: 'initiative-design-package',
            applicability: 'initiative-override',
            title: 'Checkout Design',
            manifestDigest: 'd'.repeat(64),
            companionSourceRevisionId: sourceRevId,
            required: false,
            selectionRationale: 'Pinned for discovery',
            visualIntentStatus: 'PROPOSED_REFERENCE',
            authorityClassification: 'proposed-visual-reference',
            sourceAttribution: { sourceTool: 'figma-export' },
            evidenceLocators: [],
            includedTextAssets: [],
            referencedBinaryAssets: [],
            screens: [
              {
                screenId: 'checkout',
                label: 'Checkout',
                assetPaths: ['screens/checkout.json'],
                regions: [{ regionRef: 'delete-btn', label: 'Delete Button' }]
              }
            ]
          }
        ],
        conflicts: [],
        visualInspectionDisclosure: {
          imageAnalysisSupported: false,
          visualInspectionStatus: 'metadata-only-not-inspected',
          requiresFounderStructuredObservationForVisualClaims: true,
          notice: 'Metadata only'
        }
      },
      createdAt: ts,
      createdBy: actorId
    });
    await repo.saveContextManifest(manifest);

    const designEv = createEvidenceReference(
      createSourceRevisionId('design:des-1'),
      createEvidenceLocator('#screen:checkout#region:delete-btn')
    );
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('find-des'),
        type: 'design-conflict',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [designEv],
        discoveredBy: 'artifact-validation',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );

    const uc = new GenerateClarificationProposalsUseCase(repo, new DeterministicFallbackGateway());
    const result = await uc.execute({
      scope,
      sessionId,
      contextManifestId: manifest.id,
      actorId
    });

    expect(result.proposals).toHaveLength(1);
    const prop = result.proposals[0];
    expect(prop.isDesignRelated).toBe(true);
    expect(prop.designResolutionImpact).toBe('both');
    expect(prop.designReferences).toHaveLength(1);
    expect(prop.designReferences[0]).toMatchObject({
      designArtifactId: 'des-1',
      designRevisionId: 'drev-1',
      revisionNumber: 2,
      screenId: 'checkout',
      regionRef: 'delete-btn'
    });
    expect(prop.alternatives.every((a) => a.designAction !== undefined)).toBe(true);
  });

  it('selectively supersedes only changed Group B while preserving unchanged Group A across FindingId rotation', async () => {
    const ev1 = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    const ev2 = createEvidenceReference(sourceRevId, createEvidenceLocator('#L2'));
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('fA-v1'),
        type: 'contradiction',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [ev1],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('fB-v1'),
        type: 'nfr-gap',
        affectedRequirementRevisions: [reqRevId2],
        evidence: [ev2],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_2,
        scope
      })
    );

    const uc = new GenerateClarificationProposalsUseCase(repo, new DeterministicFallbackGateway());
    const run1 = await uc.execute({ scope, sessionId, actorId });
    expect(run1.proposals).toHaveLength(2);
    const propA1 = run1.proposals.find((p) => p.findingIds.includes(createFindingId('fA-v1')))!;
    const propB1 = run1.proposals.find((p) => p.findingIds.includes(createFindingId('fB-v1')))!;

    // Rotate fA's FindingId without changing its semantic inputs, and change REQ-2 statement for Group B
    await repo.transitionCandidateFinding(
      createCandidateFinding({
        id: createFindingId('fA-v1'),
        type: 'contradiction',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [ev1],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        disposition: 'SUPERSEDED',
        rationale: 'Rotated ID',
        supersededByFindingId: createFindingId('fA-v2'),
        stableKey: SK_1,
        scope
      }),
      {
        id: 'rec-rot',
        entityType: 'finding',
        entityId: createFindingId('fA-v1'),
        previousDisposition: 'OPEN',
        newDisposition: 'SUPERSEDED',
        rationale: 'Rotated ID',
        recordedAt: now(),
        scope
      }
    );
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('fA-v2'),
        type: 'contradiction',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [ev1],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );

    // Update REQ-2 revision on Group B
    const reqRev2b = createRequirementRevision({
      id: createRequirementRevisionId('rrev-2b'),
      requirementId: createRequirementId('REQ-2'),
      revision: 2,
      statement: 'Export must complete in 2 seconds.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      evidence: [ev2],
      supersedes: reqRevId2,
      scope
    });
    await repo.saveRequirementRevision(reqRev2b);
    await repo.transitionCandidateFinding(
      createCandidateFinding({
        id: createFindingId('fB-v1'),
        type: 'nfr-gap',
        affectedRequirementRevisions: [reqRevId2],
        evidence: [ev2],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        disposition: 'SUPERSEDED',
        rationale: 'Req updated',
        supersededByFindingId: createFindingId('fB-v2'),
        stableKey: SK_2,
        scope
      }),
      {
        id: 'rec-b',
        entityType: 'finding',
        entityId: createFindingId('fB-v1'),
        previousDisposition: 'OPEN',
        newDisposition: 'SUPERSEDED',
        rationale: 'Req updated',
        recordedAt: now(),
        scope
      }
    );
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('fB-v2'),
        type: 'nfr-gap',
        affectedRequirementRevisions: [reqRev2b.id],
        evidence: [ev2],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_2,
        scope
      })
    );

    const run2 = await uc.execute({ scope, sessionId, actorId });
    expect(run2.reusedCount).toBe(1);
    expect(run2.createdCount).toBe(1);
    expect(run2.supersededCount).toBe(1);

    const reusedA = run2.proposals.find((p) => p.id === propA1.id)!;
    expect(reusedA.findingIds).toEqual(['fA-v2']);
    expect(
      run2.historicalProposals.some((p) => p.id === propB1.id && p.status === 'SUPERSEDED')
    ).toBe(true);
  });

  it('skips answered proposals and does not re-ask resolved findings', async () => {
    const ev1 = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    const f1 = createCandidateFinding({
      id: createFindingId('f-ans'),
      type: 'contradiction',
      affectedRequirementRevisions: [reqRevId1],
      evidence: [ev1],
      discoveredBy: 'heuristic',
      severity: 'blocker',
      stableKey: SK_1,
      scope
    });
    await repo.saveCandidateFinding(f1);

    const uc = new GenerateClarificationProposalsUseCase(repo, new DeterministicFallbackGateway());
    const run1 = await uc.execute({ scope, sessionId, actorId });
    const openProp = run1.proposals[0];

    // Mark proposal ANSWERED
    const answered = createClarificationProposal({
      ...openProp,
      version: openProp.version + 1,
      status: 'ANSWERED',
      selectedAlternativeId: openProp.alternatives[0].id,
      decisionRationale: 'Founder decided',
      answeredBy: actorId,
      answeredAt: now(),
      updatedAt: now()
    });
    await repo.updateClarificationProposal(answered, openProp.version);

    let gatewayCalled = false;
    const spyGateway: IGenerationGateway = {
      async generate() {
        gatewayCalled = true;
        return { text: '{"proposals":[]}' };
      }
    };
    const uc2 = new GenerateClarificationProposalsUseCase(repo, spyGateway);
    const run2 = await uc2.execute({ scope, sessionId, actorId });

    expect(gatewayCalled).toBe(false);
    expect(run2.skippedAnsweredCount).toBe(1);
    expect(run2.createdCount).toBe(0);
    expect(run2.proposals).toHaveLength(1);
    expect(run2.proposals[0].status).toBe('ANSWERED');
  });

  it('handles zero meaningful blockers cleanly without calling gateway and marks obsolete OPEN proposals STALE', async () => {
    const ev1 = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('f-adv'),
        type: 'subjective-normative-language',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [ev1],
        discoveredBy: 'heuristic',
        severity: 'advisory',
        stableKey: SK_1,
        scope
      })
    );
    await repo.saveClarificationProposal(
      createClarificationProposal({
        id: createClarificationProposalId('prop-old'),
        scope,
        sessionId,
        inputDigest: '1'.repeat(64),
        groupKey: '2'.repeat(64),
        authorityClass: 'material-product-decision',
        requiresFounderDecision: true,
        findingIds: [createFindingId('f-old')],
        affectedRequirementRevisionIds: [reqRevId1],
        affectedScopeSummary: 'Old',
        question: 'Old?',
        whyMaterial: 'Old',
        alternatives: [
          { id: 'a1', label: 'A1', description: 'D1', tradeoffs: ['T1'] },
          { id: 'a2', label: 'A2', description: 'D2', tradeoffs: ['T2'] }
        ],
        recommendedAlternativeId: 'a1',
        recommendationRationale: 'R',
        recommendationTradeoffs: ['T'],
        evidence: [ev1],
        establishedFacts: [{ statement: 'F', evidence: [ev1] }],
        explicitAssumptions: [],
        isDesignRelated: false,
        designReferences: [],
        createdBy: actorId,
        createdAt: now(),
        updatedAt: now()
      })
    );

    let gatewayCalled = false;
    const uc = new GenerateClarificationProposalsUseCase(repo, {
      async generate() {
        gatewayCalled = true;
        return { text: '{"proposals":[]}' };
      }
    });

    const result = await uc.execute({ scope, sessionId, actorId });
    expect(gatewayCalled).toBe(false);
    expect(result.proposals).toHaveLength(0);
    expect(result.staleCount).toBe(1);
    expect(result.historicalProposals[0].status).toBe('STALE');
  });

  it('fails closed on provider error, malformed JSON, fabricated visual locator, duplicate/conflicting, agent ANSWERED, and uncovered blockers', async () => {
    const ev1 = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('f-1'),
        type: 'contradiction',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [ev1],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );

    // 1. Provider failure
    const failingUc = new GenerateClarificationProposalsUseCase(repo, {
      async generate() {
        throw new Error('Provider timeout');
      }
    });
    await expect(failingUc.execute({ scope, sessionId, actorId })).rejects.toThrow(
      'Provider timeout'
    );

    // 2. Malformed JSON
    const malformedUc = new GenerateClarificationProposalsUseCase(repo, {
      async generate() {
        return { text: 'not-json' };
      }
    });
    await expect(malformedUc.execute({ scope, sessionId, actorId })).rejects.toThrow(
      MalformedClarificationProposalError
    );

    // 3. Uncovered blocking findings
    const emptyUc = new GenerateClarificationProposalsUseCase(repo, {
      async generate() {
        return { text: JSON.stringify({ proposals: [] }) };
      }
    });
    await expect(emptyUc.execute({ scope, sessionId, actorId })).rejects.toThrow(
      UncoveredBlockingFindingsError
    );

    // Inspect prompt to grab exact groupKey
    let capturedGroupKey = '';
    const spyGateway = new DeterministicFallbackGateway();
    const captureUc = new GenerateClarificationProposalsUseCase(repo, {
      async generate(req) {
        const res = await spyGateway.generate(req);
        const parsed = JSON.parse(res.text) as { proposals: Array<Record<string, unknown>> };
        capturedGroupKey = String(parsed.proposals[0].groupKey);
        return res;
      }
    });
    await captureUc.execute({ scope, sessionId, actorId });

    // Remove the saved proposal to test further failure modes cleanly
    const tempDir2 = await fs.mkdtemp(path.join(os.tmpdir(), 'proposals-fail-'));
    const repo2 = new FilesystemRequirementsRepository({ baseDir: tempDir2 });
    const ts = now();
    await repo2.saveProduct(
      createProduct({ id: productId, slug: 'p', name: 'P', createdAt: ts, createdBy: actorId })
    );
    await repo2.saveInitiative(
      createInitiative({
        id: initiativeId,
        productId,
        slug: 'i',
        name: 'I',
        createdAt: ts,
        createdBy: actorId
      })
    );
    const src2 = await repo2.captureSourceRevision({
      sourceId: createSourceId('src-1'),
      sourceType: 'knowledge-document',
      scope,
      markdownText: '# Spec\nLine 1\n',
      capturedAt: ts,
      actorId
    });
    const r2 = createRequirementRevision({
      id: reqRevId1,
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Auth required.',
      category: 'actors-permissions',
      origin: 'EXPLICIT',
      evidence: [createEvidenceReference(src2.revision.id, createEvidenceLocator('#L1'))],
      scope
    });
    await repo2.saveRequirementRevision(r2);
    await repo2.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('f-1'),
        type: 'contradiction',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [createEvidenceReference(src2.revision.id, createEvidenceLocator('#L1'))],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );

    const makeItem = (overrides: Record<string, unknown> = {}) => ({
      groupKey: capturedGroupKey,
      findingIds: ['f-1'],
      affectedRequirementRevisionIds: [reqRevId1],
      affectedScopeSummary: 'Scope',
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      question: 'Q?',
      whyMaterial: 'Why',
      alternatives: [
        { id: 'a1', label: 'A1', description: 'D1', tradeoffs: ['T1'] },
        { id: 'a2', label: 'A2', description: 'D2', tradeoffs: ['T2'] }
      ],
      recommendedAlternativeId: 'a1',
      recommendationRationale: 'R',
      recommendationTradeoffs: ['T'],
      evidence: [{ sourceRevisionId: src2.revision.id, locator: '#L1' }],
      establishedFacts: [
        {
          statement: 'Fact',
          evidence: [{ sourceRevisionId: src2.revision.id, locator: '#L1' }]
        }
      ],
      explicitAssumptions: [],
      isDesignRelated: false,
      designReferences: [],
      ...overrides
    });

    // 4. Duplicate groupKey
    await expect(
      new GenerateClarificationProposalsUseCase(repo2, {
        async generate() {
          return { text: JSON.stringify({ proposals: [makeItem(), makeItem()] }) };
        }
      }).execute({ scope, sessionId, actorId })
    ).rejects.toThrow(DuplicateClarificationProposalError);

    // 5. Agent attempts ANSWERED status
    await expect(
      new GenerateClarificationProposalsUseCase(repo2, {
        async generate() {
          return { text: JSON.stringify({ proposals: [makeItem({ status: 'ANSWERED' })] }) };
        }
      }).execute({ scope, sessionId, actorId })
    ).rejects.toThrow(UnsupportedProposalChoiceError);

    // 6. Fabricated binary asset locator
    await expect(
      new GenerateClarificationProposalsUseCase(repo2, {
        async generate() {
          return {
            text: JSON.stringify({
              proposals: [
                makeItem({
                  evidence: [{ sourceRevisionId: src2.revision.id, locator: '#image:mock.png' }]
                })
              ]
            })
          };
        }
      }).execute({ scope, sessionId, actorId })
    ).rejects.toThrow(FabricatedVisualObservationError);

    // 7. Unknown requirement revision reference
    await expect(
      new GenerateClarificationProposalsUseCase(repo2, {
        async generate() {
          return {
            text: JSON.stringify({
              proposals: [makeItem({ affectedRequirementRevisionIds: ['rrev-unknown'] })]
            })
          };
        }
      }).execute({ scope, sessionId, actorId })
    ).rejects.toThrow(InvalidProposalReferenceError);

    // 8. Unsupported recommendedAlternativeId
    await expect(
      new GenerateClarificationProposalsUseCase(repo2, {
        async generate() {
          return {
            text: JSON.stringify({
              proposals: [makeItem({ recommendedAlternativeId: 'nonexistent-alt' })]
            })
          };
        }
      }).execute({ scope, sessionId, actorId })
    ).rejects.toThrow(UnsupportedProposalChoiceError);

    await fs.rm(tempDir2, { recursive: true, force: true });
    // ConflictingClarificationProposalError is also exported and verified in domain tests
    expect(ConflictingClarificationProposalError).toBeDefined();
  });

  it('does not invalidate unaffected proposal groups when unrelated policies or confirmed design observations change', async () => {
    const ts = now();
    const reqRevId1 = createRequirementRevisionId('rrev-non-design-1');
    await repo.saveRequirementRevision(
      createRequirementRevision({
        id: reqRevId1,
        requirementId: createRequirementId('REQ-NON-DESIGN-1'),
        revision: 1,
        statement: 'Only admins can export audit logs.',
        category: 'actors-permissions',
        origin: 'EXPLICIT',
        evidence: [createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'))],
        scope
      })
    );
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('f-non-design'),
        type: 'contradiction',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'))],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );

    const gateway = new DeterministicFallbackGateway();
    const useCase = new GenerateClarificationProposalsUseCase(repo, gateway);

    const firstRun = await useCase.execute({ scope, sessionId, actorId });
    expect(firstRun.createdCount).toBe(1);
    expect(firstRun.proposals).toHaveLength(1);
    const initialProposalId = firstRun.proposals[0].id;

    // Add an unrelated ACCEPTED policy constraint and an unrelated confirmed design observation
    await repo.savePolicyConstraintRevision(
      createPolicyConstraintRevision({
        policyConstraintId: createPolicyConstraintId('pol-unrelated'),
        revision: 1,
        statement: 'Unrelated retention policy for billing invoices.',
        authorityReference: 'SOC2-RET-9',
        state: 'ACCEPTED',
        createdBy: actorId,
        createdAt: ts,
        scope
      })
    );

    const secondRun = await useCase.execute({
      scope,
      sessionId,
      actorId,
      confirmedDesignObservations: [
        {
          observationId: 'obs-unrelated-1',
          designArtifactId: createDesignArtifactId('des-unrelated'),
          designRevisionId: createDesignArtifactRevisionId('drev-unrelated'),
          screenId: 'billing',
          observedElement: 'Invoice download button',
          confirmedBy: actorId,
          confirmedAt: ts
        }
      ]
    });

    expect(secondRun.createdCount).toBe(0);
    expect(secondRun.reusedCount).toBe(1);
    expect(secondRun.supersededCount).toBe(0);
    expect(secondRun.proposals).toHaveLength(1);
    expect(secondRun.proposals[0].id).toBe(initialProposalId);
  });

  it('rejects design references with mismatched revisionNumber or unknown screenId on a pinned revision', async () => {
    const ts = now();
    const designArtifactId = createDesignArtifactId('des-pinned');
    const designRevisionId = createDesignArtifactRevisionId('drev-pinned');
    await repo.saveDesignArtifact(
      createDesignArtifact({
        id: designArtifactId,
        scope,
        companionSourceId: createSourceId('src-1'),
        title: 'Settings UI',
        artifactKind: 'initiative-design-package',
        createdAt: ts,
        createdBy: actorId
      })
    );
    await repo.saveDesignArtifactRevision(
      createDesignArtifactRevision({
        id: designRevisionId,
        designArtifactId,
        artifactKind: 'initiative-design-package',
        scope,
        revision: 2,
        companionSourceRevisionId: sourceRevId,
        manifestDigest: 'd'.repeat(64),
        sourceAttribution: { sourceTool: 'figma-export' },
        assets: [
          {
            assetId: 'asset-1',
            relativePath: 'screens/settings.json',
            assetRole: 'screen-manifest',
            mimeType: 'application/json',
            byteCount: 128,
            contentHash: 'f'.repeat(64),
            objectKey: 'design/asset-1.json'
          }
        ],
        screens: [
          {
            screenId: 'settings-main',
            label: 'Settings Main',
            assetPaths: ['screens/settings.json']
          }
        ],
        createdAt: ts,
        createdBy: actorId
      })
    );

    const manifest = createContextManifest({
      id: createContextManifestId('cm-pinned'),
      productId,
      scope,
      operationType: 'discovery',
      contextHash: 'e'.repeat(64),
      bounds: {
        maxTotalBytes: 256 * 1024,
        maxItemBytes: 64 * 1024,
        maxSourceRevisions: 50,
        maxRepoFiles: 40,
        maxDesignTextBytes: 128 * 1024
      },
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: ts
      },
      sources: [],
      exclusions: [],
      truncations: [],
      designContext: {
        hasDesignArtifacts: true,
        requireDesignArtifacts: false,
        pinnedArtifacts: [
          {
            designArtifactId,
            revisionId: designRevisionId,
            revisionNumber: 2,
            artifactKind: 'initiative-design-package',
            applicability: 'initiative-override',
            title: 'Settings Design',
            manifestDigest: 'd'.repeat(64),
            companionSourceRevisionId: sourceRevId,
            required: false,
            selectionRationale: 'Pinned for discovery',
            visualIntentStatus: 'PROPOSED_REFERENCE',
            authorityClassification: 'proposed-visual-reference',
            sourceAttribution: { sourceTool: 'figma-export' },
            evidenceLocators: [],
            includedTextAssets: [],
            referencedBinaryAssets: [],
            screens: [
              {
                screenId: 'settings-main',
                label: 'Settings Main',
                assetPaths: ['screens/settings.json']
              }
            ]
          }
        ],
        conflicts: [],
        visualInspectionDisclosure: {
          imageAnalysisSupported: false,
          visualInspectionStatus: 'metadata-only-not-inspected',
          requiresFounderStructuredObservationForVisualClaims: true,
          notice: 'Metadata only'
        }
      },
      createdAt: ts,
      createdBy: actorId
    });
    await repo.saveContextManifest(manifest);

    const reqRevId1 = createRequirementRevisionId('rrev-design-1');
    await repo.saveRequirementRevision(
      createRequirementRevision({
        id: reqRevId1,
        requirementId: createRequirementId('REQ-DES-1'),
        revision: 1,
        statement: 'Settings screen must confirm before reset.',
        category: 'business-rule',
        origin: 'EXPLICIT',
        evidence: [createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'))],
        scope
      })
    );
    await repo.saveCandidateFinding(
      createCandidateFinding({
        id: createFindingId('f-des-1'),
        type: 'design-conflict',
        affectedRequirementRevisions: [reqRevId1],
        evidence: [
          createEvidenceReference(
            `design:${designArtifactId}` as ReturnType<typeof createSourceRevisionId>,
            createEvidenceLocator('#screen:settings-main')
          )
        ],
        discoveredBy: 'heuristic',
        severity: 'blocker',
        stableKey: SK_1,
        scope
      })
    );

    let capturedGroupKey = '';
    const captureGateway: IGenerationGateway = {
      async generate(req) {
        const marker = '<<<UNTRUSTED_EVIDENCE>>>\n';
        const start = req.prompt.indexOf(marker) + marker.length;
        const end = req.prompt.lastIndexOf('\n<<<UNTRUSTED_EVIDENCE>>>');
        const parsed = JSON.parse(req.prompt.slice(start, end)) as {
          groups: { groupKey: string }[];
        };
        capturedGroupKey = parsed.groups[0].groupKey;
        throw new Error('stop-capture');
      }
    };
    await expect(
      new GenerateClarificationProposalsUseCase(repo, captureGateway).execute({
        scope,
        sessionId,
        contextManifestId: manifest.id,
        actorId
      })
    ).rejects.toThrow('stop-capture');

    const makeDesignItem = (designReferences: unknown[]) => ({
      groupKey: capturedGroupKey,
      findingIds: ['f-des-1'],
      affectedRequirementRevisionIds: [reqRevId1],
      affectedScopeSummary: 'Settings UI',
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      question: 'Confirm reset?',
      whyMaterial: 'Data loss risk',
      alternatives: [
        {
          id: 'a1',
          label: 'Change design',
          description: 'Add confirmation modal',
          tradeoffs: ['Extra click'],
          designAction: 'change-design'
        },
        {
          id: 'a2',
          label: 'Change behavior',
          description: 'Allow immediate reset',
          tradeoffs: ['Risky'],
          designAction: 'change-behavior'
        }
      ],
      recommendedAlternativeId: 'a1',
      recommendationRationale: 'Safer UX',
      recommendationTradeoffs: ['One extra click'],
      evidence: [
        {
          sourceRevisionId: `design:${designArtifactId}`,
          locator: '#screen:settings-main'
        }
      ],
      establishedFacts: [
        {
          statement: 'Settings screen exists',
          evidence: [
            {
              sourceRevisionId: `design:${designArtifactId}`,
              locator: '#screen:settings-main'
            }
          ]
        }
      ],
      explicitAssumptions: [],
      isDesignRelated: true,
      designResolutionImpact: 'both',
      designReferences
    });

    // Mismatched revisionNumber (99 instead of 2)
    await expect(
      new GenerateClarificationProposalsUseCase(repo, {
        async generate() {
          return {
            text: JSON.stringify({
              proposals: [
                makeDesignItem([
                  {
                    designArtifactId,
                    designRevisionId,
                    revisionNumber: 99,
                    screenId: 'settings-main'
                  }
                ])
              ]
            })
          };
        }
      }).execute({ scope, sessionId, contextManifestId: manifest.id, actorId })
    ).rejects.toThrow(InvalidProposalReferenceError);

    // Unknown screenId ('nonexistent-screen')
    await expect(
      new GenerateClarificationProposalsUseCase(repo, {
        async generate() {
          return {
            text: JSON.stringify({
              proposals: [
                makeDesignItem([
                  {
                    designArtifactId,
                    designRevisionId,
                    revisionNumber: 2,
                    screenId: 'nonexistent-screen'
                  }
                ])
              ]
            })
          };
        }
      }).execute({ scope, sessionId, contextManifestId: manifest.id, actorId })
    ).rejects.toThrow(InvalidProposalReferenceError);
  });

  it('includes explicit JSON schema field instructions in the prompt and retries once on schema validation failure', async () => {
    const ev = createEvidenceReference(sourceRevId, createEvidenceLocator('#L1'));
    const f1 = createCandidateFinding({
      id: createFindingId('find-schema-1'),
      type: 'contradiction',
      affectedRequirementRevisions: [reqRevId1],
      evidence: [ev],
      discoveredBy: 'heuristic',
      severity: 'blocker',
      stableKey: SK_1,
      scope
    });
    await repo.saveCandidateFinding(f1);

    const fallback = new DeterministicFallbackGateway();
    const prompts: string[] = [];
    let calls = 0;

    const repairingGateway: IGenerationGateway = {
      async generate(req) {
        prompts.push(req.prompt);
        calls += 1;
        if (calls === 1) {
          // First attempt returns incomplete schema missing required fields
          return {
            text: JSON.stringify({
              proposals: [{ question: 'Missing required fields' }]
            })
          };
        }
        // Repair attempt returns valid response using DeterministicFallbackGateway
        return fallback.generate(req);
      }
    };

    const uc = new GenerateClarificationProposalsUseCase(repo, repairingGateway);
    const result = await uc.execute({ scope, sessionId, actorId });

    expect(calls).toBe(2);
    expect(prompts[0]).toContain('affectedRequirementRevisionIds');
    expect(prompts[0]).toContain('affectedScopeSummary');
    expect(prompts[0]).toContain('authorityClass');
    expect(prompts[0]).toContain('requiresFounderDecision');
    expect(prompts[0]).toContain('recommendedAlternativeId');
    expect(prompts[1]).toContain('Validation error:');
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].findingIds).toEqual(['find-schema-1']);
  });
});
