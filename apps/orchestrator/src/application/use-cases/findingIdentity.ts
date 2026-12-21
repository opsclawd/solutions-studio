import { createHash } from 'node:crypto';
import {
  buildCanonicalFindingStableKeyInput,
  createProductScope,
  type CanonicalFindingStableKeyParams,
  type ConfirmedDesignObservation,
  type InitiativeScope,
  type PolicyConstraintRevision
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';

export async function loadActivePolicyConstraintRevisions(
  repository: IRequirementsRepository,
  scope?: InitiativeScope
): Promise<readonly PolicyConstraintRevision[]> {
  const scopesToQuery =
    scope !== undefined
      ? [
          createProductScope(scope.productId, scope.isLegacy ? { isLegacy: true } : undefined),
          scope
        ]
      : [undefined];

  const byPolicyId = new Map<string, PolicyConstraintRevision>();
  for (const queryScope of scopesToQuery) {
    const policyIds = await repository.listPolicyConstraintIds(queryScope);
    for (const policyId of policyIds) {
      const revisions = await repository.listPolicyConstraintRevisions(policyId, queryScope);
      if (revisions.length === 0) {
        continue;
      }
      const latest = revisions[revisions.length - 1];
      if (latest.state === 'ACCEPTED') {
        byPolicyId.set(latest.policyConstraintId, latest);
      } else {
        byPolicyId.delete(latest.policyConstraintId);
      }
    }
  }

  return Object.freeze(
    Array.from(byPolicyId.values()).sort((a, b) =>
      a.policyConstraintId.localeCompare(b.policyConstraintId)
    )
  );
}

export function computeCanonicalFindingStableKey(params: CanonicalFindingStableKeyParams): string {
  const canonicalInput = buildCanonicalFindingStableKeyInput(params);
  return createHash('sha256').update(canonicalInput, 'utf8').digest('hex');
}

export interface AnalysisInputDigestParams {
  readonly contextManifestHash?: string;
  readonly sourceRevisionIds?: readonly string[];
  readonly requirementRevisionIds: readonly string[];
  readonly policyConstraintRevisionIds: readonly string[];
  readonly repositorySnapshotId?: string;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
}

export function computeAnalysisInputDigest(params: AnalysisInputDigestParams): string {
  const sortedSourceRevisions = params.contextManifestHash
    ? undefined
    : Array.from(new Set(params.sourceRevisionIds ?? [])).sort();

  const sortedRequirementRevisions = Array.from(new Set(params.requirementRevisionIds)).sort();

  const sortedPolicyRevisions = Array.from(new Set(params.policyConstraintRevisionIds)).sort();

  const canonicalObservations = (params.confirmedDesignObservations ?? [])
    .map((obs) => ({
      observationId: obs.observationId,
      designArtifactId: obs.designArtifactId,
      designRevisionId: obs.designRevisionId,
      screenId: obs.screenId,
      regionRef: obs.regionRef ?? null,
      observedElement: obs.observedElement,
      behavioralNote: obs.behavioralNote
    }))
    .sort((a, b) => a.observationId.localeCompare(b.observationId));

  const payload = JSON.stringify({
    contextManifestHash: params.contextManifestHash ?? null,
    ...(sortedSourceRevisions !== undefined ? { sourceRevisionIds: sortedSourceRevisions } : {}),
    requirementRevisionIds: sortedRequirementRevisions,
    policyConstraintRevisionIds: sortedPolicyRevisions,
    repositorySnapshotId: params.repositorySnapshotId ?? null,
    confirmedDesignObservations: canonicalObservations
  });

  return createHash('sha256').update(payload, 'utf8').digest('hex');
}
