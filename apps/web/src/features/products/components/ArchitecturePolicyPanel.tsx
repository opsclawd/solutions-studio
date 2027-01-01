'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ArchitectureExceptionScopeKindDto,
  ArchitecturePolicyExceptionDto,
  ArchitecturePolicyProfileKindDto,
  ArchitecturePolicyProfileTemplateDto,
  ArchitecturePolicyRevisionDto,
  ArchitecturePolicySpecificationDto,
  InitiativeDto,
  ProductArchitecturePolicyDto,
  RegisteredRepositoryDto,
  ResolvedEffectiveArchitecturePolicyDto
} from '@solutions-studio/contracts';
import {
  approveArchitecturePolicyException,
  approveArchitecturePolicyRevision,
  archiveArchitecturePolicy,
  createArchitecturePolicy,
  createArchitecturePolicyException,
  createArchitecturePolicyRevision,
  getArchitecturePolicyDetail,
  listArchitecturePolicyProfiles,
  listProductArchitecturePolicies,
  proposePreserveExistingArchitecturePolicy,
  resolveEffectiveArchitecturePolicy,
  revokeArchitecturePolicyException
} from '../api/architecturePoliciesApi';

export interface ArchitecturePolicyPanelProps {
  readonly productId: string;
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly initiatives: readonly InitiativeDto[];
  readonly isReadOnly?: boolean;
}

const AUTHORITY_BADGE: Readonly<Record<string, { label: string; className: string }>> = {
  'suggested-template-proposal': {
    label: 'Suggested Proposal',
    className: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  'observed-repository-convention': {
    label: 'Observed Convention',
    className: 'bg-sky-50 text-sky-800 border-sky-200'
  },
  'founder-approved-policy': {
    label: 'Founder Approved',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200'
  },
  'founder-approved-exception': {
    label: 'Approved Exception',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200'
  },
  'superseded-policy': {
    label: 'Superseded',
    className: 'bg-gray-100 text-gray-600 border-gray-200'
  },
  'archived-policy': {
    label: 'Archived',
    className: 'bg-gray-100 text-gray-600 border-gray-200'
  }
};

export function ArchitecturePolicyPanel({
  productId,
  repositories,
  initiatives,
  isReadOnly = false
}: ArchitecturePolicyPanelProps) {
  const [profiles, setProfiles] = useState<readonly ArchitecturePolicyProfileTemplateDto[]>([]);
  const [policies, setPolicies] = useState<readonly ProductArchitecturePolicyDto[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<readonly ArchitecturePolicyRevisionDto[]>([]);
  const [exceptions, setExceptions] = useState<readonly ArchitecturePolicyExceptionDto[]>([]);
  const [effectivePolicy, setEffectivePolicy] =
    useState<ResolvedEffectiveArchitecturePolicyDto | null>(null);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [profileKind, setProfileKind] = useState<ArchitecturePolicyProfileKindDto>(
    'clean-architecture-pragmatic-ddd-modular-monolith'
  );
  const [policySlug, setPolicySlug] = useState('product-arch-policy');
  const [policyName, setPolicyName] = useState('Product Architecture Policy');
  const [customRuleStatement, setCustomRuleStatement] = useState('');
  const [createRationale, setCreateRationale] = useState('');

  // Approval / archive rationale
  const [approvalRationale, setApprovalRationale] = useState('');
  const [archiveRationale, setArchiveRationale] = useState('');

  // New revision customization state
  const [showRevisionEditor, setShowRevisionEditor] = useState(false);
  const [revisionStatement, setRevisionStatement] = useState('');
  const [revisionRationale, setRevisionRationale] = useState('');
  const [revisionTargetModes, setRevisionTargetModes] = useState<
    readonly ('greenfield' | 'brownfield')[]
  >(['greenfield']);
  const [revisionScopeSummary, setRevisionScopeSummary] = useState('');

  // Exception form state
  const [showExceptionForm, setShowExceptionForm] = useState(false);
  const [excScopeKind, setExcScopeKind] = useState<ArchitectureExceptionScopeKindDto>('repository');
  const [excRepositoryId, setExcRepositoryId] = useState('');
  const [excInitiativeId, setExcInitiativeId] = useState('');
  const [excRuleKey, setExcRuleKey] = useState('');
  const [excStatement, setExcStatement] = useState('');
  const [excRationale, setExcRationale] = useState('');
  const [excExpiresAt, setExcExpiresAt] = useState('');

  const activePolicy = useMemo(
    () => policies.find((p) => p.id === selectedPolicyId) ?? policies[0] ?? null,
    [policies, selectedPolicyId]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, listRes] = await Promise.all([
        listArchitecturePolicyProfiles(),
        listProductArchitecturePolicies(productId, { includeArchived: true })
      ]);
      setProfiles(profileRes.profiles);
      setPolicies(listRes.policies);

      const targetPolicy =
        listRes.policies.find((p) => p.id === selectedPolicyId) ??
        listRes.activePolicy ??
        listRes.policies[0] ??
        null;

      if (targetPolicy) {
        setSelectedPolicyId(targetPolicy.id);
        const detail = await getArchitecturePolicyDetail(productId, targetPolicy.id);
        setRevisions(detail.revisions);
        setExceptions(detail.exceptions);
      } else {
        setSelectedPolicyId(null);
        setRevisions([]);
        setExceptions([]);
      }

      const resolved = await resolveEffectiveArchitecturePolicy(productId, {});
      setEffectivePolicy(resolved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load architecture policies');
    } finally {
      setLoading(false);
    }
  }, [productId, selectedPolicyId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setBusy(true);
    setError(null);
    try {
      const template = profiles.find((p) => p.profileKind === profileKind);
      let spec: ArchitecturePolicySpecificationDto | undefined = template?.defaultSpecification;
      if (spec && customRuleStatement.trim()) {
        spec = {
          ...spec,
          normativeRules: [
            ...spec.normativeRules,
            {
              key: 'custom.product-rule',
              category: 'custom',
              statement: customRuleStatement.trim(),
              rationale: createRationale.trim() || 'Founder-authored rule',
              materiality: 'material'
            }
          ]
        };
      }
      const created = await createArchitecturePolicy(productId, {
        slug: policySlug.trim(),
        name: policyName.trim(),
        profileKind,
        ...(spec ? { specification: spec } : {}),
        ...(createRationale.trim() ? { rationale: createRationale.trim() } : {})
      });
      setSelectedPolicyId(created.policy.id);
      setCustomRuleStatement('');
      setCreateRationale('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create architecture policy');
    } finally {
      setBusy(false);
    }
  };

  const handleProposePreserveExisting = async (repositoryId: string) => {
    if (isReadOnly) return;
    setBusy(true);
    setError(null);
    try {
      const res = await proposePreserveExistingArchitecturePolicy(productId, {
        repositoryId
      });
      setSelectedPolicyId(res.policy.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to propose preserve-existing policy');
    } finally {
      setBusy(false);
    }
  };

  const latestRevision = revisions.length > 0 ? revisions[revisions.length - 1]! : null;
  const isLatestGreenfieldOnly = Boolean(
    latestRevision &&
    latestRevision.specification.applicability.targetModes.includes('greenfield') &&
    !latestRevision.specification.applicability.targetModes.includes('brownfield')
  );

  const openRevisionEditor = (preset?: {
    targetModes?: readonly ('greenfield' | 'brownfield')[];
    scopeSummary?: string;
    rationale?: string;
  }) => {
    const baseModes = latestRevision?.specification.applicability.targetModes ?? ['greenfield'];
    setRevisionTargetModes(preset?.targetModes ?? baseModes);
    setRevisionScopeSummary(
      preset?.scopeSummary ?? latestRevision?.specification.applicability.scopeSummary ?? ''
    );
    if (preset?.rationale !== undefined) {
      setRevisionRationale(preset.rationale);
    }
    setShowRevisionEditor(true);
  };

  const handleCreateRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePolicy || revisions.length === 0) return;
    if (revisionTargetModes.length === 0) {
      setError('Select at least one target mode (greenfield or brownfield) for the new revision.');
      return;
    }
    const latestRev = revisions[revisions.length - 1]!;
    const trimmedStatement = revisionStatement.trim();
    const trimmedRationale = revisionRationale.trim();
    const trimmedScopeSummary = revisionScopeSummary.trim();
    const prevModes = latestRev.specification.applicability.targetModes;
    const modesChanged =
      revisionTargetModes.length !== prevModes.length ||
      revisionTargetModes.some((m) => !prevModes.includes(m));
    const scopeChanged =
      trimmedScopeSummary.length > 0 &&
      trimmedScopeSummary !== latestRev.specification.applicability.scopeSummary;

    if (!trimmedStatement && !modesChanged && !scopeChanged) {
      setError(
        'Provide a custom rule statement or update applicability target modes / scope summary.'
      );
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const updatedSpec: ArchitecturePolicySpecificationDto = {
        ...latestRev.specification,
        applicability: {
          ...latestRev.specification.applicability,
          targetModes: [...revisionTargetModes],
          ...(trimmedScopeSummary ? { scopeSummary: trimmedScopeSummary } : {})
        },
        normativeRules: trimmedStatement
          ? [
              ...latestRev.specification.normativeRules.filter(
                (r) => r.key !== 'custom.revision-rule'
              ),
              {
                key: 'custom.revision-rule',
                category: 'custom',
                statement: trimmedStatement,
                rationale: trimmedRationale,
                materiality: 'material'
              }
            ]
          : latestRev.specification.normativeRules
      };
      await createArchitecturePolicyRevision(productId, activePolicy.id, {
        profileKind: latestRev.profileKind,
        specification: updatedSpec,
        rationale: trimmedRationale
      });
      setShowRevisionEditor(false);
      setRevisionStatement('');
      setRevisionRationale('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create revision');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRevision = async (rev: ArchitecturePolicyRevisionDto) => {
    if (!activePolicy) return;
    const rationale = approvalRationale.trim();
    if (!rationale) {
      setError('Approval rationale is required to approve a policy revision.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await approveArchitecturePolicyRevision(productId, activePolicy.id, rev.id, {
        rationale,
        expectedPolicyDigest: rev.policyDigest
      });
      setApprovalRationale('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve revision');
    } finally {
      setBusy(false);
    }
  };

  const handleArchivePolicy = async () => {
    if (!activePolicy) return;
    const rationale = archiveRationale.trim();
    if (!rationale) {
      setError('Archive rationale is required to archive a policy.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await archiveArchitecturePolicy(productId, activePolicy.id, { rationale });
      setArchiveRationale('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to archive policy');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePolicy) return;
    setBusy(true);
    setError(null);
    try {
      await createArchitecturePolicyException(productId, activePolicy.id, {
        scopeKind: excScopeKind,
        ...(excScopeKind === 'repository' && excRepositoryId
          ? { repositoryId: excRepositoryId }
          : {}),
        ...(excScopeKind === 'initiative' && excInitiativeId
          ? { initiativeId: excInitiativeId }
          : {}),
        overrides: [
          {
            ruleKey: excRuleKey.trim(),
            overrideKind: 'replace-rule',
            statement: excStatement.trim(),
            rationale: excRationale.trim(),
            materiality: 'material'
          }
        ],
        applicabilityNotes: `Scoped ${excScopeKind} exception`,
        rationale: excRationale.trim(),
        ...(excExpiresAt.trim() ? { expiresAt: excExpiresAt.trim() as never } : {})
      });
      setShowExceptionForm(false);
      setExcRuleKey('');
      setExcStatement('');
      setExcRationale('');
      setExcExpiresAt('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create scoped exception');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveException = async (exc: ArchitecturePolicyExceptionDto) => {
    if (!activePolicy) return;
    setBusy(true);
    setError(null);
    try {
      await approveArchitecturePolicyException(productId, activePolicy.id, exc.id, {
        rationale: approvalRationale.trim() || `Approved scoped exception ${exc.id}`,
        expectedExceptionDigest: exc.exceptionDigest
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve exception');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeException = async (exc: ArchitecturePolicyExceptionDto) => {
    if (!activePolicy) return;
    setBusy(true);
    setError(null);
    try {
      await revokeArchitecturePolicyException(productId, activePolicy.id, exc.id, {
        rationale: 'Revoked by founder'
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke exception');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="bg-white border border-gray-200 rounded-xl p-5 space-y-4"
      data-testid="architecture-policy-panel"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-900">Product Architecture Policy</h3>
          <p className="text-xs text-gray-500">
            Versioned, founder-approved architectural authority guiding greenfield and brownfield
            epic compilation.
          </p>
        </div>
        {effectivePolicy && (
          <span
            data-testid="effective-policy-status"
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${
              effectivePolicy.status === 'resolved'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {effectivePolicy.status === 'resolved'
              ? `Effective: r${effectivePolicy.basePolicy?.revisionNumber ?? '?'} (${effectivePolicy.effectivePolicyDigest?.slice(0, 8)})`
              : `Policy ${effectivePolicy.status}`}
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {error}
        </div>
      )}

      {loading && <div className="text-xs text-gray-500">Loading architecture policies...</div>}

      {/* Create policy when none active */}
      {!isReadOnly && (!activePolicy || activePolicy.lifecycleState === 'ARCHIVED') && (
        <form onSubmit={handleCreatePolicy} className="space-y-3 border-t pt-3">
          <div className="text-xs font-semibold text-gray-800">
            Select Starting Architecture Profile (Proposal — Requires Explicit Approval)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <select
              aria-label="Architecture profile"
              value={profileKind}
              onChange={(e) => setProfileKind(e.target.value as ArchitecturePolicyProfileKindDto)}
              className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
            >
              {profiles.map((p) => (
                <option key={p.profileKind} value={p.profileKind}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              aria-label="Policy slug"
              value={policySlug}
              onChange={(e) => setPolicySlug(e.target.value)}
              placeholder="policy-slug"
              className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
              required
            />
            <input
              type="text"
              aria-label="Policy name"
              value={policyName}
              onChange={(e) => setPolicyName(e.target.value)}
              placeholder="Policy Name"
              className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
              required
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="text"
              aria-label="Custom rule statement"
              value={customRuleStatement}
              onChange={(e) => setCustomRuleStatement(e.target.value)}
              placeholder="Optional custom rule statement..."
              className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
            />
            <input
              type="text"
              aria-label="Policy rationale"
              value={createRationale}
              onChange={(e) => setCreateRationale(e.target.value)}
              placeholder="Optional rationale..."
              className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              Create Policy Draft
            </button>
            {repositories.map((repo) => (
              <button
                key={repo.id}
                type="button"
                disabled={busy}
                onClick={() => void handleProposePreserveExisting(repo.id)}
                className="px-3 py-1.5 bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold rounded-lg hover:bg-sky-100 disabled:opacity-50"
              >
                Propose Preserve-Existing ({repo.repositorySlug})
              </button>
            ))}
          </div>
        </form>
      )}

      {/* Policy selector if multiple (including archived history) */}
      {policies.length > 0 && (
        <div className="space-y-3 border-t pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-gray-700">Policy:</label>
              <select
                aria-label="Select architecture policy"
                value={activePolicy?.id ?? ''}
                onChange={(e) => setSelectedPolicyId(e.target.value)}
                className="px-2 py-1 text-xs border border-gray-300 rounded-lg"
              >
                {policies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.lifecycleState})
                  </option>
                ))}
              </select>
            </div>
            {!isReadOnly && activePolicy?.lifecycleState === 'ACTIVE' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="new-draft-revision-btn"
                  onClick={() => {
                    if (showRevisionEditor) {
                      setShowRevisionEditor(false);
                    } else {
                      openRevisionEditor();
                    }
                  }}
                  className="px-2.5 py-1 text-xs font-semibold border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  New Draft Revision
                </button>
                <button
                  type="button"
                  onClick={() => setShowExceptionForm((v) => !v)}
                  className="px-2.5 py-1 text-xs font-semibold border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Add Scoped Exception
                </button>
              </div>
            )}
          </div>

          {!isReadOnly && activePolicy?.lifecycleState === 'ACTIVE' && isLatestGreenfieldOnly && (
            <div
              data-testid="policy-greenfield-scope-guidance"
              className="p-3 bg-sky-50 border border-sky-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900"
            >
              <span>
                This policy currently applies only to <strong>greenfield</strong> targets. Once your
                seeded repository is registered for subsequent brownfield epics, draft and approve a
                new revision allowing <code>brownfield</code> targets.
              </span>
              <button
                type="button"
                data-testid="draft-allow-brownfield-btn"
                onClick={() =>
                  openRevisionEditor({
                    targetModes: ['greenfield', 'brownfield'],
                    scopeSummary: 'Greenfield and seeded brownfield product repositories',
                    rationale:
                      'Expand policy applicability to allow brownfield targets after greenfield seeding'
                  })
                }
                className="px-2.5 py-1 bg-sky-700 text-white rounded-lg font-semibold hover:bg-sky-800"
              >
                Draft Revision to Allow Brownfield
              </button>
            </div>
          )}

          {showRevisionEditor && activePolicy?.lifecycleState === 'ACTIVE' && (
            <form
              onSubmit={handleCreateRevision}
              className="p-3 bg-gray-50 border border-gray-200 rounded-lg space-y-2"
            >
              <div className="text-xs font-semibold text-gray-800">
                Customize New Draft Revision
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-gray-700">
                <span className="font-medium">Target Modes:</span>
                {(['greenfield', 'brownfield'] as const).map((mode) => (
                  <label key={mode} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      data-testid={`revision-target-mode-${mode}`}
                      checked={revisionTargetModes.includes(mode)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setRevisionTargetModes((prev) =>
                            prev.includes(mode) ? prev : [...prev, mode]
                          );
                        } else {
                          setRevisionTargetModes((prev) => prev.filter((m) => m !== mode));
                        }
                      }}
                    />
                    <span>{mode}</span>
                  </label>
                ))}
              </div>
              <input
                type="text"
                aria-label="Applicability scope summary"
                data-testid="revision-scope-summary-input"
                value={revisionScopeSummary}
                onChange={(e) => setRevisionScopeSummary(e.target.value)}
                placeholder="Applicability scope summary (optional)"
                className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                aria-label="Revision rule statement"
                value={revisionStatement}
                onChange={(e) => setRevisionStatement(e.target.value)}
                placeholder="New or customized normative rule statement (optional if changing scope)"
                className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                aria-label="Revision rationale"
                value={revisionRationale}
                onChange={(e) => setRevisionRationale(e.target.value)}
                placeholder="Rationale for new revision"
                className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1 bg-indigo-600 text-white text-xs font-semibold rounded-lg"
              >
                Save Draft Revision
              </button>
            </form>
          )}

          {/* Approval rationale input */}
          {!isReadOnly && activePolicy?.lifecycleState === 'ACTIVE' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Founder approval rationale"
                value={approvalRationale}
                onChange={(e) => setApprovalRationale(e.target.value)}
                placeholder="Founder approval rationale (required to approve)"
                className="flex-1 min-w-[220px] px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                aria-label="Archive rationale"
                value={archiveRationale}
                onChange={(e) => setArchiveRationale(e.target.value)}
                placeholder="Archive rationale..."
                className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleArchivePolicy()}
                className="px-2.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
              >
                Archive Policy
              </button>
            </div>
          )}

          {/* Immutable Revision History */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-gray-800">Revision History</div>
            {revisions.map((rev) => {
              const badge = AUTHORITY_BADGE[rev.authorityClassification] ?? {
                label: rev.authorityClassification,
                className: 'bg-gray-100 text-gray-700 border-gray-200'
              };
              return (
                <div
                  key={rev.id}
                  data-testid={`policy-revision-${rev.revisionNumber}`}
                  className="p-3 border border-gray-200 rounded-lg space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900">r{rev.revisionNumber}</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold border rounded-full ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-gray-500 font-mono text-[11px]">
                        {rev.policyDigest.slice(0, 12)}
                      </span>
                    </div>
                    {!isReadOnly &&
                      rev.status === 'DRAFT' &&
                      activePolicy?.lifecycleState === 'ACTIVE' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveRevision(rev)}
                          className="px-2.5 py-1 bg-emerald-600 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-700"
                        >
                          Approve Revision
                        </button>
                      )}
                  </div>
                  <div className="text-gray-600">
                    Profile: <span className="font-medium">{rev.profileKind}</span> · Target Modes:{' '}
                    <span className="font-medium">
                      {rev.specification.applicability.targetModes.join(', ')}
                    </span>{' '}
                    · Topology:{' '}
                    <span className="font-medium">
                      {rev.specification.decisions.deploymentTopology}
                    </span>{' '}
                    · Layering:{' '}
                    <span className="font-medium">
                      {rev.specification.decisions.architecturalLayering}
                    </span>{' '}
                    · Domain:{' '}
                    <span className="font-medium">
                      {rev.specification.decisions.domainModelingIntensity}
                    </span>
                  </div>
                  <div className="text-gray-700">Rationale: {rev.rationale}</div>
                  {rev.approval && (
                    <div className="text-emerald-700 text-[11px]">
                      Approved by {rev.approval.actorName} at {rev.approval.approvedAt} —{' '}
                      {rev.approval.rationale}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Scoped Exceptions */}
          {showExceptionForm && activePolicy?.lifecycleState === 'ACTIVE' && (
            <form
              onSubmit={handleCreateException}
              className="p-3 bg-gray-50 border border-gray-200 rounded-lg space-y-2"
            >
              <div className="text-xs font-semibold text-gray-800">Draft Scoped Exception</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <select
                  aria-label="Exception scope kind"
                  value={excScopeKind}
                  onChange={(e) =>
                    setExcScopeKind(e.target.value as ArchitectureExceptionScopeKindDto)
                  }
                  className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                >
                  <option value="repository">Repository</option>
                  <option value="initiative">Initiative</option>
                </select>
                {excScopeKind === 'repository' ? (
                  <select
                    aria-label="Exception repository"
                    value={excRepositoryId}
                    onChange={(e) => setExcRepositoryId(e.target.value)}
                    className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                    required
                  >
                    <option value="">Select repository...</option>
                    {repositories.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.repositorySlug}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    aria-label="Exception initiative"
                    value={excInitiativeId}
                    onChange={(e) => setExcInitiativeId(e.target.value)}
                    className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                    required
                  >
                    <option value="">Select initiative...</option>
                    {initiatives.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  aria-label="Exception rule key"
                  value={excRuleKey}
                  onChange={(e) => setExcRuleKey(e.target.value)}
                  placeholder="Rule key (e.g. dep.inward-only)"
                  className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                  required
                />
              </div>
              <input
                type="text"
                aria-label="Exception statement"
                value={excStatement}
                onChange={(e) => setExcStatement(e.target.value)}
                placeholder="Override statement"
                className="w-full px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                required
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input
                  type="text"
                  aria-label="Exception rationale"
                  value={excRationale}
                  onChange={(e) => setExcRationale(e.target.value)}
                  placeholder="Override rationale"
                  className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                  required
                />
                <input
                  type="text"
                  aria-label="Exception expiresAt"
                  value={excExpiresAt}
                  onChange={(e) => setExcExpiresAt(e.target.value)}
                  placeholder="Optional expiresAt ISO-8601"
                  className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1 bg-indigo-600 text-white text-xs font-semibold rounded-lg"
              >
                Create Exception Draft
              </button>
            </form>
          )}

          {exceptions.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-gray-800">Scoped Exceptions</div>
              {exceptions.map((exc) => (
                <div
                  key={exc.id}
                  data-testid={`policy-exception-${exc.id}`}
                  className="p-2.5 border border-gray-200 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-semibold">{exc.scopeKind}</span> ·{' '}
                    <span className="font-mono text-[11px]">{exc.status}</span> ·{' '}
                    <span>{exc.overrides.map((o) => o.ruleKey).join(', ')}</span>
                    <div className="text-gray-600">{exc.rationale}</div>
                  </div>
                  {!isReadOnly && (
                    <div className="flex items-center gap-2">
                      {exc.status === 'DRAFT' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveException(exc)}
                          className="px-2 py-1 bg-emerald-600 text-white text-[11px] font-semibold rounded"
                        >
                          Approve Exception
                        </button>
                      )}
                      {exc.status === 'APPROVED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRevokeException(exc)}
                          className="px-2 py-1 text-red-700 border border-red-200 text-[11px] font-semibold rounded"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
