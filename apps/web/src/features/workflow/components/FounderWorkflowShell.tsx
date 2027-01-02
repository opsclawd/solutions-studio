'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  FounderWorkflowStatusResponseDto,
  InitiativeDto,
  ProductDto
} from '@solutions-studio/contracts';
import { getProductDetail, listProducts } from '../../products/api/productsApi';
import { ActorIdentity } from '../../review/components/ActorIdentity';
import { getFounderWorkflowStatus } from '../api/workflowStatusApi';
import {
  buildGuidedUrlFromAdvancedView,
  buildScopedWorkflowUrl,
  type AdvancedWorkflowView,
  type WorkflowRoutePath
} from '../routes';
import { clearPersistedFounderScope, savePersistedFounderScope } from '../sessionState';
import { useUiMode, type UiMode } from '../UiModeContext';
import { UiModeToggle } from './UiModeToggle';
import { WorkflowStatusBanner } from './WorkflowStatusBanner';
import { JobRecoveryDrawer } from './JobRecoveryDrawer';

export type FounderWorkflowView = AdvancedWorkflowView;

export interface FounderWorkflowShellProps {
  readonly currentView: FounderWorkflowView;
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly candidateId?: string;
  readonly jobId?: string;
  readonly baselineId?: string;
  readonly actorId?: string;
  readonly hideStatusBanner?: boolean;
  readonly children: React.ReactNode;
}

const VIEW_TO_ROUTE: Record<FounderWorkflowView, WorkflowRoutePath> = {
  overview: '/',
  knowledge: '/knowledge',
  discovery: '/discovery',
  roadmap: '/roadmap',
  epic: '/epic',
  review: '/review',
  handoff: '/handoff'
};

export function FounderWorkflowShell({
  currentView,
  productId,
  initiativeId,
  sessionId,
  candidateId,
  jobId,
  baselineId,
  actorId,
  hideStatusBanner,
  children
}: FounderWorkflowShellProps) {
  const router = useRouter();
  const { setUiMode } = useUiMode();
  const [products, setProducts] = useState<readonly ProductDto[]>([]);
  const [product, setProduct] = useState<ProductDto | undefined>(undefined);
  const [initiatives, setInitiatives] = useState<readonly InitiativeDto[]>([]);
  const [initiative, setInitiative] = useState<InitiativeDto | undefined>(undefined);
  const [workflowStatus, setWorkflowStatus] = useState<
    FounderWorkflowStatusResponseDto | undefined
  >(undefined);
  const [statusLoading, setStatusLoading] = useState(false);
  const [scopeError, setScopeError] = useState<string | undefined>(undefined);
  const loadSeqRef = useRef(0);

  const loadShellData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const listRes = await listProducts({ includeArchived: true, includeLegacy: true });
      if (seq !== loadSeqRef.current) return;
      setProducts(listRes.products);
    } catch {
      // Non-fatal for header list
    }

    if (seq !== loadSeqRef.current) return;

    if (!productId) {
      setProduct(undefined);
      setInitiatives([]);
      setInitiative(undefined);
      setWorkflowStatus(undefined);
      setScopeError(undefined);
      return;
    }

    setStatusLoading(true);
    setScopeError(undefined);
    try {
      const [detail, status] = await Promise.all([
        getProductDetail(productId),
        getFounderWorkflowStatus({
          productId,
          initiativeId,
          candidateId,
          sessionId
        })
      ]);
      if (seq !== loadSeqRef.current) return;
      setProduct(detail.product);
      setInitiatives(detail.initiatives);
      setInitiative(detail.initiatives.find((i) => i.id === initiativeId));
      setWorkflowStatus(status);
      savePersistedFounderScope({
        productId,
        initiativeId: status.initiativeId ?? initiativeId,
        candidateId: candidateId ?? status.epicDelivery.candidateId,
        sessionId: sessionId ?? status.discoveryRoadmap.latestSessionId,
        jobId
      });
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      const message =
        err instanceof Error ? err.message : 'Unable to validate product/initiative scope.';
      setScopeError(message);
      setWorkflowStatus(undefined);
      clearPersistedFounderScope();
    } finally {
      if (seq === loadSeqRef.current) {
        setStatusLoading(false);
      }
    }
  }, [productId, initiativeId, candidateId, sessionId, jobId]);

  useEffect(() => {
    void loadShellData();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadShellData]);

  const currentRoute = VIEW_TO_ROUTE[currentView];
  const scopedParams = {
    productId,
    initiativeId,
    sessionId,
    candidateId,
    jobId,
    baselineId
  };

  const isReadOnly =
    product?.lifecycleState === 'ARCHIVED' ||
    product?.isLegacy === true ||
    initiative?.lifecycleState === 'ARCHIVED' ||
    initiative?.isLegacy === true;

  function handleProductSwitch(nextProductId: string) {
    if (!nextProductId) {
      clearPersistedFounderScope();
      router.push('/');
      return;
    }
    savePersistedFounderScope({ productId: nextProductId });
    router.push(buildScopedWorkflowUrl(currentRoute, { productId: nextProductId }));
  }

  function handleInitiativeSwitch(nextInitiativeId: string) {
    if (!productId) return;
    const targetParams = {
      productId,
      initiativeId: nextInitiativeId || undefined
    };
    savePersistedFounderScope(targetParams);
    router.push(buildScopedWorkflowUrl(currentRoute, targetParams));
  }

  function handleSelectJobId(nextJobId: string) {
    savePersistedFounderScope({ ...scopedParams, jobId: nextJobId });
    router.replace(buildScopedWorkflowUrl(currentRoute, { ...scopedParams, jobId: nextJobId }));
  }

  function handleUiModeSelect(nextMode: UiMode) {
    setUiMode(nextMode);
    if (nextMode === 'basic') {
      router.push(buildGuidedUrlFromAdvancedView(currentView, scopedParams));
    }
  }

  const primaryNavItems: readonly {
    readonly view: FounderWorkflowView;
    readonly label: string;
    readonly href: string;
  }[] = [
    { view: 'overview', label: 'Overview', href: buildScopedWorkflowUrl('/', scopedParams) },
    {
      view: 'knowledge',
      label: 'Knowledge',
      href: buildScopedWorkflowUrl('/knowledge', scopedParams)
    },
    {
      view: 'discovery',
      label: 'Discovery',
      href: buildScopedWorkflowUrl('/discovery', scopedParams)
    },
    {
      view: 'roadmap',
      label: 'Roadmap',
      href: buildScopedWorkflowUrl('/roadmap', scopedParams)
    },
    {
      view: 'epic',
      label: 'Epic & Delivery',
      href: buildScopedWorkflowUrl('/epic', scopedParams)
    }
  ];

  const contextualNavItems: readonly {
    readonly view: FounderWorkflowView;
    readonly label: string;
    readonly href: string;
  }[] = [
    {
      view: 'review',
      label: 'Requirements Review',
      href: buildScopedWorkflowUrl('/review', scopedParams)
    },
    {
      view: 'handoff',
      label: 'Engineering Handoff',
      href: buildScopedWorkflowUrl('/handoff', scopedParams)
    }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded focus:bg-indigo-700 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <header>
        <div
          data-testid="scope-header-bar"
          className="bg-slate-900 text-slate-100 px-4 sm:px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/"
              className="font-semibold text-indigo-300 hover:text-indigo-200 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
            >
              Solutions Studio
            </Link>
            <span className="text-slate-600" aria-hidden="true">
              |
            </span>

            <label className="flex items-center gap-1.5">
              <span className="text-slate-400">Product:</span>
              <select
                aria-label="Active Product"
                data-testid="shell-product-switcher"
                value={productId ?? ''}
                onChange={(e) => handleProductSwitch(e.target.value)}
                className="rounded bg-slate-800 border border-slate-700 px-2 py-1 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
              >
                <option value="">Select Product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            {productId && (
              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">Initiative:</span>
                <select
                  aria-label="Active Initiative"
                  data-testid="shell-initiative-switcher"
                  value={initiativeId ?? ''}
                  onChange={(e) => handleInitiativeSwitch(e.target.value)}
                  className="rounded bg-slate-800 border border-slate-700 px-2 py-1 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
                >
                  <option value="">All / None</option>
                  {initiatives.map((init) => (
                    <option key={init.id} value={init.id}>
                      {init.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {productId ? (
              isReadOnly ? (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30 font-semibold">
                  {product?.isLegacy ? 'LEGACY READ-ONLY' : 'ARCHIVED READ-ONLY'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-semibold">
                  ACTIVE
                </span>
              )
            ) : (
              <span className="text-amber-300">No Active Product Selected</span>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <nav
              aria-label="Founder workflow navigation"
              className="flex items-center gap-1.5 flex-wrap"
            >
              {primaryNavItems.map((item) => {
                const isActive = currentView === item.view;
                return (
                  <Link
                    key={item.view}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-2.5 py-1 rounded transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 ${
                      isActive
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <span className="text-slate-600 mx-1" aria-hidden="true">
                |
              </span>
              <span className="text-[11px] text-slate-400 uppercase tracking-wider">Detail:</span>
              {contextualNavItems.map((item) => {
                const isActive = currentView === item.view;
                return (
                  <Link
                    key={item.view}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`px-2 py-1 rounded transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 ${
                      isActive
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <UiModeToggle activeMode="advanced" onSelectMode={handleUiModeSelect} tone="dark" />
            <ActorIdentity actorId={actorId} />
          </div>
        </div>
      </header>

      {(!hideStatusBanner || scopeError) && (
        <>
          <WorkflowStatusBanner
            status={scopeError ? undefined : workflowStatus}
            loading={statusLoading}
            scopeError={scopeError}
            onClearScope={clearPersistedFounderScope}
          />
          {!hideStatusBanner && productId && !scopeError && workflowStatus && (
            <JobRecoveryDrawer
              productId={productId}
              initiativeId={initiativeId ?? workflowStatus.initiativeId}
              selectedJobId={jobId}
              jobs={workflowStatus.activeJobs}
              onSelectJobId={handleSelectJobId}
              onRecovered={() => void loadShellData()}
            />
          )}
        </>
      )}

      <main id="main-content" className="flex-1">
        {scopeError ? null : children}
      </main>
    </div>
  );
}
