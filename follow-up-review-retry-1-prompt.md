You are performing a follow-up review of code changes made in response to earlier review findings.

> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-144` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.
>
> **EXACT TOP-LEVEL JSON KEYS REQUIRED:** `{ "verdict": "APPROVE" | "REQUEST_CHANGES", "evaluations": [{ "finding_id": "<exact ledger id>", "resolved": true | false, "evidence": "<file:line citations>", "rationale": "..." }], "new_findings": [], "summary": "..." }`. Use `"evaluations"` with `"finding_id"` and boolean `"resolved"` (do NOT use `"resolved_findings"` or `"unresolved_findings"`). See `REQUIRED OUTPUT CONTRACT` below for the full schema.

## CONTEXT

## WORKSPACE CONSTRAINTS

Your working directory is a dedicated git worktree with the repository's complete history. Run all commands from it. Do NOT cd to or read paths outside this directory — external-directory access is automatically rejected. git log, git diff, etc. work here directly.

.ai-orchestrator.local.json, if one exists, lives only in the main checkout and is intentionally not copied into your worktree — it is operator-machine-specific and not part of your task. Do not search for it or read it outside this directory. Reason about configuration using only .ai-orchestrator.json in your own working directory; treat it as the effective config for your task.

Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-144
Issue number: 144

Issue description & acceptance criteria:
# Founder MVP 5.6 — Rich acceptance criteria and executable dependency graph

## Objective

Make every story self-contained, objectively verifiable and correctly ordered.

## Depends On

- #143

## Context and scope

Extend existing Story/StoryRecord, Gherkin validation, BuildStoryDependencyGraphUseCase, UpdateStoryDependenciesUseCase, readiness/coverage to include objective, scope/exclusions, business rules/NFRs, shared contract inputs/outputs, explicit testable AC, applicable negative/failure cases and direct prerequisite IDs with rationale. Distinguish references from normative text; stable topological order, no artificial chaining or parent tracker dependencies.

## Architecture constraints

Reuse existing Clean Architecture, generation ports, durable jobs, immutable requirements kernel, authority semantics and validators. Product/initiative scoping and exact revisions are mandatory. Probabilistic analysis may propose and detect; deterministic rules enforce known readiness conditions. No fabricated approvals, implementation code in planning outputs or external mutation.

## External design artifact integration (MVP scope amendment)

For UI stories include applicable exact visual contract references, screen/route/state/viewport, existing component/token reuse, responsive/interaction/accessibility expectations and objective visual verification steps. Distinguish behavioral AC from visual AC; specify Playwright screenshot/inspection or stable visual regression only when meaningful, not arbitrary pixel identity. Actual images must accompany handoff through #147/#148.

## Product architecture policy and greenfield planning (MVP scope amendment)

Include actual applicable normative architecture rules and testable architectural AC (domain invariants, dependency direction, allowed cross-context contracts, application ports, composition root, relevant boundary tests/CI). Distinguish pre-existing seeded gate evidence from additional code/test work in story; no generic pattern checklist or inaccessible IDs alone.

## Acceptance Criteria

- [ ] Applicable story AC identifies exact architecture policy/model revision and objective verification commands or boundary/invariant tests; simple/nonapplicable rules are not forced and no operator-only task is an executable prerequisite.

- [ ] UI AC references exact approved screen/system revision and concrete responsive, state, interaction, accessibility and fidelity checks; non-UI stories need no design AC.

- [ ] Each story contains measurable AC and applicable negative/auth/error cases with exact accepted requirement/policy references, not placeholder AC.
- [ ] Graph rejects missing IDs, self-edges and cycles, produces deterministic order and represents actual producer-consumer needs.
- [ ] Story hash includes normative sections; edits create version and invalidate candidate approval.
- [ ] Tests cover missing AC, invalid dependencies, stale edits, coverage and stable order.

## Validation

Add focused unit, integration, adversarial fixtures and browser tests as applicable; run existing quality gates. Preserve historical evidence; report actual results and limitations.

## Explicitly Out of Scope

No hour estimates, file lists, GitHub issue numbers or cross-repo batches.

## Exit Gate

All listed behaviors and failure modes are demonstrable through tests and documented workflow; unresolved material findings fail closed.

## Tracking

Founder MVP E5 tracking epic #114 (not an execution dependency).


Issue comments:


Design document:
# Design Document: Founder MVP 5.6 — Rich Acceptance Criteria and Executable Dependency Graph (#144)

## 1. Objective and Scope

Make every compiled and persisted story self-contained, objectively verifiable, and correctly ordered in an executable dependency graph, while preserving backward compatibility with Phase 1–4 stories, projections, and exit gates.

This issue builds directly on **#143** (Whole-epic decomposition and story-set compilation) and extends the existing story kernel (`Story`, `StoryRecord`, `GherkinValidatorAdapter`, `BuildStoryDependencyGraphUseCase`, `UpdateStoryDependenciesUseCase`, `EvaluateStoryReadinessUseCase`, `ComputeRequirementCoverageUseCase`, `EpicStorySet`, and `EpicStorySetValidator`) rather than introducing a parallel story or workflow engine.

---

## 2. Anchored Design Decisions

### 2.1 Rich Normative Story Specification (`Story` & `StoryRecord`)

Extend `Story` in `packages/domain/src/requirements/Story.ts` and `StoryRecord` in `apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts` with an optional, canonically structured `richSpecification?: StoryRichSpecification` and `normativeContentHash?: string`.

#### Provenance Layer Separation
Story and projection metadata strictly preserve the three existing provenance layers without conflating configuration with measured execution or normative content:
- **`declaredProvenance`** (`requested / declared`): `baselineId`, `requirementRevisionIds`, `policyConstraintRevisionIds`, `engineeringDecisionIds`.
- **`configuredExecution`** (`configured / executed`): `provider`, `model`, `artifactType`.
- **`measuredVerification`** (`measured / verified`): `repairsNeeded`, `attemptCount`, `contentHash` (`sha256(gherkinText)`), `verifiedAt`.
- **Normative specification identity**: `normativeContentHash` (`sha256(canonicalJsonStringify(normativeFields))`), stored as a dedicated field on `Story`, `StoryRecord`, and `StoryDto` rather than overloading `measuredVerification.contentHash`.

#### Structure of `StoryRichSpecification`
1. **`objective: string`** — Concise, measurable delivery outcome for the story (non-empty, non-placeholder, no fenced code/file lists/hour estimates/GitHub issue numbers).
2. **`inScope: readonly string[]` and `outOfScope: readonly string[]`** — Explicit scope boundaries and exclusions.
3. **`businessRules: readonly NormativeStoryRule[]`** — Each rule carries `{ ruleId, normativeText, sourceRefIds: readonly string[], authorityKind: 'requirement-revision' | 'policy-constraint' | 'engineering-decision' | 'founder-decision' }`. Distinguishes exact revision references from actual substantive normative text (bare IDs alone fail validation).
4. **`nfrs: readonly NormativeStoryNfr[]`** — Applicable non-functional requirements `{ nfrId, category, normativeText, measurableTarget, sourceRefIds }` (only when applicable; not forced as empty boilerplate).
5. **`sharedContractInputsOutputs: readonly StorySharedContractRef[]`** — Explicit shared contract inputs/outputs `{ contractKey, direction: 'produces' | 'consumes' | 'both', normativeSummary, sharedSolutionDesignRevisionId?, sharedSolutionDesignDigest? }`.
6. **`behavioralAc: readonly BehavioralAcceptanceCriterion[]`** — Explicit measurable behavioral AC items:
   - `acId`, `statement` (substantive measurable outcome), `verificationMethod` (e.g. unit/integration/API assertion), `requirementRevisionIds` (exact accepted revisions), `policyConstraintRevisionIds?`, `scenarioId?`.
   - Strictly separated from `architectureAc` and `visualAc`.
7. **`negativeCases: readonly NegativeAcceptanceCase[]`** — Applicable negative, authorization, validation, and failure/error cases:
   - `caseId`, `category: 'authorization' | 'validation' | 'error-handling' | 'concurrency' | 'boundary-failure' | 'not-applicable'`, `trigger`, `expectedOutcome`, `requirementRevisionIds`, `policyConstraintRevisionIds?`, `scenarioId?`.
   - When a story legitimately has no auth/error surface (e.g., pure deterministic value-object helper), an explicit `not-applicable` rationale is permitted rather than forcing fake cases; otherwise at least one concrete negative/failure case is required.
8. **`prerequisiteLinks: readonly StoryPrerequisiteLink[]`** — Direct executable prerequisites with producer-consumer rationale:
   - `{ storyId: StoryId, dependencyKind: 'domain-foundation' | 'contract-producer' | 'data-model' | 'ui-shared-shell' | 'integration-prerequisite', rationale: string, producedArtifactOrContract?: string }`.
   - **Conditional Synchronization Invariant**: Whenever `richSpecification` is present on `CreateStoryParams` in `createStory()`:
     - If `params.dependencies` is omitted, `dependencies` is derived deterministically from `prerequisiteLinks.map((l) => l.storyId)` (deduplicated and sorted).
     - If both `params.dependencies` and `prerequisiteLinks` are provided, `createStory()` enforces exact set-equality between `dependencies` and `prerequisiteLinks.map((l) => l.storyId)` and throws `StoryInvariantViolationError` on any mismatch.
     - Duplicate `storyId` entries in `prerequisiteLinks` or empty `rationale` strings are rejected with `StoryInvariantViolationError`.
9. **`architectureAc?: StoryArchitectureAcceptanceCriteria`** — Present when architecture policy/model rules apply to the story (never forced on simple/non-applicable stories):
   - `policyRevisionId`, `policyDigest`, optional `architectureFoundationRevisionId`, `architectureFoundationContentDigest`, `executableFoundationStoryKey?`, `boundedContextKey?`, `layerScope: readonly FoundationLayerKind[]`, `requiredInvariantIds: readonly string[]`, `allowedInteractionContractKeys: readonly string[]`, `adrKeys: readonly string[]`, `appliedExceptionRefs: readonly { exceptionId: string; exceptionDigest: string }[]` (conserving all traceability fields from `StoryArchitectureTraceability` in `EpicStorySet.ts`), `normativeRules: readonly { ruleKey, normativeText, verificationMechanism }[]` (covering applicable domain invariants, dependency direction, allowed cross-context contracts, application ports, composition root), `verificationCommandsOrTests: readonly { kind: 'boundary-check' | 'invariant-test' | 'contract-test' | 'ci-gate' | 'command', target, description }[]`, `seededGateEvidenceNote?: string` vs `storyAdditionalWork: readonly string[]` (explicitly distinguishing pre-existing operator-seeded repository gates from new code/test work required in the story).
   - Rejects generic pattern checklists (e.g. "follow clean architecture", "apply DDD") and bare inaccessible rule IDs without normative text.
   - **Conditional Invariant**: When `architectureFoundationRevisionId` is present, `architectureFoundationContentDigest` is required (64-char SHA-256). When `appliedExceptionRefs` are present in the effective policy for the story, they must be conserved in `architectureAc.appliedExceptionRefs`.
10. **`visualAc?: StoryVisualAcceptanceCriteria`** — Present only for UI stories (non-UI stories omit `visualAc` and are never blocked for lacking design AC):
    - `visualIntentContractRevisionId`, `visualIntentContractDigest` (both 64-char SHA-256 / typed ID).
    - `productDesignSystemRevisionId?`, `productDesignSystemDigest?` (conditionally required when `EpicVisualIntentContractRevision.pinnedInputs.productDesignSystem` is pinned).
    - `initiativeDesignPackageRevisionId?`, `initiativeDesignPackageDigest?` (conditionally required when `EpicVisualIntentContractRevision.pinnedInputs.initiativeDesignPackage` is pinned).
    - `designAuthorityDisclaimer: 'visual-intent-only-not-business-authority'`.
    - `screenTargets: readonly StoryVisualScreenTarget[]` where each entry has:
      - `screenId: string`
      - `screenRevisionRef?: string` (conditionally required when `productDesignSystemRevisionId` or `initiativeDesignPackageRevisionId` is pinned, identifying the exact approved screen revision/locator)
      - `route: string`
      - `viewports: readonly string[]` (non-empty array supporting multi-viewport coverage from `VisualIntentScreenSpec.viewports`, e.g. `['mobile-375x812', 'desktop-1440x900']`)
      - `states: readonly string[]` (non-empty)
      - `assetRefs: readonly { locator: string; assetRelativePath: string; contentHash: string }[]` (conserving `VisualIntentSourceReference` locator, relative path, and 64-char SHA-256 `contentHash` so downstream `#147`/`#148` can bundle exact image files directly from the self-contained story contract without undocumented inference).
    - `componentAndTokenReuse: readonly string[]` (existing components/tokens to reuse rather than raw reference HTML/CSS).
    - `responsiveExpectations: readonly string[]`, `interactionExpectations: readonly string[]`, `accessibilityExpectations: readonly string[]`.
    - `visualVerificationChecks: readonly { checkId, kind: 'playwright-screenshot-inspection' | 'stable-visual-regression' | 'a11y-assertion' | 'responsive-layout-assertion' | 'state-transition-assertion', target, expectation, meaningfulRationale }[]`.
    - Deterministically rejects arbitrary pixel-identity language (e.g., "pixel-perfect", "0px diff", "exact pixel match", "byte-identical screenshot") while allowing meaningful Playwright screenshot inspection or stable visual regression.

**Rationale for backward compatibility**: Keeping `richSpecification` optional on `Story` / `StoryRecord` preserves 100% compatibility with Phase 1–4 unit, integration, and exit-gate tests and legacy fixture stores (`.review-fixture-store/stories/`). Whenever `richSpecification` is supplied—or when E5 story-set compilation (`CompileEpicStorySetUseCase` / `EpicStorySetValidator`) or strict readiness policy (`requireRichAcceptanceCriteria: true`) runs—all rich invariants fail closed.

---

### 2.2 Normative Text vs. References & Anti-Placeholder Deterministic Rules

Create a pure domain validator module `packages/domain/src/requirements/StoryAcceptanceCriteriaValidator.ts` (exported from `@solutions-studio/domain`) implementing deterministic rules:

1. **Placeholder AC rejection**: Rejects vacuous or placeholder statements (`TODO`, `TBD`, `placeholder`, `AC1`, `works as expected`, `handles errors appropriately`, `meets requirements`, `implement feature`, etc.) in `objective`, `behavioralAc`, `negativeCases`, `architectureAc`, `visualAc`, and Gherkin `Then` steps.
2. **Substantive normative text vs. references**: Every normative rule/AC item must contain substantive prose (minimum semantic content beyond bare IDs like `REQ-001-R1`, `POL-001`, `ADR-01`) alongside its exact accepted revision/ID reference.
3. **Out-of-scope / planning leakage rejection**: Deterministically rejects:
   - Hour/day/story-point estimates (`\b\d+\s*(?:hours?|hrs?|days?|story\s*points?)\b`)
   - Implementation file-path task lists (`apps/.../*.ts`, `packages/.../*.tsx`, `src/.../*.sql`)
   - Fenced implementation code blocks (` ``` `)
   - GitHub issue numbers (`#\d+`, `github.com/.*/issues/\d+`) in normative story content or prerequisites
   - Cross-repo batch references
4. **Architecture proportionality & conditional invariants**:
   - For `lightweight-layered` / simple CRUD policies, do not require DDD aggregates, bounded contexts, or speculative ports.
   - For `preserve-existing` brownfield policies, do not require greenfield bootstrap/foundation migration rules.
   - When an architecture policy/foundation applies to a story, require exact `policyRevisionId`/`policyDigest`, `adrKeys` and `appliedExceptionRefs` (when exceptions are active), substantive applicable rules, objective verification commands or boundary/invariant tests, and clear separation of pre-existing seeded gate evidence from story work.
   - Never allow operator-only seed checklist items (e.g., `architectureFoundation.bootstrapSpecification.checklistItems[].stepId`, repo creation, branch protection, CI check setup, SDLC repo registration) as story work or executable prerequisites.
5. **UI vs. Non-UI proportionality & conditional invariants**:
   - Non-UI stories (`sliceKind !== 'ui-capability'` and no `uiDesignRefs` / no `visualAc`) pass `visual-ac-valid` with no `visualAc` required.
   - UI stories with an active `visualIntentContract` must include `visualAc` pinned to exact approved contract, `productDesignSystem` (when pinned), and `initiativeDesignPackage` (when pinned) revisions/digests, with non-empty `viewports`, `states`, `screenRevisionRef` (when package/system revisions are pinned), `assetRefs` (`locator`, `assetRelativePath`, 64-char SHA-256 `contentHash`), component/token reuse, responsive/interaction/accessibility expectations, and meaningful visual verification (rejecting pixel-identity claims).

---

### 2.3 Gherkin Validation Extensions (`GherkinValidatorAdapter`)

Extend `IGherkinValidatorGateway` (`ParsedGherkinDocument`, `ParsedGherkinScenario`) and `GherkinValidatorAdapter`:
- Parse optional structured tags/comments without breaking existing Gherkin inputs:
  - Scenario category tags: `@behavioral`, `@negative`, `@auth`, `@error`, `@architecture`, `@visual`, `@a11y`, `@responsive` -> `scenarioKind` / `categories`.
  - Provenance header comments: `# @architecture-policy:`, `# @architecture-foundation:`, `# @visual-contract:`, `# @screen:`, `# @depends-on: STORY-1 (rationale: ...)`.
- Add optional `validate(gherkinText, options?: { strictRichAc?: boolean })` (defaulting to `false` for Phase 1–4 compatibility):
  - In strict mode, reject placeholder `Then` assertions, scenarios missing a `Then` outcome, and missing `@requirements` provenance.

---

### 2.4 Executable Dependency Graph (`StoryDependencyGraph.ts`, `BuildStoryDependencyGraphUseCase`, `UpdateStoryDependenciesUseCase`)

Extend the existing graph engine rather than replacing it:
- **Edge metadata**: Extend `StoryDependencyGraphEdge` with optional `rationale?: string`, `dependencyKind?: StoryPrerequisiteKind`, `producedArtifactOrContract?: string`.
- **Non-executable prerequisite rejection**:
  - Reject missing story IDs (`missingNodeIds`), self-edges (`selfDependencies`), and cycles (`cycles`) via existing Tarjan SCC + Kahn validation.
  - Add deterministic detection and rejection of **parent tracker references** (e.g., `#114`, `EPIC-*`, `TRACKER-*`, or explicit `nonExecutableIds` in validation context) and **operator-only task IDs** (`excludedOperatorSeedTaskIds` from `EpicArchitectureFoundation.bootstrapSpecification.checklistItems[].stepId` or `EpicDecompositionPlan.excludedOperatorSeedTaskIds`).
- **Producer-consumer rationale & artificial chaining detection**:
  - When `requireRationale` is enabled (or `prerequisiteLinks` are present), every edge must carry a non-empty producer-consumer rationale explaining what the prerequisite produces for the dependent.
  - Detect redundant transitive edges (e.g., `A -> B -> C` plus redundant `A -> C` when `C` has no independent direct contract from `A`) and unjustified artificial linear chaining (diagnostic `artificialChainingWarnings` / strict validation errors when configured).
- **Deterministic topological order**:
  - Retain Kahn's algorithm with deterministic lexicographical tie-breaking on `storyId` among ready nodes, guaranteeing permutation invariance (shuffling input stories always produces the exact same `executionOrder`, `nodes`, `edges`, and serialized JSON).
  - If any validation error or cycle exists, `executionOrder` remains strictly `[]`.
- **Repository & context wiring**:
  - Inject optional `IEpicCompilationRepository` and `IArchitecturePolicyRepository` into `BuildStoryDependencyGraphUseCase`, `EvaluateStoryReadinessUseCase`, and `UpdateStoryDependenciesUseCase` (wired in `composition.ts`).
  - Introduce a shared application helper `resolveStoryScopeValidationContext({ baselineId, scope, epicCompilationRepo, architecturePolicyRepo })` that resolves active `EpicCompilationCandidate`, latest `EpicStorySetRevision`, `EpicArchitectureFoundationRevision` (`bootstrapSpecification.checklistItems` -> `excludedOperatorSeedTaskIds`), `EpicVisualIntentContractRevision`, and effective `ArchitecturePolicyRevision` + `appliedExceptions` for the baseline's initiative scope.
  - `BuildStoryDependencyGraphUseCase` passes resolved `nonExecutableIds` (combining `excludedOperatorSeedTaskIds` and any parent tracker IDs) and `requireRationale` into `buildStoryDependencyGraph(...)`.
  - `EvaluateStoryReadinessUseCase` uses `mapStoryRecordToDomainStory(storyRecord)` (conserving `richSpecification`, `normativeContentHash`, `version`, and `scope`) and populates `StoryReadinessEvaluationContext` with `architecturePolicy`, `architectureFoundation`, `visualIntentContract`, `excludedOperatorSeedTaskIds`, and `nonExecutableDependencyIds`.
- **`UpdateStoryDependenciesUseCase` synchronization & fail-closed rationale invariant**:
  - `UpdateStoryDependenciesInput` accepts optional `prerequisiteLinks?: readonly StoryPrerequisiteLink[]` alongside `dependencies: readonly string[]`.
  - When `story.richSpecification` is present:
    - If `input.prerequisiteLinks` is provided, validate that every link has a non-empty `rationale` and that its `storyId` set equals `input.dependencies` (rejecting mismatches with `StoryInvariantViolationError`); update `richSpecification.prerequisiteLinks` atomically alongside `dependencies`.
    - If `input.prerequisiteLinks` is omitted: preserve existing `StoryPrerequisiteLink` entries for retained dependencies, remove links for dropped dependencies, and **fail closed** with `MissingStoryDependencyRationaleError` (HTTP 422) if any newly added dependency lacks a corresponding `StoryPrerequisiteLink` rationale.

---

### 2.5 Normative Story Hash, Versioning on Edit, and Candidate Approval Invalidation

#### Normative Story Hash (`computeStoryNormativeHash`)
- Add a pure domain function `computeStoryNormativeHash(story)` in `packages/domain/src/requirements/Story.ts` using `canonicalJsonStringify` + `sha256Hex`.
- Covers all normative sections: `id`, `title`, `narrative`, `requirementRevisionIds` (sorted), `policyConstraintRevisionIds` (sorted), `scenarios`, `acceptanceCriteria`, `gherkinText`, `dependencies` (sorted), and canonicalized `richSpecification` (objective, inScope, outOfScope, businessRules, nfrs, sharedContractInputsOutputs, behavioralAc, negativeCases, prerequisiteLinks, architectureAc, visualAc).
- Strictly excludes volatile/non-normative fields (`version`, `createdAt`, `updatedAt`, `metadata.measuredVerification.verifiedAt`, `attemptCount`, `repairsNeeded`).
- **Projection hash compatibility**: Preserve `metadata.measuredVerification.contentHash = sha256(gherkinText)` so existing `GetEngineeringHandoffBundleUseCase` projection-to-story checks and Phase 1–4 tests remain intact, while adding `normativeContentHash` on `Story`, `StoryRecord`, and `StoryDto`, and verifying `story.normativeContentHash === computeStoryNormativeHash(story)` in `GetEngineeringHandoffBundleUseCase` when present.
- Extend `computeStoryContentHash` in `apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts` so `v3` (and `matchesStoryContentHash`) incorporates `richSpecification` / `normativeContentHash` while keeping `v1`/`v2` backward-compatible for existing Phase 4 export mappings.

#### Story Edits Create New Version & Preserve History
- Introduce `UpdateStoryUseCase` (`PUT /api/stories/:storyId`) and extend `UpdateStoryDependenciesUseCase` (`PUT /api/stories/:storyId/dependencies`) to:
  1. Run under `repository.withBaselineLock(story.baselineId, ...)` with optimistic concurrency (`expectedVersion`).
  2. Validate the edited story (Gherkin syntax, rich AC/normative checks, dependency graph validity: no missing IDs, self-edges, cycles, parent trackers, or operator seed tasks).
  3. Persist an immutable snapshot of the previous story version into a `story_revisions` history table / filesystem revision directory before incrementing `stories.version` (`nextVersion = (story.version ?? 1) + 1`), preserving historical evidence.
  4. Recompute `normativeContentHash` and atomically update `stories` + linked `projections` via `updateStoryAndProjection`, and **return the updated `StoryRecord` with `version: nextVersion`** (fixing `UpdateStoryDependenciesUseCase`, which previously returned the pre-increment `story.version`).

#### Promoted Story Snapshots, Live Staleness Detection & Eager Candidate Approval Invalidation
- **Promoted story snapshots on `EpicStorySetRevision`**:
  - Add `normativeContentHash?: string` to `StagedCompiledStory` and `PromotedStorySnapshot = { readonly storyId: StoryId; readonly version: number; readonly normativeContentHash: string }` (`promotedStorySnapshots?: readonly PromotedStorySnapshot[]`) to `EpicStorySetRevision`.
  - In `ApproveEpicStorySetUseCase`:
    - Update the `mode === 'noop'` check so a story promotion is `noop` only when BOTH `existingStory.metadata?.measuredVerification?.contentHash === contentHash` AND `existingStory.normativeContentHash === domainStory.normativeContentHash` (and `existingProj.metadata?.measuredVerification?.contentHash === contentHash`); otherwise `mode = 'update'` so edits to `richSpecification` with identical `gherkinText` are never skipped.
    - Return post-promotion `{ storyId, version, normativeContentHash }` from `promoteStorySetAtomic` (in `PromoteStorySetAtomicResult.promotedStorySnapshots`) and persist them on the approved `EpicStorySetRevision`.
- **Live staleness detection** (fail-closed on every read/approval check):
  - Extend `EpicStorySetLiveInputs` with `promotedStoryLiveStates?: readonly { readonly storyId: StoryId; readonly exists: boolean; readonly version?: number; readonly normativeContentHash?: string }[]`.
  - In `resolveStorySetLiveState.ts`, when `storySet?.promotedStorySnapshots` (or `promotedStoryIds`) is non-empty, load the baseline's persisted stories and populate `promotedStoryLiveStates`.
  - In `evaluateEpicStorySetStaleness`, compare each `PromotedStorySnapshot` against the corresponding entry in `promotedStoryLiveStates`. Any missing story, `version` mismatch, or `normativeContentHash` mismatch emits an explicit stale reason (`Promoted story '<storyId>' was modified after approval (version/normativeContentHash changed)`), marks the story set `STALE`, and adds `STORY_SET_STALE` to `EpicCompilationReadiness`.
  - In `GetEpicCompilationCandidateUseCase.ts`, include `b.code === 'STORY_SET_STALE'` in `policyStaleBlockers` so `candidate.approvalStatus` immediately projects as `'stale'` whenever a promoted story is edited.
- **Eager invalidation on edit**:
  - Add an explicit `invalidateCandidateApproval(input: { readonly candidateId: EpicCompilationCandidateId; readonly productId: ProductId; readonly staleReason: string; readonly now: Instant }): Promise<EpicCompilationCandidate | undefined>` method to `IEpicCompilationRepository` (and implement it in both `PostgresEpicCompilationRepository` and `FilesystemEpicCompilationRepository`).
  - When `UpdateStoryUseCase` or `UpdateStoryDependenciesUseCase` commits an edit within a non-legacy initiative scope, look up candidates for `(productId, initiativeId)` whose latest story set promoted/references that story; if the candidate has `approvalStatus === 'approved'`, call `epicCompilationRepo.invalidateCandidateApproval(...)` so persisted `approvalStatus = 'stale'` and `approvalStaleReason` are updated immediately alongside live state.

---

### 2.6 Integration with E5 Story-Set Compilation & Readiness

- **`CompileEpicStorySetUseCase`**:
  - Enrich slice generation prompts and deterministic fallback output (`DeterministicFallbackGateway`) so compiled stories populate `richSpecification` (objective, inScope/outOfScope, businessRules, nfrs, sharedContractInputsOutputs, behavioralAc, negativeCases, prerequisiteLinks with rationale, applicable `architectureAc` conserving `adrKeys` and `appliedExceptionRefs`, applicable `visualAc` for UI slices conserving `initiativeDesignPackageRevisionId`/`Digest`, `productDesignSystemRevisionId`/`Digest`, `viewports`, and `assetRefs`) and `normativeContentHash`.
  - Populate `EpicStorySliceSpec` with `prerequisiteLinks` (with rationale) so producer-consumer rationale flows from decomposition into compiled stories and the executable dependency graph.
  - Pass `excludedOperatorSeedTaskIds` (from `architectureFoundation.bootstrapSpecification.checklistItems`) and tracker-exclusion rules into graph validation.
- **`EpicStorySetValidator`**:
  - Validate every staged story's `richSpecification` using `StoryAcceptanceCriteriaValidator`, verify executable dependency graph acyclicity/rationale/no-operator-or-tracker-prereqs, and compute deterministic `executionOrder` on the story set.
- **`EvaluateStoryReadinessUseCase` & `StoryReadiness.ts`**:
  - Add readiness rules to `STORY_READINESS_RULE_IDS`:
    - `rich-acceptance-criteria-complete`
    - `architecture-ac-valid`
    - `visual-ac-valid`
    - `story-dependencies-executable-and-justified`
  - Enforce these deterministically when `story.richSpecification` is present or when corresponding `StoryReadinessPolicy` flags are enabled (and always for E5 story-set readiness).
- **`ComputeRequirementCoverageUseCase` & `computeRequirementCoverage`**:
  - Preserve existing baseline requirement coverage while also surfacing scenario/AC-level coverage consistency (ensuring every assigned requirement revision is covered by at least one concrete scenario/behavioral AC, not just listed in story headers).

---

### 2.7 Persistence & Schema Migration

- Add PostgreSQL migration `032_rich_story_specifications.sql`:
  - `ALTER TABLE stories ADD COLUMN IF NOT EXISTS rich_specification JSONB;`
  - `ALTER TABLE stories ADD COLUMN IF NOT EXISTS normative_content_hash VARCHAR(64);`
  - `CREATE TABLE IF NOT EXISTS story_revisions (...)` storing immutable historical snapshots `(id, story_id, version, normative_content_hash, payload_json, edited_by, edit_rationale, created_at, product_id, initiative_id)`.
- Update `PostgresRequirementsRepository`, `FilesystemRequirementsRepository`, `PostgresEpicCompilationRepository`, `FilesystemEpicCompilationRepository`, `BackupService`, `RestoreService`, `SchemaMigrationRunner.test.ts`, and `StorageHealthCheck.test.ts` (current migration `31 -> 32`).

---

### 2.8 Downstream Consumer Traceability

- **Enables #145 (Independent epic review and bounded remediation)**: Structured `richSpecification`, separated `behavioralAc`/`architectureAc`/`visualAc` (including `adrKeys` and `appliedExceptionRefs`), `negativeCases`, `prerequisiteLinks`, and `normativeContentHash` give #145 deterministic inputs to audit AC completeness, architecture/design fidelity, and dependency soundness without scraping free-form prose.
- **Enables #146 (Epic acceptance contract, integration story and readiness)**: Deterministic `executionOrder`, `normativeContentHash`, and `promotedStorySnapshots` staleness invalidation enable #146 to bind exact story hashes and execution order into the frozen candidate digest.
- **Enables #147 / #148 (Handoff package & GitHub issue rendering)**: `visualAc` carries exact approved `visualIntentContractRevisionId`, `productDesignSystemRevisionId`/`Digest`, `initiativeDesignPackageRevisionId`/`Digest`, `screenTargets[].screenRevisionRef`, multi-`viewports`, and `assetRefs` (`locator`, `assetRelativePath`, `contentHash`), and `architectureAc` carries exact policy/model revisions, `adrKeys`, `appliedExceptionRefs`, and substantive normative rules, enabling #147/#148 to bundle actual image files and render self-contained issues. *Note: Bundling/publishing actual image files, verifying remote asset URLs, and GitHub issue mutation are E6 deliverables enabled by these contracts and are explicitly NOT present-tense verification targets for this PR.*

---

## 3. Explicit Assumptions

1. **Backward compatibility of legacy stories**: Existing Phase 1–4 stories without `richSpecification` remain valid and ready under default `StoryReadinessPolicy` (unless `requireRichAcceptanceCriteria` is set), while all E5 epic-compiled stories and any story providing `richSpecification` are strictly validated.
2. **No new HTTP auth capabilities required**: `PUT /api/stories/:storyId` reuses existing initiative scoping (`resolveInitiativeRequestScope`) and authorization (`projection:generate` / `product:manage` consistent with story/epic mutations); `PUT /api/stories/:storyId/dependencies` retains its existing authorization.
3. **UI scope**: Extend `StorySetPanel` (in `/epic`) and `StoryReadinessBacklogSection` / `DependencyGraphSection` (in `/handoff`) to surface rich AC sections (behavioral, negative, architecture, visual), prerequisite rationales, deterministic execution order, and stale-edit banners, plus minimal story-edit interaction where helpful, without redesigning existing layouts.
4. **No external mutation or live provider dependency in CI**: All tests run deterministically with fakes/fixtures and PGlite/filesystem adapters; no GitHub API mutation or live LLM calls in CI.

---

## 4. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| **Breaking Phase 1–4 tests or exit gates** via stricter `Story` / `StoryReadiness` rules | Make `richSpecification` optional on legacy `Story`; gate strict rich-AC rules on presence of `richSpecification` or explicit `StoryReadinessPolicy` flags; always enforce in E5 `EpicStorySetValidator`. Run full `pnpm test`, `pnpm test:integration`, and `pnpm test:browser`. |
| **Hash mismatch breaking `GetEngineeringHandoffBundleUseCase`** | Keep `metadata.measuredVerification.contentHash = sha256(gherkinText)` for projection-content integrity; store normative hash in dedicated `normativeContentHash` field and verify both. |
| **False positives in placeholder/pixel-identity/code-leak regexes** | Use carefully targeted deterministic patterns with unit & adversarial fixtures covering valid technical prose (e.g., mentioning "HTTP 403", "boundary test command `pnpm boundaries`", "Playwright screenshot inspection") vs true violations ("TODO", "pixel-perfect", fenced code blocks, `apps/web/src/...ts`, "4 hours", "#114"). |
| **Migration & backup/restore drift** | Add `032_rich_story_specifications.sql`, register `story_revisions` in `BackupService` and `RestoreService`, and update `SchemaMigrationRunner.test.ts` and `StorageHealthCheck.test.ts` in the same PR. |
| **Stale candidate approval missed after direct story edit** | Record `promotedStorySnapshots` at promotion time, implement `invalidateCandidateApproval` on `IEpicCompilationRepository` for eager invalidation in `UpdateStoryUseCase` / `UpdateStoryDependenciesUseCase`, and verify `STORY_SET_STALE` + `promotedStoryLiveStates` in `resolveStorySetLiveState` + `GetEpicCompilationCandidateUseCase`. |

Implementation plan:
# Implementation Plan: Founder MVP 5.6 — Rich Acceptance Criteria and Executable Dependency Graph (#144)

## 1. Implementation Phases

### Phase 1: Domain Model, Validators & Normative Hashing (`packages/domain`)

1. **Extend `packages/domain/src/requirements/Story.ts`**:
   - Define `StoryRichSpecification`, `NormativeStoryRule`, `NormativeStoryNfr`, `StorySharedContractRef`, `BehavioralAcceptanceCriterion`, `NegativeAcceptanceCase`, `StoryPrerequisiteLink`, `StoryPrerequisiteKind`, `StoryArchitectureAcceptanceCriteria`, `StoryVisualAssetRef`, `StoryVisualScreenTarget`, and `StoryVisualAcceptanceCriteria`.
   - Ensure `StoryArchitectureAcceptanceCriteria` includes `adrKeys`, `appliedExceptionRefs`, `executableFoundationStoryKey?`, `requiredInvariantIds`, and `allowedInteractionContractKeys` (conserving `StoryArchitectureTraceability`).
   - Ensure `StoryVisualAcceptanceCriteria` includes `productDesignSystemRevisionId?`/`Digest?`, `initiativeDesignPackageRevisionId?`/`Digest?`, and `screenTargets` with `screenRevisionRef?`, non-empty `viewports: readonly string[]`, non-empty `states: readonly string[]`, and structured `assetRefs: readonly { locator, assetRelativePath, contentHash }[]`.
   - Add optional `richSpecification?: StoryRichSpecification` and `normativeContentHash?: string` to `Story` and `CreateStoryParams`.
   - Implement `computeStoryNormativeHash(story)` using `canonicalJsonStringify` + `sha256Hex`, hashing all normative sections and excluding volatile metadata (`version`, `createdAt`, etc.).
   - In `createStory()`, canonicalize and freeze `richSpecification` when provided, enforce strict set-equality between `dependencies` and `richSpecification.prerequisiteLinks[].storyId` (deriving `dependencies` if omitted, throwing `StoryInvariantViolationError` on mismatch or missing rationale), and compute `normativeContentHash`.

2. **Add `packages/domain/src/requirements/StoryAcceptanceCriteriaValidator.ts`**:
   - Implement deterministic validation functions:
     - `validateStoryRichSpecification(story, context?)` -> structured issues with codes (`MISSING_OBJECTIVE`, `MISSING_SCOPE_OR_EXCLUSIONS`, `PLACEHOLDER_ACCEPTANCE_CRITERIA`, `BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT`, `MISSING_BEHAVIORAL_AC`, `MISSING_NEGATIVE_OR_FAILURE_CASE`, `UNTRACEABLE_AC_REFERENCE`, `FORBIDDEN_PLANNING_ARTIFACT`, `MISSING_ARCHITECTURE_POLICY_REF`, `GENERIC_ARCHITECTURE_CHECKLIST`, `MISSING_ARCHITECTURE_VERIFICATION`, `MISSING_SEEDED_VS_STORY_WORK_DISTINCTION`, `OPERATOR_TASK_AS_EXECUTABLE_WORK`, `MISSING_VISUAL_CONTRACT_REF`, `MISSING_UI_SCREEN_STATE_OR_VIEWPORT`, `MISSING_UI_RESPONSIVE_OR_A11Y_EXPECTATION`, `ARBITRARY_PIXEL_IDENTITY_CHECK`, `NON_EXECUTABLE_PREREQUISITE`, `MISSING_PREREQUISITE_RATIONALE`).
     - Enforce conditional invariants for pinned `productDesignSystem`, `initiativeDesignPackage`, `screenRevisionRef`, `architectureFoundationContentDigest`, and `appliedExceptionRefs`.
     - Enforce proportionality: non-UI stories require no `visualAc`; simple/lightweight-layered or brownfield preserve-existing policies do not force inappropriate DDD/greenfield rules.
   - Export from `packages/domain/src/requirements/index.ts` and `packages/domain/src/index.ts`.

3. **Extend `packages/domain/src/requirements/StoryDependencyGraph.ts` & `errors.ts`**:
   - Add `NonExecutableStoryDependencyError` (for parent trackers / operator-only seed tasks) and `MissingStoryDependencyRationaleError`.
   - Extend `StoryDependencyGraphEdge` with optional `rationale`, `dependencyKind`, `producedArtifactOrContract`.
   - Extend `StoryDependencyGraphValidationResult` with `nonExecutableNodeIds`, `missingRationaleEdges`, and `artificialChainingEdges`.
   - Extend `validateStoryDependencies(stories, options?)` and `buildStoryDependencyGraph(params)` to:
     - Reject missing IDs, self-edges, cycles, parent tracker references (`#\d+`, `EPIC-*`, `TRACKER-*`, or explicit `nonExecutableIds`), and operator-only seed task IDs (`excludedOperatorSeedTaskIds`).
     - Validate producer-consumer rationale when `requireRationale` is set or `prerequisiteLinks` are used.
     - Detect redundant transitive edges / artificial chaining.
     - Guarantee permutation-invariant deterministic topological `executionOrder` via Kahn's algorithm with lexicographical tie-breaking.

4. **Extend `packages/domain/src/requirements/StoryReadiness.ts`**:
   - Add rules to `STORY_READINESS_RULE_IDS`: `rich-acceptance-criteria-complete`, `architecture-ac-valid`, `visual-ac-valid`, `story-dependencies-executable-and-justified`.
   - Extend `StoryReadinessPolicy` with optional flags (`requireRichAcceptanceCriteria`, `requireArchitectureAc`, `requireVisualAcForUi`, `requireDependencyRationale`, `nonExecutableDependencyIds`).
   - Extend `StoryReadinessEvaluationContext` with optional `architecturePolicy`, `architectureFoundation`, `visualIntentContract`, `excludedOperatorSeedTaskIds`, and `nonExecutableDependencyIds`.
   - Evaluate the new rules deterministically in `evaluateStoryReadiness()`, failing closed when `richSpecification` is present or policy requires it, while keeping legacy Phase 1–4 stories backward-compatible.
   - Enhance `computeRequirementCoverage()` to also report whether each covered requirement revision has scenario/AC-level traceability (without breaking existing `BaselineRequirementCoverage` fields).

5. **Extend `packages/domain/src/epic-compilation/EpicStorySet.ts` & `EpicStorySetValidator.ts`**:
   - Support `prerequisiteLinks` (with rationale) on `EpicStorySliceSpec`, `normativeContentHash` on `StagedCompiledStory`, `promotedStorySnapshots?: readonly PromotedStorySnapshot[]` on `EpicStorySetRevision`, and `executionOrder` on `EpicStorySetRevision` / `EpicDecompositionPlan`.
   - In `validateEpicStorySet()`, run `validateStoryRichSpecification()` on every staged story (passing pinned architecture policy/exceptions/foundation and visual intent contract context), validate executable dependency graph (including `excludedOperatorSeedTaskIds`), and verify `normativeContentHash`.
   - Extend `EpicStorySetLiveInputs` with `promotedStoryLiveStates` and update `evaluateEpicStorySetStaleness()` to compare persisted story `version` and `normativeContentHash` against `promotedStorySnapshots`, emitting explicit stale reasons.

---

### Phase 2: Contracts & DTOs (`packages/contracts`)

1. **Update `packages/contracts/src/requirements/schemas.ts` & `dto.ts`**:
   - Add Zod schemas for `StoryRichSpecificationDtoSchema`, `StoryPrerequisiteLinkDtoSchema`, `StoryArchitectureAcceptanceCriteriaDtoSchema` (including `adrKeys`, `appliedExceptionRefs`), `StoryVisualAssetRefDtoSchema`, `StoryVisualScreenTargetDtoSchema` (`screenRevisionRef?`, `viewports`, `states`, `assetRefs`), `StoryVisualAcceptanceCriteriaDtoSchema` (including `productDesignSystemRevisionId?`/`Digest?`, `initiativeDesignPackageRevisionId?`/`Digest?`), `StoryRevisionSnapshotDtoSchema`, and `UpdateStoryRequestDtoSchema`.
   - Extend `StoryDtoSchema` with optional `richSpecification` and `normativeContentHash`.
   - Extend `StoryDependencyGraphEdgeDtoSchema` with optional `rationale`, `dependencyKind`, `producedArtifactOrContract` and `StoryDependencyGraphValidationResultDtoSchema` with optional `nonExecutableNodeIds`, `missingRationaleEdges`, `artificialChainingEdges`.
   - Extend `UpdateStoryDependenciesRequestDtoSchema` to accept optional `prerequisiteLinks` alongside `dependencies`.
   - Extend `StoryReadinessPolicyDtoSchema` with the new optional rich-AC policy flags.
2. **Update `packages/contracts/src/epic-compilation/schemas.ts` & `dto.ts`** for `prerequisiteLinks`, `normativeContentHash`, `promotedStorySnapshots`, and `executionOrder` on story sets.
3. Add/update contract schema unit tests in `packages/contracts/test/unit/`.

---

### Phase 3: Persistence, Migrations & Backup/Restore (`apps/orchestrator/src/infrastructure/persistence`)

1. **Add migration `apps/orchestrator/src/infrastructure/persistence/postgres/migrations/032_rich_story_specifications.sql`**:
   - Add nullable `rich_specification JSONB` and `normative_content_hash VARCHAR(64)` columns to `stories`.
   - Create `story_revisions` table to store immutable historical story snapshots on every edit.
   - Add nullable `promoted_story_snapshots JSONB` column (or store in story set revision payload JSONB) on `epic_story_set_revisions`.
2. **Update `IRequirementsRepository.ts`**:
   - Add optional `richSpecification?: StoryRichSpecification` and `normativeContentHash?: string` to `StoryRecord`.
   - Add `promotedStorySnapshots?: readonly { storyId: StoryId; version: number; normativeContentHash: string }[]` to `PromoteStorySetAtomicResult`.
   - Add `StoryRevisionRecord` type and repository methods `saveStoryRevision` / `listStoryRevisions(storyId, scope)` (or record revision atomically inside `updateStoryAndProjection` / `updateStory`).
3. **Update `IEpicCompilationRepository.ts`**:
   - Add `invalidateCandidateApproval(input: { readonly candidateId: EpicCompilationCandidateId; readonly productId: ProductId; readonly staleReason: string; readonly now: Instant }): Promise<EpicCompilationCandidate | undefined>`.
4. **Update `PostgresRequirementsRepository.ts`, `FilesystemRequirementsRepository.ts`, `PostgresEpicCompilationRepository.ts`, & `FilesystemEpicCompilationRepository.ts`**:
   - Persist and hydrate `richSpecification` and `normativeContentHash` in `saveStory`, `updateStory`, `updateStoryAndProjection`, `promoteStorySetAtomic`, `getStory`, and `listStories`.
   - Return post-promotion `promotedStorySnapshots` from `promoteStorySetAtomic`.
   - Persist historical revision snapshots on story updates in both requirements adapters.
   - Persist and hydrate `promotedStorySnapshots` on `EpicStorySetRevision` and implement `invalidateCandidateApproval` in both epic compilation adapters.
5. **Update `BackupService.ts` & `RestoreService.ts`**:
   - Include `story_revisions` and the new `stories` columns (`rich_specification`, `normative_content_hash`) in backup/restore round-trips.
6. **Update migration version assertions** in `SchemaMigrationRunner.test.ts` and `StorageHealthCheck.test.ts` (`31 -> 32`).

---

### Phase 4: Validation Adapter, Use Cases & HTTP API (`apps/orchestrator`)

1. **Extend `GherkinValidatorAdapter.ts` & `IGherkinValidatorGateway.ts`**:
   - Parse scenario category tags (`@behavioral`, `@negative`, `@auth`, `@error`, `@architecture`, `@visual`, `@a11y`, `@responsive`), architecture/visual provenance comments, and `@depends-on` rationales.
   - Support optional strict rich-AC validation rejecting placeholder `Then` steps and missing outcomes.
2. **Update `computeStoryContentHash.ts`**:
   - Add v3 canonical hashing incorporating `richSpecification` / `normativeContentHash` while preserving v1/v2 backward-compatible matching in `matchesStoryContentHash`.
3. **Update `storyMappers.ts`, `GenerateStoriesProjectionUseCase.ts`, `CompileEpicStorySetUseCase.ts`, `ApproveEpicStorySetUseCase.ts`, `DeterministicFallbackGateway.ts`**:
   - Thread `richSpecification` and `normativeContentHash` through mapping, generation, story-set compilation, staging, and promotion.
   - Update `CompileEpicStorySetUseCase` and `DeterministicFallbackGateway` to generate rich normative sections (objective, scope/exclusions, business rules/NFRs, shared contracts, measurable behavioral AC, negative/auth/error cases, applicable architecture AC with exact policy/model revision, `adrKeys`, `appliedExceptionRefs`, and seeded-vs-story distinction, applicable visual AC for UI slices with exact contract/package/system revisions, `screenRevisionRef`, multi-`viewports`, `assetRefs`, and meaningful checks, and `prerequisiteLinks` with producer-consumer rationale).
   - Update `ApproveEpicStorySetUseCase`: include `normativeContentHash` in the `mode === 'noop'` check (so `richSpecification`-only updates are promoted) and record `promotedStorySnapshots` from `promoteStorySetAtomic` onto the approved `EpicStorySetRevision`.
4. **Add shared scope context helper `resolveStoryScopeValidationContext.ts` and wire `EvaluateStoryReadinessUseCase.ts`, `BuildStoryDependencyGraphUseCase.ts`, `UpdateStoryUseCase.ts`, & `UpdateStoryDependenciesUseCase.ts`**:
   - `resolveStoryScopeValidationContext`: resolves active `EpicCompilationCandidate`, `EpicArchitectureFoundationRevision` (`excludedOperatorSeedTaskIds`), `EpicVisualIntentContractRevision`, and effective `ArchitecturePolicyRevision` + `appliedExceptions` from optional `IEpicCompilationRepository` and `IArchitecturePolicyRepository`.
   - `EvaluateStoryReadinessUseCase`: replace manual `createStory(...)` with `mapStoryRecordToDomainStory(storyRecord)` and pass resolved policy/foundation/visual/excluded-task context into `StoryReadinessEvaluationContext`.
   - `BuildStoryDependencyGraphUseCase`: resolve `nonExecutableIds` (`excludedOperatorSeedTaskIds` + tracker patterns) and pass into `buildStoryDependencyGraph`.
   - `UpdateStoryUseCase`: validates edited normative fields + Gherkin + dependency graph, records immutable previous version snapshot, increments `version` (`(story.version ?? 1) + 1`), recomputes `normativeContentHash`, atomically updates story + projection, returns the incremented `version`, and calls `epicCompilationRepo.invalidateCandidateApproval(...)` for affected approved candidates.
   - `UpdateStoryDependenciesUseCase`: accepts optional `prerequisiteLinks`, enforces fail-closed rationale handling for rich stories (preserving rationales for retained edges, failing closed with `MissingStoryDependencyRationaleError` for newly added edges without rationale), enforces non-executable prerequisite rejection using `resolveStoryScopeValidationContext`, records version snapshot, recomputes `normativeContentHash`, returns the incremented `version`, and calls `epicCompilationRepo.invalidateCandidateApproval(...)`.
5. **Update `resolveStorySetLiveState.ts`, `GetEpicCompilationCandidateUseCase.ts`, & `GetEngineeringHandoffBundleUseCase.ts`**:
   - `resolveStorySetLiveState`: load baseline persisted stories when `promotedStorySnapshots` / `promotedStoryIds` exist and populate `promotedStoryLiveStates` for `evaluateEpicStorySetStaleness`.
   - `GetEpicCompilationCandidateUseCase`: include `STORY_SET_STALE` in `policyStaleBlockers` so editing a promoted story immediately flips `candidate.approvalStatus` from `'approved'` to `'stale'`.
   - `GetEngineeringHandoffBundleUseCase`: verify `story.normativeContentHash === computeStoryNormativeHash(story)` when present alongside existing projection hash check.
6. **Update HTTP Routes & Composition (`stories.ts`, `dependency-graph.ts`, `dto-mappers.ts`, `errorMapper.ts`, `composition.ts`, `server.ts`)**:
   - Wire optional `epicCompilationRepo` and `architecturePolicyRepo` into `EvaluateStoryReadinessUseCase`, `BuildStoryDependencyGraphUseCase`, `UpdateStoryUseCase`, and `UpdateStoryDependenciesUseCase`.
   - Add `PUT /api/stories/:storyId` and `GET /api/stories/:storyId/revisions`.
   - Map new domain errors (`NonExecutableStoryDependencyError`, `MissingStoryDependencyRationaleError`, rich AC validation errors) to HTTP 400/422.

---

### Phase 5: Web UI Updates (`apps/web`)

1. **Update `StorySetPanel.tsx` (`/epic`)**:
   - Display rich AC badges/details per story (behavioral AC count, negative/failure cases, architecture AC policy/model revision, `adrKeys`/`appliedExceptionRefs`, & verification commands, visual AC screen/state/multi-viewport/assetRefs & fidelity checks, prerequisite rationales, deterministic execution order, and normative hash/version).
2. **Update `StoryReadinessBacklogSection.tsx` & `DependencyGraphSection.tsx` (`/handoff`)**:
   - Display prerequisite rationales on dependency edges, deterministic execution order, rich AC readiness rule diagnostics, and story version/normative hash.
3. Update API clients (`epicCompilationApi.ts`, `handoffApi.ts`) for any new DTO fields.

---

## 2. Testing Strategy

### 2.1 Domain & Contract Unit Tests
- **`packages/domain/test/unit/Story.test.ts` & new `StoryAcceptanceCriteriaValidator.test.ts`**:
  - Normative hash determinism, sensitivity to every normative field edit, and invariance to volatile fields (`version`, `createdAt`).
  - Strict `dependencies` vs `prerequisiteLinks` set-equality in `createStory`.
  - Rejection of placeholder AC, bare IDs without normative text, missing negative/auth/error cases, hour estimates, file paths, fenced code blocks, GitHub issue numbers.
  - Architecture AC: exact policy/model revision, `adrKeys`, `appliedExceptionRefs`, objective verification commands/boundary tests, seeded-vs-story work distinction, proportionality (lightweight layered & brownfield preserve-existing not forced into DDD/greenfield), rejection of operator-only tasks and generic checklists.
  - Visual AC: exact approved contract, `productDesignSystem` & `initiativeDesignPackage` revisions/digests, `screenRevisionRef`, multi-`viewports`, structured `assetRefs` (`locator`, `assetRelativePath`, `contentHash`), component/token reuse, responsive/interaction/accessibility expectations, meaningful Playwright/visual checks vs rejection of arbitrary pixel-identity language; non-UI stories pass with no design AC.
- **`packages/domain/test/unit/StoryDependencyGraph.test.ts`**:
  - Rejects missing IDs, self-edges, cycles (2-node, 3-node, disconnected), parent tracker IDs (`#114`, `EPIC-1`), and operator-only seed tasks (`SEED-01`).
  - Enforces producer-consumer rationale and flags artificial chaining / redundant transitive edges.
  - Permutation-invariance tests: shuffling input stories in multiple orders always yields identical `executionOrder` and serialized graph.
- **`packages/domain/test/unit/StoryReadiness.test.ts` & `EpicStorySet.test.ts`**:
  - Missing AC, invalid dependencies, coverage gaps, UI vs non-UI, greenfield vs simple app vs brownfield, and `promotedStorySnapshots` staleness detection.

### 2.2 Orchestrator Unit, Persistence & Integration Tests
- **`GherkinValidatorAdapter.test.ts`**: category tags, provenance headers, strict placeholder detection, backward compatibility.
- **`UpdateStoryDependenciesUseCase.test.ts` & new `UpdateStoryUseCase.test.ts`**:
  - Story edits create a new version (`v1 -> v2`, returned on the response), persist immutable revision snapshot, update `normativeContentHash`, and eagerly invalidate approved `EpicStorySetRevision` / `EpicCompilationCandidate` approval via `invalidateCandidateApproval` (marking `approvalStatus = 'stale'`).
  - `UpdateStoryDependenciesUseCase` preserves retained rationales and fails closed with `MissingStoryDependencyRationaleError` when adding a new dependency without rationale on a rich story.
  - Optimistic concurrency conflict on stale `expectedVersion`.
  - Rejection of missing IDs, self-edges, cycles, parent trackers, and operator seed tasks (`SEED-01`).
- **`EpicStorySetUseCases.test.ts` & `test/integration/epic-story-set.test.ts`**:
  - End-to-end compilation of rich stories (greenfield, simple/lightweight, brownfield, UI with pinned `initiativeDesignPackage` + `productDesignSystem` + multi-viewport `screenTargets` + `assetRefs`, non-UI without design), approval/promotion (`promotedStorySnapshots` recorded; `ApproveEpicStorySetUseCase` updates `richSpecification`-only changes), post-approval story edit with unchanged `gherkinText` -> version increment + `STORY_SET_STALE` + `candidate.approvalStatus = 'stale'`, and stable topological execution order.
- **Adversarial fixtures**:
  - Placeholder AC story, bare-ID-only architecture checklist, pixel-identity visual AC, artificial linear chaining, parent tracker dependency (`#114`), operator seed task dependency (`SEED-01`), stale concurrent edit.
- **Persistence adapter contract & backup/restore tests**:
  - Both `PostgresRequirementsRepository` (PGlite) and `FilesystemRequirementsRepository` round-trip `richSpecification`, `normativeContentHash`, `story_revisions`, and `promotedStorySnapshots`; both `PostgresEpicCompilationRepository` and `FilesystemEpicCompilationRepository` implement and pass `invalidateCandidateApproval` and `promotedStorySnapshots` round-trip tests; backup/restore preserves all fields.

### 2.3 Browser Tests (`apps/web`)
- Extend `apps/web/test/browser/epic-story-set.spec.ts` (and/or `engineering-handoff.spec.ts`) to verify UI rendering of rich AC sections (behavioral, negative, architecture, visual), prerequisite rationales, deterministic execution order, and stale-candidate indicator after a story edit.

---

## 3. Validation Approach

Run all repository quality gates from the workspace root and report actual results:
1. `pnpm typecheck`
2. `pnpm lint`
3. `pnpm boundaries` (dependency-cruiser Clean Architecture enforcement)
4. `pnpm format`
5. `pnpm test` (domain, contracts, orchestrator unit, web unit)
6. `pnpm test:integration` (including PGlite persistence & E5 integration suites)
7. `pnpm test:browser` (Playwright browser verification for updated E5/handoff UI)

Accumulated review findings ledger:

```
### UNRESOLVED BLOCKING FINDINGS:
- **[AC-1] [HIGH]** Failed requirement: [AC-4] Graph rejects missing IDs, self-edges and cycles, produces deterministic order and represents actual producer-consumer needs.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-4] Graph rejects missing IDs, self-edges and cycles, produces deterministic order and represents actual producer-consumer needs.
  Source: spec-review (iteration 0)

- **[AC-2] [HIGH]** Failed requirement: [AC-5] Story hash includes normative sections; edits create version and invalidate candidate approval.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-5] Story hash includes normative sections; edits create version and invalidate candidate approval.
  Source: spec-review (iteration 0)

- **[AC-3] [HIGH]** Failed requirement: [AC-6] Tests cover missing AC, invalid dependencies, stale edits, coverage and stable order.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-6] Tests cover missing AC, invalid dependencies, stale edits, coverage and stable order.
  Source: spec-review (iteration 0)

- **[AC-4] [HIGH]** Failed requirement: [REQ-DESIGN-1] For UI stories include applicable exact visual contract references, screen/route/state/viewport, existing component/token reuse, responsive/interaction/accessibility expectations and objective visual verification steps. Distinguish behavioral AC from visual AC; specify Playwright screenshot/inspection or stable visual regression only when meaningful, not arbitrary pixel identity. Actual images must accompany handoff through #147/#148.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [REQ-DESIGN-1] For UI stories include applicable exact visual contract references, screen/route/state/viewport, existing component/token reuse, responsive/interaction/accessibility expectations and objective visual verification steps. Distinguish behavioral AC from visual AC; specify Playwright screenshot/inspection or stable visual regression only when meaningful, not arbitrary pixel identity. Actual images must accompany handoff through #147/#148.
  Source: spec-review (iteration 0)

- **[AC-5] [HIGH]** Failed requirement: [DESIGN-1] 2.1 Rich Normative Story Specification (`Story` & `StoryRecord`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-1] 2.1 Rich Normative Story Specification (`Story` & `StoryRecord`)
  Source: spec-review (iteration 0)

- **[AC-6] [HIGH]** Failed requirement: [DESIGN-2] Extend `Story` in `packages/domain/src/requirements/Story.ts` and `StoryRecord` in `apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts` with an optional, canonically structured `richSpecification?: StoryRichSpecification` and `normativeContentHash?: string`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-2] Extend `Story` in `packages/domain/src/requirements/Story.ts` and `StoryRecord` in `apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts` with an optional, canonically structured `richSpecification?: StoryRichSpecification` and `normativeContentHash?: string`.
  Source: spec-review (iteration 0)

- **[AC-7] [HIGH]** Failed requirement: [DESIGN-3] Provenance Layer Separation
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-3] Provenance Layer Separation
  Source: spec-review (iteration 0)

- **[AC-8] [HIGH]** Failed requirement: [DESIGN-4] Story and projection metadata strictly preserve the three existing provenance layers without conflating configuration with measured execution or normative content:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-4] Story and projection metadata strictly preserve the three existing provenance layers without conflating configuration with measured execution or normative content:
  Source: spec-review (iteration 0)

- **[AC-9] [HIGH]** Failed requirement: [DESIGN-5] **`declaredProvenance`** (`requested / declared`): `baselineId`, `requirementRevisionIds`, `policyConstraintRevisionIds`, `engineeringDecisionIds`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-5] **`declaredProvenance`** (`requested / declared`): `baselineId`, `requirementRevisionIds`, `policyConstraintRevisionIds`, `engineeringDecisionIds`.
  Source: spec-review (iteration 0)

- **[AC-10] [HIGH]** Failed requirement: [DESIGN-6] **`configuredExecution`** (`configured / executed`): `provider`, `model`, `artifactType`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-6] **`configuredExecution`** (`configured / executed`): `provider`, `model`, `artifactType`.
  Source: spec-review (iteration 0)

- **[AC-11] [HIGH]** Failed requirement: [DESIGN-7] **`measuredVerification`** (`measured / verified`): `repairsNeeded`, `attemptCount`, `contentHash` (`sha256(gherkinText)`), `verifiedAt`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-7] **`measuredVerification`** (`measured / verified`): `repairsNeeded`, `attemptCount`, `contentHash` (`sha256(gherkinText)`), `verifiedAt`.
  Source: spec-review (iteration 0)

- **[AC-12] [HIGH]** Failed requirement: [DESIGN-8] **Normative specification identity**: `normativeContentHash` (`sha256(canonicalJsonStringify(normativeFields))`), stored as a dedicated field on `Story`, `StoryRecord`, and `StoryDto` rather than overloading `measuredVerification.contentHash`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-8] **Normative specification identity**: `normativeContentHash` (`sha256(canonicalJsonStringify(normativeFields))`), stored as a dedicated field on `Story`, `StoryRecord`, and `StoryDto` rather than overloading `measuredVerification.contentHash`.
  Source: spec-review (iteration 0)

- **[AC-13] [HIGH]** Failed requirement: [DESIGN-9] Structure of `StoryRichSpecification`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-9] Structure of `StoryRichSpecification`
  Source: spec-review (iteration 0)

- **[AC-14] [HIGH]** Failed requirement: [DESIGN-10] **`objective: string`** — Concise, measurable delivery outcome for the story (non-empty, non-placeholder, no fenced code/file lists/hour estimates/GitHub issue numbers).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-10] **`objective: string`** — Concise, measurable delivery outcome for the story (non-empty, non-placeholder, no fenced code/file lists/hour estimates/GitHub issue numbers).
  Source: spec-review (iteration 0)

- **[AC-15] [HIGH]** Failed requirement: [DESIGN-11] **`inScope: readonly string[]` and `outOfScope: readonly string[]`** — Explicit scope boundaries and exclusions.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-11] **`inScope: readonly string[]` and `outOfScope: readonly string[]`** — Explicit scope boundaries and exclusions.
  Source: spec-review (iteration 0)

- **[AC-16] [HIGH]** Failed requirement: [DESIGN-12] **`businessRules: readonly NormativeStoryRule[]`** — Each rule carries `{ ruleId, normativeText, sourceRefIds: readonly string[], authorityKind: 'requirement-revision' | 'policy-constraint' | 'engineering-decision' | 'founder-decision' }`. Distinguishes exact revision references from actual substantive normative text (bare IDs alone fail validation).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-12] **`businessRules: readonly NormativeStoryRule[]`** — Each rule carries `{ ruleId, normativeText, sourceRefIds: readonly string[], authorityKind: 'requirement-revision' | 'policy-constraint' | 'engineering-decision' | 'founder-decision' }`. Distinguishes exact revision references from actual substantive normative text (bare IDs alone fail validation).
  Source: spec-review (iteration 0)

- **[AC-17] [HIGH]** Failed requirement: [DESIGN-13] **`nfrs: readonly NormativeStoryNfr[]`** — Applicable non-functional requirements `{ nfrId, category, normativeText, measurableTarget, sourceRefIds }` (only when applicable; not forced as empty boilerplate).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-13] **`nfrs: readonly NormativeStoryNfr[]`** — Applicable non-functional requirements `{ nfrId, category, normativeText, measurableTarget, sourceRefIds }` (only when applicable; not forced as empty boilerplate).
  Source: spec-review (iteration 0)

- **[AC-18] [HIGH]** Failed requirement: [DESIGN-14] **`sharedContractInputsOutputs: readonly StorySharedContractRef[]`** — Explicit shared contract inputs/outputs `{ contractKey, direction: 'produces' | 'consumes' | 'both', normativeSummary, sharedSolutionDesignRevisionId?, sharedSolutionDesignDigest? }`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-14] **`sharedContractInputsOutputs: readonly StorySharedContractRef[]`** — Explicit shared contract inputs/outputs `{ contractKey, direction: 'produces' | 'consumes' | 'both', normativeSummary, sharedSolutionDesignRevisionId?, sharedSolutionDesignDigest? }`.
  Source: spec-review (iteration 0)

- **[AC-19] [HIGH]** Failed requirement: [DESIGN-15] **`behavioralAc: readonly BehavioralAcceptanceCriterion[]`** — Explicit measurable behavioral AC items:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-15] **`behavioralAc: readonly BehavioralAcceptanceCriterion[]`** — Explicit measurable behavioral AC items:
  Source: spec-review (iteration 0)

- **[AC-20] [HIGH]** Failed requirement: [DESIGN-16] `acId`, `statement` (substantive measurable outcome), `verificationMethod` (e.g. unit/integration/API assertion), `requirementRevisionIds` (exact accepted revisions), `policyConstraintRevisionIds?`, `scenarioId?`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-16] `acId`, `statement` (substantive measurable outcome), `verificationMethod` (e.g. unit/integration/API assertion), `requirementRevisionIds` (exact accepted revisions), `policyConstraintRevisionIds?`, `scenarioId?`.
  Source: spec-review (iteration 0)

- **[AC-21] [HIGH]** Failed requirement: [DESIGN-17] Strictly separated from `architectureAc` and `visualAc`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-17] Strictly separated from `architectureAc` and `visualAc`.
  Source: spec-review (iteration 0)

- **[AC-22] [HIGH]** Failed requirement: [DESIGN-18] **`negativeCases: readonly NegativeAcceptanceCase[]`** — Applicable negative, authorization, validation, and failure/error cases:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-18] **`negativeCases: readonly NegativeAcceptanceCase[]`** — Applicable negative, authorization, validation, and failure/error cases:
  Source: spec-review (iteration 0)

- **[AC-23] [HIGH]** Failed requirement: [DESIGN-19] `caseId`, `category: 'authorization' | 'validation' | 'error-handling' | 'concurrency' | 'boundary-failure' | 'not-applicable'`, `trigger`, `expectedOutcome`, `requirementRevisionIds`, `policyConstraintRevisionIds?`, `scenarioId?`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-19] `caseId`, `category: 'authorization' | 'validation' | 'error-handling' | 'concurrency' | 'boundary-failure' | 'not-applicable'`, `trigger`, `expectedOutcome`, `requirementRevisionIds`, `policyConstraintRevisionIds?`, `scenarioId?`.
  Source: spec-review (iteration 0)

- **[AC-24] [HIGH]** Failed requirement: [DESIGN-20] When a story legitimately has no auth/error surface (e.g., pure deterministic value-object helper), an explicit `not-applicable` rationale is permitted rather than forcing fake cases; otherwise at least one concrete negative/failure case is required.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-20] When a story legitimately has no auth/error surface (e.g., pure deterministic value-object helper), an explicit `not-applicable` rationale is permitted rather than forcing fake cases; otherwise at least one concrete negative/failure case is required.
  Source: spec-review (iteration 0)

- **[AC-25] [HIGH]** Failed requirement: [DESIGN-21] **`prerequisiteLinks: readonly StoryPrerequisiteLink[]`** — Direct executable prerequisites with producer-consumer rationale:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-21] **`prerequisiteLinks: readonly StoryPrerequisiteLink[]`** — Direct executable prerequisites with producer-consumer rationale:
  Source: spec-review (iteration 0)

- **[AC-26] [HIGH]** Failed requirement: [DESIGN-22] `{ storyId: StoryId, dependencyKind: 'domain-foundation' | 'contract-producer' | 'data-model' | 'ui-shared-shell' | 'integration-prerequisite', rationale: string, producedArtifactOrContract?: string }`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-22] `{ storyId: StoryId, dependencyKind: 'domain-foundation' | 'contract-producer' | 'data-model' | 'ui-shared-shell' | 'integration-prerequisite', rationale: string, producedArtifactOrContract?: string }`.
  Source: spec-review (iteration 0)

- **[AC-27] [HIGH]** Failed requirement: [DESIGN-23] **Conditional Synchronization Invariant**: Whenever `richSpecification` is present on `CreateStoryParams` in `createStory()`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-23] **Conditional Synchronization Invariant**: Whenever `richSpecification` is present on `CreateStoryParams` in `createStory()`:
  Source: spec-review (iteration 0)

- **[AC-28] [HIGH]** Failed requirement: [DESIGN-24] If `params.dependencies` is omitted, `dependencies` is derived deterministically from `prerequisiteLinks.map((l) => l.storyId)` (deduplicated and sorted).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-24] If `params.dependencies` is omitted, `dependencies` is derived deterministically from `prerequisiteLinks.map((l) => l.storyId)` (deduplicated and sorted).
  Source: spec-review (iteration 0)

- **[AC-29] [HIGH]** Failed requirement: [DESIGN-25] If both `params.dependencies` and `prerequisiteLinks` are provided, `createStory()` enforces exact set-equality between `dependencies` and `prerequisiteLinks.map((l) => l.storyId)` and throws `StoryInvariantViolationError` on any mismatch.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-25] If both `params.dependencies` and `prerequisiteLinks` are provided, `createStory()` enforces exact set-equality between `dependencies` and `prerequisiteLinks.map((l) => l.storyId)` and throws `StoryInvariantViolationError` on any mismatch.
  Source: spec-review (iteration 0)

- **[AC-30] [HIGH]** Failed requirement: [DESIGN-26] Duplicate `storyId` entries in `prerequisiteLinks` or empty `rationale` strings are rejected with `StoryInvariantViolationError`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-26] Duplicate `storyId` entries in `prerequisiteLinks` or empty `rationale` strings are rejected with `StoryInvariantViolationError`.
  Source: spec-review (iteration 0)

- **[AC-31] [HIGH]** Failed requirement: [DESIGN-27] **`architectureAc?: StoryArchitectureAcceptanceCriteria`** — Present when architecture policy/model rules apply to the story (never forced on simple/non-applicable stories):
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-27] **`architectureAc?: StoryArchitectureAcceptanceCriteria`** — Present when architecture policy/model rules apply to the story (never forced on simple/non-applicable stories):
  Source: spec-review (iteration 0)

- **[AC-32] [HIGH]** Failed requirement: [DESIGN-28] `policyRevisionId`, `policyDigest`, optional `architectureFoundationRevisionId`, `architectureFoundationContentDigest`, `executableFoundationStoryKey?`, `boundedContextKey?`, `layerScope: readonly FoundationLayerKind[]`, `requiredInvariantIds: readonly string[]`, `allowedInteractionContractKeys: readonly string[]`, `adrKeys: readonly string[]`, `appliedExceptionRefs: readonly { exceptionId: string; exceptionDigest: string }[]` (conserving all traceability fields from `StoryArchitectureTraceability` in `EpicStorySet.ts`), `normativeRules: readonly { ruleKey, normativeText, verificationMechanism }[]` (covering applicable domain invariants, dependency direction, allowed cross-context contracts, application ports, composition root), `verificationCommandsOrTests: readonly { kind: 'boundary-check' | 'invariant-test' | 'contract-test' | 'ci-gate' | 'command', target, description }[]`, `seededGateEvidenceNote?: string` vs `storyAdditionalWork: readonly string[]` (explicitly distinguishing pre-existing operator-seeded repository gates from new code/test work required in the story).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-28] `policyRevisionId`, `policyDigest`, optional `architectureFoundationRevisionId`, `architectureFoundationContentDigest`, `executableFoundationStoryKey?`, `boundedContextKey?`, `layerScope: readonly FoundationLayerKind[]`, `requiredInvariantIds: readonly string[]`, `allowedInteractionContractKeys: readonly string[]`, `adrKeys: readonly string[]`, `appliedExceptionRefs: readonly { exceptionId: string; exceptionDigest: string }[]` (conserving all traceability fields from `StoryArchitectureTraceability` in `EpicStorySet.ts`), `normativeRules: readonly { ruleKey, normativeText, verificationMechanism }[]` (covering applicable domain invariants, dependency direction, allowed cross-context contracts, application ports, composition root), `verificationCommandsOrTests: readonly { kind: 'boundary-check' | 'invariant-test' | 'contract-test' | 'ci-gate' | 'command', target, description }[]`, `seededGateEvidenceNote?: string` vs `storyAdditionalWork: readonly string[]` (explicitly distinguishing pre-existing operator-seeded repository gates from new code/test work required in the story).
  Source: spec-review (iteration 0)

- **[AC-33] [HIGH]** Failed requirement: [DESIGN-29] Rejects generic pattern checklists (e.g. "follow clean architecture", "apply DDD") and bare inaccessible rule IDs without normative text.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-29] Rejects generic pattern checklists (e.g. "follow clean architecture", "apply DDD") and bare inaccessible rule IDs without normative text.
  Source: spec-review (iteration 0)

- **[AC-34] [HIGH]** Failed requirement: [DESIGN-30] **Conditional Invariant**: When `architectureFoundationRevisionId` is present, `architectureFoundationContentDigest` is required (64-char SHA-256). When `appliedExceptionRefs` are present in the effective policy for the story, they must be conserved in `architectureAc.appliedExceptionRefs`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-30] **Conditional Invariant**: When `architectureFoundationRevisionId` is present, `architectureFoundationContentDigest` is required (64-char SHA-256). When `appliedExceptionRefs` are present in the effective policy for the story, they must be conserved in `architectureAc.appliedExceptionRefs`.
  Source: spec-review (iteration 0)

- **[AC-35] [HIGH]** Failed requirement: [DESIGN-31] **`visualAc?: StoryVisualAcceptanceCriteria`** — Present only for UI stories (non-UI stories omit `visualAc` and are never blocked for lacking design AC):
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-31] **`visualAc?: StoryVisualAcceptanceCriteria`** — Present only for UI stories (non-UI stories omit `visualAc` and are never blocked for lacking design AC):
  Source: spec-review (iteration 0)

- **[AC-36] [HIGH]** Failed requirement: [DESIGN-32] `visualIntentContractRevisionId`, `visualIntentContractDigest` (both 64-char SHA-256 / typed ID).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-32] `visualIntentContractRevisionId`, `visualIntentContractDigest` (both 64-char SHA-256 / typed ID).
  Source: spec-review (iteration 0)

- **[AC-37] [HIGH]** Failed requirement: [DESIGN-33] `productDesignSystemRevisionId?`, `productDesignSystemDigest?` (conditionally required when `EpicVisualIntentContractRevision.pinnedInputs.productDesignSystem` is pinned).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-33] `productDesignSystemRevisionId?`, `productDesignSystemDigest?` (conditionally required when `EpicVisualIntentContractRevision.pinnedInputs.productDesignSystem` is pinned).
  Source: spec-review (iteration 0)

- **[AC-38] [HIGH]** Failed requirement: [DESIGN-34] `initiativeDesignPackageRevisionId?`, `initiativeDesignPackageDigest?` (conditionally required when `EpicVisualIntentContractRevision.pinnedInputs.initiativeDesignPackage` is pinned).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-34] `initiativeDesignPackageRevisionId?`, `initiativeDesignPackageDigest?` (conditionally required when `EpicVisualIntentContractRevision.pinnedInputs.initiativeDesignPackage` is pinned).
  Source: spec-review (iteration 0)

- **[AC-39] [HIGH]** Failed requirement: [DESIGN-35] `designAuthorityDisclaimer: 'visual-intent-only-not-business-authority'`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-35] `designAuthorityDisclaimer: 'visual-intent-only-not-business-authority'`.
  Source: spec-review (iteration 0)

- **[AC-40] [HIGH]** Failed requirement: [DESIGN-36] `screenTargets: readonly StoryVisualScreenTarget[]` where each entry has:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-36] `screenTargets: readonly StoryVisualScreenTarget[]` where each entry has:
  Source: spec-review (iteration 0)

- **[AC-41] [HIGH]** Failed requirement: [DESIGN-37] `screenId: string`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-37] `screenId: string`
  Source: spec-review (iteration 0)

- **[AC-42] [HIGH]** Failed requirement: [DESIGN-38] `screenRevisionRef?: string` (conditionally required when `productDesignSystemRevisionId` or `initiativeDesignPackageRevisionId` is pinned, identifying the exact approved screen revision/locator)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-38] `screenRevisionRef?: string` (conditionally required when `productDesignSystemRevisionId` or `initiativeDesignPackageRevisionId` is pinned, identifying the exact approved screen revision/locator)
  Source: spec-review (iteration 0)

- **[AC-43] [HIGH]** Failed requirement: [DESIGN-39] `route: string`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-39] `route: string`
  Source: spec-review (iteration 0)

- **[AC-44] [HIGH]** Failed requirement: [DESIGN-40] `viewports: readonly string[]` (non-empty array supporting multi-viewport coverage from `VisualIntentScreenSpec.viewports`, e.g. `['mobile-375x812', 'desktop-1440x900']`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-40] `viewports: readonly string[]` (non-empty array supporting multi-viewport coverage from `VisualIntentScreenSpec.viewports`, e.g. `['mobile-375x812', 'desktop-1440x900']`)
  Source: spec-review (iteration 0)

- **[AC-45] [HIGH]** Failed requirement: [DESIGN-41] `states: readonly string[]` (non-empty)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-41] `states: readonly string[]` (non-empty)
  Source: spec-review (iteration 0)

- **[AC-46] [HIGH]** Failed requirement: [DESIGN-42] `assetRefs: readonly { locator: string; assetRelativePath: string; contentHash: string }[]` (conserving `VisualIntentSourceReference` locator, relative path, and 64-char SHA-256 `contentHash` so downstream `#147`/`#148` can bundle exact image files directly from the self-contained story contract without undocumented inference).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-42] `assetRefs: readonly { locator: string; assetRelativePath: string; contentHash: string }[]` (conserving `VisualIntentSourceReference` locator, relative path, and 64-char SHA-256 `contentHash` so downstream `#147`/`#148` can bundle exact image files directly from the self-contained story contract without undocumented inference).
  Source: spec-review (iteration 0)

- **[AC-47] [HIGH]** Failed requirement: [DESIGN-43] `componentAndTokenReuse: readonly string[]` (existing components/tokens to reuse rather than raw reference HTML/CSS).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-43] `componentAndTokenReuse: readonly string[]` (existing components/tokens to reuse rather than raw reference HTML/CSS).
  Source: spec-review (iteration 0)

- **[AC-48] [HIGH]** Failed requirement: [DESIGN-44] `responsiveExpectations: readonly string[]`, `interactionExpectations: readonly string[]`, `accessibilityExpectations: readonly string[]`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-44] `responsiveExpectations: readonly string[]`, `interactionExpectations: readonly string[]`, `accessibilityExpectations: readonly string[]`.
  Source: spec-review (iteration 0)

- **[AC-49] [HIGH]** Failed requirement: [DESIGN-45] `visualVerificationChecks: readonly { checkId, kind: 'playwright-screenshot-inspection' | 'stable-visual-regression' | 'a11y-assertion' | 'responsive-layout-assertion' | 'state-transition-assertion', target, expectation, meaningfulRationale }[]`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-45] `visualVerificationChecks: readonly { checkId, kind: 'playwright-screenshot-inspection' | 'stable-visual-regression' | 'a11y-assertion' | 'responsive-layout-assertion' | 'state-transition-assertion', target, expectation, meaningfulRationale }[]`.
  Source: spec-review (iteration 0)

- **[AC-50] [HIGH]** Failed requirement: [DESIGN-46] Deterministically rejects arbitrary pixel-identity language (e.g., "pixel-perfect", "0px diff", "exact pixel match", "byte-identical screenshot") while allowing meaningful Playwright screenshot inspection or stable visual regression.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-46] Deterministically rejects arbitrary pixel-identity language (e.g., "pixel-perfect", "0px diff", "exact pixel match", "byte-identical screenshot") while allowing meaningful Playwright screenshot inspection or stable visual regression.
  Source: spec-review (iteration 0)

- **[AC-51] [HIGH]** Failed requirement: [DESIGN-47] **Rationale for backward compatibility**: Keeping `richSpecification` optional on `Story` / `StoryRecord` preserves 100% compatibility with Phase 1–4 unit, integration, and exit-gate tests and legacy fixture stores (`.review-fixture-store/stories/`). Whenever `richSpecification` is supplied—or when E5 story-set compilation (`CompileEpicStorySetUseCase` / `EpicStorySetValidator`) or strict readiness policy (`requireRichAcceptanceCriteria: true`) runs—all rich invariants fail closed.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-47] **Rationale for backward compatibility**: Keeping `richSpecification` optional on `Story` / `StoryRecord` preserves 100% compatibility with Phase 1–4 unit, integration, and exit-gate tests and legacy fixture stores (`.review-fixture-store/stories/`). Whenever `richSpecification` is supplied—or when E5 story-set compilation (`CompileEpicStorySetUseCase` / `EpicStorySetValidator`) or strict readiness policy (`requireRichAcceptanceCriteria: true`) runs—all rich invariants fail closed.
  Source: spec-review (iteration 0)

- **[AC-52] [HIGH]** Failed requirement: [DESIGN-48] ---
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-48] ---
  Source: spec-review (iteration 0)

- **[AC-53] [HIGH]** Failed requirement: [DESIGN-49] 2.2 Normative Text vs. References & Anti-Placeholder Deterministic Rules
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-49] 2.2 Normative Text vs. References & Anti-Placeholder Deterministic Rules
  Source: spec-review (iteration 0)

- **[AC-54] [HIGH]** Failed requirement: [DESIGN-50] Create a pure domain validator module `packages/domain/src/requirements/StoryAcceptanceCriteriaValidator.ts` (exported from `@solutions-studio/domain`) implementing deterministic rules:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-50] Create a pure domain validator module `packages/domain/src/requirements/StoryAcceptanceCriteriaValidator.ts` (exported from `@solutions-studio/domain`) implementing deterministic rules:
  Source: spec-review (iteration 0)

- **[AC-55] [HIGH]** Failed requirement: [DESIGN-51] **Placeholder AC rejection**: Rejects vacuous or placeholder statements (`TODO`, `TBD`, `placeholder`, `AC1`, `works as expected`, `handles errors appropriately`, `meets requirements`, `implement feature`, etc.) in `objective`, `behavioralAc`, `negativeCases`, `architectureAc`, `visualAc`, and Gherkin `Then` steps.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-51] **Placeholder AC rejection**: Rejects vacuous or placeholder statements (`TODO`, `TBD`, `placeholder`, `AC1`, `works as expected`, `handles errors appropriately`, `meets requirements`, `implement feature`, etc.) in `objective`, `behavioralAc`, `negativeCases`, `architectureAc`, `visualAc`, and Gherkin `Then` steps.
  Source: spec-review (iteration 0)

- **[AC-56] [HIGH]** Failed requirement: [DESIGN-52] **Substantive normative text vs. references**: Every normative rule/AC item must contain substantive prose (minimum semantic content beyond bare IDs like `REQ-001-R1`, `POL-001`, `ADR-01`) alongside its exact accepted revision/ID reference.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-52] **Substantive normative text vs. references**: Every normative rule/AC item must contain substantive prose (minimum semantic content beyond bare IDs like `REQ-001-R1`, `POL-001`, `ADR-01`) alongside its exact accepted revision/ID reference.
  Source: spec-review (iteration 0)

- **[AC-57] [HIGH]** Failed requirement: [DESIGN-53] **Out-of-scope / planning leakage rejection**: Deterministically rejects:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-53] **Out-of-scope / planning leakage rejection**: Deterministically rejects:
  Source: spec-review (iteration 0)

- **[AC-58] [HIGH]** Failed requirement: [DESIGN-54] Hour/day/story-point estimates (`\b\d+\s*(?:hours?|hrs?|days?|story\s*points?)\b`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-54] Hour/day/story-point estimates (`\b\d+\s*(?:hours?|hrs?|days?|story\s*points?)\b`)
  Source: spec-review (iteration 0)

- **[AC-59] [HIGH]** Failed requirement: [DESIGN-55] Implementation file-path task lists (`apps/.../*.ts`, `packages/.../*.tsx`, `src/.../*.sql`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-55] Implementation file-path task lists (`apps/.../*.ts`, `packages/.../*.tsx`, `src/.../*.sql`)
  Source: spec-review (iteration 0)

- **[AC-60] [HIGH]** Failed requirement: [DESIGN-56] Fenced implementation code blocks (` ``` `)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-56] Fenced implementation code blocks (` ``` `)
  Source: spec-review (iteration 0)

- **[AC-61] [HIGH]** Failed requirement: [DESIGN-57] GitHub issue numbers (`#\d+`, `github.com/.*/issues/\d+`) in normative story content or prerequisites
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-57] GitHub issue numbers (`#\d+`, `github.com/.*/issues/\d+`) in normative story content or prerequisites
  Source: spec-review (iteration 0)

- **[AC-62] [HIGH]** Failed requirement: [DESIGN-58] Cross-repo batch references
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-58] Cross-repo batch references
  Source: spec-review (iteration 0)

- **[AC-63] [HIGH]** Failed requirement: [DESIGN-59] **Architecture proportionality & conditional invariants**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-59] **Architecture proportionality & conditional invariants**:
  Source: spec-review (iteration 0)

- **[AC-64] [HIGH]** Failed requirement: [DESIGN-60] For `lightweight-layered` / simple CRUD policies, do not require DDD aggregates, bounded contexts, or speculative ports.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-60] For `lightweight-layered` / simple CRUD policies, do not require DDD aggregates, bounded contexts, or speculative ports.
  Source: spec-review (iteration 0)

- **[AC-65] [HIGH]** Failed requirement: [DESIGN-61] For `preserve-existing` brownfield policies, do not require greenfield bootstrap/foundation migration rules.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-61] For `preserve-existing` brownfield policies, do not require greenfield bootstrap/foundation migration rules.
  Source: spec-review (iteration 0)

- **[AC-66] [HIGH]** Failed requirement: [DESIGN-62] When an architecture policy/foundation applies to a story, require exact `policyRevisionId`/`policyDigest`, `adrKeys` and `appliedExceptionRefs` (when exceptions are active), substantive applicable rules, objective verification commands or boundary/invariant tests, and clear separation of pre-existing seeded gate evidence from story work.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-62] When an architecture policy/foundation applies to a story, require exact `policyRevisionId`/`policyDigest`, `adrKeys` and `appliedExceptionRefs` (when exceptions are active), substantive applicable rules, objective verification commands or boundary/invariant tests, and clear separation of pre-existing seeded gate evidence from story work.
  Source: spec-review (iteration 0)

- **[AC-67] [HIGH]** Failed requirement: [DESIGN-63] Never allow operator-only seed checklist items (e.g., `architectureFoundation.bootstrapSpecification.checklistItems[].stepId`, repo creation, branch protection, CI check setup, SDLC repo registration) as story work or executable prerequisites.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-63] Never allow operator-only seed checklist items (e.g., `architectureFoundation.bootstrapSpecification.checklistItems[].stepId`, repo creation, branch protection, CI check setup, SDLC repo registration) as story work or executable prerequisites.
  Source: spec-review (iteration 0)

- **[AC-68] [HIGH]** Failed requirement: [DESIGN-64] **UI vs. Non-UI proportionality & conditional invariants**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-64] **UI vs. Non-UI proportionality & conditional invariants**:
  Source: spec-review (iteration 0)

- **[AC-69] [HIGH]** Failed requirement: [DESIGN-65] Non-UI stories (`sliceKind !== 'ui-capability'` and no `uiDesignRefs` / no `visualAc`) pass `visual-ac-valid` with no `visualAc` required.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-65] Non-UI stories (`sliceKind !== 'ui-capability'` and no `uiDesignRefs` / no `visualAc`) pass `visual-ac-valid` with no `visualAc` required.
  Source: spec-review (iteration 0)

- **[AC-70] [HIGH]** Failed requirement: [DESIGN-66] UI stories with an active `visualIntentContract` must include `visualAc` pinned to exact approved contract, `productDesignSystem` (when pinned), and `initiativeDesignPackage` (when pinned) revisions/digests, with non-empty `viewports`, `states`, `screenRevisionRef` (when package/system revisions are pinned), `assetRefs` (`locator`, `assetRelativePath`, 64-char SHA-256 `contentHash`), component/token reuse, responsive/interaction/accessibility expectations, and meaningful visual verification (rejecting pixel-identity claims).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-66] UI stories with an active `visualIntentContract` must include `visualAc` pinned to exact approved contract, `productDesignSystem` (when pinned), and `initiativeDesignPackage` (when pinned) revisions/digests, with non-empty `viewports`, `states`, `screenRevisionRef` (when package/system revisions are pinned), `assetRefs` (`locator`, `assetRelativePath`, 64-char SHA-256 `contentHash`), component/token reuse, responsive/interaction/accessibility expectations, and meaningful visual verification (rejecting pixel-identity claims).
  Source: spec-review (iteration 0)

- **[AC-71] [HIGH]** Failed requirement: [DESIGN-68] 2.3 Gherkin Validation Extensions (`GherkinValidatorAdapter`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-68] 2.3 Gherkin Validation Extensions (`GherkinValidatorAdapter`)
  Source: spec-review (iteration 0)

- **[AC-72] [HIGH]** Failed requirement: [DESIGN-69] Extend `IGherkinValidatorGateway` (`ParsedGherkinDocument`, `ParsedGherkinScenario`) and `GherkinValidatorAdapter`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-69] Extend `IGherkinValidatorGateway` (`ParsedGherkinDocument`, `ParsedGherkinScenario`) and `GherkinValidatorAdapter`:
  Source: spec-review (iteration 0)

- **[AC-73] [HIGH]** Failed requirement: [DESIGN-70] Parse optional structured tags/comments without breaking existing Gherkin inputs:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-70] Parse optional structured tags/comments without breaking existing Gherkin inputs:
  Source: spec-review (iteration 0)

- **[AC-74] [HIGH]** Failed requirement: [DESIGN-71] Scenario category tags: `@behavioral`, `@negative`, `@auth`, `@error`, `@architecture`, `@visual`, `@a11y`, `@responsive` -> `scenarioKind` / `categories`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-71] Scenario category tags: `@behavioral`, `@negative`, `@auth`, `@error`, `@architecture`, `@visual`, `@a11y`, `@responsive` -> `scenarioKind` / `categories`.
  Source: spec-review (iteration 0)

- **[AC-75] [HIGH]** Failed requirement: [DESIGN-72] Provenance header comments: `# @architecture-policy:`, `# @architecture-foundation:`, `# @visual-contract:`, `# @screen:`, `# @depends-on: STORY-1 (rationale: ...)`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-72] Provenance header comments: `# @architecture-policy:`, `# @architecture-foundation:`, `# @visual-contract:`, `# @screen:`, `# @depends-on: STORY-1 (rationale: ...)`.
  Source: spec-review (iteration 0)

- **[AC-76] [HIGH]** Failed requirement: [DESIGN-73] Add optional `validate(gherkinText, options?: { strictRichAc?: boolean })` (defaulting to `false` for Phase 1–4 compatibility):
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-73] Add optional `validate(gherkinText, options?: { strictRichAc?: boolean })` (defaulting to `false` for Phase 1–4 compatibility):
  Source: spec-review (iteration 0)

- **[AC-77] [HIGH]** Failed requirement: [DESIGN-74] In strict mode, reject placeholder `Then` assertions, scenarios missing a `Then` outcome, and missing `@requirements` provenance.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-74] In strict mode, reject placeholder `Then` assertions, scenarios missing a `Then` outcome, and missing `@requirements` provenance.
  Source: spec-review (iteration 0)

- **[AC-78] [HIGH]** Failed requirement: [DESIGN-76] 2.4 Executable Dependency Graph (`StoryDependencyGraph.ts`, `BuildStoryDependencyGraphUseCase`, `UpdateStoryDependenciesUseCase`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-76] 2.4 Executable Dependency Graph (`StoryDependencyGraph.ts`, `BuildStoryDependencyGraphUseCase`, `UpdateStoryDependenciesUseCase`)
  Source: spec-review (iteration 0)

- **[AC-79] [HIGH]** Failed requirement: [DESIGN-77] Extend the existing graph engine rather than replacing it:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-77] Extend the existing graph engine rather than replacing it:
  Source: spec-review (iteration 0)

- **[AC-80] [HIGH]** Failed requirement: [DESIGN-78] **Edge metadata**: Extend `StoryDependencyGraphEdge` with optional `rationale?: string`, `dependencyKind?: StoryPrerequisiteKind`, `producedArtifactOrContract?: string`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-78] **Edge metadata**: Extend `StoryDependencyGraphEdge` with optional `rationale?: string`, `dependencyKind?: StoryPrerequisiteKind`, `producedArtifactOrContract?: string`.
  Source: spec-review (iteration 0)

- **[AC-81] [HIGH]** Failed requirement: [DESIGN-79] **Non-executable prerequisite rejection**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-79] **Non-executable prerequisite rejection**:
  Source: spec-review (iteration 0)

- **[AC-82] [HIGH]** Failed requirement: [DESIGN-80] Reject missing story IDs (`missingNodeIds`), self-edges (`selfDependencies`), and cycles (`cycles`) via existing Tarjan SCC + Kahn validation.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-80] Reject missing story IDs (`missingNodeIds`), self-edges (`selfDependencies`), and cycles (`cycles`) via existing Tarjan SCC + Kahn validation.
  Source: spec-review (iteration 0)

- **[AC-83] [HIGH]** Failed requirement: [DESIGN-81] Add deterministic detection and rejection of **parent tracker references** (e.g., `#114`, `EPIC-*`, `TRACKER-*`, or explicit `nonExecutableIds` in validation context) and **operator-only task IDs** (`excludedOperatorSeedTaskIds` from `EpicArchitectureFoundation.bootstrapSpecification.checklistItems[].stepId` or `EpicDecompositionPlan.excludedOperatorSeedTaskIds`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-81] Add deterministic detection and rejection of **parent tracker references** (e.g., `#114`, `EPIC-*`, `TRACKER-*`, or explicit `nonExecutableIds` in validation context) and **operator-only task IDs** (`excludedOperatorSeedTaskIds` from `EpicArchitectureFoundation.bootstrapSpecification.checklistItems[].stepId` or `EpicDecompositionPlan.excludedOperatorSeedTaskIds`).
  Source: spec-review (iteration 0)

- **[AC-84] [HIGH]** Failed requirement: [DESIGN-82] **Producer-consumer rationale & artificial chaining detection**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-82] **Producer-consumer rationale & artificial chaining detection**:
  Source: spec-review (iteration 0)

- **[AC-85] [HIGH]** Failed requirement: [DESIGN-83] When `requireRationale` is enabled (or `prerequisiteLinks` are present), every edge must carry a non-empty producer-consumer rationale explaining what the prerequisite produces for the dependent.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-83] When `requireRationale` is enabled (or `prerequisiteLinks` are present), every edge must carry a non-empty producer-consumer rationale explaining what the prerequisite produces for the dependent.
  Source: spec-review (iteration 0)

- **[AC-86] [HIGH]** Failed requirement: [DESIGN-84] Detect redundant transitive edges (e.g., `A -> B -> C` plus redundant `A -> C` when `C` has no independent direct contract from `A`) and unjustified artificial linear chaining (diagnostic `artificialChainingWarnings` / strict validation errors when configured).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-84] Detect redundant transitive edges (e.g., `A -> B -> C` plus redundant `A -> C` when `C` has no independent direct contract from `A`) and unjustified artificial linear chaining (diagnostic `artificialChainingWarnings` / strict validation errors when configured).
  Source: spec-review (iteration 0)

- **[AC-87] [HIGH]** Failed requirement: [DESIGN-85] **Deterministic topological order**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-85] **Deterministic topological order**:
  Source: spec-review (iteration 0)

- **[AC-88] [HIGH]** Failed requirement: [DESIGN-86] Retain Kahn's algorithm with deterministic lexicographical tie-breaking on `storyId` among ready nodes, guaranteeing permutation invariance (shuffling input stories always produces the exact same `executionOrder`, `nodes`, `edges`, and serialized JSON).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-86] Retain Kahn's algorithm with deterministic lexicographical tie-breaking on `storyId` among ready nodes, guaranteeing permutation invariance (shuffling input stories always produces the exact same `executionOrder`, `nodes`, `edges`, and serialized JSON).
  Source: spec-review (iteration 0)

- **[AC-89] [HIGH]** Failed requirement: [DESIGN-87] If any validation error or cycle exists, `executionOrder` remains strictly `[]`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-87] If any validation error or cycle exists, `executionOrder` remains strictly `[]`.
  Source: spec-review (iteration 0)

- **[AC-90] [HIGH]** Failed requirement: [DESIGN-88] **Repository & context wiring**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-88] **Repository & context wiring**:
  Source: spec-review (iteration 0)

- **[AC-91] [HIGH]** Failed requirement: [DESIGN-89] Inject optional `IEpicCompilationRepository` and `IArchitecturePolicyRepository` into `BuildStoryDependencyGraphUseCase`, `EvaluateStoryReadinessUseCase`, and `UpdateStoryDependenciesUseCase` (wired in `composition.ts`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-89] Inject optional `IEpicCompilationRepository` and `IArchitecturePolicyRepository` into `BuildStoryDependencyGraphUseCase`, `EvaluateStoryReadinessUseCase`, and `UpdateStoryDependenciesUseCase` (wired in `composition.ts`).
  Source: spec-review (iteration 0)

- **[AC-92] [HIGH]** Failed requirement: [DESIGN-90] Introduce a shared application helper `resolveStoryScopeValidationContext({ baselineId, scope, epicCompilationRepo, architecturePolicyRepo })` that resolves active `EpicCompilationCandidate`, latest `EpicStorySetRevision`, `EpicArchitectureFoundationRevision` (`bootstrapSpecification.checklistItems` -> `excludedOperatorSeedTaskIds`), `EpicVisualIntentContractRevision`, and effective `ArchitecturePolicyRevision` + `appliedExceptions` for the baseline's initiative scope.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-90] Introduce a shared application helper `resolveStoryScopeValidationContext({ baselineId, scope, epicCompilationRepo, architecturePolicyRepo })` that resolves active `EpicCompilationCandidate`, latest `EpicStorySetRevision`, `EpicArchitectureFoundationRevision` (`bootstrapSpecification.checklistItems` -> `excludedOperatorSeedTaskIds`), `EpicVisualIntentContractRevision`, and effective `ArchitecturePolicyRevision` + `appliedExceptions` for the baseline's initiative scope.
  Source: spec-review (iteration 0)

- **[AC-93] [HIGH]** Failed requirement: [DESIGN-91] `BuildStoryDependencyGraphUseCase` passes resolved `nonExecutableIds` (combining `excludedOperatorSeedTaskIds` and any parent tracker IDs) and `requireRationale` into `buildStoryDependencyGraph(...)`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-91] `BuildStoryDependencyGraphUseCase` passes resolved `nonExecutableIds` (combining `excludedOperatorSeedTaskIds` and any parent tracker IDs) and `requireRationale` into `buildStoryDependencyGraph(...)`.
  Source: spec-review (iteration 0)

- **[AC-94] [HIGH]** Failed requirement: [DESIGN-92] `EvaluateStoryReadinessUseCase` uses `mapStoryRecordToDomainStory(storyRecord)` (conserving `richSpecification`, `normativeContentHash`, `version`, and `scope`) and populates `StoryReadinessEvaluationContext` with `architecturePolicy`, `architectureFoundation`, `visualIntentContract`, `excludedOperatorSeedTaskIds`, and `nonExecutableDependencyIds`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-92] `EvaluateStoryReadinessUseCase` uses `mapStoryRecordToDomainStory(storyRecord)` (conserving `richSpecification`, `normativeContentHash`, `version`, and `scope`) and populates `StoryReadinessEvaluationContext` with `architecturePolicy`, `architectureFoundation`, `visualIntentContract`, `excludedOperatorSeedTaskIds`, and `nonExecutableDependencyIds`.
  Source: spec-review (iteration 0)

- **[AC-95] [HIGH]** Failed requirement: [DESIGN-93] **`UpdateStoryDependenciesUseCase` synchronization & fail-closed rationale invariant**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-93] **`UpdateStoryDependenciesUseCase` synchronization & fail-closed rationale invariant**:
  Source: spec-review (iteration 0)

- **[AC-96] [HIGH]** Failed requirement: [DESIGN-94] `UpdateStoryDependenciesInput` accepts optional `prerequisiteLinks?: readonly StoryPrerequisiteLink[]` alongside `dependencies: readonly string[]`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-94] `UpdateStoryDependenciesInput` accepts optional `prerequisiteLinks?: readonly StoryPrerequisiteLink[]` alongside `dependencies: readonly string[]`.
  Source: spec-review (iteration 0)

- **[AC-97] [HIGH]** Failed requirement: [DESIGN-95] When `story.richSpecification` is present:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-95] When `story.richSpecification` is present:
  Source: spec-review (iteration 0)

- **[AC-98] [HIGH]** Failed requirement: [DESIGN-96] If `input.prerequisiteLinks` is provided, validate that every link has a non-empty `rationale` and that its `storyId` set equals `input.dependencies` (rejecting mismatches with `StoryInvariantViolationError`); update `richSpecification.prerequisiteLinks` atomically alongside `dependencies`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-96] If `input.prerequisiteLinks` is provided, validate that every link has a non-empty `rationale` and that its `storyId` set equals `input.dependencies` (rejecting mismatches with `StoryInvariantViolationError`); update `richSpecification.prerequisiteLinks` atomically alongside `dependencies`.
  Source: spec-review (iteration 0)

- **[AC-99] [HIGH]** Failed requirement: [DESIGN-97] If `input.prerequisiteLinks` is omitted: preserve existing `StoryPrerequisiteLink` entries for retained dependencies, remove links for dropped dependencies, and **fail closed** with `MissingStoryDependencyRationaleError` (HTTP 422) if any newly added dependency lacks a corresponding `StoryPrerequisiteLink` rationale.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-97] If `input.prerequisiteLinks` is omitted: preserve existing `StoryPrerequisiteLink` entries for retained dependencies, remove links for dropped dependencies, and **fail closed** with `MissingStoryDependencyRationaleError` (HTTP 422) if any newly added dependency lacks a corresponding `StoryPrerequisiteLink` rationale.
  Source: spec-review (iteration 0)

- **[AC-100] [HIGH]** Failed requirement: [DESIGN-99] 2.5 Normative Story Hash, Versioning on Edit, and Candidate Approval Invalidation
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-99] 2.5 Normative Story Hash, Versioning on Edit, and Candidate Approval Invalidation
  Source: spec-review (iteration 0)

- **[AC-101] [HIGH]** Failed requirement: [DESIGN-100] Normative Story Hash (`computeStoryNormativeHash`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-100] Normative Story Hash (`computeStoryNormativeHash`)
  Source: spec-review (iteration 0)

- **[AC-102] [HIGH]** Failed requirement: [DESIGN-101] Add a pure domain function `computeStoryNormativeHash(story)` in `packages/domain/src/requirements/Story.ts` using `canonicalJsonStringify` + `sha256Hex`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-101] Add a pure domain function `computeStoryNormativeHash(story)` in `packages/domain/src/requirements/Story.ts` using `canonicalJsonStringify` + `sha256Hex`.
  Source: spec-review (iteration 0)

- **[AC-103] [HIGH]** Failed requirement: [DESIGN-102] Covers all normative sections: `id`, `title`, `narrative`, `requirementRevisionIds` (sorted), `policyConstraintRevisionIds` (sorted), `scenarios`, `acceptanceCriteria`, `gherkinText`, `dependencies` (sorted), and canonicalized `richSpecification` (objective, inScope, outOfScope, businessRules, nfrs, sharedContractInputsOutputs, behavioralAc, negativeCases, prerequisiteLinks, architectureAc, visualAc).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-102] Covers all normative sections: `id`, `title`, `narrative`, `requirementRevisionIds` (sorted), `policyConstraintRevisionIds` (sorted), `scenarios`, `acceptanceCriteria`, `gherkinText`, `dependencies` (sorted), and canonicalized `richSpecification` (objective, inScope, outOfScope, businessRules, nfrs, sharedContractInputsOutputs, behavioralAc, negativeCases, prerequisiteLinks, architectureAc, visualAc).
  Source: spec-review (iteration 0)

- **[AC-104] [HIGH]** Failed requirement: [DESIGN-103] Strictly excludes volatile/non-normative fields (`version`, `createdAt`, `updatedAt`, `metadata.measuredVerification.verifiedAt`, `attemptCount`, `repairsNeeded`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-103] Strictly excludes volatile/non-normative fields (`version`, `createdAt`, `updatedAt`, `metadata.measuredVerification.verifiedAt`, `attemptCount`, `repairsNeeded`).
  Source: spec-review (iteration 0)

- **[AC-105] [HIGH]** Failed requirement: [DESIGN-104] **Projection hash compatibility**: Preserve `metadata.measuredVerification.contentHash = sha256(gherkinText)` so existing `GetEngineeringHandoffBundleUseCase` projection-to-story checks and Phase 1–4 tests remain intact, while adding `normativeContentHash` on `Story`, `StoryRecord`, and `StoryDto`, and verifying `story.normativeContentHash === computeStoryNormativeHash(story)` in `GetEngineeringHandoffBundleUseCase` when present.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-104] **Projection hash compatibility**: Preserve `metadata.measuredVerification.contentHash = sha256(gherkinText)` so existing `GetEngineeringHandoffBundleUseCase` projection-to-story checks and Phase 1–4 tests remain intact, while adding `normativeContentHash` on `Story`, `StoryRecord`, and `StoryDto`, and verifying `story.normativeContentHash === computeStoryNormativeHash(story)` in `GetEngineeringHandoffBundleUseCase` when present.
  Source: spec-review (iteration 0)

- **[AC-106] [HIGH]** Failed requirement: [DESIGN-105] Extend `computeStoryContentHash` in `apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts` so `v3` (and `matchesStoryContentHash`) incorporates `richSpecification` / `normativeContentHash` while keeping `v1`/`v2` backward-compatible for existing Phase 4 export mappings.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-105] Extend `computeStoryContentHash` in `apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts` so `v3` (and `matchesStoryContentHash`) incorporates `richSpecification` / `normativeContentHash` while keeping `v1`/`v2` backward-compatible for existing Phase 4 export mappings.
  Source: spec-review (iteration 0)

- **[AC-107] [HIGH]** Failed requirement: [DESIGN-106] Story Edits Create New Version & Preserve History
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-106] Story Edits Create New Version & Preserve History
  Source: spec-review (iteration 0)

- **[AC-108] [HIGH]** Failed requirement: [DESIGN-107] Introduce `UpdateStoryUseCase` (`PUT /api/stories/:storyId`) and extend `UpdateStoryDependenciesUseCase` (`PUT /api/stories/:storyId/dependencies`) to:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-107] Introduce `UpdateStoryUseCase` (`PUT /api/stories/:storyId`) and extend `UpdateStoryDependenciesUseCase` (`PUT /api/stories/:storyId/dependencies`) to:
  Source: spec-review (iteration 0)

- **[AC-109] [HIGH]** Failed requirement: [DESIGN-108] Run under `repository.withBaselineLock(story.baselineId, ...)` with optimistic concurrency (`expectedVersion`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-108] Run under `repository.withBaselineLock(story.baselineId, ...)` with optimistic concurrency (`expectedVersion`).
  Source: spec-review (iteration 0)

- **[AC-110] [HIGH]** Failed requirement: [DESIGN-109] Validate the edited story (Gherkin syntax, rich AC/normative checks, dependency graph validity: no missing IDs, self-edges, cycles, parent trackers, or operator seed tasks).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-109] Validate the edited story (Gherkin syntax, rich AC/normative checks, dependency graph validity: no missing IDs, self-edges, cycles, parent trackers, or operator seed tasks).
  Source: spec-review (iteration 0)

- **[AC-111] [HIGH]** Failed requirement: [DESIGN-110] Persist an immutable snapshot of the previous story version into a `story_revisions` history table / filesystem revision directory before incrementing `stories.version` (`nextVersion = (story.version ?? 1) + 1`), preserving historical evidence.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-110] Persist an immutable snapshot of the previous story version into a `story_revisions` history table / filesystem revision directory before incrementing `stories.version` (`nextVersion = (story.version ?? 1) + 1`), preserving historical evidence.
  Source: spec-review (iteration 0)

- **[AC-112] [HIGH]** Failed requirement: [DESIGN-111] Recompute `normativeContentHash` and atomically update `stories` + linked `projections` via `updateStoryAndProjection`, and **return the updated `StoryRecord` with `version: nextVersion`** (fixing `UpdateStoryDependenciesUseCase`, which previously returned the pre-increment `story.version`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-111] Recompute `normativeContentHash` and atomically update `stories` + linked `projections` via `updateStoryAndProjection`, and **return the updated `StoryRecord` with `version: nextVersion`** (fixing `UpdateStoryDependenciesUseCase`, which previously returned the pre-increment `story.version`).
  Source: spec-review (iteration 0)

- **[AC-113] [HIGH]** Failed requirement: [DESIGN-112] Promoted Story Snapshots, Live Staleness Detection & Eager Candidate Approval Invalidation
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-112] Promoted Story Snapshots, Live Staleness Detection & Eager Candidate Approval Invalidation
  Source: spec-review (iteration 0)

- **[AC-114] [HIGH]** Failed requirement: [DESIGN-113] **Promoted story snapshots on `EpicStorySetRevision`**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-113] **Promoted story snapshots on `EpicStorySetRevision`**:
  Source: spec-review (iteration 0)

- **[AC-115] [HIGH]** Failed requirement: [DESIGN-114] Add `normativeContentHash?: string` to `StagedCompiledStory` and `PromotedStorySnapshot = { readonly storyId: StoryId; readonly version: number; readonly normativeContentHash: string }` (`promotedStorySnapshots?: readonly PromotedStorySnapshot[]`) to `EpicStorySetRevision`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-114] Add `normativeContentHash?: string` to `StagedCompiledStory` and `PromotedStorySnapshot = { readonly storyId: StoryId; readonly version: number; readonly normativeContentHash: string }` (`promotedStorySnapshots?: readonly PromotedStorySnapshot[]`) to `EpicStorySetRevision`.
  Source: spec-review (iteration 0)

- **[AC-116] [HIGH]** Failed requirement: [DESIGN-115] In `ApproveEpicStorySetUseCase`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-115] In `ApproveEpicStorySetUseCase`:
  Source: spec-review (iteration 0)

- **[AC-117] [HIGH]** Failed requirement: [DESIGN-116] Update the `mode === 'noop'` check so a story promotion is `noop` only when BOTH `existingStory.metadata?.measuredVerification?.contentHash === contentHash` AND `existingStory.normativeContentHash === domainStory.normativeContentHash` (and `existingProj.metadata?.measuredVerification?.contentHash === contentHash`); otherwise `mode = 'update'` so edits to `richSpecification` with identical `gherkinText` are never skipped.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-116] Update the `mode === 'noop'` check so a story promotion is `noop` only when BOTH `existingStory.metadata?.measuredVerification?.contentHash === contentHash` AND `existingStory.normativeContentHash === domainStory.normativeContentHash` (and `existingProj.metadata?.measuredVerification?.contentHash === contentHash`); otherwise `mode = 'update'` so edits to `richSpecification` with identical `gherkinText` are never skipped.
  Source: spec-review (iteration 0)

- **[AC-118] [HIGH]** Failed requirement: [DESIGN-117] Return post-promotion `{ storyId, version, normativeContentHash }` from `promoteStorySetAtomic` (in `PromoteStorySetAtomicResult.promotedStorySnapshots`) and persist them on the approved `EpicStorySetRevision`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-117] Return post-promotion `{ storyId, version, normativeContentHash }` from `promoteStorySetAtomic` (in `PromoteStorySetAtomicResult.promotedStorySnapshots`) and persist them on the approved `EpicStorySetRevision`.
  Source: spec-review (iteration 0)

- **[AC-119] [HIGH]** Failed requirement: [DESIGN-118] **Live staleness detection** (fail-closed on every read/approval check):
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-118] **Live staleness detection** (fail-closed on every read/approval check):
  Source: spec-review (iteration 0)

- **[AC-120] [HIGH]** Failed requirement: [DESIGN-119] Extend `EpicStorySetLiveInputs` with `promotedStoryLiveStates?: readonly { readonly storyId: StoryId; readonly exists: boolean; readonly version?: number; readonly normativeContentHash?: string }[]`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-119] Extend `EpicStorySetLiveInputs` with `promotedStoryLiveStates?: readonly { readonly storyId: StoryId; readonly exists: boolean; readonly version?: number; readonly normativeContentHash?: string }[]`.
  Source: spec-review (iteration 0)

- **[AC-121] [HIGH]** Failed requirement: [DESIGN-120] In `resolveStorySetLiveState.ts`, when `storySet?.promotedStorySnapshots` (or `promotedStoryIds`) is non-empty, load the baseline's persisted stories and populate `promotedStoryLiveStates`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-120] In `resolveStorySetLiveState.ts`, when `storySet?.promotedStorySnapshots` (or `promotedStoryIds`) is non-empty, load the baseline's persisted stories and populate `promotedStoryLiveStates`.
  Source: spec-review (iteration 0)

- **[AC-122] [HIGH]** Failed requirement: [DESIGN-121] In `evaluateEpicStorySetStaleness`, compare each `PromotedStorySnapshot` against the corresponding entry in `promotedStoryLiveStates`. Any missing story, `version` mismatch, or `normativeContentHash` mismatch emits an explicit stale reason (`Promoted story '<storyId>' was modified after approval (version/normativeContentHash changed)`), marks the story set `STALE`, and adds `STORY_SET_STALE` to `EpicCompilationReadiness`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-121] In `evaluateEpicStorySetStaleness`, compare each `PromotedStorySnapshot` against the corresponding entry in `promotedStoryLiveStates`. Any missing story, `version` mismatch, or `normativeContentHash` mismatch emits an explicit stale reason (`Promoted story '<storyId>' was modified after approval (version/normativeContentHash changed)`), marks the story set `STALE`, and adds `STORY_SET_STALE` to `EpicCompilationReadiness`.
  Source: spec-review (iteration 0)

- **[AC-123] [HIGH]** Failed requirement: [DESIGN-122] In `GetEpicCompilationCandidateUseCase.ts`, include `b.code === 'STORY_SET_STALE'` in `policyStaleBlockers` so `candidate.approvalStatus` immediately projects as `'stale'` whenever a promoted story is edited.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-122] In `GetEpicCompilationCandidateUseCase.ts`, include `b.code === 'STORY_SET_STALE'` in `policyStaleBlockers` so `candidate.approvalStatus` immediately projects as `'stale'` whenever a promoted story is edited.
  Source: spec-review (iteration 0)

- **[AC-124] [HIGH]** Failed requirement: [DESIGN-123] **Eager invalidation on edit**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-123] **Eager invalidation on edit**:
  Source: spec-review (iteration 0)

- **[AC-125] [HIGH]** Failed requirement: [DESIGN-124] Add an explicit `invalidateCandidateApproval(input: { readonly candidateId: EpicCompilationCandidateId; readonly productId: ProductId; readonly staleReason: string; readonly now: Instant }): Promise<EpicCompilationCandidate | undefined>` method to `IEpicCompilationRepository` (and implement it in both `PostgresEpicCompilationRepository` and `FilesystemEpicCompilationRepository`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-124] Add an explicit `invalidateCandidateApproval(input: { readonly candidateId: EpicCompilationCandidateId; readonly productId: ProductId; readonly staleReason: string; readonly now: Instant }): Promise<EpicCompilationCandidate | undefined>` method to `IEpicCompilationRepository` (and implement it in both `PostgresEpicCompilationRepository` and `FilesystemEpicCompilationRepository`).
  Source: spec-review (iteration 0)

- **[AC-126] [HIGH]** Failed requirement: [DESIGN-125] When `UpdateStoryUseCase` or `UpdateStoryDependenciesUseCase` commits an edit within a non-legacy initiative scope, look up candidates for `(productId, initiativeId)` whose latest story set promoted/references that story; if the candidate has `approvalStatus === 'approved'`, call `epicCompilationRepo.invalidateCandidateApproval(...)` so persisted `approvalStatus = 'stale'` and `approvalStaleReason` are updated immediately alongside live state.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-125] When `UpdateStoryUseCase` or `UpdateStoryDependenciesUseCase` commits an edit within a non-legacy initiative scope, look up candidates for `(productId, initiativeId)` whose latest story set promoted/references that story; if the candidate has `approvalStatus === 'approved'`, call `epicCompilationRepo.invalidateCandidateApproval(...)` so persisted `approvalStatus = 'stale'` and `approvalStaleReason` are updated immediately alongside live state.
  Source: spec-review (iteration 0)

- **[AC-127] [HIGH]** Failed requirement: [DESIGN-127] 2.6 Integration with E5 Story-Set Compilation & Readiness
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-127] 2.6 Integration with E5 Story-Set Compilation & Readiness
  Source: spec-review (iteration 0)

- **[AC-128] [HIGH]** Failed requirement: [DESIGN-128] **`CompileEpicStorySetUseCase`**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-128] **`CompileEpicStorySetUseCase`**:
  Source: spec-review (iteration 0)

- **[AC-129] [HIGH]** Failed requirement: [DESIGN-129] Enrich slice generation prompts and deterministic fallback output (`DeterministicFallbackGateway`) so compiled stories populate `richSpecification` (objective, inScope/outOfScope, businessRules, nfrs, sharedContractInputsOutputs, behavioralAc, negativeCases, prerequisiteLinks with rationale, applicable `architectureAc` conserving `adrKeys` and `appliedExceptionRefs`, applicable `visualAc` for UI slices conserving `initiativeDesignPackageRevisionId`/`Digest`, `productDesignSystemRevisionId`/`Digest`, `viewports`, and `assetRefs`) and `normativeContentHash`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-129] Enrich slice generation prompts and deterministic fallback output (`DeterministicFallbackGateway`) so compiled stories populate `richSpecification` (objective, inScope/outOfScope, businessRules, nfrs, sharedContractInputsOutputs, behavioralAc, negativeCases, prerequisiteLinks with rationale, applicable `architectureAc` conserving `adrKeys` and `appliedExceptionRefs`, applicable `visualAc` for UI slices conserving `initiativeDesignPackageRevisionId`/`Digest`, `productDesignSystemRevisionId`/`Digest`, `viewports`, and `assetRefs`) and `normativeContentHash`.
  Source: spec-review (iteration 0)

- **[AC-130] [HIGH]** Failed requirement: [DESIGN-130] Populate `EpicStorySliceSpec` with `prerequisiteLinks` (with rationale) so producer-consumer rationale flows from decomposition into compiled stories and the executable dependency graph.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-130] Populate `EpicStorySliceSpec` with `prerequisiteLinks` (with rationale) so producer-consumer rationale flows from decomposition into compiled stories and the executable dependency graph.
  Source: spec-review (iteration 0)

- **[AC-131] [HIGH]** Failed requirement: [DESIGN-131] Pass `excludedOperatorSeedTaskIds` (from `architectureFoundation.bootstrapSpecification.checklistItems`) and tracker-exclusion rules into graph validation.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-131] Pass `excludedOperatorSeedTaskIds` (from `architectureFoundation.bootstrapSpecification.checklistItems`) and tracker-exclusion rules into graph validation.
  Source: spec-review (iteration 0)

- **[AC-132] [HIGH]** Failed requirement: [DESIGN-132] **`EpicStorySetValidator`**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-132] **`EpicStorySetValidator`**:
  Source: spec-review (iteration 0)

- **[AC-133] [HIGH]** Failed requirement: [DESIGN-133] Validate every staged story's `richSpecification` using `StoryAcceptanceCriteriaValidator`, verify executable dependency graph acyclicity/rationale/no-operator-or-tracker-prereqs, and compute deterministic `executionOrder` on the story set.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-133] Validate every staged story's `richSpecification` using `StoryAcceptanceCriteriaValidator`, verify executable dependency graph acyclicity/rationale/no-operator-or-tracker-prereqs, and compute deterministic `executionOrder` on the story set.
  Source: spec-review (iteration 0)

- **[AC-134] [HIGH]** Failed requirement: [DESIGN-134] **`EvaluateStoryReadinessUseCase` & `StoryReadiness.ts`**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-134] **`EvaluateStoryReadinessUseCase` & `StoryReadiness.ts`**:
  Source: spec-review (iteration 0)

- **[AC-135] [HIGH]** Failed requirement: [DESIGN-135] Add readiness rules to `STORY_READINESS_RULE_IDS`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-135] Add readiness rules to `STORY_READINESS_RULE_IDS`:
  Source: spec-review (iteration 0)

- **[AC-136] [HIGH]** Failed requirement: [DESIGN-136] `rich-acceptance-criteria-complete`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-136] `rich-acceptance-criteria-complete`
  Source: spec-review (iteration 0)

- **[AC-137] [HIGH]** Failed requirement: [DESIGN-137] `architecture-ac-valid`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-137] `architecture-ac-valid`
  Source: spec-review (iteration 0)

- **[AC-138] [HIGH]** Failed requirement: [DESIGN-138] `visual-ac-valid`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-138] `visual-ac-valid`
  Source: spec-review (iteration 0)

- **[AC-139] [HIGH]** Failed requirement: [DESIGN-139] `story-dependencies-executable-and-justified`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-139] `story-dependencies-executable-and-justified`
  Source: spec-review (iteration 0)

- **[AC-140] [HIGH]** Failed requirement: [DESIGN-140] Enforce these deterministically when `story.richSpecification` is present or when corresponding `StoryReadinessPolicy` flags are enabled (and always for E5 story-set readiness).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-140] Enforce these deterministically when `story.richSpecification` is present or when corresponding `StoryReadinessPolicy` flags are enabled (and always for E5 story-set readiness).
  Source: spec-review (iteration 0)

- **[AC-141] [HIGH]** Failed requirement: [DESIGN-141] **`ComputeRequirementCoverageUseCase` & `computeRequirementCoverage`**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-141] **`ComputeRequirementCoverageUseCase` & `computeRequirementCoverage`**:
  Source: spec-review (iteration 0)

- **[AC-142] [HIGH]** Failed requirement: [DESIGN-142] Preserve existing baseline requirement coverage while also surfacing scenario/AC-level coverage consistency (ensuring every assigned requirement revision is covered by at least one concrete scenario/behavioral AC, not just listed in story headers).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-142] Preserve existing baseline requirement coverage while also surfacing scenario/AC-level coverage consistency (ensuring every assigned requirement revision is covered by at least one concrete scenario/behavioral AC, not just listed in story headers).
  Source: spec-review (iteration 0)

- **[AC-143] [HIGH]** Failed requirement: [DESIGN-144] 2.7 Persistence & Schema Migration
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-144] 2.7 Persistence & Schema Migration
  Source: spec-review (iteration 0)

- **[AC-144] [HIGH]** Failed requirement: [DESIGN-145] Add PostgreSQL migration `032_rich_story_specifications.sql`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-145] Add PostgreSQL migration `032_rich_story_specifications.sql`:
  Source: spec-review (iteration 0)

- **[AC-145] [HIGH]** Failed requirement: [DESIGN-146] `ALTER TABLE stories ADD COLUMN IF NOT EXISTS rich_specification JSONB;`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-146] `ALTER TABLE stories ADD COLUMN IF NOT EXISTS rich_specification JSONB;`
  Source: spec-review (iteration 0)

- **[AC-146] [HIGH]** Failed requirement: [DESIGN-147] `ALTER TABLE stories ADD COLUMN IF NOT EXISTS normative_content_hash VARCHAR(64);`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-147] `ALTER TABLE stories ADD COLUMN IF NOT EXISTS normative_content_hash VARCHAR(64);`
  Source: spec-review (iteration 0)

- **[AC-147] [HIGH]** Failed requirement: [DESIGN-148] `CREATE TABLE IF NOT EXISTS story_revisions (...)` storing immutable historical snapshots `(id, story_id, version, normative_content_hash, payload_json, edited_by, edit_rationale, created_at, product_id, initiative_id)`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-148] `CREATE TABLE IF NOT EXISTS story_revisions (...)` storing immutable historical snapshots `(id, story_id, version, normative_content_hash, payload_json, edited_by, edit_rationale, created_at, product_id, initiative_id)`.
  Source: spec-review (iteration 0)

- **[AC-148] [HIGH]** Failed requirement: [DESIGN-149] Update `PostgresRequirementsRepository`, `FilesystemRequirementsRepository`, `PostgresEpicCompilationRepository`, `FilesystemEpicCompilationRepository`, `BackupService`, `RestoreService`, `SchemaMigrationRunner.test.ts`, and `StorageHealthCheck.test.ts` (current migration `31 -> 32`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-149] Update `PostgresRequirementsRepository`, `FilesystemRequirementsRepository`, `PostgresEpicCompilationRepository`, `FilesystemEpicCompilationRepository`, `BackupService`, `RestoreService`, `SchemaMigrationRunner.test.ts`, and `StorageHealthCheck.test.ts` (current migration `31 -> 32`).
  Source: spec-review (iteration 0)

- **[AC-149] [HIGH]** Failed requirement: [DESIGN-151] 2.8 Downstream Consumer Traceability
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-151] 2.8 Downstream Consumer Traceability
  Source: spec-review (iteration 0)

- **[AC-150] [HIGH]** Failed requirement: [DESIGN-152] **Enables #145 (Independent epic review and bounded remediation)**: Structured `richSpecification`, separated `behavioralAc`/`architectureAc`/`visualAc` (including `adrKeys` and `appliedExceptionRefs`), `negativeCases`, `prerequisiteLinks`, and `normativeContentHash` give #145 deterministic inputs to audit AC completeness, architecture/design fidelity, and dependency soundness without scraping free-form prose.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-152] **Enables #145 (Independent epic review and bounded remediation)**: Structured `richSpecification`, separated `behavioralAc`/`architectureAc`/`visualAc` (including `adrKeys` and `appliedExceptionRefs`), `negativeCases`, `prerequisiteLinks`, and `normativeContentHash` give #145 deterministic inputs to audit AC completeness, architecture/design fidelity, and dependency soundness without scraping free-form prose.
  Source: spec-review (iteration 0)

- **[AC-151] [HIGH]** Failed requirement: [DESIGN-153] **Enables #146 (Epic acceptance contract, integration story and readiness)**: Deterministic `executionOrder`, `normativeContentHash`, and `promotedStorySnapshots` staleness invalidation enable #146 to bind exact story hashes and execution order into the frozen candidate digest.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-153] **Enables #146 (Epic acceptance contract, integration story and readiness)**: Deterministic `executionOrder`, `normativeContentHash`, and `promotedStorySnapshots` staleness invalidation enable #146 to bind exact story hashes and execution order into the frozen candidate digest.
  Source: spec-review (iteration 0)

- **[AC-152] [HIGH]** Failed requirement: [DESIGN-154] **Enables #147 / #148 (Handoff package & GitHub issue rendering)**: `visualAc` carries exact approved `visualIntentContractRevisionId`, `productDesignSystemRevisionId`/`Digest`, `initiativeDesignPackageRevisionId`/`Digest`, `screenTargets[].screenRevisionRef`, multi-`viewports`, and `assetRefs` (`locator`, `assetRelativePath`, `contentHash`), and `architectureAc` carries exact policy/model revisions, `adrKeys`, `appliedExceptionRefs`, and substantive normative rules, enabling #147/#148 to bundle actual image files and render self-contained issues. *Note: Bundling/publishing actual image files, verifying remote asset URLs, and GitHub issue mutation are E6 deliverables enabled by these contracts and are explicitly NOT present-tense verification targets for this PR.*
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-154] **Enables #147 / #148 (Handoff package & GitHub issue rendering)**: `visualAc` carries exact approved `visualIntentContractRevisionId`, `productDesignSystemRevisionId`/`Digest`, `initiativeDesignPackageRevisionId`/`Digest`, `screenTargets[].screenRevisionRef`, multi-`viewports`, and `assetRefs` (`locator`, `assetRelativePath`, `contentHash`), and `architectureAc` carries exact policy/model revisions, `adrKeys`, `appliedExceptionRefs`, and substantive normative rules, enabling #147/#148 to bundle actual image files and render self-contained issues. *Note: Bundling/publishing actual image files, verifying remote asset URLs, and GitHub issue mutation are E6 deliverables enabled by these contracts and are explicitly NOT present-tense verification targets for this PR.*
  Source: spec-review (iteration 0)

- **[F-08c6e7ea] [LOW]** Non-blocking implementation detail: updating composition.test.ts alongside the other two migration assertion tests avoids a predictable unit test failure when migration 032 is added.
  Evidence: Plan Phase 3(6) lists updating migration version assertions (31 -> 32) in SchemaMigrationRunner.test.ts and StorageHealthCheck.test.ts, whereas apps/orchestrator/test/unit/http/composition.test.ts (lines 240 and 254) also asserts currentVersion / currentMigration === 31. Additionally, Phase 4(6) cites composition.ts and stories.ts without the http/ path prefix (actual paths: apps/orchestrator/src/http/composition.ts and apps/orchestrator/src/http/routes/stories.ts).
  Required Fix: During implementation, also update the migration version assertions (31 -> 32) in apps/orchestrator/test/unit/http/composition.test.ts.
  Source: spec-review (iteration 0)

```

Deterministic validation evidence:

```
Validation result: passed (fingerprint: ff0207d94891)
```



Complete branch diff against base:

```diff
diff --git a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
index 01db78c..d991778 100644
--- a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
+++ b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
@@ -14,6 +14,8 @@ export interface StoryExportProjectionParams {
   > & {
     readonly baselineId?: string;
     readonly policyConstraintRevisionIds?: readonly string[];
+    readonly richSpecification?: Story['richSpecification'];
+    readonly normativeContentHash?: string;
   };
   readonly baselineId?: string;
   readonly engineeringDecisionIds?: readonly string[];
@@ -105,12 +107,43 @@ function isFullProjectionParams(
  */
 export function computeStoryContentHash(
   input: ComputeStoryContentHashInput,
-  options?: { readonly version?: 1 | 2 }
+  options?: { readonly version?: 1 | 2 | 3 }
 ): string {
   const version = options?.version ?? 2;
   if (isFullProjectionParams(input)) {
     const story = input.story;
 
+    if (version === 3) {
+      const canonicalV3 = {
+        version: 3,
+        storyId: story.id,
+        title: story.title,
+        narrative: {
+          role: story.narrative.role,
+          feature: story.narrative.feature,
+          benefit: story.narrative.benefit
+        },
+        acceptanceCriteria: [...story.acceptanceCriteria],
+        scenarios: story.scenarios.map((sc) => ({
+          title: sc.title,
+          steps: sc.steps.map((st) => ({ keyword: st.keyword, text: st.text }))
+        })),
+        gherkinText: story.gherkinText,
+        requirementRevisionIds: [...story.requirementRevisionIds].sort(),
+        policyConstraintRevisionIds: [...(story.policyConstraintRevisionIds ?? [])].sort(),
+        normativeContentHash: story.normativeContentHash ?? null,
+        richSpecification: story.richSpecification ?? null,
+        prerequisites: [...(input.prerequisites ?? [])]
+          .map((p) => ({
+            storyId: p.storyId,
+            externalWorkItemId: p.externalWorkItemId,
+            title: p.title
+          }))
+          .sort((a, b) => a.storyId.localeCompare(b.storyId))
+      };
+      return createHash('sha256').update(JSON.stringify(canonicalV3)).digest('hex');
+    }
+
     if (version === 1) {
       const canonicalV1: CanonicalStoryExportProjectionV1 = {
         version: 1,
@@ -200,6 +233,8 @@ export function matchesStoryContentHash(params: {
   > & {
     readonly baselineId?: string;
     readonly policyConstraintRevisionIds?: readonly string[];
+    readonly richSpecification?: Story['richSpecification'];
+    readonly normativeContentHash?: string;
   };
   readonly mappingBaselineId?: string;
   readonly currentBaselineId?: string;
@@ -211,6 +246,16 @@ export function matchesStoryContentHash(params: {
   }[];
 }): boolean {
   const version = params.mappingHashVersion ?? 1;
+  if (version === 3) {
+    const v3Hash = computeStoryContentHash(
+      {
+        story: params.currentStory,
+        prerequisites: params.prerequisites
+      },
+      { version: 3 }
+    );
+    return v3Hash.toLowerCase() === params.mappingHash.toLowerCase();
+  }
   if (version === 1) {
     const v1Hash = computeStoryContentHash(
       {
diff --git a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
index 8062a77..38cc73e 100644
--- a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
@@ -402,4 +402,11 @@ export interface IEpicCompilationRepository {
     readonly productId: ProductId;
     readonly updatedRevision: EpicStorySetRevision;
   }): Promise<EpicStorySetRevision>;
+
+  invalidateCandidateApproval(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly staleReason: string;
+    readonly now: Instant;
+  }): Promise<EpicCompilationCandidate | undefined>;
 }
diff --git a/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts b/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts
index a0a2410..6d42661 100644
--- a/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts
@@ -29,6 +29,8 @@ import type {
   RequirementReconciliationAction,
   StoryId,
   StoryNarrative,
+  StoryRichSpecification,
+  PromotedStorySnapshot,
   GherkinScenario,
   ValidationRunRecord,
   ValidationRunId,
@@ -247,6 +249,20 @@ export interface StoryRecord {
   readonly createdAt: Instant;
   readonly dependencies?: readonly StoryId[];
   readonly version?: number;
+  readonly richSpecification?: StoryRichSpecification;
+  readonly normativeContentHash?: string;
+  readonly scope?: InitiativeScope;
+}
+
+export interface StoryRevisionRecord {
+  readonly id: string;
+  readonly storyId: StoryId;
+  readonly version: number;
+  readonly normativeContentHash?: string;
+  readonly snapshot: StoryRecord;
+  readonly editedBy?: ActorId;
+  readonly editRationale?: string;
+  readonly createdAt: Instant;
   readonly scope?: InitiativeScope;
 }
 
@@ -266,6 +282,7 @@ export interface PromoteStorySetAtomicInput {
 
 export interface PromoteStorySetAtomicResult {
   readonly promotedStoryIds: readonly StoryId[];
+  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
   readonly createdCount: number;
   readonly updatedCount: number;
   readonly noopCount: number;
@@ -561,6 +578,11 @@ export interface IRequirementsRepository {
     projection: ProjectionRecord,
     options?: { expectedStoryVersion?: number; expectedProjectionVersion?: number }
   ): Promise<void>;
+  saveStoryRevision?(revision: StoryRevisionRecord): Promise<void>;
+  listStoryRevisions?(
+    storyId: StoryId,
+    scope?: InitiativeScope
+  ): Promise<readonly StoryRevisionRecord[]>;
   promoteStorySetAtomic(params: PromoteStorySetAtomicInput): Promise<PromoteStorySetAtomicResult>;
   getStory(id: StoryId, scope?: InitiativeScope): Promise<StoryRecord | undefined>;
   listStories(
diff --git a/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts b/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts
index a80ba40..860990d 100644
--- a/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts
+++ b/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts
@@ -8,6 +8,8 @@ export interface ParsedGherkinScenario {
   readonly id?: string;
   readonly title: string;
   readonly tags: readonly string[];
+  readonly categories?: readonly string[];
+  readonly scenarioKind?: string;
   readonly steps: readonly {
     readonly keyword: string;
     readonly text: string;
@@ -33,6 +35,14 @@ export interface ParsedGherkinDocument {
   readonly declaredRequirementRevisionIds: readonly string[];
   readonly declaredPolicyConstraintRevisionIds?: readonly string[];
   readonly declaredStoryDependencies?: readonly string[];
+  readonly declaredStoryDependencyRationales?: readonly {
+    readonly storyId: string;
+    readonly rationale?: string;
+  }[];
+  readonly declaredArchitecturePolicyRef?: string;
+  readonly declaredArchitectureFoundationRef?: string;
+  readonly declaredVisualContractRef?: string;
+  readonly declaredScreenRef?: string;
   readonly scenarios: readonly ParsedGherkinScenario[];
 }
 
@@ -43,6 +53,13 @@ export interface GherkinValidationResult {
   readonly parsedDocument?: ParsedGherkinDocument;
 }
 
+export interface GherkinValidationOptions {
+  readonly strictRichAc?: boolean;
+}
+
 export interface IGherkinValidatorGateway {
-  validate(gherkinText: string): Promise<GherkinValidationResult>;
+  validate(
+    gherkinText: string,
+    options?: GherkinValidationOptions
+  ): Promise<GherkinValidationResult>;
 }
diff --git a/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts b/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts
index 0977add..8a2dfe2 100644
--- a/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts
@@ -10,8 +10,11 @@ import type {
   IRequirementsRepository,
   StoryRecord
 } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
 import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
 import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
+import { resolveStoryScopeValidationContext } from './resolveStoryScopeValidationContext.js';
 
 export interface BuildStoryDependencyGraphInput {
   readonly baselineId: string;
@@ -28,7 +31,9 @@ export { mapStoryRecordToDomainStory };
 export class BuildStoryDependencyGraphUseCase {
   constructor(
     private readonly repository: IRequirementsRepository,
-    private readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase
+    private readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
   ) {}
 
   async execute(input: BuildStoryDependencyGraphInput): Promise<StoryDependencyGraph> {
@@ -42,6 +47,13 @@ export class BuildStoryDependencyGraphUseCase {
       input.stories ?? (await this.repository.listStories(baselineId, input.scope));
     const stories: Story[] = storyRecords.map(mapStoryRecordToDomainStory);
 
+    const scopeContext = await resolveStoryScopeValidationContext({
+      baselineId,
+      scope: input.scope,
+      epicCompilationRepo: this.epicCompilationRepo,
+      architecturePolicyRepo: this.architecturePolicyRepo
+    });
+
     let readinessReports: readonly StoryReadinessReport[] | undefined = input.readinessReports;
     if (!readinessReports && input.includeReadiness && this.evaluateStoryReadinessUseCase) {
       readinessReports = await this.evaluateStoryReadinessUseCase.executeForBaseline(
@@ -55,7 +67,9 @@ export class BuildStoryDependencyGraphUseCase {
       baselineId,
       stories,
       readinessReports,
-      strict: input.strict
+      strict: input.strict,
+      excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
+      nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
     });
   }
 }
diff --git a/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts b/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts
index de90c44..d6913cd 100644
--- a/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts
@@ -4,7 +4,6 @@ import {
   createRequirementRevisionId,
   createPolicyConstraintRevisionId,
   evaluateStoryReadiness,
-  createStory,
   type InitiativeScope,
   type Story,
   type StoryReadinessPolicy,
@@ -14,10 +13,13 @@ import {
   type PolicyConstraintRevision
 } from '@solutions-studio/domain';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
 import type { ISqlValidatorGateway } from '../ports/validation/ISqlValidatorGateway.js';
 import type { IOpenApiValidatorGateway } from '../ports/validation/IOpenApiValidatorGateway.js';
 import { UnknownStoryError } from './StoryProjectionErrors.js';
 import { mapStoryRecordToDomainStory } from './storyMappers.js';
+import { resolveStoryScopeValidationContext } from './resolveStoryScopeValidationContext.js';
 
 export interface EvaluateStoryReadinessInput {
   readonly storyId: string;
@@ -29,7 +31,9 @@ export class EvaluateStoryReadinessUseCase {
   constructor(
     private readonly repository: IRequirementsRepository,
     private readonly sqlValidatorGateway?: ISqlValidatorGateway,
-    private readonly openApiValidatorGateway?: IOpenApiValidatorGateway
+    private readonly openApiValidatorGateway?: IOpenApiValidatorGateway,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
   ) {}
 
   async execute(input: EvaluateStoryReadinessInput): Promise<StoryReadinessReport> {
@@ -45,27 +49,8 @@ export class EvaluateStoryReadinessUseCase {
       effectiveScope
     );
 
-    // Reconstruct domain Story entity
-    const story: Story = createStory({
-      id: storyRecord.id,
-      baselineId: storyRecord.baselineId,
-      title: storyRecord.title,
-      narrative: storyRecord.narrative,
-      requirementRevisionIds: storyRecord.requirementRevisionIds,
-      policyConstraintRevisionIds: storyRecord.policyConstraintRevisionIds,
-      scenarios: storyRecord.scenarios.map((s) => ({
-        id: s.id,
-        title: s.title,
-        requirementRevisionIds: s.requirementRevisionIds,
-        policyConstraintRevisionIds: s.policyConstraintRevisionIds,
-        steps: s.steps,
-        rawText: s.rawText
-      })),
-      acceptanceCriteria: storyRecord.acceptanceCriteria,
-      gherkinText: storyRecord.gherkinText,
-      dependencies: storyRecord.dependencies,
-      createdAt: storyRecord.createdAt
-    });
+    // Reconstruct domain Story entity (conserving richSpecification & normativeContentHash)
+    const story: Story = mapStoryRecordToDomainStory(storyRecord);
 
     // Gather all requirement revisions referenced by story and baseline
     const reqRevIdsToLoad = new Set<string>([
@@ -191,6 +176,13 @@ export class EvaluateStoryReadinessUseCase {
     const baselineStoryIds = baselineStories.map((s) => s.id);
     const baselineDomainStories: Story[] = baselineStories.map(mapStoryRecordToDomainStory);
 
+    const scopeContext = await resolveStoryScopeValidationContext({
+      baselineId: story.baselineId,
+      scope: effectiveScope,
+      epicCompilationRepo: this.epicCompilationRepo,
+      architecturePolicyRepo: this.architecturePolicyRepo
+    });
+
     const context: StoryReadinessEvaluationContext = {
       story,
       baseline,
@@ -201,7 +193,13 @@ export class EvaluateStoryReadinessUseCase {
       sqlProjectionValidation,
       openApiProjectionValidation,
       baselineStoryIds,
-      baselineStories: baselineDomainStories
+      baselineStories: baselineDomainStories,
+      architecturePolicy: scopeContext.architecturePolicy,
+      activePolicyExceptions: scopeContext.appliedPolicyExceptions,
+      architectureFoundation: scopeContext.architectureFoundation,
+      visualIntentContract: scopeContext.visualIntentContract,
+      excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
+      nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
     };
 
     return evaluateStoryReadiness(context, input.policy);
diff --git a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
index 8823015..dcca604 100644
--- a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
@@ -1,6 +1,7 @@
 import { createHash } from 'node:crypto';
 import {
   createRequirementsBaselineId,
+  computeStoryNormativeHash,
   isBlockingCandidateFinding,
   isLegacyScope,
   type InitiativeScope,
@@ -22,6 +23,7 @@ import type {
 } from '../ports/persistence/IRequirementsRepository.js';
 import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
 import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
+import { mapStoryRecordToDomainStory } from './storyMappers.js';
 import type { ComputeRequirementCoverageUseCase } from './ComputeRequirementCoverageUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
 import type { EvaluateExportStalenessUseCase } from './EvaluateExportStalenessUseCase.js';
@@ -173,6 +175,14 @@ export class GetEngineeringHandoffBundleUseCase {
             if (story.metadata?.measuredVerification?.contentHash !== expectedHash) {
               return false;
             }
+            if (story.normativeContentHash) {
+              const expectedNormative = computeStoryNormativeHash(
+                mapStoryRecordToDomainStory(story)
+              );
+              if (story.normativeContentHash !== expectedNormative) {
+                return false;
+              }
+            }
             if (!story.projectionId) {
               return false;
             }
diff --git a/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts b/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts
index 640b810..fa007e3 100644
--- a/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts
@@ -1,13 +1,20 @@
-import { createHash } from 'node:crypto';
+import { createHash, randomUUID } from 'node:crypto';
 import {
   now,
   createStoryId,
+  computeStoryNormativeHash,
   validateStoryDependencies,
   MissingStoryDependencyNodeError,
   StorySelfDependencyError,
   StoryDependencyCycleError,
+  NonExecutableStoryDependencyError,
+  MissingStoryDependencyRationaleError,
+  StoryInvariantViolationError,
+  type ActorId,
   type InitiativeScope,
-  type Story
+  type Story,
+  type StoryPrerequisiteLink,
+  type StoryRichSpecification
 } from '@solutions-studio/domain';
 import type { ProjectionMetadataDto } from '@solutions-studio/contracts';
 import type {
@@ -15,12 +22,23 @@ import type {
   StoryRecord,
   ProjectionRecord
 } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
+import { OptimisticConcurrencyConflictError } from './ReconciliationErrors.js';
 import { UnknownStoryError, StoryProvenanceValidationError } from './StoryProjectionErrors.js';
 import { mapStoryRecordToDomainStory } from './BuildStoryDependencyGraphUseCase.js';
+import {
+  resolveStoryScopeValidationContext,
+  invalidateApprovedCandidatesForStoryEdit
+} from './resolveStoryScopeValidationContext.js';
 
 export interface UpdateStoryDependenciesInput {
   readonly storyId: string;
   readonly dependencies: readonly string[];
+  readonly prerequisiteLinks?: readonly StoryPrerequisiteLink[];
+  readonly expectedVersion?: number;
+  readonly editedBy?: ActorId;
+  readonly editRationale?: string;
   readonly scope?: InitiativeScope;
 }
 
@@ -70,7 +88,11 @@ export function synchronizeGherkinDependencies(
 }
 
 export class UpdateStoryDependenciesUseCase {
-  constructor(private readonly repository: IRequirementsRepository) {}
+  constructor(
+    private readonly repository: IRequirementsRepository,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
+  ) {}
 
   async execute(input: UpdateStoryDependenciesInput): Promise<StoryRecord> {
     const targetStoryId = createStoryId(input.storyId);
@@ -89,6 +111,16 @@ export class UpdateStoryDependenciesUseCase {
           throw new UnknownStoryError(input.storyId);
         }
 
+        if (
+          input.expectedVersion !== undefined &&
+          story.version !== undefined &&
+          story.version !== input.expectedVersion
+        ) {
+          throw new OptimisticConcurrencyConflictError(
+            `Concurrency conflict updating story '${story.id}': expected version ${input.expectedVersion}, found ${story.version}`
+          );
+        }
+
         const baselineStories = await this.repository.listStories(story.baselineId, effectiveScope);
         const baselineStoryMap = new Map(baselineStories.map((s) => [s.id as string, s]));
 
@@ -141,18 +173,80 @@ export class UpdateStoryDependenciesUseCase {
           a.localeCompare(b)
         );
 
+        const scopeContext = await resolveStoryScopeValidationContext({
+          baselineId: story.baselineId,
+          scope: effectiveScope,
+          epicCompilationRepo: this.epicCompilationRepo,
+          architecturePolicyRepo: this.architecturePolicyRepo
+        });
+        const nonExecutableSet = new Set(scopeContext.nonExecutableDependencyIds);
+
         // Validate self-dependencies
         if (sortedDeps.includes(story.id)) {
           throw new StorySelfDependencyError(story.id);
         }
 
-        // Validate existence in baseline
+        // Validate non-executable dependencies (parent trackers, operator seed tasks) and existence
         for (const dep of sortedDeps) {
+          if (nonExecutableSet.has(dep) || /^#\d+$/.test(dep) || /^(?:EPIC|TRACKER)-/i.test(dep)) {
+            throw new NonExecutableStoryDependencyError(
+              story.id,
+              dep,
+              'Parent tracker or operator-only seed task cannot be an executable story prerequisite'
+            );
+          }
           if (!baselineStoryMap.has(dep)) {
             throw new MissingStoryDependencyNodeError(story.id, dep);
           }
         }
 
+        // Synchronize or validate prerequisiteLinks when richSpecification is present
+        let updatedRichSpecification: StoryRichSpecification | undefined = story.richSpecification;
+        if (story.richSpecification) {
+          if (input.prerequisiteLinks !== undefined) {
+            const linkIds = new Set<string>();
+            for (const link of input.prerequisiteLinks) {
+              if (!link.rationale || link.rationale.trim().length === 0) {
+                throw new MissingStoryDependencyRationaleError(story.id, link.storyId);
+              }
+              if (linkIds.has(link.storyId)) {
+                throw new StoryInvariantViolationError(
+                  `Duplicate prerequisiteLink for '${link.storyId}' on story '${story.id}'`
+                );
+              }
+              linkIds.add(link.storyId);
+            }
+            const depsSet = new Set(sortedDeps);
+            if (linkIds.size !== depsSet.size || [...depsSet].some((d) => !linkIds.has(d))) {
+              throw new StoryInvariantViolationError(
+                `Story '${story.id}' dependencies must exactly match prerequisiteLinks storyIds`
+              );
+            }
+            updatedRichSpecification = Object.freeze({
+              ...story.richSpecification,
+              prerequisiteLinks: Object.freeze(
+                [...input.prerequisiteLinks].sort((a, b) => a.storyId.localeCompare(b.storyId))
+              )
+            });
+          } else {
+            const existingByStoryId = new Map(
+              story.richSpecification.prerequisiteLinks.map((l) => [l.storyId as string, l])
+            );
+            const nextLinks: StoryPrerequisiteLink[] = [];
+            for (const dep of sortedDeps) {
+              const existingLink = existingByStoryId.get(dep);
+              if (!existingLink || !existingLink.rationale.trim()) {
+                throw new MissingStoryDependencyRationaleError(story.id, dep);
+              }
+              nextLinks.push(existingLink);
+            }
+            updatedRichSpecification = Object.freeze({
+              ...story.richSpecification,
+              prerequisiteLinks: Object.freeze(nextLinks)
+            });
+          }
+        }
+
         // Construct candidate stories to validate cycle freedom
         const candidateStories: Story[] = baselineStories.map((s) => {
           if (s.id === story.id) {
@@ -161,20 +255,25 @@ export class UpdateStoryDependenciesUseCase {
               dependencies:
                 sortedDeps.length > 0
                   ? Object.freeze(sortedDeps.map((d) => createStoryId(d)))
-                  : undefined
+                  : undefined,
+              ...(updatedRichSpecification ? { richSpecification: updatedRichSpecification } : {})
             };
             return mapStoryRecordToDomainStory(candidateRecord);
           }
           return mapStoryRecordToDomainStory(s);
         });
 
-        const validation = validateStoryDependencies(candidateStories);
+        const validation = validateStoryDependencies(candidateStories, {
+          excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
+          nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
+        });
         if (validation.cycles.length > 0) {
           throw new StoryDependencyCycleError(validation.cycles[0]);
         }
 
-        // Synchronize Gherkin text and recalculate contentHash
+        // Synchronize Gherkin text and recalculate contentHash + normativeContentHash
         const updatedGherkinText = synchronizeGherkinDependencies(story.gherkinText, sortedDeps);
+        const editTimestamp = now();
         const newContentHash = createHash('sha256').update(updatedGherkinText).digest('hex');
 
         const updatedMetadata: ProjectionMetadataDto = {
@@ -182,15 +281,25 @@ export class UpdateStoryDependenciesUseCase {
           measuredVerification: {
             ...story.metadata.measuredVerification,
             contentHash: newContentHash,
-            verifiedAt: now()
+            verifiedAt: editTimestamp
           }
         };
 
-        const updatedStory: StoryRecord = {
+        const preNormativeStoryRecord: StoryRecord = {
           ...story,
           dependencies: Object.freeze(sortedDeps.map((d) => createStoryId(d))),
           gherkinText: updatedGherkinText,
-          metadata: updatedMetadata
+          metadata: updatedMetadata,
+          ...(updatedRichSpecification ? { richSpecification: updatedRichSpecification } : {})
+        };
+        const domainCandidate = mapStoryRecordToDomainStory(preNormativeStoryRecord);
+        const newNormativeContentHash = computeStoryNormativeHash(domainCandidate);
+        const nextVersion = (story.version ?? 1) + 1;
+
+        const updatedStory: StoryRecord = {
+          ...preNormativeStoryRecord,
+          normativeContentHash: newNormativeContentHash,
+          version: nextVersion
         };
 
         const updatedProjection: ProjectionRecord = {
@@ -199,10 +308,35 @@ export class UpdateStoryDependenciesUseCase {
           metadata: updatedMetadata
         };
 
+        // Preserve immutable snapshot of previous version before updating
+        await this.repository.saveStoryRevision?.({
+          id: `SREV-${story.id}-v${story.version ?? 1}-${randomUUID().slice(0, 8)}`,
+          storyId: story.id,
+          version: story.version ?? 1,
+          normativeContentHash: story.normativeContentHash,
+          snapshot: story,
+          editedBy: input.editedBy,
+          editRationale: input.editRationale ?? 'Updated story dependencies',
+          createdAt: editTimestamp,
+          scope: effectiveScope
+        });
+
         // Atomic paired persistence under baseline lock with rollback safety
-        await this.repository.updateStoryAndProjection(updatedStory, updatedProjection, {
-          expectedStoryVersion: story.version,
-          expectedProjectionVersion: linkedProjection.version
+        await this.repository.updateStoryAndProjection(
+          { ...updatedStory, version: story.version },
+          updatedProjection,
+          {
+            expectedStoryVersion: story.version,
+            expectedProjectionVersion: linkedProjection.version
+          }
+        );
+
+        await invalidateApprovedCandidatesForStoryEdit({
+          storyId: story.id,
+          scope: effectiveScope,
+          staleReason: `Story '${story.id}' dependencies were updated (v${story.version ?? 1} -> v${nextVersion})`,
+          now: editTimestamp,
+          epicCompilationRepo: this.epicCompilationRepo
         });
 
         return updatedStory;
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts
index 0772078..fb7eb76 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts
@@ -144,6 +144,7 @@ export class ApproveEpicStorySetUseCase {
         }
       };
 
+      const normativeContentHash = staged.normativeContentHash ?? domainStory.normativeContentHash;
       const storyRecord: StoryRecord = {
         id: domainStory.id,
         baselineId: domainStory.baselineId,
@@ -157,6 +158,10 @@ export class ApproveEpicStorySetUseCase {
         gherkinText: domainStory.gherkinText,
         metadata,
         dependencies: domainStory.dependencies,
+        ...(domainStory.richSpecification
+          ? { richSpecification: domainStory.richSpecification }
+          : {}),
+        ...(normativeContentHash ? { normativeContentHash } : {}),
         createdAt: domainStory.createdAt,
         scope
       };
@@ -189,7 +194,9 @@ export class ApproveEpicStorySetUseCase {
         existingStory &&
         existingProj &&
         existingStory.metadata?.measuredVerification?.contentHash === contentHash &&
-        existingProj.metadata?.measuredVerification?.contentHash === contentHash
+        existingProj.metadata?.measuredVerification?.contentHash === contentHash &&
+        (normativeContentHash === undefined ||
+          existingStory.normativeContentHash === normativeContentHash)
       ) {
         mode = 'noop';
       } else {
@@ -211,10 +218,17 @@ export class ApproveEpicStorySetUseCase {
       items: promoteItems
     });
 
+    const revisionWithSnapshots: EpicStorySetRevision = promoteResult.promotedStorySnapshots
+      ? Object.freeze({
+          ...approvedRevision,
+          promotedStorySnapshots: promoteResult.promotedStorySnapshots
+        })
+      : approvedRevision;
+
     const savedRevision = await this.epicCompilationRepo.approveStorySetRevision({
       revisionId: approvedRevision.id,
       productId: input.productId,
-      updatedRevision: approvedRevision
+      updatedRevision: revisionWithSnapshots
     });
 
     const postState = await resolveStorySetLiveState({
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts
index bd87014..ef8bbd8 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts
@@ -7,6 +7,7 @@ import {
   createEpicStorySetRevisionId,
   createInitiativeScope,
   createRequirementRevisionId,
+  createStory,
   deriveEpicStorySetId,
   deriveEpicStorySetProjectionId,
   deriveEpicStorySetStoryId,
@@ -34,12 +35,17 @@ import {
   type ProductId,
   type RequirementRevision,
   type StagedCompiledStory,
+  type Story,
+  type StoryArchitectureAcceptanceCriteria,
   type StoryArchitectureTraceability,
   type StoryId,
+  type StoryPrerequisiteLink,
+  type StoryRichSpecification,
   type StorySetPinnedInputs,
   type StorySetSlicingStrategy,
   type StorySliceKind,
-  type StoryUiDesignRefs
+  type StoryUiDesignRefs,
+  type StoryVisualAcceptanceCriteria
 } from '@solutions-studio/domain';
 import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
 import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
@@ -667,15 +673,43 @@ export class CompileEpicStorySetUseCase {
           autoRecordDiscoveries: false,
           scope
         });
-        const domainStory = mapStoryRecordToDomainStory(result.story);
+        const baseDomainStory = mapStoryRecordToDomainStory(result.story);
+        const richSpecification = this.buildSliceRichSpecification({
+          slice,
+          domainStory: baseDomainStory,
+          revisions: revisions.filter((r): r is RequirementRevision => Boolean(r)),
+          architecturePolicy: liveState.effectivePolicy,
+          activePolicyExceptions: liveState.activePolicyExceptions,
+          architectureFoundation: latestFoundation,
+          sharedSolutionDesign: latestSharedDesign,
+          visualIntentContract: latestVisualContract
+        });
+        const enrichedStory = createStory({
+          id: baseDomainStory.id,
+          baselineId: baseDomainStory.baselineId,
+          title: baseDomainStory.title,
+          narrative: baseDomainStory.narrative,
+          requirementRevisionIds: baseDomainStory.requirementRevisionIds,
+          policyConstraintRevisionIds: baseDomainStory.policyConstraintRevisionIds,
+          scenarios: baseDomainStory.scenarios,
+          acceptanceCriteria: baseDomainStory.acceptanceCriteria,
+          gherkinText: baseDomainStory.gherkinText,
+          dependencies: baseDomainStory.dependencies,
+          richSpecification,
+          version: baseDomainStory.version,
+          createdAt: baseDomainStory.createdAt
+        });
         nextStaged = {
           sliceKey: slice.sliceKey,
           storyId: slice.storyId,
           projectionId: result.projectionId,
           sliceInputDigest: sliceDigest,
           status: 'generated',
-          story: domainStory,
+          story: enrichedStory,
           contentHash: result.metadata.measuredVerification.contentHash,
+          ...(enrichedStory.normativeContentHash
+            ? { normativeContentHash: enrichedStory.normativeContentHash }
+            : {}),
           provider: result.metadata.configuredExecution.provider,
           model: result.metadata.configuredExecution.model,
           attemptCount: result.metadata.measuredVerification.attemptCount,
@@ -743,6 +777,7 @@ export class CompileEpicStorySetUseCase {
     );
 
     const finalStatus = finalValidation.isValid ? 'READY_FOR_APPROVAL' : 'PENDING_DECISIONS';
+    const executionOrder = orderedPlan.slices.map((s) => s.storyId);
     const finalizedRevision = await this.epicCompilationRepo.updateStagedStorySetRevision({
       revisionId: workingRevision.id,
       productId: candidate.productId,
@@ -750,6 +785,7 @@ export class CompileEpicStorySetUseCase {
         ...workingRevision,
         status: finalStatus,
         stagedStories,
+        executionOrder,
         coverageReport: finalCoverage,
         validationReport: finalValidation,
         updatedAt: nowInstant()
@@ -897,4 +933,230 @@ export class CompileEpicStorySetUseCase {
     }
     return lines.join('\n');
   }
+
+  private buildSliceRichSpecification(params: {
+    readonly slice: EpicStorySliceSpec;
+    readonly domainStory: Story;
+    readonly revisions: readonly RequirementRevision[];
+    readonly architecturePolicy?: Awaited<
+      ReturnType<typeof resolveStorySetLiveState>
+    >['effectivePolicy'];
+    readonly activePolicyExceptions: readonly Awaited<
+      ReturnType<typeof resolveStorySetLiveState>
+    >['activePolicyExceptions'][number][];
+    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
+    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
+    readonly visualIntentContract?: EpicVisualIntentContractRevision;
+  }): StoryRichSpecification {
+    const {
+      slice,
+      domainStory,
+      revisions,
+      architecturePolicy,
+      activePolicyExceptions,
+      architectureFoundation,
+      sharedSolutionDesign,
+      visualIntentContract
+    } = params;
+    const revById = new Map(revisions.map((r) => [r.id as string, r]));
+    const sliceRevs = slice.requirementRevisionIds
+      .map((id) => revById.get(id as string))
+      .filter((r): r is RequirementRevision => Boolean(r));
+
+    const businessRules = sliceRevs.map((rev, idx) => ({
+      ruleId: `RULE-${slice.storyId}-${idx + 1}`,
+      normativeText: rev.statement,
+      sourceRefIds: [rev.id],
+      authorityKind: 'requirement-revision' as const
+    }));
+
+    const sharedContractInputsOutputs = (slice.sharedDesignRefs?.contractKeys ?? []).map(
+      (contractKey) => ({
+        contractKey,
+        direction: 'both' as const,
+        normativeSummary: `Implements and validates shared contract '${contractKey}' for ${slice.title}`,
+        ...(sharedSolutionDesign
+          ? {
+              sharedSolutionDesignRevisionId: sharedSolutionDesign.id,
+              sharedSolutionDesignDigest: sharedSolutionDesign.contentDigest
+            }
+          : {})
+      })
+    );
+
+    const behavioralAc = slice.requirementRevisionIds.map((reqId, idx) => {
+      const rev = revById.get(reqId as string);
+      return {
+        acId: `AC-BEH-${idx + 1}`,
+        statement:
+          rev?.statement ??
+          domainStory.acceptanceCriteria[idx] ??
+          `Verify ${slice.objective} for ${reqId}`,
+        verificationMethod: slice.independentVerificationSummary,
+        requirementRevisionIds: [reqId],
+        ...(domainStory.policyConstraintRevisionIds?.length
+          ? { policyConstraintRevisionIds: domainStory.policyConstraintRevisionIds }
+          : {})
+      };
+    });
+
+    const negativeCases = [
+      {
+        caseId: 'NEG-1',
+        category: 'validation' as const,
+        trigger: `Invalid or unauthorized input submitted during ${slice.title}`,
+        expectedOutcome: `Request is rejected deterministically with an explicit domain/validation error without mutating state`,
+        requirementRevisionIds: slice.requirementRevisionIds
+      }
+    ];
+
+    const prerequisiteLinks: StoryPrerequisiteLink[] =
+      slice.prerequisiteLinks && slice.prerequisiteLinks.length > 0
+        ? [...slice.prerequisiteLinks]
+        : slice.prerequisiteStoryIds.map((depId) => ({
+            storyId: depId,
+            dependencyKind: 'contract-producer' as const,
+            rationale: `Consumes domain contracts or shared state produced by ${depId} for ${slice.title}`
+          }));
+
+    let architectureAc: StoryArchitectureAcceptanceCriteria | undefined;
+    if (slice.architectureTraceability || architecturePolicy) {
+      const trace = slice.architectureTraceability;
+      const policyRevId = trace?.policyRevisionId ?? architecturePolicy?.id ?? 'POL-REV-1';
+      const policyDigest =
+        trace?.policyDigest ?? architecturePolicy?.policyDigest ?? '0'.repeat(64);
+      const foundationRevId = trace?.architectureFoundationRevisionId ?? architectureFoundation?.id;
+      const foundationDigest =
+        trace?.architectureFoundationContentDigest ??
+        architectureFoundation?.foundationContentDigest;
+
+      architectureAc = {
+        policyRevisionId: policyRevId,
+        policyDigest,
+        ...(foundationRevId ? { architectureFoundationRevisionId: foundationRevId } : {}),
+        ...(foundationDigest ? { architectureFoundationContentDigest: foundationDigest } : {}),
+        ...(trace?.executableFoundationStoryKey
+          ? { executableFoundationStoryKey: trace.executableFoundationStoryKey }
+          : {}),
+        ...(trace?.boundedContextKey ? { boundedContextKey: trace.boundedContextKey } : {}),
+        layerScope: trace?.layerScope ?? ['domain', 'application', 'infrastructure'],
+        requiredInvariantIds: trace?.requiredInvariantIds ?? [],
+        allowedInteractionContractKeys: trace?.allowedInteractionContractKeys ?? [],
+        adrKeys: trace?.adrKeys ?? [],
+        appliedExceptionRefs:
+          trace?.appliedExceptionRefs ??
+          activePolicyExceptions.map((e) => ({
+            exceptionId: e.id,
+            exceptionDigest: e.exceptionDigest
+          })),
+        normativeRules: (trace?.requiredPolicyRuleKeys ?? ['dependency-direction']).map(
+          (ruleKey) => ({
+            ruleKey,
+            normativeText: `Enforce ${ruleKey} under architecture policy ${policyRevId} without cross-layer boundary violations.`,
+            verificationMechanism: 'pnpm boundaries && unit/integration boundary assertions'
+          })
+        ),
+        verificationCommandsOrTests: [
+          {
+            kind: 'boundary-check',
+            target: 'pnpm boundaries',
+            description: `Verify Clean Architecture dependency direction and contract boundaries for ${slice.title}`
+          }
+        ],
+        ...(architectureFoundation
+          ? {
+              seededGateEvidenceNote:
+                'Pre-existing operator-seeded repository bootstrap and CI gates are already verified outside this story.'
+            }
+          : {}),
+        storyAdditionalWork: [
+          `Implement and test domain, application, and adapter behavior for ${slice.title}`
+        ]
+      };
+    }
+
+    let visualAc: StoryVisualAcceptanceCriteria | undefined;
+    if (slice.sliceKind === 'ui-capability' && visualIntentContract) {
+      const screensById = new Map(visualIntentContract.screens.map((s) => [s.screenId, s]));
+      const screenTargets = (slice.uiDesignRefs?.screenRefs ?? []).map((sr) => {
+        const spec = screensById.get(sr.screenId);
+        return {
+          screenId: sr.screenId,
+          ...(spec?.sourceReferences[0]?.locator
+            ? { screenRevisionRef: spec.sourceReferences[0].locator }
+            : {}),
+          route: spec?.route ?? `/${sr.screenId.toLowerCase()}`,
+          viewports: spec && spec.viewports.length > 0 ? spec.viewports : ['desktop-1440x900'],
+          states:
+            sr.coveredStates.length > 0
+              ? sr.coveredStates
+              : (spec?.states.map((st) => st.stateLabel) ?? ['default']),
+          assetRefs:
+            spec?.sourceReferences.map((ref) => ({
+              locator: ref.locator,
+              assetRelativePath: ref.assetRelativePath,
+              contentHash: ref.contentHash
+            })) ?? []
+        };
+      });
+
+      visualAc = {
+        visualIntentContractRevisionId: visualIntentContract.id,
+        visualIntentContractDigest: visualIntentContract.contractContentDigest,
+        ...(visualIntentContract.pinnedInputs.productDesignSystem
+          ? {
+              productDesignSystemRevisionId:
+                visualIntentContract.pinnedInputs.productDesignSystem.revisionId,
+              productDesignSystemDigest:
+                visualIntentContract.pinnedInputs.productDesignSystem.manifestDigest
+            }
+          : {}),
+        ...(visualIntentContract.pinnedInputs.initiativeDesignPackage
+          ? {
+              initiativeDesignPackageRevisionId:
+                visualIntentContract.pinnedInputs.initiativeDesignPackage.revisionId,
+              initiativeDesignPackageDigest:
+                visualIntentContract.pinnedInputs.initiativeDesignPackage.manifestDigest
+            }
+          : {}),
+        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
+        screenTargets,
+        componentAndTokenReuse: ['Reuse existing product design system tokens and components'],
+        responsiveExpectations: [
+          'Layout adapts cleanly across pinned viewports without horizontal overflow or clipped controls'
+        ],
+        interactionExpectations: [
+          'Interactive controls update visible state deterministically and preserve keyboard focus'
+        ],
+        accessibilityExpectations: [
+          'All interactive controls expose accessible names, roles, and keyboard navigation'
+        ],
+        visualVerificationChecks: [
+          {
+            checkId: 'VIS-CHECK-1',
+            kind: 'playwright-screenshot-inspection',
+            target: screenTargets[0]?.route ?? '/app',
+            expectation:
+              'Playwright screenshot inspection confirms layout hierarchy, states, and responsive alignment match visual intent',
+            meaningfulRationale:
+              'Verifies layout structure, state visibility, and accessibility rather than arbitrary pixel identity'
+          }
+        ]
+      };
+    }
+
+    return {
+      objective: slice.objective,
+      inScope: slice.inScope,
+      outOfScope: slice.outOfScope,
+      businessRules,
+      nfrs: [],
+      sharedContractInputsOutputs,
+      behavioralAc,
+      negativeCases,
+      prerequisiteLinks,
+      ...(architectureAc ? { architectureAc } : {}),
+      ...(visualAc ? { visualAc } : {})
+    };
+  }
 }
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
index 5fdfaf6..f8b4c8a 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
@@ -345,7 +345,8 @@ export class GetEpicCompilationCandidateUseCase {
         b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY' ||
         b.code === 'ARCHITECTURE_FOUNDATION_STALE' ||
         b.code === 'SHARED_SOLUTION_DESIGN_STALE' ||
-        b.code === 'CONDITIONAL_ARTIFACTS_STALE'
+        b.code === 'CONDITIONAL_ARTIFACTS_STALE' ||
+        b.code === 'STORY_SET_STALE'
     );
     const projectedApprovalStatus =
       candidate.approvalStatus === 'approved' && policyStaleBlockers.length > 0
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts
index b513a85..8ba5326 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts
@@ -125,6 +125,42 @@ export async function resolveStorySetLiveState(params: {
     repositoryCommitSha = latestSnap?.commitSha ?? manifest.target.commitSha;
   }
 
+  let promotedStoryLiveStates:
+    | {
+        readonly storyId: (typeof candidate)['id'] extends never
+          ? never
+          : NonNullable<typeof storySet>['promotedStoryIds'][number];
+        readonly exists: boolean;
+        readonly version?: number;
+        readonly normativeContentHash?: string;
+      }[]
+    | undefined;
+  const trackedStoryIds =
+    storySet?.promotedStorySnapshots && storySet.promotedStorySnapshots.length > 0
+      ? storySet.promotedStorySnapshots.map((s) => s.storyId)
+      : (storySet?.promotedStoryIds ?? []);
+  if (trackedStoryIds.length > 0) {
+    const baselineId = activeBaseline?.id ?? manifest.approvedBaselineId;
+    const persistedStories = baselineId
+      ? await params.requirementsRepo.listStories(baselineId, scope)
+      : [];
+    const byId = new Map(persistedStories.map((s) => [s.id, s]));
+    promotedStoryLiveStates = trackedStoryIds.map((storyId) => {
+      const found = byId.get(storyId);
+      return found
+        ? {
+            storyId,
+            exists: true,
+            version: found.version ?? 1,
+            normativeContentHash: found.normativeContentHash
+          }
+        : {
+            storyId,
+            exists: false
+          };
+    });
+  }
+
   const liveInputs: EpicStorySetLiveInputs = {
     approvedBaselineId: activeBaseline?.id ?? manifest.approvedBaselineId,
     approvedBaselineDigest: activeBaselineDigest ?? manifest.approvedBaselineDigest,
@@ -143,7 +179,8 @@ export async function resolveStorySetLiveState(params: {
     conditionalArtifactPlanRevisionId: latestArtifactPlan?.id,
     conditionalArtifactPlanDigest: latestArtifactPlan?.planContentDigest,
     repositorySnapshotId,
-    repositoryCommitSha
+    repositoryCommitSha,
+    ...(promotedStoryLiveStates ? { promotedStoryLiveStates } : {})
   };
 
   const staleness = storySet
diff --git a/apps/orchestrator/src/application/use-cases/storyMappers.ts b/apps/orchestrator/src/application/use-cases/storyMappers.ts
index 080fe1d..bb1bf25 100644
--- a/apps/orchestrator/src/application/use-cases/storyMappers.ts
+++ b/apps/orchestrator/src/application/use-cases/storyMappers.ts
@@ -53,6 +53,8 @@ export function mapStoryRecordToDomainStory(record: StoryRecord): Story {
         : ['AC1'],
     gherkinText: record.gherkinText,
     dependencies: record.dependencies,
+    ...(record.richSpecification ? { richSpecification: record.richSpecification } : {}),
+    ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
     version: record.version,
     createdAt: record.createdAt
   });
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index 199cddc..4643c93 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -32,6 +32,7 @@ import { TransitionEngineeringDecisionUseCase } from '../application/use-cases/T
 import { GetEngineeringDecisionsUseCase } from '../application/use-cases/GetEngineeringDecisionsUseCase.js';
 import { BuildStoryDependencyGraphUseCase } from '../application/use-cases/BuildStoryDependencyGraphUseCase.js';
 import { UpdateStoryDependenciesUseCase } from '../application/use-cases/UpdateStoryDependenciesUseCase.js';
+import { UpdateStoryUseCase } from '../application/use-cases/UpdateStoryUseCase.js';
 import { GetEngineeringHandoffBundleUseCase } from '../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
 import { RecordValidationRunUseCase } from '../application/use-cases/governance/RecordValidationRunUseCase.js';
 import { ApproveCandidateUseCase } from '../application/use-cases/governance/ApproveCandidateUseCase.js';
@@ -377,6 +378,7 @@ export interface ComposeHttpServerOptions {
   readonly getEngineeringDecisionsUseCase?: GetEngineeringDecisionsUseCase;
   readonly buildStoryDependencyGraphUseCase?: BuildStoryDependencyGraphUseCase;
   readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase?: UpdateStoryUseCase;
   readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
   readonly recordValidationRunUseCase?: RecordValidationRunUseCase;
   readonly approveCandidateUseCase?: ApproveCandidateUseCase;
@@ -429,6 +431,7 @@ export interface ComposedHttpServer {
   readonly computeRequirementCoverageUseCase: ComputeRequirementCoverageUseCase;
   readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase;
   readonly updateStoryDependenciesUseCase: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase: UpdateStoryUseCase;
   readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
   readonly recordValidationRunUseCase: RecordValidationRunUseCase;
   readonly approveCandidateUseCase: ApproveCandidateUseCase;
@@ -705,19 +708,62 @@ export function composeOrchestratorHttpServer(
   const getEngineeringDecisionsUseCase =
     options.getEngineeringDecisionsUseCase ?? new GetEngineeringDecisionsUseCase(repository);
 
+  const dbClient: ISqlDatabaseClient | undefined =
+    options.dbClient ??
+    ('db' in repository && repository.db ? (repository.db as ISqlDatabaseClient) : undefined);
+
+  const architecturePolicyRepository: IArchitecturePolicyRepository = dbClient
+    ? new PostgresArchitecturePolicyRepository(dbClient)
+    : new FilesystemArchitecturePolicyRepository(storeDir);
+
+  const jobRepository: IBackgroundJobRepository =
+    options.jobRepository ??
+    (dbClient
+      ? new PostgresBackgroundJobRepository(dbClient)
+      : new FilesystemBackgroundJobRepository(storeDir));
+
+  const epicCompilationRepository = dbClient
+    ? new PostgresEpicCompilationRepository(dbClient, jobRepository)
+    : new FilesystemEpicCompilationRepository(storeDir, jobRepository);
+
   const evaluateStoryReadinessUseCase =
     options.evaluateStoryReadinessUseCase ??
-    new EvaluateStoryReadinessUseCase(repository, sqlValidatorGateway, openApiValidatorGateway);
+    new EvaluateStoryReadinessUseCase(
+      repository,
+      sqlValidatorGateway,
+      openApiValidatorGateway,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
 
   const computeRequirementCoverageUseCase =
     options.computeRequirementCoverageUseCase ?? new ComputeRequirementCoverageUseCase(repository);
 
   const buildStoryDependencyGraphUseCase =
     options.buildStoryDependencyGraphUseCase ??
-    new BuildStoryDependencyGraphUseCase(repository, evaluateStoryReadinessUseCase);
+    new BuildStoryDependencyGraphUseCase(
+      repository,
+      evaluateStoryReadinessUseCase,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
 
   const updateStoryDependenciesUseCase =
-    options.updateStoryDependenciesUseCase ?? new UpdateStoryDependenciesUseCase(repository);
+    options.updateStoryDependenciesUseCase ??
+    new UpdateStoryDependenciesUseCase(
+      repository,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
+
+  const updateStoryUseCase =
+    options.updateStoryUseCase ??
+    new UpdateStoryUseCase(
+      repository,
+      gherkinValidatorGateway,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
 
   const authorizer = options.authorizer ?? new DefaultAuthorizationPolicy(telemetryRegistry);
 
@@ -912,14 +958,6 @@ export function composeOrchestratorHttpServer(
   const archiveDesignArtifactUseCase = new ArchiveDesignArtifactUseCase(repository);
   const getDesignContextUseCase = new GetDesignContextUseCase(repository);
 
-  const dbClient: ISqlDatabaseClient | undefined =
-    options.dbClient ??
-    ('db' in repository && repository.db ? (repository.db as ISqlDatabaseClient) : undefined);
-
-  const architecturePolicyRepository: IArchitecturePolicyRepository = dbClient
-    ? new PostgresArchitecturePolicyRepository(dbClient)
-    : new FilesystemArchitecturePolicyRepository(storeDir);
-
   const contextRelevanceAdvisor = generationGateway
     ? new GenerationContextRelevanceAdvisor(generationGateway)
     : undefined;
@@ -953,16 +991,6 @@ export function composeOrchestratorHttpServer(
 
   const defaultBacklogGateway = backlogGatewayFactory.getGateway('github-issues');
 
-  const jobRepository: IBackgroundJobRepository =
-    options.jobRepository ??
-    (dbClient
-      ? new PostgresBackgroundJobRepository(dbClient)
-      : new FilesystemBackgroundJobRepository(storeDir));
-
-  const epicCompilationRepository = dbClient
-    ? new PostgresEpicCompilationRepository(dbClient, jobRepository)
-    : new FilesystemEpicCompilationRepository(storeDir, jobRepository);
-
   const featureInventoryRepository: IFeatureInventoryRepository = dbClient
     ? new PostgresFeatureInventoryRepository(dbClient)
     : new FilesystemFeatureInventoryRepository(storeDir);
@@ -1695,6 +1723,7 @@ export function composeOrchestratorHttpServer(
       computeRequirementCoverageUseCase,
       buildStoryDependencyGraphUseCase,
       updateStoryDependenciesUseCase,
+      updateStoryUseCase,
       getEngineeringHandoffBundleUseCase,
       recordValidationRunUseCase,
       approveCandidateUseCase,
@@ -1930,6 +1959,7 @@ export function composeOrchestratorHttpServer(
     computeRequirementCoverageUseCase,
     buildStoryDependencyGraphUseCase,
     updateStoryDependenciesUseCase,
+    updateStoryUseCase,
     getEngineeringHandoffBundleUseCase,
     recordValidationRunUseCase,
     approveCandidateUseCase,
diff --git a/apps/orchestrator/src/http/dto-mappers.ts b/apps/orchestrator/src/http/dto-mappers.ts
index 3bae905..dba5856 100644
--- a/apps/orchestrator/src/http/dto-mappers.ts
+++ b/apps/orchestrator/src/http/dto-mappers.ts
@@ -330,6 +330,13 @@ export function mapStoryRecordToDto(record: StoryRecord): StoryDto {
     acceptanceCriteria: [...record.acceptanceCriteria],
     gherkinText: record.gherkinText,
     dependencies: record.dependencies ? [...record.dependencies] : [],
+    version: record.version ?? 1,
+    ...(record.richSpecification
+      ? {
+          richSpecification: record.richSpecification as unknown as StoryDto['richSpecification']
+        }
+      : {}),
+    ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
     metadata: record.metadata,
     createdAt: record.createdAt
   };
@@ -405,7 +412,12 @@ export function mapStoryDependencyGraphToDto(graph: StoryDependencyGraph): Story
     })),
     edges: graph.edges.map((e) => ({
       from: e.from,
-      to: e.to
+      to: e.to,
+      ...(e.rationale !== undefined ? { rationale: e.rationale } : {}),
+      ...(e.dependencyKind !== undefined ? { dependencyKind: e.dependencyKind } : {}),
+      ...(e.producedArtifactOrContract !== undefined
+        ? { producedArtifactOrContract: e.producedArtifactOrContract }
+        : {})
     })),
     executionOrder: [...graph.executionOrder],
     isAcyclic: graph.isAcyclic,
@@ -416,7 +428,20 @@ export function mapStoryDependencyGraphToDto(graph: StoryDependencyGraph): Story
       errors: [...graph.validation.errors],
       missingNodeIds: [...graph.validation.missingNodeIds],
       selfDependencies: [...graph.validation.selfDependencies],
-      cycles: graph.validation.cycles.map((c) => [...c])
+      cycles: graph.validation.cycles.map((c) => [...c]),
+      ...(graph.validation.nonExecutableNodeIds !== undefined
+        ? { nonExecutableNodeIds: [...graph.validation.nonExecutableNodeIds] }
+        : {}),
+      ...(graph.validation.missingRationaleEdges !== undefined
+        ? {
+            missingRationaleEdges: [...graph.validation.missingRationaleEdges]
+          }
+        : {}),
+      ...(graph.validation.artificialChainingEdges !== undefined
+        ? {
+            artificialChainingEdges: [...graph.validation.artificialChainingEdges]
+          }
+        : {})
     },
     createdAt: graph.createdAt
   };
diff --git a/apps/orchestrator/src/http/errorMapper.ts b/apps/orchestrator/src/http/errorMapper.ts
index 388e0c2..2ec4e8a 100644
--- a/apps/orchestrator/src/http/errorMapper.ts
+++ b/apps/orchestrator/src/http/errorMapper.ts
@@ -115,7 +115,10 @@ import {
   ArchitecturePolicyImmutabilityError,
   ArchitecturePolicyCompatibilityError,
   ArchitecturePolicyConflictError,
-  StaleArchitecturePolicyExceptionError
+  StaleArchitecturePolicyExceptionError,
+  NonExecutableStoryDependencyError,
+  MissingStoryDependencyRationaleError,
+  StoryInvariantViolationError
 } from '@solutions-studio/domain';
 import {
   BusinessGoalNotFoundError,
@@ -723,6 +726,20 @@ export function mapErrorToResponse(error: unknown): MappedErrorResponse {
     };
   }
 
+  if (
+    error instanceof NonExecutableStoryDependencyError ||
+    error instanceof MissingStoryDependencyRationaleError ||
+    error instanceof StoryInvariantViolationError
+  ) {
+    return {
+      statusCode: 422,
+      body: {
+        code: 'VALIDATION_ERROR',
+        message: error.message
+      }
+    };
+  }
+
   if (error instanceof StoryProvenanceValidationError) {
     return {
       statusCode: 400,
diff --git a/apps/orchestrator/src/http/routes/stories.ts b/apps/orchestrator/src/http/routes/stories.ts
index 4d47699..134f67c 100644
--- a/apps/orchestrator/src/http/routes/stories.ts
+++ b/apps/orchestrator/src/http/routes/stories.ts
@@ -7,13 +7,21 @@ import {
   StoryReadinessPolicyDtoSchema,
   StoryReadinessReportDtoSchema,
   ListStoryReadinessReportsResponseDtoSchema,
-  UpdateStoryDependenciesRequestDtoSchema
+  UpdateStoryDependenciesRequestDtoSchema,
+  UpdateStoryRequestDtoSchema,
+  StoryRevisionSnapshotDtoSchema
 } from '@solutions-studio/contracts';
+import {
+  createStoryId,
+  type StoryNarrative,
+  type StoryRichSpecification
+} from '@solutions-studio/domain';
 import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
 import type { GenerateStoriesProjectionUseCase } from '../../application/use-cases/GenerateStoriesProjectionUseCase.js';
 import type { GetStoriesUseCase } from '../../application/use-cases/GetStoriesUseCase.js';
 import type { EvaluateStoryReadinessUseCase } from '../../application/use-cases/EvaluateStoryReadinessUseCase.js';
 import type { UpdateStoryDependenciesUseCase } from '../../application/use-cases/UpdateStoryDependenciesUseCase.js';
+import type { UpdateStoryUseCase } from '../../application/use-cases/UpdateStoryUseCase.js';
 import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
 import { AuthenticationError } from '../../application/ports/identity/IdentityErrors.js';
 import { UnknownStoryError } from '../../application/use-cases/StoryProjectionErrors.js';
@@ -25,6 +33,7 @@ export interface StoriesRoutesOptions {
   readonly getStoriesUseCase: GetStoriesUseCase;
   readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase;
   readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase?: UpdateStoryUseCase;
   readonly authorizer?: IAuthorizationPolicy;
   readonly repository?: IRequirementsRepository;
 }
@@ -235,10 +244,94 @@ export const storiesRoutes: FastifyPluginAsync<StoriesRoutesOptions> = async (ap
         const updated = await updateStoryDependenciesUseCase.execute({
           storyId: request.params.storyId,
           dependencies: request.body.dependencies,
+          prerequisiteLinks: request.body.prerequisiteLinks as Parameters<
+            UpdateStoryDependenciesUseCase['execute']
+          >[0]['prerequisiteLinks'],
+          expectedVersion: request.body.expectedVersion,
+          editRationale: request.body.editRationale,
+          editedBy: request.actor?.id,
+          scope
+        });
+        return reply.status(200).send(mapStoryRecordToDto(updated));
+      }
+    );
+  }
+
+  if (options.updateStoryUseCase) {
+    const updateStoryUseCase = options.updateStoryUseCase;
+    app.put<{
+      Params: z.infer<typeof storyParamsSchema>;
+      Body: z.infer<typeof UpdateStoryRequestDtoSchema>;
+    }>(
+      '/api/stories/:storyId',
+      {
+        schema: {
+          params: storyParamsSchema,
+          body: UpdateStoryRequestDtoSchema,
+          response: {
+            200: StoryDtoSchema
+          }
+        }
+      },
+      async (request, reply) => {
+        if (options.authorizer) {
+          if (!request.actor) {
+            throw new AuthenticationError('Unauthenticated request', { reason: 'NO_ACTOR' });
+          }
+          options.authorizer.authorize(request.actor, 'projection:generate');
+        }
+
+        const scope = await resolveInitiativeRequestScope(request, options.repository, 'mutate');
+        const updated = await updateStoryUseCase.execute({
+          storyId: request.params.storyId,
+          title: request.body.title,
+          narrative: request.body.narrative as StoryNarrative | undefined,
+          acceptanceCriteria: request.body.acceptanceCriteria,
+          gherkinText: request.body.gherkinText,
+          richSpecification: request.body.richSpecification as StoryRichSpecification | undefined,
+          dependencies: request.body.dependencies,
+          expectedVersion: request.body.expectedVersion,
+          editRationale: request.body.editRationale,
+          editedBy: request.actor?.id,
           scope
         });
         return reply.status(200).send(mapStoryRecordToDto(updated));
       }
     );
   }
+
+  app.get<{
+    Params: z.infer<typeof storyParamsSchema>;
+  }>(
+    '/api/stories/:storyId/revisions',
+    {
+      schema: {
+        params: storyParamsSchema,
+        response: {
+          200: z.array(StoryRevisionSnapshotDtoSchema)
+        }
+      }
+    },
+    async (request, reply) => {
+      if (!options.repository?.listStoryRevisions) {
+        return reply.status(200).send([]);
+      }
+      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
+      const revisions = await options.repository.listStoryRevisions(
+        createStoryId(request.params.storyId),
+        scope
+      );
+      return reply.status(200).send(
+        revisions.map((r) => ({
+          id: r.id,
+          storyId: r.storyId,
+          version: r.version,
+          normativeContentHash: r.normativeContentHash,
+          editedBy: r.editedBy,
+          editRationale: r.editRationale,
+          createdAt: r.createdAt
+        }))
+      );
+    }
+  );
 };
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index 71a8923..e71a466 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -26,6 +26,7 @@ import type { EvaluateStoryReadinessUseCase } from '../application/use-cases/Eva
 import type { ComputeRequirementCoverageUseCase } from '../application/use-cases/ComputeRequirementCoverageUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from '../application/use-cases/BuildStoryDependencyGraphUseCase.js';
 import type { UpdateStoryDependenciesUseCase } from '../application/use-cases/UpdateStoryDependenciesUseCase.js';
+import type { UpdateStoryUseCase } from '../application/use-cases/UpdateStoryUseCase.js';
 import type { GetEngineeringHandoffBundleUseCase } from '../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
 import type { IRequirementsRepository } from '../application/ports/persistence/IRequirementsRepository.js';
 import type { IAuthenticator } from '../application/ports/identity/IAuthenticator.js';
@@ -306,6 +307,7 @@ export interface OrchestratorServerDependencies {
   readonly computeRequirementCoverageUseCase?: ComputeRequirementCoverageUseCase;
   readonly buildStoryDependencyGraphUseCase?: BuildStoryDependencyGraphUseCase;
   readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase?: UpdateStoryUseCase;
   readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
   readonly recordValidationRunUseCase?: RecordValidationRunUseCase;
   readonly approveCandidateUseCase?: ApproveCandidateUseCase;
@@ -951,6 +953,7 @@ export function buildServer(
       getStoriesUseCase: deps.getStoriesUseCase,
       evaluateStoryReadinessUseCase: deps.evaluateStoryReadinessUseCase,
       updateStoryDependenciesUseCase: deps.updateStoryDependenciesUseCase,
+      updateStoryUseCase: deps.updateStoryUseCase,
       authorizer: deps.authorizer,
       repository: deps.repository
     });
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
index f8158d4..e5a8128 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
@@ -59,6 +59,7 @@ export const BACKUP_TABLES = [
   'engineering_decisions',
   'projections',
   'stories',
+  'story_revisions',
   'backlog_export_mappings',
   'backlog_export_history',
   'evaluation_runs',
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index 6fe6745..5b3a33d 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -202,6 +202,7 @@ export class RestoreService {
         DELETE FROM governance_approvals;
         DELETE FROM validation_runs;
         DELETE FROM evaluation_runs;
+        DELETE FROM story_revisions;
         DELETE FROM stories;
         DELETE FROM projections;
         DELETE FROM engineering_decisions;
@@ -1178,8 +1179,9 @@ export class RestoreService {
           `INSERT INTO stories (
              id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
              policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
-             metadata, created_at, dependencies, version, product_id, initiative_id
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
+             metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
+             product_id, initiative_id
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);`,
           [
             row.id,
             row.baseline_id,
@@ -1195,6 +1197,30 @@ export class RestoreService {
             row.created_at,
             jsonCol(row.dependencies),
             row.version ?? 1,
+            jsonCol(row.rich_specification),
+            row.normative_content_hash ?? null,
+            row.product_id ?? LEGACY_PRODUCT_ID,
+            row.initiative_id ?? LEGACY_INITIATIVE_ID
+          ]
+        );
+      }
+
+      // 13b. story_revisions
+      for (const row of await loadRows('story_revisions')) {
+        await tx.query(
+          `INSERT INTO story_revisions (
+             id, story_id, version, normative_content_hash, payload_json,
+             edited_by, edit_rationale, created_at, product_id, initiative_id
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);`,
+          [
+            row.id,
+            row.story_id,
+            row.version,
+            row.normative_content_hash ?? null,
+            jsonCol(row.payload_json),
+            row.edited_by ?? null,
+            row.edit_rationale ?? null,
+            row.created_at,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID
           ]
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
index 43f2377..d22cc96 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
@@ -1416,4 +1416,30 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
       return input.updatedRevision;
     });
   }
+
+  async invalidateCandidateApproval(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly staleReason: string;
+    readonly now: Instant;
+  }): Promise<EpicCompilationCandidate | undefined> {
+    return this.withMutex(async () => {
+      const current = await this.getCandidate(input.candidateId, input.productId);
+      if (!current) {
+        return undefined;
+      }
+      if (current.approvalStatus !== 'approved') {
+        return current;
+      }
+      const next: EpicCompilationCandidate = Object.freeze({
+        ...current,
+        approvalStatus: 'stale',
+        approvalStaleReason: input.staleReason,
+        updatedAt: input.now,
+        version: current.version + 1
+      });
+      await writeJsonAtomic(this.candidatePath(next.id), next);
+      return next;
+    });
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
index 82c666d..458ec01 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
@@ -33,6 +33,7 @@ import {
   type FindingId,
   type RequirementsBaselineId,
   type StoryId,
+  type PromotedStorySnapshot,
   type SourceRevision,
   type RequirementRevision,
   type CandidateFinding,
@@ -163,6 +164,7 @@ import {
   type RequirementReconciliationRecord,
   type ProjectionRecord,
   type StoryRecord,
+  type StoryRevisionRecord,
   type PromoteStorySetAtomicInput,
   type PromoteStorySetAtomicResult,
   type ScopedBinaryObjectRecord,
@@ -4051,6 +4053,7 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
       const snapshots = new Map<string, string | null>();
       const createdPaths: string[] = [];
       const promotedStoryIds: StoryId[] = [];
+      const promotedStorySnapshots: PromotedStorySnapshot[] = [];
       let createdCount = 0;
       let updatedCount = 0;
       let noopCount = 0;
@@ -4083,6 +4086,15 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
 
           promotedStoryIds.push(story.id);
           if (mode === 'noop') {
+            const existingStory = await this.getStory(story.id, storyScope);
+            promotedStorySnapshots.push(
+              Object.freeze({
+                storyId: story.id,
+                version: existingStory?.version ?? story.version ?? 1,
+                normativeContentHash:
+                  existingStory?.normativeContentHash ?? story.normativeContentHash ?? ''
+              })
+            );
             noopCount++;
             continue;
           }
@@ -4123,6 +4135,13 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
               scope: storyScope
             });
             createdPaths.push(storyPath);
+            promotedStorySnapshots.push(
+              Object.freeze({
+                storyId: story.id,
+                version: 1,
+                normativeContentHash: story.normativeContentHash ?? ''
+              })
+            );
             createdCount++;
           } else {
             const existingStory = await this.getStory(story.id, storyScope);
@@ -4160,17 +4179,26 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
               version: (existingProj.version ?? 1) + 1,
               scope: projScope
             });
+            const nextStoryVersion = (existingStory.version ?? 1) + 1;
             await writeJsonAtomic(storyPath, {
               ...story,
-              version: (existingStory.version ?? 1) + 1,
+              version: nextStoryVersion,
               scope: storyScope
             });
+            promotedStorySnapshots.push(
+              Object.freeze({
+                storyId: story.id,
+                version: nextStoryVersion,
+                normativeContentHash: story.normativeContentHash ?? ''
+              })
+            );
             updatedCount++;
           }
         }
 
         return {
           promotedStoryIds,
+          promotedStorySnapshots: Object.freeze(promotedStorySnapshots),
           createdCount,
           updatedCount,
           noopCount
@@ -4223,10 +4251,47 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
       ),
       acceptanceCriteria: Object.freeze(record.acceptanceCriteria),
       dependencies: record.dependencies ? Object.freeze(record.dependencies) : undefined,
+      ...(record.richSpecification
+        ? { richSpecification: Object.freeze(record.richSpecification) }
+        : {}),
+      ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
       scope: recordScope
     });
   }
 
+  async saveStoryRevision(revision: StoryRevisionRecord): Promise<void> {
+    assertSafeIdentifier(revision.storyId, 'storyId');
+    const effectiveScope = resolveEffectiveInitiativeScope(revision.scope);
+    const filePath = resolveStorePath(this.baseDir, 'story_revisions', `${revision.storyId}.json`);
+    const existing = (await readJson<StoryRevisionRecord[]>(filePath)) ?? [];
+    const alreadyExists = existing.some(
+      (r) =>
+        r.version === revision.version &&
+        isInitiativeScopeMatch(r.scope ?? LEGACY_INITIATIVE_SCOPE, effectiveScope)
+    );
+    if (alreadyExists) {
+      return;
+    }
+    const next = [...existing, { ...revision, scope: effectiveScope }];
+    await writeJsonAtomic(filePath, next);
+  }
+
+  async listStoryRevisions(
+    storyId: StoryId,
+    scope?: InitiativeScope
+  ): Promise<readonly StoryRevisionRecord[]> {
+    assertSafeIdentifier(storyId, 'storyId');
+    const queryScope = resolveEffectiveInitiativeScope(scope);
+    const filePath = resolveStorePath(this.baseDir, 'story_revisions', `${storyId}.json`);
+    const existing = (await readJson<StoryRevisionRecord[]>(filePath)) ?? [];
+    return Object.freeze(
+      existing
+        .filter((r) => isInitiativeScopeMatch(r.scope ?? LEGACY_INITIATIVE_SCOPE, queryScope))
+        .sort((a, b) => b.version - a.version)
+        .map((r) => Object.freeze({ ...r, snapshot: Object.freeze(r.snapshot) }))
+    );
+  }
+
   async listStories(
     baselineId?: RequirementsBaselineId,
     scope?: InitiativeScope
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
index 8e5edfb..a8de129 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
@@ -2167,4 +2167,35 @@ export class PostgresEpicCompilationRepository implements IEpicCompilationReposi
       return input.updatedRevision;
     });
   }
+
+  async invalidateCandidateApproval(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly staleReason: string;
+    readonly now: Instant;
+  }): Promise<EpicCompilationCandidate | undefined> {
+    return this.db.transaction(async (client) => {
+      const res = await client.query<PayloadRow>(
+        `SELECT payload_json FROM epic_compilation_candidates
+         WHERE id = $1 AND product_id = $2
+         FOR UPDATE`,
+        [input.candidateId, input.productId]
+      );
+      if (res.rows.length === 0) {
+        return undefined;
+      }
+      const current = parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json);
+      if (current.approvalStatus !== 'approved') {
+        return current;
+      }
+      const next: EpicCompilationCandidate = Object.freeze({
+        ...current,
+        approvalStatus: 'stale',
+        approvalStaleReason: input.staleReason,
+        updatedAt: input.now,
+        version: current.version + 1
+      });
+      return this.updateCandidateRow(client, next);
+    });
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
index ff5b358..60c40f3 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
@@ -30,6 +30,8 @@ import {
   type FindingId,
   type RequirementsBaselineId,
   type StoryId,
+  type StoryRichSpecification,
+  type PromotedStorySnapshot,
   type SourceRevision,
   type RequirementRevision,
   type CandidateFinding,
@@ -202,6 +204,7 @@ import {
   type RequirementReconciliationRecord,
   type ProjectionRecord,
   type StoryRecord,
+  type StoryRevisionRecord,
   type PromoteStorySetAtomicInput,
   type PromoteStorySetAtomicResult,
   type ScopedBinaryObjectRecord,
@@ -5246,8 +5249,9 @@ export class PostgresRequirementsRepository
         `INSERT INTO stories (
            id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
            policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
-           metadata, created_at, dependencies, version, product_id, initiative_id
-         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15);`,
+           metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
+           product_id, initiative_id
+         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15, $16, $17);`,
         [
           story.id,
           story.baselineId,
@@ -5264,6 +5268,8 @@ export class PostgresRequirementsRepository
           JSON.stringify(story.metadata),
           story.createdAt,
           story.dependencies ? JSON.stringify(story.dependencies) : null,
+          story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+          story.normativeContentHash ?? null,
           scope.productId,
           scope.initiativeId
         ]
@@ -5295,14 +5301,16 @@ export class PostgresRequirementsRepository
            SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-               metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-           WHERE id = $12 AND product_id = $13 AND initiative_id = $14 AND version = $15;`
+               metadata = $10, dependencies = $11, rich_specification = $12,
+               normative_content_hash = $13, version = version + 1, updated_at = NOW()
+           WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17;`
         : `UPDATE stories
            SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-               metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-           WHERE id = $12 AND product_id = $13 AND initiative_id = $14;`;
+               metadata = $10, dependencies = $11, rich_specification = $12,
+               normative_content_hash = $13, version = version + 1, updated_at = NOW()
+           WHERE id = $14 AND product_id = $15 AND initiative_id = $16;`;
 
     const params: unknown[] = [
       story.baselineId,
@@ -5316,6 +5324,8 @@ export class PostgresRequirementsRepository
       story.gherkinText,
       JSON.stringify(story.metadata),
       story.dependencies ? JSON.stringify(story.dependencies) : null,
+      story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+      story.normativeContentHash ?? null,
       story.id,
       scope.productId,
       scope.initiativeId
@@ -5415,14 +5425,16 @@ export class PostgresRequirementsRepository
              SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                  requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                  scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                 metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-             WHERE id = $12 AND product_id = $13 AND initiative_id = $14 AND version = $15;`
+                 metadata = $10, dependencies = $11, rich_specification = $12,
+                 normative_content_hash = $13, version = version + 1, updated_at = NOW()
+             WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17;`
           : `UPDATE stories
              SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                  requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                  scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                 metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-             WHERE id = $12 AND product_id = $13 AND initiative_id = $14;`;
+                 metadata = $10, dependencies = $11, rich_specification = $12,
+                 normative_content_hash = $13, version = version + 1, updated_at = NOW()
+             WHERE id = $14 AND product_id = $15 AND initiative_id = $16;`;
 
       const storyParams: unknown[] = [
         story.baselineId,
@@ -5438,6 +5450,8 @@ export class PostgresRequirementsRepository
         story.gherkinText,
         JSON.stringify(story.metadata),
         story.dependencies ? JSON.stringify(story.dependencies) : null,
+        story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+        story.normativeContentHash ?? null,
         story.id,
         storyScope.productId,
         storyScope.initiativeId
@@ -5469,6 +5483,7 @@ export class PostgresRequirementsRepository
       params.baselineId,
       async () => {
         const promotedStoryIds: StoryId[] = [];
+        const promotedStorySnapshots: PromotedStorySnapshot[] = [];
         const pendingBlobs: { readonly blobKey: string; readonly content: string }[] = [];
         let createdCount = 0;
         let updatedCount = 0;
@@ -5497,6 +5512,15 @@ export class PostgresRequirementsRepository
 
             promotedStoryIds.push(story.id);
             if (mode === 'noop') {
+              const existing = await this.getStory(story.id, storyScope, tx);
+              promotedStorySnapshots.push(
+                Object.freeze({
+                  storyId: story.id,
+                  version: existing?.version ?? story.version ?? 1,
+                  normativeContentHash:
+                    existing?.normativeContentHash ?? story.normativeContentHash ?? ''
+                })
+              );
               noopCount++;
               continue;
             }
@@ -5534,8 +5558,9 @@ export class PostgresRequirementsRepository
                 `INSERT INTO stories (
                    id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
                    policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
-                   metadata, created_at, dependencies, version, product_id, initiative_id
-                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15);`,
+                   metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
+                   product_id, initiative_id
+                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15, $16, $17);`,
                 [
                   story.id,
                   story.baselineId,
@@ -5552,10 +5577,19 @@ export class PostgresRequirementsRepository
                   JSON.stringify(story.metadata),
                   story.createdAt,
                   story.dependencies ? JSON.stringify(story.dependencies) : null,
+                  story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+                  story.normativeContentHash ?? null,
                   storyScope.productId,
                   storyScope.initiativeId
                 ]
               );
+              promotedStorySnapshots.push(
+                Object.freeze({
+                  storyId: story.id,
+                  version: 1,
+                  normativeContentHash: story.normativeContentHash ?? ''
+                })
+              );
               createdCount++;
             } else {
               const expProjVer = item.expectedProjectionVersion ?? projection.version;
@@ -5603,14 +5637,18 @@ export class PostgresRequirementsRepository
                      SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                          requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                          scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                         metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-                     WHERE id = $12 AND product_id = $13 AND initiative_id = $14 AND version = $15;`
+                         metadata = $10, dependencies = $11, rich_specification = $12,
+                         normative_content_hash = $13, version = version + 1, updated_at = NOW()
+                     WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17
+                     RETURNING version;`
                   : `UPDATE stories
                      SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                          requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                          scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                         metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-                     WHERE id = $12 AND product_id = $13 AND initiative_id = $14;`;
+                         metadata = $10, dependencies = $11, rich_specification = $12,
+                         normative_content_hash = $13, version = version + 1, updated_at = NOW()
+                     WHERE id = $14 AND product_id = $15 AND initiative_id = $16
+                     RETURNING version;`;
               const storyParams: unknown[] = [
                 story.baselineId,
                 story.projectionId,
@@ -5625,17 +5663,26 @@ export class PostgresRequirementsRepository
                 story.gherkinText,
                 JSON.stringify(story.metadata),
                 story.dependencies ? JSON.stringify(story.dependencies) : null,
+                story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+                story.normativeContentHash ?? null,
                 story.id,
                 storyScope.productId,
                 storyScope.initiativeId
               ];
               if (expStoryVer !== undefined) storyParams.push(expStoryVer);
-              const storyRes = await tx.query(storyQuery, storyParams);
+              const storyRes = await tx.query<{ version: number }>(storyQuery, storyParams);
               if (storyRes.rowCount === 0) {
                 throw new OptimisticConcurrencyConflictError(
                   `Concurrency conflict updating story '${story.id}' during atomic promotion`
                 );
               }
+              promotedStorySnapshots.push(
+                Object.freeze({
+                  storyId: story.id,
+                  version: storyRes.rows[0]?.version ?? (expStoryVer ?? 1) + 1,
+                  normativeContentHash: story.normativeContentHash ?? ''
+                })
+              );
               updatedCount++;
             }
           }
@@ -5649,6 +5696,7 @@ export class PostgresRequirementsRepository
 
         return {
           promotedStoryIds,
+          promotedStorySnapshots: Object.freeze(promotedStorySnapshots),
           createdCount,
           updatedCount,
           noopCount
@@ -5680,6 +5728,8 @@ export class PostgresRequirementsRepository
       created_at: string | Date;
       dependencies?: string | string[] | null;
       version?: number | null;
+      rich_specification?: string | StoryRichSpecification | null;
+      normative_content_hash?: string | null;
       product_id: string;
       initiative_id: string;
     }>(`SELECT * FROM stories WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`, [
@@ -5715,6 +5765,11 @@ export class PostgresRequirementsRepository
         ? JSON.parse(row.dependencies)
         : row.dependencies
       : undefined;
+    const richSpecification = row.rich_specification
+      ? ((typeof row.rich_specification === 'string'
+          ? JSON.parse(row.rich_specification)
+          : row.rich_specification) as StoryRichSpecification)
+      : undefined;
 
     return Object.freeze({
       id: createStoryId(row.id),
@@ -5757,10 +5812,88 @@ export class PostgresRequirementsRepository
       dependencies: rawDeps
         ? Object.freeze((rawDeps as string[]).map((d) => createStoryId(d)))
         : undefined,
+      ...(richSpecification ? { richSpecification: Object.freeze(richSpecification) } : {}),
+      ...(row.normative_content_hash ? { normativeContentHash: row.normative_content_hash } : {}),
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
 
+  async saveStoryRevision(
+    revision: StoryRevisionRecord,
+    executor: ISqlDatabaseClient = this.activeDb
+  ): Promise<void> {
+    assertSafeIdentifier(revision.storyId, 'storyId');
+    const scope = resolveEffectiveInitiativeScope(revision.scope);
+    await executor.query(
+      `INSERT INTO story_revisions (
+         id, story_id, version, normative_content_hash, payload_json,
+         edited_by, edit_rationale, created_at, product_id, initiative_id
+       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
+       ON CONFLICT (story_id, version, product_id, initiative_id) DO NOTHING;`,
+      [
+        revision.id,
+        revision.storyId,
+        revision.version,
+        revision.normativeContentHash ?? null,
+        JSON.stringify(revision.snapshot),
+        revision.editedBy ?? null,
+        revision.editRationale ?? null,
+        revision.createdAt,
+        scope.productId,
+        scope.initiativeId
+      ]
+    );
+  }
+
+  async listStoryRevisions(
+    storyId: StoryId,
+    scope?: InitiativeScope,
+    executor: ISqlDatabaseClient = this.activeDb
+  ): Promise<readonly StoryRevisionRecord[]> {
+    assertSafeIdentifier(storyId, 'storyId');
+    const effectiveScope = resolveEffectiveInitiativeScope(scope);
+    const res = await executor.query<{
+      id: string;
+      story_id: string;
+      version: number;
+      normative_content_hash: string | null;
+      payload_json: string | StoryRecord;
+      edited_by: string | null;
+      edit_rationale: string | null;
+      created_at: string | Date;
+      product_id: string;
+      initiative_id: string;
+    }>(
+      `SELECT * FROM story_revisions
+       WHERE story_id = $1 AND product_id = $2 AND initiative_id = $3
+       ORDER BY version DESC;`,
+      [storyId, effectiveScope.productId, effectiveScope.initiativeId]
+    );
+    return Object.freeze(
+      res.rows.map((row) => {
+        const snapshot =
+          typeof row.payload_json === 'string'
+            ? (JSON.parse(row.payload_json) as StoryRecord)
+            : row.payload_json;
+        return Object.freeze({
+          id: row.id,
+          storyId: createStoryId(row.story_id),
+          version: row.version,
+          ...(row.normative_content_hash
+            ? { normativeContentHash: row.normative_content_hash }
+            : {}),
+          snapshot: Object.freeze(snapshot),
+          ...(row.edited_by ? { editedBy: createActorId(row.edited_by) } : {}),
+          ...(row.edit_rationale ? { editRationale: row.edit_rationale } : {}),
+          createdAt: createInstant(
+            row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
+          ),
+          scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
+        });
+      })
+    );
+  }
+
   async listStories(
     baselineId?: RequirementsBaselineId,
     scope?: InitiativeScope,
diff --git a/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts b/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts
index c2e068d..23b3f09 100644
--- a/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts
+++ b/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts
@@ -1,5 +1,6 @@
 import type {
   IGherkinValidatorGateway,
+  GherkinValidationOptions,
   GherkinValidationResult,
   GherkinValidationErrorDetails,
   ParsedGherkinDocument,
@@ -7,9 +8,24 @@ import type {
 } from '../../application/ports/validation/IGherkinValidatorGateway.js';
 
 const STEP_KEYWORDS = ['Given', 'When', 'Then', 'And', 'But'] as const;
+const SCENARIO_CATEGORY_TAGS = new Set([
+  'behavioral',
+  'negative',
+  'auth',
+  'error',
+  'architecture',
+  'visual',
+  'a11y',
+  'responsive'
+]);
+const PLACEHOLDER_THEN_PATTERN =
+  /^(?:todo|tbd|placeholder|ac\d+|works?\s+as\s+expected|handles?\s+errors?\s+appropriately|meets?\s+requirements?|implement\s+feature)$/i;
 
 export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
-  async validate(gherkinText: string): Promise<GherkinValidationResult> {
+  async validate(
+    gherkinText: string,
+    options?: GherkinValidationOptions
+  ): Promise<GherkinValidationResult> {
     const raw = this.stripMarkdownFences(gherkinText).trim();
     if (!raw) {
       return {
@@ -28,9 +44,14 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
     const narrativeLines: string[] = [];
 
     let declaredBaselineId: string | undefined;
+    let declaredArchitecturePolicyRef: string | undefined;
+    let declaredArchitectureFoundationRef: string | undefined;
+    let declaredVisualContractRef: string | undefined;
+    let declaredScreenRef: string | undefined;
     const declaredStoryReqIds = new Set<string>();
     const declaredStoryPolIds = new Set<string>();
     const declaredStoryDependencies = new Set<string>();
+    const declaredStoryDependencyRationales: { storyId: string; rationale?: string }[] = [];
 
     const scenarios: ParsedGherkinScenario[] = [];
 
@@ -54,9 +75,35 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
             line: currentScenarioLine
           });
         }
+        if (options?.strictRichAc) {
+          const hasThen = currentScenarioSteps.some((s) => s.keyword === 'Then');
+          if (!hasThen) {
+            errors.push({
+              message: `Scenario '${currentScenarioTitle}' must include a 'Then' outcome in strict mode.`,
+              line: currentScenarioLine
+            });
+          }
+          for (const st of currentScenarioSteps) {
+            if (st.keyword === 'Then' && PLACEHOLDER_THEN_PATTERN.test(st.text.trim())) {
+              errors.push({
+                message: `Scenario '${currentScenarioTitle}' has a placeholder 'Then' assertion: '${st.text}'.`,
+                line: st.line
+              });
+            }
+          }
+        }
+        const categories = currentScenarioTags
+          .map((t) => t.replace(/^@/, '').toLowerCase())
+          .filter((t) => SCENARIO_CATEGORY_TAGS.has(t));
         scenarios.push({
           title: currentScenarioTitle,
           tags: Object.freeze([...currentScenarioTags]),
+          ...(categories.length > 0
+            ? {
+                categories: Object.freeze(categories),
+                scenarioKind: categories[0]
+              }
+            : {}),
           steps: Object.freeze(
             currentScenarioSteps.map((s) => ({ keyword: s.keyword, text: s.text, line: s.line }))
           ),
@@ -116,9 +163,21 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
         }
       }
 
-      // story dependencies
+      // story dependencies (including optional rationale: STORY-1 (rationale: ...))
+      const depWithRationaleMatches = text.matchAll(
+        /(?:#\s*@depends-on|@depends-on)(?::)?\s*([A-Za-z0-9_-]+)\s*\(\s*rationale:\s*([^)]+)\)/gi
+      );
+      for (const m of depWithRationaleMatches) {
+        const depId = m[1].trim();
+        const rationale = m[2].trim();
+        declaredStoryDependencies.add(depId);
+        if (!declaredStoryDependencyRationales.some((d) => d.storyId === depId)) {
+          declaredStoryDependencyRationales.push({ storyId: depId, rationale });
+        }
+      }
+
       const depMatches = text.matchAll(
-        /(?:#\s*(?:@depends-on|@dependencies)|(?:@depends-on|@dependencies))(?::)?\s*([^\r\n@#]+)/gi
+        /(?:#\s*(?:@depends-on|@dependencies)|(?:@depends-on|@dependencies))(?::)?\s*([^\r\n@#()]+)/gi
       );
       for (const m of depMatches) {
         const cleaned = m[1].replace(/^[:\s]+/, '').trim();
@@ -128,8 +187,28 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
           .filter((s) => s.length > 0 && !s.startsWith('@') && !s.startsWith('#') && s !== ':');
         for (const id of ids) {
           declaredStoryDependencies.add(id);
+          if (!declaredStoryDependencyRationales.some((d) => d.storyId === id)) {
+            declaredStoryDependencyRationales.push({ storyId: id });
+          }
         }
       }
+
+      const archPolicyMatch = text.match(/#\s*@architecture-policy:\s*([^\r\n]+)/i);
+      if (archPolicyMatch && !declaredArchitecturePolicyRef) {
+        declaredArchitecturePolicyRef = archPolicyMatch[1].trim();
+      }
+      const archFoundationMatch = text.match(/#\s*@architecture-foundation:\s*([^\r\n]+)/i);
+      if (archFoundationMatch && !declaredArchitectureFoundationRef) {
+        declaredArchitectureFoundationRef = archFoundationMatch[1].trim();
+      }
+      const visualContractMatch = text.match(/#\s*@visual-contract:\s*([^\r\n]+)/i);
+      if (visualContractMatch && !declaredVisualContractRef) {
+        declaredVisualContractRef = visualContractMatch[1].trim();
+      }
+      const screenMatch = text.match(/#\s*@screen:\s*([^\r\n]+)/i);
+      if (screenMatch && !declaredScreenRef) {
+        declaredScreenRef = screenMatch[1].trim();
+      }
     };
 
     for (let i = 0; i < lines.length; i++) {
@@ -146,7 +225,7 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
       if (insideScenario && currentScenarioSteps.length > 0) {
         if (
           line.startsWith('@') ||
-          /^#\s*@(requirements|req|implements|policy-constraints|baseline|depends-on|dependencies)/i.test(
+          /^#\s*@(requirements|req|implements|policy-constraints|baseline|depends-on|dependencies|architecture-policy|architecture-foundation|visual-contract|screen)/i.test(
             line
           )
         ) {
@@ -298,6 +377,12 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
       });
     }
 
+    if (options?.strictRichAc && declaredStoryReqIds.size === 0) {
+      errors.push({
+        message: 'Gherkin document must declare @requirements provenance in strict mode.'
+      });
+    }
+
     if (errors.length > 0) {
       return {
         isValid: false,
@@ -356,6 +441,17 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
         declaredStoryDependencies.size > 0
           ? Object.freeze([...declaredStoryDependencies])
           : undefined,
+      ...(declaredStoryDependencyRationales.length > 0
+        ? {
+            declaredStoryDependencyRationales: Object.freeze(
+              declaredStoryDependencyRationales.map((d) => Object.freeze(d))
+            )
+          }
+        : {}),
+      ...(declaredArchitecturePolicyRef ? { declaredArchitecturePolicyRef } : {}),
+      ...(declaredArchitectureFoundationRef ? { declaredArchitectureFoundationRef } : {}),
+      ...(declaredVisualContractRef ? { declaredVisualContractRef } : {}),
+      ...(declaredScreenRef ? { declaredScreenRef } : {}),
       scenarios: Object.freeze(scenarios)
     };
 
diff --git a/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts b/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts
index 7f40dac..b859eaf 100644
--- a/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts
+++ b/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts
@@ -192,7 +192,7 @@ describe('EvaluateStoryReadinessUseCase', () => {
     expect(report.isReady).toBe(true);
     expect(report.status).toBe('implementation-ready');
     expect(report.failures).toHaveLength(0);
-    expect(report.passedRules).toHaveLength(10);
+    expect(report.passedRules).toHaveLength(14);
   });
 
   it('throws UnknownStoryError when story does not exist in repository', async () => {
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index 966087d..a906fcb 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(31);
+        expect(status.currentVersion).toBe(32);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(31);
+        expect(readyBody.database?.details?.currentMigration).toBe(32);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 849eb34..d17042a 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(31);
+    expect(statusAfter.currentVersion).toBe(32);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index 30473a7..ae4a89c 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(31);
+      expect(readyBody.database?.details?.currentMigration).toBe(32);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/epic/components/StorySetPanel.tsx b/apps/web/src/features/epic/components/StorySetPanel.tsx
index f827a61..22337d7 100644
--- a/apps/web/src/features/epic/components/StorySetPanel.tsx
+++ b/apps/web/src/features/epic/components/StorySetPanel.tsx
@@ -88,6 +88,11 @@ export function StorySetPanel({
                 {latestStorySet.coverageReport.assignedRequirementRevisionIds.length}/
                 {latestStorySet.coverageReport.inScopeRequirementRevisionIds.length})
               </span>
+              {latestStorySet.executionOrder && latestStorySet.executionOrder.length > 0 && (
+                <span data-testid="story-set-execution-order" className="font-mono">
+                  Order: {latestStorySet.executionOrder.join(' → ')}
+                </span>
+              )}
             </div>
           ) : (
             <p className="text-xs text-slate-500 mt-1">No story set compiled yet.</p>
@@ -213,6 +218,42 @@ export function StorySetPanel({
                       .join('; ')}
                   </div>
                 )}
+                {staged?.story?.richSpecification && (
+                  <div
+                    className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-600"
+                    data-testid={`story-rich-ac-${slice.storyId}`}
+                  >
+                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
+                      Behavioral AC: {staged.story.richSpecification.behavioralAc.length}
+                    </span>
+                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
+                      Negative Cases: {staged.story.richSpecification.negativeCases.length}
+                    </span>
+                    {staged.story.richSpecification.architectureAc && (
+                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
+                        Arch: {staged.story.richSpecification.architectureAc.policyRevisionId} (
+                        {
+                          staged.story.richSpecification.architectureAc.verificationCommandsOrTests
+                            .length
+                        }{' '}
+                        checks)
+                      </span>
+                    )}
+                    {staged.story.richSpecification.visualAc && (
+                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
+                        Visual: {staged.story.richSpecification.visualAc.screenTargets.length}{' '}
+                        screens ·{' '}
+                        {staged.story.richSpecification.visualAc.visualVerificationChecks.length}{' '}
+                        checks
+                      </span>
+                    )}
+                    {staged.normativeContentHash && (
+                      <span className="font-mono text-slate-400">
+                        hash:{staged.normativeContentHash.slice(0, 8)}
+                      </span>
+                    )}
+                  </div>
+                )}
               </div>
             );
           })}
diff --git a/apps/web/src/features/handoff/components/DependencyGraphSection.tsx b/apps/web/src/features/handoff/components/DependencyGraphSection.tsx
index b30d352..6c8431e 100644
--- a/apps/web/src/features/handoff/components/DependencyGraphSection.tsx
+++ b/apps/web/src/features/handoff/components/DependencyGraphSection.tsx
@@ -192,17 +192,29 @@ export function DependencyGraphSection({ graph }: DependencyGraphSectionProps) {
                 <div
                   key={i}
                   data-testid="graph-edge-item"
-                  className="flex items-center justify-between p-2.5 bg-gray-50 border border-gray-200 rounded-md text-xs font-mono"
+                  className="flex flex-col gap-1 p-2.5 bg-gray-50 border border-gray-200 rounded-md text-xs"
                 >
-                  <div className="flex items-center gap-2">
-                    <span className="text-gray-500 text-[10px]">Prereq:</span>
-                    <span className="font-bold text-gray-800">{edge.from}</span>
-                  </div>
-                  <span className="text-indigo-600 font-bold">➔</span>
-                  <div className="flex items-center gap-2">
-                    <span className="text-gray-500 text-[10px]">Dependent:</span>
-                    <span className="font-bold text-gray-800">{edge.to}</span>
+                  <div className="flex items-center justify-between font-mono">
+                    <div className="flex items-center gap-2">
+                      <span className="text-gray-500 text-[10px]">Prereq:</span>
+                      <span className="font-bold text-gray-800">{edge.from}</span>
+                    </div>
+                    <span className="text-indigo-600 font-bold">➔</span>
+                    <div className="flex items-center gap-2">
+                      <span className="text-gray-500 text-[10px]">Dependent:</span>
+                      <span className="font-bold text-gray-800">{edge.to}</span>
+                    </div>
                   </div>
+                  {edge.rationale && (
+                    <div className="text-[11px] text-gray-600 border-t border-gray-200/70 pt-1">
+                      {edge.dependencyKind && (
+                        <span className="font-medium text-gray-700 mr-1">
+                          [{edge.dependencyKind}]
+                        </span>
+                      )}
+                      {edge.rationale}
+                    </div>
+                  )}
                 </div>
               ))}
             </div>
diff --git a/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx b/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx
index c35ec6f..0cddba3 100644
--- a/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx
+++ b/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx
@@ -194,6 +194,19 @@ export function StoryReadinessBacklogSection({
                       <span className="font-mono text-xs font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">
                         {story.id}
                       </span>
+                      {story.version !== undefined && (
+                        <span className="font-mono text-[11px] text-gray-500 bg-gray-50 border border-gray-200 px-1.5 py-0.5 rounded">
+                          v{story.version}
+                        </span>
+                      )}
+                      {story.normativeContentHash && (
+                        <span
+                          className="font-mono text-[11px] text-gray-400"
+                          title={story.normativeContentHash}
+                        >
+                          #{story.normativeContentHash.slice(0, 8)}
+                        </span>
+                      )}
                       <h3 className="text-sm font-bold text-gray-900 truncate">{story.title}</h3>
                       <div
                         data-testid="story-readiness-badge"
@@ -523,6 +536,36 @@ export function StoryReadinessBacklogSection({
                 {/* Expanded Details: Gherkin Source & Historical Export Audit Trail */}
                 {isExpanded && (
                   <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
+                    {story.richSpecification && (
+                      <div
+                        data-testid={`story-rich-spec-details-${story.id}`}
+                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2"
+                      >
+                        <div>
+                          <span className="font-semibold text-gray-800">Objective:</span>{' '}
+                          <span className="text-gray-700">{story.richSpecification.objective}</span>
+                        </div>
+                        <div className="flex flex-wrap gap-2">
+                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
+                            Behavioral AC: {story.richSpecification.behavioralAc.length}
+                          </span>
+                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
+                            Negative Cases: {story.richSpecification.negativeCases.length}
+                          </span>
+                          {story.richSpecification.architectureAc && (
+                            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-medium">
+                              Arch Policy: {story.richSpecification.architectureAc.policyRevisionId}
+                            </span>
+                          )}
+                          {story.richSpecification.visualAc && (
+                            <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">
+                              Visual Contract:{' '}
+                              {story.richSpecification.visualAc.visualIntentContractRevisionId}
+                            </span>
+                          )}
+                        </div>
+                      </div>
+                    )}
                     {/* Historical Export Audit Trail */}
                     {staleness?.history && staleness.history.length > 0 && (
                       <div data-testid={`story-export-history-${story.id}`} className="space-y-2">
diff --git a/packages/contracts/src/epic-compilation/dto.ts b/packages/contracts/src/epic-compilation/dto.ts
index 3d5a015..ba243c7 100644
--- a/packages/contracts/src/epic-compilation/dto.ts
+++ b/packages/contracts/src/epic-compilation/dto.ts
@@ -130,6 +130,7 @@ import type {
   UncoveredRequirementReportDtoSchema,
   SliceSplitDecisionDtoSchema,
   EpicDecompositionPlanDtoSchema,
+  PromotedStorySnapshotDtoSchema,
   StagedCompiledStoryDtoSchema,
   StorySetCoverageReportDtoSchema,
   StorySetValidationIssueDtoSchema,
@@ -405,6 +406,7 @@ export type EpicStorySliceSpecDto = z.infer<typeof EpicStorySliceSpecDtoSchema>;
 export type UncoveredRequirementReportDto = z.infer<typeof UncoveredRequirementReportDtoSchema>;
 export type SliceSplitDecisionDto = z.infer<typeof SliceSplitDecisionDtoSchema>;
 export type EpicDecompositionPlanDto = z.infer<typeof EpicDecompositionPlanDtoSchema>;
+export type PromotedStorySnapshotDto = z.infer<typeof PromotedStorySnapshotDtoSchema>;
 export type StagedCompiledStoryDto = z.infer<typeof StagedCompiledStoryDtoSchema>;
 export type StorySetCoverageReportDto = z.infer<typeof StorySetCoverageReportDtoSchema>;
 export type StorySetValidationIssueDto = z.infer<typeof StorySetValidationIssueDtoSchema>;
diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
index 9d9a39e..a4c5265 100644
--- a/packages/contracts/src/epic-compilation/schemas.ts
+++ b/packages/contracts/src/epic-compilation/schemas.ts
@@ -67,7 +67,11 @@ import {
   JobResultReferenceDtoSchema
 } from '../jobs/schemas.js';
 import { ConfirmedDesignObservationInputDtoSchema } from '../discovery/schemas.js';
-import { EvidenceReferenceDtoSchema, StoryDtoSchema } from '../requirements/schemas.js';
+import {
+  EvidenceReferenceDtoSchema,
+  StoryDtoSchema,
+  StoryPrerequisiteLinkDtoSchema
+} from '../requirements/schemas.js';
 import { DesignVisualInspectionDisclosureDtoSchema } from '../product/designArtifactSchemas.js';
 import { DesignEvidenceCitationDtoSchema } from '../product/repositorySnapshotSchemas.js';
 
@@ -2581,6 +2585,7 @@ export const EpicStorySliceSpecDtoSchema = z.object({
   requirementRevisionIds: z.array(NonEmptyIdSchema).min(1),
   prerequisiteSliceKeys: z.array(NonEmptyIdSchema),
   prerequisiteStoryIds: z.array(NonEmptyIdSchema),
+  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema).optional(),
   independentVerificationSummary: z.string().trim().min(1),
   architectureTraceability: StoryArchitectureTraceabilityDtoSchema.optional(),
   sharedDesignRefs: StorySharedDesignRefsDtoSchema.optional(),
@@ -2606,7 +2611,14 @@ export const EpicDecompositionPlanDtoSchema = z.object({
   slices: z.array(EpicStorySliceSpecDtoSchema),
   uncoveredRequirements: z.array(UncoveredRequirementReportDtoSchema),
   excludedOperatorSeedTaskIds: z.array(NonEmptyIdSchema),
-  splitDecisions: z.array(SliceSplitDecisionDtoSchema)
+  splitDecisions: z.array(SliceSplitDecisionDtoSchema),
+  executionOrder: z.array(NonEmptyIdSchema).optional()
+});
+
+export const PromotedStorySnapshotDtoSchema = z.object({
+  storyId: NonEmptyIdSchema,
+  version: z.number().int().positive(),
+  normativeContentHash: Sha256DtoSchema
 });
 
 export const StagedCompiledStoryDtoSchema = z.object({
@@ -2617,6 +2629,7 @@ export const StagedCompiledStoryDtoSchema = z.object({
   status: StagedStoryStatusSchema,
   story: StoryDtoSchema.optional(),
   contentHash: Sha256DtoSchema.optional(),
+  normativeContentHash: Sha256DtoSchema.optional(),
   provider: z.string().trim().min(1).optional(),
   model: z.string().trim().min(1).optional(),
   attemptCount: z.number().int().nonnegative(),
@@ -2678,6 +2691,8 @@ export const EpicStorySetRevisionDtoSchema = z.object({
   authorityClassification: StorySetAuthorityClassificationSchema,
   promotionStatus: StorySetPromotionStatusSchema,
   promotedStoryIds: z.array(NonEmptyIdSchema),
+  promotedStorySnapshots: z.array(PromotedStorySnapshotDtoSchema).optional(),
+  executionOrder: z.array(NonEmptyIdSchema).optional(),
   pinnedInputs: StorySetPinnedInputsDtoSchema,
   storySetInputDigest: Sha256DtoSchema,
   decompositionPlan: EpicDecompositionPlanDtoSchema,
diff --git a/packages/contracts/src/requirements/dto.ts b/packages/contracts/src/requirements/dto.ts
index fd72f2e..164b821 100644
--- a/packages/contracts/src/requirements/dto.ts
+++ b/packages/contracts/src/requirements/dto.ts
@@ -59,7 +59,22 @@ import type {
   GherkinStepKeywordSchema,
   GherkinStepDtoSchema,
   GherkinScenarioDtoSchema,
+  StoryPrerequisiteKindSchema,
+  StoryPrerequisiteLinkDtoSchema,
+  NormativeStoryRuleDtoSchema,
+  NormativeStoryNfrDtoSchema,
+  StorySharedContractRefDtoSchema,
+  BehavioralAcceptanceCriterionDtoSchema,
+  NegativeAcceptanceCaseDtoSchema,
+  StoryArchitectureAcceptanceCriteriaDtoSchema,
+  StoryVisualAssetRefDtoSchema,
+  StoryVisualScreenTargetDtoSchema,
+  StoryVisualVerificationCheckDtoSchema,
+  StoryVisualAcceptanceCriteriaDtoSchema,
+  StoryRichSpecificationDtoSchema,
   StoryDtoSchema,
+  UpdateStoryRequestDtoSchema,
+  StoryRevisionSnapshotDtoSchema,
   GenerateStoryRequestDtoSchema,
   ListStoriesResponseDtoSchema,
   StoryReadinessRuleIdSchema,
@@ -161,7 +176,28 @@ export type StoryNarrativeDto = z.infer<typeof StoryNarrativeDtoSchema>;
 export type GherkinStepKeywordDto = z.infer<typeof GherkinStepKeywordSchema>;
 export type GherkinStepDto = z.infer<typeof GherkinStepDtoSchema>;
 export type GherkinScenarioDto = z.infer<typeof GherkinScenarioDtoSchema>;
+export type StoryPrerequisiteKindDto = z.infer<typeof StoryPrerequisiteKindSchema>;
+export type StoryPrerequisiteLinkDto = z.infer<typeof StoryPrerequisiteLinkDtoSchema>;
+export type NormativeStoryRuleDto = z.infer<typeof NormativeStoryRuleDtoSchema>;
+export type NormativeStoryNfrDto = z.infer<typeof NormativeStoryNfrDtoSchema>;
+export type StorySharedContractRefDto = z.infer<typeof StorySharedContractRefDtoSchema>;
+export type BehavioralAcceptanceCriterionDto = z.infer<
+  typeof BehavioralAcceptanceCriterionDtoSchema
+>;
+export type NegativeAcceptanceCaseDto = z.infer<typeof NegativeAcceptanceCaseDtoSchema>;
+export type StoryArchitectureAcceptanceCriteriaDto = z.infer<
+  typeof StoryArchitectureAcceptanceCriteriaDtoSchema
+>;
+export type StoryVisualAssetRefDto = z.infer<typeof StoryVisualAssetRefDtoSchema>;
+export type StoryVisualScreenTargetDto = z.infer<typeof StoryVisualScreenTargetDtoSchema>;
+export type StoryVisualVerificationCheckDto = z.infer<typeof StoryVisualVerificationCheckDtoSchema>;
+export type StoryVisualAcceptanceCriteriaDto = z.infer<
+  typeof StoryVisualAcceptanceCriteriaDtoSchema
+>;
+export type StoryRichSpecificationDto = z.infer<typeof StoryRichSpecificationDtoSchema>;
 export type StoryDto = z.infer<typeof StoryDtoSchema>;
+export type UpdateStoryRequestDto = z.infer<typeof UpdateStoryRequestDtoSchema>;
+export type StoryRevisionSnapshotDto = z.infer<typeof StoryRevisionSnapshotDtoSchema>;
 export type GenerateStoryRequestDto = z.infer<typeof GenerateStoryRequestDtoSchema>;
 export type ListStoriesResponseDto = z.infer<typeof ListStoriesResponseDtoSchema>;
 
diff --git a/packages/contracts/src/requirements/schemas.ts b/packages/contracts/src/requirements/schemas.ts
index 71285bf..56a5fd8 100644
--- a/packages/contracts/src/requirements/schemas.ts
+++ b/packages/contracts/src/requirements/schemas.ts
@@ -24,6 +24,7 @@ import {
   DISCOVERED_BY,
   POLICY_CONSTRAINT_STATES,
   ENGINEERING_DECISION_STATES,
+  STORY_PREREQUISITE_KINDS,
   STORY_READINESS_RULE_IDS,
   isValidInstant
 } from '@solutions-studio/domain';
@@ -645,6 +646,163 @@ export const GherkinScenarioDtoSchema = z.object({
   rawText: z.string().optional()
 });
 
+export const StoryPrerequisiteKindSchema = z.enum(STORY_PREREQUISITE_KINDS);
+
+export const StoryPrerequisiteLinkDtoSchema = z.object({
+  storyId: z.string().min(1),
+  dependencyKind: StoryPrerequisiteKindSchema,
+  rationale: z.string().min(1),
+  producedArtifactOrContract: z.string().min(1).optional()
+});
+
+export const NormativeStoryRuleDtoSchema = z.object({
+  ruleId: z.string().min(1),
+  normativeText: z.string().min(1),
+  sourceRefIds: z.array(z.string().min(1)),
+  authorityKind: z.enum([
+    'requirement-revision',
+    'policy-constraint',
+    'engineering-decision',
+    'founder-decision'
+  ])
+});
+
+export const NormativeStoryNfrDtoSchema = z.object({
+  nfrId: z.string().min(1),
+  category: z.string().min(1),
+  normativeText: z.string().min(1),
+  measurableTarget: z.string().min(1),
+  sourceRefIds: z.array(z.string().min(1))
+});
+
+export const StorySharedContractRefDtoSchema = z.object({
+  contractKey: z.string().min(1),
+  direction: z.enum(['produces', 'consumes', 'both']),
+  normativeSummary: z.string().min(1),
+  sharedSolutionDesignRevisionId: z.string().min(1).optional(),
+  sharedSolutionDesignDigest: z.string().min(1).optional()
+});
+
+export const BehavioralAcceptanceCriterionDtoSchema = z.object({
+  acId: z.string().min(1),
+  statement: z.string().min(1),
+  verificationMethod: z.string().min(1),
+  requirementRevisionIds: z.array(z.string().min(1)).min(1),
+  policyConstraintRevisionIds: z.array(z.string().min(1)).optional(),
+  scenarioId: z.string().min(1).optional()
+});
+
+export const NegativeAcceptanceCaseDtoSchema = z.object({
+  caseId: z.string().min(1),
+  category: z.enum([
+    'authorization',
+    'validation',
+    'error-handling',
+    'concurrency',
+    'boundary-failure',
+    'not-applicable'
+  ]),
+  trigger: z.string().min(1),
+  expectedOutcome: z.string().min(1),
+  requirementRevisionIds: z.array(z.string().min(1)).min(1),
+  policyConstraintRevisionIds: z.array(z.string().min(1)).optional(),
+  scenarioId: z.string().min(1).optional()
+});
+
+export const StoryArchitectureAcceptanceCriteriaDtoSchema = z.object({
+  policyRevisionId: z.string().min(1),
+  policyDigest: z.string().min(1),
+  architectureFoundationRevisionId: z.string().min(1).optional(),
+  architectureFoundationContentDigest: z.string().min(1).optional(),
+  executableFoundationStoryKey: z.string().min(1).optional(),
+  boundedContextKey: z.string().min(1).optional(),
+  layerScope: z.array(z.string().min(1)),
+  requiredInvariantIds: z.array(z.string().min(1)),
+  allowedInteractionContractKeys: z.array(z.string().min(1)),
+  adrKeys: z.array(z.string().min(1)),
+  appliedExceptionRefs: z.array(
+    z.object({
+      exceptionId: z.string().min(1),
+      exceptionDigest: z.string().min(1)
+    })
+  ),
+  normativeRules: z.array(
+    z.object({
+      ruleKey: z.string().min(1),
+      normativeText: z.string().min(1),
+      verificationMechanism: z.string().min(1)
+    })
+  ),
+  verificationCommandsOrTests: z.array(
+    z.object({
+      kind: z.enum(['boundary-check', 'invariant-test', 'contract-test', 'ci-gate', 'command']),
+      target: z.string().min(1),
+      description: z.string().min(1)
+    })
+  ),
+  seededGateEvidenceNote: z.string().min(1).optional(),
+  storyAdditionalWork: z.array(z.string().min(1))
+});
+
+export const StoryVisualAssetRefDtoSchema = z.object({
+  locator: z.string().min(1),
+  assetRelativePath: z.string().min(1),
+  contentHash: z.string().min(1)
+});
+
+export const StoryVisualScreenTargetDtoSchema = z.object({
+  screenId: z.string().min(1),
+  screenRevisionRef: z.string().min(1).optional(),
+  route: z.string().min(1),
+  viewports: z.array(z.string().min(1)).min(1),
+  states: z.array(z.string().min(1)).min(1),
+  assetRefs: z.array(StoryVisualAssetRefDtoSchema)
+});
+
+export const StoryVisualVerificationCheckDtoSchema = z.object({
+  checkId: z.string().min(1),
+  kind: z.enum([
+    'playwright-screenshot-inspection',
+    'stable-visual-regression',
+    'a11y-assertion',
+    'responsive-layout-assertion',
+    'state-transition-assertion'
+  ]),
+  target: z.string().min(1),
+  expectation: z.string().min(1),
+  meaningfulRationale: z.string().min(1)
+});
+
+export const StoryVisualAcceptanceCriteriaDtoSchema = z.object({
+  visualIntentContractRevisionId: z.string().min(1),
+  visualIntentContractDigest: z.string().min(1),
+  productDesignSystemRevisionId: z.string().min(1).optional(),
+  productDesignSystemDigest: z.string().min(1).optional(),
+  initiativeDesignPackageRevisionId: z.string().min(1).optional(),
+  initiativeDesignPackageDigest: z.string().min(1).optional(),
+  designAuthorityDisclaimer: z.literal('visual-intent-only-not-business-authority'),
+  screenTargets: z.array(StoryVisualScreenTargetDtoSchema).min(1),
+  componentAndTokenReuse: z.array(z.string().min(1)),
+  responsiveExpectations: z.array(z.string().min(1)),
+  interactionExpectations: z.array(z.string().min(1)),
+  accessibilityExpectations: z.array(z.string().min(1)),
+  visualVerificationChecks: z.array(StoryVisualVerificationCheckDtoSchema).min(1)
+});
+
+export const StoryRichSpecificationDtoSchema = z.object({
+  objective: z.string().min(1),
+  inScope: z.array(z.string().min(1)),
+  outOfScope: z.array(z.string().min(1)),
+  businessRules: z.array(NormativeStoryRuleDtoSchema),
+  nfrs: z.array(NormativeStoryNfrDtoSchema),
+  sharedContractInputsOutputs: z.array(StorySharedContractRefDtoSchema),
+  behavioralAc: z.array(BehavioralAcceptanceCriterionDtoSchema),
+  negativeCases: z.array(NegativeAcceptanceCaseDtoSchema),
+  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema),
+  architectureAc: StoryArchitectureAcceptanceCriteriaDtoSchema.optional(),
+  visualAc: StoryVisualAcceptanceCriteriaDtoSchema.optional()
+});
+
 export const StoryDtoSchema = z.object({
   id: z.string().min(1),
   baselineId: z.string().min(1),
@@ -660,7 +818,31 @@ export const StoryDtoSchema = z.object({
   version: z.number().int().positive().optional(),
   metadata: ProjectionMetadataDtoSchema.optional(),
   createdAt: InstantDtoSchema,
-  scope: InitiativeScopeDtoSchema.optional()
+  scope: InitiativeScopeDtoSchema.optional(),
+  richSpecification: StoryRichSpecificationDtoSchema.optional(),
+  normativeContentHash: z.string().min(1).optional()
+});
+
+export const UpdateStoryRequestDtoSchema = z.object({
+  title: z.string().min(1).optional(),
+  narrative: StoryNarrativeDtoSchema.optional(),
+  gherkinText: z.string().min(1).optional(),
+  acceptanceCriteria: z.array(z.string().min(1)).optional(),
+  dependencies: z.array(z.string().min(1)).optional(),
+  richSpecification: StoryRichSpecificationDtoSchema.optional(),
+  expectedVersion: z.number().int().positive().optional(),
+  editRationale: z.string().min(1).optional()
+});
+
+export const StoryRevisionSnapshotDtoSchema = z.object({
+  id: z.string().min(1),
+  storyId: z.string().min(1),
+  version: z.number().int().positive(),
+  normativeContentHash: z.string().min(1).optional(),
+  editedBy: z.string().min(1).optional(),
+  editRationale: z.string().min(1).optional(),
+  createdAt: InstantDtoSchema,
+  story: StoryDtoSchema
 });
 
 export const GenerateStoryRequestDtoSchema = z.object({
@@ -684,7 +866,12 @@ export const StoryReadinessPolicyDtoSchema = z.object({
   requireSqlProjection: z.boolean().optional(),
   requireOpenApiProjection: z.boolean().optional(),
   allowDeferredEngineeringDecisions: z.boolean().optional(),
-  blockingFindingTypes: z.array(z.enum(FINDING_TYPES)).optional()
+  blockingFindingTypes: z.array(z.enum(FINDING_TYPES)).optional(),
+  requireRichAcceptanceCriteria: z.boolean().optional(),
+  requireArchitectureAc: z.boolean().optional(),
+  requireVisualAcForUi: z.boolean().optional(),
+  requireDependencyRationale: z.boolean().optional(),
+  nonExecutableDependencyIds: z.array(z.string().min(1)).optional()
 });
 
 export const StoryReadinessReportDtoSchema = z.object({
@@ -703,7 +890,8 @@ export const ListStoryReadinessReportsResponseDtoSchema = z.array(StoryReadiness
 export const RequirementCoverageEntryDtoSchema = z.object({
   requirementRevisionId: z.string().min(1),
   coveringStoryIds: z.array(z.string().min(1)),
-  coverageCount: z.number().int().nonnegative()
+  coverageCount: z.number().int().nonnegative(),
+  scenarioCoveredStoryIds: z.array(z.string().min(1)).optional()
 });
 
 export const BaselineRequirementCoverageDtoSchema = z.object({
@@ -715,6 +903,7 @@ export const BaselineRequirementCoverageDtoSchema = z.object({
   coveredRequirements: z.array(RequirementCoverageEntryDtoSchema),
   uncoveredRequirementRevisionIds: z.array(z.string().min(1)),
   multiCoveredRequirements: z.array(RequirementCoverageEntryDtoSchema),
+  scenarioUncoveredRequirementRevisionIds: z.array(z.string().min(1)).optional(),
   isFullyCovered: z.boolean(),
   computedAt: InstantDtoSchema
 });
@@ -731,7 +920,10 @@ export const StoryDependencyGraphNodeDtoSchema = z.object({
 
 export const StoryDependencyGraphEdgeDtoSchema = z.object({
   from: z.string().min(1),
-  to: z.string().min(1)
+  to: z.string().min(1),
+  rationale: z.string().min(1).optional(),
+  dependencyKind: StoryPrerequisiteKindSchema.optional(),
+  producedArtifactOrContract: z.string().min(1).optional()
 });
 
 export const StoryDependencyGraphValidationResultDtoSchema = z.object({
@@ -739,7 +931,10 @@ export const StoryDependencyGraphValidationResultDtoSchema = z.object({
   errors: z.array(z.string()),
   missingNodeIds: z.array(z.string()),
   selfDependencies: z.array(z.string()),
-  cycles: z.array(z.array(z.string()))
+  cycles: z.array(z.array(z.string())),
+  nonExecutableNodeIds: z.array(z.string()).optional(),
+  missingRationaleEdges: z.array(z.string()).optional(),
+  artificialChainingEdges: z.array(z.string()).optional()
 });
 
 export const StoryDependencyGraphDtoSchema = z.object({
@@ -755,7 +950,10 @@ export const StoryDependencyGraphDtoSchema = z.object({
 });
 
 export const UpdateStoryDependenciesRequestDtoSchema = z.object({
-  dependencies: z.array(z.string().min(1))
+  dependencies: z.array(z.string().min(1)),
+  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema).optional(),
+  expectedVersion: z.number().int().positive().optional(),
+  editRationale: z.string().min(1).optional()
 });
 
 export const EngineeringHandoffSummaryDtoSchema = z.object({
diff --git a/packages/domain/src/epic-compilation/EpicStorySet.ts b/packages/domain/src/epic-compilation/EpicStorySet.ts
index a8a8084..a0b01e6 100644
--- a/packages/domain/src/epic-compilation/EpicStorySet.ts
+++ b/packages/domain/src/epic-compilation/EpicStorySet.ts
@@ -18,7 +18,7 @@ import {
   createStoryId,
   isValidInstant
 } from '../requirements/ids.js';
-import type { Story } from '../requirements/Story.js';
+import type { Story, StoryPrerequisiteLink } from '../requirements/Story.js';
 import type { InitiativeId, ProductId, RepositorySnapshotId } from '../product/ids.js';
 import { createInitiativeId, createProductId, createRepositorySnapshotId } from '../product/ids.js';
 import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
@@ -181,6 +181,7 @@ export interface EpicStorySliceSpec {
   readonly requirementRevisionIds: readonly RequirementRevisionId[];
   readonly prerequisiteSliceKeys: readonly string[];
   readonly prerequisiteStoryIds: readonly StoryId[];
+  readonly prerequisiteLinks?: readonly StoryPrerequisiteLink[];
   readonly independentVerificationSummary: string;
   readonly architectureTraceability?: StoryArchitectureTraceability;
   readonly sharedDesignRefs?: StorySharedDesignRefs;
@@ -207,6 +208,13 @@ export interface EpicDecompositionPlan {
   readonly uncoveredRequirements: readonly UncoveredRequirementReport[];
   readonly excludedOperatorSeedTaskIds: readonly string[];
   readonly splitDecisions: readonly SliceSplitDecision[];
+  readonly executionOrder?: readonly StoryId[];
+}
+
+export interface PromotedStorySnapshot {
+  readonly storyId: StoryId;
+  readonly version: number;
+  readonly normativeContentHash: string;
 }
 
 export interface StagedCompiledStory {
@@ -217,6 +225,7 @@ export interface StagedCompiledStory {
   readonly status: StagedStoryStatus;
   readonly story?: Story;
   readonly contentHash?: string;
+  readonly normativeContentHash?: string;
   readonly provider?: string;
   readonly model?: string;
   readonly attemptCount: number;
@@ -280,6 +289,8 @@ export interface EpicStorySetRevision {
   readonly authorityClassification: StorySetAuthorityClassification;
   readonly promotionStatus: StorySetPromotionStatus;
   readonly promotedStoryIds: readonly StoryId[];
+  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
+  readonly executionOrder?: readonly StoryId[];
   readonly pinnedInputs: StorySetPinnedInputs;
   readonly storySetInputDigest: string;
   readonly decompositionPlan: EpicDecompositionPlan;
@@ -308,6 +319,8 @@ export interface CreateEpicStorySetRevisionParams {
   readonly authorityClassification?: StorySetAuthorityClassification;
   readonly promotionStatus?: StorySetPromotionStatus;
   readonly promotedStoryIds?: readonly (StoryId | string)[];
+  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
+  readonly executionOrder?: readonly (StoryId | string)[];
   readonly pinnedInputs: StorySetPinnedInputs;
   readonly decompositionPlan: EpicDecompositionPlan;
   readonly stagedStories: readonly StagedCompiledStory[];
@@ -732,6 +745,14 @@ function canonicalizeStagedStory(staged: StagedCompiledStory): StagedCompiledSto
     ...(staged.contentHash
       ? { contentHash: assertSha256(staged.contentHash, 'stagedStory.contentHash') }
       : {}),
+    ...(staged.normativeContentHash
+      ? {
+          normativeContentHash: assertSha256(
+            staged.normativeContentHash,
+            'stagedStory.normativeContentHash'
+          )
+        }
+      : {}),
     ...(staged.provider ? { provider: staged.provider.trim() } : {}),
     ...(staged.model ? { model: staged.model.trim() } : {}),
     attemptCount: staged.attemptCount,
@@ -1002,6 +1023,25 @@ export function createEpicStorySetRevision(
     }
   }
 
+  const promotedStorySnapshots = params.promotedStorySnapshots
+    ? Object.freeze(
+        params.promotedStorySnapshots.map((s) =>
+          Object.freeze({
+            storyId: createStoryId(s.storyId),
+            version: s.version,
+            normativeContentHash: assertSha256(
+              s.normativeContentHash,
+              'promotedStorySnapshot.normativeContentHash'
+            )
+          })
+        )
+      )
+    : undefined;
+
+  const executionOrder = params.executionOrder
+    ? Object.freeze(params.executionOrder.map((id) => createStoryId(id)))
+    : undefined;
+
   return Object.freeze({
     id,
     storySetId,
@@ -1019,6 +1059,8 @@ export function createEpicStorySetRevision(
     authorityClassification,
     promotionStatus,
     promotedStoryIds,
+    ...(promotedStorySnapshots ? { promotedStorySnapshots } : {}),
+    ...(executionOrder ? { executionOrder } : {}),
     pinnedInputs,
     storySetInputDigest,
     decompositionPlan,
diff --git a/packages/domain/src/epic-compilation/EpicStorySetValidator.ts b/packages/domain/src/epic-compilation/EpicStorySetValidator.ts
index f5cda95..0e80e02 100644
--- a/packages/domain/src/epic-compilation/EpicStorySetValidator.ts
+++ b/packages/domain/src/epic-compilation/EpicStorySetValidator.ts
@@ -4,7 +4,10 @@ import type {
   ArchitecturePolicyRevision,
   DeploymentTopology
 } from '../architecture-policy/index.js';
-import type { Instant, RequirementRevisionId } from '../requirements/ids.js';
+import type { Instant, RequirementRevisionId, StoryId } from '../requirements/ids.js';
+import { validateStoryRichSpecification } from '../requirements/StoryAcceptanceCriteriaValidator.js';
+import { validateStoryDependencies } from '../requirements/StoryDependencyGraph.js';
+import type { Story } from '../requirements/Story.js';
 import type { EpicArchitectureFoundationRevision } from './EpicArchitectureFoundation.js';
 import type { EpicDesignBranchMode } from './EpicCompilationManifest.js';
 import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
@@ -65,6 +68,12 @@ export interface EpicStorySetLiveInputs {
   readonly conditionalArtifactPlanDigest?: string;
   readonly repositorySnapshotId?: string;
   readonly repositoryCommitSha?: string;
+  readonly promotedStoryLiveStates?: readonly {
+    readonly storyId: StoryId;
+    readonly exists: boolean;
+    readonly version?: number;
+    readonly normativeContentHash?: string;
+  }[];
 }
 
 export interface EpicStorySetStalenessResult {
@@ -882,6 +891,58 @@ export function validateEpicStorySet(
         storyId: staged.storyId
       });
     }
+
+    if (
+      staged.normativeContentHash &&
+      staged.story.normativeContentHash &&
+      staged.normativeContentHash !== staged.story.normativeContentHash
+    ) {
+      issues.push({
+        code: 'PARTIAL_OR_INVALID_STORY_SET',
+        severity: 'error',
+        message: `Generated story '${staged.storyId}' normativeContentHash mismatch`,
+        sliceKey: slice.sliceKey,
+        storyId: staged.storyId
+      });
+    }
+
+    if (staged.story.richSpecification) {
+      const richRes = validateStoryRichSpecification(staged.story, {
+        isUiStory: slice.sliceKind === 'ui-capability' || Boolean(slice.uiDesignRefs),
+        architecturePolicy: context.architecturePolicy,
+        activePolicyExceptions: context.activePolicyExceptions,
+        architectureFoundation: context.architectureFoundation,
+        visualIntentContract: context.visualIntentContract,
+        excludedOperatorSeedTaskIds: revision.decompositionPlan.excludedOperatorSeedTaskIds
+      });
+      for (const issue of richRes.issues) {
+        issues.push({
+          code: issue.code,
+          severity: issue.severity,
+          message: issue.message,
+          sliceKey: slice.sliceKey,
+          storyId: staged.storyId
+        });
+      }
+    }
+  }
+
+  const generatedStories: Story[] = revision.stagedStories
+    .filter((s): s is StagedCompiledStory & { story: Story } => Boolean(s.story))
+    .map((s) => s.story);
+  if (generatedStories.length > 0) {
+    const depValidation = validateStoryDependencies(generatedStories, {
+      excludedOperatorSeedTaskIds: revision.decompositionPlan.excludedOperatorSeedTaskIds
+    });
+    if (!depValidation.isValid) {
+      for (const err of depValidation.errors) {
+        issues.push({
+          code: 'INVALID_STORY_DEPENDENCY_GRAPH',
+          severity: 'error',
+          message: err
+        });
+      }
+    }
   }
 
   return Object.freeze({
@@ -1035,6 +1096,29 @@ export function evaluateEpicStorySetStaleness(
     );
   }
 
+  if (
+    revision.promotedStorySnapshots &&
+    revision.promotedStorySnapshots.length > 0 &&
+    liveInputs.promotedStoryLiveStates
+  ) {
+    const liveById = new Map(
+      liveInputs.promotedStoryLiveStates.map((s) => [s.storyId as string, s])
+    );
+    for (const snap of revision.promotedStorySnapshots) {
+      const live = liveById.get(snap.storyId);
+      if (
+        !live ||
+        !live.exists ||
+        live.version !== snap.version ||
+        live.normativeContentHash !== snap.normativeContentHash
+      ) {
+        reasons.push(
+          `Promoted story '${snap.storyId}' was modified after approval (version/normativeContentHash changed)`
+        );
+      }
+    }
+  }
+
   return Object.freeze({
     isStale: reasons.length > 0,
     staleReasons: Object.freeze(reasons)
diff --git a/packages/domain/src/requirements/Story.ts b/packages/domain/src/requirements/Story.ts
index e8fc7fb..dfbc089 100644
--- a/packages/domain/src/requirements/Story.ts
+++ b/packages/domain/src/requirements/Story.ts
@@ -14,6 +14,9 @@ import {
 import { DomainError } from './errors.js';
 import type { InitiativeScope } from '../product/Scope.js';
 import { resolveInitiativeScope } from '../product/Scope.js';
+import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
+import { sha256Hex } from '../roadmap/sha256.js';
+import type { FoundationLayerKind } from '../epic-compilation/EpicArchitectureFoundation.js';
 
 export class StoryInvariantViolationError extends DomainError {
   constructor(message: string) {
@@ -45,6 +48,164 @@ export interface GherkinScenario {
   readonly rawText?: string;
 }
 
+export const STORY_PREREQUISITE_KINDS = [
+  'domain-foundation',
+  'contract-producer',
+  'data-model',
+  'ui-shared-shell',
+  'integration-prerequisite'
+] as const;
+export type StoryPrerequisiteKind = (typeof STORY_PREREQUISITE_KINDS)[number];
+
+export interface NormativeStoryRule {
+  readonly ruleId: string;
+  readonly normativeText: string;
+  readonly sourceRefIds: readonly string[];
+  readonly authorityKind:
+    'requirement-revision' | 'policy-constraint' | 'engineering-decision' | 'founder-decision';
+}
+
+export interface NormativeStoryNfr {
+  readonly nfrId: string;
+  readonly category: string;
+  readonly normativeText: string;
+  readonly measurableTarget: string;
+  readonly sourceRefIds: readonly string[];
+}
+
+export interface StorySharedContractRef {
+  readonly contractKey: string;
+  readonly direction: 'produces' | 'consumes' | 'both';
+  readonly normativeSummary: string;
+  readonly sharedSolutionDesignRevisionId?: string;
+  readonly sharedSolutionDesignDigest?: string;
+}
+
+export interface BehavioralAcceptanceCriterion {
+  readonly acId: string;
+  readonly statement: string;
+  readonly verificationMethod: string;
+  readonly requirementRevisionIds: readonly RequirementRevisionId[];
+  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
+  readonly scenarioId?: string;
+}
+
+export interface NegativeAcceptanceCase {
+  readonly caseId: string;
+  readonly category:
+    | 'authorization'
+    | 'validation'
+    | 'error-handling'
+    | 'concurrency'
+    | 'boundary-failure'
+    | 'not-applicable';
+  readonly trigger: string;
+  readonly expectedOutcome: string;
+  readonly requirementRevisionIds: readonly RequirementRevisionId[];
+  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
+  readonly scenarioId?: string;
+}
+
+export interface StoryPrerequisiteLink {
+  readonly storyId: StoryId;
+  readonly dependencyKind: StoryPrerequisiteKind;
+  readonly rationale: string;
+  readonly producedArtifactOrContract?: string;
+}
+
+export interface StoryArchitectureNormativeRule {
+  readonly ruleKey: string;
+  readonly normativeText: string;
+  readonly verificationMechanism: string;
+}
+
+export interface StoryArchitectureVerificationCommandOrTest {
+  readonly kind: 'boundary-check' | 'invariant-test' | 'contract-test' | 'ci-gate' | 'command';
+  readonly target: string;
+  readonly description: string;
+}
+
+export interface StoryArchitectureAppliedExceptionRef {
+  readonly exceptionId: string;
+  readonly exceptionDigest: string;
+}
+
+export interface StoryArchitectureAcceptanceCriteria {
+  readonly policyRevisionId: string;
+  readonly policyDigest: string;
+  readonly architectureFoundationRevisionId?: string;
+  readonly architectureFoundationContentDigest?: string;
+  readonly executableFoundationStoryKey?: string;
+  readonly boundedContextKey?: string;
+  readonly layerScope: readonly FoundationLayerKind[];
+  readonly requiredInvariantIds: readonly string[];
+  readonly allowedInteractionContractKeys: readonly string[];
+  readonly adrKeys: readonly string[];
+  readonly appliedExceptionRefs: readonly StoryArchitectureAppliedExceptionRef[];
+  readonly normativeRules: readonly StoryArchitectureNormativeRule[];
+  readonly verificationCommandsOrTests: readonly StoryArchitectureVerificationCommandOrTest[];
+  readonly seededGateEvidenceNote?: string;
+  readonly storyAdditionalWork: readonly string[];
+}
+
+export interface StoryVisualAssetRef {
+  readonly locator: string;
+  readonly assetRelativePath: string;
+  readonly contentHash: string;
+}
+
+export interface StoryVisualScreenTarget {
+  readonly screenId: string;
+  readonly screenRevisionRef?: string;
+  readonly route: string;
+  readonly viewports: readonly string[];
+  readonly states: readonly string[];
+  readonly assetRefs: readonly StoryVisualAssetRef[];
+}
+
+export interface StoryVisualVerificationCheck {
+  readonly checkId: string;
+  readonly kind:
+    | 'playwright-screenshot-inspection'
+    | 'stable-visual-regression'
+    | 'a11y-assertion'
+    | 'responsive-layout-assertion'
+    | 'state-transition-assertion';
+  readonly target: string;
+  readonly expectation: string;
+  readonly meaningfulRationale: string;
+}
+
+export interface StoryVisualAcceptanceCriteria {
+  readonly visualIntentContractRevisionId: string;
+  readonly visualIntentContractDigest: string;
+  readonly productDesignSystemRevisionId?: string;
+  readonly productDesignSystemDigest?: string;
+  readonly initiativeDesignPackageRevisionId?: string;
+  readonly initiativeDesignPackageDigest?: string;
+  readonly designAuthorityDisclaimer: 'visual-intent-only-not-business-authority';
+  readonly screenTargets: readonly StoryVisualScreenTarget[];
+  readonly componentAndTokenReuse: readonly string[];
+  readonly responsiveExpectations: readonly string[];
+  readonly interactionExpectations: readonly string[];
+  readonly accessibilityExpectations: readonly string[];
+  readonly visualVerificationChecks: readonly StoryVisualVerificationCheck[];
+}
+
+export interface StoryRichSpecification {
+  readonly objective: string;
+  readonly inScope: readonly string[];
+  readonly outOfScope: readonly string[];
+  readonly businessRules: readonly NormativeStoryRule[];
+  readonly nfrs: readonly NormativeStoryNfr[];
+  readonly sharedContractInputsOutputs: readonly StorySharedContractRef[];
+  readonly behavioralAc: readonly BehavioralAcceptanceCriterion[];
+  readonly negativeCases: readonly NegativeAcceptanceCase[];
+  readonly prerequisiteLinks: readonly StoryPrerequisiteLink[];
+  readonly architectureAc?: StoryArchitectureAcceptanceCriteria;
+  readonly visualAc?: StoryVisualAcceptanceCriteria;
+}
+
 export interface Story {
   readonly id: StoryId;
   readonly baselineId: RequirementsBaselineId;
@@ -59,6 +220,8 @@ export interface Story {
   readonly dependencies?: readonly StoryId[];
   readonly version?: number;
   readonly scope?: InitiativeScope;
+  readonly richSpecification?: StoryRichSpecification;
+  readonly normativeContentHash?: string;
 }
 
 export interface CreateStoryParams {
@@ -90,6 +253,8 @@ export interface CreateStoryParams {
   readonly createdAt?: Instant;
   readonly version?: number;
   readonly scope?: InitiativeScope;
+  readonly richSpecification?: StoryRichSpecification;
+  readonly normativeContentHash?: string;
 }
 
 export function createStory(params: CreateStoryParams): Story {
@@ -296,7 +461,47 @@ export function createStory(params: CreateStoryParams): Story {
 
   const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
 
-  return Object.freeze({
+  let richSpecification: StoryRichSpecification | undefined;
+  if (params.richSpecification !== undefined) {
+    richSpecification = canonicalizeRichSpecification(params.richSpecification);
+    const linkIds = new Set<string>();
+    for (const link of richSpecification.prerequisiteLinks) {
+      if (linkIds.has(link.storyId)) {
+        throw new StoryInvariantViolationError(
+          `Duplicate prerequisiteLink storyId '${link.storyId}'`
+        );
+      }
+      if (!link.rationale || link.rationale.trim().length === 0) {
+        throw new StoryInvariantViolationError(
+          `prerequisiteLink for '${link.storyId}' must have a non-empty rationale`
+        );
+      }
+      linkIds.add(link.storyId);
+    }
+
+    if (params.dependencies === undefined) {
+      if (linkIds.size > 0) {
+        dependencies = Object.freeze(
+          Array.from(linkIds)
+            .sort((a, b) => a.localeCompare(b))
+            .map((id) => createStoryId(id))
+        );
+      }
+    } else {
+      const depSet = new Set<string>(dependencies ?? []);
+      const mismatch =
+        depSet.size !== linkIds.size ||
+        Array.from(depSet).some((d) => !linkIds.has(d)) ||
+        Array.from(linkIds).some((l) => !depSet.has(l));
+      if (mismatch) {
+        throw new StoryInvariantViolationError(
+          'Story dependencies must match richSpecification.prerequisiteLinks storyIds when both are provided'
+        );
+      }
+    }
+  }
+
+  const baseStory = {
     id: storyId,
     baselineId,
     title,
@@ -309,6 +514,302 @@ export function createStory(params: CreateStoryParams): Story {
     createdAt,
     dependencies,
     version,
-    ...(scope !== undefined ? { scope } : {})
+    ...(scope !== undefined ? { scope } : {}),
+    ...(richSpecification !== undefined ? { richSpecification } : {})
+  };
+
+  const normativeContentHash =
+    richSpecification !== undefined || params.normativeContentHash !== undefined
+      ? computeStoryNormativeHash(baseStory)
+      : undefined;
+
+  return Object.freeze({
+    ...baseStory,
+    ...(normativeContentHash !== undefined ? { normativeContentHash } : {})
   });
 }
+
+function freezeTrimmedStrings(values: readonly string[]): readonly string[] {
+  return Object.freeze(values.map((v) => v.trim()));
+}
+
+export function canonicalizeRichSpecification(
+  spec: StoryRichSpecification
+): StoryRichSpecification {
+  const prerequisiteLinks = Object.freeze(
+    [...spec.prerequisiteLinks]
+      .map((l) =>
+        Object.freeze({
+          storyId: createStoryId(l.storyId),
+          dependencyKind: l.dependencyKind,
+          rationale: l.rationale.trim(),
+          ...(l.producedArtifactOrContract !== undefined
+            ? { producedArtifactOrContract: l.producedArtifactOrContract.trim() }
+            : {})
+        })
+      )
+      .sort((a, b) => a.storyId.localeCompare(b.storyId))
+  );
+
+  const architectureAc = spec.architectureAc
+    ? Object.freeze({
+        policyRevisionId: spec.architectureAc.policyRevisionId.trim(),
+        policyDigest: spec.architectureAc.policyDigest.trim(),
+        ...(spec.architectureAc.architectureFoundationRevisionId !== undefined
+          ? {
+              architectureFoundationRevisionId:
+                spec.architectureAc.architectureFoundationRevisionId.trim()
+            }
+          : {}),
+        ...(spec.architectureAc.architectureFoundationContentDigest !== undefined
+          ? {
+              architectureFoundationContentDigest:
+                spec.architectureAc.architectureFoundationContentDigest.trim()
+            }
+          : {}),
+        ...(spec.architectureAc.executableFoundationStoryKey !== undefined
+          ? {
+              executableFoundationStoryKey: spec.architectureAc.executableFoundationStoryKey.trim()
+            }
+          : {}),
+        ...(spec.architectureAc.boundedContextKey !== undefined
+          ? { boundedContextKey: spec.architectureAc.boundedContextKey.trim() }
+          : {}),
+        layerScope: Object.freeze([...spec.architectureAc.layerScope].sort()),
+        requiredInvariantIds: Object.freeze(
+          [...spec.architectureAc.requiredInvariantIds].map((s) => s.trim()).sort()
+        ),
+        allowedInteractionContractKeys: Object.freeze(
+          [...spec.architectureAc.allowedInteractionContractKeys].map((s) => s.trim()).sort()
+        ),
+        adrKeys: Object.freeze([...spec.architectureAc.adrKeys].map((s) => s.trim()).sort()),
+        appliedExceptionRefs: Object.freeze(
+          [...spec.architectureAc.appliedExceptionRefs]
+            .map((e) =>
+              Object.freeze({
+                exceptionId: e.exceptionId.trim(),
+                exceptionDigest: e.exceptionDigest.trim()
+              })
+            )
+            .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
+        ),
+        normativeRules: Object.freeze(
+          spec.architectureAc.normativeRules.map((r) =>
+            Object.freeze({
+              ruleKey: r.ruleKey.trim(),
+              normativeText: r.normativeText.trim(),
+              verificationMechanism: r.verificationMechanism.trim()
+            })
+          )
+        ),
+        verificationCommandsOrTests: Object.freeze(
+          spec.architectureAc.verificationCommandsOrTests.map((v) =>
+            Object.freeze({
+              kind: v.kind,
+              target: v.target.trim(),
+              description: v.description.trim()
+            })
+          )
+        ),
+        ...(spec.architectureAc.seededGateEvidenceNote !== undefined
+          ? { seededGateEvidenceNote: spec.architectureAc.seededGateEvidenceNote.trim() }
+          : {}),
+        storyAdditionalWork: freezeTrimmedStrings(spec.architectureAc.storyAdditionalWork)
+      })
+    : undefined;
+
+  const visualAc = spec.visualAc
+    ? Object.freeze({
+        visualIntentContractRevisionId: spec.visualAc.visualIntentContractRevisionId.trim(),
+        visualIntentContractDigest: spec.visualAc.visualIntentContractDigest.trim(),
+        ...(spec.visualAc.productDesignSystemRevisionId !== undefined
+          ? {
+              productDesignSystemRevisionId: spec.visualAc.productDesignSystemRevisionId.trim()
+            }
+          : {}),
+        ...(spec.visualAc.productDesignSystemDigest !== undefined
+          ? { productDesignSystemDigest: spec.visualAc.productDesignSystemDigest.trim() }
+          : {}),
+        ...(spec.visualAc.initiativeDesignPackageRevisionId !== undefined
+          ? {
+              initiativeDesignPackageRevisionId:
+                spec.visualAc.initiativeDesignPackageRevisionId.trim()
+            }
+          : {}),
+        ...(spec.visualAc.initiativeDesignPackageDigest !== undefined
+          ? { initiativeDesignPackageDigest: spec.visualAc.initiativeDesignPackageDigest.trim() }
+          : {}),
+        designAuthorityDisclaimer: spec.visualAc.designAuthorityDisclaimer,
+        screenTargets: Object.freeze(
+          spec.visualAc.screenTargets.map((t) =>
+            Object.freeze({
+              screenId: t.screenId.trim(),
+              ...(t.screenRevisionRef !== undefined
+                ? { screenRevisionRef: t.screenRevisionRef.trim() }
+                : {}),
+              route: t.route.trim(),
+              viewports: freezeTrimmedStrings(t.viewports),
+              states: freezeTrimmedStrings(t.states),
+              assetRefs: Object.freeze(
+                t.assetRefs.map((a) =>
+                  Object.freeze({
+                    locator: a.locator.trim(),
+                    assetRelativePath: a.assetRelativePath.trim(),
+                    contentHash: a.contentHash.trim()
+                  })
+                )
+              )
+            })
+          )
+        ),
+        componentAndTokenReuse: freezeTrimmedStrings(spec.visualAc.componentAndTokenReuse),
+        responsiveExpectations: freezeTrimmedStrings(spec.visualAc.responsiveExpectations),
+        interactionExpectations: freezeTrimmedStrings(spec.visualAc.interactionExpectations),
+        accessibilityExpectations: freezeTrimmedStrings(spec.visualAc.accessibilityExpectations),
+        visualVerificationChecks: Object.freeze(
+          spec.visualAc.visualVerificationChecks.map((c) =>
+            Object.freeze({
+              checkId: c.checkId.trim(),
+              kind: c.kind,
+              target: c.target.trim(),
+              expectation: c.expectation.trim(),
+              meaningfulRationale: c.meaningfulRationale.trim()
+            })
+          )
+        )
+      })
+    : undefined;
+
+  return Object.freeze({
+    objective: spec.objective.trim(),
+    inScope: freezeTrimmedStrings(spec.inScope),
+    outOfScope: freezeTrimmedStrings(spec.outOfScope),
+    businessRules: Object.freeze(
+      spec.businessRules.map((r) =>
+        Object.freeze({
+          ruleId: r.ruleId.trim(),
+          normativeText: r.normativeText.trim(),
+          sourceRefIds: freezeTrimmedStrings(r.sourceRefIds),
+          authorityKind: r.authorityKind
+        })
+      )
+    ),
+    nfrs: Object.freeze(
+      spec.nfrs.map((n) =>
+        Object.freeze({
+          nfrId: n.nfrId.trim(),
+          category: n.category.trim(),
+          normativeText: n.normativeText.trim(),
+          measurableTarget: n.measurableTarget.trim(),
+          sourceRefIds: freezeTrimmedStrings(n.sourceRefIds)
+        })
+      )
+    ),
+    sharedContractInputsOutputs: Object.freeze(
+      spec.sharedContractInputsOutputs.map((c) =>
+        Object.freeze({
+          contractKey: c.contractKey.trim(),
+          direction: c.direction,
+          normativeSummary: c.normativeSummary.trim(),
+          ...(c.sharedSolutionDesignRevisionId !== undefined
+            ? { sharedSolutionDesignRevisionId: c.sharedSolutionDesignRevisionId.trim() }
+            : {}),
+          ...(c.sharedSolutionDesignDigest !== undefined
+            ? { sharedSolutionDesignDigest: c.sharedSolutionDesignDigest.trim() }
+            : {})
+        })
+      )
+    ),
+    behavioralAc: Object.freeze(
+      spec.behavioralAc.map((b) =>
+        Object.freeze({
+          acId: b.acId.trim(),
+          statement: b.statement.trim(),
+          verificationMethod: b.verificationMethod.trim(),
+          requirementRevisionIds: Object.freeze(
+            b.requirementRevisionIds.map((id) => createRequirementRevisionId(id))
+          ),
+          ...(b.policyConstraintRevisionIds !== undefined
+            ? {
+                policyConstraintRevisionIds: Object.freeze(
+                  b.policyConstraintRevisionIds.map((id) => id as PolicyConstraintRevisionId)
+                )
+              }
+            : {}),
+          ...(b.scenarioId !== undefined ? { scenarioId: b.scenarioId.trim() } : {})
+        })
+      )
+    ),
+    negativeCases: Object.freeze(
+      spec.negativeCases.map((n) =>
+        Object.freeze({
+          caseId: n.caseId.trim(),
+          category: n.category,
+          trigger: n.trigger.trim(),
+          expectedOutcome: n.expectedOutcome.trim(),
+          requirementRevisionIds: Object.freeze(
+            n.requirementRevisionIds.map((id) => createRequirementRevisionId(id))
+          ),
+          ...(n.policyConstraintRevisionIds !== undefined
+            ? {
+                policyConstraintRevisionIds: Object.freeze(
+                  n.policyConstraintRevisionIds.map((id) => id as PolicyConstraintRevisionId)
+                )
+              }
+            : {}),
+          ...(n.scenarioId !== undefined ? { scenarioId: n.scenarioId.trim() } : {})
+        })
+      )
+    ),
+    prerequisiteLinks,
+    ...(architectureAc !== undefined ? { architectureAc } : {}),
+    ...(visualAc !== undefined ? { visualAc } : {})
+  });
+}
+
+export function computeStoryNormativeHash(
+  story: Pick<
+    Story,
+    | 'id'
+    | 'title'
+    | 'narrative'
+    | 'requirementRevisionIds'
+    | 'policyConstraintRevisionIds'
+    | 'scenarios'
+    | 'acceptanceCriteria'
+    | 'gherkinText'
+    | 'dependencies'
+    | 'richSpecification'
+  >
+): string {
+  const canonicalPayload = {
+    id: story.id,
+    title: story.title.trim(),
+    narrative: {
+      role: story.narrative.role.trim(),
+      feature: story.narrative.feature.trim(),
+      benefit: story.narrative.benefit.trim(),
+      ...(story.narrative.rawText !== undefined ? { rawText: story.narrative.rawText } : {})
+    },
+    requirementRevisionIds: [...story.requirementRevisionIds].sort((a, b) => a.localeCompare(b)),
+    policyConstraintRevisionIds: [...(story.policyConstraintRevisionIds ?? [])].sort((a, b) =>
+      a.localeCompare(b)
+    ),
+    scenarios: story.scenarios.map((sc) => ({
+      ...(sc.id !== undefined ? { id: sc.id } : {}),
+      title: sc.title.trim(),
+      requirementRevisionIds: [...sc.requirementRevisionIds].sort((a, b) => a.localeCompare(b)),
+      policyConstraintRevisionIds: [...(sc.policyConstraintRevisionIds ?? [])].sort((a, b) =>
+        a.localeCompare(b)
+      ),
+      steps: sc.steps.map((st) => ({ keyword: st.keyword, text: st.text.trim() }))
+    })),
+    acceptanceCriteria: story.acceptanceCriteria.map((a) => a.trim()),
+    gherkinText: story.gherkinText.trim(),
+    dependencies: [...(story.dependencies ?? [])].sort((a, b) => a.localeCompare(b)),
+    ...(story.richSpecification !== undefined
+      ? { richSpecification: canonicalizeRichSpecification(story.richSpecification) }
+      : {})
+  };
+  return sha256Hex(canonicalJsonStringify(canonicalPayload));
+}
diff --git a/packages/domain/src/requirements/StoryDependencyGraph.ts b/packages/domain/src/requirements/StoryDependencyGraph.ts
index 90211fa..cdf8b3e 100644
--- a/packages/domain/src/requirements/StoryDependencyGraph.ts
+++ b/packages/domain/src/requirements/StoryDependencyGraph.ts
@@ -1,11 +1,14 @@
 import type { StoryId, RequirementsBaselineId, RequirementRevisionId, Instant } from './ids.js';
 import { createRequirementsBaselineId, createStoryId } from './ids.js';
-import type { Story } from './Story.js';
+import type { Story, StoryPrerequisiteKind } from './Story.js';
+import { isNonExecutableDependencyId } from './StoryAcceptanceCriteriaValidator.js';
 import {
   StoryDependencyGraphError,
   MissingStoryDependencyNodeError,
   StorySelfDependencyError,
-  StoryDependencyCycleError
+  StoryDependencyCycleError,
+  NonExecutableStoryDependencyError,
+  MissingStoryDependencyRationaleError
 } from './errors.js';
 
 export type StoryDependencyGraphReadinessStatus = 'implementation-ready' | 'not-ready';
@@ -31,6 +34,9 @@ export interface StoryDependencyGraphEdge {
   readonly from: StoryId;
   /** The dependent / downstream story that depends on the prerequisite. */
   readonly to: StoryId;
+  readonly rationale?: string;
+  readonly dependencyKind?: StoryPrerequisiteKind;
+  readonly producedArtifactOrContract?: string;
 }
 
 export interface StoryDependencyGraphValidationResult {
@@ -39,6 +45,15 @@ export interface StoryDependencyGraphValidationResult {
   readonly missingNodeIds: readonly StoryId[];
   readonly selfDependencies: readonly StoryId[];
   readonly cycles: readonly (readonly StoryId[])[];
+  readonly nonExecutableNodeIds?: readonly StoryId[];
+  readonly missingRationaleEdges?: readonly string[];
+  readonly artificialChainingEdges?: readonly string[];
+}
+
+export interface ValidateStoryDependenciesOptions {
+  readonly requireRationale?: boolean;
+  readonly excludedOperatorSeedTaskIds?: readonly string[];
+  readonly nonExecutableDependencyIds?: readonly string[];
 }
 
 export interface StoryDependencyGraph {
@@ -58,6 +73,9 @@ export interface BuildStoryDependencyGraphParams {
   readonly stories: readonly Story[];
   readonly readinessReports?: readonly StoryReadinessReportLike[];
   readonly strict?: boolean;
+  readonly requireRationale?: boolean;
+  readonly excludedOperatorSeedTaskIds?: readonly string[];
+  readonly nonExecutableDependencyIds?: readonly string[];
   readonly createdAt?: Instant;
 }
 
@@ -301,7 +319,8 @@ export function detectCycles(stories: readonly Story[]): readonly (readonly Stor
  * Checks for missing node references, self-dependencies, and cycles.
  */
 export function validateStoryDependencies(
-  stories: readonly Story[]
+  stories: readonly Story[],
+  options?: ValidateStoryDependenciesOptions
 ): StoryDependencyGraphValidationResult {
   const storyMap = new Map<string, Story>();
   for (const s of stories) {
@@ -310,16 +329,39 @@ export function validateStoryDependencies(
 
   const missingNodeIdsSet = new Set<StoryId>();
   const selfDependenciesSet = new Set<StoryId>();
+  const nonExecutableNodeIdsSet = new Set<StoryId>();
+  const missingRationaleEdgesSet = new Set<string>();
+  const artificialChainingEdgesSet = new Set<string>();
   const errors: string[] = [];
 
   for (const s of stories) {
+    const linkMap = new Map(
+      (s.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+    );
+
     for (const depId of s.dependencies ?? []) {
+      const nonExecReason = isNonExecutableDependencyId(depId, options);
+      if (nonExecReason) {
+        nonExecutableNodeIdsSet.add(depId as StoryId);
+        errors.push(`Story '${s.id}': ${nonExecReason}`);
+        continue;
+      }
+
       if (depId === s.id) {
         selfDependenciesSet.add(s.id);
         errors.push(`Story '${s.id}' cannot declare a dependency on itself`);
       } else if (!storyMap.has(depId)) {
         missingNodeIdsSet.add(depId as StoryId);
         errors.push(`Story '${s.id}' references unknown dependency story '${depId}'`);
+      } else if (options?.requireRationale) {
+        const link = linkMap.get(depId);
+        if (!link || !link.rationale || link.rationale.trim().length === 0) {
+          const edgeKey = `${depId}->${s.id}`;
+          missingRationaleEdgesSet.add(edgeKey);
+          errors.push(
+            `Story '${s.id}' dependency on '${depId}' requires a non-empty producer-consumer rationale`
+          );
+        }
       }
     }
   }
@@ -329,22 +371,76 @@ export function validateStoryDependencies(
     errors.push(`Dependency cycle detected: [${c.join(' -> ')}]`);
   }
 
+  // Detect redundant transitive edges (artificial chaining) when acyclic
+  if (cycles.length === 0) {
+    const reachableFrom = new Map<string, Set<string>>();
+    const getReachable = (id: string, visiting = new Set<string>()): Set<string> => {
+      if (reachableFrom.has(id)) return reachableFrom.get(id)!;
+      if (visiting.has(id)) return new Set();
+      visiting.add(id);
+      const res = new Set<string>();
+      const story = storyMap.get(id);
+      for (const dep of story?.dependencies ?? []) {
+        if (storyMap.has(dep)) {
+          res.add(dep);
+          for (const trans of getReachable(dep, visiting)) {
+            res.add(trans);
+          }
+        }
+      }
+      reachableFrom.set(id, res);
+      return res;
+    };
+
+    for (const s of stories) {
+      const deps = (s.dependencies ?? []).filter((d) => storyMap.has(d) && d !== s.id);
+      if (deps.length <= 1) continue;
+      const linkMap = new Map(
+        (s.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+      );
+      for (const depA of deps) {
+        const isTransitivelyCovered = deps.some(
+          (depB) => depB !== depA && getReachable(depB).has(depA)
+        );
+        if (isTransitivelyCovered && !linkMap.get(depA)?.producedArtifactOrContract) {
+          artificialChainingEdgesSet.add(`${depA}->${s.id}`);
+        }
+      }
+    }
+  }
+
   const missingNodeIds = Object.freeze(
     Array.from(missingNodeIdsSet).sort((a, b) => a.localeCompare(b))
   );
   const selfDependencies = Object.freeze(
     Array.from(selfDependenciesSet).sort((a, b) => a.localeCompare(b))
   );
+  const nonExecutableNodeIds = Object.freeze(
+    Array.from(nonExecutableNodeIdsSet).sort((a, b) => a.localeCompare(b))
+  );
+  const missingRationaleEdges = Object.freeze(
+    Array.from(missingRationaleEdgesSet).sort((a, b) => a.localeCompare(b))
+  );
+  const artificialChainingEdges = Object.freeze(
+    Array.from(artificialChainingEdgesSet).sort((a, b) => a.localeCompare(b))
+  );
 
   const isValid =
-    missingNodeIds.length === 0 && selfDependencies.length === 0 && cycles.length === 0;
+    missingNodeIds.length === 0 &&
+    selfDependencies.length === 0 &&
+    cycles.length === 0 &&
+    nonExecutableNodeIds.length === 0 &&
+    missingRationaleEdges.length === 0;
 
   return Object.freeze({
     isValid,
     errors: Object.freeze(errors.sort()),
     missingNodeIds,
     selfDependencies,
-    cycles
+    cycles,
+    ...(nonExecutableNodeIds.length > 0 ? { nonExecutableNodeIds } : {}),
+    ...(missingRationaleEdges.length > 0 ? { missingRationaleEdges } : {}),
+    ...(artificialChainingEdges.length > 0 ? { artificialChainingEdges } : {})
   });
 }
 
@@ -447,9 +543,20 @@ export function buildStoryDependencyGraph(
   const stories = params.stories;
   const createdAt = params.createdAt ?? deriveStableCreatedAt(params.stories);
 
-  const validation = validateStoryDependencies(stories);
+  const validation = validateStoryDependencies(stories, {
+    requireRationale: params.requireRationale,
+    excludedOperatorSeedTaskIds: params.excludedOperatorSeedTaskIds,
+    nonExecutableDependencyIds: params.nonExecutableDependencyIds
+  });
 
   if (params.strict && !validation.isValid) {
+    if (validation.nonExecutableNodeIds && validation.nonExecutableNodeIds.length > 0) {
+      const firstNonExec = validation.nonExecutableNodeIds[0];
+      const referrer = stories.find((s) => s.dependencies?.includes(firstNonExec))?.id ?? 'unknown';
+      const reason =
+        isNonExecutableDependencyId(firstNonExec, params) ?? 'non-executable dependency';
+      throw new NonExecutableStoryDependencyError(referrer, firstNonExec, reason);
+    }
     if (validation.missingNodeIds.length > 0) {
       const firstMissing = validation.missingNodeIds[0];
       const referrer = stories.find((s) => s.dependencies?.includes(firstMissing))?.id ?? 'unknown';
@@ -461,6 +568,10 @@ export function buildStoryDependencyGraph(
     if (validation.cycles.length > 0) {
       throw new StoryDependencyCycleError(validation.cycles[0]);
     }
+    if (validation.missingRationaleEdges && validation.missingRationaleEdges.length > 0) {
+      const [fromId, toId] = validation.missingRationaleEdges[0].split('->');
+      throw new MissingStoryDependencyRationaleError(toId ?? 'unknown', fromId ?? 'unknown');
+    }
     throw new StoryDependencyGraphError(
       `Story dependency graph validation failed: ${validation.errors.join('; ')}`
     );
@@ -524,15 +635,28 @@ export function buildStoryDependencyGraph(
   const edges: StoryDependencyGraphEdge[] = [];
 
   for (const s of stories) {
+    const linkMap = new Map(
+      (s.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+    );
     for (const depId of s.dependencies ?? []) {
       if (storyMap.has(depId) && depId !== s.id) {
         const edgeKey = `${depId}->${s.id}`;
         if (!edgeSet.has(edgeKey)) {
           edgeSet.add(edgeKey);
+          const link = linkMap.get(depId);
           edges.push(
             Object.freeze({
               from: depId as StoryId,
-              to: s.id
+              to: s.id,
+              ...(link
+                ? {
+                    rationale: link.rationale,
+                    dependencyKind: link.dependencyKind,
+                    ...(link.producedArtifactOrContract !== undefined
+                      ? { producedArtifactOrContract: link.producedArtifactOrContract }
+                      : {})
+                  }
+                : {})
             })
           );
         }
diff --git a/packages/domain/src/requirements/StoryReadiness.ts b/packages/domain/src/requirements/StoryReadiness.ts
index 609e6c7..4106142 100644
--- a/packages/domain/src/requirements/StoryReadiness.ts
+++ b/packages/domain/src/requirements/StoryReadiness.ts
@@ -18,6 +18,16 @@ import {
 } from './CandidateFinding.js';
 import type { EngineeringDecision } from './EngineeringDecision.js';
 import { detectCycles, findCyclicStoryIds, findCycleForStory } from './StoryDependencyGraph.js';
+import type {
+  ArchitecturePolicyException,
+  ArchitecturePolicyRevision
+} from '../architecture-policy/index.js';
+import type { EpicArchitectureFoundationRevision } from '../epic-compilation/EpicArchitectureFoundation.js';
+import type { EpicVisualIntentContractRevision } from '../epic-compilation/EpicVisualIntentContract.js';
+import {
+  isNonExecutableDependencyId,
+  validateStoryRichSpecification
+} from './StoryAcceptanceCriteriaValidator.js';
 
 export const STORY_READINESS_RULE_IDS = [
   'baseline-exists',
@@ -29,7 +39,11 @@ export const STORY_READINESS_RULE_IDS = [
   'engineering-decisions-accepted-or-deferred',
   'sql-projection-valid',
   'openapi-projection-valid',
-  'story-dependencies-exist'
+  'story-dependencies-exist',
+  'rich-acceptance-criteria-complete',
+  'architecture-ac-valid',
+  'visual-ac-valid',
+  'story-dependencies-executable-and-justified'
 ] as const;
 
 export type StoryReadinessRuleId = (typeof STORY_READINESS_RULE_IDS)[number];
@@ -48,6 +62,11 @@ export interface StoryReadinessPolicy {
   readonly requireOpenApiProjection?: boolean;
   readonly allowDeferredEngineeringDecisions?: boolean;
   readonly blockingFindingTypes?: readonly FindingType[];
+  readonly requireRichAcceptanceCriteria?: boolean;
+  readonly requireArchitectureAc?: boolean;
+  readonly requireVisualAcForUi?: boolean;
+  readonly requireDependencyRationale?: boolean;
+  readonly nonExecutableDependencyIds?: readonly string[];
 }
 
 export interface StoryReadinessEvaluationContext {
@@ -71,6 +90,13 @@ export interface StoryReadinessEvaluationContext {
   };
   readonly baselineStoryIds?: readonly StoryId[];
   readonly baselineStories?: readonly Story[];
+  readonly isUiStory?: boolean;
+  readonly architecturePolicy?: ArchitecturePolicyRevision;
+  readonly activePolicyExceptions?: readonly ArchitecturePolicyException[];
+  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
+  readonly visualIntentContract?: EpicVisualIntentContractRevision;
+  readonly excludedOperatorSeedTaskIds?: readonly string[];
+  readonly nonExecutableDependencyIds?: readonly string[];
 }
 
 export interface StoryReadinessReport {
@@ -88,6 +114,7 @@ export interface RequirementCoverageEntry {
   readonly requirementRevisionId: RequirementRevisionId;
   readonly coveringStoryIds: readonly StoryId[];
   readonly coverageCount: number;
+  readonly scenarioCoveredStoryIds?: readonly StoryId[];
 }
 
 export interface BaselineRequirementCoverage {
@@ -99,6 +126,7 @@ export interface BaselineRequirementCoverage {
   readonly coveredRequirements: readonly RequirementCoverageEntry[];
   readonly uncoveredRequirementRevisionIds: readonly RequirementRevisionId[];
   readonly multiCoveredRequirements: readonly RequirementCoverageEntry[];
+  readonly scenarioUncoveredRequirementRevisionIds?: readonly RequirementRevisionId[];
   readonly isFullyCovered: boolean;
   readonly computedAt: Instant;
 }
@@ -478,6 +506,152 @@ export function evaluateStoryReadiness(
     }
   }
 
+  // --------------------------------------------------------------------------
+  // Rule 11-14: Rich AC, Architecture AC, Visual AC, and Executable Dependencies
+  // --------------------------------------------------------------------------
+  const nonExecIds = [
+    ...(context.nonExecutableDependencyIds ?? []),
+    ...(policy?.nonExecutableDependencyIds ?? [])
+  ];
+  const excludedSeedIds = context.excludedOperatorSeedTaskIds ?? [];
+
+  // Rule 14: story-dependencies-executable-and-justified
+  const nonExecViolations: string[] = [];
+  for (const depId of dependencies) {
+    const reason = isNonExecutableDependencyId(depId, {
+      excludedOperatorSeedTaskIds: excludedSeedIds,
+      nonExecutableDependencyIds: nonExecIds
+    });
+    if (reason) {
+      nonExecViolations.push(`${depId}: ${reason}`);
+    }
+  }
+  const missingRationaleDeps: string[] = [];
+  if (story.richSpecification || policy?.requireDependencyRationale) {
+    const linkMap = new Map(
+      (story.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+    );
+    for (const depId of dependencies) {
+      const link = linkMap.get(depId);
+      if (!link || !link.rationale || link.rationale.trim().length === 0) {
+        missingRationaleDeps.push(depId);
+      }
+    }
+  }
+  if (nonExecViolations.length > 0 || missingRationaleDeps.length > 0) {
+    const affected = Array.from(
+      new Set([
+        ...dependencies.filter((d) =>
+          Boolean(
+            isNonExecutableDependencyId(d, {
+              excludedOperatorSeedTaskIds: excludedSeedIds,
+              nonExecutableDependencyIds: nonExecIds
+            })
+          )
+        ),
+        ...missingRationaleDeps
+      ])
+    ).sort();
+    const parts: string[] = [];
+    if (nonExecViolations.length > 0) {
+      parts.push(`Non-executable dependencies: ${nonExecViolations.join('; ')}`);
+    }
+    if (missingRationaleDeps.length > 0) {
+      parts.push(`Missing producer-consumer rationale for: [${missingRationaleDeps.join(', ')}]`);
+    }
+    failures.push({
+      ruleId: 'story-dependencies-executable-and-justified',
+      message: parts.join('. '),
+      affectedIds: Object.freeze(affected)
+    });
+  } else {
+    passedRules.push('story-dependencies-executable-and-justified');
+  }
+
+  // Rules 11, 12, 13: Rich AC, Architecture AC, Visual AC
+  const shouldEvaluateRichAc =
+    Boolean(story.richSpecification) ||
+    policy?.requireRichAcceptanceCriteria === true ||
+    policy?.requireArchitectureAc === true ||
+    (policy?.requireVisualAcForUi === true && Boolean(context.isUiStory));
+
+  if (!shouldEvaluateRichAc) {
+    passedRules.push('rich-acceptance-criteria-complete');
+    passedRules.push('architecture-ac-valid');
+    passedRules.push('visual-ac-valid');
+  } else {
+    const richVal = validateStoryRichSpecification(story, {
+      isUiStory: context.isUiStory ?? Boolean(story.richSpecification?.visualAc),
+      architecturePolicy:
+        policy?.requireArchitectureAc === false ? undefined : context.architecturePolicy,
+      activePolicyExceptions: context.activePolicyExceptions,
+      architectureFoundation: context.architectureFoundation,
+      visualIntentContract:
+        policy?.requireVisualAcForUi === false ? undefined : context.visualIntentContract,
+      excludedOperatorSeedTaskIds: excludedSeedIds,
+      nonExecutableDependencyIds: nonExecIds
+    });
+
+    const archCodes = new Set([
+      'MISSING_ARCHITECTURE_POLICY_REF',
+      'GENERIC_ARCHITECTURE_CHECKLIST',
+      'MISSING_ARCHITECTURE_VERIFICATION',
+      'MISSING_SEEDED_VS_STORY_WORK_DISTINCTION',
+      'OPERATOR_TASK_AS_EXECUTABLE_WORK'
+    ]);
+    const visualCodes = new Set([
+      'MISSING_VISUAL_CONTRACT_REF',
+      'MISSING_UI_SCREEN_STATE_OR_VIEWPORT',
+      'MISSING_UI_RESPONSIVE_OR_A11Y_EXPECTATION',
+      'ARBITRARY_PIXEL_IDENTITY_CHECK'
+    ]);
+    const depCodes = new Set(['NON_EXECUTABLE_PREREQUISITE', 'MISSING_PREREQUISITE_RATIONALE']);
+
+    const archIssues = richVal.issues.filter(
+      (i) => i.severity === 'error' && archCodes.has(i.code)
+    );
+    const visualIssues = richVal.issues.filter(
+      (i) => i.severity === 'error' && visualCodes.has(i.code)
+    );
+    const coreRichIssues = richVal.issues.filter(
+      (i) =>
+        i.severity === 'error' &&
+        !archCodes.has(i.code) &&
+        !visualCodes.has(i.code) &&
+        !depCodes.has(i.code)
+    );
+
+    if (coreRichIssues.length > 0) {
+      failures.push({
+        ruleId: 'rich-acceptance-criteria-complete',
+        message: coreRichIssues.map((i) => i.message).join('; '),
+        affectedIds: Object.freeze([story.id])
+      });
+    } else {
+      passedRules.push('rich-acceptance-criteria-complete');
+    }
+
+    if (archIssues.length > 0) {
+      failures.push({
+        ruleId: 'architecture-ac-valid',
+        message: archIssues.map((i) => i.message).join('; '),
+        affectedIds: Object.freeze([story.id])
+      });
+    } else {
+      passedRules.push('architecture-ac-valid');
+    }
+
+    if (visualIssues.length > 0) {
+      failures.push({
+        ruleId: 'visual-ac-valid',
+        message: visualIssues.map((i) => i.message).join('; '),
+        affectedIds: Object.freeze([story.id])
+      });
+    } else {
+      passedRules.push('visual-ac-valid');
+    }
+  }
+
   const isReady = failures.length === 0;
   const status: StoryReadinessStatus = isReady ? 'implementation-ready' : 'not-ready';
 
@@ -501,6 +675,7 @@ export function computeRequirementCoverage(
   const coveredRequirements: RequirementCoverageEntry[] = [];
   const uncoveredRequirementRevisionIds: RequirementRevisionId[] = [];
   const multiCoveredRequirements: RequirementCoverageEntry[] = [];
+  const scenarioUncoveredRequirementRevisionIds: RequirementRevisionId[] = [];
 
   for (const reqRevId of baseline.requirementRevisions) {
     const coveringStories = stories.filter((story) => {
@@ -510,15 +685,33 @@ export function computeRequirementCoverage(
       return story.scenarios.some((sc) => sc.requirementRevisionIds.includes(reqRevId));
     });
 
+    const scenarioCoveringStoryIds = stories
+      .filter(
+        (story) =>
+          story.scenarios.some((sc) => sc.requirementRevisionIds.includes(reqRevId)) ||
+          Boolean(
+            story.richSpecification?.behavioralAc.some((ac) =>
+              ac.requirementRevisionIds.includes(reqRevId)
+            )
+          )
+      )
+      .map((s) => s.id as string)
+      .sort();
+
     const coveringStoryIds = coveringStories.map((s) => s.id as string).sort();
 
     if (coveringStoryIds.length === 0) {
       uncoveredRequirementRevisionIds.push(reqRevId);
+      scenarioUncoveredRequirementRevisionIds.push(reqRevId);
     } else {
+      if (scenarioCoveringStoryIds.length === 0) {
+        scenarioUncoveredRequirementRevisionIds.push(reqRevId);
+      }
       const entry: RequirementCoverageEntry = Object.freeze({
         requirementRevisionId: reqRevId,
         coveringStoryIds: Object.freeze(coveringStoryIds as StoryId[]),
-        coverageCount: coveringStoryIds.length
+        coverageCount: coveringStoryIds.length,
+        scenarioCoveredStoryIds: Object.freeze(scenarioCoveringStoryIds as StoryId[])
       });
       coveredRequirements.push(entry);
       if (coveringStoryIds.length > 1) {
@@ -534,6 +727,7 @@ export function computeRequirementCoverage(
   multiCoveredRequirements.sort((a, b) =>
     a.requirementRevisionId.localeCompare(b.requirementRevisionId)
   );
+  scenarioUncoveredRequirementRevisionIds.sort((a, b) => a.localeCompare(b));
 
   const totalRequirements = baseline.requirementRevisions.length;
   const isFullyCovered = totalRequirements > 0 && uncoveredRequirementRevisionIds.length === 0;
@@ -547,6 +741,7 @@ export function computeRequirementCoverage(
     coveredRequirements: Object.freeze(coveredRequirements),
     uncoveredRequirementRevisionIds: Object.freeze(uncoveredRequirementRevisionIds),
     multiCoveredRequirements: Object.freeze(multiCoveredRequirements),
+    scenarioUncoveredRequirementRevisionIds: Object.freeze(scenarioUncoveredRequirementRevisionIds),
     isFullyCovered,
     computedAt: computedAt ?? now()
   });
diff --git a/packages/domain/src/requirements/errors.ts b/packages/domain/src/requirements/errors.ts
index d3f4be9..9d67b67 100644
--- a/packages/domain/src/requirements/errors.ts
+++ b/packages/domain/src/requirements/errors.ts
@@ -83,6 +83,27 @@ export class StoryDependencyCycleError extends StoryDependencyGraphError {
   }
 }
 
+export class NonExecutableStoryDependencyError extends StoryDependencyGraphError {
+  constructor(
+    public readonly storyId: string,
+    public readonly dependencyId: string,
+    public readonly reason: string
+  ) {
+    super(`Story '${storyId}' references non-executable dependency '${dependencyId}': ${reason}`);
+  }
+}
+
+export class MissingStoryDependencyRationaleError extends StoryDependencyGraphError {
+  constructor(
+    public readonly storyId: string,
+    public readonly dependencyId: string
+  ) {
+    super(
+      `Story '${storyId}' dependency on '${dependencyId}' requires a non-empty producer-consumer rationale`
+    );
+  }
+}
+
 export class EmptySourceContentError extends DomainError {
   constructor(message = 'Source content must be non-empty after trimming whitespace') {
     super(message);
diff --git a/packages/domain/src/requirements/index.ts b/packages/domain/src/requirements/index.ts
index a319a4f..6458006 100644
--- a/packages/domain/src/requirements/index.ts
+++ b/packages/domain/src/requirements/index.ts
@@ -19,5 +19,6 @@ export * from './PolicyConstraintRevision.js';
 export * from './EngineeringDecision.js';
 export * from './AuthorityBundle.js';
 export * from './Story.js';
+export * from './StoryAcceptanceCriteriaValidator.js';
 export * from './StoryReadiness.js';
 export * from './StoryDependencyGraph.js';
diff --git a/packages/domain/test/unit/StoryReadiness.test.ts b/packages/domain/test/unit/StoryReadiness.test.ts
index 2a844de..88459a2 100644
--- a/packages/domain/test/unit/StoryReadiness.test.ts
+++ b/packages/domain/test/unit/StoryReadiness.test.ts
@@ -113,7 +113,7 @@ describe('StoryReadiness and RequirementCoverage', () => {
       expect(report.isReady).toBe(true);
       expect(report.status).toBe('implementation-ready');
       expect(report.failures).toHaveLength(0);
-      expect(report.passedRules).toHaveLength(10);
+      expect(report.passedRules).toHaveLength(14);
       expect(report.passedRules).toContain('baseline-exists');
       expect(report.passedRules).toContain('requirement-revisions-belong-to-baseline');
       expect(report.passedRules).toContain('requirements-accepted-and-clear');
```

Fix diff since previous review:

```diff
diff --git a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
index 01db78c..d991778 100644
--- a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
+++ b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
@@ -14,6 +14,8 @@ export interface StoryExportProjectionParams {
   > & {
     readonly baselineId?: string;
     readonly policyConstraintRevisionIds?: readonly string[];
+    readonly richSpecification?: Story['richSpecification'];
+    readonly normativeContentHash?: string;
   };
   readonly baselineId?: string;
   readonly engineeringDecisionIds?: readonly string[];
@@ -105,12 +107,43 @@ function isFullProjectionParams(
  */
 export function computeStoryContentHash(
   input: ComputeStoryContentHashInput,
-  options?: { readonly version?: 1 | 2 }
+  options?: { readonly version?: 1 | 2 | 3 }
 ): string {
   const version = options?.version ?? 2;
   if (isFullProjectionParams(input)) {
     const story = input.story;
 
+    if (version === 3) {
+      const canonicalV3 = {
+        version: 3,
+        storyId: story.id,
+        title: story.title,
+        narrative: {
+          role: story.narrative.role,
+          feature: story.narrative.feature,
+          benefit: story.narrative.benefit
+        },
+        acceptanceCriteria: [...story.acceptanceCriteria],
+        scenarios: story.scenarios.map((sc) => ({
+          title: sc.title,
+          steps: sc.steps.map((st) => ({ keyword: st.keyword, text: st.text }))
+        })),
+        gherkinText: story.gherkinText,
+        requirementRevisionIds: [...story.requirementRevisionIds].sort(),
+        policyConstraintRevisionIds: [...(story.policyConstraintRevisionIds ?? [])].sort(),
+        normativeContentHash: story.normativeContentHash ?? null,
+        richSpecification: story.richSpecification ?? null,
+        prerequisites: [...(input.prerequisites ?? [])]
+          .map((p) => ({
+            storyId: p.storyId,
+            externalWorkItemId: p.externalWorkItemId,
+            title: p.title
+          }))
+          .sort((a, b) => a.storyId.localeCompare(b.storyId))
+      };
+      return createHash('sha256').update(JSON.stringify(canonicalV3)).digest('hex');
+    }
+
     if (version === 1) {
       const canonicalV1: CanonicalStoryExportProjectionV1 = {
         version: 1,
@@ -200,6 +233,8 @@ export function matchesStoryContentHash(params: {
   > & {
     readonly baselineId?: string;
     readonly policyConstraintRevisionIds?: readonly string[];
+    readonly richSpecification?: Story['richSpecification'];
+    readonly normativeContentHash?: string;
   };
   readonly mappingBaselineId?: string;
   readonly currentBaselineId?: string;
@@ -211,6 +246,16 @@ export function matchesStoryContentHash(params: {
   }[];
 }): boolean {
   const version = params.mappingHashVersion ?? 1;
+  if (version === 3) {
+    const v3Hash = computeStoryContentHash(
+      {
+        story: params.currentStory,
+        prerequisites: params.prerequisites
+      },
+      { version: 3 }
+    );
+    return v3Hash.toLowerCase() === params.mappingHash.toLowerCase();
+  }
   if (version === 1) {
     const v1Hash = computeStoryContentHash(
       {
diff --git a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
index 8062a77..38cc73e 100644
--- a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
@@ -402,4 +402,11 @@ export interface IEpicCompilationRepository {
     readonly productId: ProductId;
     readonly updatedRevision: EpicStorySetRevision;
   }): Promise<EpicStorySetRevision>;
+
+  invalidateCandidateApproval(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly staleReason: string;
+    readonly now: Instant;
+  }): Promise<EpicCompilationCandidate | undefined>;
 }
diff --git a/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts b/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts
index a0a2410..6d42661 100644
--- a/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IRequirementsRepository.ts
@@ -29,6 +29,8 @@ import type {
   RequirementReconciliationAction,
   StoryId,
   StoryNarrative,
+  StoryRichSpecification,
+  PromotedStorySnapshot,
   GherkinScenario,
   ValidationRunRecord,
   ValidationRunId,
@@ -247,6 +249,20 @@ export interface StoryRecord {
   readonly createdAt: Instant;
   readonly dependencies?: readonly StoryId[];
   readonly version?: number;
+  readonly richSpecification?: StoryRichSpecification;
+  readonly normativeContentHash?: string;
+  readonly scope?: InitiativeScope;
+}
+
+export interface StoryRevisionRecord {
+  readonly id: string;
+  readonly storyId: StoryId;
+  readonly version: number;
+  readonly normativeContentHash?: string;
+  readonly snapshot: StoryRecord;
+  readonly editedBy?: ActorId;
+  readonly editRationale?: string;
+  readonly createdAt: Instant;
   readonly scope?: InitiativeScope;
 }
 
@@ -266,6 +282,7 @@ export interface PromoteStorySetAtomicInput {
 
 export interface PromoteStorySetAtomicResult {
   readonly promotedStoryIds: readonly StoryId[];
+  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
   readonly createdCount: number;
   readonly updatedCount: number;
   readonly noopCount: number;
@@ -561,6 +578,11 @@ export interface IRequirementsRepository {
     projection: ProjectionRecord,
     options?: { expectedStoryVersion?: number; expectedProjectionVersion?: number }
   ): Promise<void>;
+  saveStoryRevision?(revision: StoryRevisionRecord): Promise<void>;
+  listStoryRevisions?(
+    storyId: StoryId,
+    scope?: InitiativeScope
+  ): Promise<readonly StoryRevisionRecord[]>;
   promoteStorySetAtomic(params: PromoteStorySetAtomicInput): Promise<PromoteStorySetAtomicResult>;
   getStory(id: StoryId, scope?: InitiativeScope): Promise<StoryRecord | undefined>;
   listStories(
diff --git a/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts b/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts
index a80ba40..860990d 100644
--- a/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts
+++ b/apps/orchestrator/src/application/ports/validation/IGherkinValidatorGateway.ts
@@ -8,6 +8,8 @@ export interface ParsedGherkinScenario {
   readonly id?: string;
   readonly title: string;
   readonly tags: readonly string[];
+  readonly categories?: readonly string[];
+  readonly scenarioKind?: string;
   readonly steps: readonly {
     readonly keyword: string;
     readonly text: string;
@@ -33,6 +35,14 @@ export interface ParsedGherkinDocument {
   readonly declaredRequirementRevisionIds: readonly string[];
   readonly declaredPolicyConstraintRevisionIds?: readonly string[];
   readonly declaredStoryDependencies?: readonly string[];
+  readonly declaredStoryDependencyRationales?: readonly {
+    readonly storyId: string;
+    readonly rationale?: string;
+  }[];
+  readonly declaredArchitecturePolicyRef?: string;
+  readonly declaredArchitectureFoundationRef?: string;
+  readonly declaredVisualContractRef?: string;
+  readonly declaredScreenRef?: string;
   readonly scenarios: readonly ParsedGherkinScenario[];
 }
 
@@ -43,6 +53,13 @@ export interface GherkinValidationResult {
   readonly parsedDocument?: ParsedGherkinDocument;
 }
 
+export interface GherkinValidationOptions {
+  readonly strictRichAc?: boolean;
+}
+
 export interface IGherkinValidatorGateway {
-  validate(gherkinText: string): Promise<GherkinValidationResult>;
+  validate(
+    gherkinText: string,
+    options?: GherkinValidationOptions
+  ): Promise<GherkinValidationResult>;
 }
diff --git a/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts b/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts
index 0977add..8a2dfe2 100644
--- a/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/BuildStoryDependencyGraphUseCase.ts
@@ -10,8 +10,11 @@ import type {
   IRequirementsRepository,
   StoryRecord
 } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
 import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
 import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
+import { resolveStoryScopeValidationContext } from './resolveStoryScopeValidationContext.js';
 
 export interface BuildStoryDependencyGraphInput {
   readonly baselineId: string;
@@ -28,7 +31,9 @@ export { mapStoryRecordToDomainStory };
 export class BuildStoryDependencyGraphUseCase {
   constructor(
     private readonly repository: IRequirementsRepository,
-    private readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase
+    private readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
   ) {}
 
   async execute(input: BuildStoryDependencyGraphInput): Promise<StoryDependencyGraph> {
@@ -42,6 +47,13 @@ export class BuildStoryDependencyGraphUseCase {
       input.stories ?? (await this.repository.listStories(baselineId, input.scope));
     const stories: Story[] = storyRecords.map(mapStoryRecordToDomainStory);
 
+    const scopeContext = await resolveStoryScopeValidationContext({
+      baselineId,
+      scope: input.scope,
+      epicCompilationRepo: this.epicCompilationRepo,
+      architecturePolicyRepo: this.architecturePolicyRepo
+    });
+
     let readinessReports: readonly StoryReadinessReport[] | undefined = input.readinessReports;
     if (!readinessReports && input.includeReadiness && this.evaluateStoryReadinessUseCase) {
       readinessReports = await this.evaluateStoryReadinessUseCase.executeForBaseline(
@@ -55,7 +67,9 @@ export class BuildStoryDependencyGraphUseCase {
       baselineId,
       stories,
       readinessReports,
-      strict: input.strict
+      strict: input.strict,
+      excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
+      nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
     });
   }
 }
diff --git a/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts b/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts
index de90c44..d6913cd 100644
--- a/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/EvaluateStoryReadinessUseCase.ts
@@ -4,7 +4,6 @@ import {
   createRequirementRevisionId,
   createPolicyConstraintRevisionId,
   evaluateStoryReadiness,
-  createStory,
   type InitiativeScope,
   type Story,
   type StoryReadinessPolicy,
@@ -14,10 +13,13 @@ import {
   type PolicyConstraintRevision
 } from '@solutions-studio/domain';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
 import type { ISqlValidatorGateway } from '../ports/validation/ISqlValidatorGateway.js';
 import type { IOpenApiValidatorGateway } from '../ports/validation/IOpenApiValidatorGateway.js';
 import { UnknownStoryError } from './StoryProjectionErrors.js';
 import { mapStoryRecordToDomainStory } from './storyMappers.js';
+import { resolveStoryScopeValidationContext } from './resolveStoryScopeValidationContext.js';
 
 export interface EvaluateStoryReadinessInput {
   readonly storyId: string;
@@ -29,7 +31,9 @@ export class EvaluateStoryReadinessUseCase {
   constructor(
     private readonly repository: IRequirementsRepository,
     private readonly sqlValidatorGateway?: ISqlValidatorGateway,
-    private readonly openApiValidatorGateway?: IOpenApiValidatorGateway
+    private readonly openApiValidatorGateway?: IOpenApiValidatorGateway,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
   ) {}
 
   async execute(input: EvaluateStoryReadinessInput): Promise<StoryReadinessReport> {
@@ -45,27 +49,8 @@ export class EvaluateStoryReadinessUseCase {
       effectiveScope
     );
 
-    // Reconstruct domain Story entity
-    const story: Story = createStory({
-      id: storyRecord.id,
-      baselineId: storyRecord.baselineId,
-      title: storyRecord.title,
-      narrative: storyRecord.narrative,
-      requirementRevisionIds: storyRecord.requirementRevisionIds,
-      policyConstraintRevisionIds: storyRecord.policyConstraintRevisionIds,
-      scenarios: storyRecord.scenarios.map((s) => ({
-        id: s.id,
-        title: s.title,
-        requirementRevisionIds: s.requirementRevisionIds,
-        policyConstraintRevisionIds: s.policyConstraintRevisionIds,
-        steps: s.steps,
-        rawText: s.rawText
-      })),
-      acceptanceCriteria: storyRecord.acceptanceCriteria,
-      gherkinText: storyRecord.gherkinText,
-      dependencies: storyRecord.dependencies,
-      createdAt: storyRecord.createdAt
-    });
+    // Reconstruct domain Story entity (conserving richSpecification & normativeContentHash)
+    const story: Story = mapStoryRecordToDomainStory(storyRecord);
 
     // Gather all requirement revisions referenced by story and baseline
     const reqRevIdsToLoad = new Set<string>([
@@ -191,6 +176,13 @@ export class EvaluateStoryReadinessUseCase {
     const baselineStoryIds = baselineStories.map((s) => s.id);
     const baselineDomainStories: Story[] = baselineStories.map(mapStoryRecordToDomainStory);
 
+    const scopeContext = await resolveStoryScopeValidationContext({
+      baselineId: story.baselineId,
+      scope: effectiveScope,
+      epicCompilationRepo: this.epicCompilationRepo,
+      architecturePolicyRepo: this.architecturePolicyRepo
+    });
+
     const context: StoryReadinessEvaluationContext = {
       story,
       baseline,
@@ -201,7 +193,13 @@ export class EvaluateStoryReadinessUseCase {
       sqlProjectionValidation,
       openApiProjectionValidation,
       baselineStoryIds,
-      baselineStories: baselineDomainStories
+      baselineStories: baselineDomainStories,
+      architecturePolicy: scopeContext.architecturePolicy,
+      activePolicyExceptions: scopeContext.appliedPolicyExceptions,
+      architectureFoundation: scopeContext.architectureFoundation,
+      visualIntentContract: scopeContext.visualIntentContract,
+      excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
+      nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
     };
 
     return evaluateStoryReadiness(context, input.policy);
diff --git a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
index 8823015..dcca604 100644
--- a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
@@ -1,6 +1,7 @@
 import { createHash } from 'node:crypto';
 import {
   createRequirementsBaselineId,
+  computeStoryNormativeHash,
   isBlockingCandidateFinding,
   isLegacyScope,
   type InitiativeScope,
@@ -22,6 +23,7 @@ import type {
 } from '../ports/persistence/IRequirementsRepository.js';
 import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
 import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
+import { mapStoryRecordToDomainStory } from './storyMappers.js';
 import type { ComputeRequirementCoverageUseCase } from './ComputeRequirementCoverageUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
 import type { EvaluateExportStalenessUseCase } from './EvaluateExportStalenessUseCase.js';
@@ -173,6 +175,14 @@ export class GetEngineeringHandoffBundleUseCase {
             if (story.metadata?.measuredVerification?.contentHash !== expectedHash) {
               return false;
             }
+            if (story.normativeContentHash) {
+              const expectedNormative = computeStoryNormativeHash(
+                mapStoryRecordToDomainStory(story)
+              );
+              if (story.normativeContentHash !== expectedNormative) {
+                return false;
+              }
+            }
             if (!story.projectionId) {
               return false;
             }
diff --git a/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts b/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts
index 640b810..fa007e3 100644
--- a/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/UpdateStoryDependenciesUseCase.ts
@@ -1,13 +1,20 @@
-import { createHash } from 'node:crypto';
+import { createHash, randomUUID } from 'node:crypto';
 import {
   now,
   createStoryId,
+  computeStoryNormativeHash,
   validateStoryDependencies,
   MissingStoryDependencyNodeError,
   StorySelfDependencyError,
   StoryDependencyCycleError,
+  NonExecutableStoryDependencyError,
+  MissingStoryDependencyRationaleError,
+  StoryInvariantViolationError,
+  type ActorId,
   type InitiativeScope,
-  type Story
+  type Story,
+  type StoryPrerequisiteLink,
+  type StoryRichSpecification
 } from '@solutions-studio/domain';
 import type { ProjectionMetadataDto } from '@solutions-studio/contracts';
 import type {
@@ -15,12 +22,23 @@ import type {
   StoryRecord,
   ProjectionRecord
 } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
+import { OptimisticConcurrencyConflictError } from './ReconciliationErrors.js';
 import { UnknownStoryError, StoryProvenanceValidationError } from './StoryProjectionErrors.js';
 import { mapStoryRecordToDomainStory } from './BuildStoryDependencyGraphUseCase.js';
+import {
+  resolveStoryScopeValidationContext,
+  invalidateApprovedCandidatesForStoryEdit
+} from './resolveStoryScopeValidationContext.js';
 
 export interface UpdateStoryDependenciesInput {
   readonly storyId: string;
   readonly dependencies: readonly string[];
+  readonly prerequisiteLinks?: readonly StoryPrerequisiteLink[];
+  readonly expectedVersion?: number;
+  readonly editedBy?: ActorId;
+  readonly editRationale?: string;
   readonly scope?: InitiativeScope;
 }
 
@@ -70,7 +88,11 @@ export function synchronizeGherkinDependencies(
 }
 
 export class UpdateStoryDependenciesUseCase {
-  constructor(private readonly repository: IRequirementsRepository) {}
+  constructor(
+    private readonly repository: IRequirementsRepository,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
+  ) {}
 
   async execute(input: UpdateStoryDependenciesInput): Promise<StoryRecord> {
     const targetStoryId = createStoryId(input.storyId);
@@ -89,6 +111,16 @@ export class UpdateStoryDependenciesUseCase {
           throw new UnknownStoryError(input.storyId);
         }
 
+        if (
+          input.expectedVersion !== undefined &&
+          story.version !== undefined &&
+          story.version !== input.expectedVersion
+        ) {
+          throw new OptimisticConcurrencyConflictError(
+            `Concurrency conflict updating story '${story.id}': expected version ${input.expectedVersion}, found ${story.version}`
+          );
+        }
+
         const baselineStories = await this.repository.listStories(story.baselineId, effectiveScope);
         const baselineStoryMap = new Map(baselineStories.map((s) => [s.id as string, s]));
 
@@ -141,18 +173,80 @@ export class UpdateStoryDependenciesUseCase {
           a.localeCompare(b)
         );
 
+        const scopeContext = await resolveStoryScopeValidationContext({
+          baselineId: story.baselineId,
+          scope: effectiveScope,
+          epicCompilationRepo: this.epicCompilationRepo,
+          architecturePolicyRepo: this.architecturePolicyRepo
+        });
+        const nonExecutableSet = new Set(scopeContext.nonExecutableDependencyIds);
+
         // Validate self-dependencies
         if (sortedDeps.includes(story.id)) {
           throw new StorySelfDependencyError(story.id);
         }
 
-        // Validate existence in baseline
+        // Validate non-executable dependencies (parent trackers, operator seed tasks) and existence
         for (const dep of sortedDeps) {
+          if (nonExecutableSet.has(dep) || /^#\d+$/.test(dep) || /^(?:EPIC|TRACKER)-/i.test(dep)) {
+            throw new NonExecutableStoryDependencyError(
+              story.id,
+              dep,
+              'Parent tracker or operator-only seed task cannot be an executable story prerequisite'
+            );
+          }
           if (!baselineStoryMap.has(dep)) {
             throw new MissingStoryDependencyNodeError(story.id, dep);
           }
         }
 
+        // Synchronize or validate prerequisiteLinks when richSpecification is present
+        let updatedRichSpecification: StoryRichSpecification | undefined = story.richSpecification;
+        if (story.richSpecification) {
+          if (input.prerequisiteLinks !== undefined) {
+            const linkIds = new Set<string>();
+            for (const link of input.prerequisiteLinks) {
+              if (!link.rationale || link.rationale.trim().length === 0) {
+                throw new MissingStoryDependencyRationaleError(story.id, link.storyId);
+              }
+              if (linkIds.has(link.storyId)) {
+                throw new StoryInvariantViolationError(
+                  `Duplicate prerequisiteLink for '${link.storyId}' on story '${story.id}'`
+                );
+              }
+              linkIds.add(link.storyId);
+            }
+            const depsSet = new Set(sortedDeps);
+            if (linkIds.size !== depsSet.size || [...depsSet].some((d) => !linkIds.has(d))) {
+              throw new StoryInvariantViolationError(
+                `Story '${story.id}' dependencies must exactly match prerequisiteLinks storyIds`
+              );
+            }
+            updatedRichSpecification = Object.freeze({
+              ...story.richSpecification,
+              prerequisiteLinks: Object.freeze(
+                [...input.prerequisiteLinks].sort((a, b) => a.storyId.localeCompare(b.storyId))
+              )
+            });
+          } else {
+            const existingByStoryId = new Map(
+              story.richSpecification.prerequisiteLinks.map((l) => [l.storyId as string, l])
+            );
+            const nextLinks: StoryPrerequisiteLink[] = [];
+            for (const dep of sortedDeps) {
+              const existingLink = existingByStoryId.get(dep);
+              if (!existingLink || !existingLink.rationale.trim()) {
+                throw new MissingStoryDependencyRationaleError(story.id, dep);
+              }
+              nextLinks.push(existingLink);
+            }
+            updatedRichSpecification = Object.freeze({
+              ...story.richSpecification,
+              prerequisiteLinks: Object.freeze(nextLinks)
+            });
+          }
+        }
+
         // Construct candidate stories to validate cycle freedom
         const candidateStories: Story[] = baselineStories.map((s) => {
           if (s.id === story.id) {
@@ -161,20 +255,25 @@ export class UpdateStoryDependenciesUseCase {
               dependencies:
                 sortedDeps.length > 0
                   ? Object.freeze(sortedDeps.map((d) => createStoryId(d)))
-                  : undefined
+                  : undefined,
+              ...(updatedRichSpecification ? { richSpecification: updatedRichSpecification } : {})
             };
             return mapStoryRecordToDomainStory(candidateRecord);
           }
           return mapStoryRecordToDomainStory(s);
         });
 
-        const validation = validateStoryDependencies(candidateStories);
+        const validation = validateStoryDependencies(candidateStories, {
+          excludedOperatorSeedTaskIds: scopeContext.excludedOperatorSeedTaskIds,
+          nonExecutableDependencyIds: scopeContext.nonExecutableDependencyIds
+        });
         if (validation.cycles.length > 0) {
           throw new StoryDependencyCycleError(validation.cycles[0]);
         }
 
-        // Synchronize Gherkin text and recalculate contentHash
+        // Synchronize Gherkin text and recalculate contentHash + normativeContentHash
         const updatedGherkinText = synchronizeGherkinDependencies(story.gherkinText, sortedDeps);
+        const editTimestamp = now();
         const newContentHash = createHash('sha256').update(updatedGherkinText).digest('hex');
 
         const updatedMetadata: ProjectionMetadataDto = {
@@ -182,15 +281,25 @@ export class UpdateStoryDependenciesUseCase {
           measuredVerification: {
             ...story.metadata.measuredVerification,
             contentHash: newContentHash,
-            verifiedAt: now()
+            verifiedAt: editTimestamp
           }
         };
 
-        const updatedStory: StoryRecord = {
+        const preNormativeStoryRecord: StoryRecord = {
           ...story,
           dependencies: Object.freeze(sortedDeps.map((d) => createStoryId(d))),
           gherkinText: updatedGherkinText,
-          metadata: updatedMetadata
+          metadata: updatedMetadata,
+          ...(updatedRichSpecification ? { richSpecification: updatedRichSpecification } : {})
+        };
+        const domainCandidate = mapStoryRecordToDomainStory(preNormativeStoryRecord);
+        const newNormativeContentHash = computeStoryNormativeHash(domainCandidate);
+        const nextVersion = (story.version ?? 1) + 1;
+
+        const updatedStory: StoryRecord = {
+          ...preNormativeStoryRecord,
+          normativeContentHash: newNormativeContentHash,
+          version: nextVersion
         };
 
         const updatedProjection: ProjectionRecord = {
@@ -199,10 +308,35 @@ export class UpdateStoryDependenciesUseCase {
           metadata: updatedMetadata
         };
 
+        // Preserve immutable snapshot of previous version before updating
+        await this.repository.saveStoryRevision?.({
+          id: `SREV-${story.id}-v${story.version ?? 1}-${randomUUID().slice(0, 8)}`,
+          storyId: story.id,
+          version: story.version ?? 1,
+          normativeContentHash: story.normativeContentHash,
+          snapshot: story,
+          editedBy: input.editedBy,
+          editRationale: input.editRationale ?? 'Updated story dependencies',
+          createdAt: editTimestamp,
+          scope: effectiveScope
+        });
+
         // Atomic paired persistence under baseline lock with rollback safety
-        await this.repository.updateStoryAndProjection(updatedStory, updatedProjection, {
-          expectedStoryVersion: story.version,
-          expectedProjectionVersion: linkedProjection.version
+        await this.repository.updateStoryAndProjection(
+          { ...updatedStory, version: story.version },
+          updatedProjection,
+          {
+            expectedStoryVersion: story.version,
+            expectedProjectionVersion: linkedProjection.version
+          }
+        );
+
+        await invalidateApprovedCandidatesForStoryEdit({
+          storyId: story.id,
+          scope: effectiveScope,
+          staleReason: `Story '${story.id}' dependencies were updated (v${story.version ?? 1} -> v${nextVersion})`,
+          now: editTimestamp,
+          epicCompilationRepo: this.epicCompilationRepo
         });
 
         return updatedStory;
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts
index 0772078..fb7eb76 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/ApproveEpicStorySetUseCase.ts
@@ -144,6 +144,7 @@ export class ApproveEpicStorySetUseCase {
         }
       };
 
+      const normativeContentHash = staged.normativeContentHash ?? domainStory.normativeContentHash;
       const storyRecord: StoryRecord = {
         id: domainStory.id,
         baselineId: domainStory.baselineId,
@@ -157,6 +158,10 @@ export class ApproveEpicStorySetUseCase {
         gherkinText: domainStory.gherkinText,
         metadata,
         dependencies: domainStory.dependencies,
+        ...(domainStory.richSpecification
+          ? { richSpecification: domainStory.richSpecification }
+          : {}),
+        ...(normativeContentHash ? { normativeContentHash } : {}),
         createdAt: domainStory.createdAt,
         scope
       };
@@ -189,7 +194,9 @@ export class ApproveEpicStorySetUseCase {
         existingStory &&
         existingProj &&
         existingStory.metadata?.measuredVerification?.contentHash === contentHash &&
-        existingProj.metadata?.measuredVerification?.contentHash === contentHash
+        existingProj.metadata?.measuredVerification?.contentHash === contentHash &&
+        (normativeContentHash === undefined ||
+          existingStory.normativeContentHash === normativeContentHash)
       ) {
         mode = 'noop';
       } else {
@@ -211,10 +218,17 @@ export class ApproveEpicStorySetUseCase {
       items: promoteItems
     });
 
+    const revisionWithSnapshots: EpicStorySetRevision = promoteResult.promotedStorySnapshots
+      ? Object.freeze({
+          ...approvedRevision,
+          promotedStorySnapshots: promoteResult.promotedStorySnapshots
+        })
+      : approvedRevision;
+
     const savedRevision = await this.epicCompilationRepo.approveStorySetRevision({
       revisionId: approvedRevision.id,
       productId: input.productId,
-      updatedRevision: approvedRevision
+      updatedRevision: revisionWithSnapshots
     });
 
     const postState = await resolveStorySetLiveState({
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts
index bd87014..ef8bbd8 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/CompileEpicStorySetUseCase.ts
@@ -7,6 +7,7 @@ import {
   createEpicStorySetRevisionId,
   createInitiativeScope,
   createRequirementRevisionId,
+  createStory,
   deriveEpicStorySetId,
   deriveEpicStorySetProjectionId,
   deriveEpicStorySetStoryId,
@@ -34,12 +35,17 @@ import {
   type ProductId,
   type RequirementRevision,
   type StagedCompiledStory,
+  type Story,
+  type StoryArchitectureAcceptanceCriteria,
   type StoryArchitectureTraceability,
   type StoryId,
+  type StoryPrerequisiteLink,
+  type StoryRichSpecification,
   type StorySetPinnedInputs,
   type StorySetSlicingStrategy,
   type StorySliceKind,
-  type StoryUiDesignRefs
+  type StoryUiDesignRefs,
+  type StoryVisualAcceptanceCriteria
 } from '@solutions-studio/domain';
 import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
 import type { IGenerationGateway } from '../../ports/generation/IGenerationGateway.js';
@@ -667,15 +673,43 @@ export class CompileEpicStorySetUseCase {
           autoRecordDiscoveries: false,
           scope
         });
-        const domainStory = mapStoryRecordToDomainStory(result.story);
+        const baseDomainStory = mapStoryRecordToDomainStory(result.story);
+        const richSpecification = this.buildSliceRichSpecification({
+          slice,
+          domainStory: baseDomainStory,
+          revisions: revisions.filter((r): r is RequirementRevision => Boolean(r)),
+          architecturePolicy: liveState.effectivePolicy,
+          activePolicyExceptions: liveState.activePolicyExceptions,
+          architectureFoundation: latestFoundation,
+          sharedSolutionDesign: latestSharedDesign,
+          visualIntentContract: latestVisualContract
+        });
+        const enrichedStory = createStory({
+          id: baseDomainStory.id,
+          baselineId: baseDomainStory.baselineId,
+          title: baseDomainStory.title,
+          narrative: baseDomainStory.narrative,
+          requirementRevisionIds: baseDomainStory.requirementRevisionIds,
+          policyConstraintRevisionIds: baseDomainStory.policyConstraintRevisionIds,
+          scenarios: baseDomainStory.scenarios,
+          acceptanceCriteria: baseDomainStory.acceptanceCriteria,
+          gherkinText: baseDomainStory.gherkinText,
+          dependencies: baseDomainStory.dependencies,
+          richSpecification,
+          version: baseDomainStory.version,
+          createdAt: baseDomainStory.createdAt
+        });
         nextStaged = {
           sliceKey: slice.sliceKey,
           storyId: slice.storyId,
           projectionId: result.projectionId,
           sliceInputDigest: sliceDigest,
           status: 'generated',
-          story: domainStory,
+          story: enrichedStory,
           contentHash: result.metadata.measuredVerification.contentHash,
+          ...(enrichedStory.normativeContentHash
+            ? { normativeContentHash: enrichedStory.normativeContentHash }
+            : {}),
           provider: result.metadata.configuredExecution.provider,
           model: result.metadata.configuredExecution.model,
           attemptCount: result.metadata.measuredVerification.attemptCount,
@@ -743,6 +777,7 @@ export class CompileEpicStorySetUseCase {
     );
 
     const finalStatus = finalValidation.isValid ? 'READY_FOR_APPROVAL' : 'PENDING_DECISIONS';
+    const executionOrder = orderedPlan.slices.map((s) => s.storyId);
     const finalizedRevision = await this.epicCompilationRepo.updateStagedStorySetRevision({
       revisionId: workingRevision.id,
       productId: candidate.productId,
@@ -750,6 +785,7 @@ export class CompileEpicStorySetUseCase {
         ...workingRevision,
         status: finalStatus,
         stagedStories,
+        executionOrder,
         coverageReport: finalCoverage,
         validationReport: finalValidation,
         updatedAt: nowInstant()
@@ -897,4 +933,230 @@ export class CompileEpicStorySetUseCase {
     }
     return lines.join('\n');
   }
+
+  private buildSliceRichSpecification(params: {
+    readonly slice: EpicStorySliceSpec;
+    readonly domainStory: Story;
+    readonly revisions: readonly RequirementRevision[];
+    readonly architecturePolicy?: Awaited<
+      ReturnType<typeof resolveStorySetLiveState>
+    >['effectivePolicy'];
+    readonly activePolicyExceptions: readonly Awaited<
+      ReturnType<typeof resolveStorySetLiveState>
+    >['activePolicyExceptions'][number][];
+    readonly architectureFoundation?: EpicArchitectureFoundationRevision;
+    readonly sharedSolutionDesign?: EpicSharedSolutionDesignRevision;
+    readonly visualIntentContract?: EpicVisualIntentContractRevision;
+  }): StoryRichSpecification {
+    const {
+      slice,
+      domainStory,
+      revisions,
+      architecturePolicy,
+      activePolicyExceptions,
+      architectureFoundation,
+      sharedSolutionDesign,
+      visualIntentContract
+    } = params;
+    const revById = new Map(revisions.map((r) => [r.id as string, r]));
+    const sliceRevs = slice.requirementRevisionIds
+      .map((id) => revById.get(id as string))
+      .filter((r): r is RequirementRevision => Boolean(r));
+
+    const businessRules = sliceRevs.map((rev, idx) => ({
+      ruleId: `RULE-${slice.storyId}-${idx + 1}`,
+      normativeText: rev.statement,
+      sourceRefIds: [rev.id],
+      authorityKind: 'requirement-revision' as const
+    }));
+
+    const sharedContractInputsOutputs = (slice.sharedDesignRefs?.contractKeys ?? []).map(
+      (contractKey) => ({
+        contractKey,
+        direction: 'both' as const,
+        normativeSummary: `Implements and validates shared contract '${contractKey}' for ${slice.title}`,
+        ...(sharedSolutionDesign
+          ? {
+              sharedSolutionDesignRevisionId: sharedSolutionDesign.id,
+              sharedSolutionDesignDigest: sharedSolutionDesign.contentDigest
+            }
+          : {})
+      })
+    );
+
+    const behavioralAc = slice.requirementRevisionIds.map((reqId, idx) => {
+      const rev = revById.get(reqId as string);
+      return {
+        acId: `AC-BEH-${idx + 1}`,
+        statement:
+          rev?.statement ??
+          domainStory.acceptanceCriteria[idx] ??
+          `Verify ${slice.objective} for ${reqId}`,
+        verificationMethod: slice.independentVerificationSummary,
+        requirementRevisionIds: [reqId],
+        ...(domainStory.policyConstraintRevisionIds?.length
+          ? { policyConstraintRevisionIds: domainStory.policyConstraintRevisionIds }
+          : {})
+      };
+    });
+
+    const negativeCases = [
+      {
+        caseId: 'NEG-1',
+        category: 'validation' as const,
+        trigger: `Invalid or unauthorized input submitted during ${slice.title}`,
+        expectedOutcome: `Request is rejected deterministically with an explicit domain/validation error without mutating state`,
+        requirementRevisionIds: slice.requirementRevisionIds
+      }
+    ];
+
+    const prerequisiteLinks: StoryPrerequisiteLink[] =
+      slice.prerequisiteLinks && slice.prerequisiteLinks.length > 0
+        ? [...slice.prerequisiteLinks]
+        : slice.prerequisiteStoryIds.map((depId) => ({
+            storyId: depId,
+            dependencyKind: 'contract-producer' as const,
+            rationale: `Consumes domain contracts or shared state produced by ${depId} for ${slice.title}`
+          }));
+
+    let architectureAc: StoryArchitectureAcceptanceCriteria | undefined;
+    if (slice.architectureTraceability || architecturePolicy) {
+      const trace = slice.architectureTraceability;
+      const policyRevId = trace?.policyRevisionId ?? architecturePolicy?.id ?? 'POL-REV-1';
+      const policyDigest =
+        trace?.policyDigest ?? architecturePolicy?.policyDigest ?? '0'.repeat(64);
+      const foundationRevId = trace?.architectureFoundationRevisionId ?? architectureFoundation?.id;
+      const foundationDigest =
+        trace?.architectureFoundationContentDigest ??
+        architectureFoundation?.foundationContentDigest;
+
+      architectureAc = {
+        policyRevisionId: policyRevId,
+        policyDigest,
+        ...(foundationRevId ? { architectureFoundationRevisionId: foundationRevId } : {}),
+        ...(foundationDigest ? { architectureFoundationContentDigest: foundationDigest } : {}),
+        ...(trace?.executableFoundationStoryKey
+          ? { executableFoundationStoryKey: trace.executableFoundationStoryKey }
+          : {}),
+        ...(trace?.boundedContextKey ? { boundedContextKey: trace.boundedContextKey } : {}),
+        layerScope: trace?.layerScope ?? ['domain', 'application', 'infrastructure'],
+        requiredInvariantIds: trace?.requiredInvariantIds ?? [],
+        allowedInteractionContractKeys: trace?.allowedInteractionContractKeys ?? [],
+        adrKeys: trace?.adrKeys ?? [],
+        appliedExceptionRefs:
+          trace?.appliedExceptionRefs ??
+          activePolicyExceptions.map((e) => ({
+            exceptionId: e.id,
+            exceptionDigest: e.exceptionDigest
+          })),
+        normativeRules: (trace?.requiredPolicyRuleKeys ?? ['dependency-direction']).map(
+          (ruleKey) => ({
+            ruleKey,
+            normativeText: `Enforce ${ruleKey} under architecture policy ${policyRevId} without cross-layer boundary violations.`,
+            verificationMechanism: 'pnpm boundaries && unit/integration boundary assertions'
+          })
+        ),
+        verificationCommandsOrTests: [
+          {
+            kind: 'boundary-check',
+            target: 'pnpm boundaries',
+            description: `Verify Clean Architecture dependency direction and contract boundaries for ${slice.title}`
+          }
+        ],
+        ...(architectureFoundation
+          ? {
+              seededGateEvidenceNote:
+                'Pre-existing operator-seeded repository bootstrap and CI gates are already verified outside this story.'
+            }
+          : {}),
+        storyAdditionalWork: [
+          `Implement and test domain, application, and adapter behavior for ${slice.title}`
+        ]
+      };
+    }
+
+    let visualAc: StoryVisualAcceptanceCriteria | undefined;
+    if (slice.sliceKind === 'ui-capability' && visualIntentContract) {
+      const screensById = new Map(visualIntentContract.screens.map((s) => [s.screenId, s]));
+      const screenTargets = (slice.uiDesignRefs?.screenRefs ?? []).map((sr) => {
+        const spec = screensById.get(sr.screenId);
+        return {
+          screenId: sr.screenId,
+          ...(spec?.sourceReferences[0]?.locator
+            ? { screenRevisionRef: spec.sourceReferences[0].locator }
+            : {}),
+          route: spec?.route ?? `/${sr.screenId.toLowerCase()}`,
+          viewports: spec && spec.viewports.length > 0 ? spec.viewports : ['desktop-1440x900'],
+          states:
+            sr.coveredStates.length > 0
+              ? sr.coveredStates
+              : (spec?.states.map((st) => st.stateLabel) ?? ['default']),
+          assetRefs:
+            spec?.sourceReferences.map((ref) => ({
+              locator: ref.locator,
+              assetRelativePath: ref.assetRelativePath,
+              contentHash: ref.contentHash
+            })) ?? []
+        };
+      });
+
+      visualAc = {
+        visualIntentContractRevisionId: visualIntentContract.id,
+        visualIntentContractDigest: visualIntentContract.contractContentDigest,
+        ...(visualIntentContract.pinnedInputs.productDesignSystem
+          ? {
+              productDesignSystemRevisionId:
+                visualIntentContract.pinnedInputs.productDesignSystem.revisionId,
+              productDesignSystemDigest:
+                visualIntentContract.pinnedInputs.productDesignSystem.manifestDigest
+            }
+          : {}),
+        ...(visualIntentContract.pinnedInputs.initiativeDesignPackage
+          ? {
+              initiativeDesignPackageRevisionId:
+                visualIntentContract.pinnedInputs.initiativeDesignPackage.revisionId,
+              initiativeDesignPackageDigest:
+                visualIntentContract.pinnedInputs.initiativeDesignPackage.manifestDigest
+            }
+          : {}),
+        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
+        screenTargets,
+        componentAndTokenReuse: ['Reuse existing product design system tokens and components'],
+        responsiveExpectations: [
+          'Layout adapts cleanly across pinned viewports without horizontal overflow or clipped controls'
+        ],
+        interactionExpectations: [
+          'Interactive controls update visible state deterministically and preserve keyboard focus'
+        ],
+        accessibilityExpectations: [
+          'All interactive controls expose accessible names, roles, and keyboard navigation'
+        ],
+        visualVerificationChecks: [
+          {
+            checkId: 'VIS-CHECK-1',
+            kind: 'playwright-screenshot-inspection',
+            target: screenTargets[0]?.route ?? '/app',
+            expectation:
+              'Playwright screenshot inspection confirms layout hierarchy, states, and responsive alignment match visual intent',
+            meaningfulRationale:
+              'Verifies layout structure, state visibility, and accessibility rather than arbitrary pixel identity'
+          }
+        ]
+      };
+    }
+
+    return {
+      objective: slice.objective,
+      inScope: slice.inScope,
+      outOfScope: slice.outOfScope,
+      businessRules,
+      nfrs: [],
+      sharedContractInputsOutputs,
+      behavioralAc,
+      negativeCases,
+      prerequisiteLinks,
+      ...(architectureAc ? { architectureAc } : {}),
+      ...(visualAc ? { visualAc } : {})
+    };
+  }
 }
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
index 5fdfaf6..f8b4c8a 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.ts
@@ -345,7 +345,8 @@ export class GetEpicCompilationCandidateUseCase {
         b.code === 'INAPPLICABLE_ARCHITECTURE_POLICY' ||
         b.code === 'ARCHITECTURE_FOUNDATION_STALE' ||
         b.code === 'SHARED_SOLUTION_DESIGN_STALE' ||
-        b.code === 'CONDITIONAL_ARTIFACTS_STALE'
+        b.code === 'CONDITIONAL_ARTIFACTS_STALE' ||
+        b.code === 'STORY_SET_STALE'
     );
     const projectedApprovalStatus =
       candidate.approvalStatus === 'approved' && policyStaleBlockers.length > 0
diff --git a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts
index b513a85..8ba5326 100644
--- a/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts
+++ b/apps/orchestrator/src/application/use-cases/epic-compilation/resolveStorySetLiveState.ts
@@ -125,6 +125,42 @@ export async function resolveStorySetLiveState(params: {
     repositoryCommitSha = latestSnap?.commitSha ?? manifest.target.commitSha;
   }
 
+  let promotedStoryLiveStates:
+    | {
+        readonly storyId: (typeof candidate)['id'] extends never
+          ? never
+          : NonNullable<typeof storySet>['promotedStoryIds'][number];
+        readonly exists: boolean;
+        readonly version?: number;
+        readonly normativeContentHash?: string;
+      }[]
+    | undefined;
+  const trackedStoryIds =
+    storySet?.promotedStorySnapshots && storySet.promotedStorySnapshots.length > 0
+      ? storySet.promotedStorySnapshots.map((s) => s.storyId)
+      : (storySet?.promotedStoryIds ?? []);
+  if (trackedStoryIds.length > 0) {
+    const baselineId = activeBaseline?.id ?? manifest.approvedBaselineId;
+    const persistedStories = baselineId
+      ? await params.requirementsRepo.listStories(baselineId, scope)
+      : [];
+    const byId = new Map(persistedStories.map((s) => [s.id, s]));
+    promotedStoryLiveStates = trackedStoryIds.map((storyId) => {
+      const found = byId.get(storyId);
+      return found
+        ? {
+            storyId,
+            exists: true,
+            version: found.version ?? 1,
+            normativeContentHash: found.normativeContentHash
+          }
+        : {
+            storyId,
+            exists: false
+          };
+    });
+  }
+
   const liveInputs: EpicStorySetLiveInputs = {
     approvedBaselineId: activeBaseline?.id ?? manifest.approvedBaselineId,
     approvedBaselineDigest: activeBaselineDigest ?? manifest.approvedBaselineDigest,
@@ -143,7 +179,8 @@ export async function resolveStorySetLiveState(params: {
     conditionalArtifactPlanRevisionId: latestArtifactPlan?.id,
     conditionalArtifactPlanDigest: latestArtifactPlan?.planContentDigest,
     repositorySnapshotId,
-    repositoryCommitSha
+    repositoryCommitSha,
+    ...(promotedStoryLiveStates ? { promotedStoryLiveStates } : {})
   };
 
   const staleness = storySet
diff --git a/apps/orchestrator/src/application/use-cases/storyMappers.ts b/apps/orchestrator/src/application/use-cases/storyMappers.ts
index 080fe1d..bb1bf25 100644
--- a/apps/orchestrator/src/application/use-cases/storyMappers.ts
+++ b/apps/orchestrator/src/application/use-cases/storyMappers.ts
@@ -53,6 +53,8 @@ export function mapStoryRecordToDomainStory(record: StoryRecord): Story {
         : ['AC1'],
     gherkinText: record.gherkinText,
     dependencies: record.dependencies,
+    ...(record.richSpecification ? { richSpecification: record.richSpecification } : {}),
+    ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
     version: record.version,
     createdAt: record.createdAt
   });
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index 199cddc..4643c93 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -32,6 +32,7 @@ import { TransitionEngineeringDecisionUseCase } from '../application/use-cases/T
 import { GetEngineeringDecisionsUseCase } from '../application/use-cases/GetEngineeringDecisionsUseCase.js';
 import { BuildStoryDependencyGraphUseCase } from '../application/use-cases/BuildStoryDependencyGraphUseCase.js';
 import { UpdateStoryDependenciesUseCase } from '../application/use-cases/UpdateStoryDependenciesUseCase.js';
+import { UpdateStoryUseCase } from '../application/use-cases/UpdateStoryUseCase.js';
 import { GetEngineeringHandoffBundleUseCase } from '../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
 import { RecordValidationRunUseCase } from '../application/use-cases/governance/RecordValidationRunUseCase.js';
 import { ApproveCandidateUseCase } from '../application/use-cases/governance/ApproveCandidateUseCase.js';
@@ -377,6 +378,7 @@ export interface ComposeHttpServerOptions {
   readonly getEngineeringDecisionsUseCase?: GetEngineeringDecisionsUseCase;
   readonly buildStoryDependencyGraphUseCase?: BuildStoryDependencyGraphUseCase;
   readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase?: UpdateStoryUseCase;
   readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
   readonly recordValidationRunUseCase?: RecordValidationRunUseCase;
   readonly approveCandidateUseCase?: ApproveCandidateUseCase;
@@ -429,6 +431,7 @@ export interface ComposedHttpServer {
   readonly computeRequirementCoverageUseCase: ComputeRequirementCoverageUseCase;
   readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase;
   readonly updateStoryDependenciesUseCase: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase: UpdateStoryUseCase;
   readonly getEngineeringHandoffBundleUseCase: GetEngineeringHandoffBundleUseCase;
   readonly recordValidationRunUseCase: RecordValidationRunUseCase;
   readonly approveCandidateUseCase: ApproveCandidateUseCase;
@@ -705,19 +708,62 @@ export function composeOrchestratorHttpServer(
   const getEngineeringDecisionsUseCase =
     options.getEngineeringDecisionsUseCase ?? new GetEngineeringDecisionsUseCase(repository);
 
+  const dbClient: ISqlDatabaseClient | undefined =
+    options.dbClient ??
+    ('db' in repository && repository.db ? (repository.db as ISqlDatabaseClient) : undefined);
+
+  const architecturePolicyRepository: IArchitecturePolicyRepository = dbClient
+    ? new PostgresArchitecturePolicyRepository(dbClient)
+    : new FilesystemArchitecturePolicyRepository(storeDir);
+
+  const jobRepository: IBackgroundJobRepository =
+    options.jobRepository ??
+    (dbClient
+      ? new PostgresBackgroundJobRepository(dbClient)
+      : new FilesystemBackgroundJobRepository(storeDir));
+
+  const epicCompilationRepository = dbClient
+    ? new PostgresEpicCompilationRepository(dbClient, jobRepository)
+    : new FilesystemEpicCompilationRepository(storeDir, jobRepository);
+
   const evaluateStoryReadinessUseCase =
     options.evaluateStoryReadinessUseCase ??
-    new EvaluateStoryReadinessUseCase(repository, sqlValidatorGateway, openApiValidatorGateway);
+    new EvaluateStoryReadinessUseCase(
+      repository,
+      sqlValidatorGateway,
+      openApiValidatorGateway,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
 
   const computeRequirementCoverageUseCase =
     options.computeRequirementCoverageUseCase ?? new ComputeRequirementCoverageUseCase(repository);
 
   const buildStoryDependencyGraphUseCase =
     options.buildStoryDependencyGraphUseCase ??
-    new BuildStoryDependencyGraphUseCase(repository, evaluateStoryReadinessUseCase);
+    new BuildStoryDependencyGraphUseCase(
+      repository,
+      evaluateStoryReadinessUseCase,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
 
   const updateStoryDependenciesUseCase =
-    options.updateStoryDependenciesUseCase ?? new UpdateStoryDependenciesUseCase(repository);
+    options.updateStoryDependenciesUseCase ??
+    new UpdateStoryDependenciesUseCase(
+      repository,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
+
+  const updateStoryUseCase =
+    options.updateStoryUseCase ??
+    new UpdateStoryUseCase(
+      repository,
+      gherkinValidatorGateway,
+      epicCompilationRepository,
+      architecturePolicyRepository
+    );
 
   const authorizer = options.authorizer ?? new DefaultAuthorizationPolicy(telemetryRegistry);
 
@@ -912,14 +958,6 @@ export function composeOrchestratorHttpServer(
   const archiveDesignArtifactUseCase = new ArchiveDesignArtifactUseCase(repository);
   const getDesignContextUseCase = new GetDesignContextUseCase(repository);
 
-  const dbClient: ISqlDatabaseClient | undefined =
-    options.dbClient ??
-    ('db' in repository && repository.db ? (repository.db as ISqlDatabaseClient) : undefined);
-
-  const architecturePolicyRepository: IArchitecturePolicyRepository = dbClient
-    ? new PostgresArchitecturePolicyRepository(dbClient)
-    : new FilesystemArchitecturePolicyRepository(storeDir);
-
   const contextRelevanceAdvisor = generationGateway
     ? new GenerationContextRelevanceAdvisor(generationGateway)
     : undefined;
@@ -953,16 +991,6 @@ export function composeOrchestratorHttpServer(
 
   const defaultBacklogGateway = backlogGatewayFactory.getGateway('github-issues');
 
-  const jobRepository: IBackgroundJobRepository =
-    options.jobRepository ??
-    (dbClient
-      ? new PostgresBackgroundJobRepository(dbClient)
-      : new FilesystemBackgroundJobRepository(storeDir));
-
-  const epicCompilationRepository = dbClient
-    ? new PostgresEpicCompilationRepository(dbClient, jobRepository)
-    : new FilesystemEpicCompilationRepository(storeDir, jobRepository);
-
   const featureInventoryRepository: IFeatureInventoryRepository = dbClient
     ? new PostgresFeatureInventoryRepository(dbClient)
     : new FilesystemFeatureInventoryRepository(storeDir);
@@ -1695,6 +1723,7 @@ export function composeOrchestratorHttpServer(
       computeRequirementCoverageUseCase,
       buildStoryDependencyGraphUseCase,
       updateStoryDependenciesUseCase,
+      updateStoryUseCase,
       getEngineeringHandoffBundleUseCase,
       recordValidationRunUseCase,
       approveCandidateUseCase,
@@ -1930,6 +1959,7 @@ export function composeOrchestratorHttpServer(
     computeRequirementCoverageUseCase,
     buildStoryDependencyGraphUseCase,
     updateStoryDependenciesUseCase,
+    updateStoryUseCase,
     getEngineeringHandoffBundleUseCase,
     recordValidationRunUseCase,
     approveCandidateUseCase,
diff --git a/apps/orchestrator/src/http/dto-mappers.ts b/apps/orchestrator/src/http/dto-mappers.ts
index 3bae905..dba5856 100644
--- a/apps/orchestrator/src/http/dto-mappers.ts
+++ b/apps/orchestrator/src/http/dto-mappers.ts
@@ -330,6 +330,13 @@ export function mapStoryRecordToDto(record: StoryRecord): StoryDto {
     acceptanceCriteria: [...record.acceptanceCriteria],
     gherkinText: record.gherkinText,
     dependencies: record.dependencies ? [...record.dependencies] : [],
+    version: record.version ?? 1,
+    ...(record.richSpecification
+      ? {
+          richSpecification: record.richSpecification as unknown as StoryDto['richSpecification']
+        }
+      : {}),
+    ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
     metadata: record.metadata,
     createdAt: record.createdAt
   };
@@ -405,7 +412,12 @@ export function mapStoryDependencyGraphToDto(graph: StoryDependencyGraph): Story
     })),
     edges: graph.edges.map((e) => ({
       from: e.from,
-      to: e.to
+      to: e.to,
+      ...(e.rationale !== undefined ? { rationale: e.rationale } : {}),
+      ...(e.dependencyKind !== undefined ? { dependencyKind: e.dependencyKind } : {}),
+      ...(e.producedArtifactOrContract !== undefined
+        ? { producedArtifactOrContract: e.producedArtifactOrContract }
+        : {})
     })),
     executionOrder: [...graph.executionOrder],
     isAcyclic: graph.isAcyclic,
@@ -416,7 +428,20 @@ export function mapStoryDependencyGraphToDto(graph: StoryDependencyGraph): Story
       errors: [...graph.validation.errors],
       missingNodeIds: [...graph.validation.missingNodeIds],
       selfDependencies: [...graph.validation.selfDependencies],
-      cycles: graph.validation.cycles.map((c) => [...c])
+      cycles: graph.validation.cycles.map((c) => [...c]),
+      ...(graph.validation.nonExecutableNodeIds !== undefined
+        ? { nonExecutableNodeIds: [...graph.validation.nonExecutableNodeIds] }
+        : {}),
+      ...(graph.validation.missingRationaleEdges !== undefined
+        ? {
+            missingRationaleEdges: [...graph.validation.missingRationaleEdges]
+          }
+        : {}),
+      ...(graph.validation.artificialChainingEdges !== undefined
+        ? {
+            artificialChainingEdges: [...graph.validation.artificialChainingEdges]
+          }
+        : {})
     },
     createdAt: graph.createdAt
   };
diff --git a/apps/orchestrator/src/http/errorMapper.ts b/apps/orchestrator/src/http/errorMapper.ts
index 388e0c2..2ec4e8a 100644
--- a/apps/orchestrator/src/http/errorMapper.ts
+++ b/apps/orchestrator/src/http/errorMapper.ts
@@ -115,7 +115,10 @@ import {
   ArchitecturePolicyImmutabilityError,
   ArchitecturePolicyCompatibilityError,
   ArchitecturePolicyConflictError,
-  StaleArchitecturePolicyExceptionError
+  StaleArchitecturePolicyExceptionError,
+  NonExecutableStoryDependencyError,
+  MissingStoryDependencyRationaleError,
+  StoryInvariantViolationError
 } from '@solutions-studio/domain';
 import {
   BusinessGoalNotFoundError,
@@ -723,6 +726,20 @@ export function mapErrorToResponse(error: unknown): MappedErrorResponse {
     };
   }
 
+  if (
+    error instanceof NonExecutableStoryDependencyError ||
+    error instanceof MissingStoryDependencyRationaleError ||
+    error instanceof StoryInvariantViolationError
+  ) {
+    return {
+      statusCode: 422,
+      body: {
+        code: 'VALIDATION_ERROR',
+        message: error.message
+      }
+    };
+  }
+
   if (error instanceof StoryProvenanceValidationError) {
     return {
       statusCode: 400,
diff --git a/apps/orchestrator/src/http/routes/stories.ts b/apps/orchestrator/src/http/routes/stories.ts
index 4d47699..134f67c 100644
--- a/apps/orchestrator/src/http/routes/stories.ts
+++ b/apps/orchestrator/src/http/routes/stories.ts
@@ -7,13 +7,21 @@ import {
   StoryReadinessPolicyDtoSchema,
   StoryReadinessReportDtoSchema,
   ListStoryReadinessReportsResponseDtoSchema,
-  UpdateStoryDependenciesRequestDtoSchema
+  UpdateStoryDependenciesRequestDtoSchema,
+  UpdateStoryRequestDtoSchema,
+  StoryRevisionSnapshotDtoSchema
 } from '@solutions-studio/contracts';
+import {
+  createStoryId,
+  type StoryNarrative,
+  type StoryRichSpecification
+} from '@solutions-studio/domain';
 import type { IRequirementsRepository } from '../../application/ports/persistence/IRequirementsRepository.js';
 import type { GenerateStoriesProjectionUseCase } from '../../application/use-cases/GenerateStoriesProjectionUseCase.js';
 import type { GetStoriesUseCase } from '../../application/use-cases/GetStoriesUseCase.js';
 import type { EvaluateStoryReadinessUseCase } from '../../application/use-cases/EvaluateStoryReadinessUseCase.js';
 import type { UpdateStoryDependenciesUseCase } from '../../application/use-cases/UpdateStoryDependenciesUseCase.js';
+import type { UpdateStoryUseCase } from '../../application/use-cases/UpdateStoryUseCase.js';
 import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
 import { AuthenticationError } from '../../application/ports/identity/IdentityErrors.js';
 import { UnknownStoryError } from '../../application/use-cases/StoryProjectionErrors.js';
@@ -25,6 +33,7 @@ export interface StoriesRoutesOptions {
   readonly getStoriesUseCase: GetStoriesUseCase;
   readonly evaluateStoryReadinessUseCase?: EvaluateStoryReadinessUseCase;
   readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase?: UpdateStoryUseCase;
   readonly authorizer?: IAuthorizationPolicy;
   readonly repository?: IRequirementsRepository;
 }
@@ -235,10 +244,94 @@ export const storiesRoutes: FastifyPluginAsync<StoriesRoutesOptions> = async (ap
         const updated = await updateStoryDependenciesUseCase.execute({
           storyId: request.params.storyId,
           dependencies: request.body.dependencies,
+          prerequisiteLinks: request.body.prerequisiteLinks as Parameters<
+            UpdateStoryDependenciesUseCase['execute']
+          >[0]['prerequisiteLinks'],
+          expectedVersion: request.body.expectedVersion,
+          editRationale: request.body.editRationale,
+          editedBy: request.actor?.id,
+          scope
+        });
+        return reply.status(200).send(mapStoryRecordToDto(updated));
+      }
+    );
+  }
+
+  if (options.updateStoryUseCase) {
+    const updateStoryUseCase = options.updateStoryUseCase;
+    app.put<{
+      Params: z.infer<typeof storyParamsSchema>;
+      Body: z.infer<typeof UpdateStoryRequestDtoSchema>;
+    }>(
+      '/api/stories/:storyId',
+      {
+        schema: {
+          params: storyParamsSchema,
+          body: UpdateStoryRequestDtoSchema,
+          response: {
+            200: StoryDtoSchema
+          }
+        }
+      },
+      async (request, reply) => {
+        if (options.authorizer) {
+          if (!request.actor) {
+            throw new AuthenticationError('Unauthenticated request', { reason: 'NO_ACTOR' });
+          }
+          options.authorizer.authorize(request.actor, 'projection:generate');
+        }
+
+        const scope = await resolveInitiativeRequestScope(request, options.repository, 'mutate');
+        const updated = await updateStoryUseCase.execute({
+          storyId: request.params.storyId,
+          title: request.body.title,
+          narrative: request.body.narrative as StoryNarrative | undefined,
+          acceptanceCriteria: request.body.acceptanceCriteria,
+          gherkinText: request.body.gherkinText,
+          richSpecification: request.body.richSpecification as StoryRichSpecification | undefined,
+          dependencies: request.body.dependencies,
+          expectedVersion: request.body.expectedVersion,
+          editRationale: request.body.editRationale,
+          editedBy: request.actor?.id,
           scope
         });
         return reply.status(200).send(mapStoryRecordToDto(updated));
       }
     );
   }
+
+  app.get<{
+    Params: z.infer<typeof storyParamsSchema>;
+  }>(
+    '/api/stories/:storyId/revisions',
+    {
+      schema: {
+        params: storyParamsSchema,
+        response: {
+          200: z.array(StoryRevisionSnapshotDtoSchema)
+        }
+      }
+    },
+    async (request, reply) => {
+      if (!options.repository?.listStoryRevisions) {
+        return reply.status(200).send([]);
+      }
+      const scope = await resolveInitiativeRequestScope(request, options.repository, 'read');
+      const revisions = await options.repository.listStoryRevisions(
+        createStoryId(request.params.storyId),
+        scope
+      );
+      return reply.status(200).send(
+        revisions.map((r) => ({
+          id: r.id,
+          storyId: r.storyId,
+          version: r.version,
+          normativeContentHash: r.normativeContentHash,
+          editedBy: r.editedBy,
+          editRationale: r.editRationale,
+          createdAt: r.createdAt
+        }))
+      );
+    }
+  );
 };
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index 71a8923..e71a466 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -26,6 +26,7 @@ import type { EvaluateStoryReadinessUseCase } from '../application/use-cases/Eva
 import type { ComputeRequirementCoverageUseCase } from '../application/use-cases/ComputeRequirementCoverageUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from '../application/use-cases/BuildStoryDependencyGraphUseCase.js';
 import type { UpdateStoryDependenciesUseCase } from '../application/use-cases/UpdateStoryDependenciesUseCase.js';
+import type { UpdateStoryUseCase } from '../application/use-cases/UpdateStoryUseCase.js';
 import type { GetEngineeringHandoffBundleUseCase } from '../application/use-cases/GetEngineeringHandoffBundleUseCase.js';
 import type { IRequirementsRepository } from '../application/ports/persistence/IRequirementsRepository.js';
 import type { IAuthenticator } from '../application/ports/identity/IAuthenticator.js';
@@ -306,6 +307,7 @@ export interface OrchestratorServerDependencies {
   readonly computeRequirementCoverageUseCase?: ComputeRequirementCoverageUseCase;
   readonly buildStoryDependencyGraphUseCase?: BuildStoryDependencyGraphUseCase;
   readonly updateStoryDependenciesUseCase?: UpdateStoryDependenciesUseCase;
+  readonly updateStoryUseCase?: UpdateStoryUseCase;
   readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
   readonly recordValidationRunUseCase?: RecordValidationRunUseCase;
   readonly approveCandidateUseCase?: ApproveCandidateUseCase;
@@ -951,6 +953,7 @@ export function buildServer(
       getStoriesUseCase: deps.getStoriesUseCase,
       evaluateStoryReadinessUseCase: deps.evaluateStoryReadinessUseCase,
       updateStoryDependenciesUseCase: deps.updateStoryDependenciesUseCase,
+      updateStoryUseCase: deps.updateStoryUseCase,
       authorizer: deps.authorizer,
       repository: deps.repository
     });
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
index f8158d4..e5a8128 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
@@ -59,6 +59,7 @@ export const BACKUP_TABLES = [
   'engineering_decisions',
   'projections',
   'stories',
+  'story_revisions',
   'backlog_export_mappings',
   'backlog_export_history',
   'evaluation_runs',
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index 6fe6745..5b3a33d 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -202,6 +202,7 @@ export class RestoreService {
         DELETE FROM governance_approvals;
         DELETE FROM validation_runs;
         DELETE FROM evaluation_runs;
+        DELETE FROM story_revisions;
         DELETE FROM stories;
         DELETE FROM projections;
         DELETE FROM engineering_decisions;
@@ -1178,8 +1179,9 @@ export class RestoreService {
           `INSERT INTO stories (
              id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
              policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
-             metadata, created_at, dependencies, version, product_id, initiative_id
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
+             metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
+             product_id, initiative_id
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);`,
           [
             row.id,
             row.baseline_id,
@@ -1195,6 +1197,30 @@ export class RestoreService {
             row.created_at,
             jsonCol(row.dependencies),
             row.version ?? 1,
+            jsonCol(row.rich_specification),
+            row.normative_content_hash ?? null,
+            row.product_id ?? LEGACY_PRODUCT_ID,
+            row.initiative_id ?? LEGACY_INITIATIVE_ID
+          ]
+        );
+      }
+
+      // 13b. story_revisions
+      for (const row of await loadRows('story_revisions')) {
+        await tx.query(
+          `INSERT INTO story_revisions (
+             id, story_id, version, normative_content_hash, payload_json,
+             edited_by, edit_rationale, created_at, product_id, initiative_id
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);`,
+          [
+            row.id,
+            row.story_id,
+            row.version,
+            row.normative_content_hash ?? null,
+            jsonCol(row.payload_json),
+            row.edited_by ?? null,
+            row.edit_rationale ?? null,
+            row.created_at,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID
           ]
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
index 43f2377..d22cc96 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
@@ -1416,4 +1416,30 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
       return input.updatedRevision;
     });
   }
+
+  async invalidateCandidateApproval(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly staleReason: string;
+    readonly now: Instant;
+  }): Promise<EpicCompilationCandidate | undefined> {
+    return this.withMutex(async () => {
+      const current = await this.getCandidate(input.candidateId, input.productId);
+      if (!current) {
+        return undefined;
+      }
+      if (current.approvalStatus !== 'approved') {
+        return current;
+      }
+      const next: EpicCompilationCandidate = Object.freeze({
+        ...current,
+        approvalStatus: 'stale',
+        approvalStaleReason: input.staleReason,
+        updatedAt: input.now,
+        version: current.version + 1
+      });
+      await writeJsonAtomic(this.candidatePath(next.id), next);
+      return next;
+    });
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
index 82c666d..458ec01 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
@@ -33,6 +33,7 @@ import {
   type FindingId,
   type RequirementsBaselineId,
   type StoryId,
+  type PromotedStorySnapshot,
   type SourceRevision,
   type RequirementRevision,
   type CandidateFinding,
@@ -163,6 +164,7 @@ import {
   type RequirementReconciliationRecord,
   type ProjectionRecord,
   type StoryRecord,
+  type StoryRevisionRecord,
   type PromoteStorySetAtomicInput,
   type PromoteStorySetAtomicResult,
   type ScopedBinaryObjectRecord,
@@ -4051,6 +4053,7 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
       const snapshots = new Map<string, string | null>();
       const createdPaths: string[] = [];
       const promotedStoryIds: StoryId[] = [];
+      const promotedStorySnapshots: PromotedStorySnapshot[] = [];
       let createdCount = 0;
       let updatedCount = 0;
       let noopCount = 0;
@@ -4083,6 +4086,15 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
 
           promotedStoryIds.push(story.id);
           if (mode === 'noop') {
+            const existingStory = await this.getStory(story.id, storyScope);
+            promotedStorySnapshots.push(
+              Object.freeze({
+                storyId: story.id,
+                version: existingStory?.version ?? story.version ?? 1,
+                normativeContentHash:
+                  existingStory?.normativeContentHash ?? story.normativeContentHash ?? ''
+              })
+            );
             noopCount++;
             continue;
           }
@@ -4123,6 +4135,13 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
               scope: storyScope
             });
             createdPaths.push(storyPath);
+            promotedStorySnapshots.push(
+              Object.freeze({
+                storyId: story.id,
+                version: 1,
+                normativeContentHash: story.normativeContentHash ?? ''
+              })
+            );
             createdCount++;
           } else {
             const existingStory = await this.getStory(story.id, storyScope);
@@ -4160,17 +4179,26 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
               version: (existingProj.version ?? 1) + 1,
               scope: projScope
             });
+            const nextStoryVersion = (existingStory.version ?? 1) + 1;
             await writeJsonAtomic(storyPath, {
               ...story,
-              version: (existingStory.version ?? 1) + 1,
+              version: nextStoryVersion,
               scope: storyScope
             });
+            promotedStorySnapshots.push(
+              Object.freeze({
+                storyId: story.id,
+                version: nextStoryVersion,
+                normativeContentHash: story.normativeContentHash ?? ''
+              })
+            );
             updatedCount++;
           }
         }
 
         return {
           promotedStoryIds,
+          promotedStorySnapshots: Object.freeze(promotedStorySnapshots),
           createdCount,
           updatedCount,
           noopCount
@@ -4223,10 +4251,47 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
       ),
       acceptanceCriteria: Object.freeze(record.acceptanceCriteria),
       dependencies: record.dependencies ? Object.freeze(record.dependencies) : undefined,
+      ...(record.richSpecification
+        ? { richSpecification: Object.freeze(record.richSpecification) }
+        : {}),
+      ...(record.normativeContentHash ? { normativeContentHash: record.normativeContentHash } : {}),
       scope: recordScope
     });
   }
 
+  async saveStoryRevision(revision: StoryRevisionRecord): Promise<void> {
+    assertSafeIdentifier(revision.storyId, 'storyId');
+    const effectiveScope = resolveEffectiveInitiativeScope(revision.scope);
+    const filePath = resolveStorePath(this.baseDir, 'story_revisions', `${revision.storyId}.json`);
+    const existing = (await readJson<StoryRevisionRecord[]>(filePath)) ?? [];
+    const alreadyExists = existing.some(
+      (r) =>
+        r.version === revision.version &&
+        isInitiativeScopeMatch(r.scope ?? LEGACY_INITIATIVE_SCOPE, effectiveScope)
+    );
+    if (alreadyExists) {
+      return;
+    }
+    const next = [...existing, { ...revision, scope: effectiveScope }];
+    await writeJsonAtomic(filePath, next);
+  }
+
+  async listStoryRevisions(
+    storyId: StoryId,
+    scope?: InitiativeScope
+  ): Promise<readonly StoryRevisionRecord[]> {
+    assertSafeIdentifier(storyId, 'storyId');
+    const queryScope = resolveEffectiveInitiativeScope(scope);
+    const filePath = resolveStorePath(this.baseDir, 'story_revisions', `${storyId}.json`);
+    const existing = (await readJson<StoryRevisionRecord[]>(filePath)) ?? [];
+    return Object.freeze(
+      existing
+        .filter((r) => isInitiativeScopeMatch(r.scope ?? LEGACY_INITIATIVE_SCOPE, queryScope))
+        .sort((a, b) => b.version - a.version)
+        .map((r) => Object.freeze({ ...r, snapshot: Object.freeze(r.snapshot) }))
+    );
+  }
+
   async listStories(
     baselineId?: RequirementsBaselineId,
     scope?: InitiativeScope
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
index 8e5edfb..a8de129 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
@@ -2167,4 +2167,35 @@ export class PostgresEpicCompilationRepository implements IEpicCompilationReposi
       return input.updatedRevision;
     });
   }
+
+  async invalidateCandidateApproval(input: {
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly productId: ProductId;
+    readonly staleReason: string;
+    readonly now: Instant;
+  }): Promise<EpicCompilationCandidate | undefined> {
+    return this.db.transaction(async (client) => {
+      const res = await client.query<PayloadRow>(
+        `SELECT payload_json FROM epic_compilation_candidates
+         WHERE id = $1 AND product_id = $2
+         FOR UPDATE`,
+        [input.candidateId, input.productId]
+      );
+      if (res.rows.length === 0) {
+        return undefined;
+      }
+      const current = parsePayload<EpicCompilationCandidate>(res.rows[0].payload_json);
+      if (current.approvalStatus !== 'approved') {
+        return current;
+      }
+      const next: EpicCompilationCandidate = Object.freeze({
+        ...current,
+        approvalStatus: 'stale',
+        approvalStaleReason: input.staleReason,
+        updatedAt: input.now,
+        version: current.version + 1
+      });
+      return this.updateCandidateRow(client, next);
+    });
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
index ff5b358..60c40f3 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
@@ -30,6 +30,8 @@ import {
   type FindingId,
   type RequirementsBaselineId,
   type StoryId,
+  type StoryRichSpecification,
+  type PromotedStorySnapshot,
   type SourceRevision,
   type RequirementRevision,
   type CandidateFinding,
@@ -202,6 +204,7 @@ import {
   type RequirementReconciliationRecord,
   type ProjectionRecord,
   type StoryRecord,
+  type StoryRevisionRecord,
   type PromoteStorySetAtomicInput,
   type PromoteStorySetAtomicResult,
   type ScopedBinaryObjectRecord,
@@ -5246,8 +5249,9 @@ export class PostgresRequirementsRepository
         `INSERT INTO stories (
            id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
            policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
-           metadata, created_at, dependencies, version, product_id, initiative_id
-         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15);`,
+           metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
+           product_id, initiative_id
+         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15, $16, $17);`,
         [
           story.id,
           story.baselineId,
@@ -5264,6 +5268,8 @@ export class PostgresRequirementsRepository
           JSON.stringify(story.metadata),
           story.createdAt,
           story.dependencies ? JSON.stringify(story.dependencies) : null,
+          story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+          story.normativeContentHash ?? null,
           scope.productId,
           scope.initiativeId
         ]
@@ -5295,14 +5301,16 @@ export class PostgresRequirementsRepository
            SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-               metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-           WHERE id = $12 AND product_id = $13 AND initiative_id = $14 AND version = $15;`
+               metadata = $10, dependencies = $11, rich_specification = $12,
+               normative_content_hash = $13, version = version + 1, updated_at = NOW()
+           WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17;`
         : `UPDATE stories
            SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-               metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-           WHERE id = $12 AND product_id = $13 AND initiative_id = $14;`;
+               metadata = $10, dependencies = $11, rich_specification = $12,
+               normative_content_hash = $13, version = version + 1, updated_at = NOW()
+           WHERE id = $14 AND product_id = $15 AND initiative_id = $16;`;
 
     const params: unknown[] = [
       story.baselineId,
@@ -5316,6 +5324,8 @@ export class PostgresRequirementsRepository
       story.gherkinText,
       JSON.stringify(story.metadata),
       story.dependencies ? JSON.stringify(story.dependencies) : null,
+      story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+      story.normativeContentHash ?? null,
       story.id,
       scope.productId,
       scope.initiativeId
@@ -5415,14 +5425,16 @@ export class PostgresRequirementsRepository
              SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                  requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                  scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                 metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-             WHERE id = $12 AND product_id = $13 AND initiative_id = $14 AND version = $15;`
+                 metadata = $10, dependencies = $11, rich_specification = $12,
+                 normative_content_hash = $13, version = version + 1, updated_at = NOW()
+             WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17;`
           : `UPDATE stories
              SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                  requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                  scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                 metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-             WHERE id = $12 AND product_id = $13 AND initiative_id = $14;`;
+                 metadata = $10, dependencies = $11, rich_specification = $12,
+                 normative_content_hash = $13, version = version + 1, updated_at = NOW()
+             WHERE id = $14 AND product_id = $15 AND initiative_id = $16;`;
 
       const storyParams: unknown[] = [
         story.baselineId,
@@ -5438,6 +5450,8 @@ export class PostgresRequirementsRepository
         story.gherkinText,
         JSON.stringify(story.metadata),
         story.dependencies ? JSON.stringify(story.dependencies) : null,
+        story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+        story.normativeContentHash ?? null,
         story.id,
         storyScope.productId,
         storyScope.initiativeId
@@ -5469,6 +5483,7 @@ export class PostgresRequirementsRepository
       params.baselineId,
       async () => {
         const promotedStoryIds: StoryId[] = [];
+        const promotedStorySnapshots: PromotedStorySnapshot[] = [];
         const pendingBlobs: { readonly blobKey: string; readonly content: string }[] = [];
         let createdCount = 0;
         let updatedCount = 0;
@@ -5497,6 +5512,15 @@ export class PostgresRequirementsRepository
 
             promotedStoryIds.push(story.id);
             if (mode === 'noop') {
+              const existing = await this.getStory(story.id, storyScope, tx);
+              promotedStorySnapshots.push(
+                Object.freeze({
+                  storyId: story.id,
+                  version: existing?.version ?? story.version ?? 1,
+                  normativeContentHash:
+                    existing?.normativeContentHash ?? story.normativeContentHash ?? ''
+                })
+              );
               noopCount++;
               continue;
             }
@@ -5534,8 +5558,9 @@ export class PostgresRequirementsRepository
                 `INSERT INTO stories (
                    id, baseline_id, projection_id, title, narrative, requirement_revision_ids,
                    policy_constraint_revision_ids, scenarios, acceptance_criteria, gherkin_text,
-                   metadata, created_at, dependencies, version, product_id, initiative_id
-                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15);`,
+                   metadata, created_at, dependencies, version, rich_specification, normative_content_hash,
+                   product_id, initiative_id
+                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14, $15, $16, $17);`,
                 [
                   story.id,
                   story.baselineId,
@@ -5552,10 +5577,19 @@ export class PostgresRequirementsRepository
                   JSON.stringify(story.metadata),
                   story.createdAt,
                   story.dependencies ? JSON.stringify(story.dependencies) : null,
+                  story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+                  story.normativeContentHash ?? null,
                   storyScope.productId,
                   storyScope.initiativeId
                 ]
               );
+              promotedStorySnapshots.push(
+                Object.freeze({
+                  storyId: story.id,
+                  version: 1,
+                  normativeContentHash: story.normativeContentHash ?? ''
+                })
+              );
               createdCount++;
             } else {
               const expProjVer = item.expectedProjectionVersion ?? projection.version;
@@ -5603,14 +5637,18 @@ export class PostgresRequirementsRepository
                      SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                          requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                          scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                         metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-                     WHERE id = $12 AND product_id = $13 AND initiative_id = $14 AND version = $15;`
+                         metadata = $10, dependencies = $11, rich_specification = $12,
+                         normative_content_hash = $13, version = version + 1, updated_at = NOW()
+                     WHERE id = $14 AND product_id = $15 AND initiative_id = $16 AND version = $17
+                     RETURNING version;`
                   : `UPDATE stories
                      SET baseline_id = $1, projection_id = $2, title = $3, narrative = $4,
                          requirement_revision_ids = $5, policy_constraint_revision_ids = $6,
                          scenarios = $7, acceptance_criteria = $8, gherkin_text = $9,
-                         metadata = $10, dependencies = $11, version = version + 1, updated_at = NOW()
-                     WHERE id = $12 AND product_id = $13 AND initiative_id = $14;`;
+                         metadata = $10, dependencies = $11, rich_specification = $12,
+                         normative_content_hash = $13, version = version + 1, updated_at = NOW()
+                     WHERE id = $14 AND product_id = $15 AND initiative_id = $16
+                     RETURNING version;`;
               const storyParams: unknown[] = [
                 story.baselineId,
                 story.projectionId,
@@ -5625,17 +5663,26 @@ export class PostgresRequirementsRepository
                 story.gherkinText,
                 JSON.stringify(story.metadata),
                 story.dependencies ? JSON.stringify(story.dependencies) : null,
+                story.richSpecification ? JSON.stringify(story.richSpecification) : null,
+                story.normativeContentHash ?? null,
                 story.id,
                 storyScope.productId,
                 storyScope.initiativeId
               ];
               if (expStoryVer !== undefined) storyParams.push(expStoryVer);
-              const storyRes = await tx.query(storyQuery, storyParams);
+              const storyRes = await tx.query<{ version: number }>(storyQuery, storyParams);
               if (storyRes.rowCount === 0) {
                 throw new OptimisticConcurrencyConflictError(
                   `Concurrency conflict updating story '${story.id}' during atomic promotion`
                 );
               }
+              promotedStorySnapshots.push(
+                Object.freeze({
+                  storyId: story.id,
+                  version: storyRes.rows[0]?.version ?? (expStoryVer ?? 1) + 1,
+                  normativeContentHash: story.normativeContentHash ?? ''
+                })
+              );
               updatedCount++;
             }
           }
@@ -5649,6 +5696,7 @@ export class PostgresRequirementsRepository
 
         return {
           promotedStoryIds,
+          promotedStorySnapshots: Object.freeze(promotedStorySnapshots),
           createdCount,
           updatedCount,
           noopCount
@@ -5680,6 +5728,8 @@ export class PostgresRequirementsRepository
       created_at: string | Date;
       dependencies?: string | string[] | null;
       version?: number | null;
+      rich_specification?: string | StoryRichSpecification | null;
+      normative_content_hash?: string | null;
       product_id: string;
       initiative_id: string;
     }>(`SELECT * FROM stories WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`, [
@@ -5715,6 +5765,11 @@ export class PostgresRequirementsRepository
         ? JSON.parse(row.dependencies)
         : row.dependencies
       : undefined;
+    const richSpecification = row.rich_specification
+      ? ((typeof row.rich_specification === 'string'
+          ? JSON.parse(row.rich_specification)
+          : row.rich_specification) as StoryRichSpecification)
+      : undefined;
 
     return Object.freeze({
       id: createStoryId(row.id),
@@ -5757,10 +5812,88 @@ export class PostgresRequirementsRepository
       dependencies: rawDeps
         ? Object.freeze((rawDeps as string[]).map((d) => createStoryId(d)))
         : undefined,
+      ...(richSpecification ? { richSpecification: Object.freeze(richSpecification) } : {}),
+      ...(row.normative_content_hash ? { normativeContentHash: row.normative_content_hash } : {}),
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
 
+  async saveStoryRevision(
+    revision: StoryRevisionRecord,
+    executor: ISqlDatabaseClient = this.activeDb
+  ): Promise<void> {
+    assertSafeIdentifier(revision.storyId, 'storyId');
+    const scope = resolveEffectiveInitiativeScope(revision.scope);
+    await executor.query(
+      `INSERT INTO story_revisions (
+         id, story_id, version, normative_content_hash, payload_json,
+         edited_by, edit_rationale, created_at, product_id, initiative_id
+       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
+       ON CONFLICT (story_id, version, product_id, initiative_id) DO NOTHING;`,
+      [
+        revision.id,
+        revision.storyId,
+        revision.version,
+        revision.normativeContentHash ?? null,
+        JSON.stringify(revision.snapshot),
+        revision.editedBy ?? null,
+        revision.editRationale ?? null,
+        revision.createdAt,
+        scope.productId,
+        scope.initiativeId
+      ]
+    );
+  }
+
+  async listStoryRevisions(
+    storyId: StoryId,
+    scope?: InitiativeScope,
+    executor: ISqlDatabaseClient = this.activeDb
+  ): Promise<readonly StoryRevisionRecord[]> {
+    assertSafeIdentifier(storyId, 'storyId');
+    const effectiveScope = resolveEffectiveInitiativeScope(scope);
+    const res = await executor.query<{
+      id: string;
+      story_id: string;
+      version: number;
+      normative_content_hash: string | null;
+      payload_json: string | StoryRecord;
+      edited_by: string | null;
+      edit_rationale: string | null;
+      created_at: string | Date;
+      product_id: string;
+      initiative_id: string;
+    }>(
+      `SELECT * FROM story_revisions
+       WHERE story_id = $1 AND product_id = $2 AND initiative_id = $3
+       ORDER BY version DESC;`,
+      [storyId, effectiveScope.productId, effectiveScope.initiativeId]
+    );
+    return Object.freeze(
+      res.rows.map((row) => {
+        const snapshot =
+          typeof row.payload_json === 'string'
+            ? (JSON.parse(row.payload_json) as StoryRecord)
+            : row.payload_json;
+        return Object.freeze({
+          id: row.id,
+          storyId: createStoryId(row.story_id),
+          version: row.version,
+          ...(row.normative_content_hash
+            ? { normativeContentHash: row.normative_content_hash }
+            : {}),
+          snapshot: Object.freeze(snapshot),
+          ...(row.edited_by ? { editedBy: createActorId(row.edited_by) } : {}),
+          ...(row.edit_rationale ? { editRationale: row.edit_rationale } : {}),
+          createdAt: createInstant(
+            row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
+          ),
+          scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
+        });
+      })
+    );
+  }
+
   async listStories(
     baselineId?: RequirementsBaselineId,
     scope?: InitiativeScope,
diff --git a/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts b/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts
index c2e068d..23b3f09 100644
--- a/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts
+++ b/apps/orchestrator/src/infrastructure/validation/GherkinValidatorAdapter.ts
@@ -1,5 +1,6 @@
 import type {
   IGherkinValidatorGateway,
+  GherkinValidationOptions,
   GherkinValidationResult,
   GherkinValidationErrorDetails,
   ParsedGherkinDocument,
@@ -7,9 +8,24 @@ import type {
 } from '../../application/ports/validation/IGherkinValidatorGateway.js';
 
 const STEP_KEYWORDS = ['Given', 'When', 'Then', 'And', 'But'] as const;
+const SCENARIO_CATEGORY_TAGS = new Set([
+  'behavioral',
+  'negative',
+  'auth',
+  'error',
+  'architecture',
+  'visual',
+  'a11y',
+  'responsive'
+]);
+const PLACEHOLDER_THEN_PATTERN =
+  /^(?:todo|tbd|placeholder|ac\d+|works?\s+as\s+expected|handles?\s+errors?\s+appropriately|meets?\s+requirements?|implement\s+feature)$/i;
 
 export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
-  async validate(gherkinText: string): Promise<GherkinValidationResult> {
+  async validate(
+    gherkinText: string,
+    options?: GherkinValidationOptions
+  ): Promise<GherkinValidationResult> {
     const raw = this.stripMarkdownFences(gherkinText).trim();
     if (!raw) {
       return {
@@ -28,9 +44,14 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
     const narrativeLines: string[] = [];
 
     let declaredBaselineId: string | undefined;
+    let declaredArchitecturePolicyRef: string | undefined;
+    let declaredArchitectureFoundationRef: string | undefined;
+    let declaredVisualContractRef: string | undefined;
+    let declaredScreenRef: string | undefined;
     const declaredStoryReqIds = new Set<string>();
     const declaredStoryPolIds = new Set<string>();
     const declaredStoryDependencies = new Set<string>();
+    const declaredStoryDependencyRationales: { storyId: string; rationale?: string }[] = [];
 
     const scenarios: ParsedGherkinScenario[] = [];
 
@@ -54,9 +75,35 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
             line: currentScenarioLine
           });
         }
+        if (options?.strictRichAc) {
+          const hasThen = currentScenarioSteps.some((s) => s.keyword === 'Then');
+          if (!hasThen) {
+            errors.push({
+              message: `Scenario '${currentScenarioTitle}' must include a 'Then' outcome in strict mode.`,
+              line: currentScenarioLine
+            });
+          }
+          for (const st of currentScenarioSteps) {
+            if (st.keyword === 'Then' && PLACEHOLDER_THEN_PATTERN.test(st.text.trim())) {
+              errors.push({
+                message: `Scenario '${currentScenarioTitle}' has a placeholder 'Then' assertion: '${st.text}'.`,
+                line: st.line
+              });
+            }
+          }
+        }
+        const categories = currentScenarioTags
+          .map((t) => t.replace(/^@/, '').toLowerCase())
+          .filter((t) => SCENARIO_CATEGORY_TAGS.has(t));
         scenarios.push({
           title: currentScenarioTitle,
           tags: Object.freeze([...currentScenarioTags]),
+          ...(categories.length > 0
+            ? {
+                categories: Object.freeze(categories),
+                scenarioKind: categories[0]
+              }
+            : {}),
           steps: Object.freeze(
             currentScenarioSteps.map((s) => ({ keyword: s.keyword, text: s.text, line: s.line }))
           ),
@@ -116,9 +163,21 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
         }
       }
 
-      // story dependencies
+      // story dependencies (including optional rationale: STORY-1 (rationale: ...))
+      const depWithRationaleMatches = text.matchAll(
+        /(?:#\s*@depends-on|@depends-on)(?::)?\s*([A-Za-z0-9_-]+)\s*\(\s*rationale:\s*([^)]+)\)/gi
+      );
+      for (const m of depWithRationaleMatches) {
+        const depId = m[1].trim();
+        const rationale = m[2].trim();
+        declaredStoryDependencies.add(depId);
+        if (!declaredStoryDependencyRationales.some((d) => d.storyId === depId)) {
+          declaredStoryDependencyRationales.push({ storyId: depId, rationale });
+        }
+      }
+
       const depMatches = text.matchAll(
-        /(?:#\s*(?:@depends-on|@dependencies)|(?:@depends-on|@dependencies))(?::)?\s*([^\r\n@#]+)/gi
+        /(?:#\s*(?:@depends-on|@dependencies)|(?:@depends-on|@dependencies))(?::)?\s*([^\r\n@#()]+)/gi
       );
       for (const m of depMatches) {
         const cleaned = m[1].replace(/^[:\s]+/, '').trim();
@@ -128,8 +187,28 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
           .filter((s) => s.length > 0 && !s.startsWith('@') && !s.startsWith('#') && s !== ':');
         for (const id of ids) {
           declaredStoryDependencies.add(id);
+          if (!declaredStoryDependencyRationales.some((d) => d.storyId === id)) {
+            declaredStoryDependencyRationales.push({ storyId: id });
+          }
         }
       }
+
+      const archPolicyMatch = text.match(/#\s*@architecture-policy:\s*([^\r\n]+)/i);
+      if (archPolicyMatch && !declaredArchitecturePolicyRef) {
+        declaredArchitecturePolicyRef = archPolicyMatch[1].trim();
+      }
+      const archFoundationMatch = text.match(/#\s*@architecture-foundation:\s*([^\r\n]+)/i);
+      if (archFoundationMatch && !declaredArchitectureFoundationRef) {
+        declaredArchitectureFoundationRef = archFoundationMatch[1].trim();
+      }
+      const visualContractMatch = text.match(/#\s*@visual-contract:\s*([^\r\n]+)/i);
+      if (visualContractMatch && !declaredVisualContractRef) {
+        declaredVisualContractRef = visualContractMatch[1].trim();
+      }
+      const screenMatch = text.match(/#\s*@screen:\s*([^\r\n]+)/i);
+      if (screenMatch && !declaredScreenRef) {
+        declaredScreenRef = screenMatch[1].trim();
+      }
     };
 
     for (let i = 0; i < lines.length; i++) {
@@ -146,7 +225,7 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
       if (insideScenario && currentScenarioSteps.length > 0) {
         if (
           line.startsWith('@') ||
-          /^#\s*@(requirements|req|implements|policy-constraints|baseline|depends-on|dependencies)/i.test(
+          /^#\s*@(requirements|req|implements|policy-constraints|baseline|depends-on|dependencies|architecture-policy|architecture-foundation|visual-contract|screen)/i.test(
             line
           )
         ) {
@@ -298,6 +377,12 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
       });
     }
 
+    if (options?.strictRichAc && declaredStoryReqIds.size === 0) {
+      errors.push({
+        message: 'Gherkin document must declare @requirements provenance in strict mode.'
+      });
+    }
+
     if (errors.length > 0) {
       return {
         isValid: false,
@@ -356,6 +441,17 @@ export class GherkinValidatorAdapter implements IGherkinValidatorGateway {
         declaredStoryDependencies.size > 0
           ? Object.freeze([...declaredStoryDependencies])
           : undefined,
+      ...(declaredStoryDependencyRationales.length > 0
+        ? {
+            declaredStoryDependencyRationales: Object.freeze(
+              declaredStoryDependencyRationales.map((d) => Object.freeze(d))
+            )
+          }
+        : {}),
+      ...(declaredArchitecturePolicyRef ? { declaredArchitecturePolicyRef } : {}),
+      ...(declaredArchitectureFoundationRef ? { declaredArchitectureFoundationRef } : {}),
+      ...(declaredVisualContractRef ? { declaredVisualContractRef } : {}),
+      ...(declaredScreenRef ? { declaredScreenRef } : {}),
       scenarios: Object.freeze(scenarios)
     };
 
diff --git a/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts b/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts
index 7f40dac..b859eaf 100644
--- a/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts
+++ b/apps/orchestrator/test/unit/EvaluateStoryReadinessUseCase.test.ts
@@ -192,7 +192,7 @@ describe('EvaluateStoryReadinessUseCase', () => {
     expect(report.isReady).toBe(true);
     expect(report.status).toBe('implementation-ready');
     expect(report.failures).toHaveLength(0);
-    expect(report.passedRules).toHaveLength(10);
+    expect(report.passedRules).toHaveLength(14);
   });
 
   it('throws UnknownStoryError when story does not exist in repository', async () => {
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index 966087d..a906fcb 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(31);
+        expect(status.currentVersion).toBe(32);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(31);
+        expect(readyBody.database?.details?.currentMigration).toBe(32);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 849eb34..d17042a 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(31);
+    expect(statusAfter.currentVersion).toBe(32);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index 30473a7..ae4a89c 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(31);
+      expect(readyBody.database?.details?.currentMigration).toBe(32);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/epic/components/StorySetPanel.tsx b/apps/web/src/features/epic/components/StorySetPanel.tsx
index f827a61..22337d7 100644
--- a/apps/web/src/features/epic/components/StorySetPanel.tsx
+++ b/apps/web/src/features/epic/components/StorySetPanel.tsx
@@ -88,6 +88,11 @@ export function StorySetPanel({
                 {latestStorySet.coverageReport.assignedRequirementRevisionIds.length}/
                 {latestStorySet.coverageReport.inScopeRequirementRevisionIds.length})
               </span>
+              {latestStorySet.executionOrder && latestStorySet.executionOrder.length > 0 && (
+                <span data-testid="story-set-execution-order" className="font-mono">
+                  Order: {latestStorySet.executionOrder.join(' → ')}
+                </span>
+              )}
             </div>
           ) : (
             <p className="text-xs text-slate-500 mt-1">No story set compiled yet.</p>
@@ -213,6 +218,42 @@ export function StorySetPanel({
                       .join('; ')}
                   </div>
                 )}
+                {staged?.story?.richSpecification && (
+                  <div
+                    className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-600"
+                    data-testid={`story-rich-ac-${slice.storyId}`}
+                  >
+                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
+                      Behavioral AC: {staged.story.richSpecification.behavioralAc.length}
+                    </span>
+                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
+                      Negative Cases: {staged.story.richSpecification.negativeCases.length}
+                    </span>
+                    {staged.story.richSpecification.architectureAc && (
+                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
+                        Arch: {staged.story.richSpecification.architectureAc.policyRevisionId} (
+                        {
+                          staged.story.richSpecification.architectureAc.verificationCommandsOrTests
+                            .length
+                        }{' '}
+                        checks)
+                      </span>
+                    )}
+                    {staged.story.richSpecification.visualAc && (
+                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
+                        Visual: {staged.story.richSpecification.visualAc.screenTargets.length}{' '}
+                        screens ·{' '}
+                        {staged.story.richSpecification.visualAc.visualVerificationChecks.length}{' '}
+                        checks
+                      </span>
+                    )}
+                    {staged.normativeContentHash && (
+                      <span className="font-mono text-slate-400">
+                        hash:{staged.normativeContentHash.slice(0, 8)}
+                      </span>
+                    )}
+                  </div>
+                )}
               </div>
             );
           })}
diff --git a/apps/web/src/features/handoff/components/DependencyGraphSection.tsx b/apps/web/src/features/handoff/components/DependencyGraphSection.tsx
index b30d352..6c8431e 100644
--- a/apps/web/src/features/handoff/components/DependencyGraphSection.tsx
+++ b/apps/web/src/features/handoff/components/DependencyGraphSection.tsx
@@ -192,17 +192,29 @@ export function DependencyGraphSection({ graph }: DependencyGraphSectionProps) {
                 <div
                   key={i}
                   data-testid="graph-edge-item"
-                  className="flex items-center justify-between p-2.5 bg-gray-50 border border-gray-200 rounded-md text-xs font-mono"
+                  className="flex flex-col gap-1 p-2.5 bg-gray-50 border border-gray-200 rounded-md text-xs"
                 >
-                  <div className="flex items-center gap-2">
-                    <span className="text-gray-500 text-[10px]">Prereq:</span>
-                    <span className="font-bold text-gray-800">{edge.from}</span>
-                  </div>
-                  <span className="text-indigo-600 font-bold">➔</span>
-                  <div className="flex items-center gap-2">
-                    <span className="text-gray-500 text-[10px]">Dependent:</span>
-                    <span className="font-bold text-gray-800">{edge.to}</span>
+                  <div className="flex items-center justify-between font-mono">
+                    <div className="flex items-center gap-2">
+                      <span className="text-gray-500 text-[10px]">Prereq:</span>
+                      <span className="font-bold text-gray-800">{edge.from}</span>
+                    </div>
+                    <span className="text-indigo-600 font-bold">➔</span>
+                    <div className="flex items-center gap-2">
+                      <span className="text-gray-500 text-[10px]">Dependent:</span>
+                      <span className="font-bold text-gray-800">{edge.to}</span>
+                    </div>
                   </div>
+                  {edge.rationale && (
+                    <div className="text-[11px] text-gray-600 border-t border-gray-200/70 pt-1">
+                      {edge.dependencyKind && (
+                        <span className="font-medium text-gray-700 mr-1">
+                          [{edge.dependencyKind}]
+                        </span>
+                      )}
+                      {edge.rationale}
+                    </div>
+                  )}
                 </div>
               ))}
             </div>
diff --git a/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx b/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx
index c35ec6f..0cddba3 100644
--- a/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx
+++ b/apps/web/src/features/handoff/components/StoryReadinessBacklogSection.tsx
@@ -194,6 +194,19 @@ export function StoryReadinessBacklogSection({
                       <span className="font-mono text-xs font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">
                         {story.id}
                       </span>
+                      {story.version !== undefined && (
+                        <span className="font-mono text-[11px] text-gray-500 bg-gray-50 border border-gray-200 px-1.5 py-0.5 rounded">
+                          v{story.version}
+                        </span>
+                      )}
+                      {story.normativeContentHash && (
+                        <span
+                          className="font-mono text-[11px] text-gray-400"
+                          title={story.normativeContentHash}
+                        >
+                          #{story.normativeContentHash.slice(0, 8)}
+                        </span>
+                      )}
                       <h3 className="text-sm font-bold text-gray-900 truncate">{story.title}</h3>
                       <div
                         data-testid="story-readiness-badge"
@@ -523,6 +536,36 @@ export function StoryReadinessBacklogSection({
                 {/* Expanded Details: Gherkin Source & Historical Export Audit Trail */}
                 {isExpanded && (
                   <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
+                    {story.richSpecification && (
+                      <div
+                        data-testid={`story-rich-spec-details-${story.id}`}
+                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2"
+                      >
+                        <div>
+                          <span className="font-semibold text-gray-800">Objective:</span>{' '}
+                          <span className="text-gray-700">{story.richSpecification.objective}</span>
+                        </div>
+                        <div className="flex flex-wrap gap-2">
+                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
+                            Behavioral AC: {story.richSpecification.behavioralAc.length}
+                          </span>
+                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
+                            Negative Cases: {story.richSpecification.negativeCases.length}
+                          </span>
+                          {story.richSpecification.architectureAc && (
+                            <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-medium">
+                              Arch Policy: {story.richSpecification.architectureAc.policyRevisionId}
+                            </span>
+                          )}
+                          {story.richSpecification.visualAc && (
+                            <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">
+                              Visual Contract:{' '}
+                              {story.richSpecification.visualAc.visualIntentContractRevisionId}
+                            </span>
+                          )}
+                        </div>
+                      </div>
+                    )}
                     {/* Historical Export Audit Trail */}
                     {staleness?.history && staleness.history.length > 0 && (
                       <div data-testid={`story-export-history-${story.id}`} className="space-y-2">
diff --git a/packages/contracts/src/epic-compilation/dto.ts b/packages/contracts/src/epic-compilation/dto.ts
index 3d5a015..ba243c7 100644
--- a/packages/contracts/src/epic-compilation/dto.ts
+++ b/packages/contracts/src/epic-compilation/dto.ts
@@ -130,6 +130,7 @@ import type {
   UncoveredRequirementReportDtoSchema,
   SliceSplitDecisionDtoSchema,
   EpicDecompositionPlanDtoSchema,
+  PromotedStorySnapshotDtoSchema,
   StagedCompiledStoryDtoSchema,
   StorySetCoverageReportDtoSchema,
   StorySetValidationIssueDtoSchema,
@@ -405,6 +406,7 @@ export type EpicStorySliceSpecDto = z.infer<typeof EpicStorySliceSpecDtoSchema>;
 export type UncoveredRequirementReportDto = z.infer<typeof UncoveredRequirementReportDtoSchema>;
 export type SliceSplitDecisionDto = z.infer<typeof SliceSplitDecisionDtoSchema>;
 export type EpicDecompositionPlanDto = z.infer<typeof EpicDecompositionPlanDtoSchema>;
+export type PromotedStorySnapshotDto = z.infer<typeof PromotedStorySnapshotDtoSchema>;
 export type StagedCompiledStoryDto = z.infer<typeof StagedCompiledStoryDtoSchema>;
 export type StorySetCoverageReportDto = z.infer<typeof StorySetCoverageReportDtoSchema>;
 export type StorySetValidationIssueDto = z.infer<typeof StorySetValidationIssueDtoSchema>;
diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
index 9d9a39e..a4c5265 100644
--- a/packages/contracts/src/epic-compilation/schemas.ts
+++ b/packages/contracts/src/epic-compilation/schemas.ts
@@ -67,7 +67,11 @@ import {
   JobResultReferenceDtoSchema
 } from '../jobs/schemas.js';
 import { ConfirmedDesignObservationInputDtoSchema } from '../discovery/schemas.js';
-import { EvidenceReferenceDtoSchema, StoryDtoSchema } from '../requirements/schemas.js';
+import {
+  EvidenceReferenceDtoSchema,
+  StoryDtoSchema,
+  StoryPrerequisiteLinkDtoSchema
+} from '../requirements/schemas.js';
 import { DesignVisualInspectionDisclosureDtoSchema } from '../product/designArtifactSchemas.js';
 import { DesignEvidenceCitationDtoSchema } from '../product/repositorySnapshotSchemas.js';
 
@@ -2581,6 +2585,7 @@ export const EpicStorySliceSpecDtoSchema = z.object({
   requirementRevisionIds: z.array(NonEmptyIdSchema).min(1),
   prerequisiteSliceKeys: z.array(NonEmptyIdSchema),
   prerequisiteStoryIds: z.array(NonEmptyIdSchema),
+  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema).optional(),
   independentVerificationSummary: z.string().trim().min(1),
   architectureTraceability: StoryArchitectureTraceabilityDtoSchema.optional(),
   sharedDesignRefs: StorySharedDesignRefsDtoSchema.optional(),
@@ -2606,7 +2611,14 @@ export const EpicDecompositionPlanDtoSchema = z.object({
   slices: z.array(EpicStorySliceSpecDtoSchema),
   uncoveredRequirements: z.array(UncoveredRequirementReportDtoSchema),
   excludedOperatorSeedTaskIds: z.array(NonEmptyIdSchema),
-  splitDecisions: z.array(SliceSplitDecisionDtoSchema)
+  splitDecisions: z.array(SliceSplitDecisionDtoSchema),
+  executionOrder: z.array(NonEmptyIdSchema).optional()
+});
+
+export const PromotedStorySnapshotDtoSchema = z.object({
+  storyId: NonEmptyIdSchema,
+  version: z.number().int().positive(),
+  normativeContentHash: Sha256DtoSchema
 });
 
 export const StagedCompiledStoryDtoSchema = z.object({
@@ -2617,6 +2629,7 @@ export const StagedCompiledStoryDtoSchema = z.object({
   status: StagedStoryStatusSchema,
   story: StoryDtoSchema.optional(),
   contentHash: Sha256DtoSchema.optional(),
+  normativeContentHash: Sha256DtoSchema.optional(),
   provider: z.string().trim().min(1).optional(),
   model: z.string().trim().min(1).optional(),
   attemptCount: z.number().int().nonnegative(),
@@ -2678,6 +2691,8 @@ export const EpicStorySetRevisionDtoSchema = z.object({
   authorityClassification: StorySetAuthorityClassificationSchema,
   promotionStatus: StorySetPromotionStatusSchema,
   promotedStoryIds: z.array(NonEmptyIdSchema),
+  promotedStorySnapshots: z.array(PromotedStorySnapshotDtoSchema).optional(),
+  executionOrder: z.array(NonEmptyIdSchema).optional(),
   pinnedInputs: StorySetPinnedInputsDtoSchema,
   storySetInputDigest: Sha256DtoSchema,
   decompositionPlan: EpicDecompositionPlanDtoSchema,
diff --git a/packages/contracts/src/requirements/dto.ts b/packages/contracts/src/requirements/dto.ts
index fd72f2e..164b821 100644
--- a/packages/contracts/src/requirements/dto.ts
+++ b/packages/contracts/src/requirements/dto.ts
@@ -59,7 +59,22 @@ import type {
   GherkinStepKeywordSchema,
   GherkinStepDtoSchema,
   GherkinScenarioDtoSchema,
+  StoryPrerequisiteKindSchema,
+  StoryPrerequisiteLinkDtoSchema,
+  NormativeStoryRuleDtoSchema,
+  NormativeStoryNfrDtoSchema,
+  StorySharedContractRefDtoSchema,
+  BehavioralAcceptanceCriterionDtoSchema,
+  NegativeAcceptanceCaseDtoSchema,
+  StoryArchitectureAcceptanceCriteriaDtoSchema,
+  StoryVisualAssetRefDtoSchema,
+  StoryVisualScreenTargetDtoSchema,
+  StoryVisualVerificationCheckDtoSchema,
+  StoryVisualAcceptanceCriteriaDtoSchema,
+  StoryRichSpecificationDtoSchema,
   StoryDtoSchema,
+  UpdateStoryRequestDtoSchema,
+  StoryRevisionSnapshotDtoSchema,
   GenerateStoryRequestDtoSchema,
   ListStoriesResponseDtoSchema,
   StoryReadinessRuleIdSchema,
@@ -161,7 +176,28 @@ export type StoryNarrativeDto = z.infer<typeof StoryNarrativeDtoSchema>;
 export type GherkinStepKeywordDto = z.infer<typeof GherkinStepKeywordSchema>;
 export type GherkinStepDto = z.infer<typeof GherkinStepDtoSchema>;
 export type GherkinScenarioDto = z.infer<typeof GherkinScenarioDtoSchema>;
+export type StoryPrerequisiteKindDto = z.infer<typeof StoryPrerequisiteKindSchema>;
+export type StoryPrerequisiteLinkDto = z.infer<typeof StoryPrerequisiteLinkDtoSchema>;
+export type NormativeStoryRuleDto = z.infer<typeof NormativeStoryRuleDtoSchema>;
+export type NormativeStoryNfrDto = z.infer<typeof NormativeStoryNfrDtoSchema>;
+export type StorySharedContractRefDto = z.infer<typeof StorySharedContractRefDtoSchema>;
+export type BehavioralAcceptanceCriterionDto = z.infer<
+  typeof BehavioralAcceptanceCriterionDtoSchema
+>;
+export type NegativeAcceptanceCaseDto = z.infer<typeof NegativeAcceptanceCaseDtoSchema>;
+export type StoryArchitectureAcceptanceCriteriaDto = z.infer<
+  typeof StoryArchitectureAcceptanceCriteriaDtoSchema
+>;
+export type StoryVisualAssetRefDto = z.infer<typeof StoryVisualAssetRefDtoSchema>;
+export type StoryVisualScreenTargetDto = z.infer<typeof StoryVisualScreenTargetDtoSchema>;
+export type StoryVisualVerificationCheckDto = z.infer<typeof StoryVisualVerificationCheckDtoSchema>;
+export type StoryVisualAcceptanceCriteriaDto = z.infer<
+  typeof StoryVisualAcceptanceCriteriaDtoSchema
+>;
+export type StoryRichSpecificationDto = z.infer<typeof StoryRichSpecificationDtoSchema>;
 export type StoryDto = z.infer<typeof StoryDtoSchema>;
+export type UpdateStoryRequestDto = z.infer<typeof UpdateStoryRequestDtoSchema>;
+export type StoryRevisionSnapshotDto = z.infer<typeof StoryRevisionSnapshotDtoSchema>;
 export type GenerateStoryRequestDto = z.infer<typeof GenerateStoryRequestDtoSchema>;
 export type ListStoriesResponseDto = z.infer<typeof ListStoriesResponseDtoSchema>;
 
diff --git a/packages/contracts/src/requirements/schemas.ts b/packages/contracts/src/requirements/schemas.ts
index 71285bf..56a5fd8 100644
--- a/packages/contracts/src/requirements/schemas.ts
+++ b/packages/contracts/src/requirements/schemas.ts
@@ -24,6 +24,7 @@ import {
   DISCOVERED_BY,
   POLICY_CONSTRAINT_STATES,
   ENGINEERING_DECISION_STATES,
+  STORY_PREREQUISITE_KINDS,
   STORY_READINESS_RULE_IDS,
   isValidInstant
 } from '@solutions-studio/domain';
@@ -645,6 +646,163 @@ export const GherkinScenarioDtoSchema = z.object({
   rawText: z.string().optional()
 });
 
+export const StoryPrerequisiteKindSchema = z.enum(STORY_PREREQUISITE_KINDS);
+
+export const StoryPrerequisiteLinkDtoSchema = z.object({
+  storyId: z.string().min(1),
+  dependencyKind: StoryPrerequisiteKindSchema,
+  rationale: z.string().min(1),
+  producedArtifactOrContract: z.string().min(1).optional()
+});
+
+export const NormativeStoryRuleDtoSchema = z.object({
+  ruleId: z.string().min(1),
+  normativeText: z.string().min(1),
+  sourceRefIds: z.array(z.string().min(1)),
+  authorityKind: z.enum([
+    'requirement-revision',
+    'policy-constraint',
+    'engineering-decision',
+    'founder-decision'
+  ])
+});
+
+export const NormativeStoryNfrDtoSchema = z.object({
+  nfrId: z.string().min(1),
+  category: z.string().min(1),
+  normativeText: z.string().min(1),
+  measurableTarget: z.string().min(1),
+  sourceRefIds: z.array(z.string().min(1))
+});
+
+export const StorySharedContractRefDtoSchema = z.object({
+  contractKey: z.string().min(1),
+  direction: z.enum(['produces', 'consumes', 'both']),
+  normativeSummary: z.string().min(1),
+  sharedSolutionDesignRevisionId: z.string().min(1).optional(),
+  sharedSolutionDesignDigest: z.string().min(1).optional()
+});
+
+export const BehavioralAcceptanceCriterionDtoSchema = z.object({
+  acId: z.string().min(1),
+  statement: z.string().min(1),
+  verificationMethod: z.string().min(1),
+  requirementRevisionIds: z.array(z.string().min(1)).min(1),
+  policyConstraintRevisionIds: z.array(z.string().min(1)).optional(),
+  scenarioId: z.string().min(1).optional()
+});
+
+export const NegativeAcceptanceCaseDtoSchema = z.object({
+  caseId: z.string().min(1),
+  category: z.enum([
+    'authorization',
+    'validation',
+    'error-handling',
+    'concurrency',
+    'boundary-failure',
+    'not-applicable'
+  ]),
+  trigger: z.string().min(1),
+  expectedOutcome: z.string().min(1),
+  requirementRevisionIds: z.array(z.string().min(1)).min(1),
+  policyConstraintRevisionIds: z.array(z.string().min(1)).optional(),
+  scenarioId: z.string().min(1).optional()
+});
+
+export const StoryArchitectureAcceptanceCriteriaDtoSchema = z.object({
+  policyRevisionId: z.string().min(1),
+  policyDigest: z.string().min(1),
+  architectureFoundationRevisionId: z.string().min(1).optional(),
+  architectureFoundationContentDigest: z.string().min(1).optional(),
+  executableFoundationStoryKey: z.string().min(1).optional(),
+  boundedContextKey: z.string().min(1).optional(),
+  layerScope: z.array(z.string().min(1)),
+  requiredInvariantIds: z.array(z.string().min(1)),
+  allowedInteractionContractKeys: z.array(z.string().min(1)),
+  adrKeys: z.array(z.string().min(1)),
+  appliedExceptionRefs: z.array(
+    z.object({
+      exceptionId: z.string().min(1),
+      exceptionDigest: z.string().min(1)
+    })
+  ),
+  normativeRules: z.array(
+    z.object({
+      ruleKey: z.string().min(1),
+      normativeText: z.string().min(1),
+      verificationMechanism: z.string().min(1)
+    })
+  ),
+  verificationCommandsOrTests: z.array(
+    z.object({
+      kind: z.enum(['boundary-check', 'invariant-test', 'contract-test', 'ci-gate', 'command']),
+      target: z.string().min(1),
+      description: z.string().min(1)
+    })
+  ),
+  seededGateEvidenceNote: z.string().min(1).optional(),
+  storyAdditionalWork: z.array(z.string().min(1))
+});
+
+export const StoryVisualAssetRefDtoSchema = z.object({
+  locator: z.string().min(1),
+  assetRelativePath: z.string().min(1),
+  contentHash: z.string().min(1)
+});
+
+export const StoryVisualScreenTargetDtoSchema = z.object({
+  screenId: z.string().min(1),
+  screenRevisionRef: z.string().min(1).optional(),
+  route: z.string().min(1),
+  viewports: z.array(z.string().min(1)).min(1),
+  states: z.array(z.string().min(1)).min(1),
+  assetRefs: z.array(StoryVisualAssetRefDtoSchema)
+});
+
+export const StoryVisualVerificationCheckDtoSchema = z.object({
+  checkId: z.string().min(1),
+  kind: z.enum([
+    'playwright-screenshot-inspection',
+    'stable-visual-regression',
+    'a11y-assertion',
+    'responsive-layout-assertion',
+    'state-transition-assertion'
+  ]),
+  target: z.string().min(1),
+  expectation: z.string().min(1),
+  meaningfulRationale: z.string().min(1)
+});
+
+export const StoryVisualAcceptanceCriteriaDtoSchema = z.object({
+  visualIntentContractRevisionId: z.string().min(1),
+  visualIntentContractDigest: z.string().min(1),
+  productDesignSystemRevisionId: z.string().min(1).optional(),
+  productDesignSystemDigest: z.string().min(1).optional(),
+  initiativeDesignPackageRevisionId: z.string().min(1).optional(),
+  initiativeDesignPackageDigest: z.string().min(1).optional(),
+  designAuthorityDisclaimer: z.literal('visual-intent-only-not-business-authority'),
+  screenTargets: z.array(StoryVisualScreenTargetDtoSchema).min(1),
+  componentAndTokenReuse: z.array(z.string().min(1)),
+  responsiveExpectations: z.array(z.string().min(1)),
+  interactionExpectations: z.array(z.string().min(1)),
+  accessibilityExpectations: z.array(z.string().min(1)),
+  visualVerificationChecks: z.array(StoryVisualVerificationCheckDtoSchema).min(1)
+});
+
+export const StoryRichSpecificationDtoSchema = z.object({
+  objective: z.string().min(1),
+  inScope: z.array(z.string().min(1)),
+  outOfScope: z.array(z.string().min(1)),
+  businessRules: z.array(NormativeStoryRuleDtoSchema),
+  nfrs: z.array(NormativeStoryNfrDtoSchema),
+  sharedContractInputsOutputs: z.array(StorySharedContractRefDtoSchema),
+  behavioralAc: z.array(BehavioralAcceptanceCriterionDtoSchema),
+  negativeCases: z.array(NegativeAcceptanceCaseDtoSchema),
+  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema),
+  architectureAc: StoryArchitectureAcceptanceCriteriaDtoSchema.optional(),
+  visualAc: StoryVisualAcceptanceCriteriaDtoSchema.optional()
+});
+
 export const StoryDtoSchema = z.object({
   id: z.string().min(1),
   baselineId: z.string().min(1),
@@ -660,7 +818,31 @@ export const StoryDtoSchema = z.object({
   version: z.number().int().positive().optional(),
   metadata: ProjectionMetadataDtoSchema.optional(),
   createdAt: InstantDtoSchema,
-  scope: InitiativeScopeDtoSchema.optional()
+  scope: InitiativeScopeDtoSchema.optional(),
+  richSpecification: StoryRichSpecificationDtoSchema.optional(),
+  normativeContentHash: z.string().min(1).optional()
+});
+
+export const UpdateStoryRequestDtoSchema = z.object({
+  title: z.string().min(1).optional(),
+  narrative: StoryNarrativeDtoSchema.optional(),
+  gherkinText: z.string().min(1).optional(),
+  acceptanceCriteria: z.array(z.string().min(1)).optional(),
+  dependencies: z.array(z.string().min(1)).optional(),
+  richSpecification: StoryRichSpecificationDtoSchema.optional(),
+  expectedVersion: z.number().int().positive().optional(),
+  editRationale: z.string().min(1).optional()
+});
+
+export const StoryRevisionSnapshotDtoSchema = z.object({
+  id: z.string().min(1),
+  storyId: z.string().min(1),
+  version: z.number().int().positive(),
+  normativeContentHash: z.string().min(1).optional(),
+  editedBy: z.string().min(1).optional(),
+  editRationale: z.string().min(1).optional(),
+  createdAt: InstantDtoSchema,
+  story: StoryDtoSchema
 });
 
 export const GenerateStoryRequestDtoSchema = z.object({
@@ -684,7 +866,12 @@ export const StoryReadinessPolicyDtoSchema = z.object({
   requireSqlProjection: z.boolean().optional(),
   requireOpenApiProjection: z.boolean().optional(),
   allowDeferredEngineeringDecisions: z.boolean().optional(),
-  blockingFindingTypes: z.array(z.enum(FINDING_TYPES)).optional()
+  blockingFindingTypes: z.array(z.enum(FINDING_TYPES)).optional(),
+  requireRichAcceptanceCriteria: z.boolean().optional(),
+  requireArchitectureAc: z.boolean().optional(),
+  requireVisualAcForUi: z.boolean().optional(),
+  requireDependencyRationale: z.boolean().optional(),
+  nonExecutableDependencyIds: z.array(z.string().min(1)).optional()
 });
 
 export const StoryReadinessReportDtoSchema = z.object({
@@ -703,7 +890,8 @@ export const ListStoryReadinessReportsResponseDtoSchema = z.array(StoryReadiness
 export const RequirementCoverageEntryDtoSchema = z.object({
   requirementRevisionId: z.string().min(1),
   coveringStoryIds: z.array(z.string().min(1)),
-  coverageCount: z.number().int().nonnegative()
+  coverageCount: z.number().int().nonnegative(),
+  scenarioCoveredStoryIds: z.array(z.string().min(1)).optional()
 });
 
 export const BaselineRequirementCoverageDtoSchema = z.object({
@@ -715,6 +903,7 @@ export const BaselineRequirementCoverageDtoSchema = z.object({
   coveredRequirements: z.array(RequirementCoverageEntryDtoSchema),
   uncoveredRequirementRevisionIds: z.array(z.string().min(1)),
   multiCoveredRequirements: z.array(RequirementCoverageEntryDtoSchema),
+  scenarioUncoveredRequirementRevisionIds: z.array(z.string().min(1)).optional(),
   isFullyCovered: z.boolean(),
   computedAt: InstantDtoSchema
 });
@@ -731,7 +920,10 @@ export const StoryDependencyGraphNodeDtoSchema = z.object({
 
 export const StoryDependencyGraphEdgeDtoSchema = z.object({
   from: z.string().min(1),
-  to: z.string().min(1)
+  to: z.string().min(1),
+  rationale: z.string().min(1).optional(),
+  dependencyKind: StoryPrerequisiteKindSchema.optional(),
+  producedArtifactOrContract: z.string().min(1).optional()
 });
 
 export const StoryDependencyGraphValidationResultDtoSchema = z.object({
@@ -739,7 +931,10 @@ export const StoryDependencyGraphValidationResultDtoSchema = z.object({
   errors: z.array(z.string()),
   missingNodeIds: z.array(z.string()),
   selfDependencies: z.array(z.string()),
-  cycles: z.array(z.array(z.string()))
+  cycles: z.array(z.array(z.string())),
+  nonExecutableNodeIds: z.array(z.string()).optional(),
+  missingRationaleEdges: z.array(z.string()).optional(),
+  artificialChainingEdges: z.array(z.string()).optional()
 });
 
 export const StoryDependencyGraphDtoSchema = z.object({
@@ -755,7 +950,10 @@ export const StoryDependencyGraphDtoSchema = z.object({
 });
 
 export const UpdateStoryDependenciesRequestDtoSchema = z.object({
-  dependencies: z.array(z.string().min(1))
+  dependencies: z.array(z.string().min(1)),
+  prerequisiteLinks: z.array(StoryPrerequisiteLinkDtoSchema).optional(),
+  expectedVersion: z.number().int().positive().optional(),
+  editRationale: z.string().min(1).optional()
 });
 
 export const EngineeringHandoffSummaryDtoSchema = z.object({
diff --git a/packages/domain/src/epic-compilation/EpicStorySet.ts b/packages/domain/src/epic-compilation/EpicStorySet.ts
index a8a8084..a0b01e6 100644
--- a/packages/domain/src/epic-compilation/EpicStorySet.ts
+++ b/packages/domain/src/epic-compilation/EpicStorySet.ts
@@ -18,7 +18,7 @@ import {
   createStoryId,
   isValidInstant
 } from '../requirements/ids.js';
-import type { Story } from '../requirements/Story.js';
+import type { Story, StoryPrerequisiteLink } from '../requirements/Story.js';
 import type { InitiativeId, ProductId, RepositorySnapshotId } from '../product/ids.js';
 import { createInitiativeId, createProductId, createRepositorySnapshotId } from '../product/ids.js';
 import { isLegacyScope, validatePlanningScope } from '../product/Scope.js';
@@ -181,6 +181,7 @@ export interface EpicStorySliceSpec {
   readonly requirementRevisionIds: readonly RequirementRevisionId[];
   readonly prerequisiteSliceKeys: readonly string[];
   readonly prerequisiteStoryIds: readonly StoryId[];
+  readonly prerequisiteLinks?: readonly StoryPrerequisiteLink[];
   readonly independentVerificationSummary: string;
   readonly architectureTraceability?: StoryArchitectureTraceability;
   readonly sharedDesignRefs?: StorySharedDesignRefs;
@@ -207,6 +208,13 @@ export interface EpicDecompositionPlan {
   readonly uncoveredRequirements: readonly UncoveredRequirementReport[];
   readonly excludedOperatorSeedTaskIds: readonly string[];
   readonly splitDecisions: readonly SliceSplitDecision[];
+  readonly executionOrder?: readonly StoryId[];
+}
+
+export interface PromotedStorySnapshot {
+  readonly storyId: StoryId;
+  readonly version: number;
+  readonly normativeContentHash: string;
 }
 
 export interface StagedCompiledStory {
@@ -217,6 +225,7 @@ export interface StagedCompiledStory {
   readonly status: StagedStoryStatus;
   readonly story?: Story;
   readonly contentHash?: string;
+  readonly normativeContentHash?: string;
   readonly provider?: string;
   readonly model?: string;
   readonly attemptCount: number;
@@ -280,6 +289,8 @@ export interface EpicStorySetRevision {
   readonly authorityClassification: StorySetAuthorityClassification;
   readonly promotionStatus: StorySetPromotionStatus;
   readonly promotedStoryIds: readonly StoryId[];
+  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
+  readonly executionOrder?: readonly StoryId[];
   readonly pinnedInputs: StorySetPinnedInputs;
   readonly storySetInputDigest: string;
   readonly decompositionPlan: EpicDecompositionPlan;
@@ -308,6 +319,8 @@ export interface CreateEpicStorySetRevisionParams {
   readonly authorityClassification?: StorySetAuthorityClassification;
   readonly promotionStatus?: StorySetPromotionStatus;
   readonly promotedStoryIds?: readonly (StoryId | string)[];
+  readonly promotedStorySnapshots?: readonly PromotedStorySnapshot[];
+  readonly executionOrder?: readonly (StoryId | string)[];
   readonly pinnedInputs: StorySetPinnedInputs;
   readonly decompositionPlan: EpicDecompositionPlan;
   readonly stagedStories: readonly StagedCompiledStory[];
@@ -732,6 +745,14 @@ function canonicalizeStagedStory(staged: StagedCompiledStory): StagedCompiledSto
     ...(staged.contentHash
       ? { contentHash: assertSha256(staged.contentHash, 'stagedStory.contentHash') }
       : {}),
+    ...(staged.normativeContentHash
+      ? {
+          normativeContentHash: assertSha256(
+            staged.normativeContentHash,
+            'stagedStory.normativeContentHash'
+          )
+        }
+      : {}),
     ...(staged.provider ? { provider: staged.provider.trim() } : {}),
     ...(staged.model ? { model: staged.model.trim() } : {}),
     attemptCount: staged.attemptCount,
@@ -1002,6 +1023,25 @@ export function createEpicStorySetRevision(
     }
   }
 
+  const promotedStorySnapshots = params.promotedStorySnapshots
+    ? Object.freeze(
+        params.promotedStorySnapshots.map((s) =>
+          Object.freeze({
+            storyId: createStoryId(s.storyId),
+            version: s.version,
+            normativeContentHash: assertSha256(
+              s.normativeContentHash,
+              'promotedStorySnapshot.normativeContentHash'
+            )
+          })
+        )
+      )
+    : undefined;
+
+  const executionOrder = params.executionOrder
+    ? Object.freeze(params.executionOrder.map((id) => createStoryId(id)))
+    : undefined;
+
   return Object.freeze({
     id,
     storySetId,
@@ -1019,6 +1059,8 @@ export function createEpicStorySetRevision(
     authorityClassification,
     promotionStatus,
     promotedStoryIds,
+    ...(promotedStorySnapshots ? { promotedStorySnapshots } : {}),
+    ...(executionOrder ? { executionOrder } : {}),
     pinnedInputs,
     storySetInputDigest,
     decompositionPlan,
diff --git a/packages/domain/src/epic-compilation/EpicStorySetValidator.ts b/packages/domain/src/epic-compilation/EpicStorySetValidator.ts
index f5cda95..0e80e02 100644
--- a/packages/domain/src/epic-compilation/EpicStorySetValidator.ts
+++ b/packages/domain/src/epic-compilation/EpicStorySetValidator.ts
@@ -4,7 +4,10 @@ import type {
   ArchitecturePolicyRevision,
   DeploymentTopology
 } from '../architecture-policy/index.js';
-import type { Instant, RequirementRevisionId } from '../requirements/ids.js';
+import type { Instant, RequirementRevisionId, StoryId } from '../requirements/ids.js';
+import { validateStoryRichSpecification } from '../requirements/StoryAcceptanceCriteriaValidator.js';
+import { validateStoryDependencies } from '../requirements/StoryDependencyGraph.js';
+import type { Story } from '../requirements/Story.js';
 import type { EpicArchitectureFoundationRevision } from './EpicArchitectureFoundation.js';
 import type { EpicDesignBranchMode } from './EpicCompilationManifest.js';
 import type { EpicSharedSolutionDesignRevision } from './EpicSharedSolutionDesign.js';
@@ -65,6 +68,12 @@ export interface EpicStorySetLiveInputs {
   readonly conditionalArtifactPlanDigest?: string;
   readonly repositorySnapshotId?: string;
   readonly repositoryCommitSha?: string;
+  readonly promotedStoryLiveStates?: readonly {
+    readonly storyId: StoryId;
+    readonly exists: boolean;
+    readonly version?: number;
+    readonly normativeContentHash?: string;
+  }[];
 }
 
 export interface EpicStorySetStalenessResult {
@@ -882,6 +891,58 @@ export function validateEpicStorySet(
         storyId: staged.storyId
       });
     }
+
+    if (
+      staged.normativeContentHash &&
+      staged.story.normativeContentHash &&
+      staged.normativeContentHash !== staged.story.normativeContentHash
+    ) {
+      issues.push({
+        code: 'PARTIAL_OR_INVALID_STORY_SET',
+        severity: 'error',
+        message: `Generated story '${staged.storyId}' normativeContentHash mismatch`,
+        sliceKey: slice.sliceKey,
+        storyId: staged.storyId
+      });
+    }
+
+    if (staged.story.richSpecification) {
+      const richRes = validateStoryRichSpecification(staged.story, {
+        isUiStory: slice.sliceKind === 'ui-capability' || Boolean(slice.uiDesignRefs),
+        architecturePolicy: context.architecturePolicy,
+        activePolicyExceptions: context.activePolicyExceptions,
+        architectureFoundation: context.architectureFoundation,
+        visualIntentContract: context.visualIntentContract,
+        excludedOperatorSeedTaskIds: revision.decompositionPlan.excludedOperatorSeedTaskIds
+      });
+      for (const issue of richRes.issues) {
+        issues.push({
+          code: issue.code,
+          severity: issue.severity,
+          message: issue.message,
+          sliceKey: slice.sliceKey,
+          storyId: staged.storyId
+        });
+      }
+    }
+  }
+
+  const generatedStories: Story[] = revision.stagedStories
+    .filter((s): s is StagedCompiledStory & { story: Story } => Boolean(s.story))
+    .map((s) => s.story);
+  if (generatedStories.length > 0) {
+    const depValidation = validateStoryDependencies(generatedStories, {
+      excludedOperatorSeedTaskIds: revision.decompositionPlan.excludedOperatorSeedTaskIds
+    });
+    if (!depValidation.isValid) {
+      for (const err of depValidation.errors) {
+        issues.push({
+          code: 'INVALID_STORY_DEPENDENCY_GRAPH',
+          severity: 'error',
+          message: err
+        });
+      }
+    }
   }
 
   return Object.freeze({
@@ -1035,6 +1096,29 @@ export function evaluateEpicStorySetStaleness(
     );
   }
 
+  if (
+    revision.promotedStorySnapshots &&
+    revision.promotedStorySnapshots.length > 0 &&
+    liveInputs.promotedStoryLiveStates
+  ) {
+    const liveById = new Map(
+      liveInputs.promotedStoryLiveStates.map((s) => [s.storyId as string, s])
+    );
+    for (const snap of revision.promotedStorySnapshots) {
+      const live = liveById.get(snap.storyId);
+      if (
+        !live ||
+        !live.exists ||
+        live.version !== snap.version ||
+        live.normativeContentHash !== snap.normativeContentHash
+      ) {
+        reasons.push(
+          `Promoted story '${snap.storyId}' was modified after approval (version/normativeContentHash changed)`
+        );
+      }
+    }
+  }
+
   return Object.freeze({
     isStale: reasons.length > 0,
     staleReasons: Object.freeze(reasons)
diff --git a/packages/domain/src/requirements/Story.ts b/packages/domain/src/requirements/Story.ts
index e8fc7fb..dfbc089 100644
--- a/packages/domain/src/requirements/Story.ts
+++ b/packages/domain/src/requirements/Story.ts
@@ -14,6 +14,9 @@ import {
 import { DomainError } from './errors.js';
 import type { InitiativeScope } from '../product/Scope.js';
 import { resolveInitiativeScope } from '../product/Scope.js';
+import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
+import { sha256Hex } from '../roadmap/sha256.js';
+import type { FoundationLayerKind } from '../epic-compilation/EpicArchitectureFoundation.js';
 
 export class StoryInvariantViolationError extends DomainError {
   constructor(message: string) {
@@ -45,6 +48,164 @@ export interface GherkinScenario {
   readonly rawText?: string;
 }
 
+export const STORY_PREREQUISITE_KINDS = [
+  'domain-foundation',
+  'contract-producer',
+  'data-model',
+  'ui-shared-shell',
+  'integration-prerequisite'
+] as const;
+export type StoryPrerequisiteKind = (typeof STORY_PREREQUISITE_KINDS)[number];
+
+export interface NormativeStoryRule {
+  readonly ruleId: string;
+  readonly normativeText: string;
+  readonly sourceRefIds: readonly string[];
+  readonly authorityKind:
+    'requirement-revision' | 'policy-constraint' | 'engineering-decision' | 'founder-decision';
+}
+
+export interface NormativeStoryNfr {
+  readonly nfrId: string;
+  readonly category: string;
+  readonly normativeText: string;
+  readonly measurableTarget: string;
+  readonly sourceRefIds: readonly string[];
+}
+
+export interface StorySharedContractRef {
+  readonly contractKey: string;
+  readonly direction: 'produces' | 'consumes' | 'both';
+  readonly normativeSummary: string;
+  readonly sharedSolutionDesignRevisionId?: string;
+  readonly sharedSolutionDesignDigest?: string;
+}
+
+export interface BehavioralAcceptanceCriterion {
+  readonly acId: string;
+  readonly statement: string;
+  readonly verificationMethod: string;
+  readonly requirementRevisionIds: readonly RequirementRevisionId[];
+  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
+  readonly scenarioId?: string;
+}
+
+export interface NegativeAcceptanceCase {
+  readonly caseId: string;
+  readonly category:
+    | 'authorization'
+    | 'validation'
+    | 'error-handling'
+    | 'concurrency'
+    | 'boundary-failure'
+    | 'not-applicable';
+  readonly trigger: string;
+  readonly expectedOutcome: string;
+  readonly requirementRevisionIds: readonly RequirementRevisionId[];
+  readonly policyConstraintRevisionIds?: readonly PolicyConstraintRevisionId[];
+  readonly scenarioId?: string;
+}
+
+export interface StoryPrerequisiteLink {
+  readonly storyId: StoryId;
+  readonly dependencyKind: StoryPrerequisiteKind;
+  readonly rationale: string;
+  readonly producedArtifactOrContract?: string;
+}
+
+export interface StoryArchitectureNormativeRule {
+  readonly ruleKey: string;
+  readonly normativeText: string;
+  readonly verificationMechanism: string;
+}
+
+export interface StoryArchitectureVerificationCommandOrTest {
+  readonly kind: 'boundary-check' | 'invariant-test' | 'contract-test' | 'ci-gate' | 'command';
+  readonly target: string;
+  readonly description: string;
+}
+
+export interface StoryArchitectureAppliedExceptionRef {
+  readonly exceptionId: string;
+  readonly exceptionDigest: string;
+}
+
+export interface StoryArchitectureAcceptanceCriteria {
+  readonly policyRevisionId: string;
+  readonly policyDigest: string;
+  readonly architectureFoundationRevisionId?: string;
+  readonly architectureFoundationContentDigest?: string;
+  readonly executableFoundationStoryKey?: string;
+  readonly boundedContextKey?: string;
+  readonly layerScope: readonly FoundationLayerKind[];
+  readonly requiredInvariantIds: readonly string[];
+  readonly allowedInteractionContractKeys: readonly string[];
+  readonly adrKeys: readonly string[];
+  readonly appliedExceptionRefs: readonly StoryArchitectureAppliedExceptionRef[];
+  readonly normativeRules: readonly StoryArchitectureNormativeRule[];
+  readonly verificationCommandsOrTests: readonly StoryArchitectureVerificationCommandOrTest[];
+  readonly seededGateEvidenceNote?: string;
+  readonly storyAdditionalWork: readonly string[];
+}
+
+export interface StoryVisualAssetRef {
+  readonly locator: string;
+  readonly assetRelativePath: string;
+  readonly contentHash: string;
+}
+
+export interface StoryVisualScreenTarget {
+  readonly screenId: string;
+  readonly screenRevisionRef?: string;
+  readonly route: string;
+  readonly viewports: readonly string[];
+  readonly states: readonly string[];
+  readonly assetRefs: readonly StoryVisualAssetRef[];
+}
+
+export interface StoryVisualVerificationCheck {
+  readonly checkId: string;
+  readonly kind:
+    | 'playwright-screenshot-inspection'
+    | 'stable-visual-regression'
+    | 'a11y-assertion'
+    | 'responsive-layout-assertion'
+    | 'state-transition-assertion';
+  readonly target: string;
+  readonly expectation: string;
+  readonly meaningfulRationale: string;
+}
+
+export interface StoryVisualAcceptanceCriteria {
+  readonly visualIntentContractRevisionId: string;
+  readonly visualIntentContractDigest: string;
+  readonly productDesignSystemRevisionId?: string;
+  readonly productDesignSystemDigest?: string;
+  readonly initiativeDesignPackageRevisionId?: string;
+  readonly initiativeDesignPackageDigest?: string;
+  readonly designAuthorityDisclaimer: 'visual-intent-only-not-business-authority';
+  readonly screenTargets: readonly StoryVisualScreenTarget[];
+  readonly componentAndTokenReuse: readonly string[];
+  readonly responsiveExpectations: readonly string[];
+  readonly interactionExpectations: readonly string[];
+  readonly accessibilityExpectations: readonly string[];
+  readonly visualVerificationChecks: readonly StoryVisualVerificationCheck[];
+}
+
+export interface StoryRichSpecification {
+  readonly objective: string;
+  readonly inScope: readonly string[];
+  readonly outOfScope: readonly string[];
+  readonly businessRules: readonly NormativeStoryRule[];
+  readonly nfrs: readonly NormativeStoryNfr[];
+  readonly sharedContractInputsOutputs: readonly StorySharedContractRef[];
+  readonly behavioralAc: readonly BehavioralAcceptanceCriterion[];
+  readonly negativeCases: readonly NegativeAcceptanceCase[];
+  readonly prerequisiteLinks: readonly StoryPrerequisiteLink[];
+  readonly architectureAc?: StoryArchitectureAcceptanceCriteria;
+  readonly visualAc?: StoryVisualAcceptanceCriteria;
+}
+
 export interface Story {
   readonly id: StoryId;
   readonly baselineId: RequirementsBaselineId;
@@ -59,6 +220,8 @@ export interface Story {
   readonly dependencies?: readonly StoryId[];
   readonly version?: number;
   readonly scope?: InitiativeScope;
+  readonly richSpecification?: StoryRichSpecification;
+  readonly normativeContentHash?: string;
 }
 
 export interface CreateStoryParams {
@@ -90,6 +253,8 @@ export interface CreateStoryParams {
   readonly createdAt?: Instant;
   readonly version?: number;
   readonly scope?: InitiativeScope;
+  readonly richSpecification?: StoryRichSpecification;
+  readonly normativeContentHash?: string;
 }
 
 export function createStory(params: CreateStoryParams): Story {
@@ -296,7 +461,47 @@ export function createStory(params: CreateStoryParams): Story {
 
   const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
 
-  return Object.freeze({
+  let richSpecification: StoryRichSpecification | undefined;
+  if (params.richSpecification !== undefined) {
+    richSpecification = canonicalizeRichSpecification(params.richSpecification);
+    const linkIds = new Set<string>();
+    for (const link of richSpecification.prerequisiteLinks) {
+      if (linkIds.has(link.storyId)) {
+        throw new StoryInvariantViolationError(
+          `Duplicate prerequisiteLink storyId '${link.storyId}'`
+        );
+      }
+      if (!link.rationale || link.rationale.trim().length === 0) {
+        throw new StoryInvariantViolationError(
+          `prerequisiteLink for '${link.storyId}' must have a non-empty rationale`
+        );
+      }
+      linkIds.add(link.storyId);
+    }
+
+    if (params.dependencies === undefined) {
+      if (linkIds.size > 0) {
+        dependencies = Object.freeze(
+          Array.from(linkIds)
+            .sort((a, b) => a.localeCompare(b))
+            .map((id) => createStoryId(id))
+        );
+      }
+    } else {
+      const depSet = new Set<string>(dependencies ?? []);
+      const mismatch =
+        depSet.size !== linkIds.size ||
+        Array.from(depSet).some((d) => !linkIds.has(d)) ||
+        Array.from(linkIds).some((l) => !depSet.has(l));
+      if (mismatch) {
+        throw new StoryInvariantViolationError(
+          'Story dependencies must match richSpecification.prerequisiteLinks storyIds when both are provided'
+        );
+      }
+    }
+  }
+
+  const baseStory = {
     id: storyId,
     baselineId,
     title,
@@ -309,6 +514,302 @@ export function createStory(params: CreateStoryParams): Story {
     createdAt,
     dependencies,
     version,
-    ...(scope !== undefined ? { scope } : {})
+    ...(scope !== undefined ? { scope } : {}),
+    ...(richSpecification !== undefined ? { richSpecification } : {})
+  };
+
+  const normativeContentHash =
+    richSpecification !== undefined || params.normativeContentHash !== undefined
+      ? computeStoryNormativeHash(baseStory)
+      : undefined;
+
+  return Object.freeze({
+    ...baseStory,
+    ...(normativeContentHash !== undefined ? { normativeContentHash } : {})
   });
 }
+
+function freezeTrimmedStrings(values: readonly string[]): readonly string[] {
+  return Object.freeze(values.map((v) => v.trim()));
+}
+
+export function canonicalizeRichSpecification(
+  spec: StoryRichSpecification
+): StoryRichSpecification {
+  const prerequisiteLinks = Object.freeze(
+    [...spec.prerequisiteLinks]
+      .map((l) =>
+        Object.freeze({
+          storyId: createStoryId(l.storyId),
+          dependencyKind: l.dependencyKind,
+          rationale: l.rationale.trim(),
+          ...(l.producedArtifactOrContract !== undefined
+            ? { producedArtifactOrContract: l.producedArtifactOrContract.trim() }
+            : {})
+        })
+      )
+      .sort((a, b) => a.storyId.localeCompare(b.storyId))
+  );
+
+  const architectureAc = spec.architectureAc
+    ? Object.freeze({
+        policyRevisionId: spec.architectureAc.policyRevisionId.trim(),
+        policyDigest: spec.architectureAc.policyDigest.trim(),
+        ...(spec.architectureAc.architectureFoundationRevisionId !== undefined
+          ? {
+              architectureFoundationRevisionId:
+                spec.architectureAc.architectureFoundationRevisionId.trim()
+            }
+          : {}),
+        ...(spec.architectureAc.architectureFoundationContentDigest !== undefined
+          ? {
+              architectureFoundationContentDigest:
+                spec.architectureAc.architectureFoundationContentDigest.trim()
+            }
+          : {}),
+        ...(spec.architectureAc.executableFoundationStoryKey !== undefined
+          ? {
+              executableFoundationStoryKey: spec.architectureAc.executableFoundationStoryKey.trim()
+            }
+          : {}),
+        ...(spec.architectureAc.boundedContextKey !== undefined
+          ? { boundedContextKey: spec.architectureAc.boundedContextKey.trim() }
+          : {}),
+        layerScope: Object.freeze([...spec.architectureAc.layerScope].sort()),
+        requiredInvariantIds: Object.freeze(
+          [...spec.architectureAc.requiredInvariantIds].map((s) => s.trim()).sort()
+        ),
+        allowedInteractionContractKeys: Object.freeze(
+          [...spec.architectureAc.allowedInteractionContractKeys].map((s) => s.trim()).sort()
+        ),
+        adrKeys: Object.freeze([...spec.architectureAc.adrKeys].map((s) => s.trim()).sort()),
+        appliedExceptionRefs: Object.freeze(
+          [...spec.architectureAc.appliedExceptionRefs]
+            .map((e) =>
+              Object.freeze({
+                exceptionId: e.exceptionId.trim(),
+                exceptionDigest: e.exceptionDigest.trim()
+              })
+            )
+            .sort((a, b) => a.exceptionId.localeCompare(b.exceptionId))
+        ),
+        normativeRules: Object.freeze(
+          spec.architectureAc.normativeRules.map((r) =>
+            Object.freeze({
+              ruleKey: r.ruleKey.trim(),
+              normativeText: r.normativeText.trim(),
+              verificationMechanism: r.verificationMechanism.trim()
+            })
+          )
+        ),
+        verificationCommandsOrTests: Object.freeze(
+          spec.architectureAc.verificationCommandsOrTests.map((v) =>
+            Object.freeze({
+              kind: v.kind,
+              target: v.target.trim(),
+              description: v.description.trim()
+            })
+          )
+        ),
+        ...(spec.architectureAc.seededGateEvidenceNote !== undefined
+          ? { seededGateEvidenceNote: spec.architectureAc.seededGateEvidenceNote.trim() }
+          : {}),
+        storyAdditionalWork: freezeTrimmedStrings(spec.architectureAc.storyAdditionalWork)
+      })
+    : undefined;
+
+  const visualAc = spec.visualAc
+    ? Object.freeze({
+        visualIntentContractRevisionId: spec.visualAc.visualIntentContractRevisionId.trim(),
+        visualIntentContractDigest: spec.visualAc.visualIntentContractDigest.trim(),
+        ...(spec.visualAc.productDesignSystemRevisionId !== undefined
+          ? {
+              productDesignSystemRevisionId: spec.visualAc.productDesignSystemRevisionId.trim()
+            }
+          : {}),
+        ...(spec.visualAc.productDesignSystemDigest !== undefined
+          ? { productDesignSystemDigest: spec.visualAc.productDesignSystemDigest.trim() }
+          : {}),
+        ...(spec.visualAc.initiativeDesignPackageRevisionId !== undefined
+          ? {
+              initiativeDesignPackageRevisionId:
+                spec.visualAc.initiativeDesignPackageRevisionId.trim()
+            }
+          : {}),
+        ...(spec.visualAc.initiativeDesignPackageDigest !== undefined
+          ? { initiativeDesignPackageDigest: spec.visualAc.initiativeDesignPackageDigest.trim() }
+          : {}),
+        designAuthorityDisclaimer: spec.visualAc.designAuthorityDisclaimer,
+        screenTargets: Object.freeze(
+          spec.visualAc.screenTargets.map((t) =>
+            Object.freeze({
+              screenId: t.screenId.trim(),
+              ...(t.screenRevisionRef !== undefined
+                ? { screenRevisionRef: t.screenRevisionRef.trim() }
+                : {}),
+              route: t.route.trim(),
+              viewports: freezeTrimmedStrings(t.viewports),
+              states: freezeTrimmedStrings(t.states),
+              assetRefs: Object.freeze(
+                t.assetRefs.map((a) =>
+                  Object.freeze({
+                    locator: a.locator.trim(),
+                    assetRelativePath: a.assetRelativePath.trim(),
+                    contentHash: a.contentHash.trim()
+                  })
+                )
+              )
+            })
+          )
+        ),
+        componentAndTokenReuse: freezeTrimmedStrings(spec.visualAc.componentAndTokenReuse),
+        responsiveExpectations: freezeTrimmedStrings(spec.visualAc.responsiveExpectations),
+        interactionExpectations: freezeTrimmedStrings(spec.visualAc.interactionExpectations),
+        accessibilityExpectations: freezeTrimmedStrings(spec.visualAc.accessibilityExpectations),
+        visualVerificationChecks: Object.freeze(
+          spec.visualAc.visualVerificationChecks.map((c) =>
+            Object.freeze({
+              checkId: c.checkId.trim(),
+              kind: c.kind,
+              target: c.target.trim(),
+              expectation: c.expectation.trim(),
+              meaningfulRationale: c.meaningfulRationale.trim()
+            })
+          )
+        )
+      })
+    : undefined;
+
+  return Object.freeze({
+    objective: spec.objective.trim(),
+    inScope: freezeTrimmedStrings(spec.inScope),
+    outOfScope: freezeTrimmedStrings(spec.outOfScope),
+    businessRules: Object.freeze(
+      spec.businessRules.map((r) =>
+        Object.freeze({
+          ruleId: r.ruleId.trim(),
+          normativeText: r.normativeText.trim(),
+          sourceRefIds: freezeTrimmedStrings(r.sourceRefIds),
+          authorityKind: r.authorityKind
+        })
+      )
+    ),
+    nfrs: Object.freeze(
+      spec.nfrs.map((n) =>
+        Object.freeze({
+          nfrId: n.nfrId.trim(),
+          category: n.category.trim(),
+          normativeText: n.normativeText.trim(),
+          measurableTarget: n.measurableTarget.trim(),
+          sourceRefIds: freezeTrimmedStrings(n.sourceRefIds)
+        })
+      )
+    ),
+    sharedContractInputsOutputs: Object.freeze(
+      spec.sharedContractInputsOutputs.map((c) =>
+        Object.freeze({
+          contractKey: c.contractKey.trim(),
+          direction: c.direction,
+          normativeSummary: c.normativeSummary.trim(),
+          ...(c.sharedSolutionDesignRevisionId !== undefined
+            ? { sharedSolutionDesignRevisionId: c.sharedSolutionDesignRevisionId.trim() }
+            : {}),
+          ...(c.sharedSolutionDesignDigest !== undefined
+            ? { sharedSolutionDesignDigest: c.sharedSolutionDesignDigest.trim() }
+            : {})
+        })
+      )
+    ),
+    behavioralAc: Object.freeze(
+      spec.behavioralAc.map((b) =>
+        Object.freeze({
+          acId: b.acId.trim(),
+          statement: b.statement.trim(),
+          verificationMethod: b.verificationMethod.trim(),
+          requirementRevisionIds: Object.freeze(
+            b.requirementRevisionIds.map((id) => createRequirementRevisionId(id))
+          ),
+          ...(b.policyConstraintRevisionIds !== undefined
+            ? {
+                policyConstraintRevisionIds: Object.freeze(
+                  b.policyConstraintRevisionIds.map((id) => id as PolicyConstraintRevisionId)
+                )
+              }
+            : {}),
+          ...(b.scenarioId !== undefined ? { scenarioId: b.scenarioId.trim() } : {})
+        })
+      )
+    ),
+    negativeCases: Object.freeze(
+      spec.negativeCases.map((n) =>
+        Object.freeze({
+          caseId: n.caseId.trim(),
+          category: n.category,
+          trigger: n.trigger.trim(),
+          expectedOutcome: n.expectedOutcome.trim(),
+          requirementRevisionIds: Object.freeze(
+            n.requirementRevisionIds.map((id) => createRequirementRevisionId(id))
+          ),
+          ...(n.policyConstraintRevisionIds !== undefined
+            ? {
+                policyConstraintRevisionIds: Object.freeze(
+                  n.policyConstraintRevisionIds.map((id) => id as PolicyConstraintRevisionId)
+                )
+              }
+            : {}),
+          ...(n.scenarioId !== undefined ? { scenarioId: n.scenarioId.trim() } : {})
+        })
+      )
+    ),
+    prerequisiteLinks,
+    ...(architectureAc !== undefined ? { architectureAc } : {}),
+    ...(visualAc !== undefined ? { visualAc } : {})
+  });
+}
+
+export function computeStoryNormativeHash(
+  story: Pick<
+    Story,
+    | 'id'
+    | 'title'
+    | 'narrative'
+    | 'requirementRevisionIds'
+    | 'policyConstraintRevisionIds'
+    | 'scenarios'
+    | 'acceptanceCriteria'
+    | 'gherkinText'
+    | 'dependencies'
+    | 'richSpecification'
+  >
+): string {
+  const canonicalPayload = {
+    id: story.id,
+    title: story.title.trim(),
+    narrative: {
+      role: story.narrative.role.trim(),
+      feature: story.narrative.feature.trim(),
+      benefit: story.narrative.benefit.trim(),
+      ...(story.narrative.rawText !== undefined ? { rawText: story.narrative.rawText } : {})
+    },
+    requirementRevisionIds: [...story.requirementRevisionIds].sort((a, b) => a.localeCompare(b)),
+    policyConstraintRevisionIds: [...(story.policyConstraintRevisionIds ?? [])].sort((a, b) =>
+      a.localeCompare(b)
+    ),
+    scenarios: story.scenarios.map((sc) => ({
+      ...(sc.id !== undefined ? { id: sc.id } : {}),
+      title: sc.title.trim(),
+      requirementRevisionIds: [...sc.requirementRevisionIds].sort((a, b) => a.localeCompare(b)),
+      policyConstraintRevisionIds: [...(sc.policyConstraintRevisionIds ?? [])].sort((a, b) =>
+        a.localeCompare(b)
+      ),
+      steps: sc.steps.map((st) => ({ keyword: st.keyword, text: st.text.trim() }))
+    })),
+    acceptanceCriteria: story.acceptanceCriteria.map((a) => a.trim()),
+    gherkinText: story.gherkinText.trim(),
+    dependencies: [...(story.dependencies ?? [])].sort((a, b) => a.localeCompare(b)),
+    ...(story.richSpecification !== undefined
+      ? { richSpecification: canonicalizeRichSpecification(story.richSpecification) }
+      : {})
+  };
+  return sha256Hex(canonicalJsonStringify(canonicalPayload));
+}
diff --git a/packages/domain/src/requirements/StoryDependencyGraph.ts b/packages/domain/src/requirements/StoryDependencyGraph.ts
index 90211fa..cdf8b3e 100644
--- a/packages/domain/src/requirements/StoryDependencyGraph.ts
+++ b/packages/domain/src/requirements/StoryDependencyGraph.ts
@@ -1,11 +1,14 @@
 import type { StoryId, RequirementsBaselineId, RequirementRevisionId, Instant } from './ids.js';
 import { createRequirementsBaselineId, createStoryId } from './ids.js';
-import type { Story } from './Story.js';
+import type { Story, StoryPrerequisiteKind } from './Story.js';
+import { isNonExecutableDependencyId } from './StoryAcceptanceCriteriaValidator.js';
 import {
   StoryDependencyGraphError,
   MissingStoryDependencyNodeError,
   StorySelfDependencyError,
-  StoryDependencyCycleError
+  StoryDependencyCycleError,
+  NonExecutableStoryDependencyError,
+  MissingStoryDependencyRationaleError
 } from './errors.js';
 
 export type StoryDependencyGraphReadinessStatus = 'implementation-ready' | 'not-ready';
@@ -31,6 +34,9 @@ export interface StoryDependencyGraphEdge {
   readonly from: StoryId;
   /** The dependent / downstream story that depends on the prerequisite. */
   readonly to: StoryId;
+  readonly rationale?: string;
+  readonly dependencyKind?: StoryPrerequisiteKind;
+  readonly producedArtifactOrContract?: string;
 }
 
 export interface StoryDependencyGraphValidationResult {
@@ -39,6 +45,15 @@ export interface StoryDependencyGraphValidationResult {
   readonly missingNodeIds: readonly StoryId[];
   readonly selfDependencies: readonly StoryId[];
   readonly cycles: readonly (readonly StoryId[])[];
+  readonly nonExecutableNodeIds?: readonly StoryId[];
+  readonly missingRationaleEdges?: readonly string[];
+  readonly artificialChainingEdges?: readonly string[];
+}
+
+export interface ValidateStoryDependenciesOptions {
+  readonly requireRationale?: boolean;
+  readonly excludedOperatorSeedTaskIds?: readonly string[];
+  readonly nonExecutableDependencyIds?: readonly string[];
 }
 
 export interface StoryDependencyGraph {
@@ -58,6 +73,9 @@ export interface BuildStoryDependencyGraphParams {
   readonly stories: readonly Story[];
   readonly readinessReports?: readonly StoryReadinessReportLike[];
   readonly strict?: boolean;
+  readonly requireRationale?: boolean;
+  readonly excludedOperatorSeedTaskIds?: readonly string[];
+  readonly nonExecutableDependencyIds?: readonly string[];
   readonly createdAt?: Instant;
 }
 
@@ -301,7 +319,8 @@ export function detectCycles(stories: readonly Story[]): readonly (readonly Stor
  * Checks for missing node references, self-dependencies, and cycles.
  */
 export function validateStoryDependencies(
-  stories: readonly Story[]
+  stories: readonly Story[],
+  options?: ValidateStoryDependenciesOptions
 ): StoryDependencyGraphValidationResult {
   const storyMap = new Map<string, Story>();
   for (const s of stories) {
@@ -310,16 +329,39 @@ export function validateStoryDependencies(
 
   const missingNodeIdsSet = new Set<StoryId>();
   const selfDependenciesSet = new Set<StoryId>();
+  const nonExecutableNodeIdsSet = new Set<StoryId>();
+  const missingRationaleEdgesSet = new Set<string>();
+  const artificialChainingEdgesSet = new Set<string>();
   const errors: string[] = [];
 
   for (const s of stories) {
+    const linkMap = new Map(
+      (s.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+    );
+
     for (const depId of s.dependencies ?? []) {
+      const nonExecReason = isNonExecutableDependencyId(depId, options);
+      if (nonExecReason) {
+        nonExecutableNodeIdsSet.add(depId as StoryId);
+        errors.push(`Story '${s.id}': ${nonExecReason}`);
+        continue;
+      }
+
       if (depId === s.id) {
         selfDependenciesSet.add(s.id);
         errors.push(`Story '${s.id}' cannot declare a dependency on itself`);
       } else if (!storyMap.has(depId)) {
         missingNodeIdsSet.add(depId as StoryId);
         errors.push(`Story '${s.id}' references unknown dependency story '${depId}'`);
+      } else if (options?.requireRationale) {
+        const link = linkMap.get(depId);
+        if (!link || !link.rationale || link.rationale.trim().length === 0) {
+          const edgeKey = `${depId}->${s.id}`;
+          missingRationaleEdgesSet.add(edgeKey);
+          errors.push(
+            `Story '${s.id}' dependency on '${depId}' requires a non-empty producer-consumer rationale`
+          );
+        }
       }
     }
   }
@@ -329,22 +371,76 @@ export function validateStoryDependencies(
     errors.push(`Dependency cycle detected: [${c.join(' -> ')}]`);
   }
 
+  // Detect redundant transitive edges (artificial chaining) when acyclic
+  if (cycles.length === 0) {
+    const reachableFrom = new Map<string, Set<string>>();
+    const getReachable = (id: string, visiting = new Set<string>()): Set<string> => {
+      if (reachableFrom.has(id)) return reachableFrom.get(id)!;
+      if (visiting.has(id)) return new Set();
+      visiting.add(id);
+      const res = new Set<string>();
+      const story = storyMap.get(id);
+      for (const dep of story?.dependencies ?? []) {
+        if (storyMap.has(dep)) {
+          res.add(dep);
+          for (const trans of getReachable(dep, visiting)) {
+            res.add(trans);
+          }
+        }
+      }
+      reachableFrom.set(id, res);
+      return res;
+    };
+
+    for (const s of stories) {
+      const deps = (s.dependencies ?? []).filter((d) => storyMap.has(d) && d !== s.id);
+      if (deps.length <= 1) continue;
+      const linkMap = new Map(
+        (s.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+      );
+      for (const depA of deps) {
+        const isTransitivelyCovered = deps.some(
+          (depB) => depB !== depA && getReachable(depB).has(depA)
+        );
+        if (isTransitivelyCovered && !linkMap.get(depA)?.producedArtifactOrContract) {
+          artificialChainingEdgesSet.add(`${depA}->${s.id}`);
+        }
+      }
+    }
+  }
+
   const missingNodeIds = Object.freeze(
     Array.from(missingNodeIdsSet).sort((a, b) => a.localeCompare(b))
   );
   const selfDependencies = Object.freeze(
     Array.from(selfDependenciesSet).sort((a, b) => a.localeCompare(b))
   );
+  const nonExecutableNodeIds = Object.freeze(
+    Array.from(nonExecutableNodeIdsSet).sort((a, b) => a.localeCompare(b))
+  );
+  const missingRationaleEdges = Object.freeze(
+    Array.from(missingRationaleEdgesSet).sort((a, b) => a.localeCompare(b))
+  );
+  const artificialChainingEdges = Object.freeze(
+    Array.from(artificialChainingEdgesSet).sort((a, b) => a.localeCompare(b))
+  );
 
   const isValid =
-    missingNodeIds.length === 0 && selfDependencies.length === 0 && cycles.length === 0;
+    missingNodeIds.length === 0 &&
+    selfDependencies.length === 0 &&
+    cycles.length === 0 &&
+    nonExecutableNodeIds.length === 0 &&
+    missingRationaleEdges.length === 0;
 
   return Object.freeze({
     isValid,
     errors: Object.freeze(errors.sort()),
     missingNodeIds,
     selfDependencies,
-    cycles
+    cycles,
+    ...(nonExecutableNodeIds.length > 0 ? { nonExecutableNodeIds } : {}),
+    ...(missingRationaleEdges.length > 0 ? { missingRationaleEdges } : {}),
+    ...(artificialChainingEdges.length > 0 ? { artificialChainingEdges } : {})
   });
 }
 
@@ -447,9 +543,20 @@ export function buildStoryDependencyGraph(
   const stories = params.stories;
   const createdAt = params.createdAt ?? deriveStableCreatedAt(params.stories);
 
-  const validation = validateStoryDependencies(stories);
+  const validation = validateStoryDependencies(stories, {
+    requireRationale: params.requireRationale,
+    excludedOperatorSeedTaskIds: params.excludedOperatorSeedTaskIds,
+    nonExecutableDependencyIds: params.nonExecutableDependencyIds
+  });
 
   if (params.strict && !validation.isValid) {
+    if (validation.nonExecutableNodeIds && validation.nonExecutableNodeIds.length > 0) {
+      const firstNonExec = validation.nonExecutableNodeIds[0];
+      const referrer = stories.find((s) => s.dependencies?.includes(firstNonExec))?.id ?? 'unknown';
+      const reason =
+        isNonExecutableDependencyId(firstNonExec, params) ?? 'non-executable dependency';
+      throw new NonExecutableStoryDependencyError(referrer, firstNonExec, reason);
+    }
     if (validation.missingNodeIds.length > 0) {
       const firstMissing = validation.missingNodeIds[0];
       const referrer = stories.find((s) => s.dependencies?.includes(firstMissing))?.id ?? 'unknown';
@@ -461,6 +568,10 @@ export function buildStoryDependencyGraph(
     if (validation.cycles.length > 0) {
       throw new StoryDependencyCycleError(validation.cycles[0]);
     }
+    if (validation.missingRationaleEdges && validation.missingRationaleEdges.length > 0) {
+      const [fromId, toId] = validation.missingRationaleEdges[0].split('->');
+      throw new MissingStoryDependencyRationaleError(toId ?? 'unknown', fromId ?? 'unknown');
+    }
     throw new StoryDependencyGraphError(
       `Story dependency graph validation failed: ${validation.errors.join('; ')}`
     );
@@ -524,15 +635,28 @@ export function buildStoryDependencyGraph(
   const edges: StoryDependencyGraphEdge[] = [];
 
   for (const s of stories) {
+    const linkMap = new Map(
+      (s.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+    );
     for (const depId of s.dependencies ?? []) {
       if (storyMap.has(depId) && depId !== s.id) {
         const edgeKey = `${depId}->${s.id}`;
         if (!edgeSet.has(edgeKey)) {
           edgeSet.add(edgeKey);
+          const link = linkMap.get(depId);
           edges.push(
             Object.freeze({
               from: depId as StoryId,
-              to: s.id
+              to: s.id,
+              ...(link
+                ? {
+                    rationale: link.rationale,
+                    dependencyKind: link.dependencyKind,
+                    ...(link.producedArtifactOrContract !== undefined
+                      ? { producedArtifactOrContract: link.producedArtifactOrContract }
+                      : {})
+                  }
+                : {})
             })
           );
         }
diff --git a/packages/domain/src/requirements/StoryReadiness.ts b/packages/domain/src/requirements/StoryReadiness.ts
index 609e6c7..4106142 100644
--- a/packages/domain/src/requirements/StoryReadiness.ts
+++ b/packages/domain/src/requirements/StoryReadiness.ts
@@ -18,6 +18,16 @@ import {
 } from './CandidateFinding.js';
 import type { EngineeringDecision } from './EngineeringDecision.js';
 import { detectCycles, findCyclicStoryIds, findCycleForStory } from './StoryDependencyGraph.js';
+import type {
+  ArchitecturePolicyException,
+  ArchitecturePolicyRevision
+} from '../architecture-policy/index.js';
+import type { EpicArchitectureFoundationRevision } from '../epic-compilation/EpicArchitectureFoundation.js';
+import type { EpicVisualIntentContractRevision } from '../epic-compilation/EpicVisualIntentContract.js';
+import {
+  isNonExecutableDependencyId,
+  validateStoryRichSpecification
+} from './StoryAcceptanceCriteriaValidator.js';
 
 export const STORY_READINESS_RULE_IDS = [
   'baseline-exists',
@@ -29,7 +39,11 @@ export const STORY_READINESS_RULE_IDS = [
   'engineering-decisions-accepted-or-deferred',
   'sql-projection-valid',
   'openapi-projection-valid',
-  'story-dependencies-exist'
+  'story-dependencies-exist',
+  'rich-acceptance-criteria-complete',
+  'architecture-ac-valid',
+  'visual-ac-valid',
+  'story-dependencies-executable-and-justified'
 ] as const;
 
 export type StoryReadinessRuleId = (typeof STORY_READINESS_RULE_IDS)[number];
@@ -48,6 +62,11 @@ export interface StoryReadinessPolicy {
   readonly requireOpenApiProjection?: boolean;
   readonly allowDeferredEngineeringDecisions?: boolean;
   readonly blockingFindingTypes?: readonly FindingType[];
+  readonly requireRichAcceptanceCriteria?: boolean;
+  readonly requireArchitectureAc?: boolean;
+  readonly requireVisualAcForUi?: boolean;
+  readonly requireDependencyRationale?: boolean;
+  readonly nonExecutableDependencyIds?: readonly string[];
 }
 
 export interface StoryReadinessEvaluationContext {
@@ -71,6 +90,13 @@ export interface StoryReadinessEvaluationContext {
   };
   readonly baselineStoryIds?: readonly StoryId[];
   readonly baselineStories?: readonly Story[];
+  readonly isUiStory?: boolean;
+  readonly architecturePolicy?: ArchitecturePolicyRevision;
+  readonly activePolicyExceptions?: readonly ArchitecturePolicyException[];
+  readonly architectureFoundation?: EpicArchitectureFoundationRevision;
+  readonly visualIntentContract?: EpicVisualIntentContractRevision;
+  readonly excludedOperatorSeedTaskIds?: readonly string[];
+  readonly nonExecutableDependencyIds?: readonly string[];
 }
 
 export interface StoryReadinessReport {
@@ -88,6 +114,7 @@ export interface RequirementCoverageEntry {
   readonly requirementRevisionId: RequirementRevisionId;
   readonly coveringStoryIds: readonly StoryId[];
   readonly coverageCount: number;
+  readonly scenarioCoveredStoryIds?: readonly StoryId[];
 }
 
 export interface BaselineRequirementCoverage {
@@ -99,6 +126,7 @@ export interface BaselineRequirementCoverage {
   readonly coveredRequirements: readonly RequirementCoverageEntry[];
   readonly uncoveredRequirementRevisionIds: readonly RequirementRevisionId[];
   readonly multiCoveredRequirements: readonly RequirementCoverageEntry[];
+  readonly scenarioUncoveredRequirementRevisionIds?: readonly RequirementRevisionId[];
   readonly isFullyCovered: boolean;
   readonly computedAt: Instant;
 }
@@ -478,6 +506,152 @@ export function evaluateStoryReadiness(
     }
   }
 
+  // --------------------------------------------------------------------------
+  // Rule 11-14: Rich AC, Architecture AC, Visual AC, and Executable Dependencies
+  // --------------------------------------------------------------------------
+  const nonExecIds = [
+    ...(context.nonExecutableDependencyIds ?? []),
+    ...(policy?.nonExecutableDependencyIds ?? [])
+  ];
+  const excludedSeedIds = context.excludedOperatorSeedTaskIds ?? [];
+
+  // Rule 14: story-dependencies-executable-and-justified
+  const nonExecViolations: string[] = [];
+  for (const depId of dependencies) {
+    const reason = isNonExecutableDependencyId(depId, {
+      excludedOperatorSeedTaskIds: excludedSeedIds,
+      nonExecutableDependencyIds: nonExecIds
+    });
+    if (reason) {
+      nonExecViolations.push(`${depId}: ${reason}`);
+    }
+  }
+  const missingRationaleDeps: string[] = [];
+  if (story.richSpecification || policy?.requireDependencyRationale) {
+    const linkMap = new Map(
+      (story.richSpecification?.prerequisiteLinks ?? []).map((l) => [l.storyId as string, l])
+    );
+    for (const depId of dependencies) {
+      const link = linkMap.get(depId);
+      if (!link || !link.rationale || link.rationale.trim().length === 0) {
+        missingRationaleDeps.push(depId);
+      }
+    }
+  }
+  if (nonExecViolations.length > 0 || missingRationaleDeps.length > 0) {
+    const affected = Array.from(
+      new Set([
+        ...dependencies.filter((d) =>
+          Boolean(
+            isNonExecutableDependencyId(d, {
+              excludedOperatorSeedTaskIds: excludedSeedIds,
+              nonExecutableDependencyIds: nonExecIds
+            })
+          )
+        ),
+        ...missingRationaleDeps
+      ])
+    ).sort();
+    const parts: string[] = [];
+    if (nonExecViolations.length > 0) {
+      parts.push(`Non-executable dependencies: ${nonExecViolations.join('; ')}`);
+    }
+    if (missingRationaleDeps.length > 0) {
+      parts.push(`Missing producer-consumer rationale for: [${missingRationaleDeps.join(', ')}]`);
+    }
+    failures.push({
+      ruleId: 'story-dependencies-executable-and-justified',
+      message: parts.join('. '),
+      affectedIds: Object.freeze(affected)
+    });
+  } else {
+    passedRules.push('story-dependencies-executable-and-justified');
+  }
+
+  // Rules 11, 12, 13: Rich AC, Architecture AC, Visual AC
+  const shouldEvaluateRichAc =
+    Boolean(story.richSpecification) ||
+    policy?.requireRichAcceptanceCriteria === true ||
+    policy?.requireArchitectureAc === true ||
+    (policy?.requireVisualAcForUi === true && Boolean(context.isUiStory));
+
+  if (!shouldEvaluateRichAc) {
+    passedRules.push('rich-acceptance-criteria-complete');
+    passedRules.push('architecture-ac-valid');
+    passedRules.push('visual-ac-valid');
+  } else {
+    const richVal = validateStoryRichSpecification(story, {
+      isUiStory: context.isUiStory ?? Boolean(story.richSpecification?.visualAc),
+      architecturePolicy:
+        policy?.requireArchitectureAc === false ? undefined : context.architecturePolicy,
+      activePolicyExceptions: context.activePolicyExceptions,
+      architectureFoundation: context.architectureFoundation,
+      visualIntentContract:
+        policy?.requireVisualAcForUi === false ? undefined : context.visualIntentContract,
+      excludedOperatorSeedTaskIds: excludedSeedIds,
+      nonExecutableDependencyIds: nonExecIds
+    });
+
+    const archCodes = new Set([
+      'MISSING_ARCHITECTURE_POLICY_REF',
+      'GENERIC_ARCHITECTURE_CHECKLIST',
+      'MISSING_ARCHITECTURE_VERIFICATION',
+      'MISSING_SEEDED_VS_STORY_WORK_DISTINCTION',
+      'OPERATOR_TASK_AS_EXECUTABLE_WORK'
+    ]);
+    const visualCodes = new Set([
+      'MISSING_VISUAL_CONTRACT_REF',
+      'MISSING_UI_SCREEN_STATE_OR_VIEWPORT',
+      'MISSING_UI_RESPONSIVE_OR_A11Y_EXPECTATION',
+      'ARBITRARY_PIXEL_IDENTITY_CHECK'
+    ]);
+    const depCodes = new Set(['NON_EXECUTABLE_PREREQUISITE', 'MISSING_PREREQUISITE_RATIONALE']);
+
+    const archIssues = richVal.issues.filter(
+      (i) => i.severity === 'error' && archCodes.has(i.code)
+    );
+    const visualIssues = richVal.issues.filter(
+      (i) => i.severity === 'error' && visualCodes.has(i.code)
+    );
+    const coreRichIssues = richVal.issues.filter(
+      (i) =>
+        i.severity === 'error' &&
+        !archCodes.has(i.code) &&
+        !visualCodes.has(i.code) &&
+        !depCodes.has(i.code)
+    );
+
+    if (coreRichIssues.length > 0) {
+      failures.push({
+        ruleId: 'rich-acceptance-criteria-complete',
+        message: coreRichIssues.map((i) => i.message).join('; '),
+        affectedIds: Object.freeze([story.id])
+      });
+    } else {
+      passedRules.push('rich-acceptance-criteria-complete');
+    }
+
+    if (archIssues.length > 0) {
+      failures.push({
+        ruleId: 'architecture-ac-valid',
+        message: archIssues.map((i) => i.message).join('; '),
+        affectedIds: Object.freeze([story.id])
+      });
+    } else {
+      passedRules.push('architecture-ac-valid');
+    }
+
+    if (visualIssues.length > 0) {
+      failures.push({
+        ruleId: 'visual-ac-valid',
+        message: visualIssues.map((i) => i.message).join('; '),
+        affectedIds: Object.freeze([story.id])
+      });
+    } else {
+      passedRules.push('visual-ac-valid');
+    }
+  }
+
   const isReady = failures.length === 0;
   const status: StoryReadinessStatus = isReady ? 'implementation-ready' : 'not-ready';
 
@@ -501,6 +675,7 @@ export function computeRequirementCoverage(
   const coveredRequirements: RequirementCoverageEntry[] = [];
   const uncoveredRequirementRevisionIds: RequirementRevisionId[] = [];
   const multiCoveredRequirements: RequirementCoverageEntry[] = [];
+  const scenarioUncoveredRequirementRevisionIds: RequirementRevisionId[] = [];
 
   for (const reqRevId of baseline.requirementRevisions) {
     const coveringStories = stories.filter((story) => {
@@ -510,15 +685,33 @@ export function computeRequirementCoverage(
       return story.scenarios.some((sc) => sc.requirementRevisionIds.includes(reqRevId));
     });
 
+    const scenarioCoveringStoryIds = stories
+      .filter(
+        (story) =>
+          story.scenarios.some((sc) => sc.requirementRevisionIds.includes(reqRevId)) ||
+          Boolean(
+            story.richSpecification?.behavioralAc.some((ac) =>
+              ac.requirementRevisionIds.includes(reqRevId)
+            )
+          )
+      )
+      .map((s) => s.id as string)
+      .sort();
+
     const coveringStoryIds = coveringStories.map((s) => s.id as string).sort();
 
     if (coveringStoryIds.length === 0) {
       uncoveredRequirementRevisionIds.push(reqRevId);
+      scenarioUncoveredRequirementRevisionIds.push(reqRevId);
     } else {
+      if (scenarioCoveringStoryIds.length === 0) {
+        scenarioUncoveredRequirementRevisionIds.push(reqRevId);
+      }
       const entry: RequirementCoverageEntry = Object.freeze({
         requirementRevisionId: reqRevId,
         coveringStoryIds: Object.freeze(coveringStoryIds as StoryId[]),
-        coverageCount: coveringStoryIds.length
+        coverageCount: coveringStoryIds.length,
+        scenarioCoveredStoryIds: Object.freeze(scenarioCoveringStoryIds as StoryId[])
       });
       coveredRequirements.push(entry);
       if (coveringStoryIds.length > 1) {
@@ -534,6 +727,7 @@ export function computeRequirementCoverage(
   multiCoveredRequirements.sort((a, b) =>
     a.requirementRevisionId.localeCompare(b.requirementRevisionId)
   );
+  scenarioUncoveredRequirementRevisionIds.sort((a, b) => a.localeCompare(b));
 
   const totalRequirements = baseline.requirementRevisions.length;
   const isFullyCovered = totalRequirements > 0 && uncoveredRequirementRevisionIds.length === 0;
@@ -547,6 +741,7 @@ export function computeRequirementCoverage(
     coveredRequirements: Object.freeze(coveredRequirements),
     uncoveredRequirementRevisionIds: Object.freeze(uncoveredRequirementRevisionIds),
     multiCoveredRequirements: Object.freeze(multiCoveredRequirements),
+    scenarioUncoveredRequirementRevisionIds: Object.freeze(scenarioUncoveredRequirementRevisionIds),
     isFullyCovered,
     computedAt: computedAt ?? now()
   });
diff --git a/packages/domain/src/requirements/errors.ts b/packages/domain/src/requirements/errors.ts
index d3f4be9..9d67b67 100644
--- a/packages/domain/src/requirements/errors.ts
+++ b/packages/domain/src/requirements/errors.ts
@@ -83,6 +83,27 @@ export class StoryDependencyCycleError extends StoryDependencyGraphError {
   }
 }
 
+export class NonExecutableStoryDependencyError extends StoryDependencyGraphError {
+  constructor(
+    public readonly storyId: string,
+    public readonly dependencyId: string,
+    public readonly reason: string
+  ) {
+    super(`Story '${storyId}' references non-executable dependency '${dependencyId}': ${reason}`);
+  }
+}
+
+export class MissingStoryDependencyRationaleError extends StoryDependencyGraphError {
+  constructor(
+    public readonly storyId: string,
+    public readonly dependencyId: string
+  ) {
+    super(
+      `Story '${storyId}' dependency on '${dependencyId}' requires a non-empty producer-consumer rationale`
+    );
+  }
+}
+
 export class EmptySourceContentError extends DomainError {
   constructor(message = 'Source content must be non-empty after trimming whitespace') {
     super(message);
diff --git a/packages/domain/src/requirements/index.ts b/packages/domain/src/requirements/index.ts
index a319a4f..6458006 100644
--- a/packages/domain/src/requirements/index.ts
+++ b/packages/domain/src/requirements/index.ts
@@ -19,5 +19,6 @@ export * from './PolicyConstraintRevision.js';
 export * from './EngineeringDecision.js';
 export * from './AuthorityBundle.js';
 export * from './Story.js';
+export * from './StoryAcceptanceCriteriaValidator.js';
 export * from './StoryReadiness.js';
 export * from './StoryDependencyGraph.js';
diff --git a/packages/domain/test/unit/StoryReadiness.test.ts b/packages/domain/test/unit/StoryReadiness.test.ts
index 2a844de..88459a2 100644
--- a/packages/domain/test/unit/StoryReadiness.test.ts
+++ b/packages/domain/test/unit/StoryReadiness.test.ts
@@ -113,7 +113,7 @@ describe('StoryReadiness and RequirementCoverage', () => {
       expect(report.isReady).toBe(true);
       expect(report.status).toBe('implementation-ready');
       expect(report.failures).toHaveLength(0);
-      expect(report.passedRules).toHaveLength(10);
+      expect(report.passedRules).toHaveLength(14);
       expect(report.passedRules).toContain('baseline-exists');
       expect(report.passedRules).toContain('requirement-revisions-belong-to-baseline');
       expect(report.passedRules).toContain('requirements-accepted-and-clear');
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

- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-144`.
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
    "received": "HIGH",
    "code": "invalid_enum_value",
    "options": [
      "critical",
      "high",
      "medium",
      "low",
      "P0",
      "P1",
      "P2",
      "P3"
    ],
    "path": [
      "new_findings",
      0,
      "severity"
    ],
    "message": "Invalid enum value. Expected 'critical' | 'high' | 'medium' | 'low' | 'P0' | 'P1' | 'P2' | 'P3', received 'HIGH'"
  },
  {
    "code": "invalid_type",
    "expected": "string",
    "received": "undefined",
    "path": [
      "new_findings",
      0,
      "evidence"
    ],
    "message": "Required"
  },
  {
    "code": "invalid_type",
    "expected": "string",
    "received": "undefined",
    "path": [
      "new_findings",
      0,
      "rationale"
    ],
    "message": "Required"
  },
  {
    "code": "invalid_type",
    "expected": "string",
    "received": "undefined",
    "path": [
      "new_findings",
      0,
      "minimal_correction"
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
