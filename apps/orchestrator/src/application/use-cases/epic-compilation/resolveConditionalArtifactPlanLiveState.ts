import { createHash } from 'node:crypto';
import {
  createInitiativeScope,
  createProductScope,
  evaluateConditionalArtifactPlanReadiness,
  evaluateConditionalArtifactPlanStaleness,
  type ConditionalArtifactPlanLiveInputs,
  type ConditionalArtifactPlanReadinessResult,
  type ConditionalArtifactPlanStalenessResult,
  type EngineeringDecision,
  type EpicCompilationCandidate,
  type EpicConditionalArtifactPlanRevision,
  type PinnedDecisionRevisionRef
} from '@solutions-studio/domain';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { computeEngineeringDecisionDigest } from './resolveSharedSolutionDesignLiveState.js';

export function buildConditionalArtifactPinnedDecisionRefs(params: {
  readonly decisions: readonly EngineeringDecision[];
  readonly baselinePolicyConstraintRevisions?: readonly string[];
  readonly fallbackPolicyIds: readonly string[];
}): PinnedDecisionRevisionRef[] {
  const effectivePolicyIds =
    params.baselinePolicyConstraintRevisions && params.baselinePolicyConstraintRevisions.length > 0
      ? params.baselinePolicyConstraintRevisions
      : params.fallbackPolicyIds;
  return [
    ...params.decisions
      .filter((d) => d.state === 'ACCEPTED')
      .map((d) => ({
        kind: 'engineering-decision' as const,
        id: d.id,
        digest: computeEngineeringDecisionDigest(d)
      })),
    ...effectivePolicyIds.map((pId) => ({
      kind: 'policy-constraint' as const,
      id: pId,
      digest: pId
    }))
  ].sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));
}

export interface ConditionalArtifactPlanLiveStateResult {
  readonly liveInputs: ConditionalArtifactPlanLiveInputs;
  readonly staleness: ConditionalArtifactPlanStalenessResult;
  readonly readiness: ConditionalArtifactPlanReadinessResult;
}

export async function resolveConditionalArtifactPlanLiveState(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly plan: EpicConditionalArtifactPlanRevision;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
}): Promise<ConditionalArtifactPlanLiveStateResult> {
  const { candidate, plan } = params;
  const manifest = candidate.inputManifest;
  const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);

  const baselines = await params.requirementsRepo.listRequirementsBaselines(scope);
  const sortedBaselines = [...baselines].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const activeBaseline = sortedBaselines[0];
  const activeBaselineDigest = activeBaseline
    ? createHash('sha256')
        .update(
          JSON.stringify({
            id: activeBaseline.id,
            requirementRevisions: [...activeBaseline.requirementRevisions].sort(),
            policyConstraintRevisions: [...activeBaseline.policyConstraintRevisions].sort()
          })
        )
        .digest('hex')
    : undefined;

  const [decisions, policyIds, latestSpec, latestSharedDesign, latestVisualContract] =
    await Promise.all([
      params.requirementsRepo.listEngineeringDecisions({ scope }),
      params.requirementsRepo.listPolicyConstraintIds(scope),
      params.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
      params.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
        candidate.id,
        candidate.productId
      ),
      params.epicCompilationRepo.getLatestVisualIntentContractRevision(
        candidate.id,
        candidate.productId
      )
    ]);

  const pinnedDecisionRefs = buildConditionalArtifactPinnedDecisionRefs({
    decisions,
    baselinePolicyConstraintRevisions: activeBaseline?.policyConstraintRevisions,
    fallbackPolicyIds: policyIds
  });

  let repositorySnapshotId: string | undefined;
  let repositoryCommitSha: string | undefined;
  if (manifest.target.mode === 'registered-execution') {
    const latestSnap = await params.requirementsRepo.getLatestRepositoryContextSnapshot(
      candidate.productId,
      manifest.target.repositoryId
    );
    repositorySnapshotId = latestSnap?.id ?? manifest.target.repositorySnapshotId;
    repositoryCommitSha = latestSnap?.commitSha ?? manifest.target.commitSha;
  }

  // Check live disposition of the plan's exact routed discoveries
  const [findings, proposals] = await Promise.all([
    params.requirementsRepo.listCandidateFindings(scope),
    params.requirementsRepo.listClarificationProposals(scope)
  ]);
  const findingById = new Map(findings.map((f) => [f.id, f]));
  const proposalById = new Map(proposals.map((p) => [p.id, p]));
  const unresolvedDiscoveryIds: string[] = [];
  for (const discovery of plan.routedDiscoveries) {
    if (discovery.materiality !== 'material') continue;
    const f = findingById.get(discovery.findingId);
    const p = discovery.proposalId ? proposalById.get(discovery.proposalId) : undefined;
    if (!f && !p) {
      // Fail closed: a material routed discovery whose records are missing is unresolved.
      unresolvedDiscoveryIds.push(discovery.findingId);
      continue;
    }
    const findingOpen = f ? f.disposition === 'OPEN' : false;
    const proposalOpen = p ? p.status === 'OPEN' : false;
    if (findingOpen || proposalOpen) {
      unresolvedDiscoveryIds.push(discovery.findingId);
    }
  }

  // Validate external design asset references if satisfied-by-external-design
  const externalDesignValidationErrors: string[] = [];
  const externalEntry = plan.entries.find(
    (e) => e.applicability === 'satisfied-by-external-design'
  );
  if (externalEntry?.externalDesignSatisfaction && latestVisualContract) {
    const sat = externalEntry.externalDesignSatisfaction;
    const validHashes = new Set<string>();
    if (sat.productDesignSystemRevisionId) {
      const rev = await params.requirementsRepo.getDesignArtifactRevision(
        sat.productDesignSystemRevisionId,
        createProductScope(candidate.productId)
      );
      if (!rev) {
        externalDesignValidationErrors.push(
          `Pinned product design system revision '${sat.productDesignSystemRevisionId}' not found`
        );
      } else {
        if (rev.manifestDigest) {
          validHashes.add(rev.manifestDigest);
        }
        for (const a of rev.assets) {
          validHashes.add(a.contentHash);
        }
      }
    }
    if (sat.initiativeDesignPackageRevisionId) {
      const rev = await params.requirementsRepo.getDesignArtifactRevision(
        sat.initiativeDesignPackageRevisionId,
        scope
      );
      if (!rev) {
        externalDesignValidationErrors.push(
          `Pinned initiative design package revision '${sat.initiativeDesignPackageRevisionId}' not found`
        );
      } else {
        if (rev.manifestDigest) {
          validHashes.add(rev.manifestDigest);
        }
        for (const a of rev.assets) {
          validHashes.add(a.contentHash);
        }
      }
    }
    if (validHashes.size > 0) {
      for (const h of sat.coveredAssetHashes) {
        if (!validHashes.has(h)) {
          externalDesignValidationErrors.push(
            `External visual intent contract references unknown asset hash '${h}'`
          );
        }
      }
    }
  }

  const liveInputs: ConditionalArtifactPlanLiveInputs = {
    approvedBaselineId: activeBaseline?.id,
    approvedBaselineDigest:
      activeBaseline?.id === manifest.approvedBaselineId && manifest.approvedBaselineDigest
        ? manifest.approvedBaselineDigest
        : activeBaselineDigest,
    pinnedDecisionRefs,
    behavioralSpecRevisionId: latestSpec?.id,
    behavioralSpecDigest: latestSpec?.specContentDigest,
    sharedSolutionDesignRevisionId: latestSharedDesign?.id,
    sharedSolutionDesignDigest: latestSharedDesign?.contentDigest,
    visualIntentContractRevisionId: latestVisualContract?.id,
    visualIntentContractDigest: latestVisualContract?.contractContentDigest,
    visualIntentContractStatus: latestVisualContract?.status,
    designBranchMode: manifest.designBranch.mode,
    designRequired: manifest.designBranch.required,
    repositorySnapshotId,
    repositoryCommitSha,
    baselineRequirementRevisionIds: activeBaseline?.requirementRevisions,
    unresolvedDiscoveryIds,
    externalDesignValidationErrors
  };

  const staleness = evaluateConditionalArtifactPlanStaleness(plan, liveInputs);
  const readiness = evaluateConditionalArtifactPlanReadiness(plan, liveInputs);

  return {
    liveInputs,
    staleness,
    readiness
  };
}
