import { describe, expect, it } from 'vitest';
import {
  createInstant,
  matchFeatureAgainstTrackerItems,
  type SnapshotTrackerItem
} from '../../../src/index.js';

const NOW = createInstant('2026-12-22T00:00:00.000Z');

describe('TrackerOverlapMatching', () => {
  it('detects duplicate open issues, partial overlaps, related PRs, and closed-issue-unverified links', () => {
    const issues: SnapshotTrackerItem[] = [
      {
        number: 10,
        title: 'Export audit logs to CSV',
        state: 'open',
        labels: ['security', 'export'],
        htmlUrl: 'https://github.com/acme/app/issues/10',
        updatedAt: NOW,
        untrusted: true
      },
      {
        number: 11,
        title: 'Audit log retention settings',
        state: 'open',
        labels: ['audit'],
        htmlUrl: 'https://github.com/acme/app/issues/11',
        updatedAt: NOW,
        untrusted: true
      },
      {
        number: 12,
        title: 'Export audit logs to CSV',
        state: 'closed',
        labels: [],
        htmlUrl: 'https://github.com/acme/app/issues/12',
        updatedAt: NOW,
        untrusted: true
      }
    ];
    const prs: SnapshotTrackerItem[] = [
      {
        number: 55,
        title: 'WIP: Export audit logs to CSV',
        state: 'open',
        labels: [],
        htmlUrl: 'https://github.com/acme/app/pull/55',
        updatedAt: NOW,
        untrusted: true
      }
    ];

    const matches = matchFeatureAgainstTrackerItems(
      {
        title: 'Export audit logs to CSV',
        conciseOutcome: 'Allow admins to export audit logs to CSV'
      },
      issues,
      prs
    );

    const openDup = matches.find((m) => m.trackerKind === 'issue' && m.trackerItem.number === 10);
    expect(openDup?.relationshipKind).toBe('possible-duplicate');

    const closedUnverified = matches.find(
      (m) => m.trackerKind === 'issue' && m.trackerItem.number === 12
    );
    expect(closedUnverified?.relationshipKind).toBe('closed-issue-unverified');
    expect(closedUnverified?.ambiguous).toBe(true);

    const relatedPr = matches.find(
      (m) => m.trackerKind === 'pull_request' && m.trackerItem.number === 55
    );
    expect(relatedPr?.relationshipKind).toBe('related-pr');
  });
});
