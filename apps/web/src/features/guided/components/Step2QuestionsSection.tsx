'use client';

import React, { useState } from 'react';
import type {
  ClarificationProposalDto,
  DecisionQueueReadinessSummaryDto,
  ProposalAlternativeDto
} from '@solutions-studio/contracts';
import { deriveStep2QuestionsState } from '../state/step2ClarifyApprove';

export interface Step2QuestionAnswerPayload {
  readonly action: 'approve-recommended' | 'select-alternative' | 'modify';
  readonly selectedAlternativeId?: string;
  readonly modifiedDecisionContent?: string;
  readonly rationale: string;
}

export interface Step2QuestionsSectionProps {
  readonly proposals: readonly ClarificationProposalDto[];
  readonly decisionReadiness?: DecisionQueueReadinessSummaryDto;
  readonly disabled?: boolean;
  readonly busyProposalId?: string;
  readonly conflictMessage?: string;
  readonly errorMessage?: string;
  readonly onAnswerProposal: (
    proposal: ClarificationProposalDto,
    payload: Step2QuestionAnswerPayload
  ) => Promise<void> | void;
  readonly onRefresh: () => void;
}

function defaultRationaleForChoice(
  action: Step2QuestionAnswerPayload['action'],
  alt?: ProposalAlternativeDto
): string {
  if (action === 'approve-recommended') {
    return alt
      ? `Confirmed recommended option "${alt.label}" in Guided Clarify & Approve`
      : 'Confirmed recommended option in Guided Clarify & Approve';
  }
  if (action === 'select-alternative') {
    return alt
      ? `Selected "${alt.label}" in Guided Clarify & Approve`
      : 'Selected alternative option in Guided Clarify & Approve';
  }
  return 'Entered custom answer in Guided Clarify & Approve';
}

export function Step2QuestionsSection({
  proposals,
  decisionReadiness,
  disabled = false,
  busyProposalId,
  conflictMessage,
  errorMessage,
  onAnswerProposal,
  onRefresh
}: Step2QuestionsSectionProps) {
  const questionsState = deriveStep2QuestionsState(proposals, decisionReadiness);

  const [customOpenIds, setCustomOpenIds] = useState<Readonly<Record<string, boolean>>>({});
  const [customAnswers, setCustomAnswers] = useState<Readonly<Record<string, string>>>({});
  const [notesByProposal, setNotesByProposal] = useState<Readonly<Record<string, string>>>({});
  const [detailsOpenIds, setDetailsOpenIds] = useState<Readonly<Record<string, boolean>>>({});

  function toggleCustom(proposalId: string) {
    setCustomOpenIds((prev) => ({ ...prev, [proposalId]: !prev[proposalId] }));
  }

  function toggleDetails(proposalId: string) {
    setDetailsOpenIds((prev) => ({ ...prev, [proposalId]: !prev[proposalId] }));
  }

  function resolveRationale(
    proposalId: string,
    action: Step2QuestionAnswerPayload['action'],
    alt?: ProposalAlternativeDto
  ): string {
    const customNote = notesByProposal[proposalId]?.trim();
    return customNote && customNote.length > 0
      ? customNote
      : defaultRationaleForChoice(action, alt);
  }

  return (
    <section
      data-testid="step2-questions-section"
      aria-label="Questions to Answer"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Questions to Answer</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Confirm open product decisions so requirements can be locked cleanly.
          </p>
        </div>
        <span
          data-testid="step2-questions-badge"
          className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
            questionsState.allAnswered
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {questionsState.countBadgeLabel}
        </span>
      </div>

      {conflictMessage && (
        <div
          role="alert"
          data-testid="step2-questions-conflict"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{conflictMessage}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-2.5 py-1 rounded bg-amber-700 text-white font-medium hover:bg-amber-800"
          >
            Refresh
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="step2-questions-error"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
        >
          {errorMessage}
        </div>
      )}

      {questionsState.allAnswered ? (
        <div
          data-testid="step2-questions-all-answered"
          className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          All questions answered ✓
        </div>
      ) : (
        <div className="space-y-4">
          {questionsState.openQuestions.map((proposal) => {
            const isBusy = busyProposalId === proposal.id;
            const isCardDisabled = disabled || isBusy;
            const isCustomOpen = Boolean(customOpenIds[proposal.id]);
            const isDetailsOpen = Boolean(detailsOpenIds[proposal.id]);
            const customAnswer = customAnswers[proposal.id] ?? '';

            return (
              <article
                key={proposal.id}
                data-testid={`step2-question-card-${proposal.id}`}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">{proposal.question}</p>
                  <p className="text-xs text-slate-600">{proposal.whyMaterial}</p>
                  <p className="text-xs text-slate-500">
                    <span className="font-medium text-slate-700">Affects:</span>{' '}
                    {proposal.affectedScopeSummary}
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {proposal.alternatives.map((alt) => {
                    const isRecommended = alt.id === proposal.recommendedAlternativeId;
                    const action: Step2QuestionAnswerPayload['action'] = isRecommended
                      ? 'approve-recommended'
                      : 'select-alternative';

                    return (
                      <button
                        key={alt.id}
                        type="button"
                        disabled={isCardDisabled}
                        data-testid={`step2-question-${proposal.id}-option-${alt.id}`}
                        onClick={() =>
                          void onAnswerProposal(proposal, {
                            action,
                            ...(isRecommended ? {} : { selectedAlternativeId: alt.id }),
                            rationale: resolveRationale(proposal.id, action, alt)
                          })
                        }
                        className={`text-left rounded-lg border p-3 transition disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                          isRecommended
                            ? 'border-indigo-400 bg-indigo-50/90 hover:bg-indigo-100/80'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{alt.label}</span>
                          {isRecommended && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-semibold uppercase tracking-wide shrink-0">
                              Recommended
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{alt.description}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isCardDisabled}
                      data-testid={`step2-question-${proposal.id}-custom-toggle`}
                      onClick={() => toggleCustom(proposal.id)}
                      className="text-xs font-medium text-indigo-700 hover:text-indigo-800 disabled:opacity-50"
                    >
                      {isCustomOpen ? 'Hide custom answer' : 'Adjust / Write custom answer'}
                    </button>
                    <button
                      type="button"
                      aria-expanded={isDetailsOpen}
                      data-testid={`step2-question-${proposal.id}-details-toggle`}
                      onClick={() => toggleDetails(proposal.id)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      {isDetailsOpen ? 'Hide details' : 'Details'}
                    </button>
                  </div>
                  {isBusy && (
                    <span className="text-xs text-indigo-700 font-medium">Saving answer…</span>
                  )}
                </div>

                <label className="block">
                  <span className="text-[11px] font-medium text-slate-600">
                    Optional note (saved with your answer)
                  </span>
                  <input
                    type="text"
                    disabled={isCardDisabled}
                    value={notesByProposal[proposal.id] ?? ''}
                    onChange={(e) =>
                      setNotesByProposal((prev) => ({ ...prev, [proposal.id]: e.target.value }))
                    }
                    placeholder="Add context for your team (optional)"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </label>

                {isCustomOpen && (
                  <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
                    <label className="block">
                      <span className="text-xs font-medium text-slate-700">Custom answer</span>
                      <textarea
                        rows={2}
                        disabled={isCardDisabled}
                        data-testid={`step2-question-${proposal.id}-custom-input`}
                        value={customAnswer}
                        onChange={(e) =>
                          setCustomAnswers((prev) => ({ ...prev, [proposal.id]: e.target.value }))
                        }
                        placeholder="Describe the decision you want to apply…"
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={isCardDisabled || customAnswer.trim().length === 0}
                        data-testid={`step2-question-${proposal.id}-custom-submit`}
                        onClick={() =>
                          void onAnswerProposal(proposal, {
                            action: 'modify',
                            modifiedDecisionContent: customAnswer.trim(),
                            rationale: resolveRationale(proposal.id, 'modify')
                          })
                        }
                        className="px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                      >
                        Save Custom Answer
                      </button>
                    </div>
                  </div>
                )}

                {isDetailsOpen && (
                  <div
                    data-testid={`step2-question-${proposal.id}-details`}
                    className="rounded-md border border-slate-200 bg-white p-3 text-[11px] text-slate-600 space-y-1 font-mono"
                  >
                    <div>Proposal ID: {proposal.id}</div>
                    <div>Version: {proposal.version}</div>
                    <div>Authority: {proposal.authorityClass}</div>
                    <div>Input Digest: {proposal.inputDigest}</div>
                    {proposal.evidence.length > 0 && (
                      <div>
                        Evidence:{' '}
                        {proposal.evidence
                          .map((ev) => `${ev.sourceRevisionId}:${ev.locator}`)
                          .join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
