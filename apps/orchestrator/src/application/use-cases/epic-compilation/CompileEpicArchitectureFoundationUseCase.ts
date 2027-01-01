import crypto from 'node:crypto';
import {
  buildAiOrchestratorConfigTemplate,
  computeFoundationInputDigest,
  createCandidateFinding,
  createClarificationProposal,
  createClarificationProposalId,
  createEpicArchitectureFoundationId,
  createEpicArchitectureFoundationRevision,
  createEpicArchitectureFoundationRevisionId,
  createEpicCompilationCandidateId,
  createFindingId,
  createInitiativeId,
  createProductId,
  detectEpicCiRuntimePrerequisites,
  EpicCompilationCandidateNotFoundError,
  type EpicCiRuntimePrerequisites,
  getTargetArchitectureMode,
  InvalidEpicCompilationTargetError,
  now as nowInstant,
  ArchitecturePolicyInvalidStateError,
  validateEpicArchitectureFoundation,
  type AdrDraftSpec,
  type ArchitectureFoundationModelingProfile,
  type ArchitectureFoundationPlanningMode,
  type ArchitectureFoundationReadinessReport,
  type ArchitectureFoundationStalenessReport,
  type AuthenticatedActor,
  type BootstrapSpecification,
  type BootstrapToolingProfile,
  type BoundedContextSpec,
  type BrownfieldDeltaSpec,
  type ContextInteractionContract,
  type DomainModelSpec,
  type EpicArchitectureFoundationRevision,
  type FoundationPinnedInputs,
  type FoundationTechnologyChoice,
  type FoundationWorkPlan,
  type LayerArchitectureSpec,
  type ObservedRepoFileRef,
  type OperatorChecklistItem,
  type RequirementRevision,
  type RequirementRevisionId,
  type ResolvedEffectiveArchitecturePolicy,
  type TestStrategySpec,
  type UbiquitousLanguageEntry
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import {
  evaluateArchitectureFoundationLiveReports,
  loadArchitectureFoundationLiveInputs
} from './resolveArchitectureFoundationLiveState.js';

export interface CompileEpicArchitectureFoundationInput {
  readonly productId: string;
  readonly initiativeId: string;
  readonly candidateId: string;
  readonly actor: AuthenticatedActor;
  readonly forceRecompile?: boolean;
}

export interface CompileEpicArchitectureFoundationResult {
  readonly foundationRevision: EpicArchitectureFoundationRevision;
  readonly readiness: ArchitectureFoundationReadinessReport;
  readonly staleness: ArchitectureFoundationStalenessReport;
  readonly reusedExisting: boolean;
  readonly newFindingsCount: number;
  readonly newProposalsCount: number;
}

function selectToolingProfile(
  effectivePolicy: ResolvedEffectiveArchitecturePolicy
): BootstrapToolingProfile {
  const langs = effectivePolicy.resolvedStackConstraints?.effective.languages ?? [];
  const primary = langs[0]?.trim() || 'TypeScript';
  const normalized = primary.toLowerCase();

  if (normalized.includes('python')) {
    return {
      primaryLanguage: primary,
      packageManagerOrBuildTool: 'uv (with committed uv.lock)',
      boundaryChecker: 'import-linter',
      linter: 'ruff',
      typechecker: 'mypy',
      testRunner: 'pytest',
      recommendedCommands: {
        build: 'uv sync --frozen',
        lint: 'uv run ruff check .',
        typecheck: 'uv run mypy src tests',
        test: 'uv run pytest',
        boundaryCheck: 'uv run lint-imports'
      },
      selectionRationale:
        'Python stack constraint matched to uv lockfile, import-linter boundary rules, ruff, mypy, and pytest.'
    };
  }

  if (normalized.includes('go')) {
    return {
      primaryLanguage: primary,
      packageManagerOrBuildTool: 'go modules (committed go.mod + go.sum)',
      boundaryChecker: 'golangci-lint (depguard)',
      linter: 'golangci-lint',
      typechecker: 'go vet',
      testRunner: 'go test',
      recommendedCommands: {
        build: 'go build ./...',
        lint: 'golangci-lint run',
        typecheck: 'go vet ./...',
        test: 'go test ./...',
        boundaryCheck: 'golangci-lint run --enable-only depguard'
      },
      selectionRationale:
        'Go stack constraint matched to go.sum lockfile, depguard boundary enforcement, go vet, and go test.'
    };
  }

  if (
    normalized.includes('typescript') ||
    normalized.includes('node') ||
    normalized.includes('ts')
  ) {
    return {
      primaryLanguage: primary,
      packageManagerOrBuildTool: 'pnpm (committed pnpm-lock.yaml)',
      boundaryChecker: 'dependency-cruiser',
      linter: 'eslint',
      typechecker: 'tsc --noEmit',
      testRunner: 'vitest',
      recommendedCommands: {
        build: 'pnpm -r --if-present build',
        lint: 'pnpm lint',
        typecheck: 'pnpm typecheck',
        test: 'pnpm -r --if-present test',
        boundaryCheck: 'pnpm boundaries'
      },
      selectionRationale:
        'TypeScript stack constraint matched to pnpm workspace lockfile, dependency-cruiser boundary rules, eslint, tsc, and vitest.'
    };
  }

  return {
    primaryLanguage: primary,
    packageManagerOrBuildTool: 'Language-appropriate package manager with committed lockfile',
    boundaryChecker: 'Language-appropriate static dependency boundary checker',
    linter: 'Language-appropriate linter',
    typechecker: 'Language-appropriate static typechecker',
    testRunner: 'Language-appropriate test runner',
    recommendedCommands: {
      build: '<build-command>',
      lint: '<lint-command>',
      typecheck: '<typecheck-command>',
      test: '<test-command>',
      boundaryCheck: '<boundary-check-command>'
    },
    selectionRationale: `No specific preset matched '${primary}'; operator selects language-appropriate tooling matching policy.`
  };
}

function buildOperatorChecklist(
  tooling: BootstrapToolingProfile,
  ciPrerequisites: EpicCiRuntimePrerequisites = {
    requiresPostgres: false,
    requiresPlaywright: false,
    reasons: []
  }
): readonly OperatorChecklistItem[] {
  const aiOrchestratorJson = JSON.stringify(buildAiOrchestratorConfigTemplate(tooling), null, 2);
  const ciExtraParts: string[] = [];
  if (ciPrerequisites.requiresPostgres) {
    ciExtraParts.push(
      'Provision PostgreSQL service/binaries (e.g., postgres service or postgresql package with initdb/pg_dump) for database integration tests.'
    );
  }
  if (ciPrerequisites.requiresPlaywright) {
    ciExtraParts.push(
      'Install Playwright Chromium browser dependencies (e.g., npx playwright install --with-deps chromium) for browser E2E tests.'
    );
  }
  const ciExtraText = ciExtraParts.length > 0 ? ` ${ciExtraParts.join(' ')}` : '';
  const ciVerificationExtra =
    ciExtraParts.length > 0
      ? ` CI provisions required runtimes (${[
          ...(ciPrerequisites.requiresPostgres ? ['PostgreSQL'] : []),
          ...(ciPrerequisites.requiresPlaywright ? ['Playwright Chromium'] : [])
        ].join(', ')}).`
      : '';

  const steps: Omit<OperatorChecklistItem, 'executionOwner' | 'executableInSdlcGraph'>[] = [
    {
      stepId: 'op-step-1-workspace-lockfile',
      order: 1,
      title: 'Initialize workspace definition and committed lockfile',
      instructions: `Create repository outside Solutions Studio with ${tooling.packageManagerOrBuildTool} and commit the lockfile.`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#workspace-and-lockfile',
      verificationExpectation: 'Lockfile is committed and reproducible install succeeds.'
    },
    {
      stepId: 'op-step-2-base-language-config',
      order: 2,
      title: 'Configure base language, linter, and typecheck settings',
      instructions: `Configure ${tooling.typechecker} and ${tooling.linter} with strict defaults.`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#language-and-static-checks',
      verificationExpectation: `${tooling.recommendedCommands.lint} and ${tooling.recommendedCommands.typecheck} execute cleanly.`
    },
    {
      stepId: 'op-step-3-real-package-and-test',
      order: 3,
      title: 'Add minimal real package export and non-vacuous test',
      instructions: `Create a real module export and at least one deterministic ${tooling.testRunner} test (no vacuous empty suite).`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#initial-package-and-test',
      verificationExpectation: `${tooling.recommendedCommands.test} executes >= 1 real test and passes.`
    },
    {
      stepId: 'op-step-4-boundary-checker',
      order: 4,
      title: 'Configure deterministic architecture boundary checker',
      instructions: `Configure ${tooling.boundaryChecker} enforcing layer and module dependency direction rules.`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#boundary-enforcement',
      verificationExpectation: `${tooling.recommendedCommands.boundaryCheck} executes and passes.`
    },
    {
      stepId: 'op-step-5-ai-orchestrator-config',
      order: 5,
      title: 'Configure target .ai-orchestrator.json validation commands',
      instructions: `Create .ai-orchestrator.json at the repository root using the exact ai-sdlc validation schema:\n${aiOrchestratorJson}`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#orchestrator-config',
      verificationExpectation:
        'Valid .ai-orchestrator.json schema with validation.commands, validation.tiers, and validation.timeout passes all configured commands locally on clean seed.'
    },
    {
      stepId: 'op-step-6-boundary-smoke-test',
      order: 6,
      title: 'Run deliberate boundary-violation smoke test and restore seed',
      instructions: `Temporarily introduce a prohibited cross-layer import, verify ${tooling.recommendedCommands.boundaryCheck} fails, then revert the violation and verify all gates pass.`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#smoke-verification',
      verificationExpectation:
        'Deliberate violation failed the boundary checker and restored seed passes all gates.'
    },
    {
      stepId: 'op-step-7-ci-and-branch-protection',
      order: 7,
      title: 'Configure CI workflow, required status check, and branch protection',
      instructions: `Ensure CI runs the exact validation gates and configure branch protection requiring that check.${ciExtraText}`,
      onboardingGuideSection: 'docs/onboarding-a-repository.md#ci-and-branch-protection',
      verificationExpectation: `Operator attests CI workflow, required check name, and branch protection.${ciVerificationExtra}`
    },
    {
      stepId: 'op-step-8-labels-and-registration',
      order: 8,
      title: 'Create required SDLC labels, verify clean tree, and register repository',
      instructions:
        'Create the required colon-delimited ai-sdlc GitHub labels (ai:in-progress, ai:pr-ready, ai:blocked, ai:failed, ai:needs-human-review, ai:run-issue, sdlc:story), ensure clean working tree, and register the repository in Solutions Studio.',
      onboardingGuideSection: 'docs/onboarding-a-repository.md#labels-and-registration',
      verificationExpectation:
        'All required ai:* and sdlc:story labels exist on GitHub and repository is ACTIVE with VERIFIED snapshot on exact baseline seed commit.'
    }
  ];

  return Object.freeze(
    steps.map((s) =>
      Object.freeze({
        ...s,
        executionOwner: 'operator-manual-outside-studio' as const,
        executableInSdlcGraph: false as const
      })
    )
  );
}

function resolveModelingProfile(
  planningMode: ArchitectureFoundationPlanningMode,
  effectivePolicy: ResolvedEffectiveArchitecturePolicy
): ArchitectureFoundationModelingProfile {
  if (planningMode === 'brownfield-delta') {
    return 'brownfield-preserve-existing';
  }
  const profileKind = effectivePolicy.basePolicy?.profileKind;
  const intensity = effectivePolicy.effectiveDecisions?.domainModelingIntensity;
  if (
    profileKind === 'lightweight-layered' ||
    intensity === 'lightweight-invariants' ||
    intensity === 'transaction-script'
  ) {
    return 'lightweight-crud-layered';
  }
  if (profileKind === 'clean-architecture-pragmatic-ddd-modular-monolith') {
    return 'pragmatic-ddd-clean-architecture';
  }
  return 'custom';
}

export class CompileEpicArchitectureFoundationUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly architecturePolicyRepo: IArchitecturePolicyRepository,
    private readonly authz: IAuthorizationPolicy,
    private readonly jobRepo?: IBackgroundJobRepository
  ) {}

  async execute(
    input: CompileEpicArchitectureFoundationInput
  ): Promise<CompileEpicArchitectureFoundationResult> {
    const productId = createProductId(input.productId);
    const initiativeId = createInitiativeId(input.initiativeId);
    const candidateId = createEpicCompilationCandidateId(input.candidateId);
    this.authz.authorize(input.actor, 'product:manage');

    const candidate = await this.epicCompilationRepo.getCandidate(candidateId, productId);
    if (!candidate || candidate.initiativeId !== initiativeId) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }

    const now = nowInstant();
    const target = candidate.inputManifest.target;

    // Never coerce missing/inaccessible/stale brownfield repo into greenfield
    if (target.mode === 'registered-execution' && target.targetStatus !== 'pinned-verified') {
      throw new InvalidEpicCompilationTargetError(
        target.blockingReason ??
          `Registered target '${target.repositorySlug}' is '${target.targetStatus}'; unknown or stale repositories cannot be compiled or coerced to greenfield`
      );
    }

    const live = await loadArchitectureFoundationLiveInputs({
      candidate,
      requirementsRepo: this.requirementsRepo,
      epicCompilationRepo: this.epicCompilationRepo,
      architecturePolicyRepo: this.architecturePolicyRepo,
      ...(this.jobRepo ? { jobRepo: this.jobRepo } : {}),
      now
    });

    if (live.effectivePolicy.status === 'missing-approval' || !live.effectivePolicy.basePolicy) {
      throw new ArchitecturePolicyInvalidStateError(
        'An approved product architecture policy is required before compiling architecture foundation'
      );
    }
    if (
      live.effectivePolicy.status === 'blocked' &&
      live.effectivePolicy.blockers.some((b) => b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY')
    ) {
      throw new ArchitecturePolicyInvalidStateError(
        live.effectivePolicy.blockers.map((b) => b.message).join('; ')
      );
    }

    const approvedBaselineId =
      candidate.inputManifest.approvedBaselineId ?? live.latestBaseline?.id;
    const approvedBaselineDigest = candidate.inputManifest.approvedBaselineDigest;
    if (!approvedBaselineId || !approvedBaselineDigest) {
      throw new EpicCompilationCandidateNotFoundError(
        `Candidate '${candidateId}' lacks an approved scope baseline`
      );
    }

    const targetArchMode = getTargetArchitectureMode(target);
    const planningMode: ArchitectureFoundationPlanningMode =
      targetArchMode === 'greenfield' ? 'greenfield-foundation' : 'brownfield-delta';
    const modelingProfile = resolveModelingProfile(planningMode, live.effectivePolicy);

    const pinnedInputs: FoundationPinnedInputs = {
      policyId: live.effectivePolicy.basePolicy.policyId,
      policyRevisionId: live.effectivePolicy.basePolicy.policyRevisionId,
      policyRevisionNumber: live.effectivePolicy.basePolicy.revisionNumber,
      policyDigest: live.effectivePolicy.basePolicy.policyDigest,
      effectivePolicyDigest:
        live.effectivePolicy.effectivePolicyDigest ?? live.effectivePolicy.basePolicy.policyDigest,
      policyProfileKind: live.effectivePolicy.basePolicy.profileKind,
      appliedExceptionRefs: live.effectivePolicy.appliedExceptions.map((e) => ({
        exceptionId: e.exceptionId,
        exceptionDigest: e.exceptionDigest
      })),
      approvedBaselineId,
      approvedBaselineDigest,
      ...(live.latestBehavioralSpec
        ? {
            behavioralSpecRevisionId: live.latestBehavioralSpec.id,
            behavioralSpecContentDigest: live.latestBehavioralSpec.specContentDigest
          }
        : {}),
      ...(candidate.inputManifest.contextManifestId
        ? { contextManifestId: candidate.inputManifest.contextManifestId }
        : {}),
      ...(candidate.inputManifest.contextManifestHash
        ? { contextManifestHash: candidate.inputManifest.contextManifestHash }
        : {}),
      pinnedSourceRevisions: candidate.inputManifest.pinnedSourceRevisions,
      pinnedDecisionRevisions: candidate.inputManifest.pinnedDecisionRevisions,
      targetContext:
        target.mode === 'greenfield-planning-only'
          ? {
              targetMode: target.mode,
              targetStatus: target.targetStatus,
              architectureOrigin: 'greenfield',
              repoEvidenceState: 'declared-unseeded-empty',
              prospectiveRepositorySlug: target.prospectiveRepositorySlug,
              ...(target.repositoryId ? { repositoryId: target.repositoryId } : {}),
              ...(target.seedEvidenceRef
                ? {
                    seedEvidenceId: target.seedEvidenceRef.seedEvidenceId,
                    seedEvidenceDigest: target.seedEvidenceRef.seedEvidenceDigest
                  }
                : {})
            }
          : {
              targetMode: target.mode,
              targetStatus: target.targetStatus,
              architectureOrigin: target.architectureOrigin ?? 'brownfield',
              repoEvidenceState: 'verified-snapshot',
              repositoryId: target.repositoryId,
              repositorySlug: target.repositorySlug,
              ...(target.repositorySnapshotId
                ? { repositorySnapshotId: target.repositorySnapshotId }
                : {}),
              ...(target.commitSha ? { commitSha: target.commitSha } : {}),
              ...(target.repositorySnapshotManifestDigest
                ? { repositorySnapshotManifestDigest: target.repositorySnapshotManifestDigest }
                : {}),
              ...(target.verifiedSeedEvidenceRef
                ? {
                    seedEvidenceId: target.verifiedSeedEvidenceRef.seedEvidenceId,
                    seedEvidenceDigest: target.verifiedSeedEvidenceRef.seedEvidenceDigest
                  }
                : {})
            }
    };

    const existingRevisions = await this.epicCompilationRepo.listArchitectureFoundationRevisions(
      candidate.id,
      productId
    );
    const latestExisting = existingRevisions[0];
    const nextInputDigest = computeFoundationInputDigest(pinnedInputs);

    if (
      !input.forceRecompile &&
      latestExisting &&
      latestExisting.status !== 'SUPERSEDED' &&
      latestExisting.foundationInputDigest === nextInputDigest
    ) {
      const reports = evaluateArchitectureFoundationLiveReports({
        revision: latestExisting,
        live
      });
      return {
        foundationRevision: latestExisting,
        readiness: reports.readiness,
        staleness: reports.staleness,
        reusedExisting: true,
        newFindingsCount: 0,
        newProposalsCount: 0
      };
    }

    // Load requirement revisions for traceability
    const scope = {
      kind: 'initiative' as const,
      productId,
      initiativeId
    };
    const baseline = await this.requirementsRepo.getRequirementsBaseline(approvedBaselineId, scope);
    const reqRevIds: RequirementRevisionId[] = baseline ? [...baseline.requirementRevisions] : [];
    const reqRevisions: RequirementRevision[] = [];
    for (const reqId of reqRevIds) {
      const rev = await this.requirementsRepo.getRequirementRevision(reqId, scope);
      if (rev) reqRevisions.push(rev);
    }
    const primaryReqIds = reqRevIds.length > 0 ? reqRevIds : [];

    // Brownfield snapshot grounding
    let brownfieldDelta: BrownfieldDeltaSpec | undefined;
    let newFindingsCount = 0;
    let newProposalsCount = 0;

    if (planningMode === 'brownfield-delta' && target.mode === 'registered-execution') {
      const snapshot = target.repositorySnapshotId
        ? await this.requirementsRepo.getRepositoryContextSnapshot(
            target.repositorySnapshotId,
            productId
          )
        : undefined;

      const observedRepoRefs: ObservedRepoFileRef[] = snapshot
        ? snapshot.manifest.collectedFiles.slice(0, 25).map((f) => ({
            snapshotId: snapshot.id,
            commitSha: snapshot.commitSha,
            filePath: f.path,
            contentHash: f.contentHash
          }))
        : [];

      const unknownEvidenceFlags: BrownfieldDeltaSpec['unknownEvidenceFlags'][number][] = [];
      if (!snapshot || snapshot.manifest.completeness === 'partial') {
        unknownEvidenceFlags.push({
          flagKey: 'partial-or-incomplete-snapshot',
          reason:
            snapshot?.manifest.omissions && snapshot.manifest.omissions.length > 0
              ? `Repository snapshot is partial (${snapshot.manifest.omissions.map((o) => o.reason).join(', ')})`
              : 'Repository snapshot completeness is partial; structural evidence may be incomplete',
          snapshotCompleteness: snapshot?.manifest.completeness ?? 'missing',
          missingDetails: snapshot?.manifest.omissions.map(
            (o) => o.detail ?? `${o.scope}:${o.reason}`
          ) ?? ['Full repository file tree']
        });
      }

      const policyConflicts: BrownfieldDeltaSpec['policyConflicts'][number][] = [];
      const hasLegacyFlatSrc = observedRepoRefs.some((r) => /^src\/[^/]+\.ts$/.test(r.filePath));
      if (
        hasLegacyFlatSrc &&
        live.effectivePolicy.effectiveDecisions?.architecturalLayering === 'clean-architecture'
      ) {
        policyConflicts.push({
          conflictKey: 'observed-flat-layout-vs-clean-architecture',
          policyRuleKey:
            live.effectivePolicy.effectiveNormativeRules?.[0]?.key ?? 'dependency-direction',
          description:
            'Observed repository uses flat src/ modules while effective policy expects clean-architecture layering; requires founder decision or scoped exception rather than silent redesign.',
          materiality: 'material',
          resolutionStatus:
            live.effectivePolicy.appliedExceptions.length > 0 ? 'resolved-by-exception' : 'open'
        });
      }

      brownfieldDelta = {
        observedSnapshotRef: {
          repositoryId: target.repositoryId,
          repositorySlug: target.repositorySlug,
          snapshotId: target.repositorySnapshotId!,
          commitSha: target.commitSha!,
          manifestDigest: target.repositorySnapshotManifestDigest!,
          completeness: snapshot?.manifest.completeness ?? 'partial'
        },
        observedArchitectureSummary:
          observedRepoRefs.length > 0
            ? `Observed ${observedRepoRefs.length} pinned file(s) at ${target.commitSha} in '${target.repositorySlug}'. Preserving existing architecture with narrow additive delta.`
            : `Snapshot '${target.repositorySnapshotId}' yielded 0 observed files; flagged for founder verification.`,
        observedConventions:
          observedRepoRefs.length > 0
            ? [
                {
                  conventionKey: 'observed-repo-layout',
                  authorityClassification: 'observed-repository-convention',
                  summary: `Observed repository paths: ${observedRepoRefs
                    .slice(0, 5)
                    .map((r) => r.filePath)
                    .join(', ')}`,
                  observedRepoRefs: observedRepoRefs.slice(0, 5)
                }
              ]
            : [],
        observedRepoRefs,
        deltaChanges: [
          'Add scoped initiative capabilities within existing observed module boundaries without altering unrelated architecture.'
        ],
        policyConflicts,
        unknownEvidenceFlags
      };

      // Route open material conflicts or empty-partial unknown evidence to founder decision queue
      const needsDecision =
        policyConflicts.some(
          (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
        ) ||
        (observedRepoRefs.length === 0 && unknownEvidenceFlags.length > 0);

      if (needsDecision) {
        const findingId = createFindingId(`finding-arch-${crypto.randomUUID().slice(0, 12)}`);
        const impactText =
          policyConflicts[0]?.description ??
          unknownEvidenceFlags[0]?.reason ??
          'Brownfield architecture evidence conflict or incomplete snapshot requires founder decision';
        const finding = createCandidateFinding({
          id: findingId,
          scope,
          type: 'contradiction',
          severity: 'blocker',
          impact: impactText,
          affectedRequirementRevisions: primaryReqIds.slice(0, 3),
          evidence: [],
          discoveredBy: 'heuristic',
          disposition: 'OPEN',
          missingEvidence: ['Founder architecture decision or scoped policy exception'],
          stableKey: crypto
            .createHash('sha256')
            .update(`arch-foundation:${candidate.id}:${impactText}`)
            .digest('hex'),
          analysisSource: 'deterministic',
          baselineId: approvedBaselineId
        });
        await this.requirementsRepo.saveCandidateFinding(finding);
        newFindingsCount += 1;

        const proposalId = createClarificationProposalId(
          `cprop-arch-${crypto.randomUUID().slice(0, 12)}`
        );
        const proposal = createClarificationProposal({
          id: proposalId,
          scope,
          inputDigest: nextInputDigest,
          groupKey: `arch-foundation-${candidate.id}`,
          authorityClass: 'material-product-decision',
          requiresFounderDecision: true,
          findingIds: [finding.id],
          affectedArchitecturePolicyIds: [live.effectivePolicy.basePolicy.policyId],
          affectedScopeSummary: `Initiative '${initiativeId}' architecture foundation (${target.repositorySlug})`,
          question:
            'Observed repository architecture has a material policy conflict or incomplete snapshot evidence. How should compilation proceed?',
          whyMaterial: impactText,
          alternatives: [
            {
              id: 'preserve-with-exception',
              label: 'Preserve existing repository architecture via scoped exception',
              description:
                'Grant a scoped repository exception and keep brownfield delta additive without redesign.',
              tradeoffs: ['Requires explicit scoped policy exception']
            },
            {
              id: 'refresh-snapshot-or-clarify',
              label: 'Provide updated repository snapshot or explicit architectural decision',
              description: 'Supply complete repository evidence before foundation approval.',
              tradeoffs: ['Delays execution readiness until snapshot/decision is updated']
            }
          ],
          recommendedAlternativeId: 'preserve-with-exception',
          recommendationRationale: impactText,
          recommendationTradeoffs: ['Preserves brownfield stability without silent redesign'],
          evidence: [],
          establishedFacts: [],
          isDesignRelated: false,
          createdBy: input.actor.id,
          createdAt: now,
          updatedAt: now
        });
        await this.requirementsRepo.saveClarificationProposal(proposal);
        newProposalsCount += 1;
      }
    }

    const isLightweight = modelingProfile === 'lightweight-crud-layered';
    const coreContextKey = 'core-domain';
    const toolingProfile = selectToolingProfile(live.effectivePolicy);
    const ruleKeys = (live.effectivePolicy.effectiveNormativeRules ?? []).map((r) => r.key);
    const primaryRuleKey = ruleKeys[0] ?? 'dependency-direction';

    const stackConstraints = live.effectivePolicy.resolvedStackConstraints?.effective;
    const technologyChoices: FoundationTechnologyChoice[] = [
      {
        choiceKey: 'primary-language-and-tooling',
        category: 'language',
        selection: `${toolingProfile.primaryLanguage} (${toolingProfile.packageManagerOrBuildTool})`,
        materiality: 'material',
        alignedWithPolicy: true,
        requiresFounderApproval: true,
        rationale: toolingProfile.selectionRationale,
        policyRuleKeys: [primaryRuleKey]
      },
      {
        choiceKey: 'deterministic-boundary-checker',
        category: 'boundary-check',
        selection: toolingProfile.boundaryChecker,
        materiality: 'advisory',
        alignedWithPolicy: true,
        requiresFounderApproval: false,
        rationale: `Enforces deterministic dependency direction checks for ${toolingProfile.primaryLanguage}.`,
        policyRuleKeys: [primaryRuleKey]
      }
    ];

    for (const [idx, fw] of (stackConstraints?.frameworks ?? []).entries()) {
      technologyChoices.push({
        choiceKey: `policy-framework-${idx + 1}`,
        category: 'framework',
        selection: fw,
        materiality: 'material',
        alignedWithPolicy: true,
        requiresFounderApproval: true,
        rationale: `Mandated by effective architecture policy frameworks (${fw}).`,
        policyRuleKeys: [primaryRuleKey]
      });
    }
    for (const [idx, storage] of (stackConstraints?.storageConstraints ?? []).entries()) {
      technologyChoices.push({
        choiceKey: `policy-storage-${idx + 1}`,
        category: 'storage',
        selection: storage,
        materiality: 'material',
        alignedWithPolicy: true,
        requiresFounderApproval: true,
        rationale: `Mandated by effective architecture policy storageConstraints (${storage}).`,
        policyRuleKeys: [primaryRuleKey]
      });
    }
    for (const [idx, runtime] of (stackConstraints?.runtimeConstraints ?? []).entries()) {
      technologyChoices.push({
        choiceKey: `policy-runtime-${idx + 1}`,
        category: 'tooling',
        selection: runtime,
        materiality: 'advisory',
        alignedWithPolicy: true,
        requiresFounderApproval: false,
        rationale: `Runtime constraint from effective architecture policy (${runtime}).`,
        policyRuleKeys: [primaryRuleKey]
      });
    }

    const ubiquitousLanguage: readonly UbiquitousLanguageEntry[] =
      reqRevisions.length > 0
        ? reqRevisions.slice(0, 5).map((r, idx) => ({
            term: `DomainConcept${idx + 1}`,
            definition: r.statement.slice(0, 240),
            contextKey: coreContextKey,
            requirementRevisionIds: [r.id]
          }))
        : [
            {
              term: 'InitiativeCore',
              definition:
                'Primary business capability defined by the approved requirements baseline.',
              contextKey: coreContextKey,
              requirementRevisionIds: primaryReqIds
            }
          ];

    const boundedContexts: readonly BoundedContextSpec[] = [
      {
        contextKey: coreContextKey,
        name: 'Core Initiative Context',
        responsibility: isLightweight
          ? 'Cohesive single-module context handling core CRUD and validation invariants.'
          : 'Primary domain context owning core business invariants and state transitions.',
        ownership: 'Initiative engineering team',
        requirementRevisionIds: primaryReqIds
      }
    ];

    const interactionContracts: readonly ContextInteractionContract[] = [];

    const domainModel: DomainModelSpec = {
      modelingStyle: isLightweight
        ? 'lightweight-crud'
        : planningMode === 'brownfield-delta'
          ? 'brownfield-delta'
          : 'pragmatic-ddd',
      entities: [
        {
          name: 'PrimaryRecord',
          contextKey: coreContextKey,
          responsibility: 'Represents the primary persisted business entity for this initiative.',
          keyAttributes: ['id', 'status', 'createdAt', 'updatedAt'],
          requirementRevisionIds: primaryReqIds
        }
      ],
      valueObjects: [
        {
          name: 'ValidatedIdentifier',
          contextKey: coreContextKey,
          purpose: 'Enforces non-empty, control-character-free identifier invariants.',
          validationRule: 'Must be non-empty trimmed string without control characters.'
        }
      ],
      aggregates: isLightweight
        ? []
        : [
            {
              name: 'PrimaryRecordAggregate',
              contextKey: coreContextKey,
              rootEntity: 'PrimaryRecord',
              memberNames: ['PrimaryRecord', 'ValidatedIdentifier'],
              transactionBoundary: 'Single aggregate state transition per unit of work.'
            }
          ],
      invariants: [
        {
          invariantId: 'inv-core-1',
          contextKey: coreContextKey,
          statement: 'All state transitions must satisfy approved scope and policy invariants.',
          enforcementPoint: 'Domain entity / application service boundary',
          testableCondition:
            'Invalid state transitions throw deterministic domain validation errors.',
          requirementRevisionIds: primaryReqIds
        }
      ],
      ownershipAndTransactionBoundaries: [
        {
          boundaryKey: 'tx-core-unit-of-work',
          contextKey: coreContextKey,
          owner: coreContextKey,
          transactionScope: 'Single-context atomic persistence transaction',
          consistencyRule: 'No cross-context distributed transactions.'
        }
      ]
    };

    const layerArchitecture: LayerArchitectureSpec = {
      layers: [
        {
          layer: 'domain',
          responsibilities: [
            'Pure business entities, value objects, invariants, and domain errors'
          ],
          allowedDependencies: [],
          forbiddenDependencies: ['application', 'infrastructure', 'presentation']
        },
        {
          layer: 'application',
          responsibilities: ['Use-case orchestration, port interfaces, authorization checks'],
          allowedDependencies: ['domain'],
          forbiddenDependencies: ['infrastructure', 'presentation']
        },
        {
          layer: 'infrastructure',
          responsibilities: ['Persistence adapters, external gateways, migrations'],
          allowedDependencies: ['domain', 'application'],
          forbiddenDependencies: ['presentation']
        },
        {
          layer: 'presentation',
          responsibilities: ['HTTP routes, DTO validation, UI components'],
          allowedDependencies: ['application', 'domain'],
          forbiddenDependencies: ['infrastructure']
        }
      ],
      applicationPorts: [
        {
          portName: 'ICoreRepository',
          direction: 'outbound',
          contextKey: coreContextKey,
          purpose: 'Abstracts persistence behind an application-owned port interface.'
        }
      ],
      compositionRoots: [
        {
          rootName: 'ApplicationCompositionRoot',
          responsibility: 'Wires concrete infrastructure adapters into application use cases.',
          wiredAdapters: ['Postgres/Filesystem repository adapter']
        }
      ],
      packageModuleDirection: {
        allowedDirections: [
          'presentation -> application -> domain',
          'infrastructure -> application -> domain'
        ],
        forbiddenDirections: [
          'domain -> application|infrastructure|presentation',
          'application -> infrastructure|presentation'
        ]
      },
      dependencyRestrictions: [
        {
          restrictionKey: 'domain-purity',
          rule: 'Domain layer must have zero imports from infrastructure, HTTP, or UI packages.',
          policyRuleKeys: [primaryRuleKey],
          deterministicCheckable: true
        }
      ]
    };

    const testStrategy: TestStrategySpec = {
      unit: ['Pure domain invariant and state transition tests'],
      contract: ['Persistence and port contract tests across supported adapters'],
      integration: ['Use-case and HTTP API integration tests with scoped product isolation'],
      boundaryCheck: [`Deterministic ${toolingProfile.boundaryChecker} dependency direction check`],
      adversarialAndRegression: [
        'Invalid input, stale revision, unauthorized actor, and cross-product isolation fixtures'
      ]
    };

    const adrDrafts: readonly AdrDraftSpec[] = [
      {
        adrKey: 'ADR-001',
        title: isLightweight
          ? 'Adopt lightweight layered architecture for simple CRUD initiative'
          : 'Adopt pragmatic modular monolith and clean-architecture boundaries',
        status: 'proposed',
        context: `Initiative requires a maintainable architecture aligned with policy '${live.effectivePolicy.basePolicy.policyId}'.`,
        decision: isLightweight
          ? 'Use lightweight layered modules with explicit validation invariants and omit tactical DDD aggregates.'
          : 'Use modular-monolith boundaries with pure domain core, application ports, and explicit composition root.',
        consequences: [
          'Enables deterministic boundary checking.',
          'Avoids premature microservices and speculative abstractions.'
        ],
        materiality: 'material',
        policyRuleKeys: [primaryRuleKey],
        requirementRevisionIds: primaryReqIds,
        requiresFounderApproval: true
      }
    ];

    const ciPrerequisites = detectEpicCiRuntimePrerequisites({
      stackConstraints,
      ...(live.latestBehavioralSpec ? { behavioralSpec: live.latestBehavioralSpec } : {}),
      requirements: reqRevisions,
      designRequired: candidate.inputManifest.designBranch.required
    });

    const checklistItems =
      planningMode === 'greenfield-foundation'
        ? buildOperatorChecklist(toolingProfile, ciPrerequisites)
        : [];

    const bootstrapSpecification: BootstrapSpecification =
      planningMode === 'greenfield-foundation'
        ? {
            applicable: true,
            onboardingGuideReference: 'docs/onboarding-a-repository.md',
            planningOnlyDisclaimer:
              'PLANNING-ONLY: Operator performs repository creation, tooling setup, CI, and registration outside Solutions Studio. An approved plan is not proof of gate configuration.',
            recommendedTooling: toolingProfile,
            checklistItems,
            evidenceLimitations:
              'Read-only repository snapshots observe committed files only; CI workflows, branch protection, and SDLC labels require authenticated human operator attestation.'
          }
        : {
            applicable: false,
            notApplicableRationale:
              'Brownfield repository is already registered and pinned; greenfield bootstrap checklist is not applicable.',
            onboardingGuideReference: 'docs/onboarding-a-repository.md',
            planningOnlyDisclaimer: 'Not applicable for brownfield delta mode.',
            checklistItems: [],
            evidenceLimitations: 'Grounds delta in pinned RepositoryContextSnapshot.'
          };

    const foundationWorkPlan: FoundationWorkPlan = {
      operatorPreAdmissionGate: {
        checklistStepIds: checklistItems.map((i) => i.stepId),
        executableInSdlcGraph: false,
        note: 'Operator pre-admission checklist items are manual external prerequisites and NEVER enter the executable SDLC story dependency graph.'
      },
      executableFoundationStories: [
        {
          storyKey: 'foundation-story-1-domain-core',
          title: 'Implement core domain model, invariants, and application ports',
          intent:
            'Establish the pure domain entities, value objects, invariants, and outbound port interfaces after seed verification.',
          boundedContextKey: coreContextKey,
          layerScope: ['domain', 'application'],
          prerequisites: [],
          requiredPolicyRuleKeys: [primaryRuleKey],
          requiredInvariantIds: ['inv-core-1'],
          acceptanceCriteriaSeeds: [
            'Domain unit tests verify inv-core-1 with zero infrastructure imports.',
            'Deterministic boundary checker passes.'
          ],
          postSeedOnly: true
        },
        {
          storyKey: 'foundation-story-2-adapters-and-wiring',
          title: 'Implement persistence adapter and composition root wiring',
          intent:
            'Wire concrete persistence and presentation boundaries through the composition root.',
          boundedContextKey: coreContextKey,
          layerScope: ['infrastructure', 'presentation'],
          prerequisites: ['foundation-story-1-domain-core'],
          requiredPolicyRuleKeys: [primaryRuleKey],
          requiredInvariantIds: ['inv-core-1'],
          acceptanceCriteriaSeeds: [
            'Contract and integration tests pass with product-scoped isolation.',
            'Deterministic boundary checker passes.'
          ],
          postSeedOnly: true
        }
      ]
    };

    const hasOpenBrownfieldBlockers =
      Boolean(
        brownfieldDelta &&
        (brownfieldDelta.policyConflicts.some(
          (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
        ) ||
          (brownfieldDelta.observedRepoRefs.length === 0 &&
            brownfieldDelta.unknownEvidenceFlags.length > 0))
      ) || newProposalsCount > 0;

    const revisionNumber = latestExisting ? latestExisting.revisionNumber + 1 : 1;
    const foundationId = latestExisting
      ? latestExisting.foundationId
      : createEpicArchitectureFoundationId(`eaf-${crypto.randomUUID().slice(0, 12)}`);
    const revisionId = createEpicArchitectureFoundationRevisionId(
      `eafrev-${crypto.randomUUID().slice(0, 12)}`
    );

    const revision = createEpicArchitectureFoundationRevision({
      id: revisionId,
      foundationId,
      productId,
      initiativeId,
      candidateId: candidate.id,
      revisionNumber,
      ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
      status: hasOpenBrownfieldBlockers ? 'PENDING_DECISIONS' : 'READY_FOR_APPROVAL',
      authorityClassification: 'proposed-foundation',
      planningMode,
      modelingProfile,
      pinnedInputs,
      rationaleSummary:
        planningMode === 'greenfield-foundation'
          ? `Greenfield architecture foundation compiled from approved policy '${live.effectivePolicy.basePolicy.policyId}' and baseline '${approvedBaselineId}'.`
          : `Brownfield grounded architecture delta compiled from pinned snapshot '${target.mode === 'registered-execution' ? (target.repositorySnapshotId ?? 'unknown') : 'unknown'}' and approved policy '${live.effectivePolicy.basePolicy.policyId}'.`,
      modelingSizingRationale: isLightweight
        ? 'Simple CRUD/lightweight policy selected: using single-context layered model with explicit invariants and omitting tactical DDD aggregates to avoid speculative complexity.'
        : 'Substantial business application: using pragmatic modular-monolith boundaries, pure domain invariants, and explicit application ports.',
      technologyChoices,
      ubiquitousLanguage,
      boundedContexts,
      interactionContracts,
      domainModel,
      layerArchitecture,
      testStrategy,
      adrDrafts,
      ...(brownfieldDelta ? { brownfieldDelta } : {}),
      bootstrapSpecification,
      foundationWorkPlan,
      createdBy: input.actor.id,
      createdAt: now
    });

    const validation = validateEpicArchitectureFoundation(revision, {
      profileKind: live.effectivePolicy.basePolicy.profileKind,
      deploymentTopology: live.effectivePolicy.effectiveDecisions?.deploymentTopology,
      domainModelingIntensity: live.effectivePolicy.effectiveDecisions?.domainModelingIntensity,
      hasDeploymentTopologyException: live.effectivePolicy.appliedExceptions.length > 0,
      hasDomainModelingException: live.effectivePolicy.appliedExceptions.length > 0
    });
    if (!validation.valid) {
      throw new InvalidEpicCompilationTargetError(
        `Compiled architecture foundation failed deterministic validation: ${validation.issues
          .map((i) => i.message)
          .join('; ')}`
      );
    }

    const persisted = await this.epicCompilationRepo.createArchitectureFoundationRevision(revision);
    const reports = evaluateArchitectureFoundationLiveReports({
      revision: persisted,
      live
    });

    return {
      foundationRevision: persisted,
      readiness: reports.readiness,
      staleness: reports.staleness,
      reusedExisting: false,
      newFindingsCount,
      newProposalsCount
    };
  }
}
