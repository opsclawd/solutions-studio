'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ConditionalArtifactKindDto,
  ConditionalArtifactPlanLiveReportDto,
  EpicConditionalArtifactPlanRevisionDto,
  HydratedConditionalArtifactContentDto,
  ProjectionRecordDto
} from '@solutions-studio/contracts';
import { PrototypeViewer } from '../../review/components/PrototypeViewer';
import {
  applyArtifactApplicabilityOverride,
  approveEpicConditionalArtifactPlan,
  compileEpicConditionalArtifacts,
  getEpicConditionalArtifactPlan
} from '../api/epicCompilationApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';

export interface ConditionalArtifactsPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly latestPlan?: EpicConditionalArtifactPlanRevisionDto;
  readonly liveReport?: ConditionalArtifactPlanLiveReportDto;
  readonly onUpdated?: () => void;
}

const ARTIFACT_LABELS: Record<ConditionalArtifactKindDto, string> = {
  'process-diagram': 'Process Diagram (Mermaid)',
  'state-diagram': 'State Diagram (Mermaid)',
  prototype: 'Interactive Prototype (TSX Sandbox)',
  'sql-schema': 'SQL Schema / ERD (PostgreSQL)',
  openapi: 'OpenAPI Specification'
};

const APPLICABILITY_BADGES: Record<string, string> = {
  applicable: 'bg-blue-100 text-blue-800 border-blue-300',
  skipped: 'bg-slate-100 text-slate-700 border-slate-300',
  'satisfied-by-external-design': 'bg-indigo-100 text-indigo-800 border-indigo-300'
};

const STATUS_BADGES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-300',
  PENDING_DECISIONS: 'bg-amber-100 text-amber-800 border-amber-300',
  READY_FOR_APPROVAL: 'bg-blue-100 text-blue-800 border-blue-300',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  STALE: 'bg-orange-100 text-orange-800 border-orange-300',
  SUPERSEDED: 'bg-slate-100 text-slate-500 border-slate-200'
};

export function ConditionalArtifactsPanel({
  productId,
  initiativeId,
  candidateId,
  latestPlan: initialPlan,
  liveReport: initialLiveReport,
  onUpdated
}: ConditionalArtifactsPanelProps) {
  const [plan, setPlan] = useState<EpicConditionalArtifactPlanRevisionDto | undefined>(initialPlan);
  const [liveReport, setLiveReport] = useState<ConditionalArtifactPlanLiveReportDto | undefined>(
    initialLiveReport
  );
  const [hydratedArtifacts, setHydratedArtifacts] = useState<
    readonly HydratedConditionalArtifactContentDto[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedKind, setExpandedKind] = useState<ConditionalArtifactKindDto | null>(null);
  const asyncOp = useAsyncOperationState();

  // Founder override state
  const [overrideKind, setOverrideKind] = useState<ConditionalArtifactKindDto>('sql-schema');
  const [overrideDecision, setOverrideDecision] = useState<'include' | 'skip'>('include');
  const [overrideRationale, setOverrideRationale] = useState('');

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getEpicConditionalArtifactPlan(productId, initiativeId, candidateId);
      setPlan(res.latestRevision);
      setLiveReport(res.liveReport);
      setHydratedArtifacts(res.hydratedArtifacts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conditional artifact plan');
    } finally {
      setLoading(false);
    }
  }, [productId, initiativeId, candidateId]);

  useEffect(() => {
    setPlan(initialPlan);
    setLiveReport(initialLiveReport);
  }, [initialPlan, initialLiveReport]);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  const hydratedByKind = useMemo(() => {
    const map = new Map<ConditionalArtifactKindDto, HydratedConditionalArtifactContentDto>();
    for (const item of hydratedArtifacts) {
      map.set(item.artifactKind, item);
    }
    return map;
  }, [hydratedArtifacts]);

  const handleCompile = async (forceRecompile = false) => {
    setBusyAction('compile');
    setError(null);
    try {
      const res = await asyncOp.execute(
        'Compiling conditional validated artifacts...',
        ({ onTick, signal }) =>
          compileEpicConditionalArtifacts(
            productId,
            initiativeId,
            candidateId,
            { forceRecompile },
            { onTick, signal }
          )
      );
      setPlan(res.planRevision);
      setLiveReport(res.liveReport);
      setHydratedArtifacts(res.hydratedArtifacts ?? []);
      onUpdated?.();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to compile conditional artifacts');
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplyOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideRationale.trim()) {
      setError('Founder override requires a non-empty rationale.');
      return;
    }
    setBusyAction('override');
    setError(null);
    try {
      const res = await applyArtifactApplicabilityOverride(productId, initiativeId, candidateId, {
        artifactKind: overrideKind,
        decision: overrideDecision,
        rationale: overrideRationale.trim()
      });
      setPlan(res.planRevision);
      setLiveReport(res.liveReport);
      setHydratedArtifacts(res.hydratedArtifacts ?? []);
      setOverrideRationale('');
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply founder override');
    } finally {
      setBusyAction(null);
    }
  };

  const handleApprove = async () => {
    if (!plan) return;
    setBusyAction('approve');
    setError(null);
    try {
      const res = await approveEpicConditionalArtifactPlan(
        productId,
        initiativeId,
        candidateId,
        plan.id,
        {}
      );
      setPlan(res.planRevision);
      setLiveReport(res.liveReport);
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve conditional artifact plan');
    } finally {
      setBusyAction(null);
    }
  };

  const prototypeEntry = plan?.entries.find((e) => e.artifactKind === 'prototype');
  const hydratedPrototype = hydratedByKind.get('prototype');
  const prototypeProjectionDto: ProjectionRecordDto | undefined = useMemo(() => {
    if (
      !plan ||
      !prototypeEntry ||
      prototypeEntry.applicability !== 'applicable' ||
      prototypeEntry.generatedArtifact?.validationStatus !== 'valid' ||
      !prototypeEntry.generatedArtifact.projectionId ||
      !hydratedPrototype
    ) {
      return undefined;
    }
    const gen = prototypeEntry.generatedArtifact;
    const projectionId = gen.projectionId;
    if (!projectionId) {
      return undefined;
    }
    return {
      id: projectionId,
      baselineId: gen.declaredBaselineId ?? plan.pinnedInputs.approvedBaselineId,
      requirementRevisionIds: [...(gen.declaredRequirementRevisionIds ?? [])],
      artifactType: 'prototype',
      content: hydratedPrototype.content,
      createdAt: hydratedPrototype.createdAt,
      metadata: {
        baselineId: gen.declaredBaselineId ?? plan.pinnedInputs.approvedBaselineId,
        requirementRevisionIds: [...(gen.declaredRequirementRevisionIds ?? [])],
        artifactType: 'prototype',
        declaredProvenance: {
          baselineId: gen.declaredBaselineId ?? plan.pinnedInputs.approvedBaselineId,
          requirementRevisionIds: [...(gen.declaredRequirementRevisionIds ?? [])],
          ...(gen.declaredPolicyConstraintRevisionIds
            ? {
                policyConstraintRevisionIds: [...gen.declaredPolicyConstraintRevisionIds]
              }
            : {}),
          ...(gen.declaredEngineeringDecisionIds
            ? { engineeringDecisionIds: [...gen.declaredEngineeringDecisionIds] }
            : {})
        },
        configuredExecution: {
          provider: 'epic-conditional-artifacts',
          artifactType: 'prototype'
        },
        measuredVerification: {
          repairsNeeded: gen.repairsNeeded,
          attemptCount: gen.attemptCount,
          contentHash: gen.contentHash ?? hydratedPrototype.contentHash,
          verifiedAt: hydratedPrototype.createdAt
        }
      }
    };
  }, [plan, prototypeEntry, hydratedPrototype]);

  const canApprove =
    Boolean(plan) &&
    plan?.status === 'READY_FOR_APPROVAL' &&
    !liveReport?.isStale &&
    (liveReport?.readinessBlockerMessages.length ?? 0) === 0;

  return (
    <section
      data-testid="conditional-artifacts-panel"
      className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Conditional Validated Artifacts &amp; Design Discoveries
          </h3>
          <p className="text-xs text-slate-600">
            Generates only applicable optional artifacts from pinned baseline &amp; design
            revisions; skips non-applicable artifacts with rationale.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {plan && (
            <span
              data-testid="conditional-artifacts-status-badge"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                STATUS_BADGES[plan.status] ?? 'bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              {plan.status} (v{plan.revisionNumber})
            </span>
          )}
          <button
            type="button"
            data-testid="compile-conditional-artifacts-btn"
            disabled={busyAction !== null}
            onClick={() => void handleCompile(Boolean(plan))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busyAction === 'compile'
              ? 'Compiling...'
              : plan
                ? 'Recompile Plan'
                : 'Compile Conditional Artifacts'}
          </button>
          {plan && plan.status !== 'APPROVED' && (
            <button
              type="button"
              data-testid="approve-conditional-artifacts-btn"
              disabled={!canApprove || busyAction !== null}
              onClick={() => void handleApprove()}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyAction === 'approve' ? 'Approving...' : 'Approve Artifact Plan'}
            </button>
          )}
        </div>
      </div>

      <div className="mt-3">
        <AsyncOperationProgressBanner
          statusMessage={asyncOp.statusMessage}
          elapsedSeconds={asyncOp.elapsedSeconds}
        />
      </div>

      {error && (
        <div
          data-testid="conditional-artifacts-error"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      {loading && !plan && (
        <p className="mt-4 text-xs text-slate-500">Loading conditional artifact plan...</p>
      )}

      {!loading && !plan && (
        <p className="mt-4 text-xs text-slate-600">
          No conditional artifact plan compiled yet for this epic candidate.
        </p>
      )}

      {plan && (
        <div className="mt-4 space-y-5">
          {/* Staleness / Readiness Blockers */}
          {liveReport && (liveReport.isStale || liveReport.readinessBlockerMessages.length > 0) && (
            <div
              data-testid="conditional-artifacts-blockers"
              className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <div className="font-semibold">
                {liveReport.isStale
                  ? 'Conditional artifact plan is STALE — recompile after reconciliation'
                  : 'Readiness Blockers (Fail-Closed)'}
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {liveReport.staleReasons.map((r, i) => (
                  <li key={`stale-${i}`}>{r}</li>
                ))}
                {liveReport.readinessBlockerMessages.map((b, i) => (
                  <li key={`blocker-${i}`}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Applicability Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table
              data-testid="conditional-artifacts-table"
              className="min-w-full divide-y divide-slate-200 text-left text-xs"
            >
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Artifact</th>
                  <th className="px-3 py-2 font-semibold">Applicability</th>
                  <th className="px-3 py-2 font-semibold">Rationale</th>
                  <th className="px-3 py-2 font-semibold">Validation / Provenance</th>
                  <th className="px-3 py-2 font-semibold">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {plan.entries.map((entry) => {
                  const hydrated = hydratedByKind.get(entry.artifactKind);
                  const isExpanded = expandedKind === entry.artifactKind;
                  return (
                    <React.Fragment key={entry.artifactKind}>
                      <tr data-testid={`artifact-row-${entry.artifactKind}`}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {ARTIFACT_LABELS[entry.artifactKind]}
                          <div className="text-[11px] font-normal text-slate-500">
                            Source: {entry.proposalSource}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            data-testid={`artifact-applicability-${entry.artifactKind}`}
                            className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              APPLICABILITY_BADGES[entry.applicability] ??
                              'bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            {entry.applicability}
                          </span>
                        </td>
                        <td className="max-w-md px-3 py-2 text-slate-700">
                          <span data-testid={`artifact-rationale-${entry.artifactKind}`}>
                            {entry.rationale}
                          </span>
                          {entry.founderOverride && (
                            <div className="mt-1 text-[11px] text-indigo-700">
                              Founder override ({entry.founderOverride.decision}):{' '}
                              {entry.founderOverride.rationale}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {entry.generatedArtifact ? (
                            <div className="space-y-0.5">
                              <span
                                data-testid={`artifact-validation-${entry.artifactKind}`}
                                className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                                  entry.generatedArtifact.validationStatus === 'valid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {entry.generatedArtifact.validationStatus} (
                                {entry.generatedArtifact.validatorType})
                              </span>
                              {entry.generatedArtifact.projectionId && (
                                <div className="font-mono text-[10px] text-slate-500">
                                  id: {entry.generatedArtifact.projectionId}
                                </div>
                              )}
                              {entry.generatedArtifact.validationErrors.length > 0 && (
                                <div className="text-[11px] text-rose-700">
                                  {entry.generatedArtifact.validationErrors.join('; ')}
                                </div>
                              )}
                            </div>
                          ) : entry.externalDesignSatisfaction ? (
                            <span className="font-mono text-[11px] text-indigo-700">
                              External Visual Intent (
                              {entry.externalDesignSatisfaction.contractStatus})
                            </span>
                          ) : (
                            <span className="text-slate-400">Skipped</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {hydrated && entry.artifactKind !== 'prototype' && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedKind(isExpanded ? null : entry.artifactKind)
                              }
                              className="text-xs font-medium text-blue-600 hover:underline"
                            >
                              {isExpanded ? 'Hide' : 'View'}
                            </button>
                          )}
                          {entry.artifactKind === 'prototype' &&
                            entry.applicability === 'applicable' &&
                            prototypeProjectionDto && (
                              <span className="text-[11px] text-emerald-700">Rendered below</span>
                            )}
                        </td>
                      </tr>
                      {isExpanded && hydrated && (
                        <tr>
                          <td colSpan={5} className="bg-slate-50 px-3 py-2">
                            <pre className="max-h-64 overflow-auto rounded bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                              {hydrated.content}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* External Visual Intent Satisfaction Card (no duplicative prototype) */}
          {prototypeEntry?.applicability === 'satisfied-by-external-design' &&
            prototypeEntry.externalDesignSatisfaction && (
              <div
                data-testid="external-design-satisfaction-card"
                className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950"
              >
                <div className="font-semibold text-indigo-900">
                  Visual Reference Satisfied by External Visual Intent Contract (Immutable Evidence)
                </div>
                <p className="mt-1 text-indigo-800">
                  No duplicative internal prototype was generated. External design remains immutable
                  evidence, not an authoritative business-logic projection.
                </p>
                <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <dt className="font-medium text-indigo-700">Contract Revision</dt>
                    <dd className="font-mono">
                      {prototypeEntry.externalDesignSatisfaction.visualIntentContractRevisionId}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-indigo-700">Contract Status</dt>
                    <dd className="font-mono">
                      {prototypeEntry.externalDesignSatisfaction.contractStatus}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-indigo-700">Covered Screens</dt>
                    <dd className="font-mono">
                      {prototypeEntry.externalDesignSatisfaction.coveredScreenIds.join(', ')}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

          {/* Embedded Isolated Prototype Sandbox (only when applicable & valid) */}
          {prototypeProjectionDto && (
            <div data-testid="conditional-prototype-sandbox-section" className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Validated Internal Prototype (Isolated Sandbox)
              </h4>
              <PrototypeViewer
                projection={prototypeProjectionDto}
                currentBaselineId={plan.pinnedInputs.approvedBaselineId}
              />
            </div>
          )}

          {/* Cross-Artifact Validation Summary */}
          <div
            data-testid="cross-artifact-validation-summary"
            className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-5"
          >
            {(
              [
                ['Schema ↔ OpenAPI', plan.crossArtifactValidation.schemaApiCrossValidation.status],
                [
                  'Shared Design Contracts',
                  plan.crossArtifactValidation.sharedDesignContractAlignment.status
                ],
                [
                  'External Design Refs',
                  plan.crossArtifactValidation.externalDesignReferenceValidation.status
                ],
                ['Prototype Security', plan.crossArtifactValidation.prototypeSecurityCheck.status],
                ['Gherkin Scenarios', plan.crossArtifactValidation.gherkinScenarioValidation.status]
              ] as const
            ).map(([label, status]) => (
              <div key={label} className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[11px] text-slate-500">{label}</div>
                <div
                  className={`mt-0.5 font-mono text-xs font-semibold ${
                    status === 'passed'
                      ? 'text-emerald-700'
                      : status === 'failed'
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  {status}
                </div>
              </div>
            ))}
          </div>

          {/* Routed Discoveries -> Decision Queue */}
          {plan.routedDiscoveries.length > 0 && (
            <div
              data-testid="routed-discoveries-banner"
              className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {plan.routedDiscoveries.length} Material Discovery/Conflict(s) Routed to Founder
                  Decision Queue
                </span>
                <a
                  href={`/decisions?productId=${encodeURIComponent(productId)}&initiativeId=${encodeURIComponent(initiativeId)}`}
                  data-testid="open-decision-queue-link"
                  className="font-semibold text-amber-900 underline hover:text-amber-700"
                >
                  Open Decision Queue →
                </a>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {plan.routedDiscoveries.map((d) => (
                  <li key={d.discoveryKey}>
                    <span className="font-mono text-[11px]">[{d.category}]</span> {d.summary} (
                    <span className="font-mono text-[10px]">{d.findingId}</span>)
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Founder Override Form */}
          <form
            data-testid="founder-override-form"
            onSubmit={(e) => void handleApplyOverride(e)}
            className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
          >
            <div className="font-semibold text-slate-800">
              Founder Applicability Override (creates new revision; never edits approved plans)
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-600">Artifact</span>
                <select
                  data-testid="override-artifact-select"
                  value={overrideKind}
                  onChange={(e) => setOverrideKind(e.target.value as ConditionalArtifactKindDto)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  {(Object.keys(ARTIFACT_LABELS) as ConditionalArtifactKindDto[]).map((k) => (
                    <option key={k} value={k}>
                      {ARTIFACT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-600">Decision</span>
                <select
                  data-testid="override-decision-select"
                  value={overrideDecision}
                  onChange={(e) => setOverrideDecision(e.target.value as 'include' | 'skip')}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="include">Include</option>
                  <option value="skip">Skip</option>
                </select>
              </label>
              <label className="flex min-w-[220px] flex-1 flex-col gap-1">
                <span className="text-[11px] text-slate-600">Rationale (required)</span>
                <input
                  type="text"
                  data-testid="override-rationale-input"
                  value={overrideRationale}
                  onChange={(e) => setOverrideRationale(e.target.value)}
                  placeholder="Why should this artifact be included or skipped?"
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </label>
              <button
                type="submit"
                data-testid="apply-override-btn"
                disabled={busyAction !== null || !overrideRationale.trim()}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-50"
              >
                {busyAction === 'override' ? 'Applying...' : 'Apply Override'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
