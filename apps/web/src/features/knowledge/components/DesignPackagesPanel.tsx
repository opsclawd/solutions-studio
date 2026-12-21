import React, { useCallback, useEffect, useState } from 'react';
import type {
  DesignArtifactRevisionDto,
  DesignArtifactSummaryDto,
  DesignContextBundleDto,
  DesignPackageAssetEntryDto,
  DesignScreenMetadataDto
} from '@solutions-studio/contracts';
import {
  appendDesignArtifactRevisionMultipart,
  approveDesignVisualIntent,
  archiveDesignArtifact,
  fetchDesignAssetPreviewBlob,
  fetchDesignAssetPreviewText,
  getDesignArtifact,
  getDesignContext,
  importDesignArtifactMultipart,
  listDesignArtifacts,
  selectActiveDesignRevision
} from '../api/designArtifactsApi';
import { ApiError } from '../../review/api/client';

export interface DesignPackagesPanelProps {
  readonly productId: string;
  readonly initiativeId?: string;
}

const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function DesignPackagesPanel({ productId, initiativeId }: DesignPackagesPanelProps) {
  const [artifacts, setArtifacts] = useState<DesignArtifactSummaryDto[]>([]);
  const [contextBundle, setContextBundle] = useState<DesignContextBundleDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Selected artifact & revisions
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [selectedArtifact, setSelectedArtifact] = useState<DesignArtifactSummaryDto | null>(null);
  const [revisions, setRevisions] = useState<DesignArtifactRevisionDto[]>([]);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);

  // Preview state
  const [previewAsset, setPreviewAsset] = useState<DesignPackageAssetEntryDto | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Product Design System intake state
  const [sysTitle, setSysTitle] = useState('');
  const [sysTool, setSysTool] = useState<
    'claude-design' | 'google-stitch' | 'figma-export' | 'manual' | 'other'
  >('claude-design');
  const [sysDesignMd, setSysDesignMd] = useState('');
  const [sysFiles, setSysFiles] = useState<FileList | null>(null);
  const [submittingSys, setSubmittingSys] = useState(false);

  // Initiative Design Package intake state
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgTool, setPkgTool] = useState<
    'claude-design' | 'google-stitch' | 'figma-export' | 'manual' | 'other'
  >('google-stitch');
  const [pkgPinnedSystem, setPkgPinnedSystem] = useState('');
  const [pkgDeclaresOverride, setPkgDeclaresOverride] = useState(false);
  const [pkgOverrideRationale, setPkgOverrideRationale] = useState('');
  const [pkgOverrideRefs, setPkgOverrideRefs] = useState('');
  const [pkgScreenId, setPkgScreenId] = useState('');
  const [pkgScreenLabel, setPkgScreenLabel] = useState('');
  const [pkgScreenRoute, setPkgScreenRoute] = useState('');
  const [pkgScreenViewport, setPkgScreenViewport] = useState('1440x900');
  const [pkgScreenState, setPkgScreenState] = useState('default');
  const [pkgInteractionNotes, setPkgInteractionNotes] = useState('');
  const [pkgFiles, setPkgFiles] = useState<FileList | null>(null);
  const [submittingPkg, setSubmittingPkg] = useState(false);

  // Successor revision upload state
  const [revTool, setRevTool] = useState<
    'claude-design' | 'google-stitch' | 'figma-export' | 'manual' | 'other'
  >('claude-design');
  const [revDesignMd, setRevDesignMd] = useState('');
  const [revFiles, setRevFiles] = useState<FileList | null>(null);
  const [submittingRev, setSubmittingRev] = useState(false);

  // Approval & archive state
  const [approvalRationale, setApprovalRationale] = useState('');
  const [archiveRationale, setArchiveRationale] = useState('');

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, ctxRes] = await Promise.all([
        listDesignArtifacts(productId, { initiativeId }),
        getDesignContext(productId, { initiativeId })
      ]);
      setArtifacts(listRes.artifacts);
      setContextBundle(ctxRes);
      if (selectedArtifactId) {
        const stillExists = listRes.artifacts.some((a) => a.id === selectedArtifactId);
        if (stillExists) {
          const detail = await getDesignArtifact(productId, selectedArtifactId, initiativeId);
          setSelectedArtifact(detail.artifact);
          setRevisions(detail.revisions);
        } else {
          setSelectedArtifactId(null);
          setSelectedArtifact(null);
          setRevisions([]);
          setSelectedRevisionId(null);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setLoading(false);
    }
  }, [productId, initiativeId, selectedArtifactId]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    return () => {
      if (previewImageUrl) {
        URL.revokeObjectURL(previewImageUrl);
      }
    };
  }, [previewImageUrl]);

  const handleSelectArtifact = async (artifactId: string) => {
    setSelectedArtifactId(artifactId);
    setPreviewAsset(null);
    setPreviewText(null);
    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
      setPreviewImageUrl(null);
    }
    try {
      const detail = await getDesignArtifact(productId, artifactId, initiativeId);
      setSelectedArtifact(detail.artifact);
      setRevisions(detail.revisions);
      setSelectedRevisionId(
        detail.artifact.activeRevisionId ??
          detail.revisions[detail.revisions.length - 1]?.id ??
          null
      );
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    }
  };

  const activeRevision =
    revisions.find((r) => r.id === selectedRevisionId) ?? revisions[revisions.length - 1] ?? null;

  const handlePreviewAsset = async (asset: DesignPackageAssetEntryDto) => {
    if (!selectedArtifact || !activeRevision) return;
    setPreviewLoading(true);
    setPreviewAsset(asset);
    setPreviewText(null);
    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
      setPreviewImageUrl(null);
    }
    try {
      if (IMAGE_MIMES.has(asset.mimeType)) {
        const blob = await fetchDesignAssetPreviewBlob(
          productId,
          selectedArtifact.id,
          activeRevision.id,
          asset.assetId,
          'inline',
          initiativeId
        );
        setPreviewImageUrl(URL.createObjectURL(blob));
      } else {
        const text = await fetchDesignAssetPreviewText(
          productId,
          selectedArtifact.id,
          activeRevision.id,
          asset.assetId,
          initiativeId
        );
        setPreviewText(text);
      }
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadAsset = async (asset: DesignPackageAssetEntryDto) => {
    if (!selectedArtifact || !activeRevision) return;
    try {
      const blob = await fetchDesignAssetPreviewBlob(
        productId,
        selectedArtifact.id,
        activeRevision.id,
        asset.assetId,
        'attachment',
        initiativeId
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = asset.relativePath.split('/').pop() || 'asset';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    }
  };

  const handleImportProductDesignSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSys(true);
    setError(null);
    setStatusMessage(null);
    try {
      const formData = new FormData();
      formData.set(
        'metadata',
        JSON.stringify({
          artifactKind: 'product-design-system',
          title: sysTitle,
          sourceTool: sysTool
        })
      );
      if (sysDesignMd.trim().length > 0) {
        formData.set('designRulesMarkdown', sysDesignMd);
      }
      if (sysFiles) {
        for (const file of Array.from(sysFiles)) {
          formData.append('files', file);
        }
      }
      const res = await importDesignArtifactMultipart(productId, formData);
      setSysTitle('');
      setSysDesignMd('');
      setSysFiles(null);
      setStatusMessage(
        `Imported product design system '${res.artifact.title}' (r${res.revision.revision}).`
      );
      await refreshAll();
      await handleSelectArtifact(res.artifact.id);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setSubmittingSys(false);
    }
  };

  const handleImportInitiativePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!initiativeId) return;
    setSubmittingPkg(true);
    setError(null);
    setStatusMessage(null);
    try {
      const formData = new FormData();
      const fileList = pkgFiles ? Array.from(pkgFiles) : [];
      const screens: DesignScreenMetadataDto[] = [];
      if (pkgScreenId.trim() && pkgScreenLabel.trim()) {
        screens.push({
          screenId: pkgScreenId.trim(),
          label: pkgScreenLabel.trim(),
          ...(pkgScreenRoute.trim() ? { route: pkgScreenRoute.trim() } : {}),
          ...(pkgScreenViewport.trim() ? { viewport: pkgScreenViewport.trim() } : {}),
          ...(pkgScreenState.trim() ? { state: pkgScreenState.trim() } : {}),
          ...(pkgInteractionNotes.trim() ? { interactionNotes: pkgInteractionNotes.trim() } : {}),
          assetPaths: fileList.map((f) => f.name)
        });
      }

      let pinnedProductDesignSystem: { designArtifactId: string; revisionId: string } | undefined;
      if (pkgPinnedSystem) {
        const [artId, revId] = pkgPinnedSystem.split('::');
        if (artId && revId) {
          pinnedProductDesignSystem = { designArtifactId: artId, revisionId: revId };
        }
      }

      const overrideDeclaration = pkgDeclaresOverride
        ? {
            declaresOverride: true,
            rationale: pkgOverrideRationale.trim(),
            overriddenRefs: pkgOverrideRefs
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          }
        : undefined;

      formData.set(
        'metadata',
        JSON.stringify({
          artifactKind: 'initiative-design-package',
          initiativeId,
          title: pkgTitle,
          sourceTool: pkgTool,
          ...(pinnedProductDesignSystem ? { pinnedProductDesignSystem } : {}),
          ...(overrideDeclaration ? { overrideDeclaration } : {}),
          ...(screens.length > 0 ? { screens } : {})
        })
      );
      for (const file of fileList) {
        formData.append('files', file);
      }

      const res = await importDesignArtifactMultipart(productId, formData, initiativeId);
      setPkgTitle('');
      setPkgFiles(null);
      setPkgScreenId('');
      setPkgScreenLabel('');
      setPkgInteractionNotes('');
      setStatusMessage(
        `Imported initiative design package '${res.artifact.title}' (r${res.revision.revision}).`
      );
      await refreshAll();
      await handleSelectArtifact(res.artifact.id);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setSubmittingPkg(false);
    }
  };

  const handleAppendRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtifact) return;
    setSubmittingRev(true);
    setError(null);
    setStatusMessage(null);
    try {
      const formData = new FormData();
      formData.set('metadata', JSON.stringify({ sourceTool: revTool }));
      if (revDesignMd.trim().length > 0) {
        formData.set('designRulesMarkdown', revDesignMd);
      }
      if (revFiles) {
        for (const file of Array.from(revFiles)) {
          formData.append('files', file);
        }
      }
      const res = await appendDesignArtifactRevisionMultipart(
        productId,
        selectedArtifact.id,
        formData,
        initiativeId
      );
      setRevDesignMd('');
      setRevFiles(null);
      setStatusMessage(
        res.reused
          ? `Re-import matched existing immutable revision r${res.revision.revision} (reused without duplicating bytes).`
          : `Appended immutable revision r${res.revision.revision}.`
      );
      await refreshAll();
      await handleSelectArtifact(selectedArtifact.id);
      setSelectedRevisionId(res.revision.id);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    } finally {
      setSubmittingRev(false);
    }
  };

  const handleSelectActiveRevision = async (revisionId: string) => {
    if (!selectedArtifact) return;
    setError(null);
    try {
      await selectActiveDesignRevision(
        productId,
        selectedArtifact.id,
        { revisionId },
        initiativeId
      );
      setStatusMessage(`Selected revision '${revisionId}' as active.`);
      await refreshAll();
      await handleSelectArtifact(selectedArtifact.id);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    }
  };

  const handleApproveVisualIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtifact || !activeRevision) return;
    setError(null);
    try {
      await approveDesignVisualIntent(
        productId,
        selectedArtifact.id,
        activeRevision.id,
        { rationale: approvalRationale },
        initiativeId
      );
      setApprovalRationale('');
      setStatusMessage(`Approved visual intent for revision r${activeRevision.revision}.`);
      await refreshAll();
      await handleSelectArtifact(selectedArtifact.id);
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    }
  };

  const handleArchiveArtifact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtifact) return;
    setError(null);
    try {
      await archiveDesignArtifact(
        productId,
        selectedArtifact.id,
        { rationale: archiveRationale },
        initiativeId
      );
      setArchiveRationale('');
      setStatusMessage(`Archived design artifact '${selectedArtifact.title}'.`);
      await refreshAll();
    } catch (err) {
      setError(err instanceof ApiError ? `${err.code}: ${err.message}` : String(err));
    }
  };

  const productSystems = artifacts.filter(
    (a) => a.artifactKind === 'product-design-system' && a.activeRevisionId
  );

  return (
    <div className="space-y-6" data-testid="design-packages-panel">
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <strong>Authority Boundary:</strong> Imported design systems and packages are{' '}
        <em>proposed visual references</em> until explicitly approved by a founder. Visual intent
        approval never approves requirements, policy constraints, or unseen business behavior.
      </div>

      {error && (
        <div
          className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800"
          data-testid="design-error-banner"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          className="rounded border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800"
          data-testid="design-status-banner"
        >
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Product Design System Intake */}
        <form
          onSubmit={handleImportProductDesignSystem}
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          data-testid="import-product-design-system-form"
        >
          <h3 className="text-base font-semibold text-slate-900">
            Import Product Design System (Product-Wide)
          </h3>
          <div>
            <label className="block text-xs font-medium text-slate-700">Title</label>
            <input
              type="text"
              required
              value={sysTitle}
              onChange={(e) => setSysTitle(e.target.value)}
              placeholder="e.g., Studio Design System"
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              data-testid="sys-title-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Source Tool</label>
            <select
              value={sysTool}
              onChange={(e) => setSysTool(e.target.value as typeof sysTool)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              data-testid="sys-tool-select"
            >
              <option value="claude-design">Claude Design</option>
              <option value="google-stitch">Google Stitch</option>
              <option value="figma-export">Figma Export</option>
              <option value="manual">Manual</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Paste DESIGN.md (Optional)
            </label>
            <textarea
              rows={4}
              value={sysDesignMd}
              onChange={(e) => setSysDesignMd(e.target.value)}
              placeholder="# Design Tokens & Rules..."
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              data-testid="sys-design-md-textarea"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Additional Reference Files (PNG/JPEG/WebP/HTML/CSS/MD/JSON)
            </label>
            <input
              type="file"
              multiple
              onChange={(e) => setSysFiles(e.target.files)}
              className="mt-1 block w-full text-xs text-slate-600"
              data-testid="sys-files-input"
            />
          </div>
          <button
            type="submit"
            disabled={submittingSys}
            className="rounded bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            data-testid="sys-submit-btn"
          >
            {submittingSys ? 'Importing...' : 'Import Product Design System'}
          </button>
        </form>

        {/* Initiative Design Package Intake */}
        <form
          onSubmit={handleImportInitiativePackage}
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          data-testid="import-initiative-package-form"
        >
          <h3 className="text-base font-semibold text-slate-900">
            Import Initiative Design Package
          </h3>
          {!initiativeId && (
            <p className="text-xs text-amber-700">
              Select an active initiative scope to import an initiative-specific design package.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Package Title</label>
              <input
                type="text"
                required
                disabled={!initiativeId}
                value={pkgTitle}
                onChange={(e) => setPkgTitle(e.target.value)}
                placeholder="e.g., Checkout Screens"
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                data-testid="pkg-title-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Source Tool</label>
              <select
                disabled={!initiativeId}
                value={pkgTool}
                onChange={(e) => setPkgTool(e.target.value as typeof pkgTool)}
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                data-testid="pkg-tool-select"
              >
                <option value="google-stitch">Google Stitch</option>
                <option value="claude-design">Claude Design</option>
                <option value="figma-export">Figma Export</option>
                <option value="manual">Manual</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          {productSystems.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Pin Product Design System Revision (Optional)
              </label>
              <select
                disabled={!initiativeId}
                value={pkgPinnedSystem}
                onChange={(e) => setPkgPinnedSystem(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                data-testid="pkg-pin-select"
              >
                <option value="">None</option>
                {productSystems.map((sys) => (
                  <option key={sys.id} value={`${sys.id}::${sys.activeRevisionId}`}>
                    {sys.title} (r{sys.latestRevisionNumber})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5 rounded border border-slate-100 bg-slate-50 p-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                disabled={!initiativeId}
                checked={pkgDeclaresOverride}
                onChange={(e) => setPkgDeclaresOverride(e.target.checked)}
                data-testid="pkg-override-checkbox"
              />
              Declare intentional override of product design system
            </label>
            {pkgDeclaresOverride && (
              <div className="space-y-1.5">
                <input
                  type="text"
                  required
                  value={pkgOverrideRationale}
                  onChange={(e) => setPkgOverrideRationale(e.target.value)}
                  placeholder="Override rationale..."
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  data-testid="pkg-override-rationale"
                />
                <input
                  type="text"
                  required
                  value={pkgOverrideRefs}
                  onChange={(e) => setPkgOverrideRefs(e.target.value)}
                  placeholder="Overridden rules/paths (comma-separated, e.g., DESIGN.md, tokens.css)"
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                  data-testid="pkg-override-refs"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              disabled={!initiativeId}
              value={pkgScreenId}
              onChange={(e) => setPkgScreenId(e.target.value)}
              placeholder="Screen ID (e.g., checkout-main)"
              className="rounded border border-slate-300 px-2 py-1 text-xs"
              data-testid="pkg-screen-id"
            />
            <input
              type="text"
              disabled={!initiativeId}
              value={pkgScreenLabel}
              onChange={(e) => setPkgScreenLabel(e.target.value)}
              placeholder="Screen Label (e.g., Checkout)"
              className="rounded border border-slate-300 px-2 py-1 text-xs"
              data-testid="pkg-screen-label"
            />
            <input
              type="text"
              disabled={!initiativeId}
              value={pkgScreenRoute}
              onChange={(e) => setPkgScreenRoute(e.target.value)}
              placeholder="Route (e.g., /checkout)"
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <div className="flex gap-1">
              <input
                type="text"
                disabled={!initiativeId}
                value={pkgScreenViewport}
                onChange={(e) => setPkgScreenViewport(e.target.value)}
                placeholder="Viewport"
                className="w-1/2 rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <input
                type="text"
                disabled={!initiativeId}
                value={pkgScreenState}
                onChange={(e) => setPkgScreenState(e.target.value)}
                placeholder="State"
                className="w-1/2 rounded border border-slate-300 px-2 py-1 text-xs"
              />
            </div>
          </div>
          <input
            type="text"
            disabled={!initiativeId}
            value={pkgInteractionNotes}
            onChange={(e) => setPkgInteractionNotes(e.target.value)}
            placeholder="Interaction notes (optional)"
            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
          />

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Select Package Files (Screenshots, HTML, CSS, JSON, MD)
            </label>
            <input
              type="file"
              multiple
              required
              disabled={!initiativeId}
              onChange={(e) => setPkgFiles(e.target.files)}
              className="mt-1 block w-full text-xs text-slate-600"
              data-testid="pkg-files-input"
            />
          </div>
          <button
            type="submit"
            disabled={!initiativeId || submittingPkg}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            data-testid="pkg-submit-btn"
          >
            {submittingPkg ? 'Importing...' : 'Import Initiative Design Package'}
          </button>
        </form>
      </div>

      {/* Alignment, Conflicts & No-Design Path */}
      <div
        className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
        data-testid="design-context-summary"
      >
        <h3 className="text-base font-semibold text-slate-900">
          Design Alignment, Conflicts & Context Readiness
        </h3>
        {loading ? (
          <p className="mt-2 text-sm text-slate-500">Loading design context...</p>
        ) : !contextBundle || !contextBundle.hasDesignArtifacts ? (
          <p className="mt-2 text-sm text-slate-600" data-testid="no-design-empty-state">
            No design systems or packages imported in this scope yet. Downstream planning can
            proceed without design artifacts (no-design path).
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
              <strong>Visual Inspection Disclosure:</strong>{' '}
              {contextBundle.visualInspectionDisclosure.notice}
            </div>
            {contextBundle.repositoryObservedDesignEvidence && (
              <div className="rounded border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-900">
                <strong>Repository Observed Design Evidence (#125):</strong> Status{' '}
                <code>{contextBundle.repositoryObservedDesignEvidence.designEvidenceStatus}</code> (
                {contextBundle.repositoryObservedDesignEvidence.itemCount} items) —{' '}
                {contextBundle.repositoryObservedDesignEvidence.nonOverrideNotice}
              </div>
            )}
            {contextBundle.conflicts.length > 0 && (
              <div className="space-y-1.5" data-testid="design-conflicts-list">
                {contextBundle.conflicts.map((c, idx) => (
                  <div
                    key={`${c.code}-${idx}`}
                    className={`rounded border p-2 text-xs ${
                      c.severity === 'conflict'
                        ? 'border-red-300 bg-red-50 text-red-900'
                        : c.severity === 'warning'
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <strong>[{c.code}]</strong> {c.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Artifact List & Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div
          className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          data-testid="design-artifacts-list"
        >
          <h3 className="text-sm font-semibold text-slate-900">Imported Design Artifacts</h3>
          {artifacts.length === 0 ? (
            <p className="text-xs text-slate-500">No design artifacts imported yet.</p>
          ) : (
            <ul className="space-y-2">
              {artifacts.map((art) => (
                <li key={art.id}>
                  <button
                    type="button"
                    onClick={() => void handleSelectArtifact(art.id)}
                    className={`w-full rounded border p-2.5 text-left text-xs transition ${
                      selectedArtifact?.id === art.id
                        ? 'border-indigo-500 bg-indigo-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                    data-testid={`design-artifact-item-${art.id}`}
                  >
                    <div className="flex items-center justify-between font-medium text-slate-900">
                      <span>{art.title}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                        r{art.latestRevisionNumber}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-slate-600">
                      <span>{art.artifactKind}</span>
                      <span>•</span>
                      <span>{art.approvedRevisionId ? 'Approved' : 'Proposed'}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Revision Inspector & Preview */}
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          {!selectedArtifact || !activeRevision ? (
            <p className="text-sm text-slate-500">
              Select a design artifact to inspect immutable revisions, previews, and approvals.
            </p>
          ) : (
            <div className="space-y-4" data-testid="design-artifact-detail">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {selectedArtifact.title}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Kind: <code>{selectedArtifact.artifactKind}</code> • Tool:{' '}
                    <code>{activeRevision.sourceAttribution.sourceTool}</code> • Status:{' '}
                    <strong data-testid="revision-visual-intent-status">
                      {activeRevision.visualIntentStatus}
                    </strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {revisions.map((rev) => (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => setSelectedRevisionId(rev.id)}
                      className={`rounded border px-2 py-1 text-xs ${
                        activeRevision.id === rev.id
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                      data-testid={`design-rev-tab-r${rev.revision}`}
                    >
                      r{rev.revision}
                      {selectedArtifact.activeRevisionId === rev.id ? ' (active)' : ''}
                      {selectedArtifact.approvedRevisionId === rev.id ? ' ✓' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-xs text-slate-600">
                <div>
                  <strong>Manifest Digest:</strong> <code>{activeRevision.manifestDigest}</code>
                </div>
                {activeRevision.approvalRecord && (
                  <div className="mt-1 text-emerald-700">
                    Approved by {activeRevision.approvalRecord.approvedByName} at{' '}
                    {activeRevision.approvalRecord.approvedAt} — &ldquo;
                    {activeRevision.approvalRecord.rationale}&rdquo;
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {selectedArtifact.activeRevisionId !== activeRevision.id && (
                  <button
                    type="button"
                    onClick={() => void handleSelectActiveRevision(activeRevision.id)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                    data-testid="select-active-revision-btn"
                  >
                    Set r{activeRevision.revision} as Active
                  </button>
                )}
              </div>

              {/* Assets Table */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Immutable Assets ({activeRevision.assets.length})
                </h4>
                <div className="mt-1.5 divide-y divide-slate-100 rounded border border-slate-200">
                  {activeRevision.assets.map((asset) => (
                    <div
                      key={asset.assetId}
                      className="flex flex-wrap items-center justify-between gap-2 p-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-medium">{asset.relativePath}</span>{' '}
                        <span className="text-slate-500">
                          ({asset.mimeType}, {asset.byteCount} B
                          {asset.imageDimensions
                            ? `, ${asset.imageDimensions.width}x${asset.imageDimensions.height}`
                            : ''}
                          )
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePreviewAsset(asset)}
                          className="rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
                          data-testid={`preview-asset-${asset.relativePath}`}
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadAsset(asset)}
                          className="rounded bg-slate-100 px-2 py-1 text-xs hover:bg-slate-200"
                        >
                          Download
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Safe Preview Area */}
              {previewAsset && (
                <div
                  className="rounded border border-slate-200 bg-slate-50 p-3"
                  data-testid="design-asset-preview"
                >
                  <div className="mb-2 text-xs font-semibold text-slate-700">
                    Preview: <code>{previewAsset.relativePath}</code> (
                    {IMAGE_MIMES.has(previewAsset.mimeType)
                      ? 'Authenticated Blob Image'
                      : 'Inert Reference Text'}
                    )
                  </div>
                  {previewLoading ? (
                    <p className="text-xs text-slate-500">Loading preview...</p>
                  ) : previewImageUrl ? (
                    <img
                      src={previewImageUrl}
                      alt={previewAsset.relativePath}
                      className="max-h-96 rounded border border-slate-200 bg-white object-contain"
                      data-testid="design-image-preview"
                    />
                  ) : previewText !== null ? (
                    <pre
                      className="max-h-72 overflow-auto rounded border border-slate-200 bg-white p-2 font-mono text-xs text-slate-800"
                      data-testid="design-text-preview"
                    >
                      <code>{previewText}</code>
                    </pre>
                  ) : null}
                </div>
              )}

              {/* Approve Visual Intent */}
              <form
                onSubmit={handleApproveVisualIntent}
                className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3"
              >
                <div className="flex-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Approve Visual Intent for r{activeRevision.revision}
                  </label>
                  <input
                    type="text"
                    required
                    value={approvalRationale}
                    onChange={(e) => setApprovalRationale(e.target.value)}
                    placeholder="Approval rationale (visual intent only)..."
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                    data-testid="approve-visual-intent-rationale"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                  data-testid="approve-visual-intent-btn"
                >
                  Approve Visual Intent
                </button>
              </form>

              {/* Append Successor Revision */}
              <form
                onSubmit={handleAppendRevision}
                className="space-y-2 border-t border-slate-200 pt-3"
                data-testid="append-design-revision-form"
              >
                <h4 className="text-xs font-semibold text-slate-800">Import Successor Revision</h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={revTool}
                    onChange={(e) => setRevTool(e.target.value as typeof revTool)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="claude-design">Claude Design</option>
                    <option value="google-stitch">Google Stitch</option>
                    <option value="figma-export">Figma Export</option>
                    <option value="manual">Manual</option>
                    <option value="other">Other</option>
                  </select>
                  <input
                    type="file"
                    multiple
                    onChange={(e) => setRevFiles(e.target.files)}
                    className="text-xs"
                    data-testid="rev-files-input"
                  />
                </div>
                <textarea
                  rows={2}
                  value={revDesignMd}
                  onChange={(e) => setRevDesignMd(e.target.value)}
                  placeholder="Updated DESIGN.md (optional)..."
                  className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs"
                  data-testid="rev-design-md-textarea"
                />
                <button
                  type="submit"
                  disabled={submittingRev}
                  className="rounded bg-slate-800 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
                  data-testid="rev-submit-btn"
                >
                  {submittingRev ? 'Uploading...' : 'Import Successor Revision'}
                </button>
              </form>

              {/* Archive Artifact */}
              {selectedArtifact.lifecycleState === 'ACTIVE' && (
                <form
                  onSubmit={handleArchiveArtifact}
                  className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3"
                >
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Archive Design Artifact
                    </label>
                    <input
                      type="text"
                      required
                      value={archiveRationale}
                      onChange={(e) => setArchiveRationale(e.target.value)}
                      placeholder="Archive rationale..."
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    Archive
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
