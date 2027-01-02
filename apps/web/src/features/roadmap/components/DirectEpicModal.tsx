'use client';

import React, { useEffect, useState } from 'react';
import type {
  CreateDirectEpicInitiativeResponse,
  InitiativeDto,
  RegisteredRepositoryDto
} from '@solutions-studio/contracts';
import { ApiError } from '../../review/api/client';
import { createInitiative } from '../../products/api/productsApi';
import { createDirectEpicInitiative } from '../api/roadmapApi';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type DirectEpicCreatedResult =
  | (CreateDirectEpicInitiativeResponse & { readonly mode?: 'registered-execution' })
  | { readonly initiative: InitiativeDto; readonly mode: 'greenfield-planning-only' };

export interface DirectEpicModalProps {
  readonly productId: string;
  readonly repositories: readonly RegisteredRepositoryDto[];
  readonly onClose: () => void;
  readonly onCreated: (result: DirectEpicCreatedResult) => void;
}

export function DirectEpicModal({
  productId,
  repositories,
  onClose,
  onCreated
}: DirectEpicModalProps) {
  const activeRepos = repositories.filter((r) => r.status === 'ACTIVE');
  const [targetMode, setTargetMode] = useState<'registered' | 'greenfield-planning-only'>(
    activeRepos.length > 0 ? 'registered' : 'greenfield-planning-only'
  );
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [targetRepositoryId, setTargetRepositoryId] = useState<string>(activeRepos[0]?.id ?? '');
  const [founderIntentSummary, setFounderIntentSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    const resolvedSlug = (slug || toSlug(name)).trim();
    if (targetMode === 'registered') {
      if (!targetRepositoryId) {
        setError('An active target repository is required for a registered direct epic.');
        return;
      }
      setSubmitting(true);
      try {
        const result = await createDirectEpicInitiative(productId, {
          name: name.trim(),
          slug: resolvedSlug,
          founderIntentSummary: founderIntentSummary.trim(),
          targetRepositoryId,
          createIntentSource: true
        });
        onCreated({ ...result, mode: 'registered-execution' });
      } catch (err) {
        if (err instanceof ApiError) {
          setError(`${err.code}: ${err.message}`);
        } else {
          setError(err instanceof Error ? err.message : 'Failed to create direct epic initiative');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const initiative = await createInitiative(productId, {
        name: name.trim(),
        slug: resolvedSlug,
        description: founderIntentSummary.trim() || undefined
      });
      onCreated({ initiative, mode: 'greenfield-planning-only' });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError(
          err instanceof Error ? err.message : 'Failed to create greenfield planning initiative'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="direct-epic-modal-title"
      data-testid="direct-epic-modal"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-xl shadow-xl border border-gray-200 max-w-lg w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 id="direct-epic-modal-title" className="text-lg font-bold text-gray-900">
            Direct One-Off Epic
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-gray-500 hover:text-gray-800"
          >
            Close
          </button>
        </div>
        <p className="text-xs text-gray-600">
          Create a scoped active initiative directly from founder intent without importing a wish
          list or generating a full roadmap.
        </p>

        {error && (
          <div
            role="alert"
            data-testid="direct-epic-error"
            className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex gap-2" role="radiogroup" aria-label="Direct epic target mode">
            <button
              type="button"
              data-testid="direct-epic-mode-registered"
              onClick={() => setTargetMode('registered')}
              className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                targetMode === 'registered'
                  ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Registered Repository
            </button>
            <button
              type="button"
              data-testid="direct-epic-mode-greenfield"
              onClick={() => setTargetMode('greenfield-planning-only')}
              className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                targetMode === 'greenfield-planning-only'
                  ? 'bg-amber-50 border-amber-500 text-amber-900'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Greenfield Planning-Only (No Source Tree)
            </button>
          </div>
          <p
            data-testid="direct-epic-mode-helper"
            className="text-[11px] text-gray-600 bg-gray-50 border border-gray-200 rounded px-2.5 py-1.5"
          >
            {targetMode === 'registered'
              ? 'Registered Repository: targets an active repository with a verified snapshot for execution-ready compilation and GitHub export.'
              : 'Greenfield Planning-Only: compiles planning-only architecture and stories without a source tree; record Greenfield Seed Evidence after external seeding to transition to Registered Execution.'}
          </p>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Epic / Initiative Name
            </label>
            <input
              type="text"
              required
              data-testid="direct-epic-name-input"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slug) setSlug(toSlug(e.target.value));
              }}
              placeholder="e.g. Emergency SSO Hotfix"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Slug</label>
            <input
              type="text"
              required
              data-testid="direct-epic-slug-input"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="emergency-sso-hotfix"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
          </div>
          {targetMode === 'registered' && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Target Repository (Required)
              </label>
              <select
                data-testid="direct-epic-repo-select"
                value={targetRepositoryId}
                onChange={(e) => setTargetRepositoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
              >
                <option value="">-- Select active repository --</option>
                {activeRepos.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.repositorySlug} ({repo.provider})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Founder Intent Summary
            </label>
            <textarea
              required
              rows={4}
              data-testid="direct-epic-intent-input"
              value={founderIntentSummary}
              onChange={(e) => setFounderIntentSummary(e.target.value)}
              placeholder="Describe the concrete problem, scope, and outcome for this direct epic..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="direct-epic-submit-btn"
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Scoped Initiative'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
