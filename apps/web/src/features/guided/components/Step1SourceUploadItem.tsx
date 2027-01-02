'use client';

import React, { useState } from 'react';
import type { SourceSummaryDto } from '@solutions-studio/contracts';
import { createSource } from '../../knowledge/api/sourcesApi';
import {
  getPlainEnglishSourceCategoryLabel,
  PLAIN_ENGLISH_SOURCE_TYPES,
  validateGuidedSourceFile,
  type PlainEnglishSourceTypeId,
  type Step1ChecklistItemBadge
} from '../state/step1Setup';

export interface Step1SourceUploadItemProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sources: readonly SourceSummaryDto[];
  readonly badge: Step1ChecklistItemBadge;
  readonly disabled?: boolean;
  readonly showTechnicalDetails?: boolean;
  readonly onSourceCreated: () => Promise<void> | void;
}

export function Step1SourceUploadItem({
  productId,
  initiativeId,
  sources,
  badge,
  disabled = false,
  showTechnicalDetails = false,
  onSourceCreated
}: Step1SourceUploadItemProps) {
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [sourceTypeId, setSourceTypeId] = useState<PlainEnglishSourceTypeId>('product-brief');
  const [title, setTitle] = useState('');
  const [pastedContent, setPastedContent] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [successMessage, setSuccessMessage] = useState<string | undefined>(undefined);

  const selectedType =
    PLAIN_ENGLISH_SOURCE_TYPES.find((t) => t.id === sourceTypeId) ?? PLAIN_ENGLISH_SOURCE_TYPES[0];
  const isFormDisabled = disabled || !productId || submitting;

  async function submitFile(file: File) {
    if (!productId) {
      setError('Create or select a project above before uploading documents.');
      return;
    }

    const validation = validateGuidedSourceFile(file);
    if (!validation.valid) {
      setError(validation.message);
      if (validation.reason === 'pdf-unsupported') {
        setInputMode('paste');
      }
      return;
    }

    setSubmitting(true);
    setError(undefined);
    setSuccessMessage(undefined);
    try {
      const content = await file.text();
      const resolvedTitle =
        title.trim() || file.name.replace(/\.(md|txt)$/i, '').trim() || selectedType.label;
      await createSource(productId, {
        title: resolvedTitle,
        category: selectedType.category,
        ...(initiativeId ? { initiativeId } : {}),
        intakeMethod: 'upload',
        originalFilename: file.name,
        mimeType: validation.mimeType,
        content
      });
      setTitle('');
      setSuccessMessage(`Added "${resolvedTitle}" (${selectedType.label}).`);
      await onSourceCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload source document.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) {
      setError('Create or select a project above before saving notes.');
      return;
    }
    const trimmedContent = pastedContent.trim();
    if (!trimmedContent) {
      setError('Please paste your product idea or notes before saving.');
      return;
    }

    setSubmitting(true);
    setError(undefined);
    setSuccessMessage(undefined);
    try {
      const resolvedTitle = title.trim() || `${selectedType.label} Notes`;
      await createSource(productId, {
        title: resolvedTitle,
        category: selectedType.category,
        ...(initiativeId ? { initiativeId } : {}),
        intakeMethod: 'paste',
        content: trimmedContent
      });
      setTitle('');
      setPastedContent('');
      setSuccessMessage(`Saved "${resolvedTitle}" (${selectedType.label}).`);
      await onSourceCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save notes.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    if (isFormDisabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void submitFile(file);
    }
  }

  const badgeStyle =
    badge.badge === 'done'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <section
      data-testid="step1-item-sources"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">1. Product Idea / Notes</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Upload a brief, requirements doc, or paste rough notes so we know what you are building.
          </p>
        </div>
        <span
          data-testid="step1-badge-sources"
          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeStyle}`}
        >
          {badge.label}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">Document Type</span>
          <select
            aria-label="Document Type"
            data-testid="step1-source-type"
            value={sourceTypeId}
            onChange={(e) => setSourceTypeId(e.target.value as PlainEnglishSourceTypeId)}
            disabled={isFormDisabled}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          >
            {PLAIN_ENGLISH_SOURCE_TYPES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">
            Title <span className="text-slate-400">(optional)</span>
          </span>
          <input
            type="text"
            data-testid="step1-source-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`e.g. ${selectedType.label}`}
            disabled={isFormDisabled}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
          />
        </label>
      </div>

      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
        <button
          type="button"
          data-testid="step1-source-mode-upload"
          onClick={() => setInputMode('upload')}
          className={`px-3 py-1 rounded-md text-xs font-medium transition ${
            inputMode === 'upload'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Upload File (.md, .txt)
        </button>
        <button
          type="button"
          data-testid="step1-source-mode-paste"
          onClick={() => setInputMode('paste')}
          className={`px-3 py-1 rounded-md text-xs font-medium transition ${
            inputMode === 'paste'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Paste Notes
        </button>
      </div>

      {inputMode === 'upload' ? (
        <div
          data-testid="step1-source-dropzone"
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
            Drag &amp; drop a <code className="font-mono">.md</code> or{' '}
            <code className="font-mono">.txt</code> file here
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Have a PDF? Switch to Paste Notes to paste the text directly.
          </p>
          <label className="mt-2.5 inline-block cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50">
            {submitting ? 'Uploading…' : 'Choose File'}
            <input
              type="file"
              data-testid="step1-source-file-input"
              accept=".md,.txt,.pdf,text/markdown,text/plain,application/pdf"
              disabled={isFormDisabled}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void submitFile(file);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>
      ) : (
        <form onSubmit={handlePasteSubmit} className="space-y-2.5">
          <textarea
            data-testid="step1-source-paste-textarea"
            rows={4}
            value={pastedContent}
            onChange={(e) => setPastedContent(e.target.value)}
            placeholder="Paste your product idea, customer problem, key features, or PRD notes…"
            disabled={isFormDisabled}
            className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            data-testid="step1-source-paste-submit"
            disabled={isFormDisabled || !pastedContent.trim()}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? 'Saving…' : 'Save Notes'}
          </button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          data-testid="step1-source-error"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {successMessage && (
        <div
          data-testid="step1-source-success"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          {successMessage}
        </div>
      )}

      {sources.length > 0 && (
        <ul
          data-testid="step1-source-list"
          className="divide-y divide-slate-100 rounded-lg border border-slate-200"
        >
          {sources.map((source) => (
            <li
              key={source.id}
              className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-medium text-slate-900">{source.title}</span>
                <span className="ml-2 text-slate-500">
                  {getPlainEnglishSourceCategoryLabel(source.category)}
                </span>
                {showTechnicalDetails && (
                  <span className="ml-2 font-mono text-[10px] text-slate-400">({source.id})</span>
                )}
              </div>
              <span className="text-[11px] text-slate-500 shrink-0">
                {source.revisionCount} {source.revisionCount === 1 ? 'version' : 'versions'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
