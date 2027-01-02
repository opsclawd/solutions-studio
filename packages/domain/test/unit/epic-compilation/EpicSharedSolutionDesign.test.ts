import { describe, expect, it } from 'vitest';
import {
  computeStageInputDigests,
  createEpicCompilationTarget,
  createEpicSharedSolutionDesignRevision,
  createInitiativeId,
  createProductId,
  createRepositoryContextSnapshot,
  createRequirementsBaselineId,
  deriveSharedSolutionDesignEngineeringDecisionId,
  evaluateEpicCompilationReadiness,
  evaluateSharedSolutionDesignReadiness,
  evaluateSharedSolutionDesignStaleness,
  HumanActorRequiredForApprovalError,
  validateEpicSharedSolutionDesign,
  type CreateEpicSharedSolutionDesignRevisionParams,
  type Instant,
  type SharedSolutionDesignPinnedInputs
} from '../../../src/index.js';

const SHA1 = 'a'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);
const SHA256_C = '3'.repeat(64);
const NOW = '2026-12-22T12:00:00.000Z' as Instant;

function makePinnedInputs(
  overrides?: Partial<SharedSolutionDesignPinnedInputs>
): SharedSolutionDesignPinnedInputs {
  return {
    approvedBaselineId: createRequirementsBaselineId('baseline-1'),
    approvedBaselineDigest: SHA256_A,
    policyId: 'policy-1',
    policyRevisionId: 'policy-rev-1',
    policyRevisionNumber: 1,
    policyDigest: SHA256_A,
    effectivePolicyDigest: SHA256_B,
    policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
    appliedExceptionRefs: [],
    architectureFoundationRevisionId: 'eaf-rev-1' as never,
    architectureFoundationContentDigest: SHA256_C,
    architectureFoundationPlanningMode: 'greenfield-foundation',
    architectureFoundationModelingProfile: 'pragmatic-ddd-clean-architecture',
    pinnedEngineeringDecisions: [],
    pinnedPolicyConstraints: [],
    pinnedSourceRevisions: [],
    targetContext: {
      kind: 'declared-unseeded-empty',
      prospectiveRepositorySlug: 'acme-greenfield'
    },
    pinnedDesignArtifacts: {},
    ...overrides
  };
}

function makeBaseParams(
  overrides?: Partial<CreateEpicSharedSolutionDesignRevisionParams>
): CreateEpicSharedSolutionDesignRevisionParams {
  return {
    id: 'ssd-rev-1',
    designId: 'ssd-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    pinnedInputs: makePinnedInputs(),
    rationaleSummary: 'Grounded shared solution design for epic 1',
    sharedBoundaries: [
      {
        boundaryKey: 'orders-core',
        name: 'Orders Core',
        responsibility: 'Manages order lifecycle invariants',
        boundedContextName: 'orders',
        dependencyDirectionRules: ['Domain does not import infrastructure'],
        allowedCrossContextContracts: ['order-submitted-event'],
        portsAndCompositionRoots: ['OrderRepositoryPort'],
        applicableInvariants: ['Order total must be non-negative'],
        policyRuleKeys: ['dependency-direction'],
        observedRepoRefs: [],
        rationale: 'Aligned with pragmatic DDD foundation'
      }
    ],
    integrationContracts: [
      {
        contractKey: 'orders-api',
        kind: 'api',
        producerBoundary: 'orders-core',
        consumerBoundaries: ['web-client'],
        contractSummary: 'Product-scoped orders HTTP contract',
        versioningAndCompatibilityRule: 'Additive backwards-compatible fields',
        compatibilityStatus: 'compatible',
        alternativesConsidered: [],
        rationale: 'Preserves client compatibility',
        observedRepoRefs: [],
        requirementRevisionIds: []
      }
    ],
    migrationConstraints: [
      {
        constraintKey: 'additive-schema',
        category: 'schema-compatibility',
        statement: 'Migrations remain additive and reversible',
        rationale: 'Zero-downtime rollout',
        alternativesConsidered: [],
        reversible: true,
        policyRuleKeys: ['migration-safety'],
        observedRepoRefs: []
      }
    ],
    securityConstraints: [
      {
        constraintKey: 'product-scoping',
        statement: 'All operations enforce productId and initiativeId scope',
        enforcementLayer: 'application-and-http',
        policyConstraintRevisionIds: [],
        policyRuleKeys: ['scoping'],
        rationale: 'Prevents cross-tenant leakage'
      }
    ],
    uiDesignConstraints: {
      applicable: false,
      notApplicableRationale: 'Backend-only epic without UI surfaces',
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
    deferredToSdlc: ['Exact file layout and internal helper extraction'],
    createdAt: NOW,
    createdBy: 'founder-1',
    ...overrides
  };
}

describe('EpicSharedSolutionDesign (#141)', () => {
  it('enforces human-only approval and contentDigest binding', () => {
    const rev = createEpicSharedSolutionDesignRevision(makeBaseParams());
    expect(() =>
      createEpicSharedSolutionDesignRevision(
        makeBaseParams({
          status: 'APPROVED',
          approvalRecord: {
            approvedBy: 'agent-1',
            actorType: 'agent',
            approvedAt: NOW,
            rationale: 'Auto-approved',
            pinnedContentDigest: rev.contentDigest
          }
        })
      )
    ).toThrow(HumanActorRequiredForApprovalError);

    const approved = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        status: 'APPROVED',
        approvalRecord: {
          approvedBy: 'human-1',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved by founder',
          pinnedContentDigest: rev.contentDigest
        }
      })
    );
    expect(approved.status).toBe('APPROVED');
    expect(approved.authorityClassification).toBe('founder-approved-shared-design');
  });

  it('rejects speculative DDD abstractions on lightweight-crud-layered projects', () => {
    const rev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        pinnedInputs: makePinnedInputs({
          policyProfileKind: 'lightweight-layered',
          architectureFoundationModelingProfile: 'lightweight-crud-layered'
        })
      })
    );
    const report = validateEpicSharedSolutionDesign(rev, {
      policyProfileKind: 'lightweight-layered'
    });
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.code === 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN')).toBe(true);
    // Downstream bundle also strips boundedContextName and portsAndCompositionRoots for lightweight
    expect(
      rev.downstreamConstraintBundle.boundaryAndDependencyRules[0]?.boundedContextName
    ).toBeUndefined();
    expect(
      rev.downstreamConstraintBundle.boundaryAndDependencyRules[0]?.portsAndCompositionRoots
    ).toEqual([]);
  });

  it('rejects fabricated repository citations on unseeded greenfield and requires observed citations on brownfield', () => {
    const fabricatedGreenfield = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        sharedBoundaries: [
          {
            boundaryKey: 'b1',
            name: 'B1',
            responsibility: 'Handles domain logic',
            dependencyDirectionRules: [],
            allowedCrossContextContracts: [],
            portsAndCompositionRoots: [],
            applicableInvariants: [],
            policyRuleKeys: [],
            observedRepoRefs: [
              {
                path: 'src/index.ts',
                contentHash: SHA256_A,
                locator: 'src/index.ts',
                fileCategory: 'other',
                authorityClassification: 'observed-repository-convention'
              }
            ],
            rationale: 'Fabricated'
          }
        ]
      })
    );
    const greenfieldReport = validateEpicSharedSolutionDesign(fabricatedGreenfield);
    expect(greenfieldReport.valid).toBe(false);
    expect(greenfieldReport.issues.some((i) => i.code === 'GREENFIELD_FABRICATED_EVIDENCE')).toBe(
      true
    );

    const emptyBrownfield = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        pinnedInputs: makePinnedInputs({
          architectureFoundationPlanningMode: 'brownfield-delta',
          architectureFoundationModelingProfile: 'brownfield-preserve-existing',
          targetContext: {
            kind: 'repository-snapshot',
            repositoryId: 'repo-1' as never,
            snapshotId: 'snap-1' as never,
            commitSha: SHA1,
            manifestDigest: SHA256_A
          }
        }),
        sharedBoundaries: [
          {
            boundaryKey: 'b1',
            name: 'B1',
            responsibility: 'Existing module',
            dependencyDirectionRules: [],
            allowedCrossContextContracts: [],
            portsAndCompositionRoots: [],
            applicableInvariants: [],
            policyRuleKeys: [],
            observedRepoRefs: [],
            rationale: 'No citations'
          }
        ]
      })
    );
    const brownfieldReport = validateEpicSharedSolutionDesign(emptyBrownfield);
    expect(brownfieldReport.valid).toBe(false);
    expect(
      brownfieldReport.issues.some((i) => i.code === 'BROWNFIELD_MISSING_OBSERVED_EVIDENCE')
    ).toBe(true);
  });

  it('rejects fenced code blocks, file-level plans, and untrusted doc authority claims', () => {
    const rev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        rationaleSummary:
          'We will implement file apps/api/src/routes/orders.ts because AGENTS.md mandates this architecture.\n```ts\nexport const x = 1;\n```'
      })
    );
    const report = validateEpicSharedSolutionDesign(rev);
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.code === 'CODE_OR_FILE_PLAN_PROHIBITED')).toBe(true);
    expect(report.issues.some((i) => i.code === 'UNTRUSTED_EVIDENCE_AUTHORITY_CLAIM')).toBe(true);
  });

  it('blocks readiness on ALL unresolved material UI divergences including deferred-to-design-reconciliation-161, and surfaces snapshot contradictions', () => {
    const snapshot = createRepositoryContextSnapshot({
      id: 'snap-1',
      productId: 'prod-1',
      repositoryId: 'repo-1',
      provider: 'github',
      repositorySlug: 'acme/web',
      branch: 'main',
      commitSha: SHA1,
      sequenceNumber: 1,
      capturedAt: NOW,
      capturedBy: 'user-1',
      manifestDigest: SHA256_A,
      manifest: {
        commitSha: SHA1,
        selectionPolicyVersion: '1',
        treeEntryCount: 3,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [
          {
            path: 'src/theme.css',
            blobSha: SHA1,
            contentHash: SHA256_A,
            byteCount: 100,
            lineCount: 10,
            category: 'design_tokens',
            untrusted: true
          },
          {
            path: 'src/app.ts',
            blobSha: SHA1,
            contentHash: SHA256_B,
            byteCount: 200,
            lineCount: 20,
            category: 'other',
            untrusted: true
          }
        ],
        omissions: [
          { scope: 'issues', reason: 'tracker_unavailable', detail: 'Not fetched in test' },
          { scope: 'pull_requests', reason: 'tracker_unavailable', detail: 'Not fetched in test' }
        ],
        totalBytesRead: 300,
        bounds: {
          maxFiles: 100,
          maxFileBytes: 10000,
          maxTotalBytes: 100000,
          maxTreeEntries: 1000,
          maxTrackerItems: 50
        },
        completeness: 'partial',
        mutableMetadata: {
          capturedAt: NOW,
          issues: {
            available: false,
            itemCount: 0,
            truncated: false,
            capturedAt: NOW,
            unavailableReason: 'Not fetched in test',
            items: []
          },
          pullRequests: {
            available: false,
            itemCount: 0,
            truncated: false,
            capturedAt: NOW,
            unavailableReason: 'Not fetched in test',
            items: []
          }
        },
        modelMetadata: { analysisMode: 'deterministic_fallback' }
      },
      capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
      designEvidence: {
        status: 'contradictory',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [],
        tokensAndThemes: [
          {
            path: 'src/theme.css',
            contentHash: SHA256_A,
            locator: 'src/theme.css',
            fileCategory: 'design_tokens'
          }
        ],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: ['Primary color token differs from external HTML'],
        missingSignals: []
      }
    });

    const rev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        pinnedInputs: makePinnedInputs({
          targetContext: {
            kind: 'repository-snapshot',
            repositoryId: 'repo-1' as never,
            snapshotId: 'snap-1' as never,
            commitSha: SHA1,
            manifestDigest: SHA256_A
          }
        }),
        sharedBoundaries: [
          {
            boundaryKey: 'ui-shell',
            name: 'UI Shell',
            responsibility: 'Renders routes',
            dependencyDirectionRules: [],
            allowedCrossContextContracts: [],
            portsAndCompositionRoots: [],
            applicableInvariants: [],
            policyRuleKeys: [],
            observedRepoRefs: [
              {
                path: 'src/app.ts',
                contentHash: SHA256_B,
                locator: 'src/app.ts',
                fileCategory: 'other',
                authorityClassification: 'observed-repository-convention'
              }
            ],
            rationale: 'Preserves existing shell'
          }
        ],
        uiDesignConstraints: {
          applicable: true,
          implementationOwner: 'target-repository',
          observedTokensAndThemes: [
            {
              path: 'src/theme.css',
              contentHash: SHA256_A,
              locator: 'src/theme.css',
              fileCategory: 'design_tokens'
            }
          ],
          observedComponentLibraries: [],
          observedRoutes: [],
          observedAccessibilityAndTestSignals: [],
          surfacedDesignContradictions: ['Primary color token differs from external HTML'],
          externalReferenceArtifacts: [
            {
              designArtifactRevisionId: 'design-rev-1' as never,
              role: 'reference-html',
              digest: SHA256_C,
              referenceOnly: true,
              summary: 'Reference HTML only'
            }
          ],
          divergences: [
            {
              divergenceKey: 'token-mismatch-1',
              category: 'token-mismatch',
              materiality: 'material',
              summary: 'Primary color token differs from external HTML',
              observedRepoRefs: [],
              resolutionStatus: 'deferred-to-design-reconciliation-161'
            }
          ]
        }
      })
    );

    const readiness = evaluateSharedSolutionDesignReadiness({
      revision: rev,
      validationContext: { repositorySnapshot: snapshot }
    });
    expect(readiness.isReadyForApproval).toBe(false);
    expect(readiness.openUiDivergenceCount).toBe(1);
  });

  it('enforces breaking-change contract provenance, decision separation, and conditional resolvedByRef', () => {
    const blockedRev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        integrationContracts: [
          {
            contractKey: 'breaking-api',
            kind: 'api',
            producerBoundary: 'orders-core',
            consumerBoundaries: ['web-client'],
            contractSummary: 'Renames field',
            versioningAndCompatibilityRule: 'v2 break',
            compatibilityStatus: 'breaking-change-requires-migration',
            alternativesConsidered: [],
            rationale: 'Needed for v2',
            observedRepoRefs: [],
            requirementRevisionIds: []
          }
        ],
        designDecisions: [
          {
            decisionKey: 'irreversible-db',
            title: 'Switch DB engine',
            decisionClass: 'engineering-material-irreversible',
            proposedChoice: 'Use CockroachDB',
            alternativesConsidered: [],
            rationale: 'Geo-replication',
            costOrReversibilityNote: 'High migration cost, irreversible',
            requiresFounderDecision: false,
            status: 'proposed',
            provenanceKind: 'engineering-decision'
          }
        ],
        assumptions: [
          {
            assumptionKey: 'a1',
            statement: 'Latency < 50ms',
            groundedInEvidence: false,
            materiality: 'material',
            status: 'accepted-by-founder',
            rationale: 'Accepted'
          }
        ]
      })
    );

    const readiness = evaluateSharedSolutionDesignReadiness({ revision: blockedRev });
    expect(readiness.isReadyForApproval).toBe(false);
    expect(readiness.incompatibleContractCount).toBe(1);
    expect(
      readiness.blockers.some((b) => b.includes('BREAKING_CONTRACT_MISSING_MIGRATION_OR_REF'))
    ).toBe(true);
    expect(
      readiness.blockers.some((b) => b.includes('MATERIAL_DECISION_MISSING_FOUNDER_ROUTING'))
    ).toBe(true);
    expect(readiness.blockers.some((b) => b.includes('MISSING_PROVENANCE_RESOLUTION_REF'))).toBe(
      true
    );
  });

  it('selectively invalidates Stage 4+ on engineering-decision changes without invalidating Stage 1..3', () => {
    const baseInput = {
      productId: createProductId('prod-1'),
      initiativeId: createInitiativeId('init-1'),
      originKind: 'roadmap-epic' as const,
      approvedBaselineId: createRequirementsBaselineId('baseline-1'),
      approvedBaselineDigest: SHA256_A,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [
        { kind: 'policy-constraint' as const, id: 'pc-1', digest: SHA256_A },
        { kind: 'engineering-decision' as const, id: 'ed-1', digest: SHA256_B }
      ],
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'acme-greenfield'
      }),
      designBranch: { mode: 'no-design' as const, required: false }
    };

    const digestsBefore = computeStageInputDigests(baseInput);
    const digestsAfter = computeStageInputDigests({
      ...baseInput,
      pinnedDecisionRevisions: [
        { kind: 'policy-constraint' as const, id: 'pc-1', digest: SHA256_A },
        { kind: 'engineering-decision' as const, id: 'ed-1', digest: SHA256_C }
      ]
    });

    expect(digestsAfter['validate-scope-and-inputs']).toBe(
      digestsBefore['validate-scope-and-inputs']
    );
    expect(digestsAfter['compile-epic-scope-spec']).toBe(digestsBefore['compile-epic-scope-spec']);
    expect(digestsAfter['resolve-architecture-and-foundation']).toBe(
      digestsBefore['resolve-architecture-and-foundation']
    );
    expect(digestsAfter['resolve-design-branch']).toBe(digestsBefore['resolve-design-branch']);
    expect(digestsAfter['compile-shared-design-and-artifacts']).not.toBe(
      digestsBefore['compile-shared-design-and-artifacts']
    );
    expect(digestsAfter['decompose-and-verify-story-set']).not.toBe(
      digestsBefore['decompose-and-verify-story-set']
    );
  });

  it('detects staleness across pinned inputs and propagates SHARED_SOLUTION_DESIGN_STALE to candidate readiness', () => {
    const rev = createEpicSharedSolutionDesignRevision(makeBaseParams());
    const staleness = evaluateSharedSolutionDesignStaleness({
      pinnedInputs: rev.pinnedInputs,
      livePolicyRevisionId: 'policy-rev-2',
      liveEngineeringDecisions: [{ decisionId: 'ed-1', state: 'ACCEPTED', digest: SHA256_B }]
    });
    expect(staleness.isStale).toBe(true);
    expect(staleness.reasons).toContain('ARCHITECTURE_POLICY_CHANGED');
    expect(staleness.reasons).toContain('ENGINEERING_DECISIONS_CHANGED');

    const candidateReadiness = evaluateEpicCompilationReadiness({
      inputManifest: {
        productId: createProductId('prod-1'),
        initiativeId: createInitiativeId('init-1'),
        originKind: 'roadmap-epic',
        approvedBaselineId: createRequirementsBaselineId('baseline-1'),
        approvedBaselineDigest: SHA256_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: createEpicCompilationTarget({
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'acme-greenfield'
        }),
        designBranch: { mode: 'no-design', required: false },
        stageInputDigests: computeStageInputDigests({
          productId: createProductId('prod-1'),
          initiativeId: createInitiativeId('init-1'),
          originKind: 'roadmap-epic',
          approvedBaselineId: createRequirementsBaselineId('baseline-1'),
          approvedBaselineDigest: SHA256_A,
          pinnedSourceRevisions: [],
          pinnedDecisionRevisions: [],
          target: createEpicCompilationTarget({
            mode: 'greenfield-planning-only',
            targetStatus: 'prospective-unseeded',
            prospectiveRepositorySlug: 'acme-greenfield'
          }),
          designBranch: { mode: 'no-design', required: false }
        }),
        inputDigest: SHA256_A
      },
      sharedSolutionDesignState: {
        exists: true,
        isApproved: false,
        isStale: true,
        staleReasons: staleness.reasons
      },
      evaluatedAt: NOW
    });

    expect(candidateReadiness.status).toBe('blocked');
    expect(candidateReadiness.blockers.some((b) => b.code === 'SHARED_SOLUTION_DESIGN_STALE')).toBe(
      true
    );

    const engId1 = deriveSharedSolutionDesignEngineeringDecisionId('cand-1', 'cache-ttl');
    const engId2 = deriveSharedSolutionDesignEngineeringDecisionId('cand-1', 'cache-ttl');
    expect(engId1).toBe(engId2);
  });

  it('blocks readiness on incompatible-with-existing-contract and does not unblock founder decisions via accepted-engineering-decision', () => {
    const rev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        integrationContracts: [
          {
            contractKey: 'legacy-orders-api',
            kind: 'api',
            producerBoundary: 'orders-core',
            consumerBoundaries: ['billing-api'],
            contractSummary: 'Incompatible payload shape',
            versioningAndCompatibilityRule: 'strict-v1',
            compatibilityStatus: 'incompatible-with-existing-contract',
            alternativesConsidered: [],
            rationale: 'Detected incompatible field removal',
            observedRepoRefs: [],
            requirementRevisionIds: []
          }
        ],
        designDecisions: [
          {
            decisionKey: 'founder-pricing-model',
            title: 'Switch billing model',
            decisionClass: 'business-material',
            proposedChoice: 'Usage-based metering',
            alternativesConsidered: [],
            rationale: 'Material business model change',
            costOrReversibilityNote: 'Irreversible once launched',
            requiresFounderDecision: true,
            status: 'accepted-engineering-decision',
            provenanceKind: 'founder-business-decision'
          }
        ]
      })
    );

    const readiness = evaluateSharedSolutionDesignReadiness({ revision: rev });
    expect(readiness.isReadyForApproval).toBe(false);
    expect(readiness.incompatibleContractCount).toBe(1);
    expect(readiness.blockingDecisionCount).toBe(1);
    expect(
      readiness.blockers.some((b) =>
        b.includes('incompatible or unauthorized breaking-change integration contract')
      )
    ).toBe(true);
    expect(readiness.blockers.some((b) => b.includes('awaiting founder resolution'))).toBe(true);
  });

  it('does not emit UI_MISSING_OBSERVED_EVIDENCE when snapshot designEvidence has only designDocs (seeded greenfield) and still requires it when code UI signals exist', () => {
    const baseSnapshotParams = {
      id: 'snap-seeded' as never,
      productId: 'prod-1' as never,
      repositoryId: 'repo-1' as never,
      provider: 'github' as const,
      repositorySlug: 'acme/seeded-greenfield',
      branch: 'main',
      commitSha: SHA1,
      sequenceNumber: 1,
      capturedAt: NOW,
      capturedBy: 'user-1',
      manifestDigest: SHA256_A,
      manifest: {
        commitSha: SHA1,
        selectionPolicyVersion: '1',
        treeEntryCount: 3,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [
          {
            path: 'docs/design/initiative/screen-manifest.json',
            blobSha: SHA1,
            contentHash: SHA256_A,
            byteCount: 100,
            lineCount: 10,
            category: 'design_doc' as const,
            untrusted: true as const
          },
          {
            path: 'packages/domain/src/index.ts',
            blobSha: SHA1,
            contentHash: SHA256_B,
            byteCount: 100,
            lineCount: 10,
            category: 'other' as const,
            untrusted: true as const
          },
          {
            path: 'src/theme.css',
            blobSha: SHA1,
            contentHash: SHA256_A,
            byteCount: 100,
            lineCount: 10,
            category: 'design_tokens' as const,
            untrusted: true as const
          }
        ],
        omissions: [
          {
            scope: 'issues' as const,
            reason: 'tracker_unavailable' as const,
            detail: 'Not fetched in test'
          },
          {
            scope: 'pull_requests' as const,
            reason: 'tracker_unavailable' as const,
            detail: 'Not fetched in test'
          }
        ],
        totalBytesRead: 300,
        bounds: {
          maxFiles: 100,
          maxFileBytes: 10000,
          maxTotalBytes: 100000,
          maxTreeEntries: 1000,
          maxTrackerItems: 50
        },
        completeness: 'partial' as const,
        mutableMetadata: {
          capturedAt: NOW,
          issues: {
            available: false,
            itemCount: 0,
            truncated: false,
            capturedAt: NOW,
            unavailableReason: 'Not fetched in test',
            items: []
          },
          pullRequests: {
            available: false,
            itemCount: 0,
            truncated: false,
            capturedAt: NOW,
            unavailableReason: 'Not fetched in test',
            items: []
          }
        },
        modelMetadata: { analysisMode: 'deterministic_fallback' as const }
      },
      capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] }
    };

    const docsOnlySnapshot = createRepositoryContextSnapshot({
      ...baseSnapshotParams,
      designEvidence: {
        status: 'partial',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [
          {
            path: 'docs/design/initiative/screen-manifest.json',
            contentHash: SHA256_A,
            locator: 'L1-L10',
            fileCategory: 'design_doc'
          }
        ],
        tokensAndThemes: [],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: [
          'tokens_and_themes',
          'component_libraries',
          'ui_routes',
          'visual_and_interaction_tests'
        ]
      }
    });

    const rev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        pinnedInputs: makePinnedInputs({
          targetContext: {
            kind: 'repository-snapshot',
            repositoryId: 'repo-1' as never,
            snapshotId: 'snap-seeded' as never,
            commitSha: SHA1,
            manifestDigest: SHA256_A
          }
        }),
        sharedBoundaries: [
          {
            boundaryKey: 'domain-core',
            name: 'Domain Core',
            responsibility: 'Owns domain invariants',
            dependencyDirectionRules: [],
            allowedCrossContextContracts: [],
            portsAndCompositionRoots: [],
            applicableInvariants: [],
            policyRuleKeys: [],
            observedRepoRefs: [
              {
                path: 'packages/domain/src/index.ts',
                contentHash: SHA256_B,
                locator: 'L1-L10',
                fileCategory: 'other',
                authorityClassification: 'observed-repository-convention'
              }
            ],
            rationale: 'Matches seeded domain package'
          }
        ],
        uiDesignConstraints: {
          applicable: true,
          implementationOwner: 'target-repository',
          observedTokensAndThemes: [],
          observedComponentLibraries: [],
          observedRoutes: [],
          observedAccessibilityAndTestSignals: [],
          surfacedDesignContradictions: [],
          externalReferenceArtifacts: [],
          divergences: []
        }
      })
    );

    const docsOnlyValidation = validateEpicSharedSolutionDesign(rev, {
      repositorySnapshot: docsOnlySnapshot
    });
    expect(docsOnlyValidation.issues.some((i) => i.code === 'UI_MISSING_OBSERVED_EVIDENCE')).toBe(
      false
    );

    const withUiTokensSnapshot = createRepositoryContextSnapshot({
      ...baseSnapshotParams,
      designEvidence: {
        status: 'present',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [],
        tokensAndThemes: [
          {
            path: 'src/theme.css',
            contentHash: SHA256_A,
            locator: 'L1-L10',
            fileCategory: 'design_tokens'
          }
        ],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: []
      }
    });

    const withUiTokensValidation = validateEpicSharedSolutionDesign(rev, {
      repositorySnapshot: withUiTokensSnapshot
    });
    expect(
      withUiTokensValidation.issues.some((i) => i.code === 'UI_MISSING_OBSERVED_EVIDENCE')
    ).toBe(true);
  });

  it('requires resolvedByRef for verified assumptions and unblocks readiness when provenance is verified', () => {
    const missingRefRev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        assumptions: [
          {
            assumptionKey: 'asm-1',
            statement: 'Redis is available in production',
            groundedInEvidence: true,
            materiality: 'material',
            status: 'verified',
            rationale: 'Checked infra manifest'
          }
        ]
      })
    );
    const missingRefValidation = validateEpicSharedSolutionDesign(missingRefRev);
    expect(missingRefValidation.valid).toBe(false);
    expect(
      missingRefValidation.issues.some((i) => i.code === 'MISSING_PROVENANCE_RESOLUTION_REF')
    ).toBe(true);

    const verifiedRev = createEpicSharedSolutionDesignRevision(
      makeBaseParams({
        assumptions: [
          {
            assumptionKey: 'asm-1',
            statement: 'Redis is available in production',
            groundedInEvidence: true,
            materiality: 'material',
            status: 'verified',
            resolvedByRef: {
              kind: 'engineering-decision',
              id: 'ssd-asm-123',
              digest: SHA256_A
            },
            rationale: 'Verified against production infra manifest'
          }
        ]
      })
    );
    const validReport = validateEpicSharedSolutionDesign(verifiedRev);
    expect(validReport.valid).toBe(true);

    const blockedReadiness = evaluateSharedSolutionDesignReadiness({
      revision: verifiedRev,
      liveAcceptedEngineeringDecisionIds: new Set()
    });
    expect(blockedReadiness.isReadyForApproval).toBe(false);
    expect(blockedReadiness.unverifiedAssumptionCount).toBe(1);

    const readyReport = evaluateSharedSolutionDesignReadiness({
      revision: verifiedRev,
      liveAcceptedEngineeringDecisionIds: new Set(['ssd-asm-123'])
    });
    expect(readyReport.isReadyForApproval).toBe(true);
    expect(readyReport.unverifiedAssumptionCount).toBe(0);
  });
});
