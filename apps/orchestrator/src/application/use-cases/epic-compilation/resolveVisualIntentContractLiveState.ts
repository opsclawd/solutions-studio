import { createHash } from 'node:crypto';
import type {
  ConfirmedDesignObservation,
  EpicCompilationCandidate,
  EpicVisualIntentContractRevision,
  VisualIntentLiveInputs,
  VisualIntentReadinessEvaluation,
  VisualIntentStalenessEvaluation
} from '@solutions-studio/domain';
import {
  createInitiativeScope,
  createProductScope,
  evaluateVisualIntentContractReadiness,
  evaluateVisualIntentContractStaleness,
  getTargetArchitectureMode,
  now as nowInstant,
  resolveEffectiveArchitecturePolicy
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export function computeConfirmedObservationsDigest(
  observations: readonly ConfirmedDesignObservation[]
): string {
  const canonical = [...observations]
    .map((o) => ({
      observationId: o.observationId,
      designArtifactId: o.designArtifactId,
      designRevisionId: o.designRevisionId,
      screenId: o.screenId,
      regionRef: o.regionRef ?? null,
      observedElement: o.observedElement,
      behavioralNote: o.behavioralNote ?? null,
      confirmedBy: o.confirmedBy,
      confirmedAt: o.confirmedAt
    }))
    .sort((a, b) => a.observationId.localeCompare(b.observationId));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export interface VisualIntentLiveStateResult {
  readonly liveInputs: VisualIntentLiveInputs;
  readonly staleness: VisualIntentStalenessEvaluation;
  readonly readiness: VisualIntentReadinessEvaluation;
}

export async function resolveVisualIntentContractLiveState(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly contract: EpicVisualIntentContractRevision;
  readonly requirementsRepo: IRequirementsRepository;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<VisualIntentLiveStateResult> {
  const { candidate, contract } = params;
  const manifest = candidate.inputManifest;

  const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);
  const baselines = await params.requirementsRepo.listRequirementsBaselines(scope);
  const sortedBaselines = [...baselines].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const activeBaseline = sortedBaselines[0];
  const latestSpec = await params.epicCompilationRepo.getLatestBehavioralSpecRevision(
    candidate.id,
    candidate.productId
  );
  const observations = await params.epicCompilationRepo.listCandidateConfirmedDesignObservations(
    candidate.id,
    candidate.productId
  );
  const confirmedDesignObservationsDigest = computeConfirmedObservationsDigest(observations);

  const findings = await params.requirementsRepo.listCandidateFindings(scope);
  const openBlockingFindingsCount = findings.filter(
    (f) => f.disposition === 'OPEN' && f.severity === 'blocker' && f.id.startsWith('find-design-')
  ).length;

  const productDesignSystemRevisionId = manifest.designBranch.productDesignSystemRevisionId;
  let productDesignSystemManifestDigest = manifest.designBranch.productDesignSystemDigest;
  let productDesignSystemActive: boolean | undefined;

  const initiativeDesignPackageRevisionId = manifest.designBranch.initiativeDesignPackageRevisionId;
  let initiativeDesignPackageManifestDigest = manifest.designBranch.initiativeDesignPackageDigest;
  let initiativeDesignPackageActive: boolean | undefined;

  const productScope = createProductScope(candidate.productId);
  if (contract.pinnedInputs.productDesignSystem) {
    const rev = await params.requirementsRepo.getDesignArtifactRevision(
      contract.pinnedInputs.productDesignSystem.revisionId,
      productScope
    );
    if (rev) {
      const artifact = await params.requirementsRepo.getDesignArtifact(
        rev.designArtifactId,
        candidate.productId
      );
      productDesignSystemActive =
        Boolean(artifact && artifact.lifecycleState === 'ACTIVE') &&
        rev.visualIntentStatus !== 'SUPERSEDED';
    } else {
      productDesignSystemActive = false;
    }
  }
  if (contract.pinnedInputs.initiativeDesignPackage) {
    const rev = await params.requirementsRepo.getDesignArtifactRevision(
      contract.pinnedInputs.initiativeDesignPackage.revisionId,
      scope
    );
    if (rev) {
      const artifact = await params.requirementsRepo.getDesignArtifact(
        rev.designArtifactId,
        candidate.productId
      );
      initiativeDesignPackageActive =
        Boolean(artifact && artifact.lifecycleState === 'ACTIVE') &&
        rev.visualIntentStatus !== 'SUPERSEDED';
    } else {
      initiativeDesignPackageActive = false;
    }
  }
  if (initiativeDesignPackageRevisionId) {
    const rev = await params.requirementsRepo.getDesignArtifactRevision(
      initiativeDesignPackageRevisionId,
      scope
    );
    if (rev) {
      initiativeDesignPackageManifestDigest = rev.manifestDigest;
    }
  }
  if (productDesignSystemRevisionId) {
    const rev = await params.requirementsRepo.getDesignArtifactRevision(
      productDesignSystemRevisionId,
      productScope
    );
    if (rev) {
      productDesignSystemManifestDigest = rev.manifestDigest;
    }
  }

  let policyRevisionId = manifest.architecturePolicyRef?.policyRevisionId;
  let effectivePolicyDigest =
    manifest.architecturePolicyRef?.effectivePolicyDigest ??
    manifest.architecturePolicyRef?.policyDigest;
  if (params.architecturePolicyRepo) {
    const activePolicy = await params.architecturePolicyRepo.findActivePolicyForProduct(
      candidate.productId
    );
    if (activePolicy) {
      const [revisions, exceptions] = await Promise.all([
        params.architecturePolicyRepo.listRevisionsForPolicy(candidate.productId, activePolicy.id),
        params.architecturePolicyRepo.listExceptionsForPolicy(candidate.productId, activePolicy.id)
      ]);
      const resolved = resolveEffectiveArchitecturePolicy({
        productId: candidate.productId,
        target: {
          mode: getTargetArchitectureMode(manifest.target),
          ...(manifest.target.repositoryId ? { repositoryId: manifest.target.repositoryId } : {})
        },
        initiativeId: candidate.initiativeId,
        policy: activePolicy,
        revisions,
        exceptions,
        now: nowInstant()
      });
      if (resolved.basePolicy && resolved.effectivePolicyDigest) {
        policyRevisionId = resolved.basePolicy.policyRevisionId;
        effectivePolicyDigest = resolved.effectivePolicyDigest;
      }
    }
  }

  const liveInputs: VisualIntentLiveInputs = {
    approvedBaselineId: activeBaseline?.id ?? manifest.approvedBaselineId ?? '',
    approvedBaselineDigest: manifest.approvedBaselineDigest ?? '',
    ...(latestSpec
      ? {
          behavioralSpecRevisionId: latestSpec.id,
          behavioralSpecDigest: latestSpec.specContentDigest
        }
      : {}),
    ...(policyRevisionId ? { policyRevisionId } : {}),
    ...(effectivePolicyDigest ? { effectivePolicyDigest } : {}),
    ...(productDesignSystemRevisionId ? { productDesignSystemRevisionId } : {}),
    ...(productDesignSystemManifestDigest ? { productDesignSystemManifestDigest } : {}),
    ...(productDesignSystemActive !== undefined ? { productDesignSystemActive } : {}),
    ...(initiativeDesignPackageRevisionId ? { initiativeDesignPackageRevisionId } : {}),
    ...(initiativeDesignPackageManifestDigest ? { initiativeDesignPackageManifestDigest } : {}),
    ...(initiativeDesignPackageActive !== undefined ? { initiativeDesignPackageActive } : {}),
    confirmedDesignObservationsDigest,
    openBlockingFindingsCount
  };

  const staleness = evaluateVisualIntentContractStaleness(contract, liveInputs);
  const readiness = evaluateVisualIntentContractReadiness(contract, liveInputs);

  return { liveInputs, staleness, readiness };
}
