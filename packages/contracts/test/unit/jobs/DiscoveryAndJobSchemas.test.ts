import { describe, expect, it } from 'vitest';
import {
  CancelBackgroundJobRequestDtoSchema,
  ResumeBackgroundJobRequestDtoSchema,
  StartDiscoverySessionRequestDtoSchema
} from '../../../src/index.js';

describe('Discovery and Job contracts', () => {
  it('validates StartDiscoverySessionRequestDtoSchema', () => {
    const valid = StartDiscoverySessionRequestDtoSchema.parse({
      title: 'Billing Discovery',
      featureIntentSummary: 'Explore Stripe usage billing',
      idempotencyKey: 'req-123:abc'
    });
    expect(valid.title).toBe('Billing Discovery');

    expect(() =>
      StartDiscoverySessionRequestDtoSchema.parse({
        title: 'Test',
        featureIntentSummary: 'Test',
        idempotencyKey: 'invalid key with spaces'
      })
    ).toThrow();
  });

  it('validates Cancel and Resume request schemas', () => {
    expect(CancelBackgroundJobRequestDtoSchema.parse({ reason: 'User cancelled' }).reason).toBe(
      'User cancelled'
    );
    expect(() => ResumeBackgroundJobRequestDtoSchema.parse({ rationale: '   ' })).toThrow();
    expect(
      ResumeBackgroundJobRequestDtoSchema.parse({
        rationale: 'Approved by founder',
        decisionRef: 'dec-1'
      }).decisionRef
    ).toBe('dec-1');
  });
});
