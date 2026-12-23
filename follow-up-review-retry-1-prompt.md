You are performing a follow-up review of code changes made in response to earlier review findings.

> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.

## CONTEXT

## WORKSPACE CONSTRAINTS

Your working directory is a dedicated git worktree with the repository's complete history. Run all commands from it. Do NOT cd to or read paths outside this directory — external-directory access is automatically rejected. git log, git diff, etc. work here directly.

.ai-orchestrator.local.json, if one exists, lives only in the main checkout and is intentionally not copied into your worktree — it is operator-machine-specific and not part of your task. Do not search for it or read it outside this directory. Reason about configuration using only .ai-orchestrator.json in your own working directory; treat it as the effective config for your task.

Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182
Issue number: 182

Issue description & acceptance criteria:
# Founder MVP 5.11 — Greenfield architecture, domain model and bootstrap specification

## Objective

Compile a founder-approved architecture policy and product scope into a reviewable greenfield foundation specification and pragmatic domain model that downstream epic planning and SDLC can consume; preserve existing architecture on brownfield work.

## Depends On

- #181
- #140

## Context and scope

Reuse approved product/initiative context, architecture policy, existing repository snapshots, requirements baselines, engineering decisions, policy constraints and durable compiler/discovery primitives. Distinguish explicit greenfield intent and unseeded/seeded status from brownfield, and from inaccessible/incomplete repo evidence (unknown is not greenfield). Support architecture planning for a new project without a populated source tree; allow explicit prospective target identity and greenfield planning-only context with empty/missing repo clearly declared, never fabricate commit SHA or observed code. Actual executable epic/issue export still requires registered verified target repository, seeded non-vacuous tooling, pinned real commit and approval. Permit selected registered empty/seeded repo without treating missing architecture as an error; if earlier workspace/target invariants require a repo, extend the narrow planning-only path with tests, not a parallel lifecycle. Existing direct and roadmap-selected paths remain.

Generate a versioned foundation specification from product intent, approved scope and policy: rationale and applicable technology choices (founder approval for material choices), ubiquitous language, meaningful subdomains/bounded contexts and interaction contracts, entities/value objects/aggregates/invariants where justified, ownership and transaction boundaries, domain/application/infrastructure/presentation responsibilities, application ports, composition roots, package/module direction, test strategy, dependency restrictions and relevant ADR drafts. Avoid speculative abstractions, invented bounded contexts, forced aggregates, premature microservices or file-level feature implementation plans. For simple CRUD use simpler model with rationale; for brownfield produce evidence-grounded delta and explicit exception decisions rather than a replacement architecture.

Produce a portable operator bootstrap specification aligned with automation docs/onboarding-a-repository.md: workspace and lockfile, real package/export/test, build/lint/typecheck/test and applicable boundary checker, CI required-check name and branch protection, target .ai-orchestrator.json effective commands, repository registration, required labels, clean working tree, smoke checks including deliberately failing boundary violation and restoring seed, exact baseline commit. Recommend language-appropriate tooling (e.g. dependency-cruiser for TS), not a universal framework. Generate foundational story intent, sequencing and prerequisites for #143; separate operator-only pre-admission actions from executable foundation stories. Never submit a bootstrap operator checklist as a coding issue or pretend the SDLC can install its own missing pre-run gates. Founder/operator seeds repository outside Solutions Studio, refreshes and verifies evidence; compiler revalidates scope/policy and pins actual commit before readiness. No source file generation, repo writes or executing commands inside Studio.

Produce exact policy, baseline, model and architecture decision refs plus digest; use existing review/approval flows and route material architecture conflicts/unknowns to founder. #141 consumes accepted foundation/model or brownfield delta; #143–146 compile executable stories and enforce readiness; #147–152 export documents/constraints and verify handoff. Distinguish planning candidate from execution-ready candidate when seed absent. An approved plan alone is not proof of gate configuration or successful onboarding.

## Acceptance Criteria

- [ ] From an explicitly greenfield initiative with approved policy and business scope, founder receives a portable architecture/domain model/ADR and bootstrap specification with actual requirements traceability, meaningful boundaries and testable constraints; no invented repo evidence.
- [ ] Unseeded greenfield planning succeeds without fake commit or required gate evidence; export/admission remains blocked until an actual registered target, pinned commit and verified non-vacuous seed exist. Refresh and reconciliation preserve history and permit subsequent ready candidate.
- [ ] Brownfield planning uses observed repository architecture, flags conflict or unknown evidence, and does not silently redesign; a simple CRUD case avoids unnecessary DDD patterns with rationale.
- [ ] Foundation work is separated into explicit operator seed checklist and independently verifiable implementation-story inputs with correct prerequisites; no human task appears in executable dependency graph.
- [ ] Exact policy/model/decision revisions and hashes are available to downstream compiler; material scope or policy changes invalidate dependent candidate and require appropriate approval, without overwriting history.
- [ ] Tests cover unseeded and seeded greenfield, missing/inaccessible repo vs greenfield, brownfield, simple domain, conflict/approval, stale inputs, product isolation and restart/retry; document manual onboarding verification and actual evidence limitations.

## Validation

Focused domain/application/API/browser and adversarial fixtures; existing boundary and regression gates. Compare bootstrap checklist with current automation onboarding guide. No real external mutation or simulated operator onboarding success.

## Explicitly Out of Scope

Creating repositories, writing project files, generating executable scaffolds, installing dependencies, configuring CI/branch protection automatically, registering repositories with SDLC, launching batches, enforcing a universal architecture or migrating brownfield code. Automatic initialization is post-MVP.

## Exit Gate

Founder can approve a reproducible, appropriately sized architecture foundation and manual seed specification for greenfield or a grounded architecture delta for brownfield. Downstream planning can consume exact constraints; execution cannot be marked ready without real target and onboarding evidence.

## Tracking

Founder MVP E5 tracking epic #114 (not an execution dependency).


Issue comments:


Design document:
# Design: Founder MVP 5.11 — Greenfield Architecture, Domain Model and Bootstrap Specification (#182)

## 1. Overview & Architectural Intent

Issue #182 compiles a founder-approved product architecture policy (#181) and approved product/behavioral scope (#140) into a versioned, immutable **Architecture Foundation Specification** (`EpicArchitectureFoundationRevision`) within the existing durable epic compilation lifecycle (#139). It supports two explicit, mutually exclusive modes without creating a parallel requirements engine:

1. **Greenfield Foundation Mode (`greenfield-foundation`)**: Produces a portable, appropriately sized domain model, bounded context/interaction contracts, layering/port/composition-root rules, test strategy, ADR drafts, an operator-only manual bootstrap checklist aligned with `docs/onboarding-a-repository.md`, and post-seed executable foundation story inputs for #143—all without fabricating commit SHAs, observed code, or gate evidence. This mode applies both while planning-only (`greenfield-planning-only`) and after verified seed reconciliation (`registered-execution` with `architectureOrigin: 'greenfield-seeded'`).
2. **Brownfield Grounded Delta Mode (`brownfield-delta`)**: Preserves observed repository architecture from a pinned, verified `RepositoryContextSnapshot`, producing an evidence-grounded delta, flagging policy conflicts or incomplete/unknown evidence, and routing material deviations to the founder decision queue rather than silently redesigning.

A critical invariant enforced across domain, application, API, and UI layers is the strict separation between **planning readiness (`planning-only`)** and **execution readiness (`execution-ready`)**: an approved greenfield foundation plan alone is never proof of repository onboarding, gate configuration, or export eligibility.

## 2. Grounding in Current Codebase & Existing Primitives

Inspection of the current repository confirms the following existing primitives that #182 extends directly:

- **Target modeling (`packages/domain/src/epic-compilation/EpicCompilationTarget.ts`)**: Distinguishes `mode: 'registered-execution'` (`pinned-verified` | `blocked-stale` | `blocked-unknown`) from `mode: 'greenfield-planning-only'` (`prospective-unseeded` | `registered-unseeded` | `seeded-pending-revalidation`) and includes `GreenfieldSeedEvidenceRef`. `resolveRegisteredExecutionTarget` refuses to coerce missing/stale/failed brownfield repos into greenfield. `#182` extends `RegisteredExecutionTarget` with `architectureOrigin` and `verifiedSeedEvidenceRef` so seeded greenfield targets preserve greenfield policy applicability and verified seed provenance across the transition to `registered-execution`.
- **Durable stage pipeline (`packages/domain/src/epic-compilation/EpicCompilationManifest.ts`, `apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts`)**: Stage 2 (`resolve-architecture-and-foundation`) exists in `EPIC_COMPILATION_STAGES`, validates the effective architecture policy via `computeArchitecturePolicyReadinessState`, and supports pausing in `waiting-for-decision` or `waiting-for-bootstrap-evidence`. `#182` upgrades it to compile, validate, persist, and pin `EpicArchitectureFoundationRevision` and extends `JOB_RESULT_REFERENCE_KINDS` (`packages/domain/src/jobs/BackgroundJob.ts`, `packages/contracts/src/jobs/schemas.ts`) with `'epic-architecture-foundation'` and `'greenfield-seed-evidence'`.
- **Versioned compilation artifact pattern (`packages/domain/src/epic-compilation/EpicBehavioralSpec.ts`, `IEpicCompilationRepository.ts`)**: #140 established the exact pattern for a revisioned, immutable, digest-addressed compilation artifact with founder-only approval, live staleness checks, deterministic gap detection, and `ClarificationProposal` routing.
- **Effective policy resolution (`packages/domain/src/architecture-policy/EffectiveArchitecturePolicyResolver.ts`, `ArchitecturePolicyProfiles.ts`)**: #181 provides `resolveEffectiveArchitecturePolicy` and `evaluateArchitecturePolicyStaleness`, returning composable decisions (`deploymentTopology`, `architecturalLayering`, `domainModelingIntensity`, `stackConstraints`), normative rules with provenance, dependency direction, cross-module interactions, domain purity, composition root, and test/validation obligations. Note that `clean-architecture-pragmatic-ddd-modular-monolith` scopes `applicability.targetModes` to `['greenfield']`, requiring `ArchitectureTargetMode` resolution to honor `architectureOrigin: 'greenfield-seeded'`.
- **Scope invariants (`packages/domain/src/product/Initiative.ts`, `StartEpicCompilationUseCase.ts`)**: `Initiative.selectedRepositoryId` is optional, and `StartEpicCompilationUseCase` permits `targetMode: 'greenfield-planning-only'` with `prospectiveRepositorySlug` (both direct-epic and roadmap-selected paths). No parallel lifecycle is needed.

## 3. Key Design Decisions

### 3.1 Domain Aggregate: `EpicArchitectureFoundationRevision`

Introduce a pure, immutable domain entity `EpicArchitectureFoundationRevision` in `packages/domain/src/epic-compilation/EpicArchitectureFoundation.ts` (zero external dependencies, honoring `.dependency-cruiser.cjs`):

- **Identity & Lineage**: `id` (`EpicArchitectureFoundationRevisionId`, prefix `eafrev-`), `foundationId` (`EpicArchitectureFoundationId`, prefix `eaf-`), `productId`, `initiativeId`, `candidateId`, `revisionNumber` (monotonic per candidate), `supersedesRevisionId`. History is append-only; approvals and prior revisions are never overwritten.
- **Lifecycle, Authority & Approval Record**:
  - `status`: `'DRAFT' | 'PENDING_DECISIONS' | 'READY_FOR_APPROVAL' | 'APPROVED' | 'STALE' | 'SUPERSEDED'`
  - `authorityClassification`: `'proposed-foundation' | 'founder-approved-foundation' | 'superseded-foundation'`
  - `planningMode`: `'greenfield-foundation' | 'brownfield-delta'`
  - `modelingProfile`: `'pragmatic-ddd-clean-architecture' | 'lightweight-crud-layered' | 'brownfield-preserve-existing' | 'custom'`
  - `approvalRecord?: EpicArchitectureFoundationApprovalRecord`: `{ approvedBy: ActorId, actorType: 'human', approvedAt: Instant, rationale: string, pinnedFoundationContentDigest: string }`.
  - **Conditional Invariants on Lifecycle/Approval**:
    - `status === 'APPROVED'` **iff** `approvalRecord !== undefined && approvalRecord.actorType === 'human' && authorityClassification === 'founder-approved-foundation'`.
    - When `status` is `'DRAFT' | 'PENDING_DECISIONS' | 'READY_FOR_APPROVAL'`, `approvalRecord` MUST be `undefined` and `authorityClassification` MUST be `'proposed-foundation'`.
    - When `status` is `'STALE' | 'SUPERSEDED'`, any prior `approvalRecord` is preserved immutably (never deleted or overwritten), and `staleReasons` (for `'STALE'`) or `supersededByRevisionId` (for `'SUPERSEDED'` with `authorityClassification === 'superseded-foundation'`) is recorded.
- **Pinned Inputs (`FoundationPinnedInputs`)**:
  - Exact policy refs: `policyId`, `policyRevisionId`, `policyRevisionNumber`, `policyDigest`, `effectivePolicyDigest`, `appliedExceptionRefs`
  - Exact scope refs: `approvedBaselineId`, `approvedBaselineDigest`, optional `behavioralSpecRevisionId` & `behavioralSpecContentDigest`, optional `contextManifestId` & `contextManifestHash`
  - Exact source & decision refs: `pinnedSourceRevisions`, `pinnedDecisionRevisions` (engineering decisions, policy constraints, founder decisions)
  - Explicit `targetContext`: `targetMode`, `targetStatus`, `architectureOrigin` (`'greenfield'` | `'greenfield-seeded'` | `'brownfield'`), `prospectiveRepositorySlug` (when greenfield), optional `repositoryId`/`repositorySlug`, and **only when a verified snapshot exists**: `repositorySnapshotId`, `commitSha`, `repositorySnapshotManifestDigest`. Unseeded greenfield explicitly sets `repoEvidenceState: 'declared-unseeded-empty'` with no commit SHA or observed files.
  - Optional `seedEvidenceRef` / `seedEvidenceId` / `seedEvidenceDigest` when verified seed evidence is attached.
- **Normative Architecture & Domain Model Content**:
  - `rationaleSummary` & `modelingSizingRationale` (explicitly justifies complexity sizing; required for all modes, especially simple CRUD).
  - `technologyChoices`: stack/tooling choices grounded in `effectivePolicy.resolvedStackConstraints`, each tagged with `materiality: 'material' | 'advisory'`, `alignedWithPolicy: boolean`, `requiresFounderApproval: boolean`, `rationale`.
  - `ubiquitousLanguage`: glossary terms with `term`, `definition`, `contextKey`, `requirementRevisionIds`.
  - `boundedContexts`: meaningful subdomains/modules (`contextKey`, `name`, `responsibility`, `ownership`, `requirementRevisionIds`). Simple CRUD legitimately uses a single core context.
  - `interactionContracts`: cross-context interactions (`fromContextKey`, `toContextKey`, `mechanism`, `contractSummary`, `allowedByPolicyRuleKeys`, `forbiddenCouplings`).
  - `domainModel`: `modelingStyle` (`pragmatic-ddd` | `lightweight-crud` | `brownfield-delta` | `custom`), `entities`, `valueObjects`, `aggregates` (optional/empty for simple CRUD), `invariants` (testable rules with `requirementRevisionIds`), `ownershipAndTransactionBoundaries`.
  - `layerArchitecture`: `layers` (`domain`, `application`, `infrastructure`, `presentation` or policy-specific responsibilities), `applicationPorts`, `compositionRoots`, `packageModuleDirection` (`allowedDirections`, `forbiddenDirections`), `dependencyRestrictions` (mapped to `policyRuleKeys` and `deterministicCheckable: boolean`).
  - `testStrategy`: unit, contract, integration, boundary-check, and adversarial/regression obligations aligned with `effectivePolicy.testAndValidationObligations`.
  - `adrDrafts`: structured ADR drafts (`adrKey`, `title`, `status: 'proposed' | 'accepted' | 'superseded'`, `context`, `decision`, `consequences`, `materiality`, `policyRuleKeys`, `requirementRevisionIds`, `requiresFounderApproval`).
- **Brownfield Grounded Delta (`brownfieldDelta`, required iff `planningMode === 'brownfield-delta'`)**:
  - `observedSnapshotRef`: `{ repositoryId, repositorySlug, snapshotId, commitSha, manifestDigest, completeness }`
  - `observedArchitectureSummary` & `observedConventions` (explicitly classified as `observed-repository-convention`, never conflated with normative policy), each grounded in `observedRepoRefs` (`snapshotId`, `commitSha`, `filePath`, `contentHash`).
  - `deltaChanges`: additive or narrowly scoped changes preserving existing architecture.
  - `policyConflicts`: conflicts between observed repo architecture and approved product policy, requiring explicit exception decisions or founder resolution.
  - `unknownEvidenceFlags`: explicit disclosures when snapshot is `partial`, has omissions (`tree_truncated`, `budget_exceeded`, `access_denied`), or lacks structural evidence.
- **Digests**: Canonical SHA-256 digests computed deterministically via pure domain helpers:
  - `foundationInputDigest`
  - `domainModelDigest`
  - `adrBundleDigest`
  - `bootstrapSpecDigest` (for greenfield)
  - `foundationContentDigest` (covers all normative sections, digests, and foundation work plan)

### 3.2 Target Classification, Seeded Greenfield Continuity & Unknown-Is-Not-Greenfield Guard

- **Target Provenance & Contract Conservation (`EpicCompilationTarget.ts`)**:
  - Extend `GreenfieldSeedEvidenceRef` with `seedEvidenceId: GreenfieldSeedEvidenceId` and `seedEvidenceDigest: string` (64-char SHA-256) so even `seeded-pending-revalidation` targets bind the exact persisted `GreenfieldSeedEvidence` record.
  - Extend `RegisteredExecutionTarget` with:
    - `readonly architectureOrigin?: 'brownfield' | 'greenfield-seeded'` (omitted/undefined is treated as `'brownfield'` for backward compatibility with existing brownfield targets).
    - `readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef` (comprising `seedEvidenceId`, `seedEvidenceDigest`, `repositoryId`, `repositorySnapshotId`, `commitSha`, `manifestDigest`, `attestedBy`, `attestedAt`, `verificationSummary`).
  - **Conditional Invariant in `createEpicCompilationTarget`**:
    - `architectureOrigin === 'greenfield-seeded'` **iff** `verifiedSeedEvidenceRef !== undefined`.
    - When `architectureOrigin === 'greenfield-seeded'` and `targetStatus === 'pinned-verified'`, `verifiedSeedEvidenceRef.repositoryId === target.repositoryId`, `verifiedSeedEvidenceRef.repositorySnapshotId === target.repositorySnapshotId`, `verifiedSeedEvidenceRef.commitSha === target.commitSha`, and `verifiedSeedEvidenceRef.manifestDigest === target.repositorySnapshotManifestDigest` MUST all hold.
    - When `architectureOrigin !== 'greenfield-seeded'`, `verifiedSeedEvidenceRef` MUST be `undefined`.
  - Add pure domain helper `getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode` returning `'greenfield'` when `target.mode === 'greenfield-planning-only'` OR (`target.mode === 'registered-execution'` && `target.architectureOrigin === 'greenfield-seeded'`), and `'brownfield'` otherwise.
  - Update `resolveArchitecturePolicyRefForCompilation`, `computeArchitecturePolicyReadinessState` (`resolveEpicCompilationInputs.ts`), `CompileEpicArchitectureFoundationUseCase`, and `evaluateLiveCandidateReadiness` to use `getTargetArchitectureMode(target)` instead of `target.mode === 'greenfield-planning-only'`. Thus, transitioning a seeded greenfield target to `registered-execution` (`architectureOrigin: 'greenfield-seeded'`) preserves `'greenfield'` policy applicability (preventing false `INAPPLICABLE_ARCHITECTURE_POLICY`), preserves `planningMode: 'greenfield-foundation'`, and conserves `verifiedSeedEvidenceRef` (`seedEvidenceId` + `seedEvidenceDigest`) inside `inputManifest.target` and `computeCandidateDigest` for downstream `#146/#147/#149/#150`.
- **Explicit Greenfield**: Entered when `getTargetArchitectureMode(target) === 'greenfield'`. Supports:
  - `prospective-unseeded`: prospective slug only, no registered repo.
  - `registered-unseeded`: registered repo exists in product scope, empty or lacking verified seed evidence; missing architecture/source files are NOT treated as an error.
  - `seeded-pending-revalidation`: registered repo has a verified snapshot AND a matching persisted, validated `GreenfieldSeedEvidence` record, awaiting `refresh-resume` transition to `registered-execution` (`architectureOrigin: 'greenfield-seeded'`).
  - `registered-execution` with `architectureOrigin: 'greenfield-seeded'`: pinned, verified seeded repository with conserved `verifiedSeedEvidenceRef`.
- **Brownfield**: `target.mode === 'registered-execution'` with `architectureOrigin !== 'greenfield-seeded'`. If `targetStatus` is `blocked-unknown` or `blocked-stale` (e.g., missing/pending/failed/archived repo or missing snapshot), compilation MUST NOT fall back to greenfield. It flags `INACCESSIBLE_OR_UNKNOWN_REPOSITORY` / `STALE_REPOSITORY_SNAPSHOT` and blocks compilation or routes an unknown-evidence finding to the founder.
- **Zero Fabricated Evidence & Empty-Snapshot Brownfield Invariant**: Deterministic validator (`validateEpicArchitectureFoundation`) rejects any `observedRepoRefs`, `commitSha`, or `brownfieldDelta` on an unseeded greenfield revision. For `brownfield-delta`, a real 40-char commit SHA and `observedSnapshotRef` are always required, and `observedRepoRefs` must be non-empty **unless** a partial or access-restricted snapshot yielded zero collected files, in which case `observedRepoRefs` may be empty **iff** `unknownEvidenceFlags` is non-empty AND `status === 'PENDING_DECISIONS'` (routing the unknown-evidence finding to the founder decision queue).

### 3.3 Anti-Speculation & Pragmatic Sizing Guardrails

Deterministic domain validator (`EpicArchitectureFoundationValidator.ts`) enforces:

1. **No File-Level Implementation Plans or Code**: Rejects fenced code blocks and file-by-file feature implementation plans (matching #140's behavioral spec boundary).
2. **Simple CRUD / Lightweight Discipline**: When effective policy has `profileKind === 'lightweight-layered'` or `domainModelingIntensity` is `'lightweight-invariants'` or `'transaction-script'`, rejects speculative tactical DDD aggregates (`aggregates.length > 0` without explicit exception/rationale) and excessive invented bounded contexts, and requires a non-empty `modelingSizingRationale`.
3. **No Premature Microservices**: Rejects multi-service/microservice decomposition when effective policy `deploymentTopology` is `'modular-monolith'` or `'single-service'` without an approved exception.
4. **Brownfield Preservation**: Rejects `brownfield-delta` revisions that propose replacing observed architecture without an explicit linked policy exception or founder decision.
5. **Requirement Traceability**: Every bounded context, invariant, and material ADR must trace to at least one pinned `requirementRevisionId` or `policyRuleKey` from the pinned baseline/policy.

### 3.4 Portable Operator Bootstrap Specification & Non-Vacuous Seed Evidence

- **`BootstrapSpecification` (greenfield only; `not-applicable` with rationale for brownfield)**:
  - Recommends **language-appropriate tooling** derived from `effectivePolicy.resolvedStackConstraints.languages` (e.g., TypeScript -> `pnpm` + `dependency-cruiser` + `eslint` + `tsc` + `vitest`; Python -> `uv`/`poetry` + `import-linter` + `ruff` + `mypy` + `pytest`; Go -> `go mod` + `depguard`/`golangci-lint` + `go test`; generic fallback with explicit operator selection if language is unspecified). Never hardcodes a universal framework.
  - Aligned step-by-step with `docs/onboarding-a-repository.md` (workspace + committed lockfile, base language config, real non-vacuous package/export/test, build/lint/typecheck/test + boundary checker, target `.ai-orchestrator.json` effective commands/tiers, deliberate boundary-violation smoke test fail-then-restore, CI required-check name + branch protection, required SDLC labels, clean working tree, repository registration, exact baseline seed commit).
  - Every checklist item carries `executionOwner: 'operator-manual-outside-studio'` and `executableInSdlcGraph: false`.
  - Pure Markdown renderer produces portable planning-only documents matching `docs/architecture-policies.md` layout: `architecture/architecture-policy.md`, `architecture/domain-model.md`, `architecture/ADR-*.md`, and `architecture/bootstrap-checklist.md`, explicitly watermarked `PLANNING-ONLY — NOT EXECUTION-READY` when unseeded.
- **Structured `GreenfieldSeedEvidence` (three distinct provenance layers)**:
  1. `observedFacts` (`measured / verified` from read-only snapshot): Verified against the pinned `RepositoryContextSnapshot` (repository ID/slug, snapshot ID, 40-char commit SHA, manifest digest, observed config/lockfile/test/boundary files present in snapshot).
  2. `gateRunEvidence` (`configured / executed` outcomes): Recorded non-vacuous validation gate outcomes (`build`, `lint`, `typecheck`, `test` with `executedTestCount > 0`, `boundaryCheck`, and `boundaryViolationSmokeTest` showing deliberate violation failed then restored seed passed). Never inferred solely from config file presence.
  3. `operatorAttestation` (`attested` external setup): Authenticated human operator attestation (`actorType === 'human'`) covering external setup not observable via read-only repo snapshots (CI workflow + required status check name, branch protection, required SDLC labels, clean working tree, SDLC repository registration), plus explicit `evidenceLimitations` statement.
- **Reconciliation, No-Bypass Refresh & History Preservation**:
  - `RefreshAndResumeEpicCompilationUseCase` MUST NEVER synthesize `seedEvidenceRef` from a repository snapshot or `seedVerificationSummary` string alone.
  - When `prevManifest.target.mode === 'greenfield-planning-only'`, `RefreshAndResumeEpicCompilationUseCase` queries persisted `GreenfieldSeedEvidence` for `(candidateId, productId, repo.id)` and validates it against the live `repo.refreshStatus === 'VERIFIED'` and `latestSnapshot` (`id`, `commitSha`, `manifestDigest`).
  - If `transitionGreenfieldToRegistered === true`: requires a matching validated `GreenfieldSeedEvidence` record; if absent or mismatched/stale, throws `InvalidGreenfieldSeedEvidenceError` without transitioning. When valid, transitions `target` to `mode: 'registered-execution'`, `targetStatus: 'pinned-verified'`, `architectureOrigin: 'greenfield-seeded'`, and `verifiedSeedEvidenceRef` bound to the persisted `GreenfieldSeedEvidence`.
  - If `transitionGreenfieldToRegistered` is falsy and `repositoryId` is supplied/present: sets `targetStatus: 'seeded-pending-revalidation'` with `seedEvidenceRef` **only if** a matching validated `GreenfieldSeedEvidence` record exists for `latestSnapshot`; otherwise keeps `targetStatus: 'registered-unseeded'` with `seedEvidenceRef: undefined`.
  - If a previously seeded target (`architectureOrigin: 'greenfield-seeded'`) experiences live repository commit/snapshot drift, `evaluateLiveCandidateReadiness` emits `STALE_REPOSITORY_SNAPSHOT` and `GREENFIELD_SEED_EVIDENCE_UNVERIFIED` until new seed evidence is recorded and reconciled.
  - All prior planning-only candidate and foundation revisions are preserved immutably.

### 3.5 Foundation Work Plan Separation (for #143)

`foundationWorkPlan` inside `EpicArchitectureFoundationRevision` enforces strict separation:

- `operatorPreAdmissionGate`: References the `bootstrapSpecification` checklist IDs (`executableInSdlcGraph: false`, never a story prerequisite).
- `executableFoundationStories`: Ordered list of independently verifiable post-seed implementation story inputs (`storyKey`, `title`, `intent`, `boundedContextKey`, `layerScope`, `prerequisites` referencing strictly other `storyKey`s in `executableFoundationStories`, `requiredPolicyRuleKeys`, `requiredInvariantIds`, `acceptanceCriteriaSeeds`, `postSeedOnly: true`).
- Deterministic DAG validator guarantees: (a) zero operator checklist items or parent tracker IDs appear in `executableFoundationStories` or `prerequisites`; (b) all `prerequisites` resolve within `executableFoundationStories`; (c) the graph is acyclic.

### 3.6 Conflict Routing, Founder Approval, Staleness & Readiness Integration

- **Conflict & Unknown Routing**: Material conflicts (brownfield observed architecture vs approved policy, material tech choice outside policy, ambiguous bounded context, partial/inaccessible brownfield snapshot) create `CandidateFinding`s and `ClarificationProposal`s in the existing founder decision queue (reusing `CreateArchitecturePolicyDecisionProposalUseCase` / `GenerateClarificationProposalsUseCase` patterns) and set revision status to `PENDING_DECISIONS`, pausing stage 2 in `waiting-for-decision`.
- **Founder Approval**: `ApproveEpicArchitectureFoundationUseCase` requires `actorType === 'human'` and `requirements:reconcile`, non-empty rationale, no open material conflicts/unapproved ADRs/tech choices, and non-stale inputs, recording `approvalRecord` and setting `authorityClassification: 'founder-approved-foundation'`. Approving an unseeded greenfield foundation marks the foundation `APPROVED`, yielding candidate readiness `'planning-only'`—never `'execution-ready'`.
- **Staleness & Selective Invalidation**: `evaluateArchitectureFoundationStaleness` checks live policy revision/digest/exceptions, live baseline/behavioral spec revision, live target repository snapshot/commit, and linked decisions. Material changes mark the foundation `STALE`, mark candidate `approvalStatus: 'stale'` (preserving history), and selectively invalidate `resolve-architecture-and-foundation` and downstream stages (`compile-shared-design-and-artifacts`, `decompose-and-verify-story-set`, `assemble-handoff-candidate`).
- **Readiness Blockers (`EpicCompilationReadiness.ts`)**: Add `ARCHITECTURE_FOUNDATION_MISSING`, `ARCHITECTURE_FOUNDATION_NOT_APPROVED`, `ARCHITECTURE_FOUNDATION_STALE`, `ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS`, and `GREENFIELD_SEED_EVIDENCE_UNVERIFIED`. In `evaluateEpicCompilationReadiness`, `planning-only` is returned iff the ONLY blockers are greenfield unseeded/seed-verification blockers (`UNSEEDED_GREENFIELD_TARGET`, `GREENFIELD_SEED_EVIDENCE_UNVERIFIED`); any missing/unapproved/stale/conflicting foundation yields `'blocked'`.

## 4. Downstream Consumer Traceability

To keep scope boundaries explicit:

- **Presently implemented and verified in #182**:
  - Versioned `EpicArchitectureFoundationRevision` with explicit `approvalRecord`, `RegisteredExecutionTarget` greenfield-seeded origin & `verifiedSeedEvidenceRef` conservation, deterministic validation, staleness detection, founder approval, conflict routing to the founder decision queue, portable Markdown export (read-only), structured non-vacuous seed evidence recording & no-bypass revalidation, stage 2 (`resolve-architecture-and-foundation`) pipeline execution, readiness gating (`planning-only` vs `execution-ready` vs `blocked`), Postgres/Filesystem persistence, backup/restore, HTTP API, and Web UI workspace panel.
- **Contract representability enabled for future downstream consumers (NOT present-tense execution/verification gates for #182)**:
  - **#141 (Repository-aware shared solution design)**: Enabled by exposing exact `foundationRevisionId`, `foundationContentDigest`, `domainModelDigest`, `adrBundleDigest`, `boundedContexts`, `interactionContracts`, `layerArchitecture`, and `brownfieldDelta` via `IEpicCompilationRepository` and stage 2 `resultRefs`.
  - **#143–#146 (Whole-epic decomposition, rich AC, independent review, readiness)**: Enabled by exposing `foundationWorkPlan.executableFoundationStories` (pre-validated DAG free of operator tasks), `requiredPolicyRuleKeys`, `requiredInvariantIds`, `acceptanceCriteriaSeeds`, exact policy/model/decision digests, and `verifiedSeedEvidenceRef` in `inputManifest.target` / `candidateDigest`.
  - **#147–#152 (Handoff package, GitHub issue rendering, preflight, batch manifest)**: Enabled by providing portable Markdown renderers (`architecture/architecture-policy.md`, `architecture/domain-model.md`, `architecture/ADR-*.md`, `architecture/bootstrap-checklist.md`), explicit `planning-only` vs `execution-ready` readiness status, and conserved `verifiedSeedEvidenceRef` / `GreenfieldSeedEvidence` records for future preflight enforcement.

## 5. Assumptions & Risks

### Assumptions
1. **External Onboarding Guide Reference**: `docs/onboarding-a-repository.md` lives in the external `opsclawd/automation` repository (referenced by `docs/architecture-policies.md` and issue #182). Because this workspace cannot access external repositories or network resources, the bootstrap checklist specification is aligned with the authoritative onboarding requirements summarized in `docs/architecture-policies.md` and issue #182, and includes a version/source reference note so operators verify against the live automation guide.
2. **Optional Generation Gateway with Deterministic Fallback**: Just like #140 (`CompileEpicBehavioralSpecUseCase`), foundation synthesis uses `IGenerationGateway` when available to draft rich domain vocabulary/models/ADRs from scope + policy, with strict schema/domain validation and a fully deterministic fallback synthesizer so CI/unit/integration/browser tests run deterministically without live LLM calls.
3. **Repository Registration for Unseeded Greenfield**: A registered repository with `refreshStatus: 'PENDING'` or an empty snapshot is permitted when `targetMode === 'greenfield-planning-only'` (`registered-unseeded`), whereas brownfield `registered-execution` continues to classify `PENDING`/`FAILED`/`STALE`/missing snapshots as `blocked-unknown` or `blocked-stale`.

### Risks & Mitigations
- **Risk: Regressing existing #139 / #140 / #181 epic compilation tests** because stage 2 previously completed trivially and readiness did not require an approved foundation.
  - *Mitigation*: Wire `CompileEpicArchitectureFoundationUseCase` into `EpicCompilationStagePipeline` cleanly; ensure `architectureFoundationState` in `evaluateEpicCompilationReadiness` is evaluated when `architectureFoundationRepo` / foundation compilation is active, and update existing integration/browser fixtures cleanly (mirroring how #181 updated #139/#140 fixtures to seed approved policies).
- **Risk: Conflating config file presence with verified gate execution** during seed evidence checks.
  - *Mitigation*: Enforce separate `observedFacts`, `gateRunEvidence`, and `operatorAttestation` fields in domain validation; explicitly reject seed evidence that lacks non-vacuous test execution count or deliberate boundary-violation smoke-test evidence; remove snapshot-only `seedEvidenceRef` synthesis in `RefreshAndResumeEpicCompilationUseCase`.
- **Risk: Speculative DDD bloat on simple CRUD initiatives**.
  - *Mitigation*: Enforce deterministic validator rules tied to `effectivePolicy.profileKind` and `domainModelingIntensity`, plus adversarial test fixtures specifically testing simple CRUD vs substantial greenfield.
- **Risk: Migration version / backup-restore drift**.
  - *Mitigation*: Add migration `027_epic_architecture_foundation.sql`, update `SchemaMigrationRunner.test.ts` and `StorageHealthCheck.test.ts` (26 -> 27), extend `BackupService` and `RestoreService`, and verify both Postgres (PGlite) and Filesystem adapters in contract tests.

Implementation plan:
# Implementation Plan: Founder MVP 5.11 — Greenfield Architecture, Domain Model and Bootstrap Specification (#182)

## 1. Implementation Strategy

Implement #182 as a vertical slice following the exact clean-architecture layering and conventions established by #139, #140, and #181:

1. **Pure Domain Layer (`packages/domain`)** — entities, value objects, target provenance extensions, job result reference kinds, deterministic validators, staleness evaluator, portable Markdown renderers, and readiness integration (zero external deps).
2. **Transport Contracts (`packages/contracts`)** — Zod request/response schemas and TypeScript DTOs.
3. **Persistence & Backup/Restore (`apps/orchestrator/src/infrastructure/persistence`)** — migration `027_epic_architecture_foundation.sql`, Postgres + Filesystem repository implementations, `BackupService` and `RestoreService`.
4. **Application Use Cases & Pipeline (`apps/orchestrator/src/application`)** — compile, get, approve, export-markdown, record-seed-evidence use cases; stage 2 (`resolve-architecture-and-foundation`) pipeline integration; no-bypass seed-evidence reconciliation in `RefreshAndResumeEpicCompilationUseCase`; live readiness & selective invalidation.
5. **HTTP API & Composition (`apps/orchestrator/src/http`)** — scoped routes, error mapping, composition root wiring.
6. **Web UI (`apps/web`)** — `ArchitectureFoundationPanel` in `EpicCompilationWorkspace`, API client, planning-only vs execution-ready UX, Markdown download, approval, and seed-evidence recording.
7. **Documentation & Comprehensive Tests** — manual onboarding verification & evidence limitations doc, unit/contract/integration/adversarial/browser tests, and full `.ai-orchestrator.json` validation suite.

## 2. Detailed Changes by Layer

### Phase 1: Pure Domain Layer (`packages/domain/src/`) — No external deps

1. **IDs, Errors & Job Reference Kinds (`epic-compilation/ids.ts`, `epic-compilation/errors.ts`, `jobs/BackgroundJob.ts`)**:
   - Add branded IDs `EpicArchitectureFoundationId` (`eaf-`), `EpicArchitectureFoundationRevisionId` (`eafrev-`), `GreenfieldSeedEvidenceId` (`gfseed-`).
   - Add domain errors: `EpicArchitectureFoundationNotFoundError`, `EpicArchitectureFoundationValidationError`, `EpicArchitectureFoundationApprovalBlockedError`, `EpicArchitectureFoundationAuthorityViolationError`, `InvalidGreenfieldSeedEvidenceError`.
   - Add `'epic-architecture-foundation'` and `'greenfield-seed-evidence'` to `JOB_RESULT_REFERENCE_KINDS` in `packages/domain/src/jobs/BackgroundJob.ts`.
2. **Core Aggregate (`epic-compilation/EpicArchitectureFoundation.ts`)**:
   - Define `EpicArchitectureFoundationRevision`, `EpicArchitectureFoundationApprovalRecord`, `FoundationPinnedInputs`, `FoundationTechnologyChoice`, `UbiquitousLanguageEntry`, `BoundedContextSpec`, `ContextInteractionContract`, `DomainModelSpec` (entities, valueObjects, aggregates, invariants, ownershipAndTransactionBoundaries), `LayerArchitectureSpec`, `TestStrategySpec`, `AdrDraftSpec`, `BrownfieldDeltaSpec`, `BootstrapSpecification` (language-appropriate tooling profile + ordered `OperatorChecklistItem`s with `executionOwner: 'operator-manual-outside-studio'` and `executableInSdlcGraph: false`), `FoundationWorkPlan` (`operatorPreAdmissionGate` + `executableFoundationStories`), and `GreenfieldSeedEvidence` (`observedFacts`, `gateRunEvidence`, `operatorAttestation`, `evidenceLimitations`).
   - Implement canonical JSON hashing for `foundationInputDigest`, `domainModelDigest`, `adrBundleDigest`, `bootstrapSpecDigest`, and `foundationContentDigest`.
   - Implement factory functions (`createEpicArchitectureFoundationRevision`, `createGreenfieldSeedEvidence`) enforcing immutability (`Object.freeze`), non-legacy product/initiative scope, and explicit `approvalRecord` lifecycle invariants (`status === 'APPROVED'` iff `approvalRecord` present with `actorType === 'human'` and `authorityClassification === 'founder-approved-foundation'`).
3. **Deterministic Validators & Staleness (`epic-compilation/EpicArchitectureFoundationValidator.ts`)**:
   - `validateEpicArchitectureFoundation`: enforces no fabricated commit/repo evidence on unseeded greenfield; enforces snapshot-grounded `observedSnapshotRef` on brownfield delta (with `observedRepoRefs` non-empty unless a partial/restricted snapshot yielded zero collected files, in which case `unknownEvidenceFlags` must be non-empty and `status === 'PENDING_DECISIONS'`); enforces no fenced code blocks or file-level implementation plans; enforces simple CRUD / lightweight modeling guard (no speculative aggregates/microservices without exception); enforces requirement/policy traceability; and enforces strict DAG validation on `executableFoundationStories` (zero human/operator tasks in executable graph, acyclic, valid refs).
   - `validateGreenfieldSeedEvidence`: enforces human-only attestation, non-vacuous test execution count > 0, deliberate boundary-violation smoke-test fail-then-restore evidence, and exact snapshot/commit match; rejects inferring gate pass from config file presence.
   - `evaluateArchitectureFoundationStaleness`: compares pinned policy revision/digest/exceptions, baseline/behavioral spec revision, target snapshot/commit, and linked decisions against live state.
   - `evaluateArchitectureFoundationReadiness`: computes readiness blockers (conflicts, unapproved material tech choices/ADRs, staleness, unverified seed).
4. **Portable Markdown Renderers (`epic-compilation/EpicArchitectureFoundationMarkdown.ts`)**:
   - Pure formatters rendering `architecture/architecture-policy.md`, `architecture/domain-model.md`, `architecture/ADR-NNN-*.md`, and `architecture/bootstrap-checklist.md`, with explicit `PLANNING-ONLY — NOT EXECUTION-READY` watermark when unseeded and explicit evidence-limitations footer.
5. **Target, Manifest & Readiness Updates (`epic-compilation/EpicCompilationTarget.ts`, `EpicCompilationManifest.ts`, `EpicCompilationReadiness.ts`, `index.ts`)**:
   - Extend `GreenfieldSeedEvidenceRef` with `seedEvidenceId: GreenfieldSeedEvidenceId` and `seedEvidenceDigest: string` (64-char SHA-256).
   - Extend `RegisteredExecutionTarget` with `architectureOrigin?: 'brownfield' | 'greenfield-seeded'` and `verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef` (`seedEvidenceId`, `seedEvidenceDigest`, `repositoryId`, `repositorySnapshotId`, `commitSha`, `manifestDigest`, `attestedBy`, `attestedAt`, `verificationSummary`).
   - Enforce conditional invariants in `createEpicCompilationTarget`: `architectureOrigin === 'greenfield-seeded'` iff `verifiedSeedEvidenceRef !== undefined`; when `targetStatus === 'pinned-verified'` and `greenfield-seeded`, `verifiedSeedEvidenceRef` must match target `repositoryId`, `repositorySnapshotId`, `commitSha`, and `repositorySnapshotManifestDigest`.
   - Add `getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode` returning `'greenfield'` for `greenfield-planning-only` or `registered-execution` with `architectureOrigin === 'greenfield-seeded'`, and `'brownfield'` otherwise.
   - Add `ARCHITECTURE_FOUNDATION_MISSING`, `ARCHITECTURE_FOUNDATION_NOT_APPROVED`, `ARCHITECTURE_FOUNDATION_STALE`, `ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS`, `GREENFIELD_SEED_EVIDENCE_UNVERIFIED` to `EPIC_COMPILATION_BLOCKER_CODES` and evaluate `architectureFoundationState` and `greenfieldSeedState` (for `architectureOrigin === 'greenfield-seeded'` drift/verification) in `evaluateEpicCompilationReadiness`.
   - Preserve `planning-only` classification when unseeded greenfield has an approved, non-stale, conflict-free foundation and only greenfield seed blockers remain.
   - Export all new symbols from `packages/domain/src/epic-compilation/index.ts` and `packages/domain/src/index.ts`.

### Phase 2: Contracts Layer (`packages/contracts/src/`) — Zod + DTOs

1. **Schemas & DTOs (`epic-compilation/schemas.ts`, `epic-compilation/dto.ts`, `http/errors.ts`)**:
   - Extend `GreenfieldSeedEvidenceRefDtoSchema` with `seedEvidenceId` and `seedEvidenceDigest`, and extend `EpicCompilationTargetDtoSchema`'s `registered-execution` branch with `architectureOrigin` and `verifiedSeedEvidenceRef` plus `.refine(...)` enforcing the conditional invariants.
   - Add Zod schemas for `EpicArchitectureFoundationRevisionDto` (including `approvalRecord` conditional refinements), `BootstrapSpecificationDto`, `GreenfieldSeedEvidenceDto`, `FoundationWorkPlanDto`, `CompileEpicArchitectureFoundationRequestDto`, `ApproveEpicArchitectureFoundationRequestDto`, `RecordGreenfieldSeedEvidenceRequestDto`, `ArchitectureFoundationExportBundleDto`, and response DTOs.
   - Extend `EpicCompilationCandidateDetailResponseDto` with optional `latestArchitectureFoundation`, `architectureFoundationReadiness`, `architectureFoundationStaleness`, and `latestSeedEvidence`.
   - Add new HTTP error codes to `packages/contracts/src/http/errors.ts` for foundation not found, validation error, approval blocked, authority violation, and invalid seed evidence.
   - Verify `JobResultReferenceKindSchema` (`packages/contracts/src/jobs/schemas.ts`) picks up the new `JOB_RESULT_REFERENCE_KINDS` entries.

### Phase 3: Persistence & Backup/Restore (`apps/orchestrator/src/infrastructure/persistence/`) 

1. **SQL Migration (`postgres/migrations/027_epic_architecture_foundation.sql`)**:
   - Create `epic_architecture_foundation_revisions` table (with `product_id`, `initiative_id`, `candidate_id`, `revision_number`, `supersedes_revision_id`, `status`, `authority_classification`, `planning_mode`, `modeling_profile`, `foundation_input_digest`, `foundation_content_digest`, `domain_model_digest`, `payload_json`, non-legacy CHECK, unique `(candidate_id, revision_number)`).
   - Create `epic_greenfield_seed_evidence` table (append-only per candidate/repository/commit, non-legacy CHECK, product-scoped indexes).
2. **Port & Adapters (`IEpicCompilationRepository.ts`, `PostgresEpicCompilationRepository.ts`, `FilesystemEpicCompilationRepository.ts`)**:
   - Add methods: `createArchitectureFoundationRevision`, `getLatestArchitectureFoundationRevision`, `getArchitectureFoundationRevision`, `listArchitectureFoundationRevisions`, `approveArchitectureFoundationRevision`, `recordGreenfieldSeedEvidence`, `getLatestGreenfieldSeedEvidence`, `listGreenfieldSeedEvidence`.
   - Enforce strict product scoping on every query and mutation; preserve append-only revision history; ensure `inputManifest.target` persistence round-trips `architectureOrigin` and `verifiedSeedEvidenceRef` losslessly.
3. **Backup & Restore (`BackupService.ts`, `RestoreService.ts`)**:
   - Include `epic_architecture_foundation_revisions` and `epic_greenfield_seed_evidence` in backup snapshots and restore routines for both Postgres and Filesystem adapters.

### Phase 4: Application Use Cases & Pipeline (`apps/orchestrator/src/application/`) 

1. **Target & Live State Helpers (`use-cases/epic-compilation/resolveEpicCompilationInputs.ts`, `resolveArchitectureFoundationLiveState.ts`)**:
   - Update `resolveArchitecturePolicyRefForCompilation` and `computeArchitecturePolicyReadinessState` in `resolveEpicCompilationInputs.ts` to use `getTargetArchitectureMode(input.target)` so `greenfield-seeded` targets resolve against `'greenfield'` applicability.
   - Update `evaluateLiveCandidateReadiness` to verify persisted `GreenfieldSeedEvidence` matching live repository snapshot/commit whenever `target.mode === 'registered-execution' && target.architectureOrigin === 'greenfield-seeded'`, emitting `GREENFIELD_SEED_EVIDENCE_UNVERIFIED` / `STALE_REPOSITORY_SNAPSHOT` on drift.
   - Implement `resolveArchitectureFoundationLiveState.ts` to load live effective architecture policy, baseline, latest behavioral spec, target repo/snapshot, linked findings/proposals, and latest seed evidence; compute live staleness and readiness reports.
2. **Compile Use Case (`CompileEpicArchitectureFoundationUseCase.ts`)**:
   - Resolve `planningMode` via `getTargetArchitectureMode(target)` (`'greenfield'` -> `'greenfield-foundation'`, `'brownfield'` -> `'brownfield-delta'`), so seeded greenfield candidates remain `'greenfield-foundation'`.
   - Resolve effective architecture policy (#181), approved baseline, and latest behavioral spec (#140).
   - Reject coercing unknown/inaccessible/stale brownfield repos to greenfield; flag unknown/partial-empty snapshot evidence (`unknownEvidenceFlags` + `PENDING_DECISIONS`) and route conflicts/unknowns as `CandidateFinding` + `ClarificationProposal` to the founder decision queue.
   - Synthesize foundation specification (via optional `IGenerationGateway` with strict validation and deterministic fallback synthesizer): language-appropriate bootstrap checklist for greenfield, lightweight model for simple CRUD, grounded delta for brownfield, and separated operator checklist vs executable foundation stories.
   - Support idempotent reuse when `foundationInputDigest` matches an existing non-superseded revision (unless `forceRecompile: true`).
3. **Read, Export, Approve & Seed Evidence Use Cases**:
   - `GetEpicArchitectureFoundationUseCase`: returns latest revision, revision history, live readiness, live staleness, and latest seed evidence.
   - `ExportEpicArchitectureFoundationMarkdownUseCase`: renders portable read-only Markdown bundle (`architecture-policy.md`, `domain-model.md`, `ADR-*.md`, `bootstrap-checklist.md`) with planning-only watermark when unseeded.
   - `ApproveEpicArchitectureFoundationUseCase`: human-only approval with rationale, records `approvalRecord`, blocks on open conflicts/unapproved material choices/staleness, preserves history, never marks unseeded greenfield as execution-ready.
   - `RecordGreenfieldSeedEvidenceUseCase`: validates authenticated human operator attestation + live `RepositoryContextSnapshot` observed facts + non-vacuous gate run & boundary-smoke evidence, persists `GreenfieldSeedEvidence`, and updates candidate/triggers selective refresh-revalidation.
4. **No-Bypass Reconciliation & Pipeline Wiring (`RefreshAndResumeEpicCompilationUseCase.ts`, `EpicCompilationStagePipeline.ts`, `GetEpicCompilationCandidateUseCase.ts`)**:
   - Update `RefreshAndResumeEpicCompilationUseCase` so **neither** `seeded-pending-revalidation` **nor** `transitionGreenfieldToRegistered` can succeed without a persisted, validated `GreenfieldSeedEvidence` record matching `(candidateId, repo.id, latestSnapshot.id, latestSnapshot.commitSha, latestSnapshot.manifestDigest)` and `repo.refreshStatus === 'VERIFIED'`:
     - Without `transitionGreenfieldToRegistered`: set `seeded-pending-revalidation` with `seedEvidenceRef` (including `seedEvidenceId` and `seedEvidenceDigest`) ONLY when matching persisted `GreenfieldSeedEvidence` exists; otherwise keep `registered-unseeded` with `seedEvidenceRef: undefined`.
     - With `transitionGreenfieldToRegistered: true`: throw `InvalidGreenfieldSeedEvidenceError` if matching persisted `GreenfieldSeedEvidence` is missing/invalid/stale; otherwise transition to `mode: 'registered-execution'`, `targetStatus: 'pinned-verified'`, `architectureOrigin: 'greenfield-seeded'`, and `verifiedSeedEvidenceRef` bound to the persisted `GreenfieldSeedEvidence`.
   - Upgrade `EpicCompilationStagePipeline.runResolveArchitectureAndFoundation` to reuse approved non-stale foundation or invoke `CompileEpicArchitectureFoundationUseCase`, pause in `waiting-for-decision` on material conflicts/unknowns, pause in `waiting-for-bootstrap-evidence` when configured on unseeded greenfield, and commit exact foundation/model/ADR/bootstrap digests in stage `resultRefs` using `'epic-architecture-foundation'` (and `'greenfield-seed-evidence'` when present).
   - Update `GetEpicCompilationCandidateUseCase` to incorporate `architectureFoundationState` and `greenfieldSeedState` in live readiness.

### Phase 5: HTTP API & Composition (`apps/orchestrator/src/http/`) 

1. **Routes (`routes/epicCompilation.ts`)**:
   - `POST /api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/compile`
   - `GET /api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation`
   - `GET /api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId`
   - `GET /api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/export`
   - `POST /api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/approve`
   - `POST /api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/seed-evidence`
   - Enforce `X-Product-Id` header/path match and authenticated actor authorization on all routes.
2. **Error Mapping & Composition (`errorMapper.ts`, `composition.ts`, `server.ts`)**:
   - Map all new domain errors to appropriate HTTP status codes (400/403/404/409/422).
   - Wire all new use cases in `composition.ts` and pass them into `EpicCompilationStagePipeline` and `epicCompilationRoutes`.

### Phase 6: Web UI (`apps/web/src/features/epic/`) — Founder Review & Planning-Only UX

1. **API Client (`api/epicCompilationApi.ts`)**:
   - Add typed client functions for compile, get, export Markdown, approve foundation, and record seed evidence.
2. **Foundation Panel (`components/ArchitectureFoundationPanel.tsx` & `EpicCompilationWorkspace.tsx`)**:
   - Display planning mode (`Greenfield Foundation` vs `Brownfield Delta`), modeling complexity profile & rationale, exact pinned policy/baseline/model/ADR digests, ubiquitous language, bounded contexts & interaction contracts, domain model, layering/dependency restrictions, ADR drafts, and foundation work plan with visual separation between **Operator Pre-Admission Checklist (Manual Outside Studio)** and **Executable Foundation Stories (Post-Seed)**.
   - Display clear **Planning-Only (Export Blocked Until Verified Seed)** vs **Execution-Ready** status banner.
   - Provide controls to: compile/recompile foundation, inspect & download portable Markdown bundle, approve foundation with rationale (human founder), and record operator seed evidence + trigger refresh/revalidation.

### Phase 7: Documentation

- Add/update documentation (e.g., `docs/architecture-policies.md` or `docs/greenfield-manual-onboarding.md`) documenting the manual operator onboarding verification procedure, alignment with `docs/onboarding-a-repository.md`, and explicit evidence limitations (CI/test fixtures and approved plans are never proof of actual external onboarding or CI/branch-protection setup).

## 3. Testing Strategy

1. **Pure Domain Unit Tests (`packages/domain/test/unit/epic-compilation/EpicArchitectureFoundation.test.ts`, `EpicCompilationTarget.test.ts`)**:
   - Greenfield unseeded foundation creation, digest determinism, `approvalRecord` conditional invariants, and rejection of fabricated commit SHA / `observedRepoRefs`.
   - `RegisteredExecutionTarget` `architectureOrigin: 'greenfield-seeded'` <-> `verifiedSeedEvidenceRef` conditional invariants, `getTargetArchitectureMode`, and `candidateDigest` conservation of `verifiedSeedEvidenceRef`.
   - Simple CRUD (`lightweight-layered` / `lightweight-invariants`) model validation: passes with simple model + rationale, rejects speculative tactical DDD aggregates or premature microservices.
   - Brownfield delta validation: requires pinned snapshot + `observedRepoRefs` (or non-empty `unknownEvidenceFlags` + `PENDING_DECISIONS` when partial/restricted snapshot has 0 collected files), rejects silent redesign without exception/decision.
   - Foundation work plan DAG validation: rejects any human/operator checklist item in `executableFoundationStories` or `prerequisites`, rejects cycles and dangling refs.
   - Non-vacuous `GreenfieldSeedEvidence` validation: rejects non-human attestation, rejects vacuous 0-test runs, rejects missing boundary-violation smoke test, rejects config-presence-only claims.
   - Staleness detection on policy revision change, exception change, baseline change, behavioral spec change, and target commit change.
   - Portable Markdown renderer output checks (including `PLANNING-ONLY` watermark and checklist alignment with `docs/onboarding-a-repository.md`).
2. **Persistence Contract & Migration Tests (`apps/orchestrator/test/unit/persistence/`)**:
   - Extend `EpicCompilationRepository.test.ts` to test foundation revisions, seed evidence, and `greenfield-seeded` target round-tripping across BOTH `PostgresEpicCompilationRepository` (PGlite) and `FilesystemEpicCompilationRepository`, including product isolation and append-only revision history.
   - Update `SchemaMigrationRunner.test.ts` and `StorageHealthCheck.test.ts` for migration version `27`.
   - Verify backup/restore round-trip preserves foundation revisions and seed evidence.
3. **Application & API Integration Tests (`apps/orchestrator/test/integration/epic-architecture-foundation.test.ts`)**:
   - **Unseeded greenfield flow**: compile -> approve foundation -> verify `planning-only` readiness, portable Markdown export succeeds, export/admission remains blocked without fake commit/gate evidence.
   - **Seeded greenfield reconciliation with greenfield-only policy**: using `clean-architecture-pragmatic-ddd-modular-monolith` (`applicability.targetModes: ['greenfield']`), register repo + verified snapshot -> record non-vacuous seed evidence -> refresh & resume (`transitionGreenfieldToRegistered: true`) -> verify prior history preserved, target transitions to `registered-execution` (`pinned-verified`, `architectureOrigin: 'greenfield-seeded'`, conserved `verifiedSeedEvidenceRef` in `inputManifest.target` and `candidateDigest`), policy remains applicable (NO `INAPPLICABLE_ARCHITECTURE_POLICY`), and candidate becomes `execution-ready`.
   - **No-bypass refresh-resume**: attaching a verified empty repository snapshot via `refresh-resume` without persisted `GreenfieldSeedEvidence` stays `registered-unseeded` (never `seeded-pending-revalidation`), and `transitionGreenfieldToRegistered: true` without persisted `GreenfieldSeedEvidence` is rejected.
   - **Seeded greenfield commit drift**: advancing repository commit after seed without new `GreenfieldSeedEvidence` blocks readiness with `STALE_REPOSITORY_SNAPSHOT` / `GREENFIELD_SEED_EVIDENCE_UNVERIFIED`.
   - **Missing/inaccessible repo vs greenfield**: brownfield target with `PENDING`/`FAILED`/`STALE`/missing snapshot is NEVER coerced to greenfield and remains blocked.
   - **Brownfield grounded delta & conflict routing**: observed repo architecture contradicting approved policy routes a proposal to founder decision queue, pauses in `waiting-for-decision`, and resolves cleanly via exception/founder decision.
   - **Simple CRUD fixture**: verifies lightweight model without unnecessary DDD abstractions.
   - **Stale inputs & approval invalidation**: updating product architecture policy or requirements baseline marks foundation `STALE` and candidate approval `stale` without overwriting history.
   - **Product isolation**: cross-product candidate/foundation/seed-evidence access returns 404/403.
   - **Restart/retry & idempotency**: stage 2 reuses committed output on retry/restart when input digest is unchanged and fences stale attempts.
   - **Adversarial fixtures**: fabricated commit SHA on unseeded greenfield, vacuous test suite seed evidence, human checklist injected into executable story prerequisites, non-human approval attempt.
4. **Browser E2E Tests (`apps/web/test/browser/epic-architecture-foundation.spec.ts`)**:
   - Unseeded greenfield initiative: view compiled foundation, verify operator checklist vs executable stories separation, verify planning-only badge, approve foundation, download/view portable Markdown checklist.
   - Seed evidence recording & refresh-resume transition in UI.
   - Ensure existing `epic-compilation-lifecycle.spec.ts`, `epic-behavioral-spec.spec.ts`, and `architecture-policies.spec.ts` continue to pass.

## 4. Validation Approach

Run the complete validation command set from `.ai-orchestrator.json`:

- `pnpm format:fix && pnpm -r --if-present build`
- `pnpm lint && pnpm boundaries && pnpm typecheck && pnpm format`
- `pnpm -r --if-present test`
- `pnpm --filter @solutions-studio/orchestrator test:integration`
- `pnpm --filter @solutions-studio/orchestrator test:integration:phase4`
- `pnpm --filter @solutions-studio/orchestrator exit-gate:phase1 && pnpm --filter @solutions-studio/orchestrator exit-gate:phase2 && pnpm --filter @solutions-studio/orchestrator exit-gate:phase3 && pnpm --filter @solutions-studio/orchestrator exit-gate:phase4`
- `pnpm test:browser`

Verify zero external repository mutation, zero simulated operator onboarding success, and clean `.dependency-cruiser.cjs` boundary checks.

Accumulated review findings ledger:

```
### UNRESOLVED BLOCKING FINDINGS:
- **[AC-83] [HIGH]** Failed requirement: [DESIGN-83] If a previously seeded target (`architectureOrigin: 'greenfield-seeded'`) experiences live repository commit/snapshot drift, `evaluateLiveCandidateReadiness` emits `STALE_REPOSITORY_SNAPSHOT` and `GREENFIELD_SEED_EVIDENCE_UNVERIFIED` until new seed evidence is recorded and reconciled.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-83] If a previously seeded target (`architectureOrigin: 'greenfield-seeded'`) experiences live repository commit/snapshot drift, `evaluateLiveCandidateReadiness` emits `STALE_REPOSITORY_SNAPSHOT` and `GREENFIELD_SEED_EVIDENCE_UNVERIFIED` until new seed evidence is recorded and reconciled.
  Source: spec-review (iteration 0)

- **[F-1859793f] [HIGH]** When an already-seeded greenfield candidate (mode: 'registered-execution', architectureOrigin: 'greenfield-seeded') is refreshed—for example to reconcile commit drift after recording new GreenfieldSeedEvidence (AC-83) or after a policy/baseline update—its architectureOrigin and verifiedSeedEvidenceRef are silently stripped. This flips getTargetArchitectureMode(target) from 'greenfield' to 'brownfield', breaking greenfield-only policies with INAPPLICABLE_ARCHITECTURE_POLICY and switching foundation compilation to brownfield-delta.
  Files: apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
  Evidence: In apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts (lines 215-225), the else branch handles all prevManifest.target.mode === 'registered-execution' targets by calling resolveExecutionTarget({ targetMode: 'registered-execution', repositoryId }), which delegates to resolveRegisteredExecutionTarget and returns a plain brownfield RegisteredExecutionTarget with architectureOrigin undefined and verifiedSeedEvidenceRef undefined.
  Required Fix: In RefreshAndResumeEpicCompilationUseCase.execute, when prevManifest.target.mode === 'registered-execution' && prevManifest.target.architectureOrigin === 'greenfield-seeded', validate persisted GreenfieldSeedEvidence against the live VERIFIED repository and latestSnapshot (matching the transitionGreenfieldToRegistered path) and preserve architectureOrigin: 'greenfield-seeded' with the updated verifiedSeedEvidenceRef (or throw InvalidGreenfieldSeedEvidenceError if valid matching seed evidence for the new commit is missing).
  Source: spec-review (iteration 2)

- **[F-1690d902] [HIGH]** Acceptance Criterion 6 explicitly requires tests covering unseeded and seeded greenfield, missing/inaccessible repo vs greenfield, brownfield, simple domain, conflict/approval, stale inputs, product isolation, and restart/retry across focused domain/application/API/browser and adversarial fixtures. Without persistence contract, API integration, and browser E2E tests, the Postgres/Filesystem adapters, backup/restore, HTTP routes, stage 2 pipeline pause/resume, RefreshAndResume reconciliation, and Web UI ArchitectureFoundationPanel remain untested.
  Files: apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts, apps/orchestrator/test/integration/epic-architecture-foundation.test.ts, apps/web/test/browser/epic-architecture-foundation.spec.ts
  Evidence: git status shows that only domain unit tests (packages/domain/test/unit/epic-compilation/EpicArchitectureFoundation.test.ts) and schema version assertions (SchemaMigrationRunner.test.ts, StorageHealthCheck.test.ts) were added/updated. None of the planned persistence contract/backup-restore tests, application/API integration tests, or browser E2E tests were implemented.
  Required Fix: Add (1) Postgres (PGlite) + Filesystem repository contract and backup/restore tests for foundation revisions, seed evidence, and greenfield-seeded targets in EpicCompilationRepository.test.ts; (2) application/API integration tests in apps/orchestrator/test/integration/epic-architecture-foundation.test.ts covering all AC-6 scenarios (including seeded greenfield refresh/commit-drift reconciliation, no-bypass refresh-resume, brownfield conflict routing, simple CRUD, stale inputs, product isolation, restart/retry, and adversarial fixtures); and (3) browser E2E tests in apps/web/test/browser/epic-architecture-foundation.spec.ts covering ArchitectureFoundationPanel.
  Source: spec-review (iteration 2)

### PREVIOUSLY RESOLVED FINDINGS (REGRESSION CHECKLIST):
- **[AC-1] [RESOLVED in iter 2]** Failed requirement: [DESIGN-1] 3.1 Domain Aggregate: `EpicArchitectureFoundationRevision`
  Resolution Evidence: Implemented EpicArchitectureFoundationRevision domain aggregate in packages/domain/src/epic-compilation/EpicArchitectureFoundation.ts with unit tests in EpicArchitectureFoundation.test.ts.
  Source: spec-review

- **[AC-2] [RESOLVED in iter 2]** Failed requirement: [DESIGN-2] Introduce a pure, immutable domain entity `EpicArchitectureFoundationRevision` in `packages/domain/src/epic-compilation/EpicArchitectureFoundation.ts` (zero external dependencies, honoring `.dependency-cruiser.cjs`):
  Resolution Evidence: packages/domain/src/epic-compilation/EpicArchitectureFoundation.ts has zero external dependencies and passes pnpm boundaries (validation fingerprint 0c037e534541).
  Source: spec-review

- **[AC-3] [RESOLVED in iter 2]** Failed requirement: [DESIGN-3] **Identity & Lineage**: `id` (`EpicArchitectureFoundationRevisionId`, prefix `eafrev-`), `foundationId` (`EpicArchitectureFoundationId`, prefix `eaf-`), `productId`, `initiativeId`, `candidateId`, `revisionNumber` (monotonic per candidate), `supersedesRevisionId`. History is append-only; approvals and prior revisions are never overwritten.
  Resolution Evidence: Branded IDs eafrev- and eaf- defined in packages/domain/src/epic-compilation/ids.ts; EpicArchitectureFoundationRevision enforces monotonic revisionNumber, supersedesRevisionId, and append-only persistence in PostgresEpicCompilationRepository and FilesystemEpicCompilationRepository.
  Source: spec-review

- **[AC-4] [RESOLVED in iter 2]** Failed requirement: [DESIGN-4] **Lifecycle, Authority & Approval Record**:
  Resolution Evidence: Lifecycle status, authorityClassification, planningMode, modelingProfile, and approvalRecord are implemented in packages/domain/src/epic-compilation/EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-5] [RESOLVED in iter 2]** Failed requirement: [DESIGN-5] `status`: `'DRAFT' | 'PENDING_DECISIONS' | 'READY_FOR_APPROVAL' | 'APPROVED' | 'STALE' | 'SUPERSEDED'`
  Resolution Evidence: ARCHITECTURE_FOUNDATION_STATUSES defines DRAFT, PENDING_DECISIONS, READY_FOR_APPROVAL, APPROVED, STALE, SUPERSEDED in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-6] [RESOLVED in iter 2]** Failed requirement: [DESIGN-6] `authorityClassification`: `'proposed-foundation' | 'founder-approved-foundation' | 'superseded-foundation'`
  Resolution Evidence: ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS defines proposed-foundation, founder-approved-foundation, superseded-foundation in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-7] [RESOLVED in iter 2]** Failed requirement: [DESIGN-7] `planningMode`: `'greenfield-foundation' | 'brownfield-delta'`
  Resolution Evidence: ARCHITECTURE_FOUNDATION_PLANNING_MODES defines greenfield-foundation and brownfield-delta in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-8] [RESOLVED in iter 2]** Failed requirement: [DESIGN-8] `modelingProfile`: `'pragmatic-ddd-clean-architecture' | 'lightweight-crud-layered' | 'brownfield-preserve-existing' | 'custom'`
  Resolution Evidence: ARCHITECTURE_FOUNDATION_MODELING_PROFILES defines pragmatic-ddd-clean-architecture, lightweight-crud-layered, brownfield-preserve-existing, custom in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-9] [RESOLVED in iter 2]** Failed requirement: [DESIGN-9] `approvalRecord?: EpicArchitectureFoundationApprovalRecord`: `{ approvedBy: ActorId, actorType: 'human', approvedAt: Instant, rationale: string, pinnedFoundationContentDigest: string }`.
  Resolution Evidence: EpicArchitectureFoundationApprovalRecord defines approvedBy, actorType: 'human', approvedAt, rationale, pinnedFoundationContentDigest in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-10] [RESOLVED in iter 2]** Failed requirement: [DESIGN-10] **Conditional Invariants on Lifecycle/Approval**:
  Resolution Evidence: createEpicArchitectureFoundationRevision enforces conditional lifecycle/approval invariants in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-11] [RESOLVED in iter 2]** Failed requirement: [DESIGN-11] `status === 'APPROVED'` **iff** `approvalRecord !== undefined && approvalRecord.actorType === 'human' && authorityClassification === 'founder-approved-foundation'`.
  Resolution Evidence: createEpicArchitectureFoundationRevision requires status === 'APPROVED' iff approvalRecord is present with actorType === 'human' and authorityClassification === 'founder-approved-foundation'.
  Source: spec-review

- **[AC-12] [RESOLVED in iter 2]** Failed requirement: [DESIGN-12] When `status` is `'DRAFT' | 'PENDING_DECISIONS' | 'READY_FOR_APPROVAL'`, `approvalRecord` MUST be `undefined` and `authorityClassification` MUST be `'proposed-foundation'`.
  Resolution Evidence: createEpicArchitectureFoundationRevision enforces approvalRecord === undefined and authorityClassification === 'proposed-foundation' for DRAFT, PENDING_DECISIONS, READY_FOR_APPROVAL.
  Source: spec-review

- **[AC-13] [RESOLVED in iter 2]** Failed requirement: [DESIGN-13] When `status` is `'STALE' | 'SUPERSEDED'`, any prior `approvalRecord` is preserved immutably (never deleted or overwritten), and `staleReasons` (for `'STALE'`) or `supersededByRevisionId` (for `'SUPERSEDED'` with `authorityClassification === 'superseded-foundation'`) is recorded.
  Resolution Evidence: STALE and SUPERSEDED transitions preserve prior approvalRecord immutably while recording staleReasons or supersededByRevisionId with authorityClassification === 'superseded-foundation'.
  Source: spec-review

- **[AC-14] [RESOLVED in iter 2]** Failed requirement: [DESIGN-14] **Pinned Inputs (`FoundationPinnedInputs`)**:
  Resolution Evidence: FoundationPinnedInputs interface and canonical hashing are implemented in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-15] [RESOLVED in iter 2]** Failed requirement: [DESIGN-15] Exact policy refs: `policyId`, `policyRevisionId`, `policyRevisionNumber`, `policyDigest`, `effectivePolicyDigest`, `appliedExceptionRefs`
  Resolution Evidence: FoundationPinnedInputs includes policyId, policyRevisionId, policyRevisionNumber, policyDigest, effectivePolicyDigest, appliedExceptionRefs.
  Source: spec-review

- **[AC-16] [RESOLVED in iter 2]** Failed requirement: [DESIGN-16] Exact scope refs: `approvedBaselineId`, `approvedBaselineDigest`, optional `behavioralSpecRevisionId` & `behavioralSpecContentDigest`, optional `contextManifestId` & `contextManifestHash`
  Resolution Evidence: FoundationPinnedInputs includes approvedBaselineId, approvedBaselineDigest, optional behavioralSpecRevisionId/behavioralSpecContentDigest, and optional contextManifestId/contextManifestHash.
  Source: spec-review

- **[AC-17] [RESOLVED in iter 2]** Failed requirement: [DESIGN-17] Exact source & decision refs: `pinnedSourceRevisions`, `pinnedDecisionRevisions` (engineering decisions, policy constraints, founder decisions)
  Resolution Evidence: FoundationPinnedInputs includes pinnedSourceRevisions and pinnedDecisionRevisions.
  Source: spec-review

- **[AC-18] [RESOLVED in iter 2]** Failed requirement: [DESIGN-18] Explicit `targetContext`: `targetMode`, `targetStatus`, `architectureOrigin` (`'greenfield'` | `'greenfield-seeded'` | `'brownfield'`), `prospectiveRepositorySlug` (when greenfield), optional `repositoryId`/`repositorySlug`, and **only when a verified snapshot exists**: `repositorySnapshotId`, `commitSha`, `repositorySnapshotManifestDigest`. Unseeded greenfield explicitly sets `repoEvidenceState: 'declared-unseeded-empty'` with no commit SHA or observed files.
  Resolution Evidence: FoundationPinnedTargetContext pins targetMode, targetStatus, architectureOrigin, repoEvidenceState ('declared-unseeded-empty' vs 'verified-snapshot'), prospectiveRepositorySlug, and optional verified snapshot fields.
  Source: spec-review

- **[AC-19] [RESOLVED in iter 2]** Failed requirement: [DESIGN-19] Optional `seedEvidenceRef` / `seedEvidenceId` / `seedEvidenceDigest` when verified seed evidence is attached.
  Resolution Evidence: FoundationPinnedTargetContext includes optional seedEvidenceId and seedEvidenceDigest when seed evidence is attached.
  Source: spec-review

- **[AC-20] [RESOLVED in iter 2]** Failed requirement: [DESIGN-20] **Normative Architecture & Domain Model Content**:
  Resolution Evidence: All normative architecture and domain model fields are modeled on EpicArchitectureFoundationRevision and validated in EpicArchitectureFoundationValidator.ts.
  Source: spec-review

- **[AC-21] [RESOLVED in iter 2]** Failed requirement: [DESIGN-21] `rationaleSummary` & `modelingSizingRationale` (explicitly justifies complexity sizing; required for all modes, especially simple CRUD).
  Resolution Evidence: rationaleSummary and modelingSizingRationale are required fields on EpicArchitectureFoundationRevision and validated in validateEpicArchitectureFoundation.
  Source: spec-review

- **[AC-22] [RESOLVED in iter 2]** Failed requirement: [DESIGN-22] `technologyChoices`: stack/tooling choices grounded in `effectivePolicy.resolvedStackConstraints`, each tagged with `materiality: 'material' | 'advisory'`, `alignedWithPolicy: boolean`, `requiresFounderApproval: boolean`, `rationale`.
  Resolution Evidence: FoundationTechnologyChoice includes materiality, alignedWithPolicy, requiresFounderApproval, rationale, and policyRuleKeys.
  Source: spec-review

- **[AC-23] [RESOLVED in iter 2]** Failed requirement: [DESIGN-23] `ubiquitousLanguage`: glossary terms with `term`, `definition`, `contextKey`, `requirementRevisionIds`.
  Resolution Evidence: UbiquitousLanguageEntry defines term, definition, contextKey, requirementRevisionIds in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-24] [RESOLVED in iter 2]** Failed requirement: [DESIGN-24] `boundedContexts`: meaningful subdomains/modules (`contextKey`, `name`, `responsibility`, `ownership`, `requirementRevisionIds`). Simple CRUD legitimately uses a single core context.
  Resolution Evidence: BoundedContextSpec defines contextKey, name, responsibility, ownership, requirementRevisionIds and supports single core context for simple CRUD.
  Source: spec-review

- **[AC-25] [RESOLVED in iter 2]** Failed requirement: [DESIGN-25] `interactionContracts`: cross-context interactions (`fromContextKey`, `toContextKey`, `mechanism`, `contractSummary`, `allowedByPolicyRuleKeys`, `forbiddenCouplings`).
  Resolution Evidence: ContextInteractionContract defines fromContextKey, toContextKey, mechanism, contractSummary, allowedByPolicyRuleKeys, forbiddenCouplings.
  Source: spec-review

- **[AC-26] [RESOLVED in iter 2]** Failed requirement: [DESIGN-26] `domainModel`: `modelingStyle` (`pragmatic-ddd` | `lightweight-crud` | `brownfield-delta` | `custom`), `entities`, `valueObjects`, `aggregates` (optional/empty for simple CRUD), `invariants` (testable rules with `requirementRevisionIds`), `ownershipAndTransactionBoundaries`.
  Resolution Evidence: DomainModelSpec defines modelingStyle, entities, valueObjects, aggregates (empty for lightweight-crud), invariants with requirementRevisionIds, and ownershipAndTransactionBoundaries.
  Source: spec-review

- **[AC-27] [RESOLVED in iter 2]** Failed requirement: [DESIGN-27] `layerArchitecture`: `layers` (`domain`, `application`, `infrastructure`, `presentation` or policy-specific responsibilities), `applicationPorts`, `compositionRoots`, `packageModuleDirection` (`allowedDirections`, `forbiddenDirections`), `dependencyRestrictions` (mapped to `policyRuleKeys` and `deterministicCheckable: boolean`).
  Resolution Evidence: LayerArchitectureSpec defines layers, applicationPorts, compositionRoots, packageModuleDirection, and dependencyRestrictions with policyRuleKeys and deterministicCheckable.
  Source: spec-review

- **[AC-28] [RESOLVED in iter 2]** Failed requirement: [DESIGN-28] `testStrategy`: unit, contract, integration, boundary-check, and adversarial/regression obligations aligned with `effectivePolicy.testAndValidationObligations`.
  Resolution Evidence: TestStrategySpec defines unit, contract, integration, boundaryCheck, and adversarialAndRegression obligations.
  Source: spec-review

- **[AC-29] [RESOLVED in iter 2]** Failed requirement: [DESIGN-29] `adrDrafts`: structured ADR drafts (`adrKey`, `title`, `status: 'proposed' | 'accepted' | 'superseded'`, `context`, `decision`, `consequences`, `materiality`, `policyRuleKeys`, `requirementRevisionIds`, `requiresFounderApproval`).
  Resolution Evidence: AdrDraftSpec defines adrKey, title, status, context, decision, consequences, materiality, policyRuleKeys, requirementRevisionIds, requiresFounderApproval.
  Source: spec-review

- **[AC-30] [RESOLVED in iter 2]** Failed requirement: [DESIGN-30] **Brownfield Grounded Delta (`brownfieldDelta`, required iff `planningMode === 'brownfield-delta'`)**:
  Resolution Evidence: BrownfieldDeltaSpec is required iff planningMode === 'brownfield-delta' and enforced in createEpicArchitectureFoundationRevision and validateEpicArchitectureFoundation.
  Source: spec-review

- **[AC-31] [RESOLVED in iter 2]** Failed requirement: [DESIGN-31] `observedSnapshotRef`: `{ repositoryId, repositorySlug, snapshotId, commitSha, manifestDigest, completeness }`
  Resolution Evidence: BrownfieldDeltaSpec.observedSnapshotRef includes repositoryId, repositorySlug, snapshotId, commitSha, manifestDigest, completeness.
  Source: spec-review

- **[AC-32] [RESOLVED in iter 2]** Failed requirement: [DESIGN-32] `observedArchitectureSummary` & `observedConventions` (explicitly classified as `observed-repository-convention`, never conflated with normative policy), each grounded in `observedRepoRefs` (`snapshotId`, `commitSha`, `filePath`, `contentHash`).
  Resolution Evidence: BrownfieldDeltaSpec includes observedArchitectureSummary and observedConventions tagged with authorityClassification: 'observed-repository-convention' and observedRepoRefs.
  Source: spec-review

- **[AC-33] [RESOLVED in iter 2]** Failed requirement: [DESIGN-33] `deltaChanges`: additive or narrowly scoped changes preserving existing architecture.
  Resolution Evidence: BrownfieldDeltaSpec.deltaChanges captures additive/narrowly scoped changes preserving existing architecture.
  Source: spec-review

- **[AC-34] [RESOLVED in iter 2]** Failed requirement: [DESIGN-34] `policyConflicts`: conflicts between observed repo architecture and approved product policy, requiring explicit exception decisions or founder resolution.
  Resolution Evidence: BrownfieldDeltaSpec.policyConflicts records conflicts between observed repo architecture and approved product policy for founder/exception resolution.
  Source: spec-review

- **[AC-35] [RESOLVED in iter 2]** Failed requirement: [DESIGN-35] `unknownEvidenceFlags`: explicit disclosures when snapshot is `partial`, has omissions (`tree_truncated`, `budget_exceeded`, `access_denied`), or lacks structural evidence.
  Resolution Evidence: BrownfieldDeltaSpec.unknownEvidenceFlags explicitly discloses partial/truncated/inaccessible snapshots.
  Source: spec-review

- **[AC-36] [RESOLVED in iter 2]** Failed requirement: [DESIGN-36] **Digests**: Canonical SHA-256 digests computed deterministically via pure domain helpers:
  Resolution Evidence: Canonical SHA-256 digest helpers are implemented in packages/domain/src/epic-compilation/EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-37] [RESOLVED in iter 2]** Failed requirement: [DESIGN-37] `foundationInputDigest`
  Resolution Evidence: computeFoundationInputDigest computes canonical SHA-256 foundationInputDigest.
  Source: spec-review

- **[AC-38] [RESOLVED in iter 2]** Failed requirement: [DESIGN-38] `domainModelDigest`
  Resolution Evidence: domainModelDigest is computed deterministically via canonical SHA-256 in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-39] [RESOLVED in iter 2]** Failed requirement: [DESIGN-39] `adrBundleDigest`
  Resolution Evidence: adrBundleDigest is computed deterministically via canonical SHA-256 in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-40] [RESOLVED in iter 2]** Failed requirement: [DESIGN-40] `bootstrapSpecDigest` (for greenfield)
  Resolution Evidence: bootstrapSpecDigest is computed deterministically via canonical SHA-256 in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-41] [RESOLVED in iter 2]** Failed requirement: [DESIGN-41] `foundationContentDigest` (covers all normative sections, digests, and foundation work plan)
  Resolution Evidence: foundationContentDigest covers all normative sections, digests, and foundationWorkPlan in EpicArchitectureFoundation.ts.
  Source: spec-review

- **[AC-42] [RESOLVED in iter 2]** Failed requirement: [DESIGN-42] 3.2 Target Classification, Seeded Greenfield Continuity & Unknown-Is-Not-Greenfield Guard
  Resolution Evidence: Target classification, seeded greenfield continuity, and unknown-is-not-greenfield guards are implemented in EpicCompilationTarget.ts and CompileEpicArchitectureFoundationUseCase.ts.
  Source: spec-review

- **[AC-43] [RESOLVED in iter 2]** Failed requirement: [DESIGN-43] **Target Provenance & Contract Conservation (`EpicCompilationTarget.ts`)**:
  Resolution Evidence: EpicCompilationTarget.ts implements target provenance extensions and contract conservation.
  Source: spec-review

- **[AC-44] [RESOLVED in iter 2]** Failed requirement: [DESIGN-44] Extend `GreenfieldSeedEvidenceRef` with `seedEvidenceId: GreenfieldSeedEvidenceId` and `seedEvidenceDigest: string` (64-char SHA-256) so even `seeded-pending-revalidation` targets bind the exact persisted `GreenfieldSeedEvidence` record.
  Resolution Evidence: GreenfieldSeedEvidenceRef includes seedEvidenceId and 64-char SHA-256 seedEvidenceDigest in EpicCompilationTarget.ts.
  Source: spec-review

- **[AC-45] [RESOLVED in iter 2]** Failed requirement: [DESIGN-45] Extend `RegisteredExecutionTarget` with:
  Resolution Evidence: RegisteredExecutionTarget is extended with architectureOrigin and verifiedSeedEvidenceRef in EpicCompilationTarget.ts.
  Source: spec-review

- **[AC-46] [RESOLVED in iter 2]** Failed requirement: [DESIGN-46] `readonly architectureOrigin?: 'brownfield' | 'greenfield-seeded'` (omitted/undefined is treated as `'brownfield'` for backward compatibility with existing brownfield targets).
  Resolution Evidence: RegisteredExecutionTarget.architectureOrigin?: 'brownfield' | 'greenfield-seeded' defaults to brownfield when omitted.
  Source: spec-review

- **[AC-47] [RESOLVED in iter 2]** Failed requirement: [DESIGN-47] `readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef` (comprising `seedEvidenceId`, `seedEvidenceDigest`, `repositoryId`, `repositorySnapshotId`, `commitSha`, `manifestDigest`, `attestedBy`, `attestedAt`, `verificationSummary`).
  Resolution Evidence: VerifiedGreenfieldSeedEvidenceRef defines seedEvidenceId, seedEvidenceDigest, repositoryId, repositorySnapshotId, commitSha, manifestDigest, attestedBy, attestedAt, verificationSummary.
  Source: spec-review

- **[AC-48] [RESOLVED in iter 2]** Failed requirement: [DESIGN-48] **Conditional Invariant in `createEpicCompilationTarget`**:
  Resolution Evidence: createEpicCompilationTarget enforces all conditional invariants on RegisteredExecutionTarget.
  Source: spec-review

- **[AC-49] [RESOLVED in iter 2]** Failed requirement: [DESIGN-49] `architectureOrigin === 'greenfield-seeded'` **iff** `verifiedSeedEvidenceRef !== undefined`.
  Resolution Evidence: createEpicCompilationTarget enforces architectureOrigin === 'greenfield-seeded' iff verifiedSeedEvidenceRef !== undefined.
  Source: spec-review

- **[AC-50] [RESOLVED in iter 2]** Failed requirement: [DESIGN-50] When `architectureOrigin === 'greenfield-seeded'` and `targetStatus === 'pinned-verified'`, `verifiedSeedEvidenceRef.repositoryId === target.repositoryId`, `verifiedSeedEvidenceRef.repositorySnapshotId === target.repositorySnapshotId`, `verifiedSeedEvidenceRef.commitSha === target.commitSha`, and `verifiedSeedEvidenceRef.manifestDigest === target.repositorySnapshotManifestDigest` MUST all hold.
  Resolution Evidence: createEpicCompilationTarget checks verifiedSeedEvidenceRef repositoryId, repositorySnapshotId, commitSha, and manifestDigest against pinned-verified target fields.
  Source: spec-review

- **[AC-51] [RESOLVED in iter 2]** Failed requirement: [DESIGN-51] When `architectureOrigin !== 'greenfield-seeded'`, `verifiedSeedEvidenceRef` MUST be `undefined`.
  Resolution Evidence: createEpicCompilationTarget rejects verifiedSeedEvidenceRef when architectureOrigin !== 'greenfield-seeded'.
  Source: spec-review

- **[AC-52] [RESOLVED in iter 2]** Failed requirement: [DESIGN-52] Add pure domain helper `getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode` returning `'greenfield'` when `target.mode === 'greenfield-planning-only'` OR (`target.mode === 'registered-execution'` && `target.architectureOrigin === 'greenfield-seeded'`), and `'brownfield'` otherwise.
  Resolution Evidence: getTargetArchitectureMode in EpicCompilationTarget.ts returns 'greenfield' for greenfield-planning-only or registered-execution with architectureOrigin === 'greenfield-seeded', and 'brownfield' otherwise.
  Source: spec-review

- **[AC-53] [RESOLVED in iter 2]** Failed requirement: [DESIGN-53] Update `resolveArchitecturePolicyRefForCompilation`, `computeArchitecturePolicyReadinessState` (`resolveEpicCompilationInputs.ts`), `CompileEpicArchitectureFoundationUseCase`, and `evaluateLiveCandidateReadiness` to use `getTargetArchitectureMode(target)` instead of `target.mode === 'greenfield-planning-only'`. Thus, transitioning a seeded greenfield target to `registered-execution` (`architectureOrigin: 'greenfield-seeded'`) preserves `'greenfield'` policy applicability (preventing false `INAPPLICABLE_ARCHITECTURE_POLICY`), preserves `planningMode: 'greenfield-foundation'`, and conserves `verifiedSeedEvidenceRef` (`seedEvidenceId` + `seedEvidenceDigest`) inside `inputManifest.target` and `computeCandidateDigest` for downstream `#146/#147/#149/#150`.
  Resolution Evidence: resolveArchitecturePolicyRefForCompilation, computeArchitecturePolicyReadinessState, CompileEpicArchitectureFoundationUseCase, and resolveArchitectureFoundationLiveState all use getTargetArchitectureMode(target).
  Source: spec-review

- **[AC-54] [RESOLVED in iter 2]** Failed requirement: [DESIGN-54] **Explicit Greenfield**: Entered when `getTargetArchitectureMode(target) === 'greenfield'`. Supports:
  Resolution Evidence: Explicit greenfield mode is entered via getTargetArchitectureMode(target) === 'greenfield'.
  Source: spec-review

- **[AC-55] [RESOLVED in iter 2]** Failed requirement: [DESIGN-55] `prospective-unseeded`: prospective slug only, no registered repo.
  Resolution Evidence: prospective-unseeded greenfield target status is supported without a registered repository.
  Source: spec-review

- **[AC-56] [RESOLVED in iter 2]** Failed requirement: [DESIGN-56] `registered-unseeded`: registered repo exists in product scope, empty or lacking verified seed evidence; missing architecture/source files are NOT treated as an error.
  Resolution Evidence: registered-unseeded greenfield target status is supported without treating missing architecture/source files as an error.
  Source: spec-review

- **[AC-57] [RESOLVED in iter 2]** Failed requirement: [DESIGN-57] `seeded-pending-revalidation`: registered repo has a verified snapshot AND a matching persisted, validated `GreenfieldSeedEvidence` record, awaiting `refresh-resume` transition to `registered-execution` (`architectureOrigin: 'greenfield-seeded'`).
  Resolution Evidence: seeded-pending-revalidation requires a matching persisted, validated GreenfieldSeedEvidence record in RefreshAndResumeEpicCompilationUseCase.
  Source: spec-review

- **[AC-58] [RESOLVED in iter 2]** Failed requirement: [DESIGN-58] `registered-execution` with `architectureOrigin: 'greenfield-seeded'`: pinned, verified seeded repository with conserved `verifiedSeedEvidenceRef`.
  Resolution Evidence: registered-execution with architectureOrigin: 'greenfield-seeded' and verifiedSeedEvidenceRef is constructed on transitionGreenfieldToRegistered.
  Source: spec-review

- **[AC-59] [RESOLVED in iter 2]** Failed requirement: [DESIGN-59] **Brownfield**: `target.mode === 'registered-execution'` with `architectureOrigin !== 'greenfield-seeded'`. If `targetStatus` is `blocked-unknown` or `blocked-stale` (e.g., missing/pending/failed/archived repo or missing snapshot), compilation MUST NOT fall back to greenfield. It flags `INACCESSIBLE_OR_UNKNOWN_REPOSITORY` / `STALE_REPOSITORY_SNAPSHOT` and blocks compilation or routes an unknown-evidence finding to the founder.
  Resolution Evidence: CompileEpicArchitectureFoundationUseCase rejects registered-execution targets whose targetStatus !== 'pinned-verified' and never coerces unknown/stale brownfield repos to greenfield.
  Source: spec-review

- **[AC-60] [RESOLVED in iter 2]** Failed requirement: [DESIGN-60] **Zero Fabricated Evidence & Empty-Snapshot Brownfield Invariant**: Deterministic validator (`validateEpicArchitectureFoundation`) rejects any `observedRepoRefs`, `commitSha`, or `brownfieldDelta` on an unseeded greenfield revision. For `brownfield-delta`, a real 40-char commit SHA and `observedSnapshotRef` are always required, and `observedRepoRefs` must be non-empty **unless** a partial or access-restricted snapshot yielded zero collected files, in which case `observedRepoRefs` may be empty **iff** `unknownEvidenceFlags` is non-empty AND `status === 'PENDING_DECISIONS'` (routing the unknown-evidence finding to the founder decision queue).
  Resolution Evidence: validateEpicArchitectureFoundation rejects fabricated commitSha/snapshotId/manifestDigest on unseeded greenfield and enforces brownfield observedRepoRefs unless partial snapshot has unknownEvidenceFlags and PENDING_DECISIONS.
  Source: spec-review

- **[AC-61] [RESOLVED in iter 2]** Failed requirement: [DESIGN-61] 3.3 Anti-Speculation & Pragmatic Sizing Guardrails
  Resolution Evidence: Anti-speculation and pragmatic sizing guardrails are implemented in packages/domain/src/epic-compilation/EpicArchitectureFoundationValidator.ts.
  Source: spec-review

- **[AC-62] [RESOLVED in iter 2]** Failed requirement: [DESIGN-62] Deterministic domain validator (`EpicArchitectureFoundationValidator.ts`) enforces:
  Resolution Evidence: EpicArchitectureFoundationValidator.ts implements deterministic validation across all required rules.
  Source: spec-review

- **[AC-63] [RESOLVED in iter 2]** Failed requirement: [DESIGN-63] **No File-Level Implementation Plans or Code**: Rejects fenced code blocks and file-by-file feature implementation plans (matching #140's behavioral spec boundary).
  Resolution Evidence: validateEpicArchitectureFoundation scans text fields and rejects fenced code blocks and file-level implementation plans (CODE_OR_FILE_PLAN_PROHIBITED).
  Source: spec-review

- **[AC-64] [RESOLVED in iter 2]** Failed requirement: [DESIGN-64] **Simple CRUD / Lightweight Discipline**: When effective policy has `profileKind === 'lightweight-layered'` or `domainModelingIntensity` is `'lightweight-invariants'` or `'transaction-script'`, rejects speculative tactical DDD aggregates (`aggregates.length > 0` without explicit exception/rationale) and excessive invented bounded contexts, and requires a non-empty `modelingSizingRationale`.
  Resolution Evidence: validateEpicArchitectureFoundation rejects speculative aggregates (>0) and excessive bounded contexts (>2) on lightweight/CRUD profiles without exception and requires modelingSizingRationale.
  Source: spec-review

- **[AC-65] [RESOLVED in iter 2]** Failed requirement: [DESIGN-65] **No Premature Microservices**: Rejects multi-service/microservice decomposition when effective policy `deploymentTopology` is `'modular-monolith'` or `'single-service'` without an approved exception.
  Resolution Evidence: validateEpicArchitectureFoundation rejects premature microservices when deploymentTopology is modular-monolith or single-service without exception.
  Source: spec-review

- **[AC-66] [RESOLVED in iter 2]** Failed requirement: [DESIGN-66] **Brownfield Preservation**: Rejects `brownfield-delta` revisions that propose replacing observed architecture without an explicit linked policy exception or founder decision.
  Resolution Evidence: validateEpicArchitectureFoundation flags BROWNFIELD_SILENT_REDESIGN when deltaChanges propose replacing existing architecture without decision/exception.
  Source: spec-review

- **[AC-67] [RESOLVED in iter 2]** Failed requirement: [DESIGN-67] **Requirement Traceability**: Every bounded context, invariant, and material ADR must trace to at least one pinned `requirementRevisionId` or `policyRuleKey` from the pinned baseline/policy.
  Resolution Evidence: validateEpicArchitectureFoundation enforces requirementRevisionIds/policyRuleKeys traceability on boundedContexts, invariants, and material ADRs.
  Source: spec-review

- **[AC-68] [RESOLVED in iter 2]** Failed requirement: [DESIGN-68] 3.4 Portable Operator Bootstrap Specification & Non-Vacuous Seed Evidence
  Resolution Evidence: BootstrapSpecification, portable Markdown export, and structured GreenfieldSeedEvidence are implemented across domain and application layers.
  Source: spec-review

- **[AC-69] [RESOLVED in iter 2]** Failed requirement: [DESIGN-69] **`BootstrapSpecification` (greenfield only; `not-applicable` with rationale for brownfield)**:
  Resolution Evidence: BootstrapSpecification is populated for greenfield and marked not-applicable with rationale for brownfield.
  Source: spec-review

- **[AC-70] [RESOLVED in iter 2]** Failed requirement: [DESIGN-70] Recommends **language-appropriate tooling** derived from `effectivePolicy.resolvedStackConstraints.languages` (e.g., TypeScript -> `pnpm` + `dependency-cruiser` + `eslint` + `tsc` + `vitest`; Python -> `uv`/`poetry` + `import-linter` + `ruff` + `mypy` + `pytest`; Go -> `go mod` + `depguard`/`golangci-lint` + `go test`; generic fallback with explicit operator selection if language is unspecified). Never hardcodes a universal framework.
  Resolution Evidence: selectToolingProfile in CompileEpicArchitectureFoundationUseCase selects TypeScript, Python, Go, or generic fallback tooling from effectivePolicy.resolvedStackConstraints.languages.
  Source: spec-review

- **[AC-71] [RESOLVED in iter 2]** Failed requirement: [DESIGN-71] Aligned step-by-step with `docs/onboarding-a-repository.md` (workspace + committed lockfile, base language config, real non-vacuous package/export/test, build/lint/typecheck/test + boundary checker, target `.ai-orchestrator.json` effective commands/tiers, deliberate boundary-violation smoke test fail-then-restore, CI required-check name + branch protection, required SDLC labels, clean working tree, repository registration, exact baseline seed commit).
  Resolution Evidence: buildOperatorChecklist produces 8 ordered steps aligned with docs/onboarding-a-repository.md covering lockfile, language config, real test, boundary checker, .ai-orchestrator.json, deliberate smoke test, CI/branch protection, labels/registration.
  Source: spec-review

- **[AC-72] [RESOLVED in iter 2]** Failed requirement: [DESIGN-72] Every checklist item carries `executionOwner: 'operator-manual-outside-studio'` and `executableInSdlcGraph: false`.
  Resolution Evidence: Every OperatorChecklistItem has executionOwner: 'operator-manual-outside-studio' and executableInSdlcGraph: false.
  Source: spec-review

- **[AC-73] [RESOLVED in iter 2]** Failed requirement: [DESIGN-73] Pure Markdown renderer produces portable planning-only documents matching `docs/architecture-policies.md` layout: `architecture/architecture-policy.md`, `architecture/domain-model.md`, `architecture/ADR-*.md`, and `architecture/bootstrap-checklist.md`, explicitly watermarked `PLANNING-ONLY — NOT EXECUTION-READY` when unseeded.
  Resolution Evidence: EpicArchitectureFoundationMarkdown.ts renders architecture/architecture-policy.md, architecture/domain-model.md, architecture/ADR-*.md, and architecture/bootstrap-checklist.md with PLANNING-ONLY — NOT EXECUTION-READY watermark when unseeded.
  Source: spec-review

- **[AC-74] [RESOLVED in iter 2]** Failed requirement: [DESIGN-74] **Structured `GreenfieldSeedEvidence` (three distinct provenance layers)**:
  Resolution Evidence: GreenfieldSeedEvidence separates observedFacts, gateRunEvidence, and operatorAttestation plus evidenceLimitations.
  Source: spec-review

- **[AC-75] [RESOLVED in iter 2]** Failed requirement: [DESIGN-75] `observedFacts` (`measured / verified` from read-only snapshot): Verified against the pinned `RepositoryContextSnapshot` (repository ID/slug, snapshot ID, 40-char commit SHA, manifest digest, observed config/lockfile/test/boundary files present in snapshot).
  Resolution Evidence: RecordGreenfieldSeedEvidenceUseCase derives observedFacts directly from the live pinned RepositoryContextSnapshot.
  Source: spec-review

- **[AC-76] [RESOLVED in iter 2]** Failed requirement: [DESIGN-76] `gateRunEvidence` (`configured / executed` outcomes): Recorded non-vacuous validation gate outcomes (`build`, `lint`, `typecheck`, `test` with `executedTestCount > 0`, `boundaryCheck`, and `boundaryViolationSmokeTest` showing deliberate violation failed then restored seed passed). Never inferred solely from config file presence.
  Resolution Evidence: validateGreenfieldSeedEvidence enforces passing build/lint/typecheck/test/boundaryCheck gates, executedTestCount > 0, and deliberate boundary-violation smoke test fail-then-restore.
  Source: spec-review

- **[AC-77] [RESOLVED in iter 2]** Failed requirement: [DESIGN-77] `operatorAttestation` (`attested` external setup): Authenticated human operator attestation (`actorType === 'human'`) covering external setup not observable via read-only repo snapshots (CI workflow + required status check name, branch protection, required SDLC labels, clean working tree, SDLC repository registration), plus explicit `evidenceLimitations` statement.
  Resolution Evidence: RecordGreenfieldSeedEvidenceUseCase enforces actorType === 'human' and records CI check, branch protection, SDLC labels, clean working tree, registration, and evidenceLimitations.
  Source: spec-review

- **[AC-78] [RESOLVED in iter 2]** Failed requirement: [DESIGN-78] **Reconciliation, No-Bypass Refresh & History Preservation**:
  Resolution Evidence: No-bypass reconciliation is implemented for greenfield-planning-only targets in RefreshAndResumeEpicCompilationUseCase, though refreshing already-seeded targets has a bug tracked under AC-83.
  Source: spec-review

- **[AC-79] [RESOLVED in iter 2]** Failed requirement: [DESIGN-79] `RefreshAndResumeEpicCompilationUseCase` MUST NEVER synthesize `seedEvidenceRef` from a repository snapshot or `seedVerificationSummary` string alone.
  Resolution Evidence: RefreshAndResumeEpicCompilationUseCase no longer synthesizes seedEvidenceRef from snapshot or seedVerificationSummary alone.
  Source: spec-review

- **[AC-80] [RESOLVED in iter 2]** Failed requirement: [DESIGN-80] When `prevManifest.target.mode === 'greenfield-planning-only'`, `RefreshAndResumeEpicCompilationUseCase` queries persisted `GreenfieldSeedEvidence` for `(candidateId, productId, repo.id)` and validates it against the live `repo.refreshStatus === 'VERIFIED'` and `latestSnapshot` (`id`, `commitSha`, `manifestDigest`).
  Resolution Evidence: When prevManifest.target.mode === 'greenfield-planning-only', RefreshAndResumeEpicCompilationUseCase queries getLatestGreenfieldSeedEvidence and validates against live VERIFIED repo and latestSnapshot.
  Source: spec-review

- **[AC-81] [RESOLVED in iter 2]** Failed requirement: [DESIGN-81] If `transitionGreenfieldToRegistered === true`: requires a matching validated `GreenfieldSeedEvidence` record; if absent or mismatched/stale, throws `InvalidGreenfieldSeedEvidenceError` without transitioning. When valid, transitions `target` to `mode: 'registered-execution'`, `targetStatus: 'pinned-verified'`, `architectureOrigin: 'greenfield-seeded'`, and `verifiedSeedEvidenceRef` bound to the persisted `GreenfieldSeedEvidence`.
  Resolution Evidence: When transitionGreenfieldToRegistered is true, RefreshAndResumeEpicCompilationUseCase throws InvalidGreenfieldSeedEvidenceError if seed evidence is missing/invalid, and otherwise transitions to registered-execution with architectureOrigin: 'greenfield-seeded' and verifiedSeedEvidenceRef.
  Source: spec-review

- **[AC-82] [RESOLVED in iter 2]** Failed requirement: [DESIGN-82] If `transitionGreenfieldToRegistered` is falsy and `repositoryId` is supplied/present: sets `targetStatus: 'seeded-pending-revalidation'` with `seedEvidenceRef` **only if** a matching validated `GreenfieldSeedEvidence` record exists for `latestSnapshot`; otherwise keeps `targetStatus: 'registered-unseeded'` with `seedEvidenceRef: undefined`.
  Resolution Evidence: When transitionGreenfieldToRegistered is falsy, RefreshAndResumeEpicCompilationUseCase sets seeded-pending-revalidation only if matching validated GreenfieldSeedEvidence exists, otherwise keeps registered-unseeded with undefined seedEvidenceRef.
  Source: spec-review

- **[AC-84] [RESOLVED in iter 2]** Failed requirement: [DESIGN-84] All prior planning-only candidate and foundation revisions are preserved immutably.
  Resolution Evidence: Prior candidate and foundation revisions are preserved immutably in append-only tables/files without overwriting history.
  Source: spec-review

- **[AC-85] [RESOLVED in iter 2]** Failed requirement: [DESIGN-85] 3.5 Foundation Work Plan Separation (for #143)
  Resolution Evidence: FoundationWorkPlan is implemented on EpicArchitectureFoundationRevision and validated in EpicArchitectureFoundationValidator.ts.
  Source: spec-review

- **[AC-86] [RESOLVED in iter 2]** Failed requirement: [DESIGN-86] `foundationWorkPlan` inside `EpicArchitectureFoundationRevision` enforces strict separation:
  Resolution Evidence: FoundationWorkPlan strictly separates operatorPreAdmissionGate from executableFoundationStories.
  Source: spec-review

- **[AC-87] [RESOLVED in iter 2]** Failed requirement: [DESIGN-87] `operatorPreAdmissionGate`: References the `bootstrapSpecification` checklist IDs (`executableInSdlcGraph: false`, never a story prerequisite).
  Resolution Evidence: operatorPreAdmissionGate references bootstrapSpecification checklist stepIds with executableInSdlcGraph: false.
  Source: spec-review

- **[AC-88] [RESOLVED in iter 2]** Failed requirement: [DESIGN-88] `executableFoundationStories`: Ordered list of independently verifiable post-seed implementation story inputs (`storyKey`, `title`, `intent`, `boundedContextKey`, `layerScope`, `prerequisites` referencing strictly other `storyKey`s in `executableFoundationStories`, `requiredPolicyRuleKeys`, `requiredInvariantIds`, `acceptanceCriteriaSeeds`, `postSeedOnly: true`).
  Resolution Evidence: executableFoundationStories defines storyKey, title, intent, boundedContextKey, layerScope, prerequisites, requiredPolicyRuleKeys, requiredInvariantIds, acceptanceCriteriaSeeds, postSeedOnly: true.
  Source: spec-review

- **[AC-89] [RESOLVED in iter 2]** Failed requirement: [DESIGN-89] Deterministic DAG validator guarantees: (a) zero operator checklist items or parent tracker IDs appear in `executableFoundationStories` or `prerequisites`; (b) all `prerequisites` resolve within `executableFoundationStories`; (c) the graph is acyclic.
  Resolution Evidence: validateEpicArchitectureFoundation verifies zero operator checklist IDs in executableFoundationStories or prerequisites, all prerequisites exist in executableFoundationStories, and the graph is acyclic via DFS.
  Source: spec-review

- **[AC-90] [RESOLVED in iter 2]** Failed requirement: [DESIGN-90] 3.6 Conflict Routing, Founder Approval, Staleness & Readiness Integration
  Resolution Evidence: Conflict routing, founder approval, staleness evaluation, and readiness integration are implemented across domain and orchestrator use cases.
  Source: spec-review

- **[AC-91] [RESOLVED in iter 2]** Failed requirement: [DESIGN-91] **Conflict & Unknown Routing**: Material conflicts (brownfield observed architecture vs approved policy, material tech choice outside policy, ambiguous bounded context, partial/inaccessible brownfield snapshot) create `CandidateFinding`s and `ClarificationProposal`s in the existing founder decision queue (reusing `CreateArchitecturePolicyDecisionProposalUseCase` / `GenerateClarificationProposalsUseCase` patterns) and set revision status to `PENDING_DECISIONS`, pausing stage 2 in `waiting-for-decision`.
  Resolution Evidence: CompileEpicArchitectureFoundationUseCase creates CandidateFinding and ClarificationProposal on open material conflicts or empty-partial snapshots, sets status PENDING_DECISIONS, and EpicCompilationStagePipeline pauses stage 2 in waiting-for-decision.
  Source: spec-review

- **[AC-92] [RESOLVED in iter 2]** Failed requirement: [DESIGN-92] **Founder Approval**: `ApproveEpicArchitectureFoundationUseCase` requires `actorType === 'human'` and `requirements:reconcile`, non-empty rationale, no open material conflicts/unapproved ADRs/tech choices, and non-stale inputs, recording `approvalRecord` and setting `authorityClassification: 'founder-approved-foundation'`. Approving an unseeded greenfield foundation marks the foundation `APPROVED`, yielding candidate readiness `'planning-only'`—never `'execution-ready'`.
  Resolution Evidence: ApproveEpicArchitectureFoundationUseCase enforces actorType === 'human', requirements:reconcile, non-empty rationale, readiness.isReadyForApproval, records approvalRecord, and leaves unseeded greenfield in planning-only.
  Source: spec-review

- **[AC-93] [RESOLVED in iter 2]** Failed requirement: [DESIGN-93] **Staleness & Selective Invalidation**: `evaluateArchitectureFoundationStaleness` checks live policy revision/digest/exceptions, live baseline/behavioral spec revision, live target repository snapshot/commit, and linked decisions. Material changes mark the foundation `STALE`, mark candidate `approvalStatus: 'stale'` (preserving history), and selectively invalidate `resolve-architecture-and-foundation` and downstream stages (`compile-shared-design-and-artifacts`, `decompose-and-verify-story-set`, `assemble-handoff-candidate`).
  Resolution Evidence: evaluateArchitectureFoundationStaleness checks policy revision/digest/exceptions, baseline, behavioral spec, repository snapshot/commit, seed evidence, and decisions; GetEpicCompilationCandidateUseCase projects STALE foundation and stale candidate approval without overwriting history.
  Source: spec-review

- **[AC-94] [RESOLVED in iter 2]** Failed requirement: [DESIGN-94] **Readiness Blockers (`EpicCompilationReadiness.ts`)**: Add `ARCHITECTURE_FOUNDATION_MISSING`, `ARCHITECTURE_FOUNDATION_NOT_APPROVED`, `ARCHITECTURE_FOUNDATION_STALE`, `ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS`, and `GREENFIELD_SEED_EVIDENCE_UNVERIFIED`. In `evaluateEpicCompilationReadiness`, `planning-only` is returned iff the ONLY blockers are greenfield unseeded/seed-verification blockers (`UNSEEDED_GREENFIELD_TARGET`, `GREENFIELD_SEED_EVIDENCE_UNVERIFIED`); any missing/unapproved/stale/conflicting foundation yields `'blocked'`.
  Resolution Evidence: EpicCompilationReadiness.ts adds all 5 foundation/seed blocker codes and returns planning-only iff the only blockers are UNSEEDED_GREENFIELD_TARGET and/or GREENFIELD_SEED_EVIDENCE_UNVERIFIED.
  Source: spec-review

- **[F-c1010120] [RESOLVED in iter 2]** If finalizeHandoffCandidate omits architectureFoundationState and greenfieldSeedState when calling evaluateEpicCompilationReadiness, the persisted candidate lifecycleStatus (compiled-ready vs compiled-planning-only vs compiled-blocked) and candidateDigest could briefly diverge from live readiness computed by GetEpicCompilationCandidateUseCase (e.g., if a foundation is still READY_FOR_APPROVAL when stage 6 completes).
  Resolution Evidence: In apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts (lines 1180-1215), finalizeHandoffCandidate now computes both architectureFoundationState (via computeArchitectureFoundationReadinessState) and greenfieldSeedState (via computeGreenfieldSeedReadinessState) and passes them into evaluateEpicCompilationReadiness.
  Source: spec-review

```

Deterministic validation evidence:

```
Validation result: passed (fingerprint: db3eb8780994)
```



Complete branch diff against base:

```diff
diff --git a/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts b/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts
index 648d9a8..6a5170e 100644
--- a/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts
+++ b/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts
@@ -19,8 +19,13 @@ import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchit
 import type { IBackgroundJobRepository } from '../ports/persistence/IBackgroundJobRepository.js';
 import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
-import { computeArchitecturePolicyReadinessState } from '../use-cases/epic-compilation/resolveEpicCompilationInputs.js';
+import {
+  computeArchitectureFoundationReadinessState,
+  computeArchitecturePolicyReadinessState,
+  computeGreenfieldSeedReadinessState
+} from '../use-cases/epic-compilation/resolveEpicCompilationInputs.js';
 import type { CompileEpicBehavioralSpecUseCase } from '../use-cases/epic-compilation/CompileEpicBehavioralSpecUseCase.js';
+import type { CompileEpicArchitectureFoundationUseCase } from '../use-cases/epic-compilation/CompileEpicArchitectureFoundationUseCase.js';
 import {
   evaluateBehavioralSpecLiveReports,
   loadBehavioralSpecLiveInputs
@@ -46,6 +51,7 @@ export interface EpicCompilationStagePipelineDeps {
   readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
   readonly jobRepo?: IBackgroundJobRepository;
   readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
   readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
   readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
   readonly getStoriesUseCase: GetStoriesUseCase;
@@ -582,6 +588,114 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       }
     }
 
+    const foundationResultRefs: JobResultReference[] = [];
+    let foundationDigest: string | undefined;
+    let foundationSummary = '';
+
+    if (
+      target.mode === 'registered-execution' &&
+      target.architectureOrigin === 'greenfield-seeded' &&
+      target.verifiedSeedEvidenceRef
+    ) {
+      foundationResultRefs.push({
+        kind: 'greenfield-seed-evidence',
+        id: target.verifiedSeedEvidenceRef.seedEvidenceId,
+        digest: target.verifiedSeedEvidenceRef.seedEvidenceDigest,
+        label: target.repositorySlug
+      });
+    } else if (target.mode === 'greenfield-planning-only' && target.seedEvidenceRef) {
+      foundationResultRefs.push({
+        kind: 'greenfield-seed-evidence',
+        id: target.seedEvidenceRef.seedEvidenceId,
+        digest: target.seedEvidenceRef.seedEvidenceDigest,
+        label: target.prospectiveRepositorySlug
+      });
+    }
+
+    if (this.deps.compileEpicArchitectureFoundationUseCase) {
+      const pipelineActor = createAuthenticatedActor({
+        id: candidate.createdBy,
+        name: 'Epic Compilation Pipeline',
+        actorType: 'system',
+        capabilities: ['product:manage']
+      });
+      const compiledFoundation = await this.deps.compileEpicArchitectureFoundationUseCase.execute({
+        productId: candidate.productId,
+        initiativeId: candidate.initiativeId,
+        candidateId: candidate.id,
+        actor: pipelineActor
+      });
+      foundationDigest = compiledFoundation.foundationRevision.foundationContentDigest;
+      foundationResultRefs.push({
+        kind: 'epic-architecture-foundation',
+        id: compiledFoundation.foundationRevision.id,
+        digest: compiledFoundation.foundationRevision.foundationContentDigest,
+        revision: compiledFoundation.foundationRevision.revisionNumber,
+        label: compiledFoundation.foundationRevision.planningMode
+      });
+      foundationSummary = ` | Foundation rev ${compiledFoundation.foundationRevision.revisionNumber} (${compiledFoundation.foundationRevision.status})`;
+
+      if (compiledFoundation.foundationRevision.status === 'PENDING_DECISIONS') {
+        const now = nowInstant();
+        const waitingReason = `Architecture foundation '${compiledFoundation.foundationRevision.id}' has material policy conflicts or unknown repository evidence requiring founder decision`;
+        const outputDigest = sha256({
+          stageKey: stage.stageKey,
+          stageInputDigest,
+          foundationDigest,
+          waiting: 'waiting-for-decision'
+        });
+
+        await this.deps.epicCompilationRepo.commitStageOutputFenced({
+          stageOutputId: `ecso-${randomUUID()}` as never,
+          candidateId: candidate.id,
+          productId: candidate.productId,
+          initiativeId: candidate.initiativeId,
+          attemptId: context.attemptId,
+          stageKey: stage.stageKey as EpicCompilationStageKey,
+          stageOrder: stage.stageOrder,
+          stageInputDigest,
+          outputDigest,
+          status: 'waiting-for-decision',
+          resultRefs: foundationResultRefs,
+          summary: waitingReason,
+          now
+        });
+
+        const readiness = evaluateEpicCompilationReadiness({
+          inputManifest: candidate.inputManifest,
+          architectureFoundationState: {
+            exists: true,
+            isApproved: false,
+            isStale: compiledFoundation.staleness.isStale,
+            staleReasons: compiledFoundation.staleness.reasons.map((r) => r.message),
+            openConflictsCount:
+              compiledFoundation.foundationRevision.brownfieldDelta?.policyConflicts.filter(
+                (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
+              ).length ?? 0,
+            readinessBlockerMessages: compiledFoundation.readiness.blockers
+          },
+          evaluatedAt: now
+        });
+
+        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
+          candidateId: candidate.id,
+          productId: candidate.productId,
+          attemptId: context.attemptId,
+          lifecycleStatus: 'waiting-for-decision',
+          readiness,
+          now
+        });
+
+        return {
+          kind: 'waiting-for-decision',
+          outputDigest,
+          waitingReason,
+          resultRefs: foundationResultRefs,
+          summary: waitingReason
+        };
+      }
+    }
+
     if (
       target.mode === 'greenfield-planning-only' &&
       candidate.inputManifest.pauseForBootstrapEvidence === true &&
@@ -592,6 +706,7 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       const outputDigest = sha256({
         stageKey: stage.stageKey,
         stageInputDigest,
+        foundationDigest: foundationDigest ?? null,
         waiting: 'waiting-for-bootstrap-evidence'
       });
 
@@ -606,7 +721,7 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
         stageInputDigest,
         outputDigest,
         status: 'waiting-for-bootstrap-evidence',
-        resultRefs: [],
+        resultRefs: foundationResultRefs,
         summary: waitingReason,
         now
       });
@@ -629,7 +744,7 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
         kind: 'waiting-for-bootstrap-evidence',
         outputDigest,
         waitingReason,
-        resultRefs: [],
+        resultRefs: foundationResultRefs,
         summary: waitingReason
       };
     }
@@ -639,20 +754,22 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       stageInputDigest,
       targetMode: target.mode,
       targetStatus: target.targetStatus,
-      architecturePolicyRef: candidate.inputManifest.architecturePolicyRef ?? null
+      architecturePolicyRef: candidate.inputManifest.architecturePolicyRef ?? null,
+      foundationDigest: foundationDigest ?? null
     });
 
     const summary =
-      target.mode === 'greenfield-planning-only'
+      (target.mode === 'greenfield-planning-only'
         ? `Resolved greenfield planning-only foundation for '${target.prospectiveRepositorySlug}' (${target.targetStatus})`
-        : `Resolved registered execution target '${target.repositorySlug}' (${target.targetStatus})`;
+        : `Resolved registered execution target '${target.repositorySlug}' (${target.targetStatus})`) +
+      foundationSummary;
 
     return this.commitCompletedStage({
       candidate,
       stage,
       stageInputDigest,
       outputDigest,
-      resultRefs: [],
+      resultRefs: foundationResultRefs,
       summary,
       context
     });
@@ -1060,6 +1177,25 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
         })
       : undefined;
 
+    const architectureFoundationState =
+      await computeArchitectureFoundationReadinessState({
+        candidate: updatedCandidate,
+        epicCompilationRepo: this.deps.epicCompilationRepo,
+        requirementsRepo: this.deps.requirementsRepo,
+        ...(this.deps.architecturePolicyRepo
+          ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
+          : {}),
+        ...(this.deps.jobRepo ? { jobRepo: this.deps.jobRepo } : {}),
+        now
+      });
+
+    const greenfieldSeedState = await computeGreenfieldSeedReadinessState({
+      candidate: updatedCandidate,
+      target: updatedCandidate.inputManifest.target,
+      ...(liveRepositoryState ? { liveRepositoryState } : {}),
+      epicCompilationRepo: this.deps.epicCompilationRepo
+    });
+
     const readiness = evaluateEpicCompilationReadiness({
       inputManifest: updatedCandidate.inputManifest,
       stages: updatedCandidate.stages,
@@ -1075,6 +1211,8 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
       ...(behavioralSpecState ? { behavioralSpecState } : {}),
       ...(architecturePolicyState ? { architecturePolicyState } : {}),
+      ...(architectureFoundationState ? { architectureFoundationState } : {}),
+      ...(greenfieldSeedState ? { greenfieldSeedState } : {}),
       evaluatedAt: now
     });
 
diff --git a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
index a877e37..034b1f8 100644
--- a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
@@ -3,6 +3,8 @@ import type {
   BackgroundJob,
   BackgroundJobId,
   ConfirmedDesignObservation,
+  EpicArchitectureFoundationRevision,
+  EpicArchitectureFoundationRevisionId,
   EpicBehavioralSpecRevision,
   EpicBehavioralSpecRevisionId,
   EpicCompilationCandidate,
@@ -14,12 +16,14 @@ import type {
   EpicCompilationStageOutputId,
   EpicCompilationStageOutputRecord,
   EpicCompilationStageStatus,
+  GreenfieldSeedEvidence,
   InitiativeId,
   Instant,
   JobAttemptId,
   JobInputManifest,
   JobResultReference,
   ProductId,
+  RegisteredRepositoryId,
   RequirementsBaselineId
 } from '@solutions-studio/domain';
 
@@ -208,4 +212,42 @@ export interface IEpicCompilationRepository {
     candidateId: EpicCompilationCandidateId,
     productId: ProductId
   ): Promise<readonly ConfirmedDesignObservation[]>;
+
+  createArchitectureFoundationRevision(
+    revision: EpicArchitectureFoundationRevision
+  ): Promise<EpicArchitectureFoundationRevision>;
+
+  getLatestArchitectureFoundationRevision(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined>;
+
+  getArchitectureFoundationRevision(
+    revisionId: EpicArchitectureFoundationRevisionId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined>;
+
+  listArchitectureFoundationRevisions(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicArchitectureFoundationRevision[]>;
+
+  approveArchitectureFoundationRevision(input: {
+    readonly revisionId: EpicArchitectureFoundationRevisionId;
+    readonly productId: ProductId;
+    readonly updatedRevision: EpicArchitectureFoundationRevision;
+  }): Promise<EpicArchitectureFoundationRevision>;
+
+  recordGreenfieldSeedEvidence(evidence: GreenfieldSeedEvidence): Promise<GreenfieldSeedEvidence>;
+
+  getLatestGreenfieldSeedEvidence(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly repositoryId?: RegisteredRepositoryId;
+  }): Promise<GreenfieldSeedEvidence | undefined>;
+
+  listGreenfieldSeedEvidence(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly GreenfieldSeedEvidence[]>;
 }
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
index f319d14..73d7fa1 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
@@ -4,14 +4,18 @@ import {
   createProductId,
   EpicCompilationCandidateNotFoundError,
   now as nowInstant,
+  type ArchitectureFoundationReadinessReport,
+  type ArchitectureFoundationStalenessReport,
   type AuthenticatedActor,
   type BackgroundJob,
   type BackgroundJobAttempt,
+  type EpicArchitectureFoundationRevision,
   type EpicBehavioralSpecReadinessReport,
   type EpicBehavioralSpecRevision,
   type EpicBehavioralSpecStalenessReport,
   type EpicCompilationCandidate,
-  type EpicCompilationStageKey
+  type EpicCompilationStageKey,
+  type GreenfieldSeedEvidence
 } from '@solutions-studio/domain';
 import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
 import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
@@ -26,6 +30,10 @@ import {
   evaluateBehavioralSpecLiveReports,
   loadBehavioralSpecLiveInputs
 } from './resolveBehavioralSpecLiveState.js';
+import {
+  evaluateArchitectureFoundationLiveReports,
+  loadArchitectureFoundationLiveInputs
+} from './resolveArchitectureFoundationLiveState.js';
 import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';
 
 export interface EpicCompilationCandidateDetail {
@@ -36,6 +44,10 @@ export interface EpicCompilationCandidateDetail {
   readonly latestBehavioralSpec?: EpicBehavioralSpecRevision;
   readonly behavioralSpecReadiness?: EpicBehavioralSpecReadinessReport;
   readonly behavioralSpecStaleness?: EpicBehavioralSpecStalenessReport;
+  readonly latestArchitectureFoundation?: EpicArchitectureFoundationRevision;
+  readonly architectureFoundationReadiness?: ArchitectureFoundationReadinessReport;
+  readonly architectureFoundationStaleness?: ArchitectureFoundationStalenessReport;
+  readonly latestSeedEvidence?: GreenfieldSeedEvidence;
 }
 
 export class GetEpicCompilationCandidateUseCase {
@@ -116,6 +128,49 @@ export class GetEpicCompilationCandidateUseCase {
       }
     }
 
+    const latestFoundation =
+      await this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
+        candidate.id,
+        productId
+      );
+    let architectureFoundationReadiness: ArchitectureFoundationReadinessReport | undefined;
+    let architectureFoundationStaleness: ArchitectureFoundationStalenessReport | undefined;
+    let displayedLatestFoundation: EpicArchitectureFoundationRevision | undefined =
+      latestFoundation;
+    if (latestFoundation) {
+      const liveFoundationInputs = await loadArchitectureFoundationLiveInputs({
+        candidate,
+        requirementsRepo: this.requirementsRepo,
+        epicCompilationRepo: this.epicCompilationRepo,
+        ...(this.architecturePolicyRepo
+          ? { architecturePolicyRepo: this.architecturePolicyRepo }
+          : {}),
+        jobRepo: this.jobRepo,
+        now: nowInstant()
+      });
+      const fReports = evaluateArchitectureFoundationLiveReports({
+        revision: latestFoundation,
+        live: liveFoundationInputs
+      });
+      architectureFoundationReadiness = fReports.readiness;
+      architectureFoundationStaleness = fReports.staleness;
+      if (fReports.staleness.isStale && latestFoundation.status !== 'SUPERSEDED') {
+        displayedLatestFoundation = Object.freeze({
+          ...latestFoundation,
+          status: 'STALE' as const,
+          staleReasons: fReports.staleness.reasons.map((r) => r.message)
+        });
+      }
+    }
+
+    const latestSeedEvidence = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+      candidateId: candidate.id,
+      productId,
+      ...(candidate.inputManifest.target.repositoryId
+        ? { repositoryId: candidate.inputManifest.target.repositoryId }
+        : {})
+    });
+
     const invalidatedStages = candidate.stages
       .filter((s) => s.status === 'invalidated')
       .map((s) => s.stageKey);
@@ -124,7 +179,8 @@ export class GetEpicCompilationCandidateUseCase {
       (b) =>
         b.code === 'STALE_ARCHITECTURE_POLICY' ||
         b.code === 'INVALID_OR_STALE_POLICY_EXCEPTION' ||
-        b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY'
+        b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY' ||
+        b.code === 'ARCHITECTURE_FOUNDATION_STALE'
     );
     const projectedApprovalStatus =
       candidate.approvalStatus === 'approved' && policyStaleBlockers.length > 0
@@ -147,7 +203,13 @@ export class GetEpicCompilationCandidateUseCase {
       invalidatedStages,
       ...(displayedLatestSpec ? { latestBehavioralSpec: displayedLatestSpec } : {}),
       ...(behavioralSpecReadiness ? { behavioralSpecReadiness } : {}),
-      ...(behavioralSpecStaleness ? { behavioralSpecStaleness } : {})
+      ...(behavioralSpecStaleness ? { behavioralSpecStaleness } : {}),
+      ...(displayedLatestFoundation
+        ? { latestArchitectureFoundation: displayedLatestFoundation }
+        : {}),
+      ...(architectureFoundationReadiness ? { architectureFoundationReadiness } : {}),
+      ...(architectureFoundationStaleness ? { architectureFoundationStaleness } : {}),
+      ...(latestSeedEvidence ? { latestSeedEvidence } : {})
     };
   }
 }
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
index 67993cd..75a9468 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
@@ -4,6 +4,7 @@ import {
   createEpicCompilationInputManifest,
   createEpicCompilationTarget,
   createGreenfieldSeedEvidenceRef,
+  createVerifiedGreenfieldSeedEvidenceRef,
   createInitiativeId,
   createJobInputManifest,
   createProductId,
@@ -13,7 +14,9 @@ import {
   EpicCompilationInvalidStateError,
   evaluateEpicCompilationReadiness,
   InvalidEpicCompilationTargetError,
+  InvalidGreenfieldSeedEvidenceError,
   now as nowInstant,
+  validateGreenfieldSeedEvidence,
   type ArchitecturePolicyRef,
   type AuthenticatedActor,
   type BackgroundJob,
@@ -95,7 +98,58 @@ export class RefreshAndResumeEpicCompilationUseCase {
     const now = nowInstant();
     const prevManifest = candidate.inputManifest;
 
-    // 1. Resolve target (including greenfield -> seeded/registered transition)
+    const buildGreenfieldSeededRegisteredTarget = (params: {
+      readonly repo: NonNullable<
+        Awaited<ReturnType<IRequirementsRepository['getRegisteredRepository']>>
+      >;
+      readonly latestSnapshot: Awaited<
+        ReturnType<IRequirementsRepository['getLatestRepositoryContextSnapshot']>
+      >;
+      readonly latestSeedEvidence: Awaited<
+        ReturnType<IEpicCompilationRepository['getLatestGreenfieldSeedEvidence']>
+      >;
+      readonly seedValidation: { readonly valid: boolean; readonly errors: readonly string[] };
+      readonly errorPrefix: string;
+    }) => {
+      const { repo, latestSnapshot, latestSeedEvidence, seedValidation, errorPrefix } = params;
+      if (
+        !latestSnapshot ||
+        repo.status !== 'ACTIVE' ||
+        repo.refreshStatus !== 'VERIFIED' ||
+        !latestSeedEvidence ||
+        !seedValidation.valid
+      ) {
+        throw new InvalidGreenfieldSeedEvidenceError(
+          `${errorPrefix}: ${seedValidation.errors.join('; ')}`
+        );
+      }
+      return createEpicCompilationTarget({
+        mode: 'registered-execution',
+        targetStatus: 'pinned-verified',
+        architectureOrigin: 'greenfield-seeded',
+        repositoryId: repo.id,
+        repositorySlug: repo.repositorySlug,
+        ...(repo.defaultBranch ? { branch: repo.defaultBranch } : {}),
+        commitSha: latestSnapshot.commitSha,
+        repositorySnapshotId: latestSnapshot.id,
+        repositorySnapshotManifestDigest: latestSnapshot.manifestDigest,
+        verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
+          seedEvidenceId: latestSeedEvidence.id,
+          seedEvidenceDigest: latestSeedEvidence.seedEvidenceDigest,
+          repositoryId: repo.id,
+          repositorySnapshotId: latestSnapshot.id,
+          commitSha: latestSnapshot.commitSha,
+          manifestDigest: latestSnapshot.manifestDigest,
+          attestedBy: latestSeedEvidence.operatorAttestation.attestedBy,
+          attestedAt: latestSeedEvidence.operatorAttestation.attestedAt,
+          verificationSummary:
+            input.seedVerificationSummary ??
+            `Seeded greenfield repository '${repo.repositorySlug}' at commit ${latestSnapshot.commitSha}`
+        })
+      });
+    };
+
+    // 1. Resolve target (including greenfield -> seeded/registered transition and seeded-greenfield refresh)
     let nextTarget = prevManifest.target;
     if (prevManifest.target.mode === 'greenfield-planning-only') {
       if (input.transitionGreenfieldToRegistered || input.repositoryId) {
@@ -115,26 +169,51 @@ export class RefreshAndResumeEpicCompilationUseCase {
           productId,
           repo.id
         );
-        if (input.transitionGreenfieldToRegistered) {
-          nextTarget = await resolveExecutionTarget({
-            requirementsRepo: this.requirementsRepo,
+        const latestSeedEvidence =
+          await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+            candidateId: candidate.id,
             productId,
-            targetMode: 'registered-execution',
             repositoryId: repo.id
           });
-        } else if (latestSnapshot && repo.refreshStatus === 'VERIFIED') {
+
+        const seedValidation =
+          latestSeedEvidence && latestSnapshot && repo.refreshStatus === 'VERIFIED'
+            ? validateGreenfieldSeedEvidence(latestSeedEvidence, {
+                repositoryId: repo.id,
+                repositorySnapshotId: latestSnapshot.id,
+                commitSha: latestSnapshot.commitSha,
+                manifestDigest: latestSnapshot.manifestDigest
+              })
+            : { valid: false, errors: ['Missing verified snapshot or persisted GreenfieldSeedEvidence'] };
+
+        if (input.transitionGreenfieldToRegistered) {
+          nextTarget = buildGreenfieldSeededRegisteredTarget({
+            repo,
+            latestSnapshot,
+            latestSeedEvidence,
+            seedValidation,
+            errorPrefix: `Cannot transition greenfield candidate '${candidateId}' to registered execution`
+          });
+        } else if (
+          latestSnapshot &&
+          repo.refreshStatus === 'VERIFIED' &&
+          latestSeedEvidence &&
+          seedValidation.valid
+        ) {
           nextTarget = createEpicCompilationTarget({
             mode: 'greenfield-planning-only',
             targetStatus: 'seeded-pending-revalidation',
             prospectiveRepositorySlug: prevManifest.target.prospectiveRepositorySlug,
             repositoryId: repo.id,
             seedEvidenceRef: createGreenfieldSeedEvidenceRef({
+              seedEvidenceId: latestSeedEvidence.id,
+              seedEvidenceDigest: latestSeedEvidence.seedEvidenceDigest,
               repositoryId: repo.id,
               repositorySnapshotId: latestSnapshot.id,
               commitSha: latestSnapshot.commitSha,
               manifestDigest: latestSnapshot.manifestDigest,
-              attestedBy: input.actor.id,
-              attestedAt: now,
+              attestedBy: latestSeedEvidence.operatorAttestation.attestedBy,
+              attestedAt: latestSeedEvidence.operatorAttestation.attestedAt,
               verificationSummary:
                 input.seedVerificationSummary ??
                 `Seeded repository '${repo.repositorySlug}' at commit ${latestSnapshot.commitSha}`
@@ -149,6 +228,41 @@ export class RefreshAndResumeEpicCompilationUseCase {
           });
         }
       }
+    } else if (prevManifest.target.architectureOrigin === 'greenfield-seeded') {
+      const repoId = input.repositoryId
+        ? createRegisteredRepositoryId(input.repositoryId)
+        : prevManifest.target.repositoryId;
+      const repo = await this.requirementsRepo.getRegisteredRepository(repoId, productId);
+      if (!repo) {
+        throw new UnknownRepositoryError(repoId);
+      }
+      const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
+        productId,
+        repo.id
+      );
+      const latestSeedEvidence =
+        await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+          candidateId: candidate.id,
+          productId,
+          repositoryId: repo.id
+        });
+      const seedValidation =
+        latestSeedEvidence && latestSnapshot && repo.refreshStatus === 'VERIFIED'
+          ? validateGreenfieldSeedEvidence(latestSeedEvidence, {
+              repositoryId: repo.id,
+              repositorySnapshotId: latestSnapshot.id,
+              commitSha: latestSnapshot.commitSha,
+              manifestDigest: latestSnapshot.manifestDigest
+            })
+          : { valid: false, errors: ['Missing verified snapshot or persisted GreenfieldSeedEvidence'] };
+
+      nextTarget = buildGreenfieldSeededRegisteredTarget({
+        repo,
+        latestSnapshot,
+        latestSeedEvidence,
+        seedValidation,
+        errorPrefix: `Cannot refresh seeded greenfield candidate '${candidateId}'`
+      });
     } else {
       const repoId = input.repositoryId
         ? createRegisteredRepositoryId(input.repositoryId)
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts
index c3eec51..4fc5759 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts
@@ -7,3 +7,9 @@ export * from './CancelAndRetryEpicCompilationUseCase.js';
 export * from './CompileEpicBehavioralSpecUseCase.js';
 export * from './GetEpicBehavioralSpecUseCase.js';
 export * from './ApproveEpicBehavioralSpecUseCase.js';
+export * from './CompileEpicArchitectureFoundationUseCase.js';
+export * from './GetEpicArchitectureFoundationUseCase.js';
+export * from './ExportEpicArchitectureFoundationMarkdownUseCase.js';
+export * from './ApproveEpicArchitectureFoundationUseCase.js';
+export * from './RecordGreenfieldSeedEvidenceUseCase.js';
+export * from './resolveArchitectureFoundationLiveState.js';
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts
index cb0e0b6..281365b 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts
@@ -6,10 +6,12 @@ import {
   createEpicCompilationTarget,
   evaluateArchitecturePolicyStaleness,
   evaluateEpicCompilationReadiness,
+  getTargetArchitectureMode,
   InvalidEpicCompilationTargetError,
   isBlockingCandidateFinding,
   resolveEffectiveArchitecturePolicy,
   resolveRegisteredExecutionTarget,
+  validateGreenfieldSeedEvidence,
   type ArchitecturePolicyRef,
   type ArchitectureTargetMode,
   type EpicCompilationCandidate,
@@ -38,6 +40,10 @@ import {
   evaluateBehavioralSpecLiveReports,
   loadBehavioralSpecLiveInputs
 } from './resolveBehavioralSpecLiveState.js';
+import {
+  evaluateArchitectureFoundationLiveReports,
+  loadArchitectureFoundationLiveInputs
+} from './resolveArchitectureFoundationLiveState.js';
 
 export async function resolveExecutionTarget(input: {
   readonly requirementsRepo: IRequirementsRepository;
@@ -259,8 +265,7 @@ export async function resolveArchitecturePolicyRefForCompilation(input: {
     return input.explicitRef;
   }
 
-  const targetMode: ArchitectureTargetMode =
-    input.target.mode === 'greenfield-planning-only' ? 'greenfield' : 'brownfield';
+  const targetMode: ArchitectureTargetMode = getTargetArchitectureMode(input.target);
   const repositoryId = input.target.repositoryId;
 
   const activePolicy = await input.architecturePolicyRepo.findActivePolicyForProduct(
@@ -351,8 +356,7 @@ export async function computeArchitecturePolicyReadinessState(input: {
   readonly exceptionMessages?: readonly string[];
   readonly inapplicableMessages?: readonly string[];
 }> {
-  const targetMode: ArchitectureTargetMode =
-    input.target.mode === 'greenfield-planning-only' ? 'greenfield' : 'brownfield';
+  const targetMode: ArchitectureTargetMode = getTargetArchitectureMode(input.target);
   const repositoryId = input.target.repositoryId;
 
   const activePolicy = await input.architecturePolicyRepo.findActivePolicyForProduct(
@@ -645,6 +649,26 @@ export async function evaluateLiveCandidateReadiness(input: {
       })
     : undefined;
 
+  const architectureFoundationState = input.epicCompilationRepo
+    ? await computeArchitectureFoundationReadinessState({
+        candidate,
+        epicCompilationRepo: input.epicCompilationRepo,
+        requirementsRepo,
+        ...(input.architecturePolicyRepo
+          ? { architecturePolicyRepo: input.architecturePolicyRepo }
+          : {}),
+        ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
+        now: input.now
+      })
+    : undefined;
+
+  const greenfieldSeedState = await computeGreenfieldSeedReadinessState({
+    candidate,
+    target: manifest.target,
+    ...(liveRepositoryState ? { liveRepositoryState } : {}),
+    ...(input.epicCompilationRepo ? { epicCompilationRepo: input.epicCompilationRepo } : {})
+  });
+
   return evaluateEpicCompilationReadiness({
     inputManifest: manifest,
     stages: candidate.stages,
@@ -655,6 +679,149 @@ export async function evaluateLiveCandidateReadiness(input: {
     ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
     ...(behavioralSpecState ? { behavioralSpecState } : {}),
     ...(architecturePolicyState ? { architecturePolicyState } : {}),
+    ...(architectureFoundationState ? { architectureFoundationState } : {}),
+    ...(greenfieldSeedState ? { greenfieldSeedState } : {}),
     evaluatedAt: input.now
   });
 }
+
+export async function computeArchitectureFoundationReadinessState(input: {
+  readonly candidate: EpicCompilationCandidate;
+  readonly epicCompilationRepo: IEpicCompilationRepository;
+  readonly requirementsRepo: IRequirementsRepository;
+  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
+  readonly jobRepo?: IBackgroundJobRepository;
+  readonly now: Instant;
+}): Promise<
+  | {
+      readonly exists: boolean;
+      readonly isApproved: boolean;
+      readonly isStale: boolean;
+      readonly staleReasons?: readonly string[];
+      readonly openConflictsCount?: number;
+      readonly readinessBlockerMessages?: readonly string[];
+    }
+  | undefined
+> {
+  const latestFoundation =
+    await input.epicCompilationRepo.getLatestArchitectureFoundationRevision(
+      input.candidate.id,
+      input.candidate.productId
+    );
+  if (!latestFoundation) {
+    return undefined;
+  }
+
+  const liveFoundationInputs = await loadArchitectureFoundationLiveInputs({
+    candidate: input.candidate,
+    requirementsRepo: input.requirementsRepo,
+    epicCompilationRepo: input.epicCompilationRepo,
+    ...(input.architecturePolicyRepo
+      ? { architecturePolicyRepo: input.architecturePolicyRepo }
+      : {}),
+    ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
+    now: input.now
+  });
+  const foundationReports = evaluateArchitectureFoundationLiveReports({
+    revision: latestFoundation,
+    live: liveFoundationInputs
+  });
+  const openConflictsCount =
+    (latestFoundation.brownfieldDelta?.policyConflicts.filter(
+      (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
+    ).length ?? 0) +
+    liveFoundationInputs.openBlockingFindings.filter((f) => f.id.startsWith('finding-arch-'))
+      .length;
+
+  return {
+    exists: true,
+    isApproved: latestFoundation.status === 'APPROVED' && !foundationReports.staleness.isStale,
+    isStale: foundationReports.staleness.isStale,
+    staleReasons: foundationReports.staleness.reasons.map((r) => r.message),
+    openConflictsCount,
+    readinessBlockerMessages: foundationReports.readiness.blockers
+  };
+}
+
+export async function computeGreenfieldSeedReadinessState(input: {
+  readonly candidate: EpicCompilationCandidate;
+  readonly target: EpicCompilationTarget;
+  readonly liveRepositoryState?: {
+    readonly exists: boolean;
+    readonly status?: 'ACTIVE' | 'ARCHIVED';
+    readonly refreshStatus?: 'PENDING' | 'VERIFIED' | 'STALE' | 'FAILED';
+    readonly latestSnapshotId?: string;
+    readonly latestCommitSha?: string;
+    readonly lastObservedCommitSha?: string;
+  };
+  readonly epicCompilationRepo?: IEpicCompilationRepository;
+}): Promise<
+  | {
+      readonly required: boolean;
+      readonly isVerified: boolean;
+      readonly reason?: string;
+    }
+  | undefined
+> {
+  if (
+    input.target.mode !== 'registered-execution' ||
+    input.target.architectureOrigin !== 'greenfield-seeded'
+  ) {
+    return undefined;
+  }
+
+  const verifiedRef = input.target.verifiedSeedEvidenceRef;
+  if (!verifiedRef) {
+    return {
+      required: true,
+      isVerified: false,
+      reason: 'Greenfield-seeded target is missing verifiedSeedEvidenceRef'
+    };
+  }
+
+  if (
+    input.liveRepositoryState &&
+    (!input.liveRepositoryState.exists ||
+      input.liveRepositoryState.refreshStatus !== 'VERIFIED' ||
+      input.liveRepositoryState.latestSnapshotId !== verifiedRef.repositorySnapshotId ||
+      input.liveRepositoryState.latestCommitSha !== verifiedRef.commitSha ||
+      (input.liveRepositoryState.lastObservedCommitSha &&
+        input.liveRepositoryState.lastObservedCommitSha !== verifiedRef.commitSha))
+  ) {
+    return {
+      required: true,
+      isVerified: false,
+      reason: `Seeded greenfield repository '${input.target.repositorySlug}' drifted from verified seed commit '${verifiedRef.commitSha}'; record fresh seed evidence and reconcile`
+    };
+  }
+
+  if (!input.epicCompilationRepo) {
+    return undefined;
+  }
+
+  const persistedSeed = await input.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+    candidateId: input.candidate.id,
+    productId: input.candidate.productId,
+    repositoryId: input.target.repositoryId
+  });
+  if (!persistedSeed || persistedSeed.id !== verifiedRef.seedEvidenceId) {
+    return {
+      required: true,
+      isVerified: false,
+      reason: `Persisted GreenfieldSeedEvidence '${verifiedRef.seedEvidenceId}' not found or superseded`
+    };
+  }
+
+  const seedCheck = validateGreenfieldSeedEvidence(persistedSeed, {
+    repositoryId: input.target.repositoryId,
+    repositorySnapshotId:
+      input.liveRepositoryState?.latestSnapshotId ?? verifiedRef.repositorySnapshotId,
+    commitSha: input.liveRepositoryState?.latestCommitSha ?? verifiedRef.commitSha,
+    manifestDigest: verifiedRef.manifestDigest
+  });
+  return {
+    required: true,
+    isVerified: seedCheck.valid,
+    ...(seedCheck.valid ? {} : { reason: seedCheck.errors.join('; ') })
+  };
+}
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index e0ee67e..b9ba340 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -143,11 +143,16 @@ import { PostgresEpicCompilationRepository } from '../infrastructure/persistence
 import { FilesystemEpicCompilationRepository } from '../infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
 import { EpicCompilationStagePipeline } from '../application/jobs/EpicCompilationStagePipeline.js';
 import {
+  ApproveEpicArchitectureFoundationUseCase,
   ApproveEpicBehavioralSpecUseCase,
   CancelEpicCompilationUseCase,
+  CompileEpicArchitectureFoundationUseCase,
   CompileEpicBehavioralSpecUseCase,
+  ExportEpicArchitectureFoundationMarkdownUseCase,
+  GetEpicArchitectureFoundationUseCase,
   GetEpicBehavioralSpecUseCase,
   GetEpicCompilationCandidateUseCase,
+  RecordGreenfieldSeedEvidenceUseCase,
   RefreshAndResumeEpicCompilationUseCase,
   RetryEpicCompilationUseCase,
   StartEpicCompilationUseCase
@@ -461,6 +466,11 @@ export interface ComposedHttpServer {
   readonly compileEpicBehavioralSpecUseCase: CompileEpicBehavioralSpecUseCase;
   readonly getEpicBehavioralSpecUseCase: GetEpicBehavioralSpecUseCase;
   readonly approveEpicBehavioralSpecUseCase: ApproveEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase: CompileEpicArchitectureFoundationUseCase;
+  readonly getEpicArchitectureFoundationUseCase: GetEpicArchitectureFoundationUseCase;
+  readonly exportEpicArchitectureFoundationMarkdownUseCase: ExportEpicArchitectureFoundationMarkdownUseCase;
+  readonly approveEpicArchitectureFoundationUseCase: ApproveEpicArchitectureFoundationUseCase;
+  readonly recordGreenfieldSeedEvidenceUseCase: RecordGreenfieldSeedEvidenceUseCase;
   readonly architecturePolicyRepository: IArchitecturePolicyRepository;
   readonly listArchitecturePolicyProfilesUseCase: ListArchitecturePolicyProfilesUseCase;
   readonly listArchitecturePoliciesUseCase: ListArchitecturePoliciesUseCase;
@@ -1024,12 +1034,43 @@ export function composeOrchestratorHttpServer(
     baselineUseCase,
     authorizer
   );
+  const compileEpicArchitectureFoundationUseCase = new CompileEpicArchitectureFoundationUseCase(
+    repository,
+    epicCompilationRepository,
+    architecturePolicyRepository,
+    authorizer,
+    jobRepository
+  );
+  const getEpicArchitectureFoundationUseCase = new GetEpicArchitectureFoundationUseCase(
+    repository,
+    epicCompilationRepository,
+    authorizer,
+    architecturePolicyRepository,
+    jobRepository
+  );
+  const exportEpicArchitectureFoundationMarkdownUseCase =
+    new ExportEpicArchitectureFoundationMarkdownUseCase(epicCompilationRepository, authorizer);
+  const approveEpicArchitectureFoundationUseCase = new ApproveEpicArchitectureFoundationUseCase(
+    repository,
+    epicCompilationRepository,
+    authorizer,
+    architecturePolicyRepository,
+    jobRepository
+  );
+  const recordGreenfieldSeedEvidenceUseCase = new RecordGreenfieldSeedEvidenceUseCase(
+    repository,
+    epicCompilationRepository,
+    authorizer,
+    architecturePolicyRepository,
+    jobRepository
+  );
   const epicCompilationPipeline = new EpicCompilationStagePipeline({
     epicCompilationRepo: epicCompilationRepository,
     requirementsRepo: repository,
     architecturePolicyRepo: architecturePolicyRepository,
     jobRepo: jobRepository,
     compileEpicBehavioralSpecUseCase,
+    compileEpicArchitectureFoundationUseCase,
     getAuthorityBundleUseCase,
     getEngineeringHandoffBundleUseCase,
     getStoriesUseCase,
@@ -1664,6 +1705,11 @@ export function composeOrchestratorHttpServer(
       compileEpicBehavioralSpecUseCase,
       getEpicBehavioralSpecUseCase,
       approveEpicBehavioralSpecUseCase,
+      compileEpicArchitectureFoundationUseCase,
+      getEpicArchitectureFoundationUseCase,
+      exportEpicArchitectureFoundationMarkdownUseCase,
+      approveEpicArchitectureFoundationUseCase,
+      recordGreenfieldSeedEvidenceUseCase,
       listArchitecturePolicyProfilesUseCase,
       listArchitecturePoliciesUseCase,
       getArchitecturePolicyUseCase,
@@ -1800,6 +1846,11 @@ export function composeOrchestratorHttpServer(
     compileEpicBehavioralSpecUseCase,
     getEpicBehavioralSpecUseCase,
     approveEpicBehavioralSpecUseCase,
+    compileEpicArchitectureFoundationUseCase,
+    getEpicArchitectureFoundationUseCase,
+    exportEpicArchitectureFoundationMarkdownUseCase,
+    approveEpicArchitectureFoundationUseCase,
+    recordGreenfieldSeedEvidenceUseCase,
     architecturePolicyRepository,
     listArchitecturePolicyProfilesUseCase,
     listArchitecturePoliciesUseCase,
diff --git a/apps/orchestrator/src/http/errorMapper.ts b/apps/orchestrator/src/http/errorMapper.ts
index 09e7a0a..c2e084b 100644
--- a/apps/orchestrator/src/http/errorMapper.ts
+++ b/apps/orchestrator/src/http/errorMapper.ts
@@ -73,10 +73,15 @@ import {
   RoadmapEpicNotFoundError,
   RoadmapEpicNotExecutableError,
   ActiveEpicCompilationJobExistsError,
+  EpicArchitectureFoundationApprovalBlockedError,
+  EpicArchitectureFoundationAuthorityViolationError,
+  EpicArchitectureFoundationNotFoundError,
+  EpicArchitectureFoundationValidationError,
   EpicBehavioralSpecApprovalBlockedError,
   EpicBehavioralSpecAuthorityViolationError,
   EpicBehavioralSpecNotFoundError,
   EpicBehavioralSpecValidationError,
+  InvalidGreenfieldSeedEvidenceError,
   EpicCompilationCandidateNotFoundError,
   EpicCompilationInvalidStateError,
   InitiativeSelectionConflictError,
@@ -2230,6 +2235,47 @@ export function mapErrorToResponse(error: unknown): MappedErrorResponse {
       body: { code: 'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION', message: error.message }
     };
   }
+  if (error instanceof EpicArchitectureFoundationNotFoundError) {
+    return {
+      statusCode: 404,
+      body: {
+        code: 'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
+        message: error.message,
+        details: { identifier: error.identifier, productId: error.productId }
+      }
+    };
+  }
+  if (error instanceof EpicArchitectureFoundationValidationError) {
+    return {
+      statusCode: 422,
+      body: { code: 'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR', message: error.message }
+    };
+  }
+  if (error instanceof EpicArchitectureFoundationApprovalBlockedError) {
+    return {
+      statusCode: 409,
+      body: {
+        code: 'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
+        message: error.message,
+        details: {
+          foundationRevisionId: error.foundationRevisionId,
+          reasons: error.reasons
+        }
+      }
+    };
+  }
+  if (error instanceof EpicArchitectureFoundationAuthorityViolationError) {
+    return {
+      statusCode: 403,
+      body: { code: 'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION', message: error.message }
+    };
+  }
+  if (error instanceof InvalidGreenfieldSeedEvidenceError) {
+    return {
+      statusCode: 422,
+      body: { code: 'INVALID_GREENFIELD_SEED_EVIDENCE', message: error.message }
+    };
+  }
   if (error instanceof ArchitecturePolicyNotFoundError) {
     return {
       statusCode: 404,
diff --git a/apps/orchestrator/src/http/routes/epicCompilation.ts b/apps/orchestrator/src/http/routes/epicCompilation.ts
index 3071468..04a1728 100644
--- a/apps/orchestrator/src/http/routes/epicCompilation.ts
+++ b/apps/orchestrator/src/http/routes/epicCompilation.ts
@@ -2,19 +2,27 @@ import type { FastifyInstance, FastifyRequest } from 'fastify';
 import { z } from 'zod';
 import { InvalidScopeError } from '@solutions-studio/domain';
 import {
+  ApproveEpicArchitectureFoundationRequestDtoSchema,
   ApproveEpicBehavioralSpecRequestDtoSchema,
   CancelEpicCompilationRequestDtoSchema,
+  CompileEpicArchitectureFoundationRequestDtoSchema,
   CompileEpicBehavioralSpecRequestDtoSchema,
+  RecordGreenfieldSeedEvidenceRequestDtoSchema,
   RefreshAndResumeEpicCompilationRequestDtoSchema,
   RetryEpicCompilationRequestDtoSchema,
   StartEpicCompilationRequestDtoSchema
 } from '@solutions-studio/contracts';
 import type {
+  ApproveEpicArchitectureFoundationUseCase,
   ApproveEpicBehavioralSpecUseCase,
   CancelEpicCompilationUseCase,
+  CompileEpicArchitectureFoundationUseCase,
   CompileEpicBehavioralSpecUseCase,
+  ExportEpicArchitectureFoundationMarkdownUseCase,
+  GetEpicArchitectureFoundationUseCase,
   GetEpicBehavioralSpecUseCase,
   GetEpicCompilationCandidateUseCase,
+  RecordGreenfieldSeedEvidenceUseCase,
   RefreshAndResumeEpicCompilationUseCase,
   RetryEpicCompilationUseCase,
   StartEpicCompilationUseCase
@@ -29,6 +37,11 @@ export interface EpicCompilationRoutesOptions {
   readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
   readonly getEpicBehavioralSpecUseCase?: GetEpicBehavioralSpecUseCase;
   readonly approveEpicBehavioralSpecUseCase?: ApproveEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
+  readonly getEpicArchitectureFoundationUseCase?: GetEpicArchitectureFoundationUseCase;
+  readonly exportEpicArchitectureFoundationMarkdownUseCase?: ExportEpicArchitectureFoundationMarkdownUseCase;
+  readonly approveEpicArchitectureFoundationUseCase?: ApproveEpicArchitectureFoundationUseCase;
+  readonly recordGreenfieldSeedEvidenceUseCase?: RecordGreenfieldSeedEvidenceUseCase;
 }
 
 const InitiativeParamsSchema = z.object({
@@ -293,4 +306,116 @@ export async function epicCompilationRoutes(
       }
     );
   }
+
+  if (
+    options.compileEpicArchitectureFoundationUseCase &&
+    options.getEpicArchitectureFoundationUseCase &&
+    options.exportEpicArchitectureFoundationMarkdownUseCase &&
+    options.approveEpicArchitectureFoundationUseCase
+  ) {
+    const compileFoundation = options.compileEpicArchitectureFoundationUseCase;
+    const getFoundation = options.getEpicArchitectureFoundationUseCase;
+    const exportFoundation = options.exportEpicArchitectureFoundationMarkdownUseCase;
+    const approveFoundation = options.approveEpicArchitectureFoundationUseCase;
+
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/compile',
+      async (request, reply) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = CompileEpicArchitectureFoundationRequestDtoSchema.parse(request.body ?? {});
+        const result = await compileFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          actor: request.actor!,
+          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {})
+        });
+        return reply.code(result.reusedExisting ? 200 : 201).send(result);
+      }
+    );
+
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        return getFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          actor: request.actor!
+        });
+      }
+    );
+
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/export',
+      async (request) => {
+        const { productId, initiativeId, candidateId, revisionId } =
+          BehavioralSpecRevisionParamsSchema.parse(request.params);
+        assertHeaderProductMatchesPath(request, productId);
+        return exportFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          revisionId,
+          actor: request.actor!
+        });
+      }
+    );
+
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/approve',
+      async (request) => {
+        const { productId, initiativeId, candidateId, revisionId } =
+          BehavioralSpecRevisionParamsSchema.parse(request.params);
+        assertHeaderProductMatchesPath(request, productId);
+        const body = ApproveEpicArchitectureFoundationRequestDtoSchema.parse(request.body ?? {});
+        return approveFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          revisionId,
+          rationale: body.rationale,
+          actor: request.actor!
+        });
+      }
+    );
+  }
+
+  if (options.recordGreenfieldSeedEvidenceUseCase) {
+    const recordSeedEvidence = options.recordGreenfieldSeedEvidenceUseCase;
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/seed-evidence',
+      async (request, reply) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = RecordGreenfieldSeedEvidenceRequestDtoSchema.parse(request.body ?? {});
+        const result = await recordSeedEvidence.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          repositoryId: body.repositoryId,
+          gateRunEvidence: body.gateRunEvidence,
+          ciWorkflowConfigured: body.ciWorkflowConfigured,
+          ciRequiredCheckName: body.ciRequiredCheckName,
+          branchProtectionConfigured: body.branchProtectionConfigured,
+          requiredSdlcLabelsPresent: body.requiredSdlcLabelsPresent,
+          cleanWorkingTreeVerified: body.cleanWorkingTreeVerified,
+          repositoryRegisteredInSdlc: body.repositoryRegisteredInSdlc,
+          ...(body.notes ? { notes: body.notes } : {}),
+          ...(body.evidenceLimitations ? { evidenceLimitations: body.evidenceLimitations } : {}),
+          actor: request.actor!
+        });
+        return reply.code(201).send(result);
+      }
+    );
+  }
 }
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index da10463..c7afc3b 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -74,11 +74,16 @@ import type {
   RevokeArchitecturePolicyExceptionUseCase
 } from '../application/use-cases/architecture-policy/index.js';
 import type {
+  ApproveEpicArchitectureFoundationUseCase,
   ApproveEpicBehavioralSpecUseCase,
   CancelEpicCompilationUseCase,
+  CompileEpicArchitectureFoundationUseCase,
   CompileEpicBehavioralSpecUseCase,
+  ExportEpicArchitectureFoundationMarkdownUseCase,
+  GetEpicArchitectureFoundationUseCase,
   GetEpicBehavioralSpecUseCase,
   GetEpicCompilationCandidateUseCase,
+  RecordGreenfieldSeedEvidenceUseCase,
   RefreshAndResumeEpicCompilationUseCase,
   RetryEpicCompilationUseCase,
   StartEpicCompilationUseCase
@@ -429,6 +434,11 @@ export interface OrchestratorServerDependencies {
   readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
   readonly getEpicBehavioralSpecUseCase?: GetEpicBehavioralSpecUseCase;
   readonly approveEpicBehavioralSpecUseCase?: ApproveEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
+  readonly getEpicArchitectureFoundationUseCase?: GetEpicArchitectureFoundationUseCase;
+  readonly exportEpicArchitectureFoundationMarkdownUseCase?: ExportEpicArchitectureFoundationMarkdownUseCase;
+  readonly approveEpicArchitectureFoundationUseCase?: ApproveEpicArchitectureFoundationUseCase;
+  readonly recordGreenfieldSeedEvidenceUseCase?: RecordGreenfieldSeedEvidenceUseCase;
   readonly listArchitecturePolicyProfilesUseCase?: ListArchitecturePolicyProfilesUseCase;
   readonly listArchitecturePoliciesUseCase?: ListArchitecturePoliciesUseCase;
   readonly getArchitecturePolicyUseCase?: GetArchitecturePolicyUseCase;
@@ -1265,6 +1275,30 @@ export function buildServer(
         : {}),
       ...(deps.approveEpicBehavioralSpecUseCase
         ? { approveEpicBehavioralSpecUseCase: deps.approveEpicBehavioralSpecUseCase }
+        : {}),
+      ...(deps.compileEpicArchitectureFoundationUseCase
+        ? {
+            compileEpicArchitectureFoundationUseCase:
+              deps.compileEpicArchitectureFoundationUseCase
+          }
+        : {}),
+      ...(deps.getEpicArchitectureFoundationUseCase
+        ? { getEpicArchitectureFoundationUseCase: deps.getEpicArchitectureFoundationUseCase }
+        : {}),
+      ...(deps.exportEpicArchitectureFoundationMarkdownUseCase
+        ? {
+            exportEpicArchitectureFoundationMarkdownUseCase:
+              deps.exportEpicArchitectureFoundationMarkdownUseCase
+          }
+        : {}),
+      ...(deps.approveEpicArchitectureFoundationUseCase
+        ? {
+            approveEpicArchitectureFoundationUseCase:
+              deps.approveEpicArchitectureFoundationUseCase
+          }
+        : {}),
+      ...(deps.recordGreenfieldSeedEvidenceUseCase
+        ? { recordGreenfieldSeedEvidenceUseCase: deps.recordGreenfieldSeedEvidenceUseCase }
         : {})
     });
   }
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
index e0a27b2..531424b 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
@@ -94,6 +94,8 @@ export const BACKUP_TABLES = [
   'epic_compilation_stage_outputs',
   'epic_behavioral_spec_revisions',
   'epic_candidate_confirmed_observations',
+  'epic_architecture_foundation_revisions',
+  'epic_greenfield_seed_evidence',
   'product_architecture_policies',
   'architecture_policy_revisions',
   'architecture_policy_exceptions',
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index d955da3..e4c4f94 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -159,6 +159,8 @@ export class RestoreService {
         DELETE FROM architecture_policy_exceptions;
         DELETE FROM architecture_policy_revisions;
         DELETE FROM product_architecture_policies;
+        DELETE FROM epic_greenfield_seed_evidence;
+        DELETE FROM epic_architecture_foundation_revisions;
         DELETE FROM backlog_export_history;
         DELETE FROM backlog_export_mappings;
         DELETE FROM epic_candidate_confirmed_observations;
@@ -2471,6 +2473,76 @@ export class RestoreService {
         );
       }
 
+      // 47. epic_architecture_foundation_revisions (sort by revision_number ASC so supersedes_revision_id FK is satisfied)
+      const foundationRevisions = [
+        ...(await loadRows('epic_architecture_foundation_revisions'))
+      ].sort((a, b) => Number(a.revision_number) - Number(b.revision_number));
+      for (const row of foundationRevisions) {
+        await tx.query(
+          `INSERT INTO epic_architecture_foundation_revisions (
+             id, foundation_id, product_id, initiative_id, candidate_id, revision_number,
+             supersedes_revision_id, status, authority_classification, planning_mode,
+             modeling_profile, foundation_input_digest, domain_model_digest,
+             adr_bundle_digest, bootstrap_spec_digest, foundation_content_digest,
+             created_by, created_at, payload_json
+           ) VALUES (
+             $1, $2, $3, $4, $5, $6,
+             $7, $8, $9, $10,
+             $11, $12, $13,
+             $14, $15, $16,
+             $17, $18, $19::jsonb
+           );`,
+          [
+            row.id,
+            row.foundation_id,
+            row.product_id,
+            row.initiative_id,
+            row.candidate_id,
+            row.revision_number,
+            row.supersedes_revision_id ?? null,
+            row.status,
+            row.authority_classification,
+            row.planning_mode,
+            row.modeling_profile,
+            row.foundation_input_digest,
+            row.domain_model_digest,
+            row.adr_bundle_digest,
+            row.bootstrap_spec_digest,
+            row.foundation_content_digest,
+            row.created_by,
+            row.created_at,
+            jsonCol(row.payload_json)
+          ]
+        );
+      }
+
+      // 48. epic_greenfield_seed_evidence
+      for (const row of await loadRows('epic_greenfield_seed_evidence')) {
+        await tx.query(
+          `INSERT INTO epic_greenfield_seed_evidence (
+             id, product_id, initiative_id, candidate_id,
+             repository_id, repository_snapshot_id, commit_sha,
+             seed_evidence_digest, recorded_at, payload_json
+           ) VALUES (
+             $1, $2, $3, $4,
+             $5, $6, $7,
+             $8, $9, $10::jsonb
+           );`,
+          [
+            row.id,
+            row.product_id,
+            row.initiative_id,
+            row.candidate_id,
+            row.repository_id,
+            row.repository_snapshot_id,
+            row.commit_sha,
+            row.seed_evidence_digest,
+            row.recorded_at,
+            jsonCol(row.payload_json)
+          ]
+        );
+      }
+
       // 47. product_architecture_policies
       for (const row of await loadRows('product_architecture_policies')) {
         await tx.query(
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
index 0e073e8..f474b61 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
@@ -7,6 +7,8 @@ import {
   computeCandidateDigest,
   createEpicCompilationInputManifest,
   createEpicCompilationStageOutputId,
+  EpicArchitectureFoundationApprovalBlockedError,
+  EpicArchitectureFoundationNotFoundError,
   EpicBehavioralSpecApprovalBlockedError,
   EpicBehavioralSpecNotFoundError,
   EpicCompilationCandidateNotFoundError,
@@ -15,6 +17,8 @@ import {
   StaleJobAttemptError,
   type BackgroundJobId,
   type ConfirmedDesignObservation,
+  type EpicArchitectureFoundationRevision,
+  type EpicArchitectureFoundationRevisionId,
   type EpicBehavioralSpecRevision,
   type EpicBehavioralSpecRevisionId,
   type EpicCompilationCandidate,
@@ -23,10 +27,12 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type GreenfieldSeedEvidence,
   type InitiativeId,
   type Instant,
   type JobAttemptId,
   type ProductId,
+  type RegisteredRepositoryId,
   type RequirementsBaselineId
 } from '@solutions-studio/domain';
 import {
@@ -72,6 +78,8 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
   private readonly candidatesDir: string;
   private readonly outputsDir: string;
   private readonly behavioralSpecsDir: string;
+  private readonly architectureFoundationsDir: string;
+  private readonly seedEvidenceDir: string;
   private mutex: Promise<void> = Promise.resolve();
 
   constructor(
@@ -81,6 +89,38 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
     this.candidatesDir = path.join(baseDir, 'epic-compilation', 'candidates');
     this.outputsDir = path.join(baseDir, 'epic-compilation', 'stage-outputs');
     this.behavioralSpecsDir = path.join(baseDir, 'epic-compilation', 'behavioral-specs');
+    this.architectureFoundationsDir = path.join(
+      baseDir,
+      'epic-compilation',
+      'architecture-foundations'
+    );
+    this.seedEvidenceDir = path.join(baseDir, 'epic-compilation', 'seed-evidence');
+  }
+
+  private architectureFoundationFilePath(candidateId: string): string {
+    return path.join(this.architectureFoundationsDir, `${encodeURIComponent(candidateId)}.json`);
+  }
+
+  private seedEvidenceFilePath(candidateId: string): string {
+    return path.join(this.seedEvidenceDir, `${encodeURIComponent(candidateId)}.json`);
+  }
+
+  private async readAllArchitectureFoundations(): Promise<EpicArchitectureFoundationRevision[]> {
+    try {
+      const entries = await fs.readdir(this.architectureFoundationsDir);
+      const out: EpicArchitectureFoundationRevision[] = [];
+      for (const entry of entries) {
+        if (!entry.endsWith('.json')) continue;
+        const list = await readJson<EpicArchitectureFoundationRevision[]>(
+          path.join(this.architectureFoundationsDir, entry)
+        );
+        if (list) out.push(...list);
+      }
+      return out;
+    } catch (err) {
+      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
+      throw err;
+    }
   }
 
   private behavioralSpecFilePath(candidateId: string): string {
@@ -672,4 +712,122 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
       .filter((entry) => entry.productId === productId)
       .map((entry) => entry.observation);
   }
+
+  async createArchitectureFoundationRevision(
+    revision: EpicArchitectureFoundationRevision
+  ): Promise<EpicArchitectureFoundationRevision> {
+    return this.withMutex(async () => {
+      const filePath = this.architectureFoundationFilePath(revision.candidateId);
+      const existing = (await readJson<EpicArchitectureFoundationRevision[]>(filePath)) ?? [];
+      const updated = existing.map((item) => {
+        if (
+          revision.supersedesRevisionId &&
+          item.id === revision.supersedesRevisionId &&
+          item.productId === revision.productId
+        ) {
+          return Object.freeze({
+            ...item,
+            status: 'SUPERSEDED' as const,
+            authorityClassification: 'superseded-foundation' as const,
+            supersededByRevisionId: revision.id
+          });
+        }
+        return item;
+      });
+      updated.push(revision);
+      await writeJsonAtomic(filePath, updated);
+      return revision;
+    });
+  }
+
+  async getLatestArchitectureFoundationRevision(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const items = await this.listArchitectureFoundationRevisions(candidateId, productId);
+    return items[0];
+  }
+
+  async getArchitectureFoundationRevision(
+    revisionId: EpicArchitectureFoundationRevisionId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const all = await this.readAllArchitectureFoundations();
+    return all.find((item) => item.id === revisionId && item.productId === productId);
+  }
+
+  async listArchitectureFoundationRevisions(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicArchitectureFoundationRevision[]> {
+    const existing =
+      (await readJson<EpicArchitectureFoundationRevision[]>(
+        this.architectureFoundationFilePath(candidateId)
+      )) ?? [];
+    return existing
+      .filter((item) => item.productId === productId && item.candidateId === candidateId)
+      .sort((a, b) => b.revisionNumber - a.revisionNumber);
+  }
+
+  async approveArchitectureFoundationRevision(input: {
+    readonly revisionId: EpicArchitectureFoundationRevisionId;
+    readonly productId: ProductId;
+    readonly updatedRevision: EpicArchitectureFoundationRevision;
+  }): Promise<EpicArchitectureFoundationRevision> {
+    return this.withMutex(async () => {
+      const filePath = this.architectureFoundationFilePath(input.updatedRevision.candidateId);
+      const existing = (await readJson<EpicArchitectureFoundationRevision[]>(filePath)) ?? [];
+      const idx = existing.findIndex(
+        (item) => item.id === input.revisionId && item.productId === input.productId
+      );
+      if (idx === -1) {
+        throw new EpicArchitectureFoundationNotFoundError(input.revisionId, input.productId);
+      }
+      const current = existing[idx];
+      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
+        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
+          `Foundation revision in status '${current.status}' cannot be approved`
+        ]);
+      }
+      const next = [...existing];
+      next[idx] = input.updatedRevision;
+      await writeJsonAtomic(filePath, next);
+      return input.updatedRevision;
+    });
+  }
+
+  async recordGreenfieldSeedEvidence(
+    evidence: GreenfieldSeedEvidence
+  ): Promise<GreenfieldSeedEvidence> {
+    return this.withMutex(async () => {
+      const filePath = this.seedEvidenceFilePath(evidence.candidateId);
+      const existing = (await readJson<GreenfieldSeedEvidence[]>(filePath)) ?? [];
+      existing.push(evidence);
+      await writeJsonAtomic(filePath, existing);
+      return evidence;
+    });
+  }
+
+  async getLatestGreenfieldSeedEvidence(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly repositoryId?: RegisteredRepositoryId;
+  }): Promise<GreenfieldSeedEvidence | undefined> {
+    const items = await this.listGreenfieldSeedEvidence(input.candidateId, input.productId);
+    if (input.repositoryId) {
+      return items.find((e) => e.observedFacts.repositoryId === input.repositoryId);
+    }
+    return items[0];
+  }
+
+  async listGreenfieldSeedEvidence(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly GreenfieldSeedEvidence[]> {
+    const existing =
+      (await readJson<GreenfieldSeedEvidence[]>(this.seedEvidenceFilePath(candidateId))) ?? [];
+    return existing
+      .filter((item) => item.productId === productId && item.candidateId === candidateId)
+      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
index 7a46acf..24204a1 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
@@ -5,6 +5,8 @@ import {
   computeCandidateDigest,
   createEpicCompilationInputManifest,
   createEpicCompilationStageOutputId,
+  EpicArchitectureFoundationApprovalBlockedError,
+  EpicArchitectureFoundationNotFoundError,
   EpicBehavioralSpecApprovalBlockedError,
   EpicBehavioralSpecNotFoundError,
   EpicCompilationCandidateNotFoundError,
@@ -17,6 +19,8 @@ import {
   type BackgroundJob,
   type BackgroundJobId,
   type ConfirmedDesignObservation,
+  type EpicArchitectureFoundationRevision,
+  type EpicArchitectureFoundationRevisionId,
   type EpicBehavioralSpecRevision,
   type EpicBehavioralSpecRevisionId,
   type EpicCompilationCandidate,
@@ -25,11 +29,13 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type GreenfieldSeedEvidence,
   type InitiativeId,
   type Instant,
   type JobAttemptId,
   type JobResultReference,
   type ProductId,
+  type RegisteredRepositoryId,
   type RequirementsBaselineId
 } from '@solutions-studio/domain';
 import {
@@ -1025,4 +1031,228 @@ export class PostgresEpicCompilationRepository implements IEpicCompilationReposi
     );
     return res.rows.map((r) => parsePayload<ConfirmedDesignObservation>(r.payload_json));
   }
+
+  async createArchitectureFoundationRevision(
+    revision: EpicArchitectureFoundationRevision
+  ): Promise<EpicArchitectureFoundationRevision> {
+    return this.db.transaction(async (client) => {
+      if (revision.supersedesRevisionId) {
+        const prevRes = await client.query<PayloadRow>(
+          `SELECT payload_json FROM epic_architecture_foundation_revisions
+           WHERE id = $1 AND product_id = $2
+           FOR UPDATE`,
+          [revision.supersedesRevisionId, revision.productId]
+        );
+        if (prevRes.rows.length > 0) {
+          const prev = parsePayload<EpicArchitectureFoundationRevision>(prevRes.rows[0].payload_json);
+          const superseded: EpicArchitectureFoundationRevision = Object.freeze({
+            ...prev,
+            status: 'SUPERSEDED',
+            authorityClassification: 'superseded-foundation',
+            supersededByRevisionId: revision.id
+          });
+          await client.query(
+            `UPDATE epic_architecture_foundation_revisions
+             SET status = $1,
+                 authority_classification = $2,
+                 payload_json = $3::jsonb
+             WHERE id = $4 AND product_id = $5`,
+            [
+              superseded.status,
+              superseded.authorityClassification,
+              JSON.stringify(superseded),
+              superseded.id,
+              superseded.productId
+            ]
+          );
+        }
+      }
+
+      await client.query(
+        `INSERT INTO epic_architecture_foundation_revisions (
+           id, foundation_id, product_id, initiative_id, candidate_id, revision_number,
+           supersedes_revision_id, status, authority_classification, planning_mode,
+           modeling_profile, foundation_input_digest, domain_model_digest,
+           adr_bundle_digest, bootstrap_spec_digest, foundation_content_digest,
+           created_by, created_at, payload_json
+         ) VALUES (
+           $1, $2, $3, $4, $5, $6,
+           $7, $8, $9, $10,
+           $11, $12, $13,
+           $14, $15, $16,
+           $17, $18, $19::jsonb
+         )`,
+        [
+          revision.id,
+          revision.foundationId,
+          revision.productId,
+          revision.initiativeId,
+          revision.candidateId,
+          revision.revisionNumber,
+          revision.supersedesRevisionId ?? null,
+          revision.status,
+          revision.authorityClassification,
+          revision.planningMode,
+          revision.modelingProfile,
+          revision.foundationInputDigest,
+          revision.domainModelDigest,
+          revision.adrBundleDigest,
+          revision.bootstrapSpecDigest,
+          revision.foundationContentDigest,
+          revision.createdBy,
+          revision.createdAt,
+          JSON.stringify(revision)
+        ]
+      );
+      return revision;
+    });
+  }
+
+  async getLatestArchitectureFoundationRevision(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_architecture_foundation_revisions
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY revision_number DESC
+       LIMIT 1`,
+      [candidateId, productId]
+    );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
+  }
+
+  async getArchitectureFoundationRevision(
+    revisionId: EpicArchitectureFoundationRevisionId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_architecture_foundation_revisions
+       WHERE id = $1 AND product_id = $2`,
+      [revisionId, productId]
+    );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
+  }
+
+  async listArchitectureFoundationRevisions(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicArchitectureFoundationRevision[]> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_architecture_foundation_revisions
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY revision_number DESC`,
+      [candidateId, productId]
+    );
+    return res.rows.map((r) => parsePayload<EpicArchitectureFoundationRevision>(r.payload_json));
+  }
+
+  async approveArchitectureFoundationRevision(input: {
+    readonly revisionId: EpicArchitectureFoundationRevisionId;
+    readonly productId: ProductId;
+    readonly updatedRevision: EpicArchitectureFoundationRevision;
+  }): Promise<EpicArchitectureFoundationRevision> {
+    return this.db.transaction(async (client) => {
+      const res = await client.query<PayloadRow>(
+        `SELECT payload_json FROM epic_architecture_foundation_revisions
+         WHERE id = $1 AND product_id = $2
+         FOR UPDATE`,
+        [input.revisionId, input.productId]
+      );
+      if (res.rows.length === 0) {
+        throw new EpicArchitectureFoundationNotFoundError(input.revisionId, input.productId);
+      }
+      const current = parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
+      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
+        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
+          `Foundation revision in status '${current.status}' cannot be approved`
+        ]);
+      }
+      await client.query(
+        `UPDATE epic_architecture_foundation_revisions
+         SET status = $1,
+             authority_classification = $2,
+             foundation_content_digest = $3,
+             payload_json = $4::jsonb
+         WHERE id = $5 AND product_id = $6`,
+        [
+          input.updatedRevision.status,
+          input.updatedRevision.authorityClassification,
+          input.updatedRevision.foundationContentDigest,
+          JSON.stringify(input.updatedRevision),
+          input.revisionId,
+          input.productId
+        ]
+      );
+      return input.updatedRevision;
+    });
+  }
+
+  async recordGreenfieldSeedEvidence(
+    evidence: GreenfieldSeedEvidence
+  ): Promise<GreenfieldSeedEvidence> {
+    await this.db.query(
+      `INSERT INTO epic_greenfield_seed_evidence (
+         id, product_id, initiative_id, candidate_id,
+         repository_id, repository_snapshot_id, commit_sha,
+         seed_evidence_digest, recorded_at, payload_json
+       ) VALUES (
+         $1, $2, $3, $4,
+         $5, $6, $7,
+         $8, $9, $10::jsonb
+       )`,
+      [
+        evidence.id,
+        evidence.productId,
+        evidence.initiativeId,
+        evidence.candidateId,
+        evidence.observedFacts.repositoryId,
+        evidence.observedFacts.repositorySnapshotId,
+        evidence.observedFacts.commitSha,
+        evidence.seedEvidenceDigest,
+        evidence.recordedAt,
+        JSON.stringify(evidence)
+      ]
+    );
+    return evidence;
+  }
+
+  async getLatestGreenfieldSeedEvidence(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly repositoryId?: RegisteredRepositoryId;
+  }): Promise<GreenfieldSeedEvidence | undefined> {
+    const res = input.repositoryId
+      ? await this.db.query<PayloadRow>(
+          `SELECT payload_json FROM epic_greenfield_seed_evidence
+           WHERE candidate_id = $1 AND product_id = $2 AND repository_id = $3
+           ORDER BY recorded_at DESC
+           LIMIT 1`,
+          [input.candidateId, input.productId, input.repositoryId]
+        )
+      : await this.db.query<PayloadRow>(
+          `SELECT payload_json FROM epic_greenfield_seed_evidence
+           WHERE candidate_id = $1 AND product_id = $2
+           ORDER BY recorded_at DESC
+           LIMIT 1`,
+          [input.candidateId, input.productId]
+        );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<GreenfieldSeedEvidence>(res.rows[0].payload_json);
+  }
+
+  async listGreenfieldSeedEvidence(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly GreenfieldSeedEvidence[]> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_greenfield_seed_evidence
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY recorded_at DESC`,
+      [candidateId, productId]
+    );
+    return res.rows.map((r) => parsePayload<GreenfieldSeedEvidence>(r.payload_json));
+  }
 }
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index f5e5df4..b899438 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(26);
+        expect(status.currentVersion).toBe(27);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(26);
+        expect(readyBody.database?.details?.currentMigration).toBe(27);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts b/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts
index a15e48b..6725161 100644
--- a/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts
+++ b/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts
@@ -5,24 +5,34 @@ import { afterEach, describe, expect, it } from 'vitest';
 import {
   BEHAVIORAL_SPEC_SECTION_KEYS,
   BEHAVIORAL_SPEC_SECTION_TITLES,
+  computeSelectiveStageInvalidation,
   createBackgroundJob,
+  createEpicArchitectureFoundationId,
+  createEpicArchitectureFoundationRevision,
+  createEpicArchitectureFoundationRevisionId,
   createEpicBehavioralSpecRevision,
   createEpicCompilationCandidate,
   createEpicCompilationInputManifest,
   createEpicCompilationTarget,
+  createGreenfieldSeedEvidence,
+  createGreenfieldSeedEvidenceId,
   createInitiative,
   createInitiativeId,
   createInstant,
   createJobInputManifest,
   createProduct,
   createProductId,
+  createVerifiedGreenfieldSeedEvidenceRef,
   evaluateEpicCompilationReadiness,
   type BehavioralSpecSection,
+  type EpicArchitectureFoundationRevision,
   type EpicBehavioralSpecRevision,
   type ProductId
 } from '@solutions-studio/domain';
 import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
 import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
+import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
+import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
 import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
 import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
 import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
@@ -326,4 +336,525 @@ describe('EpicCompilationRepository behavioral spec persistence contract', () =>
     const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
     await runContractTests(repo);
   });
+
+  function makeFoundationRevision(
+    id: string,
+    revisionNumber: number,
+    supersedesRevisionId?: string
+  ): EpicArchitectureFoundationRevision {
+    return createEpicArchitectureFoundationRevision({
+      id: createEpicArchitectureFoundationRevisionId(id),
+      foundationId: createEpicArchitectureFoundationId('eaf-1'),
+      productId: 'prod-1',
+      initiativeId: 'init-1',
+      candidateId: 'cand-1',
+      revisionNumber,
+      ...(supersedesRevisionId
+        ? { supersedesRevisionId: createEpicArchitectureFoundationRevisionId(supersedesRevisionId) }
+        : {}),
+      status: 'READY_FOR_APPROVAL',
+      authorityClassification: 'proposed-foundation',
+      planningMode: 'greenfield-foundation',
+      modelingProfile: 'pragmatic-ddd-clean-architecture',
+      pinnedInputs: {
+        policyId: 'pol-1',
+        policyRevisionId: 'polrev-1',
+        policyRevisionNumber: 1,
+        policyDigest: SHA256_A,
+        effectivePolicyDigest: SHA256_B,
+        policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
+        appliedExceptionRefs: [],
+        approvedBaselineId: 'base-1' as never,
+        approvedBaselineDigest: SHA256_A,
+        pinnedSourceRevisions: [],
+        pinnedDecisionRevisions: [],
+        targetContext: {
+          targetMode: 'greenfield-planning-only',
+          targetStatus: 'prospective-unseeded',
+          architectureOrigin: 'greenfield',
+          prospectiveRepositorySlug: 'repo-green',
+          repoEvidenceState: 'declared-unseeded-empty'
+        }
+      },
+      rationaleSummary: 'Modular monolith for core billing.',
+      modelingSizingRationale: 'Pragmatic DDD fits multi-invariant billing.',
+      technologyChoices: [
+        {
+          choiceKey: 'lang-ts',
+          category: 'language',
+          selection: 'TypeScript',
+          rationale: 'Policy default',
+          materiality: 'advisory',
+          alignedWithPolicy: true,
+          requiresFounderApproval: false,
+          policyRuleKeys: ['dependency-direction']
+        }
+      ],
+      ubiquitousLanguage: [
+        {
+          term: 'Invoice',
+          definition: 'Billing document.',
+          contextKey: 'billing',
+          requirementRevisionIds: ['reqrev-1' as never]
+        }
+      ],
+      boundedContexts: [
+        {
+          contextKey: 'billing',
+          name: 'Billing',
+          responsibility: 'Manages invoices.',
+          ownership: 'Core',
+          requirementRevisionIds: ['reqrev-1' as never]
+        }
+      ],
+      interactionContracts: [],
+      domainModel: {
+        modelingStyle: 'pragmatic-ddd',
+        entities: [
+          {
+            name: 'Invoice',
+            contextKey: 'billing',
+            responsibility: 'Tracks invoice state.',
+            keyAttributes: ['id', 'status'],
+            requirementRevisionIds: ['reqrev-1' as never]
+          }
+        ],
+        valueObjects: [],
+        aggregates: [],
+        invariants: [
+          {
+            invariantId: 'inv-1',
+            contextKey: 'billing',
+            statement: 'Paid invoice cannot revert to draft.',
+            enforcementPoint: 'Invoice',
+            testableCondition: 'Throws DomainError.',
+            requirementRevisionIds: ['reqrev-1' as never]
+          }
+        ],
+        ownershipAndTransactionBoundaries: []
+      },
+      layerArchitecture: {
+        layers: [
+          {
+            layer: 'domain',
+            responsibilities: ['Pure domain logic'],
+            allowedDependencies: [],
+            forbiddenDependencies: ['infrastructure', 'presentation']
+          }
+        ],
+        applicationPorts: [],
+        compositionRoots: [],
+        packageModuleDirection: {
+          allowedDirections: ['presentation -> application -> domain'],
+          forbiddenDirections: ['domain -> infrastructure']
+        },
+        dependencyRestrictions: [
+          {
+            restrictionKey: 'domain-purity',
+            rule: 'Domain has no infrastructure imports.',
+            policyRuleKeys: ['dependency-direction'],
+            deterministicCheckable: true
+          }
+        ]
+      },
+      testStrategy: {
+        unit: ['Domain invariant tests'],
+        contract: ['Repository contract tests'],
+        integration: ['API tests'],
+        boundaryCheck: ['dependency-cruiser'],
+        adversarialAndRegression: ['Invalid state tests']
+      },
+      adrDrafts: [
+        {
+          adrKey: 'ADR-001',
+          title: 'Adopt modular monolith',
+          status: 'proposed',
+          context: 'Single deployable.',
+          decision: 'Modular monolith.',
+          consequences: ['Simple ops'],
+          materiality: 'material',
+          policyRuleKeys: ['dependency-direction'],
+          requirementRevisionIds: ['reqrev-1' as never],
+          requiresFounderApproval: true
+        }
+      ],
+      bootstrapSpecification: {
+        applicable: true,
+        onboardingGuideReference: 'docs/onboarding-a-repository.md',
+        planningOnlyDisclaimer: 'PLANNING-ONLY — NOT EXECUTION-READY',
+        checklistItems: [
+          {
+            stepId: 'op-step-1-workspace-lockfile',
+            order: 1,
+            title: 'Initialize workspace',
+            instructions: 'Run pnpm init and commit pnpm-lock.yaml.',
+            onboardingGuideSection: 'docs/onboarding-a-repository.md#workspace',
+            verificationExpectation: 'Lockfile committed.',
+            executionOwner: 'operator-manual-outside-studio',
+            executableInSdlcGraph: false
+          }
+        ],
+        evidenceLimitations: 'Snapshots observe committed files only.'
+      },
+      foundationWorkPlan: {
+        operatorPreAdmissionGate: {
+          checklistStepIds: ['op-step-1-workspace-lockfile'],
+          executableInSdlcGraph: false,
+          note: 'Manual operator steps only.'
+        },
+        executableFoundationStories: [
+          {
+            storyKey: 'story-1',
+            title: 'Implement billing domain',
+            intent: 'Build Invoice entity and invariants.',
+            boundedContextKey: 'billing',
+            layerScope: ['domain'],
+            prerequisites: [],
+            requiredPolicyRuleKeys: ['dependency-direction'],
+            requiredInvariantIds: ['inv-1'],
+            acceptanceCriteriaSeeds: ['Unit tests pass.'],
+            postSeedOnly: true
+          }
+        ]
+      },
+      createdBy: 'actor-1',
+      createdAt: NOW
+    });
+  }
+
+  function makeSeedEvidence(
+    id: string,
+    commitSha: string,
+    snapshotId: string,
+    recordedAt = NOW
+  ) {
+    return createGreenfieldSeedEvidence({
+      id: createGreenfieldSeedEvidenceId(id),
+      productId: 'prod-1',
+      initiativeId: 'init-1',
+      candidateId: 'cand-1',
+      observedFacts: {
+        repositoryId: 'repo-1',
+        repositorySlug: 'repo-green',
+        repositorySnapshotId: snapshotId,
+        commitSha,
+        manifestDigest: SHA256_A,
+        observedFiles: ['package.json', 'pnpm-lock.yaml', '.dependency-cruiser.cjs', '.ai-orchestrator.json'],
+        observedLockfilePresent: true,
+        observedTestFilePresent: true,
+        observedBoundaryConfigPresent: true
+      },
+      gateRunEvidence: {
+        build: { command: 'pnpm build', passed: true, executedAt: NOW, summary: 'Build passed' },
+        lint: { command: 'pnpm lint', passed: true, executedAt: NOW, summary: 'Lint passed' },
+        typecheck: {
+          command: 'pnpm typecheck',
+          passed: true,
+          executedAt: NOW,
+          summary: 'Typecheck passed'
+        },
+        test: {
+          command: 'pnpm test',
+          passed: true,
+          executedAt: NOW,
+          summary: '3 tests passed',
+          executedTestCount: 3
+        },
+        boundaryCheck: {
+          command: 'pnpm boundaries',
+          passed: true,
+          executedAt: NOW,
+          summary: 'Boundaries passed'
+        },
+        boundaryViolationSmokeTest: {
+          deliberateViolationCommand: 'pnpm boundaries',
+          deliberateViolationFailedAsExpected: true,
+          restoredSeedPassed: true,
+          summary: 'Verified boundary violation failed then restored seed passed'
+        }
+      },
+      operatorAttestation: {
+        attestedBy: 'founder-1',
+        actorType: 'human',
+        attestedAt: NOW,
+        ciWorkflowConfigured: true,
+        ciRequiredCheckName: 'ci / verify',
+        branchProtectionConfigured: true,
+        requiredSdlcLabelsPresent: true,
+        cleanWorkingTreeVerified: true,
+        repositoryRegisteredInSdlc: true
+      },
+      evidenceLimitations: 'External CI/branch protection attested by operator.',
+      recordedAt
+    });
+  }
+
+  async function runFoundationAndSeedContractTests(
+    repo: IEpicCompilationRepository,
+    jobRepo: PostgresBackgroundJobRepository | FilesystemBackgroundJobRepository
+  ) {
+    const SHA1_A = 'a'.repeat(40);
+    const SHA1_B = 'b'.repeat(40);
+
+    await seedCandidate(repo);
+
+    // 1. Architecture foundation revisions: append-only history, supersession, approval, product isolation
+    const fRev1 = makeFoundationRevision('eafrev-1', 1);
+    await repo.createArchitectureFoundationRevision(fRev1);
+
+    const fRev2 = makeFoundationRevision('eafrev-2', 2, 'eafrev-1');
+    await repo.createArchitectureFoundationRevision(fRev2);
+
+    const fLatest = await repo.getLatestArchitectureFoundationRevision('cand-1' as never, 'prod-1' as ProductId);
+    expect(fLatest?.id).toBe('eafrev-2');
+    expect(fLatest?.revisionNumber).toBe(2);
+
+    const fHistory = await repo.listArchitectureFoundationRevisions('cand-1' as never, 'prod-1' as ProductId);
+    expect(fHistory.map((r) => r.id)).toEqual(['eafrev-2', 'eafrev-1']);
+    expect(fHistory[1]?.status).toBe('SUPERSEDED');
+
+    // Product isolation
+    expect(
+      await repo.getLatestArchitectureFoundationRevision('cand-1' as never, 'prod-other' as ProductId)
+    ).toBeUndefined();
+    expect(
+      await repo.getArchitectureFoundationRevision('eafrev-2' as never, 'prod-other' as ProductId)
+    ).toBeUndefined();
+
+    // Approval & double-approval rejection
+    const approvedFRev2 = createEpicArchitectureFoundationRevision({
+      ...fRev2,
+      status: 'APPROVED',
+      authorityClassification: 'founder-approved-foundation',
+      approvalRecord: {
+        approvedBy: 'founder-1' as never,
+        actorType: 'human',
+        approvedAt: NOW,
+        rationale: 'Approved greenfield foundation',
+        pinnedFoundationContentDigest: fRev2.foundationContentDigest
+      }
+    });
+    await repo.approveArchitectureFoundationRevision({
+      revisionId: fRev2.id,
+      productId: 'prod-1' as ProductId,
+      updatedRevision: approvedFRev2
+    });
+    const fetchedApproved = await repo.getArchitectureFoundationRevision(
+      fRev2.id,
+      'prod-1' as ProductId
+    );
+    expect(fetchedApproved?.status).toBe('APPROVED');
+    expect(fetchedApproved?.approvalRecord?.rationale).toBe('Approved greenfield foundation');
+
+    await expect(
+      repo.approveArchitectureFoundationRevision({
+        revisionId: fRev2.id,
+        productId: 'prod-1' as ProductId,
+        updatedRevision: approvedFRev2
+      })
+    ).rejects.toThrow(/cannot be approved/);
+
+    // 2. GreenfieldSeedEvidence persistence + product isolation
+    const seed1 = makeSeedEvidence('gfseed-1', SHA1_A, 'rsnap-1', createInstant('2026-12-22T12:00:00.000Z'));
+    const seed2 = makeSeedEvidence('gfseed-2', SHA1_B, 'rsnap-2', createInstant('2026-12-22T12:05:00.000Z'));
+    await repo.recordGreenfieldSeedEvidence(seed1);
+    await repo.recordGreenfieldSeedEvidence(seed2);
+
+    const latestSeed = await repo.getLatestGreenfieldSeedEvidence({
+      candidateId: 'cand-1' as never,
+      productId: 'prod-1' as ProductId,
+      repositoryId: 'repo-1' as never
+    });
+    expect(latestSeed?.id).toBe('gfseed-2');
+    expect(latestSeed?.observedFacts.commitSha).toBe(SHA1_B);
+
+    const allSeeds = await repo.listGreenfieldSeedEvidence('cand-1' as never, 'prod-1' as ProductId);
+    expect(allSeeds).toHaveLength(2);
+    expect(
+      await repo.listGreenfieldSeedEvidence('cand-1' as never, 'prod-other' as ProductId)
+    ).toHaveLength(0);
+
+    // 3. Greenfield-seeded target round-trip
+    const seededManifest = createEpicCompilationInputManifest({
+      productId: 'prod-1',
+      initiativeId: 'init-1',
+      originKind: 'direct-epic',
+      target: createEpicCompilationTarget({
+        mode: 'registered-execution',
+        targetStatus: 'pinned-verified',
+        architectureOrigin: 'greenfield-seeded',
+        repositoryId: 'repo-1' as never,
+        repositorySlug: 'repo-green',
+        commitSha: SHA1_B,
+        repositorySnapshotId: 'rsnap-2' as never,
+        repositorySnapshotManifestDigest: SHA256_A,
+        verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
+          seedEvidenceId: seed2.id,
+          seedEvidenceDigest: seed2.seedEvidenceDigest,
+          repositoryId: 'repo-1',
+          repositorySnapshotId: 'rsnap-2',
+          commitSha: SHA1_B,
+          manifestDigest: SHA256_A,
+          attestedBy: 'founder-1',
+          attestedAt: NOW,
+          verificationSummary: 'Seeded at commit b'
+        })
+      }),
+      approvedBaselineId: 'base-1' as never,
+      approvedBaselineDigest: SHA256_A,
+      pinnedSourceRevisions: [],
+      pinnedDecisionRevisions: [],
+      designBranch: { mode: 'no-design', required: false }
+    });
+    const claimed = await jobRepo.claimNextQueuedJob({
+      workerId: 'worker-test',
+      attemptId: 'att-1' as never,
+      now: NOW,
+      leaseExpiresAt: '2026-12-22T12:05:00.000Z' as never
+    });
+    expect(claimed?.id).toBe('job-1');
+    await jobRepo.transitionJobToWaiting({
+      waitingStatus: 'waiting-for-bootstrap-evidence',
+      jobId: 'job-1' as never,
+      productId: 'prod-1' as ProductId,
+      attemptId: 'att-1' as never,
+      workerId: 'worker-test',
+      now: NOW,
+      progress: {
+        currentStageKey: 'resolve-architecture-and-foundation',
+        currentStageLabel: 'Resolve Architecture & Foundation',
+        completedStages: 1,
+        totalStages: 7,
+        percent: 14,
+        message: 'Waiting for bootstrap evidence',
+        updatedAt: NOW
+      },
+      waitingReason: 'Waiting for seed evidence'
+    });
+
+    const candBefore = await repo.getCandidate('cand-1' as never, 'prod-1' as ProductId);
+    const inv = computeSelectiveStageInvalidation(
+      candBefore!.inputManifest.stageInputDigests,
+      seededManifest.stageInputDigests
+    );
+    const seededReadiness = evaluateEpicCompilationReadiness({
+      inputManifest: seededManifest,
+      evaluatedAt: NOW
+    });
+    await repo.applyRefreshAndSelectiveInvalidationAtomic({
+      candidateId: 'cand-1' as never,
+      productId: 'prod-1' as ProductId,
+      actorId: 'actor-1' as never,
+      nextManifest: seededManifest,
+      invalidatedStages: inv.invalidatedStages,
+      invalidationReasons: inv.invalidationReasons,
+      nextReadiness: seededReadiness,
+      updatedJobManifest: claimed!.inputManifest,
+      rationale: 'Reconcile greenfield seed evidence',
+      now: NOW
+    });
+    const loadedSeeded = await repo.getCandidate('cand-1' as never, 'prod-1' as ProductId);
+    expect(loadedSeeded?.inputManifest.target.mode).toBe('registered-execution');
+    if (loadedSeeded?.inputManifest.target.mode === 'registered-execution') {
+      expect(loadedSeeded.inputManifest.target.architectureOrigin).toBe('greenfield-seeded');
+      expect(loadedSeeded.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId).toBe(
+        seed2.id
+      );
+    }
+  }
+
+  it('satisfies architecture foundation & seed evidence persistence contract on Postgres (PGlite) with backup/restore', async () => {
+    const db = new PGliteDatabaseClient();
+    cleanups.push(() => db.close());
+    await new SchemaMigrationRunner({ db }).migrate();
+
+    const objectStore = new InMemoryObjectStore();
+    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
+    await reqRepo.saveProduct(
+      createProduct({
+        id: 'prod-1',
+        slug: 'prod-1',
+        name: 'Product 1',
+        createdBy: 'actor-1',
+        createdAt: NOW
+      })
+    );
+    await reqRepo.saveInitiative(
+      createInitiative({
+        id: 'init-1',
+        productId: 'prod-1',
+        slug: 'init-1',
+        name: 'Initiative 1',
+        createdBy: 'actor-1',
+        createdAt: NOW
+      })
+    );
+
+    const jobRepo = new PostgresBackgroundJobRepository(db);
+    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
+    await runFoundationAndSeedContractTests(repo, jobRepo);
+
+    // Verify BackupService + RestoreService round-trip preserves foundation revisions, seed evidence, and greenfield-seeded target
+    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-foundation-backup-'));
+    cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));
+
+    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
+    await backupService.createBackup();
+
+    const restoreDb = new PGliteDatabaseClient();
+    cleanups.push(() => restoreDb.close());
+    await new SchemaMigrationRunner({ db: restoreDb }).migrate();
+    const restoreObjectStore = new InMemoryObjectStore();
+    const restoreRepo = new PostgresRequirementsRepository({
+      db: restoreDb,
+      objectStore: restoreObjectStore
+    });
+    const restoreService = new RestoreService({
+      db: restoreDb,
+      objectStore: restoreObjectStore,
+      backupDir,
+      repo: restoreRepo
+    });
+    await restoreService.restore();
+
+    const restoredRepo = new PostgresEpicCompilationRepository(
+      restoreDb,
+      new PostgresBackgroundJobRepository(restoreDb)
+    );
+    const restoredFoundations = await restoredRepo.listArchitectureFoundationRevisions(
+      'cand-1' as never,
+      'prod-1' as ProductId
+    );
+    expect(restoredFoundations.map((r) => r.id)).toEqual(['eafrev-2', 'eafrev-1']);
+    expect(restoredFoundations[0]?.status).toBe('APPROVED');
+
+    const restoredSeeds = await restoredRepo.listGreenfieldSeedEvidence(
+      'cand-1' as never,
+      'prod-1' as ProductId
+    );
+    expect(restoredSeeds).toHaveLength(2);
+
+    const restoredSeededCandidate = await restoredRepo.getCandidate(
+      'cand-1' as never,
+      'prod-1' as ProductId
+    );
+    expect(restoredSeededCandidate?.inputManifest.target.mode).toBe('registered-execution');
+    if (restoredSeededCandidate?.inputManifest.target.mode === 'registered-execution') {
+      expect(restoredSeededCandidate.inputManifest.target.architectureOrigin).toBe(
+        'greenfield-seeded'
+      );
+      expect(
+        restoredSeededCandidate.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId
+      ).toBe('gfseed-2');
+    }
+  });
+
+  it('satisfies architecture foundation & seed evidence persistence contract on Filesystem', async () => {
+    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-foundation-fs-'));
+    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));
+
+    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
+    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
+    await runFoundationAndSeedContractTests(repo, jobRepo);
+  });
 });
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 97e8f11..347156d 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(26);
+    expect(statusAfter.currentVersion).toBe(27);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index e379715..35dd821 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(26);
+      expect(readyBody.database?.details?.currentMigration).toBe(27);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/epic/api/epicCompilationApi.ts b/apps/web/src/features/epic/api/epicCompilationApi.ts
index 2b04d5b..a579074 100644
--- a/apps/web/src/features/epic/api/epicCompilationApi.ts
+++ b/apps/web/src/features/epic/api/epicCompilationApi.ts
@@ -1,12 +1,20 @@
 import type {
+  ApproveEpicArchitectureFoundationRequestDto,
+  ApproveEpicArchitectureFoundationResponseDto,
   ApproveEpicBehavioralSpecRequestDto,
   ApproveEpicBehavioralSpecResponseDto,
+  ArchitectureFoundationExportBundleDto,
   CancelEpicCompilationRequestDto,
+  CompileEpicArchitectureFoundationRequestDto,
+  CompileEpicArchitectureFoundationResponseDto,
   CompileEpicBehavioralSpecRequestDto,
   CompileEpicBehavioralSpecResponseDto,
   EpicCompilationCandidateDetailResponseDto,
+  GetEpicArchitectureFoundationResponseDto,
   GetEpicBehavioralSpecResponseDto,
   ListEpicCompilationCandidatesResponseDto,
+  RecordGreenfieldSeedEvidenceRequestDto,
+  RecordGreenfieldSeedEvidenceResponseDto,
   RefreshAndResumeEpicCompilationRequestDto,
   RetryEpicCompilationRequestDto,
   StartEpicCompilationRequestDto,
@@ -150,3 +158,81 @@ export async function approveEpicBehavioralSpec(
     }
   );
 }
+
+export async function getEpicArchitectureFoundation(
+  productId: string,
+  initiativeId: string,
+  candidateId: string
+): Promise<GetEpicArchitectureFoundationResponseDto> {
+  return apiClient<GetEpicArchitectureFoundationResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
+
+export async function compileEpicArchitectureFoundation(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: CompileEpicArchitectureFoundationRequestDto = {}
+): Promise<CompileEpicArchitectureFoundationResponseDto> {
+  return apiClient<CompileEpicArchitectureFoundationResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/compile`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function exportEpicArchitectureFoundationMarkdown(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  revisionId: string
+): Promise<ArchitectureFoundationExportBundleDto> {
+  return apiClient<ArchitectureFoundationExportBundleDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/export`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
+
+export async function approveEpicArchitectureFoundation(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  revisionId: string,
+  input: ApproveEpicArchitectureFoundationRequestDto
+): Promise<ApproveEpicArchitectureFoundationResponseDto> {
+  return apiClient<ApproveEpicArchitectureFoundationResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/approve`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function recordGreenfieldSeedEvidence(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: RecordGreenfieldSeedEvidenceRequestDto
+): Promise<RecordGreenfieldSeedEvidenceResponseDto> {
+  return apiClient<RecordGreenfieldSeedEvidenceResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/seed-evidence`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
diff --git a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
index 90c77d6..9094064 100644
--- a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
+++ b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
@@ -16,6 +16,7 @@ import {
   startEpicCompilation
 } from '../api/epicCompilationApi';
 import { BehavioralSpecPanel } from './BehavioralSpecPanel';
+import { ArchitectureFoundationPanel } from './ArchitectureFoundationPanel';
 
 export interface EpicCompilationWorkspaceProps {
   readonly productId?: string;
@@ -449,15 +450,28 @@ export function EpicCompilationWorkspace({
             </div>
 
             {productId && initiativeId && (
-              <BehavioralSpecPanel
-                productId={productId}
-                initiativeId={initiativeId}
-                candidateId={detail.candidate.id}
-                latestSpec={detail.latestBehavioralSpec}
-                readiness={detail.behavioralSpecReadiness}
-                staleness={detail.behavioralSpecStaleness}
-                onUpdated={() => refreshList(detail.candidate.id)}
-              />
+              <>
+                <BehavioralSpecPanel
+                  productId={productId}
+                  initiativeId={initiativeId}
+                  candidateId={detail.candidate.id}
+                  latestSpec={detail.latestBehavioralSpec}
+                  readiness={detail.behavioralSpecReadiness}
+                  staleness={detail.behavioralSpecStaleness}
+                  onUpdated={() => refreshList(detail.candidate.id)}
+                />
+                <ArchitectureFoundationPanel
+                  productId={productId}
+                  initiativeId={initiativeId}
+                  candidateId={detail.candidate.id}
+                  candidateReadiness={detail.candidate.readiness}
+                  latestFoundation={detail.latestArchitectureFoundation}
+                  readiness={detail.architectureFoundationReadiness}
+                  staleness={detail.architectureFoundationStaleness}
+                  latestSeedEvidence={detail.latestSeedEvidence}
+                  onUpdated={() => refreshList(detail.candidate.id)}
+                />
+              </>
             )}
           </section>
         )}
diff --git a/follow-up-review-retry-1-prompt.md b/follow-up-review-retry-1-prompt.md
index dd46774..1c2513c 100644
--- a/follow-up-review-retry-1-prompt.md
+++ b/follow-up-review-retry-1-prompt.md
@@ -1,6 +1,6 @@
 You are performing a follow-up review of code changes made in response to earlier review findings.
 
-> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.
+> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.
 
 ## CONTEXT
 
@@ -10,404 +10,866 @@ Your working directory is a dedicated git worktree with the repository's complet
 
 .ai-orchestrator.local.json, if one exists, lives only in the main checkout and is intentionally not copied into your worktree — it is operator-machine-specific and not part of your task. Do not search for it or read it outside this directory. Reason about configuration using only .ai-orchestrator.json in your own working directory; treat it as the effective config for your task.
 
-Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129
-Issue number: 129
+Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182
+Issue number: 182
 
 Issue description & acceptance criteria:
-# Founder MVP 3.3 — Cross-source gap and contradiction analysis
+# Founder MVP 5.11 — Greenfield architecture, domain model and bootstrap specification
 
 ## Objective
 
-Identify material gaps, ambiguity and conflicts before a founder approves implementation scope.
+Compile a founder-approved architecture policy and product scope into a reviewable greenfield foundation specification and pragmatic domain model that downstream epic planning and SDLC can consume; preserve existing architecture on brownfield work.
 
 ## Depends On
 
-- #128
+- #181
+- #140
 
 ## Context and scope
 
-Extend existing candidate finding and evaluation model with evidence-grounded checks for actors/permissions, business rules, state transitions, temporal/cardinality, error/recovery, data, integration and applicable NFRs. Compare intended versus observed repository capability and planned work. Use independent analytical pass where justified; deduplicate findings by stable identity, rank material blockers and explain impact. Preserve advisory vs deterministic distinctions.
+Reuse approved product/initiative context, architecture policy, existing repository snapshots, requirements baselines, engineering decisions, policy constraints and durable compiler/discovery primitives. Distinguish explicit greenfield intent and unseeded/seeded status from brownfield, and from inaccessible/incomplete repo evidence (unknown is not greenfield). Support architecture planning for a new project without a populated source tree; allow explicit prospective target identity and greenfield planning-only context with empty/missing repo clearly declared, never fabricate commit SHA or observed code. Actual executable epic/issue export still requires registered verified target repository, seeded non-vacuous tooling, pinned real commit and approval. Permit selected registered empty/seeded repo without treating missing architecture as an error; if earlier workspace/target invariants require a repo, extend the narrow planning-only path with tests, not a parallel lifecycle. Existing direct and roadmap-selected paths remain.
 
-## Architecture constraints
+Generate a versioned foundation specification from product intent, approved scope and policy: rationale and applicable technology choices (founder approval for material choices), ubiquitous language, meaningful subdomains/bounded contexts and interaction contracts, entities/value objects/aggregates/invariants where justified, ownership and transaction boundaries, domain/application/infrastructure/presentation responsibilities, application ports, composition roots, package/module direction, test strategy, dependency restrictions and relevant ADR drafts. Avoid speculative abstractions, invented bounded contexts, forced aggregates, premature microservices or file-level feature implementation plans. For simple CRUD use simpler model with rationale; for brownfield produce evidence-grounded delta and explicit exception decisions rather than a replacement architecture.
 
-Preserve existing Clean Architecture, provider-neutral generation and deterministic enforcement; reuse canonical requirements/finding/reconciliation primitives. Treat repository and uploaded content as untrusted evidence. Material product decisions require authenticated founder authority; no automated sign-off. Enforce product/initiative scope in every persistence and API boundary.
+Produce a portable operator bootstrap specification aligned with automation docs/onboarding-a-repository.md: workspace and lockfile, real package/export/test, build/lint/typecheck/test and applicable boundary checker, CI required-check name and branch protection, target .ai-orchestrator.json effective commands, repository registration, required labels, clean working tree, smoke checks including deliberately failing boundary violation and restoring seed, exact baseline commit. Recommend language-appropriate tooling (e.g. dependency-cruiser for TS), not a universal framework. Generate foundational story intent, sequencing and prerequisites for #143; separate operator-only pre-admission actions from executable foundation stories. Never submit a bootstrap operator checklist as a coding issue or pretend the SDLC can install its own missing pre-run gates. Founder/operator seeds repository outside Solutions Studio, refreshes and verifies evidence; compiler revalidates scope/policy and pins actual commit before readiness. No source file generation, repo writes or executing commands inside Studio.
 
-## External design artifact integration (MVP scope amendment)
-
-Analyze known design-derived candidates against business/policy requirements and observed repository UI; identify ambiguous interactions, state/permission gaps, design-system conflicts and missing evidence. Use only actual available observations; do not infer unseen pixels or unimplemented behavior. Full external design round trip is #161.
+Produce exact policy, baseline, model and architecture decision refs plus digest; use existing review/approval flows and route material architecture conflicts/unknowns to founder. #141 consumes accepted foundation/model or brownfield delta; #143–146 compile executable stories and enforce readiness; #147–152 export documents/constraints and verify handoff. Distinguish planning candidate from execution-ready candidate when seed absent. An approved plan alone is not proof of gate configuration or successful onboarding.
 
 ## Acceptance Criteria
 
-- [ ] A supplied design observation showing an ambiguous destructive control or missing error behavior produces a traceable material finding; visual intent cannot silently override canonical policy.
-
-- [ ] Conflicting source claims, missing authorization, ambiguous state transition and existing-capability overlap are surfaced as traceable findings in fixtures.
-- [ ] Findings distinguish material blockers from advisory suggestions and cite supporting or missing evidence without inventing facts.
-- [ ] Repeated analysis updates/supersedes findings safely rather than duplicating them; already resolved decisions are respected unless inputs changed.
-- [ ] Versioned adversarial evaluation includes positive/negative fixtures, misses and false positives; no claim of exhaustive detection.
+- [ ] From an explicitly greenfield initiative with approved policy and business scope, founder receives a portable architecture/domain model/ADR and bootstrap specification with actual requirements traceability, meaningful boundaries and testable constraints; no invented repo evidence.
+- [ ] Unseeded greenfield planning succeeds without fake commit or required gate evidence; export/admission remains blocked until an actual registered target, pinned commit and verified non-vacuous seed exist. Refresh and reconciliation preserve history and permit subsequent ready candidate.
+- [ ] Brownfield planning uses observed repository architecture, flags conflict or unknown evidence, and does not silently redesign; a simple CRUD case avoids unnecessary DDD patterns with rationale.
+- [ ] Foundation work is separated into explicit operator seed checklist and independently verifiable implementation-story inputs with correct prerequisites; no human task appears in executable dependency graph.
+- [ ] Exact policy/model/decision revisions and hashes are available to downstream compiler; material scope or policy changes invalidate dependent candidate and require appropriate approval, without overwriting history.
+- [ ] Tests cover unseeded and seeded greenfield, missing/inaccessible repo vs greenfield, brownfield, simple domain, conflict/approval, stale inputs, product isolation and restart/retry; document manual onboarding verification and actual evidence limitations.
 
 ## Validation
 
-Add focused unit, integration, failure/recovery and browser tests as applicable; use deterministic fixtures for CI, run repository quality gates. Report actual results and known limitations.
+Focused domain/application/API/browser and adversarial fixtures; existing boundary and regression gates. Compare bootstrap checklist with current automation onboarding guide. No real external mutation or simulated operator onboarding success.
 
 ## Explicitly Out of Scope
 
-No fixed invented quality threshold, web research or automatic business decisions.
+Creating repositories, writing project files, generating executable scaffolds, installing dependencies, configuring CI/branch protection automatically, registering repositories with SDLC, launching batches, enforcing a universal architecture or migrating brownfield code. Automatic initialization is post-MVP.
 
 ## Exit Gate
 
-Listed behavior is demonstrable in tests and the documented local workflow; known blockers fail closed and historical evidence survives.
+Founder can approve a reproducible, appropriately sized architecture foundation and manual seed specification for greenfield or a grounded architecture delta for brownfield. Downstream planning can consume exact constraints; execution cannot be marked ready without real target and onboarding evidence.
 
 ## Tracking
 
-Founder MVP E3 tracking epic #112 (not an execution dependency).
+Founder MVP E5 tracking epic #114 (not an execution dependency).
 
 
 Issue comments:
 
 
 Design document:
-# Design Document: Issue #129 — Cross-Source Gap and Contradiction Analysis
-
-## 1. Objective & Scope
-
-Issue #129 extends the discovery and requirements compilation pipeline built in #127 and #128 so that material gaps, ambiguities, cross-source contradictions, repository capability overlaps, and design-vs-policy/UI conflicts are identified, ranked, and explained **before** a founder approves implementation scope.
-
-This design builds directly on the existing Clean Architecture (`packages/domain` -> `packages/contracts` -> `apps/orchestrator` -> `apps/web`) and reuses canonical primitives (`CandidateFinding`, `RequirementRevision`, `PolicyConstraintRevision`, `ContextManifest`, `RepositoryContextSnapshot`, `ConfirmedDesignObservation`, `ReconcileRequirementsUseCase`, `DiscoveryCompilationStagePipeline`, and the versioned evaluation harness).
-
-### Explicitly Out of Scope
-- No fixed invented quality/pass threshold (e.g., no 90%/95% software gate).
-- No external web research.
-- No automatic business decisions or automated sign-off.
-- Full external design round trip (brief generation, re-import, visual intent approval) belongs to #161.
-- Grouping findings into founder clarification proposals belongs to #130.
-
----
-
-## 2. Key Architectural & Domain Decisions
-
-### 2.1 Extending `CandidateFinding` (Backward-Compatible, Fail-Closed)
-
-`packages/domain/src/requirements/CandidateFinding.ts` currently defines 9 `FINDING_TYPES`, 4 `FINDING_DISPOSITIONS`, and `DISCOVERED_BY`. We extend it additively without breaking any Phase 1–4 callers or stored records:
-
-1. **Additive `FINDING_TYPES`** (preserving all 9 existing types):
-   - Existing: `contradiction`, `missing-authorization`, `incomplete-state-machine`, `missing-failure-recovery`, `undefined-cardinality`, `temporal-ambiguity`, `data-boundary-ambiguity`, `unsupported-assumption`, `subjective-normative-language`.
-   - Added:
-     - `capability-overlap`: intended feature requirement overlaps or diverges from observed repository implementation or planned work (issues/PRs).
-     - `integration-gap`: missing or ambiguous external integration contract, API/webhook boundary, or dependency specification.
-     - `nfr-gap`: missing or ambiguous applicable non-functional requirement (latency, throughput, availability, security/privacy, accessibility).
-     - `design-conflict`: design-derived candidate or confirmed observation conflicts with canonical business/policy requirements, design-system rules, or observed repository UI.
-     - `design-interaction-ambiguity`: ambiguous destructive control, missing confirmation/undo, or missing UI loading/empty/error/permission state in actual design observations.
-
-2. **Materiality / Severity (`FindingSeverity`) & Fail-Closed Baseline Gates**:
-   - `FINDING_SEVERITIES = ['blocker', 'advisory'] as const`.
-   - `severity?: FindingSeverity` on `CandidateFinding`.
-   - **Fail-closed default**: Domain helper `isBlockingCandidateFinding(finding)` returns `finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker'`. Legacy findings without `severity` remain blockers, preserving 100% backward compatibility with Phase 1–4 baseline creation and story readiness tests.
-   - Advisory findings (`severity === 'advisory'`) do **not** block `CreateRequirementsBaselineUseCase`, `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, `FilesystemRequirementsRepository.saveRequirementsBaselineConditional`, `selectBlockingFindings`, or `StoryReadiness` Rule 5 (`no-blocking-open-findings`), while material blockers fail closed across all of them.
-   - **Initiative-level blockers with empty `affectedRequirementRevisions`**: Issue #129 introduces scope-wide blockers (such as a `ConfirmedDesignObservation` showing an unguarded destructive control or missing error behavior before any requirement revision exists, or a design-system vs. observed repo UI conflict) that legitimately have `affectedRequirementRevisions: []`. For non-legacy `InitiativeScope` (`!isLegacyScope(scope)`), any finding satisfying `isBlockingCandidateFinding(finding)` with `affectedRequirementRevisions.length === 0` **must fail closed** in:
-     - `selectBlockingFindings` (when `scope` is non-legacy),
-     - `CreateRequirementsBaselineUseCase` (including its unaudited-disposition check for non-`OPEN` findings with `affectedRequirementRevisions.length === 0` in non-legacy scopes),
-     - `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, and
-     - `Files

... [diff truncated: 831,142 characters exceeds the 250,000-character prompt budget; showing the first and last portions. Rely on the finding ledger and the since-last-review diff for the authoritative record of what changed and what remains unresolved.] ...

eof VerifiedGreenfieldSeedEvidenceRefDtoSchema
 +>;
-+export type AnalyzeDiscoverySessionResponseDto = z.infer<
-+  typeof AnalyzeDiscoverySessionResponseDtoSchema
++export type EpicArchitectureFoundationRevisionDto = z.infer<
++  typeof EpicArchitectureFoundationRevisionDtoSchema
 +>;
-diff --git a/packages/contracts/src/discovery/schemas.ts b/packages/contracts/src/discovery/schemas.ts
-index 32dab9d..c841b87 100644
---- a/packages/contracts/src/discovery/schemas.ts
-+++ b/packages/contracts/src/discovery/schemas.ts
-@@ -152,5 +152,24 @@ export const DiscoverySessionDetailResponseDtoSchema = z.object({
-   latestJob: BackgroundJobDtoSchema.optional(),
-   attempts: z.array(BackgroundJobAttemptDtoSchema),
-   compiledRequirements: z.array(RequirementRevisionDtoSchema).optional(),
--  compiledFindings: z.array(CandidateFindingDtoSchema).optional()
-+  compiledFindings: z.array(CandidateFindingDtoSchema).optional(),
-+  supersededFindings: z.array(CandidateFindingDtoSchema).optional()
-+});
-+
-+export const AnalyzeDiscoverySessionRequestDtoSchema = z.object({
-+  runIndependentPass: z.boolean().optional()
-+});
-+
-+export const AnalyzeDiscoverySessionResponseDtoSchema = z.object({
-+  sessionId: NonEmptyIdSchema,
-+  scope: PlanningScopeDtoSchema,
-+  inputDigest: Sha256DtoSchema,
-+  findings: z.array(CandidateFindingDtoSchema),
-+  supersededFindings: z.array(CandidateFindingDtoSchema),
-+  createdCount: z.number().int().nonnegative(),
-+  reusedCount: z.number().int().nonnegative(),
-+  supersededCount: z.number().int().nonnegative(),
-+  respectedResolvedCount: z.number().int().nonnegative(),
-+  blockerCount: z.number().int().nonnegative(),
-+  advisoryCount: z.number().int().nonnegative()
- });
-diff --git a/packages/contracts/src/evaluation/dto.ts b/packages/contracts/src/evaluation/dto.ts
-index d0cd658..84ae8d5 100644
---- a/packages/contracts/src/evaluation/dto.ts
-+++ b/packages/contracts/src/evaluation/dto.ts
-@@ -11,6 +11,11 @@ import type {
-   ExpectedFindingDtoSchema,
-   ExpectedNonFindingDtoSchema,
-   SafeFixtureIdSchema,
-+  EvaluationRepositoryCapabilityDtoSchema,
-+  EvaluationRepositoryContradictionDtoSchema,
-+  EvaluationRepositorySnapshotDtoSchema,
-+  EvaluationDesignObservationDtoSchema,
-+  EvaluationPolicyConstraintDtoSchema,
-   EvaluationFixtureDtoSchema,
-   EvaluationManifestEntryDtoSchema,
-   EvaluationManifestDtoSchema,
-@@ -57,6 +62,19 @@ export type FixtureCategoryDto = z.infer<typeof FixtureCategorySchema>;
- export type EvidenceExpectationDto = EvidenceReferenceDto;
- export type SafeFixtureIdDto = z.infer<typeof SafeFixtureIdSchema>;
- export type EvaluationSourceDto = z.infer<typeof EvaluationSourceDtoSchema>;
-+export type EvaluationRepositoryCapabilityDto = z.infer<
-+  typeof EvaluationRepositoryCapabilityDtoSchema
++export type ArchitectureFoundationReadinessReportDto = z.infer<
++  typeof ArchitectureFoundationReadinessReportDtoSchema
 +>;
-+export type EvaluationRepositoryContradictionDto = z.infer<
-+  typeof EvaluationRepositoryContradictionDtoSchema
++export type ArchitectureFoundationStalenessReportDto = z.infer<
++  typeof ArchitectureFoundationStalenessReportDtoSchema
 +>;
-+export type EvaluationRepositorySnapshotDto = z.infer<
-+  typeof EvaluationRepositorySnapshotDtoSchema
++export type GreenfieldSeedEvidenceDto = z.infer<typeof GreenfieldSeedEvidenceDtoSchema>;
++export type CompileEpicArchitectureFoundationRequestDto = z.infer<
++  typeof CompileEpicArchitectureFoundationRequestDtoSchema
 +>;
-+export type EvaluationDesignObservationDto = z.infer<
-+  typeof EvaluationDesignObservationDtoSchema
++export type CompileEpicArchitectureFoundationResponseDto = z.infer<
++  typeof CompileEpicArchitectureFoundationResponseDtoSchema
 +>;
-+export type EvaluationPolicyConstraintDto = z.infer<typeof EvaluationPolicyConstraintDtoSchema>;
- export type ExpectedRequirementDto = z.infer<typeof ExpectedRequirementDtoSchema>;
- export type ExpectedFindingDto = z.infer<typeof ExpectedFindingDtoSchema>;
- export type ExpectedNonFindingDto = z.infer<typeof ExpectedNonFindingDtoSchema>;
-diff --git a/packages/contracts/src/evaluation/schemas.ts b/packages/contracts/src/evaluation/schemas.ts
-index 51a46de..fd1a1cb 100644
---- a/packages/contracts/src/evaluation/schemas.ts
-+++ b/packages/contracts/src/evaluation/schemas.ts
-@@ -40,7 +40,21 @@ export const FIXTURE_CATEGORIES = [
-   'subjective-normative-language'
- ] as const;
++export type ApproveEpicArchitectureFoundationRequestDto = z.infer<
++  typeof ApproveEpicArchitectureFoundationRequestDtoSchema
++>;
++export type ApproveEpicArchitectureFoundationResponseDto = z.infer<
++  typeof ApproveEpicArchitectureFoundationResponseDtoSchema
++>;
++export type GetEpicArchitectureFoundationResponseDto = z.infer<
++  typeof GetEpicArchitectureFoundationResponseDtoSchema
++>;
++export type ArchitectureFoundationExportBundleDto = z.infer<
++  typeof ArchitectureFoundationExportBundleDtoSchema
++>;
++export type RecordGreenfieldSeedEvidenceRequestDto = z.infer<
++  typeof RecordGreenfieldSeedEvidenceRequestDtoSchema
++>;
++export type RecordGreenfieldSeedEvidenceResponseDto = z.infer<
++  typeof RecordGreenfieldSeedEvidenceResponseDtoSchema
++>;
+diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
+index 814a1eb..8842c76 100644
+--- a/packages/contracts/src/epic-compilation/schemas.ts
++++ b/packages/contracts/src/epic-compilation/schemas.ts
+@@ -1,5 +1,9 @@
+ import { z } from 'zod';
+ import {
++  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
++  ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
++  ARCHITECTURE_FOUNDATION_PLANNING_MODES,
++  ARCHITECTURE_FOUNDATION_STATUSES,
+   ASSUMPTION_STATUSES,
+   BASELINE_RESOLUTION_MODES,
+   BEHAVIOR_CHANGE_KINDS,
+@@ -9,6 +13,7 @@ import {
+   BEHAVIORAL_SPEC_SECTION_KEYS,
+   BEHAVIORAL_SPEC_STATUSES,
+   CLAUSE_AUTHORITY_STATUSES,
++  EPIC_ARCHITECTURE_ORIGINS,
+   EPIC_COMPILATION_APPROVAL_STATUSES,
+   EPIC_COMPILATION_BLOCKER_CODES,
+   EPIC_COMPILATION_LIFECYCLE_STATUSES,
+@@ -16,6 +21,8 @@ import {
+   EPIC_COMPILATION_STAGE_KEYS,
+   EPIC_COMPILATION_STAGE_STATUSES,
+   EPIC_DESIGN_BRANCH_MODES,
++  FOUNDATION_DOMAIN_MODELING_STYLES,
++  FOUNDATION_LAYER_KINDS,
+   GREENFIELD_TARGET_STATUSES,
+   INITIATIVE_SELECTION_ORIGIN_KINDS,
+   isValidInstant,
+@@ -54,6 +61,8 @@ export const EpicCompilationBlockerCodeSchema = z.enum(EPIC_COMPILATION_BLOCKER_
+ export const EpicDesignBranchModeSchema = z.enum(EPIC_DESIGN_BRANCH_MODES);
+ 
+ export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
++  seedEvidenceId: NonEmptyIdSchema,
++  seedEvidenceDigest: Sha256DtoSchema,
+   repositoryId: NonEmptyIdSchema,
+   repositorySnapshotId: NonEmptyIdSchema,
+   commitSha: Sha1DtoSchema,
+@@ -63,26 +72,68 @@ export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
+   verificationSummary: z.string().trim().min(1).max(400)
+ });
  
--export const FixtureCategorySchema = z.enum(FIXTURE_CATEGORIES);
-+export const V3_ADDED_FIXTURE_CATEGORIES = [
-+  'existing-capability-overlap',
-+  'design-ambiguous-destructive-control',
-+  'design-missing-error-behavior',
-+  'design-policy-conflict',
-+  'integration-gap',
-+  'nfr-gap'
-+] as const;
-+
-+export const V3_FIXTURE_CATEGORIES = [
-+  ...FIXTURE_CATEGORIES,
-+  ...V3_ADDED_FIXTURE_CATEGORIES
-+] as const;
-+
-+export const FixtureCategorySchema = z.enum(V3_FIXTURE_CATEGORIES);
+-export const EpicCompilationTargetDtoSchema = z.discriminatedUnion('mode', [
+-  z.object({
+-    mode: z.literal('registered-execution'),
+-    targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
+-    repositoryId: NonEmptyIdSchema,
+-    repositorySlug: z.string().trim().min(1).max(200),
+-    branch: z.string().trim().min(1).max(200).optional(),
+-    commitSha: Sha1DtoSchema.optional(),
+-    repositorySnapshotId: NonEmptyIdSchema.optional(),
+-    repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
+-    blockingReason: z.string().max(500).optional()
+-  }),
+-  z.object({
+-    mode: z.literal('greenfield-planning-only'),
+-    targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
+-    prospectiveRepositorySlug: SlugDtoSchema,
+-    repositoryId: NonEmptyIdSchema.optional(),
+-    seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
+-  })
+-]);
++export const VerifiedGreenfieldSeedEvidenceRefDtoSchema = GreenfieldSeedEvidenceRefDtoSchema;
++
++export const EpicCompilationTargetDtoSchema = z
++  .discriminatedUnion('mode', [
++    z.object({
++      mode: z.literal('registered-execution'),
++      targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
++      architectureOrigin: z.enum(EPIC_ARCHITECTURE_ORIGINS).optional(),
++      repositoryId: NonEmptyIdSchema,
++      repositorySlug: z.string().trim().min(1).max(200),
++      branch: z.string().trim().min(1).max(200).optional(),
++      commitSha: Sha1DtoSchema.optional(),
++      repositorySnapshotId: NonEmptyIdSchema.optional(),
++      repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
++      verifiedSeedEvidenceRef: VerifiedGreenfieldSeedEvidenceRefDtoSchema.optional(),
++      blockingReason: z.string().max(500).optional()
++    }),
++    z.object({
++      mode: z.literal('greenfield-planning-only'),
++      targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
++      prospectiveRepositorySlug: SlugDtoSchema,
++      repositoryId: NonEmptyIdSchema.optional(),
++      seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
++    })
++  ])
++  .superRefine((val, ctx) => {
++    if (val.mode !== 'registered-execution') {
++      return;
++    }
++    if (val.architectureOrigin === 'greenfield-seeded' && !val.verifiedSeedEvidenceRef) {
++      ctx.addIssue({
++        code: z.ZodIssueCode.custom,
++        message:
++          "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
++      });
++    }
++    if (val.architectureOrigin !== 'greenfield-seeded' && val.verifiedSeedEvidenceRef !== undefined) {
++      ctx.addIssue({
++        code: z.ZodIssueCode.custom,
++        message:
++          "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
++      });
++    }
++    if (
++      val.targetStatus === 'pinned-verified' &&
++      val.architectureOrigin === 'greenfield-seeded' &&
++      val.verifiedSeedEvidenceRef
++    ) {
++      if (
++        val.verifiedSeedEvidenceRef.repositoryId !== val.repositoryId ||
++        val.verifiedSeedEvidenceRef.repositorySnapshotId !== val.repositorySnapshotId ||
++        val.verifiedSeedEvidenceRef.commitSha !== val.commitSha ||
++        val.verifiedSeedEvidenceRef.manifestDigest !== val.repositorySnapshotManifestDigest
++      ) {
++        ctx.addIssue({
++          code: z.ZodIssueCode.custom,
++          message:
++            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
++        });
++      }
++    }
++  });
  
- /**
-  * Direct alias/re-export of EvidenceReferenceDtoSchema to guarantee that fixture
-@@ -103,6 +117,43 @@ export const ExpectedNonFindingDtoSchema = z.object({
-   evidence: z.array(EvidenceExpectationDtoSchema).min(1)
+ export const EpicDesignBranchConfigDtoSchema = z.object({
+   mode: EpicDesignBranchModeSchema,
+@@ -520,6 +571,518 @@ export const GetEpicBehavioralSpecResponseDtoSchema = z.object({
+   staleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
  });
  
-+export const EvaluationRepositoryCapabilityDtoSchema = z.object({
-+  id: z.string().min(1),
-+  kind: z.enum(['observed_implementation', 'planned_work', 'uncertainty']),
-+  title: z.string().min(1),
-+  summary: z.string().min(1),
-+  locator: z.string().min(1)
++export const ArchitectureFoundationStatusSchema = z.enum(ARCHITECTURE_FOUNDATION_STATUSES);
++export const ArchitectureFoundationAuthorityClassificationSchema = z.enum(
++  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS
++);
++export const ArchitectureFoundationPlanningModeSchema = z.enum(
++  ARCHITECTURE_FOUNDATION_PLANNING_MODES
++);
++export const ArchitectureFoundationModelingProfileSchema = z.enum(
++  ARCHITECTURE_FOUNDATION_MODELING_PROFILES
++);
++export const FoundationDomainModelingStyleSchema = z.enum(FOUNDATION_DOMAIN_MODELING_STYLES);
++export const FoundationLayerKindSchema = z.enum(FOUNDATION_LAYER_KINDS);
++
++export const EpicArchitectureFoundationApprovalRecordDtoSchema = z.object({
++  approvedBy: NonEmptyIdSchema,
++  actorType: z.literal('human'),
++  approvedAt: InstantDtoSchema,
++  rationale: z.string().trim().min(1).max(2000),
++  pinnedFoundationContentDigest: Sha256DtoSchema
 +});
 +
-+export const EvaluationRepositoryContradictionDtoSchema = z.object({
-+  id: z.string().min(1),
-+  summary: z.string().min(1),
-+  severity: z.enum(['low', 'medium', 'high']),
-+  evidenceLocators: z.array(z.string().min(1))
++export const FoundationPinnedTargetContextDtoSchema = z.object({
++  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']),
++  targetStatus: z.enum([...REGISTERED_TARGET_STATUSES, ...GREENFIELD_TARGET_STATUSES]),
++  architectureOrigin: z.enum(['greenfield', ...EPIC_ARCHITECTURE_ORIGINS]),
++  repoEvidenceState: z.enum(['declared-unseeded-empty', 'verified-snapshot']),
++  prospectiveRepositorySlug: SlugDtoSchema.optional(),
++  repositoryId: NonEmptyIdSchema.optional(),
++  repositorySlug: z.string().trim().min(1).max(200).optional(),
++  repositorySnapshotId: NonEmptyIdSchema.optional(),
++  commitSha: Sha1DtoSchema.optional(),
++  repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
++  seedEvidenceId: NonEmptyIdSchema.optional(),
++  seedEvidenceDigest: Sha256DtoSchema.optional()
 +});
 +
-+export const EvaluationRepositorySnapshotDtoSchema = z.object({
-+  id: z.string().min(1),
-+  capabilities: z.array(EvaluationRepositoryCapabilityDtoSchema),
-+  contradictions: z.array(EvaluationRepositoryContradictionDtoSchema).optional()
++export const FoundationPinnedInputsDtoSchema = z.object({
++  policyId: NonEmptyIdSchema,
++  policyRevisionId: NonEmptyIdSchema,
++  policyRevisionNumber: z.number().int().positive(),
++  policyDigest: Sha256DtoSchema,
++  effectivePolicyDigest: Sha256DtoSchema,
++  policyProfileKind: z.enum([
++    'clean-architecture-pragmatic-ddd-modular-monolith',
++    'lightweight-layered',
++    'preserve-existing',
++    'custom'
++  ]),
++  appliedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
++  approvedBaselineId: NonEmptyIdSchema,
++  approvedBaselineDigest: Sha256DtoSchema,
++  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
++  behavioralSpecContentDigest: Sha256DtoSchema.optional(),
++  contextManifestId: NonEmptyIdSchema.optional(),
++  contextManifestHash: Sha256DtoSchema.optional(),
++  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
++  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
++  targetContext: FoundationPinnedTargetContextDtoSchema
 +});
 +
-+export const EvaluationDesignObservationDtoSchema = z.object({
-+  observationId: z.string().min(1),
-+  sourceRevisionId: z.string().min(1),
-+  observedElement: z.string().min(1),
-+  behavioralNote: z.string().min(1),
-+  confirmedBy: z.string().min(1).optional()
++export const FoundationTechnologyChoiceDtoSchema = z.object({
++  choiceKey: NonEmptyIdSchema,
++  category: z.enum(['language', 'framework', 'storage', 'tooling', 'testing', 'boundary-check']),
++  selection: z.string().min(1).max(500),
++  materiality: z.enum(['material', 'advisory']),
++  alignedWithPolicy: z.boolean(),
++  requiresFounderApproval: z.boolean(),
++  rationale: z.string().min(1).max(2000),
++  policyRuleKeys: z.array(NonEmptyIdSchema)
 +});
 +
-+export const EvaluationPolicyConstraintDtoSchema = z.object({
-+  policyConstraintRevisionId: z.string().min(1),
-+  policyConstraintId: z.string().min(1),
-+  revision: z.number().int().positive(),
-+  statement: z.string().min(1),
-+  authorityReference: z.string().min(1)
++export const UbiquitousLanguageEntryDtoSchema = z.object({
++  term: z.string().min(1).max(200),
++  definition: z.string().min(1).max(2000),
++  contextKey: NonEmptyIdSchema,
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
 +});
 +
- export const EvaluationFixtureDtoSchema = z.object({
-   fixtureId: SafeFixtureIdSchema,
-   version: z.string().min(1),
-@@ -111,6 +162,9 @@ export const EvaluationFixtureDtoSchema = z.object({
-   categories: z.array(FixtureCategorySchema).min(1),
-   canonicalMessyPackage: z.boolean().default(false),
-   sources: z.array(EvaluationSourceDtoSchema).min(1),
-+  repositorySnapshot: EvaluationRepositorySnapshotDtoSchema.optional(),
-+  designObservations: z.array(EvaluationDesignObservationDtoSchema).optional(),
-+  policyConstraints: z.array(EvaluationPolicyConstraintDtoSchema).optional(),
-   expectedRequirements: z.array(ExpectedRequirementDtoSchema),
-   expectedFindings: z.array(ExpectedFindingDtoSchema),
-   expectedNonFindings: z.array(ExpectedNonFindingDtoSchema)
-diff --git a/packages/contracts/src/requirements/dto.ts b/packages/contracts/src/requirements/dto.ts
-index 952c780..0ba6a32 100644
---- a/packages/contracts/src/requirements/dto.ts
-+++ b/packages/contracts/src/requirements/dto.ts
-@@ -9,6 +9,10 @@ import type {
-   RequirementsBaselineDtoSchema,
-   ListRequirementsBaselinesResponseDtoSchema,
-   CandidateFindingDtoSchema,
-+  FindingSeveritySchema,
-+  FindingAnalysisSourceSchema,
-+  CrossSourceAnalysisFindingDtoSchema,
-+  CrossSourceAnalysisResponseDtoSchema,
-   InstantDtoSchema,
-   SourceTypeSchema,
-   RequirementCategorySchema,
-@@ -105,7 +109,11 @@ export type RequirementsBaselineDto = z.infer<typeof RequirementsBaselineDtoSche
- export type ListRequirementsBaselinesResponseDto = z.infer<
-   typeof ListRequirementsBaselinesResponseDtoSchema
- >;
-+export type FindingSeverityDto = z.infer<typeof FindingSeveritySchema>;
-+export type FindingAnalysisSourceDto = z.infer<typeof FindingAnalysisSourceSchema>;
- export type CandidateFindingDto = z.infer<typeof CandidateFindingDtoSchema>;
-+export type CrossSourceAnalysisFindingDto = z.infer<typeof CrossSourceAnalysisFindingDtoSchema>;
-+export type CrossSourceAnalysisResponseDto = z.infer<typeof CrossSourceAnalysisResponseDtoSchema>;
- export type CandidateRequirementDto = z.infer<typeof CandidateRequirementDtoSchema>;
- export type CandidateFindingResponseDto = z.infer<typeof CandidateFindingResponseDtoSchema>;
- export type CompiledRequirementsResponseDto = z.infer<typeof CompiledRequirementsResponseDtoSchema>;
-diff --git a/packages/contracts/src/requirements/schemas.ts b/packages/contracts/src/requirements/schemas.ts
-index acd5cfe..72afc84 100644
---- a/packages/contracts/src/requirements/schemas.ts
-+++ b/packages/contracts/src/requirements/schemas.ts
-@@ -19,6 +19,8 @@ import {
-   SOURCE_TYPES,
-   FINDING_TYPES,
-   FINDING_DISPOSITIONS,
-+  FINDING_SEVERITIES,
-+  FINDING_ANALYSIS_SOURCES,
-   DISCOVERED_BY,
-   POLICY_CONSTRAINT_STATES,
-   ENGINEERING_DECISION_STATES,
-@@ -122,6 +124,9 @@ export const RequirementsBaselineDtoSchema = z.object({
- 
- export const ListRequirementsBaselinesResponseDtoSchema = z.array(RequirementsBaselineDtoSchema);
- 
-+export const FindingSeveritySchema = z.enum(FINDING_SEVERITIES);
-+export const FindingAnalysisSourceSchema = z.enum(FINDING_ANALYSIS_SOURCES);
-+
- export const CandidateFindingDtoSchema = z.object({
-   id: z.string().min(1),
-   type: z.enum(FINDING_TYPES),
-@@ -133,7 +138,16 @@ export const CandidateFindingDtoSchema = z.object({
-   actorId: z.string().min(1).optional(),
-   baselineId: z.string().min(1).optional(),
-   originatingProjectionId: z.string().min(1).optional(),
--  scope: InitiativeScopeDtoSchema.optional()
-+  scope: InitiativeScopeDtoSchema.optional(),
-+  severity: FindingSeveritySchema.optional(),
-+  impact: z.string().optional(),
-+  missingEvidence: z.array(z.string().min(1)).optional(),
-+  stableKey: z.string().regex(/^[0-9a-f]{64}$/).optional(),
-+  inputDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
-+  priorityRank: z.number().int().positive().optional(),
-+  analysisSource: FindingAnalysisSourceSchema.optional(),
-+  supersedesFindingId: z.string().min(1).optional(),
-+  supersededByFindingId: z.string().min(1).optional()
- });
- 
- export const CandidateEvidenceRefDtoSchema = EvidenceReferenceDtoSchema;
-@@ -154,7 +168,27 @@ export const CandidateFindingResponseDtoSchema = z.object({
-   type: z.enum(FINDING_TYPES),
-   relatedRequirementKeys: z.array(z.string().min(1)),
-   evidence: z.array(CandidateEvidenceRefDtoSchema),
--  rationale: z.string().min(1)
-+  rationale: z.string().min(1),
-+  severity: FindingSeveritySchema.optional(),
-+  impact: z.string().optional(),
-+  missingEvidence: z.array(z.string().min(1)).optional(),
-+  subjectKey: z.string().min(1).optional()
++export const BoundedContextSpecDtoSchema = z.object({
++  contextKey: NonEmptyIdSchema,
++  name: z.string().min(1).max(200),
++  responsibility: z.string().min(1).max(2000),
++  ownership: z.string().min(1).max(500),
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
++});
++
++export const ContextInteractionContractDtoSchema = z.object({
++  contractKey: NonEmptyIdSchema,
++  fromContextKey: NonEmptyIdSchema,
++  toContextKey: NonEmptyIdSchema,
++  mechanism: z.string().min(1).max(300),
++  contractSummary: z.string().min(1).max(2000),
++  allowedByPolicyRuleKeys: z.array(NonEmptyIdSchema),
++  forbiddenCouplings: z.array(z.string().min(1).max(500))
++});
++
++export const DomainEntitySpecDtoSchema = z.object({
++  name: z.string().min(1).max(200),
++  contextKey: NonEmptyIdSchema,
++  responsibility: z.string().min(1).max(2000),
++  keyAttributes: z.array(z.string().min(1).max(200)),
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
++});
++
++export const DomainValueObjectSpecDtoSchema = z.object({
++  name: z.string().min(1).max(200),
++  contextKey: NonEmptyIdSchema,
++  purpose: z.string().min(1).max(1000),
++  validationRule: z.string().min(1).max(1000)
++});
++
++export const DomainAggregateSpecDtoSchema = z.object({
++  name: z.string().min(1).max(200),
++  contextKey: NonEmptyIdSchema,
++  rootEntity: z.string().min(1).max(200),
++  memberNames: z.array(z.string().min(1).max(200)),
++  transactionBoundary: z.string().min(1).max(1000)
++});
++
++export const DomainInvariantSpecDtoSchema = z.object({
++  invariantId: NonEmptyIdSchema,
++  contextKey: NonEmptyIdSchema,
++  statement: z.string().min(1).max(2000),
++  enforcementPoint: z.string().min(1).max(500),
++  testableCondition: z.string().min(1).max(2000),
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
++});
++
++export const OwnershipAndTransactionBoundarySpecDtoSchema = z.object({
++  boundaryKey: NonEmptyIdSchema,
++  contextKey: NonEmptyIdSchema,
++  owner: z.string().min(1).max(300),
++  transactionScope: z.string().min(1).max(1000),
++  consistencyRule: z.string().min(1).max(1000)
++});
++
++export const DomainModelSpecDtoSchema = z.object({
++  modelingStyle: FoundationDomainModelingStyleSchema,
++  entities: z.array(DomainEntitySpecDtoSchema),
++  valueObjects: z.array(DomainValueObjectSpecDtoSchema),
++  aggregates: z.array(DomainAggregateSpecDtoSchema),
++  invariants: z.array(DomainInvariantSpecDtoSchema),
++  ownershipAndTransactionBoundaries: z.array(OwnershipAndTransactionBoundarySpecDtoSchema)
++});
++
++export const LayerResponsibilitySpecDtoSchema = z.object({
++  layer: FoundationLayerKindSchema,
++  responsibilities: z.array(z.string().min(1).max(500)),
++  allowedDependencies: z.array(FoundationLayerKindSchema),
++  forbiddenDependencies: z.array(FoundationLayerKindSchema)
++});
++
++export const ApplicationPortSpecDtoSchema = z.object({
++  portName: z.string().min(1).max(200),
++  direction: z.enum(['inbound', 'outbound']),
++  contextKey: NonEmptyIdSchema,
++  purpose: z.string().min(1).max(1000)
++});
++
++export const CompositionRootSpecDtoSchema = z.object({
++  rootName: z.string().min(1).max(200),
++  responsibility: z.string().min(1).max(1000),
++  wiredAdapters: z.array(z.string().min(1).max(300))
 +});
 +
-+export const CrossSourceAnalysisFindingDtoSchema = z.object({
-+  findingKey: z.string().min(1),
-+  type: z.enum(FINDING_TYPES),
-+  severity: FindingSeveritySchema.optional(),
-+  affectedRequirementIds: z.array(z.string().min(1)).optional(),
-+  evidence: z.array(CandidateEvidenceRefDtoSchema),
-+  rationale: z.string().min(1),
-+  impact: z.string().optional(),
-+  missingEvidence: z.array(z.string().min(1)).optional(),
-+  subjectKey: z.string().min(1).optional()
++export const DependencyRestrictionSpecDtoSchema = z.object({
++  restrictionKey: NonEmptyIdSchema,
++  rule: z.string().min(1).max(1000),
++  policyRuleKeys: z.array(NonEmptyIdSchema),
++  deterministicCheckable: z.boolean()
 +});
 +
-+export const CrossSourceAnalysisResponseDtoSchema = z.object({
-+  findings: z.array(CrossSourceAnalysisFindingDtoSchema)
++export const LayerArchitectureSpecDtoSchema = z.object({
++  layers: z.array(LayerResponsibilitySpecDtoSchema),
++  applicationPorts: z.array(ApplicationPortSpecDtoSchema),
++  compositionRoots: z.array(CompositionRootSpecDtoSchema),
++  packageModuleDirection: z.object({
++    allowedDirections: z.array(z.string().min(1).max(500)),
++    forbiddenDirections: z.array(z.string().min(1).max(500))
++  }),
++  dependencyRestrictions: z.array(DependencyRestrictionSpecDtoSchema)
++});
++
++export const TestStrategySpecDtoSchema = z.object({
++  unit: z.array(z.string().min(1).max(500)),
++  contract: z.array(z.string().min(1).max(500)),
++  integration: z.array(z.string().min(1).max(500)),
++  boundaryCheck: z.array(z.string().min(1).max(500)),
++  adversarialAndRegression: z.array(z.string().min(1).max(500))
++});
++
++export const AdrDraftSpecDtoSchema = z.object({
++  adrKey: NonEmptyIdSchema,
++  title: z.string().min(1).max(300),
++  status: z.enum(['proposed', 'accepted', 'superseded']),
++  context: z.string().min(1).max(4000),
++  decision: z.string().min(1).max(4000),
++  consequences: z.array(z.string().min(1).max(1000)),
++  materiality: z.enum(['material', 'advisory']),
++  policyRuleKeys: z.array(NonEmptyIdSchema),
++  requirementRevisionIds: z.array(NonEmptyIdSchema),
++  requiresFounderApproval: z.boolean()
++});
++
++export const ObservedRepoFileRefDtoSchema = z.object({
++  snapshotId: NonEmptyIdSchema,
++  commitSha: Sha1DtoSchema,
++  filePath: z.string().min(1).max(500),
++  contentHash: z.string().min(1).max(128).optional()
++});
++
++export const BrownfieldDeltaSpecDtoSchema = z.object({
++  observedSnapshotRef: z.object({
++    repositoryId: NonEmptyIdSchema,
++    repositorySlug: z.string().min(1).max(200),
++    snapshotId: NonEmptyIdSchema,
++    commitSha: Sha1DtoSchema,
++    manifestDigest: Sha256DtoSchema,
++    completeness: z.enum(['complete', 'partial'])
++  }),
++  observedArchitectureSummary: z.string().min(1).max(4000),
++  observedConventions: z.array(
++    z.object({
++      conventionKey: NonEmptyIdSchema,
++      authorityClassification: z.literal('observed-repository-convention'),
++      summary: z.string().min(1).max(2000),
++      observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema)
++    })
++  ),
++  observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema),
++  deltaChanges: z.array(z.string().min(1).max(2000)),
++  policyConflicts: z.array(
++    z.object({
++      conflictKey: NonEmptyIdSchema,
++      policyRuleKey: NonEmptyIdSchema,
++      description: z.string().min(1).max(2000),
++      materiality: z.enum(['material', 'advisory']),
++      resolutionStatus: z.enum(['open', 'resolved-by-exception', 'resolved-by-decision']),
++      linkedDecisionOrExceptionId: NonEmptyIdSchema.optional()
++    })
++  ),
++  unknownEvidenceFlags: z.array(
++    z.object({
++      flagKey: NonEmptyIdSchema,
++      reason: z.string().min(1).max(1000),
++      snapshotCompleteness: z.string().min(1).max(100),
++      missingDetails: z.array(z.string().min(1).max(500))
++    })
++  )
++});
++
++export const BootstrapSpecificationDtoSchema = z.object({
++  applicable: z.boolean(),
++  notApplicableRationale: z.string().min(1).max(1000).optional(),
++  onboardingGuideReference: z.string().min(1).max(500),
++  planningOnlyDisclaimer: z.string().min(1).max(1000),
++  recommendedTooling: z
++    .object({
++      primaryLanguage: z.string().min(1).max(100),
++      packageManagerOrBuildTool: z.string().min(1).max(200),
++      boundaryChecker: z.string().min(1).max(200),
++      linter: z.string().min(1).max(200),
++      typechecker: z.string().min(1).max(200),
++      testRunner: z.string().min(1).max(200),
++      recommendedCommands: z.object({
++        build: z.string().min(1).max(300),
++        lint: z.string().min(1).max(300),
++        typecheck: z.string().min(1).max(300),
++        test: z.string().min(1).max(300),
++        boundaryCheck: z.string().min(1).max(300)
++      }),
++      selectionRationale: z.string().min(1).max(1000)
++    })
++    .optional(),
++  checklistItems: z.array(
++    z.object({
++      stepId: NonEmptyIdSchema,
++      order: z.number().int().positive(),
++      title: z.string().min(1).max(300),
++      instructions: z.string().min(1).max(2000),
++      onboardingGuideSection: z.string().min(1).max(300),
++      verificationExpectation: z.string().min(1).max(1000),
++      executionOwner: z.literal('operator-manual-outside-studio'),
++      executableInSdlcGraph: z.literal(false)
++    })
++  ),
++  evidenceLimitations: z.string().min(1).max(2000)
++});
++
++export const FoundationWorkPlanDtoSchema = z.object({
++  operatorPreAdmissionGate: z.object({
++    checklistStepIds: z.array(NonEmptyIdSchema),
++    executableInSdlcGraph: z.literal(false),
++    note: z.string().min(1).max(1000)
++  }),
++  executableFoundationStories: z.array(
++    z.object({
++      storyKey: NonEmptyIdSchema,
++      title: z.string().min(1).max(300),
++      intent: z.string().min(1).max(2000),
++      boundedContextKey: NonEmptyIdSchema,
++      layerScope: z.array(FoundationLayerKindSchema),
++      prerequisites: z.array(NonEmptyIdSchema),
++      requiredPolicyRuleKeys: z.array(NonEmptyIdSchema),
++      requiredInvariantIds: z.array(NonEmptyIdSchema),
++      acceptanceCriteriaSeeds: z.array(z.string().min(1).max(1000)),
++      postSeedOnly: z.literal(true)
++    })
++  )
++});
++
++export const EpicArchitectureFoundationRevisionDtoSchema = z
++  .object({
++    id: NonEmptyIdSchema,
++    foundationId: NonEmptyIdSchema,
++    productId: NonEmptyIdSchema,
++    initiativeId: NonEmptyIdSchema,
++    candidateId: NonEmptyIdSchema,
++    revisionNumber: z.number().int().positive(),
++    supersedesRevisionId: NonEmptyIdSchema.optional(),
++    supersededByRevisionId: NonEmptyIdSchema.optional(),
++    status: ArchitectureFoundationStatusSchema,
++    authorityClassification: ArchitectureFoundationAuthorityClassificationSchema,
++    planningMode: ArchitectureFoundationPlanningModeSchema,
++    modelingProfile: ArchitectureFoundationModelingProfileSchema,
++    pinnedInputs: FoundationPinnedInputsDtoSchema,
++    rationaleSummary: z.string().min(1).max(4000),
++    modelingSizingRationale: z.string().min(1).max(4000),
++    technologyChoices: z.array(FoundationTechnologyChoiceDtoSchema),
++    ubiquitousLanguage: z.array(UbiquitousLanguageEntryDtoSchema),
++    boundedContexts: z.array(BoundedContextSpecDtoSchema),
++    interactionContracts: z.array(ContextInteractionContractDtoSchema),
++    domainModel: DomainModelSpecDtoSchema,
++    layerArchitecture: LayerArchitectureSpecDtoSchema,
++    testStrategy: TestStrategySpecDtoSchema,
++    adrDrafts: z.array(AdrDraftSpecDtoSchema),
++    brownfieldDelta: BrownfieldDeltaSpecDtoSchema.optional(),
++    bootstrapSpecification: BootstrapSpecificationDtoSchema,
++    foundationWorkPlan: FoundationWorkPlanDtoSchema,
++    staleReasons: z.array(z.string().min(1).max(1000)).optional(),
++    approvalRecord: EpicArchitectureFoundationApprovalRecordDtoSchema.optional(),
++    foundationInputDigest: Sha256DtoSchema,
++    domainModelDigest: Sha256DtoSchema,
++    adrBundleDigest: Sha256DtoSchema,
++    bootstrapSpecDigest: Sha256DtoSchema,
++    foundationContentDigest: Sha256DtoSchema,
++    createdBy: NonEmptyIdSchema,
++    createdAt: InstantDtoSchema
++  })
++  .superRefine((val, ctx) => {
++    if (val.status === 'APPROVED') {
++      if (!val.approvalRecord || val.authorityClassification !== 'founder-approved-foundation') {
++        ctx.addIssue({
++          code: z.ZodIssueCode.custom,
++          message:
++            "APPROVED foundation requires human approvalRecord and 'founder-approved-foundation' authorityClassification"
++        });
++      }
++    } else if (
++      val.status === 'DRAFT' ||
++      val.status === 'PENDING_DECISIONS' ||
++      val.status === 'READY_FOR_APPROVAL'
++    ) {
++      if (val.approvalRecord !== undefined) {
++        ctx.addIssue({
++          code: z.ZodIssueCode.custom,
++          message: `status '${val.status}' must not carry approvalRecord`
++        });
++      }
++    }
++  });
++
++export const ArchitectureFoundationStalenessReportDtoSchema = z.object({
++  isStale: z.boolean(),
++  reasons: z.array(
++    z.object({
++      code: z.enum([
++        'POLICY_REVISION_CHANGED',
++        'POLICY_EXCEPTIONS_CHANGED',
++        'BASELINE_CHANGED',
++        'BEHAVIORAL_SPEC_CHANGED',
++        'REPOSITORY_SNAPSHOT_CHANGED',
++        'SEED_EVIDENCE_CHANGED',
++        'DECISION_REVISIONS_CHANGED'
++      ]),
++      message: z.string().min(1).max(1000),
++      refId: NonEmptyIdSchema.optional()
++    })
++  )
++});
++
++export const ArchitectureFoundationReadinessReportDtoSchema = z.object({
++  isReadyForApproval: z.boolean(),
++  blockers: z.array(z.string().min(1).max(1000))
++});
++
++export const GreenfieldSeedGateOutcomeDtoSchema = z.object({
++  command: z.string().trim().min(1).max(500),
++  passed: z.boolean(),
++  executedAt: InstantDtoSchema,
++  summary: z.string().trim().min(1).max(1000)
++});
++
++export const GreenfieldSeedEvidenceDtoSchema = z.object({
++  id: NonEmptyIdSchema,
++  productId: NonEmptyIdSchema,
++  initiativeId: NonEmptyIdSchema,
++  candidateId: NonEmptyIdSchema,
++  observedFacts: z.object({
++    repositoryId: NonEmptyIdSchema,
++    repositorySlug: z.string().min(1).max(200),
++    repositorySnapshotId: NonEmptyIdSchema,
++    commitSha: Sha1DtoSchema,
++    manifestDigest: Sha256DtoSchema,
++    observedFiles: z.array(z.string().min(1).max(500)),
++    observedLockfilePresent: z.boolean(),
++    observedTestFilePresent: z.boolean(),
++    observedBoundaryConfigPresent: z.boolean()
++  }),
++  gateRunEvidence: z.object({
++    build: GreenfieldSeedGateOutcomeDtoSchema,
++    lint: GreenfieldSeedGateOutcomeDtoSchema,
++    typecheck: GreenfieldSeedGateOutcomeDtoSchema,
++    test: GreenfieldSeedGateOutcomeDtoSchema.extend({
++      executedTestCount: z.number().int().nonnegative()
++    }),
++    boundaryCheck: GreenfieldSeedGateOutcomeDtoSchema,
++    boundaryViolationSmokeTest: z.object({
++      deliberateViolationCommand: z.string().trim().min(1).max(500),
++      deliberateViolationFailedAsExpected: z.boolean(),
++      restoredSeedPassed: z.boolean(),
++      summary: z.string().trim().min(1).max(1000)
++    })
++  }),
++  operatorAttestation: z.object({
++    attestedBy: NonEmptyIdSchema,
++    actorType: z.literal('human'),
++    attestedAt: InstantDtoSchema,
++    ciWorkflowConfigured: z.boolean(),
++    ciRequiredCheckName: z.string().min(1).max(200),
++    branchProtectionConfigured: z.boolean(),
++    requiredSdlcLabelsPresent: z.boolean(),
++    cleanWorkingTreeVerified: z.boolean(),
++    repositoryRegisteredInSdlc: z.boolean(),
++    notes: z.string().max(1000).optional()
++  }),
++  evidenceLimitations: z.string().min(1).max(2000),
++  seedEvidenceDigest: Sha256DtoSchema,
++  recordedAt: InstantDtoSchema
++});
++
++export const CompileEpicArchitectureFoundationRequestDtoSchema = z.object({
++  forceRecompile: z.boolean().optional()
++});
++
++export const CompileEpicArchitectureFoundationResponseDtoSchema = z.object({
++  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
++  readiness: ArchitectureFoundationReadinessReportDtoSchema,
++  staleness: ArchitectureFoundationStalenessReportDtoSchema,
++  reusedExisting: z.boolean(),
++  newFindingsCount: z.number().int().nonnegative(),
++  newProposalsCount: z.number().int().nonnegative()
++});
++
++export const ApproveEpicArchitectureFoundationRequestDtoSchema = z.object({
++  rationale: z.string().trim().min(1).max(2000)
++});
++
++export const ApproveEpicArchitectureFoundationResponseDtoSchema = z.object({
++  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
++  readiness: ArchitectureFoundationReadinessReportDtoSchema,
++  staleness: ArchitectureFoundationStalenessReportDtoSchema,
++  candidate: EpicCompilationCandidateDtoSchema.optional()
++});
++
++export const GetEpicArchitectureFoundationResponseDtoSchema = z.object({
++  latestRevision: EpicArchitectureFoundationRevisionDtoSchema.optional(),
++  revisions: z.array(EpicArchitectureFoundationRevisionDtoSchema),
++  readiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
++  staleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
++  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
++});
++
++export const ArchitectureFoundationExportBundleDtoSchema = z.object({
++  isPlanningOnly: z.boolean(),
++  watermark: z.string().min(1),
++  files: z.array(
++    z.object({
++      path: z.string().min(1),
++      content: z.string()
++    })
++  )
++});
++
++export const RecordGreenfieldSeedEvidenceRequestDtoSchema = z.object({
++  repositoryId: NonEmptyIdSchema,
++  gateRunEvidence: GreenfieldSeedEvidenceDtoSchema.shape.gateRunEvidence,
++  ciWorkflowConfigured: z.boolean(),
++  ciRequiredCheckName: z.string().trim().min(1).max(200),
++  branchProtectionConfigured: z.boolean(),
++  requiredSdlcLabelsPresent: z.boolean(),
++  cleanWorkingTreeVerified: z.boolean(),
++  repositoryRegisteredInSdlc: z.boolean(),
++  notes: z.string().trim().max(1000).optional(),
++  evidenceLimitations: z.string().trim().min(1).max(2000).optional()
++});
++
++export const RecordGreenfieldSeedEvidenceResponseDtoSchema = z.object({
++  seedEvidence: GreenfieldSeedEvidenceDtoSchema,
++  candidate: EpicCompilationCandidateDtoSchema
++});
++
+ export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
+   candidate: EpicCompilationCandidateDtoSchema,
+   job: BackgroundJobDtoSchema,
+@@ -527,5 +1090,9 @@ export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
+   invalidatedStages: z.array(EpicCompilationStageKeySchema).optional(),
+   latestBehavioralSpec: EpicBehavioralSpecRevisionDtoSchema.optional(),
+   behavioralSpecReadiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
+-  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
++  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional(),
++  latestArchitectureFoundation: EpicArchitectureFoundationRevisionDtoSchema.optional(),
++  architectureFoundationReadiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
++  architectureFoundationStaleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
++  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
  });
- 
- export const CompiledRequirementsResponseDtoSchema = z
-diff --git a/packages/domain/src/requirements/CandidateFinding.ts b/packages/domain/src/requirements/CandidateFinding.ts
-index ce78601..71b77a4 100644
---- a/packages/domain/src/requirements/CandidateFinding.ts
-+++ b/packages/domain/src/requirements/CandidateFinding.ts
-@@ -13,7 +13,12 @@ export const FINDING_TYPES = [
-   'temporal-ambiguity',
-   'data-boundary-ambiguity',
-   'unsupported-assumption',
--  'subjective-normative-language'
-+  'subjective-normative-language',
-+  'capability-overlap',
-+  'integration-gap',
-+  'nfr-gap',
-+  'design-conflict',
-+  'design-interaction-ambiguity'
- ] as const;
- 
- export type FindingType = (typeof FINDING_TYPES)[number];
-@@ -22,7 +27,8 @@ export const FINDING_DISPOSITIONS = [
-   'OPEN',
-   'RESOLVED',
-   'DISMISSED_FALSE_POSITIVE',
--  'ACCEPTED_RISK'
-+  'ACCEPTED_RISK',
-+  'SUPERSEDED'
+diff --git a/packages/contracts/src/http/errors.ts b/packages/contracts/src/http/errors.ts
+index 40d2676..46092e6 100644
+--- a/packages/contracts/src/http/errors.ts
++++ b/packages/contracts/src/http/errors.ts
+@@ -152,6 +152,11 @@ export const API_ERROR_CODES = [
+   'EPIC_BEHAVIORAL_SPEC_VALIDATION_ERROR',
+   'EPIC_BEHAVIORAL_SPEC_APPROVAL_BLOCKED',
+   'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION',
++  'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
++  'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR',
++  'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
++  'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION',
++  'INVALID_GREENFIELD_SEED_EVIDENCE',
+   'ARCHITECTURE_POLICY_NOT_FOUND',
+   'ARCHITECTURE_POLICY_REVISION_NOT_FOUND',
+   'ARCHITECTURE_POLICY_EXCEPTION_NOT_FOUND',
+diff --git a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
+index 1d5f087..a74e3c7 100644
+--- a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
++++ b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
+@@ -33,7 +33,12 @@ export const EPIC_COMPILATION_BLOCKER_CODES = [
+   'STALE_ARCHITECTURE_POLICY',
+   'ARCHITECTURE_POLICY_CONFLICT',
+   'INVALID_OR_STALE_POLICY_EXCEPTION',
+-  'INAPPLICABLE_ARCHITECTURE_POLICY'
++  'INAPPLICABLE_ARCHITECTURE_POLICY',
++  'ARCHITECTURE_FOUNDATION_MISSING',
++  'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
++  'ARCHITECTURE_FOUNDATION_STALE',
++  'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
++  'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
  ] as const;
+ export type EpicCompilationBlockerCode = (typeof EPIC_COMPILATION_BLOCKER_CODES)[number];
  
- export type FindingDisposition = (typeof FINDING_DISPOSITIONS)[number];
-@@ -31,6 +37,22 @@ export const DISCOVERED_BY = ['model', 'heuristic', 'artifact-validation', 'huma
- 
- export type DiscoveredBy = (typeof DISCOVERED_BY)[number];
- 
-+export const FINDING_SEVERITIES = ['blocker', 'advisory'] as const;
-+
-+export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
-+
-+export const FINDING_ANALYSIS_SOURCES = [
-+  'deterministic',
-+  'independent-model',
-+  'compilation-model',
-+  'human'
-+] as const;
-+
-+export type FindingAnalysisSource = (typeof FINDING_ANALYSIS_SOURCES)[number];
-+
-+const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
-+const MAX_IMPACT_LENGTH = 2000;
-+
- export interface CandidateFinding {
-   readonly id: FindingId;
-   readonly type: FindingType;
-@@ -43,6 +65,19 @@ export interface CandidateFinding {
-   readonly baselineId?: RequirementsBaselineId;
-   readonly originatingProjectionId?: string;
-   readonly scope?: InitiativeScope;
-+  readonly severity?: FindingSeverity;
-+  readonly impact?: string;
-+  readonly missingEvidence?: readonly string[];
-+  readonly stableKey?: string;
-+  readonly inputDigest?: string;
-+  readonly priorityRank?: number;
-+  readonly analysisSource?: FindingAnalysisSource;
-+  readonly supersedesFindingId?: FindingId;
-+  readonly supersededByFindingId?: FindingId;
-+}
-+
-+export function isBlockingCandidateFinding(finding: CandidateFinding): boolean {
-+  return finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker';
+@@ -93,6 +98,19 @@ export interface EvaluateEpicCompilationReadinessInput {
+     readonly exceptionMessages?: readonly string[];
+     readonly inapplicableMessages?: readonly string[];
+   };
++  readonly architectureFoundationState?: {
++    readonly exists: boolean;
++    readonly isApproved: boolean;
++    readonly isStale: boolean;
++    readonly staleReasons?: readonly string[];
++    readonly openConflictsCount?: number;
++    readonly readinessBlockerMessages?: readonly string[];
++  };
++  readonly greenfieldSeedState?: {
++    readonly required: boolean;
++    readonly isVerified: boolean;
++    readonly reason?: string;
++  };
+   readonly evaluatedAt: Instant;
  }
  
- export function createCandidateFinding(params: {
-@@ -57,6 +92,15 @@ export function createCandidateFinding(params: {
-   baselineId?: RequirementsBaselineId;
-   originatingProjectionId?: string;
-   scope?: InitiativeScope;
-+  severity?: FindingSeverity;
-+  impact?: string;
-+  missingEvidence?: readonly string[];
-+  stableKey?: string;
-+  inputDigest?: string;
-+  priorityRank?: number;
-+  analysisSource?: FindingAnalysisSource;
-+  supersedesFindingId?: FindingId;
-+  supersededByFindingId?: FindingId;
- }): CandidateFinding {
-   if (!FINDING_TYPES.includes(params.type)) {
-     throw new DomainError(`Invalid FindingType: '${String(params.type)}'`);
-@@ -77,6 +121,54 @@ export function createCandidateFinding(params: {
+@@ -397,8 +415,69 @@ export function evaluateEpicCompilationReadiness(
      }
    }
  
-+  if (params.severity !== undefined && !FINDING_SEVERITIES.includes(params.severity)) {
-+    throw new DomainError(`Invalid FindingSeverity: '${String(params.severity)}'`);
-+  }
-+
-+  if (
-+    params.analysisSource !== undefined &&
-+    !FINDING_ANALYSIS_SOURCES.includes(params.analysisSource)
-+  ) {
-+    throw new DomainError(`Invalid FindingAnalysisSource: '${String(params.analysisSource)}'`);
-+  }
-+
-+  if (params.stableKey !== undefined && !SHA256_HEX_REGEX.test(params.stableKey)) {
-+    throw new DomainError(`Invalid stableKey: must be a 64-character lowercase hex SHA-256 digest`);
++  // 9. Architecture foundation specification readiness & staleness
++  if (input.architectureFoundationState) {
++    const foundationState = input.architectureFoundationState;
++    if (!foundationState.exists) {
++      blockers.push(
++        Object.freeze({
++          code: 'ARCHITECTURE_FOUNDATION_MISSING',
++          message: 'Architecture foundation specification has not been compiled'
++        })
++      );
++    } else {
++      if (foundationState.isStale) {
++        blockers.push(
++          Object.freeze({
++            code: 'ARCHITECTURE_FOUNDATION_STALE',
++            message:
++              foundationState.staleReasons && foundationState.staleReasons.length > 0
++                ? `Architecture foundation is stale: ${foundationState.staleReasons.join('; ')}`
++                : 'Architecture foundation is stale and requires recompilation'
++          })
++        );
++      }
++      if ((foundationState.openConflictsCount ?? 0) > 0) {
++        blockers.push(
++          Object.freeze({
++            code: 'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
++            message: `Architecture foundation has ${foundationState.openConflictsCount} unresolved material conflict(s)`
++          })
++        );
++      }
++      if (!foundationState.isApproved) {
++        const detail =
++          foundationState.readinessBlockerMessages &&
++          foundationState.readinessBlockerMessages.length > 0
++            ? `: ${foundationState.readinessBlockerMessages.join('; ')}`
++            : '';
++        blockers.push(
++          Object.freeze({
++            code: 'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
++            message: `Architecture foundation specification is not approved${detail}`
++          })
++        );
++      }
++    }
 +  }
 +
-+  if (params.inputDigest !== undefined && !SHA256_HEX_REGEX.test(params.inputDigest)) {
-+    throw new DomainError(
-+      `Invalid inputDigest: must be a 64-character lowercase hex SHA-256 digest`
++  // 10. Greenfield seed evidence verification for seeded targets
++  if (input.greenfieldSeedState?.required && !input.greenfieldSeedState.isVerified) {
++    blockers.push(
++      Object.freeze({
++        code: 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
++        message:
++          input.greenfieldSeedState.reason ??
++          'Greenfield repository seed evidence is missing, stale, or unverified'
++      })
 +    );
 +  }
 +
-+  if (
-+    params.priorityRank !== undefined &&
-+    (!Number.isInteger(params.priorityRank) || params.priorityRank < 1)
-+  ) {
-+    throw new DomainError(`Invalid priorityRank: must be an integer >= 1`);
-+  }
+   for (const b of blockers) {
+-    if (b.code !== 'UNSEEDED_GREENFIELD_TARGET') {
++    if (
++      b.code !== 'UNSEEDED_GREENFIELD_TARGET' &&
++      b.code !== 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
++    ) {
+       hasNonGreenfieldHardBlocker = true;
+       break;
+     }
+diff --git a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
+index df9cf9a..2c6a46c 100644
+--- a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
++++ b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
+@@ -4,6 +4,9 @@ import type { RegisteredRepositoryId, RepositorySnapshotId } from '../product/id
+ import { createRegisteredRepositoryId, createRepositorySnapshotId } from '../product/ids.js';
+ import type { RegisteredRepository } from '../product/RegisteredRepository.js';
+ import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
++import type { ArchitectureTargetMode } from '../architecture-policy/ArchitecturePolicy.js';
++import type { GreenfieldSeedEvidenceId } from './ids.js';
++import { createGreenfieldSeedEvidenceId } from './ids.js';
+ import { InvalidEpicCompilationTargetError } from './errors.js';
+ 
+ const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
+@@ -30,7 +33,24 @@ export const GREENFIELD_TARGET_STATUSES = [
+ ] as const;
+ export type GreenfieldTargetStatus = (typeof GREENFIELD_TARGET_STATUSES)[number];
+ 
++export const EPIC_ARCHITECTURE_ORIGINS = ['brownfield', 'greenfield-seeded'] as const;
++export type EpicArchitectureOrigin = (typeof EPIC_ARCHITECTURE_ORIGINS)[number];
++
+ export interface GreenfieldSeedEvidenceRef {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
++  readonly seedEvidenceDigest: string;
++  readonly repositoryId: RegisteredRepositoryId;
++  readonly repositorySnapshotId: RepositorySnapshotId;
++  readonly commitSha: string;
++  readonly manifestDigest: string;
++  readonly attestedBy: ActorId;
++  readonly attestedAt: Instant;
++  readonly verificationSummary: string;
++}
 +
-+  if (params.supersedesFindingId !== undefined && params.supersedesFindingId === params.id) {
-+    throw new DomainError(`Finding '${params.id}' cannot supersede itself`);
-+  }
++export interface VerifiedGreenfieldSeedEvidenceRef {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
++  readonly seedEvidenceDigest: string;
+   readonly repositoryId: RegisteredRepositoryId;
+   readonly repositorySnapshotId: RepositorySnapshotId;
+   readonly commitSha: string;
+@@ -43,12 +63,14 @@ export interface GreenfieldSeedEvidenceRef {
+ export type RegisteredExecutionTarget = {
+   readonly mode: 'registered-execution';
+   readonly targetStatus: RegisteredTargetStatus;
++  readonly architectureOrigin?: EpicArchitectureOrigin;
+   readonly repositoryId: RegisteredRepositoryId;
+   readonly repositorySlug: string;
+   readonly branch?: string;
+   readonly commitSha?: string;
+   readonly repositorySnapshotId?: RepositorySnapshotId;
+   readonly repositorySnapshotManifestDigest?: string;
++  readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef;
+   readonly blockingReason?: string;
+ };
+ 
+@@ -91,6 +113,8 @@ export function validateProspectiveRepositorySlug(slug: string): string {
+ }
+ 
+ export function createGreenfieldSeedEvidenceRef(input: {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
++  readonly seedEvidenceDigest: string;
+   readonly repositoryId: RegisteredRepositoryId | string;
+   readonly repositorySnapshotId: RepositorySnapshotId | string;
+   readonly commitSha: string;
+@@ -111,6 +135,11 @@ export function createGreenfieldSeedEvidenceRef(input: {
+     );
+   }
+   return Object.freeze({
++    seedEvidenceId: createGreenfieldSeedEvidenceId(input.seedEvidenceId),
++    seedEvidenceDigest: assertSha256(
++      input.seedEvidenceDigest,
++      'seedEvidenceRef.seedEvidenceDigest'
++    ),
+     repositoryId: createRegisteredRepositoryId(input.repositoryId),
+     repositorySnapshotId: createRepositorySnapshotId(input.repositorySnapshotId),
+     commitSha: assertSha1(input.commitSha, 'seedEvidenceRef.commitSha'),
+@@ -121,6 +150,32 @@ export function createGreenfieldSeedEvidenceRef(input: {
+   });
+ }
+ 
++export function createVerifiedGreenfieldSeedEvidenceRef(input: {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
++  readonly seedEvidenceDigest: string;
++  readonly repositoryId: RegisteredRepositoryId | string;
++  readonly repositorySnapshotId: RepositorySnapshotId | string;
++  readonly commitSha: string;
++  readonly manifestDigest: string;
++  readonly attestedBy: ActorId | string;
++  readonly attestedAt: Instant;
++  readonly verificationSummary: string;
++}): VerifiedGreenfieldSeedEvidenceRef {
++  return createGreenfieldSeedEvidenceRef(input);
++}
 +
-+  if (params.supersededByFindingId !== undefined && params.supersededByFindingId === params.id) {
-+    throw new DomainError(`Finding '${params.id}' cannot be superseded by itself`);
++/**
++ * Returns the architecture target mode ('greenfield' | 'brownfield') for policy
++ * applicability and planning mode selection, preserving 'greenfield' across
++ * transition from planning-only to greenfield-seeded registered execution.
++ */
++export function getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode {
++  if (target.mode === 'greenfield-planning-only') {
++    return 'greenfield';
 +  }
++  return target.architectureOrigin === 'greenfield-seeded' ? 'greenfield' : 'brownfield';
++}
 +
-+  if (disposition === 'SUPERSEDED' && params.supersededByFindingId === undefined) {
-+    throw new DomainError(
-+      `Finding '${params.id}' with disposition 'SUPERSEDED' requires supersededByFindingId`
-+    );
-+  }
+ /**
+  * Validates and freezes an EpicCompilationTarget, enforcing strict separation
+  * between registered execution targets and greenfield planning-only targets.
+@@ -133,6 +188,31 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
+       throw new InvalidEpicCompilationTargetError('repositorySlug must be non-empty');
+     }
+ 
++    const architectureOrigin = target.architectureOrigin;
++    if (
++      architectureOrigin !== undefined &&
++      !EPIC_ARCHITECTURE_ORIGINS.includes(architectureOrigin)
++    ) {
++      throw new InvalidEpicCompilationTargetError(
++        `Invalid architectureOrigin '${String(architectureOrigin)}'`
++      );
++    }
 +
-+  if (disposition !== 'SUPERSEDED' && params.supersededByFindingId !== undefined) {
-+    throw new DomainError(
-+      `Finding '${params.id}' with disposition '${disposition}' cannot set supersededByFindingId`
-+    );
-+  }
++    if (architectureOrigin === 'greenfield-seeded' && !target.verifiedSeedEvidenceRef) {
++      throw new InvalidEpicCompilationTargetError(
++        "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
++      );
++    }
++    if (architectureOrigin !== 'greenfield-seeded' && target.verifiedSeedEvidenceRef !== undefined) {
++      throw new InvalidEpicCompilationTargetError(
++        "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
++      );
++    }
 +
-   const affectedRequirementRevisions = params.affectedRequirementRevisions
-     ? Object.freeze([...params.affectedRequirementRevisions])
-     : Object.freeze([]);
-@@ -99,6 +191,25 @@ export function createCandidateFinding(params: {
-         ? params.rationale.trim()
-         : undefined;
- 
-+  const trimmedImpact =
-+    params.impact !== undefined && params.impact.trim().length > 0
-+      ? params.impact.trim()
++    const verifiedSeedEvidenceRef = target.verifiedSeedEvidenceRef
++      ? createVerifiedGreenfieldSeedEvidenceRef(target.verifiedSeedEvidenceRef)
 +      : undefined;
-+  if (trimmedImpact !== undefined && trimmedImpact.length > MAX_IMPACT_LENGTH) {
-+    throw new DomainError(
-+      `Finding impact exceeds maximum length of ${MAX_IMPACT_LENGTH} characters`
-+    );
-+  }
 +
-+  const missingEvidence =
-+    params.missingEvidence !== undefined
-+      ? Object.freeze(
-+          params.missingEvidence
-+            .map((item) => item.trim())
-+            .filter((item) => item.length > 0)
-+        )
-+      : undefined;
+     if (target.targetStatus === 'pinned-verified') {
+       if (
+         !target.commitSha ||
+@@ -143,24 +223,44 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
+           'pinned-verified registered-execution target requires commitSha, repositorySnapshotId, and repositorySnapshotManifestDigest'
+         );
+       }
++      const commitSha = assertSha1(target.commitSha, 'commitSha');
++      const repositorySnapshotId = createRepositorySnapshotId(target.repositorySnapshotId);
++      const repositorySnapshotManifestDigest = assertSha256(
++        target.repositorySnapshotManifestDigest,
++        'repositorySnapshotManifestDigest'
++      );
++
++      if (verifiedSeedEvidenceRef) {
++        if (
++          verifiedSeedEvidenceRef.repositoryId !== repositoryId ||
++          verifiedSeedEvidenceRef.repositorySnapshotId !== repositorySnapshotId ||
++          verifiedSeedEvidenceRef.commitSha !== commitSha ||
++          verifiedSeedEvidenceRef.manifestDigest !== repositorySnapshotManifestDigest
++        ) {
++          throw new InvalidEpicCompilationTargetError(
++            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
++          );
++        }
++      }
 +
-   const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
+       return Object.freeze({
+         mode: 'registered-execution',
+         targetStatus: 'pinned-verified',
++        ...(architectureOrigin ? { architectureOrigin } : {}),
+         repositoryId,
+         repositorySlug,
+         ...(target.branch ? { branch: target.branch.trim() } : {}),
+-        commitSha: assertSha1(target.commitSha, 'commitSha'),
+-        repositorySnapshotId: createRepositorySnapshotId(target.repositorySnapshotId),
+-        repositorySnapshotManifestDigest: assertSha256(
+-          target.repositorySnapshotManifestDigest,
+-          'repositorySnapshotManifestDigest'
+-        )
++        commitSha,
++        repositorySnapshotId,
++        repositorySnapshotManifestDigest,
++        ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {})
+       });
+     }
  
-   return Object.freeze({
-@@ -114,15 +225,54 @@ export function createCandidateFinding(params: {
-     ...(params.originatingProjectionId !== undefined
-       ? { originatingProjectionId: params.originatingProjectionId }
-       : {}),
--    ...(scope !== undefined ? { scope } : {})
-+    ...(scope !== undefined ? { scope } : {}),
-+    ...(params.severity !== undefined ? { severity: params.severity } : {}),
-+    ...(trimmedImpact !== undefined ? { impact: trimmedImpact } : {}),
-+    ...(missingEvidence !== undefined ? { missingEvidence } : {}),
-+    ...(params.stableKey !== undefined ? { stableKey: params.stableKey } : {}),
-+    ...(params.inputDigest !== undefined ? { inputDigest: params.inputDigest } : {}),
-+    ...(params.priorityRank !== undefined ? { priorityRank: params.priorityRank } : {}),
-+    ...(params.analysisSource !== undefined ? { analysisSource: params.analysisSource } : {}),
-+    ...(params.supersedesFindingId !== undefined
-+      ? { supersedesFindingId: params.supersedesFindingId }
-+      : {}),
-+    ...(params.supersededByFindingId !== undefined
-+      ? { supersededByFindingId: params.supersededByFindingId }
-+      : {})
-   });
+     return Object.freeze({
+       mode: 'registered-execution',
+       targetStatus: target.targetStatus,
++      ...(architectureOrigin ? { architectureOrigin } : {}),
+       repositoryId,
+       repositorySlug,
+       ...(target.branch ? { branch: target.branch.trim() } : {}),
+@@ -176,6 +276,7 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
+             )
+           }
+         : {}),
++      ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {}),
+       ...(target.blockingReason ? { blockingReason: target.blockingReason.trim() } : {})
+     });
+   }
+diff --git a/packages/domain/src/epic-compilation/errors.ts b/packages/domain/src/epic-compilation/errors.ts
+index 69478b0..3664d8f 100644
+--- a/packages/domain/src/epic-compilation/errors.ts
++++ b/packages/domain/src/epic-compilation/errors.ts
+@@ -71,3 +71,44 @@ export class EpicBehavioralSpecAuthorityViolationError extends DomainError {
+     super(message);
+   }
  }
- 
-+function preserveMetadata(finding: CandidateFinding) {
-+  return {
-+    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
-+    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
-+    ...(finding.originatingProjectionId !== undefined
-+      ? { originatingProjectionId: finding.originatingProjectionId }
-+      : {}),
-+    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
-+    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
-+    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
-+    ...(finding.missingEvidence !== undefined ? { missingEvidence: finding.missingEvidence } : {}),
-+    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
-+    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
-+    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
-+    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
-+    ...(finding.supersedesFindingId !== undefined
-+      ? { supersedesFindingId: finding.supersedesFindingId }
-+      : {})
-+  };
-+}
 +
- function transitionDisposition(
-   finding: CandidateFinding,
--  newDisposition: FindingDisposition,
-+  newDisposition: Exclude<FindingDisposition, 'OPEN' | 'SUPERSEDED'>,
-   rationale: string
- ): CandidateFinding {
-+  if (finding.disposition === 'SUPERSEDED') {
-+    throw new DomainError(
-+      `Cannot transition SUPERSEDED finding '${finding.id}' to '${newDisposition}'`
++export class EpicArchitectureFoundationNotFoundError extends DomainError {
++  constructor(
++    public readonly identifier: string,
++    public readonly productId?: string
++  ) {
++    super(
++      `Epic architecture foundation '${identifier}' not found` +
++        (productId ? ` in product '${productId}'` : '')
 +    );
 +  }
-   if (typeof rationale !== 'string' || rationale.trim().length === 0) {
-     throw new FindingRationaleRequiredError(newDisposition);
-   }
-@@ -135,12 +285,7 @@ function transitionDisposition(
-     discoveredBy: finding.discoveredBy,
-     disposition: newDisposition,
-     rationale: rationale.trim(),
--    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
--    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
--    ...(finding.originatingProjectionId !== undefined
--      ? { originatingProjectionId: finding.originatingProjectionId }
--      : {}),
--    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
-+    ...preserveMetadata(finding)
-   });
- }
- 
-@@ -159,7 +304,43 @@ export function acceptRisk(finding: CandidateFinding, rationale: string): Candid
-   return transitionDisposition(finding, 'ACCEPTED_RISK', rationale);
- }
- 
-+export function supersedeFinding(
-+  finding: CandidateFinding,
-+  supersededByFindingId: FindingId,
-+  rationale: string
-+): CandidateFinding {
-+  if (finding.disposition !== 'OPEN') {
-+    throw new DomainError(
-+      `Cannot supersede finding '${finding.id}' with disposition '${finding.disposition}'; only OPEN findings can be superseded`
++}
++
++export class EpicArchitectureFoundationValidationError extends DomainError {
++  constructor(message: string) {
++    super(message);
++  }
++}
++
++export class EpicArchitectureFoundationApprovalBlockedError extends DomainError {
++  constructor(
++    public readonly foundationRevisionId: string,
++    public readonly reasons: readonly string[]
++  ) {
++    super(
++      `Epic architecture foundation '${foundationRevisionId}' cannot be approved: ${reasons.join('; ')}`
 +    );
 +  }
-+  if (supersededByFindingId === finding.id) {
-+    throw new DomainError(`Finding '${finding.id}' cannot be superseded by itself`);
++}
++
++export class EpicArchitectureFoundationAuthorityViolationError extends DomainError {
++  constructor(message: string) {
++    super(message);
 +  }
-+  if (typeof rationale !== 'string' || rationale.trim().length === 0) {
-+    throw new FindingRationaleRequiredError('SUPERSEDED');
++}
++
++export class InvalidGreenfieldSeedEvidenceError extends DomainError {
++  constructor(message: string) {
++    super(message);
 +  }
++}
+diff --git a/packages/domain/src/epic-compilation/ids.ts b/packages/domain/src/epic-compilation/ids.ts
+index b510190..a2a4f69 100644
+--- a/packages/domain/src/epic-compilation/ids.ts
++++ b/packages/domain/src/epic-compilation/ids.ts
+@@ -12,6 +12,15 @@ export type EpicBehavioralSpecId = string & {
+ export type EpicBehavioralSpecRevisionId = string & {
+   readonly __brand: 'EpicBehavioralSpecRevisionId';
+ };
++export type EpicArchitectureFoundationId = string & {
++  readonly __brand: 'EpicArchitectureFoundationId';
++};
++export type EpicArchitectureFoundationRevisionId = string & {
++  readonly __brand: 'EpicArchitectureFoundationRevisionId';
++};
++export type GreenfieldSeedEvidenceId = string & {
++  readonly __brand: 'GreenfieldSeedEvidenceId';
++};
+ 
+ // eslint-disable-next-line no-control-regex
+ const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
+@@ -51,3 +60,26 @@ export function createEpicBehavioralSpecRevisionId(value: string): EpicBehaviora
+     'EpicBehavioralSpecRevisionId'
+   ) as EpicBehavioralSpecRevisionId;
+ }
 +
-+  return Object.freeze({
-+    id: finding.id,
-+    type: finding.type,
-+    affectedRequirementRevisions: finding.affectedRequirementRevisions,
-+    evidence: finding.evidence,
-+    discoveredBy: finding.discoveredBy,
-+    disposition: 'SUPERSEDED',
-+    rationale: rationale.trim(),
-+    ...preserveMetadata(finding),
-+    supersededByFindingId
-+  });
++export function createEpicArchitectureFoundationId(value: string): EpicArchitectureFoundationId {
++  return assertValidEpicCompilationId(
++    value,
++    'EpicArchitectureFoundationId'
++  ) as EpicArchitectureFoundationId;
 +}
 +
- export function reopenFinding(finding: CandidateFinding, rationale?: string): CandidateFinding {
-+  if (finding.disposition === 'SUPERSEDED') {
-+    throw new DomainError(
-+      `Cannot reopen SUPERSEDED finding '${finding.id}'; act on its successor finding instead`
-+    );
-+  }
++export function createEpicArchitectureFoundationRevisionId(
++  value: string
++): EpicArchitectureFoundationRevisionId {
++  return assertValidEpicCompilationId(
++    value,
++    'EpicArchitectureFoundationRevisionId'
++  ) as EpicArchitectureFoundationRevisionId;
++}
 +
-   return Object.freeze({
-     id: finding.id,
-     type: finding.type,
-@@ -170,11 +351,6 @@ export function reopenFinding(finding: CandidateFinding, rationale?: string): Ca
-     ...(rationale !== undefined && rationale.trim().length > 0
-       ? { rationale: rationale.trim() }
-       : {}),
--    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
--    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
--    ...(finding.originatingProjectionId !== undefined
--      ? { originatingProjectionId: finding.originatingProjectionId }
--      : {}),
--    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
-+    ...preserveMetadata(finding)
-   });
- }
-diff --git a/packages/domain/src/requirements/StoryReadiness.ts b/packages/domain/src/requirements/StoryReadiness.ts
-index 58af354..609e6c7 100644
---- a/packages/domain/src/requirements/StoryReadiness.ts
-+++ b/packages/domain/src/requirements/StoryReadiness.ts
-@@ -10,7 +10,12 @@ import type { Story } from './Story.js';
- import type { RequirementsBaseline } from './RequirementsBaseline.js';
- import type { RequirementRevision } from './RequirementRevision.js';
- import type { PolicyConstraintRevision } from './PolicyConstraintRevision.js';
--import { FINDING_TYPES, type CandidateFinding, type FindingType } from './CandidateFinding.js';
-+import {
-+  FINDING_TYPES,
-+  isBlockingCandidateFinding,
-+  type CandidateFinding,
-+  type FindingType
-+} from './CandidateFinding.js';
- import type { EngineeringDecision } from './EngineeringDecision.js';
- import { detectCycles, findCyclicStoryIds, findCycleForStory } from './StoryDependencyGraph.js';
- 
-@@ -242,7 +247,7 @@ export function evaluateStoryReadiness(
-   const blockingFindingIds: string[] = [];
- 
-   for (const finding of candidateFindings) {
--    if (finding.disposition !== 'OPEN') {
-+    if (!isBlockingCandidateFinding(finding)) {
-       continue;
-     }
-     if (!blockingTypes.has(finding.type)) {
-diff --git a/packages/domain/src/requirements/index.ts b/packages/domain/src/requirements/index.ts
-index a5daf14..a319a4f 100644
---- a/packages/domain/src/requirements/index.ts
-+++ b/packages/domain/src/requirements/index.ts
-@@ -12,6 +12,7 @@ export * from './RequirementResolutionState.js';
- export * from './Requirement.js';
- export * from './RequirementRevision.js';
- export * from './CandidateFinding.js';
-+export * from './FindingAnalysis.js';
- export * from './RequirementsBaseline.js';
- export * from './PolicyConstraint.js';
- export * from './PolicyConstraintRevision.js';
++export function createGreenfieldSeedEvidenceId(value: string): GreenfieldSeedEvidenceId {
++  return assertValidEpicCompilationId(
++    value,
++    'GreenfieldSeedEvidenceId'
++  ) as GreenfieldSeedEvidenceId;
++}
+diff --git a/packages/domain/src/epic-compilation/index.ts b/packages/domain/src/epic-compilation/index.ts
+index 17dbbfc..9e47518 100644
+--- a/packages/domain/src/epic-compilation/index.ts
++++ b/packages/domain/src/epic-compilation/index.ts
+@@ -6,3 +6,6 @@ export * from './EpicCompilationCandidate.js';
+ export * from './EpicCompilationReadiness.js';
+ export * from './EpicBehavioralSpec.js';
+ export * from './EpicBehavioralSpecValidator.js';
++export * from './EpicArchitectureFoundation.js';
++export * from './EpicArchitectureFoundationValidator.js';
++export * from './EpicArchitectureFoundationMarkdown.js';
+diff --git a/packages/domain/src/jobs/BackgroundJob.ts b/packages/domain/src/jobs/BackgroundJob.ts
+index 4b7ef1d..e6f1f65 100644
+--- a/packages/domain/src/jobs/BackgroundJob.ts
++++ b/packages/domain/src/jobs/BackgroundJob.ts
+@@ -79,7 +79,9 @@ export const JOB_RESULT_REFERENCE_KINDS = [
+   'clarification-proposal',
+   'epic-compilation-candidate',
+   'epic-stage-output',
+-  'epic-behavioral-spec'
++  'epic-behavioral-spec',
++  'epic-architecture-foundation',
++  'greenfield-seed-evidence'
+ ] as const;
+ export type JobResultReferenceKind = (typeof JOB_RESULT_REFERENCE_KINDS)[number];
+ 
+diff --git a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
+index 110a520..645dd6a 100644
+--- a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
++++ b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
+@@ -68,6 +68,8 @@ describe('BackgroundJob waiting lifecycle extensions', () => {
+ describe('EpicCompilationTarget greenfield vs brownfield invariants', () => {
+   it('rejects fabricated seedEvidenceRef on unseeded greenfield targets', () => {
+     const seedRef = createGreenfieldSeedEvidenceRef({
++      seedEvidenceId: 'gfseed-1',
++      seedEvidenceDigest: 'c'.repeat(64),
+       repositoryId: 'repo-1',
+       repositorySnapshotId: 'snap-1',
+       commitSha: SHA1_A,
 ```
 
 ## REQUIRED OUTPUT CONTRACT
@@ -5509,7 +7235,7 @@ This exemption is narrow: it applies only to the exact untracked paths listed, a
 
 ## CRITICAL RULES
 
-- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129`.
+- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182`.
 - Do not re-run the full build/test suite (deterministic `validate` evidence is already provided above).
 - Do not switch git branches.
 - Do not ask questions.
@@ -5527,11 +7253,104 @@ Your previous review attempt failed contract validation:
 ```
 [
   {
-    "expected": "'APPROVE' | 'REQUEST_CHANGES' | 'approve' | 'request_changes' | 'PASS' | 'FAIL' | 'pass' | 'fail'",
+    "received": "changes_requested",
+    "code": "invalid_enum_value",
+    "options": [
+      "APPROVE",
+      "REQUEST_CHANGES",
+      "approve",
+      "request_changes",
+      "PASS",
+      "FAIL",
+      "pass",
+      "fail"
+    ],
+    "path": [
+      "verdict"
+    ],
+    "message": "Invalid enum value. Expected 'APPROVE' | 'REQUEST_CHANGES' | 'approve' | 'request_changes' | 'PASS' | 'FAIL' | 'pass' | 'fail', received 'changes_requested'"
+  },
+  {
+    "received": "HIGH",
+    "code": "invalid_enum_value",
+    "options": [
+      "critical",
+      "high",
+      "medium",
+      "low",
+      "P0",
+      "P1",
+      "P2",
+      "P3"
+    ],
+    "path": [
+      "new_findings",
+      0,
+      "severity"
+    ],
+    "message": "Invalid enum value. Expected 'critical' | 'high' | 'medium' | 'low' | 'P0' | 'P1' | 'P2' | 'P3', received 'HIGH'"
+  },
+  {
+    "code": "invalid_type",
+    "expected": "string",
     "received": "undefined",
+    "path": [
+      "new_findings",
+      0,
+      "rationale"
+    ],
+    "message": "Required"
+  },
+  {
     "code": "invalid_type",
+    "expected": "string",
+    "received": "undefined",
     "path": [
-      "verdict"
+      "new_findings",
+      0,
+      "minimal_correction"
+    ],
+    "message": "Required"
+  },
+  {
+    "received": "LOW",
+    "code": "invalid_enum_value",
+    "options": [
+      "critical",
+      "high",
+      "medium",
+      "low",
+      "P0",
+      "P1",
+      "P2",
+      "P3"
+    ],
+    "path": [
+      "new_findings",
+      1,
+      "severity"
+    ],
+    "message": "Invalid enum value. Expected 'critical' | 'high' | 'medium' | 'low' | 'P0' | 'P1' | 'P2' | 'P3', received 'LOW'"
+  },
+  {
+    "code": "invalid_type",
+    "expected": "string",
+    "received": "undefined",
+    "path": [
+      "new_findings",
+      1,
+      "rationale"
+    ],
+    "message": "Required"
+  },
+  {
+    "code": "invalid_type",
+    "expected": "string",
+    "received": "undefined",
+    "path": [
+      "new_findings",
+      1,
+      "minimal_correction"
     ],
     "message": "Required"
   }
diff --git a/packages/contracts/src/epic-compilation/dto.ts b/packages/contracts/src/epic-compilation/dto.ts
index 299d489..7e33b97 100644
--- a/packages/contracts/src/epic-compilation/dto.ts
+++ b/packages/contracts/src/epic-compilation/dto.ts
@@ -56,7 +56,20 @@ import type {
   SpecUiInteractionDtoSchema,
   StartEpicCompilationRequestDtoSchema,
   StartEpicCompilationResponseDtoSchema,
-  UiBehavioralGapKindSchema
+  UiBehavioralGapKindSchema,
+  VerifiedGreenfieldSeedEvidenceRefDtoSchema,
+  EpicArchitectureFoundationRevisionDtoSchema,
+  ArchitectureFoundationReadinessReportDtoSchema,
+  ArchitectureFoundationStalenessReportDtoSchema,
+  GreenfieldSeedEvidenceDtoSchema,
+  CompileEpicArchitectureFoundationRequestDtoSchema,
+  CompileEpicArchitectureFoundationResponseDtoSchema,
+  ApproveEpicArchitectureFoundationRequestDtoSchema,
+  ApproveEpicArchitectureFoundationResponseDtoSchema,
+  GetEpicArchitectureFoundationResponseDtoSchema,
+  ArchitectureFoundationExportBundleDtoSchema,
+  RecordGreenfieldSeedEvidenceRequestDtoSchema,
+  RecordGreenfieldSeedEvidenceResponseDtoSchema
 } from './schemas.js';
 
 export type EpicCompilationStageKeyDto = z.infer<typeof EpicCompilationStageKeySchema>;
@@ -155,3 +168,40 @@ export type ApproveEpicBehavioralSpecResponseDto = z.infer<
 export type GetEpicBehavioralSpecResponseDto = z.infer<
   typeof GetEpicBehavioralSpecResponseDtoSchema
 >;
+export type VerifiedGreenfieldSeedEvidenceRefDto = z.infer<
+  typeof VerifiedGreenfieldSeedEvidenceRefDtoSchema
+>;
+export type EpicArchitectureFoundationRevisionDto = z.infer<
+  typeof EpicArchitectureFoundationRevisionDtoSchema
+>;
+export type ArchitectureFoundationReadinessReportDto = z.infer<
+  typeof ArchitectureFoundationReadinessReportDtoSchema
+>;
+export type ArchitectureFoundationStalenessReportDto = z.infer<
+  typeof ArchitectureFoundationStalenessReportDtoSchema
+>;
+export type GreenfieldSeedEvidenceDto = z.infer<typeof GreenfieldSeedEvidenceDtoSchema>;
+export type CompileEpicArchitectureFoundationRequestDto = z.infer<
+  typeof CompileEpicArchitectureFoundationRequestDtoSchema
+>;
+export type CompileEpicArchitectureFoundationResponseDto = z.infer<
+  typeof CompileEpicArchitectureFoundationResponseDtoSchema
+>;
+export type ApproveEpicArchitectureFoundationRequestDto = z.infer<
+  typeof ApproveEpicArchitectureFoundationRequestDtoSchema
+>;
+export type ApproveEpicArchitectureFoundationResponseDto = z.infer<
+  typeof ApproveEpicArchitectureFoundationResponseDtoSchema
+>;
+export type GetEpicArchitectureFoundationResponseDto = z.infer<
+  typeof GetEpicArchitectureFoundationResponseDtoSchema
+>;
+export type ArchitectureFoundationExportBundleDto = z.infer<
+  typeof ArchitectureFoundationExportBundleDtoSchema
+>;
+export type RecordGreenfieldSeedEvidenceRequestDto = z.infer<
+  typeof RecordGreenfieldSeedEvidenceRequestDtoSchema
+>;
+export type RecordGreenfieldSeedEvidenceResponseDto = z.infer<
+  typeof RecordGreenfieldSeedEvidenceResponseDtoSchema
+>;
diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
index 814a1eb..8842c76 100644
--- a/packages/contracts/src/epic-compilation/schemas.ts
+++ b/packages/contracts/src/epic-compilation/schemas.ts
@@ -1,5 +1,9 @@
 import { z } from 'zod';
 import {
+  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
+  ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
+  ARCHITECTURE_FOUNDATION_PLANNING_MODES,
+  ARCHITECTURE_FOUNDATION_STATUSES,
   ASSUMPTION_STATUSES,
   BASELINE_RESOLUTION_MODES,
   BEHAVIOR_CHANGE_KINDS,
@@ -9,6 +13,7 @@ import {
   BEHAVIORAL_SPEC_SECTION_KEYS,
   BEHAVIORAL_SPEC_STATUSES,
   CLAUSE_AUTHORITY_STATUSES,
+  EPIC_ARCHITECTURE_ORIGINS,
   EPIC_COMPILATION_APPROVAL_STATUSES,
   EPIC_COMPILATION_BLOCKER_CODES,
   EPIC_COMPILATION_LIFECYCLE_STATUSES,
@@ -16,6 +21,8 @@ import {
   EPIC_COMPILATION_STAGE_KEYS,
   EPIC_COMPILATION_STAGE_STATUSES,
   EPIC_DESIGN_BRANCH_MODES,
+  FOUNDATION_DOMAIN_MODELING_STYLES,
+  FOUNDATION_LAYER_KINDS,
   GREENFIELD_TARGET_STATUSES,
   INITIATIVE_SELECTION_ORIGIN_KINDS,
   isValidInstant,
@@ -54,6 +61,8 @@ export const EpicCompilationBlockerCodeSchema = z.enum(EPIC_COMPILATION_BLOCKER_
 export const EpicDesignBranchModeSchema = z.enum(EPIC_DESIGN_BRANCH_MODES);
 
 export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
+  seedEvidenceId: NonEmptyIdSchema,
+  seedEvidenceDigest: Sha256DtoSchema,
   repositoryId: NonEmptyIdSchema,
   repositorySnapshotId: NonEmptyIdSchema,
   commitSha: Sha1DtoSchema,
@@ -63,26 +72,68 @@ export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
   verificationSummary: z.string().trim().min(1).max(400)
 });
 
-export const EpicCompilationTargetDtoSchema = z.discriminatedUnion('mode', [
-  z.object({
-    mode: z.literal('registered-execution'),
-    targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
-    repositoryId: NonEmptyIdSchema,
-    repositorySlug: z.string().trim().min(1).max(200),
-    branch: z.string().trim().min(1).max(200).optional(),
-    commitSha: Sha1DtoSchema.optional(),
-    repositorySnapshotId: NonEmptyIdSchema.optional(),
-    repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
-    blockingReason: z.string().max(500).optional()
-  }),
-  z.object({
-    mode: z.literal('greenfield-planning-only'),
-    targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
-    prospectiveRepositorySlug: SlugDtoSchema,
-    repositoryId: NonEmptyIdSchema.optional(),
-    seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
-  })
-]);
+export const VerifiedGreenfieldSeedEvidenceRefDtoSchema = GreenfieldSeedEvidenceRefDtoSchema;
+
+export const EpicCompilationTargetDtoSchema = z
+  .discriminatedUnion('mode', [
+    z.object({
+      mode: z.literal('registered-execution'),
+      targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
+      architectureOrigin: z.enum(EPIC_ARCHITECTURE_ORIGINS).optional(),
+      repositoryId: NonEmptyIdSchema,
+      repositorySlug: z.string().trim().min(1).max(200),
+      branch: z.string().trim().min(1).max(200).optional(),
+      commitSha: Sha1DtoSchema.optional(),
+      repositorySnapshotId: NonEmptyIdSchema.optional(),
+      repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
+      verifiedSeedEvidenceRef: VerifiedGreenfieldSeedEvidenceRefDtoSchema.optional(),
+      blockingReason: z.string().max(500).optional()
+    }),
+    z.object({
+      mode: z.literal('greenfield-planning-only'),
+      targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
+      prospectiveRepositorySlug: SlugDtoSchema,
+      repositoryId: NonEmptyIdSchema.optional(),
+      seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
+    })
+  ])
+  .superRefine((val, ctx) => {
+    if (val.mode !== 'registered-execution') {
+      return;
+    }
+    if (val.architectureOrigin === 'greenfield-seeded' && !val.verifiedSeedEvidenceRef) {
+      ctx.addIssue({
+        code: z.ZodIssueCode.custom,
+        message:
+          "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
+      });
+    }
+    if (val.architectureOrigin !== 'greenfield-seeded' && val.verifiedSeedEvidenceRef !== undefined) {
+      ctx.addIssue({
+        code: z.ZodIssueCode.custom,
+        message:
+          "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
+      });
+    }
+    if (
+      val.targetStatus === 'pinned-verified' &&
+      val.architectureOrigin === 'greenfield-seeded' &&
+      val.verifiedSeedEvidenceRef
+    ) {
+      if (
+        val.verifiedSeedEvidenceRef.repositoryId !== val.repositoryId ||
+        val.verifiedSeedEvidenceRef.repositorySnapshotId !== val.repositorySnapshotId ||
+        val.verifiedSeedEvidenceRef.commitSha !== val.commitSha ||
+        val.verifiedSeedEvidenceRef.manifestDigest !== val.repositorySnapshotManifestDigest
+      ) {
+        ctx.addIssue({
+          code: z.ZodIssueCode.custom,
+          message:
+            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
+        });
+      }
+    }
+  });
 
 export const EpicDesignBranchConfigDtoSchema = z.object({
   mode: EpicDesignBranchModeSchema,
@@ -520,6 +571,518 @@ export const GetEpicBehavioralSpecResponseDtoSchema = z.object({
   staleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
 });
 
+export const ArchitectureFoundationStatusSchema = z.enum(ARCHITECTURE_FOUNDATION_STATUSES);
+export const ArchitectureFoundationAuthorityClassificationSchema = z.enum(
+  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS
+);
+export const ArchitectureFoundationPlanningModeSchema = z.enum(
+  ARCHITECTURE_FOUNDATION_PLANNING_MODES
+);
+export const ArchitectureFoundationModelingProfileSchema = z.enum(
+  ARCHITECTURE_FOUNDATION_MODELING_PROFILES
+);
+export const FoundationDomainModelingStyleSchema = z.enum(FOUNDATION_DOMAIN_MODELING_STYLES);
+export const FoundationLayerKindSchema = z.enum(FOUNDATION_LAYER_KINDS);
+
+export const EpicArchitectureFoundationApprovalRecordDtoSchema = z.object({
+  approvedBy: NonEmptyIdSchema,
+  actorType: z.literal('human'),
+  approvedAt: InstantDtoSchema,
+  rationale: z.string().trim().min(1).max(2000),
+  pinnedFoundationContentDigest: Sha256DtoSchema
+});
+
+export const FoundationPinnedTargetContextDtoSchema = z.object({
+  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']),
+  targetStatus: z.enum([...REGISTERED_TARGET_STATUSES, ...GREENFIELD_TARGET_STATUSES]),
+  architectureOrigin: z.enum(['greenfield', ...EPIC_ARCHITECTURE_ORIGINS]),
+  repoEvidenceState: z.enum(['declared-unseeded-empty', 'verified-snapshot']),
+  prospectiveRepositorySlug: SlugDtoSchema.optional(),
+  repositoryId: NonEmptyIdSchema.optional(),
+  repositorySlug: z.string().trim().min(1).max(200).optional(),
+  repositorySnapshotId: NonEmptyIdSchema.optional(),
+  commitSha: Sha1DtoSchema.optional(),
+  repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
+  seedEvidenceId: NonEmptyIdSchema.optional(),
+  seedEvidenceDigest: Sha256DtoSchema.optional()
+});
+
+export const FoundationPinnedInputsDtoSchema = z.object({
+  policyId: NonEmptyIdSchema,
+  policyRevisionId: NonEmptyIdSchema,
+  policyRevisionNumber: z.number().int().positive(),
+  policyDigest: Sha256DtoSchema,
+  effectivePolicyDigest: Sha256DtoSchema,
+  policyProfileKind: z.enum([
+    'clean-architecture-pragmatic-ddd-modular-monolith',
+    'lightweight-layered',
+    'preserve-existing',
+    'custom'
+  ]),
+  appliedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
+  approvedBaselineId: NonEmptyIdSchema,
+  approvedBaselineDigest: Sha256DtoSchema,
+  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
+  behavioralSpecContentDigest: Sha256DtoSchema.optional(),
+  contextManifestId: NonEmptyIdSchema.optional(),
+  contextManifestHash: Sha256DtoSchema.optional(),
+  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
+  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
+  targetContext: FoundationPinnedTargetContextDtoSchema
+});
+
+export const FoundationTechnologyChoiceDtoSchema = z.object({
+  choiceKey: NonEmptyIdSchema,
+  category: z.enum(['language', 'framework', 'storage', 'tooling', 'testing', 'boundary-check']),
+  selection: z.string().min(1).max(500),
+  materiality: z.enum(['material', 'advisory']),
+  alignedWithPolicy: z.boolean(),
+  requiresFounderApproval: z.boolean(),
+  rationale: z.string().min(1).max(2000),
+  policyRuleKeys: z.array(NonEmptyIdSchema)
+});
+
+export const UbiquitousLanguageEntryDtoSchema = z.object({
+  term: z.string().min(1).max(200),
+  definition: z.string().min(1).max(2000),
+  contextKey: NonEmptyIdSchema,
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const BoundedContextSpecDtoSchema = z.object({
+  contextKey: NonEmptyIdSchema,
+  name: z.string().min(1).max(200),
+  responsibility: z.string().min(1).max(2000),
+  ownership: z.string().min(1).max(500),
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const ContextInteractionContractDtoSchema = z.object({
+  contractKey: NonEmptyIdSchema,
+  fromContextKey: NonEmptyIdSchema,
+  toContextKey: NonEmptyIdSchema,
+  mechanism: z.string().min(1).max(300),
+  contractSummary: z.string().min(1).max(2000),
+  allowedByPolicyRuleKeys: z.array(NonEmptyIdSchema),
+  forbiddenCouplings: z.array(z.string().min(1).max(500))
+});
+
+export const DomainEntitySpecDtoSchema = z.object({
+  name: z.string().min(1).max(200),
+  contextKey: NonEmptyIdSchema,
+  responsibility: z.string().min(1).max(2000),
+  keyAttributes: z.array(z.string().min(1).max(200)),
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const DomainValueObjectSpecDtoSchema = z.object({
+  name: z.string().min(1).max(200),
+  contextKey: NonEmptyIdSchema,
+  purpose: z.string().min(1).max(1000),
+  validationRule: z.string().min(1).max(1000)
+});
+
+export const DomainAggregateSpecDtoSchema = z.object({
+  name: z.string().min(1).max(200),
+  contextKey: NonEmptyIdSchema,
+  rootEntity: z.string().min(1).max(200),
+  memberNames: z.array(z.string().min(1).max(200)),
+  transactionBoundary: z.string().min(1).max(1000)
+});
+
+export const DomainInvariantSpecDtoSchema = z.object({
+  invariantId: NonEmptyIdSchema,
+  contextKey: NonEmptyIdSchema,
+  statement: z.string().min(1).max(2000),
+  enforcementPoint: z.string().min(1).max(500),
+  testableCondition: z.string().min(1).max(2000),
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const OwnershipAndTransactionBoundarySpecDtoSchema = z.object({
+  boundaryKey: NonEmptyIdSchema,
+  contextKey: NonEmptyIdSchema,
+  owner: z.string().min(1).max(300),
+  transactionScope: z.string().min(1).max(1000),
+  consistencyRule: z.string().min(1).max(1000)
+});
+
+export const DomainModelSpecDtoSchema = z.object({
+  modelingStyle: FoundationDomainModelingStyleSchema,
+  entities: z.array(DomainEntitySpecDtoSchema),
+  valueObjects: z.array(DomainValueObjectSpecDtoSchema),
+  aggregates: z.array(DomainAggregateSpecDtoSchema),
+  invariants: z.array(DomainInvariantSpecDtoSchema),
+  ownershipAndTransactionBoundaries: z.array(OwnershipAndTransactionBoundarySpecDtoSchema)
+});
+
+export const LayerResponsibilitySpecDtoSchema = z.object({
+  layer: FoundationLayerKindSchema,
+  responsibilities: z.array(z.string().min(1).max(500)),
+  allowedDependencies: z.array(FoundationLayerKindSchema),
+  forbiddenDependencies: z.array(FoundationLayerKindSchema)
+});
+
+export const ApplicationPortSpecDtoSchema = z.object({
+  portName: z.string().min(1).max(200),
+  direction: z.enum(['inbound', 'outbound']),
+  contextKey: NonEmptyIdSchema,
+  purpose: z.string().min(1).max(1000)
+});
+
+export const CompositionRootSpecDtoSchema = z.object({
+  rootName: z.string().min(1).max(200),
+  responsibility: z.string().min(1).max(1000),
+  wiredAdapters: z.array(z.string().min(1).max(300))
+});
+
+export const DependencyRestrictionSpecDtoSchema = z.object({
+  restrictionKey: NonEmptyIdSchema,
+  rule: z.string().min(1).max(1000),
+  policyRuleKeys: z.array(NonEmptyIdSchema),
+  deterministicCheckable: z.boolean()
+});
+
+export const LayerArchitectureSpecDtoSchema = z.object({
+  layers: z.array(LayerResponsibilitySpecDtoSchema),
+  applicationPorts: z.array(ApplicationPortSpecDtoSchema),
+  compositionRoots: z.array(CompositionRootSpecDtoSchema),
+  packageModuleDirection: z.object({
+    allowedDirections: z.array(z.string().min(1).max(500)),
+    forbiddenDirections: z.array(z.string().min(1).max(500))
+  }),
+  dependencyRestrictions: z.array(DependencyRestrictionSpecDtoSchema)
+});
+
+export const TestStrategySpecDtoSchema = z.object({
+  unit: z.array(z.string().min(1).max(500)),
+  contract: z.array(z.string().min(1).max(500)),
+  integration: z.array(z.string().min(1).max(500)),
+  boundaryCheck: z.array(z.string().min(1).max(500)),
+  adversarialAndRegression: z.array(z.string().min(1).max(500))
+});
+
+export const AdrDraftSpecDtoSchema = z.object({
+  adrKey: NonEmptyIdSchema,
+  title: z.string().min(1).max(300),
+  status: z.enum(['proposed', 'accepted', 'superseded']),
+  context: z.string().min(1).max(4000),
+  decision: z.string().min(1).max(4000),
+  consequences: z.array(z.string().min(1).max(1000)),
+  materiality: z.enum(['material', 'advisory']),
+  policyRuleKeys: z.array(NonEmptyIdSchema),
+  requirementRevisionIds: z.array(NonEmptyIdSchema),
+  requiresFounderApproval: z.boolean()
+});
+
+export const ObservedRepoFileRefDtoSchema = z.object({
+  snapshotId: NonEmptyIdSchema,
+  commitSha: Sha1DtoSchema,
+  filePath: z.string().min(1).max(500),
+  contentHash: z.string().min(1).max(128).optional()
+});
+
+export const BrownfieldDeltaSpecDtoSchema = z.object({
+  observedSnapshotRef: z.object({
+    repositoryId: NonEmptyIdSchema,
+    repositorySlug: z.string().min(1).max(200),
+    snapshotId: NonEmptyIdSchema,
+    commitSha: Sha1DtoSchema,
+    manifestDigest: Sha256DtoSchema,
+    completeness: z.enum(['complete', 'partial'])
+  }),
+  observedArchitectureSummary: z.string().min(1).max(4000),
+  observedConventions: z.array(
+    z.object({
+      conventionKey: NonEmptyIdSchema,
+      authorityClassification: z.literal('observed-repository-convention'),
+      summary: z.string().min(1).max(2000),
+      observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema)
+    })
+  ),
+  observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema),
+  deltaChanges: z.array(z.string().min(1).max(2000)),
+  policyConflicts: z.array(
+    z.object({
+      conflictKey: NonEmptyIdSchema,
+      policyRuleKey: NonEmptyIdSchema,
+      description: z.string().min(1).max(2000),
+      materiality: z.enum(['material', 'advisory']),
+      resolutionStatus: z.enum(['open', 'resolved-by-exception', 'resolved-by-decision']),
+      linkedDecisionOrExceptionId: NonEmptyIdSchema.optional()
+    })
+  ),
+  unknownEvidenceFlags: z.array(
+    z.object({
+      flagKey: NonEmptyIdSchema,
+      reason: z.string().min(1).max(1000),
+      snapshotCompleteness: z.string().min(1).max(100),
+      missingDetails: z.array(z.string().min(1).max(500))
+    })
+  )
+});
+
+export const BootstrapSpecificationDtoSchema = z.object({
+  applicable: z.boolean(),
+  notApplicableRationale: z.string().min(1).max(1000).optional(),
+  onboardingGuideReference: z.string().min(1).max(500),
+  planningOnlyDisclaimer: z.string().min(1).max(1000),
+  recommendedTooling: z
+    .object({
+      primaryLanguage: z.string().min(1).max(100),
+      packageManagerOrBuildTool: z.string().min(1).max(200),
+      boundaryChecker: z.string().min(1).max(200),
+      linter: z.string().min(1).max(200),
+      typechecker: z.string().min(1).max(200),
+      testRunner: z.string().min(1).max(200),
+      recommendedCommands: z.object({
+        build: z.string().min(1).max(300),
+        lint: z.string().min(1).max(300),
+        typecheck: z.string().min(1).max(300),
+        test: z.string().min(1).max(300),
+        boundaryCheck: z.string().min(1).max(300)
+      }),
+      selectionRationale: z.string().min(1).max(1000)
+    })
+    .optional(),
+  checklistItems: z.array(
+    z.object({
+      stepId: NonEmptyIdSchema,
+      order: z.number().int().positive(),
+      title: z.string().min(1).max(300),
+      instructions: z.string().min(1).max(2000),
+      onboardingGuideSection: z.string().min(1).max(300),
+      verificationExpectation: z.string().min(1).max(1000),
+      executionOwner: z.literal('operator-manual-outside-studio'),
+      executableInSdlcGraph: z.literal(false)
+    })
+  ),
+  evidenceLimitations: z.string().min(1).max(2000)
+});
+
+export const FoundationWorkPlanDtoSchema = z.object({
+  operatorPreAdmissionGate: z.object({
+    checklistStepIds: z.array(NonEmptyIdSchema),
+    executableInSdlcGraph: z.literal(false),
+    note: z.string().min(1).max(1000)
+  }),
+  executableFoundationStories: z.array(
+    z.object({
+      storyKey: NonEmptyIdSchema,
+      title: z.string().min(1).max(300),
+      intent: z.string().min(1).max(2000),
+      boundedContextKey: NonEmptyIdSchema,
+      layerScope: z.array(FoundationLayerKindSchema),
+      prerequisites: z.array(NonEmptyIdSchema),
+      requiredPolicyRuleKeys: z.array(NonEmptyIdSchema),
+      requiredInvariantIds: z.array(NonEmptyIdSchema),
+      acceptanceCriteriaSeeds: z.array(z.string().min(1).max(1000)),
+      postSeedOnly: z.literal(true)
+    })
+  )
+});
+
+export const EpicArchitectureFoundationRevisionDtoSchema = z
+  .object({
+    id: NonEmptyIdSchema,
+    foundationId: NonEmptyIdSchema,
+    productId: NonEmptyIdSchema,
+    initiativeId: NonEmptyIdSchema,
+    candidateId: NonEmptyIdSchema,
+    revisionNumber: z.number().int().positive(),
+    supersedesRevisionId: NonEmptyIdSchema.optional(),
+    supersededByRevisionId: NonEmptyIdSchema.optional(),
+    status: ArchitectureFoundationStatusSchema,
+    authorityClassification: ArchitectureFoundationAuthorityClassificationSchema,
+    planningMode: ArchitectureFoundationPlanningModeSchema,
+    modelingProfile: ArchitectureFoundationModelingProfileSchema,
+    pinnedInputs: FoundationPinnedInputsDtoSchema,
+    rationaleSummary: z.string().min(1).max(4000),
+    modelingSizingRationale: z.string().min(1).max(4000),
+    technologyChoices: z.array(FoundationTechnologyChoiceDtoSchema),
+    ubiquitousLanguage: z.array(UbiquitousLanguageEntryDtoSchema),
+    boundedContexts: z.array(BoundedContextSpecDtoSchema),
+    interactionContracts: z.array(ContextInteractionContractDtoSchema),
+    domainModel: DomainModelSpecDtoSchema,
+    layerArchitecture: LayerArchitectureSpecDtoSchema,
+    testStrategy: TestStrategySpecDtoSchema,
+    adrDrafts: z.array(AdrDraftSpecDtoSchema),
+    brownfieldDelta: BrownfieldDeltaSpecDtoSchema.optional(),
+    bootstrapSpecification: BootstrapSpecificationDtoSchema,
+    foundationWorkPlan: FoundationWorkPlanDtoSchema,
+    staleReasons: z.array(z.string().min(1).max(1000)).optional(),
+    approvalRecord: EpicArchitectureFoundationApprovalRecordDtoSchema.optional(),
+    foundationInputDigest: Sha256DtoSchema,
+    domainModelDigest: Sha256DtoSchema,
+    adrBundleDigest: Sha256DtoSchema,
+    bootstrapSpecDigest: Sha256DtoSchema,
+    foundationContentDigest: Sha256DtoSchema,
+    createdBy: NonEmptyIdSchema,
+    createdAt: InstantDtoSchema
+  })
+  .superRefine((val, ctx) => {
+    if (val.status === 'APPROVED') {
+      if (!val.approvalRecord || val.authorityClassification !== 'founder-approved-foundation') {
+        ctx.addIssue({
+          code: z.ZodIssueCode.custom,
+          message:
+            "APPROVED foundation requires human approvalRecord and 'founder-approved-foundation' authorityClassification"
+        });
+      }
+    } else if (
+      val.status === 'DRAFT' ||
+      val.status === 'PENDING_DECISIONS' ||
+      val.status === 'READY_FOR_APPROVAL'
+    ) {
+      if (val.approvalRecord !== undefined) {
+        ctx.addIssue({
+          code: z.ZodIssueCode.custom,
+          message: `status '${val.status}' must not carry approvalRecord`
+        });
+      }
+    }
+  });
+
+export const ArchitectureFoundationStalenessReportDtoSchema = z.object({
+  isStale: z.boolean(),
+  reasons: z.array(
+    z.object({
+      code: z.enum([
+        'POLICY_REVISION_CHANGED',
+        'POLICY_EXCEPTIONS_CHANGED',
+        'BASELINE_CHANGED',
+        'BEHAVIORAL_SPEC_CHANGED',
+        'REPOSITORY_SNAPSHOT_CHANGED',
+        'SEED_EVIDENCE_CHANGED',
+        'DECISION_REVISIONS_CHANGED'
+      ]),
+      message: z.string().min(1).max(1000),
+      refId: NonEmptyIdSchema.optional()
+    })
+  )
+});
+
+export const ArchitectureFoundationReadinessReportDtoSchema = z.object({
+  isReadyForApproval: z.boolean(),
+  blockers: z.array(z.string().min(1).max(1000))
+});
+
+export const GreenfieldSeedGateOutcomeDtoSchema = z.object({
+  command: z.string().trim().min(1).max(500),
+  passed: z.boolean(),
+  executedAt: InstantDtoSchema,
+  summary: z.string().trim().min(1).max(1000)
+});
+
+export const GreenfieldSeedEvidenceDtoSchema = z.object({
+  id: NonEmptyIdSchema,
+  productId: NonEmptyIdSchema,
+  initiativeId: NonEmptyIdSchema,
+  candidateId: NonEmptyIdSchema,
+  observedFacts: z.object({
+    repositoryId: NonEmptyIdSchema,
+    repositorySlug: z.string().min(1).max(200),
+    repositorySnapshotId: NonEmptyIdSchema,
+    commitSha: Sha1DtoSchema,
+    manifestDigest: Sha256DtoSchema,
+    observedFiles: z.array(z.string().min(1).max(500)),
+    observedLockfilePresent: z.boolean(),
+    observedTestFilePresent: z.boolean(),
+    observedBoundaryConfigPresent: z.boolean()
+  }),
+  gateRunEvidence: z.object({
+    build: GreenfieldSeedGateOutcomeDtoSchema,
+    lint: GreenfieldSeedGateOutcomeDtoSchema,
+    typecheck: GreenfieldSeedGateOutcomeDtoSchema,
+    test: GreenfieldSeedGateOutcomeDtoSchema.extend({
+      executedTestCount: z.number().int().nonnegative()
+    }),
+    boundaryCheck: GreenfieldSeedGateOutcomeDtoSchema,
+    boundaryViolationSmokeTest: z.object({
+      deliberateViolationCommand: z.string().trim().min(1).max(500),
+      deliberateViolationFailedAsExpected: z.boolean(),
+      restoredSeedPassed: z.boolean(),
+      summary: z.string().trim().min(1).max(1000)
+    })
+  }),
+  operatorAttestation: z.object({
+    attestedBy: NonEmptyIdSchema,
+    actorType: z.literal('human'),
+    attestedAt: InstantDtoSchema,
+    ciWorkflowConfigured: z.boolean(),
+    ciRequiredCheckName: z.string().min(1).max(200),
+    branchProtectionConfigured: z.boolean(),
+    requiredSdlcLabelsPresent: z.boolean(),
+    cleanWorkingTreeVerified: z.boolean(),
+    repositoryRegisteredInSdlc: z.boolean(),
+    notes: z.string().max(1000).optional()
+  }),
+  evidenceLimitations: z.string().min(1).max(2000),
+  seedEvidenceDigest: Sha256DtoSchema,
+  recordedAt: InstantDtoSchema
+});
+
+export const CompileEpicArchitectureFoundationRequestDtoSchema = z.object({
+  forceRecompile: z.boolean().optional()
+});
+
+export const CompileEpicArchitectureFoundationResponseDtoSchema = z.object({
+  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
+  readiness: ArchitectureFoundationReadinessReportDtoSchema,
+  staleness: ArchitectureFoundationStalenessReportDtoSchema,
+  reusedExisting: z.boolean(),
+  newFindingsCount: z.number().int().nonnegative(),
+  newProposalsCount: z.number().int().nonnegative()
+});
+
+export const ApproveEpicArchitectureFoundationRequestDtoSchema = z.object({
+  rationale: z.string().trim().min(1).max(2000)
+});
+
+export const ApproveEpicArchitectureFoundationResponseDtoSchema = z.object({
+  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
+  readiness: ArchitectureFoundationReadinessReportDtoSchema,
+  staleness: ArchitectureFoundationStalenessReportDtoSchema,
+  candidate: EpicCompilationCandidateDtoSchema.optional()
+});
+
+export const GetEpicArchitectureFoundationResponseDtoSchema = z.object({
+  latestRevision: EpicArchitectureFoundationRevisionDtoSchema.optional(),
+  revisions: z.array(EpicArchitectureFoundationRevisionDtoSchema),
+  readiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
+  staleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
+  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
+});
+
+export const ArchitectureFoundationExportBundleDtoSchema = z.object({
+  isPlanningOnly: z.boolean(),
+  watermark: z.string().min(1),
+  files: z.array(
+    z.object({
+      path: z.string().min(1),
+      content: z.string()
+    })
+  )
+});
+
+export const RecordGreenfieldSeedEvidenceRequestDtoSchema = z.object({
+  repositoryId: NonEmptyIdSchema,
+  gateRunEvidence: GreenfieldSeedEvidenceDtoSchema.shape.gateRunEvidence,
+  ciWorkflowConfigured: z.boolean(),
+  ciRequiredCheckName: z.string().trim().min(1).max(200),
+  branchProtectionConfigured: z.boolean(),
+  requiredSdlcLabelsPresent: z.boolean(),
+  cleanWorkingTreeVerified: z.boolean(),
+  repositoryRegisteredInSdlc: z.boolean(),
+  notes: z.string().trim().max(1000).optional(),
+  evidenceLimitations: z.string().trim().min(1).max(2000).optional()
+});
+
+export const RecordGreenfieldSeedEvidenceResponseDtoSchema = z.object({
+  seedEvidence: GreenfieldSeedEvidenceDtoSchema,
+  candidate: EpicCompilationCandidateDtoSchema
+});
+
 export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
   candidate: EpicCompilationCandidateDtoSchema,
   job: BackgroundJobDtoSchema,
@@ -527,5 +1090,9 @@ export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
   invalidatedStages: z.array(EpicCompilationStageKeySchema).optional(),
   latestBehavioralSpec: EpicBehavioralSpecRevisionDtoSchema.optional(),
   behavioralSpecReadiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
-  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
+  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional(),
+  latestArchitectureFoundation: EpicArchitectureFoundationRevisionDtoSchema.optional(),
+  architectureFoundationReadiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
+  architectureFoundationStaleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
+  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
 });
diff --git a/packages/contracts/src/http/errors.ts b/packages/contracts/src/http/errors.ts
index 40d2676..46092e6 100644
--- a/packages/contracts/src/http/errors.ts
+++ b/packages/contracts/src/http/errors.ts
@@ -152,6 +152,11 @@ export const API_ERROR_CODES = [
   'EPIC_BEHAVIORAL_SPEC_VALIDATION_ERROR',
   'EPIC_BEHAVIORAL_SPEC_APPROVAL_BLOCKED',
   'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION',
+  'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
+  'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR',
+  'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
+  'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION',
+  'INVALID_GREENFIELD_SEED_EVIDENCE',
   'ARCHITECTURE_POLICY_NOT_FOUND',
   'ARCHITECTURE_POLICY_REVISION_NOT_FOUND',
   'ARCHITECTURE_POLICY_EXCEPTION_NOT_FOUND',
diff --git a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
index 1d5f087..6224bd8 100644
--- a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
+++ b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
@@ -33,7 +33,12 @@ export const EPIC_COMPILATION_BLOCKER_CODES = [
   'STALE_ARCHITECTURE_POLICY',
   'ARCHITECTURE_POLICY_CONFLICT',
   'INVALID_OR_STALE_POLICY_EXCEPTION',
-  'INAPPLICABLE_ARCHITECTURE_POLICY'
+  'INAPPLICABLE_ARCHITECTURE_POLICY',
+  'ARCHITECTURE_FOUNDATION_MISSING',
+  'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
+  'ARCHITECTURE_FOUNDATION_STALE',
+  'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
+  'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
 ] as const;
 export type EpicCompilationBlockerCode = (typeof EPIC_COMPILATION_BLOCKER_CODES)[number];
 
@@ -93,6 +98,19 @@ export interface EvaluateEpicCompilationReadinessInput {
     readonly exceptionMessages?: readonly string[];
     readonly inapplicableMessages?: readonly string[];
   };
+  readonly architectureFoundationState?: {
+    readonly exists: boolean;
+    readonly isApproved: boolean;
+    readonly isStale: boolean;
+    readonly staleReasons?: readonly string[];
+    readonly openConflictsCount?: number;
+    readonly readinessBlockerMessages?: readonly string[];
+  };
+  readonly greenfieldSeedState?: {
+    readonly required: boolean;
+    readonly isVerified: boolean;
+    readonly reason?: string;
+  };
   readonly evaluatedAt: Instant;
 }
 
@@ -195,6 +213,7 @@ export function evaluateEpicCompilationReadiness(
       } else if (
         live.refreshStatus === 'STALE' ||
         live.latestSnapshotId !== target.repositorySnapshotId ||
+        (live.latestCommitSha && live.latestCommitSha !== target.commitSha) ||
         (live.lastObservedCommitSha && live.lastObservedCommitSha !== target.commitSha)
       ) {
         blockers.push(
@@ -397,8 +416,69 @@ export function evaluateEpicCompilationReadiness(
     }
   }
 
+  // 9. Architecture foundation specification readiness & staleness
+  if (input.architectureFoundationState) {
+    const foundationState = input.architectureFoundationState;
+    if (!foundationState.exists) {
+      blockers.push(
+        Object.freeze({
+          code: 'ARCHITECTURE_FOUNDATION_MISSING',
+          message: 'Architecture foundation specification has not been compiled'
+        })
+      );
+    } else {
+      if (foundationState.isStale) {
+        blockers.push(
+          Object.freeze({
+            code: 'ARCHITECTURE_FOUNDATION_STALE',
+            message:
+              foundationState.staleReasons && foundationState.staleReasons.length > 0
+                ? `Architecture foundation is stale: ${foundationState.staleReasons.join('; ')}`
+                : 'Architecture foundation is stale and requires recompilation'
+          })
+        );
+      }
+      if ((foundationState.openConflictsCount ?? 0) > 0) {
+        blockers.push(
+          Object.freeze({
+            code: 'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
+            message: `Architecture foundation has ${foundationState.openConflictsCount} unresolved material conflict(s)`
+          })
+        );
+      }
+      if (!foundationState.isApproved) {
+        const detail =
+          foundationState.readinessBlockerMessages &&
+          foundationState.readinessBlockerMessages.length > 0
+            ? `: ${foundationState.readinessBlockerMessages.join('; ')}`
+            : '';
+        blockers.push(
+          Object.freeze({
+            code: 'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
+            message: `Architecture foundation specification is not approved${detail}`
+          })
+        );
+      }
+    }
+  }
+
+  // 10. Greenfield seed evidence verification for seeded targets
+  if (input.greenfieldSeedState?.required && !input.greenfieldSeedState.isVerified) {
+    blockers.push(
+      Object.freeze({
+        code: 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
+        message:
+          input.greenfieldSeedState.reason ??
+          'Greenfield repository seed evidence is missing, stale, or unverified'
+      })
+    );
+  }
+
   for (const b of blockers) {
-    if (b.code !== 'UNSEEDED_GREENFIELD_TARGET') {
+    if (
+      b.code !== 'UNSEEDED_GREENFIELD_TARGET' &&
+      b.code !== 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
+    ) {
       hasNonGreenfieldHardBlocker = true;
       break;
     }
diff --git a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
index df9cf9a..2c6a46c 100644
--- a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
+++ b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
@@ -4,6 +4,9 @@ import type { RegisteredRepositoryId, RepositorySnapshotId } from '../product/id
 import { createRegisteredRepositoryId, createRepositorySnapshotId } from '../product/ids.js';
 import type { RegisteredRepository } from '../product/RegisteredRepository.js';
 import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
+import type { ArchitectureTargetMode } from '../architecture-policy/ArchitecturePolicy.js';
+import type { GreenfieldSeedEvidenceId } from './ids.js';
+import { createGreenfieldSeedEvidenceId } from './ids.js';
 import { InvalidEpicCompilationTargetError } from './errors.js';
 
 const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
@@ -30,7 +33,24 @@ export const GREENFIELD_TARGET_STATUSES = [
 ] as const;
 export type GreenfieldTargetStatus = (typeof GREENFIELD_TARGET_STATUSES)[number];
 
+export const EPIC_ARCHITECTURE_ORIGINS = ['brownfield', 'greenfield-seeded'] as const;
+export type EpicArchitectureOrigin = (typeof EPIC_ARCHITECTURE_ORIGINS)[number];
+
 export interface GreenfieldSeedEvidenceRef {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
+  readonly seedEvidenceDigest: string;
+  readonly repositoryId: RegisteredRepositoryId;
+  readonly repositorySnapshotId: RepositorySnapshotId;
+  readonly commitSha: string;
+  readonly manifestDigest: string;
+  readonly attestedBy: ActorId;
+  readonly attestedAt: Instant;
+  readonly verificationSummary: string;
+}
+
+export interface VerifiedGreenfieldSeedEvidenceRef {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
+  readonly seedEvidenceDigest: string;
   readonly repositoryId: RegisteredRepositoryId;
   readonly repositorySnapshotId: RepositorySnapshotId;
   readonly commitSha: string;
@@ -43,12 +63,14 @@ export interface GreenfieldSeedEvidenceRef {
 export type RegisteredExecutionTarget = {
   readonly mode: 'registered-execution';
   readonly targetStatus: RegisteredTargetStatus;
+  readonly architectureOrigin?: EpicArchitectureOrigin;
   readonly repositoryId: RegisteredRepositoryId;
   readonly repositorySlug: string;
   readonly branch?: string;
   readonly commitSha?: string;
   readonly repositorySnapshotId?: RepositorySnapshotId;
   readonly repositorySnapshotManifestDigest?: string;
+  readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef;
   readonly blockingReason?: string;
 };
 
@@ -91,6 +113,8 @@ export function validateProspectiveRepositorySlug(slug: string): string {
 }
 
 export function createGreenfieldSeedEvidenceRef(input: {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
+  readonly seedEvidenceDigest: string;
   readonly repositoryId: RegisteredRepositoryId | string;
   readonly repositorySnapshotId: RepositorySnapshotId | string;
   readonly commitSha: string;
@@ -111,6 +135,11 @@ export function createGreenfieldSeedEvidenceRef(input: {
     );
   }
   return Object.freeze({
+    seedEvidenceId: createGreenfieldSeedEvidenceId(input.seedEvidenceId),
+    seedEvidenceDigest: assertSha256(
+      input.seedEvidenceDigest,
+      'seedEvidenceRef.seedEvidenceDigest'
+    ),
     repositoryId: createRegisteredRepositoryId(input.repositoryId),
     repositorySnapshotId: createRepositorySnapshotId(input.repositorySnapshotId),
     commitSha: assertSha1(input.commitSha, 'seedEvidenceRef.commitSha'),
@@ -121,6 +150,32 @@ export function createGreenfieldSeedEvidenceRef(input: {
   });
 }
 
+export function createVerifiedGreenfieldSeedEvidenceRef(input: {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
+  readonly seedEvidenceDigest: string;
+  readonly repositoryId: RegisteredRepositoryId | string;
+  readonly repositorySnapshotId: RepositorySnapshotId | string;
+  readonly commitSha: string;
+  readonly manifestDigest: string;
+  readonly attestedBy: ActorId | string;
+  readonly attestedAt: Instant;
+  readonly verificationSummary: string;
+}): VerifiedGreenfieldSeedEvidenceRef {
+  return createGreenfieldSeedEvidenceRef(input);
+}
+
+/**
+ * Returns the architecture target mode ('greenfield' | 'brownfield') for policy
+ * applicability and planning mode selection, preserving 'greenfield' across
+ * transition from planning-only to greenfield-seeded registered execution.
+ */
+export function getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode {
+  if (target.mode === 'greenfield-planning-only') {
+    return 'greenfield';
+  }
+  return target.architectureOrigin === 'greenfield-seeded' ? 'greenfield' : 'brownfield';
+}
+
 /**
  * Validates and freezes an EpicCompilationTarget, enforcing strict separation
  * between registered execution targets and greenfield planning-only targets.
@@ -133,6 +188,31 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
       throw new InvalidEpicCompilationTargetError('repositorySlug must be non-empty');
     }
 
+    const architectureOrigin = target.architectureOrigin;
+    if (
+      architectureOrigin !== undefined &&
+      !EPIC_ARCHITECTURE_ORIGINS.includes(architectureOrigin)
+    ) {
+      throw new InvalidEpicCompilationTargetError(
+        `Invalid architectureOrigin '${String(architectureOrigin)}'`
+      );
+    }
+
+    if (architectureOrigin === 'greenfield-seeded' && !target.verifiedSeedEvidenceRef) {
+      throw new InvalidEpicCompilationTargetError(
+        "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
+      );
+    }
+    if (architectureOrigin !== 'greenfield-seeded' && target.verifiedSeedEvidenceRef !== undefined) {
+      throw new InvalidEpicCompilationTargetError(
+        "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
+      );
+    }
+
+    const verifiedSeedEvidenceRef = target.verifiedSeedEvidenceRef
+      ? createVerifiedGreenfieldSeedEvidenceRef(target.verifiedSeedEvidenceRef)
+      : undefined;
+
     if (target.targetStatus === 'pinned-verified') {
       if (
         !target.commitSha ||
@@ -143,24 +223,44 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
           'pinned-verified registered-execution target requires commitSha, repositorySnapshotId, and repositorySnapshotManifestDigest'
         );
       }
+      const commitSha = assertSha1(target.commitSha, 'commitSha');
+      const repositorySnapshotId = createRepositorySnapshotId(target.repositorySnapshotId);
+      const repositorySnapshotManifestDigest = assertSha256(
+        target.repositorySnapshotManifestDigest,
+        'repositorySnapshotManifestDigest'
+      );
+
+      if (verifiedSeedEvidenceRef) {
+        if (
+          verifiedSeedEvidenceRef.repositoryId !== repositoryId ||
+          verifiedSeedEvidenceRef.repositorySnapshotId !== repositorySnapshotId ||
+          verifiedSeedEvidenceRef.commitSha !== commitSha ||
+          verifiedSeedEvidenceRef.manifestDigest !== repositorySnapshotManifestDigest
+        ) {
+          throw new InvalidEpicCompilationTargetError(
+            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
+          );
+        }
+      }
+
       return Object.freeze({
         mode: 'registered-execution',
         targetStatus: 'pinned-verified',
+        ...(architectureOrigin ? { architectureOrigin } : {}),
         repositoryId,
         repositorySlug,
         ...(target.branch ? { branch: target.branch.trim() } : {}),
-        commitSha: assertSha1(target.commitSha, 'commitSha'),
-        repositorySnapshotId: createRepositorySnapshotId(target.repositorySnapshotId),
-        repositorySnapshotManifestDigest: assertSha256(
-          target.repositorySnapshotManifestDigest,
-          'repositorySnapshotManifestDigest'
-        )
+        commitSha,
+        repositorySnapshotId,
+        repositorySnapshotManifestDigest,
+        ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {})
       });
     }
 
     return Object.freeze({
       mode: 'registered-execution',
       targetStatus: target.targetStatus,
+      ...(architectureOrigin ? { architectureOrigin } : {}),
       repositoryId,
       repositorySlug,
       ...(target.branch ? { branch: target.branch.trim() } : {}),
@@ -176,6 +276,7 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
             )
           }
         : {}),
+      ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {}),
       ...(target.blockingReason ? { blockingReason: target.blockingReason.trim() } : {})
     });
   }
diff --git a/packages/domain/src/epic-compilation/errors.ts b/packages/domain/src/epic-compilation/errors.ts
index 69478b0..3664d8f 100644
--- a/packages/domain/src/epic-compilation/errors.ts
+++ b/packages/domain/src/epic-compilation/errors.ts
@@ -71,3 +71,44 @@ export class EpicBehavioralSpecAuthorityViolationError extends DomainError {
     super(message);
   }
 }
+
+export class EpicArchitectureFoundationNotFoundError extends DomainError {
+  constructor(
+    public readonly identifier: string,
+    public readonly productId?: string
+  ) {
+    super(
+      `Epic architecture foundation '${identifier}' not found` +
+        (productId ? ` in product '${productId}'` : '')
+    );
+  }
+}
+
+export class EpicArchitectureFoundationValidationError extends DomainError {
+  constructor(message: string) {
+    super(message);
+  }
+}
+
+export class EpicArchitectureFoundationApprovalBlockedError extends DomainError {
+  constructor(
+    public readonly foundationRevisionId: string,
+    public readonly reasons: readonly string[]
+  ) {
+    super(
+      `Epic architecture foundation '${foundationRevisionId}' cannot be approved: ${reasons.join('; ')}`
+    );
+  }
+}
+
+export class EpicArchitectureFoundationAuthorityViolationError extends DomainError {
+  constructor(message: string) {
+    super(message);
+  }
+}
+
+export class InvalidGreenfieldSeedEvidenceError extends DomainError {
+  constructor(message: string) {
+    super(message);
+  }
+}
diff --git a/packages/domain/src/epic-compilation/ids.ts b/packages/domain/src/epic-compilation/ids.ts
index b510190..a2a4f69 100644
--- a/packages/domain/src/epic-compilation/ids.ts
+++ b/packages/domain/src/epic-compilation/ids.ts
@@ -12,6 +12,15 @@ export type EpicBehavioralSpecId = string & {
 export type EpicBehavioralSpecRevisionId = string & {
   readonly __brand: 'EpicBehavioralSpecRevisionId';
 };
+export type EpicArchitectureFoundationId = string & {
+  readonly __brand: 'EpicArchitectureFoundationId';
+};
+export type EpicArchitectureFoundationRevisionId = string & {
+  readonly __brand: 'EpicArchitectureFoundationRevisionId';
+};
+export type GreenfieldSeedEvidenceId = string & {
+  readonly __brand: 'GreenfieldSeedEvidenceId';
+};
 
 // eslint-disable-next-line no-control-regex
 const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
@@ -51,3 +60,26 @@ export function createEpicBehavioralSpecRevisionId(value: string): EpicBehaviora
     'EpicBehavioralSpecRevisionId'
   ) as EpicBehavioralSpecRevisionId;
 }
+
+export function createEpicArchitectureFoundationId(value: string): EpicArchitectureFoundationId {
+  return assertValidEpicCompilationId(
+    value,
+    'EpicArchitectureFoundationId'
+  ) as EpicArchitectureFoundationId;
+}
+
+export function createEpicArchitectureFoundationRevisionId(
+  value: string
+): EpicArchitectureFoundationRevisionId {
+  return assertValidEpicCompilationId(
+    value,
+    'EpicArchitectureFoundationRevisionId'
+  ) as EpicArchitectureFoundationRevisionId;
+}
+
+export function createGreenfieldSeedEvidenceId(value: string): GreenfieldSeedEvidenceId {
+  return assertValidEpicCompilationId(
+    value,
+    'GreenfieldSeedEvidenceId'
+  ) as GreenfieldSeedEvidenceId;
+}
diff --git a/packages/domain/src/epic-compilation/index.ts b/packages/domain/src/epic-compilation/index.ts
index 17dbbfc..9e47518 100644
--- a/packages/domain/src/epic-compilation/index.ts
+++ b/packages/domain/src/epic-compilation/index.ts
@@ -6,3 +6,6 @@ export * from './EpicCompilationCandidate.js';
 export * from './EpicCompilationReadiness.js';
 export * from './EpicBehavioralSpec.js';
 export * from './EpicBehavioralSpecValidator.js';
+export * from './EpicArchitectureFoundation.js';
+export * from './EpicArchitectureFoundationValidator.js';
+export * from './EpicArchitectureFoundationMarkdown.js';
diff --git a/packages/domain/src/jobs/BackgroundJob.ts b/packages/domain/src/jobs/BackgroundJob.ts
index 4b7ef1d..e6f1f65 100644
--- a/packages/domain/src/jobs/BackgroundJob.ts
+++ b/packages/domain/src/jobs/BackgroundJob.ts
@@ -79,7 +79,9 @@ export const JOB_RESULT_REFERENCE_KINDS = [
   'clarification-proposal',
   'epic-compilation-candidate',
   'epic-stage-output',
-  'epic-behavioral-spec'
+  'epic-behavioral-spec',
+  'epic-architecture-foundation',
+  'greenfield-seed-evidence'
 ] as const;
 export type JobResultReferenceKind = (typeof JOB_RESULT_REFERENCE_KINDS)[number];
 
diff --git a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
index 110a520..645dd6a 100644
--- a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
+++ b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
@@ -68,6 +68,8 @@ describe('BackgroundJob waiting lifecycle extensions', () => {
 describe('EpicCompilationTarget greenfield vs brownfield invariants', () => {
   it('rejects fabricated seedEvidenceRef on unseeded greenfield targets', () => {
     const seedRef = createGreenfieldSeedEvidenceRef({
+      seedEvidenceId: 'gfseed-1',
+      seedEvidenceDigest: 'c'.repeat(64),
       repositoryId: 'repo-1',
       repositorySnapshotId: 'snap-1',
       commitSha: SHA1_A,
```

Fix diff since previous review:

```diff
diff --git a/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts b/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts
index 648d9a8..6a5170e 100644
--- a/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts
+++ b/apps/orchestrator/src/application/jobs/EpicCompilationStagePipeline.ts
@@ -19,8 +19,13 @@ import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchit
 import type { IBackgroundJobRepository } from '../ports/persistence/IBackgroundJobRepository.js';
 import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
-import { computeArchitecturePolicyReadinessState } from '../use-cases/epic-compilation/resolveEpicCompilationInputs.js';
+import {
+  computeArchitectureFoundationReadinessState,
+  computeArchitecturePolicyReadinessState,
+  computeGreenfieldSeedReadinessState
+} from '../use-cases/epic-compilation/resolveEpicCompilationInputs.js';
 import type { CompileEpicBehavioralSpecUseCase } from '../use-cases/epic-compilation/CompileEpicBehavioralSpecUseCase.js';
+import type { CompileEpicArchitectureFoundationUseCase } from '../use-cases/epic-compilation/CompileEpicArchitectureFoundationUseCase.js';
 import {
   evaluateBehavioralSpecLiveReports,
   loadBehavioralSpecLiveInputs
@@ -46,6 +51,7 @@ export interface EpicCompilationStagePipelineDeps {
   readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
   readonly jobRepo?: IBackgroundJobRepository;
   readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
   readonly getAuthorityBundleUseCase: GetAuthorityBundleUseCase;
   readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
   readonly getStoriesUseCase: GetStoriesUseCase;
@@ -582,6 +588,114 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       }
     }
 
+    const foundationResultRefs: JobResultReference[] = [];
+    let foundationDigest: string | undefined;
+    let foundationSummary = '';
+
+    if (
+      target.mode === 'registered-execution' &&
+      target.architectureOrigin === 'greenfield-seeded' &&
+      target.verifiedSeedEvidenceRef
+    ) {
+      foundationResultRefs.push({
+        kind: 'greenfield-seed-evidence',
+        id: target.verifiedSeedEvidenceRef.seedEvidenceId,
+        digest: target.verifiedSeedEvidenceRef.seedEvidenceDigest,
+        label: target.repositorySlug
+      });
+    } else if (target.mode === 'greenfield-planning-only' && target.seedEvidenceRef) {
+      foundationResultRefs.push({
+        kind: 'greenfield-seed-evidence',
+        id: target.seedEvidenceRef.seedEvidenceId,
+        digest: target.seedEvidenceRef.seedEvidenceDigest,
+        label: target.prospectiveRepositorySlug
+      });
+    }
+
+    if (this.deps.compileEpicArchitectureFoundationUseCase) {
+      const pipelineActor = createAuthenticatedActor({
+        id: candidate.createdBy,
+        name: 'Epic Compilation Pipeline',
+        actorType: 'system',
+        capabilities: ['product:manage']
+      });
+      const compiledFoundation = await this.deps.compileEpicArchitectureFoundationUseCase.execute({
+        productId: candidate.productId,
+        initiativeId: candidate.initiativeId,
+        candidateId: candidate.id,
+        actor: pipelineActor
+      });
+      foundationDigest = compiledFoundation.foundationRevision.foundationContentDigest;
+      foundationResultRefs.push({
+        kind: 'epic-architecture-foundation',
+        id: compiledFoundation.foundationRevision.id,
+        digest: compiledFoundation.foundationRevision.foundationContentDigest,
+        revision: compiledFoundation.foundationRevision.revisionNumber,
+        label: compiledFoundation.foundationRevision.planningMode
+      });
+      foundationSummary = ` | Foundation rev ${compiledFoundation.foundationRevision.revisionNumber} (${compiledFoundation.foundationRevision.status})`;
+
+      if (compiledFoundation.foundationRevision.status === 'PENDING_DECISIONS') {
+        const now = nowInstant();
+        const waitingReason = `Architecture foundation '${compiledFoundation.foundationRevision.id}' has material policy conflicts or unknown repository evidence requiring founder decision`;
+        const outputDigest = sha256({
+          stageKey: stage.stageKey,
+          stageInputDigest,
+          foundationDigest,
+          waiting: 'waiting-for-decision'
+        });
+
+        await this.deps.epicCompilationRepo.commitStageOutputFenced({
+          stageOutputId: `ecso-${randomUUID()}` as never,
+          candidateId: candidate.id,
+          productId: candidate.productId,
+          initiativeId: candidate.initiativeId,
+          attemptId: context.attemptId,
+          stageKey: stage.stageKey as EpicCompilationStageKey,
+          stageOrder: stage.stageOrder,
+          stageInputDigest,
+          outputDigest,
+          status: 'waiting-for-decision',
+          resultRefs: foundationResultRefs,
+          summary: waitingReason,
+          now
+        });
+
+        const readiness = evaluateEpicCompilationReadiness({
+          inputManifest: candidate.inputManifest,
+          architectureFoundationState: {
+            exists: true,
+            isApproved: false,
+            isStale: compiledFoundation.staleness.isStale,
+            staleReasons: compiledFoundation.staleness.reasons.map((r) => r.message),
+            openConflictsCount:
+              compiledFoundation.foundationRevision.brownfieldDelta?.policyConflicts.filter(
+                (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
+              ).length ?? 0,
+            readinessBlockerMessages: compiledFoundation.readiness.blockers
+          },
+          evaluatedAt: now
+        });
+
+        await this.deps.epicCompilationRepo.transitionCandidateWaitingFenced({
+          candidateId: candidate.id,
+          productId: candidate.productId,
+          attemptId: context.attemptId,
+          lifecycleStatus: 'waiting-for-decision',
+          readiness,
+          now
+        });
+
+        return {
+          kind: 'waiting-for-decision',
+          outputDigest,
+          waitingReason,
+          resultRefs: foundationResultRefs,
+          summary: waitingReason
+        };
+      }
+    }
+
     if (
       target.mode === 'greenfield-planning-only' &&
       candidate.inputManifest.pauseForBootstrapEvidence === true &&
@@ -592,6 +706,7 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       const outputDigest = sha256({
         stageKey: stage.stageKey,
         stageInputDigest,
+        foundationDigest: foundationDigest ?? null,
         waiting: 'waiting-for-bootstrap-evidence'
       });
 
@@ -606,7 +721,7 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
         stageInputDigest,
         outputDigest,
         status: 'waiting-for-bootstrap-evidence',
-        resultRefs: [],
+        resultRefs: foundationResultRefs,
         summary: waitingReason,
         now
       });
@@ -629,7 +744,7 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
         kind: 'waiting-for-bootstrap-evidence',
         outputDigest,
         waitingReason,
-        resultRefs: [],
+        resultRefs: foundationResultRefs,
         summary: waitingReason
       };
     }
@@ -639,20 +754,22 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       stageInputDigest,
       targetMode: target.mode,
       targetStatus: target.targetStatus,
-      architecturePolicyRef: candidate.inputManifest.architecturePolicyRef ?? null
+      architecturePolicyRef: candidate.inputManifest.architecturePolicyRef ?? null,
+      foundationDigest: foundationDigest ?? null
     });
 
     const summary =
-      target.mode === 'greenfield-planning-only'
+      (target.mode === 'greenfield-planning-only'
         ? `Resolved greenfield planning-only foundation for '${target.prospectiveRepositorySlug}' (${target.targetStatus})`
-        : `Resolved registered execution target '${target.repositorySlug}' (${target.targetStatus})`;
+        : `Resolved registered execution target '${target.repositorySlug}' (${target.targetStatus})`) +
+      foundationSummary;
 
     return this.commitCompletedStage({
       candidate,
       stage,
       stageInputDigest,
       outputDigest,
-      resultRefs: [],
+      resultRefs: foundationResultRefs,
       summary,
       context
     });
@@ -1060,6 +1177,25 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
         })
       : undefined;
 
+    const architectureFoundationState =
+      await computeArchitectureFoundationReadinessState({
+        candidate: updatedCandidate,
+        epicCompilationRepo: this.deps.epicCompilationRepo,
+        requirementsRepo: this.deps.requirementsRepo,
+        ...(this.deps.architecturePolicyRepo
+          ? { architecturePolicyRepo: this.deps.architecturePolicyRepo }
+          : {}),
+        ...(this.deps.jobRepo ? { jobRepo: this.deps.jobRepo } : {}),
+        now
+      });
+
+    const greenfieldSeedState = await computeGreenfieldSeedReadinessState({
+      candidate: updatedCandidate,
+      target: updatedCandidate.inputManifest.target,
+      ...(liveRepositoryState ? { liveRepositoryState } : {}),
+      epicCompilationRepo: this.deps.epicCompilationRepo
+    });
+
     const readiness = evaluateEpicCompilationReadiness({
       inputManifest: updatedCandidate.inputManifest,
       stages: updatedCandidate.stages,
@@ -1075,6 +1211,8 @@ export class EpicCompilationStagePipeline implements IJobStagePipeline {
       ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
       ...(behavioralSpecState ? { behavioralSpecState } : {}),
       ...(architecturePolicyState ? { architecturePolicyState } : {}),
+      ...(architectureFoundationState ? { architectureFoundationState } : {}),
+      ...(greenfieldSeedState ? { greenfieldSeedState } : {}),
       evaluatedAt: now
     });
 
diff --git a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
index a877e37..034b1f8 100644
--- a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
@@ -3,6 +3,8 @@ import type {
   BackgroundJob,
   BackgroundJobId,
   ConfirmedDesignObservation,
+  EpicArchitectureFoundationRevision,
+  EpicArchitectureFoundationRevisionId,
   EpicBehavioralSpecRevision,
   EpicBehavioralSpecRevisionId,
   EpicCompilationCandidate,
@@ -14,12 +16,14 @@ import type {
   EpicCompilationStageOutputId,
   EpicCompilationStageOutputRecord,
   EpicCompilationStageStatus,
+  GreenfieldSeedEvidence,
   InitiativeId,
   Instant,
   JobAttemptId,
   JobInputManifest,
   JobResultReference,
   ProductId,
+  RegisteredRepositoryId,
   RequirementsBaselineId
 } from '@solutions-studio/domain';
 
@@ -208,4 +212,42 @@ export interface IEpicCompilationRepository {
     candidateId: EpicCompilationCandidateId,
     productId: ProductId
   ): Promise<readonly ConfirmedDesignObservation[]>;
+
+  createArchitectureFoundationRevision(
+    revision: EpicArchitectureFoundationRevision
+  ): Promise<EpicArchitectureFoundationRevision>;
+
+  getLatestArchitectureFoundationRevision(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined>;
+
+  getArchitectureFoundationRevision(
+    revisionId: EpicArchitectureFoundationRevisionId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined>;
+
+  listArchitectureFoundationRevisions(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicArchitectureFoundationRevision[]>;
+
+  approveArchitectureFoundationRevision(input: {
+    readonly revisionId: EpicArchitectureFoundationRevisionId;
+    readonly productId: ProductId;
+    readonly updatedRevision: EpicArchitectureFoundationRevision;
+  }): Promise<EpicArchitectureFoundationRevision>;
+
+  recordGreenfieldSeedEvidence(evidence: GreenfieldSeedEvidence): Promise<GreenfieldSeedEvidence>;
+
+  getLatestGreenfieldSeedEvidence(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly repositoryId?: RegisteredRepositoryId;
+  }): Promise<GreenfieldSeedEvidence | undefined>;
+
+  listGreenfieldSeedEvidence(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly GreenfieldSeedEvidence[]>;
 }
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
index f319d14..73d7fa1 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
@@ -4,14 +4,18 @@ import {
   createProductId,
   EpicCompilationCandidateNotFoundError,
   now as nowInstant,
+  type ArchitectureFoundationReadinessReport,
+  type ArchitectureFoundationStalenessReport,
   type AuthenticatedActor,
   type BackgroundJob,
   type BackgroundJobAttempt,
+  type EpicArchitectureFoundationRevision,
   type EpicBehavioralSpecReadinessReport,
   type EpicBehavioralSpecRevision,
   type EpicBehavioralSpecStalenessReport,
   type EpicCompilationCandidate,
-  type EpicCompilationStageKey
+  type EpicCompilationStageKey,
+  type GreenfieldSeedEvidence
 } from '@solutions-studio/domain';
 import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
 import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
@@ -26,6 +30,10 @@ import {
   evaluateBehavioralSpecLiveReports,
   loadBehavioralSpecLiveInputs
 } from './resolveBehavioralSpecLiveState.js';
+import {
+  evaluateArchitectureFoundationLiveReports,
+  loadArchitectureFoundationLiveInputs
+} from './resolveArchitectureFoundationLiveState.js';
 import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';
 
 export interface EpicCompilationCandidateDetail {
@@ -36,6 +44,10 @@ export interface EpicCompilationCandidateDetail {
   readonly latestBehavioralSpec?: EpicBehavioralSpecRevision;
   readonly behavioralSpecReadiness?: EpicBehavioralSpecReadinessReport;
   readonly behavioralSpecStaleness?: EpicBehavioralSpecStalenessReport;
+  readonly latestArchitectureFoundation?: EpicArchitectureFoundationRevision;
+  readonly architectureFoundationReadiness?: ArchitectureFoundationReadinessReport;
+  readonly architectureFoundationStaleness?: ArchitectureFoundationStalenessReport;
+  readonly latestSeedEvidence?: GreenfieldSeedEvidence;
 }
 
 export class GetEpicCompilationCandidateUseCase {
@@ -116,6 +128,49 @@ export class GetEpicCompilationCandidateUseCase {
       }
     }
 
+    const latestFoundation =
+      await this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
+        candidate.id,
+        productId
+      );
+    let architectureFoundationReadiness: ArchitectureFoundationReadinessReport | undefined;
+    let architectureFoundationStaleness: ArchitectureFoundationStalenessReport | undefined;
+    let displayedLatestFoundation: EpicArchitectureFoundationRevision | undefined =
+      latestFoundation;
+    if (latestFoundation) {
+      const liveFoundationInputs = await loadArchitectureFoundationLiveInputs({
+        candidate,
+        requirementsRepo: this.requirementsRepo,
+        epicCompilationRepo: this.epicCompilationRepo,
+        ...(this.architecturePolicyRepo
+          ? { architecturePolicyRepo: this.architecturePolicyRepo }
+          : {}),
+        jobRepo: this.jobRepo,
+        now: nowInstant()
+      });
+      const fReports = evaluateArchitectureFoundationLiveReports({
+        revision: latestFoundation,
+        live: liveFoundationInputs
+      });
+      architectureFoundationReadiness = fReports.readiness;
+      architectureFoundationStaleness = fReports.staleness;
+      if (fReports.staleness.isStale && latestFoundation.status !== 'SUPERSEDED') {
+        displayedLatestFoundation = Object.freeze({
+          ...latestFoundation,
+          status: 'STALE' as const,
+          staleReasons: fReports.staleness.reasons.map((r) => r.message)
+        });
+      }
+    }
+
+    const latestSeedEvidence = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+      candidateId: candidate.id,
+      productId,
+      ...(candidate.inputManifest.target.repositoryId
+        ? { repositoryId: candidate.inputManifest.target.repositoryId }
+        : {})
+    });
+
     const invalidatedStages = candidate.stages
       .filter((s) => s.status === 'invalidated')
       .map((s) => s.stageKey);
@@ -124,7 +179,8 @@ export class GetEpicCompilationCandidateUseCase {
       (b) =>
         b.code === 'STALE_ARCHITECTURE_POLICY' ||
         b.code === 'INVALID_OR_STALE_POLICY_EXCEPTION' ||
-        b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY'
+        b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY' ||
+        b.code === 'ARCHITECTURE_FOUNDATION_STALE'
     );
     const projectedApprovalStatus =
       candidate.approvalStatus === 'approved' && policyStaleBlockers.length > 0
@@ -147,7 +203,13 @@ export class GetEpicCompilationCandidateUseCase {
       invalidatedStages,
       ...(displayedLatestSpec ? { latestBehavioralSpec: displayedLatestSpec } : {}),
       ...(behavioralSpecReadiness ? { behavioralSpecReadiness } : {}),
-      ...(behavioralSpecStaleness ? { behavioralSpecStaleness } : {})
+      ...(behavioralSpecStaleness ? { behavioralSpecStaleness } : {}),
+      ...(displayedLatestFoundation
+        ? { latestArchitectureFoundation: displayedLatestFoundation }
+        : {}),
+      ...(architectureFoundationReadiness ? { architectureFoundationReadiness } : {}),
+      ...(architectureFoundationStaleness ? { architectureFoundationStaleness } : {}),
+      ...(latestSeedEvidence ? { latestSeedEvidence } : {})
     };
   }
 }
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
index 67993cd..75a9468 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/RefreshAndResumeEpicCompilationUseCase.ts
@@ -4,6 +4,7 @@ import {
   createEpicCompilationInputManifest,
   createEpicCompilationTarget,
   createGreenfieldSeedEvidenceRef,
+  createVerifiedGreenfieldSeedEvidenceRef,
   createInitiativeId,
   createJobInputManifest,
   createProductId,
@@ -13,7 +14,9 @@ import {
   EpicCompilationInvalidStateError,
   evaluateEpicCompilationReadiness,
   InvalidEpicCompilationTargetError,
+  InvalidGreenfieldSeedEvidenceError,
   now as nowInstant,
+  validateGreenfieldSeedEvidence,
   type ArchitecturePolicyRef,
   type AuthenticatedActor,
   type BackgroundJob,
@@ -95,7 +98,58 @@ export class RefreshAndResumeEpicCompilationUseCase {
     const now = nowInstant();
     const prevManifest = candidate.inputManifest;
 
-    // 1. Resolve target (including greenfield -> seeded/registered transition)
+    const buildGreenfieldSeededRegisteredTarget = (params: {
+      readonly repo: NonNullable<
+        Awaited<ReturnType<IRequirementsRepository['getRegisteredRepository']>>
+      >;
+      readonly latestSnapshot: Awaited<
+        ReturnType<IRequirementsRepository['getLatestRepositoryContextSnapshot']>
+      >;
+      readonly latestSeedEvidence: Awaited<
+        ReturnType<IEpicCompilationRepository['getLatestGreenfieldSeedEvidence']>
+      >;
+      readonly seedValidation: { readonly valid: boolean; readonly errors: readonly string[] };
+      readonly errorPrefix: string;
+    }) => {
+      const { repo, latestSnapshot, latestSeedEvidence, seedValidation, errorPrefix } = params;
+      if (
+        !latestSnapshot ||
+        repo.status !== 'ACTIVE' ||
+        repo.refreshStatus !== 'VERIFIED' ||
+        !latestSeedEvidence ||
+        !seedValidation.valid
+      ) {
+        throw new InvalidGreenfieldSeedEvidenceError(
+          `${errorPrefix}: ${seedValidation.errors.join('; ')}`
+        );
+      }
+      return createEpicCompilationTarget({
+        mode: 'registered-execution',
+        targetStatus: 'pinned-verified',
+        architectureOrigin: 'greenfield-seeded',
+        repositoryId: repo.id,
+        repositorySlug: repo.repositorySlug,
+        ...(repo.defaultBranch ? { branch: repo.defaultBranch } : {}),
+        commitSha: latestSnapshot.commitSha,
+        repositorySnapshotId: latestSnapshot.id,
+        repositorySnapshotManifestDigest: latestSnapshot.manifestDigest,
+        verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
+          seedEvidenceId: latestSeedEvidence.id,
+          seedEvidenceDigest: latestSeedEvidence.seedEvidenceDigest,
+          repositoryId: repo.id,
+          repositorySnapshotId: latestSnapshot.id,
+          commitSha: latestSnapshot.commitSha,
+          manifestDigest: latestSnapshot.manifestDigest,
+          attestedBy: latestSeedEvidence.operatorAttestation.attestedBy,
+          attestedAt: latestSeedEvidence.operatorAttestation.attestedAt,
+          verificationSummary:
+            input.seedVerificationSummary ??
+            `Seeded greenfield repository '${repo.repositorySlug}' at commit ${latestSnapshot.commitSha}`
+        })
+      });
+    };
+
+    // 1. Resolve target (including greenfield -> seeded/registered transition and seeded-greenfield refresh)
     let nextTarget = prevManifest.target;
     if (prevManifest.target.mode === 'greenfield-planning-only') {
       if (input.transitionGreenfieldToRegistered || input.repositoryId) {
@@ -115,26 +169,51 @@ export class RefreshAndResumeEpicCompilationUseCase {
           productId,
           repo.id
         );
-        if (input.transitionGreenfieldToRegistered) {
-          nextTarget = await resolveExecutionTarget({
-            requirementsRepo: this.requirementsRepo,
+        const latestSeedEvidence =
+          await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+            candidateId: candidate.id,
             productId,
-            targetMode: 'registered-execution',
             repositoryId: repo.id
           });
-        } else if (latestSnapshot && repo.refreshStatus === 'VERIFIED') {
+
+        const seedValidation =
+          latestSeedEvidence && latestSnapshot && repo.refreshStatus === 'VERIFIED'
+            ? validateGreenfieldSeedEvidence(latestSeedEvidence, {
+                repositoryId: repo.id,
+                repositorySnapshotId: latestSnapshot.id,
+                commitSha: latestSnapshot.commitSha,
+                manifestDigest: latestSnapshot.manifestDigest
+              })
+            : { valid: false, errors: ['Missing verified snapshot or persisted GreenfieldSeedEvidence'] };
+
+        if (input.transitionGreenfieldToRegistered) {
+          nextTarget = buildGreenfieldSeededRegisteredTarget({
+            repo,
+            latestSnapshot,
+            latestSeedEvidence,
+            seedValidation,
+            errorPrefix: `Cannot transition greenfield candidate '${candidateId}' to registered execution`
+          });
+        } else if (
+          latestSnapshot &&
+          repo.refreshStatus === 'VERIFIED' &&
+          latestSeedEvidence &&
+          seedValidation.valid
+        ) {
           nextTarget = createEpicCompilationTarget({
             mode: 'greenfield-planning-only',
             targetStatus: 'seeded-pending-revalidation',
             prospectiveRepositorySlug: prevManifest.target.prospectiveRepositorySlug,
             repositoryId: repo.id,
             seedEvidenceRef: createGreenfieldSeedEvidenceRef({
+              seedEvidenceId: latestSeedEvidence.id,
+              seedEvidenceDigest: latestSeedEvidence.seedEvidenceDigest,
               repositoryId: repo.id,
               repositorySnapshotId: latestSnapshot.id,
               commitSha: latestSnapshot.commitSha,
               manifestDigest: latestSnapshot.manifestDigest,
-              attestedBy: input.actor.id,
-              attestedAt: now,
+              attestedBy: latestSeedEvidence.operatorAttestation.attestedBy,
+              attestedAt: latestSeedEvidence.operatorAttestation.attestedAt,
               verificationSummary:
                 input.seedVerificationSummary ??
                 `Seeded repository '${repo.repositorySlug}' at commit ${latestSnapshot.commitSha}`
@@ -149,6 +228,41 @@ export class RefreshAndResumeEpicCompilationUseCase {
           });
         }
       }
+    } else if (prevManifest.target.architectureOrigin === 'greenfield-seeded') {
+      const repoId = input.repositoryId
+        ? createRegisteredRepositoryId(input.repositoryId)
+        : prevManifest.target.repositoryId;
+      const repo = await this.requirementsRepo.getRegisteredRepository(repoId, productId);
+      if (!repo) {
+        throw new UnknownRepositoryError(repoId);
+      }
+      const latestSnapshot = await this.requirementsRepo.getLatestRepositoryContextSnapshot(
+        productId,
+        repo.id
+      );
+      const latestSeedEvidence =
+        await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+          candidateId: candidate.id,
+          productId,
+          repositoryId: repo.id
+        });
+      const seedValidation =
+        latestSeedEvidence && latestSnapshot && repo.refreshStatus === 'VERIFIED'
+          ? validateGreenfieldSeedEvidence(latestSeedEvidence, {
+              repositoryId: repo.id,
+              repositorySnapshotId: latestSnapshot.id,
+              commitSha: latestSnapshot.commitSha,
+              manifestDigest: latestSnapshot.manifestDigest
+            })
+          : { valid: false, errors: ['Missing verified snapshot or persisted GreenfieldSeedEvidence'] };
+
+      nextTarget = buildGreenfieldSeededRegisteredTarget({
+        repo,
+        latestSnapshot,
+        latestSeedEvidence,
+        seedValidation,
+        errorPrefix: `Cannot refresh seeded greenfield candidate '${candidateId}'`
+      });
     } else {
       const repoId = input.repositoryId
         ? createRegisteredRepositoryId(input.repositoryId)
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts
index c3eec51..4fc5759 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/index.ts
@@ -7,3 +7,9 @@ export * from './CancelAndRetryEpicCompilationUseCase.js';
 export * from './CompileEpicBehavioralSpecUseCase.js';
 export * from './GetEpicBehavioralSpecUseCase.js';
 export * from './ApproveEpicBehavioralSpecUseCase.js';
+export * from './CompileEpicArchitectureFoundationUseCase.js';
+export * from './GetEpicArchitectureFoundationUseCase.js';
+export * from './ExportEpicArchitectureFoundationMarkdownUseCase.js';
+export * from './ApproveEpicArchitectureFoundationUseCase.js';
+export * from './RecordGreenfieldSeedEvidenceUseCase.js';
+export * from './resolveArchitectureFoundationLiveState.js';
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts
index cb0e0b6..281365b 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.ts
@@ -6,10 +6,12 @@ import {
   createEpicCompilationTarget,
   evaluateArchitecturePolicyStaleness,
   evaluateEpicCompilationReadiness,
+  getTargetArchitectureMode,
   InvalidEpicCompilationTargetError,
   isBlockingCandidateFinding,
   resolveEffectiveArchitecturePolicy,
   resolveRegisteredExecutionTarget,
+  validateGreenfieldSeedEvidence,
   type ArchitecturePolicyRef,
   type ArchitectureTargetMode,
   type EpicCompilationCandidate,
@@ -38,6 +40,10 @@ import {
   evaluateBehavioralSpecLiveReports,
   loadBehavioralSpecLiveInputs
 } from './resolveBehavioralSpecLiveState.js';
+import {
+  evaluateArchitectureFoundationLiveReports,
+  loadArchitectureFoundationLiveInputs
+} from './resolveArchitectureFoundationLiveState.js';
 
 export async function resolveExecutionTarget(input: {
   readonly requirementsRepo: IRequirementsRepository;
@@ -259,8 +265,7 @@ export async function resolveArchitecturePolicyRefForCompilation(input: {
     return input.explicitRef;
   }
 
-  const targetMode: ArchitectureTargetMode =
-    input.target.mode === 'greenfield-planning-only' ? 'greenfield' : 'brownfield';
+  const targetMode: ArchitectureTargetMode = getTargetArchitectureMode(input.target);
   const repositoryId = input.target.repositoryId;
 
   const activePolicy = await input.architecturePolicyRepo.findActivePolicyForProduct(
@@ -351,8 +356,7 @@ export async function computeArchitecturePolicyReadinessState(input: {
   readonly exceptionMessages?: readonly string[];
   readonly inapplicableMessages?: readonly string[];
 }> {
-  const targetMode: ArchitectureTargetMode =
-    input.target.mode === 'greenfield-planning-only' ? 'greenfield' : 'brownfield';
+  const targetMode: ArchitectureTargetMode = getTargetArchitectureMode(input.target);
   const repositoryId = input.target.repositoryId;
 
   const activePolicy = await input.architecturePolicyRepo.findActivePolicyForProduct(
@@ -645,6 +649,26 @@ export async function evaluateLiveCandidateReadiness(input: {
       })
     : undefined;
 
+  const architectureFoundationState = input.epicCompilationRepo
+    ? await computeArchitectureFoundationReadinessState({
+        candidate,
+        epicCompilationRepo: input.epicCompilationRepo,
+        requirementsRepo,
+        ...(input.architecturePolicyRepo
+          ? { architecturePolicyRepo: input.architecturePolicyRepo }
+          : {}),
+        ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
+        now: input.now
+      })
+    : undefined;
+
+  const greenfieldSeedState = await computeGreenfieldSeedReadinessState({
+    candidate,
+    target: manifest.target,
+    ...(liveRepositoryState ? { liveRepositoryState } : {}),
+    ...(input.epicCompilationRepo ? { epicCompilationRepo: input.epicCompilationRepo } : {})
+  });
+
   return evaluateEpicCompilationReadiness({
     inputManifest: manifest,
     stages: candidate.stages,
@@ -655,6 +679,149 @@ export async function evaluateLiveCandidateReadiness(input: {
     ...(handoffBundleCheck ? { handoffBundleCheck } : {}),
     ...(behavioralSpecState ? { behavioralSpecState } : {}),
     ...(architecturePolicyState ? { architecturePolicyState } : {}),
+    ...(architectureFoundationState ? { architectureFoundationState } : {}),
+    ...(greenfieldSeedState ? { greenfieldSeedState } : {}),
     evaluatedAt: input.now
   });
 }
+
+export async function computeArchitectureFoundationReadinessState(input: {
+  readonly candidate: EpicCompilationCandidate;
+  readonly epicCompilationRepo: IEpicCompilationRepository;
+  readonly requirementsRepo: IRequirementsRepository;
+  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
+  readonly jobRepo?: IBackgroundJobRepository;
+  readonly now: Instant;
+}): Promise<
+  | {
+      readonly exists: boolean;
+      readonly isApproved: boolean;
+      readonly isStale: boolean;
+      readonly staleReasons?: readonly string[];
+      readonly openConflictsCount?: number;
+      readonly readinessBlockerMessages?: readonly string[];
+    }
+  | undefined
+> {
+  const latestFoundation =
+    await input.epicCompilationRepo.getLatestArchitectureFoundationRevision(
+      input.candidate.id,
+      input.candidate.productId
+    );
+  if (!latestFoundation) {
+    return undefined;
+  }
+
+  const liveFoundationInputs = await loadArchitectureFoundationLiveInputs({
+    candidate: input.candidate,
+    requirementsRepo: input.requirementsRepo,
+    epicCompilationRepo: input.epicCompilationRepo,
+    ...(input.architecturePolicyRepo
+      ? { architecturePolicyRepo: input.architecturePolicyRepo }
+      : {}),
+    ...(input.jobRepo ? { jobRepo: input.jobRepo } : {}),
+    now: input.now
+  });
+  const foundationReports = evaluateArchitectureFoundationLiveReports({
+    revision: latestFoundation,
+    live: liveFoundationInputs
+  });
+  const openConflictsCount =
+    (latestFoundation.brownfieldDelta?.policyConflicts.filter(
+      (c) => c.resolutionStatus === 'open' && c.materiality === 'material'
+    ).length ?? 0) +
+    liveFoundationInputs.openBlockingFindings.filter((f) => f.id.startsWith('finding-arch-'))
+      .length;
+
+  return {
+    exists: true,
+    isApproved: latestFoundation.status === 'APPROVED' && !foundationReports.staleness.isStale,
+    isStale: foundationReports.staleness.isStale,
+    staleReasons: foundationReports.staleness.reasons.map((r) => r.message),
+    openConflictsCount,
+    readinessBlockerMessages: foundationReports.readiness.blockers
+  };
+}
+
+export async function computeGreenfieldSeedReadinessState(input: {
+  readonly candidate: EpicCompilationCandidate;
+  readonly target: EpicCompilationTarget;
+  readonly liveRepositoryState?: {
+    readonly exists: boolean;
+    readonly status?: 'ACTIVE' | 'ARCHIVED';
+    readonly refreshStatus?: 'PENDING' | 'VERIFIED' | 'STALE' | 'FAILED';
+    readonly latestSnapshotId?: string;
+    readonly latestCommitSha?: string;
+    readonly lastObservedCommitSha?: string;
+  };
+  readonly epicCompilationRepo?: IEpicCompilationRepository;
+}): Promise<
+  | {
+      readonly required: boolean;
+      readonly isVerified: boolean;
+      readonly reason?: string;
+    }
+  | undefined
+> {
+  if (
+    input.target.mode !== 'registered-execution' ||
+    input.target.architectureOrigin !== 'greenfield-seeded'
+  ) {
+    return undefined;
+  }
+
+  const verifiedRef = input.target.verifiedSeedEvidenceRef;
+  if (!verifiedRef) {
+    return {
+      required: true,
+      isVerified: false,
+      reason: 'Greenfield-seeded target is missing verifiedSeedEvidenceRef'
+    };
+  }
+
+  if (
+    input.liveRepositoryState &&
+    (!input.liveRepositoryState.exists ||
+      input.liveRepositoryState.refreshStatus !== 'VERIFIED' ||
+      input.liveRepositoryState.latestSnapshotId !== verifiedRef.repositorySnapshotId ||
+      input.liveRepositoryState.latestCommitSha !== verifiedRef.commitSha ||
+      (input.liveRepositoryState.lastObservedCommitSha &&
+        input.liveRepositoryState.lastObservedCommitSha !== verifiedRef.commitSha))
+  ) {
+    return {
+      required: true,
+      isVerified: false,
+      reason: `Seeded greenfield repository '${input.target.repositorySlug}' drifted from verified seed commit '${verifiedRef.commitSha}'; record fresh seed evidence and reconcile`
+    };
+  }
+
+  if (!input.epicCompilationRepo) {
+    return undefined;
+  }
+
+  const persistedSeed = await input.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+    candidateId: input.candidate.id,
+    productId: input.candidate.productId,
+    repositoryId: input.target.repositoryId
+  });
+  if (!persistedSeed || persistedSeed.id !== verifiedRef.seedEvidenceId) {
+    return {
+      required: true,
+      isVerified: false,
+      reason: `Persisted GreenfieldSeedEvidence '${verifiedRef.seedEvidenceId}' not found or superseded`
+    };
+  }
+
+  const seedCheck = validateGreenfieldSeedEvidence(persistedSeed, {
+    repositoryId: input.target.repositoryId,
+    repositorySnapshotId:
+      input.liveRepositoryState?.latestSnapshotId ?? verifiedRef.repositorySnapshotId,
+    commitSha: input.liveRepositoryState?.latestCommitSha ?? verifiedRef.commitSha,
+    manifestDigest: verifiedRef.manifestDigest
+  });
+  return {
+    required: true,
+    isVerified: seedCheck.valid,
+    ...(seedCheck.valid ? {} : { reason: seedCheck.errors.join('; ') })
+  };
+}
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index e0ee67e..b9ba340 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -143,11 +143,16 @@ import { PostgresEpicCompilationRepository } from '../infrastructure/persistence
 import { FilesystemEpicCompilationRepository } from '../infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.js';
 import { EpicCompilationStagePipeline } from '../application/jobs/EpicCompilationStagePipeline.js';
 import {
+  ApproveEpicArchitectureFoundationUseCase,
   ApproveEpicBehavioralSpecUseCase,
   CancelEpicCompilationUseCase,
+  CompileEpicArchitectureFoundationUseCase,
   CompileEpicBehavioralSpecUseCase,
+  ExportEpicArchitectureFoundationMarkdownUseCase,
+  GetEpicArchitectureFoundationUseCase,
   GetEpicBehavioralSpecUseCase,
   GetEpicCompilationCandidateUseCase,
+  RecordGreenfieldSeedEvidenceUseCase,
   RefreshAndResumeEpicCompilationUseCase,
   RetryEpicCompilationUseCase,
   StartEpicCompilationUseCase
@@ -461,6 +466,11 @@ export interface ComposedHttpServer {
   readonly compileEpicBehavioralSpecUseCase: CompileEpicBehavioralSpecUseCase;
   readonly getEpicBehavioralSpecUseCase: GetEpicBehavioralSpecUseCase;
   readonly approveEpicBehavioralSpecUseCase: ApproveEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase: CompileEpicArchitectureFoundationUseCase;
+  readonly getEpicArchitectureFoundationUseCase: GetEpicArchitectureFoundationUseCase;
+  readonly exportEpicArchitectureFoundationMarkdownUseCase: ExportEpicArchitectureFoundationMarkdownUseCase;
+  readonly approveEpicArchitectureFoundationUseCase: ApproveEpicArchitectureFoundationUseCase;
+  readonly recordGreenfieldSeedEvidenceUseCase: RecordGreenfieldSeedEvidenceUseCase;
   readonly architecturePolicyRepository: IArchitecturePolicyRepository;
   readonly listArchitecturePolicyProfilesUseCase: ListArchitecturePolicyProfilesUseCase;
   readonly listArchitecturePoliciesUseCase: ListArchitecturePoliciesUseCase;
@@ -1024,12 +1034,43 @@ export function composeOrchestratorHttpServer(
     baselineUseCase,
     authorizer
   );
+  const compileEpicArchitectureFoundationUseCase = new CompileEpicArchitectureFoundationUseCase(
+    repository,
+    epicCompilationRepository,
+    architecturePolicyRepository,
+    authorizer,
+    jobRepository
+  );
+  const getEpicArchitectureFoundationUseCase = new GetEpicArchitectureFoundationUseCase(
+    repository,
+    epicCompilationRepository,
+    authorizer,
+    architecturePolicyRepository,
+    jobRepository
+  );
+  const exportEpicArchitectureFoundationMarkdownUseCase =
+    new ExportEpicArchitectureFoundationMarkdownUseCase(epicCompilationRepository, authorizer);
+  const approveEpicArchitectureFoundationUseCase = new ApproveEpicArchitectureFoundationUseCase(
+    repository,
+    epicCompilationRepository,
+    authorizer,
+    architecturePolicyRepository,
+    jobRepository
+  );
+  const recordGreenfieldSeedEvidenceUseCase = new RecordGreenfieldSeedEvidenceUseCase(
+    repository,
+    epicCompilationRepository,
+    authorizer,
+    architecturePolicyRepository,
+    jobRepository
+  );
   const epicCompilationPipeline = new EpicCompilationStagePipeline({
     epicCompilationRepo: epicCompilationRepository,
     requirementsRepo: repository,
     architecturePolicyRepo: architecturePolicyRepository,
     jobRepo: jobRepository,
     compileEpicBehavioralSpecUseCase,
+    compileEpicArchitectureFoundationUseCase,
     getAuthorityBundleUseCase,
     getEngineeringHandoffBundleUseCase,
     getStoriesUseCase,
@@ -1664,6 +1705,11 @@ export function composeOrchestratorHttpServer(
       compileEpicBehavioralSpecUseCase,
       getEpicBehavioralSpecUseCase,
       approveEpicBehavioralSpecUseCase,
+      compileEpicArchitectureFoundationUseCase,
+      getEpicArchitectureFoundationUseCase,
+      exportEpicArchitectureFoundationMarkdownUseCase,
+      approveEpicArchitectureFoundationUseCase,
+      recordGreenfieldSeedEvidenceUseCase,
       listArchitecturePolicyProfilesUseCase,
       listArchitecturePoliciesUseCase,
       getArchitecturePolicyUseCase,
@@ -1800,6 +1846,11 @@ export function composeOrchestratorHttpServer(
     compileEpicBehavioralSpecUseCase,
     getEpicBehavioralSpecUseCase,
     approveEpicBehavioralSpecUseCase,
+    compileEpicArchitectureFoundationUseCase,
+    getEpicArchitectureFoundationUseCase,
+    exportEpicArchitectureFoundationMarkdownUseCase,
+    approveEpicArchitectureFoundationUseCase,
+    recordGreenfieldSeedEvidenceUseCase,
     architecturePolicyRepository,
     listArchitecturePolicyProfilesUseCase,
     listArchitecturePoliciesUseCase,
diff --git a/apps/orchestrator/src/http/errorMapper.ts b/apps/orchestrator/src/http/errorMapper.ts
index 09e7a0a..c2e084b 100644
--- a/apps/orchestrator/src/http/errorMapper.ts
+++ b/apps/orchestrator/src/http/errorMapper.ts
@@ -73,10 +73,15 @@ import {
   RoadmapEpicNotFoundError,
   RoadmapEpicNotExecutableError,
   ActiveEpicCompilationJobExistsError,
+  EpicArchitectureFoundationApprovalBlockedError,
+  EpicArchitectureFoundationAuthorityViolationError,
+  EpicArchitectureFoundationNotFoundError,
+  EpicArchitectureFoundationValidationError,
   EpicBehavioralSpecApprovalBlockedError,
   EpicBehavioralSpecAuthorityViolationError,
   EpicBehavioralSpecNotFoundError,
   EpicBehavioralSpecValidationError,
+  InvalidGreenfieldSeedEvidenceError,
   EpicCompilationCandidateNotFoundError,
   EpicCompilationInvalidStateError,
   InitiativeSelectionConflictError,
@@ -2230,6 +2235,47 @@ export function mapErrorToResponse(error: unknown): MappedErrorResponse {
       body: { code: 'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION', message: error.message }
     };
   }
+  if (error instanceof EpicArchitectureFoundationNotFoundError) {
+    return {
+      statusCode: 404,
+      body: {
+        code: 'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
+        message: error.message,
+        details: { identifier: error.identifier, productId: error.productId }
+      }
+    };
+  }
+  if (error instanceof EpicArchitectureFoundationValidationError) {
+    return {
+      statusCode: 422,
+      body: { code: 'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR', message: error.message }
+    };
+  }
+  if (error instanceof EpicArchitectureFoundationApprovalBlockedError) {
+    return {
+      statusCode: 409,
+      body: {
+        code: 'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
+        message: error.message,
+        details: {
+          foundationRevisionId: error.foundationRevisionId,
+          reasons: error.reasons
+        }
+      }
+    };
+  }
+  if (error instanceof EpicArchitectureFoundationAuthorityViolationError) {
+    return {
+      statusCode: 403,
+      body: { code: 'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION', message: error.message }
+    };
+  }
+  if (error instanceof InvalidGreenfieldSeedEvidenceError) {
+    return {
+      statusCode: 422,
+      body: { code: 'INVALID_GREENFIELD_SEED_EVIDENCE', message: error.message }
+    };
+  }
   if (error instanceof ArchitecturePolicyNotFoundError) {
     return {
       statusCode: 404,
diff --git a/apps/orchestrator/src/http/routes/epicCompilation.ts b/apps/orchestrator/src/http/routes/epicCompilation.ts
index 3071468..04a1728 100644
--- a/apps/orchestrator/src/http/routes/epicCompilation.ts
+++ b/apps/orchestrator/src/http/routes/epicCompilation.ts
@@ -2,19 +2,27 @@ import type { FastifyInstance, FastifyRequest } from 'fastify';
 import { z } from 'zod';
 import { InvalidScopeError } from '@solutions-studio/domain';
 import {
+  ApproveEpicArchitectureFoundationRequestDtoSchema,
   ApproveEpicBehavioralSpecRequestDtoSchema,
   CancelEpicCompilationRequestDtoSchema,
+  CompileEpicArchitectureFoundationRequestDtoSchema,
   CompileEpicBehavioralSpecRequestDtoSchema,
+  RecordGreenfieldSeedEvidenceRequestDtoSchema,
   RefreshAndResumeEpicCompilationRequestDtoSchema,
   RetryEpicCompilationRequestDtoSchema,
   StartEpicCompilationRequestDtoSchema
 } from '@solutions-studio/contracts';
 import type {
+  ApproveEpicArchitectureFoundationUseCase,
   ApproveEpicBehavioralSpecUseCase,
   CancelEpicCompilationUseCase,
+  CompileEpicArchitectureFoundationUseCase,
   CompileEpicBehavioralSpecUseCase,
+  ExportEpicArchitectureFoundationMarkdownUseCase,
+  GetEpicArchitectureFoundationUseCase,
   GetEpicBehavioralSpecUseCase,
   GetEpicCompilationCandidateUseCase,
+  RecordGreenfieldSeedEvidenceUseCase,
   RefreshAndResumeEpicCompilationUseCase,
   RetryEpicCompilationUseCase,
   StartEpicCompilationUseCase
@@ -29,6 +37,11 @@ export interface EpicCompilationRoutesOptions {
   readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
   readonly getEpicBehavioralSpecUseCase?: GetEpicBehavioralSpecUseCase;
   readonly approveEpicBehavioralSpecUseCase?: ApproveEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
+  readonly getEpicArchitectureFoundationUseCase?: GetEpicArchitectureFoundationUseCase;
+  readonly exportEpicArchitectureFoundationMarkdownUseCase?: ExportEpicArchitectureFoundationMarkdownUseCase;
+  readonly approveEpicArchitectureFoundationUseCase?: ApproveEpicArchitectureFoundationUseCase;
+  readonly recordGreenfieldSeedEvidenceUseCase?: RecordGreenfieldSeedEvidenceUseCase;
 }
 
 const InitiativeParamsSchema = z.object({
@@ -293,4 +306,116 @@ export async function epicCompilationRoutes(
       }
     );
   }
+
+  if (
+    options.compileEpicArchitectureFoundationUseCase &&
+    options.getEpicArchitectureFoundationUseCase &&
+    options.exportEpicArchitectureFoundationMarkdownUseCase &&
+    options.approveEpicArchitectureFoundationUseCase
+  ) {
+    const compileFoundation = options.compileEpicArchitectureFoundationUseCase;
+    const getFoundation = options.getEpicArchitectureFoundationUseCase;
+    const exportFoundation = options.exportEpicArchitectureFoundationMarkdownUseCase;
+    const approveFoundation = options.approveEpicArchitectureFoundationUseCase;
+
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/compile',
+      async (request, reply) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = CompileEpicArchitectureFoundationRequestDtoSchema.parse(request.body ?? {});
+        const result = await compileFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          actor: request.actor!,
+          ...(body.forceRecompile !== undefined ? { forceRecompile: body.forceRecompile } : {})
+        });
+        return reply.code(result.reusedExisting ? 200 : 201).send(result);
+      }
+    );
+
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        return getFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          actor: request.actor!
+        });
+      }
+    );
+
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/export',
+      async (request) => {
+        const { productId, initiativeId, candidateId, revisionId } =
+          BehavioralSpecRevisionParamsSchema.parse(request.params);
+        assertHeaderProductMatchesPath(request, productId);
+        return exportFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          revisionId,
+          actor: request.actor!
+        });
+      }
+    );
+
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/architecture-foundation/revisions/:revisionId/approve',
+      async (request) => {
+        const { productId, initiativeId, candidateId, revisionId } =
+          BehavioralSpecRevisionParamsSchema.parse(request.params);
+        assertHeaderProductMatchesPath(request, productId);
+        const body = ApproveEpicArchitectureFoundationRequestDtoSchema.parse(request.body ?? {});
+        return approveFoundation.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          revisionId,
+          rationale: body.rationale,
+          actor: request.actor!
+        });
+      }
+    );
+  }
+
+  if (options.recordGreenfieldSeedEvidenceUseCase) {
+    const recordSeedEvidence = options.recordGreenfieldSeedEvidenceUseCase;
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/seed-evidence',
+      async (request, reply) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = RecordGreenfieldSeedEvidenceRequestDtoSchema.parse(request.body ?? {});
+        const result = await recordSeedEvidence.execute({
+          productId,
+          initiativeId,
+          candidateId,
+          repositoryId: body.repositoryId,
+          gateRunEvidence: body.gateRunEvidence,
+          ciWorkflowConfigured: body.ciWorkflowConfigured,
+          ciRequiredCheckName: body.ciRequiredCheckName,
+          branchProtectionConfigured: body.branchProtectionConfigured,
+          requiredSdlcLabelsPresent: body.requiredSdlcLabelsPresent,
+          cleanWorkingTreeVerified: body.cleanWorkingTreeVerified,
+          repositoryRegisteredInSdlc: body.repositoryRegisteredInSdlc,
+          ...(body.notes ? { notes: body.notes } : {}),
+          ...(body.evidenceLimitations ? { evidenceLimitations: body.evidenceLimitations } : {}),
+          actor: request.actor!
+        });
+        return reply.code(201).send(result);
+      }
+    );
+  }
 }
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index da10463..c7afc3b 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -74,11 +74,16 @@ import type {
   RevokeArchitecturePolicyExceptionUseCase
 } from '../application/use-cases/architecture-policy/index.js';
 import type {
+  ApproveEpicArchitectureFoundationUseCase,
   ApproveEpicBehavioralSpecUseCase,
   CancelEpicCompilationUseCase,
+  CompileEpicArchitectureFoundationUseCase,
   CompileEpicBehavioralSpecUseCase,
+  ExportEpicArchitectureFoundationMarkdownUseCase,
+  GetEpicArchitectureFoundationUseCase,
   GetEpicBehavioralSpecUseCase,
   GetEpicCompilationCandidateUseCase,
+  RecordGreenfieldSeedEvidenceUseCase,
   RefreshAndResumeEpicCompilationUseCase,
   RetryEpicCompilationUseCase,
   StartEpicCompilationUseCase
@@ -429,6 +434,11 @@ export interface OrchestratorServerDependencies {
   readonly compileEpicBehavioralSpecUseCase?: CompileEpicBehavioralSpecUseCase;
   readonly getEpicBehavioralSpecUseCase?: GetEpicBehavioralSpecUseCase;
   readonly approveEpicBehavioralSpecUseCase?: ApproveEpicBehavioralSpecUseCase;
+  readonly compileEpicArchitectureFoundationUseCase?: CompileEpicArchitectureFoundationUseCase;
+  readonly getEpicArchitectureFoundationUseCase?: GetEpicArchitectureFoundationUseCase;
+  readonly exportEpicArchitectureFoundationMarkdownUseCase?: ExportEpicArchitectureFoundationMarkdownUseCase;
+  readonly approveEpicArchitectureFoundationUseCase?: ApproveEpicArchitectureFoundationUseCase;
+  readonly recordGreenfieldSeedEvidenceUseCase?: RecordGreenfieldSeedEvidenceUseCase;
   readonly listArchitecturePolicyProfilesUseCase?: ListArchitecturePolicyProfilesUseCase;
   readonly listArchitecturePoliciesUseCase?: ListArchitecturePoliciesUseCase;
   readonly getArchitecturePolicyUseCase?: GetArchitecturePolicyUseCase;
@@ -1265,6 +1275,30 @@ export function buildServer(
         : {}),
       ...(deps.approveEpicBehavioralSpecUseCase
         ? { approveEpicBehavioralSpecUseCase: deps.approveEpicBehavioralSpecUseCase }
+        : {}),
+      ...(deps.compileEpicArchitectureFoundationUseCase
+        ? {
+            compileEpicArchitectureFoundationUseCase:
+              deps.compileEpicArchitectureFoundationUseCase
+          }
+        : {}),
+      ...(deps.getEpicArchitectureFoundationUseCase
+        ? { getEpicArchitectureFoundationUseCase: deps.getEpicArchitectureFoundationUseCase }
+        : {}),
+      ...(deps.exportEpicArchitectureFoundationMarkdownUseCase
+        ? {
+            exportEpicArchitectureFoundationMarkdownUseCase:
+              deps.exportEpicArchitectureFoundationMarkdownUseCase
+          }
+        : {}),
+      ...(deps.approveEpicArchitectureFoundationUseCase
+        ? {
+            approveEpicArchitectureFoundationUseCase:
+              deps.approveEpicArchitectureFoundationUseCase
+          }
+        : {}),
+      ...(deps.recordGreenfieldSeedEvidenceUseCase
+        ? { recordGreenfieldSeedEvidenceUseCase: deps.recordGreenfieldSeedEvidenceUseCase }
         : {})
     });
   }
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
index e0a27b2..531424b 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
@@ -94,6 +94,8 @@ export const BACKUP_TABLES = [
   'epic_compilation_stage_outputs',
   'epic_behavioral_spec_revisions',
   'epic_candidate_confirmed_observations',
+  'epic_architecture_foundation_revisions',
+  'epic_greenfield_seed_evidence',
   'product_architecture_policies',
   'architecture_policy_revisions',
   'architecture_policy_exceptions',
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index d955da3..e4c4f94 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -159,6 +159,8 @@ export class RestoreService {
         DELETE FROM architecture_policy_exceptions;
         DELETE FROM architecture_policy_revisions;
         DELETE FROM product_architecture_policies;
+        DELETE FROM epic_greenfield_seed_evidence;
+        DELETE FROM epic_architecture_foundation_revisions;
         DELETE FROM backlog_export_history;
         DELETE FROM backlog_export_mappings;
         DELETE FROM epic_candidate_confirmed_observations;
@@ -2471,6 +2473,76 @@ export class RestoreService {
         );
       }
 
+      // 47. epic_architecture_foundation_revisions (sort by revision_number ASC so supersedes_revision_id FK is satisfied)
+      const foundationRevisions = [
+        ...(await loadRows('epic_architecture_foundation_revisions'))
+      ].sort((a, b) => Number(a.revision_number) - Number(b.revision_number));
+      for (const row of foundationRevisions) {
+        await tx.query(
+          `INSERT INTO epic_architecture_foundation_revisions (
+             id, foundation_id, product_id, initiative_id, candidate_id, revision_number,
+             supersedes_revision_id, status, authority_classification, planning_mode,
+             modeling_profile, foundation_input_digest, domain_model_digest,
+             adr_bundle_digest, bootstrap_spec_digest, foundation_content_digest,
+             created_by, created_at, payload_json
+           ) VALUES (
+             $1, $2, $3, $4, $5, $6,
+             $7, $8, $9, $10,
+             $11, $12, $13,
+             $14, $15, $16,
+             $17, $18, $19::jsonb
+           );`,
+          [
+            row.id,
+            row.foundation_id,
+            row.product_id,
+            row.initiative_id,
+            row.candidate_id,
+            row.revision_number,
+            row.supersedes_revision_id ?? null,
+            row.status,
+            row.authority_classification,
+            row.planning_mode,
+            row.modeling_profile,
+            row.foundation_input_digest,
+            row.domain_model_digest,
+            row.adr_bundle_digest,
+            row.bootstrap_spec_digest,
+            row.foundation_content_digest,
+            row.created_by,
+            row.created_at,
+            jsonCol(row.payload_json)
+          ]
+        );
+      }
+
+      // 48. epic_greenfield_seed_evidence
+      for (const row of await loadRows('epic_greenfield_seed_evidence')) {
+        await tx.query(
+          `INSERT INTO epic_greenfield_seed_evidence (
+             id, product_id, initiative_id, candidate_id,
+             repository_id, repository_snapshot_id, commit_sha,
+             seed_evidence_digest, recorded_at, payload_json
+           ) VALUES (
+             $1, $2, $3, $4,
+             $5, $6, $7,
+             $8, $9, $10::jsonb
+           );`,
+          [
+            row.id,
+            row.product_id,
+            row.initiative_id,
+            row.candidate_id,
+            row.repository_id,
+            row.repository_snapshot_id,
+            row.commit_sha,
+            row.seed_evidence_digest,
+            row.recorded_at,
+            jsonCol(row.payload_json)
+          ]
+        );
+      }
+
       // 47. product_architecture_policies
       for (const row of await loadRows('product_architecture_policies')) {
         await tx.query(
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
index 0e073e8..f474b61 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
@@ -7,6 +7,8 @@ import {
   computeCandidateDigest,
   createEpicCompilationInputManifest,
   createEpicCompilationStageOutputId,
+  EpicArchitectureFoundationApprovalBlockedError,
+  EpicArchitectureFoundationNotFoundError,
   EpicBehavioralSpecApprovalBlockedError,
   EpicBehavioralSpecNotFoundError,
   EpicCompilationCandidateNotFoundError,
@@ -15,6 +17,8 @@ import {
   StaleJobAttemptError,
   type BackgroundJobId,
   type ConfirmedDesignObservation,
+  type EpicArchitectureFoundationRevision,
+  type EpicArchitectureFoundationRevisionId,
   type EpicBehavioralSpecRevision,
   type EpicBehavioralSpecRevisionId,
   type EpicCompilationCandidate,
@@ -23,10 +27,12 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type GreenfieldSeedEvidence,
   type InitiativeId,
   type Instant,
   type JobAttemptId,
   type ProductId,
+  type RegisteredRepositoryId,
   type RequirementsBaselineId
 } from '@solutions-studio/domain';
 import {
@@ -72,6 +78,8 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
   private readonly candidatesDir: string;
   private readonly outputsDir: string;
   private readonly behavioralSpecsDir: string;
+  private readonly architectureFoundationsDir: string;
+  private readonly seedEvidenceDir: string;
   private mutex: Promise<void> = Promise.resolve();
 
   constructor(
@@ -81,6 +89,38 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
     this.candidatesDir = path.join(baseDir, 'epic-compilation', 'candidates');
     this.outputsDir = path.join(baseDir, 'epic-compilation', 'stage-outputs');
     this.behavioralSpecsDir = path.join(baseDir, 'epic-compilation', 'behavioral-specs');
+    this.architectureFoundationsDir = path.join(
+      baseDir,
+      'epic-compilation',
+      'architecture-foundations'
+    );
+    this.seedEvidenceDir = path.join(baseDir, 'epic-compilation', 'seed-evidence');
+  }
+
+  private architectureFoundationFilePath(candidateId: string): string {
+    return path.join(this.architectureFoundationsDir, `${encodeURIComponent(candidateId)}.json`);
+  }
+
+  private seedEvidenceFilePath(candidateId: string): string {
+    return path.join(this.seedEvidenceDir, `${encodeURIComponent(candidateId)}.json`);
+  }
+
+  private async readAllArchitectureFoundations(): Promise<EpicArchitectureFoundationRevision[]> {
+    try {
+      const entries = await fs.readdir(this.architectureFoundationsDir);
+      const out: EpicArchitectureFoundationRevision[] = [];
+      for (const entry of entries) {
+        if (!entry.endsWith('.json')) continue;
+        const list = await readJson<EpicArchitectureFoundationRevision[]>(
+          path.join(this.architectureFoundationsDir, entry)
+        );
+        if (list) out.push(...list);
+      }
+      return out;
+    } catch (err) {
+      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
+      throw err;
+    }
   }
 
   private behavioralSpecFilePath(candidateId: string): string {
@@ -672,4 +712,122 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
       .filter((entry) => entry.productId === productId)
       .map((entry) => entry.observation);
   }
+
+  async createArchitectureFoundationRevision(
+    revision: EpicArchitectureFoundationRevision
+  ): Promise<EpicArchitectureFoundationRevision> {
+    return this.withMutex(async () => {
+      const filePath = this.architectureFoundationFilePath(revision.candidateId);
+      const existing = (await readJson<EpicArchitectureFoundationRevision[]>(filePath)) ?? [];
+      const updated = existing.map((item) => {
+        if (
+          revision.supersedesRevisionId &&
+          item.id === revision.supersedesRevisionId &&
+          item.productId === revision.productId
+        ) {
+          return Object.freeze({
+            ...item,
+            status: 'SUPERSEDED' as const,
+            authorityClassification: 'superseded-foundation' as const,
+            supersededByRevisionId: revision.id
+          });
+        }
+        return item;
+      });
+      updated.push(revision);
+      await writeJsonAtomic(filePath, updated);
+      return revision;
+    });
+  }
+
+  async getLatestArchitectureFoundationRevision(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const items = await this.listArchitectureFoundationRevisions(candidateId, productId);
+    return items[0];
+  }
+
+  async getArchitectureFoundationRevision(
+    revisionId: EpicArchitectureFoundationRevisionId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const all = await this.readAllArchitectureFoundations();
+    return all.find((item) => item.id === revisionId && item.productId === productId);
+  }
+
+  async listArchitectureFoundationRevisions(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicArchitectureFoundationRevision[]> {
+    const existing =
+      (await readJson<EpicArchitectureFoundationRevision[]>(
+        this.architectureFoundationFilePath(candidateId)
+      )) ?? [];
+    return existing
+      .filter((item) => item.productId === productId && item.candidateId === candidateId)
+      .sort((a, b) => b.revisionNumber - a.revisionNumber);
+  }
+
+  async approveArchitectureFoundationRevision(input: {
+    readonly revisionId: EpicArchitectureFoundationRevisionId;
+    readonly productId: ProductId;
+    readonly updatedRevision: EpicArchitectureFoundationRevision;
+  }): Promise<EpicArchitectureFoundationRevision> {
+    return this.withMutex(async () => {
+      const filePath = this.architectureFoundationFilePath(input.updatedRevision.candidateId);
+      const existing = (await readJson<EpicArchitectureFoundationRevision[]>(filePath)) ?? [];
+      const idx = existing.findIndex(
+        (item) => item.id === input.revisionId && item.productId === input.productId
+      );
+      if (idx === -1) {
+        throw new EpicArchitectureFoundationNotFoundError(input.revisionId, input.productId);
+      }
+      const current = existing[idx];
+      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
+        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
+          `Foundation revision in status '${current.status}' cannot be approved`
+        ]);
+      }
+      const next = [...existing];
+      next[idx] = input.updatedRevision;
+      await writeJsonAtomic(filePath, next);
+      return input.updatedRevision;
+    });
+  }
+
+  async recordGreenfieldSeedEvidence(
+    evidence: GreenfieldSeedEvidence
+  ): Promise<GreenfieldSeedEvidence> {
+    return this.withMutex(async () => {
+      const filePath = this.seedEvidenceFilePath(evidence.candidateId);
+      const existing = (await readJson<GreenfieldSeedEvidence[]>(filePath)) ?? [];
+      existing.push(evidence);
+      await writeJsonAtomic(filePath, existing);
+      return evidence;
+    });
+  }
+
+  async getLatestGreenfieldSeedEvidence(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly repositoryId?: RegisteredRepositoryId;
+  }): Promise<GreenfieldSeedEvidence | undefined> {
+    const items = await this.listGreenfieldSeedEvidence(input.candidateId, input.productId);
+    if (input.repositoryId) {
+      return items.find((e) => e.observedFacts.repositoryId === input.repositoryId);
+    }
+    return items[0];
+  }
+
+  async listGreenfieldSeedEvidence(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly GreenfieldSeedEvidence[]> {
+    const existing =
+      (await readJson<GreenfieldSeedEvidence[]>(this.seedEvidenceFilePath(candidateId))) ?? [];
+    return existing
+      .filter((item) => item.productId === productId && item.candidateId === candidateId)
+      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
index 7a46acf..24204a1 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
@@ -5,6 +5,8 @@ import {
   computeCandidateDigest,
   createEpicCompilationInputManifest,
   createEpicCompilationStageOutputId,
+  EpicArchitectureFoundationApprovalBlockedError,
+  EpicArchitectureFoundationNotFoundError,
   EpicBehavioralSpecApprovalBlockedError,
   EpicBehavioralSpecNotFoundError,
   EpicCompilationCandidateNotFoundError,
@@ -17,6 +19,8 @@ import {
   type BackgroundJob,
   type BackgroundJobId,
   type ConfirmedDesignObservation,
+  type EpicArchitectureFoundationRevision,
+  type EpicArchitectureFoundationRevisionId,
   type EpicBehavioralSpecRevision,
   type EpicBehavioralSpecRevisionId,
   type EpicCompilationCandidate,
@@ -25,11 +29,13 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type GreenfieldSeedEvidence,
   type InitiativeId,
   type Instant,
   type JobAttemptId,
   type JobResultReference,
   type ProductId,
+  type RegisteredRepositoryId,
   type RequirementsBaselineId
 } from '@solutions-studio/domain';
 import {
@@ -1025,4 +1031,228 @@ export class PostgresEpicCompilationRepository implements IEpicCompilationReposi
     );
     return res.rows.map((r) => parsePayload<ConfirmedDesignObservation>(r.payload_json));
   }
+
+  async createArchitectureFoundationRevision(
+    revision: EpicArchitectureFoundationRevision
+  ): Promise<EpicArchitectureFoundationRevision> {
+    return this.db.transaction(async (client) => {
+      if (revision.supersedesRevisionId) {
+        const prevRes = await client.query<PayloadRow>(
+          `SELECT payload_json FROM epic_architecture_foundation_revisions
+           WHERE id = $1 AND product_id = $2
+           FOR UPDATE`,
+          [revision.supersedesRevisionId, revision.productId]
+        );
+        if (prevRes.rows.length > 0) {
+          const prev = parsePayload<EpicArchitectureFoundationRevision>(prevRes.rows[0].payload_json);
+          const superseded: EpicArchitectureFoundationRevision = Object.freeze({
+            ...prev,
+            status: 'SUPERSEDED',
+            authorityClassification: 'superseded-foundation',
+            supersededByRevisionId: revision.id
+          });
+          await client.query(
+            `UPDATE epic_architecture_foundation_revisions
+             SET status = $1,
+                 authority_classification = $2,
+                 payload_json = $3::jsonb
+             WHERE id = $4 AND product_id = $5`,
+            [
+              superseded.status,
+              superseded.authorityClassification,
+              JSON.stringify(superseded),
+              superseded.id,
+              superseded.productId
+            ]
+          );
+        }
+      }
+
+      await client.query(
+        `INSERT INTO epic_architecture_foundation_revisions (
+           id, foundation_id, product_id, initiative_id, candidate_id, revision_number,
+           supersedes_revision_id, status, authority_classification, planning_mode,
+           modeling_profile, foundation_input_digest, domain_model_digest,
+           adr_bundle_digest, bootstrap_spec_digest, foundation_content_digest,
+           created_by, created_at, payload_json
+         ) VALUES (
+           $1, $2, $3, $4, $5, $6,
+           $7, $8, $9, $10,
+           $11, $12, $13,
+           $14, $15, $16,
+           $17, $18, $19::jsonb
+         )`,
+        [
+          revision.id,
+          revision.foundationId,
+          revision.productId,
+          revision.initiativeId,
+          revision.candidateId,
+          revision.revisionNumber,
+          revision.supersedesRevisionId ?? null,
+          revision.status,
+          revision.authorityClassification,
+          revision.planningMode,
+          revision.modelingProfile,
+          revision.foundationInputDigest,
+          revision.domainModelDigest,
+          revision.adrBundleDigest,
+          revision.bootstrapSpecDigest,
+          revision.foundationContentDigest,
+          revision.createdBy,
+          revision.createdAt,
+          JSON.stringify(revision)
+        ]
+      );
+      return revision;
+    });
+  }
+
+  async getLatestArchitectureFoundationRevision(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_architecture_foundation_revisions
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY revision_number DESC
+       LIMIT 1`,
+      [candidateId, productId]
+    );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
+  }
+
+  async getArchitectureFoundationRevision(
+    revisionId: EpicArchitectureFoundationRevisionId,
+    productId: ProductId
+  ): Promise<EpicArchitectureFoundationRevision | undefined> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_architecture_foundation_revisions
+       WHERE id = $1 AND product_id = $2`,
+      [revisionId, productId]
+    );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
+  }
+
+  async listArchitectureFoundationRevisions(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicArchitectureFoundationRevision[]> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_architecture_foundation_revisions
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY revision_number DESC`,
+      [candidateId, productId]
+    );
+    return res.rows.map((r) => parsePayload<EpicArchitectureFoundationRevision>(r.payload_json));
+  }
+
+  async approveArchitectureFoundationRevision(input: {
+    readonly revisionId: EpicArchitectureFoundationRevisionId;
+    readonly productId: ProductId;
+    readonly updatedRevision: EpicArchitectureFoundationRevision;
+  }): Promise<EpicArchitectureFoundationRevision> {
+    return this.db.transaction(async (client) => {
+      const res = await client.query<PayloadRow>(
+        `SELECT payload_json FROM epic_architecture_foundation_revisions
+         WHERE id = $1 AND product_id = $2
+         FOR UPDATE`,
+        [input.revisionId, input.productId]
+      );
+      if (res.rows.length === 0) {
+        throw new EpicArchitectureFoundationNotFoundError(input.revisionId, input.productId);
+      }
+      const current = parsePayload<EpicArchitectureFoundationRevision>(res.rows[0].payload_json);
+      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
+        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
+          `Foundation revision in status '${current.status}' cannot be approved`
+        ]);
+      }
+      await client.query(
+        `UPDATE epic_architecture_foundation_revisions
+         SET status = $1,
+             authority_classification = $2,
+             foundation_content_digest = $3,
+             payload_json = $4::jsonb
+         WHERE id = $5 AND product_id = $6`,
+        [
+          input.updatedRevision.status,
+          input.updatedRevision.authorityClassification,
+          input.updatedRevision.foundationContentDigest,
+          JSON.stringify(input.updatedRevision),
+          input.revisionId,
+          input.productId
+        ]
+      );
+      return input.updatedRevision;
+    });
+  }
+
+  async recordGreenfieldSeedEvidence(
+    evidence: GreenfieldSeedEvidence
+  ): Promise<GreenfieldSeedEvidence> {
+    await this.db.query(
+      `INSERT INTO epic_greenfield_seed_evidence (
+         id, product_id, initiative_id, candidate_id,
+         repository_id, repository_snapshot_id, commit_sha,
+         seed_evidence_digest, recorded_at, payload_json
+       ) VALUES (
+         $1, $2, $3, $4,
+         $5, $6, $7,
+         $8, $9, $10::jsonb
+       )`,
+      [
+        evidence.id,
+        evidence.productId,
+        evidence.initiativeId,
+        evidence.candidateId,
+        evidence.observedFacts.repositoryId,
+        evidence.observedFacts.repositorySnapshotId,
+        evidence.observedFacts.commitSha,
+        evidence.seedEvidenceDigest,
+        evidence.recordedAt,
+        JSON.stringify(evidence)
+      ]
+    );
+    return evidence;
+  }
+
+  async getLatestGreenfieldSeedEvidence(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly repositoryId?: RegisteredRepositoryId;
+  }): Promise<GreenfieldSeedEvidence | undefined> {
+    const res = input.repositoryId
+      ? await this.db.query<PayloadRow>(
+          `SELECT payload_json FROM epic_greenfield_seed_evidence
+           WHERE candidate_id = $1 AND product_id = $2 AND repository_id = $3
+           ORDER BY recorded_at DESC
+           LIMIT 1`,
+          [input.candidateId, input.productId, input.repositoryId]
+        )
+      : await this.db.query<PayloadRow>(
+          `SELECT payload_json FROM epic_greenfield_seed_evidence
+           WHERE candidate_id = $1 AND product_id = $2
+           ORDER BY recorded_at DESC
+           LIMIT 1`,
+          [input.candidateId, input.productId]
+        );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<GreenfieldSeedEvidence>(res.rows[0].payload_json);
+  }
+
+  async listGreenfieldSeedEvidence(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly GreenfieldSeedEvidence[]> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_greenfield_seed_evidence
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY recorded_at DESC`,
+      [candidateId, productId]
+    );
+    return res.rows.map((r) => parsePayload<GreenfieldSeedEvidence>(r.payload_json));
+  }
 }
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index f5e5df4..b899438 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(26);
+        expect(status.currentVersion).toBe(27);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(26);
+        expect(readyBody.database?.details?.currentMigration).toBe(27);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts b/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts
index a15e48b..6725161 100644
--- a/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts
+++ b/apps/orchestrator/test/unit/persistence/EpicCompilationRepository.test.ts
@@ -5,24 +5,34 @@ import { afterEach, describe, expect, it } from 'vitest';
 import {
   BEHAVIORAL_SPEC_SECTION_KEYS,
   BEHAVIORAL_SPEC_SECTION_TITLES,
+  computeSelectiveStageInvalidation,
   createBackgroundJob,
+  createEpicArchitectureFoundationId,
+  createEpicArchitectureFoundationRevision,
+  createEpicArchitectureFoundationRevisionId,
   createEpicBehavioralSpecRevision,
   createEpicCompilationCandidate,
   createEpicCompilationInputManifest,
   createEpicCompilationTarget,
+  createGreenfieldSeedEvidence,
+  createGreenfieldSeedEvidenceId,
   createInitiative,
   createInitiativeId,
   createInstant,
   createJobInputManifest,
   createProduct,
   createProductId,
+  createVerifiedGreenfieldSeedEvidenceRef,
   evaluateEpicCompilationReadiness,
   type BehavioralSpecSection,
+  type EpicArchitectureFoundationRevision,
   type EpicBehavioralSpecRevision,
   type ProductId
 } from '@solutions-studio/domain';
 import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
 import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
+import { BackupService } from '../../../src/infrastructure/persistence/backup/BackupService.js';
+import { RestoreService } from '../../../src/infrastructure/persistence/backup/RestoreService.js';
 import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
 import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
 import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
@@ -326,4 +336,525 @@ describe('EpicCompilationRepository behavioral spec persistence contract', () =>
     const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
     await runContractTests(repo);
   });
+
+  function makeFoundationRevision(
+    id: string,
+    revisionNumber: number,
+    supersedesRevisionId?: string
+  ): EpicArchitectureFoundationRevision {
+    return createEpicArchitectureFoundationRevision({
+      id: createEpicArchitectureFoundationRevisionId(id),
+      foundationId: createEpicArchitectureFoundationId('eaf-1'),
+      productId: 'prod-1',
+      initiativeId: 'init-1',
+      candidateId: 'cand-1',
+      revisionNumber,
+      ...(supersedesRevisionId
+        ? { supersedesRevisionId: createEpicArchitectureFoundationRevisionId(supersedesRevisionId) }
+        : {}),
+      status: 'READY_FOR_APPROVAL',
+      authorityClassification: 'proposed-foundation',
+      planningMode: 'greenfield-foundation',
+      modelingProfile: 'pragmatic-ddd-clean-architecture',
+      pinnedInputs: {
+        policyId: 'pol-1',
+        policyRevisionId: 'polrev-1',
+        policyRevisionNumber: 1,
+        policyDigest: SHA256_A,
+        effectivePolicyDigest: SHA256_B,
+        policyProfileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
+        appliedExceptionRefs: [],
+        approvedBaselineId: 'base-1' as never,
+        approvedBaselineDigest: SHA256_A,
+        pinnedSourceRevisions: [],
+        pinnedDecisionRevisions: [],
+        targetContext: {
+          targetMode: 'greenfield-planning-only',
+          targetStatus: 'prospective-unseeded',
+          architectureOrigin: 'greenfield',
+          prospectiveRepositorySlug: 'repo-green',
+          repoEvidenceState: 'declared-unseeded-empty'
+        }
+      },
+      rationaleSummary: 'Modular monolith for core billing.',
+      modelingSizingRationale: 'Pragmatic DDD fits multi-invariant billing.',
+      technologyChoices: [
+        {
+          choiceKey: 'lang-ts',
+          category: 'language',
+          selection: 'TypeScript',
+          rationale: 'Policy default',
+          materiality: 'advisory',
+          alignedWithPolicy: true,
+          requiresFounderApproval: false,
+          policyRuleKeys: ['dependency-direction']
+        }
+      ],
+      ubiquitousLanguage: [
+        {
+          term: 'Invoice',
+          definition: 'Billing document.',
+          contextKey: 'billing',
+          requirementRevisionIds: ['reqrev-1' as never]
+        }
+      ],
+      boundedContexts: [
+        {
+          contextKey: 'billing',
+          name: 'Billing',
+          responsibility: 'Manages invoices.',
+          ownership: 'Core',
+          requirementRevisionIds: ['reqrev-1' as never]
+        }
+      ],
+      interactionContracts: [],
+      domainModel: {
+        modelingStyle: 'pragmatic-ddd',
+        entities: [
+          {
+            name: 'Invoice',
+            contextKey: 'billing',
+            responsibility: 'Tracks invoice state.',
+            keyAttributes: ['id', 'status'],
+            requirementRevisionIds: ['reqrev-1' as never]
+          }
+        ],
+        valueObjects: [],
+        aggregates: [],
+        invariants: [
+          {
+            invariantId: 'inv-1',
+            contextKey: 'billing',
+            statement: 'Paid invoice cannot revert to draft.',
+            enforcementPoint: 'Invoice',
+            testableCondition: 'Throws DomainError.',
+            requirementRevisionIds: ['reqrev-1' as never]
+          }
+        ],
+        ownershipAndTransactionBoundaries: []
+      },
+      layerArchitecture: {
+        layers: [
+          {
+            layer: 'domain',
+            responsibilities: ['Pure domain logic'],
+            allowedDependencies: [],
+            forbiddenDependencies: ['infrastructure', 'presentation']
+          }
+        ],
+        applicationPorts: [],
+        compositionRoots: [],
+        packageModuleDirection: {
+          allowedDirections: ['presentation -> application -> domain'],
+          forbiddenDirections: ['domain -> infrastructure']
+        },
+        dependencyRestrictions: [
+          {
+            restrictionKey: 'domain-purity',
+            rule: 'Domain has no infrastructure imports.',
+            policyRuleKeys: ['dependency-direction'],
+            deterministicCheckable: true
+          }
+        ]
+      },
+      testStrategy: {
+        unit: ['Domain invariant tests'],
+        contract: ['Repository contract tests'],
+        integration: ['API tests'],
+        boundaryCheck: ['dependency-cruiser'],
+        adversarialAndRegression: ['Invalid state tests']
+      },
+      adrDrafts: [
+        {
+          adrKey: 'ADR-001',
+          title: 'Adopt modular monolith',
+          status: 'proposed',
+          context: 'Single deployable.',
+          decision: 'Modular monolith.',
+          consequences: ['Simple ops'],
+          materiality: 'material',
+          policyRuleKeys: ['dependency-direction'],
+          requirementRevisionIds: ['reqrev-1' as never],
+          requiresFounderApproval: true
+        }
+      ],
+      bootstrapSpecification: {
+        applicable: true,
+        onboardingGuideReference: 'docs/onboarding-a-repository.md',
+        planningOnlyDisclaimer: 'PLANNING-ONLY — NOT EXECUTION-READY',
+        checklistItems: [
+          {
+            stepId: 'op-step-1-workspace-lockfile',
+            order: 1,
+            title: 'Initialize workspace',
+            instructions: 'Run pnpm init and commit pnpm-lock.yaml.',
+            onboardingGuideSection: 'docs/onboarding-a-repository.md#workspace',
+            verificationExpectation: 'Lockfile committed.',
+            executionOwner: 'operator-manual-outside-studio',
+            executableInSdlcGraph: false
+          }
+        ],
+        evidenceLimitations: 'Snapshots observe committed files only.'
+      },
+      foundationWorkPlan: {
+        operatorPreAdmissionGate: {
+          checklistStepIds: ['op-step-1-workspace-lockfile'],
+          executableInSdlcGraph: false,
+          note: 'Manual operator steps only.'
+        },
+        executableFoundationStories: [
+          {
+            storyKey: 'story-1',
+            title: 'Implement billing domain',
+            intent: 'Build Invoice entity and invariants.',
+            boundedContextKey: 'billing',
+            layerScope: ['domain'],
+            prerequisites: [],
+            requiredPolicyRuleKeys: ['dependency-direction'],
+            requiredInvariantIds: ['inv-1'],
+            acceptanceCriteriaSeeds: ['Unit tests pass.'],
+            postSeedOnly: true
+          }
+        ]
+      },
+      createdBy: 'actor-1',
+      createdAt: NOW
+    });
+  }
+
+  function makeSeedEvidence(
+    id: string,
+    commitSha: string,
+    snapshotId: string,
+    recordedAt = NOW
+  ) {
+    return createGreenfieldSeedEvidence({
+      id: createGreenfieldSeedEvidenceId(id),
+      productId: 'prod-1',
+      initiativeId: 'init-1',
+      candidateId: 'cand-1',
+      observedFacts: {
+        repositoryId: 'repo-1',
+        repositorySlug: 'repo-green',
+        repositorySnapshotId: snapshotId,
+        commitSha,
+        manifestDigest: SHA256_A,
+        observedFiles: ['package.json', 'pnpm-lock.yaml', '.dependency-cruiser.cjs', '.ai-orchestrator.json'],
+        observedLockfilePresent: true,
+        observedTestFilePresent: true,
+        observedBoundaryConfigPresent: true
+      },
+      gateRunEvidence: {
+        build: { command: 'pnpm build', passed: true, executedAt: NOW, summary: 'Build passed' },
+        lint: { command: 'pnpm lint', passed: true, executedAt: NOW, summary: 'Lint passed' },
+        typecheck: {
+          command: 'pnpm typecheck',
+          passed: true,
+          executedAt: NOW,
+          summary: 'Typecheck passed'
+        },
+        test: {
+          command: 'pnpm test',
+          passed: true,
+          executedAt: NOW,
+          summary: '3 tests passed',
+          executedTestCount: 3
+        },
+        boundaryCheck: {
+          command: 'pnpm boundaries',
+          passed: true,
+          executedAt: NOW,
+          summary: 'Boundaries passed'
+        },
+        boundaryViolationSmokeTest: {
+          deliberateViolationCommand: 'pnpm boundaries',
+          deliberateViolationFailedAsExpected: true,
+          restoredSeedPassed: true,
+          summary: 'Verified boundary violation failed then restored seed passed'
+        }
+      },
+      operatorAttestation: {
+        attestedBy: 'founder-1',
+        actorType: 'human',
+        attestedAt: NOW,
+        ciWorkflowConfigured: true,
+        ciRequiredCheckName: 'ci / verify',
+        branchProtectionConfigured: true,
+        requiredSdlcLabelsPresent: true,
+        cleanWorkingTreeVerified: true,
+        repositoryRegisteredInSdlc: true
+      },
+      evidenceLimitations: 'External CI/branch protection attested by operator.',
+      recordedAt
+    });
+  }
+
+  async function runFoundationAndSeedContractTests(
+    repo: IEpicCompilationRepository,
+    jobRepo: PostgresBackgroundJobRepository | FilesystemBackgroundJobRepository
+  ) {
+    const SHA1_A = 'a'.repeat(40);
+    const SHA1_B = 'b'.repeat(40);
+
+    await seedCandidate(repo);
+
+    // 1. Architecture foundation revisions: append-only history, supersession, approval, product isolation
+    const fRev1 = makeFoundationRevision('eafrev-1', 1);
+    await repo.createArchitectureFoundationRevision(fRev1);
+
+    const fRev2 = makeFoundationRevision('eafrev-2', 2, 'eafrev-1');
+    await repo.createArchitectureFoundationRevision(fRev2);
+
+    const fLatest = await repo.getLatestArchitectureFoundationRevision('cand-1' as never, 'prod-1' as ProductId);
+    expect(fLatest?.id).toBe('eafrev-2');
+    expect(fLatest?.revisionNumber).toBe(2);
+
+    const fHistory = await repo.listArchitectureFoundationRevisions('cand-1' as never, 'prod-1' as ProductId);
+    expect(fHistory.map((r) => r.id)).toEqual(['eafrev-2', 'eafrev-1']);
+    expect(fHistory[1]?.status).toBe('SUPERSEDED');
+
+    // Product isolation
+    expect(
+      await repo.getLatestArchitectureFoundationRevision('cand-1' as never, 'prod-other' as ProductId)
+    ).toBeUndefined();
+    expect(
+      await repo.getArchitectureFoundationRevision('eafrev-2' as never, 'prod-other' as ProductId)
+    ).toBeUndefined();
+
+    // Approval & double-approval rejection
+    const approvedFRev2 = createEpicArchitectureFoundationRevision({
+      ...fRev2,
+      status: 'APPROVED',
+      authorityClassification: 'founder-approved-foundation',
+      approvalRecord: {
+        approvedBy: 'founder-1' as never,
+        actorType: 'human',
+        approvedAt: NOW,
+        rationale: 'Approved greenfield foundation',
+        pinnedFoundationContentDigest: fRev2.foundationContentDigest
+      }
+    });
+    await repo.approveArchitectureFoundationRevision({
+      revisionId: fRev2.id,
+      productId: 'prod-1' as ProductId,
+      updatedRevision: approvedFRev2
+    });
+    const fetchedApproved = await repo.getArchitectureFoundationRevision(
+      fRev2.id,
+      'prod-1' as ProductId
+    );
+    expect(fetchedApproved?.status).toBe('APPROVED');
+    expect(fetchedApproved?.approvalRecord?.rationale).toBe('Approved greenfield foundation');
+
+    await expect(
+      repo.approveArchitectureFoundationRevision({
+        revisionId: fRev2.id,
+        productId: 'prod-1' as ProductId,
+        updatedRevision: approvedFRev2
+      })
+    ).rejects.toThrow(/cannot be approved/);
+
+    // 2. GreenfieldSeedEvidence persistence + product isolation
+    const seed1 = makeSeedEvidence('gfseed-1', SHA1_A, 'rsnap-1', createInstant('2026-12-22T12:00:00.000Z'));
+    const seed2 = makeSeedEvidence('gfseed-2', SHA1_B, 'rsnap-2', createInstant('2026-12-22T12:05:00.000Z'));
+    await repo.recordGreenfieldSeedEvidence(seed1);
+    await repo.recordGreenfieldSeedEvidence(seed2);
+
+    const latestSeed = await repo.getLatestGreenfieldSeedEvidence({
+      candidateId: 'cand-1' as never,
+      productId: 'prod-1' as ProductId,
+      repositoryId: 'repo-1' as never
+    });
+    expect(latestSeed?.id).toBe('gfseed-2');
+    expect(latestSeed?.observedFacts.commitSha).toBe(SHA1_B);
+
+    const allSeeds = await repo.listGreenfieldSeedEvidence('cand-1' as never, 'prod-1' as ProductId);
+    expect(allSeeds).toHaveLength(2);
+    expect(
+      await repo.listGreenfieldSeedEvidence('cand-1' as never, 'prod-other' as ProductId)
+    ).toHaveLength(0);
+
+    // 3. Greenfield-seeded target round-trip
+    const seededManifest = createEpicCompilationInputManifest({
+      productId: 'prod-1',
+      initiativeId: 'init-1',
+      originKind: 'direct-epic',
+      target: createEpicCompilationTarget({
+        mode: 'registered-execution',
+        targetStatus: 'pinned-verified',
+        architectureOrigin: 'greenfield-seeded',
+        repositoryId: 'repo-1' as never,
+        repositorySlug: 'repo-green',
+        commitSha: SHA1_B,
+        repositorySnapshotId: 'rsnap-2' as never,
+        repositorySnapshotManifestDigest: SHA256_A,
+        verifiedSeedEvidenceRef: createVerifiedGreenfieldSeedEvidenceRef({
+          seedEvidenceId: seed2.id,
+          seedEvidenceDigest: seed2.seedEvidenceDigest,
+          repositoryId: 'repo-1',
+          repositorySnapshotId: 'rsnap-2',
+          commitSha: SHA1_B,
+          manifestDigest: SHA256_A,
+          attestedBy: 'founder-1',
+          attestedAt: NOW,
+          verificationSummary: 'Seeded at commit b'
+        })
+      }),
+      approvedBaselineId: 'base-1' as never,
+      approvedBaselineDigest: SHA256_A,
+      pinnedSourceRevisions: [],
+      pinnedDecisionRevisions: [],
+      designBranch: { mode: 'no-design', required: false }
+    });
+    const claimed = await jobRepo.claimNextQueuedJob({
+      workerId: 'worker-test',
+      attemptId: 'att-1' as never,
+      now: NOW,
+      leaseExpiresAt: '2026-12-22T12:05:00.000Z' as never
+    });
+    expect(claimed?.id).toBe('job-1');
+    await jobRepo.transitionJobToWaiting({
+      waitingStatus: 'waiting-for-bootstrap-evidence',
+      jobId: 'job-1' as never,
+      productId: 'prod-1' as ProductId,
+      attemptId: 'att-1' as never,
+      workerId: 'worker-test',
+      now: NOW,
+      progress: {
+        currentStageKey: 'resolve-architecture-and-foundation',
+        currentStageLabel: 'Resolve Architecture & Foundation',
+        completedStages: 1,
+        totalStages: 7,
+        percent: 14,
+        message: 'Waiting for bootstrap evidence',
+        updatedAt: NOW
+      },
+      waitingReason: 'Waiting for seed evidence'
+    });
+
+    const candBefore = await repo.getCandidate('cand-1' as never, 'prod-1' as ProductId);
+    const inv = computeSelectiveStageInvalidation(
+      candBefore!.inputManifest.stageInputDigests,
+      seededManifest.stageInputDigests
+    );
+    const seededReadiness = evaluateEpicCompilationReadiness({
+      inputManifest: seededManifest,
+      evaluatedAt: NOW
+    });
+    await repo.applyRefreshAndSelectiveInvalidationAtomic({
+      candidateId: 'cand-1' as never,
+      productId: 'prod-1' as ProductId,
+      actorId: 'actor-1' as never,
+      nextManifest: seededManifest,
+      invalidatedStages: inv.invalidatedStages,
+      invalidationReasons: inv.invalidationReasons,
+      nextReadiness: seededReadiness,
+      updatedJobManifest: claimed!.inputManifest,
+      rationale: 'Reconcile greenfield seed evidence',
+      now: NOW
+    });
+    const loadedSeeded = await repo.getCandidate('cand-1' as never, 'prod-1' as ProductId);
+    expect(loadedSeeded?.inputManifest.target.mode).toBe('registered-execution');
+    if (loadedSeeded?.inputManifest.target.mode === 'registered-execution') {
+      expect(loadedSeeded.inputManifest.target.architectureOrigin).toBe('greenfield-seeded');
+      expect(loadedSeeded.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId).toBe(
+        seed2.id
+      );
+    }
+  }
+
+  it('satisfies architecture foundation & seed evidence persistence contract on Postgres (PGlite) with backup/restore', async () => {
+    const db = new PGliteDatabaseClient();
+    cleanups.push(() => db.close());
+    await new SchemaMigrationRunner({ db }).migrate();
+
+    const objectStore = new InMemoryObjectStore();
+    const reqRepo = new PostgresRequirementsRepository({ db, objectStore });
+    await reqRepo.saveProduct(
+      createProduct({
+        id: 'prod-1',
+        slug: 'prod-1',
+        name: 'Product 1',
+        createdBy: 'actor-1',
+        createdAt: NOW
+      })
+    );
+    await reqRepo.saveInitiative(
+      createInitiative({
+        id: 'init-1',
+        productId: 'prod-1',
+        slug: 'init-1',
+        name: 'Initiative 1',
+        createdBy: 'actor-1',
+        createdAt: NOW
+      })
+    );
+
+    const jobRepo = new PostgresBackgroundJobRepository(db);
+    const repo = new PostgresEpicCompilationRepository(db, jobRepo);
+    await runFoundationAndSeedContractTests(repo, jobRepo);
+
+    // Verify BackupService + RestoreService round-trip preserves foundation revisions, seed evidence, and greenfield-seeded target
+    const backupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-foundation-backup-'));
+    cleanups.push(() => fs.rm(backupDir, { recursive: true, force: true }));
+
+    const backupService = new BackupService({ db, objectStore, targetDir: backupDir });
+    await backupService.createBackup();
+
+    const restoreDb = new PGliteDatabaseClient();
+    cleanups.push(() => restoreDb.close());
+    await new SchemaMigrationRunner({ db: restoreDb }).migrate();
+    const restoreObjectStore = new InMemoryObjectStore();
+    const restoreRepo = new PostgresRequirementsRepository({
+      db: restoreDb,
+      objectStore: restoreObjectStore
+    });
+    const restoreService = new RestoreService({
+      db: restoreDb,
+      objectStore: restoreObjectStore,
+      backupDir,
+      repo: restoreRepo
+    });
+    await restoreService.restore();
+
+    const restoredRepo = new PostgresEpicCompilationRepository(
+      restoreDb,
+      new PostgresBackgroundJobRepository(restoreDb)
+    );
+    const restoredFoundations = await restoredRepo.listArchitectureFoundationRevisions(
+      'cand-1' as never,
+      'prod-1' as ProductId
+    );
+    expect(restoredFoundations.map((r) => r.id)).toEqual(['eafrev-2', 'eafrev-1']);
+    expect(restoredFoundations[0]?.status).toBe('APPROVED');
+
+    const restoredSeeds = await restoredRepo.listGreenfieldSeedEvidence(
+      'cand-1' as never,
+      'prod-1' as ProductId
+    );
+    expect(restoredSeeds).toHaveLength(2);
+
+    const restoredSeededCandidate = await restoredRepo.getCandidate(
+      'cand-1' as never,
+      'prod-1' as ProductId
+    );
+    expect(restoredSeededCandidate?.inputManifest.target.mode).toBe('registered-execution');
+    if (restoredSeededCandidate?.inputManifest.target.mode === 'registered-execution') {
+      expect(restoredSeededCandidate.inputManifest.target.architectureOrigin).toBe(
+        'greenfield-seeded'
+      );
+      expect(
+        restoredSeededCandidate.inputManifest.target.verifiedSeedEvidenceRef?.seedEvidenceId
+      ).toBe('gfseed-2');
+    }
+  });
+
+  it('satisfies architecture foundation & seed evidence persistence contract on Filesystem', async () => {
+    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'epic-foundation-fs-'));
+    cleanups.push(() => fs.rm(tmpDir, { recursive: true, force: true }));
+
+    const jobRepo = new FilesystemBackgroundJobRepository(tmpDir);
+    const repo = new FilesystemEpicCompilationRepository(tmpDir, jobRepo);
+    await runFoundationAndSeedContractTests(repo, jobRepo);
+  });
 });
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 97e8f11..347156d 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(26);
+    expect(statusAfter.currentVersion).toBe(27);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index e379715..35dd821 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(26);
+      expect(readyBody.database?.details?.currentMigration).toBe(27);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/epic/api/epicCompilationApi.ts b/apps/web/src/features/epic/api/epicCompilationApi.ts
index 2b04d5b..a579074 100644
--- a/apps/web/src/features/epic/api/epicCompilationApi.ts
+++ b/apps/web/src/features/epic/api/epicCompilationApi.ts
@@ -1,12 +1,20 @@
 import type {
+  ApproveEpicArchitectureFoundationRequestDto,
+  ApproveEpicArchitectureFoundationResponseDto,
   ApproveEpicBehavioralSpecRequestDto,
   ApproveEpicBehavioralSpecResponseDto,
+  ArchitectureFoundationExportBundleDto,
   CancelEpicCompilationRequestDto,
+  CompileEpicArchitectureFoundationRequestDto,
+  CompileEpicArchitectureFoundationResponseDto,
   CompileEpicBehavioralSpecRequestDto,
   CompileEpicBehavioralSpecResponseDto,
   EpicCompilationCandidateDetailResponseDto,
+  GetEpicArchitectureFoundationResponseDto,
   GetEpicBehavioralSpecResponseDto,
   ListEpicCompilationCandidatesResponseDto,
+  RecordGreenfieldSeedEvidenceRequestDto,
+  RecordGreenfieldSeedEvidenceResponseDto,
   RefreshAndResumeEpicCompilationRequestDto,
   RetryEpicCompilationRequestDto,
   StartEpicCompilationRequestDto,
@@ -150,3 +158,81 @@ export async function approveEpicBehavioralSpec(
     }
   );
 }
+
+export async function getEpicArchitectureFoundation(
+  productId: string,
+  initiativeId: string,
+  candidateId: string
+): Promise<GetEpicArchitectureFoundationResponseDto> {
+  return apiClient<GetEpicArchitectureFoundationResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
+
+export async function compileEpicArchitectureFoundation(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: CompileEpicArchitectureFoundationRequestDto = {}
+): Promise<CompileEpicArchitectureFoundationResponseDto> {
+  return apiClient<CompileEpicArchitectureFoundationResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/compile`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function exportEpicArchitectureFoundationMarkdown(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  revisionId: string
+): Promise<ArchitectureFoundationExportBundleDto> {
+  return apiClient<ArchitectureFoundationExportBundleDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/export`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
+
+export async function approveEpicArchitectureFoundation(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  revisionId: string,
+  input: ApproveEpicArchitectureFoundationRequestDto
+): Promise<ApproveEpicArchitectureFoundationResponseDto> {
+  return apiClient<ApproveEpicArchitectureFoundationResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/architecture-foundation/revisions/${encodeURIComponent(revisionId)}/approve`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function recordGreenfieldSeedEvidence(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: RecordGreenfieldSeedEvidenceRequestDto
+): Promise<RecordGreenfieldSeedEvidenceResponseDto> {
+  return apiClient<RecordGreenfieldSeedEvidenceResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/seed-evidence`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
diff --git a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
index 90c77d6..9094064 100644
--- a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
+++ b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
@@ -16,6 +16,7 @@ import {
   startEpicCompilation
 } from '../api/epicCompilationApi';
 import { BehavioralSpecPanel } from './BehavioralSpecPanel';
+import { ArchitectureFoundationPanel } from './ArchitectureFoundationPanel';
 
 export interface EpicCompilationWorkspaceProps {
   readonly productId?: string;
@@ -449,15 +450,28 @@ export function EpicCompilationWorkspace({
             </div>
 
             {productId && initiativeId && (
-              <BehavioralSpecPanel
-                productId={productId}
-                initiativeId={initiativeId}
-                candidateId={detail.candidate.id}
-                latestSpec={detail.latestBehavioralSpec}
-                readiness={detail.behavioralSpecReadiness}
-                staleness={detail.behavioralSpecStaleness}
-                onUpdated={() => refreshList(detail.candidate.id)}
-              />
+              <>
+                <BehavioralSpecPanel
+                  productId={productId}
+                  initiativeId={initiativeId}
+                  candidateId={detail.candidate.id}
+                  latestSpec={detail.latestBehavioralSpec}
+                  readiness={detail.behavioralSpecReadiness}
+                  staleness={detail.behavioralSpecStaleness}
+                  onUpdated={() => refreshList(detail.candidate.id)}
+                />
+                <ArchitectureFoundationPanel
+                  productId={productId}
+                  initiativeId={initiativeId}
+                  candidateId={detail.candidate.id}
+                  candidateReadiness={detail.candidate.readiness}
+                  latestFoundation={detail.latestArchitectureFoundation}
+                  readiness={detail.architectureFoundationReadiness}
+                  staleness={detail.architectureFoundationStaleness}
+                  latestSeedEvidence={detail.latestSeedEvidence}
+                  onUpdated={() => refreshList(detail.candidate.id)}
+                />
+              </>
             )}
           </section>
         )}
diff --git a/follow-up-review-retry-1-prompt.md b/follow-up-review-retry-1-prompt.md
index dd46774..1c2513c 100644
--- a/follow-up-review-retry-1-prompt.md
+++ b/follow-up-review-retry-1-prompt.md
@@ -1,6 +1,6 @@
 You are performing a follow-up review of code changes made in response to earlier review findings.
 
-> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.
+> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.
 
 ## CONTEXT
 
@@ -10,404 +10,866 @@ Your working directory is a dedicated git worktree with the repository's complet
 
 .ai-orchestrator.local.json, if one exists, lives only in the main checkout and is intentionally not copied into your worktree — it is operator-machine-specific and not part of your task. Do not search for it or read it outside this directory. Reason about configuration using only .ai-orchestrator.json in your own working directory; treat it as the effective config for your task.
 
-Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129
-Issue number: 129
+Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182
+Issue number: 182
 
 Issue description & acceptance criteria:
-# Founder MVP 3.3 — Cross-source gap and contradiction analysis
+# Founder MVP 5.11 — Greenfield architecture, domain model and bootstrap specification
 
 ## Objective
 
-Identify material gaps, ambiguity and conflicts before a founder approves implementation scope.
+Compile a founder-approved architecture policy and product scope into a reviewable greenfield foundation specification and pragmatic domain model that downstream epic planning and SDLC can consume; preserve existing architecture on brownfield work.
 
 ## Depends On
 
-- #128
+- #181
+- #140
 
 ## Context and scope
 
-Extend existing candidate finding and evaluation model with evidence-grounded checks for actors/permissions, business rules, state transitions, temporal/cardinality, error/recovery, data, integration and applicable NFRs. Compare intended versus observed repository capability and planned work. Use independent analytical pass where justified; deduplicate findings by stable identity, rank material blockers and explain impact. Preserve advisory vs deterministic distinctions.
+Reuse approved product/initiative context, architecture policy, existing repository snapshots, requirements baselines, engineering decisions, policy constraints and durable compiler/discovery primitives. Distinguish explicit greenfield intent and unseeded/seeded status from brownfield, and from inaccessible/incomplete repo evidence (unknown is not greenfield). Support architecture planning for a new project without a populated source tree; allow explicit prospective target identity and greenfield planning-only context with empty/missing repo clearly declared, never fabricate commit SHA or observed code. Actual executable epic/issue export still requires registered verified target repository, seeded non-vacuous tooling, pinned real commit and approval. Permit selected registered empty/seeded repo without treating missing architecture as an error; if earlier workspace/target invariants require a repo, extend the narrow planning-only path with tests, not a parallel lifecycle. Existing direct and roadmap-selected paths remain.
 
-## Architecture constraints
+Generate a versioned foundation specification from product intent, approved scope and policy: rationale and applicable technology choices (founder approval for material choices), ubiquitous language, meaningful subdomains/bounded contexts and interaction contracts, entities/value objects/aggregates/invariants where justified, ownership and transaction boundaries, domain/application/infrastructure/presentation responsibilities, application ports, composition roots, package/module direction, test strategy, dependency restrictions and relevant ADR drafts. Avoid speculative abstractions, invented bounded contexts, forced aggregates, premature microservices or file-level feature implementation plans. For simple CRUD use simpler model with rationale; for brownfield produce evidence-grounded delta and explicit exception decisions rather than a replacement architecture.
 
-Preserve existing Clean Architecture, provider-neutral generation and deterministic enforcement; reuse canonical requirements/finding/reconciliation primitives. Treat repository and uploaded content as untrusted evidence. Material product decisions require authenticated founder authority; no automated sign-off. Enforce product/initiative scope in every persistence and API boundary.
+Produce a portable operator bootstrap specification aligned with automation docs/onboarding-a-repository.md: workspace and lockfile, real package/export/test, build/lint/typecheck/test and applicable boundary checker, CI required-check name and branch protection, target .ai-orchestrator.json effective commands, repository registration, required labels, clean working tree, smoke checks including deliberately failing boundary violation and restoring seed, exact baseline commit. Recommend language-appropriate tooling (e.g. dependency-cruiser for TS), not a universal framework. Generate foundational story intent, sequencing and prerequisites for #143; separate operator-only pre-admission actions from executable foundation stories. Never submit a bootstrap operator checklist as a coding issue or pretend the SDLC can install its own missing pre-run gates. Founder/operator seeds repository outside Solutions Studio, refreshes and verifies evidence; compiler revalidates scope/policy and pins actual commit before readiness. No source file generation, repo writes or executing commands inside Studio.
 
-## External design artifact integration (MVP scope amendment)
-
-Analyze known design-derived candidates against business/policy requirements and observed repository UI; identify ambiguous interactions, state/permission gaps, design-system conflicts and missing evidence. Use only actual available observations; do not infer unseen pixels or unimplemented behavior. Full external design round trip is #161.
+Produce exact policy, baseline, model and architecture decision refs plus digest; use existing review/approval flows and route material architecture conflicts/unknowns to founder. #141 consumes accepted foundation/model or brownfield delta; #143–146 compile executable stories and enforce readiness; #147–152 export documents/constraints and verify handoff. Distinguish planning candidate from execution-ready candidate when seed absent. An approved plan alone is not proof of gate configuration or successful onboarding.
 
 ## Acceptance Criteria
 
-- [ ] A supplied design observation showing an ambiguous destructive control or missing error behavior produces a traceable material finding; visual intent cannot silently override canonical policy.
-
-- [ ] Conflicting source claims, missing authorization, ambiguous state transition and existing-capability overlap are surfaced as traceable findings in fixtures.
-- [ ] Findings distinguish material blockers from advisory suggestions and cite supporting or missing evidence without inventing facts.
-- [ ] Repeated analysis updates/supersedes findings safely rather than duplicating them; already resolved decisions are respected unless inputs changed.
-- [ ] Versioned adversarial evaluation includes positive/negative fixtures, misses and false positives; no claim of exhaustive detection.
+- [ ] From an explicitly greenfield initiative with approved policy and business scope, founder receives a portable architecture/domain model/ADR and bootstrap specification with actual requirements traceability, meaningful boundaries and testable constraints; no invented repo evidence.
+- [ ] Unseeded greenfield planning succeeds without fake commit or required gate evidence; export/admission remains blocked until an actual registered target, pinned commit and verified non-vacuous seed exist. Refresh and reconciliation preserve history and permit subsequent ready candidate.
+- [ ] Brownfield planning uses observed repository architecture, flags conflict or unknown evidence, and does not silently redesign; a simple CRUD case avoids unnecessary DDD patterns with rationale.
+- [ ] Foundation work is separated into explicit operator seed checklist and independently verifiable implementation-story inputs with correct prerequisites; no human task appears in executable dependency graph.
+- [ ] Exact policy/model/decision revisions and hashes are available to downstream compiler; material scope or policy changes invalidate dependent candidate and require appropriate approval, without overwriting history.
+- [ ] Tests cover unseeded and seeded greenfield, missing/inaccessible repo vs greenfield, brownfield, simple domain, conflict/approval, stale inputs, product isolation and restart/retry; document manual onboarding verification and actual evidence limitations.
 
 ## Validation
 
-Add focused unit, integration, failure/recovery and browser tests as applicable; use deterministic fixtures for CI, run repository quality gates. Report actual results and known limitations.
+Focused domain/application/API/browser and adversarial fixtures; existing boundary and regression gates. Compare bootstrap checklist with current automation onboarding guide. No real external mutation or simulated operator onboarding success.
 
 ## Explicitly Out of Scope
 
-No fixed invented quality threshold, web research or automatic business decisions.
+Creating repositories, writing project files, generating executable scaffolds, installing dependencies, configuring CI/branch protection automatically, registering repositories with SDLC, launching batches, enforcing a universal architecture or migrating brownfield code. Automatic initialization is post-MVP.
 
 ## Exit Gate
 
-Listed behavior is demonstrable in tests and the documented local workflow; known blockers fail closed and historical evidence survives.
+Founder can approve a reproducible, appropriately sized architecture foundation and manual seed specification for greenfield or a grounded architecture delta for brownfield. Downstream planning can consume exact constraints; execution cannot be marked ready without real target and onboarding evidence.
 
 ## Tracking
 
-Founder MVP E3 tracking epic #112 (not an execution dependency).
+Founder MVP E5 tracking epic #114 (not an execution dependency).
 
 
 Issue comments:
 
 
 Design document:
-# Design Document: Issue #129 — Cross-Source Gap and Contradiction Analysis
-
-## 1. Objective & Scope
-
-Issue #129 extends the discovery and requirements compilation pipeline built in #127 and #128 so that material gaps, ambiguities, cross-source contradictions, repository capability overlaps, and design-vs-policy/UI conflicts are identified, ranked, and explained **before** a founder approves implementation scope.
-
-This design builds directly on the existing Clean Architecture (`packages/domain` -> `packages/contracts` -> `apps/orchestrator` -> `apps/web`) and reuses canonical primitives (`CandidateFinding`, `RequirementRevision`, `PolicyConstraintRevision`, `ContextManifest`, `RepositoryContextSnapshot`, `ConfirmedDesignObservation`, `ReconcileRequirementsUseCase`, `DiscoveryCompilationStagePipeline`, and the versioned evaluation harness).
-
-### Explicitly Out of Scope
-- No fixed invented quality/pass threshold (e.g., no 90%/95% software gate).
-- No external web research.
-- No automatic business decisions or automated sign-off.
-- Full external design round trip (brief generation, re-import, visual intent approval) belongs to #161.
-- Grouping findings into founder clarification proposals belongs to #130.
-
----
-
-## 2. Key Architectural & Domain Decisions
-
-### 2.1 Extending `CandidateFinding` (Backward-Compatible, Fail-Closed)
-
-`packages/domain/src/requirements/CandidateFinding.ts` currently defines 9 `FINDING_TYPES`, 4 `FINDING_DISPOSITIONS`, and `DISCOVERED_BY`. We extend it additively without breaking any Phase 1–4 callers or stored records:
-
-1. **Additive `FINDING_TYPES`** (preserving all 9 existing types):
-   - Existing: `contradiction`, `missing-authorization`, `incomplete-state-machine`, `missing-failure-recovery`, `undefined-cardinality`, `temporal-ambiguity`, `data-boundary-ambiguity`, `unsupported-assumption`, `subjective-normative-language`.
-   - Added:
-     - `capability-overlap`: intended feature requirement overlaps or diverges from observed repository implementation or planned work (issues/PRs).
-     - `integration-gap`: missing or ambiguous external integration contract, API/webhook boundary, or dependency specification.
-     - `nfr-gap`: missing or ambiguous applicable non-functional requirement (latency, throughput, availability, security/privacy, accessibility).
-     - `design-conflict`: design-derived candidate or confirmed observation conflicts with canonical business/policy requirements, design-system rules, or observed repository UI.
-     - `design-interaction-ambiguity`: ambiguous destructive control, missing confirmation/undo, or missing UI loading/empty/error/permission state in actual design observations.
-
-2. **Materiality / Severity (`FindingSeverity`) & Fail-Closed Baseline Gates**:
-   - `FINDING_SEVERITIES = ['blocker', 'advisory'] as const`.
-   - `severity?: FindingSeverity` on `CandidateFinding`.
-   - **Fail-closed default**: Domain helper `isBlockingCandidateFinding(finding)` returns `finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker'`. Legacy findings without `severity` remain blockers, preserving 100% backward compatibility with Phase 1–4 baseline creation and story readiness tests.
-   - Advisory findings (`severity === 'advisory'`) do **not** block `CreateRequirementsBaselineUseCase`, `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, `FilesystemRequirementsRepository.saveRequirementsBaselineConditional`, `selectBlockingFindings`, or `StoryReadiness` Rule 5 (`no-blocking-open-findings`), while material blockers fail closed across all of them.
-   - **Initiative-level blockers with empty `affectedRequirementRevisions`**: Issue #129 introduces scope-wide blockers (such as a `ConfirmedDesignObservation` showing an unguarded destructive control or missing error behavior before any requirement revision exists, or a design-system vs. observed repo UI conflict) that legitimately have `affectedRequirementRevisions: []`. For non-legacy `InitiativeScope` (`!isLegacyScope(scope)`), any finding satisfying `isBlockingCandidateFinding(finding)` with `affectedRequirementRevisions.length === 0` **must fail closed** in:
-     - `selectBlockingFindings` (when `scope` is non-legacy),
-     - `CreateRequirementsBaselineUseCase` (including its unaudited-disposition check for non-`OPEN` findings with `affectedRequirementRevisions.length === 0` in non-legacy scopes),
-     - `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, and
-     - `Files

... [diff truncated: 831,142 characters exceeds the 250,000-character prompt budget; showing the first and last portions. Rely on the finding ledger and the since-last-review diff for the authoritative record of what changed and what remains unresolved.] ...

eof VerifiedGreenfieldSeedEvidenceRefDtoSchema
 +>;
-+export type AnalyzeDiscoverySessionResponseDto = z.infer<
-+  typeof AnalyzeDiscoverySessionResponseDtoSchema
++export type EpicArchitectureFoundationRevisionDto = z.infer<
++  typeof EpicArchitectureFoundationRevisionDtoSchema
 +>;
-diff --git a/packages/contracts/src/discovery/schemas.ts b/packages/contracts/src/discovery/schemas.ts
-index 32dab9d..c841b87 100644
---- a/packages/contracts/src/discovery/schemas.ts
-+++ b/packages/contracts/src/discovery/schemas.ts
-@@ -152,5 +152,24 @@ export const DiscoverySessionDetailResponseDtoSchema = z.object({
-   latestJob: BackgroundJobDtoSchema.optional(),
-   attempts: z.array(BackgroundJobAttemptDtoSchema),
-   compiledRequirements: z.array(RequirementRevisionDtoSchema).optional(),
--  compiledFindings: z.array(CandidateFindingDtoSchema).optional()
-+  compiledFindings: z.array(CandidateFindingDtoSchema).optional(),
-+  supersededFindings: z.array(CandidateFindingDtoSchema).optional()
-+});
-+
-+export const AnalyzeDiscoverySessionRequestDtoSchema = z.object({
-+  runIndependentPass: z.boolean().optional()
-+});
-+
-+export const AnalyzeDiscoverySessionResponseDtoSchema = z.object({
-+  sessionId: NonEmptyIdSchema,
-+  scope: PlanningScopeDtoSchema,
-+  inputDigest: Sha256DtoSchema,
-+  findings: z.array(CandidateFindingDtoSchema),
-+  supersededFindings: z.array(CandidateFindingDtoSchema),
-+  createdCount: z.number().int().nonnegative(),
-+  reusedCount: z.number().int().nonnegative(),
-+  supersededCount: z.number().int().nonnegative(),
-+  respectedResolvedCount: z.number().int().nonnegative(),
-+  blockerCount: z.number().int().nonnegative(),
-+  advisoryCount: z.number().int().nonnegative()
- });
-diff --git a/packages/contracts/src/evaluation/dto.ts b/packages/contracts/src/evaluation/dto.ts
-index d0cd658..84ae8d5 100644
---- a/packages/contracts/src/evaluation/dto.ts
-+++ b/packages/contracts/src/evaluation/dto.ts
-@@ -11,6 +11,11 @@ import type {
-   ExpectedFindingDtoSchema,
-   ExpectedNonFindingDtoSchema,
-   SafeFixtureIdSchema,
-+  EvaluationRepositoryCapabilityDtoSchema,
-+  EvaluationRepositoryContradictionDtoSchema,
-+  EvaluationRepositorySnapshotDtoSchema,
-+  EvaluationDesignObservationDtoSchema,
-+  EvaluationPolicyConstraintDtoSchema,
-   EvaluationFixtureDtoSchema,
-   EvaluationManifestEntryDtoSchema,
-   EvaluationManifestDtoSchema,
-@@ -57,6 +62,19 @@ export type FixtureCategoryDto = z.infer<typeof FixtureCategorySchema>;
- export type EvidenceExpectationDto = EvidenceReferenceDto;
- export type SafeFixtureIdDto = z.infer<typeof SafeFixtureIdSchema>;
- export type EvaluationSourceDto = z.infer<typeof EvaluationSourceDtoSchema>;
-+export type EvaluationRepositoryCapabilityDto = z.infer<
-+  typeof EvaluationRepositoryCapabilityDtoSchema
++export type ArchitectureFoundationReadinessReportDto = z.infer<
++  typeof ArchitectureFoundationReadinessReportDtoSchema
 +>;
-+export type EvaluationRepositoryContradictionDto = z.infer<
-+  typeof EvaluationRepositoryContradictionDtoSchema
++export type ArchitectureFoundationStalenessReportDto = z.infer<
++  typeof ArchitectureFoundationStalenessReportDtoSchema
 +>;
-+export type EvaluationRepositorySnapshotDto = z.infer<
-+  typeof EvaluationRepositorySnapshotDtoSchema
++export type GreenfieldSeedEvidenceDto = z.infer<typeof GreenfieldSeedEvidenceDtoSchema>;
++export type CompileEpicArchitectureFoundationRequestDto = z.infer<
++  typeof CompileEpicArchitectureFoundationRequestDtoSchema
 +>;
-+export type EvaluationDesignObservationDto = z.infer<
-+  typeof EvaluationDesignObservationDtoSchema
++export type CompileEpicArchitectureFoundationResponseDto = z.infer<
++  typeof CompileEpicArchitectureFoundationResponseDtoSchema
 +>;
-+export type EvaluationPolicyConstraintDto = z.infer<typeof EvaluationPolicyConstraintDtoSchema>;
- export type ExpectedRequirementDto = z.infer<typeof ExpectedRequirementDtoSchema>;
- export type ExpectedFindingDto = z.infer<typeof ExpectedFindingDtoSchema>;
- export type ExpectedNonFindingDto = z.infer<typeof ExpectedNonFindingDtoSchema>;
-diff --git a/packages/contracts/src/evaluation/schemas.ts b/packages/contracts/src/evaluation/schemas.ts
-index 51a46de..fd1a1cb 100644
---- a/packages/contracts/src/evaluation/schemas.ts
-+++ b/packages/contracts/src/evaluation/schemas.ts
-@@ -40,7 +40,21 @@ export const FIXTURE_CATEGORIES = [
-   'subjective-normative-language'
- ] as const;
++export type ApproveEpicArchitectureFoundationRequestDto = z.infer<
++  typeof ApproveEpicArchitectureFoundationRequestDtoSchema
++>;
++export type ApproveEpicArchitectureFoundationResponseDto = z.infer<
++  typeof ApproveEpicArchitectureFoundationResponseDtoSchema
++>;
++export type GetEpicArchitectureFoundationResponseDto = z.infer<
++  typeof GetEpicArchitectureFoundationResponseDtoSchema
++>;
++export type ArchitectureFoundationExportBundleDto = z.infer<
++  typeof ArchitectureFoundationExportBundleDtoSchema
++>;
++export type RecordGreenfieldSeedEvidenceRequestDto = z.infer<
++  typeof RecordGreenfieldSeedEvidenceRequestDtoSchema
++>;
++export type RecordGreenfieldSeedEvidenceResponseDto = z.infer<
++  typeof RecordGreenfieldSeedEvidenceResponseDtoSchema
++>;
+diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
+index 814a1eb..8842c76 100644
+--- a/packages/contracts/src/epic-compilation/schemas.ts
++++ b/packages/contracts/src/epic-compilation/schemas.ts
+@@ -1,5 +1,9 @@
+ import { z } from 'zod';
+ import {
++  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
++  ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
++  ARCHITECTURE_FOUNDATION_PLANNING_MODES,
++  ARCHITECTURE_FOUNDATION_STATUSES,
+   ASSUMPTION_STATUSES,
+   BASELINE_RESOLUTION_MODES,
+   BEHAVIOR_CHANGE_KINDS,
+@@ -9,6 +13,7 @@ import {
+   BEHAVIORAL_SPEC_SECTION_KEYS,
+   BEHAVIORAL_SPEC_STATUSES,
+   CLAUSE_AUTHORITY_STATUSES,
++  EPIC_ARCHITECTURE_ORIGINS,
+   EPIC_COMPILATION_APPROVAL_STATUSES,
+   EPIC_COMPILATION_BLOCKER_CODES,
+   EPIC_COMPILATION_LIFECYCLE_STATUSES,
+@@ -16,6 +21,8 @@ import {
+   EPIC_COMPILATION_STAGE_KEYS,
+   EPIC_COMPILATION_STAGE_STATUSES,
+   EPIC_DESIGN_BRANCH_MODES,
++  FOUNDATION_DOMAIN_MODELING_STYLES,
++  FOUNDATION_LAYER_KINDS,
+   GREENFIELD_TARGET_STATUSES,
+   INITIATIVE_SELECTION_ORIGIN_KINDS,
+   isValidInstant,
+@@ -54,6 +61,8 @@ export const EpicCompilationBlockerCodeSchema = z.enum(EPIC_COMPILATION_BLOCKER_
+ export const EpicDesignBranchModeSchema = z.enum(EPIC_DESIGN_BRANCH_MODES);
+ 
+ export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
++  seedEvidenceId: NonEmptyIdSchema,
++  seedEvidenceDigest: Sha256DtoSchema,
+   repositoryId: NonEmptyIdSchema,
+   repositorySnapshotId: NonEmptyIdSchema,
+   commitSha: Sha1DtoSchema,
+@@ -63,26 +72,68 @@ export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
+   verificationSummary: z.string().trim().min(1).max(400)
+ });
  
--export const FixtureCategorySchema = z.enum(FIXTURE_CATEGORIES);
-+export const V3_ADDED_FIXTURE_CATEGORIES = [
-+  'existing-capability-overlap',
-+  'design-ambiguous-destructive-control',
-+  'design-missing-error-behavior',
-+  'design-policy-conflict',
-+  'integration-gap',
-+  'nfr-gap'
-+] as const;
-+
-+export const V3_FIXTURE_CATEGORIES = [
-+  ...FIXTURE_CATEGORIES,
-+  ...V3_ADDED_FIXTURE_CATEGORIES
-+] as const;
-+
-+export const FixtureCategorySchema = z.enum(V3_FIXTURE_CATEGORIES);
+-export const EpicCompilationTargetDtoSchema = z.discriminatedUnion('mode', [
+-  z.object({
+-    mode: z.literal('registered-execution'),
+-    targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
+-    repositoryId: NonEmptyIdSchema,
+-    repositorySlug: z.string().trim().min(1).max(200),
+-    branch: z.string().trim().min(1).max(200).optional(),
+-    commitSha: Sha1DtoSchema.optional(),
+-    repositorySnapshotId: NonEmptyIdSchema.optional(),
+-    repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
+-    blockingReason: z.string().max(500).optional()
+-  }),
+-  z.object({
+-    mode: z.literal('greenfield-planning-only'),
+-    targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
+-    prospectiveRepositorySlug: SlugDtoSchema,
+-    repositoryId: NonEmptyIdSchema.optional(),
+-    seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
+-  })
+-]);
++export const VerifiedGreenfieldSeedEvidenceRefDtoSchema = GreenfieldSeedEvidenceRefDtoSchema;
++
++export const EpicCompilationTargetDtoSchema = z
++  .discriminatedUnion('mode', [
++    z.object({
++      mode: z.literal('registered-execution'),
++      targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
++      architectureOrigin: z.enum(EPIC_ARCHITECTURE_ORIGINS).optional(),
++      repositoryId: NonEmptyIdSchema,
++      repositorySlug: z.string().trim().min(1).max(200),
++      branch: z.string().trim().min(1).max(200).optional(),
++      commitSha: Sha1DtoSchema.optional(),
++      repositorySnapshotId: NonEmptyIdSchema.optional(),
++      repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
++      verifiedSeedEvidenceRef: VerifiedGreenfieldSeedEvidenceRefDtoSchema.optional(),
++      blockingReason: z.string().max(500).optional()
++    }),
++    z.object({
++      mode: z.literal('greenfield-planning-only'),
++      targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
++      prospectiveRepositorySlug: SlugDtoSchema,
++      repositoryId: NonEmptyIdSchema.optional(),
++      seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
++    })
++  ])
++  .superRefine((val, ctx) => {
++    if (val.mode !== 'registered-execution') {
++      return;
++    }
++    if (val.architectureOrigin === 'greenfield-seeded' && !val.verifiedSeedEvidenceRef) {
++      ctx.addIssue({
++        code: z.ZodIssueCode.custom,
++        message:
++          "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
++      });
++    }
++    if (val.architectureOrigin !== 'greenfield-seeded' && val.verifiedSeedEvidenceRef !== undefined) {
++      ctx.addIssue({
++        code: z.ZodIssueCode.custom,
++        message:
++          "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
++      });
++    }
++    if (
++      val.targetStatus === 'pinned-verified' &&
++      val.architectureOrigin === 'greenfield-seeded' &&
++      val.verifiedSeedEvidenceRef
++    ) {
++      if (
++        val.verifiedSeedEvidenceRef.repositoryId !== val.repositoryId ||
++        val.verifiedSeedEvidenceRef.repositorySnapshotId !== val.repositorySnapshotId ||
++        val.verifiedSeedEvidenceRef.commitSha !== val.commitSha ||
++        val.verifiedSeedEvidenceRef.manifestDigest !== val.repositorySnapshotManifestDigest
++      ) {
++        ctx.addIssue({
++          code: z.ZodIssueCode.custom,
++          message:
++            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
++        });
++      }
++    }
++  });
  
- /**
-  * Direct alias/re-export of EvidenceReferenceDtoSchema to guarantee that fixture
-@@ -103,6 +117,43 @@ export const ExpectedNonFindingDtoSchema = z.object({
-   evidence: z.array(EvidenceExpectationDtoSchema).min(1)
+ export const EpicDesignBranchConfigDtoSchema = z.object({
+   mode: EpicDesignBranchModeSchema,
+@@ -520,6 +571,518 @@ export const GetEpicBehavioralSpecResponseDtoSchema = z.object({
+   staleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
  });
  
-+export const EvaluationRepositoryCapabilityDtoSchema = z.object({
-+  id: z.string().min(1),
-+  kind: z.enum(['observed_implementation', 'planned_work', 'uncertainty']),
-+  title: z.string().min(1),
-+  summary: z.string().min(1),
-+  locator: z.string().min(1)
++export const ArchitectureFoundationStatusSchema = z.enum(ARCHITECTURE_FOUNDATION_STATUSES);
++export const ArchitectureFoundationAuthorityClassificationSchema = z.enum(
++  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS
++);
++export const ArchitectureFoundationPlanningModeSchema = z.enum(
++  ARCHITECTURE_FOUNDATION_PLANNING_MODES
++);
++export const ArchitectureFoundationModelingProfileSchema = z.enum(
++  ARCHITECTURE_FOUNDATION_MODELING_PROFILES
++);
++export const FoundationDomainModelingStyleSchema = z.enum(FOUNDATION_DOMAIN_MODELING_STYLES);
++export const FoundationLayerKindSchema = z.enum(FOUNDATION_LAYER_KINDS);
++
++export const EpicArchitectureFoundationApprovalRecordDtoSchema = z.object({
++  approvedBy: NonEmptyIdSchema,
++  actorType: z.literal('human'),
++  approvedAt: InstantDtoSchema,
++  rationale: z.string().trim().min(1).max(2000),
++  pinnedFoundationContentDigest: Sha256DtoSchema
 +});
 +
-+export const EvaluationRepositoryContradictionDtoSchema = z.object({
-+  id: z.string().min(1),
-+  summary: z.string().min(1),
-+  severity: z.enum(['low', 'medium', 'high']),
-+  evidenceLocators: z.array(z.string().min(1))
++export const FoundationPinnedTargetContextDtoSchema = z.object({
++  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']),
++  targetStatus: z.enum([...REGISTERED_TARGET_STATUSES, ...GREENFIELD_TARGET_STATUSES]),
++  architectureOrigin: z.enum(['greenfield', ...EPIC_ARCHITECTURE_ORIGINS]),
++  repoEvidenceState: z.enum(['declared-unseeded-empty', 'verified-snapshot']),
++  prospectiveRepositorySlug: SlugDtoSchema.optional(),
++  repositoryId: NonEmptyIdSchema.optional(),
++  repositorySlug: z.string().trim().min(1).max(200).optional(),
++  repositorySnapshotId: NonEmptyIdSchema.optional(),
++  commitSha: Sha1DtoSchema.optional(),
++  repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
++  seedEvidenceId: NonEmptyIdSchema.optional(),
++  seedEvidenceDigest: Sha256DtoSchema.optional()
 +});
 +
-+export const EvaluationRepositorySnapshotDtoSchema = z.object({
-+  id: z.string().min(1),
-+  capabilities: z.array(EvaluationRepositoryCapabilityDtoSchema),
-+  contradictions: z.array(EvaluationRepositoryContradictionDtoSchema).optional()
++export const FoundationPinnedInputsDtoSchema = z.object({
++  policyId: NonEmptyIdSchema,
++  policyRevisionId: NonEmptyIdSchema,
++  policyRevisionNumber: z.number().int().positive(),
++  policyDigest: Sha256DtoSchema,
++  effectivePolicyDigest: Sha256DtoSchema,
++  policyProfileKind: z.enum([
++    'clean-architecture-pragmatic-ddd-modular-monolith',
++    'lightweight-layered',
++    'preserve-existing',
++    'custom'
++  ]),
++  appliedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
++  approvedBaselineId: NonEmptyIdSchema,
++  approvedBaselineDigest: Sha256DtoSchema,
++  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
++  behavioralSpecContentDigest: Sha256DtoSchema.optional(),
++  contextManifestId: NonEmptyIdSchema.optional(),
++  contextManifestHash: Sha256DtoSchema.optional(),
++  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
++  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
++  targetContext: FoundationPinnedTargetContextDtoSchema
 +});
 +
-+export const EvaluationDesignObservationDtoSchema = z.object({
-+  observationId: z.string().min(1),
-+  sourceRevisionId: z.string().min(1),
-+  observedElement: z.string().min(1),
-+  behavioralNote: z.string().min(1),
-+  confirmedBy: z.string().min(1).optional()
++export const FoundationTechnologyChoiceDtoSchema = z.object({
++  choiceKey: NonEmptyIdSchema,
++  category: z.enum(['language', 'framework', 'storage', 'tooling', 'testing', 'boundary-check']),
++  selection: z.string().min(1).max(500),
++  materiality: z.enum(['material', 'advisory']),
++  alignedWithPolicy: z.boolean(),
++  requiresFounderApproval: z.boolean(),
++  rationale: z.string().min(1).max(2000),
++  policyRuleKeys: z.array(NonEmptyIdSchema)
 +});
 +
-+export const EvaluationPolicyConstraintDtoSchema = z.object({
-+  policyConstraintRevisionId: z.string().min(1),
-+  policyConstraintId: z.string().min(1),
-+  revision: z.number().int().positive(),
-+  statement: z.string().min(1),
-+  authorityReference: z.string().min(1)
++export const UbiquitousLanguageEntryDtoSchema = z.object({
++  term: z.string().min(1).max(200),
++  definition: z.string().min(1).max(2000),
++  contextKey: NonEmptyIdSchema,
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
 +});
 +
- export const EvaluationFixtureDtoSchema = z.object({
-   fixtureId: SafeFixtureIdSchema,
-   version: z.string().min(1),
-@@ -111,6 +162,9 @@ export const EvaluationFixtureDtoSchema = z.object({
-   categories: z.array(FixtureCategorySchema).min(1),
-   canonicalMessyPackage: z.boolean().default(false),
-   sources: z.array(EvaluationSourceDtoSchema).min(1),
-+  repositorySnapshot: EvaluationRepositorySnapshotDtoSchema.optional(),
-+  designObservations: z.array(EvaluationDesignObservationDtoSchema).optional(),
-+  policyConstraints: z.array(EvaluationPolicyConstraintDtoSchema).optional(),
-   expectedRequirements: z.array(ExpectedRequirementDtoSchema),
-   expectedFindings: z.array(ExpectedFindingDtoSchema),
-   expectedNonFindings: z.array(ExpectedNonFindingDtoSchema)
-diff --git a/packages/contracts/src/requirements/dto.ts b/packages/contracts/src/requirements/dto.ts
-index 952c780..0ba6a32 100644
---- a/packages/contracts/src/requirements/dto.ts
-+++ b/packages/contracts/src/requirements/dto.ts
-@@ -9,6 +9,10 @@ import type {
-   RequirementsBaselineDtoSchema,
-   ListRequirementsBaselinesResponseDtoSchema,
-   CandidateFindingDtoSchema,
-+  FindingSeveritySchema,
-+  FindingAnalysisSourceSchema,
-+  CrossSourceAnalysisFindingDtoSchema,
-+  CrossSourceAnalysisResponseDtoSchema,
-   InstantDtoSchema,
-   SourceTypeSchema,
-   RequirementCategorySchema,
-@@ -105,7 +109,11 @@ export type RequirementsBaselineDto = z.infer<typeof RequirementsBaselineDtoSche
- export type ListRequirementsBaselinesResponseDto = z.infer<
-   typeof ListRequirementsBaselinesResponseDtoSchema
- >;
-+export type FindingSeverityDto = z.infer<typeof FindingSeveritySchema>;
-+export type FindingAnalysisSourceDto = z.infer<typeof FindingAnalysisSourceSchema>;
- export type CandidateFindingDto = z.infer<typeof CandidateFindingDtoSchema>;
-+export type CrossSourceAnalysisFindingDto = z.infer<typeof CrossSourceAnalysisFindingDtoSchema>;
-+export type CrossSourceAnalysisResponseDto = z.infer<typeof CrossSourceAnalysisResponseDtoSchema>;
- export type CandidateRequirementDto = z.infer<typeof CandidateRequirementDtoSchema>;
- export type CandidateFindingResponseDto = z.infer<typeof CandidateFindingResponseDtoSchema>;
- export type CompiledRequirementsResponseDto = z.infer<typeof CompiledRequirementsResponseDtoSchema>;
-diff --git a/packages/contracts/src/requirements/schemas.ts b/packages/contracts/src/requirements/schemas.ts
-index acd5cfe..72afc84 100644
---- a/packages/contracts/src/requirements/schemas.ts
-+++ b/packages/contracts/src/requirements/schemas.ts
-@@ -19,6 +19,8 @@ import {
-   SOURCE_TYPES,
-   FINDING_TYPES,
-   FINDING_DISPOSITIONS,
-+  FINDING_SEVERITIES,
-+  FINDING_ANALYSIS_SOURCES,
-   DISCOVERED_BY,
-   POLICY_CONSTRAINT_STATES,
-   ENGINEERING_DECISION_STATES,
-@@ -122,6 +124,9 @@ export const RequirementsBaselineDtoSchema = z.object({
- 
- export const ListRequirementsBaselinesResponseDtoSchema = z.array(RequirementsBaselineDtoSchema);
- 
-+export const FindingSeveritySchema = z.enum(FINDING_SEVERITIES);
-+export const FindingAnalysisSourceSchema = z.enum(FINDING_ANALYSIS_SOURCES);
-+
- export const CandidateFindingDtoSchema = z.object({
-   id: z.string().min(1),
-   type: z.enum(FINDING_TYPES),
-@@ -133,7 +138,16 @@ export const CandidateFindingDtoSchema = z.object({
-   actorId: z.string().min(1).optional(),
-   baselineId: z.string().min(1).optional(),
-   originatingProjectionId: z.string().min(1).optional(),
--  scope: InitiativeScopeDtoSchema.optional()
-+  scope: InitiativeScopeDtoSchema.optional(),
-+  severity: FindingSeveritySchema.optional(),
-+  impact: z.string().optional(),
-+  missingEvidence: z.array(z.string().min(1)).optional(),
-+  stableKey: z.string().regex(/^[0-9a-f]{64}$/).optional(),
-+  inputDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
-+  priorityRank: z.number().int().positive().optional(),
-+  analysisSource: FindingAnalysisSourceSchema.optional(),
-+  supersedesFindingId: z.string().min(1).optional(),
-+  supersededByFindingId: z.string().min(1).optional()
- });
- 
- export const CandidateEvidenceRefDtoSchema = EvidenceReferenceDtoSchema;
-@@ -154,7 +168,27 @@ export const CandidateFindingResponseDtoSchema = z.object({
-   type: z.enum(FINDING_TYPES),
-   relatedRequirementKeys: z.array(z.string().min(1)),
-   evidence: z.array(CandidateEvidenceRefDtoSchema),
--  rationale: z.string().min(1)
-+  rationale: z.string().min(1),
-+  severity: FindingSeveritySchema.optional(),
-+  impact: z.string().optional(),
-+  missingEvidence: z.array(z.string().min(1)).optional(),
-+  subjectKey: z.string().min(1).optional()
++export const BoundedContextSpecDtoSchema = z.object({
++  contextKey: NonEmptyIdSchema,
++  name: z.string().min(1).max(200),
++  responsibility: z.string().min(1).max(2000),
++  ownership: z.string().min(1).max(500),
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
++});
++
++export const ContextInteractionContractDtoSchema = z.object({
++  contractKey: NonEmptyIdSchema,
++  fromContextKey: NonEmptyIdSchema,
++  toContextKey: NonEmptyIdSchema,
++  mechanism: z.string().min(1).max(300),
++  contractSummary: z.string().min(1).max(2000),
++  allowedByPolicyRuleKeys: z.array(NonEmptyIdSchema),
++  forbiddenCouplings: z.array(z.string().min(1).max(500))
++});
++
++export const DomainEntitySpecDtoSchema = z.object({
++  name: z.string().min(1).max(200),
++  contextKey: NonEmptyIdSchema,
++  responsibility: z.string().min(1).max(2000),
++  keyAttributes: z.array(z.string().min(1).max(200)),
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
++});
++
++export const DomainValueObjectSpecDtoSchema = z.object({
++  name: z.string().min(1).max(200),
++  contextKey: NonEmptyIdSchema,
++  purpose: z.string().min(1).max(1000),
++  validationRule: z.string().min(1).max(1000)
++});
++
++export const DomainAggregateSpecDtoSchema = z.object({
++  name: z.string().min(1).max(200),
++  contextKey: NonEmptyIdSchema,
++  rootEntity: z.string().min(1).max(200),
++  memberNames: z.array(z.string().min(1).max(200)),
++  transactionBoundary: z.string().min(1).max(1000)
++});
++
++export const DomainInvariantSpecDtoSchema = z.object({
++  invariantId: NonEmptyIdSchema,
++  contextKey: NonEmptyIdSchema,
++  statement: z.string().min(1).max(2000),
++  enforcementPoint: z.string().min(1).max(500),
++  testableCondition: z.string().min(1).max(2000),
++  requirementRevisionIds: z.array(NonEmptyIdSchema)
++});
++
++export const OwnershipAndTransactionBoundarySpecDtoSchema = z.object({
++  boundaryKey: NonEmptyIdSchema,
++  contextKey: NonEmptyIdSchema,
++  owner: z.string().min(1).max(300),
++  transactionScope: z.string().min(1).max(1000),
++  consistencyRule: z.string().min(1).max(1000)
++});
++
++export const DomainModelSpecDtoSchema = z.object({
++  modelingStyle: FoundationDomainModelingStyleSchema,
++  entities: z.array(DomainEntitySpecDtoSchema),
++  valueObjects: z.array(DomainValueObjectSpecDtoSchema),
++  aggregates: z.array(DomainAggregateSpecDtoSchema),
++  invariants: z.array(DomainInvariantSpecDtoSchema),
++  ownershipAndTransactionBoundaries: z.array(OwnershipAndTransactionBoundarySpecDtoSchema)
++});
++
++export const LayerResponsibilitySpecDtoSchema = z.object({
++  layer: FoundationLayerKindSchema,
++  responsibilities: z.array(z.string().min(1).max(500)),
++  allowedDependencies: z.array(FoundationLayerKindSchema),
++  forbiddenDependencies: z.array(FoundationLayerKindSchema)
++});
++
++export const ApplicationPortSpecDtoSchema = z.object({
++  portName: z.string().min(1).max(200),
++  direction: z.enum(['inbound', 'outbound']),
++  contextKey: NonEmptyIdSchema,
++  purpose: z.string().min(1).max(1000)
++});
++
++export const CompositionRootSpecDtoSchema = z.object({
++  rootName: z.string().min(1).max(200),
++  responsibility: z.string().min(1).max(1000),
++  wiredAdapters: z.array(z.string().min(1).max(300))
 +});
 +
-+export const CrossSourceAnalysisFindingDtoSchema = z.object({
-+  findingKey: z.string().min(1),
-+  type: z.enum(FINDING_TYPES),
-+  severity: FindingSeveritySchema.optional(),
-+  affectedRequirementIds: z.array(z.string().min(1)).optional(),
-+  evidence: z.array(CandidateEvidenceRefDtoSchema),
-+  rationale: z.string().min(1),
-+  impact: z.string().optional(),
-+  missingEvidence: z.array(z.string().min(1)).optional(),
-+  subjectKey: z.string().min(1).optional()
++export const DependencyRestrictionSpecDtoSchema = z.object({
++  restrictionKey: NonEmptyIdSchema,
++  rule: z.string().min(1).max(1000),
++  policyRuleKeys: z.array(NonEmptyIdSchema),
++  deterministicCheckable: z.boolean()
 +});
 +
-+export const CrossSourceAnalysisResponseDtoSchema = z.object({
-+  findings: z.array(CrossSourceAnalysisFindingDtoSchema)
++export const LayerArchitectureSpecDtoSchema = z.object({
++  layers: z.array(LayerResponsibilitySpecDtoSchema),
++  applicationPorts: z.array(ApplicationPortSpecDtoSchema),
++  compositionRoots: z.array(CompositionRootSpecDtoSchema),
++  packageModuleDirection: z.object({
++    allowedDirections: z.array(z.string().min(1).max(500)),
++    forbiddenDirections: z.array(z.string().min(1).max(500))
++  }),
++  dependencyRestrictions: z.array(DependencyRestrictionSpecDtoSchema)
++});
++
++export const TestStrategySpecDtoSchema = z.object({
++  unit: z.array(z.string().min(1).max(500)),
++  contract: z.array(z.string().min(1).max(500)),
++  integration: z.array(z.string().min(1).max(500)),
++  boundaryCheck: z.array(z.string().min(1).max(500)),
++  adversarialAndRegression: z.array(z.string().min(1).max(500))
++});
++
++export const AdrDraftSpecDtoSchema = z.object({
++  adrKey: NonEmptyIdSchema,
++  title: z.string().min(1).max(300),
++  status: z.enum(['proposed', 'accepted', 'superseded']),
++  context: z.string().min(1).max(4000),
++  decision: z.string().min(1).max(4000),
++  consequences: z.array(z.string().min(1).max(1000)),
++  materiality: z.enum(['material', 'advisory']),
++  policyRuleKeys: z.array(NonEmptyIdSchema),
++  requirementRevisionIds: z.array(NonEmptyIdSchema),
++  requiresFounderApproval: z.boolean()
++});
++
++export const ObservedRepoFileRefDtoSchema = z.object({
++  snapshotId: NonEmptyIdSchema,
++  commitSha: Sha1DtoSchema,
++  filePath: z.string().min(1).max(500),
++  contentHash: z.string().min(1).max(128).optional()
++});
++
++export const BrownfieldDeltaSpecDtoSchema = z.object({
++  observedSnapshotRef: z.object({
++    repositoryId: NonEmptyIdSchema,
++    repositorySlug: z.string().min(1).max(200),
++    snapshotId: NonEmptyIdSchema,
++    commitSha: Sha1DtoSchema,
++    manifestDigest: Sha256DtoSchema,
++    completeness: z.enum(['complete', 'partial'])
++  }),
++  observedArchitectureSummary: z.string().min(1).max(4000),
++  observedConventions: z.array(
++    z.object({
++      conventionKey: NonEmptyIdSchema,
++      authorityClassification: z.literal('observed-repository-convention'),
++      summary: z.string().min(1).max(2000),
++      observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema)
++    })
++  ),
++  observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema),
++  deltaChanges: z.array(z.string().min(1).max(2000)),
++  policyConflicts: z.array(
++    z.object({
++      conflictKey: NonEmptyIdSchema,
++      policyRuleKey: NonEmptyIdSchema,
++      description: z.string().min(1).max(2000),
++      materiality: z.enum(['material', 'advisory']),
++      resolutionStatus: z.enum(['open', 'resolved-by-exception', 'resolved-by-decision']),
++      linkedDecisionOrExceptionId: NonEmptyIdSchema.optional()
++    })
++  ),
++  unknownEvidenceFlags: z.array(
++    z.object({
++      flagKey: NonEmptyIdSchema,
++      reason: z.string().min(1).max(1000),
++      snapshotCompleteness: z.string().min(1).max(100),
++      missingDetails: z.array(z.string().min(1).max(500))
++    })
++  )
++});
++
++export const BootstrapSpecificationDtoSchema = z.object({
++  applicable: z.boolean(),
++  notApplicableRationale: z.string().min(1).max(1000).optional(),
++  onboardingGuideReference: z.string().min(1).max(500),
++  planningOnlyDisclaimer: z.string().min(1).max(1000),
++  recommendedTooling: z
++    .object({
++      primaryLanguage: z.string().min(1).max(100),
++      packageManagerOrBuildTool: z.string().min(1).max(200),
++      boundaryChecker: z.string().min(1).max(200),
++      linter: z.string().min(1).max(200),
++      typechecker: z.string().min(1).max(200),
++      testRunner: z.string().min(1).max(200),
++      recommendedCommands: z.object({
++        build: z.string().min(1).max(300),
++        lint: z.string().min(1).max(300),
++        typecheck: z.string().min(1).max(300),
++        test: z.string().min(1).max(300),
++        boundaryCheck: z.string().min(1).max(300)
++      }),
++      selectionRationale: z.string().min(1).max(1000)
++    })
++    .optional(),
++  checklistItems: z.array(
++    z.object({
++      stepId: NonEmptyIdSchema,
++      order: z.number().int().positive(),
++      title: z.string().min(1).max(300),
++      instructions: z.string().min(1).max(2000),
++      onboardingGuideSection: z.string().min(1).max(300),
++      verificationExpectation: z.string().min(1).max(1000),
++      executionOwner: z.literal('operator-manual-outside-studio'),
++      executableInSdlcGraph: z.literal(false)
++    })
++  ),
++  evidenceLimitations: z.string().min(1).max(2000)
++});
++
++export const FoundationWorkPlanDtoSchema = z.object({
++  operatorPreAdmissionGate: z.object({
++    checklistStepIds: z.array(NonEmptyIdSchema),
++    executableInSdlcGraph: z.literal(false),
++    note: z.string().min(1).max(1000)
++  }),
++  executableFoundationStories: z.array(
++    z.object({
++      storyKey: NonEmptyIdSchema,
++      title: z.string().min(1).max(300),
++      intent: z.string().min(1).max(2000),
++      boundedContextKey: NonEmptyIdSchema,
++      layerScope: z.array(FoundationLayerKindSchema),
++      prerequisites: z.array(NonEmptyIdSchema),
++      requiredPolicyRuleKeys: z.array(NonEmptyIdSchema),
++      requiredInvariantIds: z.array(NonEmptyIdSchema),
++      acceptanceCriteriaSeeds: z.array(z.string().min(1).max(1000)),
++      postSeedOnly: z.literal(true)
++    })
++  )
++});
++
++export const EpicArchitectureFoundationRevisionDtoSchema = z
++  .object({
++    id: NonEmptyIdSchema,
++    foundationId: NonEmptyIdSchema,
++    productId: NonEmptyIdSchema,
++    initiativeId: NonEmptyIdSchema,
++    candidateId: NonEmptyIdSchema,
++    revisionNumber: z.number().int().positive(),
++    supersedesRevisionId: NonEmptyIdSchema.optional(),
++    supersededByRevisionId: NonEmptyIdSchema.optional(),
++    status: ArchitectureFoundationStatusSchema,
++    authorityClassification: ArchitectureFoundationAuthorityClassificationSchema,
++    planningMode: ArchitectureFoundationPlanningModeSchema,
++    modelingProfile: ArchitectureFoundationModelingProfileSchema,
++    pinnedInputs: FoundationPinnedInputsDtoSchema,
++    rationaleSummary: z.string().min(1).max(4000),
++    modelingSizingRationale: z.string().min(1).max(4000),
++    technologyChoices: z.array(FoundationTechnologyChoiceDtoSchema),
++    ubiquitousLanguage: z.array(UbiquitousLanguageEntryDtoSchema),
++    boundedContexts: z.array(BoundedContextSpecDtoSchema),
++    interactionContracts: z.array(ContextInteractionContractDtoSchema),
++    domainModel: DomainModelSpecDtoSchema,
++    layerArchitecture: LayerArchitectureSpecDtoSchema,
++    testStrategy: TestStrategySpecDtoSchema,
++    adrDrafts: z.array(AdrDraftSpecDtoSchema),
++    brownfieldDelta: BrownfieldDeltaSpecDtoSchema.optional(),
++    bootstrapSpecification: BootstrapSpecificationDtoSchema,
++    foundationWorkPlan: FoundationWorkPlanDtoSchema,
++    staleReasons: z.array(z.string().min(1).max(1000)).optional(),
++    approvalRecord: EpicArchitectureFoundationApprovalRecordDtoSchema.optional(),
++    foundationInputDigest: Sha256DtoSchema,
++    domainModelDigest: Sha256DtoSchema,
++    adrBundleDigest: Sha256DtoSchema,
++    bootstrapSpecDigest: Sha256DtoSchema,
++    foundationContentDigest: Sha256DtoSchema,
++    createdBy: NonEmptyIdSchema,
++    createdAt: InstantDtoSchema
++  })
++  .superRefine((val, ctx) => {
++    if (val.status === 'APPROVED') {
++      if (!val.approvalRecord || val.authorityClassification !== 'founder-approved-foundation') {
++        ctx.addIssue({
++          code: z.ZodIssueCode.custom,
++          message:
++            "APPROVED foundation requires human approvalRecord and 'founder-approved-foundation' authorityClassification"
++        });
++      }
++    } else if (
++      val.status === 'DRAFT' ||
++      val.status === 'PENDING_DECISIONS' ||
++      val.status === 'READY_FOR_APPROVAL'
++    ) {
++      if (val.approvalRecord !== undefined) {
++        ctx.addIssue({
++          code: z.ZodIssueCode.custom,
++          message: `status '${val.status}' must not carry approvalRecord`
++        });
++      }
++    }
++  });
++
++export const ArchitectureFoundationStalenessReportDtoSchema = z.object({
++  isStale: z.boolean(),
++  reasons: z.array(
++    z.object({
++      code: z.enum([
++        'POLICY_REVISION_CHANGED',
++        'POLICY_EXCEPTIONS_CHANGED',
++        'BASELINE_CHANGED',
++        'BEHAVIORAL_SPEC_CHANGED',
++        'REPOSITORY_SNAPSHOT_CHANGED',
++        'SEED_EVIDENCE_CHANGED',
++        'DECISION_REVISIONS_CHANGED'
++      ]),
++      message: z.string().min(1).max(1000),
++      refId: NonEmptyIdSchema.optional()
++    })
++  )
++});
++
++export const ArchitectureFoundationReadinessReportDtoSchema = z.object({
++  isReadyForApproval: z.boolean(),
++  blockers: z.array(z.string().min(1).max(1000))
++});
++
++export const GreenfieldSeedGateOutcomeDtoSchema = z.object({
++  command: z.string().trim().min(1).max(500),
++  passed: z.boolean(),
++  executedAt: InstantDtoSchema,
++  summary: z.string().trim().min(1).max(1000)
++});
++
++export const GreenfieldSeedEvidenceDtoSchema = z.object({
++  id: NonEmptyIdSchema,
++  productId: NonEmptyIdSchema,
++  initiativeId: NonEmptyIdSchema,
++  candidateId: NonEmptyIdSchema,
++  observedFacts: z.object({
++    repositoryId: NonEmptyIdSchema,
++    repositorySlug: z.string().min(1).max(200),
++    repositorySnapshotId: NonEmptyIdSchema,
++    commitSha: Sha1DtoSchema,
++    manifestDigest: Sha256DtoSchema,
++    observedFiles: z.array(z.string().min(1).max(500)),
++    observedLockfilePresent: z.boolean(),
++    observedTestFilePresent: z.boolean(),
++    observedBoundaryConfigPresent: z.boolean()
++  }),
++  gateRunEvidence: z.object({
++    build: GreenfieldSeedGateOutcomeDtoSchema,
++    lint: GreenfieldSeedGateOutcomeDtoSchema,
++    typecheck: GreenfieldSeedGateOutcomeDtoSchema,
++    test: GreenfieldSeedGateOutcomeDtoSchema.extend({
++      executedTestCount: z.number().int().nonnegative()
++    }),
++    boundaryCheck: GreenfieldSeedGateOutcomeDtoSchema,
++    boundaryViolationSmokeTest: z.object({
++      deliberateViolationCommand: z.string().trim().min(1).max(500),
++      deliberateViolationFailedAsExpected: z.boolean(),
++      restoredSeedPassed: z.boolean(),
++      summary: z.string().trim().min(1).max(1000)
++    })
++  }),
++  operatorAttestation: z.object({
++    attestedBy: NonEmptyIdSchema,
++    actorType: z.literal('human'),
++    attestedAt: InstantDtoSchema,
++    ciWorkflowConfigured: z.boolean(),
++    ciRequiredCheckName: z.string().min(1).max(200),
++    branchProtectionConfigured: z.boolean(),
++    requiredSdlcLabelsPresent: z.boolean(),
++    cleanWorkingTreeVerified: z.boolean(),
++    repositoryRegisteredInSdlc: z.boolean(),
++    notes: z.string().max(1000).optional()
++  }),
++  evidenceLimitations: z.string().min(1).max(2000),
++  seedEvidenceDigest: Sha256DtoSchema,
++  recordedAt: InstantDtoSchema
++});
++
++export const CompileEpicArchitectureFoundationRequestDtoSchema = z.object({
++  forceRecompile: z.boolean().optional()
++});
++
++export const CompileEpicArchitectureFoundationResponseDtoSchema = z.object({
++  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
++  readiness: ArchitectureFoundationReadinessReportDtoSchema,
++  staleness: ArchitectureFoundationStalenessReportDtoSchema,
++  reusedExisting: z.boolean(),
++  newFindingsCount: z.number().int().nonnegative(),
++  newProposalsCount: z.number().int().nonnegative()
++});
++
++export const ApproveEpicArchitectureFoundationRequestDtoSchema = z.object({
++  rationale: z.string().trim().min(1).max(2000)
++});
++
++export const ApproveEpicArchitectureFoundationResponseDtoSchema = z.object({
++  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
++  readiness: ArchitectureFoundationReadinessReportDtoSchema,
++  staleness: ArchitectureFoundationStalenessReportDtoSchema,
++  candidate: EpicCompilationCandidateDtoSchema.optional()
++});
++
++export const GetEpicArchitectureFoundationResponseDtoSchema = z.object({
++  latestRevision: EpicArchitectureFoundationRevisionDtoSchema.optional(),
++  revisions: z.array(EpicArchitectureFoundationRevisionDtoSchema),
++  readiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
++  staleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
++  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
++});
++
++export const ArchitectureFoundationExportBundleDtoSchema = z.object({
++  isPlanningOnly: z.boolean(),
++  watermark: z.string().min(1),
++  files: z.array(
++    z.object({
++      path: z.string().min(1),
++      content: z.string()
++    })
++  )
++});
++
++export const RecordGreenfieldSeedEvidenceRequestDtoSchema = z.object({
++  repositoryId: NonEmptyIdSchema,
++  gateRunEvidence: GreenfieldSeedEvidenceDtoSchema.shape.gateRunEvidence,
++  ciWorkflowConfigured: z.boolean(),
++  ciRequiredCheckName: z.string().trim().min(1).max(200),
++  branchProtectionConfigured: z.boolean(),
++  requiredSdlcLabelsPresent: z.boolean(),
++  cleanWorkingTreeVerified: z.boolean(),
++  repositoryRegisteredInSdlc: z.boolean(),
++  notes: z.string().trim().max(1000).optional(),
++  evidenceLimitations: z.string().trim().min(1).max(2000).optional()
++});
++
++export const RecordGreenfieldSeedEvidenceResponseDtoSchema = z.object({
++  seedEvidence: GreenfieldSeedEvidenceDtoSchema,
++  candidate: EpicCompilationCandidateDtoSchema
++});
++
+ export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
+   candidate: EpicCompilationCandidateDtoSchema,
+   job: BackgroundJobDtoSchema,
+@@ -527,5 +1090,9 @@ export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
+   invalidatedStages: z.array(EpicCompilationStageKeySchema).optional(),
+   latestBehavioralSpec: EpicBehavioralSpecRevisionDtoSchema.optional(),
+   behavioralSpecReadiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
+-  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
++  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional(),
++  latestArchitectureFoundation: EpicArchitectureFoundationRevisionDtoSchema.optional(),
++  architectureFoundationReadiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
++  architectureFoundationStaleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
++  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
  });
- 
- export const CompiledRequirementsResponseDtoSchema = z
-diff --git a/packages/domain/src/requirements/CandidateFinding.ts b/packages/domain/src/requirements/CandidateFinding.ts
-index ce78601..71b77a4 100644
---- a/packages/domain/src/requirements/CandidateFinding.ts
-+++ b/packages/domain/src/requirements/CandidateFinding.ts
-@@ -13,7 +13,12 @@ export const FINDING_TYPES = [
-   'temporal-ambiguity',
-   'data-boundary-ambiguity',
-   'unsupported-assumption',
--  'subjective-normative-language'
-+  'subjective-normative-language',
-+  'capability-overlap',
-+  'integration-gap',
-+  'nfr-gap',
-+  'design-conflict',
-+  'design-interaction-ambiguity'
- ] as const;
- 
- export type FindingType = (typeof FINDING_TYPES)[number];
-@@ -22,7 +27,8 @@ export const FINDING_DISPOSITIONS = [
-   'OPEN',
-   'RESOLVED',
-   'DISMISSED_FALSE_POSITIVE',
--  'ACCEPTED_RISK'
-+  'ACCEPTED_RISK',
-+  'SUPERSEDED'
+diff --git a/packages/contracts/src/http/errors.ts b/packages/contracts/src/http/errors.ts
+index 40d2676..46092e6 100644
+--- a/packages/contracts/src/http/errors.ts
++++ b/packages/contracts/src/http/errors.ts
+@@ -152,6 +152,11 @@ export const API_ERROR_CODES = [
+   'EPIC_BEHAVIORAL_SPEC_VALIDATION_ERROR',
+   'EPIC_BEHAVIORAL_SPEC_APPROVAL_BLOCKED',
+   'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION',
++  'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
++  'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR',
++  'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
++  'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION',
++  'INVALID_GREENFIELD_SEED_EVIDENCE',
+   'ARCHITECTURE_POLICY_NOT_FOUND',
+   'ARCHITECTURE_POLICY_REVISION_NOT_FOUND',
+   'ARCHITECTURE_POLICY_EXCEPTION_NOT_FOUND',
+diff --git a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
+index 1d5f087..a74e3c7 100644
+--- a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
++++ b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
+@@ -33,7 +33,12 @@ export const EPIC_COMPILATION_BLOCKER_CODES = [
+   'STALE_ARCHITECTURE_POLICY',
+   'ARCHITECTURE_POLICY_CONFLICT',
+   'INVALID_OR_STALE_POLICY_EXCEPTION',
+-  'INAPPLICABLE_ARCHITECTURE_POLICY'
++  'INAPPLICABLE_ARCHITECTURE_POLICY',
++  'ARCHITECTURE_FOUNDATION_MISSING',
++  'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
++  'ARCHITECTURE_FOUNDATION_STALE',
++  'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
++  'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
  ] as const;
+ export type EpicCompilationBlockerCode = (typeof EPIC_COMPILATION_BLOCKER_CODES)[number];
  
- export type FindingDisposition = (typeof FINDING_DISPOSITIONS)[number];
-@@ -31,6 +37,22 @@ export const DISCOVERED_BY = ['model', 'heuristic', 'artifact-validation', 'huma
- 
- export type DiscoveredBy = (typeof DISCOVERED_BY)[number];
- 
-+export const FINDING_SEVERITIES = ['blocker', 'advisory'] as const;
-+
-+export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
-+
-+export const FINDING_ANALYSIS_SOURCES = [
-+  'deterministic',
-+  'independent-model',
-+  'compilation-model',
-+  'human'
-+] as const;
-+
-+export type FindingAnalysisSource = (typeof FINDING_ANALYSIS_SOURCES)[number];
-+
-+const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
-+const MAX_IMPACT_LENGTH = 2000;
-+
- export interface CandidateFinding {
-   readonly id: FindingId;
-   readonly type: FindingType;
-@@ -43,6 +65,19 @@ export interface CandidateFinding {
-   readonly baselineId?: RequirementsBaselineId;
-   readonly originatingProjectionId?: string;
-   readonly scope?: InitiativeScope;
-+  readonly severity?: FindingSeverity;
-+  readonly impact?: string;
-+  readonly missingEvidence?: readonly string[];
-+  readonly stableKey?: string;
-+  readonly inputDigest?: string;
-+  readonly priorityRank?: number;
-+  readonly analysisSource?: FindingAnalysisSource;
-+  readonly supersedesFindingId?: FindingId;
-+  readonly supersededByFindingId?: FindingId;
-+}
-+
-+export function isBlockingCandidateFinding(finding: CandidateFinding): boolean {
-+  return finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker';
+@@ -93,6 +98,19 @@ export interface EvaluateEpicCompilationReadinessInput {
+     readonly exceptionMessages?: readonly string[];
+     readonly inapplicableMessages?: readonly string[];
+   };
++  readonly architectureFoundationState?: {
++    readonly exists: boolean;
++    readonly isApproved: boolean;
++    readonly isStale: boolean;
++    readonly staleReasons?: readonly string[];
++    readonly openConflictsCount?: number;
++    readonly readinessBlockerMessages?: readonly string[];
++  };
++  readonly greenfieldSeedState?: {
++    readonly required: boolean;
++    readonly isVerified: boolean;
++    readonly reason?: string;
++  };
+   readonly evaluatedAt: Instant;
  }
  
- export function createCandidateFinding(params: {
-@@ -57,6 +92,15 @@ export function createCandidateFinding(params: {
-   baselineId?: RequirementsBaselineId;
-   originatingProjectionId?: string;
-   scope?: InitiativeScope;
-+  severity?: FindingSeverity;
-+  impact?: string;
-+  missingEvidence?: readonly string[];
-+  stableKey?: string;
-+  inputDigest?: string;
-+  priorityRank?: number;
-+  analysisSource?: FindingAnalysisSource;
-+  supersedesFindingId?: FindingId;
-+  supersededByFindingId?: FindingId;
- }): CandidateFinding {
-   if (!FINDING_TYPES.includes(params.type)) {
-     throw new DomainError(`Invalid FindingType: '${String(params.type)}'`);
-@@ -77,6 +121,54 @@ export function createCandidateFinding(params: {
+@@ -397,8 +415,69 @@ export function evaluateEpicCompilationReadiness(
      }
    }
  
-+  if (params.severity !== undefined && !FINDING_SEVERITIES.includes(params.severity)) {
-+    throw new DomainError(`Invalid FindingSeverity: '${String(params.severity)}'`);
-+  }
-+
-+  if (
-+    params.analysisSource !== undefined &&
-+    !FINDING_ANALYSIS_SOURCES.includes(params.analysisSource)
-+  ) {
-+    throw new DomainError(`Invalid FindingAnalysisSource: '${String(params.analysisSource)}'`);
-+  }
-+
-+  if (params.stableKey !== undefined && !SHA256_HEX_REGEX.test(params.stableKey)) {
-+    throw new DomainError(`Invalid stableKey: must be a 64-character lowercase hex SHA-256 digest`);
++  // 9. Architecture foundation specification readiness & staleness
++  if (input.architectureFoundationState) {
++    const foundationState = input.architectureFoundationState;
++    if (!foundationState.exists) {
++      blockers.push(
++        Object.freeze({
++          code: 'ARCHITECTURE_FOUNDATION_MISSING',
++          message: 'Architecture foundation specification has not been compiled'
++        })
++      );
++    } else {
++      if (foundationState.isStale) {
++        blockers.push(
++          Object.freeze({
++            code: 'ARCHITECTURE_FOUNDATION_STALE',
++            message:
++              foundationState.staleReasons && foundationState.staleReasons.length > 0
++                ? `Architecture foundation is stale: ${foundationState.staleReasons.join('; ')}`
++                : 'Architecture foundation is stale and requires recompilation'
++          })
++        );
++      }
++      if ((foundationState.openConflictsCount ?? 0) > 0) {
++        blockers.push(
++          Object.freeze({
++            code: 'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
++            message: `Architecture foundation has ${foundationState.openConflictsCount} unresolved material conflict(s)`
++          })
++        );
++      }
++      if (!foundationState.isApproved) {
++        const detail =
++          foundationState.readinessBlockerMessages &&
++          foundationState.readinessBlockerMessages.length > 0
++            ? `: ${foundationState.readinessBlockerMessages.join('; ')}`
++            : '';
++        blockers.push(
++          Object.freeze({
++            code: 'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
++            message: `Architecture foundation specification is not approved${detail}`
++          })
++        );
++      }
++    }
 +  }
 +
-+  if (params.inputDigest !== undefined && !SHA256_HEX_REGEX.test(params.inputDigest)) {
-+    throw new DomainError(
-+      `Invalid inputDigest: must be a 64-character lowercase hex SHA-256 digest`
++  // 10. Greenfield seed evidence verification for seeded targets
++  if (input.greenfieldSeedState?.required && !input.greenfieldSeedState.isVerified) {
++    blockers.push(
++      Object.freeze({
++        code: 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
++        message:
++          input.greenfieldSeedState.reason ??
++          'Greenfield repository seed evidence is missing, stale, or unverified'
++      })
 +    );
 +  }
 +
-+  if (
-+    params.priorityRank !== undefined &&
-+    (!Number.isInteger(params.priorityRank) || params.priorityRank < 1)
-+  ) {
-+    throw new DomainError(`Invalid priorityRank: must be an integer >= 1`);
-+  }
+   for (const b of blockers) {
+-    if (b.code !== 'UNSEEDED_GREENFIELD_TARGET') {
++    if (
++      b.code !== 'UNSEEDED_GREENFIELD_TARGET' &&
++      b.code !== 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
++    ) {
+       hasNonGreenfieldHardBlocker = true;
+       break;
+     }
+diff --git a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
+index df9cf9a..2c6a46c 100644
+--- a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
++++ b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
+@@ -4,6 +4,9 @@ import type { RegisteredRepositoryId, RepositorySnapshotId } from '../product/id
+ import { createRegisteredRepositoryId, createRepositorySnapshotId } from '../product/ids.js';
+ import type { RegisteredRepository } from '../product/RegisteredRepository.js';
+ import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
++import type { ArchitectureTargetMode } from '../architecture-policy/ArchitecturePolicy.js';
++import type { GreenfieldSeedEvidenceId } from './ids.js';
++import { createGreenfieldSeedEvidenceId } from './ids.js';
+ import { InvalidEpicCompilationTargetError } from './errors.js';
+ 
+ const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
+@@ -30,7 +33,24 @@ export const GREENFIELD_TARGET_STATUSES = [
+ ] as const;
+ export type GreenfieldTargetStatus = (typeof GREENFIELD_TARGET_STATUSES)[number];
+ 
++export const EPIC_ARCHITECTURE_ORIGINS = ['brownfield', 'greenfield-seeded'] as const;
++export type EpicArchitectureOrigin = (typeof EPIC_ARCHITECTURE_ORIGINS)[number];
++
+ export interface GreenfieldSeedEvidenceRef {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
++  readonly seedEvidenceDigest: string;
++  readonly repositoryId: RegisteredRepositoryId;
++  readonly repositorySnapshotId: RepositorySnapshotId;
++  readonly commitSha: string;
++  readonly manifestDigest: string;
++  readonly attestedBy: ActorId;
++  readonly attestedAt: Instant;
++  readonly verificationSummary: string;
++}
 +
-+  if (params.supersedesFindingId !== undefined && params.supersedesFindingId === params.id) {
-+    throw new DomainError(`Finding '${params.id}' cannot supersede itself`);
-+  }
++export interface VerifiedGreenfieldSeedEvidenceRef {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
++  readonly seedEvidenceDigest: string;
+   readonly repositoryId: RegisteredRepositoryId;
+   readonly repositorySnapshotId: RepositorySnapshotId;
+   readonly commitSha: string;
+@@ -43,12 +63,14 @@ export interface GreenfieldSeedEvidenceRef {
+ export type RegisteredExecutionTarget = {
+   readonly mode: 'registered-execution';
+   readonly targetStatus: RegisteredTargetStatus;
++  readonly architectureOrigin?: EpicArchitectureOrigin;
+   readonly repositoryId: RegisteredRepositoryId;
+   readonly repositorySlug: string;
+   readonly branch?: string;
+   readonly commitSha?: string;
+   readonly repositorySnapshotId?: RepositorySnapshotId;
+   readonly repositorySnapshotManifestDigest?: string;
++  readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef;
+   readonly blockingReason?: string;
+ };
+ 
+@@ -91,6 +113,8 @@ export function validateProspectiveRepositorySlug(slug: string): string {
+ }
+ 
+ export function createGreenfieldSeedEvidenceRef(input: {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
++  readonly seedEvidenceDigest: string;
+   readonly repositoryId: RegisteredRepositoryId | string;
+   readonly repositorySnapshotId: RepositorySnapshotId | string;
+   readonly commitSha: string;
+@@ -111,6 +135,11 @@ export function createGreenfieldSeedEvidenceRef(input: {
+     );
+   }
+   return Object.freeze({
++    seedEvidenceId: createGreenfieldSeedEvidenceId(input.seedEvidenceId),
++    seedEvidenceDigest: assertSha256(
++      input.seedEvidenceDigest,
++      'seedEvidenceRef.seedEvidenceDigest'
++    ),
+     repositoryId: createRegisteredRepositoryId(input.repositoryId),
+     repositorySnapshotId: createRepositorySnapshotId(input.repositorySnapshotId),
+     commitSha: assertSha1(input.commitSha, 'seedEvidenceRef.commitSha'),
+@@ -121,6 +150,32 @@ export function createGreenfieldSeedEvidenceRef(input: {
+   });
+ }
+ 
++export function createVerifiedGreenfieldSeedEvidenceRef(input: {
++  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
++  readonly seedEvidenceDigest: string;
++  readonly repositoryId: RegisteredRepositoryId | string;
++  readonly repositorySnapshotId: RepositorySnapshotId | string;
++  readonly commitSha: string;
++  readonly manifestDigest: string;
++  readonly attestedBy: ActorId | string;
++  readonly attestedAt: Instant;
++  readonly verificationSummary: string;
++}): VerifiedGreenfieldSeedEvidenceRef {
++  return createGreenfieldSeedEvidenceRef(input);
++}
 +
-+  if (params.supersededByFindingId !== undefined && params.supersededByFindingId === params.id) {
-+    throw new DomainError(`Finding '${params.id}' cannot be superseded by itself`);
++/**
++ * Returns the architecture target mode ('greenfield' | 'brownfield') for policy
++ * applicability and planning mode selection, preserving 'greenfield' across
++ * transition from planning-only to greenfield-seeded registered execution.
++ */
++export function getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode {
++  if (target.mode === 'greenfield-planning-only') {
++    return 'greenfield';
 +  }
++  return target.architectureOrigin === 'greenfield-seeded' ? 'greenfield' : 'brownfield';
++}
 +
-+  if (disposition === 'SUPERSEDED' && params.supersededByFindingId === undefined) {
-+    throw new DomainError(
-+      `Finding '${params.id}' with disposition 'SUPERSEDED' requires supersededByFindingId`
-+    );
-+  }
+ /**
+  * Validates and freezes an EpicCompilationTarget, enforcing strict separation
+  * between registered execution targets and greenfield planning-only targets.
+@@ -133,6 +188,31 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
+       throw new InvalidEpicCompilationTargetError('repositorySlug must be non-empty');
+     }
+ 
++    const architectureOrigin = target.architectureOrigin;
++    if (
++      architectureOrigin !== undefined &&
++      !EPIC_ARCHITECTURE_ORIGINS.includes(architectureOrigin)
++    ) {
++      throw new InvalidEpicCompilationTargetError(
++        `Invalid architectureOrigin '${String(architectureOrigin)}'`
++      );
++    }
 +
-+  if (disposition !== 'SUPERSEDED' && params.supersededByFindingId !== undefined) {
-+    throw new DomainError(
-+      `Finding '${params.id}' with disposition '${disposition}' cannot set supersededByFindingId`
-+    );
-+  }
++    if (architectureOrigin === 'greenfield-seeded' && !target.verifiedSeedEvidenceRef) {
++      throw new InvalidEpicCompilationTargetError(
++        "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
++      );
++    }
++    if (architectureOrigin !== 'greenfield-seeded' && target.verifiedSeedEvidenceRef !== undefined) {
++      throw new InvalidEpicCompilationTargetError(
++        "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
++      );
++    }
 +
-   const affectedRequirementRevisions = params.affectedRequirementRevisions
-     ? Object.freeze([...params.affectedRequirementRevisions])
-     : Object.freeze([]);
-@@ -99,6 +191,25 @@ export function createCandidateFinding(params: {
-         ? params.rationale.trim()
-         : undefined;
- 
-+  const trimmedImpact =
-+    params.impact !== undefined && params.impact.trim().length > 0
-+      ? params.impact.trim()
++    const verifiedSeedEvidenceRef = target.verifiedSeedEvidenceRef
++      ? createVerifiedGreenfieldSeedEvidenceRef(target.verifiedSeedEvidenceRef)
 +      : undefined;
-+  if (trimmedImpact !== undefined && trimmedImpact.length > MAX_IMPACT_LENGTH) {
-+    throw new DomainError(
-+      `Finding impact exceeds maximum length of ${MAX_IMPACT_LENGTH} characters`
-+    );
-+  }
 +
-+  const missingEvidence =
-+    params.missingEvidence !== undefined
-+      ? Object.freeze(
-+          params.missingEvidence
-+            .map((item) => item.trim())
-+            .filter((item) => item.length > 0)
-+        )
-+      : undefined;
+     if (target.targetStatus === 'pinned-verified') {
+       if (
+         !target.commitSha ||
+@@ -143,24 +223,44 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
+           'pinned-verified registered-execution target requires commitSha, repositorySnapshotId, and repositorySnapshotManifestDigest'
+         );
+       }
++      const commitSha = assertSha1(target.commitSha, 'commitSha');
++      const repositorySnapshotId = createRepositorySnapshotId(target.repositorySnapshotId);
++      const repositorySnapshotManifestDigest = assertSha256(
++        target.repositorySnapshotManifestDigest,
++        'repositorySnapshotManifestDigest'
++      );
++
++      if (verifiedSeedEvidenceRef) {
++        if (
++          verifiedSeedEvidenceRef.repositoryId !== repositoryId ||
++          verifiedSeedEvidenceRef.repositorySnapshotId !== repositorySnapshotId ||
++          verifiedSeedEvidenceRef.commitSha !== commitSha ||
++          verifiedSeedEvidenceRef.manifestDigest !== repositorySnapshotManifestDigest
++        ) {
++          throw new InvalidEpicCompilationTargetError(
++            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
++          );
++        }
++      }
 +
-   const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
+       return Object.freeze({
+         mode: 'registered-execution',
+         targetStatus: 'pinned-verified',
++        ...(architectureOrigin ? { architectureOrigin } : {}),
+         repositoryId,
+         repositorySlug,
+         ...(target.branch ? { branch: target.branch.trim() } : {}),
+-        commitSha: assertSha1(target.commitSha, 'commitSha'),
+-        repositorySnapshotId: createRepositorySnapshotId(target.repositorySnapshotId),
+-        repositorySnapshotManifestDigest: assertSha256(
+-          target.repositorySnapshotManifestDigest,
+-          'repositorySnapshotManifestDigest'
+-        )
++        commitSha,
++        repositorySnapshotId,
++        repositorySnapshotManifestDigest,
++        ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {})
+       });
+     }
  
-   return Object.freeze({
-@@ -114,15 +225,54 @@ export function createCandidateFinding(params: {
-     ...(params.originatingProjectionId !== undefined
-       ? { originatingProjectionId: params.originatingProjectionId }
-       : {}),
--    ...(scope !== undefined ? { scope } : {})
-+    ...(scope !== undefined ? { scope } : {}),
-+    ...(params.severity !== undefined ? { severity: params.severity } : {}),
-+    ...(trimmedImpact !== undefined ? { impact: trimmedImpact } : {}),
-+    ...(missingEvidence !== undefined ? { missingEvidence } : {}),
-+    ...(params.stableKey !== undefined ? { stableKey: params.stableKey } : {}),
-+    ...(params.inputDigest !== undefined ? { inputDigest: params.inputDigest } : {}),
-+    ...(params.priorityRank !== undefined ? { priorityRank: params.priorityRank } : {}),
-+    ...(params.analysisSource !== undefined ? { analysisSource: params.analysisSource } : {}),
-+    ...(params.supersedesFindingId !== undefined
-+      ? { supersedesFindingId: params.supersedesFindingId }
-+      : {}),
-+    ...(params.supersededByFindingId !== undefined
-+      ? { supersededByFindingId: params.supersededByFindingId }
-+      : {})
-   });
+     return Object.freeze({
+       mode: 'registered-execution',
+       targetStatus: target.targetStatus,
++      ...(architectureOrigin ? { architectureOrigin } : {}),
+       repositoryId,
+       repositorySlug,
+       ...(target.branch ? { branch: target.branch.trim() } : {}),
+@@ -176,6 +276,7 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
+             )
+           }
+         : {}),
++      ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {}),
+       ...(target.blockingReason ? { blockingReason: target.blockingReason.trim() } : {})
+     });
+   }
+diff --git a/packages/domain/src/epic-compilation/errors.ts b/packages/domain/src/epic-compilation/errors.ts
+index 69478b0..3664d8f 100644
+--- a/packages/domain/src/epic-compilation/errors.ts
++++ b/packages/domain/src/epic-compilation/errors.ts
+@@ -71,3 +71,44 @@ export class EpicBehavioralSpecAuthorityViolationError extends DomainError {
+     super(message);
+   }
  }
- 
-+function preserveMetadata(finding: CandidateFinding) {
-+  return {
-+    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
-+    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
-+    ...(finding.originatingProjectionId !== undefined
-+      ? { originatingProjectionId: finding.originatingProjectionId }
-+      : {}),
-+    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
-+    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
-+    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
-+    ...(finding.missingEvidence !== undefined ? { missingEvidence: finding.missingEvidence } : {}),
-+    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
-+    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
-+    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
-+    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
-+    ...(finding.supersedesFindingId !== undefined
-+      ? { supersedesFindingId: finding.supersedesFindingId }
-+      : {})
-+  };
-+}
 +
- function transitionDisposition(
-   finding: CandidateFinding,
--  newDisposition: FindingDisposition,
-+  newDisposition: Exclude<FindingDisposition, 'OPEN' | 'SUPERSEDED'>,
-   rationale: string
- ): CandidateFinding {
-+  if (finding.disposition === 'SUPERSEDED') {
-+    throw new DomainError(
-+      `Cannot transition SUPERSEDED finding '${finding.id}' to '${newDisposition}'`
++export class EpicArchitectureFoundationNotFoundError extends DomainError {
++  constructor(
++    public readonly identifier: string,
++    public readonly productId?: string
++  ) {
++    super(
++      `Epic architecture foundation '${identifier}' not found` +
++        (productId ? ` in product '${productId}'` : '')
 +    );
 +  }
-   if (typeof rationale !== 'string' || rationale.trim().length === 0) {
-     throw new FindingRationaleRequiredError(newDisposition);
-   }
-@@ -135,12 +285,7 @@ function transitionDisposition(
-     discoveredBy: finding.discoveredBy,
-     disposition: newDisposition,
-     rationale: rationale.trim(),
--    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
--    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
--    ...(finding.originatingProjectionId !== undefined
--      ? { originatingProjectionId: finding.originatingProjectionId }
--      : {}),
--    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
-+    ...preserveMetadata(finding)
-   });
- }
- 
-@@ -159,7 +304,43 @@ export function acceptRisk(finding: CandidateFinding, rationale: string): Candid
-   return transitionDisposition(finding, 'ACCEPTED_RISK', rationale);
- }
- 
-+export function supersedeFinding(
-+  finding: CandidateFinding,
-+  supersededByFindingId: FindingId,
-+  rationale: string
-+): CandidateFinding {
-+  if (finding.disposition !== 'OPEN') {
-+    throw new DomainError(
-+      `Cannot supersede finding '${finding.id}' with disposition '${finding.disposition}'; only OPEN findings can be superseded`
++}
++
++export class EpicArchitectureFoundationValidationError extends DomainError {
++  constructor(message: string) {
++    super(message);
++  }
++}
++
++export class EpicArchitectureFoundationApprovalBlockedError extends DomainError {
++  constructor(
++    public readonly foundationRevisionId: string,
++    public readonly reasons: readonly string[]
++  ) {
++    super(
++      `Epic architecture foundation '${foundationRevisionId}' cannot be approved: ${reasons.join('; ')}`
 +    );
 +  }
-+  if (supersededByFindingId === finding.id) {
-+    throw new DomainError(`Finding '${finding.id}' cannot be superseded by itself`);
++}
++
++export class EpicArchitectureFoundationAuthorityViolationError extends DomainError {
++  constructor(message: string) {
++    super(message);
 +  }
-+  if (typeof rationale !== 'string' || rationale.trim().length === 0) {
-+    throw new FindingRationaleRequiredError('SUPERSEDED');
++}
++
++export class InvalidGreenfieldSeedEvidenceError extends DomainError {
++  constructor(message: string) {
++    super(message);
 +  }
++}
+diff --git a/packages/domain/src/epic-compilation/ids.ts b/packages/domain/src/epic-compilation/ids.ts
+index b510190..a2a4f69 100644
+--- a/packages/domain/src/epic-compilation/ids.ts
++++ b/packages/domain/src/epic-compilation/ids.ts
+@@ -12,6 +12,15 @@ export type EpicBehavioralSpecId = string & {
+ export type EpicBehavioralSpecRevisionId = string & {
+   readonly __brand: 'EpicBehavioralSpecRevisionId';
+ };
++export type EpicArchitectureFoundationId = string & {
++  readonly __brand: 'EpicArchitectureFoundationId';
++};
++export type EpicArchitectureFoundationRevisionId = string & {
++  readonly __brand: 'EpicArchitectureFoundationRevisionId';
++};
++export type GreenfieldSeedEvidenceId = string & {
++  readonly __brand: 'GreenfieldSeedEvidenceId';
++};
+ 
+ // eslint-disable-next-line no-control-regex
+ const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
+@@ -51,3 +60,26 @@ export function createEpicBehavioralSpecRevisionId(value: string): EpicBehaviora
+     'EpicBehavioralSpecRevisionId'
+   ) as EpicBehavioralSpecRevisionId;
+ }
 +
-+  return Object.freeze({
-+    id: finding.id,
-+    type: finding.type,
-+    affectedRequirementRevisions: finding.affectedRequirementRevisions,
-+    evidence: finding.evidence,
-+    discoveredBy: finding.discoveredBy,
-+    disposition: 'SUPERSEDED',
-+    rationale: rationale.trim(),
-+    ...preserveMetadata(finding),
-+    supersededByFindingId
-+  });
++export function createEpicArchitectureFoundationId(value: string): EpicArchitectureFoundationId {
++  return assertValidEpicCompilationId(
++    value,
++    'EpicArchitectureFoundationId'
++  ) as EpicArchitectureFoundationId;
 +}
 +
- export function reopenFinding(finding: CandidateFinding, rationale?: string): CandidateFinding {
-+  if (finding.disposition === 'SUPERSEDED') {
-+    throw new DomainError(
-+      `Cannot reopen SUPERSEDED finding '${finding.id}'; act on its successor finding instead`
-+    );
-+  }
++export function createEpicArchitectureFoundationRevisionId(
++  value: string
++): EpicArchitectureFoundationRevisionId {
++  return assertValidEpicCompilationId(
++    value,
++    'EpicArchitectureFoundationRevisionId'
++  ) as EpicArchitectureFoundationRevisionId;
++}
 +
-   return Object.freeze({
-     id: finding.id,
-     type: finding.type,
-@@ -170,11 +351,6 @@ export function reopenFinding(finding: CandidateFinding, rationale?: string): Ca
-     ...(rationale !== undefined && rationale.trim().length > 0
-       ? { rationale: rationale.trim() }
-       : {}),
--    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
--    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
--    ...(finding.originatingProjectionId !== undefined
--      ? { originatingProjectionId: finding.originatingProjectionId }
--      : {}),
--    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
-+    ...preserveMetadata(finding)
-   });
- }
-diff --git a/packages/domain/src/requirements/StoryReadiness.ts b/packages/domain/src/requirements/StoryReadiness.ts
-index 58af354..609e6c7 100644
---- a/packages/domain/src/requirements/StoryReadiness.ts
-+++ b/packages/domain/src/requirements/StoryReadiness.ts
-@@ -10,7 +10,12 @@ import type { Story } from './Story.js';
- import type { RequirementsBaseline } from './RequirementsBaseline.js';
- import type { RequirementRevision } from './RequirementRevision.js';
- import type { PolicyConstraintRevision } from './PolicyConstraintRevision.js';
--import { FINDING_TYPES, type CandidateFinding, type FindingType } from './CandidateFinding.js';
-+import {
-+  FINDING_TYPES,
-+  isBlockingCandidateFinding,
-+  type CandidateFinding,
-+  type FindingType
-+} from './CandidateFinding.js';
- import type { EngineeringDecision } from './EngineeringDecision.js';
- import { detectCycles, findCyclicStoryIds, findCycleForStory } from './StoryDependencyGraph.js';
- 
-@@ -242,7 +247,7 @@ export function evaluateStoryReadiness(
-   const blockingFindingIds: string[] = [];
- 
-   for (const finding of candidateFindings) {
--    if (finding.disposition !== 'OPEN') {
-+    if (!isBlockingCandidateFinding(finding)) {
-       continue;
-     }
-     if (!blockingTypes.has(finding.type)) {
-diff --git a/packages/domain/src/requirements/index.ts b/packages/domain/src/requirements/index.ts
-index a5daf14..a319a4f 100644
---- a/packages/domain/src/requirements/index.ts
-+++ b/packages/domain/src/requirements/index.ts
-@@ -12,6 +12,7 @@ export * from './RequirementResolutionState.js';
- export * from './Requirement.js';
- export * from './RequirementRevision.js';
- export * from './CandidateFinding.js';
-+export * from './FindingAnalysis.js';
- export * from './RequirementsBaseline.js';
- export * from './PolicyConstraint.js';
- export * from './PolicyConstraintRevision.js';
++export function createGreenfieldSeedEvidenceId(value: string): GreenfieldSeedEvidenceId {
++  return assertValidEpicCompilationId(
++    value,
++    'GreenfieldSeedEvidenceId'
++  ) as GreenfieldSeedEvidenceId;
++}
+diff --git a/packages/domain/src/epic-compilation/index.ts b/packages/domain/src/epic-compilation/index.ts
+index 17dbbfc..9e47518 100644
+--- a/packages/domain/src/epic-compilation/index.ts
++++ b/packages/domain/src/epic-compilation/index.ts
+@@ -6,3 +6,6 @@ export * from './EpicCompilationCandidate.js';
+ export * from './EpicCompilationReadiness.js';
+ export * from './EpicBehavioralSpec.js';
+ export * from './EpicBehavioralSpecValidator.js';
++export * from './EpicArchitectureFoundation.js';
++export * from './EpicArchitectureFoundationValidator.js';
++export * from './EpicArchitectureFoundationMarkdown.js';
+diff --git a/packages/domain/src/jobs/BackgroundJob.ts b/packages/domain/src/jobs/BackgroundJob.ts
+index 4b7ef1d..e6f1f65 100644
+--- a/packages/domain/src/jobs/BackgroundJob.ts
++++ b/packages/domain/src/jobs/BackgroundJob.ts
+@@ -79,7 +79,9 @@ export const JOB_RESULT_REFERENCE_KINDS = [
+   'clarification-proposal',
+   'epic-compilation-candidate',
+   'epic-stage-output',
+-  'epic-behavioral-spec'
++  'epic-behavioral-spec',
++  'epic-architecture-foundation',
++  'greenfield-seed-evidence'
+ ] as const;
+ export type JobResultReferenceKind = (typeof JOB_RESULT_REFERENCE_KINDS)[number];
+ 
+diff --git a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
+index 110a520..645dd6a 100644
+--- a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
++++ b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
+@@ -68,6 +68,8 @@ describe('BackgroundJob waiting lifecycle extensions', () => {
+ describe('EpicCompilationTarget greenfield vs brownfield invariants', () => {
+   it('rejects fabricated seedEvidenceRef on unseeded greenfield targets', () => {
+     const seedRef = createGreenfieldSeedEvidenceRef({
++      seedEvidenceId: 'gfseed-1',
++      seedEvidenceDigest: 'c'.repeat(64),
+       repositoryId: 'repo-1',
+       repositorySnapshotId: 'snap-1',
+       commitSha: SHA1_A,
 ```
 
 ## REQUIRED OUTPUT CONTRACT
@@ -5509,7 +7235,7 @@ This exemption is narrow: it applies only to the exact untracked paths listed, a
 
 ## CRITICAL RULES
 
-- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129`.
+- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182`.
 - Do not re-run the full build/test suite (deterministic `validate` evidence is already provided above).
 - Do not switch git branches.
 - Do not ask questions.
@@ -5527,11 +7253,104 @@ Your previous review attempt failed contract validation:
 ```
 [
   {
-    "expected": "'APPROVE' | 'REQUEST_CHANGES' | 'approve' | 'request_changes' | 'PASS' | 'FAIL' | 'pass' | 'fail'",
+    "received": "changes_requested",
+    "code": "invalid_enum_value",
+    "options": [
+      "APPROVE",
+      "REQUEST_CHANGES",
+      "approve",
+      "request_changes",
+      "PASS",
+      "FAIL",
+      "pass",
+      "fail"
+    ],
+    "path": [
+      "verdict"
+    ],
+    "message": "Invalid enum value. Expected 'APPROVE' | 'REQUEST_CHANGES' | 'approve' | 'request_changes' | 'PASS' | 'FAIL' | 'pass' | 'fail', received 'changes_requested'"
+  },
+  {
+    "received": "HIGH",
+    "code": "invalid_enum_value",
+    "options": [
+      "critical",
+      "high",
+      "medium",
+      "low",
+      "P0",
+      "P1",
+      "P2",
+      "P3"
+    ],
+    "path": [
+      "new_findings",
+      0,
+      "severity"
+    ],
+    "message": "Invalid enum value. Expected 'critical' | 'high' | 'medium' | 'low' | 'P0' | 'P1' | 'P2' | 'P3', received 'HIGH'"
+  },
+  {
+    "code": "invalid_type",
+    "expected": "string",
     "received": "undefined",
+    "path": [
+      "new_findings",
+      0,
+      "rationale"
+    ],
+    "message": "Required"
+  },
+  {
     "code": "invalid_type",
+    "expected": "string",
+    "received": "undefined",
     "path": [
-      "verdict"
+      "new_findings",
+      0,
+      "minimal_correction"
+    ],
+    "message": "Required"
+  },
+  {
+    "received": "LOW",
+    "code": "invalid_enum_value",
+    "options": [
+      "critical",
+      "high",
+      "medium",
+      "low",
+      "P0",
+      "P1",
+      "P2",
+      "P3"
+    ],
+    "path": [
+      "new_findings",
+      1,
+      "severity"
+    ],
+    "message": "Invalid enum value. Expected 'critical' | 'high' | 'medium' | 'low' | 'P0' | 'P1' | 'P2' | 'P3', received 'LOW'"
+  },
+  {
+    "code": "invalid_type",
+    "expected": "string",
+    "received": "undefined",
+    "path": [
+      "new_findings",
+      1,
+      "rationale"
+    ],
+    "message": "Required"
+  },
+  {
+    "code": "invalid_type",
+    "expected": "string",
+    "received": "undefined",
+    "path": [
+      "new_findings",
+      1,
+      "minimal_correction"
     ],
     "message": "Required"
   }
diff --git a/packages/contracts/src/epic-compilation/dto.ts b/packages/contracts/src/epic-compilation/dto.ts
index 299d489..7e33b97 100644
--- a/packages/contracts/src/epic-compilation/dto.ts
+++ b/packages/contracts/src/epic-compilation/dto.ts
@@ -56,7 +56,20 @@ import type {
   SpecUiInteractionDtoSchema,
   StartEpicCompilationRequestDtoSchema,
   StartEpicCompilationResponseDtoSchema,
-  UiBehavioralGapKindSchema
+  UiBehavioralGapKindSchema,
+  VerifiedGreenfieldSeedEvidenceRefDtoSchema,
+  EpicArchitectureFoundationRevisionDtoSchema,
+  ArchitectureFoundationReadinessReportDtoSchema,
+  ArchitectureFoundationStalenessReportDtoSchema,
+  GreenfieldSeedEvidenceDtoSchema,
+  CompileEpicArchitectureFoundationRequestDtoSchema,
+  CompileEpicArchitectureFoundationResponseDtoSchema,
+  ApproveEpicArchitectureFoundationRequestDtoSchema,
+  ApproveEpicArchitectureFoundationResponseDtoSchema,
+  GetEpicArchitectureFoundationResponseDtoSchema,
+  ArchitectureFoundationExportBundleDtoSchema,
+  RecordGreenfieldSeedEvidenceRequestDtoSchema,
+  RecordGreenfieldSeedEvidenceResponseDtoSchema
 } from './schemas.js';
 
 export type EpicCompilationStageKeyDto = z.infer<typeof EpicCompilationStageKeySchema>;
@@ -155,3 +168,40 @@ export type ApproveEpicBehavioralSpecResponseDto = z.infer<
 export type GetEpicBehavioralSpecResponseDto = z.infer<
   typeof GetEpicBehavioralSpecResponseDtoSchema
 >;
+export type VerifiedGreenfieldSeedEvidenceRefDto = z.infer<
+  typeof VerifiedGreenfieldSeedEvidenceRefDtoSchema
+>;
+export type EpicArchitectureFoundationRevisionDto = z.infer<
+  typeof EpicArchitectureFoundationRevisionDtoSchema
+>;
+export type ArchitectureFoundationReadinessReportDto = z.infer<
+  typeof ArchitectureFoundationReadinessReportDtoSchema
+>;
+export type ArchitectureFoundationStalenessReportDto = z.infer<
+  typeof ArchitectureFoundationStalenessReportDtoSchema
+>;
+export type GreenfieldSeedEvidenceDto = z.infer<typeof GreenfieldSeedEvidenceDtoSchema>;
+export type CompileEpicArchitectureFoundationRequestDto = z.infer<
+  typeof CompileEpicArchitectureFoundationRequestDtoSchema
+>;
+export type CompileEpicArchitectureFoundationResponseDto = z.infer<
+  typeof CompileEpicArchitectureFoundationResponseDtoSchema
+>;
+export type ApproveEpicArchitectureFoundationRequestDto = z.infer<
+  typeof ApproveEpicArchitectureFoundationRequestDtoSchema
+>;
+export type ApproveEpicArchitectureFoundationResponseDto = z.infer<
+  typeof ApproveEpicArchitectureFoundationResponseDtoSchema
+>;
+export type GetEpicArchitectureFoundationResponseDto = z.infer<
+  typeof GetEpicArchitectureFoundationResponseDtoSchema
+>;
+export type ArchitectureFoundationExportBundleDto = z.infer<
+  typeof ArchitectureFoundationExportBundleDtoSchema
+>;
+export type RecordGreenfieldSeedEvidenceRequestDto = z.infer<
+  typeof RecordGreenfieldSeedEvidenceRequestDtoSchema
+>;
+export type RecordGreenfieldSeedEvidenceResponseDto = z.infer<
+  typeof RecordGreenfieldSeedEvidenceResponseDtoSchema
+>;
diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
index 814a1eb..8842c76 100644
--- a/packages/contracts/src/epic-compilation/schemas.ts
+++ b/packages/contracts/src/epic-compilation/schemas.ts
@@ -1,5 +1,9 @@
 import { z } from 'zod';
 import {
+  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
+  ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
+  ARCHITECTURE_FOUNDATION_PLANNING_MODES,
+  ARCHITECTURE_FOUNDATION_STATUSES,
   ASSUMPTION_STATUSES,
   BASELINE_RESOLUTION_MODES,
   BEHAVIOR_CHANGE_KINDS,
@@ -9,6 +13,7 @@ import {
   BEHAVIORAL_SPEC_SECTION_KEYS,
   BEHAVIORAL_SPEC_STATUSES,
   CLAUSE_AUTHORITY_STATUSES,
+  EPIC_ARCHITECTURE_ORIGINS,
   EPIC_COMPILATION_APPROVAL_STATUSES,
   EPIC_COMPILATION_BLOCKER_CODES,
   EPIC_COMPILATION_LIFECYCLE_STATUSES,
@@ -16,6 +21,8 @@ import {
   EPIC_COMPILATION_STAGE_KEYS,
   EPIC_COMPILATION_STAGE_STATUSES,
   EPIC_DESIGN_BRANCH_MODES,
+  FOUNDATION_DOMAIN_MODELING_STYLES,
+  FOUNDATION_LAYER_KINDS,
   GREENFIELD_TARGET_STATUSES,
   INITIATIVE_SELECTION_ORIGIN_KINDS,
   isValidInstant,
@@ -54,6 +61,8 @@ export const EpicCompilationBlockerCodeSchema = z.enum(EPIC_COMPILATION_BLOCKER_
 export const EpicDesignBranchModeSchema = z.enum(EPIC_DESIGN_BRANCH_MODES);
 
 export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
+  seedEvidenceId: NonEmptyIdSchema,
+  seedEvidenceDigest: Sha256DtoSchema,
   repositoryId: NonEmptyIdSchema,
   repositorySnapshotId: NonEmptyIdSchema,
   commitSha: Sha1DtoSchema,
@@ -63,26 +72,68 @@ export const GreenfieldSeedEvidenceRefDtoSchema = z.object({
   verificationSummary: z.string().trim().min(1).max(400)
 });
 
-export const EpicCompilationTargetDtoSchema = z.discriminatedUnion('mode', [
-  z.object({
-    mode: z.literal('registered-execution'),
-    targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
-    repositoryId: NonEmptyIdSchema,
-    repositorySlug: z.string().trim().min(1).max(200),
-    branch: z.string().trim().min(1).max(200).optional(),
-    commitSha: Sha1DtoSchema.optional(),
-    repositorySnapshotId: NonEmptyIdSchema.optional(),
-    repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
-    blockingReason: z.string().max(500).optional()
-  }),
-  z.object({
-    mode: z.literal('greenfield-planning-only'),
-    targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
-    prospectiveRepositorySlug: SlugDtoSchema,
-    repositoryId: NonEmptyIdSchema.optional(),
-    seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
-  })
-]);
+export const VerifiedGreenfieldSeedEvidenceRefDtoSchema = GreenfieldSeedEvidenceRefDtoSchema;
+
+export const EpicCompilationTargetDtoSchema = z
+  .discriminatedUnion('mode', [
+    z.object({
+      mode: z.literal('registered-execution'),
+      targetStatus: z.enum(REGISTERED_TARGET_STATUSES),
+      architectureOrigin: z.enum(EPIC_ARCHITECTURE_ORIGINS).optional(),
+      repositoryId: NonEmptyIdSchema,
+      repositorySlug: z.string().trim().min(1).max(200),
+      branch: z.string().trim().min(1).max(200).optional(),
+      commitSha: Sha1DtoSchema.optional(),
+      repositorySnapshotId: NonEmptyIdSchema.optional(),
+      repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
+      verifiedSeedEvidenceRef: VerifiedGreenfieldSeedEvidenceRefDtoSchema.optional(),
+      blockingReason: z.string().max(500).optional()
+    }),
+    z.object({
+      mode: z.literal('greenfield-planning-only'),
+      targetStatus: z.enum(GREENFIELD_TARGET_STATUSES),
+      prospectiveRepositorySlug: SlugDtoSchema,
+      repositoryId: NonEmptyIdSchema.optional(),
+      seedEvidenceRef: GreenfieldSeedEvidenceRefDtoSchema.optional()
+    })
+  ])
+  .superRefine((val, ctx) => {
+    if (val.mode !== 'registered-execution') {
+      return;
+    }
+    if (val.architectureOrigin === 'greenfield-seeded' && !val.verifiedSeedEvidenceRef) {
+      ctx.addIssue({
+        code: z.ZodIssueCode.custom,
+        message:
+          "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
+      });
+    }
+    if (val.architectureOrigin !== 'greenfield-seeded' && val.verifiedSeedEvidenceRef !== undefined) {
+      ctx.addIssue({
+        code: z.ZodIssueCode.custom,
+        message:
+          "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
+      });
+    }
+    if (
+      val.targetStatus === 'pinned-verified' &&
+      val.architectureOrigin === 'greenfield-seeded' &&
+      val.verifiedSeedEvidenceRef
+    ) {
+      if (
+        val.verifiedSeedEvidenceRef.repositoryId !== val.repositoryId ||
+        val.verifiedSeedEvidenceRef.repositorySnapshotId !== val.repositorySnapshotId ||
+        val.verifiedSeedEvidenceRef.commitSha !== val.commitSha ||
+        val.verifiedSeedEvidenceRef.manifestDigest !== val.repositorySnapshotManifestDigest
+      ) {
+        ctx.addIssue({
+          code: z.ZodIssueCode.custom,
+          message:
+            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
+        });
+      }
+    }
+  });
 
 export const EpicDesignBranchConfigDtoSchema = z.object({
   mode: EpicDesignBranchModeSchema,
@@ -520,6 +571,518 @@ export const GetEpicBehavioralSpecResponseDtoSchema = z.object({
   staleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
 });
 
+export const ArchitectureFoundationStatusSchema = z.enum(ARCHITECTURE_FOUNDATION_STATUSES);
+export const ArchitectureFoundationAuthorityClassificationSchema = z.enum(
+  ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS
+);
+export const ArchitectureFoundationPlanningModeSchema = z.enum(
+  ARCHITECTURE_FOUNDATION_PLANNING_MODES
+);
+export const ArchitectureFoundationModelingProfileSchema = z.enum(
+  ARCHITECTURE_FOUNDATION_MODELING_PROFILES
+);
+export const FoundationDomainModelingStyleSchema = z.enum(FOUNDATION_DOMAIN_MODELING_STYLES);
+export const FoundationLayerKindSchema = z.enum(FOUNDATION_LAYER_KINDS);
+
+export const EpicArchitectureFoundationApprovalRecordDtoSchema = z.object({
+  approvedBy: NonEmptyIdSchema,
+  actorType: z.literal('human'),
+  approvedAt: InstantDtoSchema,
+  rationale: z.string().trim().min(1).max(2000),
+  pinnedFoundationContentDigest: Sha256DtoSchema
+});
+
+export const FoundationPinnedTargetContextDtoSchema = z.object({
+  targetMode: z.enum(['registered-execution', 'greenfield-planning-only']),
+  targetStatus: z.enum([...REGISTERED_TARGET_STATUSES, ...GREENFIELD_TARGET_STATUSES]),
+  architectureOrigin: z.enum(['greenfield', ...EPIC_ARCHITECTURE_ORIGINS]),
+  repoEvidenceState: z.enum(['declared-unseeded-empty', 'verified-snapshot']),
+  prospectiveRepositorySlug: SlugDtoSchema.optional(),
+  repositoryId: NonEmptyIdSchema.optional(),
+  repositorySlug: z.string().trim().min(1).max(200).optional(),
+  repositorySnapshotId: NonEmptyIdSchema.optional(),
+  commitSha: Sha1DtoSchema.optional(),
+  repositorySnapshotManifestDigest: Sha256DtoSchema.optional(),
+  seedEvidenceId: NonEmptyIdSchema.optional(),
+  seedEvidenceDigest: Sha256DtoSchema.optional()
+});
+
+export const FoundationPinnedInputsDtoSchema = z.object({
+  policyId: NonEmptyIdSchema,
+  policyRevisionId: NonEmptyIdSchema,
+  policyRevisionNumber: z.number().int().positive(),
+  policyDigest: Sha256DtoSchema,
+  effectivePolicyDigest: Sha256DtoSchema,
+  policyProfileKind: z.enum([
+    'clean-architecture-pragmatic-ddd-modular-monolith',
+    'lightweight-layered',
+    'preserve-existing',
+    'custom'
+  ]),
+  appliedExceptionRefs: z.array(ArchitecturePolicyExceptionRefDtoSchema),
+  approvedBaselineId: NonEmptyIdSchema,
+  approvedBaselineDigest: Sha256DtoSchema,
+  behavioralSpecRevisionId: NonEmptyIdSchema.optional(),
+  behavioralSpecContentDigest: Sha256DtoSchema.optional(),
+  contextManifestId: NonEmptyIdSchema.optional(),
+  contextManifestHash: Sha256DtoSchema.optional(),
+  pinnedSourceRevisions: z.array(PinnedSourceRevisionRefDtoSchema),
+  pinnedDecisionRevisions: z.array(PinnedDecisionRevisionRefDtoSchema),
+  targetContext: FoundationPinnedTargetContextDtoSchema
+});
+
+export const FoundationTechnologyChoiceDtoSchema = z.object({
+  choiceKey: NonEmptyIdSchema,
+  category: z.enum(['language', 'framework', 'storage', 'tooling', 'testing', 'boundary-check']),
+  selection: z.string().min(1).max(500),
+  materiality: z.enum(['material', 'advisory']),
+  alignedWithPolicy: z.boolean(),
+  requiresFounderApproval: z.boolean(),
+  rationale: z.string().min(1).max(2000),
+  policyRuleKeys: z.array(NonEmptyIdSchema)
+});
+
+export const UbiquitousLanguageEntryDtoSchema = z.object({
+  term: z.string().min(1).max(200),
+  definition: z.string().min(1).max(2000),
+  contextKey: NonEmptyIdSchema,
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const BoundedContextSpecDtoSchema = z.object({
+  contextKey: NonEmptyIdSchema,
+  name: z.string().min(1).max(200),
+  responsibility: z.string().min(1).max(2000),
+  ownership: z.string().min(1).max(500),
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const ContextInteractionContractDtoSchema = z.object({
+  contractKey: NonEmptyIdSchema,
+  fromContextKey: NonEmptyIdSchema,
+  toContextKey: NonEmptyIdSchema,
+  mechanism: z.string().min(1).max(300),
+  contractSummary: z.string().min(1).max(2000),
+  allowedByPolicyRuleKeys: z.array(NonEmptyIdSchema),
+  forbiddenCouplings: z.array(z.string().min(1).max(500))
+});
+
+export const DomainEntitySpecDtoSchema = z.object({
+  name: z.string().min(1).max(200),
+  contextKey: NonEmptyIdSchema,
+  responsibility: z.string().min(1).max(2000),
+  keyAttributes: z.array(z.string().min(1).max(200)),
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const DomainValueObjectSpecDtoSchema = z.object({
+  name: z.string().min(1).max(200),
+  contextKey: NonEmptyIdSchema,
+  purpose: z.string().min(1).max(1000),
+  validationRule: z.string().min(1).max(1000)
+});
+
+export const DomainAggregateSpecDtoSchema = z.object({
+  name: z.string().min(1).max(200),
+  contextKey: NonEmptyIdSchema,
+  rootEntity: z.string().min(1).max(200),
+  memberNames: z.array(z.string().min(1).max(200)),
+  transactionBoundary: z.string().min(1).max(1000)
+});
+
+export const DomainInvariantSpecDtoSchema = z.object({
+  invariantId: NonEmptyIdSchema,
+  contextKey: NonEmptyIdSchema,
+  statement: z.string().min(1).max(2000),
+  enforcementPoint: z.string().min(1).max(500),
+  testableCondition: z.string().min(1).max(2000),
+  requirementRevisionIds: z.array(NonEmptyIdSchema)
+});
+
+export const OwnershipAndTransactionBoundarySpecDtoSchema = z.object({
+  boundaryKey: NonEmptyIdSchema,
+  contextKey: NonEmptyIdSchema,
+  owner: z.string().min(1).max(300),
+  transactionScope: z.string().min(1).max(1000),
+  consistencyRule: z.string().min(1).max(1000)
+});
+
+export const DomainModelSpecDtoSchema = z.object({
+  modelingStyle: FoundationDomainModelingStyleSchema,
+  entities: z.array(DomainEntitySpecDtoSchema),
+  valueObjects: z.array(DomainValueObjectSpecDtoSchema),
+  aggregates: z.array(DomainAggregateSpecDtoSchema),
+  invariants: z.array(DomainInvariantSpecDtoSchema),
+  ownershipAndTransactionBoundaries: z.array(OwnershipAndTransactionBoundarySpecDtoSchema)
+});
+
+export const LayerResponsibilitySpecDtoSchema = z.object({
+  layer: FoundationLayerKindSchema,
+  responsibilities: z.array(z.string().min(1).max(500)),
+  allowedDependencies: z.array(FoundationLayerKindSchema),
+  forbiddenDependencies: z.array(FoundationLayerKindSchema)
+});
+
+export const ApplicationPortSpecDtoSchema = z.object({
+  portName: z.string().min(1).max(200),
+  direction: z.enum(['inbound', 'outbound']),
+  contextKey: NonEmptyIdSchema,
+  purpose: z.string().min(1).max(1000)
+});
+
+export const CompositionRootSpecDtoSchema = z.object({
+  rootName: z.string().min(1).max(200),
+  responsibility: z.string().min(1).max(1000),
+  wiredAdapters: z.array(z.string().min(1).max(300))
+});
+
+export const DependencyRestrictionSpecDtoSchema = z.object({
+  restrictionKey: NonEmptyIdSchema,
+  rule: z.string().min(1).max(1000),
+  policyRuleKeys: z.array(NonEmptyIdSchema),
+  deterministicCheckable: z.boolean()
+});
+
+export const LayerArchitectureSpecDtoSchema = z.object({
+  layers: z.array(LayerResponsibilitySpecDtoSchema),
+  applicationPorts: z.array(ApplicationPortSpecDtoSchema),
+  compositionRoots: z.array(CompositionRootSpecDtoSchema),
+  packageModuleDirection: z.object({
+    allowedDirections: z.array(z.string().min(1).max(500)),
+    forbiddenDirections: z.array(z.string().min(1).max(500))
+  }),
+  dependencyRestrictions: z.array(DependencyRestrictionSpecDtoSchema)
+});
+
+export const TestStrategySpecDtoSchema = z.object({
+  unit: z.array(z.string().min(1).max(500)),
+  contract: z.array(z.string().min(1).max(500)),
+  integration: z.array(z.string().min(1).max(500)),
+  boundaryCheck: z.array(z.string().min(1).max(500)),
+  adversarialAndRegression: z.array(z.string().min(1).max(500))
+});
+
+export const AdrDraftSpecDtoSchema = z.object({
+  adrKey: NonEmptyIdSchema,
+  title: z.string().min(1).max(300),
+  status: z.enum(['proposed', 'accepted', 'superseded']),
+  context: z.string().min(1).max(4000),
+  decision: z.string().min(1).max(4000),
+  consequences: z.array(z.string().min(1).max(1000)),
+  materiality: z.enum(['material', 'advisory']),
+  policyRuleKeys: z.array(NonEmptyIdSchema),
+  requirementRevisionIds: z.array(NonEmptyIdSchema),
+  requiresFounderApproval: z.boolean()
+});
+
+export const ObservedRepoFileRefDtoSchema = z.object({
+  snapshotId: NonEmptyIdSchema,
+  commitSha: Sha1DtoSchema,
+  filePath: z.string().min(1).max(500),
+  contentHash: z.string().min(1).max(128).optional()
+});
+
+export const BrownfieldDeltaSpecDtoSchema = z.object({
+  observedSnapshotRef: z.object({
+    repositoryId: NonEmptyIdSchema,
+    repositorySlug: z.string().min(1).max(200),
+    snapshotId: NonEmptyIdSchema,
+    commitSha: Sha1DtoSchema,
+    manifestDigest: Sha256DtoSchema,
+    completeness: z.enum(['complete', 'partial'])
+  }),
+  observedArchitectureSummary: z.string().min(1).max(4000),
+  observedConventions: z.array(
+    z.object({
+      conventionKey: NonEmptyIdSchema,
+      authorityClassification: z.literal('observed-repository-convention'),
+      summary: z.string().min(1).max(2000),
+      observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema)
+    })
+  ),
+  observedRepoRefs: z.array(ObservedRepoFileRefDtoSchema),
+  deltaChanges: z.array(z.string().min(1).max(2000)),
+  policyConflicts: z.array(
+    z.object({
+      conflictKey: NonEmptyIdSchema,
+      policyRuleKey: NonEmptyIdSchema,
+      description: z.string().min(1).max(2000),
+      materiality: z.enum(['material', 'advisory']),
+      resolutionStatus: z.enum(['open', 'resolved-by-exception', 'resolved-by-decision']),
+      linkedDecisionOrExceptionId: NonEmptyIdSchema.optional()
+    })
+  ),
+  unknownEvidenceFlags: z.array(
+    z.object({
+      flagKey: NonEmptyIdSchema,
+      reason: z.string().min(1).max(1000),
+      snapshotCompleteness: z.string().min(1).max(100),
+      missingDetails: z.array(z.string().min(1).max(500))
+    })
+  )
+});
+
+export const BootstrapSpecificationDtoSchema = z.object({
+  applicable: z.boolean(),
+  notApplicableRationale: z.string().min(1).max(1000).optional(),
+  onboardingGuideReference: z.string().min(1).max(500),
+  planningOnlyDisclaimer: z.string().min(1).max(1000),
+  recommendedTooling: z
+    .object({
+      primaryLanguage: z.string().min(1).max(100),
+      packageManagerOrBuildTool: z.string().min(1).max(200),
+      boundaryChecker: z.string().min(1).max(200),
+      linter: z.string().min(1).max(200),
+      typechecker: z.string().min(1).max(200),
+      testRunner: z.string().min(1).max(200),
+      recommendedCommands: z.object({
+        build: z.string().min(1).max(300),
+        lint: z.string().min(1).max(300),
+        typecheck: z.string().min(1).max(300),
+        test: z.string().min(1).max(300),
+        boundaryCheck: z.string().min(1).max(300)
+      }),
+      selectionRationale: z.string().min(1).max(1000)
+    })
+    .optional(),
+  checklistItems: z.array(
+    z.object({
+      stepId: NonEmptyIdSchema,
+      order: z.number().int().positive(),
+      title: z.string().min(1).max(300),
+      instructions: z.string().min(1).max(2000),
+      onboardingGuideSection: z.string().min(1).max(300),
+      verificationExpectation: z.string().min(1).max(1000),
+      executionOwner: z.literal('operator-manual-outside-studio'),
+      executableInSdlcGraph: z.literal(false)
+    })
+  ),
+  evidenceLimitations: z.string().min(1).max(2000)
+});
+
+export const FoundationWorkPlanDtoSchema = z.object({
+  operatorPreAdmissionGate: z.object({
+    checklistStepIds: z.array(NonEmptyIdSchema),
+    executableInSdlcGraph: z.literal(false),
+    note: z.string().min(1).max(1000)
+  }),
+  executableFoundationStories: z.array(
+    z.object({
+      storyKey: NonEmptyIdSchema,
+      title: z.string().min(1).max(300),
+      intent: z.string().min(1).max(2000),
+      boundedContextKey: NonEmptyIdSchema,
+      layerScope: z.array(FoundationLayerKindSchema),
+      prerequisites: z.array(NonEmptyIdSchema),
+      requiredPolicyRuleKeys: z.array(NonEmptyIdSchema),
+      requiredInvariantIds: z.array(NonEmptyIdSchema),
+      acceptanceCriteriaSeeds: z.array(z.string().min(1).max(1000)),
+      postSeedOnly: z.literal(true)
+    })
+  )
+});
+
+export const EpicArchitectureFoundationRevisionDtoSchema = z
+  .object({
+    id: NonEmptyIdSchema,
+    foundationId: NonEmptyIdSchema,
+    productId: NonEmptyIdSchema,
+    initiativeId: NonEmptyIdSchema,
+    candidateId: NonEmptyIdSchema,
+    revisionNumber: z.number().int().positive(),
+    supersedesRevisionId: NonEmptyIdSchema.optional(),
+    supersededByRevisionId: NonEmptyIdSchema.optional(),
+    status: ArchitectureFoundationStatusSchema,
+    authorityClassification: ArchitectureFoundationAuthorityClassificationSchema,
+    planningMode: ArchitectureFoundationPlanningModeSchema,
+    modelingProfile: ArchitectureFoundationModelingProfileSchema,
+    pinnedInputs: FoundationPinnedInputsDtoSchema,
+    rationaleSummary: z.string().min(1).max(4000),
+    modelingSizingRationale: z.string().min(1).max(4000),
+    technologyChoices: z.array(FoundationTechnologyChoiceDtoSchema),
+    ubiquitousLanguage: z.array(UbiquitousLanguageEntryDtoSchema),
+    boundedContexts: z.array(BoundedContextSpecDtoSchema),
+    interactionContracts: z.array(ContextInteractionContractDtoSchema),
+    domainModel: DomainModelSpecDtoSchema,
+    layerArchitecture: LayerArchitectureSpecDtoSchema,
+    testStrategy: TestStrategySpecDtoSchema,
+    adrDrafts: z.array(AdrDraftSpecDtoSchema),
+    brownfieldDelta: BrownfieldDeltaSpecDtoSchema.optional(),
+    bootstrapSpecification: BootstrapSpecificationDtoSchema,
+    foundationWorkPlan: FoundationWorkPlanDtoSchema,
+    staleReasons: z.array(z.string().min(1).max(1000)).optional(),
+    approvalRecord: EpicArchitectureFoundationApprovalRecordDtoSchema.optional(),
+    foundationInputDigest: Sha256DtoSchema,
+    domainModelDigest: Sha256DtoSchema,
+    adrBundleDigest: Sha256DtoSchema,
+    bootstrapSpecDigest: Sha256DtoSchema,
+    foundationContentDigest: Sha256DtoSchema,
+    createdBy: NonEmptyIdSchema,
+    createdAt: InstantDtoSchema
+  })
+  .superRefine((val, ctx) => {
+    if (val.status === 'APPROVED') {
+      if (!val.approvalRecord || val.authorityClassification !== 'founder-approved-foundation') {
+        ctx.addIssue({
+          code: z.ZodIssueCode.custom,
+          message:
+            "APPROVED foundation requires human approvalRecord and 'founder-approved-foundation' authorityClassification"
+        });
+      }
+    } else if (
+      val.status === 'DRAFT' ||
+      val.status === 'PENDING_DECISIONS' ||
+      val.status === 'READY_FOR_APPROVAL'
+    ) {
+      if (val.approvalRecord !== undefined) {
+        ctx.addIssue({
+          code: z.ZodIssueCode.custom,
+          message: `status '${val.status}' must not carry approvalRecord`
+        });
+      }
+    }
+  });
+
+export const ArchitectureFoundationStalenessReportDtoSchema = z.object({
+  isStale: z.boolean(),
+  reasons: z.array(
+    z.object({
+      code: z.enum([
+        'POLICY_REVISION_CHANGED',
+        'POLICY_EXCEPTIONS_CHANGED',
+        'BASELINE_CHANGED',
+        'BEHAVIORAL_SPEC_CHANGED',
+        'REPOSITORY_SNAPSHOT_CHANGED',
+        'SEED_EVIDENCE_CHANGED',
+        'DECISION_REVISIONS_CHANGED'
+      ]),
+      message: z.string().min(1).max(1000),
+      refId: NonEmptyIdSchema.optional()
+    })
+  )
+});
+
+export const ArchitectureFoundationReadinessReportDtoSchema = z.object({
+  isReadyForApproval: z.boolean(),
+  blockers: z.array(z.string().min(1).max(1000))
+});
+
+export const GreenfieldSeedGateOutcomeDtoSchema = z.object({
+  command: z.string().trim().min(1).max(500),
+  passed: z.boolean(),
+  executedAt: InstantDtoSchema,
+  summary: z.string().trim().min(1).max(1000)
+});
+
+export const GreenfieldSeedEvidenceDtoSchema = z.object({
+  id: NonEmptyIdSchema,
+  productId: NonEmptyIdSchema,
+  initiativeId: NonEmptyIdSchema,
+  candidateId: NonEmptyIdSchema,
+  observedFacts: z.object({
+    repositoryId: NonEmptyIdSchema,
+    repositorySlug: z.string().min(1).max(200),
+    repositorySnapshotId: NonEmptyIdSchema,
+    commitSha: Sha1DtoSchema,
+    manifestDigest: Sha256DtoSchema,
+    observedFiles: z.array(z.string().min(1).max(500)),
+    observedLockfilePresent: z.boolean(),
+    observedTestFilePresent: z.boolean(),
+    observedBoundaryConfigPresent: z.boolean()
+  }),
+  gateRunEvidence: z.object({
+    build: GreenfieldSeedGateOutcomeDtoSchema,
+    lint: GreenfieldSeedGateOutcomeDtoSchema,
+    typecheck: GreenfieldSeedGateOutcomeDtoSchema,
+    test: GreenfieldSeedGateOutcomeDtoSchema.extend({
+      executedTestCount: z.number().int().nonnegative()
+    }),
+    boundaryCheck: GreenfieldSeedGateOutcomeDtoSchema,
+    boundaryViolationSmokeTest: z.object({
+      deliberateViolationCommand: z.string().trim().min(1).max(500),
+      deliberateViolationFailedAsExpected: z.boolean(),
+      restoredSeedPassed: z.boolean(),
+      summary: z.string().trim().min(1).max(1000)
+    })
+  }),
+  operatorAttestation: z.object({
+    attestedBy: NonEmptyIdSchema,
+    actorType: z.literal('human'),
+    attestedAt: InstantDtoSchema,
+    ciWorkflowConfigured: z.boolean(),
+    ciRequiredCheckName: z.string().min(1).max(200),
+    branchProtectionConfigured: z.boolean(),
+    requiredSdlcLabelsPresent: z.boolean(),
+    cleanWorkingTreeVerified: z.boolean(),
+    repositoryRegisteredInSdlc: z.boolean(),
+    notes: z.string().max(1000).optional()
+  }),
+  evidenceLimitations: z.string().min(1).max(2000),
+  seedEvidenceDigest: Sha256DtoSchema,
+  recordedAt: InstantDtoSchema
+});
+
+export const CompileEpicArchitectureFoundationRequestDtoSchema = z.object({
+  forceRecompile: z.boolean().optional()
+});
+
+export const CompileEpicArchitectureFoundationResponseDtoSchema = z.object({
+  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
+  readiness: ArchitectureFoundationReadinessReportDtoSchema,
+  staleness: ArchitectureFoundationStalenessReportDtoSchema,
+  reusedExisting: z.boolean(),
+  newFindingsCount: z.number().int().nonnegative(),
+  newProposalsCount: z.number().int().nonnegative()
+});
+
+export const ApproveEpicArchitectureFoundationRequestDtoSchema = z.object({
+  rationale: z.string().trim().min(1).max(2000)
+});
+
+export const ApproveEpicArchitectureFoundationResponseDtoSchema = z.object({
+  foundationRevision: EpicArchitectureFoundationRevisionDtoSchema,
+  readiness: ArchitectureFoundationReadinessReportDtoSchema,
+  staleness: ArchitectureFoundationStalenessReportDtoSchema,
+  candidate: EpicCompilationCandidateDtoSchema.optional()
+});
+
+export const GetEpicArchitectureFoundationResponseDtoSchema = z.object({
+  latestRevision: EpicArchitectureFoundationRevisionDtoSchema.optional(),
+  revisions: z.array(EpicArchitectureFoundationRevisionDtoSchema),
+  readiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
+  staleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
+  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
+});
+
+export const ArchitectureFoundationExportBundleDtoSchema = z.object({
+  isPlanningOnly: z.boolean(),
+  watermark: z.string().min(1),
+  files: z.array(
+    z.object({
+      path: z.string().min(1),
+      content: z.string()
+    })
+  )
+});
+
+export const RecordGreenfieldSeedEvidenceRequestDtoSchema = z.object({
+  repositoryId: NonEmptyIdSchema,
+  gateRunEvidence: GreenfieldSeedEvidenceDtoSchema.shape.gateRunEvidence,
+  ciWorkflowConfigured: z.boolean(),
+  ciRequiredCheckName: z.string().trim().min(1).max(200),
+  branchProtectionConfigured: z.boolean(),
+  requiredSdlcLabelsPresent: z.boolean(),
+  cleanWorkingTreeVerified: z.boolean(),
+  repositoryRegisteredInSdlc: z.boolean(),
+  notes: z.string().trim().max(1000).optional(),
+  evidenceLimitations: z.string().trim().min(1).max(2000).optional()
+});
+
+export const RecordGreenfieldSeedEvidenceResponseDtoSchema = z.object({
+  seedEvidence: GreenfieldSeedEvidenceDtoSchema,
+  candidate: EpicCompilationCandidateDtoSchema
+});
+
 export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
   candidate: EpicCompilationCandidateDtoSchema,
   job: BackgroundJobDtoSchema,
@@ -527,5 +1090,9 @@ export const EpicCompilationCandidateDetailResponseDtoSchema = z.object({
   invalidatedStages: z.array(EpicCompilationStageKeySchema).optional(),
   latestBehavioralSpec: EpicBehavioralSpecRevisionDtoSchema.optional(),
   behavioralSpecReadiness: EpicBehavioralSpecReadinessReportDtoSchema.optional(),
-  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional()
+  behavioralSpecStaleness: EpicBehavioralSpecStalenessReportDtoSchema.optional(),
+  latestArchitectureFoundation: EpicArchitectureFoundationRevisionDtoSchema.optional(),
+  architectureFoundationReadiness: ArchitectureFoundationReadinessReportDtoSchema.optional(),
+  architectureFoundationStaleness: ArchitectureFoundationStalenessReportDtoSchema.optional(),
+  latestSeedEvidence: GreenfieldSeedEvidenceDtoSchema.optional()
 });
diff --git a/packages/contracts/src/http/errors.ts b/packages/contracts/src/http/errors.ts
index 40d2676..46092e6 100644
--- a/packages/contracts/src/http/errors.ts
+++ b/packages/contracts/src/http/errors.ts
@@ -152,6 +152,11 @@ export const API_ERROR_CODES = [
   'EPIC_BEHAVIORAL_SPEC_VALIDATION_ERROR',
   'EPIC_BEHAVIORAL_SPEC_APPROVAL_BLOCKED',
   'EPIC_BEHAVIORAL_SPEC_AUTHORITY_VIOLATION',
+  'EPIC_ARCHITECTURE_FOUNDATION_NOT_FOUND',
+  'EPIC_ARCHITECTURE_FOUNDATION_VALIDATION_ERROR',
+  'EPIC_ARCHITECTURE_FOUNDATION_APPROVAL_BLOCKED',
+  'EPIC_ARCHITECTURE_FOUNDATION_AUTHORITY_VIOLATION',
+  'INVALID_GREENFIELD_SEED_EVIDENCE',
   'ARCHITECTURE_POLICY_NOT_FOUND',
   'ARCHITECTURE_POLICY_REVISION_NOT_FOUND',
   'ARCHITECTURE_POLICY_EXCEPTION_NOT_FOUND',
diff --git a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
index 1d5f087..6224bd8 100644
--- a/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
+++ b/packages/domain/src/epic-compilation/EpicCompilationReadiness.ts
@@ -33,7 +33,12 @@ export const EPIC_COMPILATION_BLOCKER_CODES = [
   'STALE_ARCHITECTURE_POLICY',
   'ARCHITECTURE_POLICY_CONFLICT',
   'INVALID_OR_STALE_POLICY_EXCEPTION',
-  'INAPPLICABLE_ARCHITECTURE_POLICY'
+  'INAPPLICABLE_ARCHITECTURE_POLICY',
+  'ARCHITECTURE_FOUNDATION_MISSING',
+  'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
+  'ARCHITECTURE_FOUNDATION_STALE',
+  'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
+  'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
 ] as const;
 export type EpicCompilationBlockerCode = (typeof EPIC_COMPILATION_BLOCKER_CODES)[number];
 
@@ -93,6 +98,19 @@ export interface EvaluateEpicCompilationReadinessInput {
     readonly exceptionMessages?: readonly string[];
     readonly inapplicableMessages?: readonly string[];
   };
+  readonly architectureFoundationState?: {
+    readonly exists: boolean;
+    readonly isApproved: boolean;
+    readonly isStale: boolean;
+    readonly staleReasons?: readonly string[];
+    readonly openConflictsCount?: number;
+    readonly readinessBlockerMessages?: readonly string[];
+  };
+  readonly greenfieldSeedState?: {
+    readonly required: boolean;
+    readonly isVerified: boolean;
+    readonly reason?: string;
+  };
   readonly evaluatedAt: Instant;
 }
 
@@ -195,6 +213,7 @@ export function evaluateEpicCompilationReadiness(
       } else if (
         live.refreshStatus === 'STALE' ||
         live.latestSnapshotId !== target.repositorySnapshotId ||
+        (live.latestCommitSha && live.latestCommitSha !== target.commitSha) ||
         (live.lastObservedCommitSha && live.lastObservedCommitSha !== target.commitSha)
       ) {
         blockers.push(
@@ -397,8 +416,69 @@ export function evaluateEpicCompilationReadiness(
     }
   }
 
+  // 9. Architecture foundation specification readiness & staleness
+  if (input.architectureFoundationState) {
+    const foundationState = input.architectureFoundationState;
+    if (!foundationState.exists) {
+      blockers.push(
+        Object.freeze({
+          code: 'ARCHITECTURE_FOUNDATION_MISSING',
+          message: 'Architecture foundation specification has not been compiled'
+        })
+      );
+    } else {
+      if (foundationState.isStale) {
+        blockers.push(
+          Object.freeze({
+            code: 'ARCHITECTURE_FOUNDATION_STALE',
+            message:
+              foundationState.staleReasons && foundationState.staleReasons.length > 0
+                ? `Architecture foundation is stale: ${foundationState.staleReasons.join('; ')}`
+                : 'Architecture foundation is stale and requires recompilation'
+          })
+        );
+      }
+      if ((foundationState.openConflictsCount ?? 0) > 0) {
+        blockers.push(
+          Object.freeze({
+            code: 'ARCHITECTURE_FOUNDATION_UNRESOLVED_CONFLICTS',
+            message: `Architecture foundation has ${foundationState.openConflictsCount} unresolved material conflict(s)`
+          })
+        );
+      }
+      if (!foundationState.isApproved) {
+        const detail =
+          foundationState.readinessBlockerMessages &&
+          foundationState.readinessBlockerMessages.length > 0
+            ? `: ${foundationState.readinessBlockerMessages.join('; ')}`
+            : '';
+        blockers.push(
+          Object.freeze({
+            code: 'ARCHITECTURE_FOUNDATION_NOT_APPROVED',
+            message: `Architecture foundation specification is not approved${detail}`
+          })
+        );
+      }
+    }
+  }
+
+  // 10. Greenfield seed evidence verification for seeded targets
+  if (input.greenfieldSeedState?.required && !input.greenfieldSeedState.isVerified) {
+    blockers.push(
+      Object.freeze({
+        code: 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED',
+        message:
+          input.greenfieldSeedState.reason ??
+          'Greenfield repository seed evidence is missing, stale, or unverified'
+      })
+    );
+  }
+
   for (const b of blockers) {
-    if (b.code !== 'UNSEEDED_GREENFIELD_TARGET') {
+    if (
+      b.code !== 'UNSEEDED_GREENFIELD_TARGET' &&
+      b.code !== 'GREENFIELD_SEED_EVIDENCE_UNVERIFIED'
+    ) {
       hasNonGreenfieldHardBlocker = true;
       break;
     }
diff --git a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
index df9cf9a..2c6a46c 100644
--- a/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
+++ b/packages/domain/src/epic-compilation/EpicCompilationTarget.ts
@@ -4,6 +4,9 @@ import type { RegisteredRepositoryId, RepositorySnapshotId } from '../product/id
 import { createRegisteredRepositoryId, createRepositorySnapshotId } from '../product/ids.js';
 import type { RegisteredRepository } from '../product/RegisteredRepository.js';
 import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
+import type { ArchitectureTargetMode } from '../architecture-policy/ArchitecturePolicy.js';
+import type { GreenfieldSeedEvidenceId } from './ids.js';
+import { createGreenfieldSeedEvidenceId } from './ids.js';
 import { InvalidEpicCompilationTargetError } from './errors.js';
 
 const SHA1_40_REGEX = /^[0-9a-f]{40}$/;
@@ -30,7 +33,24 @@ export const GREENFIELD_TARGET_STATUSES = [
 ] as const;
 export type GreenfieldTargetStatus = (typeof GREENFIELD_TARGET_STATUSES)[number];
 
+export const EPIC_ARCHITECTURE_ORIGINS = ['brownfield', 'greenfield-seeded'] as const;
+export type EpicArchitectureOrigin = (typeof EPIC_ARCHITECTURE_ORIGINS)[number];
+
 export interface GreenfieldSeedEvidenceRef {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
+  readonly seedEvidenceDigest: string;
+  readonly repositoryId: RegisteredRepositoryId;
+  readonly repositorySnapshotId: RepositorySnapshotId;
+  readonly commitSha: string;
+  readonly manifestDigest: string;
+  readonly attestedBy: ActorId;
+  readonly attestedAt: Instant;
+  readonly verificationSummary: string;
+}
+
+export interface VerifiedGreenfieldSeedEvidenceRef {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId;
+  readonly seedEvidenceDigest: string;
   readonly repositoryId: RegisteredRepositoryId;
   readonly repositorySnapshotId: RepositorySnapshotId;
   readonly commitSha: string;
@@ -43,12 +63,14 @@ export interface GreenfieldSeedEvidenceRef {
 export type RegisteredExecutionTarget = {
   readonly mode: 'registered-execution';
   readonly targetStatus: RegisteredTargetStatus;
+  readonly architectureOrigin?: EpicArchitectureOrigin;
   readonly repositoryId: RegisteredRepositoryId;
   readonly repositorySlug: string;
   readonly branch?: string;
   readonly commitSha?: string;
   readonly repositorySnapshotId?: RepositorySnapshotId;
   readonly repositorySnapshotManifestDigest?: string;
+  readonly verifiedSeedEvidenceRef?: VerifiedGreenfieldSeedEvidenceRef;
   readonly blockingReason?: string;
 };
 
@@ -91,6 +113,8 @@ export function validateProspectiveRepositorySlug(slug: string): string {
 }
 
 export function createGreenfieldSeedEvidenceRef(input: {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
+  readonly seedEvidenceDigest: string;
   readonly repositoryId: RegisteredRepositoryId | string;
   readonly repositorySnapshotId: RepositorySnapshotId | string;
   readonly commitSha: string;
@@ -111,6 +135,11 @@ export function createGreenfieldSeedEvidenceRef(input: {
     );
   }
   return Object.freeze({
+    seedEvidenceId: createGreenfieldSeedEvidenceId(input.seedEvidenceId),
+    seedEvidenceDigest: assertSha256(
+      input.seedEvidenceDigest,
+      'seedEvidenceRef.seedEvidenceDigest'
+    ),
     repositoryId: createRegisteredRepositoryId(input.repositoryId),
     repositorySnapshotId: createRepositorySnapshotId(input.repositorySnapshotId),
     commitSha: assertSha1(input.commitSha, 'seedEvidenceRef.commitSha'),
@@ -121,6 +150,32 @@ export function createGreenfieldSeedEvidenceRef(input: {
   });
 }
 
+export function createVerifiedGreenfieldSeedEvidenceRef(input: {
+  readonly seedEvidenceId: GreenfieldSeedEvidenceId | string;
+  readonly seedEvidenceDigest: string;
+  readonly repositoryId: RegisteredRepositoryId | string;
+  readonly repositorySnapshotId: RepositorySnapshotId | string;
+  readonly commitSha: string;
+  readonly manifestDigest: string;
+  readonly attestedBy: ActorId | string;
+  readonly attestedAt: Instant;
+  readonly verificationSummary: string;
+}): VerifiedGreenfieldSeedEvidenceRef {
+  return createGreenfieldSeedEvidenceRef(input);
+}
+
+/**
+ * Returns the architecture target mode ('greenfield' | 'brownfield') for policy
+ * applicability and planning mode selection, preserving 'greenfield' across
+ * transition from planning-only to greenfield-seeded registered execution.
+ */
+export function getTargetArchitectureMode(target: EpicCompilationTarget): ArchitectureTargetMode {
+  if (target.mode === 'greenfield-planning-only') {
+    return 'greenfield';
+  }
+  return target.architectureOrigin === 'greenfield-seeded' ? 'greenfield' : 'brownfield';
+}
+
 /**
  * Validates and freezes an EpicCompilationTarget, enforcing strict separation
  * between registered execution targets and greenfield planning-only targets.
@@ -133,6 +188,31 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
       throw new InvalidEpicCompilationTargetError('repositorySlug must be non-empty');
     }
 
+    const architectureOrigin = target.architectureOrigin;
+    if (
+      architectureOrigin !== undefined &&
+      !EPIC_ARCHITECTURE_ORIGINS.includes(architectureOrigin)
+    ) {
+      throw new InvalidEpicCompilationTargetError(
+        `Invalid architectureOrigin '${String(architectureOrigin)}'`
+      );
+    }
+
+    if (architectureOrigin === 'greenfield-seeded' && !target.verifiedSeedEvidenceRef) {
+      throw new InvalidEpicCompilationTargetError(
+        "registered-execution target with architectureOrigin 'greenfield-seeded' requires verifiedSeedEvidenceRef"
+      );
+    }
+    if (architectureOrigin !== 'greenfield-seeded' && target.verifiedSeedEvidenceRef !== undefined) {
+      throw new InvalidEpicCompilationTargetError(
+        "registered-execution target without architectureOrigin 'greenfield-seeded' must not carry verifiedSeedEvidenceRef"
+      );
+    }
+
+    const verifiedSeedEvidenceRef = target.verifiedSeedEvidenceRef
+      ? createVerifiedGreenfieldSeedEvidenceRef(target.verifiedSeedEvidenceRef)
+      : undefined;
+
     if (target.targetStatus === 'pinned-verified') {
       if (
         !target.commitSha ||
@@ -143,24 +223,44 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
           'pinned-verified registered-execution target requires commitSha, repositorySnapshotId, and repositorySnapshotManifestDigest'
         );
       }
+      const commitSha = assertSha1(target.commitSha, 'commitSha');
+      const repositorySnapshotId = createRepositorySnapshotId(target.repositorySnapshotId);
+      const repositorySnapshotManifestDigest = assertSha256(
+        target.repositorySnapshotManifestDigest,
+        'repositorySnapshotManifestDigest'
+      );
+
+      if (verifiedSeedEvidenceRef) {
+        if (
+          verifiedSeedEvidenceRef.repositoryId !== repositoryId ||
+          verifiedSeedEvidenceRef.repositorySnapshotId !== repositorySnapshotId ||
+          verifiedSeedEvidenceRef.commitSha !== commitSha ||
+          verifiedSeedEvidenceRef.manifestDigest !== repositorySnapshotManifestDigest
+        ) {
+          throw new InvalidEpicCompilationTargetError(
+            'verifiedSeedEvidenceRef must match pinned-verified target repositoryId, repositorySnapshotId, commitSha, and repositorySnapshotManifestDigest'
+          );
+        }
+      }
+
       return Object.freeze({
         mode: 'registered-execution',
         targetStatus: 'pinned-verified',
+        ...(architectureOrigin ? { architectureOrigin } : {}),
         repositoryId,
         repositorySlug,
         ...(target.branch ? { branch: target.branch.trim() } : {}),
-        commitSha: assertSha1(target.commitSha, 'commitSha'),
-        repositorySnapshotId: createRepositorySnapshotId(target.repositorySnapshotId),
-        repositorySnapshotManifestDigest: assertSha256(
-          target.repositorySnapshotManifestDigest,
-          'repositorySnapshotManifestDigest'
-        )
+        commitSha,
+        repositorySnapshotId,
+        repositorySnapshotManifestDigest,
+        ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {})
       });
     }
 
     return Object.freeze({
       mode: 'registered-execution',
       targetStatus: target.targetStatus,
+      ...(architectureOrigin ? { architectureOrigin } : {}),
       repositoryId,
       repositorySlug,
       ...(target.branch ? { branch: target.branch.trim() } : {}),
@@ -176,6 +276,7 @@ export function createEpicCompilationTarget(target: EpicCompilationTarget): Epic
             )
           }
         : {}),
+      ...(verifiedSeedEvidenceRef ? { verifiedSeedEvidenceRef } : {}),
       ...(target.blockingReason ? { blockingReason: target.blockingReason.trim() } : {})
     });
   }
diff --git a/packages/domain/src/epic-compilation/errors.ts b/packages/domain/src/epic-compilation/errors.ts
index 69478b0..3664d8f 100644
--- a/packages/domain/src/epic-compilation/errors.ts
+++ b/packages/domain/src/epic-compilation/errors.ts
@@ -71,3 +71,44 @@ export class EpicBehavioralSpecAuthorityViolationError extends DomainError {
     super(message);
   }
 }
+
+export class EpicArchitectureFoundationNotFoundError extends DomainError {
+  constructor(
+    public readonly identifier: string,
+    public readonly productId?: string
+  ) {
+    super(
+      `Epic architecture foundation '${identifier}' not found` +
+        (productId ? ` in product '${productId}'` : '')
+    );
+  }
+}
+
+export class EpicArchitectureFoundationValidationError extends DomainError {
+  constructor(message: string) {
+    super(message);
+  }
+}
+
+export class EpicArchitectureFoundationApprovalBlockedError extends DomainError {
+  constructor(
+    public readonly foundationRevisionId: string,
+    public readonly reasons: readonly string[]
+  ) {
+    super(
+      `Epic architecture foundation '${foundationRevisionId}' cannot be approved: ${reasons.join('; ')}`
+    );
+  }
+}
+
+export class EpicArchitectureFoundationAuthorityViolationError extends DomainError {
+  constructor(message: string) {
+    super(message);
+  }
+}
+
+export class InvalidGreenfieldSeedEvidenceError extends DomainError {
+  constructor(message: string) {
+    super(message);
+  }
+}
diff --git a/packages/domain/src/epic-compilation/ids.ts b/packages/domain/src/epic-compilation/ids.ts
index b510190..a2a4f69 100644
--- a/packages/domain/src/epic-compilation/ids.ts
+++ b/packages/domain/src/epic-compilation/ids.ts
@@ -12,6 +12,15 @@ export type EpicBehavioralSpecId = string & {
 export type EpicBehavioralSpecRevisionId = string & {
   readonly __brand: 'EpicBehavioralSpecRevisionId';
 };
+export type EpicArchitectureFoundationId = string & {
+  readonly __brand: 'EpicArchitectureFoundationId';
+};
+export type EpicArchitectureFoundationRevisionId = string & {
+  readonly __brand: 'EpicArchitectureFoundationRevisionId';
+};
+export type GreenfieldSeedEvidenceId = string & {
+  readonly __brand: 'GreenfieldSeedEvidenceId';
+};
 
 // eslint-disable-next-line no-control-regex
 const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
@@ -51,3 +60,26 @@ export function createEpicBehavioralSpecRevisionId(value: string): EpicBehaviora
     'EpicBehavioralSpecRevisionId'
   ) as EpicBehavioralSpecRevisionId;
 }
+
+export function createEpicArchitectureFoundationId(value: string): EpicArchitectureFoundationId {
+  return assertValidEpicCompilationId(
+    value,
+    'EpicArchitectureFoundationId'
+  ) as EpicArchitectureFoundationId;
+}
+
+export function createEpicArchitectureFoundationRevisionId(
+  value: string
+): EpicArchitectureFoundationRevisionId {
+  return assertValidEpicCompilationId(
+    value,
+    'EpicArchitectureFoundationRevisionId'
+  ) as EpicArchitectureFoundationRevisionId;
+}
+
+export function createGreenfieldSeedEvidenceId(value: string): GreenfieldSeedEvidenceId {
+  return assertValidEpicCompilationId(
+    value,
+    'GreenfieldSeedEvidenceId'
+  ) as GreenfieldSeedEvidenceId;
+}
diff --git a/packages/domain/src/epic-compilation/index.ts b/packages/domain/src/epic-compilation/index.ts
index 17dbbfc..9e47518 100644
--- a/packages/domain/src/epic-compilation/index.ts
+++ b/packages/domain/src/epic-compilation/index.ts
@@ -6,3 +6,6 @@ export * from './EpicCompilationCandidate.js';
 export * from './EpicCompilationReadiness.js';
 export * from './EpicBehavioralSpec.js';
 export * from './EpicBehavioralSpecValidator.js';
+export * from './EpicArchitectureFoundation.js';
+export * from './EpicArchitectureFoundationValidator.js';
+export * from './EpicArchitectureFoundationMarkdown.js';
diff --git a/packages/domain/src/jobs/BackgroundJob.ts b/packages/domain/src/jobs/BackgroundJob.ts
index 4b7ef1d..e6f1f65 100644
--- a/packages/domain/src/jobs/BackgroundJob.ts
+++ b/packages/domain/src/jobs/BackgroundJob.ts
@@ -79,7 +79,9 @@ export const JOB_RESULT_REFERENCE_KINDS = [
   'clarification-proposal',
   'epic-compilation-candidate',
   'epic-stage-output',
-  'epic-behavioral-spec'
+  'epic-behavioral-spec',
+  'epic-architecture-foundation',
+  'greenfield-seed-evidence'
 ] as const;
 export type JobResultReferenceKind = (typeof JOB_RESULT_REFERENCE_KINDS)[number];
 
diff --git a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
index 110a520..645dd6a 100644
--- a/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
+++ b/packages/domain/test/unit/epic-compilation/EpicCompilation.test.ts
@@ -68,6 +68,8 @@ describe('BackgroundJob waiting lifecycle extensions', () => {
 describe('EpicCompilationTarget greenfield vs brownfield invariants', () => {
   it('rejects fabricated seedEvidenceRef on unseeded greenfield targets', () => {
     const seedRef = createGreenfieldSeedEvidenceRef({
+      seedEvidenceId: 'gfseed-1',
+      seedEvidenceDigest: 'c'.repeat(64),
       repositoryId: 'repo-1',
       repositorySnapshotId: 'snap-1',
       commitSha: SHA1_A,
```

## REQUIRED OUTPUT CONTRACT

All string values in the JSON output must be valid JSON string literals. If evidence, rationale, summary, or other freeform text (including embedded Markdown such as design_md/plan_md) quotes a code identifier, file path, backslash-containing path, or literal string, escape every `"` as `\"` and every backslash as `\\` inside that value. Do not emit a raw, unescaped `"` or `\` inside a JSON string.

You MUST write your review directly to `./follow-up-review-result.json`.
Writing your verdict or evaluations as markdown prose, stdout output, or conversational summaries CANNOT replace `./follow-up-review-result.json`. If `./follow-up-review-result.json` is missing or fails JSON/schema validation, this phase fails contract validation.

### Allowed Verdict Values
The `verdict` field must be exactly one of the following accepted enum literals:
- `APPROVE`
- `REQUEST_CHANGES`
- `approve`
- `request_changes`
- `PASS`
- `FAIL`
- `pass`
- `fail`

CRITICAL: The literal `"APPROVED"` is NOT valid and will cause schema validation rejection. You must use `"APPROVE"` (or `"REQUEST_CHANGES"`).

### JSON Schema & Field Requirements
Write valid JSON to `./follow-up-review-result.json` matching the schema:
- `verdict` (string, required): Exactly one of the accepted enum literals above (`"APPROVE"` or `"REQUEST_CHANGES"`).
- `evaluations` (array of objects, default: `[]`):
  For each finding in the ledger:
  - `finding_id` (string, required, non-empty): Exact finding ID from the ledger.
  - `resolved` (boolean, required): `true` if verified resolved, `false` otherwise.
  - `evidence` (string, required, non-empty): Concrete file:line citations and verification evidence.
  - `rationale` (string, optional): Context or explanation for the evaluation.
- `new_findings` (array of objects, optional, default: `[]`): Any new defects or regressions discovered.
- `summary` (string, optional): High-level summary of the follow-up review.
- `review_md` (string, optional): Markdown-formatted review notes.

```json
{
  "verdict": "APPROVE",
  "evaluations": [
    {
      "finding_id": "Finding ID from ledger",
      "resolved": true,
      "evidence": "Evidence citing exact file:line showing resolution",
      "rationale": "Optional explanation"
    }
  ],
  "new_findings": [
    {
      "severity": "critical",
      "files": ["path/to/file.ts"],
      "evidence": "Concrete evidence",
      "rationale": "Why this matters",
      "minimal_correction": "Smallest correction",
      "blocking": true
    }
  ],
  "summary": "Summary of follow-up review."
}
```

## TASK

Perform a focused follow-up review grounded in the issue, acceptance criteria, design, accumulated finding ledger, and diffs above.

Your responsibilities:

1. **Evaluate Prior Findings**:
   - For every unresolved finding in the accumulated finding ledger, evaluate whether it is now `resolved: true` or `resolved: false`.
   - Do not evaluate resolution solely from the fix diff or from new/changed tests near the finding's originally cited files. A fix diff shows what changed; it does not show what the finding actually required to be true. Independently trace the finding's full causal chain — from the root symptom described in its `rationale` through to the actual runtime behavior it concerns — even when that chain passes through files the fix diff did not touch.
   - When proving a prior finding resolved, trace that finding through any authoritative production artifacts (e.g. repository-owned runtime configuration, templates, profiles, schemas, workflows, migrations, contracts) that materially participate in its causal chain. Inspect only the production artifacts materially required by those causal chains to keep the follow-up review focused.
   - Synthetic tests or constructed fixtures are supporting evidence only and cannot establish resolution when they materially differ from authoritative production artifacts or construct configurations absent from production.
   - A finding is not resolved merely because validation now accepts the input, a type now allows the field, or a new test asserts an intermediate value (e.g. a value is recorded in an output object). Confirm the underlying guarantee stated in the finding's rationale actually holds at the point where it matters (e.g. if the finding is about a value being _used_, not just accepted or recorded, verify the code path that consumes it was actually changed).
   - A finding resolution is not correct if it merely changes the failure mode or converts one failure into an unavoidable downstream failure, leaving the supported production configuration internally unsatisfiable. Confirm that at least one valid end-to-end success path exists under the actual supported production configuration for the corrected behavior.
   - For capability-dependent behavior touched by the finding, confirm consistency among declared capabilities, validation rules, runtime behavior, and output/provenance contracts when materially relevant.
   - **External Authority vs. Check Manipulation (Anti-Goodhart)**:
     - Distinguish "the code/data was changed to make the check pass" from "the underlying real-world condition was verified or established".
     - For any finding whose blocking condition traces to an external authority (legal sign-off, commercial licensing review, physical hardware/certification, human operator action) rather than a code defect: automated code changes or self-authored metadata changes CANNOT resolve the finding.
     - A finding is NOT resolved if the fixer modified production compliance registries, license registries, security exception lists, or governance metadata (e.g. flipping `review_required` or `blocked` to `approved` with self-authored notes or without external authority). Such modifications constitute fabricated compliance data rather than genuine resolution.
     - If the fix diff alters production governance/licensing registries without external authority, or weakens fail-closed compliance gates to make a test pass:
       - Mark the prior finding `resolved: false`.
       - Flag a NEW critical/high-severity blocking finding citing compliance data fabrication or weakening fail-closed policy.
       - Set verdict to `REQUEST_CHANGES`.
   - Cite the exact file/line(s) that establish the full chain is closed — not just the file/line(s) the fix diff touched — as your evidence.
2. **Detect Material Regressions or Exposed Gaps**:
   - Verify that the fix did not introduce material regressions, expose new gaps violating the issue's requirements or Acceptance Criteria, or leave the supported production configuration in an unsatisfiable state.
   - Do not turn follow-up review into an unrestricted second whole-change review; keep new discoveries anchored to the fix and the requirements.
   - Do not manufacture findings or raise unrelated stylistic preferences.
3. **Verdict**:
   - `APPROVE` if all previous blocking findings are resolved and no new blocking defects exist.
   - `REQUEST_CHANGES` if any finding remains unresolved or a new material defect was introduced.

### Workspace Bookkeeping (Do Not Flag)

If you inspect `git status` or the worktree directly, you will see untracked files. The orchestrator pipeline itself writes and reads its own bookkeeping files across phases; the exact ones currently present are listed below.

(none currently untracked in this worktree)

This exemption is narrow: it applies only to the exact untracked paths listed, as they exist right now. It does not extend to tracked files (even ones with the same name), to any content or behavior change in the branch diff, or to `.gitignore`/`.prettierignore` modifications — an implementation change that widens an ignore file to hide unrelated untracked output is still a real finding and must be evaluated normally. A prior finding about scope/hygiene is resolved on this basis only when its own cited evidence was solely the presence of these exact listed paths.

## CRITICAL RULES

- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-182`.
- Do not re-run the full build/test suite (deterministic `validate` evidence is already provided above).
- Do not switch git branches.
- Do not ask questions.
- You MUST call your file-writing tool to create `./follow-up-review-result.json` before finishing your final response.
- Markdown prose, stdout output, or comments cannot substitute for `./follow-up-review-result.json`.
- If `./follow-up-review-result.json` already exists and needs revision (e.g. a second pass over your own review found something new), rewrite the entire file from scratch. Do not patch/diff-edit it — context-based patch tools are unreliable against large JSON arrays, since they require reproducing exact surrounding text; a failed or partial patch application can silently corrupt the file.


## CORRECTION REQUIRED (Attempt 2 of 2)

Your previous review attempt failed contract validation:
- **Failure category:** schema_violation
- **Required artifact path:** ./follow-up-review-result.json
- **Diagnostic detail:**
```
[
  {
    "expected": "'APPROVE' | 'REQUEST_CHANGES' | 'approve' | 'request_changes' | 'PASS' | 'FAIL' | 'pass' | 'fail'",
    "received": "undefined",
    "code": "invalid_type",
    "path": [
      "verdict"
    ],
    "message": "Required"
  }
]
```

### Allowed Verdict Values
The `verdict` field must be exactly one of the following accepted enum literals:
- `APPROVE`
- `REQUEST_CHANGES`
- `approve`
- `request_changes`
- `PASS`
- `FAIL`
- `pass`
- `fail`

### Schema Requirements for ./follow-up-review-result.json
You must write a complete, valid JSON artifact directly to ./follow-up-review-result.json. Markdown prose, stdout output, or summary comments cannot substitute for this required JSON file. Inspect the supplied review evidence and produce a complete JSON result.

Field requirements:
- `verdict` (string, required): Exactly one of the accepted enum literals listed above.
- `evaluations` (array of objects, default: `[]`):
  Each evaluation entry must contain:
  - `finding_id` (string, required, non-empty): ID of the evaluated finding from the ledger.
  - `resolved` (boolean, required): `true` if verified resolved, `false` otherwise.
  - `evidence` (string, required, non-empty): Concrete evidence verifying resolution or explaining non-resolution.
  - `rationale` (string, optional): Additional context or reasoning.
- `new_findings` (array of objects, optional, default: `[]`): New findings or regressions detected.
- `summary` (string, optional): High-level review summary.
- `review_md` (string, optional): Optional markdown review notes.

Inspect the supplied review evidence and write the complete JSON result to ./follow-up-review-result.json before completing.
