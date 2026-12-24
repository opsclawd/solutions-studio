import { describe, expect, it } from 'vitest';
import {
  buildSdlcBatchCommand,
  buildStoryDependencyGraph,
  computeSdlcBatchManifestDigest,
  createActorId,
  createBacklogExportMapping,
  createBacklogExportMappingId,
  createBackgroundJobId,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createEpicExportRunId,
  createEpicHandoffPackageId,
  createEvidenceLocator,
  createGreenfieldSeedEvidenceId,
  createInitiativeId,
  createInitiativeScope,
  createInstant,
  createProductId,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSdlcBatchManifestId,
  createSourceRevisionId,
  createStory,
  createStoryId,
  evaluateSdlcBatchManifestFreshness,
  InvalidSdlcBatchCommandInputError,
  parseSdlcBatchCommand,
  SDLC_BATCH_CLI_SPEC_VERSION,
  SDLC_BATCH_MANIFEST_SCHEMA_VERSION,
  validateAndBuildSdlcBatchManifest,
  validateOrderedIssueNumbers,
  validateSdlcRepoId,
  validateSdlcSourceBranch,
  type EpicHandoffPackageManifest,
  type SdlcBatchManifestRecord
} from '../../../src/index.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const DIGEST_C = 'c'.repeat(64);
const DIGEST_D = 'd'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const PRODUCT_ID = createProductId('prod-150');
const INITIATIVE_ID = createInitiativeId('init-150');
const SCOPE = createInitiativeScope(PRODUCT_ID, INITIATIVE_ID);
const BASELINE_ID = createRequirementsBaselineId('base-150');
const CANDIDATE_ID = createEpicCompilationCandidateId('cand-150');
const REPO_ID = createRegisteredRepositoryId('repo-150');
const SNAP_ID = createRepositorySnapshotId('snap-150');

function makeFixture(overrides?: {
  readonly designRequired?: boolean;
  readonly targetMode?: 'registered-execution' | 'greenfield-planning-only';
  readonly architectureOrigin?: 'brownfield' | 'greenfield-seeded';
  readonly lastObservedCommitSha?: string;
  readonly lastVerifiedCommitSha?: string;
  readonly issueIds?: readonly string[];
  readonly externalContainers?: readonly string[];
  readonly stalenessClassifications?: readonly (
    'CURRENT' | 'STALE' | 'CONFLICTED' | 'UNEXPORTED'
  )[];
  readonly includeDesignAssetOnMapping?: boolean;
  readonly excludedOperatorSeedTaskIds?: readonly string[];
  readonly excludedTrackingIssueNumber?: number;
  readonly excludedHumanGateOrTrackerIssueNumbers?: readonly number[];
  readonly repoIdOverride?: string;
  readonly sourceBranchOverride?: string;
  readonly seedEvidenceValid?: boolean;
  readonly omitEpicExportLineage?: boolean;
  readonly prependWrongContainerMappings?: boolean;
  readonly missingPrerequisiteStoryId?: string;
}) {
  const reqId = createRequirementId('REQ-1');
  const reqRevId = createRequirementRevisionId('REQ-1-r1');
  const reqRev = createRequirementRevision({
    id: reqRevId,
    requirementId: reqId,
    revision: 1,
    statement: 'The system shall support batch manifest generation.',
    category: 'business-rule',
    origin: 'INFERRED',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    evidence: [
      {
        sourceRevisionId: createSourceRevisionId('SRC-1'),
        locator: createEvidenceLocator('line:1-5')
      }
    ],
    rationale: 'Needed for SDLC handoff.',
    actorId: createActorId('actor-1')
  });

  const baseline = createRequirementsBaseline({
    id: BASELINE_ID,
    requirements: [reqRev],
    policyConstraints: [],
    createdAt: NOW,
    createdBy: createReviewerId('actor-1')
  });

  const s1Id = createStoryId('STORY-1');
  const s2Id = createStoryId('STORY-2');
  const s3Id = createStoryId('STORY-3');
  const s4Id = createStoryId('STORY-INT');

  const mkScenario = (title: string) => ({
    title,
    requirementRevisionIds: [reqRevId],
    steps: [
      { keyword: 'Given' as const, text: 'ready' },
      { keyword: 'When' as const, text: 'executed' },
      { keyword: 'Then' as const, text: 'done' }
    ]
  });

  const stories = [
    createStory({
      id: s1Id,
      baselineId: BASELINE_ID,
      title: 'Foundation story',
      narrative: { role: 'user', feature: 'foundation', benefit: 'value' },
      acceptanceCriteria: ['AC 1'],
      scenarios: [mkScenario('S1')],
      gherkinText: 'Feature: S1',
      requirementRevisionIds: [reqRevId],
      dependencies: []
    }),
    createStory({
      id: s2Id,
      baselineId: BASELINE_ID,
      title: 'Second story',
      narrative: { role: 'user', feature: 'second', benefit: 'value' },
      acceptanceCriteria: ['AC 2'],
      scenarios: [mkScenario('S2')],
      gherkinText: 'Feature: S2',
      requirementRevisionIds: [reqRevId],
      dependencies: [s1Id]
    }),
    createStory({
      id: s3Id,
      baselineId: BASELINE_ID,
      title: 'Third story',
      narrative: { role: 'user', feature: 'third', benefit: 'value' },
      acceptanceCriteria: ['AC 3'],
      scenarios: [mkScenario('S3')],
      gherkinText: 'Feature: S3',
      requirementRevisionIds: [reqRevId],
      dependencies: [s2Id]
    }),
    createStory({
      id: s4Id,
      baselineId: BASELINE_ID,
      title: 'Final integration story',
      narrative: { role: 'user', feature: 'integration', benefit: 'value' },
      acceptanceCriteria: ['AC INT'],
      scenarios: [mkScenario('S4')],
      gherkinText: 'Feature: S4',
      requirementRevisionIds: [reqRevId],
      dependencies: [s3Id]
    })
  ];

  const dependencyGraph = buildStoryDependencyGraph({
    baselineId: baseline.id,
    stories
  });

  const designRequired = overrides?.designRequired ?? false;
  const targetMode = overrides?.targetMode ?? 'registered-execution';
  const architectureOrigin = overrides?.architectureOrigin ?? 'brownfield';

  const target =
    targetMode === 'greenfield-planning-only'
      ? createEpicCompilationTarget({
          mode: 'greenfield-planning-only',
          targetStatus: 'prospective-unseeded',
          prospectiveRepositorySlug: 'solutions-studio'
        })
      : createEpicCompilationTarget({
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          architectureOrigin,
          repositoryId: REPO_ID,
          repositorySlug: 'opsclawd/solutions-studio',
          branch: 'main',
          commitSha: COMMIT_SHA,
          repositorySnapshotId: SNAP_ID,
          repositorySnapshotManifestDigest: DIGEST_A,
          ...(architectureOrigin === 'greenfield-seeded'
            ? {
                verifiedSeedEvidenceRef: {
                  seedEvidenceId: createGreenfieldSeedEvidenceId('seed-1'),
                  seedEvidenceDigest: DIGEST_D,
                  repositoryId: REPO_ID,
                  repositorySnapshotId: SNAP_ID,
                  commitSha: COMMIT_SHA,
                  manifestDigest: DIGEST_A,
                  attestedBy: createActorId('actor-1'),
                  attestedAt: NOW,
                  verificationSummary: 'Seed verified'
                }
              }
            : {})
        });

  const inputManifest = createEpicCompilationInputManifest({
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    originKind: 'roadmap-epic',
    approvedBaselineId: BASELINE_ID,
    approvedBaselineDigest: DIGEST_A,
    pinnedSourceRevisions: [],
    pinnedDecisionRevisions: [],
    target,
    architecturePolicyRef: {
      policyRevisionId: 'pol-rev-1',
      policyDigest: DIGEST_B,
      effectivePolicyDigest: DIGEST_B,
      approvedExceptionRefs: [{ exceptionId: 'exc-1', exceptionDigest: DIGEST_C }]
    },
    designBranch: designRequired
      ? {
          mode: 'design-first',
          required: true,
          productDesignSystemRevisionId: 'pds-rev-1' as never,
          productDesignSystemDigest: DIGEST_C
        }
      : {
          mode: 'no-design',
          required: false
        }
  });

  const candidateBase = createEpicCompilationCandidate({
    id: CANDIDATE_ID,
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateVersion: 1,
    jobId: createBackgroundJobId('job-150'),
    inputManifest,
    readiness: {
      status: 'execution-ready',
      isExecutionReady: true,
      isPlanningOnly: false,
      isPlanningDownloadable: false,
      canApproveForExecution: true,
      blockers: [],
      evaluatedAt: NOW
    },
    createdAt: NOW,
    createdBy: createActorId('actor-1')
  });

  const candidate = {
    ...candidateBase,
    lifecycleStatus: 'compiled-ready' as const,
    approvalStatus: 'approved' as const,
    candidateDigest: DIGEST_A
  };

  const designAssetRef = {
    designArtifactId: 'design-art-1',
    designRevisionId: 'design-rev-1',
    assetRelativePath: 'screens/home.png',
    contentHash: DIGEST_D,
    locatorRef: 'https://design.example.com/screens/home.png'
  };

  const handoffManifest: EpicHandoffPackageManifest = {
    schemaVersion: 'epic-handoff-package/v1',
    packageKind: 'executable-handoff-package',
    isExportReady: true,
    executableBatchManifestEligible: true,
    productId: PRODUCT_ID,
    initiativeId: INITIATIVE_ID,
    candidateId: CANDIDATE_ID,
    candidateVersion: 1,
    candidateDigest: DIGEST_A,
    targetRepo: {
      mode: targetMode,
      repositoryId: REPO_ID,
      repositorySlug: 'opsclawd/solutions-studio',
      defaultBranch: 'main',
      commitSha: COMMIT_SHA,
      snapshotId: SNAP_ID
    },
    baselineRef: {
      approvedBaselineId: BASELINE_ID,
      approvedBaselineDigest: DIGEST_A
    },
    stageRevisionRefs: {
      appliedPolicyExceptionRefs: [{ exceptionId: 'exc-1', exceptionDigest: DIGEST_C }]
    },
    sourceProvenanceRefs: [],
    approvedSourceExcerptIds: [],
    externalDesignAssetLocators: designRequired
      ? [
          {
            designArtifactId: designAssetRef.designArtifactId,
            designRevisionId: designAssetRef.designRevisionId,
            assetRelativePath: designAssetRef.assetRelativePath,
            packagePath: 'design/screens/home.png',
            expectedContentHash: designAssetRef.contentHash,
            locatorRef: designAssetRef.locatorRef,
            target: {
              kind: 'immutable-artifact-uri',
              provider: 'immutable-http',
              uri: designAssetRef.locatorRef
            },
            verificationStatus: 'verified'
          }
        ]
      : [],
    storyManifest: [
      {
        order: 1,
        storyId: s1Id,
        title: 'Foundation story',
        packagePath: 'stories/STORY-1.md',
        normativeContentHash: DIGEST_A,
        prerequisiteStoryIds: [],
        isFinalIntegrationStory: false
      },
      {
        order: 2,
        storyId: s2Id,
        title: 'Second story',
        packagePath: 'stories/STORY-2.md',
        normativeContentHash: DIGEST_B,
        prerequisiteStoryIds: overrides?.missingPrerequisiteStoryId
          ? [s1Id, overrides.missingPrerequisiteStoryId]
          : [s1Id],
        isFinalIntegrationStory: false
      },
      {
        order: 3,
        storyId: s3Id,
        title: 'Third story',
        packagePath: 'stories/STORY-3.md',
        normativeContentHash: DIGEST_C,
        prerequisiteStoryIds: [s2Id],
        isFinalIntegrationStory: false
      },
      {
        order: 4,
        storyId: s4Id,
        title: 'Final integration story',
        packagePath: 'stories/STORY-INT.md',
        normativeContentHash: DIGEST_D,
        prerequisiteStoryIds: [s3Id],
        isFinalIntegrationStory: true
      }
    ],
    operatorSeedPrerequisites: [],
    excludedItemCount: 0,
    entries: []
  };

  // Non-monotonic issue IDs to prove topological order is preserved rather than numerically sorted!
  const issueIds = overrides?.issueIds ?? ['147', '160', '126', '152'];
  const externalContainers = overrides?.externalContainers ?? [
    'opsclawd/solutions-studio',
    'opsclawd/solutions-studio',
    'opsclawd/solutions-studio',
    'opsclawd/solutions-studio'
  ];
  const includeDesignOnMapping = overrides?.includeDesignAssetOnMapping ?? designRequired;

  const baseMappings = [s1Id, s2Id, s3Id, s4Id].map((storyId, idx) =>
    createBacklogExportMapping({
      id: createBacklogExportMappingId(`map-${idx + 1}`),
      storyId,
      storyVersion: 1,
      exportVersion: 1,
      baselineId: BASELINE_ID,
      requirementRevisionIds: [reqRevId],
      provider: 'github-issues',
      externalContainer: externalContainers[idx]!,
      externalWorkItemId: issueIds[idx]!,
      externalUrl: `https://github.com/${externalContainers[idx]!}/issues/${issueIds[idx]!}`,
      exportContentHash: DIGEST_A,
      exportedAt: NOW,
      exportedBy: createActorId('actor-1'),
      scope: SCOPE,
      targetRepositoryId: REPO_ID,
      ...(overrides?.omitEpicExportLineage
        ? {}
        : {
            epicExportLineage: {
              candidateId: CANDIDATE_ID,
              candidateVersion: 1,
              candidateDigest: DIGEST_A,
              handoffPackageDigest: DIGEST_B,
              targetCommitSha: COMMIT_SHA,
              policyRevisionId: 'pol-rev-1',
              effectivePolicyDigest: DIGEST_B,
              architectureFoundationRevisionId: 'arch-rev-1',
              architectureFoundationContentDigest: DIGEST_C,
              ...(designRequired
                ? {
                    visualIntentContractRevisionId: 'vis-rev-1',
                    visualIntentContractDigest: DIGEST_D,
                    designAssetRefs: includeDesignOnMapping ? [designAssetRef] : []
                  }
                : {}),
              storyContentHash: DIGEST_A,
              renderedContentHash: DIGEST_B,
              exportMarker: `ss-epic:${PRODUCT_ID}:${INITIATIVE_ID}:${storyId}`,
              isFinalIntegrationStory: idx === 3
            }
          })
    })
  );

  const mappings = overrides?.prependWrongContainerMappings
    ? [
        ...baseMappings,
        createBacklogExportMapping({
          id: createBacklogExportMappingId('map-wrong-later'),
          storyId: s1Id,
          storyVersion: 1,
          exportVersion: 99,
          baselineId: createRequirementsBaselineId('other-baseline'),
          requirementRevisionIds: [reqRevId],
          provider: 'github-issues',
          externalContainer: 'other-org/wrong-repo',
          externalWorkItemId: '999',
          exportContentHash: DIGEST_A,
          exportedAt: createInstant('2026-12-24T00:00:00.000Z'),
          exportedBy: createActorId('actor-1'),
          scope: SCOPE
        })
      ]
    : baseMappings;

  const classifications = overrides?.stalenessClassifications ?? [
    'CURRENT',
    'CURRENT',
    'CURRENT',
    'CURRENT'
  ];

  const stalenessReport = {
    baselineId: BASELINE_ID,
    totalStories: 4,
    currentCount: classifications.filter((c) => c === 'CURRENT').length,
    staleCount: classifications.filter((c) => c === 'STALE').length,
    impactedCount: 0,
    unexportedCount: classifications.filter((c) => c === 'UNEXPORTED').length,
    conflictedCount: classifications.filter((c) => c === 'CONFLICTED').length,
    stories: [s1Id, s2Id, s3Id, s4Id].map((storyId, idx) => ({
      storyId,
      classification: classifications[idx]!,
      causes:
        classifications[idx] === 'CURRENT'
          ? []
          : [
              {
                category: 'CONTENT_HASH_MISMATCH' as const,
                message: `Story ${storyId} is ${classifications[idx]}`,
                entityId: storyId
              }
            ],
      impactedByPrerequisiteStoryIds: [],
      currentContentHash: DIGEST_A
    }))
  };

  return validateAndBuildSdlcBatchManifest({
    candidate,
    handoffPackageDigest: DIGEST_B,
    handoffManifest,
    liveRepository: {
      exists: true,
      status: 'ACTIVE',
      refreshStatus: 'VERIFIED',
      repositorySlug: 'opsclawd/solutions-studio',
      defaultBranch: 'main',
      lastObservedCommitSha: overrides?.lastObservedCommitSha,
      lastVerifiedCommitSha: overrides?.lastVerifiedCommitSha ?? COMMIT_SHA,
      latestSnapshotId: SNAP_ID,
      latestSnapshotCommitSha: COMMIT_SHA
    },
    architectureFoundationRevisionId: 'arch-rev-1',
    architectureFoundationContentDigest: DIGEST_C,
    ...(architectureOrigin === 'greenfield-seeded'
      ? {
          seedEvidence: {
            id: 'seed-1',
            evidenceDigest: DIGEST_D,
            commitSha: COMMIT_SHA,
            isValid: overrides?.seedEvidenceValid ?? true
          }
        }
      : {}),
    ...(designRequired
      ? {
          visualIntentContractRevisionId: 'vis-rev-1',
          visualIntentContractDigest: DIGEST_D
        }
      : {}),
    dependencyGraph,
    mappings,
    stalenessReport,
    excludedOperatorSeedTaskIds: overrides?.excludedOperatorSeedTaskIds,
    excludedTrackingIssueNumber: overrides?.excludedTrackingIssueNumber,
    excludedHumanGateOrTrackerIssueNumbers: overrides?.excludedHumanGateOrTrackerIssueNumbers,
    repoIdOverride: overrides?.repoIdOverride,
    sourceBranchOverride: overrides?.sourceBranchOverride
  });
}

describe('Issue #150 SDLC batch command & manifest domain contracts', () => {
  it('validates shell-safe repoId, sourceBranch, and ordered issueNumbers against CLI contract fixtures', () => {
    expect(validateSdlcRepoId('opsclawd/solutions-studio')).toBe('opsclawd/solutions-studio');
    expect(validateSdlcSourceBranch('feat/issue-150_batch')).toBe('feat/issue-150_batch');
    expect(validateOrderedIssueNumbers([147, '160', 126, 152])).toEqual([147, 160, 126, 152]);

    const cmd = buildSdlcBatchCommand({
      repoId: 'opsclawd/solutions-studio',
      repoIdSource: 'verified-repository',
      sourceBranch: 'main',
      sourceBranchSource: 'verified-repository',
      issueNumbers: [147, 160, 126, 152]
    });

    expect(cmd.cliSpecVersion).toBe(SDLC_BATCH_CLI_SPEC_VERSION);
    expect(cmd.command).toBe(
      'pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 147,160,126,152 --source-branch main'
    );
    expect(cmd.command).not.toContain('cd ');

    const parsed = parseSdlcBatchCommand(cmd.command);
    expect(parsed).toEqual({
      cliSpecVersion: SDLC_BATCH_CLI_SPEC_VERSION,
      repoId: 'opsclawd/solutions-studio',
      issueNumbers: [147, 160, 126, 152],
      sourceBranch: 'main'
    });
  });

  it('rejects shell injection, path traversal, flag injection, and malformed issue IDs', () => {
    const badRepoIds = [
      '',
      'owner/repo;rm -rf /',
      'owner/repo$(whoami)',
      'owner/repo`id`',
      'owner/..',
      '../repo',
      '-flag-injection',
      'https://github.com/owner/repo',
      'owner/repo\nmalicious'
    ];
    for (const bad of badRepoIds) {
      expect(() => validateSdlcRepoId(bad)).toThrow(InvalidSdlcBatchCommandInputError);
    }

    const badBranches = [
      '',
      'main && echo pwned',
      'feat/../main',
      'feat//main',
      'feat@{0}',
      'main.lock',
      '-evil',
      'main;ls'
    ];
    for (const bad of badBranches) {
      expect(() => validateSdlcSourceBranch(bad)).toThrow(InvalidSdlcBatchCommandInputError);
    }

    expect(() => validateOrderedIssueNumbers([])).toThrow(InvalidSdlcBatchCommandInputError);
    expect(() => validateOrderedIssueNumbers(['#123'])).toThrow(InvalidSdlcBatchCommandInputError);
    expect(() => validateOrderedIssueNumbers(['0'])).toThrow(InvalidSdlcBatchCommandInputError);
    expect(() => validateOrderedIssueNumbers(['-5'])).toThrow(InvalidSdlcBatchCommandInputError);
    expect(() => validateOrderedIssueNumbers(['123', '123'])).toThrow(
      InvalidSdlcBatchCommandInputError
    );
  });

  it('produces reproducible manifest digests, preserves non-monotonic topological order, and allows undefined lastObservedCommitSha when lastVerifiedCommitSha matches', () => {
    const res1 = makeFixture({
      lastObservedCommitSha: undefined,
      lastVerifiedCommitSha: COMMIT_SHA
    });
    const res2 = makeFixture({
      lastObservedCommitSha: undefined,
      lastVerifiedCommitSha: COMMIT_SHA
    });

    expect(res1.isReadyForBatchExecution).toBe(true);
    expect(res2.isReadyForBatchExecution).toBe(true);
    if (!res1.isReadyForBatchExecution || !res2.isReadyForBatchExecution) return;

    expect(res1.manifest.schemaVersion).toBe(SDLC_BATCH_MANIFEST_SCHEMA_VERSION);
    expect(res1.manifest.orderedIssueNumbers).toEqual([147, 160, 126, 152]);
    expect(res1.manifest.finalIntegrationIssue.issueNumber).toBe(152);
    expect(res1.manifest.directDependencyMap).toEqual({
      '147': [],
      '160': [147],
      '126': [160],
      '152': [126]
    });
    expect(res1.manifestDigest).toBe(res2.manifestDigest);
    expect(computeSdlcBatchManifestDigest(res1.manifest)).toBe(res1.manifestDigest);

    // Non-UI epic requires no design artifacts
    expect(res1.manifest.designLineage.designRequired).toBe(false);
    expect(res1.manifest.designLineage.externalDesignAssetRefs).toEqual([]);
  });

  it('keeps targetRepo.verifiedBranch separate from operator-override sourceBranch', () => {
    const res = makeFixture({
      repoIdOverride: 'custom-sdlc-alias',
      sourceBranchOverride: 'release/v1'
    });
    expect(res.isReadyForBatchExecution).toBe(true);
    if (!res.isReadyForBatchExecution) return;

    expect(res.manifest.targetRepo.verifiedBranch).toBe('main');
    expect(res.manifest.targetRepo.repositorySlug).toBe('opsclawd/solutions-studio');
    expect(res.manifest.command.repoId).toBe('custom-sdlc-alias');
    expect(res.manifest.command.repoIdSource).toBe('operator-override');
    expect(res.manifest.command.sourceBranch).toBe('release/v1');
    expect(res.manifest.command.sourceBranchSource).toBe('operator-override');
  });

  it('blocks planning-only targets, wrong target repo, malformed/duplicate IDs, stale/conflicted exports, forbidden tracker/seed IDs, and missing design refs on UI epics', () => {
    const planningOnly = makeFixture({ targetMode: 'greenfield-planning-only' });
    expect(planningOnly.isReadyForBatchExecution).toBe(false);
    if (!planningOnly.isReadyForBatchExecution) {
      expect(planningOnly.blockers.some((b) => b.code === 'PLANNING_ONLY_TARGET_FORBIDDEN')).toBe(
        true
      );
    }

    const wrongRepo = makeFixture({
      externalContainers: [
        'opsclawd/solutions-studio',
        'other/repo',
        'opsclawd/solutions-studio',
        'opsclawd/solutions-studio'
      ]
    });
    expect(wrongRepo.isReadyForBatchExecution).toBe(false);
    if (!wrongRepo.isReadyForBatchExecution) {
      expect(wrongRepo.blockers.some((b) => b.code === 'TARGET_REPOSITORY_MISMATCH')).toBe(true);
    }

    const malformed = makeFixture({ issueIds: ['147', '#160', '126', '152'] });
    expect(malformed.isReadyForBatchExecution).toBe(false);
    if (!malformed.isReadyForBatchExecution) {
      expect(malformed.blockers.some((b) => b.code === 'MALFORMED_GITHUB_ISSUE_ID')).toBe(true);
    }

    const duplicate = makeFixture({ issueIds: ['147', '147', '126', '152'] });
    expect(duplicate.isReadyForBatchExecution).toBe(false);
    if (!duplicate.isReadyForBatchExecution) {
      expect(duplicate.blockers.some((b) => b.code === 'DUPLICATE_GITHUB_ISSUE_ID')).toBe(true);
    }

    const stale = makeFixture({
      stalenessClassifications: ['CURRENT', 'STALE', 'CURRENT', 'CURRENT']
    });
    expect(stale.isReadyForBatchExecution).toBe(false);
    if (!stale.isReadyForBatchExecution) {
      expect(stale.blockers.some((b) => b.code === 'STALE_EXPORT')).toBe(true);
    }

    const conflicted = makeFixture({
      stalenessClassifications: ['CURRENT', 'CURRENT', 'CONFLICTED', 'CURRENT']
    });
    expect(conflicted.isReadyForBatchExecution).toBe(false);
    if (!conflicted.isReadyForBatchExecution) {
      expect(conflicted.blockers.some((b) => b.code === 'CONFLICTED_EXPORT')).toBe(true);
    }

    const trackerForbidden = makeFixture({ excludedTrackingIssueNumber: 160 });
    expect(trackerForbidden.isReadyForBatchExecution).toBe(false);
    if (!trackerForbidden.isReadyForBatchExecution) {
      expect(
        trackerForbidden.blockers.some((b) => b.code === 'FORBIDDEN_NON_EXECUTABLE_ISSUE')
      ).toBe(true);
    }

    const seedTaskForbidden = makeFixture({ excludedOperatorSeedTaskIds: ['STORY-1'] });
    expect(seedTaskForbidden.isReadyForBatchExecution).toBe(false);
    if (!seedTaskForbidden.isReadyForBatchExecution) {
      expect(
        seedTaskForbidden.blockers.some((b) => b.code === 'FORBIDDEN_NON_EXECUTABLE_ISSUE')
      ).toBe(true);
    }

    const uiMissingDesignOnMapping = makeFixture({
      designRequired: true,
      includeDesignAssetOnMapping: false
    });
    expect(uiMissingDesignOnMapping.isReadyForBatchExecution).toBe(false);
    if (!uiMissingDesignOnMapping.isReadyForBatchExecution) {
      expect(
        uiMissingDesignOnMapping.blockers.some((b) => b.code === 'DESIGN_ASSET_VERIFICATION_FAILED')
      ).toBe(true);
    }

    const uiValid = makeFixture({ designRequired: true, includeDesignAssetOnMapping: true });
    expect(uiValid.isReadyForBatchExecution).toBe(true);

    const missingDep = makeFixture({ missingPrerequisiteStoryId: 'STORY-MISSING' });
    expect(missingDep.isReadyForBatchExecution).toBe(false);
    if (!missingDep.isReadyForBatchExecution) {
      expect(missingDep.blockers.some((b) => b.code === 'MISSING_DEPENDENCY_MAPPING')).toBe(true);
    }

    const missingPrereqIssueNum = makeFixture({ issueIds: ['abc', '160', '126', '152'] });
    expect(missingPrereqIssueNum.isReadyForBatchExecution).toBe(false);
    if (!missingPrereqIssueNum.isReadyForBatchExecution) {
      expect(
        missingPrereqIssueNum.blockers.some((b) => b.code === 'MALFORMED_GITHUB_ISSUE_ID')
      ).toBe(true);
      expect(
        missingPrereqIssueNum.blockers.some((b) => b.code === 'MISSING_DEPENDENCY_MAPPING')
      ).toBe(true);
    }

    const missingLineage = makeFixture({ omitEpicExportLineage: true });
    expect(missingLineage.isReadyForBatchExecution).toBe(false);
    if (!missingLineage.isReadyForBatchExecution) {
      expect(missingLineage.blockers.some((b) => b.code === 'STALE_EXPORT')).toBe(true);
    }

    const prefersMatchingContainer = makeFixture({ prependWrongContainerMappings: true });
    expect(prefersMatchingContainer.isReadyForBatchExecution).toBe(true);
    if (prefersMatchingContainer.isReadyForBatchExecution) {
      expect(prefersMatchingContainer.manifest.orderedIssueNumbers).toEqual([147, 160, 126, 152]);
    }
  });

  it('evaluates post-emission freshness warnings when target SHA drifts or candidate is superseded', () => {
    const built = makeFixture({ architectureOrigin: 'greenfield-seeded' });
    expect(built.isReadyForBatchExecution).toBe(true);
    if (!built.isReadyForBatchExecution) return;

    const record: SdlcBatchManifestRecord = {
      id: createSdlcBatchManifestId('sbm-1'),
      productId: PRODUCT_ID,
      initiativeId: INITIATIVE_ID,
      candidateId: CANDIDATE_ID,
      candidateVersion: 1,
      manifestVersion: 1,
      manifestDigest: built.manifestDigest,
      handoffPackageId: createEpicHandoffPackageId('ehp-1'),
      handoffPackageVersion: 1,
      latestExportRunId: createEpicExportRunId('eer-1'),
      manifest: built.manifest,
      createdAt: NOW,
      createdBy: createActorId('actor-1')
    };

    const current = evaluateSdlcBatchManifestFreshness(record, {
      currentCandidateDigest: built.manifest.candidateDigest,
      currentTargetCommitSha: COMMIT_SHA,
      repositoryStatus: 'ACTIVE',
      repositoryRefreshStatus: 'VERIFIED'
    });
    expect(current.status).toBe('current');
    expect(current.warnings).toEqual([]);

    const drifted = evaluateSdlcBatchManifestFreshness(record, {
      currentCandidateDigest: built.manifest.candidateDigest,
      currentTargetCommitSha: 'f'.repeat(40),
      repositoryStatus: 'ACTIVE',
      repositoryRefreshStatus: 'VERIFIED'
    });
    expect(drifted.status).toBe('stale');
    expect(drifted.warnings.some((w) => w.code === 'TARGET_COMMIT_SHA_DRIFT')).toBe(true);

    const superseded = evaluateSdlcBatchManifestFreshness(record, {
      currentCandidateDigest: 'e'.repeat(64)
    });
    expect(superseded.status).toBe('superseded');
    expect(superseded.warnings.some((w) => w.code === 'CANDIDATE_DIGEST_SUPERSEDED')).toBe(true);
  });
});
