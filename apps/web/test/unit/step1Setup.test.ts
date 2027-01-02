import { describe, expect, it } from 'vitest';
import type {
  ArchitecturePolicyRevisionDto,
  ArchitecturePolicySpecificationDto,
  RepositoryContextSnapshotDto
} from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import {
  buildStackPreferenceSpecification,
  deriveSelectedStackPreferences,
  deriveStep1ChecklistState,
  extractRepoStackBadges,
  toProjectSlug,
  validateGuidedSourceFile
} from '@/features/guided/state/step1Setup';

const NOW = createInstant('2026-12-23T12:00:00.000Z');

const BASE_SPEC: ArchitecturePolicySpecificationDto = {
  applicability: {
    targetModes: ['greenfield'],
    scopeSummary: 'Default lightweight layered policy'
  },
  decisions: {
    deploymentTopology: 'modular-monolith',
    architecturalLayering: 'lightweight-layered',
    domainModelingIntensity: 'pragmatic-ddd'
  },
  normativeRules: [
    {
      key: 'rule-1',
      category: 'dependency-direction',
      statement: 'Keep API handlers thin',
      rationale: 'Maintainability',
      materiality: 'material'
    }
  ],
  dependencyDirection: {
    summary: 'Inward dependencies',
    allowedDirections: ['app -> domain'],
    forbiddenDirections: ['domain -> app']
  },
  allowedCrossModuleInteractions: {
    summary: 'Via public interfaces',
    allowedPatterns: ['exported services'],
    forbiddenPatterns: ['deep internal imports']
  },
  domainPurity: {
    summary: 'Pure domain logic',
    pureModules: ['domain'],
    prohibitedDependenciesInDomain: ['http']
  },
  compositionRoot: {
    summary: 'Single wiring root',
    assemblyRules: ['Wire at app startup']
  },
  testAndValidationObligations: {
    summary: 'Unit tests required',
    requiredChecks: ['Vitest unit tests'],
    boundaryVerificationRequired: true
  },
  explicitNonGoals: ['Multi-region active-active']
};

describe('step1Setup pure helpers', () => {
  it('normalizes project names into valid ProductSlug strings', () => {
    expect(toProjectSlug('MealPrep Concierge!')).toBe('mealprep-concierge');
    expect(toProjectSlug('  My --- App 2026  ')).toBe('my-app-2026');
    expect(toProjectSlug('***')).toBe('new-project');
  });

  it('validates .md/.txt files and returns friendly guidance for .pdf', () => {
    expect(
      validateGuidedSourceFile({ name: 'brief.md', size: 256, type: 'text/markdown' })
    ).toEqual({ valid: true, mimeType: 'text/markdown' });

    expect(validateGuidedSourceFile({ name: 'notes.txt', size: 128, type: 'text/plain' })).toEqual({
      valid: true,
      mimeType: 'text/plain'
    });

    const pdfRes = validateGuidedSourceFile({
      name: 'spec.pdf',
      size: 1024,
      type: 'application/pdf'
    });
    expect(pdfRes.valid).toBe(false);
    if (!pdfRes.valid) {
      expect(pdfRes.reason).toBe('pdf-unsupported');
      expect(pdfRes.message).toContain('Paste Notes');
    }

    const emptyRes = validateGuidedSourceFile({ name: 'empty.md', size: 0 });
    expect(emptyRes.valid).toBe(false);
    if (!emptyRes.valid) {
      expect(emptyRes.reason).toBe('empty');
    }
  });

  it('derives checklist badges and CTA gating across empty, missing-source, and ready states', () => {
    const noProject = deriveStep1ChecklistState({
      hasProject: false,
      isReadOnly: false,
      sourceCount: 0,
      designCount: 0,
      hasConnectedRepo: false,
      hasSnapshot: false,
      hasSavedStackPreferences: false
    });
    expect(noProject.canAnalyze).toBe(false);
    expect(noProject.disabledHint).toContain('Start a new project');
    expect(noProject.items.sources.badge).toBe('required');

    const missingSource = deriveStep1ChecklistState({
      hasProject: true,
      isReadOnly: false,
      sourceCount: 0,
      designCount: 1,
      hasConnectedRepo: true,
      hasSnapshot: true,
      hasSavedStackPreferences: true
    });
    expect(missingSource.canAnalyze).toBe(false);
    expect(missingSource.disabledHint).toContain('at least 1 product idea');
    expect(missingSource.completedCount).toBe(3);

    const ready = deriveStep1ChecklistState({
      hasProject: true,
      isReadOnly: false,
      sourceCount: 1,
      designCount: 0,
      hasConnectedRepo: false,
      hasSnapshot: false,
      hasSavedStackPreferences: false
    });
    expect(ready.canAnalyze).toBe(true);
    expect(ready.disabledHint).toBeUndefined();
    expect(ready.items.sources).toEqual({ badge: 'done', label: 'Done ✓' });
    expect(ready.completedCount).toBe(1);
  });

  it('maps stack chips and custom constraint to ArchitecturePolicySpecificationDto and back', () => {
    const spec = buildStackPreferenceSpecification(
      BASE_SPEC,
      ['nextjs-tailwind', 'postgresql', 'playwright-e2e', 'typescript-strict'],
      'Deploy on Fly.io',
      true
    );

    expect(spec.applicability.targetModes).toEqual(['greenfield', 'brownfield']);
    expect(spec.decisions.stackConstraints?.languages).toContain('TypeScript (strict)');
    expect(spec.decisions.stackConstraints?.frameworks).toEqual(
      expect.arrayContaining(['Next.js', 'Tailwind CSS'])
    );
    expect(spec.decisions.stackConstraints?.storageConstraints).toContain('PostgreSQL');
    expect(spec.decisions.stackConstraints?.notes).toBe('Deploy on Fly.io');
    expect(spec.testAndValidationObligations.requiredChecks).toEqual(
      expect.arrayContaining(['Vitest unit tests', 'Playwright E2E tests'])
    );

    const revision: ArchitecturePolicyRevisionDto = {
      id: 'rev-1',
      policyId: 'pol-1',
      productId: 'prod-1',
      revisionNumber: 1,
      profileKind: 'lightweight-layered',
      status: 'APPROVED',
      authorityClassification: 'founder-approved-policy',
      specification: spec,
      rationale: 'Saved',
      policyDigest: 'a'.repeat(64),
      createdBy: 'founder-1',
      createdAt: NOW
    };

    const derived = deriveSelectedStackPreferences(revision);
    expect(derived.selectedChipIds).toEqual([
      'nextjs-tailwind',
      'postgresql',
      'playwright-e2e',
      'typescript-strict'
    ]);
    expect(derived.customConstraint).toBe('Deploy on Fly.io');
  });

  it('extracts stack and CI badges from repository snapshot workspaceProfile', () => {
    const snapshot = {
      id: 'snap-1',
      productId: 'prod-1',
      repositoryId: 'repo-1',
      status: 'SUCCEEDED',
      manifest: {
        commitSha: '1234567890abcdef',
        selectionPolicyVersion: '1',
        treeEntryCount: 10,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [],
        omissions: [],
        totalBytesRead: 100,
        bounds: { maxFiles: 100, maxFileBytes: 10000, maxTotalBytes: 100000 },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: NOW,
          issues: { available: true, truncated: false, capturedAt: NOW, items: [] },
          pullRequests: { available: true, truncated: false, capturedAt: NOW, items: [] }
        },
        modelMetadata: { analysisMode: 'deterministic' },
        workspaceProfile: {
          topLevelPackages: ['domain', 'contracts'],
          topLevelApps: ['web'],
          workspaceGlobs: ['apps/*', 'packages/*'],
          rootScripts: { typecheck: 'tsc --noEmit', test: 'vitest', lint: 'eslint .' },
          boundaryCheckedRoots: ['apps/web'],
          ciWorkflows: [
            {
              path: '.github/workflows/ci.yml',
              provisionsPostgres: true,
              provisionsPlaywright: true
            }
          ],
          detectedPlaceholderDomainPaths: []
        }
      },
      designEvidence: {
        componentLibraries: [{ name: 'Tailwind CSS' }]
      }
    } as unknown as RepositoryContextSnapshotDto;

    const badges = extractRepoStackBadges(snapshot);
    expect(badges).toEqual(
      expect.arrayContaining([
        'Postgres CI',
        'Playwright CI',
        'TypeScript',
        'Automated Tests',
        'ESLint',
        '1 App(s)',
        '2 Package(s)',
        'Tailwind CSS'
      ])
    );
  });
});
