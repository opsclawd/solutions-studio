import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createDiscoverySession,
  createDiscoverySessionId,
  createInstant,
  createJobInputManifest,
  createProductScope,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError,
  syncDiscoverySessionWithJob
} from '../../../src/index.js';

const VALID_SHA256 = 'b'.repeat(64);
const SCOPE = createProductScope('prod-1');
const ACTOR = createActorId('founder-1');
const NOW = createInstant('2026-12-21T10:00:00.000Z');

describe('DiscoverySession domain', () => {
  it('enforces non-legacy scope and valid fields', () => {
    expect(() =>
      createDiscoverySession({
        id: createDiscoverySessionId('ds-1'),
        scope: LEGACY_PRODUCT_SCOPE,
        title: 'Test',
        featureIntentSummary: 'Intent',
        featureIntentDigest: VALID_SHA256,
        createdBy: ACTOR,
        createdAt: NOW
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('synchronizes discovery session status and result refs with job transitions', () => {
    const sessionId = createDiscoverySessionId('ds-1');
    const jobId = createBackgroundJobId('job-1');
    const manifest = createJobInputManifest({
      operationType: 'discovery',
      scope: SCOPE,
      sessionId,
      inputDigest: VALID_SHA256,
      parametersSummary: 'title=Auth'
    });
    const job = createBackgroundJob({
      id: jobId,
      kind: 'discovery',
      scope: SCOPE,
      sessionId,
      inputManifest: manifest,
      totalStages: 3,
      createdBy: ACTOR,
      createdAt: NOW
    });

    const session = createDiscoverySession({
      id: sessionId,
      scope: SCOPE,
      title: 'Auth Discovery',
      featureIntentSummary: 'Explore OAuth login options',
      featureIntentDigest: VALID_SHA256,
      latestJobId: jobId,
      createdBy: ACTOR,
      createdAt: NOW
    });

    const waitingJob = {
      ...job,
      status: 'waiting-for-decision' as const,
      waitingReason: 'Needs founder approval',
      resultRefs: [{ kind: 'decision-batch' as const, id: 'db-1' }],
      updatedAt: createInstant('2026-12-21T10:01:00.000Z')
    };

    const syncedWaiting = syncDiscoverySessionWithJob(session, waitingJob);
    expect(syncedWaiting.status).toBe('waiting-for-decision');
    expect(syncedWaiting.waitingDecisionSummary?.reason).toBe('Needs founder approval');
    expect(syncedWaiting.resultRefs).toHaveLength(1);
    expect(syncedWaiting.version).toBe(2);

    const succeededJob = {
      ...waitingJob,
      status: 'succeeded' as const,
      waitingReason: undefined,
      resultRefs: [
        { kind: 'decision-batch' as const, id: 'db-1' },
        { kind: 'discovery-session' as const, id: sessionId }
      ],
      updatedAt: createInstant('2026-12-21T10:02:00.000Z')
    };

    const syncedCompleted = syncDiscoverySessionWithJob(syncedWaiting, succeededJob);
    expect(syncedCompleted.status).toBe('completed');
    expect(syncedCompleted.waitingDecisionSummary).toBeUndefined();
    expect(syncedCompleted.resultRefs).toHaveLength(2);
  });
});
