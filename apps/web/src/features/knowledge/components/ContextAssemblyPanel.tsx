'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AssembleContextRequestDto,
  AssembleContextResponseDto,
  ContextManifestSummaryDto,
  ContextOperationTypeDto,
  ContextRelevanceModeDto,
  DesignArtifactSummaryDto,
  RegisteredRepositoryDto,
  RepositorySnapshotSummaryDto,
  SourceSummaryDto
} from '@solutions-studio/contracts';
import { listDesignArtifacts } from '../api/designArtifactsApi';
import { listRepositorySnapshots } from '../../products/api/repositorySnapshotsApi';
import {
  createContextManifest,
  getContextManifest,
  listContextManifests,
  previewContext
} from '../api/contextManifestsApi';

export interface ContextAssemblyPanelProps {
  readonly productId: string;
  readonly initiativeId?: string;
  readonly sources: readonly SourceSummaryDto[];
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly isReadOnly?: boolean;
}

export function ContextAssemblyPanel({
  productId,
  initiativeId,
  sources,
  repositories,
  isReadOnly = false
}: ContextAssemblyPanelProps) {
  const [operationType, setOperationType] =
    useState<ContextOperationTypeDto>('requirements-compile');
  const [relevanceMode, setRelevanceMode] = useState<ContextRelevanceModeDto>('deterministic');
  const [focusQuery, setFocusQuery] = useState('');
  const [requiredSourceIds, setRequiredSourceIds] = useState<Set<string>>(() => new Set());
  const [excludedSourceIds, setExcludedSourceIds] = useState<Set<string>>(() => new Set());

  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [repoSnapshots, setRepoSnapshots] = useState<readonly RepositorySnapshotSummaryDto[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('');
  const [requireRepositorySnapshot, setRequireRepositorySnapshot] = useState(false);

  const [designArtifacts, setDesignArtifacts] = useState<readonly DesignArtifactSummaryDto[]>([]);
  const [productDesignSystemRevisionId, setProductDesignSystemRevisionId] = useState<string>('');
  const [initiativeDesignPackageRevisionId, setInitiativeDesignPackageRevisionId] =
    useState<string>('');
  const [requireDesignArtifacts, setRequireDesignArtifacts] = useState(false);

  const [maxTotalBytes, setMaxTotalBytes] = useState<number>(262144);
  const [maxItemBytes, setMaxItemBytes] = useState<number>(65536);
  const [maxDesignTextBytes, setMaxDesignTextBytes] = useState<number>(131072);

  const [result, setResult] = useState<AssembleContextResponseDto | null>(null);
  const [history, setHistory] = useState<readonly ContextManifestSummaryDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeSources = useMemo(
    () =>
      sources.filter(
        (s) =>
          s.lifecycleState === 'ACTIVE' &&
          s.sourceType !== 'design-system' &&
          s.sourceType !== 'design-package'
      ),
    [sources]
  );

  const activeRepos = useMemo(
    () => repositories.filter((r) => r.status === 'ACTIVE'),
    [repositories]
  );

  const productDesignSystems = useMemo(
    () =>
      designArtifacts.filter(
        (a) => a.artifactKind === 'product-design-system' && a.activeRevisionId
      ),
    [designArtifacts]
  );

  const initiativeDesignPackages = useMemo(
    () =>
      designArtifacts.filter(
        (a) =>
          a.artifactKind === 'initiative-design-package' &&
          a.activeRevisionId &&
          (!initiativeId ||
            (a.scope.kind === 'initiative' && a.scope.initiativeId === initiativeId))
      ),
    [designArtifacts, initiativeId]
  );

  const refreshMetadata = useCallback(async () => {
    try {
      const [designsRes, historyRes] = await Promise.all([
        listDesignArtifacts(productId, { includeArchived: false }),
        listContextManifests(productId, { ...(initiativeId ? { initiativeId } : {}), limit: 20 })
      ]);
      setDesignArtifacts(designsRes.artifacts);
      setHistory(historyRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load context metadata');
    }
  }, [productId, initiativeId]);

  useEffect(() => {
    setRequiredSourceIds(new Set());
    setExcludedSourceIds(new Set());
    setSelectedRepoId('');
    setSelectedSnapshotId('');
    setRepoSnapshots([]);
    setProductDesignSystemRevisionId('');
    setInitiativeDesignPackageRevisionId('');
    setResult(null);
    setError(null);
    setNotice(null);
  }, [productId, initiativeId]);

  useEffect(() => {
    void refreshMetadata();
  }, [refreshMetadata]);

  useEffect(() => {
    if (!selectedRepoId && activeRepos[0]) {
      setSelectedRepoId(activeRepos[0].id);
    }
  }, [activeRepos, selectedRepoId]);

  useEffect(() => {
    if (!selectedRepoId) {
      setRepoSnapshots([]);
      return;
    }
    let cancelled = false;
    void listRepositorySnapshots(productId, selectedRepoId)
      .then((res) => {
        if (!cancelled) {
          setRepoSnapshots(res.snapshots);
        }
      })
      .catch(() => {
        if (!cancelled) setRepoSnapshots([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId, selectedRepoId, repositories]);

  const buildRequest = (): AssembleContextRequestDto => ({
    ...(initiativeId ? { initiativeId } : {}),
    operationType,
    relevanceMode,
    ...(focusQuery.trim() ? { focusQuery: focusQuery.trim() } : {}),
    ...(requiredSourceIds.size > 0 ? { requiredSourceIds: [...requiredSourceIds] } : {}),
    ...(excludedSourceIds.size > 0 ? { excludedSourceIds: [...excludedSourceIds] } : {}),
    ...(selectedRepoId ? { repositoryId: selectedRepoId } : {}),
    ...(selectedSnapshotId ? { repositorySnapshotId: selectedSnapshotId } : {}),
    requireRepositorySnapshot,
    ...(productDesignSystemRevisionId ? { productDesignSystemRevisionId } : {}),
    ...(initiativeId && initiativeDesignPackageRevisionId
      ? { initiativeDesignPackageRevisionId }
      : {}),
    requireDesignArtifacts,
    bounds: {
      maxTotalBytes,
      maxItemBytes,
      maxDesignTextBytes
    }
  });

  const handlePreview = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await previewContext(productId, buildRequest());
      setResult(res);
      setNotice('Context preview assembled (not persisted yet).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview context');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await createContextManifest(productId, buildRequest());
      setResult(res);
      setNotice(`Saved context manifest ${res.manifest.id}.`);
      await refreshMetadata();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save context manifest');
    } finally {
      setLoading(false);
    }
  };

  const handleInspectManifest = async (manifestId: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await getContextManifest(productId, manifestId, initiativeId);
      setResult(res);
      setNotice(`Loaded historical context manifest ${manifestId}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load context manifest');
    } finally {
      setLoading(false);
    }
  };

  const toggleRequired = (id: string) => {
    setRequiredSourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setExcludedSourceIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const toggleExcluded = (id: string) => {
    setExcludedSourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setRequiredSourceIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  return (
    <div className="space-y-6" data-testid="context-assembly-panel">
      {error && (
        <div
          role="alert"
          data-testid="context-assembly-error"
          className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          data-testid="context-assembly-notice"
          className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Assembly Controls */}
        <section className="lg:col-span-4 bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
            Assemble Product Context
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-gray-700">
              Operation
              <select
                value={operationType}
                onChange={(e) => setOperationType(e.target.value as ContextOperationTypeDto)}
                data-testid="context-operation-select"
                className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="requirements-compile">requirements-compile</option>
                <option value="discovery">discovery</option>
                <option value="roadmap-planning">roadmap-planning</option>
                <option value="epic-compilation">epic-compilation</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-gray-700">
              Relevance Mode
              <select
                value={relevanceMode}
                onChange={(e) => setRelevanceMode(e.target.value as ContextRelevanceModeDto)}
                data-testid="context-relevance-mode-select"
                className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="deterministic">deterministic</option>
                <option value="advisory">advisory</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-gray-700">
            Focus Query (optional)
            <input
              type="text"
              value={focusQuery}
              onChange={(e) => setFocusQuery(e.target.value)}
              placeholder="e.g. onboarding, checkout, billing"
              data-testid="context-focus-query-input"
              className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm"
            />
          </label>

          {/* Sources selection */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-gray-700">
              Active Sources ({activeSources.length})
            </div>
            {activeSources.length === 0 ? (
              <p className="text-xs text-gray-500">No active text sources in scope.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
                {activeSources.map((s) => (
                  <div
                    key={s.id}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-medium text-gray-800">{s.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1 text-gray-600">
                        <input
                          type="checkbox"
                          checked={requiredSourceIds.has(s.id)}
                          onChange={() => toggleRequired(s.id)}
                          data-testid={`source-require-${s.id}`}
                        />
                        Req
                      </label>
                      <label className="inline-flex items-center gap-1 text-gray-600">
                        <input
                          type="checkbox"
                          checked={excludedSourceIds.has(s.id)}
                          onChange={() => toggleExcluded(s.id)}
                          data-testid={`source-exclude-${s.id}`}
                        />
                        Excl
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Repository & Snapshot selection */}
          <div className="space-y-2 border-t border-gray-100 pt-3">
            <div className="text-xs font-semibold text-gray-700">Repository Snapshot</div>
            <select
              value={selectedRepoId}
              onChange={(e) => {
                setSelectedRepoId(e.target.value);
                setSelectedSnapshotId('');
              }}
              data-testid="context-repo-select"
              className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">(Auto-select latest repository)</option>
              {activeRepos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.repositorySlug} ({r.defaultBranch})
                </option>
              ))}
            </select>
            {repoSnapshots.length > 0 && (
              <select
                value={selectedSnapshotId}
                onChange={(e) => setSelectedSnapshotId(e.target.value)}
                data-testid="context-snapshot-select"
                className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">Latest verified snapshot</option>
                {repoSnapshots.map((snap) => (
                  <option key={snap.id} value={snap.id}>
                    #{snap.sequenceNumber} · {snap.commitSha.slice(0, 7)} ({snap.completeness})
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-gray-700">
              <input
                type="checkbox"
                checked={requireRepositorySnapshot}
                onChange={(e) => setRequireRepositorySnapshot(e.target.checked)}
                data-testid="context-require-repo-checkbox"
              />
              Fail closed if repository snapshot is unavailable
            </label>
          </div>

          {/* Design Revision selection */}
          <div className="space-y-2 border-t border-gray-100 pt-3">
            <div className="text-xs font-semibold text-gray-700">Design Artifacts</div>
            <label className="block text-xs text-gray-600">
              Product Design System Revision
              <select
                value={productDesignSystemRevisionId}
                onChange={(e) => setProductDesignSystemRevisionId(e.target.value)}
                data-testid="context-design-system-select"
                className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">(Auto-select active or none)</option>
                {productDesignSystems.map((d) => (
                  <option key={d.id} value={d.activeRevisionId ?? ''}>
                    {d.title} (r{d.latestRevisionNumber})
                  </option>
                ))}
              </select>
            </label>
            {initiativeId && (
              <label className="block text-xs text-gray-600">
                Initiative Design Package Revision
                <select
                  value={initiativeDesignPackageRevisionId}
                  onChange={(e) => setInitiativeDesignPackageRevisionId(e.target.value)}
                  data-testid="context-design-package-select"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="">(Auto-select active or none)</option>
                  {initiativeDesignPackages.map((d) => (
                    <option key={d.id} value={d.activeRevisionId ?? ''}>
                      {d.title} (r{d.latestRevisionNumber})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-gray-700">
              <input
                type="checkbox"
                checked={requireDesignArtifacts}
                onChange={(e) => setRequireDesignArtifacts(e.target.checked)}
                data-testid="context-require-design-checkbox"
              />
              Require design artifacts
            </label>
          </div>

          {/* Bounds */}
          <div className="grid grid-cols-3 gap-2 border-t border-gray-100 pt-3">
            <label className="block text-xs text-gray-600">
              Max Total (B)
              <input
                type="number"
                value={maxTotalBytes}
                onChange={(e) => setMaxTotalBytes(Number(e.target.value))}
                data-testid="context-max-total-bytes"
                className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs"
              />
            </label>
            <label className="block text-xs text-gray-600">
              Max Item (B)
              <input
                type="number"
                value={maxItemBytes}
                onChange={(e) => setMaxItemBytes(Number(e.target.value))}
                data-testid="context-max-item-bytes"
                className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs"
              />
            </label>
            <label className="block text-xs text-gray-600">
              Design (B)
              <input
                type="number"
                value={maxDesignTextBytes}
                onChange={(e) => setMaxDesignTextBytes(Number(e.target.value))}
                data-testid="context-max-design-bytes"
                className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-xs"
              />
            </label>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={handlePreview}
              data-testid="preview-context-button"
              className="flex-1 px-3 py-2 rounded-lg text-sm font-medium bg-white border border-gray-300 text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            >
              {loading ? 'Assembling...' : 'Preview Context'}
            </button>
            {!isReadOnly && (
              <button
                type="button"
                disabled={loading}
                onClick={handleSave}
                data-testid="save-context-manifest-button"
                className="flex-1 px-3 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Save Manifest
              </button>
            )}
          </div>
        </section>

        {/* Right: Preview & Manifest History */}
        <div className="lg:col-span-8 space-y-6">
          {result && (
            <section
              className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4"
              data-testid="context-manifest-preview"
            >
              {result.staleness.isStale && (
                <div
                  data-testid="context-staleness-banner"
                  className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-lg text-xs space-y-1"
                >
                  <div className="font-bold">Stale Context Manifest</div>
                  {result.staleness.staleSources.map((s) => (
                    <div key={s.sourceId}>• {s.message}</div>
                  ))}
                  {result.staleness.repositoryStaleness?.isStale && (
                    <div>• {result.staleness.repositoryStaleness.message}</div>
                  )}
                  {result.staleness.designStaleness.details.map((d) => (
                    <div key={d.designArtifactId}>• {d.message}</div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Manifest {result.manifest.id}</h3>
                  <p className="text-xs text-gray-500 font-mono">
                    hash: {result.manifest.contextHash.slice(0, 16)}… ·{' '}
                    {result.manifest.totalIncludedBytes} bytes · completeness:{' '}
                    {result.manifest.completeness}
                  </p>
                </div>
                <div className="text-xs text-gray-600">
                  Mode:{' '}
                  <span className="font-semibold">
                    {result.manifest.modelRuntime.effectiveMode}
                  </span>
                  {result.manifest.modelRuntime.advisoryFallbackReason && (
                    <span className="ml-2 text-amber-700">
                      (Fallback: {result.manifest.modelRuntime.advisoryFallbackReason})
                    </span>
                  )}
                </div>
              </div>

              <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700">
                {result.manifest.authorityBoundaryNotice}
              </div>

              {/* Included Sources */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                  Included Sources ({result.manifest.sources.length})
                </h4>
                {result.manifest.sources.length === 0 ? (
                  <p className="text-xs text-gray-500">No text sources included.</p>
                ) : (
                  <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 text-xs">
                    {result.manifest.sources.map((s) => (
                      <div key={s.sourceId} className="p-2.5 flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="font-semibold text-gray-900">{s.title}</span>{' '}
                          <span className="font-mono text-gray-500">{s.locator}</span>
                          {s.required && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                              required
                            </span>
                          )}
                          {s.truncated && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                              truncated
                            </span>
                          )}
                          <div className="text-gray-600 mt-0.5">{s.selectionRationale}</div>
                        </div>
                        <div className="text-right font-mono text-gray-500">
                          {s.includedByteCount}/{s.originalByteCount} B
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Repository Snapshot */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                  Pinned Repository Snapshot
                </h4>
                {!result.manifest.repositorySnapshot ? (
                  <p className="text-xs text-gray-500">No repository snapshot pinned.</p>
                ) : (
                  <div className="border border-gray-200 rounded-lg p-3 text-xs space-y-1">
                    <div className="font-semibold text-gray-900">
                      {result.manifest.repositorySnapshot.repositorySlug} (
                      {result.manifest.repositorySnapshot.branch}) · commit{' '}
                      <span className="font-mono">
                        {result.manifest.repositorySnapshot.commitSha.slice(0, 10)}
                      </span>{' '}
                      · snapshot #{result.manifest.repositorySnapshot.sequenceNumber}
                    </div>
                    <div className="text-gray-600">
                      {result.manifest.repositorySnapshot.capabilitiesSummary}
                    </div>
                    <div className="text-gray-500">
                      Files: {result.manifest.repositorySnapshot.includedFiles.length} included ·{' '}
                      {result.manifest.repositorySnapshot.omittedFileCount} omitted
                    </div>
                  </div>
                )}
              </div>

              {/* Design Context */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                  Design Context ({result.manifest.designContext.pinnedArtifacts.length} pinned)
                </h4>
                <div
                  data-testid="context-visual-disclosure"
                  className="text-xs bg-amber-50/60 border border-amber-200 rounded-lg p-2.5 text-amber-900"
                >
                  imageAnalysisSupported=
                  {String(
                    result.manifest.designContext.visualInspectionDisclosure.imageAnalysisSupported
                  )}{' '}
                  · {result.manifest.designContext.visualInspectionDisclosure.notice}
                </div>
                {!result.manifest.designContext.hasDesignArtifacts ? (
                  <p className="text-xs text-gray-500" data-testid="context-no-design-notice">
                    No design artifacts attached (valid no-design path).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {result.manifest.designContext.pinnedArtifacts.map((pin) => (
                      <div
                        key={pin.revisionId}
                        className="border border-gray-200 rounded-lg p-3 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-semibold text-gray-900">
                            {pin.title} ({pin.artifactKind} r{pin.revisionNumber})
                          </span>
                          <span className="text-gray-600">
                            status: <strong>{pin.visualIntentStatus}</strong> · authority:{' '}
                            <strong>{pin.authorityClassification}</strong>
                          </span>
                        </div>
                        {pin.screens.length > 0 && (
                          <div className="text-gray-700">
                            Screens:{' '}
                            {pin.screens
                              .map(
                                (sc) =>
                                  `${sc.screenId} (${sc.label}${sc.regions?.length ? ` · regions: ${sc.regions.map((r) => r.regionRef).join(', ')}` : ''})`
                              )
                              .join(' | ')}
                          </div>
                        )}
                        {pin.referencedBinaryAssets.length > 0 && (
                          <div className="text-gray-600">
                            Binary refs (not inlined):{' '}
                            {pin.referencedBinaryAssets
                              .map((b) => `${b.relativePath} (${b.mimeType}, ${b.byteCount}B)`)
                              .join(', ')}
                          </div>
                        )}
                      </div>
                    ))}
                    {result.evidence.designTextContents.map((txt) => (
                      <div key={txt.locator} className="border border-gray-200 rounded-lg p-2.5">
                        <div className="text-xs font-mono text-gray-600 mb-1">
                          {txt.locator} · inertOnly=true ({txt.mimeType})
                        </div>
                        <pre className="text-xs bg-slate-50 p-2 rounded overflow-x-auto whitespace-pre-wrap">
                          {txt.inertText}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Exclusions & Truncations */}
              {(result.manifest.exclusions.length > 0 ||
                result.manifest.truncations.length > 0) && (
                <div className="space-y-2" data-testid="context-disclosures">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
                    Disclosed Exclusions ({result.manifest.exclusions.length}) & Truncations (
                    {result.manifest.truncations.length})
                  </h4>
                  <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 text-xs max-h-40 overflow-y-auto">
                    {result.manifest.truncations.map((t, idx) => (
                      <div key={`t-${idx}`} className="p-2 text-amber-800">
                        [TRUNCATED] {t.rationale}
                      </div>
                    ))}
                    {result.manifest.exclusions.map((e, idx) => (
                      <div key={`e-${idx}`} className="p-2 text-gray-700">
                        [{e.reason}] {e.rationale}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <details className="border border-gray-200 rounded-lg p-3">
                <summary className="text-xs font-semibold text-gray-700 cursor-pointer">
                  Bounded Untrusted-Data Payload Preview
                </summary>
                <pre
                  data-testid="context-rendered-payload"
                  className="mt-2 text-xs bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto max-h-80 whitespace-pre-wrap"
                >
                  {result.evidence.renderedPayload}
                </pre>
              </details>
            </section>
          )}

          {/* Historical Context Manifests */}
          <section
            className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-3"
            data-testid="context-manifest-history"
          >
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
              Saved Context Manifests ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-gray-500">No context manifests saved yet.</p>
            ) : (
              <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
                {history.map((item) => (
                  <div
                    key={item.manifest.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-gray-900">
                        {item.manifest.id}
                      </span>{' '}
                      · {item.manifest.operationType} ·{' '}
                      <span className="font-mono">{item.manifest.contextHash.slice(0, 12)}</span>
                      {item.staleness.isStale && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                          STALE
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInspectManifest(item.manifest.id)}
                      data-testid={`inspect-manifest-${item.manifest.id}`}
                      className="px-2.5 py-1 rounded border border-gray-300 bg-white hover:bg-gray-50 font-medium"
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
