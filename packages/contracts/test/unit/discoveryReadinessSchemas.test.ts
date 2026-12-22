import { describe, expect, it } from 'vitest';
import {
  FreezeDiscoveryBaselineRequestDtoSchema,
  ReopenDiscoveryScopeRequestDtoSchema
} from '../../src/discovery/schemas.js';

const DIGEST = 'a'.repeat(64);

describe('Discovery readiness & freeze/reopen schemas', () => {
  it('requires confirmExactBaselineInput=true and valid expectedReadinessDigest on freeze', () => {
    const valid = FreezeDiscoveryBaselineRequestDtoSchema.safeParse({
      expectedReadinessDigest: DIGEST,
      confirmExactBaselineInput: true
    });
    expect(valid.success).toBe(true);

    const unconfirmed = FreezeDiscoveryBaselineRequestDtoSchema.safeParse({
      expectedReadinessDigest: DIGEST,
      confirmExactBaselineInput: false
    });
    expect(unconfirmed.success).toBe(false);

    const badDigest = FreezeDiscoveryBaselineRequestDtoSchema.safeParse({
      expectedReadinessDigest: 'not-a-sha256',
      confirmExactBaselineInput: true
    });
    expect(badDigest.success).toBe(false);
  });

  it('validates reopen scope request rationale', () => {
    const valid = ReopenDiscoveryScopeRequestDtoSchema.safeParse({
      rationale: 'Add SSO requirement before successor baseline',
      featureIntent: 'Support OIDC SSO login',
      pauseForDecisions: true,
      idempotencyKey: 'reopen-1'
    });
    expect(valid.success).toBe(true);

    const missingRationale = ReopenDiscoveryScopeRequestDtoSchema.safeParse({
      rationale: '   '
    });
    expect(missingRationale.success).toBe(false);
  });
});
