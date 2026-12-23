import { useState } from 'react';
import type {
  ArchitectureFoundationExportBundleDto,
  ArchitectureFoundationReadinessReportDto,
  ArchitectureFoundationStalenessReportDto,
  EpicArchitectureFoundationRevisionDto,
  EpicCompilationReadinessReportDto,
  GreenfieldSeedEvidenceDto
} from '@solutions-studio/contracts';
import {
  approveEpicArchitectureFoundation,
  compileEpicArchitectureFoundation,
  exportEpicArchitectureFoundationMarkdown
} from '../api/epicCompilationApi';

export interface ArchitectureFoundationPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly candidateReadiness: EpicCompilationReadinessReportDto;
  readonly latestFoundation?: EpicArchitectureFoundationRevisionDto;
  readonly readiness?: ArchitectureFoundationReadinessReportDto;
  readonly staleness?: ArchitectureFoundationStalenessReportDto;
  readonly latestSeedEvidence?: GreenfieldSeedEvidenceDto;
  readonly onUpdated: () => void;
}

export function ArchitectureFoundationPanel({
  productId,
  initiativeId,
  candidateId,
  candidateReadiness,
  latestFoundation,
  readiness,
  staleness,
  latestSeedEvidence,
  onUpdated
}: ArchitectureFoundationPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rationale, setRationale] = useState('');
  const [exportBundle, setExportBundle] = useState<ArchitectureFoundationExportBundleDto | null>(
    null
  );

  const handleCompile = async (forceRecompile = false) => {
    setBusy(true);
    setError(null);
    try {
      await compileEpicArchitectureFoundation(productId, initiativeId, candidateId, {
        forceRecompile
      });
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compile architecture foundation');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!latestFoundation || !rationale.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await approveEpicArchitectureFoundation(
        productId,
        initiativeId,
        candidateId,
        latestFoundation.id,
        { rationale: rationale.trim() }
      );
      setRationale('');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve architecture foundation');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    if (!latestFoundation) return;
    setBusy(true);
    setError(null);
    try {
      const bundle = await exportEpicArchitectureFoundationMarkdown(
        productId,
        initiativeId,
        candidateId,
        latestFoundation.id
      );
      setExportBundle(bundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export foundation markdown');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="p-4 rounded-lg bg-white border border-slate-200 space-y-4"
      data-testid="architecture-foundation-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Architecture Foundation &amp; Bootstrap Specification
          </h3>
          <p className="text-xs text-slate-600">
            {latestFoundation
              ? `Rev ${latestFoundation.revisionNumber} • ${latestFoundation.planningMode} • ${latestFoundation.modelingProfile} • ${latestFoundation.status}`
              : 'Not yet compiled'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCompile(Boolean(latestFoundation))}
            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {latestFoundation ? 'Recompile Foundation' : 'Compile Foundation'}
          </button>
          {latestFoundation && (
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="px-3 py-1.5 rounded border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              Export Portable Markdown
            </button>
          )}
        </div>
      </div>

      {(candidateReadiness.isPlanningOnly ||
        latestFoundation?.planningMode === 'greenfield-foundation') && (
        <div
          className="p-2.5 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900"
          data-testid="foundation-planning-only-banner"
        >
          <strong>PLANNING-ONLY — NOT EXECUTION-READY:</strong> Target repository seed evidence and
          pre-admission gates are not yet verified. Export and SDLC admission remain blocked.
        </div>
      )}

      {error && (
        <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {latestFoundation && (
        <div className="space-y-4 text-xs text-slate-700">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3 rounded border border-slate-200">
            <div>
              <span className="font-semibold">Policy Ref:</span>{' '}
              <code>{latestFoundation.pinnedInputs.policyRevisionId}</code>
            </div>
            <div>
              <span className="font-semibold">Content Digest:</span>{' '}
              <code>{latestFoundation.foundationContentDigest.slice(0, 16)}…</code>
            </div>
            <div>
              <span className="font-semibold">Domain Model Digest:</span>{' '}
              <code>{latestFoundation.domainModelDigest.slice(0, 16)}…</code>
            </div>
            <div>
              <span className="font-semibold">ADR Bundle Digest:</span>{' '}
              <code>{latestFoundation.adrBundleDigest.slice(0, 16)}…</code>
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-1">Sizing Rationale</h4>
            <p>{latestFoundation.modelingSizingRationale}</p>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-1">
              Bounded Contexts ({latestFoundation.boundedContexts.length}) &amp; Domain Invariants (
              {latestFoundation.domainModel.invariants.length})
            </h4>
            <ul className="list-disc pl-5 space-y-1">
              {latestFoundation.boundedContexts.map((ctx) => (
                <li key={ctx.contextKey}>
                  <strong>{ctx.name}</strong> (<code>{ctx.contextKey}</code>): {ctx.responsibility}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3 rounded border border-amber-200 bg-amber-50/40">
              <h4 className="font-semibold text-slate-900 mb-1">
                Operator Pre-Admission Checklist (Manual Outside Studio)
              </h4>
              {latestFoundation.bootstrapSpecification.applicable ? (
                <ol className="list-decimal pl-5 space-y-1">
                  {latestFoundation.bootstrapSpecification.checklistItems.map((item) => (
                    <li key={item.stepId}>
                      <strong>{item.title}</strong> — {item.verificationExpectation}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>{latestFoundation.bootstrapSpecification.notApplicableRationale}</p>
              )}
            </div>

            <div className="p-3 rounded border border-emerald-200 bg-emerald-50/40">
              <h4 className="font-semibold text-slate-900 mb-1">
                Executable Foundation Stories (Post-Seed Only)
              </h4>
              <ul className="list-disc pl-5 space-y-1">
                {latestFoundation.foundationWorkPlan.executableFoundationStories.map((story) => (
                  <li key={story.storyKey}>
                    <strong>{story.title}</strong> (<code>{story.storyKey}</code>)
                    {story.prerequisites.length > 0 && (
                      <span> — prereqs: {story.prerequisites.join(', ')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {latestSeedEvidence && (
            <div className="p-3 rounded border border-emerald-200 bg-emerald-50 text-emerald-900">
              <strong>Verified Seed Evidence:</strong> <code>{latestSeedEvidence.id}</code> @{' '}
              <code>{latestSeedEvidence.observedFacts.commitSha.slice(0, 12)}</code> (
              {latestSeedEvidence.gateRunEvidence.test.executedTestCount} tests passed)
            </div>
          )}

          {staleness?.isStale && (
            <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-900">
              <strong>Foundation Stale:</strong>{' '}
              {staleness.reasons.map((r) => r.message).join('; ')}
            </div>
          )}

          {latestFoundation.status !== 'APPROVED' && (
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200">
              <input
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Founder approval rationale..."
                className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
              />
              <button
                type="button"
                disabled={busy || !rationale.trim() || readiness?.isReadyForApproval === false}
                onClick={handleApprove}
                className="px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                Approve Foundation
              </button>
            </div>
          )}

          {exportBundle && (
            <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-2">
              <div className="font-semibold text-slate-900">
                Portable Markdown Export ({exportBundle.files.length} files)
              </div>
              {exportBundle.files.map((f) => (
                <details key={f.path} className="bg-white p-2 rounded border border-slate-200">
                  <summary className="cursor-pointer font-mono text-xs">{f.path}</summary>
                  <pre className="mt-2 whitespace-pre-wrap text-[11px] text-slate-700">
                    {f.content}
                  </pre>
                </details>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
