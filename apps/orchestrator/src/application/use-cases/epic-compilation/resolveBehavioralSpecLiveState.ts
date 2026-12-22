import { createHash } from 'node:crypto';
import {
  evaluateBehavioralSpecReadiness,
  evaluateBehavioralSpecStaleness,
  isBlockingCandidateFinding,
  isBlockingClarificationProposal,
  type CandidateFinding,
  type ClarificationProposal,
  type ConfirmedDesignObservation,
  type DesignArtifactRevisionId,
  type EngineeringDecision,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type EpicCompilationCandidate,
  type FounderDecisionRecord,
  type InitiativeScope,
  type NonDecisionRemediationPath,
  type PinnedDecisionRevisionRef,
  type PinnedSourceRevisionRef,
  type PolicyConstraintRevision,
  type RepositorySnapshotId,
  type RequirementRevision,
  type RequirementsBaseline
} from '@solutions-studio/domain';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export interface BehavioralSpecLiveInputs {
  readonly latestBaseline?: RequirementsBaseline;
  readonly acceptedRequirements: readonly RequirementRevision[];
  readonly acceptedPolicies: readonly PolicyConstraintRevision[];
  readonly activeSourceRevisions: readonly PinnedSourceRevisionRef[];
  readonly liveRepositorySnapshotId?: RepositorySnapshotId;
  readonly liveCommitSha?: string;
  readonly liveRepositorySnapshotDigest?: string;
  readonly liveDesignRevisionIds: readonly DesignArtifactRevisionId[];
  readonly persistedConfirmedObservations: readonly ConfirmedDesignObservation[];
  readonly founderDecisions: readonly FounderDecisionRecord[];
  readonly engineeringDecisions: readonly EngineeringDecision[];
  readonly decisionRevisions: readonly PinnedDecisionRevisionRef[];
  readonly findings: readonly CandidateFinding[];
  readonly proposals: readonly ClarificationProposal[];
  readonly remediationPaths: readonly NonDecisionRemediationPath[];
}

function sha256(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export async function loadBehavioralSpecLiveInputs(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly requirementsRepo: IRequirementsRepository;
  readonly jobRepo?: IBackgroundJobRepository;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
}): Promise<BehavioralSpecLiveInputs> {
  const { candidate, requirementsRepo, jobRepo, epicCompilationRepo } = input;
  const scope: InitiativeScope = {
    kind: 'initiative',
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };

  const baselines = await requirementsRepo.listRequirementsBaselines(scope);
  const latestBaseline = baselines.length > 0 ? baselines[baselines.length - 1] : undefined;

  const reqIds = await requirementsRepo.listRequirementIds(scope);
  const acceptedRequirements: RequirementRevision[] = [];
  for (const reqId of reqIds) {
    const revs = await requirementsRepo.listRequirementRevisions(reqId, scope);
    const latest = revs[revs.length - 1];
    if (latest && latest.reviewState === 'ACCEPTED' && latest.resolutionState === 'CLEAR') {
      acceptedRequirements.push(latest);
    }
  }

  const polIds = await requirementsRepo.listPolicyConstraintIds(scope);
  const acceptedPolicies: PolicyConstraintRevision[] = [];
  for (const polId of polIds) {
    const revs = await requirementsRepo.listPolicyConstraintRevisions(polId, scope);
    const latest = revs[revs.length - 1];
    if (latest && latest.state === 'ACCEPTED') {
      acceptedPolicies.push(latest);
    }
  }

  const sources = await requirementsRepo.listSourcesForScope(scope);
  const activeSourceRevisions: PinnedSourceRevisionRef[] = [];
  for (const src of sources) {
    if (src.archivedAt !== undefined || !src.activeRevision) continue;
    activeSourceRevisions.push({
      sourceId: src.id,
      revisionId: src.activeRevision.id,
      contentHash: src.activeRevision.contentHash
    });
  }

  let liveRepositorySnapshotId: RepositorySnapshotId | undefined;
  let liveCommitSha: string | undefined;
  let liveRepositorySnapshotDigest: string | undefined;
  const target = candidate.inputManifest.target;
  if (target.mode === 'registered-execution' || target.seedEvidenceRef) {
    const repoId =
      target.mode === 'registered-execution'
        ? target.repositoryId
        : target.seedEvidenceRef!.repositoryId;
    const latestSnap = await requirementsRepo.getLatestRepositoryContextSnapshot(
      candidate.productId,
      repoId
    );
    if (latestSnap) {
      liveRepositorySnapshotId = latestSnap.id;
      liveCommitSha = latestSnap.commitSha;
      liveRepositorySnapshotDigest = latestSnap.manifestDigest;
    }
  }

  const designArtifacts = await requirementsRepo.listDesignArtifacts(candidate.productId, {
    initiativeId: candidate.initiativeId
  });
  const liveDesignRevisionIds: DesignArtifactRevisionId[] = [];
  for (const artifact of designArtifacts) {
    if (artifact.lifecycleState === 'ARCHIVED') continue;
    const revId = artifact.approvedRevisionId ?? artifact.activeRevisionId;
    if (revId) {
      liveDesignRevisionIds.push(revId);
    }
  }
  if (candidate.inputManifest.designBranch.productDesignSystemRevisionId) {
    const pdsRev = await requirementsRepo.getDesignArtifactRevision(
      candidate.inputManifest.designBranch.productDesignSystemRevisionId,
      { kind: 'product', productId: candidate.productId }
    );
    if (pdsRev && pdsRev.visualIntentStatus !== 'SUPERSEDED') {
      if (!liveDesignRevisionIds.includes(pdsRev.id)) {
        liveDesignRevisionIds.push(pdsRev.id);
      }
    }
  }
  if (candidate.inputManifest.designBranch.initiativeDesignPackageRevisionId) {
    const pkgRev = await requirementsRepo.getDesignArtifactRevision(
      candidate.inputManifest.designBranch.initiativeDesignPackageRevisionId,
      scope
    );
    if (pkgRev && pkgRev.visualIntentStatus !== 'SUPERSEDED') {
      if (!liveDesignRevisionIds.includes(pkgRev.id)) {
        liveDesignRevisionIds.push(pkgRev.id);
      }
    }
  }

  const persistedConfirmedObservations: ConfirmedDesignObservation[] = [];
  if (jobRepo && candidate.inputManifest.sessionId) {
    const jobs = await jobRepo.listJobs(candidate.productId, {
      initiativeId: candidate.initiativeId,
      kind: 'discovery'
    });
    const sessionJobs = jobs
      .filter((j) =>
        j.resultRefs.some(
          (r) => r.kind === 'discovery-session' && r.id === candidate.inputManifest.sessionId
        )
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latestSessionJob = sessionJobs[0];
    const obs = latestSessionJob?.inputManifest.compilationConfig?.confirmedDesignObservations;
    if (obs && obs.length > 0) {
      persistedConfirmedObservations.push(...obs);
    }
  }
  if (epicCompilationRepo) {
    const candidateObs = await epicCompilationRepo.listCandidateConfirmedDesignObservations(
      candidate.id,
      candidate.productId
    );
    if (candidateObs.length > 0) {
      const merged = mergeObservations(persistedConfirmedObservations, candidateObs);
      persistedConfirmedObservations.length = 0;
      persistedConfirmedObservations.push(...merged);
    }
  }

  const founderDecisions = await requirementsRepo.listFounderDecisionRecords(scope);
  const engineeringDecisions = await requirementsRepo.listEngineeringDecisions({ scope });
  const decisionRevisions: PinnedDecisionRevisionRef[] = [
    ...founderDecisions.map((d) => ({
      kind: 'founder-decision' as const,
      id: d.id,
      revision: d.decisionRevision,
      digest: sha256({
        id: d.id,
        action: d.action,
        decisionContent: d.decisionContent,
        isAcceptedAssumption: d.isAcceptedAssumption
      })
    })),
    ...engineeringDecisions.map((d) => ({
      kind: 'engineering-decision' as const,
      id: d.id,
      digest: sha256({ id: d.id, state: d.state, statement: d.statement })
    })),
    ...acceptedPolicies.map((p) => ({
      kind: 'policy-constraint' as const,
      id: p.id,
      digest: sha256({ id: p.id, statement: p.statement, state: p.state })
    }))
  ];

  const findings = await requirementsRepo.listCandidateFindings(scope);
  const proposals = await requirementsRepo.listClarificationProposals(scope, {
    includeHistory: true
  });
  const remediationPaths = await requirementsRepo.listClarificationRemediationPaths(scope, {
    includeResolved: true
  });

  return {
    ...(latestBaseline ? { latestBaseline } : {}),
    acceptedRequirements,
    acceptedPolicies,
    activeSourceRevisions,
    ...(liveRepositorySnapshotId ? { liveRepositorySnapshotId } : {}),
    ...(liveCommitSha ? { liveCommitSha } : {}),
    ...(liveRepositorySnapshotDigest ? { liveRepositorySnapshotDigest } : {}),
    liveDesignRevisionIds,
    persistedConfirmedObservations,
    founderDecisions,
    engineeringDecisions,
    decisionRevisions,
    findings,
    proposals,
    remediationPaths
  };
}

export function evaluateBehavioralSpecLiveReports(input: {
  readonly spec: EpicBehavioralSpecRevision;
  readonly live: BehavioralSpecLiveInputs;
  readonly extraConfirmedObservations?: readonly ConfirmedDesignObservation[];
}): {
  readonly staleness: EpicBehavioralSpecStalenessReport;
  readonly readiness: EpicBehavioralSpecReadinessReport;
} {
  const { spec, live } = input;
  const combinedObservations =
    input.extraConfirmedObservations && input.extraConfirmedObservations.length > 0
      ? mergeObservations(live.persistedConfirmedObservations, input.extraConfirmedObservations)
      : live.persistedConfirmedObservations;

  const staleness = evaluateBehavioralSpecStaleness({
    spec,
    ...(live.latestBaseline ? { liveLatestBaselineId: live.latestBaseline.id } : {}),
    liveAcceptedRequirementRevisionIds: live.acceptedRequirements.map((r) => r.id),
    liveAcceptedPolicyConstraintRevisionIds: live.acceptedPolicies.map((p) => p.id),
    liveSourceRevisions: live.activeSourceRevisions,
    ...(live.liveRepositorySnapshotId
      ? { liveRepositorySnapshotId: live.liveRepositorySnapshotId }
      : {}),
    ...(live.liveCommitSha ? { liveCommitSha: live.liveCommitSha } : {}),
    liveDesignRevisionIds: live.liveDesignRevisionIds,
    liveConfirmedDesignObservations: combinedObservations,
    liveDecisionRevisions: live.decisionRevisions
  });

  const openFindings = live.findings.filter(isBlockingCandidateFinding);
  const openProposals = live.proposals.filter(isBlockingClarificationProposal);
  const openRemediationPaths = live.remediationPaths.filter((r) => r.status === 'OPEN');

  const readiness = evaluateBehavioralSpecReadiness({
    spec,
    staleness,
    openFindings,
    openProposals,
    openRemediationPaths
  });

  return { staleness, readiness };
}

export function mergeObservations(
  a: readonly ConfirmedDesignObservation[],
  b: readonly ConfirmedDesignObservation[]
): ConfirmedDesignObservation[] {
  const map = new Map<string, ConfirmedDesignObservation>();
  for (const obs of a) map.set(obs.observationId, obs);
  for (const obs of b) map.set(obs.observationId, obs);
  return Array.from(map.values());
}
