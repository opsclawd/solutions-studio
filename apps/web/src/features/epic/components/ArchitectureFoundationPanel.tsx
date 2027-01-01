import { useEffect, useState } from 'react';
import { createInstant } from '@solutions-studio/domain';
import type {
  ArchitectureFoundationExportBundleDto,
  ArchitectureFoundationReadinessReportDto,
  ArchitectureFoundationStalenessReportDto,
  EpicArchitectureFoundationRevisionDto,
  EpicCompilationReadinessReportDto,
  GreenfieldSeedEvidenceDto,
  RegisteredRepositoryDto,
  RepositoryContextSnapshotDto
} from '@solutions-studio/contracts';
import {
  getRepositorySnapshot,
  listRepositorySnapshots,
  refreshRepositorySnapshot
} from '../../products/api/repositorySnapshotsApi';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import {
  approveEpicArchitectureFoundation,
  compileEpicArchitectureFoundation,
  exportEpicArchitectureFoundationMarkdown,
  recordGreenfieldSeedEvidence,
  refreshAndResumeEpicCompilation
} from '../api/epicCompilationApi';

export interface ArchitectureFoundationPanelProps {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly candidateReadiness: EpicCompilationReadinessReportDto;
  readonly isGreenfieldPlanningOnly?: boolean;
  readonly latestFoundation?: EpicArchitectureFoundationRevisionDto;
  readonly readiness?: ArchitectureFoundationReadinessReportDto;
  readonly staleness?: ArchitectureFoundationStalenessReportDto;
  readonly latestSeedEvidence?: GreenfieldSeedEvidenceDto;
  readonly repositories?: readonly RegisteredRepositoryDto[];
  readonly onUpdated: () => void;
}

export function ArchitectureFoundationPanel({
  productId,
  initiativeId,
  candidateId,
  candidateReadiness,
  isGreenfieldPlanningOnly = false,
  latestFoundation,
  readiness,
  staleness,
  latestSeedEvidence,
  repositories = [],
  onUpdated
}: ArchitectureFoundationPanelProps) {
  const activeRepos = repositories.filter((r) => r.status === 'ACTIVE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const asyncOp = useAsyncOperationState();
  const [rationale, setRationale] = useState('');
  const [exportBundle, setExportBundle] = useState<ArchitectureFoundationExportBundleDto | null>(
    null
  );
  const [seedRepoId, setSeedRepoId] = useState<string>(activeRepos[0]?.id ?? '');
  const [executedTestCount, setExecutedTestCount] = useState<number>(1);
  const [ciRequiredCheckName, setCiRequiredCheckName] = useState('ci/verify');
  const [seedNotes, setSeedNotes] = useState('');
  const [buildCommand, setBuildCommand] = useState('pnpm build');
  const [buildPassed, setBuildPassed] = useState(false);
  const [lintCommand, setLintCommand] = useState('pnpm lint');
  const [lintPassed, setLintPassed] = useState(false);
  const [typecheckCommand, setTypecheckCommand] = useState('pnpm typecheck');
  const [typecheckPassed, setTypecheckPassed] = useState(false);
  const [testCommand, setTestCommand] = useState('pnpm test');
  const [testPassed, setTestPassed] = useState(false);
  const [boundaryCommand, setBoundaryCommand] = useState('pnpm boundaries');
  const [boundaryPassed, setBoundaryPassed] = useState(false);
  const [smokeCommand, setSmokeCommand] = useState('pnpm boundaries --smoke');
  const [deliberateViolationFailedAsExpected, setDeliberateViolationFailedAsExpected] =
    useState(false);
  const [restoredSeedPassed, setRestoredSeedPassed] = useState(false);
  const [ciWorkflowConfigured, setCiWorkflowConfigured] = useState(false);
  const [branchProtectionConfigured, setBranchProtectionConfigured] = useState(false);
  const [branchProtectionFreeTierAttested, setBranchProtectionFreeTierAttested] = useState(false);
  const [suggestedCiCheckNames, setSuggestedCiCheckNames] = useState<readonly string[]>([]);
  const [requiredSdlcLabelsPresent, setRequiredSdlcLabelsPresent] = useState(false);
  const [cleanWorkingTreeVerified, setCleanWorkingTreeVerified] = useState(false);
  const [repositoryRegisteredInSdlc, setRepositoryRegisteredInSdlc] = useState(false);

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

  const handleDownloadBootstrapChecklist = async () => {
    if (!latestFoundation) return;
    setBusy(true);
    setError(null);
    try {
      const bundle =
        exportBundle ??
        (await exportEpicArchitectureFoundationMarkdown(
          productId,
          initiativeId,
          candidateId,
          latestFoundation.id
        ));
      setExportBundle(bundle);
      const checklistFile =
        bundle.files.find((f) => f.path.includes('bootstrap')) ?? bundle.files[0];
      const content = checklistFile
        ? `${bundle.watermark}\n\n${checklistFile.content}`
        : `${bundle.watermark}\n\nNo bootstrap checklist file generated.`;
      const blob = new Blob([content], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'architecture-bootstrap-checklist.md';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to download planning-only bootstrap checklist'
      );
    } finally {
      setBusy(false);
    }
  };

  const resolvedSeedRepoId = seedRepoId || activeRepos[0]?.id || '';

  const extractSuggestedCheckNames = (
    snapshot: RepositoryContextSnapshotDto | undefined
  ): readonly string[] => {
    const workflows = snapshot?.manifest?.workspaceProfile?.ciWorkflows ?? [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const wf of workflows) {
      for (const name of wf.suggestedCheckNames ?? wf.jobNames ?? []) {
        if (name && !seen.has(name)) {
          seen.add(name);
          out.push(name);
        }
      }
    }
    return out;
  };

  useEffect(() => {
    if (!resolvedSeedRepoId) {
      setSuggestedCiCheckNames([]);
      return;
    }
    let cancelled = false;
    void listRepositorySnapshots(productId, resolvedSeedRepoId)
      .then(async (res) => {
        if (cancelled) return;
        const latestId = res.snapshots[0]?.id;
        if (!latestId) {
          setSuggestedCiCheckNames([]);
          return;
        }
        const detail = await getRepositorySnapshot(productId, resolvedSeedRepoId, latestId);
        if (cancelled) return;
        setSuggestedCiCheckNames(extractSuggestedCheckNames(detail.snapshot));
      })
      .catch(() => {
        if (!cancelled) {
          setSuggestedCiCheckNames([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [productId, resolvedSeedRepoId]);

  const handleRefreshTargetSnapshot = async () => {
    if (!resolvedSeedRepoId) {
      setError('Select an active registered repository before refreshing its snapshot.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await asyncOp.execute(
        'Capturing repository snapshot and running capability analysis...',
        ({ onTick, signal }) =>
          refreshRepositorySnapshot(productId, resolvedSeedRepoId, {}, undefined, {
            onTick,
            signal
          })
      );
      setSuggestedCiCheckNames(extractSuggestedCheckNames(res.snapshot));
      setNotice(
        `Refreshed snapshot '${res.snapshot.id}' (${res.snapshot.commitSha.slice(0, 12)}). You can now record operator seed evidence pinned to this snapshot.`
      );
      onUpdated();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to refresh target snapshot');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordSeedEvidence = async () => {
    if (!resolvedSeedRepoId) {
      setError('Select an active registered repository before recording seed evidence.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const now = createInstant(new Date().toISOString());
    try {
      await recordGreenfieldSeedEvidence(productId, initiativeId, candidateId, {
        repositoryId: resolvedSeedRepoId,
        gateRunEvidence: {
          build: {
            command: buildCommand.trim() || 'pnpm build',
            passed: buildPassed,
            executedAt: now,
            summary: buildPassed ? 'Build passed' : 'Build not confirmed'
          },
          lint: {
            command: lintCommand.trim() || 'pnpm lint',
            passed: lintPassed,
            executedAt: now,
            summary: lintPassed ? 'Lint passed' : 'Lint not confirmed'
          },
          typecheck: {
            command: typecheckCommand.trim() || 'pnpm typecheck',
            passed: typecheckPassed,
            executedAt: now,
            summary: typecheckPassed ? 'Typecheck passed' : 'Typecheck not confirmed'
          },
          test: {
            command: testCommand.trim() || 'pnpm test',
            passed: testPassed,
            executedAt: now,
            summary: testPassed ? `${executedTestCount} test(s) passed` : 'Tests not confirmed',
            executedTestCount
          },
          boundaryCheck: {
            command: boundaryCommand.trim() || 'pnpm boundaries',
            passed: boundaryPassed,
            executedAt: now,
            summary: boundaryPassed ? 'Boundaries passed' : 'Boundaries not confirmed'
          },
          boundaryViolationSmokeTest: {
            deliberateViolationCommand: smokeCommand.trim() || 'pnpm boundaries --smoke',
            deliberateViolationFailedAsExpected,
            restoredSeedPassed,
            summary:
              deliberateViolationFailedAsExpected && restoredSeedPassed
                ? 'Deliberate boundary violation failed as expected and restored seed passed'
                : 'Boundary smoke test not confirmed'
          }
        },
        ciWorkflowConfigured,
        ciRequiredCheckName: ciRequiredCheckName.trim() || 'ci/verify',
        branchProtectionConfigured,
        ...(branchProtectionConfigured
          ? { branchProtectionAttestationMode: 'configured' as const }
          : branchProtectionFreeTierAttested
            ? { branchProtectionAttestationMode: 'private-repo-free-tier-unavailable' as const }
            : {}),
        requiredSdlcLabelsPresent,
        cleanWorkingTreeVerified,
        repositoryRegisteredInSdlc,
        ...(seedNotes.trim() ? { notes: seedNotes.trim() } : {})
      });
      setNotice('Recorded verified greenfield seed evidence against the latest snapshot.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record greenfield seed evidence');
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionToRegisteredAndResume = async () => {
    if (!resolvedSeedRepoId) {
      setError('Select an active registered repository to transition to registered execution.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await refreshAndResumeEpicCompilation(productId, initiativeId, candidateId, {
        rationale: 'Operator verified seed evidence and transitioned to registered execution',
        transitionGreenfieldToRegistered: true,
        repositoryId: resolvedSeedRepoId
      });
      setNotice('Transitioned greenfield target to registered execution and resumed compilation.');
      onUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to transition greenfield target and resume'
      );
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
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Export Portable Markdown
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid="download-bootstrap-checklist-btn"
                onClick={() => void handleDownloadBootstrapChecklist()}
                className="px-3 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-900 text-xs font-medium hover:bg-amber-100 disabled:opacity-50"
              >
                Download Bootstrap Checklist (Planning-Only)
              </button>
            </>
          )}
        </div>
      </div>

      <AsyncOperationProgressBanner
        statusMessage={asyncOp.statusMessage}
        elapsedSeconds={asyncOp.elapsedSeconds}
      />

      {(candidateReadiness.isPlanningOnly ||
        isGreenfieldPlanningOnly ||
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
        <div
          role="alert"
          className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="p-2 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-800"
        >
          {notice}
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

      {latestSeedEvidence && (
        <div
          data-testid="verified-seed-evidence-banner"
          className="p-3 rounded border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 space-y-1"
        >
          <div>
            <strong>Verified Seed Evidence:</strong> <code>{latestSeedEvidence.id}</code> @{' '}
            <code>{latestSeedEvidence.observedFacts.commitSha.slice(0, 12)}</code> (
            {latestSeedEvidence.gateRunEvidence.test.executedTestCount} tests passed)
          </div>
          {latestSeedEvidence.operatorAttestation.branchProtectionAttestationMode ===
            'private-repo-free-tier-unavailable' && (
            <div className="text-[11px] text-amber-800">
              Branch protection: GitHub Free private repo (HTTP 403 — unavailable; operator attested
              manual merge-gate enforcement).
            </div>
          )}
        </div>
      )}

      <AsyncOperationProgressBanner
        statusMessage={asyncOp.statusMessage}
        elapsedSeconds={asyncOp.elapsedSeconds}
      />

      {(candidateReadiness.isPlanningOnly ||
        isGreenfieldPlanningOnly ||
        latestFoundation?.planningMode === 'greenfield-foundation') && (
        <details
          data-testid="greenfield-seed-onboarding"
          className="p-3 rounded border border-slate-200 bg-slate-50 space-y-3 text-xs text-slate-700"
        >
          <summary className="cursor-pointer font-semibold text-slate-900">
            Greenfield Operator Seed Onboarding (Manual Outside Studio)
          </summary>
          <p className="text-[11px] text-slate-600">
            Studio never creates repositories or scaffolds code automatically. After seeding the
            repository externally, follow these steps in order: refreshing a repository snapshot
            mints a new snapshot ID and marks prior seed evidence stale until re-attested.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-700">Registered Repository</span>
              <select
                aria-label="Seed Target Repository"
                data-testid="seed-target-repo-select"
                value={resolvedSeedRepoId}
                onChange={(e) => setSeedRepoId(e.target.value)}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
              >
                <option value="">-- Select active repository --</option>
                {activeRepos.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.repositorySlug} ({repo.id})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-700">Executed Test Count (&gt; 0)</span>
              <input
                type="number"
                min={1}
                data-testid="seed-executed-test-count"
                value={executedTestCount}
                onChange={(e) => setExecutedTestCount(Math.max(1, Number(e.target.value) || 1))}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-700">CI Required Check Name</span>
              <input
                type="text"
                list="seed-ci-check-suggestions-list"
                data-testid="seed-ci-check-name"
                value={ciRequiredCheckName}
                onChange={(e) => setCiRequiredCheckName(e.target.value)}
                placeholder="e.g. verify or CI / verify"
                className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
              />
              {suggestedCiCheckNames.length > 0 && (
                <datalist id="seed-ci-check-suggestions-list">
                  {suggestedCiCheckNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              )}
              {suggestedCiCheckNames.length > 0 && (
                <div
                  data-testid="seed-ci-check-suggestions"
                  className="flex flex-wrap items-center gap-1 pt-0.5"
                >
                  <span className="text-[10px] text-slate-500">From workflow:</span>
                  {suggestedCiCheckNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setCiRequiredCheckName(name)}
                      className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] hover:bg-indigo-100"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white p-2.5 rounded border border-slate-200">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">Gate Run Confirmations</div>
              {(
                [
                  [
                    'Build gate passed',
                    buildCommand,
                    setBuildCommand,
                    buildPassed,
                    setBuildPassed,
                    'seed-gate-build'
                  ],
                  [
                    'Lint gate passed',
                    lintCommand,
                    setLintCommand,
                    lintPassed,
                    setLintPassed,
                    'seed-gate-lint'
                  ],
                  [
                    'Typecheck gate passed',
                    typecheckCommand,
                    setTypecheckCommand,
                    typecheckPassed,
                    setTypecheckPassed,
                    'seed-gate-typecheck'
                  ],
                  [
                    'Test gate passed',
                    testCommand,
                    setTestCommand,
                    testPassed,
                    setTestPassed,
                    'seed-gate-test'
                  ],
                  [
                    'Boundary check passed',
                    boundaryCommand,
                    setBoundaryCommand,
                    boundaryPassed,
                    setBoundaryPassed,
                    'seed-gate-boundaries'
                  ]
                ] as const
              ).map(([label, cmd, setCmd, checked, setChecked, testId]) => (
                <div key={testId} className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 min-w-[155px]">
                    <input
                      type="checkbox"
                      data-testid={`${testId}-passed`}
                      checked={checked}
                      onChange={(e) => setChecked(e.target.checked)}
                    />
                    <span>{label}</span>
                  </label>
                  <input
                    type="text"
                    aria-label={`${label} command`}
                    value={cmd}
                    onChange={(e) => setCmd(e.target.value)}
                    className="flex-1 px-2 py-0.5 rounded border border-slate-300 font-mono text-[11px]"
                  />
                </div>
              ))}
              <div className="pt-1 space-y-1 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-slate-700 min-w-[155px]">Smoke-test command</span>
                  <input
                    type="text"
                    aria-label="Boundary violation smoke-test command"
                    value={smokeCommand}
                    onChange={(e) => setSmokeCommand(e.target.value)}
                    className="flex-1 px-2 py-0.5 rounded border border-slate-300 font-mono text-[11px]"
                  />
                </div>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    data-testid="seed-smoke-violation-failed"
                    checked={deliberateViolationFailedAsExpected}
                    onChange={(e) => setDeliberateViolationFailedAsExpected(e.target.checked)}
                  />
                  <span>Deliberate boundary violation failed as expected</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    data-testid="seed-smoke-restored-passed"
                    checked={restoredSeedPassed}
                    onChange={(e) => setRestoredSeedPassed(e.target.checked)}
                  />
                  <span>Restored seed passed after smoke test</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">
                Repository &amp; Governance Attestations
              </div>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  data-testid="seed-ci-workflow-configured"
                  checked={ciWorkflowConfigured}
                  onChange={(e) => setCiWorkflowConfigured(e.target.checked)}
                />
                <span>CI workflow configured</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  data-testid="seed-branch-protection-configured"
                  checked={branchProtectionConfigured}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBranchProtectionConfigured(checked);
                    if (checked) {
                      setBranchProtectionFreeTierAttested(false);
                    }
                  }}
                />
                <span>Branch protection configured</span>
              </label>
              <label className="flex items-start gap-1.5 text-[11px] text-slate-700">
                <input
                  type="checkbox"
                  data-testid="seed-branch-protection-free-tier-attestation"
                  checked={branchProtectionFreeTierAttested}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBranchProtectionFreeTierAttested(checked);
                    if (checked) {
                      setBranchProtectionConfigured(false);
                    }
                  }}
                  className="mt-0.5"
                />
                <span>
                  GitHub Free private repo (HTTP 403 — branch protection unavailable; operator
                  attests manual merge-gate enforcement)
                </span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  data-testid="seed-sdlc-labels-present"
                  checked={requiredSdlcLabelsPresent}
                  onChange={(e) => setRequiredSdlcLabelsPresent(e.target.checked)}
                />
                <span>Required SDLC labels present</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  data-testid="seed-clean-tree-verified"
                  checked={cleanWorkingTreeVerified}
                  onChange={(e) => setCleanWorkingTreeVerified(e.target.checked)}
                />
                <span>Clean working tree verified</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  data-testid="seed-repo-registered-sdlc"
                  checked={repositoryRegisteredInSdlc}
                  onChange={(e) => setRepositoryRegisteredInSdlc(e.target.checked)}
                />
                <span>Repository registered in SDLC</span>
              </label>
            </div>
          </div>

          <input
            type="text"
            value={seedNotes}
            onChange={(e) => setSeedNotes(e.target.value)}
            placeholder="Optional operator attestation notes..."
            className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !resolvedSeedRepoId}
              data-testid="seed-step-1-refresh-snapshot"
              onClick={() => void handleRefreshTargetSnapshot()}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-100 disabled:opacity-50"
            >
              1. Refresh Target Snapshot
            </button>
            <button
              type="button"
              disabled={busy || !resolvedSeedRepoId}
              data-testid="seed-step-2-record-evidence"
              onClick={() => void handleRecordSeedEvidence()}
              className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              2. Record Operator Seed Evidence
            </button>
            <button
              type="button"
              disabled={busy || !resolvedSeedRepoId}
              data-testid="seed-step-3-transition-resume"
              onClick={() => void handleTransitionToRegisteredAndResume()}
              className="px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
            >
              3. Transition to Registered Execution &amp; Resume
            </button>
          </div>
        </details>
      )}
    </div>
  );
}
