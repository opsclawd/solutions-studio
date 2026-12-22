import type { SnapshotTrackerItem } from '../product/RepositoryContextSnapshot.js';
import type { TrackerOverlapKind } from './CapabilityBacklogAlignment.js';
import {
  computeCharNgramJaccardSimilarity,
  computeTokenJaccardSimilarity,
  normalizeFeatureText
} from './FeatureDeduplication.js';

export const TRACKER_DUPLICATE_SIMILARITY_THRESHOLD = 0.72;
export const TRACKER_CLEAR_DUPLICATE_THRESHOLD = 0.88;
export const TRACKER_PARTIAL_SIMILARITY_THRESHOLD = 0.35;

export interface TrackerOverlapCandidateInput {
  readonly title: string;
  readonly conciseOutcome: string;
}

export interface DeterministicTrackerMatch {
  readonly trackerKind: 'issue' | 'pull_request';
  readonly trackerItem: SnapshotTrackerItem;
  readonly relationshipKind: TrackerOverlapKind;
  readonly similarityScore: number;
  readonly ambiguous: boolean;
  readonly rationale: string;
}

function computeFeatureToTrackerSimilarity(
  feature: TrackerOverlapCandidateInput,
  item: SnapshotTrackerItem
): number {
  const normFeatureTitle = normalizeFeatureText(feature.title);
  const normItemTitle = normalizeFeatureText(item.title);
  if (normFeatureTitle.length > 0 && normFeatureTitle === normItemTitle) {
    return 1;
  }

  const titleTokenSim = computeTokenJaccardSimilarity(feature.title, item.title);
  const titleNgramSim = computeCharNgramJaccardSimilarity(feature.title, item.title);
  const featureFull = `${feature.title} ${feature.conciseOutcome}`;
  const itemFull = `${item.title} ${item.labels.join(' ')}`;
  const fullTokenSim = computeTokenJaccardSimilarity(featureFull, itemFull);

  const weighted = titleTokenSim * 0.5 + titleNgramSim * 0.25 + fullTokenSim * 0.25;
  return Number(Math.min(1, Math.max(0, weighted)).toFixed(4));
}

function classifyTrackerMatch(
  trackerKind: 'issue' | 'pull_request',
  item: SnapshotTrackerItem,
  similarityScore: number
): {
  readonly relationshipKind: TrackerOverlapKind;
  readonly ambiguous: boolean;
  readonly rationale: string;
} | null {
  if (similarityScore < TRACKER_PARTIAL_SIMILARITY_THRESHOLD) {
    return null;
  }

  const isClosed = item.state.toLowerCase() === 'closed';

  if (trackerKind === 'issue' && isClosed) {
    return {
      relationshipKind: 'closed-issue-unverified',
      ambiguous: true,
      rationale: `Closed issue #${item.number} ('${item.title}') matches feature wording (score ${similarityScore.toFixed(2)}); issue closure alone does not prove implementation.`
    };
  }

  if (trackerKind === 'pull_request') {
    return {
      relationshipKind: 'related-pr',
      ambiguous: similarityScore < TRACKER_CLEAR_DUPLICATE_THRESHOLD,
      rationale: `Pull request #${item.number} ('${item.title}', state=${item.state}) overlaps feature wording (score ${similarityScore.toFixed(2)}).`
    };
  }

  if (similarityScore >= TRACKER_DUPLICATE_SIMILARITY_THRESHOLD) {
    return {
      relationshipKind: 'possible-duplicate',
      ambiguous: similarityScore < TRACKER_CLEAR_DUPLICATE_THRESHOLD,
      rationale: `Open issue #${item.number} ('${item.title}') closely matches feature wording (score ${similarityScore.toFixed(2)}).`
    };
  }

  return {
    relationshipKind: 'partial-overlap',
    ambiguous: true,
    rationale: `Open issue #${item.number} ('${item.title}') partially overlaps feature wording (score ${similarityScore.toFixed(2)}); review before creating duplicate work.`
  };
}

export function matchFeatureAgainstTrackerItems(
  feature: TrackerOverlapCandidateInput,
  issues: readonly SnapshotTrackerItem[],
  pullRequests: readonly SnapshotTrackerItem[]
): readonly DeterministicTrackerMatch[] {
  const matches: DeterministicTrackerMatch[] = [];

  for (const item of issues) {
    const score = computeFeatureToTrackerSimilarity(feature, item);
    const classified = classifyTrackerMatch('issue', item, score);
    if (classified) {
      matches.push(
        Object.freeze({
          trackerKind: 'issue',
          trackerItem: item,
          relationshipKind: classified.relationshipKind,
          similarityScore: score,
          ambiguous: classified.ambiguous,
          rationale: classified.rationale
        })
      );
    }
  }

  for (const item of pullRequests) {
    const score = computeFeatureToTrackerSimilarity(feature, item);
    const classified = classifyTrackerMatch('pull_request', item, score);
    if (classified) {
      matches.push(
        Object.freeze({
          trackerKind: 'pull_request',
          trackerItem: item,
          relationshipKind: classified.relationshipKind,
          similarityScore: score,
          ambiguous: classified.ambiguous,
          rationale: classified.rationale
        })
      );
    }
  }

  matches.sort((a, b) => b.similarityScore - a.similarityScore);
  return Object.freeze(matches);
}
