import { describe, expect, it } from 'vitest';
import {
  ArchivedSourceMutationError,
  InvalidSourceLocatorError,
  InvalidSourceSupersessionError,
  archiveSourceEntity,
  classifySourceRevisionStatus,
  createActorId,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createInstant,
  createRequirementId,
  createRequirementRevision,
  createRequirementRevisionId,
  createSource,
  createSourceId,
  createSourceRevisionId,
  diffSourceRevisions,
  evaluateContextSnapshotStaleness,
  evaluateSourceEvidenceStaleness,
  updateSourceMetadata,
  validateSourceLocatorSyntax
} from '../../src/index.js';

describe('SourceLineage domain invariants', () => {
  it('classifies ACTIVE, SUPERSEDED, and ARCHIVED source revisions deterministically', () => {
    const sourceId = createSourceId('SRC-1');
    const r1 = createSourceRevisionId('SRC-1-R1');
    const r2 = createSourceRevisionId('SRC-1-R2');

    const activeSource = createSource({
      id: sourceId,
      sourceType: 'knowledge-document',
      activeRevisionId: r2
    });
    expect(classifySourceRevisionStatus(activeSource, r2)).toBe('ACTIVE');
    expect(classifySourceRevisionStatus(activeSource, r1)).toBe('SUPERSEDED');

    const archivedSource = archiveSourceEntity(activeSource, {
      archivedBy: createActorId('operator-1'),
      archivedAt: createInstant('2026-06-01T12:00:00.000Z'),
      rationale: 'Superseded by new design system'
    });
    expect(archivedSource.lifecycleState).toBe('ARCHIVED');
    expect(classifySourceRevisionStatus(archivedSource, r2)).toBe('ARCHIVED');
    expect(classifySourceRevisionStatus(archivedSource, r1)).toBe('ARCHIVED');

    expect(() =>
      archiveSourceEntity(archivedSource, {
        archivedBy: createActorId('operator-1'),
        rationale: 'Already archived'
      })
    ).toThrow(ArchivedSourceMutationError);

    expect(() =>
      updateSourceMetadata(archivedSource, {
        title: 'Should fail'
      })
    ).toThrow(ArchivedSourceMutationError);
  });

  it('validates source locator syntax and rejects empty, untrimmed, or control-char locators', () => {
    expect(validateSourceLocatorSyntax('sec-1#p1')).toBe('sec-1#p1');
    expect(() => validateSourceLocatorSyntax('')).toThrow(InvalidSourceLocatorError);
    expect(() => validateSourceLocatorSyntax('  sec-1  ')).toThrow(InvalidSourceLocatorError);
    expect(() => validateSourceLocatorSyntax('sec-1\u0000')).toThrow(InvalidSourceLocatorError);
  });

  it('computes deterministic line and locator diffs between two revisions of the same source', () => {
    const sourceId = createSourceId('SRC-DIFF');
    const r1 = createSourceRevisionId('SRC-DIFF-R1');
    const r2 = createSourceRevisionId('SRC-DIFF-R2');

    const diff = diffSourceRevisions(
      {
        id: r1,
        sourceId,
        revision: 1,
        contentHash: 'hash-1',
        rawText: '# Intro\nLine A\nLine B\n# Old\nOld text',
        locatorIndex: [
          {
            locator: createEvidenceLocator('intro#p1'),
            headingPath: 'Intro',
            blockLabel: 'p1',
            text: 'Line A\nLine B',
            startLine: 2,
            endLine: 3
          },
          {
            locator: createEvidenceLocator('old#p1'),
            headingPath: 'Old',
            blockLabel: 'p1',
            text: 'Old text',
            startLine: 5,
            endLine: 5
          }
        ]
      },
      {
        id: r2,
        sourceId,
        revision: 2,
        contentHash: 'hash-2',
        rawText: '# Intro\nLine A\nLine B updated\n# New\nNew text',
        locatorIndex: [
          {
            locator: createEvidenceLocator('intro#p1'),
            headingPath: 'Intro',
            blockLabel: 'p1',
            text: 'Line A\nLine B updated',
            startLine: 2,
            endLine: 3
          },
          {
            locator: createEvidenceLocator('new#p1'),
            headingPath: 'New',
            blockLabel: 'p1',
            text: 'New text',
            startLine: 5,
            endLine: 5
          }
        ]
      }
    );

    expect(diff.identicalContent).toBe(false);
    expect(diff.addedLineCount).toBe(3);
    expect(diff.removedLineCount).toBe(3);
    expect(diff.hunks.length).toBeGreaterThan(0);
    expect(diff.addedLocators.map((l) => l.locator)).toEqual(['new#p1']);
    expect(diff.removedLocators.map((l) => l.locator)).toEqual(['old#p1']);
    expect(diff.changedLocators.map((l) => l.locator)).toEqual(['intro#p1']);
    expect(diff.unchangedLocatorCount).toBe(0);

    expect(() =>
      diffSourceRevisions(
        {
          id: r1,
          sourceId: createSourceId('SRC-A'),
          revision: 1,
          contentHash: 'h1',
          rawText: 'a',
          locatorIndex: []
        },
        {
          id: r2,
          sourceId: createSourceId('SRC-B'),
          revision: 2,
          contentHash: 'h2',
          rawText: 'b',
          locatorIndex: []
        }
      )
    ).toThrow(InvalidSourceSupersessionError);
  });

  it('evaluates non-destructive staleness for requirement revisions, findings, and design sources', () => {
    const designSourceId = createSourceId('SRC-DESIGN');
    const r1 = createSourceRevisionId('SRC-DESIGN-R1');
    const r2 = createSourceRevisionId('SRC-DESIGN-R2');
    const loc1 = createEvidenceLocator('tokens#p1');

    const reqRev = createRequirementRevision({
      id: createRequirementRevisionId('REQ-1-R1'),
      requirementId: createRequirementId('REQ-1'),
      revision: 1,
      statement: 'Primary buttons must use design token color-primary.',
      category: 'business-rule',
      origin: 'EXPLICIT',
      evidence: [createEvidenceReference(r1, loc1)]
    });

    const report = evaluateSourceEvidenceStaleness({
      requirementRevisions: [reqRev],
      findings: [
        {
          id: createFindingId('FND-1'),
          evidence: [createEvidenceReference(r1, loc1)]
        }
      ],
      resolveRevision: (revId) =>
        revId === r1
          ? {
              source: {
                id: designSourceId,
                title: 'DESIGN.md',
                sourceType: 'design-system',
                category: 'design',
                lifecycleState: 'ACTIVE',
                activeRevisionId: r2
              },
              referencedRevision: {
                id: r1,
                sourceId: designSourceId,
                revision: 1,
                contentHash: 'h1'
              },
              activeRevision: { id: r2, revision: 2, contentHash: 'h2' }
            }
          : undefined
    });

    expect(report.isStale).toBe(true);
    expect(report.staleReferenceCount).toBe(2);
    expect(report.staleInputs).toHaveLength(1);
    expect(report.staleInputs[0]).toMatchObject({
      sourceId: designSourceId,
      sourceType: 'design-system',
      sourceCategory: 'design',
      referencedRevisionId: r1,
      activeRevisionId: r2,
      cause: 'SOURCE_REVISION_SUPERSEDED',
      affectedRequirementRevisionIds: ['REQ-1-R1'],
      affectedFindingIds: ['FND-1'],
      affectedLocators: ['tokens#p1']
    });

    const ctxReport = evaluateContextSnapshotStaleness([r1], (revId) =>
      revId === r1
        ? {
            source: {
              id: designSourceId,
              title: 'DESIGN.md',
              sourceType: 'design-package',
              category: 'design',
              lifecycleState: 'ARCHIVED',
              activeRevisionId: r2
            },
            referencedRevision: {
              id: r1,
              sourceId: designSourceId,
              revision: 1,
              contentHash: 'h1'
            },
            activeRevision: { id: r2, revision: 2, contentHash: 'h2' }
          }
        : undefined
    );
    expect(ctxReport.isStale).toBe(true);
    expect(ctxReport.staleInputs[0]?.cause).toBe('SOURCE_ARCHIVED');
  });
});
