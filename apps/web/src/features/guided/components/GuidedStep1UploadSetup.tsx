'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type {
  ArchitecturePolicyProfileTemplateDto,
  ArchitecturePolicyRevisionDto,
  DesignArtifactSummaryDto,
  FounderWorkflowStatusResponseDto,
  InitiativeDto,
  ProductArchitecturePolicyDto,
  ProductDto,
  RegisteredRepositoryDto,
  RepositoryContextSnapshotDto,
  SourceSummaryDto
} from '@solutions-studio/contracts';
import { startDiscoverySession } from '../../discovery/api/discoveryApi';
import { listDesignArtifacts } from '../../knowledge/api/designArtifactsApi';
import { listSources } from '../../knowledge/api/sourcesApi';
import {
  getArchitecturePolicyDetail,
  listArchitecturePolicyProfiles,
  listProductArchitecturePolicies
} from '../../products/api/architecturePoliciesApi';
import { listRepositories } from '../../products/api/repositoriesApi';
import {
  getRepositorySnapshot,
  listRepositorySnapshots
} from '../../products/api/repositorySnapshotsApi';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { buildAdvancedUrlFromGuidedStep } from '../../workflow/routes';
import { deriveStep1ChecklistState } from '../state/step1Setup';
import { ProjectQuickStartCard } from './ProjectQuickStartCard';
import { Step1DesignUploadItem } from './Step1DesignUploadItem';
import { Step1RepoAndStackItems } from './Step1RepoAndStackItems';
import { Step1SourceUploadItem } from './Step1SourceUploadItem';

export interface GuidedStep1UploadSetupProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly products: readonly ProductDto[];
  readonly initiatives: readonly InitiativeDto[];
  readonly workflowStatus?: FounderWorkflowStatusResponseDto;
  readonly onProjectSelected: (productId: string, initiativeId?: string) => void;
  readonly onSetupChanged: () => Promise<void> | void;
  readonly onAdvanceToStep2: (sessionId: string, jobId?: string) => void;
  readonly onSwitchToAdvanced: () => void;
}

export function GuidedStep1UploadSetup({
  productId,
  initiativeId,
  products,
  initiatives: _initiatives,
  workflowStatus: _workflowStatus,
  onProjectSelected,
  onSetupChanged,
  onAdvanceToStep2,
  onSwitchToAdvanced
}: GuidedStep1UploadSetupProps) {
  const [sources, setSources] = useState<readonly SourceSummaryDto[]>([]);
  const [designArtifacts, setDesignArtifacts] = useState<readonly DesignArtifactSummaryDto[]>([]);
  const [repositories, setRepositories] = useState<readonly RegisteredRepositoryDto[]>([]);
  const [latestSnapshot, setLatestSnapshot] = useState<RepositoryContextSnapshotDto | undefined>(
    undefined
  );
  const [activePolicy, setActivePolicy] = useState<ProductArchitecturePolicyDto | undefined>(
    undefined
  );
  const [activePolicyRevision, setActivePolicyRevision] = useState<
    ArchitecturePolicyRevisionDto | undefined
  >(undefined);
  const [policyProfiles, setPolicyProfiles] = useState<
    readonly ArchitecturePolicyProfileTemplateDto[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | undefined>(undefined);
  const [analyzeError, setAnalyzeError] = useState<string | undefined>(undefined);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const loadSeqRef = useRef(0);
  const analyzeAsync = useAsyncOperationState();

  const activeProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );
  const isReadOnly = Boolean(
    activeProduct && (activeProduct.lifecycleState === 'ARCHIVED' || activeProduct.isLegacy)
  );

  const loadStep1Data = useCallback(async () => {
    const seq = ++loadSeqRef.current;

    try {
      const profilesRes = await listArchitecturePolicyProfiles();
      if (seq === loadSeqRef.current) {
        setPolicyProfiles(profilesRes.profiles);
      }
    } catch {
      // Non-fatal; stack save surfaces a clear message if profiles are unavailable
    }

    if (seq !== loadSeqRef.current) return;

    if (!productId) {
      setSources([]);
      setDesignArtifacts([]);
      setRepositories([]);
      setLatestSnapshot(undefined);
      setActivePolicy(undefined);
      setActivePolicyRevision(undefined);
      setLoadError(undefined);
      return;
    }

    setLoading(true);
    setLoadError(undefined);
    try {
      const [sourcesRes, designsRes, reposRes, policiesRes] = await Promise.all([
        listSources(productId, initiativeId ? { initiativeId } : undefined),
        listDesignArtifacts(productId, initiativeId ? { initiativeId } : undefined),
        listRepositories(productId),
        listProductArchitecturePolicies(productId)
      ]);
      if (seq !== loadSeqRef.current) return;

      const activeSources = sourcesRes.sources.filter((s) => s.lifecycleState !== 'ARCHIVED');
      const activeDesigns = designsRes.artifacts.filter((d) => d.lifecycleState === 'ACTIVE');
      const activeRepos = reposRes.repositories.filter((r) => r.status === 'ACTIVE');
      const primaryPolicy =
        policiesRes.policies.find((p) => p.lifecycleState === 'ACTIVE') ?? policiesRes.policies[0];

      setSources(activeSources);
      setDesignArtifacts(activeDesigns);
      setRepositories(activeRepos);
      setActivePolicy(primaryPolicy);

      let nextSnapshot: RepositoryContextSnapshotDto | undefined;
      if (activeRepos[0]) {
        try {
          const snapsRes = await listRepositorySnapshots(productId, activeRepos[0].id);
          const latestSummary = snapsRes.snapshots[0];
          if (latestSummary) {
            const snapDetail = await getRepositorySnapshot(
              productId,
              activeRepos[0].id,
              latestSummary.id
            );
            nextSnapshot = snapDetail.snapshot;
          }
        } catch {
          nextSnapshot = undefined;
        }
      }
      if (seq !== loadSeqRef.current) return;
      setLatestSnapshot(nextSnapshot);

      let nextRevision: ArchitecturePolicyRevisionDto | undefined;
      if (primaryPolicy) {
        try {
          const detail = await getArchitecturePolicyDetail(productId, primaryPolicy.id);
          nextRevision =
            detail.revisions.find((r) => r.id === primaryPolicy.activeApprovedRevisionId) ??
            detail.revisions[detail.revisions.length - 1];
        } catch {
          nextRevision = undefined;
        }
      }
      if (seq !== loadSeqRef.current) return;
      setActivePolicyRevision(nextRevision);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace setup details.');
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [productId, initiativeId]);

  useEffect(() => {
    void loadStep1Data();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadStep1Data]);

  async function handleChildUpdated() {
    await loadStep1Data();
    await onSetupChanged();
  }

  const checklistState = useMemo(
    () =>
      deriveStep1ChecklistState({
        hasProject: Boolean(productId),
        isReadOnly,
        sourceCount: sources.length,
        designCount: designArtifacts.length,
        hasConnectedRepo: repositories.length > 0,
        hasSnapshot: Boolean(latestSnapshot),
        hasSavedStackPreferences: Boolean(activePolicy && activePolicyRevision)
      }),
    [
      productId,
      isReadOnly,
      sources.length,
      designArtifacts.length,
      repositories.length,
      latestSnapshot,
      activePolicy,
      activePolicyRevision
    ]
  );

  async function handleAnalyzeAndDraft() {
    if (!productId || !checklistState.canAnalyze) return;
    setAnalyzeError(undefined);
    try {
      const productDesignSystem = designArtifacts.find(
        (d) => d.artifactKind === 'product-design-system' && d.activeRevisionId
      );
      const initiativeDesignPackage = designArtifacts.find(
        (d) => d.artifactKind === 'initiative-design-package' && d.activeRevisionId
      );

      const res = await analyzeAsync.execute(
        'Analyzing your product notes and drafting requirements…',
        async () => {
          return startDiscoverySession(productId, {
            ...(initiativeId ? { initiativeId } : {}),
            title: `${activeProduct?.name ?? 'Product'} Discovery`,
            featureIntentSummary:
              activeProduct?.description?.trim() ||
              sources[0]?.title ||
              'Initial product discovery',
            requiredSourceIds: sources.map((s) => s.id),
            ...(repositories[0] ? { repositoryId: repositories[0].id } : {}),
            ...(latestSnapshot ? { repositorySnapshotId: latestSnapshot.id } : {}),
            ...(productDesignSystem?.activeRevisionId
              ? { productDesignSystemRevisionId: productDesignSystem.activeRevisionId }
              : {}),
            ...(initiativeDesignPackage?.activeRevisionId
              ? { initiativeDesignPackageRevisionId: initiativeDesignPackage.activeRevisionId }
              : {})
          });
        }
      );

      await onSetupChanged();
      onAdvanceToStep2(res.session.id, res.job?.id);
    } catch (err) {
      setAnalyzeError(
        err instanceof Error ? err.message : 'Unable to start requirements analysis.'
      );
    }
  }

  return (
    <div data-testid="guided-step-1-upload-setup" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Step 1: What are you building?</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Complete the required brief below and any optional context before drafting requirements.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            data-testid="step1-completion-summary"
            className="text-xs font-semibold text-slate-700"
          >
            {checklistState.completedCount} of {checklistState.totalCount} completed
          </span>
          {loading && (
            <span className="text-xs text-slate-500" aria-live="polite">
              Loading…
            </span>
          )}
        </div>
      </div>

      {!productId && (
        <ProjectQuickStartCard products={products} onProjectSelected={onProjectSelected} />
      )}

      {isReadOnly && (
        <div
          role="status"
          data-testid="step1-readonly-banner"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          This project is archived or read-only. You can inspect existing setup items, but new
          uploads and analysis are disabled.
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          data-testid="step1-load-error"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {loadError}
        </div>
      )}

      <div className="space-y-4">
        <Step1SourceUploadItem
          productId={productId}
          initiativeId={initiativeId}
          sources={sources}
          badge={checklistState.items.sources}
          disabled={isReadOnly}
          showTechnicalDetails={showTechnicalDetails}
          onSourceCreated={handleChildUpdated}
        />

        <Step1DesignUploadItem
          productId={productId}
          initiativeId={initiativeId}
          artifacts={designArtifacts}
          badge={checklistState.items.designs}
          disabled={isReadOnly}
          showTechnicalDetails={showTechnicalDetails}
          onDesignUploaded={handleChildUpdated}
        />

        <Step1RepoAndStackItems
          productId={productId}
          initiativeId={initiativeId}
          repositories={repositories}
          latestSnapshot={latestSnapshot}
          repoBadge={checklistState.items.repository}
          activePolicy={activePolicy}
          activePolicyRevision={activePolicyRevision}
          policyProfiles={policyProfiles}
          stackBadge={checklistState.items.stack}
          disabled={isReadOnly}
          showTechnicalDetails={showTechnicalDetails}
          onUpdated={handleChildUpdated}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <button
          type="button"
          data-testid="step1-toggle-technical-details"
          aria-expanded={showTechnicalDetails}
          onClick={() => setShowTechnicalDetails((prev) => !prev)}
          className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
        >
          {showTechnicalDetails ? 'Hide technical details' : 'Show technical details'}
        </button>

        {showTechnicalDetails && (
          <dl
            data-testid="step1-technical-details"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-[11px] font-mono text-slate-600"
          >
            <div>
              <dt className="text-slate-400">Product ID</dt>
              <dd>{productId ?? 'none'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Initiative ID</dt>
              <dd>{initiativeId ?? 'none'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Snapshot Commit SHA</dt>
              <dd>{latestSnapshot?.manifest.commitSha ?? 'none'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Policy Revision / Digest</dt>
              <dd>
                {activePolicyRevision
                  ? `${activePolicyRevision.id} (${activePolicyRevision.policyDigest.slice(0, 12)}…)`
                  : 'none'}
              </dd>
            </div>
          </dl>
        )}
      </div>

      <section className="rounded-xl border border-indigo-200 bg-white p-5 shadow-xs space-y-3">
        <AsyncOperationProgressBanner
          statusMessage={analyzeAsync.statusMessage}
          elapsedSeconds={analyzeAsync.elapsedSeconds}
          testId="step1-analyze-progress"
        />

        {analyzeError && (
          <div
            role="alert"
            data-testid="step1-analyze-error"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {analyzeError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            {checklistState.disabledHint ? (
              <p
                data-testid="step1-analyze-disabled-hint"
                className="text-xs font-medium text-amber-800"
              >
                {checklistState.disabledHint}
              </p>
            ) : (
              <p className="text-xs text-slate-600">
                Ready to extract requirements and open questions from your uploaded notes.
              </p>
            )}
            <Link
              href={buildAdvancedUrlFromGuidedStep('1', { productId, initiativeId })}
              onClick={onSwitchToAdvanced}
              data-testid="step1-advanced-link"
              className="inline-block text-xs font-medium text-slate-500 hover:text-slate-800 underline underline-offset-2"
            >
              Open in Advanced View →
            </Link>
          </div>

          <button
            type="button"
            data-testid="step1-analyze-cta"
            disabled={!checklistState.canAnalyze || Boolean(analyzeAsync.statusMessage)}
            onClick={handleAnalyzeAndDraft}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition shrink-0"
          >
            {analyzeAsync.statusMessage ? 'Starting Analysis…' : 'Analyze & Draft Requirements →'}
          </button>
        </div>
      </section>
    </div>
  );
}
