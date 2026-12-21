import { describe, expect, it } from 'vitest';
import {
  assertNonLegacyJobScope,
  assertValidJobTransition,
  canCancelJob,
  canResumeJob,
  computeJobProgressPercent,
  createActorId,
  createBackgroundJob,
  createBackgroundJobId,
  createContextManifestId,
  createIdempotencyKey,
  createInstant,
  createJobAttemptId,
  createJobInputManifest,
  createJobStageCheckpoint,
  createProductScope,
  InvalidJobCheckpointError,
  InvalidJobInputManifestError,
  InvalidJobStateTransitionError,
  isTerminalJobStatus,
  LEGACY_PRODUCT_SCOPE,
  LegacyScopeAssignmentError
} from '../../../src/index.js';

const VALID_SHA256 = 'a'.repeat(64);
const VALID_SCOPE = createProductScope('prod-1');
const ACTOR = createActorId('founder-1');
const NOW = createInstant('2026-12-21T10:00:00.000Z');

describe('BackgroundJob domain', () => {
  it('validates IDs and idempotency keys', () => {
    expect(createBackgroundJobId('job-1')).toBe('job-1');
    expect(createJobAttemptId('att-1')).toBe('att-1');
    expect(createIdempotencyKey('idem_key-1:abc.2')).toBe('idem_key-1:abc.2');
    expect(() => createIdempotencyKey('bad key with spaces')).toThrow();
    expect(() => createIdempotencyKey('x'.repeat(129))).toThrow();
    expect(() => createBackgroundJobId('bad\u0000id')).toThrow();
  });

  it('rejects legacy scope on job and input manifest creation', () => {
    expect(() => assertNonLegacyJobScope(LEGACY_PRODUCT_SCOPE)).toThrow(LegacyScopeAssignmentError);
    expect(() =>
      createJobInputManifest({
        operationType: 'discovery',
        scope: LEGACY_PRODUCT_SCOPE,
        inputDigest: VALID_SHA256,
        parametersSummary: 'test'
      })
    ).toThrow(LegacyScopeAssignmentError);
  });

  it('enforces valid and invalid job state transitions', () => {
    assertValidJobTransition('job-1', 'queued', 'running');
    assertValidJobTransition('job-1', 'queued', 'cancelled');
    assertValidJobTransition('job-1', 'running', 'waiting-for-decision');
    assertValidJobTransition('job-1', 'running', 'succeeded');
    assertValidJobTransition('job-1', 'running', 'queued');
    assertValidJobTransition('job-1', 'running', 'failed');
    assertValidJobTransition('job-1', 'running', 'cancelled');
    assertValidJobTransition('job-1', 'waiting-for-decision', 'queued');
    assertValidJobTransition('job-1', 'waiting-for-decision', 'cancelled');
    assertValidJobTransition('job-1', 'failed', 'queued');

    expect(() => assertValidJobTransition('job-1', 'succeeded', 'queued')).toThrow(
      InvalidJobStateTransitionError
    );
    expect(() => assertValidJobTransition('job-1', 'cancelled', 'running')).toThrow(
      InvalidJobStateTransitionError
    );
    expect(() => assertValidJobTransition('job-1', 'queued', 'succeeded')).toThrow(
      InvalidJobStateTransitionError
    );

    expect(isTerminalJobStatus('succeeded')).toBe(true);
    expect(isTerminalJobStatus('cancelled')).toBe(true);
    expect(isTerminalJobStatus('failed')).toBe(false);
    expect(canCancelJob('queued')).toBe(true);
    expect(canCancelJob('running')).toBe(true);
    expect(canCancelJob('waiting-for-decision')).toBe(true);
    expect(canCancelJob('failed')).toBe(false);
    expect(canResumeJob('waiting-for-decision')).toBe(true);
    expect(canResumeJob('failed')).toBe(true);
    expect(canResumeJob('succeeded')).toBe(false);
  });

  it('creates valid input manifest, checkpoint, and background job', () => {
    const manifest = createJobInputManifest({
      operationType: 'discovery',
      scope: VALID_SCOPE,
      contextManifestId: createContextManifestId('cm-1'),
      contextManifestHash: VALID_SHA256,
      inputDigest: VALID_SHA256,
      parametersSummary: 'title=Billing Discovery'
    });

    const job = createBackgroundJob({
      id: createBackgroundJobId('job-1'),
      kind: 'discovery',
      scope: VALID_SCOPE,
      idempotencyKey: createIdempotencyKey('idem-1'),
      inputManifest: manifest,
      totalStages: 3,
      createdBy: ACTOR,
      createdAt: NOW
    });

    expect(job.status).toBe('queued');
    expect(job.attemptCount).toBe(0);
    expect(job.maxAttempts).toBe(3);
    expect(job.version).toBe(1);
    expect(computeJobProgressPercent(2, 3)).toBe(67);

    const checkpoint = createJobStageCheckpoint({
      stageKey: 'validate-scope-and-inputs',
      stageOrder: 0,
      status: 'completed',
      attemptId: createJobAttemptId('att-1'),
      committedAt: NOW,
      outputDigest: VALID_SHA256,
      resultRefs: [{ kind: 'context-manifest', id: 'cm-1' }],
      summary: 'Scope verified'
    });
    expect(checkpoint.stageKey).toBe('validate-scope-and-inputs');
  });

  it('rejects malformed digests and invalid attempt bounds', () => {
    expect(() =>
      createJobInputManifest({
        operationType: 'discovery',
        scope: VALID_SCOPE,
        inputDigest: 'not-a-sha256',
        parametersSummary: 'x'
      })
    ).toThrow(InvalidJobInputManifestError);

    expect(() =>
      createJobStageCheckpoint({
        stageKey: 's1',
        stageOrder: -1,
        status: 'completed',
        attemptId: createJobAttemptId('att-1'),
        committedAt: NOW,
        outputDigest: VALID_SHA256,
        resultRefs: [],
        summary: 'bad'
      })
    ).toThrow(InvalidJobCheckpointError);
  });
});
