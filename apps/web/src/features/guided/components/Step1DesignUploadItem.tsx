'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { DesignArtifactSummaryDto } from '@solutions-studio/contracts';
import type { DesignSourceTool } from '@solutions-studio/domain';
import {
  fetchDesignAssetPreviewBlob,
  getDesignArtifact,
  importDesignArtifactMultipart
} from '../../knowledge/api/designArtifactsApi';
import type { Step1ChecklistItemBadge } from '../state/step1Setup';

export interface Step1DesignUploadItemProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly artifacts: readonly DesignArtifactSummaryDto[];
  readonly badge: Step1ChecklistItemBadge;
  readonly disabled?: boolean;
  readonly showTechnicalDetails?: boolean;
  readonly onDesignUploaded: () => Promise<void> | void;
}

interface ThumbnailItem {
  readonly key: string;
  readonly label: string;
  readonly url: string;
}

const TOOL_OPTIONS: readonly { readonly value: DesignSourceTool; readonly label: string }[] = [
  { value: 'google-stitch', label: 'Google Stitch' },
  { value: 'claude-design', label: 'Claude Design' },
  { value: 'figma-export', label: 'Figma Export' },
  { value: 'other', label: 'Screenshots / Other' }
];

export function Step1DesignUploadItem({
  productId,
  initiativeId,
  artifacts,
  badge,
  disabled = false,
  showTechnicalDetails = false,
  onDesignUploaded
}: Step1DesignUploadItemProps) {
  const [sourceTool, setSourceTool] = useState<DesignSourceTool>('google-stitch');
  const [title, setTitle] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [successMessage, setSuccessMessage] = useState<string | undefined>(undefined);
  const [thumbnails, setThumbnails] = useState<readonly ThumbnailItem[]>([]);

  const isFormDisabled = disabled || !productId || uploading;
  const artifactsRef = useRef(artifacts);
  artifactsRef.current = artifacts;
  const artifactKey = artifacts
    .map((a) => `${a.id}:${a.activeRevisionId ?? a.latestRevisionNumber}`)
    .join('|');

  useEffect(() => {
    const currentArtifacts = artifactsRef.current;
    if (!productId || currentArtifacts.length === 0) {
      setThumbnails([]);
      return;
    }

    let cancelled = false;
    const allocatedUrls: string[] = [];

    async function loadThumbnails() {
      const nextItems: ThumbnailItem[] = [];
      for (const artifact of currentArtifacts.slice(0, 4)) {
        try {
          const detail = await getDesignArtifact(productId!, artifact.id, initiativeId);
          if (cancelled) return;
          const activeRev =
            detail.revisions.find((r) => r.id === artifact.activeRevisionId) ??
            detail.revisions[detail.revisions.length - 1];
          if (!activeRev) continue;
          const imageAssets = activeRev.assets
            .filter((a) => a.mimeType.startsWith('image/'))
            .slice(0, 3);
          for (const asset of imageAssets) {
            const blob = await fetchDesignAssetPreviewBlob(
              productId!,
              artifact.id,
              activeRev.id,
              asset.assetId,
              'inline',
              initiativeId
            );
            const url = URL.createObjectURL(blob);
            if (cancelled) {
              URL.revokeObjectURL(url);
              return;
            }
            allocatedUrls.push(url);
            nextItems.push({
              key: `${artifact.id}-${asset.assetId}`,
              label: asset.relativePath,
              url
            });
          }
        } catch {
          // Thumbnail preview failure is non-blocking
        }
      }
      if (!cancelled) {
        setThumbnails(nextItems);
      }
    }

    void loadThumbnails();

    return () => {
      cancelled = true;
      for (const url of allocatedUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [productId, initiativeId, artifactKey]);

  async function uploadFiles(files: readonly File[]) {
    if (!productId) {
      setError('Create or select a project above before uploading designs.');
      return;
    }
    if (files.length === 0) return;

    setUploading(true);
    setError(undefined);
    setSuccessMessage(undefined);
    try {
      const artifactKind = initiativeId ? 'initiative-design-package' : 'product-design-system';
      const resolvedTitle =
        title.trim() ||
        (files.length === 1
          ? files[0].name.replace(/\.[^.]+$/, '')
          : `UI Design Package (${files.length} files)`);

      const formData = new FormData();
      formData.set(
        'metadata',
        JSON.stringify({
          artifactKind,
          ...(initiativeId ? { initiativeId } : {}),
          title: resolvedTitle,
          sourceTool
        })
      );
      for (const file of files) {
        formData.append('files', file);
      }

      const res = await importDesignArtifactMultipart(productId, formData, initiativeId);
      setTitle('');
      setSuccessMessage(
        `Uploaded "${res.artifact.title}" (${res.revision.assets.length} file(s)).`
      );
      await onDesignUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload design files.');
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    if (isFormDisabled) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      void uploadFiles(files);
    }
  }

  const badgeStyle =
    badge.badge === 'done'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <section
      data-testid="step1-item-designs"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">2. UI Designs / Mockups</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Drop screenshots or exports from Google Stitch, Claude Design, or Figma to guide UI
            stories.
          </p>
        </div>
        <span
          data-testid="step1-badge-designs"
          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeStyle}`}
        >
          {badge.label}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">Design Source</span>
          <select
            aria-label="Design Source"
            data-testid="step1-design-tool"
            value={sourceTool}
            onChange={(e) => setSourceTool(e.target.value as DesignSourceTool)}
            disabled={isFormDisabled}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            {TOOL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">
            Design Set Name <span className="text-slate-400">(optional)</span>
          </span>
          <input
            type="text"
            data-testid="step1-design-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Onboarding Screens"
            disabled={isFormDisabled}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>

      <div
        data-testid="step1-design-dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          if (!isFormDisabled) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-lg border-2 border-dashed p-4 text-center transition ${
          dragActive ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-300 bg-slate-50/70'
        }`}
      >
        <p className="text-xs text-slate-700 font-medium">
          Drag &amp; drop screenshots or design package files here
        </p>
        <label className="mt-2 inline-block cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50">
          {uploading ? 'Uploading…' : 'Choose Design Files'}
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,.md,.json,.html,.css"
            data-testid="step1-design-file-input"
            disabled={isFormDisabled}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) void uploadFiles(files);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="step1-design-error"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {successMessage && (
        <div
          data-testid="step1-design-success"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          {successMessage}
        </div>
      )}

      {artifacts.length > 0 && (
        <div data-testid="step1-design-summary" className="space-y-2.5">
          <p className="text-xs font-medium text-slate-700">
            Uploaded design sets: {artifacts.length}
          </p>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {artifacts.map((art) => (
              <li key={art.id} className="px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900">
                  {art.title}
                  {showTechnicalDetails && (
                    <span className="ml-2 font-mono text-[10px] text-slate-400">({art.id})</span>
                  )}
                </span>
                <span className="text-[11px] text-slate-500">v{art.latestRevisionNumber}</span>
              </li>
            ))}
          </ul>
          {thumbnails.length > 0 && (
            <div data-testid="step1-design-thumbnails" className="flex flex-wrap gap-2">
              {thumbnails.map((thumb) => (
                <div
                  key={thumb.key}
                  className="w-20 rounded-md border border-slate-200 bg-slate-50 p-1 text-center"
                >
                  <img
                    src={thumb.url}
                    alt={thumb.label}
                    className="h-14 w-full object-cover rounded"
                  />
                  <p className="mt-1 truncate text-[10px] text-slate-600">{thumb.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
