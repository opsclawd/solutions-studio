import crypto, { randomUUID } from 'node:crypto';
import {
  applyFounderDecisionToProposal,
  ArchivedScopeMutationError,
  canonicalJsonStringify,
  createActorId,
  createClarificationProposal,
  createClarificationProposalId,
  createEvidenceLocator,
  createEvidenceReference,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createInitiativeId,
  createInitiativeScope,
  createProductId,
  createProductScope,
  createSourceId,
  DomainError,
  HumanActorRequiredForApprovalError,
  isActionableClarificationProposalStatus,
  now as nowInstant,
  type ArchitecturePolicyEvidenceRef,
  type ArchitecturePolicyExceptionId,
  type ArchitecturePolicyId,
  type ArchitecturePolicyProposalContext,
  type ArchitecturePolicyRevisionId,
  type AuthenticatedActor,
  type ClarificationProposal,
  type FounderDecisionAction,
  type FounderDecisionRecord,
  type InitiativeScope,
  type Instant,
  type PlanningScope,
  type ProductScope,
  type RegisteredRepositoryId,
  type RepositorySnapshotId,
  type SourceId,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  ClarificationProposalNotFoundError,
  StaleClarificationProposalError
} from '../ClarificationProposalErrors.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import {
  InvalidTransitionError,
  OptimisticConcurrencyConflictError
} from '../ReconciliationErrors.js';

export interface ArchitecturePolicyDecisionDeps {
  readonly architecturePolicyRepo: IArchitecturePolicyRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly authorizer: IAuthorizationPolicy;
}

export async function inspectArchitecturePolicyProposalContextFreshness(
  architecturePolicyRepo: IArchitecturePolicyRepository,
  proposal: ClarificationProposal,
  now: Instant = nowInstant()
): Promise<readonly string[]> {
  const ctx = proposal.architecturePolicyContext;
  if (!ctx) {
    return [];
  }
  const staleReasons: string[] = [];
  const policy = await architecturePolicyRepo.findPolicyById(
    proposal.scope.productId,
    ctx.policyId
  );
  if (!policy) {
    staleReasons.push(`Referenced architecture policy '${ctx.policyId}' no longer exists`);
    return staleReasons;
  }
  if (policy.lifecycleState === 'ARCHIVED') {
    staleReasons.push(`Referenced architecture policy '${ctx.policyId}' has been archived`);
  }
  if (ctx.policyRevisionId !== undefined) {
    const rev = await architecturePolicyRepo.findRevisionById(
      proposal.scope.productId,
      ctx.policyId,
      ctx.policyRevisionId
    );
    if (!rev) {
      staleReasons.push(
        `Referenced architecture policy revision '${ctx.policyRevisionId}' no longer exists`
      );
    } else if (ctx.policyDigest !== undefined && rev.policyDigest !== ctx.policyDigest) {
      staleReasons.push(
        `Referenced architecture policy revision '${ctx.policyRevisionId}' digest mismatch`
      );
    } else if (
      policy.activeApprovedRevisionId !== undefined &&
      policy.activeApprovedRevisionId !== ctx.policyRevisionId &&
      rev.status === 'SUPERSEDED'
    ) {
      staleReasons.push(
        `Referenced architecture policy revision '${ctx.policyRevisionId}' has been superseded by '${policy.activeApprovedRevisionId}'`
      );
    }
  }
  if (ctx.exceptionIds) {
    for (const excId of ctx.exceptionIds) {
      const exc = await architecturePolicyRepo.findExceptionById(
        proposal.scope.productId,
        ctx.policyId,
        excId
      );
      if (!exc) {
        staleReasons.push(`Referenced architecture policy exception '${excId}' no longer exists`);
      } else if (exc.status === 'REVOKED' || exc.status === 'STALE') {
        staleReasons.push(`Referenced architecture policy exception '${excId}' is ${exc.status}`);
      } else if (exc.expiresAt !== undefined && exc.expiresAt <= now) {
        staleReasons.push(
          `Referenced architecture policy exception '${excId}' expired at '${exc.expiresAt}'`
        );
      }
    }
  }
  return staleReasons;
}

export class RaiseArchitecturePolicyDecisionProposalUseCase {
  constructor(private readonly deps: ArchitecturePolicyDecisionDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly initiativeId?: string;
    readonly policyId: ArchitecturePolicyId;
    readonly policyRevisionId?: ArchitecturePolicyRevisionId;
    readonly policyDigest?: string;
    readonly exceptionIds?: readonly ArchitecturePolicyExceptionId[];
    readonly repositoryId?: RegisteredRepositoryId;
    readonly repositorySnapshotId?: RepositorySnapshotId;
    readonly affectedScopeSummary: string;
    readonly question: string;
    readonly whyMaterial: string;
    readonly alternatives: readonly {
      readonly id: string;
      readonly label: string;
      readonly description: string;
      readonly tradeoffs: readonly string[];
      readonly isEngineeringDefault?: boolean;
    }[];
    readonly recommendedAlternativeId: string;
    readonly recommendationRationale: string;
    readonly recommendationTradeoffs: readonly string[];
    readonly evidence: readonly ArchitecturePolicyEvidenceRef[];
    readonly establishedFacts: readonly {
      readonly statement: string;
      readonly architecturePolicyEvidence: readonly ArchitecturePolicyEvidenceRef[];
    }[];
    readonly actor: AuthenticatedActor;
  }): Promise<ClarificationProposal> {
    this.deps.authorizer.authorize(input.actor, 'policy-constraint:author');
    const productId = createProductId(input.productId);
    const product = await this.deps.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError(
        'product',
        productId,
        'raise architecture policy decision proposal'
      );
    }

    let scope: PlanningScope;
    if (input.initiativeId !== undefined) {
      const initId = createInitiativeId(input.initiativeId);
      const initiative = await this.deps.requirementsRepo.getInitiative(initId, productId);
      if (!initiative) {
        throw new UnknownInitiativeError(initId, productId);
      }
      scope = createInitiativeScope(productId, initId);
    } else {
      scope = createProductScope(productId);
    }

    const context: ArchitecturePolicyProposalContext = {
      policyId: input.policyId,
      ...(input.policyRevisionId ? { policyRevisionId: input.policyRevisionId } : {}),
      ...(input.policyDigest ? { policyDigest: input.policyDigest } : {}),
      ...(input.exceptionIds && input.exceptionIds.length > 0
        ? { exceptionIds: input.exceptionIds }
        : {}),
      ...(input.repositoryId ? { repositoryId: input.repositoryId } : {}),
      ...(input.repositorySnapshotId ? { repositorySnapshotId: input.repositorySnapshotId } : {})
    };

    const inputDigest = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          scope,
          context,
          question: input.question
        })
      )
      .digest('hex');

    const groupKey = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          kind: 'architecture-policy-decision',
          productId,
          initiativeId: input.initiativeId ?? null,
          policyId: input.policyId,
          question: input.question
        })
      )
      .digest('hex');

    const timestamp = nowInstant();
    const proposal = createClarificationProposal({
      id: createClarificationProposalId(`clarprop-${randomUUID()}`),
      scope,
      inputDigest,
      groupKey,
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [],
      affectedArchitecturePolicyIds: [input.policyId],
      architecturePolicyContext: context,
      architecturePolicyEvidence: input.evidence,
      affectedScopeSummary: input.affectedScopeSummary,
      question: input.question,
      whyMaterial: input.whyMaterial,
      alternatives: input.alternatives,
      recommendedAlternativeId: input.recommendedAlternativeId,
      recommendationRationale: input.recommendationRationale,
      recommendationTradeoffs: input.recommendationTradeoffs,
      evidence: [],
      establishedFacts: input.establishedFacts.map((fact) => ({
        statement: fact.statement,
        evidence: [],
        architecturePolicyEvidence: fact.architecturePolicyEvidence
      })),
      isDesignRelated: false,
      designReferences: [],
      createdBy: input.actor.id,
      createdAt: timestamp,
      updatedAt: timestamp
    });

    await this.deps.requirementsRepo.saveClarificationProposal(proposal);
    return proposal;
  }
}

async function captureArchitectureDecisionSourceEvidence(params: {
  readonly repository: IRequirementsRepository;
  readonly scope: ProductScope | InitiativeScope;
  readonly proposal: ClarificationProposal;
  readonly action: FounderDecisionAction;
  readonly decisionContent: string;
  readonly rationale: string;
  readonly actor: AuthenticatedActor;
  readonly decidedAt: Instant;
}): Promise<{
  readonly founderEvidenceSourceId: SourceId;
  readonly founderEvidenceSourceRevisionId: SourceRevisionId;
  readonly founderEvidenceRef: ReturnType<typeof createEvidenceReference>;
}> {
  const scopeSuffix =
    params.scope.kind === 'initiative' ? params.scope.initiativeId : params.scope.productId;
  const sourceId = createSourceId(
    `arch-decision-${scopeSuffix}-${params.proposal.id}`.slice(0, 128)
  );
  const markdownText = [
    `# Architecture Policy Founder Decision (${params.proposal.id})`,
    '',
    `- **Proposal ID**: ${params.proposal.id}`,
    `- **Proposal Version**: ${params.proposal.version}`,
    `- **Input Digest**: ${params.proposal.inputDigest}`,
    `- **Action**: ${params.action}`,
    `- **Actor**: ${params.actor.name} (${params.actor.id})`,
    `- **Decided At**: ${params.decidedAt}`,
    `- **Question**: ${params.proposal.question}`,
    '',
    '## Decision Content',
    '',
    params.decisionContent,
    '',
    '## Rationale',
    '',
    params.rationale.trim()
  ].join('\n');

  const contentHash = crypto.createHash('sha256').update(markdownText, 'utf8').digest('hex');
  const existingRevisions = await params.repository.listSourceRevisions(sourceId, params.scope);
  const matchingExisting = existingRevisions.find((r) => r.contentHash === contentHash);
  if (matchingExisting) {
    const revRecord = await params.repository.getSourceRevision(matchingExisting.id, params.scope);
    const firstLocator = revRecord?.locatorIndex[0]?.locator ?? createEvidenceLocator('#L1');
    return {
      founderEvidenceSourceId: matchingExisting.sourceId,
      founderEvidenceSourceRevisionId: matchingExisting.id,
      founderEvidenceRef: createEvidenceReference(matchingExisting.id, firstLocator)
    };
  }

  const captured = await params.repository.captureSourceRevision({
    sourceId,
    scope: params.scope,
    sourceType: 'policy',
    category: 'architecture',
    title: `Founder Architecture Decision — ${params.proposal.id}`,
    mimeType: 'text/markdown',
    intakeMethod: 'paste',
    originalFilename: `architecture-decision-${params.proposal.id}.md`,
    markdownText,
    actorId: params.actor.id,
    capturedAt: params.decidedAt
  });

  const firstLocator = captured.locatorIndex[0]?.locator ?? createEvidenceLocator('#L1');
  return {
    founderEvidenceSourceId: captured.revision.sourceId,
    founderEvidenceSourceRevisionId: captured.revision.id,
    founderEvidenceRef: createEvidenceReference(captured.revision.id, firstLocator)
  };
}

export class ResolveArchitecturePolicyDecisionUseCase {
  constructor(private readonly deps: ArchitecturePolicyDecisionDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly proposalId: string;
    readonly action: FounderDecisionAction;
    readonly selectedAlternativeId?: string;
    readonly modifiedDecisionContent?: string;
    readonly rationale: string;
    readonly expectedVersion: number;
    readonly expectedInputDigest: string;
    readonly actor: AuthenticatedActor;
    readonly idempotencyKey?: string;
  }): Promise<{
    readonly proposal: ClarificationProposal;
    readonly decision: FounderDecisionRecord;
    readonly replayed: boolean;
  }> {
    this.deps.authorizer.authorize(input.actor, 'candidate:approve');
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        'Resolving an architecture policy decision proposal requires an authenticated human actor.'
      );
    }

    const productId = createProductId(input.productId);
    const product = await this.deps.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError(
        'product',
        productId,
        'resolve architecture policy decision proposal'
      );
    }

    const proposalId = createClarificationProposalId(input.proposalId);
    const idempotency =
      input.idempotencyKey && input.idempotencyKey.trim().length > 0
        ? {
            operation: 'resolve-decision-proposal',
            idempotencyKey: input.idempotencyKey.trim(),
            requestDigest: crypto
              .createHash('sha256')
              .update(
                canonicalJsonStringify({
                  productId,
                  proposalId,
                  action: input.action,
                  selectedAlternativeId: input.selectedAlternativeId ?? null,
                  modifiedDecisionContent: input.modifiedDecisionContent ?? null,
                  rationale: input.rationale,
                  expectedVersion: input.expectedVersion,
                  expectedInputDigest: input.expectedInputDigest
                })
              )
              .digest('hex')
          }
        : undefined;
    if (idempotency) {
      const replayed = await this.deps.architecturePolicyRepo.findIdempotencyRecord<{
        readonly proposal: ClarificationProposal;
        readonly decision: FounderDecisionRecord;
      }>(productId, idempotency);
      if (replayed) {
        return { ...replayed, replayed: true };
      }
    }
    let proposal = await this.deps.requirementsRepo.getClarificationProposal(
      proposalId,
      createProductScope(productId)
    );
    if (!proposal) {
      const initiatives = await this.deps.requirementsRepo.listInitiatives(productId);
      for (const init of initiatives) {
        const found = await this.deps.requirementsRepo.getClarificationProposal(
          proposalId,
          createInitiativeScope(productId, init.id)
        );
        if (found) {
          proposal = found;
          break;
        }
      }
    }
    if (!proposal || proposal.scope.productId !== productId) {
      throw new ClarificationProposalNotFoundError(
        `ClarificationProposal '${proposalId}' not found in product '${productId}'`
      );
    }
    if (
      !proposal.affectedArchitecturePolicyIds ||
      proposal.affectedArchitecturePolicyIds.length === 0
    ) {
      throw new DomainError(
        `ClarificationProposal '${proposalId}' is not anchored to an architecture policy`
      );
    }
    if (proposal.scope.kind === 'initiative') {
      const init = await this.deps.requirementsRepo.getInitiative(
        proposal.scope.initiativeId,
        productId
      );
      if (!init) {
        throw new UnknownInitiativeError(proposal.scope.initiativeId, productId);
      }
      if (init.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError(
          'initiative',
          proposal.scope.initiativeId,
          'resolve architecture policy decision proposal'
        );
      }
    }

    if (proposal.version !== input.expectedVersion) {
      throw new OptimisticConcurrencyConflictError(
        `ClarificationProposal '${proposal.id}' version mismatch: expected ${input.expectedVersion}, actual ${proposal.version}`
      );
    }
    if (proposal.inputDigest !== input.expectedInputDigest) {
      throw new StaleClarificationProposalError(
        proposal.id,
        `Input digest mismatch: expected '${input.expectedInputDigest}', current '${proposal.inputDigest}'`
      );
    }
    if (!isActionableClarificationProposalStatus(proposal.status)) {
      throw new InvalidTransitionError(
        `Cannot resolve proposal '${proposal.id}' in status '${proposal.status}'`
      );
    }

    const decidedAt = nowInstant();
    const staleReasons = await inspectArchitecturePolicyProposalContextFreshness(
      this.deps.architecturePolicyRepo,
      proposal,
      decidedAt
    );
    if (staleReasons.length > 0) {
      throw new StaleClarificationProposalError(proposal.id, staleReasons.join('; '));
    }

    const decisionContent =
      input.action === 'approve-recommended'
        ? (() => {
            const alt = proposal.alternatives.find(
              (a) => a.id === proposal.recommendedAlternativeId
            );
            return alt ? `${alt.label}: ${alt.description}` : proposal.recommendedAlternativeId;
          })()
        : input.action === 'select-alternative'
          ? (() => {
              const alt = proposal.alternatives.find((a) => a.id === input.selectedAlternativeId);
              return alt ? `${alt.label}: ${alt.description}` : String(input.selectedAlternativeId);
            })()
          : input.action === 'modify'
            ? (input.modifiedDecisionContent ?? '').trim()
            : input.action === 'reject'
              ? `Rejected proposal: ${proposal.question}`
              : `Deferred proposal: ${proposal.question}`;

    const isAcceptance =
      input.action === 'approve-recommended' ||
      input.action === 'select-alternative' ||
      input.action === 'modify';

    const capturedEvidence = isAcceptance
      ? await captureArchitectureDecisionSourceEvidence({
          repository: this.deps.requirementsRepo,
          scope: proposal.scope,
          proposal,
          action: input.action,
          decisionContent,
          rationale: input.rationale,
          actor: input.actor,
          decidedAt
        })
      : undefined;

    const decisionId = createFounderDecisionId(`fdec-${randomUUID()}`);
    const actorId = createActorId(input.actor.id);

    const updatedProposal = applyFounderDecisionToProposal(proposal, {
      action: input.action,
      selectedAlternativeId: input.selectedAlternativeId,
      modifiedDecisionContent: input.modifiedDecisionContent,
      rationale: input.rationale,
      actorId,
      decidedAt,
      decisionId,
      ...(capturedEvidence
        ? { founderEvidenceSourceRevisionId: capturedEvidence.founderEvidenceSourceRevisionId }
        : {})
    });

    const existingDecisions = await this.deps.requirementsRepo.listFounderDecisionRecords(
      proposal.scope,
      { proposalId: proposal.id }
    );
    const maxDecisionRev = existingDecisions.reduce(
      (max: number, d: FounderDecisionRecord) =>
        d.decisionRevision > max ? d.decisionRevision : max,
      0
    );
    const latestExistingDecision = existingDecisions[existingDecisions.length - 1];

    const decision = createFounderDecisionRecord({
      id: decisionId,
      decisionRevision: maxDecisionRev + 1,
      ...(latestExistingDecision ? { supersedesDecisionId: latestExistingDecision.id } : {}),
      scope: proposal.scope,
      ...(proposal.sessionId ? { sessionId: proposal.sessionId } : {}),
      proposalId: proposal.id,
      proposalVersionBefore: proposal.version,
      proposalVersionAfter: updatedProposal.version,
      proposalInputDigest: proposal.inputDigest,
      action: input.action,
      authorityClass: proposal.authorityClass,
      ...(updatedProposal.selectedAlternativeId !== undefined
        ? { selectedAlternativeId: updatedProposal.selectedAlternativeId }
        : {}),
      decisionContent,
      rationale: input.rationale,
      evidence: proposal.evidence,
      designReferences: proposal.designReferences,
      recordedAssumptions: proposal.explicitAssumptions,
      isAcceptedAssumption: isAcceptance && proposal.explicitAssumptions.length > 0,
      ...(capturedEvidence
        ? {
            founderEvidenceSourceId: capturedEvidence.founderEvidenceSourceId,
            founderEvidenceSourceRevisionId: capturedEvidence.founderEvidenceSourceRevisionId,
            founderEvidenceRef: capturedEvidence.founderEvidenceRef
          }
        : {}),
      findingIds: proposal.findingIds,
      affectedRequirementRevisionIds: proposal.affectedRequirementRevisionIds,
      actorId,
      actorName: input.actor.name,
      actorType: input.actor.actorType,
      decidedAt
    });

    await this.deps.requirementsRepo.recordFounderDecision({
      proposal: updatedProposal,
      expectedProposalVersion: proposal.version,
      decision,
      findingTransitions: [],
      ...(proposal.sessionId ? { sessionId: proposal.sessionId, updatedSessionAt: decidedAt } : {})
    });

    if (idempotency) {
      await this.deps.architecturePolicyRepo.saveIdempotencyRecord(productId, idempotency, {
        proposal: updatedProposal,
        decision
      });
    }

    return {
      proposal: updatedProposal,
      decision,
      replayed: false
    };
  }
}
