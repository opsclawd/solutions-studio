'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  InitiativeDto,
  ProductDetailDto,
  ProductDto,
  RegisteredRepositoryDto
} from '@solutions-studio/contracts';
import { DirectEpicModal } from '../../roadmap/components/DirectEpicModal';
import {
  archiveInitiative,
  archiveProduct,
  createInitiative,
  createProduct,
  getProductDetail,
  listProducts,
  renameProduct
} from '../api/productsApi';
import {
  listRepositories,
  registerRepository,
  removeRepository,
  selectInitiativeRepository,
  verifyRepository
} from '../api/repositoriesApi';
import { ApiError, setActiveRequestScope } from '../../review/api/client';
import { FounderWorkflowShell } from '../../workflow/components/FounderWorkflowShell';
import { buildScopedWorkflowUrl } from '../../workflow/routes';
import { loadPersistedFounderScope, savePersistedFounderScope } from '../../workflow/sessionState';
import { useUiMode } from '../../workflow/UiModeContext';
import { RepositorySnapshotPanel } from './RepositorySnapshotPanel';
import { ArchitecturePolicyPanel } from './ArchitecturePolicyPanel';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface ProductsWorkspaceProps {
  readonly initialProductId?: string;
  readonly initialInitiativeId?: string;
}

export function ProductsWorkspace({
  initialProductId,
  initialInitiativeId
}: ProductsWorkspaceProps = {}) {
  const router = useRouter();
  const { setUiMode } = useUiMode();
  const [products, setProducts] = useState<readonly ProductDto[]>([]);
  const [showDirectEpicModal, setShowDirectEpicModal] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<ProductDetailDto | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);

  // Create Product state
  const [newProductName, setNewProductName] = useState('');
  const [newProductSlug, setNewProductSlug] = useState('');
  const [newProductDesc, setNewProductDesc] = useState('');
  const [creatingProduct, setCreatingProduct] = useState(false);

  // Rename Product state
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);

  // Archive Product state
  const [archiveRationale, setArchiveRationale] = useState('');
  const [archiving, setArchiving] = useState(false);

  // Create Initiative state
  const [newInitName, setNewInitName] = useState('');
  const [newInitSlug, setNewInitSlug] = useState('');
  const [newInitDesc, setNewInitDesc] = useState('');
  const [creatingInit, setCreatingInit] = useState(false);

  // Read-only Repositories state
  const [repositories, setRepositories] = useState<readonly RegisteredRepositoryDto[]>([]);
  const [includeArchivedRepos, setIncludeArchivedRepos] = useState(false);
  const includeArchivedReposRef = useRef(includeArchivedRepos);
  includeArchivedReposRef.current = includeArchivedRepos;
  const loadProductsSeqRef = useRef(0);
  const [newRepoSlug, setNewRepoSlug] = useState('');
  const [newRepoBranch, setNewRepoBranch] = useState('');
  const [registeringRepo, setRegisteringRepo] = useState(false);
  const [verifyingRepoId, setVerifyingRepoId] = useState<string | undefined>(undefined);
  const [removingRepoId, setRemovingRepoId] = useState<string | undefined>(undefined);
  const [selectingInitRepoId, setSelectingInitRepoId] = useState<string | undefined>(undefined);

  useEffect(() => {
    setActiveRequestScope(undefined);
  }, []);

  const loadRepositoriesForProduct = useCallback(
    async (productId: string, includeArchived: boolean) => {
      try {
        const res = await listRepositories(productId, { includeArchived });
        setRepositories(res.repositories);
      } catch {
        setRepositories([]);
      }
    },
    []
  );

  const loadProducts = useCallback(
    async (selectProductId?: string) => {
      const seq = ++loadProductsSeqRef.current;
      setLoading(true);
      setError(undefined);
      try {
        const res = await listProducts({ includeArchived: true, includeLegacy: true });
        if (seq !== loadProductsSeqRef.current) return;
        setProducts(res.products);

        const targetId =
          selectProductId ??
          initialProductId ??
          loadPersistedFounderScope()?.productId ??
          res.products.find((p) => !p.isLegacy && p.lifecycleState === 'ACTIVE')?.id ??
          res.products[0]?.id;

        if (targetId && res.products.some((p) => p.id === targetId)) {
          const detail = await getProductDetail(targetId);
          if (seq !== loadProductsSeqRef.current) return;
          setSelectedDetail(detail);
          setRenameValue(detail.product.name);
          savePersistedFounderScope({
            productId: targetId,
            ...(initialInitiativeId ? { initiativeId: initialInitiativeId } : {})
          });
          await loadRepositoriesForProduct(targetId, includeArchivedReposRef.current);
        } else {
          setSelectedDetail(undefined);
          setRepositories([]);
        }
      } catch (err) {
        if (seq !== loadProductsSeqRef.current) return;
        setError(err instanceof Error ? err.message : 'Failed to load products');
      } finally {
        if (seq === loadProductsSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [initialInitiativeId, initialProductId, loadRepositoriesForProduct]
  );

  useEffect(() => {
    void loadProducts(initialProductId);
  }, [initialProductId, loadProducts]);

  const handleSelectProduct = async (productId: string) => {
    setError(undefined);
    try {
      const detail = await getProductDetail(productId);
      setSelectedDetail(detail);
      setRenameValue(detail.product.name);
      savePersistedFounderScope({ productId });
      router.replace(buildScopedWorkflowUrl('/', { productId }));
      await loadRepositoriesForProduct(productId, includeArchivedRepos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load product');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductName.trim()) return;
    setCreatingProduct(true);
    setError(undefined);
    try {
      const slug = newProductSlug.trim() || toSlug(newProductName);
      const created = await createProduct({
        name: newProductName.trim(),
        slug,
        description: newProductDesc.trim() || undefined
      });
      setNewProductName('');
      setNewProductSlug('');
      setNewProductDesc('');
      await loadProducts(created.id);
      router.replace(buildScopedWorkflowUrl('/', { productId: created.id }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create product');
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleRenameProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !renameValue.trim()) return;
    setRenaming(true);
    setError(undefined);
    try {
      await renameProduct(selectedDetail.product.id, { name: renameValue.trim() });
      await loadProducts(selectedDetail.product.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to rename product');
    } finally {
      setRenaming(false);
    }
  };

  const handleArchiveProduct = async () => {
    if (!selectedDetail) return;
    setArchiving(true);
    setError(undefined);
    try {
      await archiveProduct(selectedDetail.product.id, {
        rationale: archiveRationale.trim() || undefined
      });
      setArchiveRationale('');
      await loadProducts(selectedDetail.product.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to archive product');
    } finally {
      setArchiving(false);
    }
  };

  const handleCreateInitiative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !newInitName.trim()) return;
    setCreatingInit(true);
    setError(undefined);
    try {
      const slug = newInitSlug.trim() || toSlug(newInitName);
      await createInitiative(selectedDetail.product.id, {
        name: newInitName.trim(),
        slug,
        description: newInitDesc.trim() || undefined
      });
      setNewInitName('');
      setNewInitSlug('');
      setNewInitDesc('');
      await handleSelectProduct(selectedDetail.product.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create initiative');
    } finally {
      setCreatingInit(false);
    }
  };

  const handleArchiveInitiative = async (initiative: InitiativeDto) => {
    if (!selectedDetail) return;
    setError(undefined);
    try {
      await archiveInitiative(selectedDetail.product.id, initiative.id, {
        rationale: 'Archived via Product Workspace'
      });
      await handleSelectProduct(selectedDetail.product.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to archive initiative');
    }
  };

  const handleRegisterRepository = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !newRepoSlug.trim()) return;
    setRegisteringRepo(true);
    setError(undefined);
    try {
      await registerRepository(selectedDetail.product.id, {
        provider: 'github',
        repositorySlug: newRepoSlug.trim(),
        defaultBranch: newRepoBranch.trim() || undefined
      });
      setNewRepoSlug('');
      setNewRepoBranch('');
      await loadRepositoriesForProduct(selectedDetail.product.id, includeArchivedRepos);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to register repository');
    } finally {
      setRegisteringRepo(false);
    }
  };

  const handleVerifyRepository = async (repositoryId: string) => {
    if (!selectedDetail) return;
    setVerifyingRepoId(repositoryId);
    setError(undefined);
    try {
      await verifyRepository(selectedDetail.product.id, repositoryId);
      await loadRepositoriesForProduct(selectedDetail.product.id, includeArchivedRepos);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to verify repository');
      await loadRepositoriesForProduct(selectedDetail.product.id, includeArchivedRepos);
    } finally {
      setVerifyingRepoId(undefined);
    }
  };

  const handleRemoveRepository = async (repositoryId: string) => {
    if (!selectedDetail) return;
    setRemovingRepoId(repositoryId);
    setError(undefined);
    try {
      await removeRepository(selectedDetail.product.id, repositoryId, {
        rationale: 'Removed by operator in Products workspace'
      });
      await loadRepositoriesForProduct(selectedDetail.product.id, includeArchivedRepos);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove repository');
    } finally {
      setRemovingRepoId(undefined);
    }
  };

  const handleSelectInitiativeRepo = async (initiativeId: string, repositoryId: string | null) => {
    if (!selectedDetail) return;
    setSelectingInitRepoId(initiativeId);
    setError(undefined);
    try {
      await selectInitiativeRepository(selectedDetail.product.id, initiativeId, repositoryId);
      await loadProducts(selectedDetail.product.id);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update initiative target repository'
      );
    } finally {
      setSelectingInitRepoId(undefined);
    }
  };

  const selectedProduct = selectedDetail?.product;
  const activeRepositories = repositories.filter((r) => r.status === 'ACTIVE');
  const isProductReadOnly =
    selectedProduct?.lifecycleState === 'ARCHIVED' || selectedProduct?.isLegacy === true;

  const guidedHref = buildScopedWorkflowUrl('/guided', {
    productId: selectedProduct?.id,
    initiativeId: initialInitiativeId
  });

  return (
    <FounderWorkflowShell
      currentView="overview"
      productId={selectedProduct?.id}
      initiativeId={initialInitiativeId}
    >
      <div
        data-testid="continue-guided-mode-banner"
        className="bg-indigo-50 border-b border-indigo-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="text-xs text-indigo-950">
          <span className="font-semibold">Prefer a simpler step-by-step flow?</span>{' '}
          <span className="text-indigo-800">
            Use Guided Mode to walk through setup, requirements, stories, and GitHub export without
            technical clutter.
          </span>
        </div>
        <Link
          href={guidedHref}
          data-testid="continue-guided-mode-link"
          onClick={() => setUiMode('basic')}
          className="inline-flex items-center px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 shrink-0"
        >
          Continue in Guided Mode (Basic)
        </Link>
      </div>

      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Product Workspaces</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Create, open, rename, and archive isolated product workspaces and initiatives.
          </p>
        </div>
      </div>

      <div className="max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
        {/* Left Column: Product List & Create Product */}
        <section className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-gray-900">Products</h2>
            {loading ? (
              <p className="text-xs text-gray-500">Loading products...</p>
            ) : products.length === 0 ? (
              <p className="text-xs text-gray-500">No products yet. Create one below.</p>
            ) : (
              <ul className="space-y-2" data-testid="product-list">
                {products.map((product) => {
                  const isSelected = selectedProduct?.id === product.id;
                  return (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectProduct(product.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border transition ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-gray-900 truncate">
                            {product.name}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                              product.isLegacy
                                ? 'bg-amber-100 text-amber-800'
                                : product.lifecycleState === 'ARCHIVED'
                                  ? 'bg-gray-200 text-gray-700'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {product.isLegacy ? 'Legacy' : product.lifecycleState}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5">{product.slug}</div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <form
            onSubmit={handleCreateProduct}
            className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs space-y-3"
            data-testid="create-product-form"
          >
            <h2 className="text-sm font-bold text-gray-900">Create Product</h2>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Product Name</label>
              <input
                type="text"
                value={newProductName}
                onChange={(e) => {
                  setNewProductName(e.target.value);
                  if (!newProductSlug) {
                    // keep slug auto-derived unless user typed one
                  }
                }}
                placeholder="e.g. Payments Platform"
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Slug (optional)
              </label>
              <input
                type="text"
                value={newProductSlug}
                onChange={(e) => setNewProductSlug(e.target.value)}
                placeholder={toSlug(newProductName) || 'payments-platform'}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={newProductDesc}
                onChange={(e) => setNewProductDesc(e.target.value)}
                rows={2}
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={creatingProduct || !newProductName.trim()}
              className="w-full px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {creatingProduct ? 'Creating...' : 'Create Product'}
            </button>
          </form>
        </section>

        {/* Right Column: Selected Product Details & Initiatives */}
        <section className="lg:col-span-2 space-y-6">
          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-medium"
            >
              {error}
            </div>
          )}

          {selectedProduct ? (
            <>
              <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2
                        className="text-lg font-bold text-gray-900"
                        data-testid="selected-product-name"
                      >
                        {selectedProduct.name}
                      </h2>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                          selectedProduct.isLegacy
                            ? 'bg-amber-100 text-amber-800'
                            : selectedProduct.lifecycleState === 'ARCHIVED'
                              ? 'bg-gray-200 text-gray-700'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {selectedProduct.isLegacy
                          ? 'LEGACY READ-ONLY'
                          : selectedProduct.lifecycleState}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      ID: {selectedProduct.id} · Slug: {selectedProduct.slug}
                    </p>
                    {selectedProduct.description && (
                      <p className="text-sm text-gray-700 mt-2">{selectedProduct.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/roadmap?productId=${encodeURIComponent(selectedProduct.id)}`}
                      data-testid="open-product-roadmap"
                      className="px-3 py-1.5 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700 inline-block"
                    >
                      Open Roadmap
                    </Link>
                    {!isProductReadOnly && (
                      <button
                        type="button"
                        data-testid="open-direct-epic-modal"
                        onClick={() => setShowDirectEpicModal(true)}
                        className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 inline-block"
                      >
                        Direct One-Off Epic
                      </button>
                    )}
                    <Link
                      href={`/discovery?productId=${encodeURIComponent(selectedProduct.id)}`}
                      data-testid="open-product-discovery"
                      className="px-3 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-lg hover:bg-teal-700 inline-block"
                    >
                      Open Discovery
                    </Link>
                    <Link
                      href={`/knowledge?productId=${encodeURIComponent(selectedProduct.id)}`}
                      data-testid="open-product-knowledge"
                      className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 inline-block"
                    >
                      Open Knowledge
                    </Link>
                  </div>
                </div>

                {!isProductReadOnly ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-gray-100">
                    <form onSubmit={handleRenameProduct} className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Rename Product
                        </label>
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={renaming || !renameValue.trim()}
                        className="px-3 py-1.5 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-900 disabled:opacity-50"
                      >
                        {renaming ? 'Saving...' : 'Rename'}
                      </button>
                    </form>

                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Archive Rationale (optional)
                        </label>
                        <input
                          type="text"
                          value={archiveRationale}
                          onChange={(e) => setArchiveRationale(e.target.value)}
                          placeholder="Reason for archiving"
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleArchiveProduct}
                        disabled={archiving}
                        className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 disabled:opacity-50"
                      >
                        {archiving ? 'Archiving...' : 'Archive Product'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    This product is {selectedProduct.isLegacy ? 'legacy' : 'archived'} and
                    read-only. New mutations are disabled.
                  </div>
                )}
              </div>

              {/* Read-Only Repositories */}
              <div
                className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4"
                data-testid="repositories-section"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Read-Only Repositories</h3>
                    <p className="text-xs text-gray-500">
                      Associate allowlisted GitHub repositories in strictly read-only mode.
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeArchivedRepos}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        includeArchivedReposRef.current = checked;
                        setIncludeArchivedRepos(checked);
                        if (selectedProduct) {
                          void loadRepositoriesForProduct(selectedProduct.id, checked);
                        }
                      }}
                    />
                    Show archived
                  </label>
                </div>

                {repositories.length > 0 ? (
                  <ul className="divide-y divide-gray-100" data-testid="repository-list">
                    {repositories.map((repo) => (
                      <li
                        key={repo.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                        data-testid={`repository-item-${repo.id}`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-gray-900">
                              {repo.repositorySlug}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {repo.provider} · {repo.accessMode}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                repo.refreshStatus === 'VERIFIED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : repo.refreshStatus === 'FAILED'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {repo.refreshStatus ?? 'PENDING'}
                            </span>
                            {repo.status === 'ARCHIVED' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                                ARCHIVED
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>id: {repo.id}</span>
                            {repo.externalRepositoryId && (
                              <span>remoteId: {repo.externalRepositoryId}</span>
                            )}
                            {repo.defaultBranch && <span>branch: {repo.defaultBranch}</span>}
                            {repo.lastVerifiedCommitSha && (
                              <span>sha: {repo.lastVerifiedCommitSha.slice(0, 12)}</span>
                            )}
                            {repo.lastVerifiedAt && <span>verified: {repo.lastVerifiedAt}</span>}
                          </div>
                          {repo.lastRefreshErrorMessage && (
                            <div className="text-xs text-red-700">
                              {repo.lastRefreshErrorCode ? `[${repo.lastRefreshErrorCode}] ` : ''}
                              {repo.lastRefreshErrorMessage}
                            </div>
                          )}
                        </div>
                        {!isProductReadOnly && repo.status === 'ACTIVE' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleVerifyRepository(repo.id)}
                              disabled={verifyingRepoId === repo.id}
                              data-testid={`verify-repo-${repo.id}`}
                              className="px-2.5 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                            >
                              {verifyingRepoId === repo.id ? 'Verifying...' : 'Verify'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveRepository(repo.id)}
                              disabled={removingRepoId === repo.id}
                              data-testid={`remove-repo-${repo.id}`}
                              className="px-2.5 py-1.5 border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 disabled:opacity-50"
                            >
                              {removingRepoId === repo.id ? 'Removing...' : 'Remove'}
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-gray-500">
                    No read-only repositories registered for this product yet.
                  </p>
                )}

                {!isProductReadOnly && (
                  <form
                    onSubmit={handleRegisterRepository}
                    className="pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
                    data-testid="register-repository-form"
                  >
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        GitHub Repository (owner/repo)
                      </label>
                      <input
                        type="text"
                        value={newRepoSlug}
                        onChange={(e) => setNewRepoSlug(e.target.value)}
                        placeholder="e.g. acme/solutions-studio"
                        className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Default Branch (optional)
                      </label>
                      <input
                        type="text"
                        value={newRepoBranch}
                        onChange={(e) => setNewRepoBranch(e.target.value)}
                        placeholder="main"
                        className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={registeringRepo || !newRepoSlug.trim()}
                      className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {registeringRepo ? 'Verifying & Registering...' : 'Register Repository'}
                    </button>
                  </form>
                )}
              </div>

              {/* Initiatives */}
              <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-gray-900">Initiatives</h3>

                {selectedDetail && selectedDetail.initiatives.length > 0 ? (
                  <ul className="divide-y divide-gray-100" data-testid="initiative-list">
                    {selectedDetail.initiatives.map((init) => {
                      const qs = new URLSearchParams({
                        productId: selectedProduct.id,
                        initiativeId: init.id
                      }).toString();
                      return (
                        <li
                          key={init.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-gray-900">
                                {init.name}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                                {init.lifecycleState}
                              </span>
                            </div>
                            <div className="text-xs text-gray-500">
                              {init.id} · {init.slug}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {!isProductReadOnly &&
                              init.lifecycleState !== 'ARCHIVED' &&
                              init.lifecycleState !== 'COMPLETED' && (
                                <select
                                  aria-label={`Target repository for ${init.name}`}
                                  data-testid={`select-init-repo-${init.id}`}
                                  value={init.selectedRepositoryId ?? ''}
                                  disabled={selectingInitRepoId === init.id}
                                  onChange={(e) =>
                                    handleSelectInitiativeRepo(
                                      init.id,
                                      e.target.value === '' ? null : e.target.value
                                    )
                                  }
                                  className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg bg-white text-gray-700"
                                >
                                  <option value="">No target repository</option>
                                  {activeRepositories.map((repo) => (
                                    <option key={repo.id} value={repo.id}>
                                      {repo.repositorySlug}
                                    </option>
                                  ))}
                                </select>
                              )}
                            <Link
                              href={`/discovery?${qs}`}
                              data-testid="open-initiative-discovery"
                              className="px-3 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-lg hover:bg-teal-700"
                            >
                              Open Discovery
                            </Link>
                            <Link
                              href={`/knowledge?${qs}`}
                              className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700"
                            >
                              Open Knowledge
                            </Link>
                            <Link
                              href={`/review?${qs}`}
                              className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700"
                            >
                              Open Review
                            </Link>
                            <Link
                              href={`/handoff?${qs}`}
                              className="px-3 py-1.5 bg-slate-700 text-white text-xs font-semibold rounded-lg hover:bg-slate-800"
                            >
                              Open Handoff
                            </Link>
                            {!isProductReadOnly && init.lifecycleState !== 'ARCHIVED' && (
                              <button
                                type="button"
                                onClick={() => handleArchiveInitiative(init)}
                                className="px-2.5 py-1.5 border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50"
                              >
                                Archive
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-gray-500">No initiatives in this product yet.</p>
                )}

                {!isProductReadOnly && (
                  <form
                    onSubmit={handleCreateInitiative}
                    className="pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                    data-testid="create-initiative-form"
                  >
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Initiative Name
                      </label>
                      <input
                        type="text"
                        value={newInitName}
                        onChange={(e) => setNewInitName(e.target.value)}
                        placeholder="e.g. Q1 Checkout"
                        className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Slug (optional)
                      </label>
                      <input
                        type="text"
                        value={newInitSlug}
                        onChange={(e) => setNewInitSlug(e.target.value)}
                        placeholder={toSlug(newInitName) || 'q1-checkout'}
                        className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Description
                      </label>
                      <input
                        type="text"
                        value={newInitDesc}
                        onChange={(e) => setNewInitDesc(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={creatingInit || !newInitName.trim()}
                      className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {creatingInit ? 'Creating...' : 'Create Initiative'}
                    </button>
                  </form>
                )}
              </div>

              <ArchitecturePolicyPanel
                productId={selectedProduct.id}
                repositories={repositories}
                initiatives={selectedDetail?.initiatives ?? []}
                isReadOnly={isProductReadOnly}
              />

              {repositories.length > 0 && (
                <RepositorySnapshotPanel
                  productId={selectedProduct.id}
                  repositories={repositories}
                  isReadOnly={isProductReadOnly}
                  onRepositoryUpdated={() => {
                    void loadRepositoriesForProduct(selectedProduct.id, includeArchivedRepos);
                  }}
                />
              )}
            </>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-xs text-gray-500">
              Select or create a product workspace on the left to manage initiatives and start
              planning.
            </div>
          )}
        </section>
      </div>
      {showDirectEpicModal && selectedProduct && (
        <DirectEpicModal
          productId={selectedProduct.id}
          repositories={repositories}
          onClose={() => setShowDirectEpicModal(false)}
          onCreated={(res) => {
            setShowDirectEpicModal(false);
            const targetPath = res.mode === 'greenfield-planning-only' ? '/epic' : '/discovery';
            router.push(
              buildScopedWorkflowUrl(targetPath, {
                productId: selectedProduct.id,
                initiativeId: res.initiative.id,
                ...(res.mode === 'greenfield-planning-only'
                  ? { mode: 'greenfield-planning-only' }
                  : {})
              })
            );
          }}
        />
      )}
    </FounderWorkflowShell>
  );
}
