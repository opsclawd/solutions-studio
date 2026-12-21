import crypto, { randomUUID } from 'node:crypto';
import {
  applyFounderDecisionToProposal,
  ArchivedScopeMutationError,
  createActorId,
  createDecisionBulkBatchId,
  createDiscoverySessionId,
  createEvidenceLocator,
  createEvidenceReference,
  createFounderDecisionId,
  createFounderDecisionRecord,
  createProductId,
  createSourceId,
  CrossScopeOwnershipError,
  DomainError,
  evaluateDecisionQueueReadiness,
  HumanActorRequiredForApprovalError,
  isActionableClarificationProposalStatus,
  now,
  resolveFinding,
  type AuthenticatedActor,
  type CandidateFinding,
  type ClarificationProposal,
  type ClarificationProposalId,
  type DecisionQueueReadinessSummary,
  type DiscoverySession,
  type FounderDecisionAction,
  type FounderDecisionId,
  type FounderDecisionRecord,
  type InitiativeScope,
  type Instant,
  type ProposalAuthorityClass,
  type RequirementRevision,
  type SourceId,
  type SourceRevisionId
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import {
  DiscoverySessionNotFoundError,
  type IBackgroundJobRepository
} from '../../ports/persistence/IBackgroundJobRepository.js';
import type {
  FindingResolutionPersistenceItem,
  IRequirementsRepository,
  RecordFounderDecisionPersistenceParams
} from '../../ports/persistence/IRequirementsRepository.js';
import { OperationalLogger } from '../../ports/observability/index.js';
import {
  ClarificationProposalNotFoundError,
  StaleClarificationProposalError
} from '../ClarificationProposalErrors.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import {
  InvalidTransitionError,
  OptimisticConcurrencyConflictError
} from '../ReconciliationErrors.js';

export interface FounderDecisionUseCaseDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly authorizer: IAuthorizationPolicy;
}

export interface BulkDecisionSelectionItem {
  readonly proposalId: string;
  readonly expectedVersion: number;
  readonly expectedInputDigest: string;
  readonly expectedRecommendedAlternativeId: string;
}

interface VerifiedSessionContext {
  readonly session: DiscoverySession;
  readonly scope: InitiativeScope;
}

function authorizeFounderDecision(
  authorizer: IAuthorizationPolicy,
  actor: AuthenticatedActor,
  authorityClass: ProposalAuthorityClass
): void {
  if (actor.actorType !== 'human') {
    throw new HumanActorRequiredForApprovalError(
      `Founder decision queue requires an authenticated human actor, received '${actor.actorType}'`
    );
  }
  if (authorityClass === 'material-product-decision') {
    authorizer.authorize(actor, 'candidate:approve');
    return;
  }
  try {
    authorizer.authorize(actor, 'candidate:approve');
  } catch {
    authorizer.authorize(actor, 'engineering-decision:approve');
  }
}

async function verifySessionAndScope(
  deps: FounderDecisionUseCaseDeps,
  productIdRaw: string,
  sessionIdRaw: string
): Promise<VerifiedSessionContext> {
  const productId = createProductId(productIdRaw);
  const sessionId = createDiscoverySessionId(sessionIdRaw);

  const product = await deps.requirementsRepository.getProduct(productId);
  if (!product) {
    throw new UnknownProductError(productId);
  }
  if (product.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError(
      'product',
      productId,
      `Product '${productId}' is archived`
    );
  }

  const session = await deps.jobRepository.getDiscoverySession(sessionId, productId);
  if (!session) {
    throw new DiscoverySessionNotFoundError(sessionId);
  }
  if (session.scope.kind !== 'initiative') {
    throw new DomainError('Founder decision queue requires an initiative-scoped discovery session');
  }

  const initiative = await deps.requirementsRepository.getInitiative(
    session.scope.initiativeId,
    productId
  );
  if (!initiative) {
    throw new UnknownInitiativeError(session.scope.initiativeId, productId);
  }
  if (initiative.lifecycleState === 'ARCHIVED') {
    throw new ArchivedScopeMutationError(
      'initiative',
      session.scope.initiativeId,
      `Initiative '${session.scope.initiativeId}' is archived`
    );
  }

  return { session, scope: session.scope };
}

interface FreshnessCheckResult {
  readonly findings: readonly CandidateFinding[];
  readonly affectedRevisions: readonly RequirementRevision[];
  readonly staleReasons: readonly string[];
}

async function inspectProposalLiveFreshness(
  repo: IRequirementsRepository,
  proposal: ClarificationProposal
): Promise<FreshnessCheckResult> {
  const staleReasons: string[] = [];
  const findings: CandidateFinding[] = [];
  const affectedRevisions: RequirementRevision[] = [];

  for (const findingId of proposal.findingIds) {
    const finding = await repo.getCandidateFinding(findingId, proposal.scope);
    if (!finding) {
      staleReasons.push(`Referenced finding '${findingId}' no longer exists`);
      continue;
    }
    if (finding.disposition === 'SUPERSEDED') {
      staleReasons.push(`Referenced finding '${findingId}' has been superseded`);
      continue;
    }
    findings.push(finding);
  }

  for (const revId of proposal.affectedRequirementRevisionIds) {
    const rev = await repo.getRequirementRevision(revId, proposal.scope);
    if (!rev) {
      staleReasons.push(`Affected requirement revision '${revId}' no longer exists`);
      continue;
    }
    const allRevs = await repo.listRequirementRevisions(rev.requirementId, proposal.scope);
    if (allRevs.length > 0 && allRevs[allRevs.length - 1].id !== rev.id) {
      staleReasons.push(
        `Affected requirement revision '${revId}' has been superseded by '${allRevs[allRevs.length - 1].id}'`
      );
      continue;
    }
    affectedRevisions.push(rev);
  }

  if (proposal.contextManifestId !== undefined) {
    const manifest = await repo.getContextManifest(
      proposal.contextManifestId,
      proposal.scope.productId
    );
    if (!manifest) {
      staleReasons.push(`Context manifest '${proposal.contextManifestId}' no longer exists`);
    } else if (manifest.contextHash !== proposal.contextManifestHash) {
      staleReasons.push(
        `Context manifest '${proposal.contextManifestId}' hash changed since proposal generation`
      );
    }
  }

  for (const ev of proposal.evidence) {
    // Synthetic 'design:<artifactId>' entries represent design evidence checked via designReferences below
    if (ev.sourceRevisionId.startsWith('design:')) {
      continue;
    }
    const revRecord = await repo.getSourceRevision(ev.sourceRevisionId, proposal.scope);
    if (!revRecord) {
      staleReasons.push(`Evidence source revision '${ev.sourceRevisionId}' no longer exists`);
      continue;
    }
    const sourceRecord = await repo.getSource(
      revRecord.revision.sourceId,
      proposal.scope.productId
    );
    if (!sourceRecord) {
      staleReasons.push(`Evidence source '${revRecord.revision.sourceId}' no longer exists`);
      continue;
    }
    if (sourceRecord.lifecycleState === 'ARCHIVED') {
      staleReasons.push(`Evidence source '${sourceRecord.id}' is archived`);
      continue;
    }
    if (
      sourceRecord.activeRevisionId !== undefined &&
      sourceRecord.activeRevisionId !== ev.sourceRevisionId
    ) {
      staleReasons.push(
        `Evidence source revision '${ev.sourceRevisionId}' is no longer the active revision`
      );
      continue;
    }
    if (sourceRecord.activeRevisionId === undefined) {
      const latest = await repo.getLatestSourceRevision(
        revRecord.revision.sourceId,
        proposal.scope
      );
      if (latest && latest.revision.id !== ev.sourceRevisionId) {
        staleReasons.push(
          `Evidence source revision '${ev.sourceRevisionId}' has been superseded by '${latest.revision.id}'`
        );
      }
    }
  }

  for (const ref of proposal.designReferences) {
    const artifact = await repo.getDesignArtifact(ref.designArtifactId, proposal.scope.productId);
    if (!artifact) {
      staleReasons.push(`Referenced design artifact '${ref.designArtifactId}' no longer exists`);
      continue;
    }
    if (artifact.lifecycleState === 'ARCHIVED') {
      staleReasons.push(`Referenced design artifact '${ref.designArtifactId}' is archived`);
      continue;
    }
    if (artifact.activeRevisionId !== ref.designRevisionId) {
      staleReasons.push(
        `Referenced design revision '${ref.designRevisionId}' for '${ref.designArtifactId}' is no longer active`
      );
    }
  }

  return { findings, affectedRevisions, staleReasons };
}

function resolveDecisionContent(
  proposal: ClarificationProposal,
  action: FounderDecisionAction,
  selectedAlternativeId?: string,
  modifiedDecisionContent?: string
): string {
  if (action === 'approve-recommended') {
    const alt = proposal.alternatives.find((a) => a.id === proposal.recommendedAlternativeId);
    return alt ? `${alt.label}: ${alt.description}` : proposal.recommendedAlternativeId;
  }
  if (action === 'select-alternative') {
    const alt = proposal.alternatives.find((a) => a.id === selectedAlternativeId);
    return alt ? `${alt.label}: ${alt.description}` : String(selectedAlternativeId);
  }
  if (action === 'modify') {
    return modifiedDecisionContent!.trim();
  }
  if (action === 'reject') {
    return `Rejected proposal: ${proposal.question}`;
  }
  return `Deferred proposal: ${proposal.question}`;
}

function hasAssumptionsToPreserve(
  proposal: ClarificationProposal,
  findings: readonly CandidateFinding[],
  affectedRevisions: readonly RequirementRevision[]
): boolean {
  if (proposal.explicitAssumptions.length > 0) {
    return true;
  }
  if (findings.some((f) => f.type === 'unsupported-assumption')) {
    return true;
  }
  return affectedRevisions.some((r) => r.origin === 'ASSUMED' || r.evidenceBasis === 'assumption');
}

function buildFindingResolutionTransitions(
  proposal: ClarificationProposal,
  findings: readonly CandidateFinding[],
  rationale: string,
  actorId: ReturnType<typeof createActorId>,
  decidedAt: Instant
): readonly FindingResolutionPersistenceItem[] {
  const resolvedRationale = `Resolved by founder decision on proposal '${proposal.id}': ${rationale}`;
  const transitions: FindingResolutionPersistenceItem[] = [];
  for (const finding of findings) {
    if (finding.disposition !== 'OPEN') {
      continue;
    }
    const resolved = resolveFinding(finding, resolvedRationale);
    transitions.push({
      finding: resolved,
      expectedPreviousDisposition: 'OPEN',
      reconciliationRecord: {
        id: `rec-fd-${randomUUID()}`,
        entityType: 'finding',
        entityId: finding.id,
        previousDisposition: 'OPEN',
        newDisposition: 'RESOLVED',
        rationale: resolvedRationale,
        actorId,
        recordedAt: decidedAt,
        scope: proposal.scope
      }
    });
  }
  return transitions;
}

export function computeBulkPreviewDigest(items: readonly BulkDecisionSelectionItem[]): string {
  const canonical = [...items]
    .sort((a, b) => (a.proposalId < b.proposalId ? -1 : a.proposalId > b.proposalId ? 1 : 0))
    .map((item) => [
      item.proposalId,
      item.expectedVersion,
      item.expectedInputDigest,
      item.expectedRecommendedAlternativeId
    ]);
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export class RecordFounderDecisionUseCase {
  constructor(private readonly deps: FounderDecisionUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly proposalId: string;
    readonly action: FounderDecisionAction;
    readonly expectedVersion: number;
    readonly expectedInputDigest: string;
    readonly selectedAlternativeId?: string;
    readonly modifiedDecisionContent?: string;
    readonly rationale: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly proposal: ClarificationProposal;
    readonly decision: FounderDecisionRecord;
    readonly readiness: DecisionQueueReadinessSummary;
    readonly resolvedFindingIds: readonly string[];
  }> {
    const { session, scope } = await verifySessionAndScope(
      this.deps,
      input.productId,
      input.sessionId
    );
    const proposal = await this.deps.requirementsRepository.getClarificationProposal(
      input.proposalId as ClarificationProposalId,
      scope
    );
    if (!proposal || (proposal.sessionId !== undefined && proposal.sessionId !== session.id)) {
      throw new ClarificationProposalNotFoundError(
        `ClarificationProposal '${input.proposalId}' not found in discovery session '${session.id}'`
      );
    }

    authorizeFounderDecision(this.deps.authorizer, input.actor, proposal.authorityClass);

    if (proposal.status === 'STALE' || proposal.status === 'SUPERSEDED') {
      throw new StaleClarificationProposalError(
        proposal.id,
        `Proposal is '${proposal.status}' and must be refreshed before deciding`
      );
    }
    if (!isActionableClarificationProposalStatus(proposal.status)) {
      throw new InvalidTransitionError(
        `Cannot apply decision '${input.action}' to proposal '${proposal.id}' in status '${proposal.status}'`
      );
    }
    if (proposal.version !== input.expectedVersion) {
      throw new OptimisticConcurrencyConflictError(
        `ClarificationProposal '${proposal.id}' version conflict: expected ${input.expectedVersion}, actual ${proposal.version}`
      );
    }
    if (proposal.inputDigest !== input.expectedInputDigest) {
      throw new StaleClarificationProposalError(
        proposal.id,
        `Proposal inputDigest changed (expected '${input.expectedInputDigest}', actual '${proposal.inputDigest}')`
      );
    }

    const freshness = await inspectProposalLiveFreshness(
      this.deps.requirementsRepository,
      proposal
    );
    if (freshness.staleReasons.length > 0) {
      throw new StaleClarificationProposalError(
        proposal.id,
        freshness.staleReasons.join('; '),
        freshness.staleReasons
      );
    }

    const actorId = createActorId(input.actor.id);
    const decidedAt = now();
    const decisionId = createFounderDecisionId(`fdec-${randomUUID()}`);

    let founderEvidenceSourceId: SourceId | undefined;
    let founderEvidenceSourceRevisionId: SourceRevisionId | undefined;
    let founderEvidenceRef: ReturnType<typeof createEvidenceReference> | undefined;

    if (input.action === 'modify') {
      const modifiedContent = (input.modifiedDecisionContent ?? '').trim();
      if (modifiedContent.length === 0) {
        throw new DomainError("modifiedDecisionContent is required for action 'modify'");
      }
      const sourceId = createSourceId(
        `founder-decision-${scope.initiativeId}-${proposal.id}`.slice(0, 128)
      );
      const markdownText = [
        `# Founder Decision Modification (${proposal.id})`,
        '',
        `- **Proposal ID**: ${proposal.id}`,
        `- **Proposal Version**: ${proposal.version}`,
        `- **Input Digest**: ${proposal.inputDigest}`,
        `- **Actor**: ${input.actor.name} (${actorId})`,
        `- **Decided At**: ${decidedAt}`,
        `- **Question**: ${proposal.question}`,
        `- **Affected Scope**: ${proposal.affectedScopeSummary}`,
        '',
        '## Modified Decision Content',
        '',
        modifiedContent,
        '',
        '## Rationale',
        '',
        input.rationale.trim(),
        '',
        '## Cited Proposal Evidence',
        ...proposal.evidence.map((e) => `- ${e.sourceRevisionId} (${e.locator})`)
      ].join('\n');

      const captured = await this.deps.requirementsRepository.captureSourceRevision({
        sourceId,
        sourceType: 'knowledge-document',
        category: 'feature-intent',
        intakeMethod: 'paste',
        title: `Founder Decision Evidence: ${proposal.question.slice(0, 80)}`,
        markdownText,
        capturedAt: decidedAt,
        actorId,
        scope
      });

      founderEvidenceSourceId = captured.revision.sourceId;
      founderEvidenceSourceRevisionId = captured.revision.id;
      const firstLocator = captured.locatorIndex[0]?.locator ?? createEvidenceLocator('#L1');
      founderEvidenceRef = createEvidenceReference(captured.revision.id, firstLocator);
    }

    const updatedProposal = applyFounderDecisionToProposal(proposal, {
      action: input.action,
      decisionId,
      rationale: input.rationale,
      actorId,
      decidedAt,
      selectedAlternativeId:
        input.action === 'approve-recommended'
          ? proposal.recommendedAlternativeId
          : input.selectedAlternativeId,
      modifiedDecisionContent: input.modifiedDecisionContent,
      founderEvidenceSourceRevisionId
    });

    const existingDecisions = await this.deps.requirementsRepository.listFounderDecisionRecords(
      scope,
      { proposalId: proposal.id }
    );
    const { decisionRevision, supersedesDecisionId } =
      resolveNextDecisionRevision(existingDecisions);

    const isAcceptAction =
      input.action === 'approve-recommended' ||
      input.action === 'select-alternative' ||
      input.action === 'modify';

    const isAcceptedAssumption =
      isAcceptAction &&
      hasAssumptionsToPreserve(proposal, freshness.findings, freshness.affectedRevisions);

    const decision = createFounderDecisionRecord({
      id: decisionId,
      decisionRevision,
      supersedesDecisionId,
      proposalId: proposal.id,
      proposalVersionBefore: proposal.version,
      proposalVersionAfter: updatedProposal.version,
      proposalInputDigest: proposal.inputDigest,
      scope,
      sessionId: session.id,
      contextManifestId: proposal.contextManifestId,
      contextManifestHash: proposal.contextManifestHash,
      action: input.action,
      authorityClass: proposal.authorityClass,
      selectedAlternativeId: updatedProposal.selectedAlternativeId,
      decisionContent: resolveDecisionContent(
        proposal,
        input.action,
        input.selectedAlternativeId,
        input.modifiedDecisionContent
      ),
      rationale: input.rationale,
      actorId,
      actorName: input.actor.name,
      actorType: input.actor.actorType,
      decidedAt,
      findingIds: proposal.findingIds,
      affectedRequirementRevisionIds: proposal.affectedRequirementRevisionIds,
      evidence: proposal.evidence,
      designReferences: proposal.designReferences,
      recordedAssumptions: proposal.explicitAssumptions,
      isAcceptedAssumption,
      founderEvidenceSourceId,
      founderEvidenceSourceRevisionId,
      founderEvidenceRef
    });

    const findingTransitions = isAcceptAction
      ? buildFindingResolutionTransitions(
          proposal,
          freshness.findings,
          input.rationale,
          actorId,
          decidedAt
        )
      : [];

    await this.deps.requirementsRepository.recordFounderDecision({
      proposal: updatedProposal,
      expectedProposalVersion: proposal.version,
      decision,
      findingTransitions
    });

    const allProposals = await this.deps.requirementsRepository.listClarificationProposals(scope, {
      sessionId: session.id,
      includeHistory: true
    });
    const remediationPaths =
      await this.deps.requirementsRepository.listClarificationRemediationPaths(scope, {
        sessionId: session.id
      });
    const readiness = evaluateDecisionQueueReadiness(allProposals, remediationPaths);

    OperationalLogger.log('command.executed', {
      command: 'record_founder_decision',
      proposalId: proposal.id,
      decisionId: decision.id,
      action: input.action,
      actorId
    });

    return {
      proposal: updatedProposal,
      decision,
      readiness,
      resolvedFindingIds: findingTransitions.map((t) => t.finding.id)
    };
  }
}

export class PreviewBulkFounderDecisionsUseCase {
  constructor(private readonly deps: FounderDecisionUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly items: readonly BulkDecisionSelectionItem[];
    readonly actor: AuthenticatedActor;
  }) {
    if (input.items.length === 0 || input.items.length > 50) {
      throw new DomainError('Bulk decision preview requires between 1 and 50 items');
    }
    const seenIds = new Set<string>();
    for (const item of input.items) {
      if (seenIds.has(item.proposalId)) {
        throw new DomainError(`Duplicate proposalId '${item.proposalId}' in bulk selection`);
      }
      seenIds.add(item.proposalId);
    }

    const { session, scope } = await verifySessionAndScope(
      this.deps,
      input.productId,
      input.sessionId
    );
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Bulk decision preview requires an authenticated human actor, received '${input.actor.actorType}'`
      );
    }

    const allProposals = await this.deps.requirementsRepository.listClarificationProposals(scope, {
      sessionId: session.id,
      includeHistory: true
    });
    const proposalById = new Map(allProposals.map((p) => [p.id as string, p]));

    const previewItems = [];
    const authorityClasses = new Set<ProposalAuthorityClass>();
    const reqRevCounts = new Map<string, number>();
    const designArtCounts = new Map<string, number>();
    const findingIdsToResolve = new Set<string>();
    const assumptionsToPreserve: string[] = [];
    let proposalsWithAssumptionsCount = 0;
    let allEligible = true;
    const simulatedApprovedIds = new Set<string>();

    for (const item of input.items) {
      const proposal = proposalById.get(item.proposalId);
      if (!proposal) {
        throw new ClarificationProposalNotFoundError(
          `ClarificationProposal '${item.proposalId}' not found in discovery session '${session.id}'`
        );
      }
      authorizeFounderDecision(this.deps.authorizer, input.actor, proposal.authorityClass);
      authorityClasses.add(proposal.authorityClass);

      for (const r of proposal.affectedRequirementRevisionIds) {
        reqRevCounts.set(r, (reqRevCounts.get(r) ?? 0) + 1);
      }
      for (const d of proposal.designReferences) {
        designArtCounts.set(d.designArtifactId, (designArtCounts.get(d.designArtifactId) ?? 0) + 1);
      }

      let conflictReason: string | undefined;
      let staleReason: string | undefined;
      if (proposal.status === 'STALE' || proposal.status === 'SUPERSEDED') {
        staleReason = `Proposal is '${proposal.status}' and must be refreshed`;
      } else if (!isActionableClarificationProposalStatus(proposal.status)) {
        conflictReason = `Proposal is already '${proposal.status}'`;
      } else if (proposal.version !== item.expectedVersion) {
        conflictReason = `Version mismatch: expected ${item.expectedVersion}, actual ${proposal.version}`;
      } else if (proposal.inputDigest !== item.expectedInputDigest) {
        staleReason = `Input digest changed since preview`;
      } else if (proposal.recommendedAlternativeId !== item.expectedRecommendedAlternativeId) {
        conflictReason = `Recommended alternative changed`;
      } else {
        const freshness = await inspectProposalLiveFreshness(
          this.deps.requirementsRepository,
          proposal
        );
        if (freshness.staleReasons.length > 0) {
          staleReason = freshness.staleReasons.join('; ');
        }
      }

      const eligible = conflictReason === undefined && staleReason === undefined;
      if (!eligible) {
        allEligible = false;
      } else {
        simulatedApprovedIds.add(proposal.id);
        for (const fid of proposal.findingIds) {
          findingIdsToResolve.add(fid);
        }
      }

      if (proposal.explicitAssumptions.length > 0) {
        proposalsWithAssumptionsCount += 1;
        assumptionsToPreserve.push(...proposal.explicitAssumptions);
      }

      const recAlt = proposal.alternatives.find((a) => a.id === proposal.recommendedAlternativeId);
      previewItems.push({
        proposalId: proposal.id,
        question: proposal.question,
        status: proposal.status,
        authorityClass: proposal.authorityClass,
        version: proposal.version,
        inputDigest: proposal.inputDigest,
        recommendedAlternativeId: proposal.recommendedAlternativeId,
        recommendedAlternativeLabel: recAlt?.label ?? proposal.recommendedAlternativeId,
        explicitAssumptions: [...proposal.explicitAssumptions],
        eligible,
        ...(conflictReason !== undefined ? { conflictReason } : {}),
        ...(staleReason !== undefined ? { staleReason } : {})
      });
    }

    const remediationPaths =
      await this.deps.requirementsRepository.listClarificationRemediationPaths(scope, {
        sessionId: session.id
      });
    const currentReadiness = evaluateDecisionQueueReadiness(allProposals, remediationPaths);
    const remainingBlocking = currentReadiness.blockingProposalIds.filter(
      (id) => !simulatedApprovedIds.has(id)
    );

    return {
      previewDigest: computeBulkPreviewDigest(input.items),
      eligible: allEligible,
      items: previewItems,
      relatedness: {
        sharedSessionId: session.id,
        sharedInitiativeId: scope.initiativeId,
        authorityClasses: Array.from(authorityClasses),
        sharedRequirementRevisionIds: Array.from(reqRevCounts.entries())
          .filter(([, count]) => count > 1)
          .map(([id]) => id),
        sharedDesignArtifactIds: Array.from(designArtCounts.entries())
          .filter(([, count]) => count > 1)
          .map(([id]) => id)
      },
      impactSummary: {
        selectedCount: input.items.length,
        findingsToResolveCount: findingIdsToResolve.size,
        remainingBlockingCount: remainingBlocking.length,
        willClearDecisionQueue:
          remainingBlocking.length === 0 && currentReadiness.openRemediationCount === 0
      },
      assumptionsSummary: {
        proposalsWithAssumptionsCount,
        assumptionsToPreserve: Array.from(new Set(assumptionsToPreserve)),
        notice:
          'Accepted assumptions remain assumptions in the decision ledger and are never upgraded to established facts.'
      }
    };
  }
}

export class BulkApproveFounderDecisionsUseCase {
  constructor(private readonly deps: FounderDecisionUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly items: readonly BulkDecisionSelectionItem[];
    readonly rationale: string;
    readonly previewDigest?: string;
    readonly actor: AuthenticatedActor;
  }): Promise<{
    readonly bulkBatchId: string;
    readonly proposals: readonly ClarificationProposal[];
    readonly decisions: readonly FounderDecisionRecord[];
    readonly readiness: DecisionQueueReadinessSummary;
    readonly resolvedFindingIds: readonly string[];
  }> {
    if (input.items.length === 0 || input.items.length > 50) {
      throw new DomainError('Bulk approval requires between 1 and 50 items');
    }
    const seenIds = new Set<string>();
    for (const item of input.items) {
      if (seenIds.has(item.proposalId)) {
        throw new DomainError(`Duplicate proposalId '${item.proposalId}' in bulk approval`);
      }
      seenIds.add(item.proposalId);
    }

    if (input.previewDigest !== undefined) {
      const actualDigest = computeBulkPreviewDigest(input.items);
      if (actualDigest !== input.previewDigest) {
        throw new OptimisticConcurrencyConflictError(
          `Bulk preview digest mismatch: expected '${input.previewDigest}', actual '${actualDigest}'`
        );
      }
    }

    const { session, scope } = await verifySessionAndScope(
      this.deps,
      input.productId,
      input.sessionId
    );
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Bulk founder approval requires an authenticated human actor, received '${input.actor.actorType}'`
      );
    }

    const actorId = createActorId(input.actor.id);
    const decidedAt = now();
    const bulkBatchId = createDecisionBulkBatchId(`fbatch-${randomUUID()}`);

    const persistenceItems: RecordFounderDecisionPersistenceParams[] = [];
    const deduplicatedTransitionsByFindingId = new Map<string, FindingResolutionPersistenceItem>();

    for (const item of input.items) {
      const proposal = await this.deps.requirementsRepository.getClarificationProposal(
        item.proposalId as ClarificationProposalId,
        scope
      );
      if (!proposal || (proposal.sessionId !== undefined && proposal.sessionId !== session.id)) {
        throw new ClarificationProposalNotFoundError(
          `ClarificationProposal '${item.proposalId}' not found in discovery session '${session.id}'`
        );
      }
      authorizeFounderDecision(this.deps.authorizer, input.actor, proposal.authorityClass);

      if (proposal.status === 'STALE' || proposal.status === 'SUPERSEDED') {
        throw new StaleClarificationProposalError(
          proposal.id,
          `Proposal is '${proposal.status}' and must be refreshed before bulk approval`
        );
      }
      if (!isActionableClarificationProposalStatus(proposal.status)) {
        throw new InvalidTransitionError(
          `Cannot bulk-approve proposal '${proposal.id}' in status '${proposal.status}'`
        );
      }
      if (proposal.version !== item.expectedVersion) {
        throw new OptimisticConcurrencyConflictError(
          `ClarificationProposal '${proposal.id}' version conflict: expected ${item.expectedVersion}, actual ${proposal.version}`
        );
      }
      if (proposal.inputDigest !== item.expectedInputDigest) {
        throw new StaleClarificationProposalError(
          proposal.id,
          `Proposal inputDigest changed (expected '${item.expectedInputDigest}', actual '${proposal.inputDigest}')`
        );
      }
      if (proposal.recommendedAlternativeId !== item.expectedRecommendedAlternativeId) {
        throw new OptimisticConcurrencyConflictError(
          `ClarificationProposal '${proposal.id}' recommendedAlternativeId changed`
        );
      }

      const freshness = await inspectProposalLiveFreshness(
        this.deps.requirementsRepository,
        proposal
      );
      if (freshness.staleReasons.length > 0) {
        throw new StaleClarificationProposalError(
          proposal.id,
          freshness.staleReasons.join('; '),
          freshness.staleReasons
        );
      }

      const decisionId = createFounderDecisionId(`fdec-${randomUUID()}`);
      const updatedProposal = applyFounderDecisionToProposal(proposal, {
        action: 'approve-recommended',
        decisionId,
        rationale: input.rationale,
        actorId,
        decidedAt,
        selectedAlternativeId: proposal.recommendedAlternativeId
      });

      const existingDecisions = await this.deps.requirementsRepository.listFounderDecisionRecords(
        scope,
        {
          proposalId: proposal.id
        }
      );
      const { decisionRevision, supersedesDecisionId } =
        resolveNextDecisionRevision(existingDecisions);

      const decision = createFounderDecisionRecord({
        id: decisionId,
        decisionRevision,
        supersedesDecisionId,
        proposalId: proposal.id,
        proposalVersionBefore: proposal.version,
        proposalVersionAfter: updatedProposal.version,
        proposalInputDigest: proposal.inputDigest,
        scope,
        sessionId: session.id,
        contextManifestId: proposal.contextManifestId,
        contextManifestHash: proposal.contextManifestHash,
        action: 'approve-recommended',
        authorityClass: proposal.authorityClass,
        selectedAlternativeId: proposal.recommendedAlternativeId,
        decisionContent: resolveDecisionContent(proposal, 'approve-recommended'),
        rationale: input.rationale,
        actorId,
        actorName: input.actor.name,
        actorType: input.actor.actorType,
        decidedAt,
        findingIds: proposal.findingIds,
        affectedRequirementRevisionIds: proposal.affectedRequirementRevisionIds,
        evidence: proposal.evidence,
        designReferences: proposal.designReferences,
        recordedAssumptions: proposal.explicitAssumptions,
        isAcceptedAssumption: hasAssumptionsToPreserve(
          proposal,
          freshness.findings,
          freshness.affectedRevisions
        ),
        bulkBatchId
      });

      const transitions = buildFindingResolutionTransitions(
        proposal,
        freshness.findings,
        input.rationale,
        actorId,
        decidedAt
      );
      for (const t of transitions) {
        if (!deduplicatedTransitionsByFindingId.has(t.finding.id)) {
          deduplicatedTransitionsByFindingId.set(t.finding.id, t);
        }
      }

      persistenceItems.push({
        proposal: updatedProposal,
        expectedProposalVersion: proposal.version,
        decision,
        findingTransitions: transitions
      });
    }

    const deduplicatedFindingTransitions = Array.from(deduplicatedTransitionsByFindingId.values());
    await this.deps.requirementsRepository.recordBulkFounderDecisions({
      items: persistenceItems,
      deduplicatedFindingTransitions
    });

    const allProposals = await this.deps.requirementsRepository.listClarificationProposals(scope, {
      sessionId: session.id,
      includeHistory: true
    });
    const remediationPaths =
      await this.deps.requirementsRepository.listClarificationRemediationPaths(scope, {
        sessionId: session.id
      });
    const readiness = evaluateDecisionQueueReadiness(allProposals, remediationPaths);

    OperationalLogger.log('command.executed', {
      command: 'bulk_approve_founder_decisions',
      bulkBatchId,
      proposalCount: persistenceItems.length,
      actorId
    });

    return {
      bulkBatchId,
      proposals: persistenceItems.map((i) => i.proposal),
      decisions: persistenceItems.map((i) => i.decision),
      readiness,
      resolvedFindingIds: deduplicatedFindingTransitions.map((t) => t.finding.id)
    };
  }
}

export class ListFounderDecisionsUseCase {
  constructor(private readonly deps: FounderDecisionUseCaseDeps) {}

  async execute(input: {
    readonly productId: string;
    readonly sessionId: string;
    readonly proposalId?: string;
  }): Promise<{
    readonly sessionId: string;
    readonly scope: InitiativeScope;
    readonly decisions: readonly FounderDecisionRecord[];
  }> {
    const productId = createProductId(input.productId);
    const sessionId = createDiscoverySessionId(input.sessionId);
    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
    if (!session) {
      throw new DiscoverySessionNotFoundError(sessionId);
    }
    if (session.scope.kind !== 'initiative') {
      throw new DomainError('Founder decisions require an initiative-scoped discovery session');
    }
    if (session.scope.productId !== productId) {
      throw new CrossScopeOwnershipError(
        `Session '${sessionId}' does not belong to product '${productId}'`
      );
    }

    const decisions = await this.deps.requirementsRepository.listFounderDecisionRecords(
      session.scope,
      {
        sessionId: session.id,
        ...(input.proposalId !== undefined
          ? { proposalId: input.proposalId as ClarificationProposalId }
          : {})
      }
    );

    return {
      sessionId: session.id,
      scope: session.scope,
      decisions
    };
  }
}

function resolveNextDecisionRevision(existingDecisions: readonly FounderDecisionRecord[]): {
  readonly decisionRevision: number;
  readonly supersedesDecisionId?: FounderDecisionId;
} {
  if (existingDecisions.length === 0) {
    return { decisionRevision: 1, supersedesDecisionId: undefined };
  }
  const latest = existingDecisions.reduce((best, current) =>
    current.decisionRevision > best.decisionRevision ? current : best
  );
  return {
    decisionRevision: latest.decisionRevision + 1,
    supersedesDecisionId: latest.id
  };
}
