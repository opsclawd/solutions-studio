import { describe, expect, it } from 'vitest';
import {
  CreateBusinessGoalRequestSchema,
  CreateFeatureDependencyEdgeRequestSchema,
  DeferFeaturePriorityRequestSchema,
  OverrideFeaturePriorityOrderRequestSchema,
  RecordProductFounderDecisionRequestSchema,
  StartFeaturePrioritizationRequestSchema
} from '../../../src/roadmap/index.js';

describe('FeaturePrioritizationSchemas', () => {
  it('validates business goal creation requests', () => {
    const parsed = CreateBusinessGoalRequestSchema.parse({
      title: 'Increase enterprise onboarding conversion',
      description: 'Reduce friction in SSO and workspace setup.',
      targetOutcome: 'Pilot customers complete setup without manual support.',
      importance: 'primary',
      rank: 1,
      explicitConstraints: ['No breaking changes to legacy tokens']
    });
    expect(parsed.importance).toBe('primary');
    expect(parsed.rank).toBe(1);
  });

  it('rejects invalid rank or empty rationale on override/deferral', () => {
    expect(() =>
      OverrideFeaturePriorityOrderRequestSchema.parse({
        overrides: [
          {
            featureId: 'feat-1',
            priorityTier: 'must-have',
            proposedRank: 0,
            rationale: 'Invalid rank 0'
          }
        ]
      })
    ).toThrow();

    expect(() =>
      DeferFeaturePriorityRequestSchema.parse({
        rationale: '   '
      })
    ).toThrow();
  });

  it('validates dependency edge creation, prioritization start, and product decision requests', () => {
    expect(
      CreateFeatureDependencyEdgeRequestSchema.parse({
        prerequisiteFeatureId: 'feat-1',
        dependentFeatureId: 'feat-2',
        edgeType: 'hard-prerequisite',
        rationale: 'Auth is required before workspace RBAC.'
      }).edgeType
    ).toBe('hard-prerequisite');

    expect(
      StartFeaturePrioritizationRequestSchema.parse({
        forceRepropose: true
      }).forceRepropose
    ).toBe(true);

    expect(
      RecordProductFounderDecisionRequestSchema.parse({
        action: 'approve-recommended',
        rationale: 'Foundation first.'
      }).action
    ).toBe('approve-recommended');
  });
});
