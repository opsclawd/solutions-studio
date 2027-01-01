import type { PreviewSdlcGitHubIssuesResponseDto } from '@solutions-studio/contracts';

export type SdlcPreviewBlocker = PreviewSdlcGitHubIssuesResponseDto['blockers'][number];

export interface ClassifiedIssueBlockers {
  readonly trueBlockers: readonly SdlcPreviewBlocker[];
  readonly inBatchPrerequisiteIds: readonly string[];
  readonly externalUnmappedPrerequisiteIds: readonly string[];
}

export interface ClassifiedSdlcPreview {
  readonly overallStatus: 'blocked' | 'ready-batch-order' | 'ready';
  readonly trueBlockers: readonly SdlcPreviewBlocker[];
  readonly inBatchPrerequisiteIds: readonly string[];
  readonly byStoryId: Readonly<Record<string, ClassifiedIssueBlockers>>;
}

/**
 * Matches ExportBacklogUseCase's topological resolution rule:
 * UNMAPPED_PREREQUISITE_ISSUE whose refId belongs to the current export batch
 * is resolved automatically in topological creation order during export.
 */
export function isInBatchPrerequisiteBlocker(
  blocker: SdlcPreviewBlocker,
  batchStoryIds: ReadonlySet<string>
): boolean {
  return (
    blocker.code === 'UNMAPPED_PREREQUISITE_ISSUE' &&
    Boolean(blocker.refId) &&
    batchStoryIds.has(blocker.refId!)
  );
}

/**
 * Classifies standalone SDLC GitHub issue preview blockers into true blockers
 * versus informational in-batch prerequisite ordering notices.
 */
export function classifySdlcPreviewBlockers(
  preview: PreviewSdlcGitHubIssuesResponseDto
): ClassifiedSdlcPreview {
  const batchStoryIds = new Set(preview.issues.map((i) => i.storyId));

  const setTrueBlockers: SdlcPreviewBlocker[] = [];
  const inBatchIdSet = new Set<string>();

  for (const blocker of preview.blockers) {
    if (isInBatchPrerequisiteBlocker(blocker, batchStoryIds)) {
      inBatchIdSet.add(blocker.refId!);
    } else {
      setTrueBlockers.push(blocker);
    }
  }

  const byStoryId: Record<string, ClassifiedIssueBlockers> = {};
  for (const issue of preview.issues) {
    const issueTrueBlockers: SdlcPreviewBlocker[] = [];
    const issueInBatchIds: string[] = [];
    const seenInBatch = new Set<string>();

    for (const blocker of issue.blockers) {
      if (isInBatchPrerequisiteBlocker(blocker, batchStoryIds)) {
        if (!seenInBatch.has(blocker.refId!)) {
          seenInBatch.add(blocker.refId!);
          issueInBatchIds.push(blocker.refId!);
        }
        inBatchIdSet.add(blocker.refId!);
      } else {
        issueTrueBlockers.push(blocker);
      }
    }

    const externalUnmappedPrerequisiteIds = issue.unmappedPrerequisiteStoryIds.filter(
      (id) => !batchStoryIds.has(id)
    );

    byStoryId[issue.storyId] = {
      trueBlockers: issueTrueBlockers,
      inBatchPrerequisiteIds: issueInBatchIds,
      externalUnmappedPrerequisiteIds
    };
  }

  const totalTrueBlockers =
    setTrueBlockers.length > 0
      ? setTrueBlockers
      : preview.issues.flatMap((i) => byStoryId[i.storyId]?.trueBlockers ?? []);

  const inBatchPrerequisiteIds = Array.from(inBatchIdSet);
  const overallStatus: ClassifiedSdlcPreview['overallStatus'] =
    totalTrueBlockers.length > 0
      ? 'blocked'
      : inBatchPrerequisiteIds.length > 0
        ? 'ready-batch-order'
        : 'ready';

  return {
    overallStatus,
    trueBlockers: totalTrueBlockers,
    inBatchPrerequisiteIds,
    byStoryId
  };
}
