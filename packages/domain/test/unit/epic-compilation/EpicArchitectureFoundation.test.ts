import { describe, expect, it } from 'vitest';
import {
  computeCandidateDigest,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createGreenfieldSeedEvidence,
  createGreenfieldSeedEvidenceId,
  createGreenfieldSeedEvidenceRef,
  createInstant,
  createVerifiedGreenfieldSeedEvidenceRef,
  EpicArchitectureFoundationAuthorityViolationError,
  evaluateArchitectureFoundationStaleness,
  evaluateEpicCompilationReadiness,
  getTargetArchitectureMode,
  HumanActorRequiredForApprovalError,
  InvalidEpicCompilationTargetError,
  renderArchitectureFoundationMarkdownBundle,
  renderBootstrapChecklistMarkdown,
  validateEpicArchitectureFoundation,
  validateGreenfieldSeedEvidence
} from '../../../src/index.js';

const NOW = createInstant('2026-12-22T12:00:00Z');
const SHA1_A = 'a'.repeat(40);
const SHA1_B = 'b'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);
const SHA256_C = '3'.repeat(64);

function buildMinimalFoundation(overrides?: {
  readonly status?: 'READY_FOR_APPROVAL' | 'PENDING_DECISIONS' | 'APPROVED';
  readonly authorityClassification?: 'proposed-foundation' | 'founder-approved-foundation';
  readonly planningMode?: 'greenfield-foundation' | 'brownfield-delta';
  readonly modelingProfile?:
    | 'pragmatic-ddd-clean-architecture'
    | 'lightweight-crud-layered'
    | 'brownfield-preserve-existing';
  readonly aggregates?: readonly {
    readonly name: string;
    readonly contextKey: string;
    readonly rootEntity: string;
    readonly memberNames: readonly string[];
    readonly transactionBoundary: string;
  }[];
  readonly executableStories?: readonly {
    readonly storyKey: string;
    readonly title: string;
    readonly intent: string;
    readonly boundedContextKey: string;
    readonly layerScope: readonly ('domain' | 'application' | 'infrastructure' | 'presentation')[];
    readonly prerequisites: readonly string[];
    readonly requiredPolicyRuleKeys: readonly string[];
    readonly requiredInvariantIds: readonly string[];
    readonly acceptanceCriteriaSeeds: readonly string[];
    readonly postSeedOnly: true;
  }[];
  readonly brownfieldDelta?: Parameters<
    typeof createEpicArchitectureFoundationRevision
  >[0]['brownfieldDelta'];
  readonly targetContext?: Parameters<
    typeof createEpicArchitectureFoundationRevision
  >[0]['pinnedInputs']['targetContext'];
  readonly approvalRecord?: Parameters<
    typeof createEpicArchitectureFoundationRevision
  >[0]['approvalRecord'];
}) {
  const planningMode = overrides?.planningMode ?? 'greenfield-foundation';
  return createEpicArchitectureFoundationRevision({
    id: createEpicArchitectureFoundationRevisionId('eafrev-1'),
    foundationId: createEpicArchitectureFoundationId('eaf-1'),
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: createEpicCompilationCandidateId('ecc-1'),
    revisionNumber: 1,
    status: overrides?.status ?? 'READY_FOR_APPROVAL',
    authorityClassification: overrides?.authorityClassification ?? 'proposed-foundation',
    planningMode,
    modelingProfile: overrides?.modelingProfile ?? 'pragmatic-ddd-clean-architecture',
    pinnedInputs: {
      policyId: 'pol-1',
      policyRevisionId: 'polrev-1',
      policyRevisionNumber: 1,
      policyDigest: SHA256_A,
      effectivePolicyDigest: SHA256_B,
      policyProfileKind:
        overrides?.modelingProfile === 'lightweight-crud-layered'
          ? 'lightweight-layered'
          : 'clean-architecture-pragmatic-ddd-modular-monolith',
      appliedExceptionRefs: [],
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_C,
      pinnedSourceRevisions: [],
      pinnedDecisionRevisions: [],
      targetContext: overrides?.targetContext ?? {
        targetMode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        architectureOrigin: 'greenfield',
        repoEvidenceState: 'declared-unseeded-empty',
        prospectiveRepositorySlug: 'new-billing-service'
      }
    },
    rationaleSummary: 'Pragmatic modular monolith foundation.',
    modelingSizingRationale: 'Sized appropriately to domain complexity.',
    technologyChoices: [
      {
        choiceKey: 'lang-ts',
        category: 'language',
        selection: 'TypeScript',
        materiality: 'material',
        alignedWithPolicy: true,
        requiresFounderApproval: true,
        rationale: 'Matches product stack constraint.',
        policyRuleKeys: ['dependency-direction']
      }
    ],
    ubiquitousLanguage: [
      {
        term: 'BillingAccount',
        definition: 'Tracks customer subscription billing state.',
        contextKey: 'billing',
        requirementRevisionIds: ['reqrev-1' as never]
      }
    ],
    boundedContexts: [
      {
        contextKey: 'billing',
        name: 'Billing',
        responsibility: 'Owns invoicing and payment state.',
        ownership: 'Core team',
        requirementRevisionIds: ['reqrev-1' as never]
      }
    ],
    interactionContracts: [],
    domainModel: {
      modelingStyle:
        overrides?.modelingProfile === 'lightweight-crud-layered'
          ? 'lightweight-crud'
          : 'pragmatic-ddd',
      entities: [
        {
          name: 'Invoice',
          contextKey: 'billing',
          responsibility: 'Represents a customer invoice.',
          keyAttributes: ['id', 'status'],
          requirementRevisionIds: ['reqrev-1' as never]
        }
      ],
      valueObjects: [],
      aggregates: overrides?.aggregates ?? [],
      invariants: [
        {
          invariantId: 'inv-1',
          contextKey: 'billing',
          statement: 'Paid invoice cannot revert to draft.',
          enforcementPoint: 'Invoice entity',
          testableCondition: 'Transition throws DomainError.',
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
      contract: ['Repository adapter tests'],
      integration: ['API tests'],
      boundaryCheck: ['dependency-cruiser'],
      adversarialAndRegression: ['Invalid state tests']
    },
    adrDrafts: [
      {
        adrKey: 'ADR-001',
        title: 'Adopt modular monolith',
        status: 'proposed',
        context: 'Single deployable unit needed.',
        decision: 'Use modular monolith with clean boundaries.',
        consequences: ['Simple operations'],
        materiality: 'material',
        policyRuleKeys: ['dependency-direction'],
        requirementRevisionIds: ['reqrev-1' as never],
        requiresFounderApproval: true
      }
    ],
    ...(overrides?.brownfieldDelta ? { brownfieldDelta: overrides.brownfieldDelta } : {}),
    bootstrapSpecification: {
      applicable: planningMode === 'greenfield-foundation',
      onboardingGuideReference: 'docs/onboarding-a-repository.md',
      planningOnlyDisclaimer: 'PLANNING-ONLY — NOT EXECUTION-READY',
      checklistItems: [
        {
          stepId: 'op-step-1-workspace-lockfile',
          order: 1,
          title: 'Initialize workspace and lockfile',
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
      executableFoundationStories: overrides?.executableStories ?? [
        {
          storyKey: 'story-1',
          title: 'Implement core domain',
          intent: 'Build entities and invariants.',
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
    ...(overrides?.approvalRecord ? { approvalRecord: overrides.approvalRecord } : {}),
    createdBy: 'user-founder',
    createdAt: NOW
  });
}

describe('EpicArchitectureFoundation domain model and validation (#182)', () => {
  it('enforces approvalRecord lifecycle invariants and rejects non-human approval', () => {
    expect(() =>
      buildMinimalFoundation({
        status: 'APPROVED',
        authorityClassification: 'founder-approved-foundation'
      })
    ).toThrow(EpicArchitectureFoundationAuthorityViolationError);

    expect(() =>
      buildMinimalFoundation({
        status: 'APPROVED',
        authorityClassification: 'founder-approved-foundation',
        approvalRecord: {
          approvedBy: 'agent-1',
          actorType: 'agent',
          approvedAt: NOW,
          rationale: 'Automated'
        }
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const approved = buildMinimalFoundation({
      status: 'APPROVED',
      authorityClassification: 'founder-approved-foundation',
      approvalRecord: {
        approvedBy: 'user-founder',
        actorType: 'human',
        approvedAt: NOW,
        rationale: 'Looks pragmatic and well-scoped.'
      }
    });
    expect(approved.approvalRecord?.actorType).toBe('human');
    expect(approved.approvalRecord?.pinnedFoundationContentDigest).toBe(
      approved.foundationContentDigest
    );
  });

  it('rejects fabricated commitSha on unseeded greenfield foundations', () => {
    const rev = buildMinimalFoundation({
      targetContext: {
        targetMode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        architectureOrigin: 'greenfield',
        repoEvidenceState: 'declared-unseeded-empty',
        prospectiveRepositorySlug: 'new-billing-service',
        commitSha: SHA1_A
      }
    });
    const report = validateEpicArchitectureFoundation(rev);
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.code === 'GREENFIELD_FABRICATED_EVIDENCE')).toBe(true);
  });

  it('enforces lightweight CRUD discipline and rejects speculative tactical DDD aggregates', () => {
    const validSimple = buildMinimalFoundation({
      modelingProfile: 'lightweight-crud-layered',
      aggregates: []
    });
    expect(
      validateEpicArchitectureFoundation(validSimple, {
        profileKind: 'lightweight-layered',
        domainModelingIntensity: 'lightweight-invariants'
      }).valid
    ).toBe(true);

    const bloatedSimple = buildMinimalFoundation({
      modelingProfile: 'lightweight-crud-layered',
      aggregates: [
        {
          name: 'SpeculativeAggregate',
          contextKey: 'billing',
          rootEntity: 'Invoice',
          memberNames: ['Invoice'],
          transactionBoundary: 'Single'
        }
      ]
    });
    const report = validateEpicArchitectureFoundation(bloatedSimple, {
      profileKind: 'lightweight-layered',
      domainModelingIntensity: 'lightweight-invariants'
    });
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.code === 'SPECULATIVE_DDD_ON_SIMPLE_DOMAIN')).toBe(true);
  });

  it('rejects operator checklist tasks in executableFoundationStories or prerequisites', () => {
    const rev = buildMinimalFoundation({
      executableStories: [
        {
          storyKey: 'story-1',
          title: 'Implement core domain',
          intent: 'Build entities.',
          boundedContextKey: 'billing',
          layerScope: ['domain'],
          prerequisites: ['op-step-1-workspace-lockfile'],
          requiredPolicyRuleKeys: ['dependency-direction'],
          requiredInvariantIds: ['inv-1'],
          acceptanceCriteriaSeeds: ['Unit tests pass.'],
          postSeedOnly: true
        }
      ]
    });
    const report = validateEpicArchitectureFoundation(rev);
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.code === 'OPERATOR_TASK_IN_EXECUTABLE_GRAPH')).toBe(true);
  });

  it('validates brownfield delta evidence and allows empty partial snapshot only with unknownEvidenceFlags and PENDING_DECISIONS', () => {
    const partialEmptyPending = buildMinimalFoundation({
      planningMode: 'brownfield-delta',
      modelingProfile: 'brownfield-preserve-existing',
      status: 'PENDING_DECISIONS',
      targetContext: {
        targetMode: 'registered-execution',
        targetStatus: 'pinned-verified',
        architectureOrigin: 'brownfield',
        repoEvidenceState: 'verified-snapshot',
        repositoryId: 'repo-1' as never,
        repositorySlug: 'existing-repo',
        repositorySnapshotId: 'snap-1' as never,
        commitSha: SHA1_A,
        repositorySnapshotManifestDigest: SHA256_A
      },
      brownfieldDelta: {
        observedSnapshotRef: {
          repositoryId: 'repo-1' as never,
          repositorySlug: 'existing-repo',
          snapshotId: 'snap-1' as never,
          commitSha: SHA1_A,
          manifestDigest: SHA256_A,
          completeness: 'partial'
        },
        observedArchitectureSummary: 'Partial snapshot yielded 0 files.',
        observedConventions: [],
        observedRepoRefs: [],
        deltaChanges: ['Preserve existing modules.'],
        policyConflicts: [],
        unknownEvidenceFlags: [
          {
            flagKey: 'partial-empty',
            reason: 'Tree truncated',
            snapshotCompleteness: 'partial',
            missingDetails: ['src/']
          }
        ]
      }
    });
    expect(validateEpicArchitectureFoundation(partialEmptyPending).valid).toBe(true);
  });

  it('enforces RegisteredExecutionTarget greenfield-seeded origin and verifiedSeedEvidenceRef conservation', () => {
    const verifiedRef = createVerifiedGreenfieldSeedEvidenceRef({
      seedEvidenceId: 'gfseed-1',
      seedEvidenceDigest: SHA256_C,
      repositoryId: 'repo-1',
      repositorySnapshotId: 'snap-1',
      commitSha: SHA1_A,
      manifestDigest: SHA256_A,
      attestedBy: 'user-founder',
      attestedAt: NOW,
      verificationSummary: 'Verified non-vacuous seed'
    });

    const seededTarget = createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'pinned-verified',
      architectureOrigin: 'greenfield-seeded',
      repositoryId: 'repo-1' as never,
      repositorySlug: 'new-billing-service',
      commitSha: SHA1_A,
      repositorySnapshotId: 'snap-1' as never,
      repositorySnapshotManifestDigest: SHA256_A,
      verifiedSeedEvidenceRef: verifiedRef
    });
    expect(getTargetArchitectureMode(seededTarget)).toBe('greenfield');

    expect(() =>
      createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        architectureOrigin: 'greenfield-seeded',
        repositoryId: 'repo-1' as never,
        repositorySlug: 'new-billing-service',
        commitSha: SHA1_A,
        repositorySnapshotId: 'snap-1' as never,
        repositorySnapshotManifestDigest: SHA256_A
      })
    ).toThrow(InvalidEpicCompilationTargetError);

    const manifest1 = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: seededTarget,
      designBranch: { mode: 'no-design', required: false }
    });
    const seededTarget2 = createEpicCompilationTarget({
      mode: 'registered-execution',
      targetStatus: 'pinned-verified',
      architectureOrigin: 'greenfield-seeded',
      repositoryId: 'repo-1' as never,
      repositorySlug: 'new-billing-service',
      commitSha: SHA1_A,
      repositorySnapshotId: 'snap-1' as never,
      repositorySnapshotManifestDigest: SHA256_A,
      verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
        ...verifiedRef,
        seedEvidenceDigest: SHA256_B
      })
    });
    const manifest2 = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: seededTarget2,
      designBranch: { mode: 'no-design', required: false }
    });
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: manifest1,
      evaluatedAt: NOW
    });
    expect(computeCandidateDigest({ inputManifest: manifest1, stages: [], readiness })).not.toBe(
      computeCandidateDigest({ inputManifest: manifest2, stages: [], readiness })
    );
  });

  it('validates non-vacuous GreenfieldSeedEvidence and blocks vacuous 0-test runs', () => {
    const validEvidence = createGreenfieldSeedEvidence({
      id: createGreenfieldSeedEvidenceId('gfseed-1'),
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'ecc-1',
      observedFacts: {
        repositoryId: 'repo-1',
        repositorySlug: 'new-billing-service',
        repositorySnapshotId: 'snap-1',
        commitSha: SHA1_A,
        manifestDigest: SHA256_A,
        observedFiles: [
          'pnpm-lock.yaml',
          'src/index.ts',
          'test/index.test.ts',
          '.dependency-cruiser.cjs'
        ],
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
          summary: '1 passed',
          executedTestCount: 1
        },
        boundaryCheck: { command: 'pnpm boundaries', passed: true, executedAt: NOW, summary: 'ok' },
        boundaryViolationSmokeTest: {
          deliberateViolationCommand: 'pnpm boundaries',
          deliberateViolationFailedAsExpected: true,
          restoredSeedPassed: true,
          summary: 'Failed on violation then passed after restore'
        }
      },
      operatorAttestation: {
        attestedBy: 'user-founder',
        actorType: 'human',
        attestedAt: NOW,
        ciWorkflowConfigured: true,
        ciRequiredCheckName: 'ci / validate',
        branchProtectionConfigured: true,
        requiredSdlcLabelsPresent: true,
        cleanWorkingTreeVerified: true,
        repositoryRegisteredInSdlc: true
      },
      evidenceLimitations: 'CI and branch protection are operator-attested.',
      recordedAt: NOW
    });
    expect(
      validateGreenfieldSeedEvidence(validEvidence, {
        repositoryId: 'repo-1',
        repositorySnapshotId: 'snap-1',
        commitSha: SHA1_A,
        manifestDigest: SHA256_A
      }).valid
    ).toBe(true);

    const vacuousEvidence = createGreenfieldSeedEvidence({
      ...validEvidence,
      gateRunEvidence: {
        ...validEvidence.gateRunEvidence,
        test: { ...validEvidence.gateRunEvidence.test, executedTestCount: 0 }
      }
    });
    expect(validateGreenfieldSeedEvidence(vacuousEvidence).valid).toBe(false);
  });

  it('detects staleness on policy/baseline/commit changes and renders planning-only Markdown', () => {
    const rev = buildMinimalFoundation();
    const staleness = evaluateArchitectureFoundationStaleness({
      revision: rev,
      livePolicyRevisionId: 'polrev-2',
      liveApprovedBaselineId: 'base-2'
    });
    expect(staleness.isStale).toBe(true);
    expect(staleness.reasons.map((r) => r.code)).toContain('POLICY_REVISION_CHANGED');
    expect(staleness.reasons.map((r) => r.code)).toContain('BASELINE_CHANGED');

    const bundle = renderArchitectureFoundationMarkdownBundle(rev);
    expect(bundle.isPlanningOnly).toBe(true);
    expect(bundle.watermark).toContain('PLANNING-ONLY — NOT EXECUTION-READY');
    expect(bundle.files.map((f) => f.path)).toContain('architecture/bootstrap-checklist.md');
  });

  it('keeps unseeded greenfield readiness as planning-only and blocks drifted seeded targets', () => {
    const unseededManifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_C,
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'new-app'
      }),
      designBranch: { mode: 'no-design', required: false }
    });
    const planningOnlyReport = evaluateEpicCompilationReadiness({
      inputManifest: unseededManifest,
      architectureFoundationState: { exists: true, isApproved: true, isStale: false },
      evaluatedAt: NOW
    });
    expect(planningOnlyReport.status).toBe('planning-only');
    expect(planningOnlyReport.isExecutionReady).toBe(false);

    const seedRef = createGreenfieldSeedEvidenceRef({
      seedEvidenceId: 'gfseed-1',
      seedEvidenceDigest: SHA256_C,
      repositoryId: 'repo-1',
      repositorySnapshotId: 'snap-1',
      commitSha: SHA1_A,
      manifestDigest: SHA256_A,
      attestedBy: 'user-founder',
      attestedAt: NOW,
      verificationSummary: 'Seeded'
    });
    const seededManifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_C,
      target: createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        architectureOrigin: 'greenfield-seeded',
        repositoryId: 'repo-1' as never,
        repositorySlug: 'new-app',
        commitSha: SHA1_A,
        repositorySnapshotId: 'snap-1' as never,
        repositorySnapshotManifestDigest: SHA256_A,
        verifiedSeedEvidenceRef: seedRef
      }),
      designBranch: { mode: 'no-design', required: false }
    });
    const driftedReport = evaluateEpicCompilationReadiness({
      inputManifest: seededManifest,
      architectureFoundationState: { exists: true, isApproved: true, isStale: false },
      greenfieldSeedState: {
        required: true,
        isVerified: false,
        reason: `Commit drifted from ${SHA1_A} to ${SHA1_B}`
      },
      evaluatedAt: NOW
    });
    expect(driftedReport.status).toBe('blocked');
    expect(driftedReport.blockers.map((b) => b.code)).toContain(
      'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
    );
  });

  it('renders ai-sdlc validation schema template and colon-delimited ai:* labels in bootstrap checklist (#245)', () => {
    const baseRev = buildMinimalFoundation();
    const rev = {
      ...baseRev,
      bootstrapSpecification: {
        ...baseRev.bootstrapSpecification,
        applicable: true,
        onboardingGuideReference: 'docs/onboarding-a-repository.md',
        recommendedTooling: {
          primaryLanguage: 'TypeScript',
          packageManagerOrBuildTool: 'pnpm',
          boundaryChecker: 'dependency-cruiser',
          linter: 'eslint',
          typechecker: 'tsc',
          testRunner: 'vitest',
          recommendedCommands: {
            build: 'pnpm -r build',
            lint: 'pnpm lint',
            typecheck: 'pnpm typecheck',
            test: 'pnpm -r test',
            boundaryCheck: 'pnpm boundaries'
          },
          selectionRationale: 'TypeScript monorepo defaults'
        },
        checklistItems: [
          {
            stepId: 'op-step-1-workspace-lockfile',
            order: 1,
            title: 'Initialize workspace and lockfile',
            instructions: 'Run pnpm init and commit pnpm-lock.yaml.',
            onboardingGuideSection: 'docs/onboarding-a-repository.md#workspace',
            verificationExpectation: 'Lockfile committed.',
            executionOwner: 'operator-manual-outside-studio' as const,
            executableInSdlcGraph: false as const
          }
        ],
        evidenceLimitations: 'Snapshots observe committed files only.'
      }
    };
    const md = renderBootstrapChecklistMarkdown(rev);

    expect(md).toContain('Target `.ai-orchestrator.json` Template (`ai-sdlc` validation schema)');
    const jsonMatch = /```json\n([\s\S]*?)\n```/.exec(md);
    expect(jsonMatch).not.toBeNull();
    const parsed = JSON.parse(jsonMatch![1]!) as {
      validation: { commands: string[]; tiers: string[][]; timeout: number };
    };
    expect(parsed.validation.commands).toEqual([
      'pnpm -r build',
      'pnpm lint',
      'pnpm typecheck',
      'pnpm boundaries',
      'pnpm -r test'
    ]);
    expect(parsed.validation.tiers).toEqual([
      ['pnpm -r build'],
      ['pnpm lint', 'pnpm typecheck', 'pnpm boundaries', 'pnpm -r test']
    ]);
    expect(parsed.validation.timeout).toBe(600);

    for (const label of [
      'ai:in-progress',
      'ai:pr-ready',
      'ai:blocked',
      'ai:failed',
      'ai:needs-human-review',
      'ai:run-issue',
      'sdlc:story'
    ]) {
      expect(md).toContain(`\`${label}\``);
    }
    expect(md).not.toContain('`ai-ready`');
    expect(md).not.toContain('`ai-blocked`');
    expect(md).not.toContain('`ai-review`');
  });

  it('validates private-repo-free-tier-unavailable branch-protection attestation and rejects contradictions (#243)', () => {
    const baseGate = { passed: true, command: 'pnpm test', executedAt: NOW, summary: 'ok' };
    const makeEvidence = (att: {
      branchProtectionConfigured: boolean;
      branchProtectionAttestationMode?: 'configured' | 'private-repo-free-tier-unavailable';
    }) =>
      createGreenfieldSeedEvidence({
        id: createGreenfieldSeedEvidenceId('gfseed-1'),
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: createEpicCompilationCandidateId('cand-1'),
        observedFacts: {
          repositoryId: 'repo-1',
          repositorySlug: 'acme/app',
          repositorySnapshotId: 'snap-1',
          commitSha: SHA1_A,
          manifestDigest: SHA256_A,
          observedFiles: ['pnpm-lock.yaml', 'test/app.test.ts', '.dependency-cruiser.cjs'],
          observedLockfilePresent: true,
          observedTestFilePresent: true,
          observedBoundaryConfigPresent: true
        },
        gateRunEvidence: {
          build: baseGate,
          lint: baseGate,
          typecheck: baseGate,
          test: { ...baseGate, executedTestCount: 3 },
          boundaryCheck: baseGate,
          boundaryViolationSmokeTest: {
            deliberateViolationCommand: 'pnpm boundaries --smoke',
            deliberateViolationFailedAsExpected: true,
            restoredSeedPassed: true,
            summary: 'ok'
          }
        },
        operatorAttestation: {
          attestedBy: 'user-founder',
          actorType: 'human',
          attestedAt: NOW,
          ciWorkflowConfigured: true,
          ciRequiredCheckName: 'CI / verify',
          branchProtectionConfigured: att.branchProtectionConfigured,
          ...(att.branchProtectionAttestationMode
            ? { branchProtectionAttestationMode: att.branchProtectionAttestationMode }
            : {}),
          requiredSdlcLabelsPresent: true,
          cleanWorkingTreeVerified: true,
          repositoryRegisteredInSdlc: true
        },
        evidenceLimitations: 'Operator attested.',
        recordedAt: NOW
      });

    const configured = makeEvidence({ branchProtectionConfigured: true });
    expect(validateGreenfieldSeedEvidence(configured).valid).toBe(true);

    const freeTier = makeEvidence({
      branchProtectionConfigured: false,
      branchProtectionAttestationMode: 'private-repo-free-tier-unavailable'
    });
    expect(validateGreenfieldSeedEvidence(freeTier).valid).toBe(true);
    expect(freeTier.seedEvidenceDigest).not.toBe(configured.seedEvidenceDigest);

    const contradictory = makeEvidence({
      branchProtectionConfigured: true,
      branchProtectionAttestationMode: 'private-repo-free-tier-unavailable'
    });
    expect(validateGreenfieldSeedEvidence(contradictory).valid).toBe(false);

    const unattested = makeEvidence({ branchProtectionConfigured: false });
    expect(validateGreenfieldSeedEvidence(unattested).valid).toBe(false);
  });
});
