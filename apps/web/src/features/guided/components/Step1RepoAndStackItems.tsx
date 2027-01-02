'use client';

import React, { useEffect, useState } from 'react';
import type {
  ArchitecturePolicyProfileTemplateDto,
  ArchitecturePolicyRevisionDto,
  ProductArchitecturePolicyDto,
  RegisteredRepositoryDto,
  RepositoryContextSnapshotDto
} from '@solutions-studio/contracts';
import {
  approveArchitecturePolicyRevision,
  createArchitecturePolicy,
  createArchitecturePolicyRevision
} from '../../products/api/architecturePoliciesApi';
import { registerRepository, selectInitiativeRepository } from '../../products/api/repositoriesApi';
import { refreshRepositorySnapshot } from '../../products/api/repositorySnapshotsApi';
import { AsyncOperationProgressBanner } from '../../shared/AsyncOperationProgressBanner';
import { useAsyncOperationState } from '../../shared/asyncOperations';
import {
  buildStackPreferenceSpecification,
  deriveSelectedStackPreferences,
  extractRepoStackBadges,
  STACK_PREFERENCE_CHIPS,
  type StackPreferenceChipId,
  type Step1ChecklistItemBadge
} from '../state/step1Setup';

export interface Step1RepoAndStackItemsProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly latestSnapshot?: RepositoryContextSnapshotDto;
  readonly repoBadge: Step1ChecklistItemBadge;
  readonly activePolicy?: ProductArchitecturePolicyDto;
  readonly activePolicyRevision?: ArchitecturePolicyRevisionDto;
  readonly policyProfiles: readonly ArchitecturePolicyProfileTemplateDto[];
  readonly stackBadge: Step1ChecklistItemBadge;
  readonly disabled?: boolean;
  readonly showTechnicalDetails?: boolean;
  readonly onUpdated: () => Promise<void> | void;
}

export function Step1RepoAndStackItems({
  productId,
  initiativeId,
  repositories,
  latestSnapshot,
  repoBadge,
  activePolicy,
  activePolicyRevision,
  policyProfiles,
  stackBadge,
  disabled = false,
  showTechnicalDetails = false,
  onUpdated
}: Step1RepoAndStackItemsProps) {
  const [repoSlug, setRepoSlug] = useState('');
  const [branch, setBranch] = useState('main');
  const [repoError, setRepoError] = useState<string | undefined>(undefined);
  const [repoSuccess, setRepoSuccess] = useState<string | undefined>(undefined);
  const repoAsync = useAsyncOperationState();

  const [selectedChips, setSelectedChips] = useState<readonly StackPreferenceChipId[]>([]);
  const [customConstraint, setCustomConstraint] = useState('');
  const [savingStack, setSavingStack] = useState(false);
  const [stackError, setStackError] = useState<string | undefined>(undefined);
  const [stackSuccess, setStackSuccess] = useState<string | undefined>(undefined);

  useEffect(() => {
    const derived = deriveSelectedStackPreferences(activePolicyRevision);
    setSelectedChips(derived.selectedChipIds);
    setCustomConstraint(derived.customConstraint);
  }, [activePolicyRevision]);

  const primaryRepo = repositories[0];
  const stackBadges = extractRepoStackBadges(latestSnapshot);
  const isFormDisabled = disabled || !productId;

  async function handleConnectRepo(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) {
      setRepoError('Create or select a project above before connecting a repository.');
      return;
    }
    const trimmedSlug = repoSlug.trim();
    if (!trimmedSlug || !trimmedSlug.includes('/')) {
      setRepoError('Enter a repository in owner/repo format (e.g. acme/my-app).');
      return;
    }

    setRepoError(undefined);
    setRepoSuccess(undefined);
    let repoRegistered = false;
    try {
      await repoAsync.execute(
        'Connecting repository and capturing snapshot…',
        async ({ onTick, signal }) => {
          const reg = await registerRepository(productId, {
            provider: 'github',
            repositorySlug: trimmedSlug,
            ...(branch.trim() ? { defaultBranch: branch.trim() } : {})
          });
          repoRegistered = true;
          if (initiativeId) {
            await selectInitiativeRepository(productId, initiativeId, reg.repository.id);
          }
          await refreshRepositorySnapshot(productId, reg.repository.id, {}, undefined, {
            onTick,
            signal
          });
        }
      );
      setRepoSlug('');
      setRepoSuccess(`Connected ${trimmedSlug} and captured an initial snapshot.`);
      await onUpdated();
    } catch (err) {
      if (repoRegistered) {
        try {
          await onUpdated();
        } catch {
          // Refresh failure should not mask the primary connection error
        }
      }
      setRepoError(err instanceof Error ? err.message : 'Unable to connect repository.');
    }
  }

  async function handleRefreshSnapshot() {
    if (!productId || !primaryRepo) return;
    setRepoError(undefined);
    setRepoSuccess(undefined);
    try {
      await repoAsync.execute('Refreshing repository snapshot…', async ({ onTick, signal }) => {
        await refreshRepositorySnapshot(productId, primaryRepo.id, {}, undefined, {
          onTick,
          signal
        });
      });
      setRepoSuccess(`Refreshed snapshot for ${primaryRepo.repositorySlug}.`);
      await onUpdated();
    } catch (err) {
      setRepoError(err instanceof Error ? err.message : 'Unable to refresh repository snapshot.');
    }
  }

  function toggleChip(chipId: StackPreferenceChipId) {
    setSelectedChips((prev) =>
      prev.includes(chipId) ? prev.filter((id) => id !== chipId) : [...prev, chipId]
    );
  }

  async function handleSaveStackPreferences() {
    if (!productId) {
      setStackError('Create or select a project above before saving stack preferences.');
      return;
    }

    const template =
      policyProfiles.find((p) => p.profileKind === 'lightweight-layered') ?? policyProfiles[0];
    const baseSpec = activePolicyRevision?.specification ?? template?.defaultSpecification;
    const profileKind =
      activePolicyRevision?.profileKind ?? template?.profileKind ?? 'lightweight-layered';

    if (!baseSpec) {
      setStackError('Architecture policy templates are still loading. Please try again.');
      return;
    }

    setSavingStack(true);
    setStackError(undefined);
    setStackSuccess(undefined);
    let policyWritten = false;
    try {
      const updatedSpec = buildStackPreferenceSpecification(
        baseSpec,
        selectedChips,
        customConstraint,
        repositories.length > 0
      );
      const rationale = 'Saved founder tech stack preferences in Guided Step 1.';

      const result = activePolicy
        ? await createArchitecturePolicyRevision(productId, activePolicy.id, {
            profileKind,
            specification: updatedSpec,
            rationale
          })
        : await createArchitecturePolicy(productId, {
            profileKind,
            slug: 'stack-preferences',
            name: 'Tech Stack Preferences',
            specification: updatedSpec,
            rationale
          });
      policyWritten = true;

      await approveArchitecturePolicyRevision(productId, result.policy.id, result.revision.id, {
        expectedPolicyDigest: result.revision.policyDigest,
        rationale: 'Approved founder tech stack preferences from Guided Step 1.'
      });

      setStackSuccess('Tech stack preferences saved.');
      await onUpdated();
    } catch (err) {
      if (policyWritten) {
        try {
          await onUpdated();
        } catch {
          // Refresh failure should not mask the primary save error
        }
      }
      setStackError(err instanceof Error ? err.message : 'Unable to save stack preferences.');
    } finally {
      setSavingStack(false);
    }
  }

  return (
    <>
      <section
        data-testid="step1-item-repository"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">3. GitHub Repository</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Connect an existing repository (read-only) to detect your current stack and CI checks.
            </p>
          </div>
          <span
            data-testid="step1-badge-repository"
            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
              repoBadge.badge === 'done'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {repoBadge.label}
          </span>
        </div>

        <form
          onSubmit={handleConnectRepo}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
        >
          <label className="sm:col-span-2 block space-y-1">
            <span className="text-xs font-medium text-slate-700">Repository (owner/repo)</span>
            <input
              type="text"
              data-testid="step1-repo-slug"
              value={repoSlug}
              onChange={(e) => setRepoSlug(e.target.value)}
              placeholder="acme/my-product"
              disabled={isFormDisabled || Boolean(repoAsync.statusMessage)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Branch</span>
            <input
              type="text"
              data-testid="step1-repo-branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="main"
              disabled={isFormDisabled || Boolean(repoAsync.statusMessage)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
          <button
            type="submit"
            data-testid="step1-repo-connect-btn"
            disabled={isFormDisabled || Boolean(repoAsync.statusMessage) || !repoSlug.trim()}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Connect &amp; Scan
          </button>
        </form>

        <AsyncOperationProgressBanner
          statusMessage={repoAsync.statusMessage}
          elapsedSeconds={repoAsync.elapsedSeconds}
          testId="step1-repo-progress"
        />

        {repoError && (
          <div
            role="alert"
            data-testid="step1-repo-error"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {repoError}
          </div>
        )}

        {repoSuccess && (
          <div
            data-testid="step1-repo-success"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            {repoSuccess}
          </div>
        )}

        {primaryRepo && (
          <div
            data-testid="step1-repo-connected"
            className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-semibold text-slate-900">{primaryRepo.repositorySlug}</span>
                <span className="ml-2 text-slate-500">branch: {primaryRepo.defaultBranch}</span>
                {showTechnicalDetails && (
                  <span className="ml-2 font-mono text-[10px] text-slate-400">
                    ({primaryRepo.id}
                    {latestSnapshot ? ` · ${latestSnapshot.manifest.commitSha.slice(0, 7)}` : ''})
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="step1-repo-refresh-btn"
                onClick={handleRefreshSnapshot}
                disabled={isFormDisabled || Boolean(repoAsync.statusMessage)}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Refresh Snapshot
              </button>
            </div>

            {stackBadges.length > 0 && (
              <div data-testid="step1-repo-detected-badges" className="flex flex-wrap gap-1.5">
                {stackBadges.map((b) => (
                  <span
                    key={b}
                    className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-medium text-indigo-800"
                  >
                    {b}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section
        data-testid="step1-item-stack"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">4. Tech Stack Preferences</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Pick any preferred technologies or add a short constraint for your architecture plan.
            </p>
          </div>
          <span
            data-testid="step1-badge-stack"
            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
              stackBadge.badge === 'done'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {stackBadge.label}
          </span>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Tech stack preference chips">
          {STACK_PREFERENCE_CHIPS.map((chip) => {
            const active = selectedChips.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                data-testid={`step1-stack-chip-${chip.id}`}
                disabled={isFormDisabled || savingStack}
                onClick={() => toggleChip(chip.id)}
                className={`px-3 py-1.5 rounded-full border text-xs font-medium transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                } disabled:opacity-50`}
              >
                {active ? `✓ ${chip.label}` : chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
          <label className="flex-1 block space-y-1">
            <span className="text-xs font-medium text-slate-700">
              Custom Constraint <span className="text-slate-400">(optional)</span>
            </span>
            <input
              type="text"
              data-testid="step1-stack-custom-input"
              value={customConstraint}
              onChange={(e) => setCustomConstraint(e.target.value)}
              placeholder="e.g. Deploy on AWS ECS, avoid paid third-party auth"
              disabled={isFormDisabled || savingStack}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
          <button
            type="button"
            data-testid="step1-stack-save-btn"
            onClick={handleSaveStackPreferences}
            disabled={isFormDisabled || savingStack}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            {savingStack ? 'Saving…' : 'Save Stack Preferences'}
          </button>
        </div>

        {showTechnicalDetails && activePolicyRevision && (
          <p
            data-testid="step1-stack-tech-details"
            className="font-mono text-[11px] text-slate-500"
          >
            Policy: {activePolicy?.slug} · Revision: {activePolicyRevision.id} · Digest:{' '}
            {activePolicyRevision.policyDigest.slice(0, 12)}…
          </p>
        )}

        {stackError && (
          <div
            role="alert"
            data-testid="step1-stack-error"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {stackError}
          </div>
        )}

        {stackSuccess && (
          <div
            data-testid="step1-stack-success"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
          >
            {stackSuccess}
          </div>
        )}
      </section>
    </>
  );
}
