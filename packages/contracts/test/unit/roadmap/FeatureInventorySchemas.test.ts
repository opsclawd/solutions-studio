import { describe, expect, it } from 'vitest';
import {
  CreateFeatureRequestDtoSchema,
  ExtractedFeatureBatchDtoSchema,
  FeatureInventoryItemDtoSchema,
  FeatureSourcePriorityDtoSchema,
  ResolveFeatureOverlapRequestDtoSchema,
  StartFeatureExtractionRequestDtoSchema,
  TransitionFeatureLifecycleRequestDtoSchema
} from '../../../src/index.js';

describe('Roadmap feature inventory contract schemas', () => {
  it('validates StartFeatureExtractionRequestDtoSchema and defaults', () => {
    const parsed = StartFeatureExtractionRequestDtoSchema.parse({
      idempotencyKey: 'run-2026-04-01-1',
      sourceIds: ['SRC-1', 'SRC-2'],
      maxChunkBytes: 24000,
      forceReextract: false
    });
    expect(parsed.sourceIds).toEqual(['SRC-1', 'SRC-2']);
    expect(() => StartFeatureExtractionRequestDtoSchema.parse({ maxChunkBytes: 100 })).toThrow();
  });

  it('rejects ungrounded sourcePriority missing sourceExcerpt or evidenceRef', () => {
    expect(() =>
      FeatureSourcePriorityDtoSchema.parse({
        statedLabel: 'P1',
        sourceExcerpt: 'Priority: P1'
      })
    ).toThrow();

    expect(() =>
      FeatureSourcePriorityDtoSchema.parse({
        statedLabel: 'P1',
        evidenceRef: { sourceRevisionId: 'SREV-1', locator: 'L1' },
        sourceExcerpt: ''
      })
    ).toThrow();
  });

  it('validates CreateFeatureRequestDtoSchema and rejects oversized titles', () => {
    const valid = CreateFeatureRequestDtoSchema.parse({
      title: 'Manual feature',
      conciseOutcome: 'Allow founders to add features manually'
    });
    expect(valid.lifecycleState).toBe('proposed');
    expect(valid.confidence).toBe('high');

    expect(() =>
      CreateFeatureRequestDtoSchema.parse({
        title: 'x'.repeat(201),
        conciseOutcome: 'Too long'
      })
    ).toThrow();
  });

  it('validates ExtractedFeatureBatchDtoSchema and requires evidence per extracted feature', () => {
    const valid = ExtractedFeatureBatchDtoSchema.parse({
      features: [
        {
          title: 'CSV export',
          conciseOutcome: 'Export inventory to CSV',
          targetUsers: ['Founder'],
          proposedGroup: 'Reporting',
          sourcePriority: null,
          confidence: 'medium',
          unknowns: [],
          evidence: [
            {
              sourceRevisionId: 'SREV-1',
              locator: 'heading:Reporting:L4-L6',
              sourceWording: 'Export inventory to CSV'
            }
          ]
        }
      ],
      overlaps: [],
      warnings: []
    });
    expect(valid.features).toHaveLength(1);

    expect(() =>
      ExtractedFeatureBatchDtoSchema.parse({
        features: [
          {
            title: 'No evidence',
            conciseOutcome: 'Missing evidence',
            confidence: 'low',
            evidence: []
          }
        ]
      })
    ).toThrow();
  });

  it('validates lifecycle transition and overlap resolution request schemas', () => {
    expect(
      TransitionFeatureLifecycleRequestDtoSchema.parse({
        expectedVersion: 1,
        action: 'apply-pending-revision'
      }).action
    ).toBe('apply-pending-revision');

    expect(
      ResolveFeatureOverlapRequestDtoSchema.parse({
        status: 'merged',
        primaryFeatureId: 'FEAT-1',
        rationale: 'Keep FEAT-1 as canonical'
      }).status
    ).toBe('merged');

    expect(() =>
      FeatureInventoryItemDtoSchema.parse({
        id: 'FEAT-1',
        scope: { kind: 'product', productId: 'PROD-1' }
      })
    ).toThrow();
  });
});
