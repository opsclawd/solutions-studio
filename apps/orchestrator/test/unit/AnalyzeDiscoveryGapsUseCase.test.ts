import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createActorId,
  createConfirmedDesignObservation,
  createDesignArtifactId,
  createDesignArtifactRevisionId,
  createEvidenceLocator,
  createEvidenceReference,
  createInitiativeId,
  createInitiativeScope,
  createPolicyConstraintId,
  createPolicyConstraintRevision,
  createPolicyConstraintRevisionId,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  createSourceRevisionId,
  now,
  type ContextManifest,
  type RepositoryContextSnapshot
} from '@solutions-studio/domain';
import { FilesystemRequirementsRepository } from '../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import { AnalyzeDiscoveryGapsUseCase } from '../../src/application/use-cases/AnalyzeDiscoveryGapsUseCase.js';
import { CreateRequirementsBaselineUseCase } from '../../src/application/use-cases/CreateRequirementsBaselineUseCase.js';
import { ReconcileRequirementsUseCase } from '../../src/application/use-cases/ReconcileRequirementsUseCase.js';
import {
  BlockedByOpenFindingsError,
  FindingDispositionConflictError,
  InvalidTransitionError
} from '../../src/application/use-cases/ReconciliationErrors.js';
import { FabricatedVisualObservationError } from '../../src/application/use-cases/CompileRequirementsErrors.js';
import type { IGenerationGateway } from '../../src/application/ports/generation/IGenerationGateway.js';

describe('AnalyzeDiscoveryGapsUseCase', () => {
  let tempDir: string;
  let repo: FilesystemRequirementsRepository;
  const productId = createProductId('PROD-GAP-1');
  const initiativeId = createInitiativeId('INIT-GAP-1');
  const scope = createInitiativeScope(productId, initiativeId);

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gap-analysis-test-'));
    repo = new FilesystemRequirementsRepository({ baseDir: tempDir });
    await repo.saveProduct({
      id: productId,
      slug: 'gap-test-product',
      name: 'Gap Test Product',
      lifecycleState: 'ACTIVE',
      createdAt: now(),
      updatedAt: now(),
      createdBy: createActorId('founder-1')
    });
    await repo.saveInitiative({
      id: initiativeId,
      productId,
      slug: 'gap-test-initiative',
      name: 'Gap Test Initiative',
      lifecycleState: 'ACTIVE',
      createdAt: now(),
      updatedAt: now(),
      createdBy: createActorId('founder-1')
    });
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('AC1: detects ambiguous destructive control, missing error behavior, and visual-vs-policy conflict from confirmed design observations', async () => {
    await repo.savePolicyConstraintRevision(
      createPolicyConstraintRevision({
        id: createPolicyConstraintRevisionId('POL-DEL-R1'),
        policyConstraintId: createPolicyConstraintId('POL-DEL'),
        revision: 1,
        statement: 'All workspace deletion requests require admin approval and confirmation.',
        authorityReference: 'SEC-POLICY-2026',
        state: 'ACCEPTED',
        createdAt: now(),
        createdBy: 'founder-1',
        scope
      })
    );

    const obs = createConfirmedDesignObservation({
      observationId: 'OBS-DEL-1',
      designArtifactId: 'DESIGN-1',
      designRevisionId: 'DESIGN-1-R1',
      screenId: 'workspace-settings',
      observedElement: 'Delete Workspace Red Button',
      behavioralNote: 'Deletes workspace on single-click without confirmation or error handling',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });

    const useCase = new AnalyzeDiscoveryGapsUseCase(repo);
    const result = await useCase.execute({
      scope,
      confirmedDesignObservations: [obs],
      runIndependentPass: false
    });

    expect(result.blockerCount).toBeGreaterThanOrEqual(2);
    const types = result.findings.map((f) => f.type);
    expect(types).toContain('design-interaction-ambiguity');
    expect(types).toContain('design-conflict');

    const policyConflict = result.findings.find((f) => f.type === 'design-conflict');
    expect(policyConflict?.severity).toBe('blocker');
    expect(policyConflict?.analysisSource).toBe('deterministic');
    expect(policyConflict?.evidence.some((e) => e.locator === 'policy:POL-DEL@r1')).toBe(true);
    expect(policyConflict?.rationale).toContain('cannot silently override canonical policy');
  });

  it('AC1 guardrail: fails closed with FabricatedVisualObservationError when independent pass cites unconfirmed observation or binary asset', async () => {
    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'The dashboard shows project status.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'PENDING',
      resolutionState: 'UNRESOLVED',
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('SRC-1-R1'),
          createEvidenceLocator('1-overview#1.1')
        )
      ],
      scope
    });
    await repo.saveRequirementRevision(reqRev);

    const obs = createConfirmedDesignObservation({
      observationId: 'OBS-REAL',
      designArtifactId: 'DESIGN-1',
      designRevisionId: 'DESIGN-1-R1',
      screenId: 'main',
      observedElement: 'Status Badge',
      behavioralNote: 'Displays active status',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });

    const fabricatingGateway: IGenerationGateway = {
      async generate() {
        return {
          text: JSON.stringify({
            findings: [
              {
                findingKey: 'F-FAB',
                type: 'design-interaction-ambiguity',
                severity: 'blocker',
                affectedRequirementIds: ['REQ-1'],
                evidence: [
                  {
                    sourceRevisionId: 'DESIGN-1-R1',
                    locator: 'design:DESIGN-1@r1#screen:main#observation:OBS-HALLUCINATED'
                  }
                ],
                rationale: 'Hallucinated observation'
              }
            ]
          })
        };
      }
    };

    const useCase = new AnalyzeDiscoveryGapsUseCase(repo, fabricatingGateway);
    await expect(
      useCase.execute({
        scope,
        confirmedDesignObservations: [obs],
        runIndependentPass: true
      })
    ).rejects.toThrow(FabricatedVisualObservationError);
  });

  it('AC2 & AC3: surfaces capability-overlap and NFR/auth gaps, and enforces blocker vs advisory baseline gating', async () => {
    await repo.captureSourceRevision({
      sourceId: createSourceId('SRC-SPEC'),
      sourceType: 'knowledge-document',
      markdownText: '# 1. Spec\n\nSection 1.1: Webhook retry queue.\n',
      capturedAt: now(),
      scope
    });

    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-CAP-1-R1'),
      requirementId: createRequirementId('REQ-CAP-1'),
      revision: 1,
      statement: 'Implement webhook delivery retry queue worker.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      reviewState: 'PENDING',
      resolutionState: 'UNRESOLVED',
      evidence: [
        createEvidenceReference(
          createSourceRevisionId('SRC-SPEC-R1'),
          createEvidenceLocator('1-spec#1.1')
        )
      ],
      scope
    });
    await repo.saveRequirementRevision(reqRev);

    const snapshot: RepositoryContextSnapshot = {
      id: createRepositorySnapshotId('SNAP-1'),
      productId,
      repositoryId: createRegisteredRepositoryId('REPO-1'),
      provider: 'github',
      repositorySlug: 'test/repo-1',
      branch: 'main',
      commitSha: '0'.repeat(40),
      sequenceNumber: 1,
      capturedAt: now(),
      capturedBy: createActorId('founder-1'),
      manifestDigest: '0'.repeat(64),
      manifest: {
        commitSha: '0'.repeat(40),
        selectionPolicyVersion: 'v1',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [],
        omissions: [],
        totalBytesRead: 0,
        bounds: {
          maxFiles: 100,
          maxFileBytes: 65536,
          maxTotalBytes: 1048576,
          maxTreeEntries: 1000,
          maxTrackerItems: 100
        },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: now(),
          issues: {
            available: false,
            itemCount: 0,
            truncated: false,
            capturedAt: now(),
            items: []
          },
          pullRequests: {
            available: false,
            itemCount: 0,
            truncated: false,
            capturedAt: now(),
            items: []
          }
        },
        modelMetadata: { analysisMode: 'deterministic_fallback' }
      },
      capabilityMap: {
        entries: [
          {
            id: 'CAP-WH',
            name: 'Webhook delivery retry queue',
            summary: 'Existing webhook delivery retry queue worker',
            classification: 'observed_implementation',
            authorityNotice: 'untrusted_repository_evidence',
            citations: [
              {
                kind: 'file',
                path: 'src/webhooks/retryQueue.ts',
                contentHash: '0'.repeat(64),
                locator: 'repo:SNAP-1:file:src/webhooks/retryQueue.ts',
                fileCategory: 'source'
              }
            ]
          }
        ],
        contradictions: [],
        evidenceGaps: []
      },
      designEvidence: {
        status: 'missing',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [],
        tokensAndThemes: [],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: ['none']
      }
    };

    const useCase = new AnalyzeDiscoveryGapsUseCase(repo);
    const result = await useCase.execute({
      scope,
      repositorySnapshot: snapshot,
      runIndependentPass: false
    });

    // capability-overlap without conflictsWith is advisory -> should NOT block baseline creation
    const overlap = result.findings.find((f) => f.type === 'capability-overlap');
    expect(overlap).toBeDefined();
    expect(overlap?.severity).toBe('advisory');
    expect(result.blockerCount).toBe(0);

    // Accept & clear requirement, then create baseline -> succeeds despite OPEN advisory finding
    const reconcile = new ReconcileRequirementsUseCase(repo);
    const resolvedRev = await reconcile.resolveRequirement({
      revisionId: reqRev.id,
      rationale: 'Cleared by founder',
      actorId: 'founder-1',
      scope
    });
    const acceptedRev = await reconcile.acceptRequirement({
      revisionId: resolvedRev.id,
      rationale: 'Accepted by founder',
      actorId: 'founder-1',
      scope
    });
    const createBaseline = new CreateRequirementsBaselineUseCase(repo);
    const baseline = await createBaseline.execute({
      id: createRequirementsBaselineId('BASE-1'),
      requirementRevisionIds: [acceptedRev.id],
      createdBy: createReviewerId('founder-1'),
      scope
    });
    expect(baseline.id).toBe('BASE-1');

    // Now add a scope-wide blocker (affectedRequirementRevisions: []) -> must fail closed!
    const obs = createConfirmedDesignObservation({
      observationId: 'OBS-BLK',
      designArtifactId: 'DESIGN-1',
      designRevisionId: 'DESIGN-1-R1',
      screenId: 'main',
      observedElement: 'Delete All Button',
      behavioralNote: 'Deletes all records immediately without confirmation',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });
    const blockedResult = await useCase.execute({
      scope,
      repositorySnapshot: snapshot,
      confirmedDesignObservations: [obs],
      runIndependentPass: false
    });
    expect(blockedResult.blockerCount).toBeGreaterThanOrEqual(1);

    await expect(
      createBaseline.execute({
        id: createRequirementsBaselineId('BASE-2'),
        requirementRevisionIds: [acceptedRev.id],
        createdBy: createReviewerId('founder-1'),
        scope
      })
    ).rejects.toThrow(BlockedByOpenFindingsError);
  });

  it('AC4 & guardrails: respects resolved findings across repeated runs unless inputs change, and rejects manual SUPERSEDED disposition', async () => {
    const obs = createConfirmedDesignObservation({
      observationId: 'OBS-DEL-2',
      designArtifactId: 'DESIGN-1',
      designRevisionId: 'DESIGN-1-R1',
      screenId: 'main',
      observedElement: 'Purge Button',
      behavioralNote: 'Purges data immediately',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });

    const useCase = new AnalyzeDiscoveryGapsUseCase(repo);
    const first = await useCase.execute({
      scope,
      confirmedDesignObservations: [obs],
      runIndependentPass: false
    });
    expect(first.createdCount).toBeGreaterThanOrEqual(1);

    // Repeat with same inputs -> reused, no duplicates
    const second = await useCase.execute({
      scope,
      confirmedDesignObservations: [obs],
      runIndependentPass: false
    });
    expect(second.createdCount).toBe(0);
    expect(second.reusedCount).toBe(first.findings.length);

    // Resolve all findings
    const reconcile = new ReconcileRequirementsUseCase(repo);
    for (const f of second.findings) {
      await expect(
        reconcile.dispositionFinding({
          findingId: f.id,
          disposition: 'SUPERSEDED',
          rationale: 'Should fail',
          scope
        })
      ).rejects.toThrow(InvalidTransitionError);

      await reconcile.dispositionFinding({
        findingId: f.id,
        disposition: 'RESOLVED',
        rationale: 'Founder added confirmation modal',
        actorId: 'founder-1',
        scope
      });
    }

    // Re-analyze with same inputs -> resolved decisions respected
    const third = await useCase.execute({
      scope,
      confirmedDesignObservations: [obs],
      runIndependentPass: false
    });
    expect(third.respectedResolvedCount).toBe(first.findings.length);
    expect(third.createdCount).toBe(0);
  });

  it('uses companionSourceRevisionId and revisionNumber > 1 in independent-model prompt and accepts matching observation locators (F-d2a11039 & F-943c4dd5)', async () => {
    const obs = createConfirmedDesignObservation({
      observationId: 'OBS-PIN-2',
      designArtifactId: 'DESIGN-PIN',
      designRevisionId: 'DESIGN-PIN-R2',
      screenId: 'billing',
      observedElement: 'Export CSV button',
      behavioralNote: 'Exports billing ledger with pagination',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });

    const contextManifest = {
      contextHash: 'a'.repeat(64),
      scope,
      sources: [],
      designContext: {
        pinnedArtifacts: [
          {
            designArtifactId: createDesignArtifactId('DESIGN-PIN'),
            revisionId: createDesignArtifactRevisionId('DESIGN-PIN-R2'),
            revisionNumber: 2,
            companionSourceRevisionId: createSourceRevisionId('SRC-COMPANION-R2')
          }
        ]
      }
    } as unknown as ContextManifest;

    let capturedPrompt = '';
    const gateway: IGenerationGateway = {
      async generate(req) {
        capturedPrompt = req.prompt;
        return {
          text: JSON.stringify({
            findings: [
              {
                findingKey: 'MODEL-PIN-1',
                type: 'data-boundary-ambiguity',
                severity: 'advisory',
                evidence: [
                  {
                    sourceRevisionId: 'SRC-COMPANION-R2',
                    locator: 'design:DESIGN-PIN@r2:screen:billing#observation:OBS-PIN-2'
                  }
                ],
                rationale: 'Export row limit is unspecified.',
                impact: 'X'.repeat(2500)
              }
            ]
          })
        };
      }
    };

    const useCase = new AnalyzeDiscoveryGapsUseCase(repo, gateway);
    const result = await useCase.execute({
      scope,
      contextManifest,
      confirmedDesignObservations: [obs],
      runIndependentPass: true
    });

    expect(capturedPrompt).toContain(
      'sourceRevisionId="SRC-COMPANION-R2" locator="design:DESIGN-PIN@r2:screen:billing#observation:OBS-PIN-2"'
    );
    const modelFinding = result.findings.find((f) => f.analysisSource === 'independent-model');
    expect(modelFinding).toBeDefined();
    expect(modelFinding?.impact?.length).toBe(2000);
  });

  it('skips creating duplicate successor when supersession hits FindingDispositionConflictError (F-cfdf935a)', async () => {
    const obs1 = createConfirmedDesignObservation({
      observationId: 'OBS-CONC-1',
      designArtifactId: 'DESIGN-CONC',
      designRevisionId: 'DESIGN-CONC-R1',
      screenId: 'main',
      observedElement: 'Delete Account Button',
      behavioralNote: 'Deletes account immediately',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });

    const useCase = new AnalyzeDiscoveryGapsUseCase(repo);
    const first = await useCase.execute({
      scope,
      confirmedDesignObservations: [obs1],
      runIndependentPass: false
    });
    expect(first.findings.length).toBeGreaterThanOrEqual(1);
    const targetFinding = first.findings[0];

    // Simulate concurrent founder disposition happening between load and transition
    const origTransition = repo.transitionCandidateFinding.bind(repo);
    let injectedConflict = false;
    repo.transitionCandidateFinding = async (finding, record, expected) => {
      if (!injectedConflict && finding.id === targetFinding.id) {
        injectedConflict = true;
        throw new FindingDispositionConflictError(
          finding.id,
          expected ?? 'OPEN',
          'RESOLVED',
          'Simulated concurrent founder disposition'
        );
      }
      return origTransition(finding, record, expected);
    };

    const obs2 = createConfirmedDesignObservation({
      observationId: 'OBS-CONC-1',
      designArtifactId: 'DESIGN-CONC',
      designRevisionId: 'DESIGN-CONC-R1',
      screenId: 'main',
      observedElement: 'Delete Account Button',
      behavioralNote: 'Deletes account immediately on single click',
      confirmedBy: 'founder-1',
      confirmedAt: now()
    });

    const second = await useCase.execute({
      scope,
      confirmedDesignObservations: [obs2],
      runIndependentPass: false
    });

    expect(injectedConflict).toBe(true);
    // No duplicate successor was created for the conflicted finding
    const sameKeyFindings = second.findings.filter((f) => f.stableKey === targetFinding.stableKey);
    expect(sameKeyFindings.length).toBe(1);
    expect(sameKeyFindings[0].id).toBe(targetFinding.id);
  });
});
