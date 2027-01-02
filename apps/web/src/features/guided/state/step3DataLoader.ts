import type {
  ClarificationProposalDto,
  DesignArtifactSummaryDto,
  DesignPackageAssetEntryDto,
  DesignScreenMetadataDto,
  EpicCompilationCandidateDetailResponseDto,
  InitiativeSelectionRecordDto,
  RegisteredRepositoryDto,
  RoadmapRevisionDto
} from '@solutions-studio/contracts';
import { listDiscoveryProposals } from '../../discovery/api/discoveryApi';
import {
  getEpicCompilationCandidateDetail,
  listEpicCompilationCandidates
} from '../../epic/api/epicCompilationApi';
import {
  buildPrepopulatedScreenRows,
  isImageDesignAsset,
  resolvePinnedDesignPackageTarget
} from '../../epic/state/designReconciliationHelpers';
import { getDesignArtifact, listDesignArtifacts } from '../../knowledge/api/designArtifactsApi';
import { listRepositories } from '../../products/api/repositoriesApi';
import { ApiError } from '../../review/api/client';
import { getProductRoadmap, listRoadmapSelections } from '../../roadmap/api/roadmapApi';
import { extractHydratedConfirmedScreenKeys } from './step3ScopeDesign';

export interface Step3LoadedData {
  readonly roadmapRevision?: RoadmapRevisionDto;
  readonly selections: readonly InitiativeSelectionRecordDto[];
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly resolvedCandidateId?: string;
  readonly detail?: EpicCompilationCandidateDetailResponseDto;
  readonly proposals: readonly ClarificationProposalDto[];
  readonly designArtifactId?: string;
  readonly designRevisionId?: string;
  readonly designAssets: readonly DesignPackageAssetEntryDto[];
  readonly screensMetadata: readonly DesignScreenMetadataDto[];
  readonly confirmedScreens: ReadonlySet<string>;
}

export const EMPTY_STEP3_DATA: Step3LoadedData = {
  selections: [],
  repositories: [],
  proposals: [],
  designAssets: [],
  screensMetadata: [],
  confirmedScreens: new Set()
};

export async function fetchStep3Data(params: {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly candidateId?: string;
  readonly sessionId?: string;
}): Promise<Step3LoadedData> {
  const { productId, initiativeId, candidateId, sessionId } = params;

  const [roadmapRes, selectionsRes, reposRes] = await Promise.all([
    getProductRoadmap(productId).catch((err) => {
      if (err instanceof ApiError && (err.code === 'ROADMAP_NOT_FOUND' || err.statusCode === 404)) {
        return undefined;
      }
      throw err;
    }),
    listRoadmapSelections(productId).catch(() => ({ selections: [] })),
    listRepositories(productId).catch(() => ({ repositories: [] }))
  ]);

  let resolvedCandidateId = candidateId;
  if (!resolvedCandidateId && initiativeId) {
    const candRes = await listEpicCompilationCandidates(productId, initiativeId);
    resolvedCandidateId = candRes.candidates[0]?.id;
  }

  let detail: EpicCompilationCandidateDetailResponseDto | undefined;
  if (initiativeId && resolvedCandidateId) {
    detail = await getEpicCompilationCandidateDetail(productId, initiativeId, resolvedCandidateId);
  }

  let proposals: readonly ClarificationProposalDto[] = [];
  if (sessionId && initiativeId) {
    const propRes = await listDiscoveryProposals(productId, sessionId, initiativeId).catch(() => ({
      proposals: []
    }));
    proposals = propRes.proposals ?? [];
  }

  let designArtifactId: string | undefined;
  let designRevisionId: string | undefined;
  let designAssets: readonly DesignPackageAssetEntryDto[] = [];
  let screensMetadata: readonly DesignScreenMetadataDto[] = [];
  let confirmedScreens = extractHydratedConfirmedScreenKeys(detail, []);

  try {
    const listRes = await listDesignArtifacts(
      productId,
      initiativeId ? { initiativeId } : undefined
    );
    const available: readonly DesignArtifactSummaryDto[] = listRes.artifacts ?? [];
    const target = detail
      ? resolvePinnedDesignPackageTarget({
          designBranch: detail.candidate.inputManifest.designBranch,
          latestVisualIntentContract: detail.latestVisualIntentContract,
          availableDesigns: available
        })
      : {
          pinnedArtifactId: available[0]?.id,
          pinnedRevId: available[0]?.approvedRevisionId ?? available[0]?.activeRevisionId
        };

    const artifactId = target.pinnedArtifactId ?? available[0]?.id;
    if (artifactId) {
      const artifactRes = await getDesignArtifact(productId, artifactId, initiativeId);
      const revId =
        target.pinnedRevId ??
        artifactRes.artifact.approvedRevisionId ??
        artifactRes.artifact.activeRevisionId;
      const revision =
        artifactRes.revisions.find((r) => r.id === revId) ?? artifactRes.revisions[0];
      designArtifactId = artifactId;
      designRevisionId = revision?.id ?? revId;
      designAssets = (revision?.assets ?? []).filter(isImageDesignAsset);
      screensMetadata = revision?.screens ?? [];
      const screenRows = buildPrepopulatedScreenRows({
        assets: designAssets,
        screensMetadata,
        reconciledScreens: detail?.latestVisualIntentContract?.screens
      });
      confirmedScreens = extractHydratedConfirmedScreenKeys(
        detail,
        screenRows.map((r) => r.screenId)
      );
    }
  } catch {
    // Non-fatal: continue with empty design assets
  }

  return {
    roadmapRevision: roadmapRes?.activeRevision,
    selections: selectionsRes.selections ?? [],
    repositories: reposRes.repositories ?? [],
    resolvedCandidateId,
    detail,
    proposals,
    designArtifactId,
    designRevisionId,
    designAssets,
    screensMetadata,
    confirmedScreens
  };
}
