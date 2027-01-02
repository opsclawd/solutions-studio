import {
  UI_DESIGN_DIVERGENCE_CATEGORIES,
  UI_DESIGN_DIVERGENCE_RESOLUTION_STATUSES,
  type DesignArtifactRevision,
  type ObservedRepoCitation,
  type RepositoryContextSnapshot,
  type UiDesignConstraintsSpec,
  type UiDesignDivergence,
  type UiDesignDivergenceCategory,
  type UiDesignDivergenceResolutionStatus
} from '@solutions-studio/domain';
import type { SharedSolutionDesignLiveInputs } from '../resolveSharedSolutionDesignLiveState.js';

export function createObservedRepoRefFilter(
  snap?: RepositoryContextSnapshot
): (refs: readonly Partial<ObservedRepoCitation>[] | undefined) => ObservedRepoCitation[] {
  const collectedByPath = new Map(
    (snap?.manifest.collectedFiles ?? []).map((f) => [f.path, f] as const)
  );
  return (refs) => {
    if (!snap || !refs) return [];
    const out: ObservedRepoCitation[] = [];
    for (const r of refs) {
      if (!r.path) continue;
      const file = collectedByPath.get(r.path);
      if (!file) continue;
      out.push({
        path: file.path,
        contentHash: file.contentHash,
        locator: r.locator ?? file.path,
        fileCategory: file.category,
        authorityClassification: 'observed-repository-convention'
      });
    }
    return out;
  };
}

export function buildUiDesignConstraints(input: {
  readonly snap?: RepositoryContextSnapshot;
  readonly live: SharedSolutionDesignLiveInputs;
  readonly proposedDivergences?: readonly Partial<UiDesignDivergence>[];
  readonly filterObservedRefs: (
    refs: readonly Partial<ObservedRepoCitation>[] | undefined
  ) => ObservedRepoCitation[];
}): UiDesignConstraintsSpec {
  const { snap, live, proposedDivergences, filterObservedRefs } = input;
  const de = snap?.designEvidence;

  const externalReferenceArtifacts = [live.productDesignSystem, live.initiativeDesignPackage]
    .filter((rev): rev is DesignArtifactRevision => Boolean(rev))
    .flatMap((rev) =>
      rev.assets
        .filter((a) => a.assetRole === 'reference-html' || a.assetRole === 'reference-css')
        .map((a) => ({
          designArtifactRevisionId: rev.id,
          role: a.assetRole,
          digest: a.contentHash,
          referenceOnly: true as const,
          summary: `External ${a.assetRole} asset '${a.relativePath}' (reference only; target repo owns implementation)`
        }))
    );

  const contract = live.latestVisualIntentContract;
  const activeContract =
    contract &&
    contract.applicability === 'applicable' &&
    contract.status !== 'STALE' &&
    contract.status !== 'SUPERSEDED'
      ? contract
      : undefined;

  if (activeContract) {
    for (const refAsset of activeContract.referenceOnlyAssets) {
      if (!externalReferenceArtifacts.some((e) => e.digest === refAsset.contentHash)) {
        externalReferenceArtifacts.push({
          designArtifactRevisionId:
            activeContract.pinnedInputs.initiativeDesignPackage?.revisionId ??
            activeContract.pinnedInputs.productDesignSystem?.revisionId ??
            (activeContract.id as unknown as DesignArtifactRevision['id']),
          role: refAsset.assetRole,
          digest: refAsset.contentHash,
          referenceOnly: true as const,
          summary: `Visual intent contract '${activeContract.id}' ${refAsset.assetRole} '${refAsset.relativePath}' (reference only; target repo owns implementation)`
        });
      }
    }
  }

  const hasObservedUi =
    de !== undefined &&
    de.status !== 'missing' &&
    (de.tokensAndThemes.length > 0 ||
      de.componentLibraries.length > 0 ||
      de.uiRoutes.length > 0 ||
      de.visualAndInteractionTests.length > 0 ||
      de.contradictions.length > 0);

  const hasExternalDesign =
    Boolean(live.productDesignSystem) ||
    Boolean(live.initiativeDesignPackage) ||
    Boolean(activeContract);

  const applicable = hasObservedUi || hasExternalDesign;

  const resolvedContractKeys = new Set(
    activeContract?.reconciliationSummary.resolvedSharedDesignDivergenceKeys ?? []
  );
  const resolvedDeviationKeys = new Set(
    (activeContract?.deviationsAndUnknowns ?? [])
      .filter((d) => d.resolutionStatus === 'resolved-by-decision')
      .map((d) => d.deviationKey)
  );

  const divergences: UiDesignDivergence[] = (proposedDivergences ?? [])
    .filter((d) => typeof d.summary === 'string' && d.summary.trim().length > 0)
    .map((d, idx) => {
      const divergenceKey = d.divergenceKey ?? `ui-div-${idx + 1}`;
      const isResolvedByContract =
        activeContract !== undefined &&
        (resolvedContractKeys.has(divergenceKey) ||
          resolvedDeviationKeys.has(`ssd-${divergenceKey}`) ||
          (activeContract.status === 'APPROVED' &&
            d.resolutionStatus === 'deferred-to-design-reconciliation-161'));
      return {
        divergenceKey,
        category:
          typeof d.category === 'string' &&
          (UI_DESIGN_DIVERGENCE_CATEGORIES as readonly string[]).includes(d.category)
            ? (d.category as UiDesignDivergenceCategory)
            : 'layout-pattern-divergence',
        materiality: d.materiality === 'material' ? 'material' : 'advisory',
        summary: d.summary!.trim(),
        observedRepoRefs: filterObservedRefs(d.observedRepoRefs),
        ...(d.externalDesignRevisionId
          ? { externalDesignRevisionId: d.externalDesignRevisionId }
          : {}),
        resolutionStatus: isResolvedByContract
          ? 'resolved-by-decision'
          : typeof d.resolutionStatus === 'string' &&
              (UI_DESIGN_DIVERGENCE_RESOLUTION_STATUSES as readonly string[]).includes(
                d.resolutionStatus
              )
            ? (d.resolutionStatus as UiDesignDivergenceResolutionStatus)
            : 'open',
        ...(isResolvedByContract && activeContract
          ? {
              resolvedByRef: {
                kind: 'founder-decision' as const,
                id: activeContract.id,
                digest: activeContract.contractContentDigest
              }
            }
          : d.resolvedByRef
            ? { resolvedByRef: d.resolvedByRef }
            : {}),
        ...(d.linkedFindingOrDecisionId
          ? { linkedFindingOrDecisionId: d.linkedFindingOrDecisionId }
          : {})
      };
    });

  if (de && (de.contradictions.length > 0 || de.status === 'contradictory')) {
    for (let i = 0; i < de.contradictions.length; i++) {
      const contradiction = de.contradictions[i]!;
      const key = `design-evidence-contradiction-${i + 1}`;
      if (!divergences.some((d) => d.divergenceKey === key)) {
        divergences.push({
          divergenceKey: key,
          category: 'token-mismatch',
          materiality: 'material',
          summary: contradiction,
          observedRepoRefs: [],
          resolutionStatus: 'open'
        });
      }
    }
    if (divergences.length === 0) {
      divergences.push({
        divergenceKey: 'design-evidence-contradictory-status',
        category: 'layout-pattern-divergence',
        materiality: 'material',
        summary: 'Repository designEvidence status is contradictory and requires resolution',
        observedRepoRefs: [],
        resolutionStatus: 'open'
      });
    }
  }

  return {
    applicable,
    ...(!applicable
      ? {
          notApplicableRationale:
            'No UI design evidence or external UI design artifacts are present for this epic'
        }
      : {}),
    implementationOwner: 'target-repository',
    observedTokensAndThemes: de?.tokensAndThemes ?? [],
    observedComponentLibraries: (de?.componentLibraries ?? []).map((lib) => ({
      name: lib.name,
      ...(lib.version ? { version: lib.version } : {}),
      sourceCitation: lib.sourceCitation
    })),
    observedRoutes: de?.uiRoutes ?? [],
    observedAccessibilityAndTestSignals: de?.visualAndInteractionTests ?? [],
    surfacedDesignContradictions: de?.contradictions ?? [],
    externalReferenceArtifacts,
    divergences
  };
}
