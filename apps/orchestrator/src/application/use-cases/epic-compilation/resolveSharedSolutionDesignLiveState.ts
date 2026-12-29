import { createHash } from 'node:crypto';
import {
  evaluateSharedSolutionDesignReadiness,
  evaluateSharedSolutionDesignStaleness,
  getTargetArchitectureMode,
  isBlockingCandidateFinding,
  resolveEffectiveArchitecturePolicy,
  type CandidateFinding,
  type DesignArtifactRevision,
  type EngineeringDecision,
  type EpicArchitectureFoundationRevision,
  type EpicBehavioralSpecRevision,
  type EpicCompilationCandidate,
  type EpicSharedSolutionDesignRevision,
  type EpicVisualIntentContractRevision,
  type Instant,
  type RepositoryContextSnapshot,
  type RequirementsBaseline,
  type ResolvedEffectiveArchitecturePolicy,
  type SharedSolutionDesignReadinessReport,
  type SharedSolutionDesignStalenessReport
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export function computeEngineeringDecisionDigest(decision: EngineeringDecision): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        id: decision.id,
        state: decision.state,
        statement: decision.statement,
        rationale: decision.rationale,
        acceptedBy: decision.acceptedBy ?? null,
        acceptedAt: decision.acceptedAt ?? null,
        supersedes: decision.supersedes ?? null
      })
    )
    .digest('hex');
}

export interface SharedSolutionDesignLiveInputs {
  readonly effectivePolicy: ResolvedEffectiveArchitecturePolicy;
  readonly latestBaseline?: RequirementsBaseline;
  readonly approvedBaselineDigest?: string;
  readonly latestBehavioralSpec?: EpicBehavioralSpecRevision;
  readonly latestArchitectureFoundation?: EpicArchitectureFoundationRevision;
  readonly repositorySnapshot?: RepositoryContextSnapshot;
  readonly engineeringDecisions: readonly EngineeringDecision[];
  readonly policyConstraints: readonly { readonly revisionId: string; readonly digest: string }[];
  readonly productDesignSystem?: DesignArtifactRevision;
  readonly initiativeDesignPackage?: DesignArtifactRevision;
  readonly latestVisualIntentContract?: EpicVisualIntentContractRevision;
  readonly openBlockingFindings: readonly CandidateFinding[];
  readonly approvedPolicyExceptionIds: ReadonlySet<string>;
  readonly resolvedFounderDecisionIds: ReadonlySet<string>;
}

export async function loadSharedSolutionDesignLiveInputs(input: {
  readonly candidate: EpicCompilationCandidate;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly now: Instant;
}): Promise<SharedSolutionDesignLiveInputs> {
  const { candidate, requirementsRepo, epicCompilationRepo, architecturePolicyRepo, now } = input;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };

  const targetMode = getTargetArchitectureMode(candidate.inputManifest.target);
  const repositoryId = candidate.inputManifest.target.repositoryId;

  let effectivePolicy: ResolvedEffectiveArchitecturePolicy;
  const approvedPolicyExceptionIds = new Set<string>();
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
    for (const exc of exceptions) {
      if (exc.status === 'APPROVED') {
        approvedPolicyExceptionIds.add(exc.id);
      }
    }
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
  const approvedBaselineDigest = latestBaseline
    ? createHash('sha256')
        .update(
          JSON.stringify({
            id: latestBaseline.id,
            requirementRevisions: [...latestBaseline.requirementRevisions].sort(),
            policyConstraintRevisions: [...latestBaseline.policyConstraintRevisions].sort()
          })
        )
        .digest('hex')
    : undefined;

  const [latestBehavioralSpec, latestArchitectureFoundation, latestVisualIntentContract] =
    await Promise.all([
      epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
      epicCompilationRepo.getLatestArchitectureFoundationRevision(
        candidate.id,
        candidate.productId
      ),
      epicCompilationRepo.getLatestVisualIntentContractRevision(candidate.id, candidate.productId)
    ]);

  const isUnseededGreenfield =
    candidate.inputManifest.target.mode === 'greenfield-planning-only' &&
    candidate.inputManifest.target.targetStatus !== 'seeded-pending-revalidation';

  let repositorySnapshot: RepositoryContextSnapshot | undefined;
  if (repositoryId && !isUnseededGreenfield) {
    repositorySnapshot = await requirementsRepo.getLatestRepositoryContextSnapshot(
      candidate.productId,
      repositoryId
    );
  }

  const engineeringDecisions = latestBaseline
    ? await requirementsRepo.listEngineeringDecisions({
        baselineId: latestBaseline.id,
        scope
      })
    : [];

  const policyConstraints = (latestBaseline?.policyConstraintRevisions ?? []).map((revId) => ({
    revisionId: revId,
    digest: approvedBaselineDigest ?? ''
  }));

  const [productDesignSystem, initiativeDesignPackage] = await Promise.all([
    candidate.inputManifest.designBranch.productDesignSystemRevisionId
      ? requirementsRepo.getDesignArtifactRevision(
          candidate.inputManifest.designBranch.productDesignSystemRevisionId,
          scope
        )
      : Promise.resolve(undefined),
    candidate.inputManifest.designBranch.initiativeDesignPackageRevisionId
      ? requirementsRepo.getDesignArtifactRevision(
          candidate.inputManifest.designBranch.initiativeDesignPackageRevisionId,
          scope
        )
      : Promise.resolve(undefined)
  ]);

  const allFindings = await requirementsRepo.listCandidateFindings(scope);
  const openBlockingFindings = allFindings.filter(isBlockingCandidateFinding);

  const founderDecisions = await requirementsRepo.listFounderDecisionRecords(scope);
  const resolvedFounderDecisionIds = new Set<string>(founderDecisions.map((fd) => fd.id));

  return {
    effectivePolicy,
    ...(latestBaseline ? { latestBaseline } : {}),
    ...(approvedBaselineDigest ? { approvedBaselineDigest } : {}),
    ...(latestBehavioralSpec ? { latestBehavioralSpec } : {}),
    ...(latestArchitectureFoundation ? { latestArchitectureFoundation } : {}),
    ...(repositorySnapshot ? { repositorySnapshot } : {}),
    engineeringDecisions,
    policyConstraints,
    ...(productDesignSystem ? { productDesignSystem } : {}),
    ...(initiativeDesignPackage ? { initiativeDesignPackage } : {}),
    ...(latestVisualIntentContract ? { latestVisualIntentContract } : {}),
    openBlockingFindings,
    approvedPolicyExceptionIds,
    resolvedFounderDecisionIds
  };
}

export function evaluateSharedSolutionDesignLiveReports(input: {
  readonly revision: EpicSharedSolutionDesignRevision;
  readonly live: SharedSolutionDesignLiveInputs;
}): {
  readonly staleness: SharedSolutionDesignStalenessReport;
  readonly readiness: SharedSolutionDesignReadinessReport;
} {
  const { revision, live } = input;
  const staleness = evaluateSharedSolutionDesignStaleness({
    pinnedInputs: revision.pinnedInputs,
    ...(live.latestBaseline ? { liveApprovedBaselineId: live.latestBaseline.id } : {}),
    ...(live.approvedBaselineDigest
      ? { liveApprovedBaselineDigest: live.approvedBaselineDigest }
      : {}),
    ...(live.latestBehavioralSpec
      ? {
          liveBehavioralSpecRevisionId: live.latestBehavioralSpec.id,
          liveBehavioralSpecContentDigest: live.latestBehavioralSpec.specContentDigest
        }
      : {}),
    ...(live.effectivePolicy.basePolicy
      ? { livePolicyRevisionId: live.effectivePolicy.basePolicy.policyRevisionId }
      : {}),
    ...(live.effectivePolicy.effectivePolicyDigest
      ? { liveEffectivePolicyDigest: live.effectivePolicy.effectivePolicyDigest }
      : {}),
    ...(live.latestArchitectureFoundation
      ? {
          liveArchitectureFoundationRevisionId: live.latestArchitectureFoundation.id,
          liveArchitectureFoundationContentDigest:
            live.latestArchitectureFoundation.foundationContentDigest
        }
      : {}),
    ...(live.repositorySnapshot
      ? {
          liveRepositorySnapshotId: live.repositorySnapshot.id,
          liveRepositoryCommitSha: live.repositorySnapshot.commitSha
        }
      : {}),
    liveEngineeringDecisions: live.engineeringDecisions.map((d) => ({
      decisionId: d.id,
      state: d.state,
      digest: computeEngineeringDecisionDigest(d)
    })),
    livePolicyConstraints: live.policyConstraints,
    liveDesignArtifacts: {
      ...(live.productDesignSystem
        ? {
            productDesignSystemRevisionId: live.productDesignSystem.id,
            productDesignSystemDigest: live.productDesignSystem.manifestDigest
          }
        : {}),
      ...(live.initiativeDesignPackage
        ? {
            initiativeDesignPackageRevisionId: live.initiativeDesignPackage.id,
            initiativeDesignPackageDigest: live.initiativeDesignPackage.manifestDigest
          }
        : {})
    }
  });

  const liveAcceptedEngineeringDecisionIds = new Set<string>(
    live.engineeringDecisions.filter((d) => d.state === 'ACCEPTED').map((d) => d.id)
  );

  const designFindingsCount = live.openBlockingFindings.filter(
    (f) => f.id.startsWith('finding-ssd-') || f.id.startsWith('finding-arch-')
  ).length;

  const readiness = evaluateSharedSolutionDesignReadiness({
    revision,
    validationContext: {
      ...(live.effectivePolicy.basePolicy
        ? { policyProfileKind: live.effectivePolicy.basePolicy.profileKind }
        : {}),
      hasDomainModelingException: live.effectivePolicy.appliedExceptions.length > 0,
      ...(live.repositorySnapshot ? { repositorySnapshot: live.repositorySnapshot } : {})
    },
    staleness,
    openBlockingFindingsCount: designFindingsCount,
    liveAcceptedEngineeringDecisionIds,
    liveApprovedPolicyExceptionIds: live.approvedPolicyExceptionIds,
    liveResolvedFounderDecisionIds: live.resolvedFounderDecisionIds
  });

  return { staleness, readiness };
}
