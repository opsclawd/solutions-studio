import { describe, expect, it } from 'vitest';
import {
  applySelectiveInvalidationToCandidate,
  canCancelJob,
  canResumeJob,
  computeSelectiveStageInvalidation,
  createBackgroundJob,
  createEpicCompilationCandidate,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createGreenfieldSeedEvidenceRef,
  createJobInputManifest,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  EPIC_COMPILATION_STAGES,
  evaluateEpicCompilationReadiness,
  isWaitingJobStatus,
  resolveRegisteredExecutionTarget,
  type Instant
} from '../../../src/index.js';

const NOW = '2026-12-22T12:00:00.000Z' as Instant;
const SHA1_A = 'a'.repeat(40);
const SHA1_B = 'b'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);

describe('BackgroundJob waiting lifecycle extensions', () => {
  it('supports waiting-for-design and waiting-for-bootstrap-evidence in helpers', () => {
    expect(isWaitingJobStatus('waiting-for-decision')).toBe(true);
    expect(isWaitingJobStatus('waiting-for-design')).toBe(true);
    expect(isWaitingJobStatus('waiting-for-bootstrap-evidence')).toBe(true);
    expect(isWaitingJobStatus('running')).toBe(false);

    expect(canCancelJob('waiting-for-design')).toBe(true);
    expect(canCancelJob('waiting-for-bootstrap-evidence')).toBe(true);
    expect(canResumeJob('waiting-for-design')).toBe(true);
    expect(canResumeJob('waiting-for-bootstrap-evidence')).toBe(true);

    const job = createBackgroundJob({
      id: 'job-epic-1' as never,
      kind: 'epic-compilation',
      scope: { kind: 'initiative', productId: 'prod-1' as never, initiativeId: 'init-1' as never },
      inputManifest: createJobInputManifest({
        operationType: 'epic-compilation',
        scope: {
          kind: 'initiative',
          productId: 'prod-1' as never,
          initiativeId: 'init-1' as never
        },
        inputDigest: SHA256_A,
        parametersSummary: 'Epic compilation',
        epicCompilationConfig: {
          candidateId: 'cand-1',
          targetMode: 'greenfield-planning-only',
          designBranchMode: 'design-brief-return'
        }
      }),
      totalStages: EPIC_COMPILATION_STAGES.length,
      createdBy: 'actor-1' as never,
      createdAt: NOW
    });

    expect(job.inputManifest.epicCompilationConfig?.targetMode).toBe('greenfield-planning-only');
  });
});

describe('EpicCompilationTarget greenfield vs brownfield invariants', () => {
  it('rejects fabricated seedEvidenceRef on unseeded greenfield targets', () => {
    const seedRef = createGreenfieldSeedEvidenceRef({
      seedEvidenceId: 'gfseed-1',
      seedEvidenceDigest: 'c'.repeat(64),
      repositoryId: 'repo-1',
      repositorySnapshotId: 'snap-1',
      commitSha: SHA1_A,
      manifestDigest: SHA256_A,
      attestedBy: 'actor-1',
      attestedAt: NOW,
      verificationSummary: 'Seeded initial repo'
    });

    expect(() =>
      createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'new-service',
        seedEvidenceRef: seedRef
      })
    ).toThrow(/must not contain fabricated seedEvidenceRef/);

    expect(() =>
      createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'registered-unseeded',
        prospectiveRepositorySlug: 'new-service',
        repositoryId: 'repo-1' as never,
        seedEvidenceRef: seedRef
      })
    ).toThrow(/must not contain fabricated seedEvidenceRef/);
  });

  it('classifies missing/pending/failed/archived/stale brownfield repositories as blocked, never greenfield', () => {
    const baseRepo = createRegisteredRepository({
      id: 'repo-1',
      productId: 'prod-1',
      provider: 'github',
      repositorySlug: 'acme/core-api',
      defaultBranch: 'main',
      status: 'ACTIVE',
      refreshStatus: 'PENDING',
      registeredAt: NOW,
      registeredBy: 'actor-1'
    });

    const pendingTarget = resolveRegisteredExecutionTarget({ repository: baseRepo });
    expect(pendingTarget.mode).toBe('registered-execution');
    expect(pendingTarget.targetStatus).toBe('blocked-unknown');

    const failedTarget = resolveRegisteredExecutionTarget({
      repository: { ...baseRepo, refreshStatus: 'FAILED' }
    });
    expect(failedTarget.mode).toBe('registered-execution');
    expect(failedTarget.targetStatus).toBe('blocked-unknown');

    const archivedTarget = resolveRegisteredExecutionTarget({
      repository: { ...baseRepo, status: 'ARCHIVED', refreshStatus: 'VERIFIED' }
    });
    expect(archivedTarget.mode).toBe('registered-execution');
    expect(archivedTarget.targetStatus).toBe('blocked-unknown');

    const snap = createRepositoryContextSnapshot({
      id: 'snap-1',
      productId: 'prod-1',
      repositoryId: 'repo-1',
      provider: 'github',
      repositorySlug: 'acme/core-api',
      commitSha: SHA1_A,
      branch: 'main',
      sequenceNumber: 1,
      capturedAt: NOW,
      capturedBy: 'actor-1',
      manifest: {
        commitSha: SHA1_A,
        selectionPolicyVersion: 'v1',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [],
        omissions: [],
        totalBytesRead: 0,
        bounds: {
          maxTreeEntries: 2000,
          maxFiles: 40,
          maxFileBytes: 131072,
          maxTotalBytes: 1048576,
          maxTrackerItems: 50
        },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: NOW,
          issues: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: SHA256_A,
            capturedAt: NOW,
            items: []
          },
          pullRequests: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: SHA256_A,
            capturedAt: NOW,
            items: []
          }
        },
        modelMetadata: {
          analysisMode: 'structural_only'
        }
      },
      manifestDigest: SHA256_A,
      capabilityMap: {
        entries: [],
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
        missingSignals: ['no-design-tokens']
      }
    });

    const staleTarget = resolveRegisteredExecutionTarget({
      repository: { ...baseRepo, refreshStatus: 'STALE', lastObservedCommitSha: SHA1_B },
      latestSnapshot: snap
    });
    expect(staleTarget.mode).toBe('registered-execution');
    expect(staleTarget.targetStatus).toBe('blocked-stale');

    const verifiedTarget = resolveRegisteredExecutionTarget({
      repository: { ...baseRepo, refreshStatus: 'VERIFIED', lastObservedCommitSha: SHA1_A },
      latestSnapshot: snap
    });
    expect(verifiedTarget.targetStatus).toBe('pinned-verified');
    expect(verifiedTarget.commitSha).toBe(SHA1_A);
  });
});

describe('computeSelectiveStageInvalidation', () => {
  const baseManifest = createEpicCompilationInputManifest({
    productId: 'prod-1',
    initiativeId: 'init-1',
    originKind: 'direct-epic',
    target: createEpicCompilationTarget({
      mode: 'greenfield-planning-only',
      targetStatus: 'prospective-unseeded',
      prospectiveRepositorySlug: 'greenfield-app'
    }),
    approvedBaselineId: 'base-1' as never,
    approvedBaselineDigest: SHA256_A,
    designBranch: {
      mode: 'design-brief-return',
      required: true
    }
  });

  it('invalidates only resolve-design-branch and downstream stages on design-only change', () => {
    const nextManifest = createEpicCompilationInputManifest({
      ...baseManifest,
      designBranch: {
        mode: 'design-brief-return',
        required: true,
        initiativeDesignPackageRevisionId: 'drev-1' as never,
        initiativeDesignPackageDigest: SHA256_B
      }
    });

    const result = computeSelectiveStageInvalidation(
      baseManifest.stageInputDigests,
      nextManifest.stageInputDigests
    );

    expect(result.preservedStages).toEqual([
      'validate-scope-and-inputs',
      'compile-epic-scope-spec',
      'resolve-architecture-and-foundation'
    ]);
    expect(result.invalidatedStages).toEqual([
      'resolve-design-branch',
      'compile-shared-design-and-artifacts',
      'decompose-and-verify-story-set',
      'assemble-handoff-candidate'
    ]);
  });

  it('invalidates only resolve-architecture-and-foundation and downstream stages on target seed/repo change', () => {
    const nextManifest = createEpicCompilationInputManifest({
      ...baseManifest,
      target: createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'pinned-verified',
        repositoryId: 'repo-1' as never,
        repositorySlug: 'greenfield-app',
        commitSha: SHA1_A,
        repositorySnapshotId: 'snap-1' as never,
        repositorySnapshotManifestDigest: SHA256_A
      })
    });

    const result = computeSelectiveStageInvalidation(
      baseManifest.stageInputDigests,
      nextManifest.stageInputDigests
    );

    expect(result.preservedStages).toEqual([
      'validate-scope-and-inputs',
      'compile-epic-scope-spec',
      'resolve-design-branch'
    ]);
    expect(result.invalidatedStages).toEqual([
      'resolve-architecture-and-foundation',
      'compile-shared-design-and-artifacts',
      'decompose-and-verify-story-set',
      'assemble-handoff-candidate'
    ]);
  });

  it('marks prior candidate approval stale when stages are invalidated', () => {
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: baseManifest,
      evaluatedAt: NOW
    });
    const candidate = {
      ...createEpicCompilationCandidate({
        id: 'cand-1',
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateVersion: 1,
        jobId: 'job-1',
        inputManifest: baseManifest,
        readiness,
        createdBy: 'actor-1',
        createdAt: NOW
      }),
      approvalStatus: 'approved' as const
    };

    const nextManifest = createEpicCompilationInputManifest({
      ...baseManifest,
      designBranch: {
        mode: 'design-brief-return',
        required: true,
        initiativeDesignPackageRevisionId: 'drev-1' as never,
        initiativeDesignPackageDigest: SHA256_B
      }
    });
    const inv = computeSelectiveStageInvalidation(
      baseManifest.stageInputDigests,
      nextManifest.stageInputDigests
    );

    const updated = applySelectiveInvalidationToCandidate({
      candidate,
      nextManifest,
      invalidatedStages: inv.invalidatedStages,
      invalidationReasons: inv.invalidationReasons,
      nextReadiness: evaluateEpicCompilationReadiness({
        inputManifest: nextManifest,
        evaluatedAt: NOW
      }),
      now: NOW
    });

    expect(updated.approvalStatus).toBe('stale');
    expect(updated.stages.find((s) => s.stageKey === 'resolve-design-branch')?.status).toBe(
      'invalidated'
    );
    expect(updated.stages.find((s) => s.stageKey === 'compile-epic-scope-spec')?.status).toBe(
      'pending'
    );
  });
});

describe('evaluateEpicCompilationReadiness', () => {
  it('reports planning-only (not execution-ready) for unseeded greenfield when all other checks pass', () => {
    const manifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: createEpicCompilationTarget({
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'new-app'
      }),
      approvedBaselineId: 'base-1' as never,
      approvedBaselineDigest: SHA256_A,
      designBranch: { mode: 'no-design', required: false }
    });

    const report = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });

    expect(report.status).toBe('planning-only');
    expect(report.isExecutionReady).toBe(false);
    expect(report.isPlanningOnly).toBe(true);
    expect(report.blockers.map((b) => b.code)).toEqual(['UNSEEDED_GREENFIELD_TARGET']);
  });

  it('blocks readiness when scope approval is missing or repository is stale/inaccessible', () => {
    const manifest = createEpicCompilationInputManifest({
      productId: 'prod-1',
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: createEpicCompilationTarget({
        mode: 'registered-execution',
        targetStatus: 'blocked-stale',
        repositoryId: 'repo-1' as never,
        repositorySlug: 'core-api'
      }),
      designBranch: { mode: 'no-design', required: false }
    });

    const report = evaluateEpicCompilationReadiness({
      inputManifest: manifest,
      evaluatedAt: NOW
    });

    expect(report.status).toBe('blocked');
    expect(report.isExecutionReady).toBe(false);
    expect(report.blockers.map((b) => b.code)).toEqual([
      'MISSING_SCOPE_APPROVAL',
      'STALE_REPOSITORY_SNAPSHOT'
    ]);
  });
});
