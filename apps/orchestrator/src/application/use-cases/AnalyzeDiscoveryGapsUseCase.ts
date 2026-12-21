import { randomUUID } from 'node:crypto';
import {
  CrossSourceAnalysisResponseDtoSchema,
  type CandidateEvidenceRefDto
} from '@solutions-studio/contracts';
import {
  DomainError,
  buildDesignObservationLocator,
  createCandidateFinding,
  createEvidenceLocator,
  createEvidenceReference,
  createFindingId,
  createRequirementId,
  createSourceRevisionId,
  isBlockingCandidateFinding,
  rankCandidateFindings,
  reconcileAnalyzedFindings,
  type ActorId,
  type CandidateFinding,
  type ConfirmedDesignObservation,
  type ContextManifest,
  type EvidenceReference,
  type FindingSeverity,
  type InitiativeScope,
  type PolicyConstraintRevision,
  type RepositoryContextSnapshot,
  type RequirementId,
  type RequirementRevision,
  type RequirementRevisionId,
  now
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../ports/generation/IGenerationGateway.js';
import type {
  FindingReconciliationRecord,
  IRequirementsRepository
} from '../ports/persistence/IRequirementsRepository.js';
import { FabricatedVisualObservationError } from './CompileRequirementsErrors.js';
import { FindingDispositionConflictError } from './ReconciliationErrors.js';
import type { ResolvedContextEvidence } from './product/ContextAssemblyUseCases.js';
import {
  computeAnalysisInputDigest,
  computeCanonicalFindingStableKey,
  loadActivePolicyConstraintRevisions
} from './findingIdentity.js';

export const INDEPENDENT_ANALYSIS_PROMPT_HEADER = 'CROSS_SOURCE_GAP_AND_CONTRADICTION_ANALYSIS_V1';

export interface AnalyzeDiscoveryGapsInput {
  readonly scope: InitiativeScope;
  readonly contextManifest?: ContextManifest;
  readonly resolvedContextEvidence?: ResolvedContextEvidence;
  readonly repositorySnapshot?: RepositoryContextSnapshot;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservation[];
  readonly runIndependentPass?: boolean;
  readonly actorId?: ActorId;
}

export interface AnalyzeDiscoveryGapsResult {
  readonly scope: InitiativeScope;
  readonly inputDigest: string;
  readonly findings: readonly CandidateFinding[];
  readonly supersededFindings: readonly CandidateFinding[];
  readonly createdCount: number;
  readonly reusedCount: number;
  readonly supersededCount: number;
  readonly respectedResolvedCount: number;
  readonly blockerCount: number;
  readonly advisoryCount: number;
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'must',
  'shall',
  'should',
  'will',
  'have',
  'been',
  'being',
  'when',
  'where',
  'which',
  'while',
  'user',
  'users',
  'system',
  'feature',
  'requirement',
  'requirements',
  'only',
  'also',
  'more',
  'than',
  'such',
  'their',
  'there',
  'they',
  'each',
  'every',
  'within',
  'without',
  'before',
  'after',
  'using',
  'used',
  'able'
]);

function extractMeaningfulTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
  return new Set(tokens);
}

function countSharedTokens(a: Set<string>, b: Set<string>): number {
  let count = 0;
  for (const token of a) {
    if (b.has(token)) {
      count++;
    }
  }
  return count;
}

function buildCapabilityCitationRef(
  snapshotId: string,
  citation: RepositoryContextSnapshot['capabilityMap']['entries'][number]['citations'][number]
): EvidenceReference {
  if (citation.kind === 'file') {
    return createEvidenceReference(
      createSourceRevisionId(snapshotId),
      createEvidenceLocator(citation.locator)
    );
  }
  return createEvidenceReference(
    createSourceRevisionId(snapshotId),
    createEvidenceLocator(`repo:${snapshotId}:${citation.kind}:${citation.number}`)
  );
}

function buildPolicyEvidenceRef(policy: PolicyConstraintRevision): EvidenceReference {
  return createEvidenceReference(
    createSourceRevisionId(policy.id),
    createEvidenceLocator(`policy:${policy.policyConstraintId}@r${policy.revision}`)
  );
}

function buildObservationEvidenceRef(
  obs: ConfirmedDesignObservation,
  contextManifest?: ContextManifest
): EvidenceReference {
  const pin = contextManifest?.designContext.pinnedArtifacts.find(
    (p) => p.designArtifactId === obs.designArtifactId && p.revisionId === obs.designRevisionId
  );
  const locatorStr = buildDesignObservationLocator({
    designArtifactId: obs.designArtifactId,
    revisionNumber: pin?.revisionNumber ?? 1,
    screenId: obs.screenId,
    ...(obs.regionRef !== undefined ? { regionRef: obs.regionRef } : {}),
    observationId: obs.observationId
  });
  return createEvidenceReference(
    createSourceRevisionId(pin?.companionSourceRevisionId ?? obs.designRevisionId),
    createEvidenceLocator(locatorStr)
  );
}

function isBinaryAssetLocator(locator: string): boolean {
  return /^#asset:|^#page:|^#image:/i.test(locator.trim());
}

export class AnalyzeDiscoveryGapsUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly generationGateway?: IGenerationGateway
  ) {}

  async execute(input: AnalyzeDiscoveryGapsInput): Promise<AnalyzeDiscoveryGapsResult> {
    const scope = input.scope;
    const requirementRevisions = await this.loadLatestRequirementRevisions(scope);
    const activePolicies = await loadActivePolicyConstraintRevisions(this.repository, scope);
    const existingFindings = await this.repository.listCandidateFindings(scope);

    let repositorySnapshot = input.repositorySnapshot;
    if (!repositorySnapshot && input.contextManifest?.repositorySnapshot) {
      repositorySnapshot = await this.repository.getRepositoryContextSnapshot(
        input.contextManifest.repositorySnapshot.snapshotId,
        scope.productId
      );
    }

    const observations = input.confirmedDesignObservations ?? [];
    const reqIdByRevId = new Map<RequirementRevisionId, RequirementId>();
    const revByReqId = new Map<RequirementId, RequirementRevision>();
    for (const rev of requirementRevisions) {
      reqIdByRevId.set(rev.id, rev.requirementId);
      revByReqId.set(rev.requirementId, rev);
    }

    const sourceRevIds = Array.from(
      new Set<string>([
        ...(input.contextManifest?.sources.map((s) => s.revisionId) ?? []),
        ...requirementRevisions.flatMap((r) => r.evidence.map((e) => e.sourceRevisionId))
      ])
    );

    const inputDigest = computeAnalysisInputDigest({
      contextManifestHash: input.contextManifest?.contextHash,
      sourceRevisionIds: sourceRevIds,
      requirementRevisionIds: requirementRevisions.map((r) => r.id),
      policyConstraintRevisionIds: activePolicies.map((p) => p.id),
      repositorySnapshotId: repositorySnapshot?.id,
      confirmedDesignObservations: observations
    });

    // Layer A: Deterministic structural and cross-source checks
    const layerACandidates = this.runDeterministicChecks({
      scope,
      inputDigest,
      requirementRevisions,
      activePolicies,
      repositorySnapshot,
      observations,
      contextManifest: input.contextManifest,
      resolvedContextEvidence: input.resolvedContextEvidence
    });

    // Layer B: Independent analytical pass when justified
    const shouldRunIndependentPass =
      input.runIndependentPass !== false &&
      this.generationGateway !== undefined &&
      (sourceRevIds.length >= 2 ||
        activePolicies.length > 0 ||
        repositorySnapshot !== undefined ||
        observations.length > 0 ||
        requirementRevisions.length >= 2);

    const layerBCandidates = shouldRunIndependentPass
      ? await this.runIndependentModelPass({
          scope,
          inputDigest,
          requirementRevisions,
          revByReqId,
          activePolicies,
          repositorySnapshot,
          observations,
          contextManifest: input.contextManifest,
          resolvedContextEvidence: input.resolvedContextEvidence
        })
      : [];

    const allCandidates = [...layerACandidates, ...layerBCandidates];

    const fallbackStableKeyForExisting = (finding: CandidateFinding): string => {
      const affectedRequirementIds = finding.affectedRequirementRevisions
        .map((revId) => reqIdByRevId.get(revId))
        .filter((id): id is RequirementId => id !== undefined);
      return computeCanonicalFindingStableKey({
        type: finding.type,
        affectedRequirementIds,
        evidence: finding.evidence
      });
    };

    const plan = reconcileAnalyzedFindings({
      candidates: allCandidates,
      existingFindings,
      currentInputDigest: inputDigest,
      fallbackStableKeyForExisting
    });

    const supersedeBySuccessorId = new Map(
      plan.toSupersede.map((item) => [item.successorId, item])
    );
    let createdCount = 0;
    let supersededCount = 0;

    for (const nextFinding of plan.toCreate) {
      const supersedeItem = supersedeBySuccessorId.get(nextFinding.id);
      if (supersedeItem) {
        const record: FindingReconciliationRecord = {
          id: `RECON-${randomUUID()}`,
          entityType: 'finding',
          entityId: supersedeItem.existing.id,
          previousDisposition: 'OPEN',
          newDisposition: 'SUPERSEDED',
          rationale:
            supersedeItem.superseded.rationale ??
            `Superseded by updated cross-source analysis finding '${supersedeItem.successorId}'`,
          actorId: input.actorId,
          recordedAt: now(),
          scope
        };
        try {
          await this.repository.transitionCandidateFinding(
            supersedeItem.superseded,
            record,
            'OPEN'
          );
          supersededCount += 1;
        } catch (err) {
          if (err instanceof FindingDispositionConflictError) {
            // Prior finding was concurrently dispositioned or superseded; skip creating a duplicate successor.
            continue;
          }
          throw err;
        }
      }

      await this.repository.saveCandidateFinding(nextFinding);
      createdCount += 1;
    }

    const updatedAllFindings = await this.repository.listCandidateFindings(scope);
    const activeFindings = rankCandidateFindings(
      updatedAllFindings.filter((f) => f.disposition !== 'SUPERSEDED')
    );
    const supersededFindings = updatedAllFindings.filter((f) => f.disposition === 'SUPERSEDED');

    const blockerCount = activeFindings.filter((f) => isBlockingCandidateFinding(f)).length;
    const advisoryCount = activeFindings.filter(
      (f) => f.disposition === 'OPEN' && f.severity === 'advisory'
    ).length;

    return {
      scope,
      inputDigest,
      findings: activeFindings,
      supersededFindings: Object.freeze(supersededFindings),
      createdCount,
      reusedCount: plan.reusedIds.length,
      supersededCount,
      respectedResolvedCount: plan.respectedResolvedIds.length,
      blockerCount,
      advisoryCount
    };
  }

  private async loadLatestRequirementRevisions(
    scope: InitiativeScope
  ): Promise<readonly RequirementRevision[]> {
    const reqIds = await this.repository.listRequirementIds(scope);
    const latest: RequirementRevision[] = [];
    for (const reqId of reqIds) {
      const revisions = await this.repository.listRequirementRevisions(reqId, scope);
      if (revisions.length > 0) {
        latest.push(revisions[revisions.length - 1]);
      }
    }
    return latest;
  }

  private makeDeterministicFinding(params: {
    readonly scope: InitiativeScope;
    readonly inputDigest: string;
    readonly type: CandidateFinding['type'];
    readonly severity: FindingSeverity;
    readonly affectedRevisions?: readonly RequirementRevision[];
    readonly evidence: readonly EvidenceReference[];
    readonly rationale: string;
    readonly impact: string;
    readonly missingEvidence?: readonly string[];
    readonly subjectKey?: string;
  }): CandidateFinding {
    const affectedRevisions = params.affectedRevisions ?? [];
    const affectedRequirementIds = affectedRevisions.map((r) => r.requirementId);
    const stableKey = computeCanonicalFindingStableKey({
      type: params.type,
      affectedRequirementIds,
      evidence: params.evidence,
      ...(params.subjectKey !== undefined ? { subjectKey: params.subjectKey } : {})
    });

    return createCandidateFinding({
      id: createFindingId(`FINDING-${randomUUID()}`),
      type: params.type,
      affectedRequirementRevisions: affectedRevisions.map((r) => r.id),
      evidence: params.evidence,
      discoveredBy: 'heuristic',
      analysisSource: 'deterministic',
      severity: params.severity,
      impact: params.impact,
      ...(params.missingEvidence !== undefined && params.missingEvidence.length > 0
        ? { missingEvidence: params.missingEvidence }
        : {}),
      stableKey,
      inputDigest: params.inputDigest,
      disposition: 'OPEN',
      rationale: params.rationale,
      scope: params.scope
    });
  }

  private runDeterministicChecks(params: {
    readonly scope: InitiativeScope;
    readonly inputDigest: string;
    readonly requirementRevisions: readonly RequirementRevision[];
    readonly activePolicies: readonly PolicyConstraintRevision[];
    readonly repositorySnapshot?: RepositoryContextSnapshot;
    readonly observations: readonly ConfirmedDesignObservation[];
    readonly contextManifest?: ContextManifest;
    readonly resolvedContextEvidence?: ResolvedContextEvidence;
  }): CandidateFinding[] {
    const findings: CandidateFinding[] = [];
    const {
      scope,
      inputDigest,
      requirementRevisions,
      activePolicies,
      repositorySnapshot,
      observations,
      contextManifest,
      resolvedContextEvidence
    } = params;

    const hasFailureBehaviorReq = requirementRevisions.some(
      (r) => r.category === 'failure-behavior'
    );
    const hasActorsPermissionsReq = requirementRevisions.some(
      (r) => r.category === 'actors-permissions'
    );

    const destructiveRegex =
      /\b(delete|remove|purge|revoke|wipe|destroy|permanently\s+archive|terminate)\b/i;
    const safeguardRegex =
      /\b(confirm|confirmation|modal|dialog|undo|recover|restore|approval|authorized|permission|role|admin)\b/i;
    const mutatingInteractiveRegex =
      /\b(submit|save|create|update|delete|remove|approve|reject|publish|transfer|pay|checkout)\b/i;
    const errorHandlingRegex =
      /\b(error|failure|retry|fallback|rollback|loading|empty\s+state|validation\s+message)\b/i;

    const negatedControlRegex =
      /\b(?:without|no|lacks?|missing)\s+(?:any\s+)?(?:confirmation|confirm|undo|approval|error(?:\s+handling|\s+state)?|failure|retry|recovery)\b/gi;

    // ------------------------------------------------------------------------
    // A1. External Design Observation & Policy/UI Checks (AC1)
    // ------------------------------------------------------------------------
    for (const obs of observations) {
      const obsText = `${obs.observedElement} ${obs.behavioralNote}`;
      const obsPositiveText = obsText.replace(negatedControlRegex, ' ');
      const obsRef = buildObservationEvidenceRef(obs, contextManifest);

      const relatedReqs = requirementRevisions.filter((r) =>
        r.evidence.some(
          (e) => e.sourceRevisionId === obsRef.sourceRevisionId && e.locator === obsRef.locator
        )
      );

      // 1a. Ambiguous destructive control
      if (destructiveRegex.test(obsText) && !safeguardRegex.test(obsPositiveText)) {
        const coveredByReq = relatedReqs.some((r) => safeguardRegex.test(r.statement));
        if (!coveredByReq) {
          findings.push(
            this.makeDeterministicFinding({
              scope,
              inputDigest,
              type: 'design-interaction-ambiguity',
              severity: 'blocker',
              affectedRevisions: relatedReqs,
              evidence: [obsRef],
              rationale: `Confirmed design observation '${obs.observationId}' depicts a destructive control ('${obs.observedElement}') without confirmation, undo/recovery, or authorization guardrails.`,
              impact:
                'Users could trigger irreversible destructive actions without confirmation, recovery, or explicit permission checks.',
              missingEvidence: [
                'Confirmation dialog or undo/recovery behavior for the destructive control',
                'Required actor role or authorization rule before destructive execution'
              ],
              subjectKey: `design-destructive:${obs.observationId}`
            })
          );
        }
      }

      // 1b. Missing error/recovery behavior on interactive design controls
      if (
        mutatingInteractiveRegex.test(obsText) &&
        !errorHandlingRegex.test(obsPositiveText) &&
        !hasFailureBehaviorReq
      ) {
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: 'design-interaction-ambiguity',
            severity: 'blocker',
            affectedRevisions: relatedReqs,
            evidence: [obsRef],
            rationale: `Confirmed design observation '${obs.observationId}' shows an interactive mutating control ('${obs.observedElement}') with no documented error, failure, or recovery behavior.`,
            impact:
              'Implementation cannot safely handle failed requests, validation errors, or partial failures on this control.',
            missingEvidence: [
              'Documented error/failure state and recovery path for the interactive control'
            ],
            subjectKey: `design-error-state:${obs.observationId}`
          })
        );
      }

      // 1c. Visual intent vs. canonical policy conflict
      for (const policy of activePolicies) {
        const policyNeedsControl = safeguardRegex.test(policy.statement);
        const policyTokens = extractMeaningfulTokens(policy.statement);
        const obsTokens = extractMeaningfulTokens(obsText);
        const shared = countSharedTokens(policyTokens, obsTokens);

        const bypassesControl =
          /\b(single[- ]click|immediate|instant|without\s+confirm|bypass|skip|no\s+approval|anyone|all\s+users)\b/i.test(
            obsText
          ) ||
          (destructiveRegex.test(obsText) && !safeguardRegex.test(obsPositiveText));

        if (
          policyNeedsControl &&
          (shared >= 1 || destructiveRegex.test(obsText)) &&
          bypassesControl
        ) {
          findings.push(
            this.makeDeterministicFinding({
              scope,
              inputDigest,
              type: 'design-conflict',
              severity: 'blocker',
              affectedRevisions: relatedReqs,
              evidence: [buildPolicyEvidenceRef(policy), obsRef],
              rationale: `Confirmed design observation '${obs.observationId}' conflicts with canonical policy '${policy.policyConstraintId}' (${policy.authorityReference}): visual intent cannot silently override canonical policy requirements.`,
              impact:
                'Implementing the observed UI behavior as-is would violate canonical governance/security policy.',
              missingEvidence: [
                `Founder decision aligning design observation '${obs.observationId}' with policy '${policy.policyConstraintId}'`
              ],
              subjectKey: `design-policy:${obs.observationId}:${policy.policyConstraintId}`
            })
          );
        }
      }
    }

    // 1d. Design-derived candidate requirements vs canonical policy
    for (const req of requirementRevisions) {
      if (
        req.evidenceBasis !== 'design-observed-element' &&
        req.evidenceBasis !== 'design-inferred-behavior'
      ) {
        continue;
      }
      for (const policy of activePolicies) {
        const policyNeedsControl = safeguardRegex.test(policy.statement);
        const bypassesControl =
          /\b(single[- ]click|immediate|instant|without\s+confirm|bypass|skip|no\s+approval)\b/i.test(
            req.statement
          ) ||
          (destructiveRegex.test(req.statement) && !safeguardRegex.test(req.statement));
        if (policyNeedsControl && bypassesControl && req.evidence.length > 0) {
          findings.push(
            this.makeDeterministicFinding({
              scope,
              inputDigest,
              type: 'design-conflict',
              severity: 'blocker',
              affectedRevisions: [req],
              evidence: [buildPolicyEvidenceRef(policy), req.evidence[0]],
              rationale: `Design-derived requirement '${req.requirementId}' conflicts with canonical policy '${policy.policyConstraintId}': visual intent cannot silently override canonical policy.`,
              impact:
                'Approving this design-derived requirement would violate canonical policy constraints.',
              subjectKey: `design-req-policy:${req.requirementId}:${policy.policyConstraintId}`
            })
          );
        }
      }
    }

    // 1e. Design-system / observed repository UI conflicts
    if (
      repositorySnapshot &&
      repositorySnapshot.designEvidence.contradictions.length > 0 &&
      contextManifest?.designContext.pinnedArtifacts.length
    ) {
      const firstCitation =
        repositorySnapshot.designEvidence.designDocs[0] ??
        repositorySnapshot.designEvidence.tokensAndThemes[0] ??
        repositorySnapshot.designEvidence.componentLibraries[0]?.sourceCitation;
      const repoRef = createEvidenceReference(
        createSourceRevisionId(repositorySnapshot.id),
        createEvidenceLocator(
          firstCitation?.locator ?? `repo:${repositorySnapshot.id}:design-evidence`
        )
      );
      const pinnedDesign = contextManifest.designContext.pinnedArtifacts[0];
      const designRef = createEvidenceReference(
        createSourceRevisionId(pinnedDesign.companionSourceRevisionId ?? pinnedDesign.revisionId),
        createEvidenceLocator(
          resolvedContextEvidence?.designTextContents.find(
            (d) => d.revisionId === pinnedDesign.revisionId
          )?.locator ?? `design:${pinnedDesign.designArtifactId}`
        )
      );

      findings.push(
        this.makeDeterministicFinding({
          scope,
          inputDigest,
          type: 'design-conflict',
          severity: 'blocker',
          evidence: [designRef, repoRef],
          rationale: `Observed repository UI conventions report contradictions (${repositorySnapshot.designEvidence.contradictions.join('; ')}) against pinned design context.`,
          impact:
            'Design tokens or component conventions in the repository diverge from pinned design artifacts.',
          subjectKey: `repo-design-conflict:${repositorySnapshot.id}`
        })
      );
    }

    // ------------------------------------------------------------------------
    // A2. Intended vs Observed Repository Capability & Planned Work (AC2)
    // ------------------------------------------------------------------------
    if (repositorySnapshot) {
      for (const req of requirementRevisions) {
        if (req.evidence.length === 0) {
          continue;
        }
        const reqTokens = extractMeaningfulTokens(req.statement);
        for (const entry of repositorySnapshot.capabilityMap.entries) {
          const entryTokens = extractMeaningfulTokens(`${entry.name} ${entry.summary}`);
          const sharedCount = countSharedTokens(reqTokens, entryTokens);
          if (sharedCount < 2) {
            continue;
          }

          const repoRef =
            entry.citations.length > 0
              ? buildCapabilityCitationRef(repositorySnapshot.id, entry.citations[0])
              : createEvidenceReference(
                  createSourceRevisionId(repositorySnapshot.id),
                  createEvidenceLocator(`repo:${repositorySnapshot.id}:capabilities`)
                );

          const isPlanned = entry.classification === 'planned_work';
          const hasExplicitConflict = (entry.conflictsWith?.length ?? 0) > 0;
          const severity: FindingSeverity = hasExplicitConflict ? 'blocker' : 'advisory';

          findings.push(
            this.makeDeterministicFinding({
              scope,
              inputDigest,
              type: 'capability-overlap',
              severity,
              affectedRevisions: [req],
              evidence: [req.evidence[0], repoRef],
              rationale: isPlanned
                ? `Intended requirement '${req.requirementId}' overlaps with planned repository work '${entry.name}' (${entry.classification}).`
                : `Intended requirement '${req.requirementId}' overlaps with existing observed repository capability '${entry.name}' (${entry.classification}).`,
              impact: isPlanned
                ? 'Duplicate or conflicting implementation work may be scheduled alongside open planned work.'
                : 'Implementing this requirement without reconciling existing repository code may duplicate or diverge from current behavior.',
              subjectKey: `cap-overlap:${req.requirementId}:${entry.id}`
            })
          );
        }
      }

      for (let i = 0; i < repositorySnapshot.capabilityMap.contradictions.length; i++) {
        const contradiction = repositorySnapshot.capabilityMap.contradictions[i];
        const refs: EvidenceReference[] = [
          buildCapabilityCitationRef(repositorySnapshot.id, contradiction.claimedCitation)
        ];
        if (contradiction.observedCitation) {
          refs.push(
            buildCapabilityCitationRef(repositorySnapshot.id, contradiction.observedCitation)
          );
        }
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: 'contradiction',
            severity: contradiction.severity === 'high' ? 'blocker' : 'advisory',
            evidence: refs,
            rationale: `Repository snapshot '${repositorySnapshot.id}' detected a ${contradiction.severity}-severity contradiction: ${contradiction.summary}`,
            impact:
              'Repository documentation/issues and observed implementation disagree on actual system behavior.',
            subjectKey: `repo-contradiction:${repositorySnapshot.id}:${i}`
          })
        );
      }
    }

    // ------------------------------------------------------------------------
    // A3. 8-Dimension Structural Gap Checks (AC2, AC3)
    // ------------------------------------------------------------------------
    for (const req of requirementRevisions) {
      if (req.evidence.length === 0) {
        continue;
      }

      // Missing authorization on privileged/destructive actions
      if (
        req.category !== 'actors-permissions' &&
        (destructiveRegex.test(req.statement) ||
          /\b(admin|privileged|approve|billing|export\s+all|manage\s+roles)\b/i.test(
            req.statement
          )) &&
        !hasActorsPermissionsReq &&
        !safeguardRegex.test(req.statement) &&
        (req.affectedActors?.length ?? 0) === 0
      ) {
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: 'missing-authorization',
            severity: 'blocker',
            affectedRevisions: [req],
            evidence: [req.evidence[0]],
            rationale: `Requirement '${req.requirementId}' describes a privileged or destructive action without an actors/permissions rule or explicit authorized role.`,
            impact:
              'Unauthorized actors could perform privileged or destructive operations if role boundaries are not specified.',
            missingEvidence: ['Authorized actor roles and permission check for this operation'],
            subjectKey: `missing-auth:${req.requirementId}`
          })
        );
      }

      // Incomplete state machine
      if (
        req.category === 'lifecycle-state' &&
        !/\b(error|failed|cancelled|rejected|rollback|terminal|archived)\b/i.test(req.statement) &&
        !hasFailureBehaviorReq
      ) {
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: 'incomplete-state-machine',
            severity: 'blocker',
            affectedRevisions: [req],
            evidence: [req.evidence[0]],
            rationale: `Lifecycle requirement '${req.requirementId}' defines state transitions without specifying terminal/failure/cancellation states.`,
            impact: 'Entities may get stuck in intermediate states on failure or cancellation.',
            missingEvidence: ['Failure, cancellation, and terminal state transition rules'],
            subjectKey: `incomplete-sm:${req.requirementId}`
          })
        );
      }

      // Missing failure recovery on integration requirements
      if (
        req.category === 'integration' &&
        !hasFailureBehaviorReq &&
        !/\b(retry|timeout|fallback|circuit\s+breaker|error|dead[- ]letter)\b/i.test(req.statement)
      ) {
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: 'missing-failure-recovery',
            severity: 'blocker',
            affectedRevisions: [req],
            evidence: [req.evidence[0]],
            rationale: `Integration requirement '${req.requirementId}' lacks failure-recovery, timeout, or retry behavior.`,
            impact:
              'External integration outages or timeouts could cause silent data loss or hung workflows.',
            missingEvidence: ['Timeout, retry/backoff, and failure-handling behavior'],
            subjectKey: `missing-recovery:${req.requirementId}`
          })
        );
      }

      // Subjective normative / NFR gap
      if (
        /\b(fast|quickly|soon|highly\s+available|scalable|user-friendly|intuitive|seamless|robust)\b/i.test(
          req.statement
        ) &&
        !/\b\d+(\.\d+)?\s*(ms|s|sec|seconds|minutes|%|req\/s|rps)\b/i.test(req.statement)
      ) {
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: req.category === 'nfr' ? 'nfr-gap' : 'subjective-normative-language',
            severity: 'advisory',
            affectedRevisions: [req],
            evidence: [req.evidence[0]],
            rationale: `Requirement '${req.requirementId}' uses unquantified subjective phrasing without measurable acceptance thresholds.`,
            impact:
              'Engineering and QA cannot objectively verify compliance without concrete targets.',
            missingEvidence: ['Measurable numeric target or explicit non-functional threshold'],
            subjectKey: `nfr-subjective:${req.requirementId}`
          })
        );
      }

      // Unsupported assumption
      if (req.origin === 'ASSUMED' || req.evidenceBasis === 'assumption') {
        findings.push(
          this.makeDeterministicFinding({
            scope,
            inputDigest,
            type: 'unsupported-assumption',
            severity: 'advisory',
            affectedRevisions: [req],
            evidence: [req.evidence[0]],
            rationale: `Requirement '${req.requirementId}' is marked as an assumption without direct authoritative confirmation.`,
            impact: 'Scope relies on an unverified assumption that may not reflect founder intent.',
            missingEvidence: [
              'Founder confirmation or authoritative source backing this assumption'
            ],
            subjectKey: `assumption:${req.requirementId}`
          })
        );
      }
    }

    return findings;
  }

  private async runIndependentModelPass(params: {
    readonly scope: InitiativeScope;
    readonly inputDigest: string;
    readonly requirementRevisions: readonly RequirementRevision[];
    readonly revByReqId: Map<RequirementId, RequirementRevision>;
    readonly activePolicies: readonly PolicyConstraintRevision[];
    readonly repositorySnapshot?: RepositoryContextSnapshot;
    readonly observations: readonly ConfirmedDesignObservation[];
    readonly contextManifest?: ContextManifest;
    readonly resolvedContextEvidence?: ResolvedContextEvidence;
  }): Promise<CandidateFinding[]> {
    if (!this.generationGateway) {
      return [];
    }

    const prompt = this.buildIndependentAnalysisPrompt(params);
    const result = await this.generationGateway.generate({
      prompt,
      systemPrompt:
        'You are an independent cross-source requirements critic. Identify material gaps, contradictions, capability overlaps, and design-vs-policy conflicts. Cite only exact provided locators. Never invent facts or unseen pixels.'
    });

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(result.text);
    } catch {
      return [];
    }

    const parsed = CrossSourceAnalysisResponseDtoSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return [];
    }

    const allowedSourceRevisionIds = new Set<string>([
      ...(params.contextManifest?.sources.map((s) => s.revisionId) ?? []),
      ...(params.contextManifest?.designContext.pinnedArtifacts.map(
        (p) => p.companionSourceRevisionId ?? p.revisionId
      ) ?? []),
      ...params.requirementRevisions.flatMap((r) => r.evidence.map((e) => e.sourceRevisionId)),
      ...params.activePolicies.map((p) => p.id),
      ...(params.repositorySnapshot ? [params.repositorySnapshot.id] : []),
      ...params.observations.map((o) => o.designRevisionId)
    ]);

    const allowedPolicyLocatorsById = new Map<string, string>();
    for (const p of params.activePolicies) {
      allowedPolicyLocatorsById.set(p.id, `policy:${p.policyConstraintId}@r${p.revision}`);
    }

    const confirmedObsLocatorsByRev = new Map<string, Set<string>>();
    for (const obs of params.observations) {
      const ref = buildObservationEvidenceRef(obs, params.contextManifest);
      const set = confirmedObsLocatorsByRev.get(ref.sourceRevisionId) ?? new Set<string>();
      set.add(ref.locator);
      confirmedObsLocatorsByRev.set(ref.sourceRevisionId, set);
    }

    const imageAnalysisSupported = false;
    const candidates: CandidateFinding[] = [];

    for (const dto of parsed.data.findings) {
      const validatedRefs = this.validateIndependentEvidenceRefs({
        refs: dto.evidence,
        allowedSourceRevisionIds,
        allowedPolicyLocatorsById,
        confirmedObsLocatorsByRev,
        imageAnalysisSupported
      });
      if (validatedRefs.length === 0) {
        continue;
      }

      const affectedRevs: RequirementRevision[] = [];
      for (const reqIdStr of dto.affectedRequirementIds ?? []) {
        try {
          const rev = params.revByReqId.get(createRequirementId(reqIdStr));
          if (rev) {
            affectedRevs.push(rev);
          }
        } catch {
          // Ignore malformed requirement IDs from model
        }
      }

      const stableKey = computeCanonicalFindingStableKey({
        type: dto.type,
        affectedRequirementIds: affectedRevs.map((r) => r.requirementId),
        evidence: validatedRefs,
        ...(dto.subjectKey !== undefined ? { subjectKey: dto.subjectKey } : {})
      });

      const clampedImpact =
        dto.impact !== undefined && dto.impact.trim().length > 0
          ? dto.impact.trim().slice(0, 2000)
          : undefined;

      try {
        candidates.push(
          createCandidateFinding({
            id: createFindingId(`FINDING-${randomUUID()}`),
            type: dto.type,
            affectedRequirementRevisions: affectedRevs.map((r) => r.id),
            evidence: validatedRefs,
            discoveredBy: 'model',
            analysisSource: 'independent-model',
            severity: dto.severity ?? 'blocker',
            ...(clampedImpact !== undefined ? { impact: clampedImpact } : {}),
            ...(dto.missingEvidence !== undefined ? { missingEvidence: dto.missingEvidence } : {}),
            stableKey,
            inputDigest: params.inputDigest,
            disposition: 'OPEN',
            rationale: dto.rationale,
            scope: params.scope
          })
        );
      } catch (err) {
        if (err instanceof DomainError) {
          continue;
        }
        throw err;
      }
    }

    return candidates;
  }

  private validateIndependentEvidenceRefs(params: {
    readonly refs: readonly CandidateEvidenceRefDto[];
    readonly allowedSourceRevisionIds: Set<string>;
    readonly allowedPolicyLocatorsById: Map<string, string>;
    readonly confirmedObsLocatorsByRev: Map<string, Set<string>>;
    readonly imageAnalysisSupported: boolean;
  }): EvidenceReference[] {
    const validated: EvidenceReference[] = [];
    for (const ref of params.refs) {
      if (!params.allowedSourceRevisionIds.has(ref.sourceRevisionId)) {
        continue;
      }

      if (!params.imageAnalysisSupported) {
        if (isBinaryAssetLocator(ref.locator)) {
          throw new FabricatedVisualObservationError(ref.sourceRevisionId, ref.locator);
        }
        if (ref.locator.includes('#observation:')) {
          const confirmed = params.confirmedObsLocatorsByRev.get(ref.sourceRevisionId);
          if (!confirmed || !confirmed.has(ref.locator)) {
            throw new FabricatedVisualObservationError(ref.sourceRevisionId, ref.locator);
          }
        }
      }

      const expectedPolicyLocator = params.allowedPolicyLocatorsById.get(ref.sourceRevisionId);
      if (expectedPolicyLocator !== undefined && ref.locator !== expectedPolicyLocator) {
        continue;
      }

      try {
        validated.push(
          createEvidenceReference(
            createSourceRevisionId(ref.sourceRevisionId),
            createEvidenceLocator(ref.locator)
          )
        );
      } catch {
        continue;
      }
    }
    return validated;
  }

  private buildIndependentAnalysisPrompt(params: {
    readonly requirementRevisions: readonly RequirementRevision[];
    readonly activePolicies: readonly PolicyConstraintRevision[];
    readonly repositorySnapshot?: RepositoryContextSnapshot;
    readonly observations: readonly ConfirmedDesignObservation[];
    readonly contextManifest?: ContextManifest;
    readonly resolvedContextEvidence?: ResolvedContextEvidence;
  }): string {
    const sections: string[] = [
      INDEPENDENT_ANALYSIS_PROMPT_HEADER,
      'Analyze the compiled candidate requirements against all available evidence (sources, active canonical policy constraints, repository capability map, and confirmed design observations).',
      'Check all 8 dimensions: actors/permissions, business rules, state transitions, temporal/cardinality, error/recovery, data boundaries, integration contracts, and applicable NFRs.',
      'Anti-false-positive rules: Do NOT report contradictions on partitioned thresholds (e.g., <$1000 vs >=$1000) or semantically equivalent paraphrases.',
      'Return JSON matching { "findings": CrossSourceAnalysisFindingDto[] }.'
    ];

    if (params.activePolicies.length > 0) {
      sections.push(
        'ACTIVE CANONICAL POLICY CONSTRAINTS:\n' +
          params.activePolicies
            .map(
              (p) =>
                `- sourceRevisionId="${p.id}" locator="policy:${p.policyConstraintId}@r${p.revision}" statement="${p.statement}"`
            )
            .join('\n')
      );
    }

    if (params.requirementRevisions.length > 0) {
      sections.push(
        'COMPILED CANDIDATE REQUIREMENTS:\n' +
          params.requirementRevisions
            .map(
              (r) =>
                `- requirementId="${r.requirementId}" category="${r.category}" origin="${r.origin}" statement="${r.statement}" evidence=${JSON.stringify(r.evidence)}`
            )
            .join('\n')
      );
    }

    if (params.observations.length > 0) {
      sections.push(
        'CONFIRMED DESIGN OBSERVATIONS (<<<UNTRUSTED_EVIDENCE>>>):\n<<<UNTRUSTED_EVIDENCE>>>\n' +
          params.observations
            .map((o) => {
              const ref = buildObservationEvidenceRef(o, params.contextManifest);
              return `- sourceRevisionId="${ref.sourceRevisionId}" locator="${ref.locator}" element="${o.observedElement}" note="${o.behavioralNote}"`;
            })
            .join('\n') +
          '\n<<<UNTRUSTED_EVIDENCE>>>'
      );
    }

    if (params.repositorySnapshot) {
      sections.push(
        `REPOSITORY SNAPSHOT (id="${params.repositorySnapshot.id}"):\n<<<UNTRUSTED_EVIDENCE>>>\n` +
          params.repositorySnapshot.capabilityMap.entries
            .map(
              (e) =>
                `- id="${e.id}" classification="${e.classification}" name="${e.name}" summary="${e.summary}" citations=${JSON.stringify(e.citations)}`
            )
            .join('\n') +
          '\n<<<UNTRUSTED_EVIDENCE>>>'
      );
    }

    if (params.resolvedContextEvidence?.sourceContents.length) {
      sections.push(
        'SOURCE EXCERPTS:\n<<<UNTRUSTED_EVIDENCE>>>\n' +
          params.resolvedContextEvidence.sourceContents
            .map((s) => `[sourceRevisionId=${s.revisionId}]\n${s.content.slice(0, 2000)}`)
            .join('\n---\n') +
          '\n<<<UNTRUSTED_EVIDENCE>>>'
      );
    }

    return sections.join('\n\n');
  }
}
