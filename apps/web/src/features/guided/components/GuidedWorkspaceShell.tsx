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
import { getFounderWorkflowStatus } from '../../workflow/api/workflowStatusApi';
import { UiModeToggle } from '../../workflow/components/UiModeToggle';
import {
  buildAdvancedUrlFromGuidedStep,
  buildScopedWorkflowUrl,
  parseGuidedStepParam,
  type GuidedStepParam,
  type ScopedWorkflowParams
} from '../../workflow/routes';
import {
  clearPersistedFounderScope,
  loadPersistedFounderScope,
  savePersistedFounderScope
} from '../../workflow/sessionState';
import { useUiMode, type UiMode } from '../../workflow/UiModeContext';
import { deriveGuidedStepState } from '../state/guidedSteps';
import { GuidedStep1UploadSetup } from './GuidedStep1UploadSetup';
import { GuidedStep2ClarifyApprove } from './GuidedStep2ClarifyApprove';
import { GuidedStep3ScopeDesign } from './GuidedStep3ScopeDesign';
import { GuidedStepper } from './GuidedStepper';
import { GuidedStepPlaceholder } from './GuidedStepPlaceholder';

export interface GuidedWorkspaceShellProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly candidateId?: string;
  readonly jobId?: string;
  readonly baselineId?: string;
  readonly initialStep?: string;
  readonly actorId?: string;
}

export function GuidedWorkspaceShell({
  productId,
  initiativeId,
  sessionId,
  candidateId,
  jobId,
  baselineId,
  initialStep,
  actorId
}: GuidedWorkspaceShellProps) {
  const router = useRouter();
  const { setUiMode } = useUiMode();

  const parsedInitialStep = parseGuidedStepParam(initialStep);
  const [activeProductId, setActiveProductId] = useState<string | undefined>(productId);
  const [products, setProducts] = useState<readonly ProductDto[]>([]);
  const [initiatives, setInitiatives] = useState<readonly InitiativeDto[]>([]);
  const [workflowStatus, setWorkflowStatus] = useState<
    FounderWorkflowStatusResponseDto | undefined
  >(undefined);
  const [loading, setLoading] = useState(false);
  const [scopeError, setScopeError] = useState<string | undefined>(undefined);
  const [selectedStep, setSelectedStep] = useState<GuidedStepParam | undefined>(parsedInitialStep);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    setActiveProductId(productId ?? loadPersistedFounderScope()?.productId);
  }, [productId]);

  useEffect(() => {
    setSelectedStep(parseGuidedStepParam(initialStep));
  }, [initialStep]);

  const loadGuidedData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const listRes = await listProducts({ includeArchived: true, includeLegacy: true });
      if (seq !== loadSeqRef.current) return;
      setProducts(listRes.products);
    } catch {
      // Non-fatal for product switcher list
    }

    if (seq !== loadSeqRef.current) return;

    if (!activeProductId) {
      setInitiatives([]);
      setWorkflowStatus(undefined);
      setScopeError(undefined);
      return;
    }

    setLoading(true);
    setScopeError(undefined);
    try {
      const [detail, status] = await Promise.all([
        getProductDetail(activeProductId),
        getFounderWorkflowStatus({
          productId: activeProductId,
          initiativeId,
          candidateId,
          sessionId
        })
      ]);
      if (seq !== loadSeqRef.current) return;
      setInitiatives(detail.initiatives);
      setWorkflowStatus(status);
      savePersistedFounderScope({
        productId: activeProductId,
        initiativeId: status.initiativeId ?? initiativeId,
        candidateId: candidateId ?? status.epicDelivery.candidateId,
        sessionId: sessionId ?? status.discoveryRoadmap.latestSessionId,
        jobId
      });
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      const message =
        err instanceof Error ? err.message : 'Unable to load workspace status for this product.';
      setScopeError(message);
      setWorkflowStatus(undefined);
      clearPersistedFounderScope();
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeProductId, initiativeId, candidateId, sessionId, jobId]);

  useEffect(() => {
    void loadGuidedData();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadGuidedData]);

  const guidedState = deriveGuidedStepState(scopeError ? undefined : workflowStatus);
  const effectiveStep: GuidedStepParam = selectedStep ?? guidedState.recommendedStep;
  const activeStepState =
    guidedState.steps.find((s) => s.step === effectiveStep) ?? guidedState.steps[0];

  const scopedParams: ScopedWorkflowParams = {
    productId: activeProductId,
    initiativeId: initiativeId ?? workflowStatus?.initiativeId,
    sessionId: sessionId ?? workflowStatus?.discoveryRoadmap.latestSessionId,
    candidateId: candidateId ?? workflowStatus?.epicDelivery.candidateId,
    jobId,
    baselineId
  };

  function handleSelectStep(step: GuidedStepParam) {
    setSelectedStep(step);
    router.push(
      buildScopedWorkflowUrl('/guided', {
        ...scopedParams,
        step
      })
    );
  }

  function handleProductSwitch(nextProductId: string) {
    if (!nextProductId) {
      clearPersistedFounderScope();
      setActiveProductId(undefined);
      router.push('/guided');
      return;
    }
    savePersistedFounderScope({ productId: nextProductId });
    router.push(
      buildScopedWorkflowUrl('/guided', {
        productId: nextProductId,
        step: effectiveStep
      })
    );
  }

  function handleInitiativeSwitch(nextInitiativeId: string) {
    if (!activeProductId) return;
    const nextParams: ScopedWorkflowParams = {
      productId: activeProductId,
      initiativeId: nextInitiativeId || undefined,
      step: effectiveStep
    };
    savePersistedFounderScope({
      productId: activeProductId,
      initiativeId: nextInitiativeId || undefined
    });
    router.push(buildScopedWorkflowUrl('/guided', nextParams));
  }

  function handleQuickStartSelect(nextProductId: string, nextInitiativeId?: string) {
    savePersistedFounderScope({
      productId: nextProductId,
      initiativeId: nextInitiativeId
    });
    setActiveProductId(nextProductId);
    router.push(
      buildScopedWorkflowUrl('/guided', {
        productId: nextProductId,
        initiativeId: nextInitiativeId,
        step: '1'
      })
    );
  }

  function navigateGuidedStep(
    step: GuidedStepParam,
    overrides: Partial<ScopedWorkflowParams> = {},
    clearPreviousScope = false
  ) {
    setSelectedStep(step);
    const base = clearPreviousScope ? { productId: activeProductId } : scopedParams;
    const nextScope: ScopedWorkflowParams = { ...base, ...overrides };
    savePersistedFounderScope({
      productId: nextScope.productId,
      initiativeId: nextScope.initiativeId,
      candidateId: nextScope.candidateId,
      sessionId: nextScope.sessionId,
      jobId: nextScope.jobId
    });
    router.push(buildScopedWorkflowUrl('/guided', { ...nextScope, step }));
  }

  function handleAdvanceToStep2(nextSessionId: string, nextJobId?: string) {
    navigateGuidedStep('2', { sessionId: nextSessionId, jobId: nextJobId });
  }

  function handleAdvanceToStep3(nextBaselineId?: string) {
    navigateGuidedStep('3', nextBaselineId ? { baselineId: nextBaselineId } : {});
  }

  function handleStep3ScopeSelected(nextInitiativeId: string, nextCandidateId?: string) {
    const switched = nextInitiativeId !== scopedParams.initiativeId;
    navigateGuidedStep(
      '3',
      { initiativeId: nextInitiativeId, candidateId: nextCandidateId },
      switched
    );
  }

  function handleAdvanceToStep4(nextCandidateId: string, nextInitiativeId?: string) {
    navigateGuidedStep('4', {
      initiativeId: nextInitiativeId ?? scopedParams.initiativeId,
      candidateId: nextCandidateId
    });
  }

  function handleUiModeSelect(nextMode: UiMode) {
    setUiMode(nextMode);
    if (nextMode === 'advanced') {
      router.push(buildAdvancedUrlFromGuidedStep(effectiveStep, scopedParams));
    }
  }

  const nextAction = guidedState.nextActionSummary;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <a
        href="#guided-main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded focus:bg-indigo-700 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <header className="bg-slate-900 text-slate-100 px-4 sm:px-6 py-3 text-xs">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href={buildScopedWorkflowUrl('/guided', {
                productId: activeProductId,
                initiativeId
              })}
              className="font-semibold text-sm text-indigo-300 hover:text-indigo-200 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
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
                data-testid="guided-product-switcher"
                value={activeProductId ?? ''}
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

            {activeProductId && (
              <label className="flex items-center gap-1.5">
                <span className="text-slate-400">Initiative:</span>
                <select
                  aria-label="Active Initiative"
                  data-testid="guided-initiative-switcher"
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
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <UiModeToggle activeMode="basic" onSelectMode={handleUiModeSelect} tone="dark" />
            <ActorIdentity actorId={actorId} />
          </div>
        </div>
      </header>

      <main
        id="guided-main-content"
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Guided Workspace</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Follow each step in order to go from product idea to GitHub-ready stories.
            </p>
          </div>
          {loading && (
            <span className="text-xs text-slate-500" aria-live="polite">
              Refreshing progress…
            </span>
          )}
        </div>

        {scopeError && (
          <section
            role="alert"
            data-testid="guided-scope-error"
            className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-900 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-sm font-semibold">Unable to load selected product</p>
              <p className="text-xs mt-1">{scopeError}</p>
            </div>
            <Link
              href="/guided"
              onClick={() => {
                clearPersistedFounderScope();
                setActiveProductId(undefined);
              }}
              className="px-3 py-1.5 rounded bg-rose-700 text-white text-xs font-medium hover:bg-rose-800"
            >
              Reset Selection
            </Link>
          </section>
        )}

        <GuidedStepper
          steps={guidedState.steps}
          activeStep={effectiveStep}
          onSelectStep={handleSelectStep}
        />

        <section
          data-testid="guided-next-action-card"
          aria-label="What's Needed Next"
          className={`rounded-xl border p-5 shadow-xs flex flex-wrap items-center justify-between gap-4 ${
            nextAction.isAttentionRequired
              ? 'border-amber-300 bg-amber-50'
              : 'border-indigo-200 bg-indigo-50/70'
          }`}
        >
          <div className="space-y-1 max-w-2xl">
            <p
              className={`text-xs font-semibold uppercase tracking-wider ${
                nextAction.isAttentionRequired ? 'text-amber-800' : 'text-indigo-700'
              }`}
            >
              What&apos;s Needed Next
            </p>
            <h2 className="text-base font-bold text-slate-900">{nextAction.title}</h2>
            <p className="text-sm text-slate-700">{nextAction.description}</p>
          </div>
          {nextAction.targetStep !== effectiveStep && (
            <button
              type="button"
              data-testid="guided-next-action-cta"
              onClick={() => handleSelectStep(nextAction.targetStep)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 shrink-0 ${
                nextAction.isAttentionRequired
                  ? 'bg-amber-600 hover:bg-amber-700 focus-visible:outline-amber-600'
                  : 'bg-indigo-600 hover:bg-indigo-700 focus-visible:outline-indigo-600'
              }`}
            >
              {nextAction.ctaLabel}
            </button>
          )}
        </section>

        {effectiveStep === '1' ? (
          <GuidedStep1UploadSetup
            key={`${activeProductId ?? 'none'}:${scopedParams.initiativeId ?? 'none'}`}
            productId={activeProductId}
            initiativeId={scopedParams.initiativeId}
            products={products}
            initiatives={initiatives}
            workflowStatus={workflowStatus}
            onProjectSelected={handleQuickStartSelect}
            onSetupChanged={loadGuidedData}
            onAdvanceToStep2={handleAdvanceToStep2}
            onSwitchToAdvanced={() => setUiMode('advanced')}
          />
        ) : effectiveStep === '2' ? (
          <GuidedStep2ClarifyApprove
            key={`${activeProductId ?? 'none'}:${scopedParams.initiativeId ?? 'none'}:${scopedParams.sessionId ?? 'none'}`}
            productId={activeProductId}
            initiativeId={scopedParams.initiativeId}
            sessionId={scopedParams.sessionId}
            baselineId={scopedParams.baselineId}
            actorId={actorId}
            products={products}
            workflowStatus={workflowStatus}
            onStateChanged={loadGuidedData}
            onAdvanceToStep3={handleAdvanceToStep3}
            onSwitchToAdvanced={() => setUiMode('advanced')}
          />
        ) : effectiveStep === '3' ? (
          <GuidedStep3ScopeDesign
            key={`${activeProductId ?? 'none'}:${scopedParams.initiativeId ?? 'none'}:${scopedParams.candidateId ?? 'none'}`}
            productId={activeProductId}
            initiativeId={scopedParams.initiativeId}
            sessionId={scopedParams.sessionId}
            candidateId={scopedParams.candidateId}
            baselineId={scopedParams.baselineId}
            products={products}
            initiatives={initiatives}
            workflowStatus={workflowStatus}
            onStateChanged={loadGuidedData}
            onScopeSelected={handleStep3ScopeSelected}
            onAdvanceToStep4={handleAdvanceToStep4}
            onSwitchToAdvanced={() => setUiMode('advanced')}
          />
        ) : (
          <GuidedStepPlaceholder
            stepState={activeStepState}
            scope={scopedParams}
            onSwitchToAdvanced={() => setUiMode('advanced')}
          />
        )}
      </main>
    </div>
  );
}
