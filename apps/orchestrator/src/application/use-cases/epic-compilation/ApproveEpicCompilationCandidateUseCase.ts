import { randomUUID } from 'node:crypto';
import {
  createEpicCandidateApprovalRecord,
  createEpicCandidateApprovalId,
  EpicCandidateApprovalBlockedError,
  EpicCandidateApprovalConflictError,
  EpicCompilationCandidateNotFoundError,
  evaluateEpicCandidateApprovalStatus,
  HumanActorRequiredForApprovalError,
  now as nowInstant,
  type AuthenticatedActor,
  type EpicCandidateApprovalEvaluation,
  type EpicCandidateApprovalRecord,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicCompilationReadinessReport,
  type InitiativeId,
  type Instant,
  type ProductId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface ApproveEpicCompilationCandidateInput {
  readonly productId: ProductId;
  readonly initiativeId: InitiativeId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly expectedCandidateVersion: number;
  readonly expectedCandidateDigest: string;
  readonly expectedAcceptanceContractRevisionId: string;
  readonly expectedAcceptanceContractDigest: string;
  readonly rationale: string;
  readonly confirmSeedEvidenceAttestation?: boolean;
  readonly seedAttestationNote?: string;
  readonly actor: AuthenticatedActor;
}

export interface ApproveEpicCompilationCandidateOutput {
  readonly approval: EpicCandidateApprovalRecord;
  readonly approvalEvaluation: EpicCandidateApprovalEvaluation;
  readonly readiness: EpicCompilationReadinessReport;
  readonly candidate: EpicCompilationCandidate;
}

export class ApproveEpicCompilationCandidateUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(
    input: ApproveEpicCompilationCandidateInput
  ): Promise<ApproveEpicCompilationCandidateOutput> {
    this.authz.authorize(input.actor, 'product:manage');

    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Actor '${input.actor.id}' of type '${input.actor.actorType}' cannot approve epic candidates. Only authenticated human actors are permitted.`
      );
    }

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    if (candidate.version !== input.expectedCandidateVersion) {
      throw new EpicCandidateApprovalConflictError(
        candidate.id,
        `Expected candidate version ${input.expectedCandidateVersion}, current version is ${candidate.version}`
      );
    }

    const now = nowInstant();
    const [readiness, live, latestExistingApproval] = await Promise.all([
      evaluateLiveCandidateReadiness({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        requireWholeEpicArtifacts: true,
        now
      }),
      loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo,
        now
      }),
      this.epicCompilationRepo.getLatestCandidateApproval(candidate.id, candidate.productId)
    ]);

    if (!readiness.canApproveForExecution) {
      throw new EpicCandidateApprovalBlockedError(
        candidate.id,
        readiness.blockers.map((b) => `${b.code}: ${b.message}`)
      );
    }

    if (!live.latestAcceptanceContract) {
      throw new EpicCandidateApprovalBlockedError(candidate.id, [
        'ACCEPTANCE_CONTRACT_MISSING: Acceptance contract must exist before approval'
      ]);
    }

    const contract = live.latestAcceptanceContract;
    if (
      contract.id !== input.expectedAcceptanceContractRevisionId ||
      contract.acceptanceContractDigest !== input.expectedAcceptanceContractDigest
    ) {
      throw new EpicCandidateApprovalConflictError(
        candidate.id,
        `Acceptance contract mismatch: expected '${input.expectedAcceptanceContractRevisionId}' (${input.expectedAcceptanceContractDigest}), live is '${contract.id}' (${contract.acceptanceContractDigest})`
      );
    }

    const digestResult = buildLiveCandidateDigestManifest({
      live,
      acceptanceContract: contract
    });
    if (!digestResult) {
      throw new EpicCandidateApprovalBlockedError(candidate.id, [
        'Unable to assemble live candidate digest manifest'
      ]);
    }

    if (digestResult.candidateDigest !== input.expectedCandidateDigest) {
      throw new EpicCandidateApprovalConflictError(
        candidate.id,
        `Candidate digest mismatch: expected '${input.expectedCandidateDigest}', live digest is '${digestResult.candidateDigest}'`
      );
    }

    const isGreenfieldSeeded =
      candidate.inputManifest.target.mode === 'registered-execution' &&
      candidate.inputManifest.target.architectureOrigin === 'greenfield-seeded';

    let seedEvidenceConfirmation:
      | {
          readonly seedEvidenceId: NonNullable<
            Extract<
              typeof candidate.inputManifest.target,
              { mode: 'registered-execution' }
            >['verifiedSeedEvidenceRef']
          >['seedEvidenceId'];
          readonly commitSha: string;
          readonly confirmedAt: Instant;
          readonly attestationNote: string;
        }
      | undefined;

    if (isGreenfieldSeeded && candidate.inputManifest.target.mode === 'registered-execution') {
      const seedRef = candidate.inputManifest.target.verifiedSeedEvidenceRef;
      if (!seedRef) {
        throw new EpicCandidateApprovalBlockedError(candidate.id, [
          'GREENFIELD_SEED_EVIDENCE_UNVERIFIED: Missing verifiedSeedEvidenceRef'
        ]);
      }
      if (input.confirmSeedEvidenceAttestation !== true) {
        throw new EpicCandidateApprovalBlockedError(candidate.id, [
          'Founder must explicitly confirm greenfield seed evidence attestation (confirmSeedEvidenceAttestation = true)'
        ]);
      }
      seedEvidenceConfirmation = {
        seedEvidenceId: seedRef.seedEvidenceId,
        commitSha: seedRef.commitSha,
        confirmedAt: now,
        attestationNote:
          input.seedAttestationNote?.trim() ||
          `Founder confirmed operator seed attestation for commit ${seedRef.commitSha}`
      };
    }

    const approvalRecord = createEpicCandidateApprovalRecord({
      id: createEpicCandidateApprovalId(`eca-${randomUUID()}`),
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      candidateVersion: candidate.candidateVersion,
      candidateDigest: digestResult.candidateDigest,
      digestManifest: digestResult.manifest,
      acceptanceContractRevisionId: contract.id,
      acceptanceContractDigest: contract.acceptanceContractDigest,
      ...(seedEvidenceConfirmation ? { seedEvidenceConfirmation } : {}),
      actor: {
        id: input.actor.id,
        name: input.actor.name || input.actor.id,
        ...(input.actor.email ? { email: input.actor.email } : {}),
        actorType: 'human'
      },
      decidedAt: now,
      rationale: input.rationale,
      ...(latestExistingApproval && latestExistingApproval.status === 'ACTIVE'
        ? { supersedesApprovalId: latestExistingApproval.id }
        : {})
    });

    const persisted = await this.epicCompilationRepo.approveCandidateAtomic({
      candidateId: candidate.id,
      productId: candidate.productId,
      expectedCandidateVersion: input.expectedCandidateVersion,
      expectedCandidateDigest: digestResult.candidateDigest,
      approvalRecord,
      updatedReadiness: readiness,
      now
    });

    const approvalEvaluation = evaluateEpicCandidateApprovalStatus({
      candidate: persisted.candidate,
      liveReadiness: readiness,
      liveCandidateDigest: digestResult.candidateDigest,
      latestApproval: persisted.approval,
      evaluatedAt: now
    });

    return {
      approval: persisted.approval,
      approvalEvaluation,
      readiness,
      candidate: persisted.candidate
    };
  }
}
