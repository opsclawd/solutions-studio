import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createInstant,
  createProductId,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  createRepositorySnapshotId,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createStory,
  createStoryId,
  detectEpicCiRuntimePrerequisites,
  detectTargetRepoLayoutGaps,
  extractObservedTargetRepoLayout,
  filterStackConstraintsByLayerScope,
  reconcileSliceWithLayoutGaps,
  resolveLayerScopedStackConstraints,
  validateStoryRichSpecification,
  type EpicStorySliceSpec,
  type RepositoryContextSnapshot,
  type RequirementRevision
} from '../../../src/index.js';

const NOW = createInstant('2026-12-31T12:00:00.000Z');
const SHA256_A = 'a'.repeat(64);
const BLOB_SHA_A = 'b'.repeat(40);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const REQ_WEB = createRequirementRevisionId('REQ-WEB-1');
const REQ_DB = createRequirementRevisionId('REQ-DB-1');

function makeReq(
  id: ReturnType<typeof createRequirementRevisionId>,
  statement: string
): RequirementRevision {
  return {
    id,
    requirementId: id as unknown as RequirementRevision['requirementId'],
    revision: 1,
    origin: 'founder-elicited',
    statement,
    rationale: 'Epic requirement.',
    reviewState: 'ACCEPTED',
    sourceReferences: [],
    createdAt: NOW,
    createdBy: createActorId('actor-founder')
  } as unknown as RequirementRevision;
}

function makeSnapshot(
  workspaceProfile?: RepositoryContextSnapshot['manifest']['workspaceProfile']
): RepositoryContextSnapshot {
  return createRepositoryContextSnapshot({
    id: createRepositorySnapshotId('snap-246-1'),
    productId: createProductId('PROD-246'),
    repositoryId: createRegisteredRepositoryId('REPO-246'),
    provider: 'github',
    repositorySlug: 'acme/cockpit',
    branch: 'main',
    commitSha: COMMIT_SHA,
    sequenceNumber: 1,
    capturedAt: NOW,
    capturedBy: createActorId('actor-founder'),
    manifestDigest: SHA256_A,
    manifest: {
      commitSha: COMMIT_SHA,
      selectionPolicyVersion: 'v1',
      treeEntryCount: 10,
      treeTruncated: false,
      omittedSecretPathCount: 0,
      collectedFiles: [
        {
          path: 'packages/domain/src/placeholder.ts',
          blobSha: BLOB_SHA_A,
          contentHash: SHA256_A,
          byteCount: 40,
          lineCount: 2,
          category: 'source',
          untrusted: true
        },
        {
          path: 'package.json',
          blobSha: BLOB_SHA_A,
          contentHash: SHA256_A,
          byteCount: 120,
          lineCount: 10,
          category: 'package_manifest',
          untrusted: true
        },
        {
          path: '.github/workflows/ci.yml',
          blobSha: BLOB_SHA_A,
          contentHash: SHA256_A,
          byteCount: 200,
          lineCount: 15,
          category: 'package_manifest',
          untrusted: true
        }
      ],
      omissions: [],
      totalBytesRead: 360,
      bounds: {
        maxTreeEntries: 1000,
        maxFiles: 100,
        maxFileBytes: 100000,
        maxTotalBytes: 1000000,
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
      modelMetadata: { analysisMode: 'structural_only' },
      ...(workspaceProfile ? { workspaceProfile } : {})
    },
    capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
    designEvidence: {
      status: 'missing',
      authorityDistinction: 'observed_repository_convention',
      designDocs: [],
      tokensAndThemes: [],
      componentLibraries: [],
      uiRoutes: [],
      visualAndInteractionTests: [],
      contradictions: [],
      missingSignals: ['no-ui-found']
    }
  });
}

describe('TargetRepoLayoutReconciliation', () => {
  it('extracts workspace profile when present and falls back to collectedFiles when absent', () => {
    const withProfile = makeSnapshot({
      topLevelPackages: ['packages/domain', 'packages/infrastructure'],
      topLevelApps: [],
      workspaceGlobs: ['packages/*'],
      rootScripts: { build: 'pnpm -r build', boundaries: 'depcruise packages' },
      boundaryCheckedRoots: ['packages'],
      ciWorkflows: [
        { path: '.github/workflows/ci.yml', provisionsPostgres: false, provisionsPlaywright: false }
      ],
      detectedPlaceholderDomainPaths: ['packages/domain/src/placeholder.ts']
    });
    const observed = extractObservedTargetRepoLayout(withProfile);
    expect(observed.hasSnapshot).toBe(true);
    expect(observed.topLevelPackages).toEqual(['packages/domain', 'packages/infrastructure']);
    expect(observed.workspaceGlobs).toEqual(['packages/*']);
    expect(observed.boundaryCheckedRoots).toEqual(['packages']);

    const withoutProfile = makeSnapshot(undefined);
    const fallback = extractObservedTargetRepoLayout(withoutProfile);
    expect(fallback.hasSnapshot).toBe(true);
    expect(fallback.topLevelPackages).toEqual(['packages/domain']);
    expect(fallback.detectedPlaceholderDomainPaths).toEqual(['packages/domain/src/placeholder.ts']);
    expect(fallback.ciWorkflows.map((w) => w.path)).toEqual(['.github/workflows/ci.yml']);
  });

  it('detects workspace, framework entrypoint, boundary coverage, start script, placeholder, and CI gaps', () => {
    const snapshot = makeSnapshot({
      topLevelPackages: [
        'packages/domain',
        'packages/application',
        'packages/infrastructure',
        'packages/presentation'
      ],
      topLevelApps: [],
      workspaceGlobs: ['packages/*'],
      rootScripts: { build: 'pnpm -r build', boundaries: 'depcruise packages' },
      boundaryCheckedRoots: ['packages'],
      ciWorkflows: [
        { path: '.github/workflows/ci.yml', provisionsPostgres: false, provisionsPlaywright: false }
      ],
      detectedPlaceholderDomainPaths: ['packages/domain/src/placeholder.ts']
    });

    const gaps = detectTargetRepoLayoutGaps({
      snapshot,
      stackConstraints: {
        frameworks: ['Next.js App Router + Tailwind CSS in apps/web'],
        storageConstraints: ['PostgreSQL + Prisma'],
        runtimeConstraints: [
          'apps/sync-worker background worker',
          'packages/contracts shared schemas'
        ]
      },
      requirements: [
        makeReq(
          REQ_WEB,
          'Build the operator cockpit in apps/web with Next.js App Router, Tailwind CSS, and Playwright browser tests.'
        ),
        makeReq(REQ_DB, 'Persist records in PostgreSQL using Prisma with integration tests.')
      ],
      designRequired: true
    });

    const gapIds = gaps.map((g) => g.gapId);
    expect(gapIds).toContain('gap-missing-packages-contracts');
    expect(gapIds).toContain('gap-missing-apps-web');
    expect(gapIds).toContain('gap-missing-apps-sync-worker');
    expect(gapIds).toContain('gap-missing-apps-workspace-glob');
    expect(gapIds).toContain('gap-missing-apps-boundary-coverage');
    expect(gapIds).toContain('gap-missing-root-start-script');
    expect(gapIds).toContain('gap-seeded-placeholder-domain');
    expect(gapIds).toContain('gap-missing-ci-postgres');
    expect(gapIds).toContain('gap-missing-ci-playwright');
  });

  it('emits no CI runtime gap when captured workflow already provisions Postgres and Playwright', () => {
    const snapshot = makeSnapshot({
      topLevelPackages: ['packages/domain', 'packages/contracts'],
      topLevelApps: ['apps/web'],
      workspaceGlobs: ['packages/*', 'apps/*'],
      rootScripts: { start: 'node apps/web/server.js', boundaries: 'depcruise packages apps' },
      boundaryCheckedRoots: ['packages', 'apps'],
      ciWorkflows: [
        { path: '.github/workflows/ci.yml', provisionsPostgres: true, provisionsPlaywright: true }
      ],
      detectedPlaceholderDomainPaths: []
    });

    const gaps = detectTargetRepoLayoutGaps({
      snapshot,
      stackConstraints: {
        frameworks: ['Next.js App Router + Tailwind CSS in apps/web'],
        storageConstraints: ['PostgreSQL + Prisma']
      },
      requirements: [makeReq(REQ_DB, 'Use PostgreSQL and Playwright E2E tests.')],
      designRequired: true
    });

    expect(gaps).toEqual([]);
  });

  it('reconciles owning slices without tripping validator file-level or operator-seed regexes', () => {
    const snapshot = makeSnapshot({
      topLevelPackages: ['packages/domain'],
      topLevelApps: [],
      workspaceGlobs: ['packages/*'],
      rootScripts: { build: 'pnpm -r build', boundaries: 'depcruise packages' },
      boundaryCheckedRoots: ['packages'],
      ciWorkflows: [
        { path: '.github/workflows/ci.yml', provisionsPostgres: false, provisionsPlaywright: false }
      ],
      detectedPlaceholderDomainPaths: ['packages/domain/src/placeholder.ts']
    });

    const gaps = detectTargetRepoLayoutGaps({
      snapshot,
      stackConstraints: {
        frameworks: ['Next.js App Router + Tailwind CSS in apps/web'],
        storageConstraints: ['PostgreSQL + Prisma']
      },
      requirements: [
        makeReq(REQ_WEB, 'Build UI in apps/web with Next.js App Router and Tailwind CSS.'),
        makeReq(REQ_DB, 'Store data in PostgreSQL with Prisma.')
      ],
      designRequired: true
    });

    const foundationSlice: EpicStorySliceSpec = {
      sliceKey: 'slice-foundation',
      storyId: createStoryId('STORY-1'),
      title: 'Core Domain & Persistence Foundation',
      sliceKind: 'foundation',
      objective: 'Establish core domain invariants and Postgres persistence.',
      inScope: ['Core domain model', 'PostgreSQL persistence adapter'],
      outOfScope: [
        'Workspace setup and pnpm-workspace.yaml changes',
        'Boundary checker setup for apps/',
        'CI workflow updates in .github/workflows/ci.yml',
        'UI routes'
      ],
      requirementRevisionIds: [REQ_DB],
      prerequisiteSliceKeys: [],
      prerequisiteStoryIds: [],
      independentVerificationSummary: 'Run domain and Postgres integration tests.',
      architectureTraceability: {
        policyRevisionId: 'POL-REV-1' as never,
        policyDigest: SHA256_A,
        layerScope: ['domain', 'infrastructure'],
        requiredPolicyRuleKeys: ['dependency-direction'],
        requiredInvariantIds: [],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    };

    const uiSlice: EpicStorySliceSpec = {
      sliceKey: 'slice-ui',
      storyId: createStoryId('STORY-2'),
      title: 'Cockpit Web Shell',
      sliceKind: 'ui-capability',
      objective: 'Render the cockpit web shell.',
      inScope: ['Cockpit overview page'],
      outOfScope: ['apps/web Next.js scaffolding', 'pnpm start entrypoint', 'Backend migrations'],
      requirementRevisionIds: [REQ_WEB],
      prerequisiteSliceKeys: ['slice-foundation'],
      prerequisiteStoryIds: [createStoryId('STORY-1')],
      independentVerificationSummary: 'Run Playwright smoke tests.',
      architectureTraceability: {
        policyRevisionId: 'POL-REV-1' as never,
        policyDigest: SHA256_A,
        layerScope: ['presentation'],
        requiredPolicyRuleKeys: ['dependency-direction'],
        requiredInvariantIds: [],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    };

    const allSlices = [foundationSlice, uiSlice];
    const recFoundation = reconcileSliceWithLayoutGaps({
      slice: foundationSlice,
      allSlices,
      gaps
    });
    const recUi = reconcileSliceWithLayoutGaps({
      slice: uiSlice,
      allSlices,
      gaps
    });

    expect(recFoundation.slice.outOfScope).toEqual(['UI routes']);
    expect(recFoundation.slice.inScope.some((s) => s.includes('pnpm-workspace.yaml'))).toBe(true);
    expect(recFoundation.slice.inScope.some((s) => s.includes('.github/workflows/ci.yml'))).toBe(
      true
    );
    expect(
      recFoundation.extraVerificationCommands.some((c) => c.target === 'pnpm boundaries')
    ).toBe(true);

    expect(recUi.slice.outOfScope).toEqual(['Backend migrations']);
    expect(recUi.slice.inScope.some((s) => s.includes('apps/web'))).toBe(true);
    expect(recUi.slice.inScope.some((s) => s.includes('pnpm start'))).toBe(true);
    expect(recUi.extraBehavioralAcs.some((a) => a.acId === 'AC-FRAMEWORK-APPS-WEB')).toBe(true);
    expect(recUi.extraBehavioralAcs.some((a) => a.acId === 'AC-ENTRYPOINT-PNPM-START')).toBe(true);

    // Ensure reconciled UI story passes StoryRichSpecification validation cleanly
    const baselineId = createRequirementsBaselineId('BASE-246');
    const story = createStory({
      id: uiSlice.storyId,
      baselineId,
      title: uiSlice.title,
      narrative: {
        role: 'operator',
        feature: 'cockpit web shell',
        benefit: 'manage operations'
      },
      requirementRevisionIds: [REQ_WEB],
      scenarios: [
        {
          title: 'Load cockpit shell',
          requirementRevisionIds: [REQ_WEB],
          steps: [
            { keyword: 'Given', text: 'apps/web is running' },
            { keyword: 'When', text: 'the operator opens /' },
            { keyword: 'Then', text: 'the cockpit renders' }
          ]
        }
      ],
      acceptanceCriteria: ['Cockpit shell renders'],
      gherkinText: 'Feature: Cockpit\nScenario: Load\nGiven running\nWhen open\nThen renders',
      richSpecification: {
        objective: recUi.slice.objective,
        inScope: recUi.slice.inScope,
        outOfScope: recUi.slice.outOfScope,
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Serve cockpit UI via apps/web Next.js App Router.',
            sourceRefIds: [REQ_WEB],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'Cockpit shell renders',
            verificationMethod: 'Playwright test',
            requirementRevisionIds: [REQ_WEB]
          },
          ...recUi.extraBehavioralAcs
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'error-handling',
            trigger: 'Backend unavailable',
            expectedOutcome: 'Displays error banner',
            requirementRevisionIds: [REQ_WEB]
          }
        ],
        prerequisiteLinks: []
      }
    });

    const validation = validateStoryRichSpecification(story);
    expect(validation.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('filters cross-cutting stack constraints by layerScope', () => {
    const all = resolveLayerScopedStackConstraints({
      stackConstraints: {
        frameworks: ['apps/web (Next.js App Router + Tailwind CSS)'],
        storageConstraints: ['PostgreSQL / Prisma']
      }
    });

    const presentationOnly = filterStackConstraintsByLayerScope(all, ['presentation']);
    expect(presentationOnly.some((c) => c.selection.includes('Next.js'))).toBe(true);
    expect(presentationOnly.some((c) => c.selection.includes('PostgreSQL'))).toBe(false);

    const infraOnly = filterStackConstraintsByLayerScope(all, ['infrastructure']);
    expect(infraOnly.some((c) => c.selection.includes('PostgreSQL'))).toBe(true);
    expect(infraOnly.some((c) => c.selection.includes('Next.js'))).toBe(false);

    const domainOnly = filterStackConstraintsByLayerScope(all, ['domain']);
    expect(domainOnly.some((c) => c.selection.includes('Next.js'))).toBe(false);
    expect(domainOnly.some((c) => c.selection.includes('PostgreSQL'))).toBe(false);
  });

  it('detects epic CI runtime prerequisites', () => {
    const prereqs = detectEpicCiRuntimePrerequisites({
      stackConstraints: {
        storageConstraints: ['PostgreSQL + Prisma']
      },
      designRequired: true
    });
    expect(prereqs.requiresPostgres).toBe(true);
    expect(prereqs.requiresPlaywright).toBe(true);
    expect(prereqs.reasons.length).toBe(2);
  });

  it('does not force Next.js apps/web scaffolding for non-Next.js UI epics even when designRequired is true', () => {
    const snapshot = makeSnapshot({
      topLevelPackages: ['packages/domain'],
      topLevelApps: ['apps/frontend'],
      workspaceGlobs: ['packages/*', 'apps/*'],
      rootScripts: { dev: 'vite', build: 'vite build', boundaries: 'depcruise packages apps' },
      boundaryCheckedRoots: ['packages', 'apps'],
      ciWorkflows: [
        { path: '.github/workflows/ci.yml', provisionsPostgres: false, provisionsPlaywright: true }
      ],
      detectedPlaceholderDomainPaths: []
    });

    const gaps = detectTargetRepoLayoutGaps({
      snapshot,
      stackConstraints: {
        frameworks: ['Vite + React in apps/frontend']
      },
      requirements: [
        makeReq(REQ_WEB, 'Build the dashboard UI in apps/frontend with Vite and React.')
      ],
      designRequired: true
    });

    expect(gaps.map((g) => g.gapId)).not.toContain('gap-missing-apps-web');
    expect(gaps.map((g) => g.gapId)).not.toContain('gap-missing-apps-workspace-glob');
    expect(gaps.map((g) => g.gapId)).not.toContain('gap-missing-apps-boundary-coverage');
    expect(gaps.map((g) => g.gapId)).not.toContain('gap-missing-root-start-script');
  });

  it('supplies a fallback outOfScope exclusion when all original bullets are stripped so validation passes', () => {
    const snapshot = makeSnapshot({
      topLevelPackages: ['packages/domain'],
      topLevelApps: [],
      workspaceGlobs: ['packages/*'],
      rootScripts: { build: 'pnpm -r build', boundaries: 'depcruise packages' },
      boundaryCheckedRoots: ['packages'],
      ciWorkflows: [
        { path: '.github/workflows/ci.yml', provisionsPostgres: false, provisionsPlaywright: false }
      ],
      detectedPlaceholderDomainPaths: []
    });

    const gaps = detectTargetRepoLayoutGaps({
      snapshot,
      stackConstraints: {
        frameworks: ['Next.js App Router + Tailwind CSS in apps/web']
      },
      requirements: [makeReq(REQ_WEB, 'Build UI in apps/web with Next.js App Router.')],
      designRequired: true
    });

    const uiSlice: EpicStorySliceSpec = {
      sliceKey: 'slice-ui',
      storyId: createStoryId('STORY-ONLY-UI'),
      title: 'Cockpit Web Shell',
      sliceKind: 'ui-capability',
      objective: 'Render the cockpit web shell.',
      inScope: ['Cockpit overview page'],
      outOfScope: ['apps/web Next.js scaffolding', 'pnpm start entrypoint'],
      requirementRevisionIds: [REQ_WEB],
      prerequisiteSliceKeys: [],
      prerequisiteStoryIds: [],
      independentVerificationSummary: 'Run Playwright smoke tests.',
      architectureTraceability: {
        policyRevisionId: 'POL-REV-1' as never,
        policyDigest: SHA256_A,
        layerScope: ['presentation'],
        requiredPolicyRuleKeys: ['dependency-direction'],
        requiredInvariantIds: [],
        allowedInteractionContractKeys: [],
        adrKeys: [],
        appliedExceptionRefs: []
      }
    };

    const reconciled = reconcileSliceWithLayoutGaps({
      slice: uiSlice,
      allSlices: [uiSlice],
      gaps
    });

    expect(reconciled.slice.outOfScope.length).toBeGreaterThan(0);

    const story = createStory({
      id: uiSlice.storyId,
      baselineId: createRequirementsBaselineId('BASE-246'),
      title: uiSlice.title,
      narrative: {
        role: 'operator',
        feature: 'cockpit web shell',
        benefit: 'manage operations'
      },
      requirementRevisionIds: [REQ_WEB],
      scenarios: [
        {
          title: 'Load cockpit shell',
          requirementRevisionIds: [REQ_WEB],
          steps: [
            { keyword: 'Given', text: 'apps/web is running' },
            { keyword: 'When', text: 'the operator opens /' },
            { keyword: 'Then', text: 'the cockpit renders' }
          ]
        }
      ],
      acceptanceCriteria: ['Cockpit shell renders'],
      gherkinText: 'Feature: Cockpit\nScenario: Load\nGiven running\nWhen open\nThen renders',
      richSpecification: {
        objective: reconciled.slice.objective,
        inScope: reconciled.slice.inScope,
        outOfScope: reconciled.slice.outOfScope,
        businessRules: [
          {
            ruleId: 'BR-1',
            normativeText: 'Serve cockpit UI via apps/web Next.js App Router.',
            sourceRefIds: [REQ_WEB],
            authorityKind: 'requirement-revision'
          }
        ],
        nfrs: [],
        sharedContractInputsOutputs: [],
        behavioralAc: [
          {
            acId: 'AC-1',
            statement: 'Cockpit shell renders',
            verificationMethod: 'Playwright test',
            requirementRevisionIds: [REQ_WEB]
          },
          ...reconciled.extraBehavioralAcs
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'error-handling',
            trigger: 'Backend unavailable',
            expectedOutcome: 'Displays error banner',
            requirementRevisionIds: [REQ_WEB]
          }
        ],
        prerequisiteLinks: []
      }
    });

    const validation = validateStoryRichSpecification(story);
    expect(validation.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });
});
