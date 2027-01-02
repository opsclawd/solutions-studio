'use client';

import React, { useMemo, useState } from 'react';
import type { ProductDto } from '@solutions-studio/contracts';
import { createInitiative, createProduct } from '../../products/api/productsApi';
import { toProjectSlug } from '../state/step1Setup';

export interface ProjectQuickStartCardProps {
  readonly products: readonly ProductDto[];
  readonly onProjectSelected: (productId: string, initiativeId?: string) => void;
}

export function ProjectQuickStartCard({ products, onProjectSelected }: ProjectQuickStartCardProps) {
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [resumeProductId, setResumeProductId] = useState('');

  const resumableProducts = useMemo(
    () => products.filter((p) => p.lifecycleState === 'ACTIVE' && !p.isLegacy),
    [products]
  );

  const previewSlug = useMemo(
    () => (projectName.trim() ? toProjectSlug(projectName) : ''),
    [projectName]
  );

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = projectName.trim();
    if (!trimmedName) {
      setError('Please enter a project name to get started.');
      return;
    }

    setSubmitting(true);
    setError(undefined);
    try {
      const trimmedDesc = description.trim();
      const product = await createProduct({
        name: trimmedName,
        slug: toProjectSlug(trimmedName),
        ...(trimmedDesc ? { description: trimmedDesc } : {})
      });

      let initiativeId: string | undefined;
      try {
        const initiative = await createInitiative(product.id, {
          name: 'Initial Release',
          slug: 'initial-release',
          ...(trimmedDesc ? { description: trimmedDesc } : {})
        });
        initiativeId = initiative.id;
      } catch {
        // Product was created; continue even if default initiative creation fails
      }

      setProjectName('');
      setDescription('');
      onProjectSelected(product.id, initiativeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleResumeSelect(nextId: string) {
    setResumeProductId(nextId);
    if (nextId) {
      onProjectSelected(nextId);
    }
  }

  return (
    <section
      data-testid="project-quickstart-card"
      aria-label="Project Quick Start"
      className="rounded-xl border border-indigo-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div>
        <h2 className="text-base font-bold text-slate-900">Start a New Project</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Name your product idea to set up a workspace, or resume an existing project.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="quickstart-error"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <form onSubmit={handleCreateProject} className="lg:col-span-2 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Project Name</span>
              <input
                type="text"
                data-testid="quickstart-project-name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. MealPrep Concierge"
                disabled={submitting}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              {previewSlug && (
                <span className="block text-[11px] text-slate-500">
                  Workspace slug: <code className="font-mono">{previewSlug}</code>
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">
                One-Sentence Description <span className="text-slate-400">(optional)</span>
              </span>
              <input
                type="text"
                data-testid="quickstart-project-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Weekly meal planning app for busy families"
                disabled={submitting}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>

          <button
            type="submit"
            data-testid="quickstart-create-btn"
            disabled={submitting || !projectName.trim()}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {submitting ? 'Creating Project…' : 'Create Project & Continue'}
          </button>
        </form>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-800">
              Or Resume an Existing Project
            </span>
            <select
              aria-label="Resume an Existing Project"
              data-testid="quickstart-resume-select"
              value={resumeProductId}
              onChange={(e) => handleResumeSelect(e.target.value)}
              disabled={submitting || resumableProducts.length === 0}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">
                {resumableProducts.length === 0 ? 'No existing projects yet' : 'Choose a project…'}
              </option>
              {resumableProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </section>
  );
}
