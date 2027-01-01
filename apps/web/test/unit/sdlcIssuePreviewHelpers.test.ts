import { describe, expect, it } from 'vitest';
import type { PreviewSdlcGitHubIssuesResponseDto } from '@solutions-studio/contracts';
import { classifySdlcPreviewBlockers } from '../../src/features/epic/state/sdlcIssuePreviewHelpers';

const DIGEST = 'a'.repeat(64);

function makePreview(
  issues: PreviewSdlcGitHubIssuesResponseDto['issues'],
  blockers: PreviewSdlcGitHubIssuesResponseDto['blockers']
): PreviewSdlcGitHubIssuesResponseDto {
  return {
    rendererVersion: 'sdlc-github-issue/v1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    candidateVersion: 1,
    candidateDigest: DIGEST,
    targetContainer: 'acme/app',
    isRenderableForExport: blockers.length === 0,
    disclosurePreviewDigest: DIGEST,
    issues,
    blockers
  };
}

function makeIssue(
  storyId: string,
  overrides: Partial<PreviewSdlcGitHubIssuesResponseDto['issues'][number]> = {}
): PreviewSdlcGitHubIssuesResponseDto['issues'][number] {
  return {
    rendererVersion: 'sdlc-github-issue/v1',
    storyId,
    title: `Story ${storyId}`,
    body: `# Story ${storyId}`,
    renderedContentHash: DIGEST,
    targetContainer: 'acme/app',
    mappedDependencyIssueNumbers: [],
    unmappedPrerequisiteStoryIds: [],
    hasVisualCriteria: false,
    isRenderableForExport: true,
    blockers: [],
    privacyPreview: {
      includedSections: [],
      approvedSourceExcerptIds: [],
      sourceProvenanceIds: [],
      verifiedExternalDesignRefs: [],
      excludedRawPrivateSourcesCount: 0,
      secretFindings: []
    },
    ...overrides
  };
}

describe('classifySdlcPreviewBlockers (#243)', () => {
  it('classifies in-batch UNMAPPED_PREREQUISITE_ISSUE as ready-batch-order rather than blocked', () => {
    const inBatchBlocker = {
      code: 'UNMAPPED_PREREQUISITE_ISSUE',
      message: 'Prerequisite story STORY-1 does not have a mapped GitHub issue number',
      refId: 'STORY-1'
    };
    const preview = makePreview(
      [
        makeIssue('STORY-1'),
        makeIssue('STORY-2', {
          unmappedPrerequisiteStoryIds: ['STORY-1'],
          isRenderableForExport: false,
          blockers: [inBatchBlocker]
        })
      ],
      [inBatchBlocker]
    );

    const classified = classifySdlcPreviewBlockers(preview);
    expect(classified.overallStatus).toBe('ready-batch-order');
    expect(classified.trueBlockers).toEqual([]);
    expect(classified.inBatchPrerequisiteIds).toEqual(['STORY-1']);
    expect(classified.byStoryId['STORY-2']?.trueBlockers).toEqual([]);
    expect(classified.byStoryId['STORY-2']?.inBatchPrerequisiteIds).toEqual(['STORY-1']);
  });

  it('keeps external UNMAPPED_PREREQUISITE_ISSUE and UNSEEDED_GREENFIELD_TARGET as true blockers', () => {
    const externalBlocker = {
      code: 'UNMAPPED_PREREQUISITE_ISSUE',
      message: 'Prerequisite story STORY-EXTERNAL does not have a mapped GitHub issue number',
      refId: 'STORY-EXTERNAL'
    };
    const unseededBlocker = {
      code: 'UNSEEDED_GREENFIELD_TARGET',
      message: 'Target repository is not seeded'
    };
    const preview = makePreview(
      [
        makeIssue('STORY-1', {
          unmappedPrerequisiteStoryIds: ['STORY-EXTERNAL'],
          isRenderableForExport: false,
          blockers: [externalBlocker, unseededBlocker]
        })
      ],
      [externalBlocker, unseededBlocker]
    );

    const classified = classifySdlcPreviewBlockers(preview);
    expect(classified.overallStatus).toBe('blocked');
    expect(classified.trueBlockers).toHaveLength(2);
    expect(classified.inBatchPrerequisiteIds).toEqual([]);
    expect(classified.byStoryId['STORY-1']?.externalUnmappedPrerequisiteIds).toEqual([
      'STORY-EXTERNAL'
    ]);
  });
});
