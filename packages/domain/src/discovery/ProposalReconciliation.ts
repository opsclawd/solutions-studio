import type { FindingId, RequirementId, RequirementRevisionId } from '../requirements/ids.js';
import type { EvidenceReference } from '../requirements/EvidenceReference.js';
import type { CandidateFinding } from '../requirements/CandidateFinding.js';
import { compareCandidateFindingsForPriority } from '../requirements/FindingAnalysis.js';
import {
  isActionableClarificationProposalStatus,
  type ClarificationProposal,
  type DesignProposalReference,
  type NonDecisionRemediationPath,
  type RemediationPathKind
} from './ClarificationProposal.js';
import type { ClarificationProposalId } from './ids.js';

export const MAX_PROPOSAL_GROUP_SIZE = 5;

export interface CanonicalProposalGroupKeyParams {
  readonly findingStableKeys: readonly string[];
  readonly affectedRequirementIds?: readonly (RequirementId | RequirementRevisionId | string)[];
}

export function buildCanonicalProposalGroupKeyInput(
  params: CanonicalProposalGroupKeyParams
): string {
  const sortedStableKeys = Array.from(
    new Set(params.findingStableKeys.map((k) => k.trim()).filter((k) => k.length > 0))
  ).sort();

  const sortedReqIds = Array.from(
    new Set(
      (params.affectedRequirementIds ?? [])
        .map((id) => String(id).trim())
        .filter((id) => id.length > 0)
    )
  ).sort();

  return JSON.stringify({
    findingStableKeys: sortedStableKeys,
    affectedRequirementIds: sortedReqIds
  });
}

export interface FindingGroupingContext {
  readonly requirementIdByRevisionId?: ReadonlyMap<RequirementRevisionId, RequirementId>;
  readonly designKeysByFindingId?: ReadonlyMap<FindingId, readonly string[]>;
}

export interface GroupedBlockingFindings {
  readonly findings: readonly CandidateFinding[];
  readonly canonicalInputForGroupKey: string;
  readonly priorityRank: number;
}

function extractDesignKeysFromFinding(
  finding: CandidateFinding,
  context?: FindingGroupingContext
): readonly string[] {
  const keys = new Set<string>(context?.designKeysByFindingId?.get(finding.id) ?? []);
  for (const ref of finding.evidence) {
    if (ref.locator.startsWith('#screen:') || ref.locator.startsWith('#design:')) {
      keys.add(`loc:${ref.sourceRevisionId}:${ref.locator}`);
    }
  }
  return Array.from(keys);
}

/**
 * Deterministically groups blocking findings into connected components based on
 * shared affected requirements, shared design screen/artifact anchors, or shared
 * evidence anchors, capped at MAX_PROPOSAL_GROUP_SIZE findings per group.
 */
export function groupBlockingFindingsForProposals(
  findings: readonly CandidateFinding[],
  context?: FindingGroupingContext
): readonly GroupedBlockingFindings[] {
  if (findings.length === 0) {
    return [];
  }

  const sorted = [...findings].sort(compareCandidateFindingsForPriority);
  const n = sorted.length;
  const parent = Array.from({ length: n }, (_, i) => i);

  function find(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }

  function union(a: number, b: number): void {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      if (ra < rb) {
        parent[rb] = ra;
      } else {
        parent[ra] = rb;
      }
    }
  }

  const keyToFirstIndex = new Map<string, number>();

  function connectKey(key: string, idx: number): void {
    const existing = keyToFirstIndex.get(key);
    if (existing !== undefined) {
      union(existing, idx);
    } else {
      keyToFirstIndex.set(key, idx);
    }
  }

  for (let i = 0; i < n; i++) {
    const f = sorted[i];
    for (const revId of f.affectedRequirementRevisions) {
      const reqId = context?.requirementIdByRevisionId?.get(revId) ?? revId;
      connectKey(`req:${reqId}`, i);
    }
    for (const designKey of extractDesignKeysFromFinding(f, context)) {
      connectKey(`design:${designKey}`, i);
    }
    for (const ev of f.evidence) {
      connectKey(`ev:${ev.sourceRevisionId}|${ev.locator}`, i);
    }
  }

  const components = new Map<number, CandidateFinding[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const bucket = components.get(root);
    if (bucket) {
      bucket.push(sorted[i]);
    } else {
      components.set(root, [sorted[i]]);
    }
  }

  const groups: GroupedBlockingFindings[] = [];
  for (const component of components.values()) {
    for (let offset = 0; offset < component.length; offset += MAX_PROPOSAL_GROUP_SIZE) {
      const slice = component.slice(offset, offset + MAX_PROPOSAL_GROUP_SIZE);
      const stableKeys = slice.map((f) => f.stableKey ?? f.id);
      const reqIds: string[] = [];
      for (const f of slice) {
        for (const revId of f.affectedRequirementRevisions) {
          reqIds.push(String(context?.requirementIdByRevisionId?.get(revId) ?? revId));
        }
      }
      const priorityRank = slice.reduce(
        (min, f, idx) => Math.min(min, f.priorityRank ?? idx + 1),
        Number.MAX_SAFE_INTEGER
      );
      groups.push({
        findings: slice,
        canonicalInputForGroupKey: buildCanonicalProposalGroupKeyInput({
          findingStableKeys: stableKeys,
          affectedRequirementIds: reqIds
        }),
        priorityRank: priorityRank === Number.MAX_SAFE_INTEGER ? 1 : priorityRank
      });
    }
  }

  groups.sort((a, b) => {
    if (a.priorityRank !== b.priorityRank) {
      return a.priorityRank - b.priorityRank;
    }
    return a.canonicalInputForGroupKey < b.canonicalInputForGroupKey
      ? -1
      : a.canonicalInputForGroupKey > b.canonicalInputForGroupKey
        ? 1
        : 0;
  });

  return groups;
}

export interface ProposalGroupInput {
  readonly groupKey: string;
  readonly groupInputDigest: string;
  readonly findings: readonly CandidateFinding[];
  readonly priorityRank: number;
}

export interface ReusedProposalMatch {
  readonly proposal: ClarificationProposal;
  readonly group: ProposalGroupInput;
  readonly findingIdsRotated: boolean;
}

export interface GroupToGenerate {
  readonly group: ProposalGroupInput;
  readonly supersedesProposalId?: ClarificationProposalId;
  readonly openProposalToSupersede?: ClarificationProposal;
}

export interface ReconcileProposalsResult {
  readonly reusedProposals: readonly ReusedProposalMatch[];
  readonly skippedAnsweredProposals: readonly ReusedProposalMatch[];
  readonly groupsToGenerate: readonly GroupToGenerate[];
  readonly proposalsToMarkStale: readonly ClarificationProposal[];
}

function sameStringSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const setA = new Set(a);
  if (setA.size !== b.length) {
    return false;
  }
  return b.every((item) => setA.has(item));
}

export function reconcileClarificationProposals(
  activeGroups: readonly ProposalGroupInput[],
  existingProposals: readonly ClarificationProposal[]
): ReconcileProposalsResult {
  const openByGroupKey = new Map<string, ClarificationProposal>();
  const answeredByGroupKey = new Map<string, ClarificationProposal>();

  for (const proposal of existingProposals) {
    if (isActionableClarificationProposalStatus(proposal.status)) {
      const existing = openByGroupKey.get(proposal.groupKey);
      if (!existing || proposal.updatedAt > existing.updatedAt) {
        openByGroupKey.set(proposal.groupKey, proposal);
      }
    } else if (proposal.status === 'ANSWERED') {
      const existing = answeredByGroupKey.get(proposal.groupKey);
      if (!existing || proposal.updatedAt > existing.updatedAt) {
        answeredByGroupKey.set(proposal.groupKey, proposal);
      }
    }
  }

  const matchedOpenKeys = new Set<string>();
  const reusedProposals: ReusedProposalMatch[] = [];
  const skippedAnsweredProposals: ReusedProposalMatch[] = [];
  const groupsToGenerate: GroupToGenerate[] = [];

  for (const group of activeGroups) {
    const groupFindingIds = group.findings.map((f) => f.id);
    const answered = answeredByGroupKey.get(group.groupKey);
    if (answered && answered.inputDigest === group.groupInputDigest) {
      skippedAnsweredProposals.push({
        proposal: answered,
        group,
        findingIdsRotated: !sameStringSet(answered.findingIds, groupFindingIds)
      });
      continue;
    }

    const open = openByGroupKey.get(group.groupKey);
    if (open && open.inputDigest === group.groupInputDigest) {
      matchedOpenKeys.add(group.groupKey);
      reusedProposals.push({
        proposal: open,
        group,
        findingIdsRotated: !sameStringSet(open.findingIds, groupFindingIds)
      });
      continue;
    }

    if (open) {
      matchedOpenKeys.add(group.groupKey);
    }

    groupsToGenerate.push({
      group,
      ...(open !== undefined
        ? { openProposalToSupersede: open, supersedesProposalId: open.id }
        : answered !== undefined
          ? { supersedesProposalId: answered.id }
          : {})
    });
  }

  const proposalsToMarkStale: ClarificationProposal[] = [];
  for (const proposal of existingProposals) {
    if (
      isActionableClarificationProposalStatus(proposal.status) &&
      !matchedOpenKeys.has(proposal.groupKey)
    ) {
      proposalsToMarkStale.push(proposal);
    }
  }

  return {
    reusedProposals,
    skippedAnsweredProposals,
    groupsToGenerate,
    proposalsToMarkStale
  };
}

export interface RemediationPathCandidate {
  readonly finding: CandidateFinding;
  readonly inputDigest: string;
  readonly remediationKind: RemediationPathKind;
  readonly actionRequired: string;
  readonly rationale: string;
  readonly missingEvidence: readonly string[];
  readonly evidence: readonly EvidenceReference[];
  readonly designReferences: readonly DesignProposalReference[];
}

export interface ReconcileRemediationPathsResult {
  readonly reusedPaths: readonly {
    readonly existing: NonDecisionRemediationPath;
    readonly candidate: RemediationPathCandidate;
    readonly findingIdRotated: boolean;
  }[];
  readonly pathsToCreate: readonly {
    readonly candidate: RemediationPathCandidate;
    readonly supersedesPath?: NonDecisionRemediationPath;
  }[];
  readonly pathsToResolve: readonly NonDecisionRemediationPath[];
}

export function reconcileNonDecisionRemediationPaths(
  candidates: readonly RemediationPathCandidate[],
  existingPaths: readonly NonDecisionRemediationPath[]
): ReconcileRemediationPathsResult {
  const openByStableKey = new Map<string, NonDecisionRemediationPath>();
  const openByFindingId = new Map<string, NonDecisionRemediationPath>();

  for (const path of existingPaths) {
    if (path.status !== 'OPEN') {
      continue;
    }
    if (path.findingStableKey) {
      openByStableKey.set(path.findingStableKey, path);
    }
    openByFindingId.set(path.findingId, path);
  }

  const matchedIds = new Set<string>();
  const reusedPaths: ReconcileRemediationPathsResult['reusedPaths'][number][] = [];
  const pathsToCreate: ReconcileRemediationPathsResult['pathsToCreate'][number][] = [];

  for (const candidate of candidates) {
    const existing =
      (candidate.finding.stableKey
        ? openByStableKey.get(candidate.finding.stableKey)
        : undefined) ?? openByFindingId.get(candidate.finding.id);

    if (existing) {
      matchedIds.add(existing.id);
      if (existing.inputDigest === candidate.inputDigest) {
        reusedPaths.push({
          existing,
          candidate,
          findingIdRotated: existing.findingId !== candidate.finding.id
        });
      } else {
        pathsToCreate.push({ candidate, supersedesPath: existing });
      }
    } else {
      pathsToCreate.push({ candidate });
    }
  }

  const pathsToResolve = existingPaths.filter((p) => p.status === 'OPEN' && !matchedIds.has(p.id));

  return {
    reusedPaths,
    pathsToCreate,
    pathsToResolve
  };
}

export interface ProposalConflictReport {
  readonly duplicateGroupKeys: readonly string[];
  readonly duplicateFindingSets: readonly string[];
  readonly conflictingFindingIds: readonly FindingId[];
}

export function detectDuplicateOrConflictingProposals(
  proposals: readonly ClarificationProposal[]
): ProposalConflictReport {
  const seenGroupKeys = new Set<string>();
  const duplicateGroupKeys = new Set<string>();
  const seenFindingSets = new Set<string>();
  const duplicateFindingSets = new Set<string>();
  const findingToProposalIds = new Map<FindingId, Set<string>>();

  for (const proposal of proposals) {
    if (!isActionableClarificationProposalStatus(proposal.status)) {
      continue;
    }

    if (seenGroupKeys.has(proposal.groupKey)) {
      duplicateGroupKeys.add(proposal.groupKey);
    }
    seenGroupKeys.add(proposal.groupKey);

    const sortedSetKey = [...proposal.findingIds].sort().join('|');
    if (seenFindingSets.has(sortedSetKey)) {
      duplicateFindingSets.add(sortedSetKey);
    }
    seenFindingSets.add(sortedSetKey);

    for (const findingId of proposal.findingIds) {
      const owners = findingToProposalIds.get(findingId);
      if (owners) {
        owners.add(proposal.id);
      } else {
        findingToProposalIds.set(findingId, new Set([proposal.id]));
      }
    }
  }

  const conflictingFindingIds: FindingId[] = [];
  for (const [findingId, owners] of findingToProposalIds.entries()) {
    if (owners.size > 1) {
      conflictingFindingIds.push(findingId);
    }
  }

  return {
    duplicateGroupKeys: Array.from(duplicateGroupKeys),
    duplicateFindingSets: Array.from(duplicateFindingSets),
    conflictingFindingIds
  };
}

export function rankClarificationProposals(
  proposals: readonly ClarificationProposal[]
): readonly ClarificationProposal[] {
  return [...proposals].sort((a, b) => {
    const rankA = a.priorityRank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.priorityRank ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    if (a.groupKey !== b.groupKey) {
      return a.groupKey < b.groupKey ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
