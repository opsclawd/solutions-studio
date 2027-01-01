import { createHash, randomUUID } from 'node:crypto';
import {
  BEHAVIOR_CHANGE_KINDS,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  computeBehavioralSpecInputDigest,
  createCandidateFinding,
  createConfirmedDesignObservation,
  createEpicBehavioralSpecId,
  createEpicBehavioralSpecRevision,
  createEpicBehavioralSpecRevisionId,
  createEpicCompilationCandidateId,
  createEvidenceReference,
  createFindingId,
  createInitiativeId,
  createProductId,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  detectDeterministicBehavioralSpecGaps,
  EpicBehavioralSpecValidationError,
  EpicCompilationCandidateNotFoundError,
  evaluateDesignBranchPolicy,
  isBlockingCandidateFinding,
  isBlockingClarificationProposal,
  now as nowInstant,
  UI_BEHAVIORAL_GAP_KINDS,
  type AuthenticatedActor,
  type BehaviorChangeKind,
  type BehavioralSpecAssumption,
  type BehavioralSpecBaselineResolution,
  type BehavioralSpecPinnedInputs,
  type BehavioralSpecSection,
  type BehavioralSpecSectionKey,
  type BehavioralSpecTargetContext,
  type BehavioralSpecUiContext,
  type ConfirmedDesignObservation,
  type EpicBehavioralSpecReadinessReport,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecStalenessReport,
  type InitiativeScope,
  type NormativeSpecClause,
  type PolicyConstraintRevisionId,
  type RequirementRevisionId,
  type SpecDesignEvidenceRef,
  type UiBehavioralGapKind
} from '@solutions-studio/domain';
import type { ConfirmedDesignObservationInputDto } from '@solutions-studio/contracts';
import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GenerateClarificationProposalsUseCase } from '../GenerateClarificationProposalsUseCase.js';
import type { GetAuthorityBundleUseCase } from '../GetAuthorityBundleUseCase.js';
import {
  evaluateBehavioralSpecLiveReports,
  loadBehavioralSpecLiveInputs,
  mergeObservations
} from './resolveBehavioralSpecLiveState.js';

export interface CompileEpicBehavioralSpecInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
  readonly forceRecompile?: boolean;
  readonly confirmedDesignObservations?: readonly ConfirmedDesignObservationInputDto[];
}

export interface CompileEpicBehavioralSpecOutput {
  readonly specRevision: EpicBehavioralSpecRevision;
  readonly readiness: EpicBehavioralSpecReadinessReport;
  readonly staleness: EpicBehavioralSpecStalenessReport;
  readonly reusedExisting: boolean;
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
}

interface RawGeneratedSpecPayload {
  readonly sections?: readonly {
    readonly sectionKey?: BehavioralSpecSectionKey | string;
    readonly applicability?: 'applicable' | 'not-applicable' | string;
    readonly notApplicableRationale?: unknown;
    readonly summary?: unknown;
    readonly clauses?: readonly {
      readonly clauseId?: unknown;
      readonly statement?: unknown;
      readonly description?: unknown;
      readonly text?: unknown;
      readonly behaviorChangeKind?: unknown;
      readonly authorityStatus?: unknown;
      readonly observedBehaviorSummary?: unknown;
      readonly requirementRevisionIds?: unknown;
      readonly policyConstraintRevisionIds?: unknown;
      readonly sourceRefs?: readonly {
        readonly sourceRevisionId?: unknown;
        readonly locator?: unknown;
      }[];
      readonly observedRepoRefs?: readonly {
        readonly snapshotId?: unknown;
        readonly commitSha?: unknown;
        readonly filePath?: unknown;
        readonly contentHash?: unknown;
        readonly locator?: unknown;
      }[];
      readonly designRefs?: readonly {
        readonly designArtifactId?: unknown;
        readonly designRevisionId?: unknown;
        readonly screenId?: unknown;
        readonly regionRef?: unknown;
        readonly assetPath?: unknown;
      }[];
      readonly actors?: unknown;
      readonly failureAndRecoveryPaths?: unknown;
      readonly isExplicitExclusion?: unknown;
    }[];
  }[];
  readonly uiContext?: {
    readonly uiApplicability?: 'applicable' | 'not-applicable' | string;
    readonly notApplicableRationale?: unknown;
    readonly knownInteractions?: readonly {
      readonly interactionId?: unknown;
      readonly screenId?: unknown;
      readonly regionRef?: unknown;
      readonly trigger?: unknown;
      readonly action?: unknown;
      readonly expectedBehavior?: unknown;
      readonly behavior?: unknown;
      readonly description?: unknown;
      readonly stateRequirements?: unknown;
      readonly authorityStatus?: unknown;
      readonly confirmedObservationId?: unknown;
      readonly requirementRevisionIds?: unknown;
    }[];
    readonly unresolvedBehavioralGaps?: readonly {
      readonly gapId?: unknown;
      readonly kind?: unknown;
      readonly screenId?: unknown;
      readonly description?: unknown;
      readonly statement?: unknown;
      readonly message?: unknown;
    }[];
  };
  readonly assumptions?: readonly (
    | string
    | {
        readonly assumptionId?: unknown;
        readonly statement?: unknown;
        readonly description?: unknown;
        readonly assumption?: unknown;
        readonly text?: unknown;
      }
  )[];
}

const VALID_BEHAVIOR_CHANGE_KINDS = new Set<string>(BEHAVIOR_CHANGE_KINDS);
const VALID_UI_GAP_KINDS = new Set<string>(UI_BEHAVIORAL_GAP_KINDS);

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extractJsonObject(raw: string): RawGeneratedSpecPayload {
  const trimmed = asTrimmedString(raw);
  let candidate = trimmed;
  if (trimmed.startsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    const lastFence = trimmed.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      candidate = trimmed.slice(firstNewline + 1, lastFence).trim();
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch (err) {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } else {
      throw err;
    }
  }
  if (!isRecord(parsed)) {
    throw new EpicBehavioralSpecValidationError(
      'Generated behavioral spec output must be a JSON object'
    );
  }
  return parsed as RawGeneratedSpecPayload;
}

export class CompileEpicBehavioralSpecUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly jobRepo: IBackgroundJobRepository,
    private readonly generationGateway: IGenerationGateway,
    private readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase,
    private readonly authz: IAuthorizationPolicy,
    private readonly generateClarificationProposalsUseCase?: GenerateClarificationProposalsUseCase
  ) {}

  async execute(input: CompileEpicBehavioralSpecInput): Promise<CompileEpicBehavioralSpecOutput> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const scope: InitiativeScope = { kind: 'initiative', productId, initiativeId };
    const now = nowInstant();
    const live = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });

    // Validate request confirmedDesignObservations if provided
    const validatedRequestObs: ConfirmedDesignObservation[] = [];
    if (input.confirmedDesignObservations && input.confirmedDesignObservations.length > 0) {
      if (input.actor.actorType !== 'human') {
        throw new EpicBehavioralSpecValidationError(
          'Only an authenticated human actor may supply confirmedDesignObservations'
        );
      }
      for (const obsDto of input.confirmedDesignObservations) {
        const rev = await this.requirementsRepo.getDesignArtifactRevision(
          obsDto.designRevisionId,
          scope
        );
        const prodRev = rev
          ? rev
          : await this.requirementsRepo.getDesignArtifactRevision(obsDto.designRevisionId, {
              kind: 'product',
              productId
            });
        if (!prodRev || prodRev.designArtifactId !== obsDto.designArtifactId) {
          throw new EpicBehavioralSpecValidationError(
            `Confirmed observation references unknown design revision '${obsDto.designRevisionId}' for artifact '${obsDto.designArtifactId}'`
          );
        }
        const screen = prodRev.screens.find((s) => s.screenId === obsDto.screenId);
        if (!screen) {
          throw new EpicBehavioralSpecValidationError(
            `Confirmed observation references unknown screen '${obsDto.screenId}' in design revision '${obsDto.designRevisionId}'`
          );
        }
        if (
          obsDto.regionRef &&
          !(screen.regions ?? []).some((r) => r.regionRef === obsDto.regionRef)
        ) {
          throw new EpicBehavioralSpecValidationError(
            `Confirmed observation references unknown region '${obsDto.regionRef}' on screen '${obsDto.screenId}'`
          );
        }
        validatedRequestObs.push(
          createConfirmedDesignObservation({
            observationId: obsDto.observationId,
            designArtifactId: obsDto.designArtifactId,
            designRevisionId: obsDto.designRevisionId,
            screenId: obsDto.screenId,
            ...(obsDto.regionRef ? { regionRef: obsDto.regionRef } : {}),
            observedElement: obsDto.observedElement,
            ...(obsDto.behavioralNote ? { behavioralNote: obsDto.behavioralNote } : {}),
            confirmedBy: input.actor.id,
            confirmedAt: now
          })
        );
      }
    }

    if (validatedRequestObs.length > 0) {
      await this.epicCompilationRepo.upsertCandidateConfirmedDesignObservations({
        candidateId,
        productId,
        observations: validatedRequestObs
      });
    }

    const confirmedObservations = mergeObservations(
      live.persistedConfirmedObservations,
      validatedRequestObs
    );

    // Baseline resolution
    let baselineResolution: BehavioralSpecBaselineResolution;
    const pinnedBaselineId = candidate.inputManifest.approvedBaselineId;
    const pinnedBaselineDigest = candidate.inputManifest.approvedBaselineDigest;

    if (pinnedBaselineId) {
      const bundle = await this.getAuthorityBundleUseCase.execute({
        baselineId: pinnedBaselineId,
        scope
      });
      const bundleReqIds = new Set(bundle.requirements.map((r) => r.id));
      const liveReqIds = new Set(live.acceptedRequirements.map((r) => r.id));
      const bundlePolIds = new Set(bundle.policyConstraints.map((p) => p.id));
      const livePolIds = new Set(live.acceptedPolicies.map((p) => p.id));

      const sameReqs =
        bundleReqIds.size === liveReqIds.size &&
        [...bundleReqIds].every((id) => liveReqIds.has(id));
      const samePols =
        bundlePolIds.size === livePolIds.size &&
        [...bundlePolIds].every((id) => livePolIds.has(id));

      if (sameReqs && samePols) {
        baselineResolution = {
          mode: 'reused-existing',
          pinnedBaselineId,
          ...(pinnedBaselineDigest ? { pinnedBaselineDigest } : {}),
          rationale: `Canonical requirements and policies are unchanged; reusing approved baseline '${pinnedBaselineId}'.`
        };
      } else {
        baselineResolution = {
          mode: 'pending-successor',
          predecessorBaselineId: pinnedBaselineId,
          rationale: `Canonical requirements or policies have evolved beyond baseline '${pinnedBaselineId}'; successor baseline will be frozen upon approval.`
        };
      }
    } else {
      baselineResolution = {
        mode: 'pending-baseline',
        rationale:
          'No approved baseline is currently pinned; an immutable baseline must be frozen upon approval.'
      };
    }

    // Build targetContext
    const target = candidate.inputManifest.target;
    const planningMode =
      target.mode === 'greenfield-planning-only' ? 'greenfield-planning-only' : 'brownfield-delta';

    let targetContext: BehavioralSpecTargetContext;
    if (target.mode === 'greenfield-planning-only') {
      const hasSeed =
        target.targetStatus === 'seeded-pending-revalidation' && Boolean(target.seedEvidenceRef);
      targetContext = {
        mode: 'greenfield-planning-only',
        prospectiveRepositorySlug: target.prospectiveRepositorySlug,
        ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
        hasObservedImplementation: hasSeed,
        ...(hasSeed && target.seedEvidenceRef
          ? {
              repositorySnapshotId: target.seedEvidenceRef.repositorySnapshotId,
              commitSha: target.seedEvidenceRef.commitSha,
              repositorySnapshotManifestDigest: target.seedEvidenceRef.manifestDigest,
              seedAttestedBy: target.seedEvidenceRef.attestedBy,
              seedAttestedAt: target.seedEvidenceRef.attestedAt
            }
          : {}),
        statedLimitations: hasSeed
          ? [
              `Seeded greenfield target '${target.prospectiveRepositorySlug}' has seed evidence pending full revalidation.`,
              'Architecture policy and foundation remain deferred to #181/#182; execution remains gated.'
            ]
          : [
              `No observed implementation exists for prospective repository '${target.prospectiveRepositorySlug}'.`,
              'Architecture policy and foundation remain deferred to #181/#182; execution remains gated.'
            ]
      };
    } else {
      if (
        !target.repositorySnapshotId ||
        !target.commitSha ||
        !target.repositorySnapshotManifestDigest
      ) {
        throw new EpicBehavioralSpecValidationError(
          `Brownfield target '${target.repositorySlug}' is missing a pinned verified repository snapshot`
        );
      }
      targetContext = {
        mode: 'brownfield-delta',
        repositoryId: target.repositoryId,
        repositorySlug: target.repositorySlug,
        repositorySnapshotId: target.repositorySnapshotId,
        commitSha: target.commitSha,
        repositorySnapshotManifestDigest: target.repositorySnapshotManifestDigest,
        hasObservedImplementation: true,
        observedCapabilityRefs: []
      };
    }

    const designBranch = candidate.inputManifest.designBranch;
    const designPolicy = evaluateDesignBranchPolicy(designBranch, {
      hasLiveDesignRevisions: live.liveDesignRevisionIds.length > 0
    });
    const uiApplicability: 'applicable' | 'not-applicable' = designPolicy.isDesignActive
      ? 'applicable'
      : 'not-applicable';

    const pinnedInputs: BehavioralSpecPinnedInputs = {
      ...(pinnedBaselineId ? { baselineId: pinnedBaselineId } : {}),
      ...(pinnedBaselineDigest ? { baselineDigest: pinnedBaselineDigest } : {}),
      pinnedRequirementRevisionIds: live.acceptedRequirements.map((r) => r.id),
      pinnedPolicyConstraintRevisionIds: live.acceptedPolicies.map((p) => p.id),
      pinnedSourceRevisions: live.activeSourceRevisions,
      pinnedDecisionRevisions: live.decisionRevisions,
      ...(candidate.inputManifest.contextManifestId
        ? { contextManifestId: candidate.inputManifest.contextManifestId }
        : {}),
      ...(candidate.inputManifest.contextManifestHash
        ? { contextManifestDigest: candidate.inputManifest.contextManifestHash }
        : {}),
      ...(targetContext.hasObservedImplementation
        ? {
            repositorySnapshotId: targetContext.repositorySnapshotId,
            commitSha: targetContext.commitSha,
            repositorySnapshotManifestDigest: targetContext.repositorySnapshotManifestDigest
          }
        : {}),
      designRevisionIds: live.liveDesignRevisionIds,
      confirmedDesignObservations: confirmedObservations
    };

    const specInputDigest = computeBehavioralSpecInputDigest({
      planningMode,
      uiApplicability,
      pinnedInputs
    });

    const existingLatest = await this.epicCompilationRepo.getLatestBehavioralSpecRevision(
      candidateId,
      productId
    );
    if (
      !input.forceRecompile &&
      existingLatest &&
      existingLatest.specInputDigest === specInputDigest
    ) {
      const reports = evaluateBehavioralSpecLiveReports({
        spec: existingLatest,
        live,
        extraConfirmedObservations: validatedRequestObs
      });
      if (!reports.staleness.isStale) {
        return {
          specRevision: existingLatest,
          readiness: reports.readiness,
          staleness: reports.staleness,
          reusedExisting: true,
          newFindingsCount: 0,
          newProposalsCount: 0
        };
      }
    }

    // Load design revision metadata for exact designReferences
    const designRefMap = new Map<string, SpecDesignEvidenceRef>();
    for (const revId of live.liveDesignRevisionIds) {
      const rev =
        (await this.requirementsRepo.getDesignArtifactRevision(revId, scope)) ??
        (await this.requirementsRepo.getDesignArtifactRevision(revId, {
          kind: 'product',
          productId
        }));
      if (rev) {
        designRefMap.set(rev.id, {
          designArtifactId: rev.designArtifactId,
          designRevisionId: rev.id,
          revisionNumber: rev.revision,
          manifestDigest: rev.manifestDigest,
          visualIntentStatus: rev.visualIntentStatus,
          ...(rev.screens[0]?.screenId ? { screenId: rev.screens[0].screenId } : {}),
          ...(rev.screens[0]?.assetPaths[0] ? { assetPath: rev.screens[0].assetPaths[0] } : {})
        });
      }
    }

    // Build generation prompt
    const prompt = this.buildPrompt({
      candidateId,
      planningMode,
      targetContext,
      uiApplicability,
      live,
      designRefs: Array.from(designRefMap.values()),
      confirmedObservations
    });

    const genResult = await this.generationGateway.generate({
      prompt
    });

    const specId = existingLatest?.specId ?? createEpicBehavioralSpecId(`ebspec-${candidateId}`);
    const revisionNumber = (existingLatest?.revisionNumber ?? 0) + 1;
    const revisionId = createEpicBehavioralSpecRevisionId(`ebsrev-${randomUUID()}`);

    let built: {
      readonly sections: BehavioralSpecSection[];
      readonly uiContext: BehavioralSpecUiContext;
      readonly assumptions: BehavioralSpecAssumption[];
      readonly draftSpec: EpicBehavioralSpecRevision;
    };

    try {
      built = this.parseAndBuildDraftSpec({
        rawText: genResult.text,
        specId,
        revisionId,
        revisionNumber,
        existingLatest,
        productId,
        initiativeId,
        candidateId,
        planningMode,
        targetContext,
        uiApplicability,
        baselineResolution,
        pinnedInputs,
        live,
        designRefMap,
        actorId: input.actor.id,
        now
      });
    } catch (firstErr) {
      const errorDetail = firstErr instanceof Error ? firstErr.message : String(firstErr);
      const repairPrompt = [
        prompt,
        '',
        '--- REPAIR REQUIRED ---',
        `Your previous response failed validation with error: ${errorDetail}`,
        'Return ONLY a single valid raw JSON object matching the exact schema above (no markdown fences, no commentary, no fenced code blocks inside string values, non-empty required strings, valid enum values).',
        `Previous invalid response (truncated): ${genResult.text.slice(0, 2000)}`
      ].join('\n');
      const repairResult = await this.generationGateway.generate({
        prompt: repairPrompt
      });
      built = this.parseAndBuildDraftSpec({
        rawText: repairResult.text,
        specId,
        revisionId,
        revisionNumber,
        existingLatest,
        productId,
        initiativeId,
        candidateId,
        planningMode,
        targetContext,
        uiApplicability,
        baselineResolution,
        pinnedInputs,
        live,
        designRefMap,
        actorId: input.actor.id,
        now
      });
    }

    const { sections, uiContext, assumptions, draftSpec } = built;

    // Run deterministic gap detectors and persist new findings
    const detectedGaps = detectDeterministicBehavioralSpecGaps(draftSpec);
    const existingStableKeys = new Set(
      live.findings.map((f) => f.stableKey).filter((k): k is string => Boolean(k))
    );
    const newFindingIds: string[] = [];
    const fallbackEvidence = live.activeSourceRevisions[0]
      ? [createEvidenceReference(live.activeSourceRevisions[0].revisionId, 'line:1' as never)]
      : [];

    for (const gap of detectedGaps) {
      const stableKeyDigest = createHash('sha256').update(gap.stableKey).digest('hex');
      if (existingStableKeys.has(stableKeyDigest)) continue;
      const finding = createCandidateFinding({
        id: createFindingId(`find-spec-${randomUUID()}`),
        type: gap.findingType,
        affectedRequirementRevisions: gap.affectedRequirementRevisionIds,
        evidence: gap.evidence.length > 0 ? gap.evidence : fallbackEvidence,
        discoveredBy: 'heuristic',
        disposition: 'OPEN',
        scope,
        severity: gap.severity,
        impact: gap.summary,
        missingEvidence: gap.missingEvidence,
        stableKey: stableKeyDigest,
        analysisSource: 'deterministic',
        ...(pinnedBaselineId ? { baselineId: pinnedBaselineId } : {})
      });
      await this.requirementsRepo.saveCandidateFinding(finding);
      newFindingIds.push(finding.id);
      existingStableKeys.add(stableKeyDigest);
    }

    let newProposalsCount = 0;
    if (
      newFindingIds.length > 0 &&
      this.generateClarificationProposalsUseCase &&
      (live.acceptedRequirements.length > 0 || pinnedBaselineId)
    ) {
      const proposalOut = await this.generateClarificationProposalsUseCase.execute({
        scope,
        ...(candidate.inputManifest.sessionId
          ? { sessionId: candidate.inputManifest.sessionId as never }
          : {}),
        actorId: input.actor.id
      });
      newProposalsCount = proposalOut.proposals.filter(
        (p) =>
          isBlockingClarificationProposal(p) &&
          p.findingIds.some((fid) => newFindingIds.includes(fid))
      ).length;
    }

    // Reload live findings/proposals to determine final status & readiness
    const refreshedLive = await loadBehavioralSpecLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      jobRepo: this.jobRepo,
      epicCompilationRepo: this.epicCompilationRepo
    });
    const openBlockingFindings = refreshedLive.findings.filter(isBlockingCandidateFinding);
    const openBlockingProposals = refreshedLive.proposals.filter(isBlockingClarificationProposal);

    const hasNoScopeReqs = live.acceptedRequirements.length === 0 && !pinnedBaselineId;
    const finalStatus: EpicBehavioralSpecRevision['status'] = hasNoScopeReqs
      ? 'DRAFT'
      : openBlockingFindings.length > 0 ||
          openBlockingProposals.length > 0 ||
          assumptions.some((a) => a.status !== 'accepted-by-founder') ||
          uiContext.unresolvedBehavioralGaps.length > 0
        ? 'PENDING_DECISIONS'
        : 'READY_FOR_APPROVAL';

    const finalSpec = createEpicBehavioralSpecRevision({
      id: revisionId,
      specId,
      productId,
      initiativeId,
      candidateId,
      revisionNumber,
      ...(existingLatest ? { supersedesRevisionId: existingLatest.id } : {}),
      status: finalStatus,
      authorityClassification: 'proposed-specification',
      planningMode,
      targetContext,
      sections,
      uiContext,
      assumptions,
      linkedFindingIds: openBlockingFindings.map((f) => f.id),
      linkedProposalIds: openBlockingProposals.map((p) => p.id),
      baselineResolution,
      pinnedInputs,
      createdBy: input.actor.id,
      createdAt: now
    });

    await this.epicCompilationRepo.createBehavioralSpecRevision(finalSpec);

    const reports = evaluateBehavioralSpecLiveReports({
      spec: finalSpec,
      live: refreshedLive,
      extraConfirmedObservations: validatedRequestObs
    });

    return {
      specRevision: finalSpec,
      readiness: reports.readiness,
      staleness: reports.staleness,
      reusedExisting: false,
      newFindingsCount: newFindingIds.length,
      newProposalsCount
    };
  }

  private parseAndBuildDraftSpec(input: {
    readonly rawText: string;
    readonly specId: ReturnType<typeof createEpicBehavioralSpecId>;
    readonly revisionId: ReturnType<typeof createEpicBehavioralSpecRevisionId>;
    readonly revisionNumber: number;
    readonly existingLatest?: EpicBehavioralSpecRevision;
    readonly productId: ReturnType<typeof createProductId>;
    readonly initiativeId: ReturnType<typeof createInitiativeId>;
    readonly candidateId: ReturnType<typeof createEpicCompilationCandidateId>;
    readonly planningMode: 'greenfield-planning-only' | 'brownfield-delta';
    readonly targetContext: BehavioralSpecTargetContext;
    readonly uiApplicability: 'applicable' | 'not-applicable';
    readonly baselineResolution: BehavioralSpecBaselineResolution;
    readonly pinnedInputs: BehavioralSpecPinnedInputs;
    readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
    readonly designRefMap: ReadonlyMap<string, SpecDesignEvidenceRef>;
    readonly actorId: AuthenticatedActor['id'];
    readonly now: ReturnType<typeof nowInstant>;
  }): {
    readonly sections: BehavioralSpecSection[];
    readonly uiContext: BehavioralSpecUiContext;
    readonly assumptions: BehavioralSpecAssumption[];
    readonly draftSpec: EpicBehavioralSpecRevision;
  } {
    const rawPayload = extractJsonObject(input.rawText);

    const pinnedReqIds = new Set<string>(input.live.acceptedRequirements.map((r) => r.id));
    const pinnedPolIds = new Set<string>(input.live.acceptedPolicies.map((p) => p.id));
    const pinnedSourceRevIds = new Set<string>(
      input.live.activeSourceRevisions.map((s) => s.revisionId)
    );
    const defaultScreenId = Array.from(input.designRefMap.values()).find(
      (d) => d.screenId
    )?.screenId;

    const rawSectionsList = Array.isArray(rawPayload.sections) ? rawPayload.sections : [];

    const sections: BehavioralSpecSection[] = BEHAVIORAL_SPEC_SECTION_KEYS.map((sectionKey) => {
      const rawSec = rawSectionsList.find((s) => isRecord(s) && s.sectionKey === sectionKey);
      if (rawSec?.applicability === 'not-applicable') {
        return {
          sectionKey,
          title: BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey],
          applicability: 'not-applicable',
          notApplicableRationale:
            asTrimmedString(rawSec.notApplicableRationale) ||
            `Section '${sectionKey}' is not applicable to this epic.`,
          summary: asTrimmedString(rawSec.summary) || 'Not applicable.',
          clauses: []
        };
      }

      const rawClauses = Array.isArray(rawSec?.clauses) ? rawSec.clauses : [];
      const clauses: NormativeSpecClause[] = [];
      for (let idx = 0; idx < rawClauses.length; idx++) {
        const c = rawClauses[idx];
        if (!isRecord(c)) continue;
        const statement =
          asTrimmedString(c.statement) || asTrimmedString(c.description) || asTrimmedString(c.text);
        if (!statement) continue;

        const reqIds = asStringArray(c.requirementRevisionIds).filter(
          (id): id is RequirementRevisionId => pinnedReqIds.has(id)
        );
        const polIds = asStringArray(c.policyConstraintRevisionIds).filter(
          (id): id is PolicyConstraintRevisionId => pinnedPolIds.has(id)
        );

        const sourceRefs = (Array.isArray(c.sourceRefs) ? c.sourceRefs : [])
          .filter(
            (sr): sr is { readonly sourceRevisionId: string; readonly locator: string } =>
              isRecord(sr) &&
              typeof sr.sourceRevisionId === 'string' &&
              pinnedSourceRevIds.has(sr.sourceRevisionId) &&
              asTrimmedString(sr.locator).length > 0
          )
          .flatMap((sr) => {
            try {
              return [
                createEvidenceReference(sr.sourceRevisionId as never, sr.locator.trim() as never)
              ];
            } catch {
              return [];
            }
          });

        const designRefs = (Array.isArray(c.designRefs) ? c.designRefs : [])
          .map((dr) => {
            if (!isRecord(dr) || typeof dr.designRevisionId !== 'string') return undefined;
            const pinned = input.designRefMap.get(dr.designRevisionId);
            if (!pinned) return undefined;
            const screenId = asTrimmedString(dr.screenId);
            const regionRef = asTrimmedString(dr.regionRef);
            const assetPath = asTrimmedString(dr.assetPath);
            return {
              ...pinned,
              ...(screenId ? { screenId } : {}),
              ...(regionRef ? { regionRef } : {}),
              ...(assetPath ? { assetPath } : {})
            };
          })
          .filter((d): d is SpecDesignEvidenceRef => d !== undefined);

        const hasCanonicalBacking = reqIds.length > 0 || polIds.length > 0;
        const rawAuthority = asTrimmedString(c.authorityStatus);
        const authorityStatus: NormativeSpecClause['authorityStatus'] =
          rawAuthority === 'unaccepted-assumption'
            ? 'unaccepted-assumption'
            : hasCanonicalBacking && rawAuthority !== 'proposed-derived'
              ? 'canonical-approved'
              : 'proposed-derived';

        const observedRepoRefs = (Array.isArray(c.observedRepoRefs) ? c.observedRepoRefs : [])
          .filter(
            (rr): rr is Record<string, unknown> =>
              isRecord(rr) &&
              input.targetContext.hasObservedImplementation &&
              rr.snapshotId === input.targetContext.repositorySnapshotId &&
              rr.commitSha === input.targetContext.commitSha &&
              asTrimmedString(rr.filePath).length > 0
          )
          .map((rr) => ({
            snapshotId: rr.snapshotId as never,
            commitSha: rr.commitSha as string,
            filePath: asTrimmedString(rr.filePath),
            ...(asTrimmedString(rr.contentHash)
              ? { contentHash: asTrimmedString(rr.contentHash) }
              : {}),
            ...(asTrimmedString(rr.locator) ? { locator: asTrimmedString(rr.locator) } : {})
          }));

        const observedBehaviorSummary = asTrimmedString(c.observedBehaviorSummary);
        const rawBehaviorKind = asTrimmedString(c.behaviorChangeKind);
        const behaviorChangeKind: BehaviorChangeKind = VALID_BEHAVIOR_CHANGE_KINDS.has(
          rawBehaviorKind
        )
          ? (rawBehaviorKind as BehaviorChangeKind)
          : input.planningMode === 'greenfield-planning-only'
            ? 'new-planned'
            : 'changed-delta';

        const actors = asStringArray(c.actors);
        const failureAndRecoveryPaths = asStringArray(c.failureAndRecoveryPaths);

        clauses.push({
          clauseId: asTrimmedString(c.clauseId) || `${sectionKey}-clause-${idx + 1}`,
          sectionKey,
          statement,
          behaviorChangeKind,
          authorityStatus,
          ...(observedBehaviorSummary ? { observedBehaviorSummary } : {}),
          requirementRevisionIds: reqIds,
          policyConstraintRevisionIds: polIds,
          sourceRefs,
          observedRepoRefs,
          designRefs,
          ...(actors.length > 0 ? { actors } : {}),
          ...(failureAndRecoveryPaths.length > 0 ? { failureAndRecoveryPaths } : {}),
          ...(typeof c.isExplicitExclusion === 'boolean'
            ? { isExplicitExclusion: c.isExplicitExclusion }
            : {})
        });
      }

      return {
        sectionKey,
        title: BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey],
        applicability: 'applicable',
        summary:
          asTrimmedString(rawSec?.summary) ||
          `Grounded specification for ${BEHAVIORAL_SPEC_SECTION_TITLES[sectionKey]}.`,
        clauses
      };
    });

    const rawUiContext = isRecord(rawPayload.uiContext) ? rawPayload.uiContext : undefined;
    const effectiveUiApplicability =
      rawUiContext?.uiApplicability === 'not-applicable' ||
      rawUiContext?.uiApplicability === 'applicable'
        ? rawUiContext.uiApplicability
        : input.uiApplicability;

    const rawKnownInteractions = Array.isArray(rawUiContext?.knownInteractions)
      ? rawUiContext.knownInteractions
      : [];
    const knownInteractions: BehavioralSpecUiContext['knownInteractions'][number][] = [];
    for (let idx = 0; idx < rawKnownInteractions.length; idx++) {
      const ki = rawKnownInteractions[idx];
      if (!isRecord(ki)) continue;
      const screenId = asTrimmedString(ki.screenId) || defaultScreenId || '';
      const trigger = asTrimmedString(ki.trigger) || asTrimmedString(ki.action);
      const expectedBehavior =
        asTrimmedString(ki.expectedBehavior) ||
        asTrimmedString(ki.behavior) ||
        asTrimmedString(ki.description);
      if (!screenId || !trigger || !expectedBehavior) continue;

      const reqIds = asStringArray(ki.requirementRevisionIds).filter(
        (id): id is RequirementRevisionId => pinnedReqIds.has(id)
      );
      const regionRef = asTrimmedString(ki.regionRef);
      const confirmedObservationId = asTrimmedString(ki.confirmedObservationId);
      knownInteractions.push({
        interactionId: asTrimmedString(ki.interactionId) || `ui-int-${idx + 1}`,
        screenId,
        ...(regionRef ? { regionRef } : {}),
        trigger,
        expectedBehavior,
        stateRequirements: asStringArray(ki.stateRequirements),
        authorityStatus:
          reqIds.length > 0 && ki.authorityStatus === 'canonical-approved'
            ? 'canonical-approved'
            : 'proposed-design-observation',
        ...(confirmedObservationId ? { confirmedObservationId } : {}),
        requirementRevisionIds: reqIds
      });
    }

    const rawGaps = Array.isArray(rawUiContext?.unresolvedBehavioralGaps)
      ? rawUiContext.unresolvedBehavioralGaps
      : [];
    const unresolvedBehavioralGaps: BehavioralSpecUiContext['unresolvedBehavioralGaps'][number][] =
      [];
    for (let idx = 0; idx < rawGaps.length; idx++) {
      const g = rawGaps[idx];
      if (!isRecord(g)) continue;
      const description =
        asTrimmedString(g.description) ||
        asTrimmedString(g.statement) ||
        asTrimmedString(g.message);
      if (!description) continue;
      const rawKind = asTrimmedString(g.kind);
      const kind: UiBehavioralGapKind = VALID_UI_GAP_KINDS.has(rawKind)
        ? (rawKind as UiBehavioralGapKind)
        : 'ungrounded-design-behavior';
      const screenId = asTrimmedString(g.screenId);
      unresolvedBehavioralGaps.push({
        gapId: asTrimmedString(g.gapId) || `ui-gap-${idx + 1}`,
        kind,
        ...(screenId ? { screenId } : {}),
        description
      });
    }

    const uiContext: BehavioralSpecUiContext =
      effectiveUiApplicability === 'not-applicable' && input.uiApplicability === 'not-applicable'
        ? {
            uiApplicability: 'not-applicable',
            notApplicableRationale:
              asTrimmedString(rawUiContext?.notApplicableRationale) ||
              'No UI surfaces or design artifacts are required for this epic.',
            designReferences: Array.from(input.designRefMap.values()),
            knownInteractions: [],
            unresolvedBehavioralGaps: []
          }
        : {
            uiApplicability: 'applicable',
            designReferences: Array.from(input.designRefMap.values()),
            knownInteractions,
            unresolvedBehavioralGaps,
            visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE
          };

    const rawAssumptions = Array.isArray(rawPayload.assumptions) ? rawPayload.assumptions : [];
    const assumptions: BehavioralSpecAssumption[] = [];
    for (let idx = 0; idx < rawAssumptions.length; idx++) {
      const a = rawAssumptions[idx];
      let assumptionId = `asm-${idx + 1}`;
      let statement = '';
      if (typeof a === 'string') {
        statement = a.trim();
      } else if (isRecord(a)) {
        assumptionId = asTrimmedString(a.assumptionId) || `asm-${idx + 1}`;
        statement =
          asTrimmedString(a.statement) ||
          asTrimmedString(a.description) ||
          asTrimmedString(a.assumption) ||
          asTrimmedString(a.text);
      }
      if (!statement) continue;

      const escapedId = assumptionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const idBoundaryRegex = new RegExp(`(?<![A-Za-z0-9_-])${escapedId}(?![A-Za-z0-9_-])`);
      const matchingDecision = input.live.founderDecisions.find(
        (d) =>
          d.recordedAssumptions.some((ra) => ra.trim().toLowerCase() === statement.toLowerCase()) ||
          idBoundaryRegex.test(d.decisionContent)
      );

      if (matchingDecision) {
        if (matchingDecision.action === 'reject') {
          assumptions.push({
            assumptionId,
            statement,
            status: 'rejected',
            founderDecisionId: matchingDecision.id,
            acceptedBy: matchingDecision.actorId,
            acceptedAt: matchingDecision.decidedAt,
            rationale: matchingDecision.rationale
          });
          continue;
        }
        if (matchingDecision.isAcceptedAssumption) {
          assumptions.push({
            assumptionId,
            statement,
            status: 'accepted-by-founder',
            founderDecisionId: matchingDecision.id,
            acceptedBy: matchingDecision.actorId,
            acceptedAt: matchingDecision.decidedAt,
            rationale: matchingDecision.rationale
          });
          continue;
        }
      }

      assumptions.push({
        assumptionId,
        statement,
        status: 'unaccepted'
      });
    }

    const draftSpec = createEpicBehavioralSpecRevision({
      id: input.revisionId,
      specId: input.specId,
      productId: input.productId,
      initiativeId: input.initiativeId,
      candidateId: input.candidateId,
      revisionNumber: input.revisionNumber,
      ...(input.existingLatest ? { supersedesRevisionId: input.existingLatest.id } : {}),
      status: 'DRAFT',
      authorityClassification: 'proposed-specification',
      planningMode: input.planningMode,
      targetContext: input.targetContext,
      sections,
      uiContext,
      assumptions,
      linkedFindingIds: [],
      linkedProposalIds: [],
      baselineResolution: input.baselineResolution,
      pinnedInputs: input.pinnedInputs,
      createdBy: input.actorId,
      createdAt: input.now
    });

    return { sections, uiContext, assumptions, draftSpec };
  }

  private buildPrompt(input: {
    readonly candidateId: string;
    readonly planningMode: 'greenfield-planning-only' | 'brownfield-delta';
    readonly targetContext: BehavioralSpecTargetContext;
    readonly uiApplicability: 'applicable' | 'not-applicable';
    readonly live: Awaited<ReturnType<typeof loadBehavioralSpecLiveInputs>>;
    readonly designRefs: readonly SpecDesignEvidenceRef[];
    readonly confirmedObservations: readonly ConfirmedDesignObservation[];
  }): string {
    const allowedBehaviorKinds =
      input.planningMode === 'greenfield-planning-only'
        ? '"new-planned" | "constraint"'
        : '"existing-observed" | "new-planned" | "changed-delta" | "removed-delta" | "constraint"';

    return [
      'EPIC_BEHAVIORAL_SPEC_COMPILATION_V1',
      `Candidate: ${input.candidateId}`,
      `PlanningMode: ${input.planningMode}`,
      `UiApplicability: ${input.uiApplicability}`,
      `TargetContext: ${JSON.stringify(input.targetContext)}`,
      `AcceptedRequirements: ${JSON.stringify(
        input.live.acceptedRequirements.map((r) => ({
          revisionId: r.id,
          requirementId: r.requirementId,
          statement: r.statement,
          evidence: r.evidence
        }))
      )}`,
      `AcceptedPolicies: ${JSON.stringify(
        input.live.acceptedPolicies.map((p) => ({
          revisionId: p.id,
          statement: p.statement
        }))
      )}`,
      `PinnedSources: ${JSON.stringify(input.live.activeSourceRevisions)}`,
      `FounderDecisions: ${JSON.stringify(
        input.live.founderDecisions.map((d) => ({
          id: d.id,
          proposalId: d.proposalId,
          action: d.action,
          decisionContent: d.decisionContent,
          rationale: d.rationale,
          recordedAssumptions: d.recordedAssumptions,
          isAcceptedAssumption: d.isAcceptedAssumption
        }))
      )}`,
      `DesignReferences: ${JSON.stringify(input.designRefs)}`,
      `ConfirmedDesignObservations: ${JSON.stringify(input.confirmedObservations)}`,
      '',
      'Return ONLY a single raw JSON object (no markdown fences, no commentary, no fenced code blocks inside any string) matching this exact schema:',
      '{',
      '  "sections": [',
      '    {',
      `      "sectionKey": ${BEHAVIORAL_SPEC_SECTION_KEYS.map((k) => `"${k}"`).join(' | ')},`,
      '      "applicability": "applicable" | "not-applicable",',
      '      "notApplicableRationale": "required non-empty string if applicability is not-applicable",',
      '      "summary": "concise section summary string",',
      '      "clauses": [',
      '        {',
      '          "clauseId": "short unique id e.g. obj-1",',
      '          "statement": "required non-empty normative statement string",',
      `          "behaviorChangeKind": ${allowedBehaviorKinds},`,
      '          "authorityStatus": "canonical-approved" | "proposed-derived" | "unaccepted-assumption",',
      '          "requirementRevisionIds": ["exact revisionId from AcceptedRequirements"],',
      '          "policyConstraintRevisionIds": ["exact revisionId from AcceptedPolicies"],',
      '          "sourceRefs": [{"sourceRevisionId": "exact revisionId from PinnedSources", "locator": "line:1"}],',
      '          "observedRepoRefs": [],',
      '          "designRefs": [{"designArtifactId": "...", "designRevisionId": "...", "screenId": "..."}],',
      '          "actors": ["actor name"],',
      '          "failureAndRecoveryPaths": ["failure/recovery rule"],',
      '          "isExplicitExclusion": false',
      '        }',
      '      ]',
      '    }',
      '  ],',
      '  "uiContext": {',
      `    "uiApplicability": "${input.uiApplicability}",`,
      '    "notApplicableRationale": "required non-empty string if uiApplicability is not-applicable",',
      '    "knownInteractions": [',
      '      {',
      '        "interactionId": "ui-int-1",',
      '        "screenId": "required non-empty screen id",',
      '        "regionRef": "optional region ref",',
      '        "trigger": "required non-empty trigger string",',
      '        "expectedBehavior": "required non-empty expected behavior string",',
      '        "stateRequirements": ["loading", "empty", "error"],',
      '        "authorityStatus": "canonical-approved" | "proposed-design-observation",',
      '        "requirementRevisionIds": ["exact revisionId from AcceptedRequirements"]',
      '      }',
      '    ],',
      '    "unresolvedBehavioralGaps": [',
      '      {',
      '        "gapId": "ui-gap-1",',
      `        "kind": ${UI_BEHAVIORAL_GAP_KINDS.map((k) => `"${k}"`).join(' | ')},`,
      '        "screenId": "optional screen id",',
      '        "description": "required non-empty gap description"',
      '      }',
      '    ]',
      '  },',
      '  "assumptions": [',
      '    { "assumptionId": "asm-1", "statement": "required non-empty assumption statement" }',
      '  ]',
      '}',
      'Rules: include all 10 sectionKeys; cite only pinned revision IDs from the inputs above; never include fenced code blocks inside string values; treat FounderDecisions as authoritative human decisions already made for this initiative—incorporate them into sections and uiContext.knownInteractions, do NOT re-emit already-decided gaps in uiContext.unresolvedBehavioralGaps (return [] if no genuinely undecided UI gaps remain), and do NOT invent new unaccepted assumptions for matters already decided in FounderDecisions.'
    ].join('\n');
  }
}
