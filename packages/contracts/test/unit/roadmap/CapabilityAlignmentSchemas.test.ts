import { describe, expect, it } from 'vitest';
import {
  GetFeatureAlignmentQueryDtoSchema,
  JobRoadmapConfigDtoSchema,
  ListTrackerOverlapsQueryDtoSchema,
  ProposedAlignmentBatchDtoSchema,
  ResolveTrackerOverlapRequestDtoSchema,
  ReviewFeatureAlignmentRequestDtoSchema,
  StartCapabilityAlignmentRequestDtoSchema
} from '../../../src/index.js';

describe('Capability and backlog alignment contract schemas', () => {
  it('validates StartCapabilityAlignmentRequestDtoSchema and JobRoadmapConfigDtoSchema', () => {
    const req = StartCapabilityAlignmentRequestDtoSchema.parse({
      repositoryId: 'REPO-1',
      featureIds: ['FEAT-1'],
      forceRealign: true,
      idempotencyKey: 'align-1'
    });
    expect(req.repositoryId).toBe('REPO-1');

    const config = JobRoadmapConfigDtoSchema.parse({
      operation: 'capability-backlog-alignment',
      repositoryId: 'REPO-1',
      forceRealign: false
    });
    expect(config.operation).toBe('capability-backlog-alignment');
  });

  it('validates disambiguation selectors and boolean query coercion', () => {
    const getQuery = GetFeatureAlignmentQueryDtoSchema.parse({
      repositoryId: 'REPO-2',
      alignmentId: 'ALN-2'
    });
    expect(getQuery.repositoryId).toBe('REPO-2');

    const overlapsQuery = ListTrackerOverlapsQueryDtoSchema.parse({
      repositoryId: 'REPO-2',
      ambiguous: 'true'
    });
    expect(overlapsQuery.ambiguous).toBe(true);
  });

  it('validates ReviewFeatureAlignmentRequestDtoSchema and ResolveTrackerOverlapRequestDtoSchema', () => {
    const overrideReq = ReviewFeatureAlignmentRequestDtoSchema.parse({
      action: 'override',
      repositoryId: 'REPO-1',
      classification: 'partial',
      rationale: 'Founder confirmed partial status',
      gaps: ['Missing webhook retries'],
      suggestedDelta: 'Add exponential backoff retries'
    });
    expect(overrideReq.action).toBe('override');

    const resolveReq = ResolveTrackerOverlapRequestDtoSchema.parse({
      resolution: 'confirmed-overlap',
      rationale: 'Matches open issue #42'
    });
    expect(resolveReq.resolution).toBe('confirmed-overlap');
  });

  it('validates ProposedAlignmentBatchDtoSchema', () => {
    const parsed = ProposedAlignmentBatchDtoSchema.parse({
      alignments: [
        {
          featureId: 'FEAT-1',
          classification: 'implemented',
          confidence: 'high',
          rationale: 'Implemented in src/auth.ts',
          citations: [{ kind: 'file', path: 'src/auth.ts' }]
        }
      ]
    });
    expect(parsed.alignments).toHaveLength(1);
  });
});
