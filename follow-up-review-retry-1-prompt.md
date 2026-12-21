You are performing a follow-up review of code changes made in response to earlier review findings.

> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.

## CONTEXT

## WORKSPACE CONSTRAINTS

Your working directory is a dedicated git worktree with the repository's complete history. Run all commands from it. Do NOT cd to or read paths outside this directory — external-directory access is automatically rejected. git log, git diff, etc. work here directly.

.ai-orchestrator.local.json, if one exists, lives only in the main checkout and is intentionally not copied into your worktree — it is operator-machine-specific and not part of your task. Do not search for it or read it outside this directory. Reason about configuration using only .ai-orchestrator.json in your own working directory; treat it as the effective config for your task.

Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129
Issue number: 129

Issue description & acceptance criteria:
# Founder MVP 3.3 — Cross-source gap and contradiction analysis

## Objective

Identify material gaps, ambiguity and conflicts before a founder approves implementation scope.

## Depends On

- #128

## Context and scope

Extend existing candidate finding and evaluation model with evidence-grounded checks for actors/permissions, business rules, state transitions, temporal/cardinality, error/recovery, data, integration and applicable NFRs. Compare intended versus observed repository capability and planned work. Use independent analytical pass where justified; deduplicate findings by stable identity, rank material blockers and explain impact. Preserve advisory vs deterministic distinctions.

## Architecture constraints

Preserve existing Clean Architecture, provider-neutral generation and deterministic enforcement; reuse canonical requirements/finding/reconciliation primitives. Treat repository and uploaded content as untrusted evidence. Material product decisions require authenticated founder authority; no automated sign-off. Enforce product/initiative scope in every persistence and API boundary.

## External design artifact integration (MVP scope amendment)

Analyze known design-derived candidates against business/policy requirements and observed repository UI; identify ambiguous interactions, state/permission gaps, design-system conflicts and missing evidence. Use only actual available observations; do not infer unseen pixels or unimplemented behavior. Full external design round trip is #161.

## Acceptance Criteria

- [ ] A supplied design observation showing an ambiguous destructive control or missing error behavior produces a traceable material finding; visual intent cannot silently override canonical policy.

- [ ] Conflicting source claims, missing authorization, ambiguous state transition and existing-capability overlap are surfaced as traceable findings in fixtures.
- [ ] Findings distinguish material blockers from advisory suggestions and cite supporting or missing evidence without inventing facts.
- [ ] Repeated analysis updates/supersedes findings safely rather than duplicating them; already resolved decisions are respected unless inputs changed.
- [ ] Versioned adversarial evaluation includes positive/negative fixtures, misses and false positives; no claim of exhaustive detection.

## Validation

Add focused unit, integration, failure/recovery and browser tests as applicable; use deterministic fixtures for CI, run repository quality gates. Report actual results and known limitations.

## Explicitly Out of Scope

No fixed invented quality threshold, web research or automatic business decisions.

## Exit Gate

Listed behavior is demonstrable in tests and the documented local workflow; known blockers fail closed and historical evidence survives.

## Tracking

Founder MVP E3 tracking epic #112 (not an execution dependency).


Issue comments:


Design document:
# Design Document: Issue #129 — Cross-Source Gap and Contradiction Analysis

## 1. Objective & Scope

Issue #129 extends the discovery and requirements compilation pipeline built in #127 and #128 so that material gaps, ambiguities, cross-source contradictions, repository capability overlaps, and design-vs-policy/UI conflicts are identified, ranked, and explained **before** a founder approves implementation scope.

This design builds directly on the existing Clean Architecture (`packages/domain` -> `packages/contracts` -> `apps/orchestrator` -> `apps/web`) and reuses canonical primitives (`CandidateFinding`, `RequirementRevision`, `PolicyConstraintRevision`, `ContextManifest`, `RepositoryContextSnapshot`, `ConfirmedDesignObservation`, `ReconcileRequirementsUseCase`, `DiscoveryCompilationStagePipeline`, and the versioned evaluation harness).

### Explicitly Out of Scope
- No fixed invented quality/pass threshold (e.g., no 90%/95% software gate).
- No external web research.
- No automatic business decisions or automated sign-off.
- Full external design round trip (brief generation, re-import, visual intent approval) belongs to #161.
- Grouping findings into founder clarification proposals belongs to #130.

---

## 2. Key Architectural & Domain Decisions

### 2.1 Extending `CandidateFinding` (Backward-Compatible, Fail-Closed)

`packages/domain/src/requirements/CandidateFinding.ts` currently defines 9 `FINDING_TYPES`, 4 `FINDING_DISPOSITIONS`, and `DISCOVERED_BY`. We extend it additively without breaking any Phase 1–4 callers or stored records:

1. **Additive `FINDING_TYPES`** (preserving all 9 existing types):
   - Existing: `contradiction`, `missing-authorization`, `incomplete-state-machine`, `missing-failure-recovery`, `undefined-cardinality`, `temporal-ambiguity`, `data-boundary-ambiguity`, `unsupported-assumption`, `subjective-normative-language`.
   - Added:
     - `capability-overlap`: intended feature requirement overlaps or diverges from observed repository implementation or planned work (issues/PRs).
     - `integration-gap`: missing or ambiguous external integration contract, API/webhook boundary, or dependency specification.
     - `nfr-gap`: missing or ambiguous applicable non-functional requirement (latency, throughput, availability, security/privacy, accessibility).
     - `design-conflict`: design-derived candidate or confirmed observation conflicts with canonical business/policy requirements, design-system rules, or observed repository UI.
     - `design-interaction-ambiguity`: ambiguous destructive control, missing confirmation/undo, or missing UI loading/empty/error/permission state in actual design observations.

2. **Materiality / Severity (`FindingSeverity`) & Fail-Closed Baseline Gates**:
   - `FINDING_SEVERITIES = ['blocker', 'advisory'] as const`.
   - `severity?: FindingSeverity` on `CandidateFinding`.
   - **Fail-closed default**: Domain helper `isBlockingCandidateFinding(finding)` returns `finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker'`. Legacy findings without `severity` remain blockers, preserving 100% backward compatibility with Phase 1–4 baseline creation and story readiness tests.
   - Advisory findings (`severity === 'advisory'`) do **not** block `CreateRequirementsBaselineUseCase`, `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, `FilesystemRequirementsRepository.saveRequirementsBaselineConditional`, `selectBlockingFindings`, or `StoryReadiness` Rule 5 (`no-blocking-open-findings`), while material blockers fail closed across all of them.
   - **Initiative-level blockers with empty `affectedRequirementRevisions`**: Issue #129 introduces scope-wide blockers (such as a `ConfirmedDesignObservation` showing an unguarded destructive control or missing error behavior before any requirement revision exists, or a design-system vs. observed repo UI conflict) that legitimately have `affectedRequirementRevisions: []`. For non-legacy `InitiativeScope` (`!isLegacyScope(scope)`), any finding satisfying `isBlockingCandidateFinding(finding)` with `affectedRequirementRevisions.length === 0` **must fail closed** in:
     - `selectBlockingFindings` (when `scope` is non-legacy),
     - `CreateRequirementsBaselineUseCase` (including its unaudited-disposition check for non-`OPEN` findings with `affectedRequirementRevisions.length === 0` in non-legacy scopes),
     - `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, and
     - `FilesystemRequirementsRepository.saveRequirementsBaselineConditional`.
     `BlockingFindingMatch` makes `affectedRevisionId`, `matchedRevisionId`, and `proposedRevisionId` optional (`?: RequirementRevisionId`), and `BlockedByOpenFindingsError` formats scope-wide blockers cleanly when `matchedRevisionId` is absent. Existing legacy global-scope (`isLegacyScope(scope)`) behavior is preserved untouched for Phase 1–4 tests.

3. **Deterministic vs. Advisory Provenance (`FindingAnalysisSource`)**:
   - Retain `discoveredBy` (`'model' | 'heuristic' | 'artifact-validation' | 'human'`) and add optional `analysisSource?: 'deterministic' | 'independent-model' | 'compilation-model' | 'human'`.
   - Deterministic structural checks always record `discoveredBy: 'heuristic'`, `analysisSource: 'deterministic'`.
   - Independent analytical pass findings record `discoveredBy: 'model'`, `analysisSource: 'independent-model'`.
   - First-pass compiler findings (`CompileRequirementsUseCase`) record `discoveredBy: 'model'`, `analysisSource: 'compilation-model'`.
   - This makes the advisory-vs-deterministic distinction explicit in domain state, persistence, API responses, and UI, without conflating declared/requested requirements with verified deterministic checks.

4. **Impact, Missing Evidence, Priority Ranking, and Stable Identity**:
   - `impact?: string` (bounded, e.g. max 2000 chars): concrete explanation of what breaks or remains ambiguous if unresolved.
   - `missingEvidence?: readonly string[]`: explicit list of missing evidence items / unanswered questions without inventing facts.
   - `priorityRank?: number`: deterministic positive integer rank (`>= 1`, `1` = highest priority material blocker).
   - `stableKey?: string`: lowercase 64-char SHA-256 hex digest computed from `buildCanonicalFindingStableKeyInput(...)` in `packages/domain` over `{ type, sortedAffectedRequirementIds (logical RequirementId, NOT volatile revision IDs), sortedCanonicalEvidenceAnchors (sourceRevisionId/policyRevisionId/designArtifactId/snapshotId + locator), optional subjectKey }`.
     - **Rationale**: In #128, `CompileRequirementsUseCase.findingFingerprint` included `affectedRequirementRevisions` and normalized `rationale` prose. Rephrasing a rationale or revising a requirement caused duplicate findings on re-analysis. Anchoring `stableKey` on logical `RequirementId`s and canonical evidence locators guarantees stable deduplication across Stage 1, Stage 2, and repeated runs.
     - **Stage 1 Alignment & Fallback**: `CompileRequirementsUseCase` is updated to populate `analysisSource: 'compilation-model'`, `severity` (default `'blocker'`), canonical `stableKey`, and `inputDigest` on created findings. For any pre-existing or legacy finding lacking `stableKey`, `AnalyzeDiscoveryGapsUseCase` computes a fallback canonical `stableKey` from its `type`, logical `RequirementId`s (resolved from `affectedRequirementRevisions` where available), and `evidence` anchors so Stage 1 and legacy findings deduplicate and supersede cleanly.
   - `inputDigest?: string`: lowercase 64-char SHA-256 hex digest computed via a shared `computeAnalysisInputDigest(...)` helper used by both Stage 1 (`CompileRequirementsUseCase`) and Stage 2 (`AnalyzeDiscoveryGapsUseCase`) over the exact analysis inputs: pinned `ContextManifest.contextHash` (or sorted active `SourceRevisionId`s when unpinned), sorted in-scope `RequirementRevisionId`s, active `PolicyConstraintRevisionId`s, repository snapshot ID, and canonicalized `ConfirmedDesignObservation`s.
   - `supersedesFindingId?: FindingId` and `supersededByFindingId?: FindingId`: immutable lineage links between superseded and successor findings.

5. **Safe Supersession via `SUPERSEDED` Disposition & Conditional Invariants**:
   - Add `'SUPERSEDED'` to `FINDING_DISPOSITIONS`.
   - **Why `SUPERSEDED` as a disposition rather than an orthogonal flag**:
     - Existing SQL and domain gates (`WHERE disposition = 'OPEN'` in `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, `selectBlockingFindings`, `StoryReadiness`, `GetEngineeringHandoffBundleUseCase`) immediately treat `SUPERSEDED` findings as non-blocking without fragile multi-column conditions.
     - `IRequirementsRepository.transitionCandidateFinding(superseded, record, 'OPEN')` already provides optimistic locking (`expectedCurrentDisposition = 'OPEN'`) and atomic `FindingReconciliationRecord` insertion in both Postgres and Filesystem adapters.
     - `CreateRequirementsBaselineUseCase` verifies that non-OPEN findings affecting proposed lineage (or scope-wide in non-legacy initiatives) have a matching `FindingReconciliationRecord`; writing an atomic `OPEN -> SUPERSEDED` reconciliation record (citing the successor `FindingId`) satisfies that audit invariant automatically while preserving full historical evidence.
   - **Bidirectional Conditional Invariants** (enforced in `createCandidateFinding`, `supersedeFinding`, `transitionCandidateFinding`, and Migration `015` `CHECK` constraints):
     1. `(disposition === 'SUPERSEDED') <=> (supersededByFindingId !== undefined)` (SQL: `(disposition = 'SUPERSEDED') = (superseded_by_finding_id IS NOT NULL)`).
     2. No self-supersession: `supersedesFindingId !== id` and `supersededByFindingId !== id` (SQL: `supersedes_finding_id <> id AND superseded_by_finding_id <> id`).
     3. Format/range guards: when present, `stableKey` and `inputDigest` match `^[0-9a-f]{64}$`, and `priorityRank >= 1`.
   - **Adapter Transition & Immutability**: Both `PostgresRequirementsRepository.transitionCandidateFinding` and `FilesystemRequirementsRepository.transitionCandidateFinding` persist `supersededByFindingId` (`superseded_by_finding_id`) on `OPEN -> SUPERSEDED` transitions and enforce immutability of `severity`, `stableKey`, `inputDigest`, `analysisSource`, `impact`, `missingEvidence`, and `supersedesFindingId` during transitions.
   - **Guardrails on `ReconcileRequirementsUseCase`**:
     - `dispositionFinding` explicitly rejects manual `disposition: 'SUPERSEDED'` with `InvalidTransitionError` (only system re-analysis supersession may set `SUPERSEDED`).
     - `reopenFinding` rejects reopening a `SUPERSEDED` finding (the active successor finding must be acted on instead).

---

### 2.2 Deduplication, Supersession & Resolved-Decision Respect Semantics (AC4)

Implemented as a pure domain planner `reconcileAnalyzedFindings(...)` in `packages/domain/src/requirements/FindingAnalysis.ts`:

1. **Within-run deduplication**: If Stage 1, deterministic checks (Layer A), and/or the independent model pass (Layer B) produce findings with the same `stableKey`, they are merged into a single candidate:
   - Stronger severity wins (`blocker` > `advisory`).
   - `evidence` and `missingEvidence` are unioned and deduplicated.
   - Deterministic provenance (`analysisSource: 'deterministic'`) is preserved when present; rationale and impact keep the most informative explanation.
2. **Cross-run reconciliation against existing findings in the same `InitiativeScope`** (matched by `stableKey`, or fallback canonical `stableKey` when `existing.stableKey` is `undefined`, taking the latest non-`SUPERSEDED` finding for that key):
   - **Existing is `RESOLVED` | `DISMISSED_FALSE_POSITIVE` | `ACCEPTED_RISK`**:
     - If `existing.inputDigest === currentInputDigest`: **Respect the founder's decision** — do not duplicate, do not reopen, and do not emit a new OPEN finding.
     - If `existing.inputDigest !== currentInputDigest` (inputs changed — e.g., new source revision, revised requirement, new policy constraint, updated repo snapshot, or new design observation): **Preserve the historical resolved finding untouched** and persist a new `OPEN` successor finding with `supersedesFindingId: existing.id`, the new `inputDigest`, and rationale noting that inputs changed since the prior decision.
   - **Existing is `OPEN`**:
     - If materially unchanged (same `type`, `severity`, `affectedRequirementRevisions`, `evidence`, `missingEvidence`, `impact`, `inputDigest`, and `stableKey` already recorded): **Reuse** existing OPEN finding (no duplicate).
     - If inputs or finding details changed: **Supersede safely** — persist new `OPEN` successor finding `next` with `supersedesFindingId: existing.id`, and atomically transition `existing` from `OPEN` to `SUPERSEDED` with `supersededByFindingId: next.id` and a `FindingReconciliationRecord`.
   - **No existing finding for `stableKey`**: Persist new `OPEN` finding.

---

### 2.3 Two-Layer Cross-Source Analysis Engine (`AnalyzeDiscoveryGapsUseCase`)

`AnalyzeDiscoveryGapsUseCase` (in `apps/orchestrator/src/application/use-cases/AnalyzeDiscoveryGapsUseCase.ts`) runs as **Stage 2 (`analyze-gaps-and-contradictions`)** of `DiscoveryCompilationStagePipeline` (between `compile-candidate-requirements` and `finalize-session-snapshot`) and is also callable directly via `POST /api/products/:productId/discovery-sessions/:sessionId/analyze` or the evaluation harness.

#### Session Read Visibility & `SUPERSEDED` Contract
`GetDiscoverySessionUseCase` resolves initiative-scoped findings directly from `requirementsRepository.listCandidateFindings(session.scope)` (rather than only `latestJob.resultRefs` and `session.resultRefs`), ensuring findings created or superseded by direct `/analyze` calls are immediately reflected on `GET /api/products/:productId/discovery-sessions/:sessionId`. `compiledFindings` returns active non-`SUPERSEDED` findings sorted by `priorityRank` ascending, while historical `SUPERSEDED` findings are returned in a separate `supersededFindings` array for full auditability without cluttering active findings.

#### Canonical `EvidenceReference` Format & Policy Allowlist
`PolicyConstraintRevision` has `id: PolicyConstraintRevisionId` and `policyConstraintId: PolicyConstraintId` (no `SourceRevisionId`). To support traceable `design-conflict` and policy-contradiction citations in both Layer A and Layer B:
- **Canonical `EvidenceReference` encoding**: `sourceRevisionId = createSourceRevisionId(policyRevision.id)` (e.g., `POL-RETENTION@r1`) and `locator = createEvidenceLocator('policy:' + policyRevision.policyConstraintId + '@r' + policyRevision.revision)` (e.g., `policy:POL-RETENTION@r1`).
- **Layer B allowlist registration**: `AnalyzeDiscoveryGapsUseCase` loads all in-scope active `PolicyConstraintRevision`s (both product-scoped and initiative-scoped via `listPolicyConstraintIds(scope)` and `listPolicyConstraintRevisions`) and registers their `policyRevision.id` and canonical `policy:<policyConstraintId>@r<revision>` locator in the strict evidence scope validator. Any out-of-scope or fabricated policy reference is rejected.

#### Layer A: Deterministic Structural & Cross-Source Checks (`discoveredBy: 'heuristic'`, `analysisSource: 'deterministic'`)
Conservative, high-precision, zero-hallucination checks over actual persisted evidence:

1. **External Design Observation & Policy/UI Checks (AC1, REQ-DESIGN-1)**:
   - Operates **only** on actual `ConfirmedDesignObservation`s, inert design text assets (`ResolvedContextEvidence.designTextContents`), and design-derived `RequirementRevision`s (`evidenceBasis: 'design-observed-element' | 'design-inferred-behavior'`). Never inspects uninlined binary assets or infers unseen pixels.
   - **Ambiguous destructive control**: Detects destructive control descriptions (e.g., delete/remove/purge/revoke/wipe/permanently archive) in confirmed design observations or inert design text where no compiled requirement or observation defines confirmation, undo/recovery, or authorization -> emits `blocker` finding (`design-interaction-ambiguity`) citing the exact `#observation:` or `:file:` locator with explicit `missingEvidence`.
   - **Missing error/recovery behavior on interactive design controls**: Detects mutation/submission/destructive design observations lacking any `failure-behavior` requirement or documented error state -> emits `blocker` finding (`missing-failure-recovery` or `design-interaction-ambiguity`) citing the observation locator and explicit `missingEvidence`.
   - **Visual intent vs. canonical policy conflict**: Compares design observations and design-derived candidates against active `PolicyConstraintRevision`s and `ACCEPTED` canonical requirements (e.g., policy mandates approval/role/retention/confirmation that a design observation omits or bypasses) -> emits `blocker` finding (`design-conflict`) citing both the canonical policy locator (`policy:<policyConstraintId>@r<revision>`) / canonical requirement evidence and the design locator, explicitly stating that visual intent cannot silently override canonical policy.
   - **Design-system / observed repository UI conflict**: Surfaces conflicts between pinned `ContextManifest.designContext` and `RepositoryContextSnapshot.designEvidence` (observed component libraries/tokens or snapshot design contradictions) as traceable `design-conflict` findings citing both locators.

2. **Intended vs. Observed Repository Capability & Planned Work (AC2)**:
   - Loads full `RepositoryContextSnapshot` when `contextManifest.repositorySnapshot` is pinned.
   - Compares compiled candidate requirements against `snapshot.capabilityMap.entries` (`observed_implementation`, `planned_work`, `uncertainty`) using deterministic domain-term overlap (with stopword filtering and minimum meaningful token threshold to avoid false positives on unrelated domains) and surfaces `snapshot.capabilityMap.contradictions`.
   - Emits traceable `capability-overlap` findings citing BOTH the candidate requirement's source locator AND the repository snapshot locator (`repo:<snapshotId>:file:<path>` or `repo:<snapshotId>:capabilities`), distinguishing existing implementation overlap from planned-work (open issue/PR) overlap.

3. **8-Dimension Structural Gap Checks (AC2, AC3)**:
   - **Actors/permissions**: Privileged/destructive/approval actions lacking an `actors-permissions` rule or explicit role boundary -> `missing-authorization` (`blocker`).
   - **State transitions**: `lifecycle-state` requirements describing states with missing terminal/transition/error paths -> `incomplete-state-machine` (`blocker`).
   - **Error/recovery**: `integration` or state-mutating requirements with no `failure-behavior` coverage -> `missing-failure-recovery` (`blocker` for critical mutations/integrations, `advisory` otherwise).
   - **Temporal / cardinality / data / integration / NFR / subjective language**: High-confidence structural ambiguity checks (e.g., ungrounded `ASSUMED` requirements -> `unsupported-assumption`; subjective unquantified SLA terms like "fast"/"soon"/"highly available" in NFRs -> `nfr-gap` or `subjective-normative-language` as `advisory` unless blocking).

#### Layer B: Independent Analytical Pass (`discoveredBy: 'model'`, `analysisSource: 'independent-model'`)
- **When justified**: Runs when `runIndependentPass !== false` and the scope has multi-source evidence, policy constraints, repository snapshot, design observations/artifacts, or `>= 2` candidate requirements.
- **Prompt & Untrusted Evidence Isolation**: Separate critic prompt wrapping all source text, repo capabilities, and inert design text in `<<<UNTRUSTED_EVIDENCE>>>` blocks; includes active policy constraints (with their canonical `policy:<id>@r<rev>` locators), compiled candidate requirements, confirmed design observations, and an explicit 8-dimension + repo-overlap + design-vs-policy checklist, plus anti-false-positive rules (no findings on partitioned thresholds or semantically equivalent paraphrases).
- **Deterministic Validation Gate**: Validates output with `CrossSourceAnalysisResponseDtoSchema`, verifies every `evidence` locator against the exact allowed scope (source revisions, repo snapshot locators, in-scope active `PolicyConstraintRevision` locators, and text-only visual guardrails, throwing `FabricatedVisualObservationError` if any uninspected binary asset or unconfirmed `#observation:` locator is cited), and rejects findings with ungrounded references.
- **Provider-Neutrality & CI Determinism**: `DeterministicFallbackGateway` recognizes the independent analyzer prompt header and produces deterministic, locator-grounded responses for credential-free CI and browser tests.

#### Layer C: Deterministic Priority Ranking
`rankCandidateFindings(...)` in `packages/domain/src/requirements/FindingAnalysis.ts` orders active findings deterministically:
1. Severity tier: `blocker` before `advisory`.
2. Risk tier by `FindingType`: (1) `design-conflict`, `contradiction`, `missing-authorization`, `design-interaction-ambiguity` -> (2) `missing-failure-recovery`, `incomplete-state-machine`, `capability-overlap` -> (3) `data-boundary-ambiguity`, `integration-gap`, `nfr-gap`, `temporal-ambiguity`, `undefined-cardinality` -> (4) `unsupported-assumption`, `subjective-normative-language`.
3. Tie-breakers: deterministic provenance before advisory-model, affected requirement count descending, lexical `stableKey` / `id`.

---

### 2.4 Versioned Adversarial Evaluation (`corpus.v3.json`) (AC5)

- Preserve `corpus.v1.json` and `corpus.v2.json` unchanged so all existing Phase 1–4 evaluation tests remain green.
- Add `apps/orchestrator/test/evaluation/manifests/corpus.v3.json` (`corpusVersion: "v3.0"`) containing the 16 v2 fixtures plus new positive and negative fixtures for #129:
  - Positive: `design-destructive-control-ambiguity`, `design-policy-override-conflict`, `capability-overlap-existing-repo`, `cross-source-integration-and-nfr-gaps`.
  - Negative (false-positive traps): `false-positive-design-compliant-destructive-control`, `false-positive-distinct-capability-non-overlap`.
- Extend `EvaluationFixtureDtoSchema` with optional `repositorySnapshot` and `designObservations` fixture inputs (fully backward-compatible with v1/v2) and extend `FIXTURE_CATEGORIES` additively.
- Extend `EvaluateRequirementsCompilerUseCase` and `renderEvaluationReport` to optionally run `AnalyzeDiscoveryGapsUseCase` on fixtures, report per-category TP/FP/FN (misses and false positives), and include an explicit **non-exhaustiveness statement** (no claim of exhaustive detection, no invented quality threshold).

---

## 3. Assumptions & Constraints

1. **Legacy finding compatibility**: Existing `candidate_findings` rows with `NULL` `severity` are treated as `'blocker'` (fail-closed) everywhere. Legacy global-scope baseline behavior (`isLegacyScope(scope)`) is preserved for Phase 1–4 tests.
2. **No `node:crypto` in `packages/domain`**: In accordance with `.dependency-cruiser.cjs`, `packages/domain` constructs canonical stable-key input strings and validates 64-char SHA-256 hex strings; SHA-256 hashing is performed in `apps/orchestrator`.
3. **Stage pipeline backward compatibility**: `DiscoveryCompilationStagePipeline` increases from 3 to 4 stages (`validate-scope-and-inputs`, `compile-candidate-requirements`, `analyze-gaps-and-contradictions`, `finalize-session-snapshot`). Product-scoped discovery jobs skip Stage 2 cleanly; `totalStages` is derived from `pipeline.stages.length` (4).
4. **Downstream Consumer Traceability**:
   - Issue #130 (Contextual clarification proposals) will consume `CandidateFinding.severity`, `priorityRank`, `impact`, `missingEvidence`, and `stableKey` to generate grouped founder decision requests. This PR provides contract representability and persisted data for #130; it does not implement or verify proposal generation.
   - Issues #131 and #132 (Founder decision queue & iterative reconciliation) will consume `stableKey`, `inputDigest`, and `supersedesFindingId`/`supersededByFindingId`. This PR enables those contracts; full grouped decision queue UX and successor baseline workflows are verified in #131/#132.
   - Issue #161 (External design round trip) will extend design analysis with full brief/re-import round trips; this PR only analyzes actual available design text and founder-confirmed observations.

---

## 4. Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| False positives from deterministic heuristics on valid/scoped requirements | Keep deterministic checks conservative (high-precision triggers + stopword/domain-entity filtering + explicit negative fixtures in `corpus.v3.json` for compliant destructive controls and disjoint capabilities). |
| `SUPERSEDED` findings tripping `CreateRequirementsBaselineUseCase` unaudited-disposition gate | Always transition `OPEN -> SUPERSEDED` via `transitionCandidateFinding` with an atomic `FindingReconciliationRecord` whose `newDisposition` and `rationale` match the updated finding; forbid manual `SUPERSEDED` via `ReconcileRequirementsUseCase`. |
| Advisory findings accidentally blocking baselines or story readiness, or scope-wide blockers failing open | Centralize blocking logic in `isBlockingCandidateFinding(finding)`, enforce scope-wide blockers (`affectedRequirementRevisions.length === 0`) for non-legacy `InitiativeScope`s, and apply consistently across `selectBlockingFindings`, `StoryReadiness`, `CreateRequirementsBaselineUseCase`, `PostgresRequirementsRepository.saveRequirementsBaselineConditional`, `FilesystemRequirementsRepository.saveRequirementsBaselineConditional`, and `GetEngineeringHandoffBundleUseCase`. |
| Stage 1 findings duplicated or unresolved decisions ignored by Stage 2 | Populate `stableKey`, `inputDigest`, `severity`, and `analysisSource: 'compilation-model'` in `CompileRequirementsUseCase`, and compute fallback canonical `stableKey`s for legacy findings in `AnalyzeDiscoveryGapsUseCase`. |
| Migration 015 breaking existing schema-count or backup/restore tests | Update `RestoreService.ts`, `LocalStoreMigrationService.ts`, `SchemaMigrationRunner.test.ts`, and `StorageHealthCheck.test.ts` in the same PR and verify Postgres + Filesystem adapter parity. |
| Visual fabrication in text-only mode | Enforce `FabricatedVisualObservationError` in `AnalyzeDiscoveryGapsUseCase` identically to `CompileRequirementsUseCase`, rejecting any binary asset locator or unconfirmed `#observation:` locator when `imageAnalysisSupported === false`. |

Implementation plan:
# Implementation Plan: Issue #129 — Cross-Source Gap and Contradiction Analysis

## 1. Implementation Approach

Implement #129 as a clean vertical slice across `packages/domain`, `packages/contracts`, `apps/orchestrator`, and `apps/web`, preserving all existing Phase 1–4 invariants and tests.

### Phase 1: Domain Model & Pure Analysis Primitives (`packages/domain`)
1. **Extend `packages/domain/src/requirements/CandidateFinding.ts`**:
   - Add new `FINDING_TYPES`: `'capability-overlap'`, `'integration-gap'`, `'nfr-gap'`, `'design-conflict'`, `'design-interaction-ambiguity'`.
   - Add `'SUPERSEDED'` to `FINDING_DISPOSITIONS`.
   - Add `FINDING_SEVERITIES = ['blocker', 'advisory'] as const` and `FINDING_ANALYSIS_SOURCES = ['deterministic', 'independent-model', 'compilation-model', 'human'] as const`.
   - Add optional fields to `CandidateFinding` and `createCandidateFinding`: `severity`, `impact`, `missingEvidence`, `stableKey`, `inputDigest`, `priorityRank`, `analysisSource`, `supersedesFindingId`, `supersededByFindingId`.
   - Enforce bidirectional conditional & format invariants in `createCandidateFinding` and `supersedeFinding`:
     - `(disposition === 'SUPERSEDED') <=> (supersededByFindingId !== undefined)`.
     - No self-supersession (`supersedesFindingId !== id` and `supersededByFindingId !== id`).
     - `stableKey` and `inputDigest` (when defined) match `^[0-9a-f]{64}$`; `priorityRank` (when defined) is an integer `>= 1`.
   - Add pure domain helpers: `isBlockingCandidateFinding(finding)` (fail-closed: `disposition === 'OPEN' && (severity ?? 'blocker') === 'blocker'`), and `supersedeFinding(finding, supersededByFindingId, rationale)`.
   - Ensure existing transition functions (`resolveFinding`, `dismissAsFalsePositive`, `acceptRisk`, `reopenFinding`) preserve all new metadata fields and forbid reopening a `SUPERSEDED` finding.
2. **Create `packages/domain/src/requirements/FindingAnalysis.ts`**:
   - `buildCanonicalFindingStableKeyInput(...)`: pure canonical serialization over `type`, sorted logical `RequirementId`s, sorted canonical evidence anchors, and optional `subjectKey`.
   - `rankCandidateFindings(findings)`: deterministic priority ranking (blockers before advisory, risk-tier by `FindingType`, deterministic provenance before advisory-model, affected requirement count, lexical tie-breaker) assigning `priorityRank`.
   - `reconcileAnalyzedFindings(params)`: pure deduplication, supersession, and resolved-decision-respect planner returning `{ toCreate, toSupersede, reusedIds, respectedResolvedIds }` (matching by `stableKey` or caller-provided fallback canonical `stableKey`).
3. **Update `packages/domain/src/requirements/StoryReadiness.ts`**:
   - Update Rule 5 (`no-blocking-open-findings`) to use `isBlockingCandidateFinding(finding)` so `advisory` and `SUPERSEDED` findings do not block story readiness while `blocker` (and legacy unspecified-severity) findings continue to fail closed.
4. **Export new types/helpers** from `packages/domain/src/requirements/index.ts` and `packages/domain/src/index.ts`.

### Phase 2: Transport & Evaluation Contracts (`packages/contracts`)
1. **Update `packages/contracts/src/requirements/schemas.ts` & `dto.ts`**:
   - Add optional `severity`, `impact`, `missingEvidence`, `stableKey`, `inputDigest`, `priorityRank`, `analysisSource`, `supersedesFindingId`, `supersededByFindingId` to `CandidateFindingDtoSchema` and `CandidateFindingResponseDtoSchema`.
   - Add `CrossSourceAnalysisFindingDtoSchema` and `CrossSourceAnalysisResponseDtoSchema` for the independent analytical pass JSON contract.
2. **Update `packages/contracts/src/discovery/schemas.ts` & `dto.ts`**:
   - Add `AnalyzeDiscoverySessionRequestDtoSchema` and `AnalyzeDiscoverySessionResponseDtoSchema` (including ranked findings and reconciliation counts: `created`, `reused`, `superseded`, `respectedResolved`, `blockerCount`, `advisoryCount`).
   - Add optional `supersededFindings?: readonly CandidateFindingResponseDto[]` to `DiscoverySessionDetailResponseDtoSchema` so active `compiledFindings` and historical `supersededFindings` are cleanly separated.
3. **Update `packages/contracts/src/evaluation/schemas.ts` & `dto.ts`**:
   - Add new `FIXTURE_CATEGORIES` entries for #129 (`existing-capability-overlap`, `design-ambiguous-destructive-control`, `design-missing-error-behavior`, `design-policy-conflict`, `integration-gap`, `nfr-gap`).
   - Add optional `repositorySnapshot` and `designObservations` schemas to `EvaluationFixtureDtoSchema` (backward-compatible with v1/v2).

### Phase 3: Persistence, Migrations & Reconciliation Guards (`apps/orchestrator/src/infrastructure` & `application`)
1. **PostgreSQL Migration `015_candidate_finding_analysis_metadata.sql`**:
   - Add nullable columns (`severity`, `impact`, `missing_evidence`, `stable_key`, `input_digest`, `priority_rank`, `analysis_source`, `supersedes_finding_id`, `superseded_by_finding_id`) with `CHECK` constraints enforcing:
     - `(disposition = 'SUPERSEDED') = (superseded_by_finding_id IS NOT NULL)`
     - `supersedes_finding_id IS NULL OR supersedes_finding_id <> id`
     - `superseded_by_finding_id IS NULL OR superseded_by_finding_id <> id`
     - `stable_key IS NULL OR stable_key ~ '^[0-9a-f]{64}$'`
     - `input_digest IS NULL OR input_digest ~ '^[0-9a-f]{64}$'`
     - `priority_rank IS NULL OR priority_rank >= 1`
   - Add scoped index `idx_candidate_findings_scope_stable_key(product_id, initiative_id, stable_key)`.
2. **Repository Adapters (Full Postgres & Filesystem Parity)**:
   - Update `PostgresRequirementsRepository` (`saveCandidateFinding`, `getCandidateFinding`, `listCandidateFindings`, `transitionCandidateFinding`, and `saveRequirementsBaselineConditional`).
   - Update `FilesystemRequirementsRepository` (`saveCandidateFinding`, `getCandidateFinding`, `listCandidateFindings`, `transitionCandidateFinding`, and `saveRequirementsBaselineConditional`).
   - In **both** adapters:
     - `saveRequirementsBaselineConditional` filters open blockers using `isBlockingCandidateFinding(f)` (respecting `severity`, allowing `advisory`, ignoring `SUPERSEDED`) AND treats any `OPEN` blocker with `affectedRequirementRevisions.length === 0` in a non-legacy `InitiativeScope` (`!isLegacyScope(scope)`) as a baseline blocker.
     - `transitionCandidateFinding` persists `supersededByFindingId` (`superseded_by_finding_id`) on `OPEN -> SUPERSEDED` transitions and enforces immutability of `severity`, `stableKey`, `inputDigest`, `analysisSource`, `impact`, `missingEvidence`, and `supersedesFindingId`.
   - Update `RestoreService.ts` and `LocalStoreMigrationService.ts` to include all new `candidate_findings` columns.
3. **Reconciliation & Baseline Gates**:
   - Update `BlockingFindingMatch` and `BlockedByOpenFindingsError` in `ReconciliationErrors.ts` so `affectedRevisionId`, `matchedRevisionId`, and `proposedRevisionId` are optional for scope-wide blockers (`affectedRequirementRevisions: []`).
   - Update `resolveRevisionLineage.ts` (`selectBlockingFindings`) to accept optional `scope` / `includeScopeWideBlockers` and use `isBlockingCandidateFinding(finding)`, blocking on `affectedRequirementRevisions.length === 0` when `!isLegacyScope(scope)`.
   - Update `CreateRequirementsBaselineUseCase` to pass `input.scope` to `selectBlockingFindings` and enforce the unaudited-disposition check on non-`OPEN` findings with `affectedRequirementRevisions.length === 0` in non-legacy scopes.
   - Update `ReconcileRequirementsUseCase.dispositionFinding` to reject manual `disposition === 'SUPERSEDED'` with `InvalidTransitionError`, and `reopenFinding` to reject reopening a `SUPERSEDED` finding.
   - Update `GetEngineeringHandoffBundleUseCase.ts` to use `isBlockingCandidateFinding(finding)`.

### Phase 4: Cross-Source Analysis Engine & Pipeline Integration (`apps/orchestrator/src/application` & `http`)
1. **Shared Canonical Identity & Input Digest Helper (`apps/orchestrator/src/application/use-cases/findingIdentity.ts` or similar)**:
   - Implement `computeCanonicalFindingStableKey(...)` (calling `buildCanonicalFindingStableKeyInput` + SHA-256) and `computeAnalysisInputDigest(...)` (SHA-256 over pinned `ContextManifest.contextHash` / sorted source revisions, sorted in-scope `RequirementRevisionId`s, active `PolicyConstraintRevisionId`s, repository snapshot ID, and canonicalized `ConfirmedDesignObservation`s).
2. **Update `CompileRequirementsUseCase` (Stage 1 Alignment)**:
   - Populate `analysisSource: 'compilation-model'`, `severity` (default `'blocker'`), canonical `stableKey`, and `inputDigest` on all findings created in Stage 1 using the shared helpers so Stage 2 and repeated runs deduplicate and respect resolved Stage 1 decisions.
3. **Implement `AnalyzeDiscoveryGapsUseCase`** (`apps/orchestrator/src/application/use-cases/AnalyzeDiscoveryGapsUseCase.ts`):
   - Loads in-scope latest `RequirementRevision`s, active `PolicyConstraintRevision`s (product-scoped and initiative-scoped via `listPolicyConstraintIds(scope)`), pinned `ContextManifest` + `ResolvedContextEvidence`, full `RepositoryContextSnapshot` (if pinned), `ConfirmedDesignObservation`s, and existing `CandidateFinding`s.
   - Computes deterministic `inputDigest` and fallback canonical `stableKey`s for any existing findings lacking `stableKey`.
   - Runs **Layer A (Deterministic checks)**:
     - Design observation destructive-control ambiguity, missing error behavior, visual-vs-policy conflict (citing `sourceRevisionId = policyRevision.id`, `locator = 'policy:' + policyConstraintId + '@r' + revision`), and design-system vs observed repository UI conflict (strictly using only actual observations/inert text, never binary pixels).
     - Intended vs observed repository capability and planned-work overlap (`capability-overlap`) + high-severity repo contradictions.
     - 8-dimension structural checks (actors/permissions, business rules, state transitions, temporal/cardinality, error/recovery, data, integration, applicable NFRs).
   - Runs **Layer B (Independent analytical pass)** via `IGenerationGateway` when justified:
     - Builds untrusted-evidence-delimited critic prompt with compiled requirements, active policy constraints (with canonical `policy:<id>@r<rev>` locators), sources, repo capabilities, and confirmed design observations.
     - Validates response via `CrossSourceAnalysisResponseDtoSchema` and strict scope/evidence/visual-guardrail verification (registering in-scope active `PolicyConstraintRevision`s in the evidence allowlist and rejecting fabricated binary/unconfirmed visual locators).
   - Runs `reconcileAnalyzedFindings` + `rankCandidateFindings`, persists new findings, and atomically transitions superseded OPEN findings via `transitionCandidateFinding`.
4. **Integrate into `DiscoveryCompilationStagePipeline` & `DiscoverySessionUseCases`**:
   - Add Stage 2 (`analyze-gaps-and-contradictions`) to `DiscoveryCompilationStagePipeline` (4 stages total; skipped for product-scoped jobs).
   - Update `StartDiscoverySessionUseCase` and `CompileDiscoverySessionUseCase` to set `totalStages: 4` (or pipeline length) and wire `AnalyzeDiscoveryGapsUseCase` in `apps/orchestrator/src/http/composition.ts`.
   - Update `GetDiscoverySessionUseCase` to resolve findings from `requirementsRepository.listCandidateFindings(session.scope)` (rather than only `latestJob.resultRefs` / `session.resultRefs`), return active non-`SUPERSEDED` findings sorted by `priorityRank` in `compiledFindings`, and return `SUPERSEDED` findings in `supersededFindings`.
   - Add `POST /api/products/:productId/discovery-sessions/:sessionId/analyze` route in `apps/orchestrator/src/http/routes/discoverySessions.ts` enforcing `product:manage` authorization and product/initiative scope.
   - Update `apps/orchestrator/src/http/dto-mappers.ts` (`mapCandidateFindingToDto`) to expose all new finding fields.
5. **Update `DeterministicFallbackGateway`**:
   - Add deterministic response generation for the independent cross-source analysis prompt so CI and Playwright E2E runs work deterministically without external LLM credentials.

### Phase 5: Versioned Adversarial Evaluation Corpus v3 (`apps/orchestrator/test/evaluation` & `application/evaluation`)
1. Create `apps/orchestrator/test/evaluation/manifests/corpus.v3.json` (`corpusVersion: "v3.0"`) and 6 new synthetic fixtures (4 positive, 2 negative false-positive traps).
2. Extend `loadFixture.ts`, `EvaluateRequirementsCompilerUseCase.ts`, and `renderEvaluationReport.ts` to support optional `repositorySnapshot` and `designObservations` fixture inputs, invoke `AnalyzeDiscoveryGapsUseCase` alongside compilation, score TP/FP/FN per category, and render the explicit non-exhaustiveness disclaimer.

### Phase 6: Discovery UI Surface (`apps/web`)
1. Update `apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx` (and extract a focused `CompiledFindingsPanel` if helpful) to render ranked findings grouped/badged by **Material Blocker** vs **Advisory Suggestion**, showing `type`, `analysisSource`/`discoveredBy`, `impact`, `rationale`, supporting `evidence` locators, explicit `missingEvidence`, and `disposition` (with optional collapsible historical `supersededFindings`).
2. Update `apps/web/src/features/discovery/api/discoveryApi.ts` for the re-analyze endpoint and `supersededFindings` field.

---

## 2. Testing Strategy

1. **Unit Tests (`apps/orchestrator/test/unit/`)**:
   - `FindingAnalysis.test.ts`: Test `buildCanonicalFindingStableKeyInput`, `rankCandidateFindings`, `reconcileAnalyzedFindings` (within-run merge, idempotent reuse, fallback `stableKey` matching, `OPEN -> SUPERSEDED` transition, respecting `RESOLVED`/`DISMISSED_FALSE_POSITIVE`/`ACCEPTED_RISK` when `inputDigest` unchanged, creating new `OPEN` successor when `inputDigest` changes while preserving historical resolved record), `isBlockingCandidateFinding`, and bidirectional `SUPERSEDED` invariants.
   - `AnalyzeDiscoveryGapsUseCase.test.ts`: Test all acceptance criteria in isolation:
     - AC1: Confirmed design observation with ambiguous destructive control or missing error behavior produces traceable `blocker` finding; design observation contradicting canonical `PolicyConstraintRevision` produces `design-conflict` `blocker` citing canonical `policy:<id>@r<rev>` locator; uninspected binary asset or unconfirmed `#observation:` locator fails closed with `FabricatedVisualObservationError`.
     - AC2: Conflicting source claims, missing authorization, ambiguous state transition, integration/NFR gaps, and existing-capability/planned-work overlap produce traceable findings citing exact locators.
     - AC3: Material blockers vs advisory suggestions are distinguished, ranked, cite supporting or missing evidence, and advisory findings do NOT block baseline creation or story readiness while blockers (including scope-wide blockers with `affectedRequirementRevisions: []`) fail closed.
     - AC4: Stage 1 + Stage 2 + repeated `/analyze` deduplicate by `stableKey`, supersede updated `OPEN` findings cleanly, respect already-resolved Stage 1 & Stage 2 decisions when inputs are unchanged, and emit a new successor finding when inputs change.
     - Scope isolation: Cross-product/cross-initiative access fails closed; manual `SUPERSEDED` disposition is rejected.
   - Update `SchemaMigrationRunner.test.ts`, `StorageHealthCheck.test.ts`, and `composition.test.ts` for migration 015 and new dependency wiring.
   - `EvaluationCorpusV3.test.ts`: Validate `corpus.v3.json` manifest/fixtures and run deterministic evaluation verifying positive matches, negative non-finding enforcement, misses/false-positive reporting, and non-exhaustiveness disclaimer.
2. **Integration & Failure/Recovery Tests (`apps/orchestrator/test/integration/` & `unit/discovery/`)**:
   - End-to-end discovery session compilation + gap analysis + direct `POST /analyze` + `GET /discovery-sessions/:sessionId` visibility across both Filesystem and PostgreSQL (where configured) adapters, including backup/restore and local-store migration round trip of new finding columns.
   - Stage 2 failure & resume recovery: simulate provider failure in `analyze-gaps-and-contradictions`, verify Stage 0 & Stage 1 checkpoints survive, resume job, and confirm clean completion without duplicate findings.
   - Baseline creation fail-closed & adapter parity check across **both** Postgres and Filesystem repositories: `OPEN` `blocker` finding (with or without `affectedRequirementRevisions`) blocks `CreateRequirementsBaselineUseCase` and `saveRequirementsBaselineConditional`; `OPEN` `advisory` finding allows baseline creation; `SUPERSEDED` finding does not block; founder disposition unblocks.
3. **Browser Tests (`apps/web`)**:
   - Focused Playwright test verifying `DiscoveryWorkspace` displays ranked Material Blockers vs Advisory Suggestions with evidence locators, missing evidence, deterministic/advisory provenance badges, and impact explanation.

---

## 3. Validation & Quality Gates

Run all repository quality gates and report actual results and known limitations:
- `pnpm typecheck`
- `pnpm lint`
- `pnpm boundaries` (verify zero Clean Architecture / dependency-cruiser violations)
- `pnpm format`
- `pnpm test` (orchestrator + web unit tests)
- `pnpm test:integration` (as applicable for environment)
- `pnpm test:browser` (Playwright browser suite)
- Deterministic evaluation run against `corpus.v2.json` (regression) and `corpus.v3.json` (new adversarial fixtures), reporting actual TP/FP/FN counts and explicit limitations (no claim of exhaustive detection, no arbitrary quality threshold).

Accumulated review findings ledger:

```
### UNRESOLVED BLOCKING FINDINGS:
- **[F-d2a11039] [HIGH]** Whenever a discovery session pins a design artifact that uses a companionSourceRevisionId or has revisionNumber > 1, the prompt instructs the independent model to cite a different sourceRevisionId and @r1 locator than validateIndependentEvidenceRefs expects. Any valid model finding citing the prompt's observation locator will then fail closed with FabricatedVisualObservationError, breaking Layer B analysis on real pinned design artifacts.
  Files: apps/orchestrator/src/application/use-cases/AnalyzeDiscoveryGapsUseCase.ts
  Evidence: In runIndependentModelPass (line 845), confirmedObsLocatorsByRev is populated with buildObservationEvidenceRef(obs, params.contextManifest), which resolves pin.companionSourceRevisionId and pin.revisionNumber from contextManifest.designContext.pinnedArtifacts. However, buildIndependentAnalysisPrompt (line 1002) calls buildObservationEvidenceRef(o) without contextManifest, always emitting obs.designRevisionId and revisionNumber = 1.
  Required Fix: Pass contextManifest into buildIndependentAnalysisPrompt (add contextManifest?: ContextManifest to its params) and call buildObservationEvidenceRef(o, params.contextManifest) when formatting CONFIRMED DESIGN OBSERVATIONS.
  Source: quality-review (iteration 0)

- **[F-0b460ff6] [HIGH]** The evaluation report's executed.acceptedFindingIds and acceptedFindingCount are out of sync with the findings actually scored when Stage 2 runs, and the v3 evaluation test suite does not actually verify either that negative traps avoid Stage 2 false positives or that positive v3 fixtures (including cross-source-integration-and-nfr-gaps) produce expected true positives.
  Files: apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts, apps/orchestrator/test/unit/evaluation/EvaluationCorpusV3.test.ts
  Evidence: EvaluateRequirementsCompilerUseCase.ts populates observedFindings from analyzedFindings (lines 397-407) for scoreFixture, but populates executed.acceptedFindingIds and executed.acceptedFindingCount exclusively from compileResult.acceptedFindingIds (lines 438-446). In EvaluationCorpusV3.test.ts, the mock gateway always returns findings: [], so compileResult.acceptedFindingIds is always empty, making expect(compliantTrap.executed.acceptedFindingCount).toBe(0) and expect(distinctCapTrap.executed.acceptedFindingCount).toBe(0) (lines 93-104) tautological. Additionally, shouldRunGapAnalysis (lines 250-255) is false for cross-source-integration-and-nfr-gaps (which has no repositorySnapshot, designObservations, or policyConstraints) because EvaluationCorpusV3.test.ts does not pass runCrossSourceGapAnalysis: true, and the test never asserts measured.score TP/FP counters.
  Required Fix: In EvaluateRequirementsCompilerUseCase.ts, populate executed.acceptedFindingIds and executed.acceptedFindingCount from observedFindings so executed metadata matches scored findings. In EvaluationCorpusV3.test.ts, pass runCrossSourceGapAnalysis: true (or enable Stage 2 when v3 categories are present), assert measured.score.findings.fp === 0 and executed.acceptedFindingCount === 0 on both negative traps, and assert measured.score.findings.tp >= 1 on the positive v3 fixtures.
  Source: quality-review (iteration 0)

- **[F-943c4dd5] [MEDIUM]** A verbose independent-model response whose impact exceeds 2000 characters will throw an uncaught DomainError inside runIndependentModelPass, aborting the entire AnalyzeDiscoveryGapsUseCase execution and discarding valid Layer A deterministic findings.
  Files: packages/contracts/src/requirements/schemas.ts, apps/orchestrator/src/application/use-cases/AnalyzeDiscoveryGapsUseCase.ts
  Evidence: CrossSourceAnalysisFindingDtoSchema defines impact: z.string().optional() without a maximum length, while createCandidateFinding (packages/domain/src/requirements/CandidateFinding.ts:198-202) throws DomainError if impact.trim().length > 2000. AnalyzeDiscoveryGapsUseCase.runIndependentModelPass (lines 884-898) passes dto.impact directly to createCandidateFinding without clamping or error isolation.
  Required Fix: Truncate or clamp dto.impact to 2000 characters in runIndependentModelPass (or enforce .max(2000) in CrossSourceAnalysisFindingDtoSchema / catch per-finding DomainError while keeping FabricatedVisualObservationError fail-closed).
  Source: quality-review (iteration 0)

- **[F-cfdf935a] [MEDIUM]** If a finding being superseded is concurrently dispositioned by a founder (causing transitionCandidateFinding to throw FindingDispositionConflictError) or if a transient persistence failure occurs mid-loop, the newly created successor finding remains persisted as OPEN while the prior finding is not marked SUPERSEDED, leaving duplicate/inconsistent finding state.
  Files: apps/orchestrator/src/application/use-cases/AnalyzeDiscoveryGapsUseCase.ts
  Evidence: In AnalyzeDiscoveryGapsUseCase.execute (lines 257-276), plan.toCreate findings are persisted via saveCandidateFinding in one loop, followed by a separate loop calling transitionCandidateFinding for each item in plan.toSupersede.
  Required Fix: Handle FindingDispositionConflictError on supersession transitions or perform create-and-supersede within a single repository transaction where supported.
  Source: quality-review (iteration 0)

```

Deterministic validation evidence:

```
Validation result: passed (fingerprint: 48758e5daf49)
```



Complete branch diff against base:

```diff
diff --git a/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts b/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts
index 1207187..636dcd4 100644
--- a/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts
+++ b/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts
@@ -5,6 +5,17 @@ import path from 'node:path';
 import {
   now,
   createSourceId,
+  createPolicyConstraintId,
+  createPolicyConstraintRevisionId,
+  createPolicyConstraintRevision,
+  createConfirmedDesignObservation,
+  createActorId,
+  createProductId,
+  createRegisteredRepositoryId,
+  createRepositorySnapshotId,
+  LEGACY_INITIATIVE_SCOPE,
+  type ConfirmedDesignObservation,
+  type RepositoryContextSnapshot,
   type RequirementRevision,
   type CandidateFinding
 } from '@solutions-studio/domain';
@@ -29,6 +40,7 @@ import {
   COMPILER_VERSION,
   PROMPT_VERSION
 } from '../use-cases/CompileRequirementsUseCase.js';
+import { AnalyzeDiscoveryGapsUseCase } from '../use-cases/AnalyzeDiscoveryGapsUseCase.js';
 import type {
   LoadedCorpus,
   ICorpusLoader,
@@ -62,6 +74,7 @@ export interface EvaluateRequirementsCompilerOptions {
   readonly providerName?: string;
   readonly gatewayConfig?: Record<string, unknown>;
   readonly storeDir?: string;
+  readonly runCrossSourceGapAnalysis?: boolean;
 }
 
 export interface EvaluationRunExecutionResult {
@@ -210,6 +223,22 @@ export class EvaluateRequirementsCompilerUseCase {
           capturedRecords
         });
 
+        // Step 3b: Seed optional policy constraints for cross-source analysis
+        for (const pol of loaded.fixture.policyConstraints ?? []) {
+          await fixtureRepo.savePolicyConstraintRevision(
+            createPolicyConstraintRevision({
+              id: createPolicyConstraintRevisionId(pol.policyConstraintRevisionId),
+              policyConstraintId: createPolicyConstraintId(pol.policyConstraintId),
+              revision: pol.revision,
+              statement: pol.statement,
+              authorityReference: pol.authorityReference,
+              state: 'ACCEPTED',
+              createdAt: executedAt,
+              createdBy: 'evaluation-harness'
+            })
+          );
+        }
+
         // Step 4: Invoke CompileRequirementsUseCase
         const compiler = new CompileRequirementsUseCase(gateway, fixtureRepo);
         const startTime = Date.now();
@@ -217,6 +246,140 @@ export class EvaluateRequirementsCompilerUseCase {
           sourceRevisionIds: capturedRecords.map((r) => r.revision.id),
           selectionMode: 'historical'
         });
+
+        // Step 4b: Optionally invoke AnalyzeDiscoveryGapsUseCase (Stage 2)
+        const shouldRunGapAnalysis =
+          options?.runCrossSourceGapAnalysis === true ||
+          loaded.fixture.repositorySnapshot !== undefined ||
+          (loaded.fixture.designObservations?.length ?? 0) > 0 ||
+          (loaded.fixture.policyConstraints?.length ?? 0) > 0;
+
+        let analyzedFindings: readonly CandidateFinding[] | undefined;
+        if (shouldRunGapAnalysis) {
+          const snapDef = loaded.fixture.repositorySnapshot;
+          const repositorySnapshot: RepositoryContextSnapshot | undefined = snapDef
+            ? ({
+                id: createRepositorySnapshotId(snapDef.id),
+                productId: createProductId('PROD-EVAL'),
+                repositoryId: createRegisteredRepositoryId(`REPO-${fixtureId}`),
+                provider: 'github',
+                repositorySlug: `eval/${fixtureId}`,
+                branch: 'main',
+                commitSha: '0'.repeat(40),
+                sequenceNumber: 1,
+                capturedAt: executedAt,
+                capturedBy: createActorId('evaluation-harness'),
+                manifestDigest: '0'.repeat(64),
+                manifest: {
+                  commitSha: '0'.repeat(40),
+                  selectionPolicyVersion: 'v1',
+                  treeEntryCount: snapDef.capabilities.length,
+                  treeTruncated: false,
+                  omittedSecretPathCount: 0,
+                  collectedFiles: [],
+                  omissions: [],
+                  totalBytesRead: 0,
+                  bounds: {
+                    maxFiles: 100,
+                    maxFileBytes: 65536,
+                    maxTotalBytes: 1048576,
+                    maxTreeEntries: 1000,
+                    maxTrackerItems: 100
+                  },
+                  completeness: 'complete',
+                  mutableMetadata: {
+                    capturedAt: executedAt,
+                    issues: {
+                      available: false,
+                      itemCount: 0,
+                      truncated: false,
+                      capturedAt: executedAt,
+                      items: []
+                    },
+                    pullRequests: {
+                      available: false,
+                      itemCount: 0,
+                      truncated: false,
+                      capturedAt: executedAt,
+                      items: []
+                    }
+                  },
+                  modelMetadata: {
+                    analysisMode: 'deterministic_fallback'
+                  }
+                },
+                capabilityMap: {
+                  entries: snapDef.capabilities.map((cap) => ({
+                    id: cap.id,
+                    name: cap.title,
+                    summary: cap.summary,
+                    classification: cap.kind,
+                    authorityNotice: 'untrusted_repository_evidence' as const,
+                    citations: [
+                      {
+                        kind: 'file' as const,
+                        path: cap.locator,
+                        contentHash: '0'.repeat(64),
+                        locator: cap.locator,
+                        fileCategory: 'source' as const
+                      }
+                    ]
+                  })),
+                  contradictions: (snapDef.contradictions ?? []).map((c) => ({
+                    summary: c.summary,
+                    severity: c.severity,
+                    claimedCitation: {
+                      kind: 'file' as const,
+                      path: c.evidenceLocators[0] ?? 'README.md',
+                      contentHash: '0'.repeat(64),
+                      locator: c.evidenceLocators[0] ?? 'README.md',
+                      fileCategory: 'other' as const
+                    }
+                  })),
+                  evidenceGaps: []
+                },
+                designEvidence: {
+                  status: 'missing',
+                  authorityDistinction: 'observed_repository_convention',
+                  designDocs: [],
+                  tokensAndThemes: [],
+                  componentLibraries: [],
+                  uiRoutes: [],
+                  visualAndInteractionTests: [],
+                  contradictions: [],
+                  missingSignals: ['evaluation-fixture']
+                }
+              } as RepositoryContextSnapshot)
+            : undefined;
+
+          const designObservations: ConfirmedDesignObservation[] = (
+            loaded.fixture.designObservations ?? []
+          ).map((obs) => {
+            const actualSourceRevId =
+              lineageMap?.declaredToCaptured.get(obs.sourceRevisionId) ?? obs.sourceRevisionId;
+            return createConfirmedDesignObservation({
+              observationId: obs.observationId,
+              designArtifactId: 'DESIGN-FIXTURE',
+              designRevisionId: actualSourceRevId,
+              screenId: 'main',
+              observedElement: obs.observedElement,
+              behavioralNote: obs.behavioralNote,
+              confirmedBy: obs.confirmedBy ?? 'evaluation-harness',
+              confirmedAt: executedAt
+            });
+          });
+
+          const gapAnalyzer = new AnalyzeDiscoveryGapsUseCase(fixtureRepo, gateway);
+          const gapResult = await gapAnalyzer.execute({
+            scope: LEGACY_INITIATIVE_SCOPE,
+            ...(repositorySnapshot !== undefined ? { repositorySnapshot } : {}),
+            ...(designObservations.length > 0
+              ? { confirmedDesignObservations: designObservations }
+              : {}),
+            runIndependentPass: false
+          });
+          analyzedFindings = gapResult.findings;
+        }
         const durationMs = Date.now() - startTime;
 
         // Step 5: Score structural observations
@@ -232,10 +395,14 @@ export class EvaluateRequirementsCompilerUseCase {
         }
 
         const observedFindings: CandidateFinding[] = [];
-        for (const findingId of compileResult.acceptedFindingIds) {
-          const finding = await fixtureRepo.getCandidateFinding(findingId);
-          if (finding) {
-            observedFindings.push(finding);
+        if (analyzedFindings !== undefined) {
+          observedFindings.push(...analyzedFindings);
+        } else {
+          for (const findingId of compileResult.acceptedFindingIds) {
+            const finding = await fixtureRepo.getCandidateFinding(findingId);
+            if (finding) {
+              observedFindings.push(finding);
+            }
           }
         }
 
@@ -265,6 +432,8 @@ export class EvaluateRequirementsCompilerUseCase {
                 reason: 'Generation provider did not return runtime execution metadata'
               };
 
+        const observedFindingIds = observedFindings.map((f) => f.id);
+
         fixtureResults.push({
           fixtureId,
           status: 'completed',
@@ -273,10 +442,10 @@ export class EvaluateRequirementsCompilerUseCase {
             capturedSourceRevisionIds: capturedRecords.map((r) => r.revision.id),
             inputSourceRevisionIds: capturedRecords.map((r) => r.revision.id),
             acceptedRequirementRevisions: [...compileResult.acceptedRequirementRevisions],
-            acceptedFindingIds: [...compileResult.acceptedFindingIds],
+            acceptedFindingIds: observedFindingIds,
             acceptedRequirementCount: compileResult.acceptedRequirementRevisions.length,
             rejectedRequirementCount: compileResult.rejectedRequirements.length,
-            acceptedFindingCount: compileResult.acceptedFindingIds.length,
+            acceptedFindingCount: observedFindingIds.length,
             rejectedFindingCount: compileResult.rejectedFindings.length,
             rawResponse: compileResult.rawResponse,
             providerMetadata
diff --git a/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts b/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts
index cdd8b08..6d10d82 100644
--- a/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts
+++ b/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts
@@ -1,6 +1,7 @@
 import { REQUIREMENT_CATEGORIES, type RequirementCategory } from '@solutions-studio/domain';
 import {
   FIXTURE_CATEGORIES,
+  V3_ADDED_FIXTURE_CATEGORIES,
   type FixtureCategoryDto,
   type EvaluationFixtureResultDto,
   type AggregateCategoryScoresDto,
@@ -56,8 +57,15 @@ export function aggregateEvaluationScores(
   }
 
   // Aggregate findings by category
+  const activeV3Categories = V3_ADDED_FIXTURE_CATEGORIES.filter((cat) =>
+    completedFixtures.some((res) => res.measured.score.findingsByCategory[cat] !== undefined)
+  );
+  const categoriesToAggregate: readonly FixtureCategoryDto[] = [
+    ...FIXTURE_CATEGORIES,
+    ...activeV3Categories
+  ];
   const findingsByCategory = {} as Record<FixtureCategoryDto, ScoreCountersDto>;
-  for (const cat of FIXTURE_CATEGORIES) {
+  for (const cat of categoriesToAggregate) {
     let tp = 0;
     let fp = 0;
     let fn = 0;
diff --git a/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts b/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts
index f7a2e96..e0e80e7 100644
--- a/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts
+++ b/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts
@@ -33,11 +33,18 @@ export function normalizeExpectedGroundTruth(
   fixture: EvaluationFixtureDto,
   lineageMap: SourceLineageMap
 ): NormalizedGroundTruth {
+  const nonSourceIds = new Set<string>([
+    ...(fixture.repositorySnapshot ? [fixture.repositorySnapshot.id] : []),
+    ...(fixture.policyConstraints?.map((p) => p.policyConstraintRevisionId) ?? [])
+  ]);
+  const resolveRefId = (id: string): string =>
+    nonSourceIds.has(id) ? id : lineageMap.resolveDeclared(id);
+
   const expectedRequirements: NormalizedExpectedRequirement[] = fixture.expectedRequirements.map(
     (req) => {
       const normalizedEvidence = normalizeEvidence(
         req.evidence.map((e) => ({
-          sourceRevisionId: lineageMap.resolveDeclared(e.sourceRevisionId),
+          sourceRevisionId: resolveRefId(e.sourceRevisionId),
           locator: e.locator
         }))
       );
@@ -53,7 +60,7 @@ export function normalizeExpectedGroundTruth(
   const expectedFindings: NormalizedExpectedFinding[] = fixture.expectedFindings.map((finding) => {
     const normalizedEvidence = normalizeEvidence(
       finding.evidence.map((e) => ({
-        sourceRevisionId: lineageMap.resolveDeclared(e.sourceRevisionId),
+        sourceRevisionId: resolveRefId(e.sourceRevisionId),
         locator: e.locator
       }))
     );
diff --git a/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts b/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts
index b2e9b49..769f77d 100644
--- a/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts
+++ b/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts
@@ -1,5 +1,5 @@
 import type { EvaluationReportDto, ScoreCountersDto } from '@solutions-studio/contracts';
-import { FIXTURE_CATEGORIES } from '@solutions-studio/contracts';
+import { V3_FIXTURE_CATEGORIES } from '@solutions-studio/contracts';
 import { REQUIREMENT_CATEGORIES } from '@solutions-studio/domain';
 
 function formatPercent(val: number | null): string {
@@ -96,8 +96,9 @@ export function renderHumanReport(report: EvaluationReportDto): string {
   lines.push('');
   lines.push('| Defect Category | TP | FP | FN | Precision | Recall | F1 Score |');
   lines.push('| :--- | :---: | :---: | :---: | :---: | :---: | :---: |');
-  for (const cat of FIXTURE_CATEGORIES) {
+  for (const cat of V3_FIXTURE_CATEGORIES) {
     const counters = report.aggregateScores.findingsByCategory[cat];
+    if (!counters) continue;
     lines.push(formatCountersRow(cat, counters));
   }
   lines.push('');
@@ -312,5 +313,12 @@ export function renderHumanReport(report: EvaluationReportDto): string {
     lines.push('');
   }
 
+  lines.push('## Scope & Non-Exhaustiveness Statement');
+  lines.push('');
+  lines.push(
+    '> [!IMPORTANT]\n> This adversarial evaluation measures observed true positives, false positives, and misses (false negatives) against the versioned fixture corpus only. It makes **no claim of exhaustive defect detection** across arbitrary product specifications, and enforces **no fixed invented quality or pass threshold**.'
+  );
+  lines.push('');
+
   return lines.join('\n');
 }
diff --git a/apps/orchestrator/src/application/evaluation/scoreFixture.ts b/apps/orchestrator/src/application/evaluation/scoreFixture.ts
index ede3f9a..5e4c6c3 100644
--- a/apps/orchestrator/src/application/evaluation/scoreFixture.ts
+++ b/apps/orchestrator/src/application/evaluation/scoreFixture.ts
@@ -6,6 +6,7 @@ import {
 } from '@solutions-studio/domain';
 import {
   FIXTURE_CATEGORIES,
+  V3_ADDED_FIXTURE_CATEGORIES,
   type FixtureCategoryDto,
   type FixtureScorerResultDto,
   type ScoreCountersDto,
@@ -425,8 +426,18 @@ export function scoreFixture(input: ScoreFixtureInput): FixtureScorerResultDto {
   }
 
   // 4. Aggregate finding counters by category
+  const activeV3Categories = V3_ADDED_FIXTURE_CATEGORIES.filter(
+    (cat) =>
+      groundTruth.expectedFindings.some((f) => f.category === cat) ||
+      matchedFindings.some((m) => m.category === cat) ||
+      mismatchedFindings.some((m) => m.category === cat)
+  );
+  const categoriesToScore: readonly FixtureCategoryDto[] = [
+    ...FIXTURE_CATEGORIES,
+    ...activeV3Categories
+  ];
   const findingsByCategory = {} as Record<FixtureCategoryDto, ScoreCountersDto>;
-  for (const cat of FIXTURE_CATEGORIES) {
+  for (const cat of categoriesToScore) {
     const tp = matchedFindings.filter((m) => m.category === cat).length;
     const fp = mismatchedFindings.filter(
       (m) =>
diff --git a/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts b/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts
index c78bd13..74f041f 100644
--- a/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts
+++ b/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts
@@ -16,6 +16,7 @@ import type {
   GetContextManifestUseCase
 } from '../use-cases/product/ContextAssemblyUseCases.js';
 import type { CompileRequirementsUseCase } from '../use-cases/CompileRequirementsUseCase.js';
+import type { AnalyzeDiscoveryGapsUseCase } from '../use-cases/AnalyzeDiscoveryGapsUseCase.js';
 import { IncompleteCompilationContextError } from '../use-cases/CompileRequirementsErrors.js';
 import type {
   IJobStagePipeline,
@@ -73,10 +74,15 @@ export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
       stageLabel: 'Compile candidate requirements & findings',
       stageOrder: 1
     },
+    {
+      stageKey: 'analyze-gaps-and-contradictions',
+      stageLabel: 'Analyze cross-source gaps & contradictions',
+      stageOrder: 2
+    },
     {
       stageKey: 'finalize-session-snapshot',
       stageLabel: 'Finalize discovery session snapshot',
-      stageOrder: 2
+      stageOrder: 3
     }
   ]);
 
@@ -84,7 +90,8 @@ export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
     private readonly requirementsRepo: IRequirementsRepository,
     private readonly assembleContextUseCase: AssembleProductContextUseCase,
     private readonly getContextManifestUseCase: GetContextManifestUseCase,
-    private readonly compileRequirementsUseCase: CompileRequirementsUseCase
+    private readonly compileRequirementsUseCase: CompileRequirementsUseCase,
+    private readonly analyzeDiscoveryGapsUseCase?: AnalyzeDiscoveryGapsUseCase
   ) {}
 
   async executeStage(
@@ -362,6 +369,65 @@ export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
       };
     }
 
+    if (stage.stageKey === 'analyze-gaps-and-contradictions') {
+      if (job.scope.kind === 'product' || !this.analyzeDiscoveryGapsUseCase) {
+        return {
+          kind: 'completed',
+          outputDigest: sha256Json({
+            stage: stage.stageKey,
+            skipped: true,
+            scopeKind: job.scope.kind
+          }),
+          resultRefs: [],
+          summary: 'Cross-source gap analysis skipped for product-scoped discovery'
+        };
+      }
+
+      await context.reportProgress(
+        'Running cross-source gap, contradiction, and design-conflict analysis'
+      );
+
+      const manifestRef =
+        job.checkpoints.flatMap((c) => c.resultRefs).find((r) => r.kind === 'context-manifest') ??
+        (job.inputManifest.contextManifestId
+          ? { kind: 'context-manifest' as const, id: job.inputManifest.contextManifestId }
+          : undefined);
+
+      const loaded = manifestRef
+        ? await this.getContextManifestUseCase.execute({
+            productId: job.scope.productId,
+            manifestId: createContextManifestId(manifestRef.id)
+          })
+        : undefined;
+
+      const cfg = job.inputManifest.compilationConfig;
+      const analysis = await this.analyzeDiscoveryGapsUseCase.execute({
+        scope: job.scope,
+        ...(loaded ? { contextManifest: loaded.manifest, resolvedContextEvidence: loaded.evidence } : {}),
+        ...(cfg?.confirmedDesignObservations
+          ? { confirmedDesignObservations: cfg.confirmedDesignObservations }
+          : {}),
+        actorId: job.createdBy
+      });
+
+      const resultRefs: JobResultReference[] = analysis.findings.map((f) => ({
+        kind: 'candidate-finding' as const,
+        id: f.id,
+        label: `Candidate finding (${f.severity ?? 'blocker'})`
+      }));
+
+      return {
+        kind: 'completed',
+        outputDigest: sha256Json({
+          stage: stage.stageKey,
+          inputDigest: analysis.inputDigest,
+          findingIds: analysis.findings.map((f) => f.id)
+        }),
+        resultRefs,
+        summary: `Analyzed cross-source gaps: ${analysis.blockerCount} blocker(s), ${analysis.advisoryCount} advisory (${analysis.createdCount} created, ${analysis.supersededCount} superseded)`
+      };
+    }
+
     if (stage.stageKey === 'finalize-session-snapshot') {
       await context.reportProgress('Finalizing discovery session snapshot');
       const sessionRef: JobResultReference = {
diff --git a/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts b/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts
index 492b969..f13bb73 100644
--- a/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts
@@ -44,6 +44,11 @@ import {
   type SourceSelectionMode,
   type SourceStalenessLookupEntry
 } from '@solutions-studio/domain';
+import {
+  computeAnalysisInputDigest,
+  computeCanonicalFindingStableKey,
+  loadActivePolicyConstraintRevisions
+} from './findingIdentity.js';
 import type { ResolvedContextEvidence } from './product/ContextAssemblyUseCases.js';
 import type {
   IGenerationGateway,
@@ -583,6 +588,27 @@ export class CompileRequirementsUseCase {
     const reusedFindingIds: FindingId[] = [];
     const findingsToPersist: CandidateFinding[] = [];
 
+    const revIdToReqId = new Map<RequirementRevisionId, RequirementId>();
+    for (const rev of existingList) {
+      revIdToReqId.set(rev.id, rev.requirementId);
+    }
+    for (const rev of revisionsToPersist) {
+      revIdToReqId.set(rev.id, rev.requirementId);
+    }
+
+    const activePolicyRevisions = await loadActivePolicyConstraintRevisions(
+      this.repository,
+      input.scope
+    );
+    const stage1InputDigest = computeAnalysisInputDigest({
+      contextManifestHash: input.contextManifest?.contextHash,
+      sourceRevisionIds: input.sourceRevisionIds,
+      requirementRevisionIds: acceptedRequirementRevisions,
+      policyConstraintRevisionIds: activePolicyRevisions.map((p) => p.id),
+      repositorySnapshotId: input.contextManifest?.repositorySnapshot?.snapshotId,
+      confirmedDesignObservations: input.confirmedDesignObservations
+    });
+
     for (const item of validatedFindings) {
       const fp = this.findingFingerprint(
         item.dto.type,
@@ -600,12 +626,30 @@ export class CompileRequirementsUseCase {
       const findingUuid = randomUUID();
       const findingId = createFindingId(`FINDING-${findingUuid}`);
 
+      const affectedRequirementIds = item.affectedRequirementRevisions
+        .map((revId) => revIdToReqId.get(revId))
+        .filter((id): id is RequirementId => id !== undefined);
+      const stableKey = computeCanonicalFindingStableKey({
+        type: item.dto.type,
+        affectedRequirementIds,
+        evidence: item.refs,
+        ...(item.dto.subjectKey !== undefined ? { subjectKey: item.dto.subjectKey } : {})
+      });
+
       const finding = createCandidateFinding({
         id: findingId,
         type: item.dto.type,
         affectedRequirementRevisions: item.affectedRequirementRevisions,
         evidence: item.refs,
         discoveredBy: 'model',
+        analysisSource: 'compilation-model',
+        severity: item.dto.severity ?? 'blocker',
+        ...(item.dto.impact !== undefined ? { impact: item.dto.impact } : {}),
+        ...(item.dto.missingEvidence !== undefined
+          ? { missingEvidence: item.dto.missingEvidence }
+          : {}),
+        stableKey,
+        inputDigest: stage1InputDigest,
         disposition: 'OPEN',
         rationale: item.dto.rationale,
         scope: input.scope
diff --git a/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts b/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts
index 761b127..9ac11ea 100644
--- a/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts
@@ -1,6 +1,7 @@
 import { randomUUID } from 'node:crypto';
 import {
   createRequirementsBaseline,
+  isLegacyScope,
   createRequirementsBaselineId,
   createReviewerId,
   createInstant,
@@ -136,13 +137,15 @@ export class CreateRequirementsBaselineUseCase {
     }
 
     const allFindings = await this.repository.listCandidateFindings(input.scope);
+    const isNonLegacy = input.scope !== undefined && !isLegacyScope(input.scope);
 
-    // Authority gate: verify non-OPEN findings affecting proposed lineage have valid audit history
+    // Authority gate: verify non-OPEN findings affecting proposed lineage (or scope-wide in non-legacy scopes) have valid audit history
     for (const finding of allFindings) {
       const affectsProposed = finding.affectedRequirementRevisions.some((revId) =>
         lineage.closure.has(revId)
       );
-      if (!affectsProposed) {
+      const affectsScopeWide = isNonLegacy && finding.affectedRequirementRevisions.length === 0;
+      if (!affectsProposed && !affectsScopeWide) {
         continue;
       }
 
@@ -167,7 +170,12 @@ export class CreateRequirementsBaselineUseCase {
       }
     }
 
-    const blockingMatches = await selectBlockingFindings(allFindings, proposedIds, lineage);
+    const blockingMatches = await selectBlockingFindings(
+      allFindings,
+      proposedIds,
+      lineage,
+      input.scope
+    );
 
     if (blockingMatches.length > 0) {
       throw new BlockedByOpenFindingsError(blockingMatches);
diff --git a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
index 7f0ab79..8823015 100644
--- a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
@@ -1,6 +1,8 @@
 import { createHash } from 'node:crypto';
 import {
   createRequirementsBaselineId,
+  isBlockingCandidateFinding,
+  isLegacyScope,
   type InitiativeScope,
   type RequirementsBaseline,
   type AuthorityBundle,
@@ -129,16 +131,20 @@ export class GetEngineeringHandoffBundleUseCase {
           scope: input.scope
         });
 
-        // 8. Blocking Open Findings affecting baseline requirements
+        // 8. Blocking Open Findings affecting baseline requirements (or scope-wide in non-legacy scopes)
         const baselineReqSet = new Set<string>(baseline.requirementRevisions);
+        const isNonLegacy = input.scope !== undefined && !isLegacyScope(input.scope);
         const allFindings = await this.repository.listCandidateFindings(input.scope);
         const blockingFindings = allFindings.filter((finding) => {
-          if (finding.disposition !== 'OPEN') {
+          if (!isBlockingCandidateFinding(finding)) {
             return false;
           }
           if (finding.baselineId === baseline.id) {
             return true;
           }
+          if (isNonLegacy && finding.affectedRequirementRevisions.length === 0) {
+            return true;
+          }
           return finding.affectedRequirementRevisions.some((r) => baselineReqSet.has(r));
         });
 
diff --git a/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts b/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts
index a478d0a..b5bd45b 100644
--- a/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts
@@ -439,6 +439,12 @@ export class ReconcileRequirementsUseCase {
     }
     const effectiveScope = input.scope ?? target.scope;
 
+    if (input.disposition === 'SUPERSEDED') {
+      throw new InvalidTransitionError(
+        `Cannot manually transition finding '${target.id}' to 'SUPERSEDED'; only system re-analysis supersession may set 'SUPERSEDED'`
+      );
+    }
+
     if (target.disposition === input.disposition) {
       throw new InvalidTransitionError(
         `Finding '${target.id}' already has disposition '${input.disposition}'`
@@ -501,6 +507,11 @@ export class ReconcileRequirementsUseCase {
     if (target.disposition === 'OPEN') {
       throw new InvalidTransitionError(`Finding '${target.id}' is already OPEN`);
     }
+    if (target.disposition === 'SUPERSEDED') {
+      throw new InvalidTransitionError(
+        `Cannot reopen SUPERSEDED finding '${target.id}'; act on its successor finding instead`
+      );
+    }
 
     const updated = domainReopenFinding(target, normalizedRationale);
 
diff --git a/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts b/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts
index c99522e..d0a7680 100644
--- a/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts
+++ b/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts
@@ -92,9 +92,9 @@ export interface BlockingFindingMatch {
   readonly evidence: CandidateFinding['evidence'];
   readonly discoveredBy: CandidateFinding['discoveredBy'];
   readonly rationale?: string;
-  readonly affectedRevisionId: RequirementRevisionId;
-  readonly matchedRevisionId: RequirementRevisionId;
-  readonly proposedRevisionId: RequirementRevisionId;
+  readonly affectedRevisionId?: RequirementRevisionId;
+  readonly matchedRevisionId?: RequirementRevisionId;
+  readonly proposedRevisionId?: RequirementRevisionId;
 }
 
 export class BlockedByOpenFindingsError extends ReconciliationError {
@@ -103,9 +103,10 @@ export class BlockedByOpenFindingsError extends ReconciliationError {
     message?: string
   ) {
     const summary = blockingFindings
-      .map(
-        (b) =>
-          `Finding '${b.id}' (affecting '${b.matchedRevisionId}') blocks proposed revision '${b.proposedRevisionId}'`
+      .map((b) =>
+        b.matchedRevisionId !== undefined && b.proposedRevisionId !== undefined
+          ? `Finding '${b.id}' (affecting '${b.matchedRevisionId}') blocks proposed revision '${b.proposedRevisionId}'`
+          : `Scope-wide finding '${b.id}' (${b.type}) blocks baseline creation`
       )
       .join('; ');
     super(
diff --git a/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts b/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts
index 7b47f53..0fe9f7f 100644
--- a/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts
+++ b/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts
@@ -8,7 +8,6 @@ import {
   createContextManifestId,
   createDiscoverySession,
   createDiscoverySessionId,
-  createFindingId,
   createIdempotencyKey,
   createInitiativeId,
   createInitiativeScope,
@@ -25,11 +24,13 @@ import {
   isReservedLegacyProductId,
   LegacyScopeAssignmentError,
   MAX_DISCOVERY_INTENT_SUMMARY_LENGTH,
+  rankCandidateFindings,
   type AuthenticatedActor,
   type BackgroundJob,
   type BackgroundJobAttempt,
   type CandidateFinding,
   type ConfirmedDesignObservation,
+  type ContextManifest,
   type DiscoverySession,
   type DiscoverySessionStatus,
   type Instant,
@@ -51,6 +52,14 @@ import type { IRequirementsRepository } from '../../ports/persistence/IRequireme
 import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
 import { sanitizeJobMessage } from '../../jobs/JobFailureClassifier.js';
 import { UnknownContextManifestError } from '../product/ContextAssemblyErrors.js';
+import type {
+  GetContextManifestUseCase,
+  ResolvedContextEvidence
+} from '../product/ContextAssemblyUseCases.js';
+import type {
+  AnalyzeDiscoveryGapsResult,
+  AnalyzeDiscoveryGapsUseCase
+} from '../AnalyzeDiscoveryGapsUseCase.js';
 import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
 import { resolveSourceIntakeLimits } from '../product/SourceUseCases.js';
 
@@ -561,7 +570,7 @@ export class StartDiscoverySessionUseCase {
       sessionId,
       ...(idempotencyKey ? { idempotencyKey } : {}),
       inputManifest,
-      totalStages: 3,
+      totalStages: 4,
       initialStageKey: 'validate-scope-and-inputs',
       initialStageLabel: 'Validate scope & pinned context',
       createdBy: input.actor.id,
@@ -784,7 +793,7 @@ export class CompileDiscoverySessionUseCase {
       sessionId: session.id,
       ...(idempotencyKey ? { idempotencyKey } : {}),
       inputManifest,
-      totalStages: 3,
+      totalStages: 4,
       initialStageKey: 'validate-scope-and-inputs',
       initialStageLabel: 'Validate scope & pinned context',
       createdBy: input.actor.id,
@@ -852,6 +861,7 @@ export class GetDiscoverySessionUseCase {
     readonly attempts: readonly BackgroundJobAttempt[];
     readonly compiledRequirements?: readonly RequirementRevision[];
     readonly compiledFindings?: readonly CandidateFinding[];
+    readonly supersededFindings?: readonly CandidateFinding[];
   }> {
     const productId = createProductId(input.productId);
     const sessionId = createDiscoverySessionId(input.sessionId);
@@ -874,9 +884,6 @@ export class GetDiscoverySessionUseCase {
     const reqRevIds = Array.from(
       new Set(refs.filter((r) => r.kind === 'requirement-revision').map((r) => r.id))
     );
-    const findingIds = Array.from(
-      new Set(refs.filter((r) => r.kind === 'candidate-finding').map((r) => r.id))
-    );
 
     const compiledRequirements: RequirementRevision[] = [];
     for (const id of reqRevIds) {
@@ -889,23 +896,91 @@ export class GetDiscoverySessionUseCase {
       }
     }
 
-    const compiledFindings: CandidateFinding[] = [];
-    for (const id of findingIds) {
-      const finding = await this.deps.requirementsRepository.getCandidateFinding(
-        createFindingId(id),
-        session.scope
-      );
-      if (finding) {
-        compiledFindings.push(finding);
-      }
-    }
+    const allScopeFindings = await this.deps.requirementsRepository.listCandidateFindings(
+      session.scope
+    );
+    const compiledFindings = rankCandidateFindings(
+      allScopeFindings.filter((f) => f.disposition !== 'SUPERSEDED')
+    );
+    const supersededFindings = allScopeFindings.filter((f) => f.disposition === 'SUPERSEDED');
 
     return {
       session,
       latestJob,
       attempts,
       compiledRequirements,
-      compiledFindings
+      compiledFindings,
+      supersededFindings
+    };
+  }
+}
+
+export class AnalyzeDiscoverySessionUseCase {
+  constructor(
+    private readonly deps: DiscoveryUseCaseDeps & {
+      readonly analyzeDiscoveryGapsUseCase: AnalyzeDiscoveryGapsUseCase;
+      readonly getContextManifestUseCase?: GetContextManifestUseCase;
+    }
+  ) {}
+
+  async execute(input: {
+    readonly productId: string;
+    readonly sessionId: string;
+    readonly runIndependentPass?: boolean;
+    readonly actor: AuthenticatedActor;
+  }): Promise<AnalyzeDiscoveryGapsResult & { readonly sessionId: string }> {
+    const productId = createProductId(input.productId);
+    const sessionId = createDiscoverySessionId(input.sessionId);
+    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
+    if (!session) {
+      throw new DiscoverySessionNotFoundError(sessionId);
+    }
+    if (session.scope.kind !== 'initiative') {
+      throw new DomainError(
+        `Cross-source gap analysis requires an initiative-scoped discovery session`
+      );
+    }
+
+    const latestJob = session.latestJobId
+      ? await this.deps.jobRepository.getJob(session.latestJobId, productId)
+      : undefined;
+
+    const manifestRef =
+      latestJob?.checkpoints
+        .flatMap((c) => c.resultRefs)
+        .find((r) => r.kind === 'context-manifest') ??
+      (latestJob?.inputManifest.contextManifestId
+        ? { kind: 'context-manifest' as const, id: latestJob.inputManifest.contextManifestId }
+        : undefined);
+
+    let contextManifest: ContextManifest | undefined;
+    let resolvedContextEvidence: ResolvedContextEvidence | undefined;
+    if (manifestRef && this.deps.getContextManifestUseCase) {
+      const loaded = await this.deps.getContextManifestUseCase.execute({
+        productId: session.scope.productId,
+        manifestId: createContextManifestId(manifestRef.id)
+      });
+      contextManifest = loaded.manifest;
+      resolvedContextEvidence = loaded.evidence;
+    }
+
+    const confirmedDesignObservations =
+      latestJob?.inputManifest.compilationConfig?.confirmedDesignObservations;
+
+    const result = await this.deps.analyzeDiscoveryGapsUseCase.execute({
+      scope: session.scope,
+      ...(contextManifest !== undefined ? { contextManifest } : {}),
+      ...(resolvedContextEvidence !== undefined ? { resolvedContextEvidence } : {}),
+      ...(confirmedDesignObservations !== undefined ? { confirmedDesignObservations } : {}),
+      ...(input.runIndependentPass !== undefined
+        ? { runIndependentPass: input.runIndependentPass }
+        : {}),
+      actorId: input.actor.id
+    });
+
+    return {
+      sessionId: session.id,
+      ...result
     };
   }
 }
diff --git a/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts b/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts
index 85dde4f..6b4eeeb 100644
--- a/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts
+++ b/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts
@@ -1,7 +1,10 @@
-import type {
-  CandidateFinding,
-  RequirementRevision,
-  RequirementRevisionId
+import {
+  isBlockingCandidateFinding,
+  isLegacyScope,
+  type CandidateFinding,
+  type InitiativeScope,
+  type RequirementRevision,
+  type RequirementRevisionId
 } from '@solutions-studio/domain';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
 import {
@@ -94,7 +97,8 @@ export async function resolveRevisionLineage(
 export async function selectBlockingFindings(
   findings: readonly CandidateFinding[],
   proposedRevisionIds: readonly RequirementRevisionId[],
-  revisionLookup: RevisionLookup
+  revisionLookup: RevisionLookup,
+  scope?: InitiativeScope
 ): Promise<readonly BlockingFindingMatch[]> {
   let lineage: RevisionLineageResult;
 
@@ -108,11 +112,31 @@ export async function selectBlockingFindings(
     lineage = await resolveRevisionLineage(proposedRevisionIds, getRevision);
   }
 
+  const includeScopeWideBlockers = scope !== undefined && !isLegacyScope(scope);
   const results: BlockingFindingMatch[] = [];
   const seenMatches = new Set<string>();
 
   for (const finding of findings) {
-    if (finding.disposition !== 'OPEN') {
+    if (!isBlockingCandidateFinding(finding)) {
+      continue;
+    }
+
+    if (includeScopeWideBlockers && finding.affectedRequirementRevisions.length === 0) {
+      const matchKey = `${finding.id}::scope-wide`;
+      if (!seenMatches.has(matchKey)) {
+        seenMatches.add(matchKey);
+        results.push({
+          ...finding,
+          finding,
+          id: finding.id,
+          type: finding.type,
+          disposition: finding.disposition,
+          affectedRequirementRevisions: finding.affectedRequirementRevisions,
+          evidence: finding.evidence,
+          discoveredBy: finding.discoveredBy,
+          rationale: finding.rationale
+        });
+      }
       continue;
     }
 
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index 077a1ab..d2c4217 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -151,8 +151,10 @@ import {
   ListBackgroundJobsUseCase,
   GetBackgroundJobUseCase,
   CancelBackgroundJobUseCase,
-  ResumeBackgroundJobUseCase
+  ResumeBackgroundJobUseCase,
+  AnalyzeDiscoverySessionUseCase
 } from '../application/use-cases/discovery/DiscoverySessionUseCases.js';
+import { AnalyzeDiscoveryGapsUseCase } from '../application/use-cases/AnalyzeDiscoveryGapsUseCase.js';
 import { buildServer } from './server.js';
 
 export interface ComposeHttpServerOptions {
@@ -278,6 +280,7 @@ export interface ComposedHttpServer {
   readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
   readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
   readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
+  readonly analyzeDiscoverySessionUseCase: AnalyzeDiscoverySessionUseCase;
   readonly listBackgroundJobsUseCase: ListBackgroundJobsUseCase;
   readonly getBackgroundJobUseCase: GetBackgroundJobUseCase;
   readonly cancelBackgroundJobUseCase: CancelBackgroundJobUseCase;
@@ -708,11 +711,17 @@ export function composeOrchestratorHttpServer(
       ? new PostgresBackgroundJobRepository(dbClient)
       : new FilesystemBackgroundJobRepository(storeDir));
 
+  const analyzeDiscoveryGapsUseCase = new AnalyzeDiscoveryGapsUseCase(
+    repository,
+    generationGateway
+  );
+
   const discoveryPipeline = new DiscoveryCompilationStagePipeline(
     repository,
     assembleProductContextUseCase,
     getContextManifestUseCase,
-    compileUseCase
+    compileUseCase,
+    analyzeDiscoveryGapsUseCase
   );
   const backgroundJobWorker = new BackgroundJobWorker({
     jobRepository,
@@ -735,6 +744,11 @@ export function composeOrchestratorHttpServer(
   const compileDiscoverySessionUseCase = new CompileDiscoverySessionUseCase(discoveryUseCaseDeps);
   const listDiscoverySessionsUseCase = new ListDiscoverySessionsUseCase(discoveryUseCaseDeps);
   const getDiscoverySessionUseCase = new GetDiscoverySessionUseCase(discoveryUseCaseDeps);
+  const analyzeDiscoverySessionUseCase = new AnalyzeDiscoverySessionUseCase({
+    ...discoveryUseCaseDeps,
+    analyzeDiscoveryGapsUseCase,
+    getContextManifestUseCase
+  });
   const listBackgroundJobsUseCase = new ListBackgroundJobsUseCase(discoveryUseCaseDeps);
   const getBackgroundJobUseCase = new GetBackgroundJobUseCase(discoveryUseCaseDeps);
   const cancelBackgroundJobUseCase = new CancelBackgroundJobUseCase(discoveryUseCaseDeps);
@@ -830,6 +844,7 @@ export function composeOrchestratorHttpServer(
       compileDiscoverySessionUseCase,
       listDiscoverySessionsUseCase,
       getDiscoverySessionUseCase,
+      analyzeDiscoverySessionUseCase,
       listBackgroundJobsUseCase,
       getBackgroundJobUseCase,
       cancelBackgroundJobUseCase,
@@ -914,6 +929,7 @@ export function composeOrchestratorHttpServer(
     compileDiscoverySessionUseCase,
     listDiscoverySessionsUseCase,
     getDiscoverySessionUseCase,
+    analyzeDiscoverySessionUseCase,
     listBackgroundJobsUseCase,
     getBackgroundJobUseCase,
     cancelBackgroundJobUseCase,
diff --git a/apps/orchestrator/src/http/dto-mappers.ts b/apps/orchestrator/src/http/dto-mappers.ts
index 8db7236..5697617 100644
--- a/apps/orchestrator/src/http/dto-mappers.ts
+++ b/apps/orchestrator/src/http/dto-mappers.ts
@@ -80,7 +80,23 @@ export function mapCandidateFindingToDto(finding: CandidateFinding): CandidateFi
     rationale: finding.rationale,
     actorId: finding.actorId,
     baselineId: finding.baselineId,
-    originatingProjectionId: finding.originatingProjectionId
+    originatingProjectionId: finding.originatingProjectionId,
+    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
+    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
+    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
+    ...(finding.missingEvidence !== undefined
+      ? { missingEvidence: [...finding.missingEvidence] }
+      : {}),
+    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
+    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
+    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
+    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
+    ...(finding.supersedesFindingId !== undefined
+      ? { supersedesFindingId: finding.supersedesFindingId }
+      : {}),
+    ...(finding.supersededByFindingId !== undefined
+      ? { supersededByFindingId: finding.supersededByFindingId }
+      : {})
   };
 }
 
diff --git a/apps/orchestrator/src/http/routes/discoverySessions.ts b/apps/orchestrator/src/http/routes/discoverySessions.ts
index 2c311f7..ce89b5b 100644
--- a/apps/orchestrator/src/http/routes/discoverySessions.ts
+++ b/apps/orchestrator/src/http/routes/discoverySessions.ts
@@ -1,6 +1,7 @@
 import type { FastifyInstance, FastifyRequest } from 'fastify';
 import { z } from 'zod';
 import {
+  AnalyzeDiscoverySessionRequestDtoSchema,
   CompileDiscoverySessionRequestDtoSchema,
   DiscoverySessionStatusSchema,
   StartDiscoverySessionRequestDtoSchema
@@ -8,17 +9,20 @@ import {
 import { InvalidScopeError } from '@solutions-studio/domain';
 import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
 import type {
+  AnalyzeDiscoverySessionUseCase,
   CompileDiscoverySessionUseCase,
   GetDiscoverySessionUseCase,
   ListDiscoverySessionsUseCase,
   StartDiscoverySessionUseCase
 } from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';
+import { mapCandidateFindingToDto } from '../dto-mappers.js';
 
 export interface DiscoverySessionsRoutesOptions {
   readonly startDiscoverySessionUseCase: StartDiscoverySessionUseCase;
   readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
   readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
   readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
+  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
   readonly authorizer?: IAuthorizationPolicy;
 }
 
@@ -194,6 +198,50 @@ export async function discoverySessionsRoutes(
       productId: params.productId,
       sessionId: params.sessionId
     });
-    return reply.status(200).send(detail);
+    return reply.status(200).send({
+      ...detail,
+      ...(detail.compiledFindings !== undefined
+        ? { compiledFindings: detail.compiledFindings.map(mapCandidateFindingToDto) }
+        : {}),
+      ...(detail.supersededFindings !== undefined
+        ? { supersededFindings: detail.supersededFindings.map(mapCandidateFindingToDto) }
+        : {})
+    });
   });
+
+  if (options.analyzeDiscoverySessionUseCase) {
+    const analyzeUseCase = options.analyzeDiscoverySessionUseCase;
+    app.post(
+      '/api/products/:productId/discovery-sessions/:sessionId/analyze',
+      async (request, reply) => {
+        if (options.authorizer) {
+          options.authorizer.authorize(request.actor!, 'product:manage');
+        }
+        const params = SessionParamsSchema.parse(request.params);
+        assertHeaderProductMatchesPath(request, params.productId);
+        const body = AnalyzeDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
+        const result = await analyzeUseCase.execute({
+          productId: params.productId,
+          sessionId: params.sessionId,
+          ...(body.runIndependentPass !== undefined
+            ? { runIndependentPass: body.runIndependentPass }
+            : {}),
+          actor: request.actor!
+        });
+        return reply.status(200).send({
+          sessionId: result.sessionId,
+          scope: result.scope,
+          inputDigest: result.inputDigest,
+          findings: result.findings.map(mapCandidateFindingToDto),
+          supersededFindings: result.supersededFindings.map(mapCandidateFindingToDto),
+          createdCount: result.createdCount,
+          reusedCount: result.reusedCount,
+          supersededCount: result.supersededCount,
+          respectedResolvedCount: result.respectedResolvedCount,
+          blockerCount: result.blockerCount,
+          advisoryCount: result.advisoryCount
+        });
+      }
+    );
+  }
 }
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index 50ead71..6f7cc06 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -58,7 +58,8 @@ import type {
   ListBackgroundJobsUseCase,
   GetBackgroundJobUseCase,
   CancelBackgroundJobUseCase,
-  ResumeBackgroundJobUseCase
+  ResumeBackgroundJobUseCase,
+  AnalyzeDiscoverySessionUseCase
 } from '../application/use-cases/discovery/DiscoverySessionUseCases.js';
 import type {
   CreateProductUseCase,
@@ -222,6 +223,7 @@ export interface OrchestratorServerDependencies {
   readonly compileDiscoverySessionUseCase?: CompileDiscoverySessionUseCase;
   readonly listDiscoverySessionsUseCase?: ListDiscoverySessionsUseCase;
   readonly getDiscoverySessionUseCase?: GetDiscoverySessionUseCase;
+  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
   readonly listBackgroundJobsUseCase?: ListBackgroundJobsUseCase;
   readonly getBackgroundJobUseCase?: GetBackgroundJobUseCase;
   readonly cancelBackgroundJobUseCase?: CancelBackgroundJobUseCase;
@@ -849,6 +851,7 @@ export function buildServer(
       compileDiscoverySessionUseCase: deps.compileDiscoverySessionUseCase,
       listDiscoverySessionsUseCase: deps.listDiscoverySessionsUseCase,
       getDiscoverySessionUseCase: deps.getDiscoverySessionUseCase,
+      analyzeDiscoverySessionUseCase: deps.analyzeDiscoverySessionUseCase,
       authorizer: deps.authorizer
     });
   }
diff --git a/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts b/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts
index 2ae9a83..3033a0a 100644
--- a/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts
+++ b/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts
@@ -15,7 +15,11 @@ export class DeterministicFallbackGateway implements IGenerationGateway {
   }
 
   async generate(request: GenerationRequest): Promise<GenerationResult> {
-    const isRequirementsCompiler = request.prompt.toLowerCase().includes('requirements compiler');
+    const isCrossSourceAnalysis = request.prompt.includes(
+      'CROSS_SOURCE_GAP_AND_CONTRADICTION_ANALYSIS_V1'
+    );
+    const isRequirementsCompiler =
+      !isCrossSourceAnalysis && request.prompt.toLowerCase().includes('requirements compiler');
 
     const isStory =
       request.prompt.toLowerCase().includes('gherkin') ||
@@ -42,7 +46,9 @@ export class DeterministicFallbackGateway implements IGenerationGateway {
       request.prompt.toLowerCase().includes('state diagram');
 
     let text: string;
-    if (isRequirementsCompiler) {
+    if (isCrossSourceAnalysis) {
+      text = JSON.stringify({ findings: [] });
+    } else if (isRequirementsCompiler) {
       text = this.buildRequirementsCompilerResponse(request.prompt);
     } else if (isStory) {
       const baselineMatch = request.prompt.match(/baseline\s+([A-Za-z0-9_-]+)/i);
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index b27fbfc..a957a71 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -702,8 +702,10 @@ export class RestoreService {
           `INSERT INTO candidate_findings (
              id, type, affected_requirement_revisions, evidence, discovered_by,
              disposition, rationale, actor_id, baseline_id, originating_projection_id,
+             severity, impact, missing_evidence, stable_key, input_digest,
+             priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
              version, product_id, initiative_id
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
           [
             row.id,
             row.type,
@@ -715,6 +717,17 @@ export class RestoreService {
             row.actor_id ?? null,
             row.baseline_id ?? null,
             row.originating_projection_id ?? null,
+            row.severity ?? null,
+            row.impact ?? null,
+            row.missing_evidence !== null && row.missing_evidence !== undefined
+              ? jsonCol(row.missing_evidence)
+              : null,
+            row.stable_key ?? null,
+            row.input_digest ?? null,
+            row.priority_rank ?? null,
+            row.analysis_source ?? null,
+            row.supersedes_finding_id ?? null,
+            row.superseded_by_finding_id ?? null,
             row.version ?? 1,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
index d34e7ff..db09b50 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
@@ -185,7 +185,11 @@ import {
   CandidateApprovalRecordDtoSchema,
   type BacklogExportMappingDto
 } from '@solutions-studio/contracts';
-import type { FindingDisposition } from '@solutions-studio/domain';
+import {
+  isBlockingCandidateFinding,
+  isLegacyScope,
+  type FindingDisposition
+} from '@solutions-studio/domain';
 import { computeContentHash, deriveLocatorIndex } from '../markdown/deriveLocatorIndex.js';
 import {
   writeJsonExclusive,
@@ -2552,6 +2556,19 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
       actorId: raw.actorId ? createActorId(raw.actorId) : undefined,
       baselineId: raw.baselineId ? createRequirementsBaselineId(raw.baselineId) : undefined,
       originatingProjectionId: raw.originatingProjectionId,
+      severity: raw.severity,
+      impact: raw.impact,
+      missingEvidence: raw.missingEvidence,
+      stableKey: raw.stableKey,
+      inputDigest: raw.inputDigest,
+      priorityRank: raw.priorityRank,
+      analysisSource: raw.analysisSource,
+      supersedesFindingId: raw.supersedesFindingId
+        ? createFindingId(raw.supersedesFindingId)
+        : undefined,
+      supersededByFindingId: raw.supersededByFindingId
+        ? createFindingId(raw.supersededByFindingId)
+        : undefined,
       scope: recordScope
     });
   }
@@ -2857,6 +2874,35 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
         throw new Error(`Cannot mutate immutable finding evidence during transition`);
       }
 
+      if (current.severity !== finding.severity) {
+        throw new Error(`Cannot mutate immutable finding severity during transition`);
+      }
+      if (current.stableKey !== finding.stableKey) {
+        throw new Error(`Cannot mutate immutable finding stableKey during transition`);
+      }
+      if (current.inputDigest !== finding.inputDigest) {
+        throw new Error(`Cannot mutate immutable finding inputDigest during transition`);
+      }
+      if (current.analysisSource !== finding.analysisSource) {
+        throw new Error(`Cannot mutate immutable finding analysisSource during transition`);
+      }
+      if (current.impact !== finding.impact) {
+        throw new Error(`Cannot mutate immutable finding impact during transition`);
+      }
+      if (
+        (current.missingEvidence?.length ?? 0) !== (finding.missingEvidence?.length ?? 0) ||
+        !(current.missingEvidence ?? []).every(
+          (val, idx) => val === finding.missingEvidence?.[idx]
+        )
+      ) {
+        throw new Error(`Cannot mutate immutable finding missingEvidence during transition`);
+      }
+      if (current.supersedesFindingId !== finding.supersedesFindingId) {
+        throw new Error(
+          `Cannot mutate immutable finding supersedesFindingId during transition`
+        );
+      }
+
       if (record.entityType !== 'finding') {
         throw new Error(
           `Reconciliation record entityType must be 'finding', got '${record.entityType}'`
@@ -3240,7 +3286,7 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
 
       // Check open blocking findings against revision lineage closure
       const allFindings = await this.listCandidateFindings(effectiveScope);
-      const openFindings = allFindings.filter((f) => f.disposition === 'OPEN');
+      const openFindings = allFindings.filter((f) => isBlockingCandidateFinding(f));
       if (openFindings.length > 0) {
         const closure = new Set<string>();
         for (const revId of expectedLatestRevisionIds) {
@@ -3259,8 +3305,16 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
           }
         }
 
+        const includeScopeWideBlockers = !isLegacyScope(effectiveScope);
         const blockingMatches: BlockingFindingMatch[] = [];
         for (const f of openFindings) {
+          if (includeScopeWideBlockers && f.affectedRequirementRevisions.length === 0) {
+            blockingMatches.push({
+              ...f,
+              finding: f
+            });
+            continue;
+          }
           for (const aff of f.affectedRequirementRevisions) {
             if (closure.has(aff)) {
               blockingMatches.push({
diff --git a/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts b/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts
index 1d7ee40..8dc8b27 100644
--- a/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts
@@ -630,8 +630,10 @@ export class LocalStoreMigrationService {
             `INSERT INTO candidate_findings (
                id, type, affected_requirement_revisions, evidence, discovered_by,
                disposition, rationale, actor_id, baseline_id, originating_projection_id,
+               severity, impact, missing_evidence, stable_key, input_digest,
+               priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
                version, product_id, initiative_id
-             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12)
+             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, $20, $21)
              ON CONFLICT (id) DO NOTHING;`,
             [
               finding.id,
@@ -644,6 +646,17 @@ export class LocalStoreMigrationService {
               finding.actorId ?? null,
               finding.baselineId ?? null,
               finding.originatingProjectionId ?? null,
+              finding.severity ?? null,
+              finding.impact ?? null,
+              finding.missingEvidence !== undefined
+                ? JSON.stringify(finding.missingEvidence)
+                : null,
+              finding.stableKey ?? null,
+              finding.inputDigest ?? null,
+              finding.priorityRank ?? null,
+              finding.analysisSource ?? null,
+              finding.supersedesFindingId ?? null,
+              finding.supersededByFindingId ?? null,
               fScope.productId,
               fScope.initiativeId
             ]
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
index 725e473..f2f1e3d 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
@@ -50,6 +50,10 @@ import {
   InvalidSourceSupersessionError,
   validateSourceArchiveRationale,
   type FindingDisposition,
+  type FindingSeverity,
+  type FindingAnalysisSource,
+  isBlockingCandidateFinding,
+  isLegacyScope,
   type RequirementCategory,
   type RequirementOrigin,
   type RequirementEvidenceBasis,
@@ -3317,8 +3321,10 @@ export class PostgresRequirementsRepository
         `INSERT INTO candidate_findings (
            id, type, affected_requirement_revisions, evidence, discovered_by,
            disposition, rationale, actor_id, baseline_id, originating_projection_id,
+           severity, impact, missing_evidence, stable_key, input_digest,
+           priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
            version, product_id, initiative_id
-         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12);`,
+         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, $20, $21);`,
         [
           finding.id,
           finding.type,
@@ -3330,6 +3336,15 @@ export class PostgresRequirementsRepository
           finding.actorId ?? null,
           finding.baselineId ?? null,
           finding.originatingProjectionId ?? null,
+          finding.severity ?? null,
+          finding.impact ?? null,
+          finding.missingEvidence !== undefined ? JSON.stringify(finding.missingEvidence) : null,
+          finding.stableKey ?? null,
+          finding.inputDigest ?? null,
+          finding.priorityRank ?? null,
+          finding.analysisSource ?? null,
+          finding.supersedesFindingId ?? null,
+          finding.supersededByFindingId ?? null,
           scope.productId,
           scope.initiativeId
         ]
@@ -3363,6 +3378,15 @@ export class PostgresRequirementsRepository
       actor_id?: string | null;
       baseline_id?: string | null;
       originating_projection_id?: string | null;
+      severity?: string | null;
+      impact?: string | null;
+      missing_evidence?: string | string[] | null;
+      stable_key?: string | null;
+      input_digest?: string | null;
+      priority_rank?: number | null;
+      analysis_source?: string | null;
+      supersedes_finding_id?: string | null;
+      superseded_by_finding_id?: string | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -3381,6 +3405,12 @@ export class PostgresRequirementsRepository
         : (row.affected_requirement_revisions ?? []);
     const rawEvidence =
       typeof row.evidence === 'string' ? JSON.parse(row.evidence) : (row.evidence ?? []);
+    const rawMissingEvidence =
+      row.missing_evidence === null || row.missing_evidence === undefined
+        ? undefined
+        : typeof row.missing_evidence === 'string'
+          ? (JSON.parse(row.missing_evidence) as string[])
+          : row.missing_evidence;
 
     return createCandidateFinding({
       id: createFindingId(row.id),
@@ -3398,6 +3428,21 @@ export class PostgresRequirementsRepository
       actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
       baselineId: row.baseline_id ? createRequirementsBaselineId(row.baseline_id) : undefined,
       originatingProjectionId: row.originating_projection_id ?? undefined,
+      severity: row.severity ? (row.severity as FindingSeverity) : undefined,
+      impact: row.impact ?? undefined,
+      missingEvidence: rawMissingEvidence,
+      stableKey: row.stable_key ?? undefined,
+      inputDigest: row.input_digest ?? undefined,
+      priorityRank: row.priority_rank ?? undefined,
+      analysisSource: row.analysis_source
+        ? (row.analysis_source as FindingAnalysisSource)
+        : undefined,
+      supersedesFindingId: row.supersedes_finding_id
+        ? createFindingId(row.supersedes_finding_id)
+        : undefined,
+      supersededByFindingId: row.superseded_by_finding_id
+        ? createFindingId(row.superseded_by_finding_id)
+        : undefined,
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
@@ -3537,6 +3582,35 @@ export class PostgresRequirementsRepository
         throw new Error(`Cannot mutate immutable finding evidence during transition`);
       }
 
+      if (current.severity !== finding.severity) {
+        throw new Error(`Cannot mutate immutable finding severity during transition`);
+      }
+      if (current.stableKey !== finding.stableKey) {
+        throw new Error(`Cannot mutate immutable finding stableKey during transition`);
+      }
+      if (current.inputDigest !== finding.inputDigest) {
+        throw new Error(`Cannot mutate immutable finding inputDigest during transition`);
+      }
+      if (current.analysisSource !== finding.analysisSource) {
+        throw new Error(`Cannot mutate immutable finding analysisSource during transition`);
+      }
+      if (current.impact !== finding.impact) {
+        throw new Error(`Cannot mutate immutable finding impact during transition`);
+      }
+      if (
+        (current.missingEvidence?.length ?? 0) !== (finding.missingEvidence?.length ?? 0) ||
+        !(current.missingEvidence ?? []).every(
+          (val, idx) => val === finding.missingEvidence?.[idx]
+        )
+      ) {
+        throw new Error(`Cannot mutate immutable finding missingEvidence during transition`);
+      }
+      if (current.supersedesFindingId !== finding.supersedesFindingId) {
+        throw new Error(
+          `Cannot mutate immutable finding supersedesFindingId during transition`
+        );
+      }
+
       if (record.entityType !== 'finding') {
         throw new Error(
           `Reconciliation record entityType must be 'finding', got '${record.entityType}'`
@@ -3568,11 +3642,12 @@ export class PostgresRequirementsRepository
 
       const updateResult = await tx.query(
         `UPDATE candidate_findings
-         SET disposition = $1, rationale = $2, version = version + 1, updated_at = NOW()
-         WHERE id = $3 AND disposition = $4 AND product_id = $5 AND initiative_id = $6;`,
+         SET disposition = $1, rationale = $2, superseded_by_finding_id = $3, version = version + 1, updated_at = NOW()
+         WHERE id = $4 AND disposition = $5 AND product_id = $6 AND initiative_id = $7;`,
         [
           finding.disposition,
           finding.rationale ?? null,
+          finding.supersededByFindingId ?? null,
           finding.id,
           expectedDisp,
           effectiveScope.productId,
@@ -4029,8 +4104,9 @@ export class PostgresRequirementsRepository
         discovered_by: string;
         disposition: string;
         rationale: string | null;
+        severity: string | null;
       }>(
-        `SELECT id, type, affected_requirement_revisions, evidence, discovered_by, disposition, rationale
+        `SELECT id, type, affected_requirement_revisions, evidence, discovered_by, disposition, rationale, severity
          FROM candidate_findings
          WHERE disposition = 'OPEN' AND product_id = $1 AND initiative_id = $2;`,
         [scope.productId, scope.initiativeId]
@@ -4056,6 +4132,7 @@ export class PostgresRequirementsRepository
         }
       }
 
+      const includeScopeWideBlockers = !isLegacyScope(scope);
       const blockingMatches: BlockingFindingMatch[] = [];
       for (const findingRow of openFindingsQuery.rows) {
         const rawAffected =
@@ -4063,32 +4140,46 @@ export class PostgresRequirementsRepository
             ? JSON.parse(findingRow.affected_requirement_revisions)
             : (findingRow.affected_requirement_revisions ?? []);
         const affectedList = (rawAffected as string[]) ?? [];
+        const findingStub = createCandidateFinding({
+          id: createFindingId(findingRow.id),
+          type: findingRow.type as FindingType,
+          disposition: 'OPEN',
+          affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
+          evidence: [],
+          discoveredBy: findingRow.discovered_by as DiscoveredBy,
+          rationale: findingRow.rationale ?? undefined,
+          severity: findingRow.severity ? (findingRow.severity as FindingSeverity) : undefined
+        });
+
+        if (!isBlockingCandidateFinding(findingStub)) {
+          continue;
+        }
+
+        if (includeScopeWideBlockers && affectedList.length === 0) {
+          blockingMatches.push({
+            finding: findingStub,
+            id: findingStub.id,
+            type: findingStub.type,
+            disposition: findingStub.disposition,
+            affectedRequirementRevisions: findingStub.affectedRequirementRevisions,
+            evidence: findingStub.evidence,
+            discoveredBy: findingStub.discoveredBy,
+            rationale: findingStub.rationale
+          });
+          continue;
+        }
+
         for (const aff of affectedList) {
           if (closure.has(aff)) {
             blockingMatches.push({
-              finding: {
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                id: createFindingId(findingRow.id) as any,
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                type: findingRow.type as any,
-                disposition: 'OPEN',
-                affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                evidence: [] as any,
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                discoveredBy: findingRow.discovered_by as any,
-                rationale: findingRow.rationale ?? undefined
-              },
-              id: createFindingId(findingRow.id),
-              // eslint-disable-next-line @typescript-eslint/no-explicit-any
-              type: findingRow.type as any,
-              disposition: 'OPEN',
-              affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
-              // eslint-disable-next-line @typescript-eslint/no-explicit-any
-              evidence: [] as any,
-              // eslint-disable-next-line @typescript-eslint/no-explicit-any
-              discoveredBy: findingRow.discovered_by as any,
-              rationale: findingRow.rationale ?? undefined,
+              finding: findingStub,
+              id: findingStub.id,
+              type: findingStub.type,
+              disposition: findingStub.disposition,
+              affectedRequirementRevisions: findingStub.affectedRequirementRevisions,
+              evidence: findingStub.evidence,
+              discoveredBy: findingStub.discoveredBy,
+              rationale: findingStub.rationale,
               affectedRevisionId: createRequirementRevisionId(aff),
               matchedRevisionId: createRequirementRevisionId(aff),
               proposedRevisionId: createRequirementRevisionId(aff)
diff --git a/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts b/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts
index 6d11c68..462a100 100644
--- a/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts
+++ b/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts
@@ -280,10 +280,15 @@ Additional content block.`;
           }
         }
 
-        // Check findings
+        // Check findings (skip non-markdown synthetic locators such as design:/policy:/repo:)
         for (const f of expectedJson.expectedFindings ?? []) {
           for (const ev of f.evidence ?? []) {
-            if (ev.sourceRevisionId === src.sourceRevisionId) {
+            if (
+              ev.sourceRevisionId === src.sourceRevisionId &&
+              !ev.locator.startsWith('design:') &&
+              !ev.locator.startsWith('policy:') &&
+              !ev.locator.startsWith('repo:')
+            ) {
               testedLocatorsCount++;
               expect(
                 derivedLocatorSet.has(ev.locator),
diff --git a/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts b/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts
index 3c20bf6..db10ea9 100644
--- a/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts
+++ b/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts
@@ -106,7 +106,7 @@ describe('HTTP API: Discovery Sessions & Background Jobs', () => {
     expect(conflictRes.statusCode).toBe(409);
     expect(conflictRes.json().code).toBe('IDEMPOTENCY_CONFLICT');
 
-    // Run worker once -> completes all 3 baseline discovery stages
+    // Run worker once -> completes all 4 baseline discovery stages
     await composed.backgroundJobWorker.runOnce();
 
     const detailRes = await server.inject({
@@ -117,7 +117,7 @@ describe('HTTP API: Discovery Sessions & Background Jobs', () => {
     expect(detailRes.statusCode).toBe(200);
     expect(detailRes.json().session.status).toBe('completed');
     expect(detailRes.json().latestJob.status).toBe('succeeded');
-    expect(detailRes.json().latestJob.checkpoints).toHaveLength(3);
+    expect(detailRes.json().latestJob.checkpoints).toHaveLength(4);
     expect(detailRes.json().attempts).toHaveLength(1);
 
     // Simulate process restart against same storeDir
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index 98a89b8..01cbe55 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(14);
+        expect(status.currentVersion).toBe(15);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(14);
+        expect(readyBody.database?.details?.currentMigration).toBe(15);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 40fe73a..3720f0c 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(14);
+    expect(statusAfter.currentVersion).toBe(15);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index 3d0f215..f9fddb2 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(14);
+      expect(readyBody.database?.details?.currentMigration).toBe(15);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/discovery/api/discoveryApi.ts b/apps/web/src/features/discovery/api/discoveryApi.ts
index aabb028..8c65111 100644
--- a/apps/web/src/features/discovery/api/discoveryApi.ts
+++ b/apps/web/src/features/discovery/api/discoveryApi.ts
@@ -1,4 +1,6 @@
 import type {
+  AnalyzeDiscoverySessionRequestDto,
+  AnalyzeDiscoverySessionResponseDto,
   BackgroundJobDetailResponseDto,
   BackgroundJobDto,
   CancelBackgroundJobRequestDto,
@@ -86,6 +88,22 @@ export async function getDiscoverySession(
   );
 }
 
+export async function analyzeDiscoverySession(
+  productId: string,
+  sessionId: string,
+  body: AnalyzeDiscoverySessionRequestDto = {},
+  initiativeId?: string
+): Promise<AnalyzeDiscoverySessionResponseDto> {
+  return apiClient<AnalyzeDiscoverySessionResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/analyze`,
+    {
+      method: 'POST',
+      body: JSON.stringify(body),
+      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
+    }
+  );
+}
+
 export async function listBackgroundJobs(
   productId: string,
   filter?: ListBackgroundJobsFilter
diff --git a/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx b/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx
index f997259..257696a 100644
--- a/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx
+++ b/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx
@@ -14,6 +14,7 @@ import type {
 import { ScopeHeaderBar } from '../../products/components/ScopeHeaderBar';
 import { listContextManifests } from '../../knowledge/api/contextManifestsApi';
 import {
+  analyzeDiscoverySession,
   cancelBackgroundJob,
   compileDiscoverySession,
   getDiscoverySession,
@@ -60,6 +61,10 @@ export function DiscoveryWorkspace({
     readonly RequirementRevisionDto[]
   >([]);
   const [compiledFindings, setCompiledFindings] = useState<readonly CandidateFindingDto[]>([]);
+  const [supersededFindings, setSupersededFindings] = useState<readonly CandidateFindingDto[]>(
+    []
+  );
+  const [analyzingGaps, setAnalyzingGaps] = useState(false);
 
   const [title, setTitle] = useState('');
   const [featureIntentSummary, setFeatureIntentSummary] = useState('');
@@ -111,6 +116,7 @@ export function DiscoveryWorkspace({
         setAttempts(detail.attempts);
         setCompiledRequirements(detail.compiledRequirements ?? []);
         setCompiledFindings(detail.compiledFindings ?? []);
+        setSupersededFindings(detail.supersededFindings ?? []);
       } catch (err) {
         setError(err instanceof Error ? err.message : 'Failed to load discovery session detail');
       }
@@ -131,6 +137,7 @@ export function DiscoveryWorkspace({
       setAttempts([]);
       setCompiledRequirements([]);
       setCompiledFindings([]);
+      setSupersededFindings([]);
     }
   }, [loadSessionDetail, productId, selectedSessionId]);
 
@@ -197,6 +204,7 @@ export function DiscoveryWorkspace({
       setAttempts([]);
       setCompiledRequirements([]);
       setCompiledFindings([]);
+      setSupersededFindings([]);
       selectSessionInUrl(res.session.id);
       await loadSessionsAndManifests();
     } catch (err) {
@@ -261,6 +269,24 @@ export function DiscoveryWorkspace({
     }
   };
 
+  const handleAnalyzeGaps = useCallback(async () => {
+    if (!selectedSession || !productId) return;
+    setAnalyzingGaps(true);
+    setError(undefined);
+    try {
+      const sessionInitiativeId =
+        selectedSession.scope.kind === 'initiative'
+          ? selectedSession.scope.initiativeId
+          : undefined;
+      await analyzeDiscoverySession(productId, selectedSession.id, {}, sessionInitiativeId);
+      await loadSessionDetail(selectedSession.id);
+    } catch (err) {
+      setError(err instanceof Error ? err.message : String(err));
+    } finally {
+      setAnalyzingGaps(false);
+    }
+  }, [loadSessionDetail, productId, selectedSession]);
+
   return (
     <div className="min-h-screen bg-slate-50">
       <ScopeHeaderBar productId={productId} initiativeId={initiativeId} currentView="discovery" />
@@ -575,6 +601,116 @@ export function DiscoveryWorkspace({
                         ))}
                       </ul>
                     )}
+
+                    <div
+                      data-testid="compiled-findings-panel"
+                      className="pt-4 border-t border-gray-200 space-y-2"
+                    >
+                      <div className="flex items-center justify-between">
+                        <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
+                          Cross-Source Findings ({compiledFindings.length})
+                        </h4>
+                        <button
+                          type="button"
+                          data-testid="reanalyze-gaps-btn"
+                          onClick={handleAnalyzeGaps}
+                          disabled={analyzingGaps}
+                          className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 disabled:opacity-50"
+                        >
+                          {analyzingGaps ? 'Analyzing...' : 'Re-analyze Gaps'}
+                        </button>
+                      </div>
+
+                      {compiledFindings.length === 0 ? (
+                        <p className="text-xs text-gray-500">
+                          No active cross-source findings.
+                        </p>
+                      ) : (
+                        <ul className="space-y-2" data-testid="compiled-findings-list">
+                          {compiledFindings.map((finding) => {
+                            const isBlocker = (finding.severity ?? 'blocker') === 'blocker';
+                            const sourceLabel = finding.analysisSource ?? finding.discoveredBy;
+                            return (
+                              <li
+                                key={finding.id}
+                                data-testid={`compiled-finding-${finding.id}`}
+                                className={`p-3 border rounded-lg space-y-1.5 ${
+                                  isBlocker
+                                    ? 'border-red-200 bg-red-50/40'
+                                    : 'border-amber-200 bg-amber-50/40'
+                                }`}
+                              >
+                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
+                                  <span
+                                    className={`px-1.5 py-0.5 rounded font-bold ${
+                                      isBlocker
+                                        ? 'bg-red-100 text-red-800'
+                                        : 'bg-amber-100 text-amber-800'
+                                    }`}
+                                  >
+                                    {isBlocker ? 'Material Blocker' : 'Advisory Suggestion'}
+                                  </span>
+                                  {finding.priorityRank !== undefined && (
+                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
+                                      #{finding.priorityRank}
+                                    </span>
+                                  )}
+                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
+                                    {finding.type}
+                                  </span>
+                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
+                                    {sourceLabel}
+                                  </span>
+                                  <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">
+                                    {finding.disposition}
+                                  </span>
+                                  <span className="font-mono text-gray-400 ml-auto">
+                                    {finding.id}
+                                  </span>
+                                </div>
+                                {finding.rationale && (
+                                  <p className="text-sm text-gray-900">{finding.rationale}</p>
+                                )}
+                                {finding.impact && (
+                                  <p className="text-xs text-gray-700">
+                                    <span className="font-semibold">Impact:</span> {finding.impact}
+                                  </p>
+                                )}
+                                {finding.evidence.length > 0 && (
+                                  <div className="text-[11px] text-gray-600 font-mono">
+                                    Evidence:{' '}
+                                    {finding.evidence
+                                      .map((e) => `${e.sourceRevisionId}:${e.locator}`)
+                                      .join(', ')}
+                                  </div>
+                                )}
+                                {finding.missingEvidence && finding.missingEvidence.length > 0 && (
+                                  <div className="text-[11px] text-red-700">
+                                    <span className="font-semibold">Missing Evidence:</span>{' '}
+                                    {finding.missingEvidence.join('; ')}
+                                  </div>
+                                )}
+                              </li>
+                            );
+                          })}
+                        </ul>
+                      )}
+
+                      {supersededFindings.length > 0 && (
+                        <details className="text-xs text-gray-500 pt-1">
+                          <summary className="cursor-pointer font-medium">
+                            Historical superseded findings ({supersededFindings.length})
+                          </summary>
+                          <ul className="mt-1 space-y-1 pl-3 border-l border-gray-200">
+                            {supersededFindings.map((sf) => (
+                              <li key={sf.id} className="font-mono text-[11px]">
+                                {sf.id} ({sf.type}) → superseded by {sf.supersededByFindingId}
+                              </li>
+                            ))}
+                          </ul>
+                        </details>
+                      )}
+                    </div>
                   </div>
                 )}
               </>
diff --git a/packages/contracts/src/discovery/dto.ts b/packages/contracts/src/discovery/dto.ts
index a51bf32..9777d99 100644
--- a/packages/contracts/src/discovery/dto.ts
+++ b/packages/contracts/src/discovery/dto.ts
@@ -1,5 +1,7 @@
 import type { z } from 'zod';
 import type {
+  AnalyzeDiscoverySessionRequestDtoSchema,
+  AnalyzeDiscoverySessionResponseDtoSchema,
   CompileDiscoverySessionRequestDtoSchema,
   CompileDiscoverySessionResponseDtoSchema,
   ConfirmedDesignObservationInputDtoSchema,
@@ -34,3 +36,9 @@ export type ListDiscoverySessionsResponseDto = z.infer<
 export type DiscoverySessionDetailResponseDto = z.infer<
   typeof DiscoverySessionDetailResponseDtoSchema
 >;
+export type AnalyzeDiscoverySessionRequestDto = z.infer<
+  typeof AnalyzeDiscoverySessionRequestDtoSchema
+>;
+export type AnalyzeDiscoverySessionResponseDto = z.infer<
+  typeof AnalyzeDiscoverySessionResponseDtoSchema
+>;
diff --git a/packages/contracts/src/discovery/schemas.ts b/packages/contracts/src/discovery/schemas.ts
index 32dab9d..c841b87 100644
--- a/packages/contracts/src/discovery/schemas.ts
+++ b/packages/contracts/src/discovery/schemas.ts
@@ -152,5 +152,24 @@ export const DiscoverySessionDetailResponseDtoSchema = z.object({
   latestJob: BackgroundJobDtoSchema.optional(),
   attempts: z.array(BackgroundJobAttemptDtoSchema),
   compiledRequirements: z.array(RequirementRevisionDtoSchema).optional(),
-  compiledFindings: z.array(CandidateFindingDtoSchema).optional()
+  compiledFindings: z.array(CandidateFindingDtoSchema).optional(),
+  supersededFindings: z.array(CandidateFindingDtoSchema).optional()
+});
+
+export const AnalyzeDiscoverySessionRequestDtoSchema = z.object({
+  runIndependentPass: z.boolean().optional()
+});
+
+export const AnalyzeDiscoverySessionResponseDtoSchema = z.object({
+  sessionId: NonEmptyIdSchema,
+  scope: PlanningScopeDtoSchema,
+  inputDigest: Sha256DtoSchema,
+  findings: z.array(CandidateFindingDtoSchema),
+  supersededFindings: z.array(CandidateFindingDtoSchema),
+  createdCount: z.number().int().nonnegative(),
+  reusedCount: z.number().int().nonnegative(),
+  supersededCount: z.number().int().nonnegative(),
+  respectedResolvedCount: z.number().int().nonnegative(),
+  blockerCount: z.number().int().nonnegative(),
+  advisoryCount: z.number().int().nonnegative()
 });
diff --git a/packages/contracts/src/evaluation/dto.ts b/packages/contracts/src/evaluation/dto.ts
index d0cd658..84ae8d5 100644
--- a/packages/contracts/src/evaluation/dto.ts
+++ b/packages/contracts/src/evaluation/dto.ts
@@ -11,6 +11,11 @@ import type {
   ExpectedFindingDtoSchema,
   ExpectedNonFindingDtoSchema,
   SafeFixtureIdSchema,
+  EvaluationRepositoryCapabilityDtoSchema,
+  EvaluationRepositoryContradictionDtoSchema,
+  EvaluationRepositorySnapshotDtoSchema,
+  EvaluationDesignObservationDtoSchema,
+  EvaluationPolicyConstraintDtoSchema,
   EvaluationFixtureDtoSchema,
   EvaluationManifestEntryDtoSchema,
   EvaluationManifestDtoSchema,
@@ -57,6 +62,19 @@ export type FixtureCategoryDto = z.infer<typeof FixtureCategorySchema>;
 export type EvidenceExpectationDto = EvidenceReferenceDto;
 export type SafeFixtureIdDto = z.infer<typeof SafeFixtureIdSchema>;
 export type EvaluationSourceDto = z.infer<typeof EvaluationSourceDtoSchema>;
+export type EvaluationRepositoryCapabilityDto = z.infer<
+  typeof EvaluationRepositoryCapabilityDtoSchema
+>;
+export type EvaluationRepositoryContradictionDto = z.infer<
+  typeof EvaluationRepositoryContradictionDtoSchema
+>;
+export type EvaluationRepositorySnapshotDto = z.infer<
+  typeof EvaluationRepositorySnapshotDtoSchema
+>;
+export type EvaluationDesignObservationDto = z.infer<
+  typeof EvaluationDesignObservationDtoSchema
+>;
+export type EvaluationPolicyConstraintDto = z.infer<typeof EvaluationPolicyConstraintDtoSchema>;
 export type ExpectedRequirementDto = z.infer<typeof ExpectedRequirementDtoSchema>;
 export type ExpectedFindingDto = z.infer<typeof ExpectedFindingDtoSchema>;
 export type ExpectedNonFindingDto = z.infer<typeof ExpectedNonFindingDtoSchema>;
diff --git a/packages/contracts/src/evaluation/schemas.ts b/packages/contracts/src/evaluation/schemas.ts
index 51a46de..fd1a1cb 100644
--- a/packages/contracts/src/evaluation/schemas.ts
+++ b/packages/contracts/src/evaluation/schemas.ts
@@ -40,7 +40,21 @@ export const FIXTURE_CATEGORIES = [
   'subjective-normative-language'
 ] as const;
 
-export const FixtureCategorySchema = z.enum(FIXTURE_CATEGORIES);
+export const V3_ADDED_FIXTURE_CATEGORIES = [
+  'existing-capability-overlap',
+  'design-ambiguous-destructive-control',
+  'design-missing-error-behavior',
+  'design-policy-conflict',
+  'integration-gap',
+  'nfr-gap'
+] as const;
+
+export const V3_FIXTURE_CATEGORIES = [
+  ...FIXTURE_CATEGORIES,
+  ...V3_ADDED_FIXTURE_CATEGORIES
+] as const;
+
+export const FixtureCategorySchema = z.enum(V3_FIXTURE_CATEGORIES);
 
 /**
  * Direct alias/re-export of EvidenceReferenceDtoSchema to guarantee that fixture
@@ -103,6 +117,43 @@ export const ExpectedNonFindingDtoSchema = z.object({
   evidence: z.array(EvidenceExpectationDtoSchema).min(1)
 });
 
+export const EvaluationRepositoryCapabilityDtoSchema = z.object({
+  id: z.string().min(1),
+  kind: z.enum(['observed_implementation', 'planned_work', 'uncertainty']),
+  title: z.string().min(1),
+  summary: z.string().min(1),
+  locator: z.string().min(1)
+});
+
+export const EvaluationRepositoryContradictionDtoSchema = z.object({
+  id: z.string().min(1),
+  summary: z.string().min(1),
+  severity: z.enum(['low', 'medium', 'high']),
+  evidenceLocators: z.array(z.string().min(1))
+});
+
+export const EvaluationRepositorySnapshotDtoSchema = z.object({
+  id: z.string().min(1),
+  capabilities: z.array(EvaluationRepositoryCapabilityDtoSchema),
+  contradictions: z.array(EvaluationRepositoryContradictionDtoSchema).optional()
+});
+
+export const EvaluationDesignObservationDtoSchema = z.object({
+  observationId: z.string().min(1),
+  sourceRevisionId: z.string().min(1),
+  observedElement: z.string().min(1),
+  behavioralNote: z.string().min(1),
+  confirmedBy: z.string().min(1).optional()
+});
+
+export const EvaluationPolicyConstraintDtoSchema = z.object({
+  policyConstraintRevisionId: z.string().min(1),
+  policyConstraintId: z.string().min(1),
+  revision: z.number().int().positive(),
+  statement: z.string().min(1),
+  authorityReference: z.string().min(1)
+});
+
 export const EvaluationFixtureDtoSchema = z.object({
   fixtureId: SafeFixtureIdSchema,
   version: z.string().min(1),
@@ -111,6 +162,9 @@ export const EvaluationFixtureDtoSchema = z.object({
   categories: z.array(FixtureCategorySchema).min(1),
   canonicalMessyPackage: z.boolean().default(false),
   sources: z.array(EvaluationSourceDtoSchema).min(1),
+  repositorySnapshot: EvaluationRepositorySnapshotDtoSchema.optional(),
+  designObservations: z.array(EvaluationDesignObservationDtoSchema).optional(),
+  policyConstraints: z.array(EvaluationPolicyConstraintDtoSchema).optional(),
   expectedRequirements: z.array(ExpectedRequirementDtoSchema),
   expectedFindings: z.array(ExpectedFindingDtoSchema),
   expectedNonFindings: z.array(ExpectedNonFindingDtoSchema)
diff --git a/packages/contracts/src/requirements/dto.ts b/packages/contracts/src/requirements/dto.ts
index 952c780..0ba6a32 100644
--- a/packages/contracts/src/requirements/dto.ts
+++ b/packages/contracts/src/requirements/dto.ts
@@ -9,6 +9,10 @@ import type {
   RequirementsBaselineDtoSchema,
   ListRequirementsBaselinesResponseDtoSchema,
   CandidateFindingDtoSchema,
+  FindingSeveritySchema,
+  FindingAnalysisSourceSchema,
+  CrossSourceAnalysisFindingDtoSchema,
+  CrossSourceAnalysisResponseDtoSchema,
   InstantDtoSchema,
   SourceTypeSchema,
   RequirementCategorySchema,
@@ -105,7 +109,11 @@ export type RequirementsBaselineDto = z.infer<typeof RequirementsBaselineDtoSche
 export type ListRequirementsBaselinesResponseDto = z.infer<
   typeof ListRequirementsBaselinesResponseDtoSchema
 >;
+export type FindingSeverityDto = z.infer<typeof FindingSeveritySchema>;
+export type FindingAnalysisSourceDto = z.infer<typeof FindingAnalysisSourceSchema>;
 export type CandidateFindingDto = z.infer<typeof CandidateFindingDtoSchema>;
+export type CrossSourceAnalysisFindingDto = z.infer<typeof CrossSourceAnalysisFindingDtoSchema>;
+export type CrossSourceAnalysisResponseDto = z.infer<typeof CrossSourceAnalysisResponseDtoSchema>;
 export type CandidateRequirementDto = z.infer<typeof CandidateRequirementDtoSchema>;
 export type CandidateFindingResponseDto = z.infer<typeof CandidateFindingResponseDtoSchema>;
 export type CompiledRequirementsResponseDto = z.infer<typeof CompiledRequirementsResponseDtoSchema>;
diff --git a/packages/contracts/src/requirements/schemas.ts b/packages/contracts/src/requirements/schemas.ts
index acd5cfe..72afc84 100644
--- a/packages/contracts/src/requirements/schemas.ts
+++ b/packages/contracts/src/requirements/schemas.ts
@@ -19,6 +19,8 @@ import {
   SOURCE_TYPES,
   FINDING_TYPES,
   FINDING_DISPOSITIONS,
+  FINDING_SEVERITIES,
+  FINDING_ANALYSIS_SOURCES,
   DISCOVERED_BY,
   POLICY_CONSTRAINT_STATES,
   ENGINEERING_DECISION_STATES,
@@ -122,6 +124,9 @@ export const RequirementsBaselineDtoSchema = z.object({
 
 export const ListRequirementsBaselinesResponseDtoSchema = z.array(RequirementsBaselineDtoSchema);
 
+export const FindingSeveritySchema = z.enum(FINDING_SEVERITIES);
+export const FindingAnalysisSourceSchema = z.enum(FINDING_ANALYSIS_SOURCES);
+
 export const CandidateFindingDtoSchema = z.object({
   id: z.string().min(1),
   type: z.enum(FINDING_TYPES),
@@ -133,7 +138,16 @@ export const CandidateFindingDtoSchema = z.object({
   actorId: z.string().min(1).optional(),
   baselineId: z.string().min(1).optional(),
   originatingProjectionId: z.string().min(1).optional(),
-  scope: InitiativeScopeDtoSchema.optional()
+  scope: InitiativeScopeDtoSchema.optional(),
+  severity: FindingSeveritySchema.optional(),
+  impact: z.string().optional(),
+  missingEvidence: z.array(z.string().min(1)).optional(),
+  stableKey: z.string().regex(/^[0-9a-f]{64}$/).optional(),
+  inputDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
+  priorityRank: z.number().int().positive().optional(),
+  analysisSource: FindingAnalysisSourceSchema.optional(),
+  supersedesFindingId: z.string().min(1).optional(),
+  supersededByFindingId: z.string().min(1).optional()
 });
 
 export const CandidateEvidenceRefDtoSchema = EvidenceReferenceDtoSchema;
@@ -154,7 +168,27 @@ export const CandidateFindingResponseDtoSchema = z.object({
   type: z.enum(FINDING_TYPES),
   relatedRequirementKeys: z.array(z.string().min(1)),
   evidence: z.array(CandidateEvidenceRefDtoSchema),
-  rationale: z.string().min(1)
+  rationale: z.string().min(1),
+  severity: FindingSeveritySchema.optional(),
+  impact: z.string().optional(),
+  missingEvidence: z.array(z.string().min(1)).optional(),
+  subjectKey: z.string().min(1).optional()
+});
+
+export const CrossSourceAnalysisFindingDtoSchema = z.object({
+  findingKey: z.string().min(1),
+  type: z.enum(FINDING_TYPES),
+  severity: FindingSeveritySchema.optional(),
+  affectedRequirementIds: z.array(z.string().min(1)).optional(),
+  evidence: z.array(CandidateEvidenceRefDtoSchema),
+  rationale: z.string().min(1),
+  impact: z.string().optional(),
+  missingEvidence: z.array(z.string().min(1)).optional(),
+  subjectKey: z.string().min(1).optional()
+});
+
+export const CrossSourceAnalysisResponseDtoSchema = z.object({
+  findings: z.array(CrossSourceAnalysisFindingDtoSchema)
 });
 
 export const CompiledRequirementsResponseDtoSchema = z
diff --git a/packages/domain/src/requirements/CandidateFinding.ts b/packages/domain/src/requirements/CandidateFinding.ts
index ce78601..71b77a4 100644
--- a/packages/domain/src/requirements/CandidateFinding.ts
+++ b/packages/domain/src/requirements/CandidateFinding.ts
@@ -13,7 +13,12 @@ export const FINDING_TYPES = [
   'temporal-ambiguity',
   'data-boundary-ambiguity',
   'unsupported-assumption',
-  'subjective-normative-language'
+  'subjective-normative-language',
+  'capability-overlap',
+  'integration-gap',
+  'nfr-gap',
+  'design-conflict',
+  'design-interaction-ambiguity'
 ] as const;
 
 export type FindingType = (typeof FINDING_TYPES)[number];
@@ -22,7 +27,8 @@ export const FINDING_DISPOSITIONS = [
   'OPEN',
   'RESOLVED',
   'DISMISSED_FALSE_POSITIVE',
-  'ACCEPTED_RISK'
+  'ACCEPTED_RISK',
+  'SUPERSEDED'
 ] as const;
 
 export type FindingDisposition = (typeof FINDING_DISPOSITIONS)[number];
@@ -31,6 +37,22 @@ export const DISCOVERED_BY = ['model', 'heuristic', 'artifact-validation', 'huma
 
 export type DiscoveredBy = (typeof DISCOVERED_BY)[number];
 
+export const FINDING_SEVERITIES = ['blocker', 'advisory'] as const;
+
+export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
+
+export const FINDING_ANALYSIS_SOURCES = [
+  'deterministic',
+  'independent-model',
+  'compilation-model',
+  'human'
+] as const;
+
+export type FindingAnalysisSource = (typeof FINDING_ANALYSIS_SOURCES)[number];
+
+const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
+const MAX_IMPACT_LENGTH = 2000;
+
 export interface CandidateFinding {
   readonly id: FindingId;
   readonly type: FindingType;
@@ -43,6 +65,19 @@ export interface CandidateFinding {
   readonly baselineId?: RequirementsBaselineId;
   readonly originatingProjectionId?: string;
   readonly scope?: InitiativeScope;
+  readonly severity?: FindingSeverity;
+  readonly impact?: string;
+  readonly missingEvidence?: readonly string[];
+  readonly stableKey?: string;
+  readonly inputDigest?: string;
+  readonly priorityRank?: number;
+  readonly analysisSource?: FindingAnalysisSource;
+  readonly supersedesFindingId?: FindingId;
+  readonly supersededByFindingId?: FindingId;
+}
+
+export function isBlockingCandidateFinding(finding: CandidateFinding): boolean {
+  return finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker';
 }
 
 export function createCandidateFinding(params: {
@@ -57,6 +92,15 @@ export function createCandidateFinding(params: {
   baselineId?: RequirementsBaselineId;
   originatingProjectionId?: string;
   scope?: InitiativeScope;
+  severity?: FindingSeverity;
+  impact?: string;
+  missingEvidence?: readonly string[];
+  stableKey?: string;
+  inputDigest?: string;
+  priorityRank?: number;
+  analysisSource?: FindingAnalysisSource;
+  supersedesFindingId?: FindingId;
+  supersededByFindingId?: FindingId;
 }): CandidateFinding {
   if (!FINDING_TYPES.includes(params.type)) {
     throw new DomainError(`Invalid FindingType: '${String(params.type)}'`);
@@ -77,6 +121,54 @@ export function createCandidateFinding(params: {
     }
   }
 
+  if (params.severity !== undefined && !FINDING_SEVERITIES.includes(params.severity)) {
+    throw new DomainError(`Invalid FindingSeverity: '${String(params.severity)}'`);
+  }
+
+  if (
+    params.analysisSource !== undefined &&
+    !FINDING_ANALYSIS_SOURCES.includes(params.analysisSource)
+  ) {
+    throw new DomainError(`Invalid FindingAnalysisSource: '${String(params.analysisSource)}'`);
+  }
+
+  if (params.stableKey !== undefined && !SHA256_HEX_REGEX.test(params.stableKey)) {
+    throw new DomainError(`Invalid stableKey: must be a 64-character lowercase hex SHA-256 digest`);
+  }
+
+  if (params.inputDigest !== undefined && !SHA256_HEX_REGEX.test(params.inputDigest)) {
+    throw new DomainError(
+      `Invalid inputDigest: must be a 64-character lowercase hex SHA-256 digest`
+    );
+  }
+
+  if (
+    params.priorityRank !== undefined &&
+    (!Number.isInteger(params.priorityRank) || params.priorityRank < 1)
+  ) {
+    throw new DomainError(`Invalid priorityRank: must be an integer >= 1`);
+  }
+
+  if (params.supersedesFindingId !== undefined && params.supersedesFindingId === params.id) {
+    throw new DomainError(`Finding '${params.id}' cannot supersede itself`);
+  }
+
+  if (params.supersededByFindingId !== undefined && params.supersededByFindingId === params.id) {
+    throw new DomainError(`Finding '${params.id}' cannot be superseded by itself`);
+  }
+
+  if (disposition === 'SUPERSEDED' && params.supersededByFindingId === undefined) {
+    throw new DomainError(
+      `Finding '${params.id}' with disposition 'SUPERSEDED' requires supersededByFindingId`
+    );
+  }
+
+  if (disposition !== 'SUPERSEDED' && params.supersededByFindingId !== undefined) {
+    throw new DomainError(
+      `Finding '${params.id}' with disposition '${disposition}' cannot set supersededByFindingId`
+    );
+  }
+
   const affectedRequirementRevisions = params.affectedRequirementRevisions
     ? Object.freeze([...params.affectedRequirementRevisions])
     : Object.freeze([]);
@@ -99,6 +191,25 @@ export function createCandidateFinding(params: {
         ? params.rationale.trim()
         : undefined;
 
+  const trimmedImpact =
+    params.impact !== undefined && params.impact.trim().length > 0
+      ? params.impact.trim()
+      : undefined;
+  if (trimmedImpact !== undefined && trimmedImpact.length > MAX_IMPACT_LENGTH) {
+    throw new DomainError(
+      `Finding impact exceeds maximum length of ${MAX_IMPACT_LENGTH} characters`
+    );
+  }
+
+  const missingEvidence =
+    params.missingEvidence !== undefined
+      ? Object.freeze(
+          params.missingEvidence
+            .map((item) => item.trim())
+            .filter((item) => item.length > 0)
+        )
+      : undefined;
+
   const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
 
   return Object.freeze({
@@ -114,15 +225,54 @@ export function createCandidateFinding(params: {
     ...(params.originatingProjectionId !== undefined
       ? { originatingProjectionId: params.originatingProjectionId }
       : {}),
-    ...(scope !== undefined ? { scope } : {})
+    ...(scope !== undefined ? { scope } : {}),
+    ...(params.severity !== undefined ? { severity: params.severity } : {}),
+    ...(trimmedImpact !== undefined ? { impact: trimmedImpact } : {}),
+    ...(missingEvidence !== undefined ? { missingEvidence } : {}),
+    ...(params.stableKey !== undefined ? { stableKey: params.stableKey } : {}),
+    ...(params.inputDigest !== undefined ? { inputDigest: params.inputDigest } : {}),
+    ...(params.priorityRank !== undefined ? { priorityRank: params.priorityRank } : {}),
+    ...(params.analysisSource !== undefined ? { analysisSource: params.analysisSource } : {}),
+    ...(params.supersedesFindingId !== undefined
+      ? { supersedesFindingId: params.supersedesFindingId }
+      : {}),
+    ...(params.supersededByFindingId !== undefined
+      ? { supersededByFindingId: params.supersededByFindingId }
+      : {})
   });
 }
 
+function preserveMetadata(finding: CandidateFinding) {
+  return {
+    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
+    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
+    ...(finding.originatingProjectionId !== undefined
+      ? { originatingProjectionId: finding.originatingProjectionId }
+      : {}),
+    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
+    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
+    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
+    ...(finding.missingEvidence !== undefined ? { missingEvidence: finding.missingEvidence } : {}),
+    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
+    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
+    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
+    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
+    ...(finding.supersedesFindingId !== undefined
+      ? { supersedesFindingId: finding.supersedesFindingId }
+      : {})
+  };
+}
+
 function transitionDisposition(
   finding: CandidateFinding,
-  newDisposition: FindingDisposition,
+  newDisposition: Exclude<FindingDisposition, 'OPEN' | 'SUPERSEDED'>,
   rationale: string
 ): CandidateFinding {
+  if (finding.disposition === 'SUPERSEDED') {
+    throw new DomainError(
+      `Cannot transition SUPERSEDED finding '${finding.id}' to '${newDisposition}'`
+    );
+  }
   if (typeof rationale !== 'string' || rationale.trim().length === 0) {
     throw new FindingRationaleRequiredError(newDisposition);
   }
@@ -135,12 +285,7 @@ function transitionDisposition(
     discoveredBy: finding.discoveredBy,
     disposition: newDisposition,
     rationale: rationale.trim(),
-    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
-    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
-    ...(finding.originatingProjectionId !== undefined
-      ? { originatingProjectionId: finding.originatingProjectionId }
-      : {}),
-    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
+    ...preserveMetadata(finding)
   });
 }
 
@@ -159,7 +304,43 @@ export function acceptRisk(finding: CandidateFinding, rationale: string): Candid
   return transitionDisposition(finding, 'ACCEPTED_RISK', rationale);
 }
 
+export function supersedeFinding(
+  finding: CandidateFinding,
+  supersededByFindingId: FindingId,
+  rationale: string
+): CandidateFinding {
+  if (finding.disposition !== 'OPEN') {
+    throw new DomainError(
+      `Cannot supersede finding '${finding.id}' with disposition '${finding.disposition}'; only OPEN findings can be superseded`
+    );
+  }
+  if (supersededByFindingId === finding.id) {
+    throw new DomainError(`Finding '${finding.id}' cannot be superseded by itself`);
+  }
+  if (typeof rationale !== 'string' || rationale.trim().length === 0) {
+    throw new FindingRationaleRequiredError('SUPERSEDED');
+  }
+
+  return Object.freeze({
+    id: finding.id,
+    type: finding.type,
+    affectedRequirementRevisions: finding.affectedRequirementRevisions,
+    evidence: finding.evidence,
+    discoveredBy: finding.discoveredBy,
+    disposition: 'SUPERSEDED',
+    rationale: rationale.trim(),
+    ...preserveMetadata(finding),
+    supersededByFindingId
+  });
+}
+
 export function reopenFinding(finding: CandidateFinding, rationale?: string): CandidateFinding {
+  if (finding.disposition === 'SUPERSEDED') {
+    throw new DomainError(
+      `Cannot reopen SUPERSEDED finding '${finding.id}'; act on its successor finding instead`
+    );
+  }
+
   return Object.freeze({
     id: finding.id,
     type: finding.type,
@@ -170,11 +351,6 @@ export function reopenFinding(finding: CandidateFinding, rationale?: string): Ca
     ...(rationale !== undefined && rationale.trim().length > 0
       ? { rationale: rationale.trim() }
       : {}),
-    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
-    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
-    ...(finding.originatingProjectionId !== undefined
-      ? { originatingProjectionId: finding.originatingProjectionId }
-      : {}),
-    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
+    ...preserveMetadata(finding)
   });
 }
diff --git a/packages/domain/src/requirements/StoryReadiness.ts b/packages/domain/src/requirements/StoryReadiness.ts
index 58af354..609e6c7 100644
--- a/packages/domain/src/requirements/StoryReadiness.ts
+++ b/packages/domain/src/requirements/StoryReadiness.ts
@@ -10,7 +10,12 @@ import type { Story } from './Story.js';
 import type { RequirementsBaseline } from './RequirementsBaseline.js';
 import type { RequirementRevision } from './RequirementRevision.js';
 import type { PolicyConstraintRevision } from './PolicyConstraintRevision.js';
-import { FINDING_TYPES, type CandidateFinding, type FindingType } from './CandidateFinding.js';
+import {
+  FINDING_TYPES,
+  isBlockingCandidateFinding,
+  type CandidateFinding,
+  type FindingType
+} from './CandidateFinding.js';
 import type { EngineeringDecision } from './EngineeringDecision.js';
 import { detectCycles, findCyclicStoryIds, findCycleForStory } from './StoryDependencyGraph.js';
 
@@ -242,7 +247,7 @@ export function evaluateStoryReadiness(
   const blockingFindingIds: string[] = [];
 
   for (const finding of candidateFindings) {
-    if (finding.disposition !== 'OPEN') {
+    if (!isBlockingCandidateFinding(finding)) {
       continue;
     }
     if (!blockingTypes.has(finding.type)) {
diff --git a/packages/domain/src/requirements/index.ts b/packages/domain/src/requirements/index.ts
index a5daf14..a319a4f 100644
--- a/packages/domain/src/requirements/index.ts
+++ b/packages/domain/src/requirements/index.ts
@@ -12,6 +12,7 @@ export * from './RequirementResolutionState.js';
 export * from './Requirement.js';
 export * from './RequirementRevision.js';
 export * from './CandidateFinding.js';
+export * from './FindingAnalysis.js';
 export * from './RequirementsBaseline.js';
 export * from './PolicyConstraint.js';
 export * from './PolicyConstraintRevision.js';
```

Fix diff since previous review:

```diff
diff --git a/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts b/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts
index 1207187..636dcd4 100644
--- a/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts
+++ b/apps/orchestrator/src/application/evaluation/EvaluateRequirementsCompilerUseCase.ts
@@ -5,6 +5,17 @@ import path from 'node:path';
 import {
   now,
   createSourceId,
+  createPolicyConstraintId,
+  createPolicyConstraintRevisionId,
+  createPolicyConstraintRevision,
+  createConfirmedDesignObservation,
+  createActorId,
+  createProductId,
+  createRegisteredRepositoryId,
+  createRepositorySnapshotId,
+  LEGACY_INITIATIVE_SCOPE,
+  type ConfirmedDesignObservation,
+  type RepositoryContextSnapshot,
   type RequirementRevision,
   type CandidateFinding
 } from '@solutions-studio/domain';
@@ -29,6 +40,7 @@ import {
   COMPILER_VERSION,
   PROMPT_VERSION
 } from '../use-cases/CompileRequirementsUseCase.js';
+import { AnalyzeDiscoveryGapsUseCase } from '../use-cases/AnalyzeDiscoveryGapsUseCase.js';
 import type {
   LoadedCorpus,
   ICorpusLoader,
@@ -62,6 +74,7 @@ export interface EvaluateRequirementsCompilerOptions {
   readonly providerName?: string;
   readonly gatewayConfig?: Record<string, unknown>;
   readonly storeDir?: string;
+  readonly runCrossSourceGapAnalysis?: boolean;
 }
 
 export interface EvaluationRunExecutionResult {
@@ -210,6 +223,22 @@ export class EvaluateRequirementsCompilerUseCase {
           capturedRecords
         });
 
+        // Step 3b: Seed optional policy constraints for cross-source analysis
+        for (const pol of loaded.fixture.policyConstraints ?? []) {
+          await fixtureRepo.savePolicyConstraintRevision(
+            createPolicyConstraintRevision({
+              id: createPolicyConstraintRevisionId(pol.policyConstraintRevisionId),
+              policyConstraintId: createPolicyConstraintId(pol.policyConstraintId),
+              revision: pol.revision,
+              statement: pol.statement,
+              authorityReference: pol.authorityReference,
+              state: 'ACCEPTED',
+              createdAt: executedAt,
+              createdBy: 'evaluation-harness'
+            })
+          );
+        }
+
         // Step 4: Invoke CompileRequirementsUseCase
         const compiler = new CompileRequirementsUseCase(gateway, fixtureRepo);
         const startTime = Date.now();
@@ -217,6 +246,140 @@ export class EvaluateRequirementsCompilerUseCase {
           sourceRevisionIds: capturedRecords.map((r) => r.revision.id),
           selectionMode: 'historical'
         });
+
+        // Step 4b: Optionally invoke AnalyzeDiscoveryGapsUseCase (Stage 2)
+        const shouldRunGapAnalysis =
+          options?.runCrossSourceGapAnalysis === true ||
+          loaded.fixture.repositorySnapshot !== undefined ||
+          (loaded.fixture.designObservations?.length ?? 0) > 0 ||
+          (loaded.fixture.policyConstraints?.length ?? 0) > 0;
+
+        let analyzedFindings: readonly CandidateFinding[] | undefined;
+        if (shouldRunGapAnalysis) {
+          const snapDef = loaded.fixture.repositorySnapshot;
+          const repositorySnapshot: RepositoryContextSnapshot | undefined = snapDef
+            ? ({
+                id: createRepositorySnapshotId(snapDef.id),
+                productId: createProductId('PROD-EVAL'),
+                repositoryId: createRegisteredRepositoryId(`REPO-${fixtureId}`),
+                provider: 'github',
+                repositorySlug: `eval/${fixtureId}`,
+                branch: 'main',
+                commitSha: '0'.repeat(40),
+                sequenceNumber: 1,
+                capturedAt: executedAt,
+                capturedBy: createActorId('evaluation-harness'),
+                manifestDigest: '0'.repeat(64),
+                manifest: {
+                  commitSha: '0'.repeat(40),
+                  selectionPolicyVersion: 'v1',
+                  treeEntryCount: snapDef.capabilities.length,
+                  treeTruncated: false,
+                  omittedSecretPathCount: 0,
+                  collectedFiles: [],
+                  omissions: [],
+                  totalBytesRead: 0,
+                  bounds: {
+                    maxFiles: 100,
+                    maxFileBytes: 65536,
+                    maxTotalBytes: 1048576,
+                    maxTreeEntries: 1000,
+                    maxTrackerItems: 100
+                  },
+                  completeness: 'complete',
+                  mutableMetadata: {
+                    capturedAt: executedAt,
+                    issues: {
+                      available: false,
+                      itemCount: 0,
+                      truncated: false,
+                      capturedAt: executedAt,
+                      items: []
+                    },
+                    pullRequests: {
+                      available: false,
+                      itemCount: 0,
+                      truncated: false,
+                      capturedAt: executedAt,
+                      items: []
+                    }
+                  },
+                  modelMetadata: {
+                    analysisMode: 'deterministic_fallback'
+                  }
+                },
+                capabilityMap: {
+                  entries: snapDef.capabilities.map((cap) => ({
+                    id: cap.id,
+                    name: cap.title,
+                    summary: cap.summary,
+                    classification: cap.kind,
+                    authorityNotice: 'untrusted_repository_evidence' as const,
+                    citations: [
+                      {
+                        kind: 'file' as const,
+                        path: cap.locator,
+                        contentHash: '0'.repeat(64),
+                        locator: cap.locator,
+                        fileCategory: 'source' as const
+                      }
+                    ]
+                  })),
+                  contradictions: (snapDef.contradictions ?? []).map((c) => ({
+                    summary: c.summary,
+                    severity: c.severity,
+                    claimedCitation: {
+                      kind: 'file' as const,
+                      path: c.evidenceLocators[0] ?? 'README.md',
+                      contentHash: '0'.repeat(64),
+                      locator: c.evidenceLocators[0] ?? 'README.md',
+                      fileCategory: 'other' as const
+                    }
+                  })),
+                  evidenceGaps: []
+                },
+                designEvidence: {
+                  status: 'missing',
+                  authorityDistinction: 'observed_repository_convention',
+                  designDocs: [],
+                  tokensAndThemes: [],
+                  componentLibraries: [],
+                  uiRoutes: [],
+                  visualAndInteractionTests: [],
+                  contradictions: [],
+                  missingSignals: ['evaluation-fixture']
+                }
+              } as RepositoryContextSnapshot)
+            : undefined;
+
+          const designObservations: ConfirmedDesignObservation[] = (
+            loaded.fixture.designObservations ?? []
+          ).map((obs) => {
+            const actualSourceRevId =
+              lineageMap?.declaredToCaptured.get(obs.sourceRevisionId) ?? obs.sourceRevisionId;
+            return createConfirmedDesignObservation({
+              observationId: obs.observationId,
+              designArtifactId: 'DESIGN-FIXTURE',
+              designRevisionId: actualSourceRevId,
+              screenId: 'main',
+              observedElement: obs.observedElement,
+              behavioralNote: obs.behavioralNote,
+              confirmedBy: obs.confirmedBy ?? 'evaluation-harness',
+              confirmedAt: executedAt
+            });
+          });
+
+          const gapAnalyzer = new AnalyzeDiscoveryGapsUseCase(fixtureRepo, gateway);
+          const gapResult = await gapAnalyzer.execute({
+            scope: LEGACY_INITIATIVE_SCOPE,
+            ...(repositorySnapshot !== undefined ? { repositorySnapshot } : {}),
+            ...(designObservations.length > 0
+              ? { confirmedDesignObservations: designObservations }
+              : {}),
+            runIndependentPass: false
+          });
+          analyzedFindings = gapResult.findings;
+        }
         const durationMs = Date.now() - startTime;
 
         // Step 5: Score structural observations
@@ -232,10 +395,14 @@ export class EvaluateRequirementsCompilerUseCase {
         }
 
         const observedFindings: CandidateFinding[] = [];
-        for (const findingId of compileResult.acceptedFindingIds) {
-          const finding = await fixtureRepo.getCandidateFinding(findingId);
-          if (finding) {
-            observedFindings.push(finding);
+        if (analyzedFindings !== undefined) {
+          observedFindings.push(...analyzedFindings);
+        } else {
+          for (const findingId of compileResult.acceptedFindingIds) {
+            const finding = await fixtureRepo.getCandidateFinding(findingId);
+            if (finding) {
+              observedFindings.push(finding);
+            }
           }
         }
 
@@ -265,6 +432,8 @@ export class EvaluateRequirementsCompilerUseCase {
                 reason: 'Generation provider did not return runtime execution metadata'
               };
 
+        const observedFindingIds = observedFindings.map((f) => f.id);
+
         fixtureResults.push({
           fixtureId,
           status: 'completed',
@@ -273,10 +442,10 @@ export class EvaluateRequirementsCompilerUseCase {
             capturedSourceRevisionIds: capturedRecords.map((r) => r.revision.id),
             inputSourceRevisionIds: capturedRecords.map((r) => r.revision.id),
             acceptedRequirementRevisions: [...compileResult.acceptedRequirementRevisions],
-            acceptedFindingIds: [...compileResult.acceptedFindingIds],
+            acceptedFindingIds: observedFindingIds,
             acceptedRequirementCount: compileResult.acceptedRequirementRevisions.length,
             rejectedRequirementCount: compileResult.rejectedRequirements.length,
-            acceptedFindingCount: compileResult.acceptedFindingIds.length,
+            acceptedFindingCount: observedFindingIds.length,
             rejectedFindingCount: compileResult.rejectedFindings.length,
             rawResponse: compileResult.rawResponse,
             providerMetadata
diff --git a/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts b/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts
index cdd8b08..6d10d82 100644
--- a/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts
+++ b/apps/orchestrator/src/application/evaluation/aggregateEvaluationScores.ts
@@ -1,6 +1,7 @@
 import { REQUIREMENT_CATEGORIES, type RequirementCategory } from '@solutions-studio/domain';
 import {
   FIXTURE_CATEGORIES,
+  V3_ADDED_FIXTURE_CATEGORIES,
   type FixtureCategoryDto,
   type EvaluationFixtureResultDto,
   type AggregateCategoryScoresDto,
@@ -56,8 +57,15 @@ export function aggregateEvaluationScores(
   }
 
   // Aggregate findings by category
+  const activeV3Categories = V3_ADDED_FIXTURE_CATEGORIES.filter((cat) =>
+    completedFixtures.some((res) => res.measured.score.findingsByCategory[cat] !== undefined)
+  );
+  const categoriesToAggregate: readonly FixtureCategoryDto[] = [
+    ...FIXTURE_CATEGORIES,
+    ...activeV3Categories
+  ];
   const findingsByCategory = {} as Record<FixtureCategoryDto, ScoreCountersDto>;
-  for (const cat of FIXTURE_CATEGORIES) {
+  for (const cat of categoriesToAggregate) {
     let tp = 0;
     let fp = 0;
     let fn = 0;
diff --git a/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts b/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts
index f7a2e96..e0e80e7 100644
--- a/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts
+++ b/apps/orchestrator/src/application/evaluation/normalizeExpectedGroundTruth.ts
@@ -33,11 +33,18 @@ export function normalizeExpectedGroundTruth(
   fixture: EvaluationFixtureDto,
   lineageMap: SourceLineageMap
 ): NormalizedGroundTruth {
+  const nonSourceIds = new Set<string>([
+    ...(fixture.repositorySnapshot ? [fixture.repositorySnapshot.id] : []),
+    ...(fixture.policyConstraints?.map((p) => p.policyConstraintRevisionId) ?? [])
+  ]);
+  const resolveRefId = (id: string): string =>
+    nonSourceIds.has(id) ? id : lineageMap.resolveDeclared(id);
+
   const expectedRequirements: NormalizedExpectedRequirement[] = fixture.expectedRequirements.map(
     (req) => {
       const normalizedEvidence = normalizeEvidence(
         req.evidence.map((e) => ({
-          sourceRevisionId: lineageMap.resolveDeclared(e.sourceRevisionId),
+          sourceRevisionId: resolveRefId(e.sourceRevisionId),
           locator: e.locator
         }))
       );
@@ -53,7 +60,7 @@ export function normalizeExpectedGroundTruth(
   const expectedFindings: NormalizedExpectedFinding[] = fixture.expectedFindings.map((finding) => {
     const normalizedEvidence = normalizeEvidence(
       finding.evidence.map((e) => ({
-        sourceRevisionId: lineageMap.resolveDeclared(e.sourceRevisionId),
+        sourceRevisionId: resolveRefId(e.sourceRevisionId),
         locator: e.locator
       }))
     );
diff --git a/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts b/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts
index b2e9b49..769f77d 100644
--- a/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts
+++ b/apps/orchestrator/src/application/evaluation/renderEvaluationReport.ts
@@ -1,5 +1,5 @@
 import type { EvaluationReportDto, ScoreCountersDto } from '@solutions-studio/contracts';
-import { FIXTURE_CATEGORIES } from '@solutions-studio/contracts';
+import { V3_FIXTURE_CATEGORIES } from '@solutions-studio/contracts';
 import { REQUIREMENT_CATEGORIES } from '@solutions-studio/domain';
 
 function formatPercent(val: number | null): string {
@@ -96,8 +96,9 @@ export function renderHumanReport(report: EvaluationReportDto): string {
   lines.push('');
   lines.push('| Defect Category | TP | FP | FN | Precision | Recall | F1 Score |');
   lines.push('| :--- | :---: | :---: | :---: | :---: | :---: | :---: |');
-  for (const cat of FIXTURE_CATEGORIES) {
+  for (const cat of V3_FIXTURE_CATEGORIES) {
     const counters = report.aggregateScores.findingsByCategory[cat];
+    if (!counters) continue;
     lines.push(formatCountersRow(cat, counters));
   }
   lines.push('');
@@ -312,5 +313,12 @@ export function renderHumanReport(report: EvaluationReportDto): string {
     lines.push('');
   }
 
+  lines.push('## Scope & Non-Exhaustiveness Statement');
+  lines.push('');
+  lines.push(
+    '> [!IMPORTANT]\n> This adversarial evaluation measures observed true positives, false positives, and misses (false negatives) against the versioned fixture corpus only. It makes **no claim of exhaustive defect detection** across arbitrary product specifications, and enforces **no fixed invented quality or pass threshold**.'
+  );
+  lines.push('');
+
   return lines.join('\n');
 }
diff --git a/apps/orchestrator/src/application/evaluation/scoreFixture.ts b/apps/orchestrator/src/application/evaluation/scoreFixture.ts
index ede3f9a..5e4c6c3 100644
--- a/apps/orchestrator/src/application/evaluation/scoreFixture.ts
+++ b/apps/orchestrator/src/application/evaluation/scoreFixture.ts
@@ -6,6 +6,7 @@ import {
 } from '@solutions-studio/domain';
 import {
   FIXTURE_CATEGORIES,
+  V3_ADDED_FIXTURE_CATEGORIES,
   type FixtureCategoryDto,
   type FixtureScorerResultDto,
   type ScoreCountersDto,
@@ -425,8 +426,18 @@ export function scoreFixture(input: ScoreFixtureInput): FixtureScorerResultDto {
   }
 
   // 4. Aggregate finding counters by category
+  const activeV3Categories = V3_ADDED_FIXTURE_CATEGORIES.filter(
+    (cat) =>
+      groundTruth.expectedFindings.some((f) => f.category === cat) ||
+      matchedFindings.some((m) => m.category === cat) ||
+      mismatchedFindings.some((m) => m.category === cat)
+  );
+  const categoriesToScore: readonly FixtureCategoryDto[] = [
+    ...FIXTURE_CATEGORIES,
+    ...activeV3Categories
+  ];
   const findingsByCategory = {} as Record<FixtureCategoryDto, ScoreCountersDto>;
-  for (const cat of FIXTURE_CATEGORIES) {
+  for (const cat of categoriesToScore) {
     const tp = matchedFindings.filter((m) => m.category === cat).length;
     const fp = mismatchedFindings.filter(
       (m) =>
diff --git a/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts b/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts
index c78bd13..74f041f 100644
--- a/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts
+++ b/apps/orchestrator/src/application/jobs/DiscoveryCompilationStagePipeline.ts
@@ -16,6 +16,7 @@ import type {
   GetContextManifestUseCase
 } from '../use-cases/product/ContextAssemblyUseCases.js';
 import type { CompileRequirementsUseCase } from '../use-cases/CompileRequirementsUseCase.js';
+import type { AnalyzeDiscoveryGapsUseCase } from '../use-cases/AnalyzeDiscoveryGapsUseCase.js';
 import { IncompleteCompilationContextError } from '../use-cases/CompileRequirementsErrors.js';
 import type {
   IJobStagePipeline,
@@ -73,10 +74,15 @@ export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
       stageLabel: 'Compile candidate requirements & findings',
       stageOrder: 1
     },
+    {
+      stageKey: 'analyze-gaps-and-contradictions',
+      stageLabel: 'Analyze cross-source gaps & contradictions',
+      stageOrder: 2
+    },
     {
       stageKey: 'finalize-session-snapshot',
       stageLabel: 'Finalize discovery session snapshot',
-      stageOrder: 2
+      stageOrder: 3
     }
   ]);
 
@@ -84,7 +90,8 @@ export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
     private readonly requirementsRepo: IRequirementsRepository,
     private readonly assembleContextUseCase: AssembleProductContextUseCase,
     private readonly getContextManifestUseCase: GetContextManifestUseCase,
-    private readonly compileRequirementsUseCase: CompileRequirementsUseCase
+    private readonly compileRequirementsUseCase: CompileRequirementsUseCase,
+    private readonly analyzeDiscoveryGapsUseCase?: AnalyzeDiscoveryGapsUseCase
   ) {}
 
   async executeStage(
@@ -362,6 +369,65 @@ export class DiscoveryCompilationStagePipeline implements IJobStagePipeline {
       };
     }
 
+    if (stage.stageKey === 'analyze-gaps-and-contradictions') {
+      if (job.scope.kind === 'product' || !this.analyzeDiscoveryGapsUseCase) {
+        return {
+          kind: 'completed',
+          outputDigest: sha256Json({
+            stage: stage.stageKey,
+            skipped: true,
+            scopeKind: job.scope.kind
+          }),
+          resultRefs: [],
+          summary: 'Cross-source gap analysis skipped for product-scoped discovery'
+        };
+      }
+
+      await context.reportProgress(
+        'Running cross-source gap, contradiction, and design-conflict analysis'
+      );
+
+      const manifestRef =
+        job.checkpoints.flatMap((c) => c.resultRefs).find((r) => r.kind === 'context-manifest') ??
+        (job.inputManifest.contextManifestId
+          ? { kind: 'context-manifest' as const, id: job.inputManifest.contextManifestId }
+          : undefined);
+
+      const loaded = manifestRef
+        ? await this.getContextManifestUseCase.execute({
+            productId: job.scope.productId,
+            manifestId: createContextManifestId(manifestRef.id)
+          })
+        : undefined;
+
+      const cfg = job.inputManifest.compilationConfig;
+      const analysis = await this.analyzeDiscoveryGapsUseCase.execute({
+        scope: job.scope,
+        ...(loaded ? { contextManifest: loaded.manifest, resolvedContextEvidence: loaded.evidence } : {}),
+        ...(cfg?.confirmedDesignObservations
+          ? { confirmedDesignObservations: cfg.confirmedDesignObservations }
+          : {}),
+        actorId: job.createdBy
+      });
+
+      const resultRefs: JobResultReference[] = analysis.findings.map((f) => ({
+        kind: 'candidate-finding' as const,
+        id: f.id,
+        label: `Candidate finding (${f.severity ?? 'blocker'})`
+      }));
+
+      return {
+        kind: 'completed',
+        outputDigest: sha256Json({
+          stage: stage.stageKey,
+          inputDigest: analysis.inputDigest,
+          findingIds: analysis.findings.map((f) => f.id)
+        }),
+        resultRefs,
+        summary: `Analyzed cross-source gaps: ${analysis.blockerCount} blocker(s), ${analysis.advisoryCount} advisory (${analysis.createdCount} created, ${analysis.supersededCount} superseded)`
+      };
+    }
+
     if (stage.stageKey === 'finalize-session-snapshot') {
       await context.reportProgress('Finalizing discovery session snapshot');
       const sessionRef: JobResultReference = {
diff --git a/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts b/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts
index 492b969..f13bb73 100644
--- a/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/CompileRequirementsUseCase.ts
@@ -44,6 +44,11 @@ import {
   type SourceSelectionMode,
   type SourceStalenessLookupEntry
 } from '@solutions-studio/domain';
+import {
+  computeAnalysisInputDigest,
+  computeCanonicalFindingStableKey,
+  loadActivePolicyConstraintRevisions
+} from './findingIdentity.js';
 import type { ResolvedContextEvidence } from './product/ContextAssemblyUseCases.js';
 import type {
   IGenerationGateway,
@@ -583,6 +588,27 @@ export class CompileRequirementsUseCase {
     const reusedFindingIds: FindingId[] = [];
     const findingsToPersist: CandidateFinding[] = [];
 
+    const revIdToReqId = new Map<RequirementRevisionId, RequirementId>();
+    for (const rev of existingList) {
+      revIdToReqId.set(rev.id, rev.requirementId);
+    }
+    for (const rev of revisionsToPersist) {
+      revIdToReqId.set(rev.id, rev.requirementId);
+    }
+
+    const activePolicyRevisions = await loadActivePolicyConstraintRevisions(
+      this.repository,
+      input.scope
+    );
+    const stage1InputDigest = computeAnalysisInputDigest({
+      contextManifestHash: input.contextManifest?.contextHash,
+      sourceRevisionIds: input.sourceRevisionIds,
+      requirementRevisionIds: acceptedRequirementRevisions,
+      policyConstraintRevisionIds: activePolicyRevisions.map((p) => p.id),
+      repositorySnapshotId: input.contextManifest?.repositorySnapshot?.snapshotId,
+      confirmedDesignObservations: input.confirmedDesignObservations
+    });
+
     for (const item of validatedFindings) {
       const fp = this.findingFingerprint(
         item.dto.type,
@@ -600,12 +626,30 @@ export class CompileRequirementsUseCase {
       const findingUuid = randomUUID();
       const findingId = createFindingId(`FINDING-${findingUuid}`);
 
+      const affectedRequirementIds = item.affectedRequirementRevisions
+        .map((revId) => revIdToReqId.get(revId))
+        .filter((id): id is RequirementId => id !== undefined);
+      const stableKey = computeCanonicalFindingStableKey({
+        type: item.dto.type,
+        affectedRequirementIds,
+        evidence: item.refs,
+        ...(item.dto.subjectKey !== undefined ? { subjectKey: item.dto.subjectKey } : {})
+      });
+
       const finding = createCandidateFinding({
         id: findingId,
         type: item.dto.type,
         affectedRequirementRevisions: item.affectedRequirementRevisions,
         evidence: item.refs,
         discoveredBy: 'model',
+        analysisSource: 'compilation-model',
+        severity: item.dto.severity ?? 'blocker',
+        ...(item.dto.impact !== undefined ? { impact: item.dto.impact } : {}),
+        ...(item.dto.missingEvidence !== undefined
+          ? { missingEvidence: item.dto.missingEvidence }
+          : {}),
+        stableKey,
+        inputDigest: stage1InputDigest,
         disposition: 'OPEN',
         rationale: item.dto.rationale,
         scope: input.scope
diff --git a/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts b/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts
index 761b127..9ac11ea 100644
--- a/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/CreateRequirementsBaselineUseCase.ts
@@ -1,6 +1,7 @@
 import { randomUUID } from 'node:crypto';
 import {
   createRequirementsBaseline,
+  isLegacyScope,
   createRequirementsBaselineId,
   createReviewerId,
   createInstant,
@@ -136,13 +137,15 @@ export class CreateRequirementsBaselineUseCase {
     }
 
     const allFindings = await this.repository.listCandidateFindings(input.scope);
+    const isNonLegacy = input.scope !== undefined && !isLegacyScope(input.scope);
 
-    // Authority gate: verify non-OPEN findings affecting proposed lineage have valid audit history
+    // Authority gate: verify non-OPEN findings affecting proposed lineage (or scope-wide in non-legacy scopes) have valid audit history
     for (const finding of allFindings) {
       const affectsProposed = finding.affectedRequirementRevisions.some((revId) =>
         lineage.closure.has(revId)
       );
-      if (!affectsProposed) {
+      const affectsScopeWide = isNonLegacy && finding.affectedRequirementRevisions.length === 0;
+      if (!affectsProposed && !affectsScopeWide) {
         continue;
       }
 
@@ -167,7 +170,12 @@ export class CreateRequirementsBaselineUseCase {
       }
     }
 
-    const blockingMatches = await selectBlockingFindings(allFindings, proposedIds, lineage);
+    const blockingMatches = await selectBlockingFindings(
+      allFindings,
+      proposedIds,
+      lineage,
+      input.scope
+    );
 
     if (blockingMatches.length > 0) {
       throw new BlockedByOpenFindingsError(blockingMatches);
diff --git a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
index 7f0ab79..8823015 100644
--- a/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/GetEngineeringHandoffBundleUseCase.ts
@@ -1,6 +1,8 @@
 import { createHash } from 'node:crypto';
 import {
   createRequirementsBaselineId,
+  isBlockingCandidateFinding,
+  isLegacyScope,
   type InitiativeScope,
   type RequirementsBaseline,
   type AuthorityBundle,
@@ -129,16 +131,20 @@ export class GetEngineeringHandoffBundleUseCase {
           scope: input.scope
         });
 
-        // 8. Blocking Open Findings affecting baseline requirements
+        // 8. Blocking Open Findings affecting baseline requirements (or scope-wide in non-legacy scopes)
         const baselineReqSet = new Set<string>(baseline.requirementRevisions);
+        const isNonLegacy = input.scope !== undefined && !isLegacyScope(input.scope);
         const allFindings = await this.repository.listCandidateFindings(input.scope);
         const blockingFindings = allFindings.filter((finding) => {
-          if (finding.disposition !== 'OPEN') {
+          if (!isBlockingCandidateFinding(finding)) {
             return false;
           }
           if (finding.baselineId === baseline.id) {
             return true;
           }
+          if (isNonLegacy && finding.affectedRequirementRevisions.length === 0) {
+            return true;
+          }
           return finding.affectedRequirementRevisions.some((r) => baselineReqSet.has(r));
         });
 
diff --git a/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts b/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts
index a478d0a..b5bd45b 100644
--- a/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/ReconcileRequirementsUseCase.ts
@@ -439,6 +439,12 @@ export class ReconcileRequirementsUseCase {
     }
     const effectiveScope = input.scope ?? target.scope;
 
+    if (input.disposition === 'SUPERSEDED') {
+      throw new InvalidTransitionError(
+        `Cannot manually transition finding '${target.id}' to 'SUPERSEDED'; only system re-analysis supersession may set 'SUPERSEDED'`
+      );
+    }
+
     if (target.disposition === input.disposition) {
       throw new InvalidTransitionError(
         `Finding '${target.id}' already has disposition '${input.disposition}'`
@@ -501,6 +507,11 @@ export class ReconcileRequirementsUseCase {
     if (target.disposition === 'OPEN') {
       throw new InvalidTransitionError(`Finding '${target.id}' is already OPEN`);
     }
+    if (target.disposition === 'SUPERSEDED') {
+      throw new InvalidTransitionError(
+        `Cannot reopen SUPERSEDED finding '${target.id}'; act on its successor finding instead`
+      );
+    }
 
     const updated = domainReopenFinding(target, normalizedRationale);
 
diff --git a/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts b/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts
index c99522e..d0a7680 100644
--- a/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts
+++ b/apps/orchestrator/src/application/use-cases/ReconciliationErrors.ts
@@ -92,9 +92,9 @@ export interface BlockingFindingMatch {
   readonly evidence: CandidateFinding['evidence'];
   readonly discoveredBy: CandidateFinding['discoveredBy'];
   readonly rationale?: string;
-  readonly affectedRevisionId: RequirementRevisionId;
-  readonly matchedRevisionId: RequirementRevisionId;
-  readonly proposedRevisionId: RequirementRevisionId;
+  readonly affectedRevisionId?: RequirementRevisionId;
+  readonly matchedRevisionId?: RequirementRevisionId;
+  readonly proposedRevisionId?: RequirementRevisionId;
 }
 
 export class BlockedByOpenFindingsError extends ReconciliationError {
@@ -103,9 +103,10 @@ export class BlockedByOpenFindingsError extends ReconciliationError {
     message?: string
   ) {
     const summary = blockingFindings
-      .map(
-        (b) =>
-          `Finding '${b.id}' (affecting '${b.matchedRevisionId}') blocks proposed revision '${b.proposedRevisionId}'`
+      .map((b) =>
+        b.matchedRevisionId !== undefined && b.proposedRevisionId !== undefined
+          ? `Finding '${b.id}' (affecting '${b.matchedRevisionId}') blocks proposed revision '${b.proposedRevisionId}'`
+          : `Scope-wide finding '${b.id}' (${b.type}) blocks baseline creation`
       )
       .join('; ');
     super(
diff --git a/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts b/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts
index 7b47f53..0fe9f7f 100644
--- a/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts
+++ b/apps/orchestrator/src/application/use-cases/discovery/DiscoverySessionUseCases.ts
@@ -8,7 +8,6 @@ import {
   createContextManifestId,
   createDiscoverySession,
   createDiscoverySessionId,
-  createFindingId,
   createIdempotencyKey,
   createInitiativeId,
   createInitiativeScope,
@@ -25,11 +24,13 @@ import {
   isReservedLegacyProductId,
   LegacyScopeAssignmentError,
   MAX_DISCOVERY_INTENT_SUMMARY_LENGTH,
+  rankCandidateFindings,
   type AuthenticatedActor,
   type BackgroundJob,
   type BackgroundJobAttempt,
   type CandidateFinding,
   type ConfirmedDesignObservation,
+  type ContextManifest,
   type DiscoverySession,
   type DiscoverySessionStatus,
   type Instant,
@@ -51,6 +52,14 @@ import type { IRequirementsRepository } from '../../ports/persistence/IRequireme
 import type { BackgroundJobWorker } from '../../jobs/BackgroundJobWorker.js';
 import { sanitizeJobMessage } from '../../jobs/JobFailureClassifier.js';
 import { UnknownContextManifestError } from '../product/ContextAssemblyErrors.js';
+import type {
+  GetContextManifestUseCase,
+  ResolvedContextEvidence
+} from '../product/ContextAssemblyUseCases.js';
+import type {
+  AnalyzeDiscoveryGapsResult,
+  AnalyzeDiscoveryGapsUseCase
+} from '../AnalyzeDiscoveryGapsUseCase.js';
 import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
 import { resolveSourceIntakeLimits } from '../product/SourceUseCases.js';
 
@@ -561,7 +570,7 @@ export class StartDiscoverySessionUseCase {
       sessionId,
       ...(idempotencyKey ? { idempotencyKey } : {}),
       inputManifest,
-      totalStages: 3,
+      totalStages: 4,
       initialStageKey: 'validate-scope-and-inputs',
       initialStageLabel: 'Validate scope & pinned context',
       createdBy: input.actor.id,
@@ -784,7 +793,7 @@ export class CompileDiscoverySessionUseCase {
       sessionId: session.id,
       ...(idempotencyKey ? { idempotencyKey } : {}),
       inputManifest,
-      totalStages: 3,
+      totalStages: 4,
       initialStageKey: 'validate-scope-and-inputs',
       initialStageLabel: 'Validate scope & pinned context',
       createdBy: input.actor.id,
@@ -852,6 +861,7 @@ export class GetDiscoverySessionUseCase {
     readonly attempts: readonly BackgroundJobAttempt[];
     readonly compiledRequirements?: readonly RequirementRevision[];
     readonly compiledFindings?: readonly CandidateFinding[];
+    readonly supersededFindings?: readonly CandidateFinding[];
   }> {
     const productId = createProductId(input.productId);
     const sessionId = createDiscoverySessionId(input.sessionId);
@@ -874,9 +884,6 @@ export class GetDiscoverySessionUseCase {
     const reqRevIds = Array.from(
       new Set(refs.filter((r) => r.kind === 'requirement-revision').map((r) => r.id))
     );
-    const findingIds = Array.from(
-      new Set(refs.filter((r) => r.kind === 'candidate-finding').map((r) => r.id))
-    );
 
     const compiledRequirements: RequirementRevision[] = [];
     for (const id of reqRevIds) {
@@ -889,23 +896,91 @@ export class GetDiscoverySessionUseCase {
       }
     }
 
-    const compiledFindings: CandidateFinding[] = [];
-    for (const id of findingIds) {
-      const finding = await this.deps.requirementsRepository.getCandidateFinding(
-        createFindingId(id),
-        session.scope
-      );
-      if (finding) {
-        compiledFindings.push(finding);
-      }
-    }
+    const allScopeFindings = await this.deps.requirementsRepository.listCandidateFindings(
+      session.scope
+    );
+    const compiledFindings = rankCandidateFindings(
+      allScopeFindings.filter((f) => f.disposition !== 'SUPERSEDED')
+    );
+    const supersededFindings = allScopeFindings.filter((f) => f.disposition === 'SUPERSEDED');
 
     return {
       session,
       latestJob,
       attempts,
       compiledRequirements,
-      compiledFindings
+      compiledFindings,
+      supersededFindings
+    };
+  }
+}
+
+export class AnalyzeDiscoverySessionUseCase {
+  constructor(
+    private readonly deps: DiscoveryUseCaseDeps & {
+      readonly analyzeDiscoveryGapsUseCase: AnalyzeDiscoveryGapsUseCase;
+      readonly getContextManifestUseCase?: GetContextManifestUseCase;
+    }
+  ) {}
+
+  async execute(input: {
+    readonly productId: string;
+    readonly sessionId: string;
+    readonly runIndependentPass?: boolean;
+    readonly actor: AuthenticatedActor;
+  }): Promise<AnalyzeDiscoveryGapsResult & { readonly sessionId: string }> {
+    const productId = createProductId(input.productId);
+    const sessionId = createDiscoverySessionId(input.sessionId);
+    const session = await this.deps.jobRepository.getDiscoverySession(sessionId, productId);
+    if (!session) {
+      throw new DiscoverySessionNotFoundError(sessionId);
+    }
+    if (session.scope.kind !== 'initiative') {
+      throw new DomainError(
+        `Cross-source gap analysis requires an initiative-scoped discovery session`
+      );
+    }
+
+    const latestJob = session.latestJobId
+      ? await this.deps.jobRepository.getJob(session.latestJobId, productId)
+      : undefined;
+
+    const manifestRef =
+      latestJob?.checkpoints
+        .flatMap((c) => c.resultRefs)
+        .find((r) => r.kind === 'context-manifest') ??
+      (latestJob?.inputManifest.contextManifestId
+        ? { kind: 'context-manifest' as const, id: latestJob.inputManifest.contextManifestId }
+        : undefined);
+
+    let contextManifest: ContextManifest | undefined;
+    let resolvedContextEvidence: ResolvedContextEvidence | undefined;
+    if (manifestRef && this.deps.getContextManifestUseCase) {
+      const loaded = await this.deps.getContextManifestUseCase.execute({
+        productId: session.scope.productId,
+        manifestId: createContextManifestId(manifestRef.id)
+      });
+      contextManifest = loaded.manifest;
+      resolvedContextEvidence = loaded.evidence;
+    }
+
+    const confirmedDesignObservations =
+      latestJob?.inputManifest.compilationConfig?.confirmedDesignObservations;
+
+    const result = await this.deps.analyzeDiscoveryGapsUseCase.execute({
+      scope: session.scope,
+      ...(contextManifest !== undefined ? { contextManifest } : {}),
+      ...(resolvedContextEvidence !== undefined ? { resolvedContextEvidence } : {}),
+      ...(confirmedDesignObservations !== undefined ? { confirmedDesignObservations } : {}),
+      ...(input.runIndependentPass !== undefined
+        ? { runIndependentPass: input.runIndependentPass }
+        : {}),
+      actorId: input.actor.id
+    });
+
+    return {
+      sessionId: session.id,
+      ...result
     };
   }
 }
diff --git a/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts b/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts
index 85dde4f..6b4eeeb 100644
--- a/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts
+++ b/apps/orchestrator/src/application/use-cases/resolveRevisionLineage.ts
@@ -1,7 +1,10 @@
-import type {
-  CandidateFinding,
-  RequirementRevision,
-  RequirementRevisionId
+import {
+  isBlockingCandidateFinding,
+  isLegacyScope,
+  type CandidateFinding,
+  type InitiativeScope,
+  type RequirementRevision,
+  type RequirementRevisionId
 } from '@solutions-studio/domain';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
 import {
@@ -94,7 +97,8 @@ export async function resolveRevisionLineage(
 export async function selectBlockingFindings(
   findings: readonly CandidateFinding[],
   proposedRevisionIds: readonly RequirementRevisionId[],
-  revisionLookup: RevisionLookup
+  revisionLookup: RevisionLookup,
+  scope?: InitiativeScope
 ): Promise<readonly BlockingFindingMatch[]> {
   let lineage: RevisionLineageResult;
 
@@ -108,11 +112,31 @@ export async function selectBlockingFindings(
     lineage = await resolveRevisionLineage(proposedRevisionIds, getRevision);
   }
 
+  const includeScopeWideBlockers = scope !== undefined && !isLegacyScope(scope);
   const results: BlockingFindingMatch[] = [];
   const seenMatches = new Set<string>();
 
   for (const finding of findings) {
-    if (finding.disposition !== 'OPEN') {
+    if (!isBlockingCandidateFinding(finding)) {
+      continue;
+    }
+
+    if (includeScopeWideBlockers && finding.affectedRequirementRevisions.length === 0) {
+      const matchKey = `${finding.id}::scope-wide`;
+      if (!seenMatches.has(matchKey)) {
+        seenMatches.add(matchKey);
+        results.push({
+          ...finding,
+          finding,
+          id: finding.id,
+          type: finding.type,
+          disposition: finding.disposition,
+          affectedRequirementRevisions: finding.affectedRequirementRevisions,
+          evidence: finding.evidence,
+          discoveredBy: finding.discoveredBy,
+          rationale: finding.rationale
+        });
+      }
       continue;
     }
 
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index 077a1ab..d2c4217 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -151,8 +151,10 @@ import {
   ListBackgroundJobsUseCase,
   GetBackgroundJobUseCase,
   CancelBackgroundJobUseCase,
-  ResumeBackgroundJobUseCase
+  ResumeBackgroundJobUseCase,
+  AnalyzeDiscoverySessionUseCase
 } from '../application/use-cases/discovery/DiscoverySessionUseCases.js';
+import { AnalyzeDiscoveryGapsUseCase } from '../application/use-cases/AnalyzeDiscoveryGapsUseCase.js';
 import { buildServer } from './server.js';
 
 export interface ComposeHttpServerOptions {
@@ -278,6 +280,7 @@ export interface ComposedHttpServer {
   readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
   readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
   readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
+  readonly analyzeDiscoverySessionUseCase: AnalyzeDiscoverySessionUseCase;
   readonly listBackgroundJobsUseCase: ListBackgroundJobsUseCase;
   readonly getBackgroundJobUseCase: GetBackgroundJobUseCase;
   readonly cancelBackgroundJobUseCase: CancelBackgroundJobUseCase;
@@ -708,11 +711,17 @@ export function composeOrchestratorHttpServer(
       ? new PostgresBackgroundJobRepository(dbClient)
       : new FilesystemBackgroundJobRepository(storeDir));
 
+  const analyzeDiscoveryGapsUseCase = new AnalyzeDiscoveryGapsUseCase(
+    repository,
+    generationGateway
+  );
+
   const discoveryPipeline = new DiscoveryCompilationStagePipeline(
     repository,
     assembleProductContextUseCase,
     getContextManifestUseCase,
-    compileUseCase
+    compileUseCase,
+    analyzeDiscoveryGapsUseCase
   );
   const backgroundJobWorker = new BackgroundJobWorker({
     jobRepository,
@@ -735,6 +744,11 @@ export function composeOrchestratorHttpServer(
   const compileDiscoverySessionUseCase = new CompileDiscoverySessionUseCase(discoveryUseCaseDeps);
   const listDiscoverySessionsUseCase = new ListDiscoverySessionsUseCase(discoveryUseCaseDeps);
   const getDiscoverySessionUseCase = new GetDiscoverySessionUseCase(discoveryUseCaseDeps);
+  const analyzeDiscoverySessionUseCase = new AnalyzeDiscoverySessionUseCase({
+    ...discoveryUseCaseDeps,
+    analyzeDiscoveryGapsUseCase,
+    getContextManifestUseCase
+  });
   const listBackgroundJobsUseCase = new ListBackgroundJobsUseCase(discoveryUseCaseDeps);
   const getBackgroundJobUseCase = new GetBackgroundJobUseCase(discoveryUseCaseDeps);
   const cancelBackgroundJobUseCase = new CancelBackgroundJobUseCase(discoveryUseCaseDeps);
@@ -830,6 +844,7 @@ export function composeOrchestratorHttpServer(
       compileDiscoverySessionUseCase,
       listDiscoverySessionsUseCase,
       getDiscoverySessionUseCase,
+      analyzeDiscoverySessionUseCase,
       listBackgroundJobsUseCase,
       getBackgroundJobUseCase,
       cancelBackgroundJobUseCase,
@@ -914,6 +929,7 @@ export function composeOrchestratorHttpServer(
     compileDiscoverySessionUseCase,
     listDiscoverySessionsUseCase,
     getDiscoverySessionUseCase,
+    analyzeDiscoverySessionUseCase,
     listBackgroundJobsUseCase,
     getBackgroundJobUseCase,
     cancelBackgroundJobUseCase,
diff --git a/apps/orchestrator/src/http/dto-mappers.ts b/apps/orchestrator/src/http/dto-mappers.ts
index 8db7236..5697617 100644
--- a/apps/orchestrator/src/http/dto-mappers.ts
+++ b/apps/orchestrator/src/http/dto-mappers.ts
@@ -80,7 +80,23 @@ export function mapCandidateFindingToDto(finding: CandidateFinding): CandidateFi
     rationale: finding.rationale,
     actorId: finding.actorId,
     baselineId: finding.baselineId,
-    originatingProjectionId: finding.originatingProjectionId
+    originatingProjectionId: finding.originatingProjectionId,
+    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
+    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
+    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
+    ...(finding.missingEvidence !== undefined
+      ? { missingEvidence: [...finding.missingEvidence] }
+      : {}),
+    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
+    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
+    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
+    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
+    ...(finding.supersedesFindingId !== undefined
+      ? { supersedesFindingId: finding.supersedesFindingId }
+      : {}),
+    ...(finding.supersededByFindingId !== undefined
+      ? { supersededByFindingId: finding.supersededByFindingId }
+      : {})
   };
 }
 
diff --git a/apps/orchestrator/src/http/routes/discoverySessions.ts b/apps/orchestrator/src/http/routes/discoverySessions.ts
index 2c311f7..ce89b5b 100644
--- a/apps/orchestrator/src/http/routes/discoverySessions.ts
+++ b/apps/orchestrator/src/http/routes/discoverySessions.ts
@@ -1,6 +1,7 @@
 import type { FastifyInstance, FastifyRequest } from 'fastify';
 import { z } from 'zod';
 import {
+  AnalyzeDiscoverySessionRequestDtoSchema,
   CompileDiscoverySessionRequestDtoSchema,
   DiscoverySessionStatusSchema,
   StartDiscoverySessionRequestDtoSchema
@@ -8,17 +9,20 @@ import {
 import { InvalidScopeError } from '@solutions-studio/domain';
 import type { IAuthorizationPolicy } from '../../application/ports/identity/IAuthorizationPolicy.js';
 import type {
+  AnalyzeDiscoverySessionUseCase,
   CompileDiscoverySessionUseCase,
   GetDiscoverySessionUseCase,
   ListDiscoverySessionsUseCase,
   StartDiscoverySessionUseCase
 } from '../../application/use-cases/discovery/DiscoverySessionUseCases.js';
+import { mapCandidateFindingToDto } from '../dto-mappers.js';
 
 export interface DiscoverySessionsRoutesOptions {
   readonly startDiscoverySessionUseCase: StartDiscoverySessionUseCase;
   readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
   readonly listDiscoverySessionsUseCase: ListDiscoverySessionsUseCase;
   readonly getDiscoverySessionUseCase: GetDiscoverySessionUseCase;
+  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
   readonly authorizer?: IAuthorizationPolicy;
 }
 
@@ -194,6 +198,50 @@ export async function discoverySessionsRoutes(
       productId: params.productId,
       sessionId: params.sessionId
     });
-    return reply.status(200).send(detail);
+    return reply.status(200).send({
+      ...detail,
+      ...(detail.compiledFindings !== undefined
+        ? { compiledFindings: detail.compiledFindings.map(mapCandidateFindingToDto) }
+        : {}),
+      ...(detail.supersededFindings !== undefined
+        ? { supersededFindings: detail.supersededFindings.map(mapCandidateFindingToDto) }
+        : {})
+    });
   });
+
+  if (options.analyzeDiscoverySessionUseCase) {
+    const analyzeUseCase = options.analyzeDiscoverySessionUseCase;
+    app.post(
+      '/api/products/:productId/discovery-sessions/:sessionId/analyze',
+      async (request, reply) => {
+        if (options.authorizer) {
+          options.authorizer.authorize(request.actor!, 'product:manage');
+        }
+        const params = SessionParamsSchema.parse(request.params);
+        assertHeaderProductMatchesPath(request, params.productId);
+        const body = AnalyzeDiscoverySessionRequestDtoSchema.parse(request.body ?? {});
+        const result = await analyzeUseCase.execute({
+          productId: params.productId,
+          sessionId: params.sessionId,
+          ...(body.runIndependentPass !== undefined
+            ? { runIndependentPass: body.runIndependentPass }
+            : {}),
+          actor: request.actor!
+        });
+        return reply.status(200).send({
+          sessionId: result.sessionId,
+          scope: result.scope,
+          inputDigest: result.inputDigest,
+          findings: result.findings.map(mapCandidateFindingToDto),
+          supersededFindings: result.supersededFindings.map(mapCandidateFindingToDto),
+          createdCount: result.createdCount,
+          reusedCount: result.reusedCount,
+          supersededCount: result.supersededCount,
+          respectedResolvedCount: result.respectedResolvedCount,
+          blockerCount: result.blockerCount,
+          advisoryCount: result.advisoryCount
+        });
+      }
+    );
+  }
 }
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index 50ead71..6f7cc06 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -58,7 +58,8 @@ import type {
   ListBackgroundJobsUseCase,
   GetBackgroundJobUseCase,
   CancelBackgroundJobUseCase,
-  ResumeBackgroundJobUseCase
+  ResumeBackgroundJobUseCase,
+  AnalyzeDiscoverySessionUseCase
 } from '../application/use-cases/discovery/DiscoverySessionUseCases.js';
 import type {
   CreateProductUseCase,
@@ -222,6 +223,7 @@ export interface OrchestratorServerDependencies {
   readonly compileDiscoverySessionUseCase?: CompileDiscoverySessionUseCase;
   readonly listDiscoverySessionsUseCase?: ListDiscoverySessionsUseCase;
   readonly getDiscoverySessionUseCase?: GetDiscoverySessionUseCase;
+  readonly analyzeDiscoverySessionUseCase?: AnalyzeDiscoverySessionUseCase;
   readonly listBackgroundJobsUseCase?: ListBackgroundJobsUseCase;
   readonly getBackgroundJobUseCase?: GetBackgroundJobUseCase;
   readonly cancelBackgroundJobUseCase?: CancelBackgroundJobUseCase;
@@ -849,6 +851,7 @@ export function buildServer(
       compileDiscoverySessionUseCase: deps.compileDiscoverySessionUseCase,
       listDiscoverySessionsUseCase: deps.listDiscoverySessionsUseCase,
       getDiscoverySessionUseCase: deps.getDiscoverySessionUseCase,
+      analyzeDiscoverySessionUseCase: deps.analyzeDiscoverySessionUseCase,
       authorizer: deps.authorizer
     });
   }
diff --git a/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts b/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts
index 2ae9a83..3033a0a 100644
--- a/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts
+++ b/apps/orchestrator/src/infrastructure/generation/DeterministicFallbackGateway.ts
@@ -15,7 +15,11 @@ export class DeterministicFallbackGateway implements IGenerationGateway {
   }
 
   async generate(request: GenerationRequest): Promise<GenerationResult> {
-    const isRequirementsCompiler = request.prompt.toLowerCase().includes('requirements compiler');
+    const isCrossSourceAnalysis = request.prompt.includes(
+      'CROSS_SOURCE_GAP_AND_CONTRADICTION_ANALYSIS_V1'
+    );
+    const isRequirementsCompiler =
+      !isCrossSourceAnalysis && request.prompt.toLowerCase().includes('requirements compiler');
 
     const isStory =
       request.prompt.toLowerCase().includes('gherkin') ||
@@ -42,7 +46,9 @@ export class DeterministicFallbackGateway implements IGenerationGateway {
       request.prompt.toLowerCase().includes('state diagram');
 
     let text: string;
-    if (isRequirementsCompiler) {
+    if (isCrossSourceAnalysis) {
+      text = JSON.stringify({ findings: [] });
+    } else if (isRequirementsCompiler) {
       text = this.buildRequirementsCompilerResponse(request.prompt);
     } else if (isStory) {
       const baselineMatch = request.prompt.match(/baseline\s+([A-Za-z0-9_-]+)/i);
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index b27fbfc..a957a71 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -702,8 +702,10 @@ export class RestoreService {
           `INSERT INTO candidate_findings (
              id, type, affected_requirement_revisions, evidence, discovered_by,
              disposition, rationale, actor_id, baseline_id, originating_projection_id,
+             severity, impact, missing_evidence, stable_key, input_digest,
+             priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
              version, product_id, initiative_id
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13);`,
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
           [
             row.id,
             row.type,
@@ -715,6 +717,17 @@ export class RestoreService {
             row.actor_id ?? null,
             row.baseline_id ?? null,
             row.originating_projection_id ?? null,
+            row.severity ?? null,
+            row.impact ?? null,
+            row.missing_evidence !== null && row.missing_evidence !== undefined
+              ? jsonCol(row.missing_evidence)
+              : null,
+            row.stable_key ?? null,
+            row.input_digest ?? null,
+            row.priority_rank ?? null,
+            row.analysis_source ?? null,
+            row.supersedes_finding_id ?? null,
+            row.superseded_by_finding_id ?? null,
             row.version ?? 1,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
index d34e7ff..db09b50 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
@@ -185,7 +185,11 @@ import {
   CandidateApprovalRecordDtoSchema,
   type BacklogExportMappingDto
 } from '@solutions-studio/contracts';
-import type { FindingDisposition } from '@solutions-studio/domain';
+import {
+  isBlockingCandidateFinding,
+  isLegacyScope,
+  type FindingDisposition
+} from '@solutions-studio/domain';
 import { computeContentHash, deriveLocatorIndex } from '../markdown/deriveLocatorIndex.js';
 import {
   writeJsonExclusive,
@@ -2552,6 +2556,19 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
       actorId: raw.actorId ? createActorId(raw.actorId) : undefined,
       baselineId: raw.baselineId ? createRequirementsBaselineId(raw.baselineId) : undefined,
       originatingProjectionId: raw.originatingProjectionId,
+      severity: raw.severity,
+      impact: raw.impact,
+      missingEvidence: raw.missingEvidence,
+      stableKey: raw.stableKey,
+      inputDigest: raw.inputDigest,
+      priorityRank: raw.priorityRank,
+      analysisSource: raw.analysisSource,
+      supersedesFindingId: raw.supersedesFindingId
+        ? createFindingId(raw.supersedesFindingId)
+        : undefined,
+      supersededByFindingId: raw.supersededByFindingId
+        ? createFindingId(raw.supersededByFindingId)
+        : undefined,
       scope: recordScope
     });
   }
@@ -2857,6 +2874,35 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
         throw new Error(`Cannot mutate immutable finding evidence during transition`);
       }
 
+      if (current.severity !== finding.severity) {
+        throw new Error(`Cannot mutate immutable finding severity during transition`);
+      }
+      if (current.stableKey !== finding.stableKey) {
+        throw new Error(`Cannot mutate immutable finding stableKey during transition`);
+      }
+      if (current.inputDigest !== finding.inputDigest) {
+        throw new Error(`Cannot mutate immutable finding inputDigest during transition`);
+      }
+      if (current.analysisSource !== finding.analysisSource) {
+        throw new Error(`Cannot mutate immutable finding analysisSource during transition`);
+      }
+      if (current.impact !== finding.impact) {
+        throw new Error(`Cannot mutate immutable finding impact during transition`);
+      }
+      if (
+        (current.missingEvidence?.length ?? 0) !== (finding.missingEvidence?.length ?? 0) ||
+        !(current.missingEvidence ?? []).every(
+          (val, idx) => val === finding.missingEvidence?.[idx]
+        )
+      ) {
+        throw new Error(`Cannot mutate immutable finding missingEvidence during transition`);
+      }
+      if (current.supersedesFindingId !== finding.supersedesFindingId) {
+        throw new Error(
+          `Cannot mutate immutable finding supersedesFindingId during transition`
+        );
+      }
+
       if (record.entityType !== 'finding') {
         throw new Error(
           `Reconciliation record entityType must be 'finding', got '${record.entityType}'`
@@ -3240,7 +3286,7 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
 
       // Check open blocking findings against revision lineage closure
       const allFindings = await this.listCandidateFindings(effectiveScope);
-      const openFindings = allFindings.filter((f) => f.disposition === 'OPEN');
+      const openFindings = allFindings.filter((f) => isBlockingCandidateFinding(f));
       if (openFindings.length > 0) {
         const closure = new Set<string>();
         for (const revId of expectedLatestRevisionIds) {
@@ -3259,8 +3305,16 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
           }
         }
 
+        const includeScopeWideBlockers = !isLegacyScope(effectiveScope);
         const blockingMatches: BlockingFindingMatch[] = [];
         for (const f of openFindings) {
+          if (includeScopeWideBlockers && f.affectedRequirementRevisions.length === 0) {
+            blockingMatches.push({
+              ...f,
+              finding: f
+            });
+            continue;
+          }
           for (const aff of f.affectedRequirementRevisions) {
             if (closure.has(aff)) {
               blockingMatches.push({
diff --git a/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts b/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts
index 1d7ee40..8dc8b27 100644
--- a/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/migration/LocalStoreMigrationService.ts
@@ -630,8 +630,10 @@ export class LocalStoreMigrationService {
             `INSERT INTO candidate_findings (
                id, type, affected_requirement_revisions, evidence, discovered_by,
                disposition, rationale, actor_id, baseline_id, originating_projection_id,
+               severity, impact, missing_evidence, stable_key, input_digest,
+               priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
                version, product_id, initiative_id
-             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12)
+             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, $20, $21)
              ON CONFLICT (id) DO NOTHING;`,
             [
               finding.id,
@@ -644,6 +646,17 @@ export class LocalStoreMigrationService {
               finding.actorId ?? null,
               finding.baselineId ?? null,
               finding.originatingProjectionId ?? null,
+              finding.severity ?? null,
+              finding.impact ?? null,
+              finding.missingEvidence !== undefined
+                ? JSON.stringify(finding.missingEvidence)
+                : null,
+              finding.stableKey ?? null,
+              finding.inputDigest ?? null,
+              finding.priorityRank ?? null,
+              finding.analysisSource ?? null,
+              finding.supersedesFindingId ?? null,
+              finding.supersededByFindingId ?? null,
               fScope.productId,
               fScope.initiativeId
             ]
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
index 725e473..f2f1e3d 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
@@ -50,6 +50,10 @@ import {
   InvalidSourceSupersessionError,
   validateSourceArchiveRationale,
   type FindingDisposition,
+  type FindingSeverity,
+  type FindingAnalysisSource,
+  isBlockingCandidateFinding,
+  isLegacyScope,
   type RequirementCategory,
   type RequirementOrigin,
   type RequirementEvidenceBasis,
@@ -3317,8 +3321,10 @@ export class PostgresRequirementsRepository
         `INSERT INTO candidate_findings (
            id, type, affected_requirement_revisions, evidence, discovered_by,
            disposition, rationale, actor_id, baseline_id, originating_projection_id,
+           severity, impact, missing_evidence, stable_key, input_digest,
+           priority_rank, analysis_source, supersedes_finding_id, superseded_by_finding_id,
            version, product_id, initiative_id
-         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 1, $11, $12);`,
+         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1, $20, $21);`,
         [
           finding.id,
           finding.type,
@@ -3330,6 +3336,15 @@ export class PostgresRequirementsRepository
           finding.actorId ?? null,
           finding.baselineId ?? null,
           finding.originatingProjectionId ?? null,
+          finding.severity ?? null,
+          finding.impact ?? null,
+          finding.missingEvidence !== undefined ? JSON.stringify(finding.missingEvidence) : null,
+          finding.stableKey ?? null,
+          finding.inputDigest ?? null,
+          finding.priorityRank ?? null,
+          finding.analysisSource ?? null,
+          finding.supersedesFindingId ?? null,
+          finding.supersededByFindingId ?? null,
           scope.productId,
           scope.initiativeId
         ]
@@ -3363,6 +3378,15 @@ export class PostgresRequirementsRepository
       actor_id?: string | null;
       baseline_id?: string | null;
       originating_projection_id?: string | null;
+      severity?: string | null;
+      impact?: string | null;
+      missing_evidence?: string | string[] | null;
+      stable_key?: string | null;
+      input_digest?: string | null;
+      priority_rank?: number | null;
+      analysis_source?: string | null;
+      supersedes_finding_id?: string | null;
+      superseded_by_finding_id?: string | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -3381,6 +3405,12 @@ export class PostgresRequirementsRepository
         : (row.affected_requirement_revisions ?? []);
     const rawEvidence =
       typeof row.evidence === 'string' ? JSON.parse(row.evidence) : (row.evidence ?? []);
+    const rawMissingEvidence =
+      row.missing_evidence === null || row.missing_evidence === undefined
+        ? undefined
+        : typeof row.missing_evidence === 'string'
+          ? (JSON.parse(row.missing_evidence) as string[])
+          : row.missing_evidence;
 
     return createCandidateFinding({
       id: createFindingId(row.id),
@@ -3398,6 +3428,21 @@ export class PostgresRequirementsRepository
       actorId: row.actor_id ? createActorId(row.actor_id) : undefined,
       baselineId: row.baseline_id ? createRequirementsBaselineId(row.baseline_id) : undefined,
       originatingProjectionId: row.originating_projection_id ?? undefined,
+      severity: row.severity ? (row.severity as FindingSeverity) : undefined,
+      impact: row.impact ?? undefined,
+      missingEvidence: rawMissingEvidence,
+      stableKey: row.stable_key ?? undefined,
+      inputDigest: row.input_digest ?? undefined,
+      priorityRank: row.priority_rank ?? undefined,
+      analysisSource: row.analysis_source
+        ? (row.analysis_source as FindingAnalysisSource)
+        : undefined,
+      supersedesFindingId: row.supersedes_finding_id
+        ? createFindingId(row.supersedes_finding_id)
+        : undefined,
+      supersededByFindingId: row.superseded_by_finding_id
+        ? createFindingId(row.superseded_by_finding_id)
+        : undefined,
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
@@ -3537,6 +3582,35 @@ export class PostgresRequirementsRepository
         throw new Error(`Cannot mutate immutable finding evidence during transition`);
       }
 
+      if (current.severity !== finding.severity) {
+        throw new Error(`Cannot mutate immutable finding severity during transition`);
+      }
+      if (current.stableKey !== finding.stableKey) {
+        throw new Error(`Cannot mutate immutable finding stableKey during transition`);
+      }
+      if (current.inputDigest !== finding.inputDigest) {
+        throw new Error(`Cannot mutate immutable finding inputDigest during transition`);
+      }
+      if (current.analysisSource !== finding.analysisSource) {
+        throw new Error(`Cannot mutate immutable finding analysisSource during transition`);
+      }
+      if (current.impact !== finding.impact) {
+        throw new Error(`Cannot mutate immutable finding impact during transition`);
+      }
+      if (
+        (current.missingEvidence?.length ?? 0) !== (finding.missingEvidence?.length ?? 0) ||
+        !(current.missingEvidence ?? []).every(
+          (val, idx) => val === finding.missingEvidence?.[idx]
+        )
+      ) {
+        throw new Error(`Cannot mutate immutable finding missingEvidence during transition`);
+      }
+      if (current.supersedesFindingId !== finding.supersedesFindingId) {
+        throw new Error(
+          `Cannot mutate immutable finding supersedesFindingId during transition`
+        );
+      }
+
       if (record.entityType !== 'finding') {
         throw new Error(
           `Reconciliation record entityType must be 'finding', got '${record.entityType}'`
@@ -3568,11 +3642,12 @@ export class PostgresRequirementsRepository
 
       const updateResult = await tx.query(
         `UPDATE candidate_findings
-         SET disposition = $1, rationale = $2, version = version + 1, updated_at = NOW()
-         WHERE id = $3 AND disposition = $4 AND product_id = $5 AND initiative_id = $6;`,
+         SET disposition = $1, rationale = $2, superseded_by_finding_id = $3, version = version + 1, updated_at = NOW()
+         WHERE id = $4 AND disposition = $5 AND product_id = $6 AND initiative_id = $7;`,
         [
           finding.disposition,
           finding.rationale ?? null,
+          finding.supersededByFindingId ?? null,
           finding.id,
           expectedDisp,
           effectiveScope.productId,
@@ -4029,8 +4104,9 @@ export class PostgresRequirementsRepository
         discovered_by: string;
         disposition: string;
         rationale: string | null;
+        severity: string | null;
       }>(
-        `SELECT id, type, affected_requirement_revisions, evidence, discovered_by, disposition, rationale
+        `SELECT id, type, affected_requirement_revisions, evidence, discovered_by, disposition, rationale, severity
          FROM candidate_findings
          WHERE disposition = 'OPEN' AND product_id = $1 AND initiative_id = $2;`,
         [scope.productId, scope.initiativeId]
@@ -4056,6 +4132,7 @@ export class PostgresRequirementsRepository
         }
       }
 
+      const includeScopeWideBlockers = !isLegacyScope(scope);
       const blockingMatches: BlockingFindingMatch[] = [];
       for (const findingRow of openFindingsQuery.rows) {
         const rawAffected =
@@ -4063,32 +4140,46 @@ export class PostgresRequirementsRepository
             ? JSON.parse(findingRow.affected_requirement_revisions)
             : (findingRow.affected_requirement_revisions ?? []);
         const affectedList = (rawAffected as string[]) ?? [];
+        const findingStub = createCandidateFinding({
+          id: createFindingId(findingRow.id),
+          type: findingRow.type as FindingType,
+          disposition: 'OPEN',
+          affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
+          evidence: [],
+          discoveredBy: findingRow.discovered_by as DiscoveredBy,
+          rationale: findingRow.rationale ?? undefined,
+          severity: findingRow.severity ? (findingRow.severity as FindingSeverity) : undefined
+        });
+
+        if (!isBlockingCandidateFinding(findingStub)) {
+          continue;
+        }
+
+        if (includeScopeWideBlockers && affectedList.length === 0) {
+          blockingMatches.push({
+            finding: findingStub,
+            id: findingStub.id,
+            type: findingStub.type,
+            disposition: findingStub.disposition,
+            affectedRequirementRevisions: findingStub.affectedRequirementRevisions,
+            evidence: findingStub.evidence,
+            discoveredBy: findingStub.discoveredBy,
+            rationale: findingStub.rationale
+          });
+          continue;
+        }
+
         for (const aff of affectedList) {
           if (closure.has(aff)) {
             blockingMatches.push({
-              finding: {
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                id: createFindingId(findingRow.id) as any,
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                type: findingRow.type as any,
-                disposition: 'OPEN',
-                affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                evidence: [] as any,
-                // eslint-disable-next-line @typescript-eslint/no-explicit-any
-                discoveredBy: findingRow.discovered_by as any,
-                rationale: findingRow.rationale ?? undefined
-              },
-              id: createFindingId(findingRow.id),
-              // eslint-disable-next-line @typescript-eslint/no-explicit-any
-              type: findingRow.type as any,
-              disposition: 'OPEN',
-              affectedRequirementRevisions: affectedList.map(createRequirementRevisionId),
-              // eslint-disable-next-line @typescript-eslint/no-explicit-any
-              evidence: [] as any,
-              // eslint-disable-next-line @typescript-eslint/no-explicit-any
-              discoveredBy: findingRow.discovered_by as any,
-              rationale: findingRow.rationale ?? undefined,
+              finding: findingStub,
+              id: findingStub.id,
+              type: findingStub.type,
+              disposition: findingStub.disposition,
+              affectedRequirementRevisions: findingStub.affectedRequirementRevisions,
+              evidence: findingStub.evidence,
+              discoveredBy: findingStub.discoveredBy,
+              rationale: findingStub.rationale,
               affectedRevisionId: createRequirementRevisionId(aff),
               matchedRevisionId: createRequirementRevisionId(aff),
               proposedRevisionId: createRequirementRevisionId(aff)
diff --git a/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts b/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts
index 6d11c68..462a100 100644
--- a/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts
+++ b/apps/orchestrator/test/unit/deriveLocatorIndex.test.ts
@@ -280,10 +280,15 @@ Additional content block.`;
           }
         }
 
-        // Check findings
+        // Check findings (skip non-markdown synthetic locators such as design:/policy:/repo:)
         for (const f of expectedJson.expectedFindings ?? []) {
           for (const ev of f.evidence ?? []) {
-            if (ev.sourceRevisionId === src.sourceRevisionId) {
+            if (
+              ev.sourceRevisionId === src.sourceRevisionId &&
+              !ev.locator.startsWith('design:') &&
+              !ev.locator.startsWith('policy:') &&
+              !ev.locator.startsWith('repo:')
+            ) {
               testedLocatorsCount++;
               expect(
                 derivedLocatorSet.has(ev.locator),
diff --git a/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts b/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts
index 3c20bf6..db10ea9 100644
--- a/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts
+++ b/apps/orchestrator/test/unit/http/DiscoveryAndJobsRoutes.test.ts
@@ -106,7 +106,7 @@ describe('HTTP API: Discovery Sessions & Background Jobs', () => {
     expect(conflictRes.statusCode).toBe(409);
     expect(conflictRes.json().code).toBe('IDEMPOTENCY_CONFLICT');
 
-    // Run worker once -> completes all 3 baseline discovery stages
+    // Run worker once -> completes all 4 baseline discovery stages
     await composed.backgroundJobWorker.runOnce();
 
     const detailRes = await server.inject({
@@ -117,7 +117,7 @@ describe('HTTP API: Discovery Sessions & Background Jobs', () => {
     expect(detailRes.statusCode).toBe(200);
     expect(detailRes.json().session.status).toBe('completed');
     expect(detailRes.json().latestJob.status).toBe('succeeded');
-    expect(detailRes.json().latestJob.checkpoints).toHaveLength(3);
+    expect(detailRes.json().latestJob.checkpoints).toHaveLength(4);
     expect(detailRes.json().attempts).toHaveLength(1);
 
     // Simulate process restart against same storeDir
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index 98a89b8..01cbe55 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(14);
+        expect(status.currentVersion).toBe(15);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(14);
+        expect(readyBody.database?.details?.currentMigration).toBe(15);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 40fe73a..3720f0c 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(14);
+    expect(statusAfter.currentVersion).toBe(15);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index 3d0f215..f9fddb2 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(14);
+      expect(readyBody.database?.details?.currentMigration).toBe(15);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/discovery/api/discoveryApi.ts b/apps/web/src/features/discovery/api/discoveryApi.ts
index aabb028..8c65111 100644
--- a/apps/web/src/features/discovery/api/discoveryApi.ts
+++ b/apps/web/src/features/discovery/api/discoveryApi.ts
@@ -1,4 +1,6 @@
 import type {
+  AnalyzeDiscoverySessionRequestDto,
+  AnalyzeDiscoverySessionResponseDto,
   BackgroundJobDetailResponseDto,
   BackgroundJobDto,
   CancelBackgroundJobRequestDto,
@@ -86,6 +88,22 @@ export async function getDiscoverySession(
   );
 }
 
+export async function analyzeDiscoverySession(
+  productId: string,
+  sessionId: string,
+  body: AnalyzeDiscoverySessionRequestDto = {},
+  initiativeId?: string
+): Promise<AnalyzeDiscoverySessionResponseDto> {
+  return apiClient<AnalyzeDiscoverySessionResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/discovery-sessions/${encodeURIComponent(sessionId)}/analyze`,
+    {
+      method: 'POST',
+      body: JSON.stringify(body),
+      scope: { productId, ...(initiativeId ? { initiativeId } : {}) }
+    }
+  );
+}
+
 export async function listBackgroundJobs(
   productId: string,
   filter?: ListBackgroundJobsFilter
diff --git a/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx b/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx
index f997259..257696a 100644
--- a/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx
+++ b/apps/web/src/features/discovery/components/DiscoveryWorkspace.tsx
@@ -14,6 +14,7 @@ import type {
 import { ScopeHeaderBar } from '../../products/components/ScopeHeaderBar';
 import { listContextManifests } from '../../knowledge/api/contextManifestsApi';
 import {
+  analyzeDiscoverySession,
   cancelBackgroundJob,
   compileDiscoverySession,
   getDiscoverySession,
@@ -60,6 +61,10 @@ export function DiscoveryWorkspace({
     readonly RequirementRevisionDto[]
   >([]);
   const [compiledFindings, setCompiledFindings] = useState<readonly CandidateFindingDto[]>([]);
+  const [supersededFindings, setSupersededFindings] = useState<readonly CandidateFindingDto[]>(
+    []
+  );
+  const [analyzingGaps, setAnalyzingGaps] = useState(false);
 
   const [title, setTitle] = useState('');
   const [featureIntentSummary, setFeatureIntentSummary] = useState('');
@@ -111,6 +116,7 @@ export function DiscoveryWorkspace({
         setAttempts(detail.attempts);
         setCompiledRequirements(detail.compiledRequirements ?? []);
         setCompiledFindings(detail.compiledFindings ?? []);
+        setSupersededFindings(detail.supersededFindings ?? []);
       } catch (err) {
         setError(err instanceof Error ? err.message : 'Failed to load discovery session detail');
       }
@@ -131,6 +137,7 @@ export function DiscoveryWorkspace({
       setAttempts([]);
       setCompiledRequirements([]);
       setCompiledFindings([]);
+      setSupersededFindings([]);
     }
   }, [loadSessionDetail, productId, selectedSessionId]);
 
@@ -197,6 +204,7 @@ export function DiscoveryWorkspace({
       setAttempts([]);
       setCompiledRequirements([]);
       setCompiledFindings([]);
+      setSupersededFindings([]);
       selectSessionInUrl(res.session.id);
       await loadSessionsAndManifests();
     } catch (err) {
@@ -261,6 +269,24 @@ export function DiscoveryWorkspace({
     }
   };
 
+  const handleAnalyzeGaps = useCallback(async () => {
+    if (!selectedSession || !productId) return;
+    setAnalyzingGaps(true);
+    setError(undefined);
+    try {
+      const sessionInitiativeId =
+        selectedSession.scope.kind === 'initiative'
+          ? selectedSession.scope.initiativeId
+          : undefined;
+      await analyzeDiscoverySession(productId, selectedSession.id, {}, sessionInitiativeId);
+      await loadSessionDetail(selectedSession.id);
+    } catch (err) {
+      setError(err instanceof Error ? err.message : String(err));
+    } finally {
+      setAnalyzingGaps(false);
+    }
+  }, [loadSessionDetail, productId, selectedSession]);
+
   return (
     <div className="min-h-screen bg-slate-50">
       <ScopeHeaderBar productId={productId} initiativeId={initiativeId} currentView="discovery" />
@@ -575,6 +601,116 @@ export function DiscoveryWorkspace({
                         ))}
                       </ul>
                     )}
+
+                    <div
+                      data-testid="compiled-findings-panel"
+                      className="pt-4 border-t border-gray-200 space-y-2"
+                    >
+                      <div className="flex items-center justify-between">
+                        <h4 className="text-xs font-bold uppercase tracking-wide text-gray-700">
+                          Cross-Source Findings ({compiledFindings.length})
+                        </h4>
+                        <button
+                          type="button"
+                          data-testid="reanalyze-gaps-btn"
+                          onClick={handleAnalyzeGaps}
+                          disabled={analyzingGaps}
+                          className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 disabled:opacity-50"
+                        >
+                          {analyzingGaps ? 'Analyzing...' : 'Re-analyze Gaps'}
+                        </button>
+                      </div>
+
+                      {compiledFindings.length === 0 ? (
+                        <p className="text-xs text-gray-500">
+                          No active cross-source findings.
+                        </p>
+                      ) : (
+                        <ul className="space-y-2" data-testid="compiled-findings-list">
+                          {compiledFindings.map((finding) => {
+                            const isBlocker = (finding.severity ?? 'blocker') === 'blocker';
+                            const sourceLabel = finding.analysisSource ?? finding.discoveredBy;
+                            return (
+                              <li
+                                key={finding.id}
+                                data-testid={`compiled-finding-${finding.id}`}
+                                className={`p-3 border rounded-lg space-y-1.5 ${
+                                  isBlocker
+                                    ? 'border-red-200 bg-red-50/40'
+                                    : 'border-amber-200 bg-amber-50/40'
+                                }`}
+                              >
+                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
+                                  <span
+                                    className={`px-1.5 py-0.5 rounded font-bold ${
+                                      isBlocker
+                                        ? 'bg-red-100 text-red-800'
+                                        : 'bg-amber-100 text-amber-800'
+                                    }`}
+                                  >
+                                    {isBlocker ? 'Material Blocker' : 'Advisory Suggestion'}
+                                  </span>
+                                  {finding.priorityRank !== undefined && (
+                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">
+                                      #{finding.priorityRank}
+                                    </span>
+                                  )}
+                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
+                                    {finding.type}
+                                  </span>
+                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
+                                    {sourceLabel}
+                                  </span>
+                                  <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">
+                                    {finding.disposition}
+                                  </span>
+                                  <span className="font-mono text-gray-400 ml-auto">
+                                    {finding.id}
+                                  </span>
+                                </div>
+                                {finding.rationale && (
+                                  <p className="text-sm text-gray-900">{finding.rationale}</p>
+                                )}
+                                {finding.impact && (
+                                  <p className="text-xs text-gray-700">
+                                    <span className="font-semibold">Impact:</span> {finding.impact}
+                                  </p>
+                                )}
+                                {finding.evidence.length > 0 && (
+                                  <div className="text-[11px] text-gray-600 font-mono">
+                                    Evidence:{' '}
+                                    {finding.evidence
+                                      .map((e) => `${e.sourceRevisionId}:${e.locator}`)
+                                      .join(', ')}
+                                  </div>
+                                )}
+                                {finding.missingEvidence && finding.missingEvidence.length > 0 && (
+                                  <div className="text-[11px] text-red-700">
+                                    <span className="font-semibold">Missing Evidence:</span>{' '}
+                                    {finding.missingEvidence.join('; ')}
+                                  </div>
+                                )}
+                              </li>
+                            );
+                          })}
+                        </ul>
+                      )}
+
+                      {supersededFindings.length > 0 && (
+                        <details className="text-xs text-gray-500 pt-1">
+                          <summary className="cursor-pointer font-medium">
+                            Historical superseded findings ({supersededFindings.length})
+                          </summary>
+                          <ul className="mt-1 space-y-1 pl-3 border-l border-gray-200">
+                            {supersededFindings.map((sf) => (
+                              <li key={sf.id} className="font-mono text-[11px]">
+                                {sf.id} ({sf.type}) → superseded by {sf.supersededByFindingId}
+                              </li>
+                            ))}
+                          </ul>
+                        </details>
+                      )}
+                    </div>
                   </div>
                 )}
               </>
diff --git a/packages/contracts/src/discovery/dto.ts b/packages/contracts/src/discovery/dto.ts
index a51bf32..9777d99 100644
--- a/packages/contracts/src/discovery/dto.ts
+++ b/packages/contracts/src/discovery/dto.ts
@@ -1,5 +1,7 @@
 import type { z } from 'zod';
 import type {
+  AnalyzeDiscoverySessionRequestDtoSchema,
+  AnalyzeDiscoverySessionResponseDtoSchema,
   CompileDiscoverySessionRequestDtoSchema,
   CompileDiscoverySessionResponseDtoSchema,
   ConfirmedDesignObservationInputDtoSchema,
@@ -34,3 +36,9 @@ export type ListDiscoverySessionsResponseDto = z.infer<
 export type DiscoverySessionDetailResponseDto = z.infer<
   typeof DiscoverySessionDetailResponseDtoSchema
 >;
+export type AnalyzeDiscoverySessionRequestDto = z.infer<
+  typeof AnalyzeDiscoverySessionRequestDtoSchema
+>;
+export type AnalyzeDiscoverySessionResponseDto = z.infer<
+  typeof AnalyzeDiscoverySessionResponseDtoSchema
+>;
diff --git a/packages/contracts/src/discovery/schemas.ts b/packages/contracts/src/discovery/schemas.ts
index 32dab9d..c841b87 100644
--- a/packages/contracts/src/discovery/schemas.ts
+++ b/packages/contracts/src/discovery/schemas.ts
@@ -152,5 +152,24 @@ export const DiscoverySessionDetailResponseDtoSchema = z.object({
   latestJob: BackgroundJobDtoSchema.optional(),
   attempts: z.array(BackgroundJobAttemptDtoSchema),
   compiledRequirements: z.array(RequirementRevisionDtoSchema).optional(),
-  compiledFindings: z.array(CandidateFindingDtoSchema).optional()
+  compiledFindings: z.array(CandidateFindingDtoSchema).optional(),
+  supersededFindings: z.array(CandidateFindingDtoSchema).optional()
+});
+
+export const AnalyzeDiscoverySessionRequestDtoSchema = z.object({
+  runIndependentPass: z.boolean().optional()
+});
+
+export const AnalyzeDiscoverySessionResponseDtoSchema = z.object({
+  sessionId: NonEmptyIdSchema,
+  scope: PlanningScopeDtoSchema,
+  inputDigest: Sha256DtoSchema,
+  findings: z.array(CandidateFindingDtoSchema),
+  supersededFindings: z.array(CandidateFindingDtoSchema),
+  createdCount: z.number().int().nonnegative(),
+  reusedCount: z.number().int().nonnegative(),
+  supersededCount: z.number().int().nonnegative(),
+  respectedResolvedCount: z.number().int().nonnegative(),
+  blockerCount: z.number().int().nonnegative(),
+  advisoryCount: z.number().int().nonnegative()
 });
diff --git a/packages/contracts/src/evaluation/dto.ts b/packages/contracts/src/evaluation/dto.ts
index d0cd658..84ae8d5 100644
--- a/packages/contracts/src/evaluation/dto.ts
+++ b/packages/contracts/src/evaluation/dto.ts
@@ -11,6 +11,11 @@ import type {
   ExpectedFindingDtoSchema,
   ExpectedNonFindingDtoSchema,
   SafeFixtureIdSchema,
+  EvaluationRepositoryCapabilityDtoSchema,
+  EvaluationRepositoryContradictionDtoSchema,
+  EvaluationRepositorySnapshotDtoSchema,
+  EvaluationDesignObservationDtoSchema,
+  EvaluationPolicyConstraintDtoSchema,
   EvaluationFixtureDtoSchema,
   EvaluationManifestEntryDtoSchema,
   EvaluationManifestDtoSchema,
@@ -57,6 +62,19 @@ export type FixtureCategoryDto = z.infer<typeof FixtureCategorySchema>;
 export type EvidenceExpectationDto = EvidenceReferenceDto;
 export type SafeFixtureIdDto = z.infer<typeof SafeFixtureIdSchema>;
 export type EvaluationSourceDto = z.infer<typeof EvaluationSourceDtoSchema>;
+export type EvaluationRepositoryCapabilityDto = z.infer<
+  typeof EvaluationRepositoryCapabilityDtoSchema
+>;
+export type EvaluationRepositoryContradictionDto = z.infer<
+  typeof EvaluationRepositoryContradictionDtoSchema
+>;
+export type EvaluationRepositorySnapshotDto = z.infer<
+  typeof EvaluationRepositorySnapshotDtoSchema
+>;
+export type EvaluationDesignObservationDto = z.infer<
+  typeof EvaluationDesignObservationDtoSchema
+>;
+export type EvaluationPolicyConstraintDto = z.infer<typeof EvaluationPolicyConstraintDtoSchema>;
 export type ExpectedRequirementDto = z.infer<typeof ExpectedRequirementDtoSchema>;
 export type ExpectedFindingDto = z.infer<typeof ExpectedFindingDtoSchema>;
 export type ExpectedNonFindingDto = z.infer<typeof ExpectedNonFindingDtoSchema>;
diff --git a/packages/contracts/src/evaluation/schemas.ts b/packages/contracts/src/evaluation/schemas.ts
index 51a46de..fd1a1cb 100644
--- a/packages/contracts/src/evaluation/schemas.ts
+++ b/packages/contracts/src/evaluation/schemas.ts
@@ -40,7 +40,21 @@ export const FIXTURE_CATEGORIES = [
   'subjective-normative-language'
 ] as const;
 
-export const FixtureCategorySchema = z.enum(FIXTURE_CATEGORIES);
+export const V3_ADDED_FIXTURE_CATEGORIES = [
+  'existing-capability-overlap',
+  'design-ambiguous-destructive-control',
+  'design-missing-error-behavior',
+  'design-policy-conflict',
+  'integration-gap',
+  'nfr-gap'
+] as const;
+
+export const V3_FIXTURE_CATEGORIES = [
+  ...FIXTURE_CATEGORIES,
+  ...V3_ADDED_FIXTURE_CATEGORIES
+] as const;
+
+export const FixtureCategorySchema = z.enum(V3_FIXTURE_CATEGORIES);
 
 /**
  * Direct alias/re-export of EvidenceReferenceDtoSchema to guarantee that fixture
@@ -103,6 +117,43 @@ export const ExpectedNonFindingDtoSchema = z.object({
   evidence: z.array(EvidenceExpectationDtoSchema).min(1)
 });
 
+export const EvaluationRepositoryCapabilityDtoSchema = z.object({
+  id: z.string().min(1),
+  kind: z.enum(['observed_implementation', 'planned_work', 'uncertainty']),
+  title: z.string().min(1),
+  summary: z.string().min(1),
+  locator: z.string().min(1)
+});
+
+export const EvaluationRepositoryContradictionDtoSchema = z.object({
+  id: z.string().min(1),
+  summary: z.string().min(1),
+  severity: z.enum(['low', 'medium', 'high']),
+  evidenceLocators: z.array(z.string().min(1))
+});
+
+export const EvaluationRepositorySnapshotDtoSchema = z.object({
+  id: z.string().min(1),
+  capabilities: z.array(EvaluationRepositoryCapabilityDtoSchema),
+  contradictions: z.array(EvaluationRepositoryContradictionDtoSchema).optional()
+});
+
+export const EvaluationDesignObservationDtoSchema = z.object({
+  observationId: z.string().min(1),
+  sourceRevisionId: z.string().min(1),
+  observedElement: z.string().min(1),
+  behavioralNote: z.string().min(1),
+  confirmedBy: z.string().min(1).optional()
+});
+
+export const EvaluationPolicyConstraintDtoSchema = z.object({
+  policyConstraintRevisionId: z.string().min(1),
+  policyConstraintId: z.string().min(1),
+  revision: z.number().int().positive(),
+  statement: z.string().min(1),
+  authorityReference: z.string().min(1)
+});
+
 export const EvaluationFixtureDtoSchema = z.object({
   fixtureId: SafeFixtureIdSchema,
   version: z.string().min(1),
@@ -111,6 +162,9 @@ export const EvaluationFixtureDtoSchema = z.object({
   categories: z.array(FixtureCategorySchema).min(1),
   canonicalMessyPackage: z.boolean().default(false),
   sources: z.array(EvaluationSourceDtoSchema).min(1),
+  repositorySnapshot: EvaluationRepositorySnapshotDtoSchema.optional(),
+  designObservations: z.array(EvaluationDesignObservationDtoSchema).optional(),
+  policyConstraints: z.array(EvaluationPolicyConstraintDtoSchema).optional(),
   expectedRequirements: z.array(ExpectedRequirementDtoSchema),
   expectedFindings: z.array(ExpectedFindingDtoSchema),
   expectedNonFindings: z.array(ExpectedNonFindingDtoSchema)
diff --git a/packages/contracts/src/requirements/dto.ts b/packages/contracts/src/requirements/dto.ts
index 952c780..0ba6a32 100644
--- a/packages/contracts/src/requirements/dto.ts
+++ b/packages/contracts/src/requirements/dto.ts
@@ -9,6 +9,10 @@ import type {
   RequirementsBaselineDtoSchema,
   ListRequirementsBaselinesResponseDtoSchema,
   CandidateFindingDtoSchema,
+  FindingSeveritySchema,
+  FindingAnalysisSourceSchema,
+  CrossSourceAnalysisFindingDtoSchema,
+  CrossSourceAnalysisResponseDtoSchema,
   InstantDtoSchema,
   SourceTypeSchema,
   RequirementCategorySchema,
@@ -105,7 +109,11 @@ export type RequirementsBaselineDto = z.infer<typeof RequirementsBaselineDtoSche
 export type ListRequirementsBaselinesResponseDto = z.infer<
   typeof ListRequirementsBaselinesResponseDtoSchema
 >;
+export type FindingSeverityDto = z.infer<typeof FindingSeveritySchema>;
+export type FindingAnalysisSourceDto = z.infer<typeof FindingAnalysisSourceSchema>;
 export type CandidateFindingDto = z.infer<typeof CandidateFindingDtoSchema>;
+export type CrossSourceAnalysisFindingDto = z.infer<typeof CrossSourceAnalysisFindingDtoSchema>;
+export type CrossSourceAnalysisResponseDto = z.infer<typeof CrossSourceAnalysisResponseDtoSchema>;
 export type CandidateRequirementDto = z.infer<typeof CandidateRequirementDtoSchema>;
 export type CandidateFindingResponseDto = z.infer<typeof CandidateFindingResponseDtoSchema>;
 export type CompiledRequirementsResponseDto = z.infer<typeof CompiledRequirementsResponseDtoSchema>;
diff --git a/packages/contracts/src/requirements/schemas.ts b/packages/contracts/src/requirements/schemas.ts
index acd5cfe..72afc84 100644
--- a/packages/contracts/src/requirements/schemas.ts
+++ b/packages/contracts/src/requirements/schemas.ts
@@ -19,6 +19,8 @@ import {
   SOURCE_TYPES,
   FINDING_TYPES,
   FINDING_DISPOSITIONS,
+  FINDING_SEVERITIES,
+  FINDING_ANALYSIS_SOURCES,
   DISCOVERED_BY,
   POLICY_CONSTRAINT_STATES,
   ENGINEERING_DECISION_STATES,
@@ -122,6 +124,9 @@ export const RequirementsBaselineDtoSchema = z.object({
 
 export const ListRequirementsBaselinesResponseDtoSchema = z.array(RequirementsBaselineDtoSchema);
 
+export const FindingSeveritySchema = z.enum(FINDING_SEVERITIES);
+export const FindingAnalysisSourceSchema = z.enum(FINDING_ANALYSIS_SOURCES);
+
 export const CandidateFindingDtoSchema = z.object({
   id: z.string().min(1),
   type: z.enum(FINDING_TYPES),
@@ -133,7 +138,16 @@ export const CandidateFindingDtoSchema = z.object({
   actorId: z.string().min(1).optional(),
   baselineId: z.string().min(1).optional(),
   originatingProjectionId: z.string().min(1).optional(),
-  scope: InitiativeScopeDtoSchema.optional()
+  scope: InitiativeScopeDtoSchema.optional(),
+  severity: FindingSeveritySchema.optional(),
+  impact: z.string().optional(),
+  missingEvidence: z.array(z.string().min(1)).optional(),
+  stableKey: z.string().regex(/^[0-9a-f]{64}$/).optional(),
+  inputDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
+  priorityRank: z.number().int().positive().optional(),
+  analysisSource: FindingAnalysisSourceSchema.optional(),
+  supersedesFindingId: z.string().min(1).optional(),
+  supersededByFindingId: z.string().min(1).optional()
 });
 
 export const CandidateEvidenceRefDtoSchema = EvidenceReferenceDtoSchema;
@@ -154,7 +168,27 @@ export const CandidateFindingResponseDtoSchema = z.object({
   type: z.enum(FINDING_TYPES),
   relatedRequirementKeys: z.array(z.string().min(1)),
   evidence: z.array(CandidateEvidenceRefDtoSchema),
-  rationale: z.string().min(1)
+  rationale: z.string().min(1),
+  severity: FindingSeveritySchema.optional(),
+  impact: z.string().optional(),
+  missingEvidence: z.array(z.string().min(1)).optional(),
+  subjectKey: z.string().min(1).optional()
+});
+
+export const CrossSourceAnalysisFindingDtoSchema = z.object({
+  findingKey: z.string().min(1),
+  type: z.enum(FINDING_TYPES),
+  severity: FindingSeveritySchema.optional(),
+  affectedRequirementIds: z.array(z.string().min(1)).optional(),
+  evidence: z.array(CandidateEvidenceRefDtoSchema),
+  rationale: z.string().min(1),
+  impact: z.string().optional(),
+  missingEvidence: z.array(z.string().min(1)).optional(),
+  subjectKey: z.string().min(1).optional()
+});
+
+export const CrossSourceAnalysisResponseDtoSchema = z.object({
+  findings: z.array(CrossSourceAnalysisFindingDtoSchema)
 });
 
 export const CompiledRequirementsResponseDtoSchema = z
diff --git a/packages/domain/src/requirements/CandidateFinding.ts b/packages/domain/src/requirements/CandidateFinding.ts
index ce78601..71b77a4 100644
--- a/packages/domain/src/requirements/CandidateFinding.ts
+++ b/packages/domain/src/requirements/CandidateFinding.ts
@@ -13,7 +13,12 @@ export const FINDING_TYPES = [
   'temporal-ambiguity',
   'data-boundary-ambiguity',
   'unsupported-assumption',
-  'subjective-normative-language'
+  'subjective-normative-language',
+  'capability-overlap',
+  'integration-gap',
+  'nfr-gap',
+  'design-conflict',
+  'design-interaction-ambiguity'
 ] as const;
 
 export type FindingType = (typeof FINDING_TYPES)[number];
@@ -22,7 +27,8 @@ export const FINDING_DISPOSITIONS = [
   'OPEN',
   'RESOLVED',
   'DISMISSED_FALSE_POSITIVE',
-  'ACCEPTED_RISK'
+  'ACCEPTED_RISK',
+  'SUPERSEDED'
 ] as const;
 
 export type FindingDisposition = (typeof FINDING_DISPOSITIONS)[number];
@@ -31,6 +37,22 @@ export const DISCOVERED_BY = ['model', 'heuristic', 'artifact-validation', 'huma
 
 export type DiscoveredBy = (typeof DISCOVERED_BY)[number];
 
+export const FINDING_SEVERITIES = ['blocker', 'advisory'] as const;
+
+export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
+
+export const FINDING_ANALYSIS_SOURCES = [
+  'deterministic',
+  'independent-model',
+  'compilation-model',
+  'human'
+] as const;
+
+export type FindingAnalysisSource = (typeof FINDING_ANALYSIS_SOURCES)[number];
+
+const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
+const MAX_IMPACT_LENGTH = 2000;
+
 export interface CandidateFinding {
   readonly id: FindingId;
   readonly type: FindingType;
@@ -43,6 +65,19 @@ export interface CandidateFinding {
   readonly baselineId?: RequirementsBaselineId;
   readonly originatingProjectionId?: string;
   readonly scope?: InitiativeScope;
+  readonly severity?: FindingSeverity;
+  readonly impact?: string;
+  readonly missingEvidence?: readonly string[];
+  readonly stableKey?: string;
+  readonly inputDigest?: string;
+  readonly priorityRank?: number;
+  readonly analysisSource?: FindingAnalysisSource;
+  readonly supersedesFindingId?: FindingId;
+  readonly supersededByFindingId?: FindingId;
+}
+
+export function isBlockingCandidateFinding(finding: CandidateFinding): boolean {
+  return finding.disposition === 'OPEN' && (finding.severity ?? 'blocker') === 'blocker';
 }
 
 export function createCandidateFinding(params: {
@@ -57,6 +92,15 @@ export function createCandidateFinding(params: {
   baselineId?: RequirementsBaselineId;
   originatingProjectionId?: string;
   scope?: InitiativeScope;
+  severity?: FindingSeverity;
+  impact?: string;
+  missingEvidence?: readonly string[];
+  stableKey?: string;
+  inputDigest?: string;
+  priorityRank?: number;
+  analysisSource?: FindingAnalysisSource;
+  supersedesFindingId?: FindingId;
+  supersededByFindingId?: FindingId;
 }): CandidateFinding {
   if (!FINDING_TYPES.includes(params.type)) {
     throw new DomainError(`Invalid FindingType: '${String(params.type)}'`);
@@ -77,6 +121,54 @@ export function createCandidateFinding(params: {
     }
   }
 
+  if (params.severity !== undefined && !FINDING_SEVERITIES.includes(params.severity)) {
+    throw new DomainError(`Invalid FindingSeverity: '${String(params.severity)}'`);
+  }
+
+  if (
+    params.analysisSource !== undefined &&
+    !FINDING_ANALYSIS_SOURCES.includes(params.analysisSource)
+  ) {
+    throw new DomainError(`Invalid FindingAnalysisSource: '${String(params.analysisSource)}'`);
+  }
+
+  if (params.stableKey !== undefined && !SHA256_HEX_REGEX.test(params.stableKey)) {
+    throw new DomainError(`Invalid stableKey: must be a 64-character lowercase hex SHA-256 digest`);
+  }
+
+  if (params.inputDigest !== undefined && !SHA256_HEX_REGEX.test(params.inputDigest)) {
+    throw new DomainError(
+      `Invalid inputDigest: must be a 64-character lowercase hex SHA-256 digest`
+    );
+  }
+
+  if (
+    params.priorityRank !== undefined &&
+    (!Number.isInteger(params.priorityRank) || params.priorityRank < 1)
+  ) {
+    throw new DomainError(`Invalid priorityRank: must be an integer >= 1`);
+  }
+
+  if (params.supersedesFindingId !== undefined && params.supersedesFindingId === params.id) {
+    throw new DomainError(`Finding '${params.id}' cannot supersede itself`);
+  }
+
+  if (params.supersededByFindingId !== undefined && params.supersededByFindingId === params.id) {
+    throw new DomainError(`Finding '${params.id}' cannot be superseded by itself`);
+  }
+
+  if (disposition === 'SUPERSEDED' && params.supersededByFindingId === undefined) {
+    throw new DomainError(
+      `Finding '${params.id}' with disposition 'SUPERSEDED' requires supersededByFindingId`
+    );
+  }
+
+  if (disposition !== 'SUPERSEDED' && params.supersededByFindingId !== undefined) {
+    throw new DomainError(
+      `Finding '${params.id}' with disposition '${disposition}' cannot set supersededByFindingId`
+    );
+  }
+
   const affectedRequirementRevisions = params.affectedRequirementRevisions
     ? Object.freeze([...params.affectedRequirementRevisions])
     : Object.freeze([]);
@@ -99,6 +191,25 @@ export function createCandidateFinding(params: {
         ? params.rationale.trim()
         : undefined;
 
+  const trimmedImpact =
+    params.impact !== undefined && params.impact.trim().length > 0
+      ? params.impact.trim()
+      : undefined;
+  if (trimmedImpact !== undefined && trimmedImpact.length > MAX_IMPACT_LENGTH) {
+    throw new DomainError(
+      `Finding impact exceeds maximum length of ${MAX_IMPACT_LENGTH} characters`
+    );
+  }
+
+  const missingEvidence =
+    params.missingEvidence !== undefined
+      ? Object.freeze(
+          params.missingEvidence
+            .map((item) => item.trim())
+            .filter((item) => item.length > 0)
+        )
+      : undefined;
+
   const scope = params.scope !== undefined ? resolveInitiativeScope(params.scope) : undefined;
 
   return Object.freeze({
@@ -114,15 +225,54 @@ export function createCandidateFinding(params: {
     ...(params.originatingProjectionId !== undefined
       ? { originatingProjectionId: params.originatingProjectionId }
       : {}),
-    ...(scope !== undefined ? { scope } : {})
+    ...(scope !== undefined ? { scope } : {}),
+    ...(params.severity !== undefined ? { severity: params.severity } : {}),
+    ...(trimmedImpact !== undefined ? { impact: trimmedImpact } : {}),
+    ...(missingEvidence !== undefined ? { missingEvidence } : {}),
+    ...(params.stableKey !== undefined ? { stableKey: params.stableKey } : {}),
+    ...(params.inputDigest !== undefined ? { inputDigest: params.inputDigest } : {}),
+    ...(params.priorityRank !== undefined ? { priorityRank: params.priorityRank } : {}),
+    ...(params.analysisSource !== undefined ? { analysisSource: params.analysisSource } : {}),
+    ...(params.supersedesFindingId !== undefined
+      ? { supersedesFindingId: params.supersedesFindingId }
+      : {}),
+    ...(params.supersededByFindingId !== undefined
+      ? { supersededByFindingId: params.supersededByFindingId }
+      : {})
   });
 }
 
+function preserveMetadata(finding: CandidateFinding) {
+  return {
+    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
+    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
+    ...(finding.originatingProjectionId !== undefined
+      ? { originatingProjectionId: finding.originatingProjectionId }
+      : {}),
+    ...(finding.scope !== undefined ? { scope: finding.scope } : {}),
+    ...(finding.severity !== undefined ? { severity: finding.severity } : {}),
+    ...(finding.impact !== undefined ? { impact: finding.impact } : {}),
+    ...(finding.missingEvidence !== undefined ? { missingEvidence: finding.missingEvidence } : {}),
+    ...(finding.stableKey !== undefined ? { stableKey: finding.stableKey } : {}),
+    ...(finding.inputDigest !== undefined ? { inputDigest: finding.inputDigest } : {}),
+    ...(finding.priorityRank !== undefined ? { priorityRank: finding.priorityRank } : {}),
+    ...(finding.analysisSource !== undefined ? { analysisSource: finding.analysisSource } : {}),
+    ...(finding.supersedesFindingId !== undefined
+      ? { supersedesFindingId: finding.supersedesFindingId }
+      : {})
+  };
+}
+
 function transitionDisposition(
   finding: CandidateFinding,
-  newDisposition: FindingDisposition,
+  newDisposition: Exclude<FindingDisposition, 'OPEN' | 'SUPERSEDED'>,
   rationale: string
 ): CandidateFinding {
+  if (finding.disposition === 'SUPERSEDED') {
+    throw new DomainError(
+      `Cannot transition SUPERSEDED finding '${finding.id}' to '${newDisposition}'`
+    );
+  }
   if (typeof rationale !== 'string' || rationale.trim().length === 0) {
     throw new FindingRationaleRequiredError(newDisposition);
   }
@@ -135,12 +285,7 @@ function transitionDisposition(
     discoveredBy: finding.discoveredBy,
     disposition: newDisposition,
     rationale: rationale.trim(),
-    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
-    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
-    ...(finding.originatingProjectionId !== undefined
-      ? { originatingProjectionId: finding.originatingProjectionId }
-      : {}),
-    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
+    ...preserveMetadata(finding)
   });
 }
 
@@ -159,7 +304,43 @@ export function acceptRisk(finding: CandidateFinding, rationale: string): Candid
   return transitionDisposition(finding, 'ACCEPTED_RISK', rationale);
 }
 
+export function supersedeFinding(
+  finding: CandidateFinding,
+  supersededByFindingId: FindingId,
+  rationale: string
+): CandidateFinding {
+  if (finding.disposition !== 'OPEN') {
+    throw new DomainError(
+      `Cannot supersede finding '${finding.id}' with disposition '${finding.disposition}'; only OPEN findings can be superseded`
+    );
+  }
+  if (supersededByFindingId === finding.id) {
+    throw new DomainError(`Finding '${finding.id}' cannot be superseded by itself`);
+  }
+  if (typeof rationale !== 'string' || rationale.trim().length === 0) {
+    throw new FindingRationaleRequiredError('SUPERSEDED');
+  }
+
+  return Object.freeze({
+    id: finding.id,
+    type: finding.type,
+    affectedRequirementRevisions: finding.affectedRequirementRevisions,
+    evidence: finding.evidence,
+    discoveredBy: finding.discoveredBy,
+    disposition: 'SUPERSEDED',
+    rationale: rationale.trim(),
+    ...preserveMetadata(finding),
+    supersededByFindingId
+  });
+}
+
 export function reopenFinding(finding: CandidateFinding, rationale?: string): CandidateFinding {
+  if (finding.disposition === 'SUPERSEDED') {
+    throw new DomainError(
+      `Cannot reopen SUPERSEDED finding '${finding.id}'; act on its successor finding instead`
+    );
+  }
+
   return Object.freeze({
     id: finding.id,
     type: finding.type,
@@ -170,11 +351,6 @@ export function reopenFinding(finding: CandidateFinding, rationale?: string): Ca
     ...(rationale !== undefined && rationale.trim().length > 0
       ? { rationale: rationale.trim() }
       : {}),
-    ...(finding.actorId !== undefined ? { actorId: finding.actorId } : {}),
-    ...(finding.baselineId !== undefined ? { baselineId: finding.baselineId } : {}),
-    ...(finding.originatingProjectionId !== undefined
-      ? { originatingProjectionId: finding.originatingProjectionId }
-      : {}),
-    ...(finding.scope !== undefined ? { scope: finding.scope } : {})
+    ...preserveMetadata(finding)
   });
 }
diff --git a/packages/domain/src/requirements/StoryReadiness.ts b/packages/domain/src/requirements/StoryReadiness.ts
index 58af354..609e6c7 100644
--- a/packages/domain/src/requirements/StoryReadiness.ts
+++ b/packages/domain/src/requirements/StoryReadiness.ts
@@ -10,7 +10,12 @@ import type { Story } from './Story.js';
 import type { RequirementsBaseline } from './RequirementsBaseline.js';
 import type { RequirementRevision } from './RequirementRevision.js';
 import type { PolicyConstraintRevision } from './PolicyConstraintRevision.js';
-import { FINDING_TYPES, type CandidateFinding, type FindingType } from './CandidateFinding.js';
+import {
+  FINDING_TYPES,
+  isBlockingCandidateFinding,
+  type CandidateFinding,
+  type FindingType
+} from './CandidateFinding.js';
 import type { EngineeringDecision } from './EngineeringDecision.js';
 import { detectCycles, findCyclicStoryIds, findCycleForStory } from './StoryDependencyGraph.js';
 
@@ -242,7 +247,7 @@ export function evaluateStoryReadiness(
   const blockingFindingIds: string[] = [];
 
   for (const finding of candidateFindings) {
-    if (finding.disposition !== 'OPEN') {
+    if (!isBlockingCandidateFinding(finding)) {
       continue;
     }
     if (!blockingTypes.has(finding.type)) {
diff --git a/packages/domain/src/requirements/index.ts b/packages/domain/src/requirements/index.ts
index a5daf14..a319a4f 100644
--- a/packages/domain/src/requirements/index.ts
+++ b/packages/domain/src/requirements/index.ts
@@ -12,6 +12,7 @@ export * from './RequirementResolutionState.js';
 export * from './Requirement.js';
 export * from './RequirementRevision.js';
 export * from './CandidateFinding.js';
+export * from './FindingAnalysis.js';
 export * from './RequirementsBaseline.js';
 export * from './PolicyConstraint.js';
 export * from './PolicyConstraintRevision.js';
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

- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-129`.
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
