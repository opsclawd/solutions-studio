import type { ActorId, Instant } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import { createEvidenceReference } from '../requirements/EvidenceReference.js';
import { InvalidRevisionNumberError } from '../requirements/errors.js';
import type { ActorType } from '../identity/AuthenticatedActor.js';
import { HumanActorRequiredForApprovalError } from '../governance/errors.js';
import type { ProductId } from '../product/ids.js';
import type { ProductScope } from '../product/Scope.js';
import { assertNonLegacyProductScope } from './FeatureInventory.js';
import type {
  FeatureDependencyEdgeId,
  FeatureDependencyEdgeRevisionId,
  FeatureId,
  PriorityProposalRunId
} from './ids.js';
import {
  createFeatureDependencyEdgeId,
  createFeatureDependencyEdgeRevisionId,
  createFeatureId,
  createPriorityProposalRunId
} from './ids.js';
import {
  DuplicateDependencyEdgeError,
  FeatureDependencyCycleError,
  InvalidDependencyEdgeError,
  SelfDependencyEdgeError,
  UnknownDependencyNodeError
} from './errors.js';
import { assertNoUnsupportedFinancialOrScheduleClaims } from './PriorityFabricationGuard.js';

const SHA256_LOWERCASE_REGEX = /^[0-9a-f]{64}$/;

export const FEATURE_DEPENDENCY_EDGE_TYPES = [
  'hard-prerequisite',
  'enabling-capability',
  'data-or-contract',
  'policy-or-compliance',
  'soft-synergy'
] as const;
export type FeatureDependencyEdgeType = (typeof FEATURE_DEPENDENCY_EDGE_TYPES)[number];

export const FEATURE_DEPENDENCY_EDGE_STATUSES = [
  'proposed',
  'accepted',
  'rejected',
  'superseded'
] as const;
export type FeatureDependencyEdgeStatus = (typeof FEATURE_DEPENDENCY_EDGE_STATUSES)[number];

export const FEATURE_DEPENDENCY_AUTHORITIES = ['ai-advisory', 'founder-approved'] as const;
export type FeatureDependencyAuthority = (typeof FEATURE_DEPENDENCY_AUTHORITIES)[number];

export const FEATURE_DEPENDENCY_REVISION_ORIGINS = [
  'ai-proposed',
  'founder-authored',
  'founder-reviewed'
] as const;
export type FeatureDependencyRevisionOrigin = (typeof FEATURE_DEPENDENCY_REVISION_ORIGINS)[number];

export const FEATURE_DEPENDENCY_CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export type FeatureDependencyConfidence = (typeof FEATURE_DEPENDENCY_CONFIDENCE_LEVELS)[number];

export const MAX_DEPENDENCY_RATIONALE_LENGTH = 2000;
export const MAX_DEPENDENCY_MISSING_EVIDENCE_LENGTH = 500;
export const MAX_DEPENDENCY_CHANGE_SUMMARY_LENGTH = 500;

export function isHardDependencyEdgeType(edgeType: FeatureDependencyEdgeType): boolean {
  return edgeType !== 'soft-synergy';
}

export interface DependencyEvidenceRef {
  readonly kind: 'source-evidence' | 'capability-alignment' | 'business-goal';
  readonly evidenceRef?: EvidenceReference;
  readonly refId?: string;
  readonly summary: string;
}

export interface FeatureDependencyEdgeRevision {
  readonly id: FeatureDependencyEdgeRevisionId;
  readonly edgeId: FeatureDependencyEdgeId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeatureDependencyEdgeRevisionId;
  readonly revisionOrigin: FeatureDependencyRevisionOrigin;
  readonly authority: FeatureDependencyAuthority;
  readonly status: FeatureDependencyEdgeStatus;
  readonly edgeType: FeatureDependencyEdgeType;
  readonly rationale: string;
  readonly evidence: readonly DependencyEvidenceRef[];
  readonly missingEvidence: readonly string[];
  readonly confidence: FeatureDependencyConfidence;
  readonly proposalRunId?: PriorityProposalRunId;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export interface FeatureDependencyEdge {
  readonly id: FeatureDependencyEdgeId;
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly prerequisiteFeatureId: FeatureId;
  readonly dependentFeatureId: FeatureId;
  readonly edgeType: FeatureDependencyEdgeType;
  readonly status: FeatureDependencyEdgeStatus;
  readonly authority: FeatureDependencyAuthority;
  readonly activeRevisionId: FeatureDependencyEdgeRevisionId;
  readonly latestRevisionNumber: number;
  readonly approvedBy?: ActorId;
  readonly approvedAt?: Instant;
  readonly version: number;
  readonly createdBy: ActorId;
  readonly createdAt: Instant;
  readonly updatedBy: ActorId;
  readonly updatedAt: Instant;
}

export interface FeatureDependencyGraphNode {
  readonly featureId: FeatureId;
  readonly productId: ProductId;
  readonly title?: string;
  readonly effectiveRank?: number;
  readonly isDeferred?: boolean;
  readonly prerequisites: readonly FeatureId[];
  readonly dependents: readonly FeatureId[];
}

export interface DependencyConflict {
  readonly kind: 'unknown-node' | 'self-edge' | 'duplicate-edge' | 'cycle';
  readonly edgeId?: FeatureDependencyEdgeId;
  readonly prerequisiteFeatureId?: FeatureId;
  readonly dependentFeatureId?: FeatureId;
  readonly edgeType?: FeatureDependencyEdgeType;
  readonly cyclePath?: readonly FeatureId[];
  readonly message: string;
  readonly remediationOptions: readonly string[];
}

export interface FeatureDependencyGraphValidationResult {
  readonly isValid: boolean;
  readonly missingNodeIds: readonly FeatureId[];
  readonly selfEdgeIds: readonly FeatureDependencyEdgeId[];
  readonly duplicateEdgeIds: readonly FeatureDependencyEdgeId[];
  readonly cycles: readonly (readonly FeatureId[])[];
  readonly conflicts: readonly DependencyConflict[];
}

export interface FeatureDependencyGraph {
  readonly scope: ProductScope;
  readonly productId: ProductId;
  readonly nodes: readonly FeatureDependencyGraphNode[];
  readonly edges: readonly FeatureDependencyEdge[];
  readonly quarantinedEdges: readonly FeatureDependencyEdge[];
  readonly executionOrder: readonly FeatureId[];
  readonly isAcyclic: boolean;
  readonly cycles: readonly (readonly FeatureId[])[];
  readonly validation: FeatureDependencyGraphValidationResult;
  readonly canonicalJson: string;
  readonly graphDigest: string;
}

export interface FeatureDependencyGraphNodeInput {
  readonly featureId: FeatureId | string;
  readonly productId: ProductId;
  readonly title?: string;
  readonly effectiveRank?: number;
  readonly isDeferred?: boolean;
}

export interface ValidateAndBuildFeatureDependencyGraphParams {
  readonly scope: ProductScope;
  readonly nodes: readonly FeatureDependencyGraphNodeInput[];
  readonly edges: readonly FeatureDependencyEdge[];
  readonly strict?: boolean;
}

export interface CreateFeatureDependencyEdgeRevisionParams {
  readonly id: FeatureDependencyEdgeRevisionId | string;
  readonly edgeId: FeatureDependencyEdgeId | string;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly supersedesRevisionId?: FeatureDependencyEdgeRevisionId | string;
  readonly revisionOrigin: FeatureDependencyRevisionOrigin;
  readonly authority: FeatureDependencyAuthority;
  readonly status: FeatureDependencyEdgeStatus;
  readonly edgeType: FeatureDependencyEdgeType;
  readonly rationale: string;
  readonly evidence?: readonly DependencyEvidenceRef[];
  readonly missingEvidence?: readonly string[];
  readonly confidence: FeatureDependencyConfidence;
  readonly proposalRunId?: PriorityProposalRunId | string;
  readonly contentDigest: string;
  readonly createdBy: ActorId;
  readonly createdByActorType: ActorType;
  readonly createdAt: Instant;
  readonly changeSummary?: string;
}

export interface CreateFeatureDependencyEdgeParams {
  readonly id: FeatureDependencyEdgeId | string;
  readonly scope: ProductScope;
  readonly prerequisiteFeatureId: FeatureId | string;
  readonly dependentFeatureId: FeatureId | string;
  readonly edgeType: FeatureDependencyEdgeType;
  readonly activeRevision: FeatureDependencyEdgeRevision;
}

function requireText(value: unknown, fieldName: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidDependencyEdgeError(`${fieldName} must be a non-empty string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new InvalidDependencyEdgeError(
      `${fieldName} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed;
}

function normalizeStringList(
  items: readonly string[] | undefined,
  maxLength: number
): readonly string[] {
  if (!items) return Object.freeze([]);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.length > maxLength) {
      throw new InvalidDependencyEdgeError(
        `Entry exceeds maximum length of ${maxLength} characters`
      );
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return Object.freeze(result);
}

export function buildFeatureDependencyEdgeRevisionDigestInput(fields: {
  readonly edgeId: FeatureDependencyEdgeId;
  readonly productId: ProductId;
  readonly revisionNumber: number;
  readonly edgeType: FeatureDependencyEdgeType;
  readonly status: FeatureDependencyEdgeStatus;
  readonly rationale: string;
  readonly evidence: readonly DependencyEvidenceRef[];
  readonly missingEvidence: readonly string[];
}): string {
  return JSON.stringify({
    edgeId: fields.edgeId,
    productId: fields.productId,
    revisionNumber: fields.revisionNumber,
    edgeType: fields.edgeType,
    status: fields.status,
    rationale: fields.rationale,
    evidence: fields.evidence,
    missingEvidence: fields.missingEvidence
  });
}

export function createFeatureDependencyEdgeRevision(
  params: CreateFeatureDependencyEdgeRevisionParams
): FeatureDependencyEdgeRevision {
  const id = createFeatureDependencyEdgeRevisionId(params.id);
  const edgeId = createFeatureDependencyEdgeId(params.edgeId);

  if (!Number.isInteger(params.revisionNumber) || params.revisionNumber < 1) {
    throw new InvalidRevisionNumberError(params.revisionNumber);
  }

  const supersedesRevisionId =
    params.supersedesRevisionId !== undefined
      ? createFeatureDependencyEdgeRevisionId(params.supersedesRevisionId)
      : undefined;

  if ((params.revisionNumber === 1) !== (supersedesRevisionId === undefined)) {
    throw new InvalidDependencyEdgeError(
      'FeatureDependencyEdgeRevision requires supersedesRevisionId iff revisionNumber > 1'
    );
  }

  if (!FEATURE_DEPENDENCY_REVISION_ORIGINS.includes(params.revisionOrigin)) {
    throw new InvalidDependencyEdgeError(
      `Invalid FeatureDependencyRevisionOrigin: '${String(params.revisionOrigin)}'`
    );
  }

  if (!FEATURE_DEPENDENCY_AUTHORITIES.includes(params.authority)) {
    throw new InvalidDependencyEdgeError(
      `Invalid FeatureDependencyAuthority: '${String(params.authority)}'`
    );
  }

  if (params.authority === 'founder-approved' && params.createdByActorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Founder-approved dependency edge revision requires a human actor, received '${params.createdByActorType}'`
    );
  }

  if (params.revisionOrigin === 'ai-proposed' && params.authority !== 'ai-advisory') {
    throw new InvalidDependencyEdgeError(
      "AI-proposed dependency edge revision must have authority 'ai-advisory'"
    );
  }

  if (!FEATURE_DEPENDENCY_EDGE_STATUSES.includes(params.status)) {
    throw new InvalidDependencyEdgeError(
      `Invalid FeatureDependencyEdgeStatus: '${String(params.status)}'`
    );
  }

  if (!FEATURE_DEPENDENCY_EDGE_TYPES.includes(params.edgeType)) {
    throw new InvalidDependencyEdgeError(
      `Invalid FeatureDependencyEdgeType: '${String(params.edgeType)}'`
    );
  }

  if (!FEATURE_DEPENDENCY_CONFIDENCE_LEVELS.includes(params.confidence)) {
    throw new InvalidDependencyEdgeError(
      `Invalid FeatureDependencyConfidence: '${String(params.confidence)}'`
    );
  }

  const rationale = requireText(params.rationale, 'rationale', MAX_DEPENDENCY_RATIONALE_LENGTH);
  if (params.revisionOrigin === 'ai-proposed') {
    assertNoUnsupportedFinancialOrScheduleClaims(rationale, 'dependency edge rationale');
  }

  const evidence = Object.freeze(
    (params.evidence ?? []).map((item) =>
      Object.freeze({
        kind: item.kind,
        ...(item.evidenceRef !== undefined
          ? {
              evidenceRef: createEvidenceReference(
                item.evidenceRef.sourceRevisionId,
                item.evidenceRef.locator
              )
            }
          : {}),
        ...(item.refId !== undefined ? { refId: item.refId.trim() } : {}),
        summary: requireText(item.summary, 'evidence.summary', 500)
      })
    )
  );

  const missingEvidence = normalizeStringList(
    params.missingEvidence,
    MAX_DEPENDENCY_MISSING_EVIDENCE_LENGTH
  );

  if (evidence.length === 0 && missingEvidence.length === 0) {
    throw new InvalidDependencyEdgeError(
      'FeatureDependencyEdgeRevision with no evidence must declare non-empty missingEvidence'
    );
  }

  if (!SHA256_LOWERCASE_REGEX.test(params.contentDigest)) {
    throw new InvalidDependencyEdgeError(
      'FeatureDependencyEdgeRevision.contentDigest must be a lowercase 64-char SHA-256 hex digest'
    );
  }

  const proposalRunId =
    params.proposalRunId !== undefined
      ? createPriorityProposalRunId(params.proposalRunId)
      : undefined;

  const changeSummary =
    params.changeSummary !== undefined && params.changeSummary.trim().length > 0
      ? requireText(params.changeSummary, 'changeSummary', MAX_DEPENDENCY_CHANGE_SUMMARY_LENGTH)
      : undefined;

  return Object.freeze({
    id,
    edgeId,
    productId: params.productId,
    revisionNumber: params.revisionNumber,
    ...(supersedesRevisionId !== undefined ? { supersedesRevisionId } : {}),
    revisionOrigin: params.revisionOrigin,
    authority: params.authority,
    status: params.status,
    edgeType: params.edgeType,
    rationale,
    evidence,
    missingEvidence,
    confidence: params.confidence,
    ...(proposalRunId !== undefined ? { proposalRunId } : {}),
    contentDigest: params.contentDigest,
    createdBy: params.createdBy,
    createdByActorType: params.createdByActorType,
    createdAt: params.createdAt,
    ...(changeSummary !== undefined ? { changeSummary } : {})
  });
}

export function createFeatureDependencyEdge(
  params: CreateFeatureDependencyEdgeParams
): FeatureDependencyEdge {
  const id = createFeatureDependencyEdgeId(params.id);
  const scope = assertNonLegacyProductScope(params.scope);
  const prerequisiteFeatureId = createFeatureId(params.prerequisiteFeatureId);
  const dependentFeatureId = createFeatureId(params.dependentFeatureId);

  if (prerequisiteFeatureId === dependentFeatureId) {
    throw new SelfDependencyEdgeError(
      `Self-dependency edge is not allowed on feature '${prerequisiteFeatureId}'`,
      prerequisiteFeatureId
    );
  }

  if (params.activeRevision.edgeId !== id) {
    throw new InvalidDependencyEdgeError(
      `activeRevision.edgeId '${params.activeRevision.edgeId}' does not match edge id '${id}'`
    );
  }
  if (params.activeRevision.productId !== scope.productId) {
    throw new InvalidDependencyEdgeError(
      `activeRevision.productId '${params.activeRevision.productId}' does not match scope productId '${scope.productId}'`
    );
  }

  return Object.freeze({
    id,
    scope,
    productId: scope.productId,
    prerequisiteFeatureId,
    dependentFeatureId,
    edgeType: params.edgeType,
    status: params.activeRevision.status,
    authority: params.activeRevision.authority,
    activeRevisionId: params.activeRevision.id,
    latestRevisionNumber: params.activeRevision.revisionNumber,
    ...(params.activeRevision.authority === 'founder-approved'
      ? {
          approvedBy: params.activeRevision.createdBy,
          approvedAt: params.activeRevision.createdAt
        }
      : {}),
    version: 1,
    createdBy: params.activeRevision.createdBy,
    createdAt: params.activeRevision.createdAt,
    updatedBy: params.activeRevision.createdBy,
    updatedAt: params.activeRevision.createdAt
  });
}

export function applyFounderEdgeReview(
  edge: FeatureDependencyEdge,
  revision: FeatureDependencyEdgeRevision
): FeatureDependencyEdge {
  if (revision.createdByActorType !== 'human' || revision.authority !== 'founder-approved') {
    throw new HumanActorRequiredForApprovalError(
      'Founder dependency edge review requires a human actor and founder-approved authority'
    );
  }
  if (revision.edgeId !== edge.id) {
    throw new InvalidDependencyEdgeError(
      `Revision edgeId '${revision.edgeId}' does not match edge '${edge.id}'`
    );
  }
  if (revision.revisionNumber !== edge.latestRevisionNumber + 1) {
    throw new InvalidRevisionNumberError(revision.revisionNumber);
  }

  return Object.freeze({
    ...edge,
    edgeType: revision.edgeType,
    status: revision.status,
    authority: revision.authority,
    activeRevisionId: revision.id,
    latestRevisionNumber: revision.revisionNumber,
    approvedBy: revision.createdBy,
    approvedAt: revision.createdAt,
    version: edge.version + 1,
    updatedBy: revision.createdBy,
    updatedAt: revision.createdAt
  });
}

export function normalizeFeatureCycle(rawCycle: readonly FeatureId[]): readonly FeatureId[] {
  if (rawCycle.length <= 1) {
    return rawCycle;
  }
  const nodes = rawCycle.slice(0, -1);
  if (nodes.length <= 1) {
    return rawCycle;
  }
  let minIdx = 0;
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].localeCompare(nodes[minIdx]) < 0) {
      minIdx = i;
    }
  }
  const rotated = [...nodes.slice(minIdx), ...nodes.slice(0, minIdx)];
  return Object.freeze([...rotated, rotated[0]]);
}

function analyzeCyclicSccs(
  nodeIds: readonly FeatureId[],
  edges: readonly FeatureDependencyEdge[]
): {
  readonly cycles: readonly (readonly FeatureId[])[];
  readonly sccIndexByNode: ReadonlyMap<FeatureId, number>;
} {
  const adjacency = new Map<FeatureId, FeatureId[]>();
  for (const id of nodeIds) {
    adjacency.set(id, []);
  }
  for (const edge of edges) {
    if (adjacency.has(edge.prerequisiteFeatureId) && adjacency.has(edge.dependentFeatureId)) {
      adjacency.get(edge.prerequisiteFeatureId)!.push(edge.dependentFeatureId);
    }
  }
  for (const [, neighbors] of adjacency.entries()) {
    neighbors.sort((a, b) => a.localeCompare(b));
  }

  let index = 0;
  const indices = new Map<FeatureId, number>();
  const lowlink = new Map<FeatureId, number>();
  const onStack = new Map<FeatureId, boolean>();
  const stack: FeatureId[] = [];
  const sccs: FeatureId[][] = [];

  function strongConnect(u: FeatureId): void {
    indices.set(u, index);
    lowlink.set(u, index);
    index++;
    stack.push(u);
    onStack.set(u, true);

    for (const v of adjacency.get(u) ?? []) {
      if (!indices.has(v)) {
        strongConnect(v);
        lowlink.set(u, Math.min(lowlink.get(u)!, lowlink.get(v)!));
      } else if (onStack.get(v)) {
        lowlink.set(u, Math.min(lowlink.get(u)!, indices.get(v)!));
      }
    }

    if (lowlink.get(u) === indices.get(u)) {
      const scc: FeatureId[] = [];
      while (true) {
        const w = stack.pop()!;
        onStack.set(w, false);
        scc.push(w);
        if (w === u) break;
      }
      if (scc.length > 1) {
        sccs.push(scc);
      }
    }
  }

  for (const id of nodeIds) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  const sccIndexByNode = new Map<FeatureId, number>();
  const cycles: (readonly FeatureId[])[] = [];
  const seenCycleKeys = new Set<string>();

  for (let sccIdx = 0; sccIdx < sccs.length; sccIdx++) {
    const scc = sccs[sccIdx];
    const sccSet = new Set(scc);
    for (const id of scc) {
      sccIndexByNode.set(id, sccIdx);
    }
    const start = [...scc].sort((a, b) => a.localeCompare(b))[0];
    // BFS to find shortest directed cycle within SCC starting at `start`
    const queue: { current: FeatureId; path: FeatureId[] }[] = [];
    const visited = new Set<FeatureId>();
    for (const next of adjacency.get(start) ?? []) {
      if (!sccSet.has(next)) continue;
      if (next === start) {
        const norm = normalizeFeatureCycle([start, start]);
        const key = norm.join('->');
        if (!seenCycleKeys.has(key)) {
          seenCycleKeys.add(key);
          cycles.push(norm);
        }
        break;
      }
      visited.add(next);
      queue.push({ current: next, path: [start, next] });
    }
    while (queue.length > 0) {
      const item = queue.shift()!;
      let found = false;
      for (const next of adjacency.get(item.current) ?? []) {
        if (!sccSet.has(next)) continue;
        if (next === start) {
          const norm = normalizeFeatureCycle([...item.path, start]);
          const key = norm.join('->');
          if (!seenCycleKeys.has(key)) {
            seenCycleKeys.add(key);
            cycles.push(norm);
          }
          found = true;
          break;
        }
        if (!visited.has(next)) {
          visited.add(next);
          queue.push({ current: next, path: [...item.path, next] });
        }
      }
      if (found) break;
    }
  }

  cycles.sort((a, b) => a.join('->').localeCompare(b.join('->')));
  return {
    cycles: Object.freeze(cycles),
    sccIndexByNode
  };
}

/**
 * Pure-TypeScript SHA-256 implementation (no Node built-in dependency) so domain
 * graph serialization and digesting remain 100% provider- and runtime-independent.
 */
function sha256Hex(input: string): string {
  const utf8 = unescape(encodeURIComponent(input));
  const msgLen = utf8.length;
  const words: number[] = [];
  for (let i = 0; i < msgLen; i++) {
    words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
  }
  words[msgLen >> 2] |= 0x80 << (24 - (msgLen % 4) * 8);
  const bitLen = msgLen * 8;
  const paddedLen = (((msgLen + 8) >> 6) + 1) << 4;
  words[paddedLen - 2] = Math.floor(bitLen / 0x100000000);
  words[paddedLen - 1] = bitLen >>> 0;

  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const rrot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const w = new Array<number>(64);

  for (let i = 0; i < paddedLen; i += 16) {
    for (let t = 0; t < 16; t++) {
      w[t] = words[i + t] | 0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rrot(w[t - 15], 7) ^ rrot(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rrot(w[t - 2], 17) ^ rrot(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let t = 0; t < 64; t++) {
      const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + k[t] + w[t]) | 0;
      const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => (n >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

export function validateAndBuildFeatureDependencyGraph(
  params: ValidateAndBuildFeatureDependencyGraphParams
): FeatureDependencyGraph {
  const scope = assertNonLegacyProductScope(params.scope);
  const strict = params.strict ?? true;

  const nodeMap = new Map<FeatureId, FeatureDependencyGraphNodeInput>();
  for (const node of params.nodes) {
    const featureId = createFeatureId(node.featureId);
    if (node.productId !== scope.productId) {
      if (strict) {
        throw new UnknownDependencyNodeError(
          `Feature '${featureId}' belongs to product '${node.productId}', expected '${scope.productId}'`,
          [featureId]
        );
      }
      continue;
    }
    nodeMap.set(featureId, { ...node, featureId });
  }

  const sortedNodeIds = Array.from(nodeMap.keys()).sort((a, b) => a.localeCompare(b));
  const sortedInputEdges = [...params.edges].sort((a, b) => {
    const cmp1 = a.prerequisiteFeatureId.localeCompare(b.prerequisiteFeatureId);
    if (cmp1 !== 0) return cmp1;
    const cmp2 = a.dependentFeatureId.localeCompare(b.dependentFeatureId);
    if (cmp2 !== 0) return cmp2;
    const cmp3 = a.edgeType.localeCompare(b.edgeType);
    if (cmp3 !== 0) return cmp3;
    return a.id.localeCompare(b.id);
  });

  const missingNodeIdsSet = new Set<FeatureId>();
  const selfEdgeIds: FeatureDependencyEdgeId[] = [];
  const duplicateEdgeIds: FeatureDependencyEdgeId[] = [];
  const conflicts: DependencyConflict[] = [];
  const seenEdgeTuples = new Set<string>();
  const validNonCyclicCandidates: FeatureDependencyEdge[] = [];
  const quarantinedEdges: FeatureDependencyEdge[] = [];

  for (const edge of sortedInputEdges) {
    if (edge.status === 'rejected' || edge.status === 'superseded') {
      continue;
    }

    if (edge.productId !== scope.productId) {
      const msg = `Dependency edge '${edge.id}' belongs to product '${edge.productId}', expected '${scope.productId}'`;
      if (strict) {
        throw new UnknownDependencyNodeError(msg, [
          edge.prerequisiteFeatureId,
          edge.dependentFeatureId
        ]);
      }
      missingNodeIdsSet.add(edge.prerequisiteFeatureId);
      missingNodeIdsSet.add(edge.dependentFeatureId);
      quarantinedEdges.push(edge);
      conflicts.push(
        Object.freeze({
          kind: 'unknown-node',
          edgeId: edge.id,
          prerequisiteFeatureId: edge.prerequisiteFeatureId,
          dependentFeatureId: edge.dependentFeatureId,
          edgeType: edge.edgeType,
          message: msg,
          remediationOptions: Object.freeze(['Remove cross-product dependency edge'])
        })
      );
      continue;
    }

    if (edge.prerequisiteFeatureId === edge.dependentFeatureId) {
      if (strict) {
        throw new SelfDependencyEdgeError(
          `Self-dependency edge '${edge.id}' on feature '${edge.prerequisiteFeatureId}' is not allowed`,
          edge.prerequisiteFeatureId
        );
      }
      selfEdgeIds.push(edge.id);
      quarantinedEdges.push(edge);
      conflicts.push(
        Object.freeze({
          kind: 'self-edge',
          edgeId: edge.id,
          prerequisiteFeatureId: edge.prerequisiteFeatureId,
          dependentFeatureId: edge.dependentFeatureId,
          edgeType: edge.edgeType,
          message: `Self-dependency edge on '${edge.prerequisiteFeatureId}'`,
          remediationOptions: Object.freeze(['Discard invalid self-dependency edge'])
        })
      );
      continue;
    }

    const missingForEdge: FeatureId[] = [];
    if (!nodeMap.has(edge.prerequisiteFeatureId)) {
      missingForEdge.push(edge.prerequisiteFeatureId);
      missingNodeIdsSet.add(edge.prerequisiteFeatureId);
    }
    if (!nodeMap.has(edge.dependentFeatureId)) {
      missingForEdge.push(edge.dependentFeatureId);
      missingNodeIdsSet.add(edge.dependentFeatureId);
    }
    if (missingForEdge.length > 0) {
      const msg = `Dependency edge '${edge.id}' references unknown feature(s): ${missingForEdge.join(', ')}`;
      if (strict) {
        throw new UnknownDependencyNodeError(msg, missingForEdge);
      }
      quarantinedEdges.push(edge);
      conflicts.push(
        Object.freeze({
          kind: 'unknown-node',
          edgeId: edge.id,
          prerequisiteFeatureId: edge.prerequisiteFeatureId,
          dependentFeatureId: edge.dependentFeatureId,
          edgeType: edge.edgeType,
          message: msg,
          remediationOptions: Object.freeze(['Add missing feature to inventory or remove edge'])
        })
      );
      continue;
    }

    const tupleKey = `${edge.prerequisiteFeatureId}->${edge.dependentFeatureId}:${edge.edgeType}`;
    if (seenEdgeTuples.has(tupleKey)) {
      const msg = `Duplicate dependency edge '${tupleKey}' (edge '${edge.id}')`;
      if (strict) {
        throw new DuplicateDependencyEdgeError(
          msg,
          edge.prerequisiteFeatureId,
          edge.dependentFeatureId,
          edge.edgeType
        );
      }
      duplicateEdgeIds.push(edge.id);
      quarantinedEdges.push(edge);
      conflicts.push(
        Object.freeze({
          kind: 'duplicate-edge',
          edgeId: edge.id,
          prerequisiteFeatureId: edge.prerequisiteFeatureId,
          dependentFeatureId: edge.dependentFeatureId,
          edgeType: edge.edgeType,
          message: msg,
          remediationOptions: Object.freeze(['Keep single canonical edge'])
        })
      );
      continue;
    }
    seenEdgeTuples.add(tupleKey);
    validNonCyclicCandidates.push(edge);
  }

  const { cycles, sccIndexByNode } = analyzeCyclicSccs(sortedNodeIds, validNonCyclicCandidates);
  if (cycles.length > 0 && strict) {
    const cycleDesc = cycles.map((c) => c.join(' -> ')).join('; ');
    throw new FeatureDependencyCycleError(`Dependency cycle(s) detected: ${cycleDesc}`, cycles);
  }

  for (const cycle of cycles) {
    conflicts.push(
      Object.freeze({
        kind: 'cycle',
        cyclePath: cycle,
        message: `Dependency cycle detected: ${cycle.join(' -> ')}`,
        remediationOptions: Object.freeze([
          'Reject or downgrade one edge in the cycle to soft-synergy',
          'Split the coupled features to break the circular prerequisite'
        ])
      })
    );
  }

  // Quarantine all edges whose endpoints belong to the same cyclic SCC when strict=false
  const activeEdges: FeatureDependencyEdge[] = [];
  for (const edge of validNonCyclicCandidates) {
    const prereqScc = sccIndexByNode.get(edge.prerequisiteFeatureId);
    const depScc = sccIndexByNode.get(edge.dependentFeatureId);
    if (prereqScc !== undefined && prereqScc === depScc) {
      quarantinedEdges.push(edge);
    } else {
      activeEdges.push(edge);
    }
  }

  // Build adjacency & in-degree for Kahn's topological sort
  const prerequisitesByNode = new Map<FeatureId, FeatureId[]>();
  const dependentsByNode = new Map<FeatureId, FeatureId[]>();
  const inDegree = new Map<FeatureId, number>();

  for (const id of sortedNodeIds) {
    prerequisitesByNode.set(id, []);
    dependentsByNode.set(id, []);
    inDegree.set(id, 0);
  }

  for (const edge of activeEdges) {
    dependentsByNode.get(edge.prerequisiteFeatureId)!.push(edge.dependentFeatureId);
    prerequisitesByNode.get(edge.dependentFeatureId)!.push(edge.prerequisiteFeatureId);
    inDegree.set(edge.dependentFeatureId, (inDegree.get(edge.dependentFeatureId) ?? 0) + 1);
  }

  const compareNodesForQueue = (a: FeatureId, b: FeatureId): number => {
    const rankA = nodeMap.get(a)?.effectiveRank ?? Number.POSITIVE_INFINITY;
    const rankB = nodeMap.get(b)?.effectiveRank ?? Number.POSITIVE_INFINITY;
    if (rankA !== rankB) return rankA - rankB;
    return a.localeCompare(b);
  };

  const readyQueue = sortedNodeIds.filter((id) => (inDegree.get(id) ?? 0) === 0);
  readyQueue.sort(compareNodesForQueue);

  const executionOrder: FeatureId[] = [];
  while (readyQueue.length > 0) {
    const current = readyQueue.shift()!;
    executionOrder.push(current);
    for (const dep of dependentsByNode.get(current) ?? []) {
      const nextDeg = (inDegree.get(dep) ?? 1) - 1;
      inDegree.set(dep, nextDeg);
      if (nextDeg === 0) {
        readyQueue.push(dep);
        readyQueue.sort(compareNodesForQueue);
      }
    }
  }

  const nodes: FeatureDependencyGraphNode[] = sortedNodeIds.map((id) => {
    const input = nodeMap.get(id)!;
    const prereqs = Array.from(new Set(prerequisitesByNode.get(id) ?? [])).sort((a, b) =>
      a.localeCompare(b)
    );
    const deps = Array.from(new Set(dependentsByNode.get(id) ?? [])).sort((a, b) =>
      a.localeCompare(b)
    );
    return Object.freeze({
      featureId: id,
      productId: scope.productId,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.effectiveRank !== undefined ? { effectiveRank: input.effectiveRank } : {}),
      ...(input.isDeferred !== undefined ? { isDeferred: input.isDeferred } : {}),
      prerequisites: Object.freeze(prereqs),
      dependents: Object.freeze(deps)
    });
  });

  const missingNodeIds = Array.from(missingNodeIdsSet).sort((a, b) => a.localeCompare(b));

  const canonicalPayload = {
    productId: scope.productId,
    nodes: nodes.map((n) => ({
      featureId: n.featureId,
      effectiveRank: n.effectiveRank ?? null,
      isDeferred: n.isDeferred ?? false,
      prerequisites: n.prerequisites,
      dependents: n.dependents
    })),
    edges: activeEdges.map((e) => ({
      id: e.id,
      prerequisiteFeatureId: e.prerequisiteFeatureId,
      dependentFeatureId: e.dependentFeatureId,
      edgeType: e.edgeType,
      status: e.status,
      authority: e.authority
    })),
    executionOrder
  };
  const canonicalJson = JSON.stringify(canonicalPayload);
  const graphDigest = sha256Hex(canonicalJson);

  return Object.freeze({
    scope,
    productId: scope.productId,
    nodes: Object.freeze(nodes),
    edges: Object.freeze(activeEdges),
    quarantinedEdges: Object.freeze(quarantinedEdges),
    executionOrder: Object.freeze(executionOrder),
    isAcyclic: cycles.length === 0,
    cycles,
    validation: Object.freeze({
      isValid:
        missingNodeIds.length === 0 &&
        selfEdgeIds.length === 0 &&
        duplicateEdgeIds.length === 0 &&
        cycles.length === 0,
      missingNodeIds: Object.freeze(missingNodeIds),
      selfEdgeIds: Object.freeze(selfEdgeIds),
      duplicateEdgeIds: Object.freeze(duplicateEdgeIds),
      cycles,
      conflicts: Object.freeze(conflicts)
    }),
    canonicalJson,
    graphDigest
  });
}
