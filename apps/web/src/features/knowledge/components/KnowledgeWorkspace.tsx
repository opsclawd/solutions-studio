'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  InitiativeDto,
  ProductDto,
  RegisteredRepositoryDto,
  SourceCategoryDto,
  SourceDetailResponseDto,
  SourceImpactResponseDto,
  SourceIntakeLimitsDto,
  SourceIntakeMethodDto,
  SourceRevisionDiffResponseDto,
  SourceSummaryDto
} from '@solutions-studio/contracts';
import { getProductDetail } from '../../products/api/productsApi';
import { listRepositories } from '../../products/api/repositoriesApi';
import { refreshRepositorySnapshot } from '../../products/api/repositorySnapshotsApi';
import { RepositorySnapshotPanel } from '../../products/components/RepositorySnapshotPanel';
import { FounderWorkflowShell } from '../../workflow/components/FounderWorkflowShell';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import { ApiError } from '../../review/api/client';
import {
  appendSourceRevision,
  archiveSource,
  createSource,
  diffSourceRevisions,
  getSource,
  getSourceImpact,
  listSources,
  setActiveSourceRevision,
  updateSourceMetadata
} from '../api/sourcesApi';
import { ContextAssemblyPanel } from './ContextAssemblyPanel';
import { DesignPackagesPanel } from './DesignPackagesPanel';

export interface KnowledgeWorkspaceProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly candidateId?: string;
  readonly initialSection?: string;
}

type KnowledgeSection = 'sources' | 'design' | 'repositories' | 'context';

function parseKnowledgeSection(raw?: string): KnowledgeSection {
  if (raw === 'design' || raw === 'repositories' || raw === 'context') {
    return raw;
  }
  return 'sources';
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

export function KnowledgeWorkspace({
  productId,
  initiativeId,
  candidateId,
  initialSection
}: KnowledgeWorkspaceProps) {
  const router = useRouter();
  const [workspaceSection, setWorkspaceSection] = useState<KnowledgeSection>(
    parseKnowledgeSection(initialSection)
  );

  const selectSection = useCallback(
    (next: KnowledgeSection) => {
      setWorkspaceSection(next);
      if (productId) {
        router.replace(
          buildScopedWorkflowUrl('/knowledge', {
            productId,
            initiativeId,
            candidateId,
            section: next
          })
        );
      }
    },
    [candidateId, initiativeId, productId, router]
  );
  const [product, setProduct] = useState<ProductDto | undefined>(undefined);
  const [initiatives, setInitiatives] = useState<readonly InitiativeDto[]>([]);
  const [repositories, setRepositories] = useState<readonly RegisteredRepositoryDto[]>([]);
  const [refreshingRepo, setRefreshingRepo] = useState(false);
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

  // Lineage, diff, locators, impact, and archival state
  const [detailTab, setDetailTab] = useState<'content' | 'diff' | 'locators' | 'impact'>('content');
  const [diffFromRevisionId, setDiffFromRevisionId] = useState<string>('');
  const [diffToRevisionId, setDiffToRevisionId] = useState<string>('');
  const [diffResult, setDiffResult] = useState<SourceRevisionDiffResponseDto | undefined>(
    undefined
  );
  const [diffLoading, setDiffLoading] = useState(false);
  const [impactResult, setImpactResult] = useState<SourceImpactResponseDto | undefined>(undefined);
  const [impactLoading, setImpactLoading] = useState(false);
  const [showArchiveForm, setShowArchiveForm] = useState(false);
  const [archiveRationale, setArchiveRationale] = useState('');

  const isReadOnly = useMemo(() => {
    if (!product) return true;
    return product.lifecycleState === 'ARCHIVED' || product.isLegacy === true;
  }, [product]);

  const isSourceArchived = sourceDetail?.source.lifecycleState === 'ARCHIVED';

  const activeInitiatives = useMemo(
    () => initiatives.filter((i) => i.lifecycleState !== 'ARCHIVED' && !i.isLegacy),
    [initiatives]
  );

  const refreshSources = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const [detailRes, listRes, reposRes] = await Promise.all([
        getProductDetail(productId),
        listSources(productId, {
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(scopeFilter === 'product'
            ? { scopeKind: 'product' }
            : scopeFilter !== 'all'
              ? { scopeKind: 'initiative', initiativeId: scopeFilter }
              : {})
        }),
        listRepositories(productId)
      ]);
      setProduct(detailRes.product);
      setInitiatives(detailRes.initiatives);
      setSources(listRes.sources);
      setLimits(listRes.limits);
      setRepositories(reposRes.repositories);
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
        if (detail.revisions.length >= 2) {
          setDiffFromRevisionId((prev) => prev || detail.revisions[1]!.id);
          setDiffToRevisionId((prev) => prev || detail.revisions[0]!.id);
        } else if (detail.revisions.length === 1) {
          setDiffFromRevisionId(detail.revisions[0]!.id);
          setDiffToRevisionId(detail.revisions[0]!.id);
        }
      } catch (err) {
        setError(formatError(err));
      }
    },
    [productId]
  );

  const handleSetActiveRevision = useCallback(
    async (revisionId: string) => {
      if (!productId || !sourceDetail) return;
      setSubmitting(true);
      setError(null);
      setNotice(null);
      try {
        await setActiveSourceRevision(productId, sourceDetail.source.id, { revisionId });
        setNotice(`Active revision switched to ${revisionId}.`);
        await refreshSources();
        await loadSourceDetail(sourceDetail.source.id, revisionId);
      } catch (err) {
        setError(formatError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [productId, sourceDetail, refreshSources, loadSourceDetail]
  );

  const handleArchiveSource = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!productId || !sourceDetail) return;
      setSubmitting(true);
      setError(null);
      setNotice(null);
      try {
        await archiveSource(productId, sourceDetail.source.id, { rationale: archiveRationale });
        setNotice(`Source '${sourceDetail.source.title}' archived.`);
        setShowArchiveForm(false);
        setArchiveRationale('');
        await refreshSources();
        await loadSourceDetail(sourceDetail.source.id);
      } catch (err) {
        setError(formatError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [productId, sourceDetail, archiveRationale, refreshSources, loadSourceDetail]
  );

  const handleLoadDiff = useCallback(
    async (fromId: string, toId: string) => {
      if (!productId || !sourceDetail || !fromId || !toId) return;
      setDiffLoading(true);
      setError(null);
      try {
        const res = await diffSourceRevisions(productId, sourceDetail.source.id, fromId, toId);
        setDiffResult(res);
      } catch (err) {
        setError(formatError(err));
      } finally {
        setDiffLoading(false);
      }
    },
    [productId, sourceDetail]
  );

  const handleLoadImpact = useCallback(async () => {
    if (!productId || !sourceDetail) return;
    setImpactLoading(true);
    setError(null);
    try {
      const res = await getSourceImpact(productId, sourceDetail.source.id);
      setImpactResult(res);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setImpactLoading(false);
    }
  }, [productId, sourceDetail]);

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
      <FounderWorkflowShell currentView="knowledge">
        <div className="max-w-3xl mx-auto p-6">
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
        </div>
      </FounderWorkflowShell>
    );
  }

  return (
    <FounderWorkflowShell
      currentView="knowledge"
      productId={productId}
      initiativeId={initiativeId}
      candidateId={candidateId}
    >
      <div className="max-w-7xl mx-auto p-6 space-y-6">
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

        {/* Workspace Status & Navigation Bar */}
        <div
          data-testid="knowledge-status-bar"
          className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <strong>Active Sources:</strong>{' '}
              {sources.filter((s) => s.lifecycleState === 'ACTIVE').length}
            </span>
            <span>
              <strong>Repositories:</strong>{' '}
              {repositories.filter((r) => r.status === 'ACTIVE').length > 0
                ? (() => {
                    const activeRepo = repositories.find((r) => r.status === 'ACTIVE')!;
                    return `${activeRepo.repositorySlug} (${activeRepo.refreshStatus}${activeRepo.lastVerifiedCommitSha ? ` · ${activeRepo.lastVerifiedCommitSha.slice(0, 7)}` : ''})`;
                  })()
                : 'None registered'}
            </span>
            {repositories.find((r) => r.status === 'ACTIVE') && !isReadOnly && (
              <button
                type="button"
                disabled={refreshingRepo}
                data-testid="quick-refresh-repo-button"
                onClick={async () => {
                  const activeRepo = repositories.find((r) => r.status === 'ACTIVE');
                  if (!activeRepo || !productId) return;
                  setRefreshingRepo(true);
                  setError(null);
                  try {
                    await refreshRepositorySnapshot(productId, activeRepo.id);
                    await refreshSources();
                    setNotice(`Refreshed repository snapshot for ${activeRepo.repositorySlug}.`);
                  } catch (err) {
                    setError(formatError(err));
                  } finally {
                    setRefreshingRepo(false);
                  }
                }}
                className="px-2.5 py-1 rounded border border-gray-300 bg-white hover:bg-gray-50 font-medium disabled:opacity-50"
              >
                {refreshingRepo ? 'Refreshing...' : 'Refresh Repo Snapshot'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {candidateId && initiativeId && (
              <Link
                href={buildScopedWorkflowUrl('/epic', {
                  productId,
                  initiativeId,
                  candidateId,
                  stage: 'design'
                })}
                data-testid="knowledge-return-to-epic"
                className="px-2.5 py-1 rounded bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
              >
                ← Return to Epic Compilation
              </Link>
            )}
            <Link
              href={
                initiativeId
                  ? `/review?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(initiativeId)}`
                  : `/review?productId=${encodeURIComponent(productId)}`
              }
              data-testid="knowledge-link-review"
              className="text-indigo-700 hover:underline font-medium"
            >
              Requirements Review →
            </Link>
            <Link
              href="/review"
              data-testid="knowledge-link-legacy-review"
              className="text-gray-600 hover:underline"
            >
              Legacy Review
            </Link>
            <Link
              href={
                initiativeId
                  ? `/handoff?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(initiativeId)}`
                  : `/handoff?productId=${encodeURIComponent(productId)}`
              }
              data-testid="knowledge-link-handoff"
              className="text-indigo-700 hover:underline font-medium"
            >
              Engineering Handoff →
            </Link>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-2 border-b border-gray-200 pb-2"
          role="tablist"
          aria-label="Knowledge workspace sections"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
            const idx = tabs.indexOf(e.target as HTMLElement);
            if (idx === -1 || tabs.length === 0) return;
            e.preventDefault();
            const nextIdx =
              e.key === 'ArrowRight'
                ? (idx + 1) % tabs.length
                : (idx - 1 + tabs.length) % tabs.length;
            tabs[nextIdx].focus();
            tabs[nextIdx].click();
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceSection === 'sources'}
            onClick={() => selectSection('sources')}
            data-testid="workspace-tab-sources"
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              workspaceSection === 'sources'
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Knowledge Sources
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceSection === 'design'}
            onClick={() => selectSection('design')}
            data-testid="workspace-tab-design"
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              workspaceSection === 'design'
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Design System & Packages
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceSection === 'repositories'}
            onClick={() => selectSection('repositories')}
            data-testid="workspace-tab-repositories"
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              workspaceSection === 'repositories'
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Repositories & Snapshots
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceSection === 'context'}
            onClick={() => selectSection('context')}
            data-testid="workspace-tab-context"
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              workspaceSection === 'context'
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Context Assembly & Preview
          </button>
        </div>

        {workspaceSection === 'design' && productId ? (
          <DesignPackagesPanel
            productId={productId}
            initiativeId={
              scopeFilter && scopeFilter !== 'all' && scopeFilter !== 'product'
                ? scopeFilter
                : initiativeId
            }
          />
        ) : workspaceSection === 'repositories' && productId ? (
          repositories.length > 0 ? (
            <RepositorySnapshotPanel
              productId={productId}
              repositories={repositories}
              isReadOnly={isReadOnly}
              onRepositoryUpdated={() => {
                void refreshSources();
              }}
            />
          ) : (
            <div
              data-testid="repositories-empty-state"
              className="bg-white border border-gray-200 rounded-xl p-6 text-sm text-gray-600 space-y-2"
            >
              <p className="font-semibold text-gray-900">
                No repositories registered for this product yet.
              </p>
              <p className="text-xs text-gray-500">
                Register a read-only GitHub repository from the Products workspace to capture pinned
                commit snapshots and capability analysis.
              </p>
              <div>
                <Link
                  href="/"
                  className="inline-block text-xs font-medium text-indigo-600 hover:underline"
                >
                  Open Products Workspace
                </Link>
              </div>
            </div>
          )
        ) : workspaceSection === 'context' && productId ? (
          <ContextAssemblyPanel
            productId={productId}
            initiativeId={
              scopeFilter && scopeFilter !== 'all' && scopeFilter !== 'product'
                ? scopeFilter
                : initiativeId
            }
            sources={sources}
            repositories={repositories}
            isReadOnly={isReadOnly}
          />
        ) : (
          <>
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
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Title
                        </label>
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
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            Scope
                          </label>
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
                              Loaded file: <strong>{originalFilename}</strong> ({content.length}{' '}
                              chars)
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
                      No knowledge sources in this product yet. Paste text or upload a .md/.txt file
                      to get started.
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
                        <div className="flex flex-wrap items-center gap-2">
                          <h2
                            className="text-xl font-bold text-gray-900"
                            data-testid="detail-source-title"
                          >
                            {sourceDetail.source.title}
                          </h2>
                          <span
                            data-testid="source-lifecycle-badge"
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              isSourceArchived
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {sourceDetail.source.lifecycleState ?? 'ACTIVE'}
                          </span>
                        </div>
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
                        {isSourceArchived && sourceDetail.source.archiveRationale && (
                          <p
                            data-testid="source-archive-rationale"
                            className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5 mt-2"
                          >
                            Archived: {sourceDetail.source.archiveRationale}
                          </p>
                        )}
                      </div>
                      {!isReadOnly && !isSourceArchived && (
                        <button
                          type="button"
                          data-testid="open-archive-source-btn"
                          onClick={() => setShowArchiveForm((v) => !v)}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                        >
                          Archive Source
                        </button>
                      )}
                    </div>

                    {showArchiveForm && !isReadOnly && !isSourceArchived && (
                      <form
                        onSubmit={handleArchiveSource}
                        data-testid="archive-source-form"
                        className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-2"
                      >
                        <label className="block text-xs font-semibold text-red-900">
                          Archive Rationale (one-way; preserves historical revisions)
                        </label>
                        <input
                          type="text"
                          required
                          data-testid="archive-rationale-input"
                          value={archiveRationale}
                          onChange={(e) => setArchiveRationale(e.target.value)}
                          placeholder="Explain why this source is being archived..."
                          className="w-full px-3 py-1.5 border border-red-300 rounded-lg text-sm bg-white"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={submitting}
                            data-testid="confirm-archive-source-btn"
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            Confirm Archive
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowArchiveForm(false)}
                            className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs text-gray-700"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Revision switcher + provenance */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-gray-700 uppercase">
                          Revisions:
                        </span>
                        {sourceDetail.revisions.map((rev) => {
                          const viewing = rev.id === sourceDetail.activeRevision.id;
                          const status = rev.status ?? 'ACTIVE';
                          return (
                            <button
                              key={rev.id}
                              type="button"
                              data-testid={`revision-tab-R${rev.revision}`}
                              onClick={() => void loadSourceDetail(sourceDetail.source.id, rev.id)}
                              className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 ${
                                viewing
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              }`}
                            >
                              <span>R{rev.revision}</span>
                              <span
                                className={`text-[10px] px-1 rounded ${
                                  viewing
                                    ? 'bg-indigo-500 text-white'
                                    : status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : status === 'ARCHIVED'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {status}
                              </span>
                            </button>
                          );
                        })}
                        {!isReadOnly &&
                          !isSourceArchived &&
                          sourceDetail.activeRevision.status !== 'ACTIVE' && (
                            <button
                              type="button"
                              disabled={submitting}
                              data-testid="set-active-revision-btn"
                              onClick={() =>
                                void handleSetActiveRevision(sourceDetail.activeRevision.id)
                              }
                              className="ml-auto px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold disabled:opacity-50"
                            >
                              Set R{sourceDetail.activeRevision.revision} as Active Authority
                            </button>
                          )}
                      </div>

                      <div
                        className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2"
                        data-testid="active-revision-provenance"
                      >
                        <div>
                          <span className="text-slate-500">Revision:</span>{' '}
                          <strong>R{sourceDetail.activeRevision.revision}</strong> (
                          {sourceDetail.activeRevision.id}) ·{' '}
                          <span data-testid="active-revision-status">
                            {sourceDetail.activeRevision.status ?? 'ACTIVE'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">SHA-256:</span>{' '}
                          <code className="font-mono" data-testid="active-revision-hash">
                            {sourceDetail.activeRevision.contentHash}
                          </code>
                        </div>
                        {sourceDetail.activeRevision.supersedes && (
                          <div>
                            <span className="text-slate-500">Supersedes:</span>{' '}
                            <span className="font-mono">
                              {sourceDetail.activeRevision.supersedes}
                            </span>
                          </div>
                        )}
                        {sourceDetail.activeRevision.supersededBy && (
                          <div>
                            <span className="text-slate-500">Superseded By:</span>{' '}
                            <span className="font-mono">
                              {sourceDetail.activeRevision.supersededBy}
                            </span>
                          </div>
                        )}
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

                    {/* Detail sub-tabs: Content, Diff, Locators, Impact */}
                    <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
                      <button
                        type="button"
                        data-testid="detail-tab-content"
                        onClick={() => setDetailTab('content')}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          detailTab === 'content'
                            ? 'bg-slate-900 text-white'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        Content
                      </button>
                      <button
                        type="button"
                        data-testid="detail-tab-diff"
                        onClick={() => {
                          setDetailTab('diff');
                          if (diffFromRevisionId && diffToRevisionId) {
                            void handleLoadDiff(diffFromRevisionId, diffToRevisionId);
                          }
                        }}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          detailTab === 'diff'
                            ? 'bg-slate-900 text-white'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        Revision Diff
                      </button>
                      <button
                        type="button"
                        data-testid="detail-tab-locators"
                        onClick={() => setDetailTab('locators')}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          detailTab === 'locators'
                            ? 'bg-slate-900 text-white'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        Locators ({sourceDetail.activeRevision.locatorCount})
                      </button>
                      <button
                        type="button"
                        data-testid="detail-tab-impact"
                        onClick={() => {
                          setDetailTab('impact');
                          void handleLoadImpact();
                        }}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          detailTab === 'impact'
                            ? 'bg-slate-900 text-white'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        Affected Baselines &amp; Stale Context
                      </button>
                    </div>

                    {detailTab === 'content' && (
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
                    )}

                    {detailTab === 'diff' && (
                      <div data-testid="source-diff-panel" className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <select
                            data-testid="diff-from-select"
                            value={diffFromRevisionId}
                            onChange={(e) => setDiffFromRevisionId(e.target.value)}
                            className="px-2 py-1 border border-gray-300 rounded bg-white"
                          >
                            {sourceDetail.revisions.map((r) => (
                              <option key={r.id} value={r.id}>
                                From R{r.revision} ({r.id})
                              </option>
                            ))}
                          </select>
                          <span>→</span>
                          <select
                            data-testid="diff-to-select"
                            value={diffToRevisionId}
                            onChange={(e) => setDiffToRevisionId(e.target.value)}
                            className="px-2 py-1 border border-gray-300 rounded bg-white"
                          >
                            {sourceDetail.revisions.map((r) => (
                              <option key={r.id} value={r.id}>
                                To R{r.revision} ({r.id})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            data-testid="compare-revisions-btn"
                            onClick={() =>
                              void handleLoadDiff(diffFromRevisionId, diffToRevisionId)
                            }
                            className="px-3 py-1 bg-indigo-600 text-white rounded font-semibold"
                          >
                            Compare
                          </button>
                        </div>
                        {diffLoading && <p className="text-xs text-gray-500">Computing diff...</p>}
                        {diffResult && (
                          <div className="space-y-3 text-xs">
                            <div className="flex flex-wrap gap-3 text-gray-600">
                              <span>+{diffResult.addedLineCount} lines</span>
                              <span>-{diffResult.removedLineCount} lines</span>
                              <span>+{diffResult.addedLocators.length} locators</span>
                              <span>-{diffResult.removedLocators.length} locators</span>
                              <span>~{diffResult.changedLocators.length} changed locators</span>
                            </div>
                            {diffResult.hunks.length === 0 ? (
                              <p className="text-gray-500 italic">No line differences.</p>
                            ) : (
                              <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg font-mono text-[11px] overflow-x-auto max-h-80">
                                {diffResult.hunks
                                  .flatMap((h) => [
                                    `@@ -${h.oldStart},${h.oldCount} +${h.newStart},${h.newCount} @@`,
                                    ...h.lines.map(
                                      (l) =>
                                        `${l.kind === 'added' ? '+' : l.kind === 'removed' ? '-' : ' '} ${l.text}`
                                    )
                                  ])
                                  .join('\n')}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {detailTab === 'locators' && (
                      <div data-testid="source-locators-panel" className="space-y-2 text-xs">
                        {(sourceDetail.activeRevision.locators ?? []).map((loc) => (
                          <div
                            key={loc.locator}
                            className="border border-gray-200 rounded-lg p-3 bg-gray-50 space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <code className="font-mono font-semibold text-indigo-700">
                                {loc.locator}
                              </code>
                              <span className="text-gray-500">
                                Lines {loc.startLine}–{loc.endLine} · {loc.headingPath}
                              </span>
                            </div>
                            <pre className="bg-white p-2 rounded border border-gray-200 text-[11px] font-mono whitespace-pre-wrap">
                              {loc.text}
                            </pre>
                          </div>
                        ))}
                      </div>
                    )}

                    {detailTab === 'impact' && (
                      <div data-testid="source-impact-panel" className="space-y-3 text-xs">
                        {impactLoading && <p className="text-gray-500">Loading impact...</p>}
                        {impactResult && (
                          <div className="space-y-3">
                            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                              <strong>Stale references:</strong>{' '}
                              {impactResult.staleness.staleReferenceCount} ·{' '}
                              <strong>Affected baselines:</strong>{' '}
                              {impactResult.affectedBaselines.length} ·{' '}
                              <strong>Affected candidate requirements:</strong>{' '}
                              {impactResult.affectedRequirementRevisions.length}
                            </div>
                            {impactResult.affectedBaselines.length > 0 && (
                              <div className="space-y-1">
                                <div className="font-semibold text-gray-800">
                                  Baselines (remain intact):
                                </div>
                                {impactResult.affectedBaselines.map((b) => (
                                  <div
                                    key={b.baselineId}
                                    className="flex items-center justify-between border border-gray-200 rounded px-3 py-1.5"
                                  >
                                    <span className="font-mono">{b.baselineId}</span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                        b.isStale
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-emerald-100 text-emerald-800'
                                      }`}
                                    >
                                      {b.isStale ? 'Stale Evidence' : 'Current'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Metadata Edit & Append Revision */}
                    {!isReadOnly && !isSourceArchived && (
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
                                  appendMethod === 'upload'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-white'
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
          </>
        )}
      </div>
    </FounderWorkflowShell>
  );
}
