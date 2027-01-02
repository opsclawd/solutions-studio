import React, { useCallback, useEffect, useState } from 'react';
import type {
  EpicCompilationCandidateDto,
  EpicHandoffPackageDto,
  HandoffDisclosurePreviewResponseDto,
  PreviewSdlcGitHubIssuesResponseDto
} from '@solutions-studio/contracts';
import { evaluateDesignBranchPolicy } from '@solutions-studio/domain';
import {
  autoPinExternalDesignAssetLocators,
  downloadEpicHandoffPackageArchive,
  downloadPlanningOnlyPackageArchive,
  listEpicHandoffPackages,
  pinExternalDesignAssetLocators,
  previewEpicHandoffPackage,
  previewSdlcGitHubIssues,
  renderEpicHandoffPackage
} from '../api/epicCompilationApi';
import { classifySdlcPreviewBlockers } from '../state/sdlcIssuePreviewHelpers';

function suggestPublishedRepoPath(assetRelativePath: string): string {
  const parts = assetRelativePath.split('/');
  const filename = parts[parts.length - 1] ?? assetRelativePath;
  const dotIdx = filename.lastIndexOf('.');
  const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx).toLowerCase() : '';
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `docs/design/initiative/${slug}${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface EpicHandoffPackagePanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidate: EpicCompilationCandidateDto;
  readonly refreshVersion?: number;
  readonly onUpdated?: () => void;
}

export function EpicHandoffPackagePanel({
  productId,
  initiativeId,
  candidate,
  refreshVersion = 0,
  onUpdated
}: EpicHandoffPackagePanelProps) {
  const [preview, setPreview] = useState<HandoffDisclosurePreviewResponseDto | null>(null);
  const [packages, setPackages] = useState<readonly EpicHandoffPackageDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [autoPinning, setAutoPinning] = useState(false);
  const [pinningAssetKey, setPinningAssetKey] = useState<string | null>(null);
  const [inlineRepoPaths, setInlineRepoPaths] = useState<Record<string, string>>({});
  const [autoPinNotice, setAutoPinNotice] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [sdlcPreview, setSdlcPreview] = useState<PreviewSdlcGitHubIssuesResponseDto | null>(null);
  const [loadingSdlcPreview, setLoadingSdlcPreview] = useState(false);
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // External locator quick-pin state (pre-filled from candidate target & design branch when available)
  const initialTarget = candidate.inputManifest.target;
  const [designArtifactId, setDesignArtifactId] = useState('');
  const [designRevisionId, setDesignRevisionId] = useState(
    () => candidate.inputManifest.designBranch.initiativeDesignPackageRevisionId ?? ''
  );
  const [assetRelativePath, setAssetRelativePath] = useState('');
  const [expectedContentHash, setExpectedContentHash] = useState('');
  const [repoSlug, setRepoSlug] = useState(() =>
    initialTarget.mode === 'registered-execution' ? initialTarget.repositorySlug : ''
  );
  const [commitSha, setCommitSha] = useState(() =>
    initialTarget.mode === 'registered-execution' ? (initialTarget.commitSha ?? '') : ''
  );
  const [repoPath, setRepoPath] = useState('');

  const showExternalDesignLocatorForm = evaluateDesignBranchPolicy(
    candidate.inputManifest.designBranch
  ).isDesignActive;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prevRes, listRes] = await Promise.all([
        previewEpicHandoffPackage(productId, initiativeId, candidate.id),
        listEpicHandoffPackages(productId, initiativeId, candidate.id)
      ]);
      setPreview(prevRes);
      setPackages(listRes.packages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load handoff package preview');
    } finally {
      setLoading(false);
    }
  }, [productId, initiativeId, candidate.id]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshVersion]);

  const handleRenderPackage = async () => {
    if (!preview) return;
    setRendering(true);
    setError(null);
    try {
      await renderEpicHandoffPackage(productId, initiativeId, candidate.id, {
        expectedDisclosurePreviewDigest: preview.disclosurePreviewDigest
      });
      await loadData();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to render handoff package');
    } finally {
      setRendering(false);
    }
  };

  const handlePinLocator = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinning(true);
    setError(null);
    setAutoPinNotice(null);
    try {
      await pinExternalDesignAssetLocators(productId, initiativeId, candidate.id, {
        locators: [
          {
            designArtifactId: designArtifactId.trim(),
            designRevisionId: designRevisionId.trim(),
            assetRelativePath: assetRelativePath.trim(),
            expectedContentHash: expectedContentHash.trim(),
            target: {
              kind: 'git-commit-path',
              provider: 'github',
              repositorySlug: repoSlug.trim(),
              commitSha: commitSha.trim(),
              path: repoPath.trim()
            }
          }
        ]
      });
      setAssetRelativePath('');
      setExpectedContentHash('');
      setRepoPath('');
      await loadData();
      await onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pin external design locator');
    } finally {
      setPinning(false);
    }
  };

  const handleAutoPinAll = async () => {
    setAutoPinning(true);
    setError(null);
    setAutoPinNotice(null);
    try {
      const res = await autoPinExternalDesignAssetLocators(productId, initiativeId, candidate.id);
      const unmatchedMsg =
        res.unmatchedAssets.length > 0
          ? ` (${res.unmatchedAssets.length} unmatched: ${res.unmatchedAssets.join(', ')})`
          : '';
      setAutoPinNotice(
        `Matched and pinned ${res.matchedCount} design asset(s) from ${res.repositorySlug}@${res.commitSha.slice(0, 7)}${unmatchedMsg}.`
      );
      await loadData();
      await onUpdated?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to auto-match external design locators'
      );
    } finally {
      setAutoPinning(false);
    }
  };

  const handleInlinePinAsset = async (
    v: HandoffDisclosurePreviewResponseDto['externalDesignVerifications'][number]
  ) => {
    if (initialTarget.mode !== 'registered-execution' || !initialTarget.commitSha) {
      setError('A registered execution repository with a pinned commit SHA is required to pin.');
      return;
    }
    const key = `${v.designRevisionId}:${v.assetRelativePath}`;
    const chosenPath = (
      inlineRepoPaths[key] ?? suggestPublishedRepoPath(v.assetRelativePath)
    ).trim();
    if (!chosenPath) return;
    setPinningAssetKey(key);
    setError(null);
    setAutoPinNotice(null);
    try {
      await pinExternalDesignAssetLocators(productId, initiativeId, candidate.id, {
        locators: [
          {
            designArtifactId: v.designArtifactId,
            designRevisionId: v.designRevisionId,
            assetRelativePath: v.assetRelativePath,
            expectedContentHash: v.expectedContentHash,
            target: {
              kind: 'git-commit-path',
              provider: 'github',
              repositorySlug: initialTarget.repositorySlug,
              commitSha: initialTarget.commitSha,
              path: chosenPath
            }
          }
        ]
      });
      await loadData();
      await onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pin external design locator');
    } finally {
      setPinningAssetKey(null);
    }
  };

  const handleDownloadPackage = async (pkg: EpicHandoffPackageDto) => {
    setDownloadingId(pkg.id);
    setError(null);
    try {
      const blob = await downloadEpicHandoffPackageArchive(
        productId,
        initiativeId,
        candidate.id,
        pkg.id
      );
      triggerBlobDownload(blob, `epic-handoff-${candidate.id}-v${pkg.packageVersion}.tar.gz`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download handoff package');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadPlanningOnly = async () => {
    setDownloadingId('planning-only');
    setError(null);
    try {
      const blob = await downloadPlanningOnlyPackageArchive(productId, initiativeId, candidate.id);
      triggerBlobDownload(blob, `epic-planning-only-${candidate.id}.tar.gz`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download planning-only bundle');
    } finally {
      setDownloadingId(null);
    }
  };

  const isPlanningOnly =
    candidate.readiness.isPlanningOnly ||
    candidate.inputManifest.target.mode === 'greenfield-planning-only';

  const handlePreviewSdlcIssues = async () => {
    setLoadingSdlcPreview(true);
    setError(null);
    try {
      const res = await previewSdlcGitHubIssues(productId, initiativeId, candidate.id, {
        mode: 'preview'
      });
      setSdlcPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview SDLC GitHub issues');
    } finally {
      setLoadingSdlcPreview(false);
    }
  };

  return (
    <section
      data-testid="epic-handoff-package-panel"
      className="p-4 rounded-lg bg-white border border-slate-200 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Self-Contained Epic Handoff Package (#147)
          </h3>
          <p className="text-xs text-slate-600">
            Portable, content-addressed implementation contract with explicit disclosure preview and
            verified external design locators.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="px-3 py-1.5 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh Preview'}
          </button>
          <button
            type="button"
            data-testid="render-handoff-package-btn"
            onClick={() => void handleRenderPackage()}
            disabled={rendering || !preview?.isExportReady}
            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {rendering ? 'Rendering...' : 'Render Immutable Package'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      {isPlanningOnly && (
        <div
          data-testid="planning-only-bundle-banner"
          className="p-3 rounded bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <p className="text-xs font-semibold text-amber-900">
              PLANNING-ONLY — NOT EXECUTION-READY
            </p>
            <p className="text-xs text-amber-800">
              Unseeded greenfield candidate: download the watermarked planning-only specification
              bundle (never an executable batch manifest).
            </p>
          </div>
          <button
            type="button"
            data-testid="download-planning-only-bundle-link"
            onClick={() => void handleDownloadPlanningOnly()}
            disabled={downloadingId === 'planning-only'}
            className="px-3 py-1.5 rounded bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 disabled:opacity-50"
          >
            {downloadingId === 'planning-only'
              ? 'Downloading...'
              : 'Download Planning-Only Bundle (.tar.gz)'}
          </button>
        </div>
      )}

      {preview && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span
              data-testid="handoff-export-ready-badge"
              className={`px-2 py-0.5 rounded font-semibold ${
                preview.isExportReady
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-rose-100 text-rose-800'
              }`}
            >
              {preview.isExportReady ? 'EXPORT-READY' : 'EXPORT BLOCKED'}
            </span>
            <span className="text-slate-600">
              Preview Digest:{' '}
              <code className="font-mono text-slate-800">
                {preview.disclosurePreviewDigest.slice(0, 16)}...
              </code>
            </span>
            <span className="text-slate-600">
              Included Files: <strong>{preview.includedEntries.length}</strong> | Excluded Items:{' '}
              <strong>{preview.excludedItems.length}</strong>
            </span>
          </div>

          {preview.blockers.length > 0 && (
            <div className="p-3 rounded bg-rose-50 border border-rose-200 space-y-1">
              <p className="text-xs font-semibold text-rose-900">Export Blockers</p>
              <ul className="list-disc pl-5 text-xs text-rose-800 space-y-0.5">
                {preview.blockers.map((b, i) => (
                  <li key={`${b.code}-${i}`}>
                    <code className="font-mono">{b.code}</code>: {b.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-800 mb-1.5">
                Files Leaving Workspace ({preview.includedEntries.length})
              </p>
              <ul className="max-h-44 overflow-y-auto text-xs text-slate-700 space-y-1 font-mono">
                {preview.includedEntries.map((entry) => (
                  <li key={entry.path} className="flex justify-between gap-2">
                    <span className="truncate">{entry.path}</span>
                    <span className="text-slate-500 shrink-0">{entry.byteCount}B</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-800 mb-1.5">
                Excluded Raw/Sensitive Items ({preview.excludedItems.length})
              </p>
              {preview.excludedItems.length === 0 ? (
                <p className="text-xs text-slate-500">None</p>
              ) : (
                <ul className="max-h-44 overflow-y-auto text-xs text-slate-700 space-y-1">
                  {preview.excludedItems.map((ex, i) => (
                    <li key={`${ex.itemRef}-${i}`}>
                      <code className="font-mono">{ex.itemRef}</code> — {ex.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {preview.externalDesignVerifications.length > 0 && (
            <div className="p-3 rounded bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    External Design Asset Verifications (
                    {
                      preview.externalDesignVerifications.filter((v) => v.status === 'verified')
                        .length
                    }
                    /{preview.externalDesignVerifications.length} verified)
                  </p>
                  {initialTarget.mode === 'registered-execution' && initialTarget.commitSha && (
                    <p className="text-[11px] text-slate-500">
                      Target: <code className="font-mono">{initialTarget.repositorySlug}</code> @{' '}
                      <code className="font-mono">{initialTarget.commitSha.slice(0, 7)}</code>
                    </p>
                  )}
                </div>
                {initialTarget.mode === 'registered-execution' &&
                  initialTarget.commitSha &&
                  preview.externalDesignVerifications.some((v) => v.status !== 'verified') && (
                    <button
                      type="button"
                      data-testid="auto-pin-external-design-locators-btn"
                      onClick={() => void handleAutoPinAll()}
                      disabled={autoPinning || pinning || pinningAssetKey !== null}
                      className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {autoPinning
                        ? 'Matching SHA-256 in Repo...'
                        : 'Auto-Match & Pin All from Repo'}
                    </button>
                  )}
              </div>

              {autoPinNotice && (
                <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  {autoPinNotice}
                </div>
              )}

              <ul className="text-xs space-y-1.5">
                {preview.externalDesignVerifications.map((v) => {
                  const key = `${v.designRevisionId}:${v.assetRelativePath}`;
                  const suggestedPath =
                    inlineRepoPaths[key] ??
                    (v.target?.kind === 'git-commit-path'
                      ? v.target.path
                      : suggestPublishedRepoPath(v.assetRelativePath));
                  return (
                    <li
                      key={key}
                      className="p-2 rounded bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[11px] shrink-0 ${
                            v.status === 'verified'
                              ? 'bg-emerald-100 text-emerald-800'
                              : v.status === 'missing_locator'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {v.status}
                        </span>
                        <span className="font-mono font-medium text-slate-900">
                          {v.assetRelativePath}
                        </span>
                        <code className="text-[11px] text-slate-500">
                          sha256:{v.expectedContentHash.slice(0, 10)}…
                        </code>
                        {v.status === 'verified' && v.target?.kind === 'git-commit-path' && (
                          <span className="text-[11px] text-emerald-700 font-mono">
                            → {v.target.path}
                          </span>
                        )}
                      </div>

                      {v.status !== 'verified' &&
                        initialTarget.mode === 'registered-execution' &&
                        initialTarget.commitSha && (
                          <div className="flex items-center gap-1.5 flex-1 min-w-[240px] max-w-md">
                            <input
                              type="text"
                              value={suggestedPath}
                              onChange={(e) =>
                                setInlineRepoPaths((prev) => ({
                                  ...prev,
                                  [key]: e.target.value
                                }))
                              }
                              placeholder="Published path in repo"
                              className="flex-1 px-2 py-1 rounded border border-slate-300 font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={
                                autoPinning || pinningAssetKey === key || !suggestedPath.trim()
                              }
                              onClick={() => void handleInlinePinAsset(v)}
                              className="px-2.5 py-1 rounded bg-slate-800 text-white text-[11px] font-medium hover:bg-slate-900 disabled:opacity-50 shrink-0"
                            >
                              {pinningAssetKey === key ? 'Pinning...' : 'Pin'}
                            </button>
                          </div>
                        )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {showExternalDesignLocatorForm && (
        <details className="p-3 rounded bg-slate-50 border border-slate-200">
          <summary className="text-xs font-semibold text-slate-800 cursor-pointer select-none">
            Advanced / Custom External Design Locator (manual override)
          </summary>
          <form onSubmit={(e) => void handlePinLocator(e)} className="mt-2 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                placeholder="Design Artifact ID"
                value={designArtifactId}
                onChange={(e) => setDesignArtifactId(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Design Revision ID"
                value={designRevisionId}
                onChange={(e) => setDesignRevisionId(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Asset Relative Path (e.g. screens/home.png)"
                value={assetRelativePath}
                onChange={(e) => setAssetRelativePath(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Expected SHA-256 (64 hex)"
                value={expectedContentHash}
                onChange={(e) => setExpectedContentHash(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="GitHub Repo Slug (owner/repo)"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Pinned 40-char Commit SHA"
                value={commitSha}
                onChange={(e) => setCommitSha(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Published Path in Repo"
                value={repoPath}
                onChange={(e) => setRepoPath(e.target.value)}
                required
                className="px-2 py-1 rounded border border-slate-300 md:col-span-2"
              />
              <button
                type="submit"
                disabled={pinning}
                className="px-3 py-1 rounded bg-slate-800 text-white font-medium hover:bg-slate-900 disabled:opacity-50"
              >
                {pinning ? 'Pinning...' : 'Pin External Locator'}
              </button>
            </div>
          </form>
        </details>
      )}

      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-800">
          Rendered Immutable Packages ({packages.length})
        </p>
        {packages.length === 0 ? (
          <p className="text-xs text-slate-500">No immutable packages rendered yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {packages.map((pkg) => (
              <li
                key={pkg.id}
                data-testid={`handoff-package-row-v${pkg.packageVersion}`}
                className="p-2.5 rounded border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900">
                    v{pkg.packageVersion} — <code>{pkg.packageDigest.slice(0, 16)}...</code>
                  </div>
                  <div className="text-slate-600">
                    Archive SHA-256: <code>{pkg.archiveSha256.slice(0, 16)}...</code> (
                    {pkg.archiveByteCount} bytes)
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`download-handoff-package-v${pkg.packageVersion}`}
                  onClick={() => void handleDownloadPackage(pkg)}
                  disabled={downloadingId === pkg.id}
                  className="px-3 py-1.5 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  {downloadingId === pkg.id ? 'Downloading...' : 'Download .tar.gz'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="pt-3 border-t border-slate-200 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-800">SDLC GitHub Issue Preview</p>
            <p className="text-xs text-slate-500">
              Read-only preview of SDLC-compatible GitHub issue Markdown, dependencies, and privacy
              disclosure. No GitHub mutations are performed.
            </p>
          </div>
          <button
            type="button"
            data-testid="preview-sdlc-issues-button"
            onClick={() => void handlePreviewSdlcIssues()}
            disabled={loadingSdlcPreview}
            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {loadingSdlcPreview ? 'Rendering Preview...' : 'Preview SDLC GitHub Issues'}
          </button>
        </div>

        {sdlcPreview &&
          (() => {
            const classified = classifySdlcPreviewBlockers(sdlcPreview);
            return (
              <div
                data-testid="sdlc-issues-preview-panel"
                className="p-3 rounded border border-slate-200 bg-slate-50 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    Target: <code>{sdlcPreview.targetContainer}</code> • Renderer:{' '}
                    <code>{sdlcPreview.rendererVersion}</code>
                  </span>
                  <span
                    data-testid="sdlc-preview-status-badge"
                    className={`px-2 py-0.5 rounded font-medium ${
                      classified.overallStatus === 'blocked'
                        ? 'bg-rose-100 text-rose-800'
                        : classified.overallStatus === 'ready-batch-order'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {classified.overallStatus === 'blocked'
                      ? `Preview Blocked (${classified.trueBlockers.length})`
                      : classified.overallStatus === 'ready-batch-order'
                        ? 'Ready for Export (Resolves in export batch order)'
                        : 'Ready for Export'}
                  </span>
                </div>

                {classified.overallStatus === 'ready-batch-order' && (
                  <p
                    data-testid="sdlc-preview-batch-order-note"
                    className="p-2 rounded bg-sky-50 border border-sky-200 text-sky-900"
                  >
                    In-batch prerequisites ({classified.inBatchPrerequisiteIds.join(', ')}) have no
                    GitHub issue numbers yet; GitHub Export creates prerequisite issues first in
                    topological order and maps their issue numbers automatically.
                  </p>
                )}

                {sdlcPreview.issues.map((issue) => {
                  const issueClassification = classified.byStoryId[issue.storyId] ?? {
                    trueBlockers: issue.blockers,
                    inBatchPrerequisiteIds: [],
                    externalUnmappedPrerequisiteIds: issue.unmappedPrerequisiteStoryIds
                  };

                  return (
                    <div
                      key={issue.storyId}
                      data-testid={`sdlc-preview-issue-${issue.storyId}`}
                      className="p-2 rounded border border-slate-200 bg-white space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{issue.title}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIssueId(
                              expandedIssueId === issue.storyId ? null : issue.storyId
                            )
                          }
                          className="px-2 py-0.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-100"
                        >
                          {expandedIssueId === issue.storyId ? 'Hide Markdown' : 'View Markdown'}
                        </button>
                      </div>
                      <div className="text-slate-600">
                        Depends On:{' '}
                        {issue.mappedDependencyIssueNumbers.length > 0
                          ? issue.mappedDependencyIssueNumbers.map((n) => `#${n}`).join(', ')
                          : 'None'}
                        {issueClassification.inBatchPrerequisiteIds.length > 0 &&
                          ` (In-batch: ${issueClassification.inBatchPrerequisiteIds.join(', ')})`}
                        {issueClassification.externalUnmappedPrerequisiteIds.length > 0 &&
                          ` (Unmapped external: ${issueClassification.externalUnmappedPrerequisiteIds.join(', ')})`}
                        {' • '}Visual Criteria: {issue.hasVisualCriteria ? 'Yes' : 'No'}
                        {' • '}Excluded Raw Sources:{' '}
                        {issue.privacyPreview.excludedRawPrivateSourcesCount}
                      </div>
                      {issueClassification.inBatchPrerequisiteIds.length > 0 && (
                        <div
                          data-testid={`sdlc-preview-issue-batch-order-${issue.storyId}`}
                          className="inline-block px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[11px]"
                        >
                          Resolves in export batch order:{' '}
                          {issueClassification.inBatchPrerequisiteIds.join(', ')}
                        </div>
                      )}
                      {issueClassification.trueBlockers.length > 0 && (
                        <ul
                          data-testid={`sdlc-preview-issue-blockers-${issue.storyId}`}
                          className="list-disc pl-4 text-rose-700"
                        >
                          {issueClassification.trueBlockers.map((b, idx) => (
                            <li key={`${b.code}-${idx}`}>
                              <code>{b.code}</code>: {b.message}
                            </li>
                          ))}
                        </ul>
                      )}
                      {expandedIssueId === issue.storyId && (
                        <pre className="p-2 rounded bg-slate-900 text-slate-100 overflow-x-auto text-[11px] whitespace-pre-wrap">
                          {issue.body}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
      </div>
    </section>
  );
}
