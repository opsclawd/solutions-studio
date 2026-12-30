'use client';

import { useEffect, useState } from 'react';
import type {
  CapabilityMapEntryDto,
  RegisteredRepositoryDto,
  RepositoryContextSnapshotDto,
  RepositorySnapshotStalenessDto,
  RepositorySnapshotSummaryDto
} from '@solutions-studio/contracts';
import {
  checkRepositorySnapshotStaleness,
  getRepositorySnapshot,
  listRepositorySnapshots,
  refreshRepositorySnapshot
} from '../api/repositorySnapshotsApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';

export interface RepositorySnapshotPanelProps {
  readonly productId: string;
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly isReadOnly?: boolean;
  readonly onRepositoryUpdated?: () => void;
}

const CLASSIFICATION_LABELS: Record<CapabilityMapEntryDto['classification'], string> = {
  observed_implementation: 'Observed Implementation',
  intended_behavior: 'Intended Behavior (Docs)',
  planned_work: 'Planned Work (Issues / PRs)',
  uncertainty: 'Uncertainty / Unverified'
};

export function RepositorySnapshotPanel({
  productId,
  repositories,
  isReadOnly = false,
  onRepositoryUpdated
}: RepositorySnapshotPanelProps) {
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [snapshots, setSnapshots] = useState<RepositorySnapshotSummaryDto[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('');
  const [detail, setDetail] = useState<{
    snapshot: RepositoryContextSnapshotDto;
    staleness: RepositorySnapshotStalenessDto;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingStale, setCheckingStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asyncOp = useAsyncOperationState();

  useEffect(() => {
    const active = repositories.find((r) => r.status === 'ACTIVE') ?? repositories[0];
    if (active && !repositories.some((r) => r.id === selectedRepoId)) {
      setSelectedRepoId(active.id);
    } else if (repositories.length === 0) {
      setSelectedRepoId('');
      setSnapshots([]);
      setDetail(null);
    }
  }, [repositories, selectedRepoId]);

  const loadSnapshots = async (repoId: string, preferredSnapshotId?: string) => {
    if (!repoId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await listRepositorySnapshots(productId, repoId);
      const nextSnapshots = Array.isArray(res.snapshots) ? res.snapshots : [];
      setSnapshots(nextSnapshots);
      const targetId =
        preferredSnapshotId && nextSnapshots.some((s) => s.id === preferredSnapshotId)
          ? preferredSnapshotId
          : (nextSnapshots[0]?.id ?? '');
      setSelectedSnapshotId(targetId);
      if (targetId) {
        const full = await getRepositorySnapshot(productId, repoId, targetId);
        setDetail({ snapshot: full.snapshot, staleness: full.staleness });
      } else {
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repository snapshots');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedRepoId) {
      void loadSnapshots(selectedRepoId);
    }
  }, [productId, selectedRepoId]);

  const handleSelectSnapshot = async (snapshotId: string) => {
    setSelectedSnapshotId(snapshotId);
    if (!selectedRepoId || !snapshotId) return;
    setError(null);
    try {
      const full = await getRepositorySnapshot(productId, selectedRepoId, snapshotId);
      setDetail({ snapshot: full.snapshot, staleness: full.staleness });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load snapshot detail');
    }
  };

  const handleRefresh = async () => {
    if (!selectedRepoId) return;
    setRefreshing(true);
    setError(null);
    try {
      const res = await asyncOp.execute(
        'Capturing repository snapshot and running capability analysis...',
        ({ onTick, signal }) =>
          refreshRepositorySnapshot(productId, selectedRepoId, {}, undefined, { onTick, signal })
      );
      await loadSnapshots(selectedRepoId, res.snapshot.id);
      onRepositoryUpdated?.();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to capture repository snapshot');
    } finally {
      setRefreshing(false);
    }
  };

  const handleCheckStaleness = async () => {
    if (!selectedRepoId || !selectedSnapshotId) return;
    setCheckingStale(true);
    setError(null);
    try {
      const res = await checkRepositorySnapshotStaleness(
        productId,
        selectedRepoId,
        selectedSnapshotId
      );
      await loadSnapshots(selectedRepoId, res.snapshotId);
      onRepositoryUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check snapshot staleness');
    } finally {
      setCheckingStale(false);
    }
  };

  if (repositories.length === 0) {
    return null;
  }

  const selectedRepo = repositories.find((r) => r.id === selectedRepoId);
  const canMutate = !isReadOnly && selectedRepo?.status === 'ACTIVE';

  return (
    <div
      className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4"
      data-testid="repository-snapshot-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900">
            Repository Context Snapshots &amp; Capability Analysis
          </h3>
          <p className="text-xs text-gray-500">
            Source-grounded immutable snapshots at pinned commit SHAs (untrusted repository
            evidence).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select repository for snapshot"
            value={selectedRepoId}
            onChange={(e) => setSelectedRepoId(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white text-gray-700"
            data-testid="snapshot-repo-select"
          >
            {repositories.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.repositorySlug} ({repo.status})
              </option>
            ))}
          </select>

          {canMutate && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              data-testid="refresh-snapshot-btn"
              className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {refreshing ? 'Capturing...' : 'Capture Snapshot'}
            </button>
          )}

          {canMutate && selectedSnapshotId && (
            <button
              type="button"
              onClick={handleCheckStaleness}
              disabled={checkingStale}
              data-testid="check-staleness-btn"
              className="px-3 py-1.5 border border-gray-300 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {checkingStale ? 'Checking...' : 'Check Staleness'}
            </button>
          )}
        </div>
      </div>

      <AsyncOperationProgressBanner
        statusMessage={asyncOp.statusMessage}
        elapsedSeconds={asyncOp.elapsedSeconds}
      />

      {error && (
        <div
          className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
          data-testid="snapshot-error-banner"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-gray-500">Loading repository snapshots...</p>
      ) : snapshots.length === 0 ? (
        <p className="text-xs text-gray-500">
          No snapshots captured yet. Capture a snapshot to inspect grounded capabilities and design
          conventions.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-gray-700">History:</span>
            {snapshots.map((s) => {
              const active = s.id === selectedSnapshotId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handleSelectSnapshot(s.id)}
                  data-testid={`snapshot-history-item-${s.sequenceNumber}`}
                  className={`px-2.5 py-1 text-xs rounded-lg border flex items-center gap-1.5 ${
                    active
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-800 font-semibold'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <span>#{s.sequenceNumber}</span>
                  <span className="font-mono text-[11px]">{s.commitSha.slice(0, 7)}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                      s.completeness === 'complete'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.completeness.toUpperCase()}
                  </span>
                  {s.staleness.isStale && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-red-100 text-red-800">
                      STALE
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {detail && (
            <div className="space-y-4" data-testid="snapshot-detail">
              {detail.staleness.isStale && (
                <div
                  className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
                  data-testid="snapshot-stale-banner"
                >
                  <strong>Snapshot Stale:</strong> {detail.staleness.reasons.join(', ')}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div>
                  <div className="text-gray-500">Commit SHA &amp; Branch</div>
                  <div className="font-mono font-semibold text-gray-900">
                    {detail.snapshot.commitSha.slice(0, 12)} ({detail.snapshot.branch})
                  </div>
                </div>
                <div>
                  <div className="text-gray-500">Manifest Digest</div>
                  <div className="font-mono text-gray-800 truncate">
                    {detail.snapshot.manifestDigest.slice(0, 16)}...
                  </div>
                </div>
                <div>
                  <div className="text-gray-500">Analysis Mode &amp; Files</div>
                  <div className="font-semibold text-gray-900">
                    {detail.snapshot.manifest.modelMetadata.analysisMode} ·{' '}
                    {detail.snapshot.manifest.collectedFiles.length} files ·{' '}
                    {detail.snapshot.manifest.omissions.length} omissions
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-gray-900">
                    Design System &amp; Component Evidence
                  </h4>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      Observed Repository Convention
                    </span>
                    <span
                      data-testid="design-evidence-status"
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        detail.snapshot.designEvidence.status === 'present'
                          ? 'bg-emerald-100 text-emerald-800'
                          : detail.snapshot.designEvidence.status === 'contradictory'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {detail.snapshot.designEvidence.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                {detail.snapshot.designEvidence.contradictions.length > 0 && (
                  <ul className="text-xs text-red-700 list-disc pl-4">
                    {detail.snapshot.designEvidence.contradictions.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                )}

                {detail.snapshot.designEvidence.missingSignals.length > 0 && (
                  <p className="text-xs text-gray-600">
                    Missing signals: {detail.snapshot.designEvidence.missingSignals.join(', ')}
                  </p>
                )}

                <div className="text-xs text-gray-700 space-y-1">
                  {detail.snapshot.designEvidence.componentLibraries.length > 0 && (
                    <div>
                      <span className="font-semibold">Component Libraries:</span>{' '}
                      {detail.snapshot.designEvidence.componentLibraries
                        .map((l) => `${l.name}${l.version ? ` (${l.version})` : ''}`)
                        .join(', ')}
                    </div>
                  )}
                  {detail.snapshot.designEvidence.tokensAndThemes.length > 0 && (
                    <div>
                      <span className="font-semibold">Tokens &amp; Themes:</span>{' '}
                      {detail.snapshot.designEvidence.tokensAndThemes.map((t) => t.path).join(', ')}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-gray-900">Capability Map</h4>
                {detail.snapshot.capabilityMap.contradictions.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                    <div className="font-semibold">Documentation vs Code Contradictions</div>
                    {detail.snapshot.capabilityMap.contradictions.map((c, idx) => (
                      <div key={idx}>• {c.summary}</div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(
                    [
                      'observed_implementation',
                      'intended_behavior',
                      'planned_work',
                      'uncertainty'
                    ] as const
                  ).map((classification) => {
                    const items = detail.snapshot.capabilityMap.entries.filter(
                      (e) => e.classification === classification
                    );
                    if (items.length === 0) return null;
                    return (
                      <div
                        key={classification}
                        className="border border-gray-200 rounded-lg p-3 space-y-2"
                      >
                        <div className="text-xs font-bold text-gray-800">
                          {CLASSIFICATION_LABELS[classification]} ({items.length})
                        </div>
                        <ul className="space-y-2">
                          {items.map((entry) => (
                            <li key={entry.id} className="text-xs text-gray-700">
                              <div className="font-semibold text-gray-900">{entry.name}</div>
                              <div className="text-gray-600">{entry.summary}</div>
                              <div className="text-[11px] font-mono text-gray-500 mt-0.5">
                                {entry.citations
                                  .map((c) =>
                                    c.kind === 'file'
                                      ? `${c.path}:${c.locator}`
                                      : `${c.kind} #${c.number}`
                                  )
                                  .join(' · ')}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>

              {detail.snapshot.manifest.omissions.length > 0 && (
                <div className="border border-amber-200 bg-amber-50 rounded-lg p-3 space-y-1">
                  <h4 className="text-xs font-bold text-amber-900">
                    Manifest Omissions &amp; Limits ({detail.snapshot.manifest.omissions.length})
                  </h4>
                  <ul className="text-xs text-amber-800 space-y-0.5">
                    {detail.snapshot.manifest.omissions.slice(0, 15).map((o, idx) => (
                      <li key={idx}>
                        <span className="font-mono">
                          {o.scope}:{o.reason}
                        </span>
                        {o.path ? ` — ${o.path}` : ''}
                        {o.detail ? ` (${o.detail})` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
