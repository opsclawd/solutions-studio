'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type {
  InitiativeDto,
  ProductDto,
  SourceCategoryDto,
  SourceDetailResponseDto,
  SourceIntakeLimitsDto,
  SourceIntakeMethodDto,
  SourceSummaryDto
} from '@solutions-studio/contracts';
import { getProductDetail } from '../../products/api/productsApi';
import { ScopeHeaderBar } from '../../products/components/ScopeHeaderBar';
import { ApiError } from '../../review/api/client';
import {
  appendSourceRevision,
  createSource,
  getSource,
  listSources,
  updateSourceMetadata
} from '../api/sourcesApi';

export interface KnowledgeWorkspaceProps {
  readonly productId?: string;
  readonly initiativeId?: string;
}

const CATEGORY_OPTIONS: readonly { readonly value: SourceCategoryDto; readonly label: string }[] = [
  { value: 'business-strategy', label: 'Business Strategy' },
  { value: 'feature-intent', label: 'Feature Intent' },
  { value: 'customer-feedback', label: 'Customer Feedback' },
  { value: 'policy', label: 'Policy' },
  { value: 'architecture', label: 'Architecture' },
  { value: 'design', label: 'Design (DESIGN.md / notes)' },
  { value: 'other', label: 'Other' }
];

function formatCategoryLabel(category: SourceCategoryDto): string {
  return CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? category;
}

function formatError(err: unknown): string {
  if (err instanceof ApiError) {
    return `${err.code}: ${err.message}`;
  }
  return err instanceof Error ? err.message : 'Unexpected error';
}

function validateClientFile(
  file: File,
  maxBytes: number
): { ok: true; mimeType: 'text/markdown' | 'text/plain' } | { ok: false; error: string } {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.md') && !lower.endsWith('.txt')) {
    return {
      ok: false,
      error: `Unsupported file format '${file.name}'. Only .md and .txt files are allowed.`
    };
  }
  if (file.size === 0) {
    return {
      ok: false,
      error: `File '${file.name}' is empty.`
    };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File '${file.name}' (${file.size} bytes) exceeds maximum limit of ${maxBytes} bytes.`
    };
  }
  return {
    ok: true,
    mimeType: lower.endsWith('.txt') ? 'text/plain' : 'text/markdown'
  };
}

export function KnowledgeWorkspace({ productId, initiativeId }: KnowledgeWorkspaceProps) {
  const [product, setProduct] = useState<ProductDto | undefined>(undefined);
  const [initiatives, setInitiatives] = useState<readonly InitiativeDto[]>([]);
  const [sources, setSources] = useState<readonly SourceSummaryDto[]>([]);
  const [limits, setLimits] = useState<SourceIntakeLimitsDto>({
    maxSourceBytes: 262_144,
    maxSourcesPerProduct: 200,
    maxRevisionsPerSource: 100
  });
  const [selectedSourceId, setSelectedSourceId] = useState<string | undefined>(undefined);
  const [sourceDetail, setSourceDetail] = useState<SourceDetailResponseDto | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<SourceCategoryDto | ''>('');
  const [scopeFilter, setScopeFilter] = useState<string>(initiativeId ?? 'all');

  // Create form state
  const [intakeMethod, setIntakeMethod] = useState<SourceIntakeMethodDto>('paste');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SourceCategoryDto>('business-strategy');
  const [description, setDescription] = useState('');
  const [targetInitiativeId, setTargetInitiativeId] = useState<string>(initiativeId ?? '');
  const [content, setContent] = useState('');
  const [originalFilename, setOriginalFilename] = useState<string | undefined>(undefined);
  const [mimeType, setMimeType] = useState<'text/markdown' | 'text/plain' | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  // Edit metadata form state
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<SourceCategoryDto>('other');
  const [editDescription, setEditDescription] = useState('');

  // Append revision form state
  const [appendMethod, setAppendMethod] = useState<SourceIntakeMethodDto>('paste');
  const [appendContent, setAppendContent] = useState('');
  const [appendFilename, setAppendFilename] = useState<string | undefined>(undefined);
  const [appendMimeType, setAppendMimeType] = useState<'text/markdown' | 'text/plain' | undefined>(
    undefined
  );

  const isReadOnly = useMemo(() => {
    if (!product) return true;
    return product.lifecycleState === 'ARCHIVED' || product.isLegacy === true;
  }, [product]);

  const activeInitiatives = useMemo(
    () => initiatives.filter((i) => i.lifecycleState !== 'ARCHIVED' && !i.isLegacy),
    [initiatives]
  );

  const refreshSources = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const [detailRes, listRes] = await Promise.all([
        getProductDetail(productId),
        listSources(productId, {
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(scopeFilter === 'product'
            ? { scopeKind: 'product' }
            : scopeFilter !== 'all'
              ? { scopeKind: 'initiative', initiativeId: scopeFilter }
              : {})
        })
      ]);
      setProduct(detailRes.product);
      setInitiatives(detailRes.initiatives);
      setSources(listRes.sources);
      setLimits(listRes.limits);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [productId, categoryFilter, scopeFilter]);

  const loadSourceDetail = useCallback(
    async (sourceId: string, revisionId?: string) => {
      if (!productId) return;
      setError(null);
      try {
        const detail = await getSource(productId, sourceId, revisionId);
        setSourceDetail(detail);
        setEditTitle(detail.source.title);
        setEditCategory(detail.source.category);
        setEditDescription(detail.source.description ?? '');
      } catch (err) {
        setError(formatError(err));
      }
    },
    [productId]
  );

  useEffect(() => {
    setSelectedSourceId(undefined);
    setSourceDetail(undefined);
    setScopeFilter(initiativeId ?? 'all');
    setTargetInitiativeId(initiativeId ?? '');
    setError(null);
    setNotice(null);
  }, [productId, initiativeId]);

  useEffect(() => {
    void refreshSources();
  }, [refreshSources]);

  useEffect(() => {
    if (selectedSourceId) {
      void loadSourceDetail(selectedSourceId);
    } else {
      setSourceDetail(undefined);
    }
  }, [selectedSourceId, loadSourceDetail]);

  async function handleFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'create' | 'append'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const check = validateClientFile(file, limits.maxSourceBytes);
    if (!check.ok) {
      setError(check.error);
      e.target.value = '';
      return;
    }
    const text = await file.text();
    if (target === 'create') {
      setOriginalFilename(file.name);
      setMimeType(check.mimeType);
      setContent(text);
      if (!title.trim()) {
        setTitle(file.name);
      }
    } else {
      setAppendFilename(file.name);
      setAppendMimeType(check.mimeType);
      setAppendContent(text);
    }
  }

  async function handleCreateSource(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createSource(productId, {
        title: title.trim() || originalFilename || 'Untitled Source',
        category,
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(targetInitiativeId ? { initiativeId: targetInitiativeId } : {}),
        intakeMethod,
        ...(intakeMethod === 'upload' && originalFilename ? { originalFilename } : {}),
        ...(mimeType ? { mimeType } : {}),
        content
      });
      setTitle('');
      setDescription('');
      setContent('');
      setOriginalFilename(undefined);
      setMimeType(undefined);
      setNotice(`Added source "${created.source.title}" (R1).`);
      await refreshSources();
      setSelectedSourceId(created.source.id);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateMetadata(e: React.FormEvent) {
    e.preventDefault();
    if (!productId || !sourceDetail) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await updateSourceMetadata(productId, sourceDetail.source.id, {
        title: editTitle.trim(),
        category: editCategory,
        description: editDescription
      });
      setNotice('Updated source metadata without altering historical revisions.');
      await refreshSources();
      await loadSourceDetail(sourceDetail.source.id, sourceDetail.activeRevision.id);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAppendRevision(e: React.FormEvent) {
    e.preventDefault();
    if (!productId || !sourceDetail) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await appendSourceRevision(productId, sourceDetail.source.id, {
        intakeMethod: appendMethod,
        ...(appendMethod === 'upload' && appendFilename
          ? { originalFilename: appendFilename }
          : {}),
        ...(appendMimeType ? { mimeType: appendMimeType } : {}),
        content: appendContent
      });
      setAppendContent('');
      setAppendFilename(undefined);
      setAppendMimeType(undefined);
      setNotice(
        res.deduplicated
          ? `Content matched existing revision R${res.revision.revision} (deduplicated).`
          : `Appended revision R${res.revision.revision} (${res.revision.contentHash.slice(0, 12)}...).`
      );
      await refreshSources();
      await loadSourceDetail(sourceDetail.source.id, res.revision.id);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (!productId) {
    return (
      <div className="min-h-screen bg-slate-50">
        <ScopeHeaderBar currentView="knowledge" />
        <main className="max-w-3xl mx-auto p-6">
          <div className="bg-white border border-gray-200 rounded-xl p-6 text-center space-y-3">
            <h1 className="text-lg font-bold text-gray-900">Select a Product Workspace</h1>
            <p className="text-sm text-gray-600">
              Product knowledge sources are strictly scoped to a Product. Choose or create a product
              first.
            </p>
            <Link
              href="/"
              className="inline-block px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
            >
              Go to Products
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-gray-900">
      <ScopeHeaderBar productId={productId} initiativeId={initiativeId} currentView="knowledge" />

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900" data-testid="knowledge-page-title">
              Product Knowledge Intake
            </h1>
            <p className="text-sm text-gray-600">
              Capture Markdown and plain-text evidence (vision, strategy, feature intent, DESIGN.md)
              with immutable revision provenance.
            </p>
          </div>
          <div className="text-xs text-gray-500">
            Limits: {(limits.maxSourceBytes / 1024).toFixed(0)} KiB/revision · {sources.length}/
            {limits.maxSourcesPerProduct} sources
          </div>
        </div>

        {error && (
          <div
            role="alert"
            data-testid="knowledge-error"
            className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            data-testid="knowledge-notice"
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm"
          >
            {notice}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left column: Intake + Source list */}
          <div className="lg:col-span-5 space-y-6">
            {!isReadOnly && (
              <section className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
                    Add Knowledge Source
                  </h2>
                  <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
                    <button
                      type="button"
                      data-testid="intake-mode-paste"
                      onClick={() => {
                        setIntakeMethod('paste');
                        setOriginalFilename(undefined);
                        setMimeType(undefined);
                      }}
                      className={`px-3 py-1 font-medium ${
                        intakeMethod === 'paste'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      Paste Text
                    </button>
                    <button
                      type="button"
                      data-testid="intake-mode-upload"
                      onClick={() => setIntakeMethod('upload')}
                      className={`px-3 py-1 font-medium ${
                        intakeMethod === 'upload'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      Upload .md / .txt
                    </button>
                  </div>
                </div>

                <form onSubmit={handleCreateSource} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                    <input
                      type="text"
                      required
                      data-testid="source-title-input"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Founder Vision or DESIGN.md"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Category
                      </label>
                      <select
                        data-testid="source-category-select"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as SourceCategoryDto)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        {CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Scope</label>
                      <select
                        data-testid="source-scope-select"
                        value={targetInitiativeId}
                        onChange={(e) => setTargetInitiativeId(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        <option value="">Product-wide</option>
                        {activeInitiatives.map((init) => (
                          <option key={init.id} value={init.id}>
                            Initiative: {init.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Description (optional)
                    </label>
                    <input
                      type="text"
                      data-testid="source-description-input"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Context or provenance note"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>

                  {intakeMethod === 'upload' ? (
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-gray-700">
                        Select .md or .txt file
                      </label>
                      <input
                        type="file"
                        accept=".md,.txt,text/markdown,text/plain"
                        data-testid="source-file-input"
                        onChange={(e) => void handleFileSelect(e, 'create')}
                        className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-semibold hover:file:bg-indigo-100"
                      />
                      {originalFilename && (
                        <p className="text-xs text-emerald-700">
                          Loaded file: <strong>{originalFilename}</strong> ({content.length} chars)
                        </p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Markdown / Plain Text Content
                      </label>
                      <textarea
                        rows={5}
                        data-testid="source-content-input"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="# Heading&#10;Paste Markdown or plain text..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    data-testid="create-source-submit"
                    className="w-full py-2 px-4 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {submitting ? 'Saving...' : 'Save Source'}
                  </button>
                </form>
              </section>
            )}

            {/* Source list + filters */}
            <section className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wide">
                  Sources ({sources.length})
                </h2>
                {loading && <span className="text-xs text-gray-400">Loading...</span>}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  data-testid="filter-category-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as SourceCategoryDto | '')}
                  className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                >
                  <option value="">All Categories</option>
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  data-testid="filter-scope-select"
                  value={scopeFilter}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                >
                  <option value="all">All Scopes</option>
                  <option value="product">Product-wide only</option>
                  {initiatives.map((init) => (
                    <option key={init.id} value={init.id}>
                      Initiative: {init.name}
                    </option>
                  ))}
                </select>
              </div>

              {sources.length === 0 ? (
                <p
                  data-testid="sources-empty-state"
                  className="text-sm text-gray-500 py-4 text-center"
                >
                  No knowledge sources in this product yet. Paste text or upload a .md/.txt file to
                  get started.
                </p>
              ) : (
                <ul className="divide-y divide-gray-100" data-testid="sources-list">
                  {sources.map((src) => {
                    const isSelected = src.id === selectedSourceId;
                    return (
                      <li key={src.id}>
                        <button
                          type="button"
                          data-testid={`source-item-${src.id}`}
                          onClick={() => setSelectedSourceId(src.id)}
                          className={`w-full text-left py-3 px-3 rounded-lg transition ${
                            isSelected
                              ? 'bg-indigo-50 border border-indigo-200'
                              : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-gray-900 truncate">
                              {src.title}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                              R{src.latestRevision?.revision ?? src.revisionCount}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-gray-500">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                              {formatCategoryLabel(src.category)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                              {src.scope.kind === 'product' ? 'Product-wide' : 'Initiative'}
                            </span>
                            {src.latestRevision?.originalFilename && (
                              <span className="font-mono">
                                {src.latestRevision.originalFilename}
                              </span>
                            )}
                            {src.latestRevision && (
                              <span className="font-mono text-gray-400">
                                {src.latestRevision.contentHash.slice(0, 8)}
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Right column: Source detail, inert viewer, metadata edit, append revision */}
          <div className="lg:col-span-7">
            {!sourceDetail ? (
              <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
                Select a source from the list to inspect its immutable revisions and inert text
                content.
              </div>
            ) : (
              <div
                className="bg-white border border-gray-200 rounded-xl p-6 shadow-xs space-y-6"
                data-testid="source-detail-panel"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                  <div>
                    <h2
                      className="text-xl font-bold text-gray-900"
                      data-testid="detail-source-title"
                    >
                      {sourceDetail.source.title}
                    </h2>
                    <div className="text-xs text-gray-500 mt-1 space-x-2">
                      <span>ID: {sourceDetail.source.id}</span>
                      <span>·</span>
                      <span>Category: {formatCategoryLabel(sourceDetail.source.category)}</span>
                      <span>·</span>
                      <span>Type: {sourceDetail.source.sourceType}</span>
                    </div>
                    {sourceDetail.source.description && (
                      <p className="text-sm text-gray-700 mt-2">
                        {sourceDetail.source.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Revision switcher + provenance */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-700 uppercase">
                      Revisions:
                    </span>
                    {sourceDetail.revisions.map((rev) => {
                      const active = rev.id === sourceDetail.activeRevision.id;
                      return (
                        <button
                          key={rev.id}
                          type="button"
                          data-testid={`revision-tab-R${rev.revision}`}
                          onClick={() => void loadSourceDetail(sourceDetail.source.id, rev.id)}
                          className={`px-2.5 py-1 rounded text-xs font-semibold ${
                            active
                              ? 'bg-indigo-600 text-white'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                        >
                          R{rev.revision}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2"
                    data-testid="active-revision-provenance"
                  >
                    <div>
                      <span className="text-slate-500">Revision:</span>{' '}
                      <strong>R{sourceDetail.activeRevision.revision}</strong> (
                      {sourceDetail.activeRevision.id})
                    </div>
                    <div>
                      <span className="text-slate-500">SHA-256:</span>{' '}
                      <code className="font-mono" data-testid="active-revision-hash">
                        {sourceDetail.activeRevision.contentHash}
                      </code>
                    </div>
                    {sourceDetail.activeRevision.originalFilename && (
                      <div>
                        <span className="text-slate-500">Filename:</span>{' '}
                        <span className="font-mono">
                          {sourceDetail.activeRevision.originalFilename}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500">Method / MIME:</span>{' '}
                      {sourceDetail.activeRevision.intakeMethod ?? 'n/a'} ·{' '}
                      {sourceDetail.activeRevision.mimeType ?? 'text/markdown'}
                    </div>
                    <div>
                      <span className="text-slate-500">Captured At:</span>{' '}
                      {sourceDetail.activeRevision.capturedAt}
                    </div>
                    {sourceDetail.activeRevision.capturedBy && (
                      <div>
                        <span className="text-slate-500">Captured By:</span>{' '}
                        {sourceDetail.activeRevision.capturedBy}
                      </div>
                    )}
                  </div>
                </div>

                {/* Inert text display */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-700 uppercase">
                      Immutable Revision Content
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                      Untrusted evidence — displayed as inert text
                    </span>
                  </div>
                  <pre
                    data-testid="source-inert-content"
                    className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs font-mono whitespace-pre-wrap break-words max-h-96 overflow-y-auto"
                  >
                    {sourceDetail.activeRevision.rawText}
                  </pre>
                </div>

                {/* Metadata Edit & Append Revision */}
                {!isReadOnly && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
                    <form onSubmit={handleUpdateMetadata} className="space-y-3">
                      <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                        Edit Metadata (Preserves Revisions)
                      </h3>
                      <input
                        type="text"
                        required
                        data-testid="edit-metadata-title"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                      />
                      <select
                        data-testid="edit-metadata-category"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as SourceCategoryDto)}
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        {CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        data-testid="edit-metadata-description"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description"
                        className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        data-testid="edit-metadata-submit"
                        className="px-4 py-1.5 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-900 disabled:opacity-50"
                      >
                        Save Metadata
                      </button>
                    </form>

                    <form onSubmit={handleAppendRevision} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                          Append New Revision
                        </h3>
                        <div className="flex rounded border border-gray-200 overflow-hidden text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setAppendMethod('paste');
                              setAppendFilename(undefined);
                              setAppendMimeType(undefined);
                            }}
                            className={`px-2 py-0.5 ${
                              appendMethod === 'paste' ? 'bg-indigo-600 text-white' : 'bg-white'
                            }`}
                          >
                            Paste
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppendMethod('upload')}
                            className={`px-2 py-0.5 ${
                              appendMethod === 'upload' ? 'bg-indigo-600 text-white' : 'bg-white'
                            }`}
                          >
                            Upload
                          </button>
                        </div>
                      </div>

                      {appendMethod === 'upload' ? (
                        <input
                          type="file"
                          accept=".md,.txt,text/markdown,text/plain"
                          data-testid="append-revision-file-input"
                          onChange={(e) => void handleFileSelect(e, 'append')}
                          className="block w-full text-xs text-gray-600"
                        />
                      ) : (
                        <textarea
                          rows={4}
                          data-testid="append-revision-content-input"
                          value={appendContent}
                          onChange={(e) => setAppendContent(e.target.value)}
                          placeholder="Updated Markdown or text..."
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-mono"
                        />
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        data-testid="append-revision-submit"
                        className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Append Revision
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
