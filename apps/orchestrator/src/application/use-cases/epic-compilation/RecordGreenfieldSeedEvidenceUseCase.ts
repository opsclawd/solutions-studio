import crypto from 'node:crypto';
import {
  createEpicCompilationCandidateId,
  createGreenfieldSeedEvidence,
  createGreenfieldSeedEvidenceId,
  createInitiativeId,
  createProductId,
  createRegisteredRepositoryId,
  EpicCompilationCandidateNotFoundError,
  HumanActorRequiredForApprovalError,
  InvalidGreenfieldSeedEvidenceError,
  now as nowInstant,
  validateGreenfieldSeedEvidence,
  type AuthenticatedActor,
  type BranchProtectionAttestationMode,
  type EpicCompilationCandidate,
  type GreenfieldSeedEvidence,
  type GreenfieldSeedGateRunEvidence
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownRepositoryError } from '../product/RepositoryErrors.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface RecordGreenfieldSeedEvidenceInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly repositoryId: string;
  readonly actor: AuthenticatedActor;
  readonly gateRunEvidence: GreenfieldSeedGateRunEvidence;
  readonly ciWorkflowConfigured: boolean;
  readonly ciRequiredCheckName: string;
  readonly branchProtectionConfigured: boolean;
  readonly branchProtectionAttestationMode?: BranchProtectionAttestationMode;
  readonly requiredSdlcLabelsPresent: boolean;
  readonly cleanWorkingTreeVerified: boolean;
  readonly repositoryRegisteredInSdlc: boolean;
  readonly notes?: string;
  readonly evidenceLimitations?: string;
}

export interface RecordGreenfieldSeedEvidenceResult {
  readonly seedEvidence: GreenfieldSeedEvidence;
  readonly candidate: EpicCompilationCandidate;
}

export class RecordGreenfieldSeedEvidenceUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(
    input: RecordGreenfieldSeedEvidenceInput
  ): Promise<RecordGreenfieldSeedEvidenceResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    const repositoryId = createRegisteredRepositoryId(input.repositoryId);
    this.authz.authorize(input.actor, 'product:manage');

    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError('attest greenfield repository seed');
    }

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const repo = await this.requirementsRepo.getRegisteredRepository(repositoryId, productId);
    if (!repo) {
      throw new UnknownRepositoryError(repositoryId);
    }
    if (repo.status !== 'ACTIVE' || repo.refreshStatus !== 'VERIFIED') {
      throw new InvalidGreenfieldSeedEvidenceError(
        `Repository '${repo.repositorySlug}' must be ACTIVE with refreshStatus 'VERIFIED' before recording seed evidence (got status='${repo.status}', refreshStatus='${repo.refreshStatus}')`
      );
    }

    const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
      productId,
      repo.id
    );
    if (!latestSnapshot) {
      throw new InvalidGreenfieldSeedEvidenceError(
        `Repository '${repo.repositorySlug}' lacks a verified RepositoryContextSnapshot`
      );
    }

    const observedPaths = latestSnapshot.manifest.collectedFiles.map((f) => f.path);
    const observedLockfilePresent = observedPaths.some((p) =>
      /(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|uv\.lock|poetry\.lock|go\.sum|Cargo\.lock)$/i.test(
        p
      )
    );
    const observedTestFilePresent = observedPaths.some((p) =>
      /(\.test\.|\.spec\.|_test\.|test_)/i.test(p)
    );
    const observedBoundaryConfigPresent = observedPaths.some((p) =>
      /(dependency-cruiser|import-linter|\.importlinter|golangci|\.eslintrc|eslint\.config)/i.test(
        p
      )
    );

    const now = nowInstant();
    const evidence = createGreenfieldSeedEvidence({
      id: createGreenfieldSeedEvidenceId(`gfseed-${crypto.randomUUID().slice(0, 12)}`),
      productId,
      initiativeId,
      candidateId: candidate.id,
      observedFacts: {
        repositoryId: repo.id,
        repositorySlug: repo.repositorySlug,
        repositorySnapshotId: latestSnapshot.id,
        commitSha: latestSnapshot.commitSha,
        manifestDigest: latestSnapshot.manifestDigest,
        observedFiles: observedPaths.slice(0, 50),
        observedLockfilePresent,
        observedTestFilePresent,
        observedBoundaryConfigPresent
      },
      gateRunEvidence: input.gateRunEvidence,
      operatorAttestation: {
        attestedBy: input.actor.id,
        actorType: 'human',
        attestedAt: now,
        ciWorkflowConfigured: input.ciWorkflowConfigured,
        ciRequiredCheckName: input.ciRequiredCheckName,
        branchProtectionConfigured: input.branchProtectionConfigured,
        ...(input.branchProtectionAttestationMode
          ? { branchProtectionAttestationMode: input.branchProtectionAttestationMode }
          : {}),
        requiredSdlcLabelsPresent: input.requiredSdlcLabelsPresent,
        cleanWorkingTreeVerified: input.cleanWorkingTreeVerified,
        repositoryRegisteredInSdlc: input.repositoryRegisteredInSdlc,
        ...(input.notes ? { notes: input.notes } : {})
      },
      evidenceLimitations:
        input.evidenceLimitations ??
        (input.branchProtectionAttestationMode === 'private-repo-free-tier-unavailable'
          ? 'Read-only repository snapshot verifies committed files only; CI workflow execution and SDLC label setup are human-operator attested. Branch protection is unavailable on GitHub Free private repositories (HTTP 403) and is operator-attested as manual merge-gate enforcement.'
          : 'Read-only repository snapshot verifies committed files only; CI workflow execution, branch protection, and SDLC label setup are human-operator attested.'),
      recordedAt: now
    });

    const validation = validateGreenfieldSeedEvidence(evidence, {
      repositoryId: repo.id,
      repositorySnapshotId: latestSnapshot.id,
      commitSha: latestSnapshot.commitSha,
      manifestDigest: latestSnapshot.manifestDigest
    });
    if (!validation.valid) {
      throw new InvalidGreenfieldSeedEvidenceError(validation.errors.join('; '));
    }

    const persisted = await this.epicCompilationRepo.recordGreenfieldSeedEvidence(evidence);

    const liveReadiness = await evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      ...(this.architecturePolicyRepo
        ? { architecturePolicyRepo: this.architecturePolicyRepo }
        : {}),
      now
    });

    const updatedCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
      candidateId: candidate.id,
      productId,
      lifecycleStatus: candidate.lifecycleStatus,
      readiness: liveReadiness,
      now
    });

    return {
      seedEvidence: persisted,
      candidate: updatedCandidate
    };
  }
}
