import type { ContextOperationType, SourceCategory } from '@solutions-studio/domain';

export interface RelevanceCandidateDescriptor {
  readonly id: string;
  readonly title: string;
  readonly category?: SourceCategory;
  readonly isInitiativeScoped: boolean;
  readonly locator: string;
  readonly snippet: string;
}

export interface RankedRelevanceCandidate {
  readonly id: string;
  readonly score: number;
  readonly rationale: string;
}

export interface ContextRelevanceAdvisorInput {
  readonly operationType: ContextOperationType;
  readonly focusQuery?: string;
  readonly candidates: readonly RelevanceCandidateDescriptor[];
}

export interface ContextRelevanceAdvisorResult {
  readonly rankings: readonly RankedRelevanceCandidate[];
  readonly provider?: string;
  readonly model?: string;
  readonly runtime?: string;
}

/**
 * Optional provider-neutral advisory relevance port.
 * Implementations only rank pre-scoped candidate descriptors; they cannot introduce new IDs,
 * override required items, or modify authority/provenance fields.
 */
export interface IContextRelevanceAdvisor {
  rankCandidates(input: ContextRelevanceAdvisorInput): Promise<ContextRelevanceAdvisorResult>;
}
