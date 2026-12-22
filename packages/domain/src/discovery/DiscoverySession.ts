import type { ActorId, Instant, SourceId, SourceRevisionId } from '../requirements/ids.js';
import type { ContextManifestId } from '../product/ids.js';
import type { PlanningScope } from '../product/Scope.js';
import { DomainError } from '../requirements/errors.js';
import type { BackgroundJobId } from '../jobs/ids.js';
import type { BackgroundJob, JobResultReference } from '../jobs/BackgroundJob.js';
import { assertNonLegacyJobScope } from '../jobs/BackgroundJob.js';
import type { DiscoverySessionId } from './ids.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;

export const DISCOVERY_SESSION_STATUSES = [
  'active',
  'waiting-for-decision',
  'completed',
  'failed',
  'cancelled',
  'archived'
] as const;
export type DiscoverySessionStatus = (typeof DISCOVERY_SESSION_STATUSES)[number];

export const MAX_DISCOVERY_TITLE_LENGTH = 200;
export const MAX_DISCOVERY_INTENT_SUMMARY_LENGTH = 2000;

export interface WaitingDecisionSummary {
  readonly jobId: BackgroundJobId;
  readonly reason: string;
  readonly decisionRefs: readonly JobResultReference[];
  readonly pausedAt: Instant;
}

export interface DiscoverySession {
  readonly id: DiscoverySessionId;
  readonly scope: PlanningScope;
  readonly title: string;
  readonly featureIntentSummary: string;
  readonly featureIntentDigest: string;
  readonly featureIntentSourceId?: SourceId;
  readonly featureIntentSourceRevisionId?: SourceRevisionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly status: DiscoverySessionStatus;
  readonly latestJobId?: BackgroundJobId;
  readonly jobIds: readonly BackgroundJobId[];
  readonly resultRefs: readonly JobResultReference[];
  readonly waitingDecisionSummary?: WaitingDecisionSummary;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly version: number;
}

export function createDiscoverySession(input: {
  readonly id: DiscoverySessionId;
  readonly scope: PlanningScope;
  readonly title: string;
  readonly featureIntentSummary: string;
  readonly featureIntentDigest: string;
  readonly featureIntentSourceId?: SourceId;
  readonly featureIntentSourceRevisionId?: SourceRevisionId;
  readonly contextManifestId?: ContextManifestId;
  readonly contextManifestHash?: string;
  readonly latestJobId?: BackgroundJobId;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
}): DiscoverySession {
  const scope = assertNonLegacyJobScope(input.scope);

  const title = input.title.trim();
  if (!title) {
    throw new DomainError('Discovery session title must be non-empty');
  }
  if (title.length > MAX_DISCOVERY_TITLE_LENGTH) {
    throw new DomainError(
      `Discovery session title must not exceed ${MAX_DISCOVERY_TITLE_LENGTH} characters`
    );
  }

  const featureIntentSummary = input.featureIntentSummary.trim();
  if (!featureIntentSummary) {
    throw new DomainError('Discovery session featureIntentSummary must be non-empty');
  }
  if (featureIntentSummary.length > MAX_DISCOVERY_INTENT_SUMMARY_LENGTH) {
    throw new DomainError(
      `Discovery session featureIntentSummary must not exceed ${MAX_DISCOVERY_INTENT_SUMMARY_LENGTH} characters`
    );
  }

  if (!SHA256_LOWERCASE_REGEX.test(input.featureIntentDigest)) {
    throw new DomainError(
      'Discovery session featureIntentDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  if (
    (input.contextManifestId && !input.contextManifestHash) ||
    (!input.contextManifestId && input.contextManifestHash)
  ) {
    throw new DomainError(
      'contextManifestId and contextManifestHash must both be provided when pinning a context manifest'
    );
  }

  if (input.contextManifestHash && !SHA256_LOWERCASE_REGEX.test(input.contextManifestHash)) {
    throw new DomainError(
      'Discovery session contextManifestHash must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  return Object.freeze({
    id: input.id,
    scope,
    title,
    featureIntentSummary,
    featureIntentDigest: input.featureIntentDigest,
    ...(input.featureIntentSourceId ? { featureIntentSourceId: input.featureIntentSourceId } : {}),
    ...(input.featureIntentSourceRevisionId
      ? { featureIntentSourceRevisionId: input.featureIntentSourceRevisionId }
      : {}),
    ...(input.contextManifestId ? { contextManifestId: input.contextManifestId } : {}),
    ...(input.contextManifestHash ? { contextManifestHash: input.contextManifestHash } : {}),
    status: 'active',
    ...(input.latestJobId ? { latestJobId: input.latestJobId } : {}),
    jobIds: Object.freeze(input.latestJobId ? [input.latestJobId] : []),
    resultRefs: Object.freeze([]),
    createdBy: input.createdBy,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    version: 1
  });
}

function mergeResultRefs(
  existing: readonly JobResultReference[],
  incoming: readonly JobResultReference[]
): readonly JobResultReference[] {
  const map = new Map<string, JobResultReference>();
  for (const ref of existing) {
    map.set(`${ref.kind}::${ref.id}`, ref);
  }
  for (const ref of incoming) {
    map.set(`${ref.kind}::${ref.id}`, ref);
  }
  return Object.freeze(Array.from(map.values()));
}

export function mapJobStatusToDiscoverySessionStatus(
  jobStatus: BackgroundJob['status']
): DiscoverySessionStatus {
  switch (jobStatus) {
    case 'queued':
    case 'running':
      return 'active';
    case 'waiting-for-decision':
    case 'waiting-for-design':
    case 'waiting-for-bootstrap-evidence':
      return 'waiting-for-decision';
    case 'succeeded':
      return 'completed';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
  }
}

export function syncDiscoverySessionWithJob(
  session: DiscoverySession,
  job: BackgroundJob
): DiscoverySession {
  if (session.status === 'archived') {
    return session;
  }

  const nextStatus = mapJobStatusToDiscoverySessionStatus(job.status);
  const jobIds = session.jobIds.includes(job.id)
    ? session.jobIds
    : Object.freeze([...session.jobIds, job.id]);

  const waitingDecisionSummary: WaitingDecisionSummary | undefined =
    job.status === 'waiting-for-decision'
      ? Object.freeze({
          jobId: job.id,
          reason: job.waitingReason ?? 'Founder decision required to continue',
          decisionRefs: Object.freeze(job.resultRefs.filter((r) => r.kind === 'decision-batch')),
          pausedAt: job.updatedAt
        })
      : undefined;

  const mergedResultRefs = mergeResultRefs(session.resultRefs, job.resultRefs);
  const contextManifestRef = [...mergedResultRefs]
    .reverse()
    .find((ref) => ref.kind === 'context-manifest');

  const restSession = { ...session };
  delete (restSession as { waitingDecisionSummary?: WaitingDecisionSummary })
    .waitingDecisionSummary;

  return Object.freeze({
    ...restSession,
    ...(contextManifestRef
      ? {
          contextManifestId: contextManifestRef.id as ContextManifestId,
          ...(contextManifestRef.digest ? { contextManifestHash: contextManifestRef.digest } : {})
        }
      : {}),
    status: nextStatus,
    latestJobId: job.id,
    jobIds,
    resultRefs: mergedResultRefs,
    ...(waitingDecisionSummary ? { waitingDecisionSummary } : {}),
    updatedAt: job.updatedAt,
    version: session.version + 1
  });
}
