'use client';

import React, { useState } from 'react';
import type { Step3BlockerItem, Step3TechnicalDetails } from '../state/step3ScopeDesign';

export interface Step3TechnicalDetailsDisclosureProps {
  readonly technicalDetails?: Step3TechnicalDetails;
  readonly blockerItems: readonly Step3BlockerItem[];
}

export function Step3TechnicalDetailsDisclosure({
  technicalDetails,
  blockerItems
}: Step3TechnicalDetailsDisclosureProps) {
  const [expanded, setExpanded] = useState(false);

  if (!technicalDetails) {
    return null;
  }

  return (
    <section
      data-testid="step3-technical-details"
      className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs"
    >
      <button
        type="button"
        aria-expanded={expanded}
        data-testid="step3-technical-details-toggle"
        onClick={() => setExpanded((prev) => !prev)}
        className="text-xs font-semibold text-slate-600 hover:text-indigo-700 flex items-center gap-1.5"
      >
        <span>{expanded ? 'Hide technical details' : 'Show technical details'}</span>
      </button>

      {expanded && (
        <div
          data-testid="step3-technical-details-body"
          className="mt-3 pt-3 border-t border-slate-200 text-[11px] font-mono text-slate-600 space-y-1.5"
        >
          <p>Candidate ID: {technicalDetails.candidateId}</p>
          <p>Job ID: {technicalDetails.jobId}</p>
          <p>Lifecycle: {technicalDetails.lifecycleStatus}</p>
          <p>Target Mode: {technicalDetails.targetMode}</p>
          {technicalDetails.behavioralSpecRevision !== undefined && (
            <p>
              Scope Spec Rev #{technicalDetails.behavioralSpecRevision} (
              {technicalDetails.behavioralSpecDigest?.slice(0, 12)})
            </p>
          )}
          {technicalDetails.architectureFoundationRevision !== undefined && (
            <p>
              Technical Foundation Rev #{technicalDetails.architectureFoundationRevision} (
              {technicalDetails.architectureFoundationDigest?.slice(0, 12)})
            </p>
          )}
          {technicalDetails.visualIntentContractRevision !== undefined && (
            <p>Visual Intent Contract Rev #{technicalDetails.visualIntentContractRevision}</p>
          )}
          {technicalDetails.sharedSolutionDesignRevision !== undefined && (
            <p>
              Solution Plan Rev #{technicalDetails.sharedSolutionDesignRevision} (
              {technicalDetails.sharedSolutionDesignDigest?.slice(0, 12)})
            </p>
          )}
          {technicalDetails.engineeringDecisionIds.length > 0 && (
            <p>Engineering Decisions: {technicalDetails.engineeringDecisionIds.join(', ')}</p>
          )}
          {technicalDetails.pinnedDesignPackageId && (
            <p>
              Design Package: {technicalDetails.pinnedDesignPackageId} (Rev{' '}
              {technicalDetails.pinnedDesignRevisionId ?? 'latest'})
            </p>
          )}
          {blockerItems.length > 0 && (
            <p>
              Open Keys: {blockerItems.map((b) => `${b.kind}:${b.technicalMeta.key}`).join(', ')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
