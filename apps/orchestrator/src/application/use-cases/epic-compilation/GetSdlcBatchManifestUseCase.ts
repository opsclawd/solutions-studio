import {
  canonicalJsonStringify,
  EpicCompilationCandidateNotFoundError,
  evaluateSdlcBatchManifestFreshness,
  SdlcBatchManifestNotFoundError,
  type AuthenticatedActor,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type InitiativeId,
  type ProductId,
  type SdlcBatchManifestFreshness,
  type SdlcBatchManifestId,
  type SdlcBatchManifestRecord
} from '@solutions-studio/domain';
import type { BaselineExportStalenessReportDto } from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { EvaluateExportStalenessUseCase } from '../EvaluateExportStalenessUseCase.js';
import { loadLiveEpicAcceptanceInputs } from './resolveAcceptanceContractLiveState.js';

export interface SdlcBatchManifestWithFreshness {
  readonly record: SdlcBatchManifestRecord;
  readonly freshness: SdlcBatchManifestFreshness;
}

export class GetSdlcBatchManifestUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly evaluateExportStalenessUseCase: EvaluateExportStalenessUseCase,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  private async loadFreshnessContext(candidate: EpicCompilationCandidate) {
    const target = candidate.inputManifest.target;
    const [live, repo, latestSnapshot, seedEvidence, latestHandoffPkg] = await Promise.all([
      loadLiveEpicAcceptanceInputs({
        candidate,
        requirementsRepo: this.requirementsRepo,
        epicCompilationRepo: this.epicCompilationRepo,
        architecturePolicyRepo: this.architecturePolicyRepo
      }),
      target.mode === 'registered-execution'
        ? this.requirementsRepo.getRegisteredRepository(target.repositoryId, candidate.productId)
        : Promise.resolve(undefined),
      target.mode === 'registered-execution'
        ? this.requirementsRepo.getLatestRepositoryContextSnapshot(
            target.repositoryId,
            candidate.productId
          )
        : Promise.resolve(undefined),
      target.mode === 'registered-execution' && target.architectureOrigin === 'greenfield-seeded'
        ? this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
            candidateId: candidate.id,
            productId: candidate.productId,
            repositoryId: target.repositoryId
          })
        : Promise.resolve(undefined),
      this.epicCompilationRepo.listHandoffPackages(candidate.id, candidate.productId)
    ]);

    return { live, repo, latestSnapshot, seedEvidence, latestHandoffPkg };
  }

  private async evaluateRecordFreshness(params: {
    readonly candidate: EpicCompilationCandidate;
    readonly record: SdlcBatchManifestRecord;
    readonly actor: AuthenticatedActor;
    readonly inspectRemote?: boolean;
    readonly trackingIssueNumberOverride?: number;
    readonly sharedContext?: Awaited<
      ReturnType<GetSdlcBatchManifestUseCase['loadFreshnessContext']>
    >;
    readonly stalenessCache?: Map<
      string,
      Promise<{
        readonly stalenessReport?: BaselineExportStalenessReportDto;
        readonly remoteFailed: boolean;
      }>
    >;
  }): Promise<SdlcBatchManifestFreshness> {
    const { candidate, record } = params;
    const scope = {
      kind: 'initiative' as const,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId
    };
    const target = candidate.inputManifest.target;

    const { live, repo, latestSnapshot, seedEvidence, latestHandoffPkg } =
      params.sharedContext ?? (await this.loadFreshnessContext(candidate));

    let stalenessReport: BaselineExportStalenessReportDto | undefined;
    let remoteInspectionFailed = false;
    if (live.baseline) {
      const targetContainer = record.manifest.targetRepo.repositorySlug;
      const trackingIssueNumber =
        params.trackingIssueNumberOverride ?? record.excludedTrackingIssueNumber;
      const cacheKey = `${targetContainer}::${trackingIssueNumber ?? ''}`;

      const fetchStaleness = async () => {
        try {
          const report = await this.evaluateExportStalenessUseCase.execute({
            baselineId: live.baseline!.id,
            provider: 'github-issues',
            targetContainer,
            actor: params.actor,
            scope,
            candidateId: candidate.id,
            productId: candidate.productId,
            inspectRemote: params.inspectRemote ?? true,
            trackingIssueNumber
          });
          return { stalenessReport: report, remoteFailed: false };
        } catch {
          return { stalenessReport: undefined, remoteFailed: true };
        }
      };

      let stalenessPromise = params.stalenessCache?.get(cacheKey);
      if (!stalenessPromise) {
        stalenessPromise = fetchStaleness();
        params.stalenessCache?.set(cacheKey, stalenessPromise);
      }
      const outcome = await stalenessPromise;
      stalenessReport = outcome.stalenessReport;
      remoteInspectionFailed = outcome.remoteFailed;
    }

    const candidateShas = [
      repo?.lastObservedCommitSha,
      repo?.lastVerifiedCommitSha,
      latestSnapshot?.commitSha
    ].filter((sha): sha is string => sha !== undefined);
    const driftedSha = candidateShas.find((sha) => sha !== record.manifest.targetRepo.commitSha);
    const currentTargetCommitSha =
      driftedSha ??
      candidateShas[0] ??
      (target.mode === 'registered-execution' ? target.commitSha : undefined);

    const baseFreshness = evaluateSdlcBatchManifestFreshness(record, {
      currentCandidateDigest: candidate.candidateDigest,
      currentHandoffPackageDigest: latestHandoffPkg[0]?.packageDigest,
      currentTargetCommitSha,
      repositoryStatus: repo?.status,
      repositoryRefreshStatus: repo?.refreshStatus,
      currentEffectivePolicyDigest: live.effectivePolicyDigest,
      currentSeedEvidenceDigest: seedEvidence?.seedEvidenceDigest,
      currentVisualIntentContractDigest: live.visualIntentContract?.contractContentDigest,
      stalenessReport: stalenessReport as never
    });

    if (!remoteInspectionFailed) {
      return baseFreshness;
    }

    return {
      status: baseFreshness.status === 'superseded' ? 'superseded' : 'stale',
      warnings: [
        {
          code: 'REMOTE_INSPECTION_FAILED',
          message:
            'Unable to verify remote GitHub issue freshness; treat manifest as potentially stale until re-verified.',
          entityId: record.id
        },
        ...baseFreshness.warnings
      ]
    };
  }

  async list(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly actor: AuthenticatedActor;
    readonly inspectRemote?: boolean;
    readonly trackingIssueNumber?: number;
  }): Promise<readonly SdlcBatchManifestWithFreshness[]> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const records = await this.epicCompilationRepo.listSdlcBatchManifests(
      candidate.id,
      candidate.productId
    );
    if (records.length === 0) {
      return [];
    }

    const sharedContext = await this.loadFreshnessContext(candidate);
    const stalenessCache = new Map<
      string,
      Promise<{
        readonly stalenessReport?: BaselineExportStalenessReportDto;
        readonly remoteFailed: boolean;
      }>
    >();

    return Promise.all(
      records.map(async (record) => ({
        record,
        freshness: await this.evaluateRecordFreshness({
          candidate,
          record,
          actor: input.actor,
          inspectRemote: input.inspectRemote,
          trackingIssueNumberOverride: input.trackingIssueNumber,
          sharedContext,
          stalenessCache
        })
      }))
    );
  }

  async get(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly manifestId: SdlcBatchManifestId;
    readonly actor: AuthenticatedActor;
    readonly inspectRemote?: boolean;
    readonly trackingIssueNumber?: number;
  }): Promise<SdlcBatchManifestWithFreshness> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const record = await this.epicCompilationRepo.getSdlcBatchManifest(
      input.manifestId,
      input.productId
    );
    if (
      !record ||
      record.candidateId !== candidate.id ||
      record.initiativeId !== input.initiativeId
    ) {
      throw new SdlcBatchManifestNotFoundError(input.manifestId, input.candidateId);
    }

    const freshness = await this.evaluateRecordFreshness({
      candidate,
      record,
      actor: input.actor,
      inspectRemote: input.inspectRemote,
      trackingIssueNumberOverride: input.trackingIssueNumber
    });

    return { record, freshness };
  }

  async downloadJson(input: {
    readonly productId: ProductId;
    readonly initiativeId: InitiativeId;
    readonly candidateId: EpicCompilationCandidateId;
    readonly manifestId: SdlcBatchManifestId;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly record: SdlcBatchManifestRecord;
    readonly filename: string;
    readonly json: string;
  }> {
    this.authz.authorize(input.actor, 'backlog:export');

    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate || candidate.initiativeId !== input.initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const record = await this.epicCompilationRepo.getSdlcBatchManifest(
      input.manifestId,
      input.productId
    );
    if (
      !record ||
      record.candidateId !== candidate.id ||
      record.initiativeId !== input.initiativeId
    ) {
      throw new SdlcBatchManifestNotFoundError(input.manifestId, input.candidateId);
    }

    return {
      record,
      filename: `sdlc-batch-manifest-${record.candidateId}-v${record.manifestVersion}.json`,
      json: canonicalJsonStringify(record.manifest)
    };
  }
}
