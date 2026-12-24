import {
  EpicCandidateApprovalBlockedError,
  EpicCandidateApprovalStaleError,
  evaluateEpicCandidateApprovalStatus,
  isLegacyScope,
  now as nowInstant,
  type InitiativeScope,
  type RequirementsBaselineId
} from '@solutions-studio/domain';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export async function assertCandidateApprovedForExport(input: {
  readonly scope?: InitiativeScope;
  readonly baselineId: RequirementsBaselineId;
  readonly epicCompilationRepo?: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
}): Promise<void> {
  if (!input.epicCompilationRepo || !input.scope || isLegacyScope(input.scope)) {
    return;
  }

  const candidates = await input.epicCompilationRepo.listCandidates(
    input.scope.productId,
    input.scope.initiativeId
  );
  if (candidates.length === 0) {
    return;
  }

  // Prefer the newest candidate pinned to this baseline, or latest candidate for the initiative
  const candidate =
    candidates.find((c) => c.inputManifest.approvedBaselineId === input.baselineId) ??
    candidates[0]!;

  const now = nowInstant();
  const [readiness, live, latestApproval] = await Promise.all([
    evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: input.requirementsRepo,
      epicCompilationRepo: input.epicCompilationRepo,
      architecturePolicyRepo: input.architecturePolicyRepo,
      requireWholeEpicArtifacts: true,
      now
    }),
    loadLiveEpicAcceptanceInputs({
      candidate,
      requirementsRepo: input.requirementsRepo,
      epicCompilationRepo: input.epicCompilationRepo,
      architecturePolicyRepo: input.architecturePolicyRepo,
      now
    }),
    input.epicCompilationRepo.getLatestCandidateApproval(candidate.id, candidate.productId)
  ]);

  const digestResult = live.latestAcceptanceContract
    ? buildLiveCandidateDigestManifest({
        live,
        acceptanceContract: live.latestAcceptanceContract
      })
    : undefined;

  const evaluation = evaluateEpicCandidateApprovalStatus({
    candidate,
    liveReadiness: readiness,
    liveCandidateDigest: digestResult?.candidateDigest,
    latestApproval,
    evaluatedAt: now
  });

  if (evaluation.disposition === 'STALE_APPROVAL') {
    throw new EpicCandidateApprovalStaleError(candidate.id, evaluation.staleReasons);
  }

  if (evaluation.disposition !== 'APPROVED' || !evaluation.isApprovedForExecution) {
    const reasons =
      readiness.blockers.length > 0
        ? readiness.blockers.map((b) => `${b.code}: ${b.message}`)
        : [`Approval disposition is '${evaluation.disposition}'`];
    throw new EpicCandidateApprovalBlockedError(candidate.id, reasons);
  }
}
