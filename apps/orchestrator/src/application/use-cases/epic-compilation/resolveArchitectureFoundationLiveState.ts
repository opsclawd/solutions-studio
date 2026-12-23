import {
  createArchitecturePolicyRevisionId,
  evaluateArchitectureFoundationReadiness,
  evaluateArchitectureFoundationStaleness,
  getTargetArchitectureMode,
  isBlockingCandidateFinding,
  resolveEffectiveArchitecturePolicy,
  type ArchitectureFoundationReadinessReport,
  type ArchitectureFoundationStalenessReport,
  type CandidateFinding,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicCompilationCandidate,
  type GreenfieldSeedEvidence,
  type Instant,
  type RequirementsBaseline,
  type ResolvedEffectiveArchitecturePolicy
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export interface ArchitectureFoundationLiveInputs {
  readonly effectivePolicy: ResolvedEffectiveArchitecturePolicy;
  readonly latestBaseline?: RequirementsBaseline;
  readonly latestBehavioralSpec?: EpicBehavioralSpecRevision;
  readonly liveTargetSnapshotId?: string;
  readonly liveTargetCommitSha?: string;
  readonly latestSeedEvidence?: GreenfieldSeedEvidence;
  readonly openBlockingFindings: readonly CandidateFinding[];
  readonly liveDecisionDigests: Readonly<Record<string, string>>;
}

export async function loadArchitectureFoundationLiveInputs(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly jobRepo?: IBackgroundJobRepository;
  readonly now: Instant;
}): Promise<ArchitectureFoundationLiveInputs> {
  const { candidate, requirementsRepo, epicCompilationRepo, architecturePolicyRepo, now } = input;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };

  const targetMode = getTargetArchitectureMode(candidate.inputManifest.target);
  const repositoryId = candidate.inputManifest.target.repositoryId;

  let effectivePolicy: ResolvedEffectiveArchitecturePolicy;
  if (architecturePolicyRepo) {
    const activePolicy = await architecturePolicyRepo.findActivePolicyForProduct(
      candidate.productId
    );
    const [revisions, exceptions] = activePolicy
      ? await Promise.all([
          architecturePolicyRepo.listRevisionsForPolicy(candidate.productId, activePolicy.id),
          architecturePolicyRepo.listExceptionsForPolicy(candidate.productId, activePolicy.id)
        ])
      : [[], []];
    effectivePolicy = resolveEffectiveArchitecturePolicy({
      productId: candidate.productId,
      target: {
        mode: targetMode,
        ...(repositoryId ? { repositoryId } : {})
      },
      initiativeId: candidate.initiativeId,
      policy: activePolicy,
      revisions,
      exceptions,
      now
    });
  } else {
    effectivePolicy = {
      status: 'missing-approval',
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      ...(repositoryId ? { repositoryId } : {}),
      targetMode,
      evaluatedAt: now,
      appliedExceptions: [],
      blockers: []
    };
  }

  const baselines = await requirementsRepo.listRequirementsBaselines(scope);
  const latestBaseline = baselines.length > 0 ? baselines[baselines.length - 1] : undefined;

  const latestBehavioralSpec = await epicCompilationRepo.getLatestBehavioralSpecRevision(
    candidate.id,
    candidate.productId
  );

  let liveTargetSnapshotId: string | undefined;
  let liveTargetCommitSha: string | undefined;
  let latestSeedEvidence: GreenfieldSeedEvidence | undefined;
  if (repositoryId) {
    const snap = await requirementsRepo.getLatestRepositoryContextSnapshot(
      candidate.productId,
      repositoryId
    );
    liveTargetSnapshotId = snap?.id;
    liveTargetCommitSha = snap?.commitSha;
    latestSeedEvidence = await epicCompilationRepo.getLatestGreenfieldSeedEvidence({
      candidateId: candidate.id,
      productId: candidate.productId,
      repositoryId
    });
  }

  const allFindings = await requirementsRepo.listCandidateFindings(scope);
  const openBlockingFindings = allFindings.filter(isBlockingCandidateFinding);

  const liveDecisionDigests: Record<string, string> = {};
  if (latestBaseline) {
    liveDecisionDigests[latestBaseline.id] = candidate.inputManifest.approvedBaselineDigest ?? '';
  }

  return {
    effectivePolicy,
    ...(latestBaseline ? { latestBaseline } : {}),
    ...(latestBehavioralSpec ? { latestBehavioralSpec } : {}),
    ...(liveTargetSnapshotId ? { liveTargetSnapshotId } : {}),
    ...(liveTargetCommitSha ? { liveTargetCommitSha } : {}),
    ...(latestSeedEvidence ? { latestSeedEvidence } : {}),
    openBlockingFindings,
    liveDecisionDigests
  };
}

export function evaluateArchitectureFoundationLiveReports(input: {
  readonly revision: EpicArchitectureFoundationRevision;
  readonly live: ArchitectureFoundationLiveInputs;
}): {
  readonly staleness: ArchitectureFoundationStalenessReport;
  readonly readiness: ArchitectureFoundationReadinessReport;
} {
  const { revision, live } = input;
  const staleness = evaluateArchitectureFoundationStaleness({
    revision,
    ...(live.effectivePolicy.basePolicy
      ? { livePolicyRevisionId: live.effectivePolicy.basePolicy.policyRevisionId }
      : {}),
    ...(live.effectivePolicy.effectivePolicyDigest
      ? { liveEffectivePolicyDigest: live.effectivePolicy.effectivePolicyDigest }
      : {}),
    ...(live.latestBaseline ? { liveApprovedBaselineId: live.latestBaseline.id } : {}),
    ...(live.latestBehavioralSpec
      ? {
          liveBehavioralSpecRevisionId: live.latestBehavioralSpec.id,
          liveBehavioralSpecContentDigest: live.latestBehavioralSpec.specContentDigest
        }
      : {}),
    ...(live.liveTargetSnapshotId ? { liveTargetSnapshotId: live.liveTargetSnapshotId } : {}),
    ...(live.liveTargetCommitSha ? { liveTargetCommitSha: live.liveTargetCommitSha } : {}),
    ...(live.latestSeedEvidence
      ? { liveSeedEvidenceDigest: live.latestSeedEvidence.seedEvidenceDigest }
      : {}),
    liveDecisionDigests: live.liveDecisionDigests
  });

  const policyConflictsInArch = live.effectivePolicy.blockers.filter(
    (b) =>
      b.code === 'ARCHITECTURE_POLICY_CONFLICT' ||
      b.code === 'INVALID_OR_STALE_POLICY_EXCEPTION' ||
      b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY'
  );

  const archFindingsCount = live.openBlockingFindings.filter((f) =>
    f.id.startsWith('finding-arch-')
  ).length;

  const readiness = evaluateArchitectureFoundationReadiness({
    revision,
    staleness,
    openConflictsCount: archFindingsCount + policyConflictsInArch.length,
    policyContext: {
      ...(live.effectivePolicy.basePolicy
        ? { profileKind: live.effectivePolicy.basePolicy.profileKind }
        : {}),
      ...(live.effectivePolicy.effectiveDecisions
        ? {
            deploymentTopology: live.effectivePolicy.effectiveDecisions.deploymentTopology,
            domainModelingIntensity: live.effectivePolicy.effectiveDecisions.domainModelingIntensity
          }
        : {}),
      hasDeploymentTopologyException: live.effectivePolicy.appliedExceptions.length > 0,
      hasDomainModelingException: live.effectivePolicy.appliedExceptions.length > 0
    }
  });

  return { staleness, readiness };
}

export function extractPolicyRevisionIdOrUndefined(
  revision: EpicArchitectureFoundationRevision
): string | undefined {
  try {
    return createArchitecturePolicyRevisionId(revision.pinnedInputs.policyRevisionId);
  } catch {
    return undefined;
  }
}
