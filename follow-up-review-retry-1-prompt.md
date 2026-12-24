You are performing a follow-up review of code changes made in response to earlier review findings.

> **MANDATORY DELIVERABLE:** Your ONLY permitted file write in this phase is writing valid JSON to `./follow-up-review-result.json` (using `write_file` / file creation tool) in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-149` before stopping. Do NOT re-run the full build or test suite (`validate` already ran — use `validation_evidence` below and targeted file reads). Printing a markdown approval summary to stdout without writing `./follow-up-review-result.json` is an automatic contract violation.
>
> **EXACT TOP-LEVEL JSON KEYS REQUIRED:** `{ "verdict": "APPROVE" | "REQUEST_CHANGES", "evaluations": [{ "finding_id": "<exact ledger id>", "resolved": true | false, "evidence": "<file:line citations>", "rationale": "..." }], "new_findings": [], "summary": "..." }`. Use `"evaluations"` with `"finding_id"` and boolean `"resolved"` (do NOT use `"resolved_findings"` or `"unresolved_findings"`). See `REQUIRED OUTPUT CONTRACT` below for the full schema.

## CONTEXT

## WORKSPACE CONSTRAINTS

Your working directory is a dedicated git worktree with the repository's complete history. Run all commands from it. Do NOT cd to or read paths outside this directory — external-directory access is automatically rejected. git log, git diff, etc. work here directly.

.ai-orchestrator.local.json, if one exists, lives only in the main checkout and is intentionally not copied into your worktree — it is operator-machine-specific and not part of your task. Do not search for it or read it outside this directory. Reason about configuration using only .ai-orchestrator.json in your own working directory; treat it as the effective config for your task.

Working directory: /home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-149
Issue number: 149

Issue description & acceptance criteria:
# Founder MVP 6.3 — Authorized epic export, idempotency and staleness

## Objective

Export all approved implementation stories to the chosen GitHub repository reliably without duplicating or silently rewriting issues.

## Depends On

- #148

## Context and scope

Extend ExportBacklogUseCase, GitHub adapter, mapping and EvaluateExportStalenessUseCase. Operator previews exact destination, candidate digest, issue content and disclosure, explicitly authorizes mutation with authenticated capability. Preflight whole epic readiness, target and export permissions; create in dependency order, persist mappings, recover partial failure/ambiguous API responses via stable export markers, avoid duplicates, reconcile existing mappings. No dependent issue exported with missing mapped prereq. Existing exported content is immutable from planning side unless explicit authorized update with staleness/conflict preview; detect external edits and changes; no auto-overwrite.

## Architecture constraints

Reuse existing Clean Architecture, authority and export primitives. GitHub is the integration boundary; no direct SDLC control. Preserve exact immutable revisions, scoped data, idempotency and fail-closed export authorization. Automated validation uses fixtures and never impersonates human approval or mutates real downstream repositories.

## External design artifact integration (MVP scope amendment)

Preflight verifies all applicable approved design artifact locators/hashes and disclosure permissions before external issue creation; preserve refs in content hashes/mappings, stale changed design, and block partial/invalid visual handoff. Keep GitHub issue mutation only; no automatic repository asset writes.

## Product architecture policy and greenfield planning (MVP scope amendment)

Preflight exact approved architecture policy/model digest, applicable exceptions, accessible normative documentation and current seed evidence before any external mutation. For greenfield require registered verified target, pinned real commit, non-vacuous seed/CI validation evidence and authenticated operator attestation where external state is not observable; do not equate attestation or source presence with actual successful run. No unseeded export; changes invalidate affected export readiness and mappings, never silently overwrite.

## Acceptance Criteria

- [ ] Unauthorized, stale or conflicting architecture policy and unseeded or unverified greenfield target fail before GitHub mutation; approved ready greenfield and preserve-existing brownfield export idempotently.

- [ ] Export refuses unavailable or mismatched required design assets before issue mutation; approved design revision changes mark mappings stale rather than silently rewrite issues.

- [ ] Unauthorized, stale, unapproved, wrong target or incomplete epic fails before mutations; exact candidate/target/actor recorded.
- [ ] Successful export creates mapped issues in dependency order and preserves content hash/remote identifiers; repeated same export makes no duplicate issues.
- [ ] Interrupted export and ambiguous provider response reconcile safely; partial result visible and resumable; no executable batch until all required mappings verified.
- [ ] Successor baseline or external issue edit is flagged stale/conflicted, not overwritten; automated tests use fake provider with zero real mutations.

## Validation

Add focused unit, adapter, integration, failure/recovery and browser tests as applicable; run repository quality gates. Report actual results and limitations, not simulated real pilot outcomes.

## Explicitly Out of Scope

No auto-start SDLC, external PR creation, issue deletion or multi-repository export.

## Exit Gate

All listed behavior and failure paths are demonstrable through tests and documented operator workflow. Any real human action remains explicitly unclaimed.

## Tracking

Founder MVP E6 tracking epic #115 (not an execution dependency).


Issue comments:


Design document:
# Design Document: Issue #149 — Authorized Epic Export, Idempotency, and Staleness

## 1. Objective & Scope

Issue #149 delivers authorized, idempotent, dependency-ordered GitHub issue export for approved epic candidates, building directly on #147 (self-contained epic handoff packages) and #148 (SDLC-compatible GitHub issue rendering). It extends `ExportBacklogUseCase`, `GitHubIssuesBacklogExportAdapter`, `BacklogExportMapping`, and `EvaluateExportStalenessUseCase` while preserving Clean Architecture boundaries, strict product/initiative scoping, and fail-closed human export authority.

### Explicitly Out of Scope
- Auto-starting SDLC execution or direct SDLC runtime control.
- External PR creation, issue deletion, or multi-repository executable export.
- Automatic writes of design assets, architecture docs, or seed files to target repositories.
- Real downstream GitHub mutations in automated tests or simulated human approvals.

---

## 2. Grounding in Current Codebase & Key Findings

Inspection of the existing codebase revealed six concrete gaps and one critical PostgreSQL schema constraint that directly shape this design:

1. **No whole-epic preflight or preview-to-execute authorization binding in `ExportBacklogUseCase`**: Today, `ExportBacklogUseCase` checks basic candidate approval via `assertCandidateApprovedForExport` and evaluates story readiness *inside* the per-story mutation loop. It does not invoke `assembleEpicHandoffPackage`, verify external design locators/hashes, validate architecture policy/greenfield seed readiness, verify `targetContainer` against the candidate's registered repository, check export token permissions, or bind execution to operator-previewed digests.
2. **Missing SDLC issue context and final integration story**: `ExportBacklogUseCase` never populates `BacklogExportPayload.sdlcContext` (so `GitHubIssuesBacklogExportAdapter.formatGitHubIssueBody` falls back to legacy non-SDLC Markdown), and it never exports `EpicAcceptanceContract.finalIntegrationStory`.
3. **Critical PostgreSQL FK constraint for `finalIntegrationStory`**: In `004_backlog_export_mappings.sql` and `005_backlog_export_staleness_and_history.sql`, `backlog_export_mappings.story_id` and `backlog_export_history.story_id` declare `REFERENCES stories(id) ON DELETE CASCADE`. However, `finalIntegrationStory.story` lives inside `epic_acceptance_contracts.payload_json` and is intentionally not inserted into the `stories` table (to avoid polluting baseline story lists and readiness/DAG calculations). Migration `036` must drop those two `story_id` foreign-key constraints so `finalIntegrationStory` can hold a first-class `BacklogExportMapping` alongside implementation stories.
4. **Dependent stories exported despite unmapped prerequisites**: Today, if prerequisite story A fails to export, `ExportBacklogUseCase` still attempts to export dependent story B with `externalWorkItemId: undefined`. #149 requires a strict gate: no dependent issue may be exported with a missing mapped prerequisite.
5. **Reconciliation overwrites remote hash with local hash & lacks v4 staleness support**: When `ExportBacklogUseCase` recovers an unmapped remote issue via `gateway.findWorkItem`, it currently persists `exportContentHash: contentHash` (the *current* local hash) rather than verifying the remote issue's provenance hash. Moreover, `matchesStoryContentHash` in `computeStoryContentHash.ts` only handles versions 1, 2, and 3 (falling back to v2 for any other version), so v4 `renderedContentHash` mappings would falsely mismatch unless v4 evaluation is explicitly implemented. Furthermore, `findWorkItem` lacks pagination, PR filtering, and a stable cross-baseline export marker.
6. **No external edit detection or architecture/design/seed staleness causes**: `IBacklogExportGateway` lacks a `getWorkItem` lookup by external ID, and `evaluateExportStaleness` does not inspect remote issue drift, external edits (`CONFLICTED`), candidate/baseline supersession (`BASELINE_SUPERSEDED` was declared but never emitted), architecture policy/foundation/seed drift, or approved design revision changes.

---

## 3. Architectural Design Decisions

### Decision 1: Extend Existing Primitives (No Parallel Export Engine)
We extend the existing domain, port, application, and adapter primitives rather than introducing a parallel export subsystem:
- **Domain (`packages/domain`)**: Extend `BacklogExportMapping`, `BacklogExportHistoryEntry`, `ExportStaleness`, `SdlcGitHubIssue`, and `SdlcGitHubIssueRenderer`; add pure `EpicExportRun` value objects and `EpicExport*` errors.
- **Application (`apps/orchestrator/src/application`)**: Extend `IBacklogExportGateway`, `computeStoryContentHash` (`matchesStoryContentHash`), `ExportBacklogUseCase` (adding `previewEpicExport` and `executeEpicExport` while preserving legacy `execute`), and `EvaluateExportStalenessUseCase` (adding optional epic-lineage, v4 hash evaluation, and remote-issue inspection).
- **Infrastructure (`apps/orchestrator/src/infrastructure`)**: Extend `GitHubIssuesBacklogExportAdapter`, `PostgresRequirementsRepository`, `FilesystemRequirementsRepository`, `PostgresEpicCompilationRepository`, `FilesystemEpicCompilationRepository`, and `BackupService`/`RestoreService`.
- **Backwards compatibility**: All new constructor dependencies on `ExportBacklogUseCase` and `EvaluateExportStalenessUseCase` and new methods on `IBacklogExportGateway` remain optional so existing Phase 1–4 unit and integration tests continue to pass without regression.

### Decision 2: Stable Cross-Baseline Export Marker, Complete Lineage & v4 Hash Conservation
To guarantee idempotent recovery across retries, lost acknowledgements, partial failures, and successor baselines:
- Define a deterministic, cross-baseline export marker in `packages/domain/src/backlog/BacklogExportMapping.ts`:
  `solutions-studio:export:v1:<productId>:<initiativeId>:<storyId>`
- Embed `exportMarker`, `seedEvidenceId` (for greenfield-seeded targets), and `seedEvidenceDigest` (for greenfield-seeded targets) inside `SdlcGitHubIssueContext` and the `solutions-studio-provenance:start ... solutions-studio-provenance:end` JSON block rendered by `SdlcGitHubIssueRenderer`.
- Define `computeRemoteIssueContentHash(title, body)` (pure domain helper using `sha256Hex` over normalized `title + "\n" + body` with `\r\n` normalized to `\n`).
- Persist `EpicExportMappingLineage` on `BacklogExportMapping` (and `BacklogExportHistoryEntry`), capturing:
  - `candidateId`, `candidateVersion`, `candidateDigest`, `handoffPackageDigest`, `targetCommitSha`
  - `seedEvidenceId?`, `seedEvidenceDigest?` (conditionally required whenever `candidate.inputManifest.target.architectureOrigin === 'greenfield-seeded'`, populated from `verifiedSeedEvidenceRef`)
  - `policyRevisionId`, `effectivePolicyDigest`, `architectureFoundationRevisionId`, `architectureFoundationContentDigest`
  - `visualIntentContractRevisionId`, `visualIntentContractDigest`, `designAssetRefs` (each asset's `designArtifactId`, `designRevisionId`, `assetRelativePath`, `contentHash`, `locatorRef`)
  - `storyContentHash`, `renderedContentHash`, `remoteContentSha256?`, `exportMarker`, `isFinalIntegrationStory`
- Use `exportContentHash = renderedContentHash` with `exportContentHashVersion = 4` for epic-exported mappings so all normative content, design refs, architecture policy/seed digests, and resolved prerequisite issue numbers are cryptographically bound.
- **Explicit v4 Hash Evaluation (No Fallback to v2)**:
  - In `EvaluateExportStalenessUseCase`, when `candidateId` is provided, compute the expected v4 `renderedContentHash` via `renderSdlcGitHubIssue` (in `'preview'` mode with current mapped prerequisite issue numbers) for each implementation story and `finalIntegrationStory`, and compare it directly against `mapping.exportContentHash` (and `mapping.epicExportLineage?.renderedContentHash`).
  - In `computeStoryContentHash.ts` (`matchesStoryContentHash`), handle `mappingHashVersion === 4` explicitly instead of falling back to v2: accept an optional `expectedV4RenderedContentHash` for exact v4 comparison when available; when `expectedV4RenderedContentHash` is omitted (e.g., baseline-only callers such as `GetEngineeringHandoffBundleUseCase` or `EvaluateExportStalenessUseCase` without `candidateId`), compare `mapping.epicExportLineage?.storyContentHash` (if present) or `currentStory.normativeContentHash` rather than computing a v2 story projection hash, preventing false-positive `CONTENT_HASH_MISMATCH` on v4 epic-exported mappings.

### Decision 3: Fail-Closed Whole-Epic Preflight & Explicit Authorization Binding
Before any GitHub mutation (`POST` or `PATCH`), `previewEpicExport` and `executeEpicExport` execute a deterministic, side-effect-free preflight:
1. **Human & Capability Authority**: Require authenticated actor with `actor.actorType === 'human'`, not anonymous fallback, and `'backlog:export'` capability.
2. **Scoped Candidate & Single-Target Verification**: Load candidate in `(productId, initiativeId)`. Reject `greenfield-planning-only` candidates (`UNSEEDED_GREENFIELD_TARGET`). Require `targetContainer` to match `candidate.inputManifest.target.repositorySlug` exactly (`TARGET_REPOSITORY_MISMATCH`).
3. **Authoritative Handoff & Readiness Assembly**: Delegate to `assembleEpicHandoffPackage({ requestedPackageKind: 'executable-handoff-package', ... })`, which already enforces:
   - Live candidate readiness (`evaluateLiveCandidateReadiness`), including approved product architecture policy & compatible exceptions, approved epic architecture foundation, brownfield preserve-existing grounding, and greenfield registered verified target + pinned real commit + non-vacuous `GreenfieldSeedEvidence` + authenticated human attestation.
   - Approved, non-stale candidate approval matching live `candidateDigest`.
   - Complete story set + `finalIntegrationStory` + engineering handoff bundle readiness + valid DAG + normative content hash integrity.
   - Verified approved external design asset locators, accessibility, inertness, and exact SHA-256 hashes via `IExternalArtifactVerifierPort`.
   - Zero unapproved raw source disclosure and zero secret scan findings.
4. **Provider Target & Export Permission Check**: Call `gateway.verifyTargetPermissions({ targetContainer, credentials })` to verify safe endpoint / real-mutation policy, dedicated export credential (never falling back to `GITHUB_READ_TOKEN`), repository accessibility, and issue write permission (`TARGET_PERMISSION_DENIED` / `EXPORT_CREDENTIALS_UNCONFIGURED` / `REAL_MUTATION_FORBIDDEN`).
5. **Remote Staleness & External Edit Inspection (Fail-Closed)**: Evaluate staleness via `EvaluateExportStalenessUseCase` with `inspectRemote: true` to classify every story (`UNEXPORTED`, `CURRENT`, `STALE`, `IMPACTED`, `CONFLICTED`) and compute a deterministic `conflictPreviewDigest`. In `getWorkItem`, HTTP `404` maps to `undefined` (`EXTERNAL_ISSUE_MISSING`), whereas **any non-404 error** (network timeout, `401`/`403` auth error, `5xx` server error, or unparseable response) **fails closed** and blocks `previewEpicExport` / `executeEpicExport` with zero GitHub mutations rather than falling back to local-only staleness.
6. **Explicit Composite Disclosure & Conflict Digest Binding on Execute**:
   - `previewEpicExport` computes a deterministic composite `disclosurePreviewDigest` as `sha256Hex(canonicalJsonStringify({ targetContainer, packageDisclosurePreviewDigest: handoffPackage.disclosurePreviewDigest, issueSetDisclosurePreviewDigest: issueSetRender.disclosurePreviewDigest }))`, binding both handoff package disclosure/excluded items/external design verifications and the target container + rendered SDLC issue set.
   - `executeEpicExport` requires `expectedCandidateDigest` and `expectedDisclosurePreviewDigest` to match live preflight. When `operationMode === 'authorized-update'`, it additionally requires non-empty `updateRationale`, matching `expectedConflictPreviewDigest`, and explicit `acknowledgeExternalConflicts: true` before updating any `CONFLICTED` issue. When resuming a partial export after prerequisite issue numbers were newly mapped, the operator re-runs `previewEpicExport` to bind the updated `expectedDisclosurePreviewDigest` reflecting downstream rendered issue bodies. Any preflight or binding failure records a `blocked` `EpicExportRun` (capturing exact candidate, target, actor, and blockers) and exits with zero GitHub mutations.

### Decision 4: Dependency-Ordered Execution, Prerequisite Gate & Provenance-Safe Partial Recovery
During `executeEpicExport` (held under `withBaselineLock` and per-story `withBacklogExportLock`):
1. **Order**: Implementation stories in topological `executionOrder`, followed by `finalIntegrationStory` (which depends on `terminalPrerequisiteStoryIds`).
2. **Strict Prerequisite Gate**: Before exporting story `S`, verify every prerequisite `P` has a persisted mapping in `(provider, targetContainer)`. If any `P` is unmapped (e.g., failed earlier in the run), `S` is immediately recorded as `blocked-unmapped-prereq` with zero GitHub calls.
3. **Provenance-Verified Remote Marker Reconciliation**: When no local mapping exists, call `gateway.findWorkItemByMarker` before `createWorkItem`. If a remote issue is found, verify remote body integrity before treating it as clean (never conflating observed remote state with originally exported state):
   - Strip the `<!-- solutions-studio-provenance:start ... solutions-studio-provenance:end -->` HTML comment from the remote issue's `body` to obtain `bodyWithoutProvenance`.
   - Recompute `observedRenderedDigest = computeRenderedSdlcIssueDigest({ rendererVersion: parsedProvenance.rendererVersion ?? SDLC_ISSUE_RENDERER_VERSION, storyId: parsedProvenance.storyId, targetContainer: parsedProvenance.targetContainer, title: remoteSnapshot.title, canonicalBodyWithoutHash: bodyWithoutProvenance })`.
   - **If `parsedProvenance` is missing/unparseable OR `observedRenderedDigest !== parsedProvenance.renderedContentHash`**: The remote issue was externally edited (or corrupted) after creation (e.g., between a lost-ack `POST` and retry). Persist the reconciled mapping with `epicExportLineage.renderedContentHash = parsedProvenance?.renderedContentHash ?? ''` and `epicExportLineage.remoteContentSha256 = undefined` (never storing the observed edited body hash as a clean exported baseline), classify the item as `CONFLICTED` (`EXTERNAL_ISSUE_EDITED`), and record `skipped-conflicted` unless `operationMode === 'authorized-update'` AND `acknowledgeExternalConflicts === true`.
   - **If `parsedProvenance` is valid AND `observedRenderedDigest === parsedProvenance.renderedContentHash`**: The observed remote body matches its exported provenance; persist `epicExportLineage.remoteContentSha256 = remoteSnapshot.remoteContentSha256` and `epicExportLineage.renderedContentHash = parsedProvenance.renderedContentHash`, then evaluate whether it is `reconciled`/`unchanged` or `skipped-stale` (or updated under `authorized-update`).
4. **Executable SDLC Rendering**: Render each story via `renderSdlcGitHubIssue(..., { mode: 'executable' })` with real mapped prerequisite issue numbers (`#N`), guaranteeing parser validation and zero placeholder dependencies.
5. **Immutability by Default**: Existing `CURRENT` mappings with matching `renderedContentHash` produce `unchanged` (0 provider writes). Existing `STALE`/`IMPACTED` mappings produce `skipped-stale` unless `operationMode === 'authorized-update'`. Existing `CONFLICTED` mappings produce `skipped-conflicted` unless `operationMode === 'authorized-update'` AND `acknowledgeExternalConflicts === true`.
6. **Ambiguous Provider Response Recovery**: In `GitHubIssuesBacklogExportAdapter.createWorkItem`, 5xx/network errors on `POST` are never blindly retried; instead, the adapter calls `findWorkItemByMarker` to detect whether GitHub committed the issue before the failure. If still unconfirmed, the story is marked `failed` (`retryable: true`), its dependents are marked `blocked-unmapped-prereq`, and the persisted `EpicExportRun` records `status: 'partial'` and `allRequiredMappingsVerified: false` so the operator can inspect and resume safely.

### Decision 5: First-Class `CONFLICTED` Classification & Extended Staleness Causes
In `packages/domain/src/backlog/ExportStaleness.ts`:
- Extend `ExportStalenessClassification` with `'CONFLICTED'` and add `conflictedCount` (default `0` in DTOs) to `BaselineExportStalenessReport`.
- Add explicit `StalenessCauseCategory` values: `CANDIDATE_SUPERSEDED`, `ARCHITECTURE_POLICY_CHANGED`, `ARCHITECTURE_FOUNDATION_CHANGED`, `GREENFIELD_SEED_EVIDENCE_CHANGED`, `DESIGN_REVISION_CHANGED`, `EXTERNAL_ISSUE_EDITED`, `EXTERNAL_ISSUE_MISSING`, and `EXTERNAL_ISSUE_CLOSED`.
- Emit `BASELINE_SUPERSEDED` when `mapping.baselineId !== baseline.id`.
- Emit `GREENFIELD_SEED_EVIDENCE_CHANGED` when `epicContext.seedEvidenceId` or `epicContext.seedEvidenceDigest` differs from `mapping.epicExportLineage?.seedEvidenceId` or `mapping.epicExportLineage?.seedEvidenceDigest` (or when seed evidence presence changes).
- Compare v4 `renderedContentHash` directly when `epicContext` provides expected rendered hashes (from `renderSdlcGitHubIssue` in preview mode).
- Propagate both `STALE` and `CONFLICTED` downstream through the dependency DAG as `IMPACTED`.

### Decision 6: Durable `EpicExportRun` Audit Trail & Batch-Eligibility Gate
Persist an append-only `EpicExportRun` record in `epic_export_runs` (migration `036`) and filesystem storage (with backup/restore support). Every run—including preflight-blocked, partial, failed, and completed runs—records exact `candidateId`, `candidateVersion`, `candidateDigest`, `handoffPackageDigest`, `disclosurePreviewDigest`, `targetRepositoryId`, `targetContainer`, `targetCommitSha`, `seedEvidenceId?`, `seedEvidenceDigest?`, `authorizedBy`, `authorizedAt`, per-story outcomes, blockers, and `allRequiredMappingsVerified`.
- `allRequiredMappingsVerified` is `true` **if and only if** every required implementation story AND the `finalIntegrationStory` have verified, current, non-conflicted mappings in the single target repository.

---

## 4. Downstream Consumer Traceability

- **Issue #150 (Ordered SDLC manifest and batch command)**: This design enables #150 by providing durable, verified `BacklogExportMapping` records (including `finalIntegrationStory`), `EpicExportMappingLineage` (binding candidate, package, policy, design, and greenfield `seedEvidenceId`/`seedEvidenceDigest` digests), and the `EpicExportRun.allRequiredMappingsVerified` completeness invariant for a single target repository. Generating the SDLC manifest and release-batch CLI command itself is the responsibility of #150, not a verification obligation of this PR.
- **Issue #151 (Unified founder workflow, navigation and recovery)** and **Issue #152 (Cumulative technical MVP exit gate and pilot preparation)**: This design provides the preview, authorized execution, partial recovery, and remote staleness API/UI primitives that #151 integrates into the unified founder workflow and #152 validates cumulatively. Real human pilot runs remain separate and explicitly unclaimed.

---

## 5. Assumptions & Risks

### Explicit Assumptions
1. Dropping the `story_id` FK constraint on `backlog_export_mappings` and `backlog_export_history` in migration `036` is safe because `baseline_id` FK and application/domain validation continue to enforce referential integrity, while enabling `finalIntegrationStory` mappings without polluting the `stories` table.
2. GitHub fine-grained PATs or stubbed endpoints may omit the `permissions` object on `GET /repos/{owner}/{repo}`; `verifyTargetPermissions` treats `200 OK` with `has_issues !== false` and `archived !== true` as permitted unless `permissions` explicitly indicates no write/push/triage/maintain/admin access.
3. Existing legacy (unscoped / non-epic) callers of `POST /api/baselines/:baselineId/export/backlog` continue to work without requiring `candidateId` or digest binding, while all epic-candidate exports go through the scoped candidate export endpoints.

### Risks & Mitigations
- **Risk**: Pagination limits in `findWorkItemByMarker` on very large repositories could miss an older issue.
  - **Mitigation**: Fetch `per_page=100` up to a bounded page limit (e.g., 20 pages / 2,000 issues) and filter out pull requests (`'pull_request' in item`); prioritize marker match over title prefix.
- **Risk**: External edits to whitespace or line endings on GitHub could cause false-positive `CONFLICTED` flags.
  - **Mitigation**: Normalize `\r\n` to `\n` and trim trailing whitespace in `computeRemoteIssueContentHash`, and compute `remoteContentSha256` from the exact `title`/`body` returned by GitHub on `POST`/`PATCH` when available.
- **Risk**: Migration version assertions in `SchemaMigrationRunner.test.ts` and `StorageHealthCheck.test.ts` will fail when adding migration `036`.
  - **Mitigation**: Explicitly update both test files alongside migration `036` and verify `RestoreService.ts` / `BackupService.ts` round-trips for all new columns and tables.

Implementation plan:
# Implementation Plan: Issue #149 — Authorized Epic Export, Idempotency, and Staleness

## 1. Implementation Phases

### Phase 1: Domain Models, Staleness Extensions & SDLC Export Marker (`packages/domain`)
1. **Extend `packages/domain/src/backlog/BacklogExportMapping.ts`**:
   - Add `EpicExportDesignAssetRef` and `EpicExportMappingLineage` types (including optional `seedEvidenceId`, `seedEvidenceDigest`, `storyContentHash`, `renderedContentHash`, `remoteContentSha256`, `exportMarker`, `isFinalIntegrationStory`).
   - Add optional `epicExportLineage` field to `BacklogExportMapping`, `BacklogExportHistoryEntry`, and `CreateBacklogExportMappingParams` (validated and frozen in `createBacklogExportMapping`, enforcing `seedEvidenceId` and `seedEvidenceDigest` when greenfield-seeded context is present).
   - Export pure helpers `buildStableExportMarker({ productId, initiativeId, storyId })` and `computeRemoteIssueContentHash(title, body)`.
2. **Extend `packages/domain/src/backlog/ExportStaleness.ts`**:
   - Add `'CONFLICTED'` to `ExportStalenessClassification` and `conflictedCount: number` to `BaselineExportStalenessReport`.
   - Add `CANDIDATE_SUPERSEDED`, `ARCHITECTURE_POLICY_CHANGED`, `ARCHITECTURE_FOUNDATION_CHANGED`, `GREENFIELD_SEED_EVIDENCE_CHANGED`, `DESIGN_REVISION_CHANGED`, `EXTERNAL_ISSUE_EDITED`, `EXTERNAL_ISSUE_MISSING`, and `EXTERNAL_ISSUE_CLOSED` to `StalenessCauseCategory`.
   - Emit `BASELINE_SUPERSEDED` when `mapping.baselineId !== params.baseline.id`.
   - Accept optional `epicContext` (current candidate/policy/foundation/`seedEvidenceId`/`seedEvidenceDigest`/design digests, asset hashes, and expected v4 rendered hashes) and `remoteIssueStates` map in `EvaluateExportStalenessParams`; emit `GREENFIELD_SEED_EVIDENCE_CHANGED` when seed evidence ID or digest differs; classify external drift as `'CONFLICTED'` and propagate `'CONFLICTED'` alongside `'STALE'` to dependent stories as `'IMPACTED'`.
3. **Add `packages/domain/src/epic-compilation/EpicExportRun.ts` & errors**:
   - Define `EpicExportRunId`, `EpicExportBlockerCode`, `EpicExportBlocker`, `EpicExportOperationMode`, `EpicExportRunStatus`, `EpicExportStoryItemStatus`, `EpicExportStoryItemResult`, `EpicExportRun` (including optional `seedEvidenceId` and `seedEvidenceDigest`), `createEpicExportRun`, and `computeConflictPreviewDigest`.
   - Add `EpicExportBlockedError`, `EpicExportAuthorizationMismatchError`, and `EpicExportRunNotFoundError` to `packages/domain/src/epic-compilation/errors.ts` and export from `packages/domain/src/index.ts`.
4. **Extend `packages/domain/src/epic-compilation/SdlcGitHubIssue.ts` and `SdlcGitHubIssueRenderer.ts`**:
   - Add optional `exportMarker?: string`, `exportVersion?: number`, `seedEvidenceId?: string`, and `seedEvidenceDigest?: string` to `SdlcGitHubIssueContext`.
   - Include `exportMarker` (auto-derived via `buildStableExportMarker` when `productId` and `initiativeId` are present), `seedEvidenceId`, and `seedEvidenceDigest` inside the `solutions-studio-provenance:start ... solutions-studio-provenance:end` JSON block.
   - Export a shared pure helper `stripSdlcProvenanceComment(body)` (or reuse parser extraction) so remote body integrity verification can strip the provenance comment cleanly before calling `computeRenderedSdlcIssueDigest`.

### Phase 2: Contracts & DTO Schemas (`packages/contracts`)
1. **Extend `packages/contracts/src/backlog/schemas.ts` & `dto.ts`**:
   - Add `EpicExportMappingLineageDtoSchema` (including `seedEvidenceId`, `seedEvidenceDigest`, `storyContentHash`, `renderedContentHash`, `remoteContentSha256`, `exportMarker`, `isFinalIntegrationStory`) to `BacklogExportMappingDtoSchema` and `BacklogExportHistoryEntryDtoSchema`.
   - Add `'CONFLICTED'` to `ExportStalenessClassificationDtoSchema`, new categories to `StalenessCauseCategoryDtoSchema`, and optional `conflictedCount` (default `0`) + `conflictPreviewDigest` to `BaselineExportStalenessReportDtoSchema`.
2. **Extend `packages/contracts/src/epic-compilation/schemas.ts` & `dto.ts`**:
   - Add `PreviewEpicExportRequestDtoSchema`, `PreviewEpicExportResponseDtoSchema`, `ExecuteEpicExportRequestDtoSchema`, `EpicExportRunDtoSchema` (including `seedEvidenceId`, `seedEvidenceDigest`), `ListEpicExportRunsResponseDtoSchema`, and `GetEpicExportStalenessQueryDtoSchema`.
   - Add `EPIC_EXPORT_BLOCKED`, `EPIC_EXPORT_AUTHORIZATION_MISMATCH`, and `EPIC_EXPORT_RUN_NOT_FOUND` error codes to `packages/contracts/src/http/errors.ts`.

### Phase 3: Persistence Migration, Repositories & Backup/Restore (`apps/orchestrator/src/infrastructure/persistence`)
1. **Add PostgreSQL migration `036_epic_export_runs_and_mapping_lineage.sql`**:
   - Drop `backlog_export_mappings_story_id_fkey` and `backlog_export_history_story_id_fkey` (`IF EXISTS`) so `finalIntegrationStory` mappings persist cleanly.
   - Add `target_repository_id`, `epic_export_lineage` (JSONB), and `export_marker` columns + index on `(provider, external_container, export_marker)` to `backlog_export_mappings` and `backlog_export_history`.
   - Create `epic_export_runs` table with non-legacy scope check constraint and `(product_id, candidate_id, authorized_at DESC)` index.
2. **Update repositories**:
   - Update `PostgresRequirementsRepository` and `FilesystemRequirementsRepository` to persist/read `targetRepositoryId`, `epicExportLineage`, and `exportMarker` on `BacklogExportMapping` and `BacklogExportHistoryEntry`.
   - Extend `IEpicCompilationRepository`, `PostgresEpicCompilationRepository`, and `FilesystemEpicCompilationRepository` with `saveEpicExportRun`, `getEpicExportRun`, and `listEpicExportRuns`.
3. **Update backup/restore & migration tests**:
   - Add `epicExportRuns` / `epic_export_runs` to `BackupService.ts` and `RestoreService.ts`.
   - Update the explicit column `INSERT` statements for `backlog_export_mappings` and `backlog_export_history` in `RestoreService.ts` (and corresponding `BackupService.ts` serialization if explicit columns are listed) to include `target_repository_id`, `epic_export_lineage`, and `export_marker`.
   - Update expected schema version (`36`) and table assertions in `SchemaMigrationRunner.test.ts` and `StorageHealthCheck.test.ts`.

### Phase 4: Backlog Export Port, Hasher & GitHub Adapter (`apps/orchestrator`)
1. **Extend `IBacklogExportGateway.ts` & `computeStoryContentHash.ts`**:
   - Add `RemoteWorkItemSnapshot` and `TargetPermissionCheckResult` interfaces to `IBacklogExportGateway.ts`.
   - Add optional `getWorkItem`, `findWorkItemByMarker`, and `verifyTargetPermissions` methods, and optional `title`, `body`, `remoteContentSha256` fields on `ExportWorkItemResult`.
   - Update `matchesStoryContentHash` in `apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts` to handle `mappingHashVersion === 4` explicitly instead of falling back to v2: compare against optional `expectedV4RenderedContentHash` when supplied, or compare against `storyContentHash` / `currentStory.normativeContentHash` for baseline-only callers.
2. **Extend `GitHubIssuesBacklogExportAdapter.ts`**:
   - Parse `solutions-studio-provenance:start ... solutions-studio-provenance:end` JSON in a shared helper.
   - Implement `getWorkItem` (GET `/repos/{owner}/{repo}/issues/{number}`, returning `undefined` on `404`, full `RemoteWorkItemSnapshot` with `remoteContentSha256` and `parsedProvenance` on `200`, and throwing on non-404 errors so callers fail closed).
   - Implement `findWorkItemByMarker` and upgrade `findWorkItem` with bounded pagination (`per_page=100`, up to 20 pages), PR filtering, and exact `exportMarker` matching before legacy fallbacks.
   - Implement `verifyTargetPermissions` (safe endpoint check, dedicated export token check without `GITHUB_READ_TOKEN` fallback, GET `/repos/{owner}/{repo}` with export token verifying repo existence, `archived !== true`, `has_issues !== false`, and write/push/triage/maintain/admin permissions).
   - Update `createWorkItem` ambiguous-error recovery (5xx / network error) to call `findWorkItemByMarker` when an export marker is present, and return `remoteContentSha256` on `createWorkItem`/`updateWorkItem`.
3. **Extend `FakeBacklogExportGateway.ts` & `GitHubHttpStubServer.ts`**:
   - Implement `getWorkItem`, `findWorkItemByMarker`, `verifyTargetPermissions`, plus deterministic test helpers for external edits, external deletions, ambiguous creates (commit-then-503), permission denials, remote `getWorkItem` 500/network failures, and mid-run failures.
   - Ensure `GitHubHttpStubServer` supports `GET /repos/:owner/:repo` (with configurable permissions) and `GET /repos/:owner/:repo/issues/:number`.

### Phase 5: Application Use Cases (`apps/orchestrator/src/application/use-cases`)
1. **Extend `EvaluateExportStalenessUseCase.ts`**:
   - Add optional dependencies (`epicCompilationRepo`, `architecturePolicyRepo`, `gatewayResolver`) and optional input fields (`candidateId`, `inspectRemote`).
   - When `candidateId` is provided, load live epic acceptance inputs (including `finalIntegrationStory`), compute expected v4 `renderedContentHash` via `renderSdlcGitHubIssue` (in `'preview'` mode with current mapped prerequisite issue numbers) for every story + `finalIntegrationStory`, build `epicContext` (candidate/policy/foundation/`seedEvidenceId`/`seedEvidenceDigest`/design digests, external asset hashes, and expected v4 hashes), and pass `expectedV4RenderedContentHash` during hash matching.
   - When `inspectRemote: true`, query `gateway.getWorkItem` for each mapped story to detect external edits, deletions (`404` -> `EXTERNAL_ISSUE_MISSING`), or closures (`EXTERNAL_ISSUE_CLOSED`); **fail closed on any non-404 error from `getWorkItem`** rather than falling back to local-only staleness.
   - Return `conflictedCount` and `conflictPreviewDigest`.
2. **Extend `ExportBacklogUseCase.ts`**:
   - Add optional dependencies (`objectStore`, `getEngineeringHandoffBundleUseCase`, `externalArtifactVerifier`, `allowedArtifactRepositories`, `allowedArtifactOrigins`).
   - Implement `previewEpicExport(...)`: runs full fail-closed preflight (human + `backlog:export` check, target match, `assembleEpicHandoffPackage`, `verifyTargetPermissions`, remote staleness/conflict inspection failing closed on non-404 `getWorkItem` errors, dependency-ordered SDLC issue preview, composite `disclosurePreviewDigest` over `{ targetContainer, packageDisclosurePreviewDigest, issueSetDisclosurePreviewDigest }`, and `conflictPreviewDigest`) with zero GitHub mutations.
   - Implement `executeEpicExport(...)`: runs preflight under `withBaselineLock`, validates `expectedCandidateDigest`, `expectedDisclosurePreviewDigest`, and (for `authorized-update`) `updateRationale` + `expectedConflictPreviewDigest` + `acknowledgeExternalConflicts`; records `blocked` `EpicExportRun` on failure before any mutation; executes in strict topological order (implementation stories then `finalIntegrationStory`) with strict prerequisite-mapping gate (`blocked-unmapped-prereq`); on unmapped `findWorkItemByMarker` reconciliation, strips the provenance comment and verifies `computeRenderedSdlcIssueDigest` against `parsedProvenance.renderedContentHash` before treating the remote body as clean (classifying mismatches as `CONFLICTED` / `EXTERNAL_ISSUE_EDITED` without recording the edited remote hash as an unedited baseline); performs executable SDLC rendering with `#N` prerequisites, fail-closed immutability for stale/conflicted items, `EpicExportMappingLineage` (including `seedEvidenceId`/`seedEvidenceDigest`) persistence, `allRequiredMappingsVerified` calculation, and durable `EpicExportRun` persistence.

### Phase 6: HTTP Routes, Composition & Web UI (`apps/orchestrator/src/http`, `apps/web`)
1. **Orchestrator HTTP & Composition**:
   - Add candidate export routes in `apps/orchestrator/src/http/routes/epicCompilation.ts`: `POST .../export/preview`, `POST .../export/execute`, `GET .../export/runs`, `GET .../export/runs/:runId`, and `GET .../export/staleness`.
   - Map `EpicExportBlockedError`, `EpicExportAuthorizationMismatchError`, and `EpicExportRunNotFoundError` in `apps/orchestrator/src/http/errorMapper.ts`.
   - Wire new dependencies in `apps/orchestrator/src/http/composition.ts` and `apps/orchestrator/src/http/server.ts`.
2. **Web UI (`apps/web/src/features/epic/`)**:
   - Add typed API client functions in `apps/web/src/features/epic/api/epicCompilationApi.ts`.
   - Add `EpicGitHubExportPanel.tsx` (integrated into `EpicCompilationWorkspace.tsx` alongside `EpicHandoffPackagePanel.tsx`) displaying destination/digest/disclosure preview, preflight blockers, per-story staleness/conflict state, explicit human authorization controls (including `authorized-update` rationale + conflict acknowledgment), partial run status with **Resume Export** (re-previewing to bind updated disclosure digest), **Check Remote Staleness**, and `allRequiredMappingsVerified` indicator.

---

## 2. Testing Strategy

All automated tests use `FakeBacklogExportGateway` or `GitHubHttpStubServer` on loopback `127.0.0.1` with zero real GitHub mutations:

1. **Domain Unit Tests (`packages/domain/test/`)**:
   - `BacklogExportMapping` lineage validation (including `seedEvidenceId`/`seedEvidenceDigest` conservation), `buildStableExportMarker`, `computeRemoteIssueContentHash` normalization.
   - `evaluateExportStaleness` with `CONFLICTED` classification, `BASELINE_SUPERSEDED`, `ARCHITECTURE_POLICY_CHANGED`, `ARCHITECTURE_FOUNDATION_CHANGED`, `GREENFIELD_SEED_EVIDENCE_CHANGED`, `DESIGN_REVISION_CHANGED`, `EXTERNAL_ISSUE_EDITED`/`MISSING`/`CLOSED`, and downstream `IMPACTED` propagation.
   - `EpicExportRun` validation and `computeConflictPreviewDigest` determinism.
   - `SdlcGitHubIssueRenderer` emitting `exportMarker`, `seedEvidenceId`, and `seedEvidenceDigest` in provenance comment while remaining parser-valid, and `stripSdlcProvenanceComment` round-trip.
2. **Adapter & Stub Tests (`apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts`)**:
   - `verifyTargetPermissions` (missing export token, read-token non-fallback, 403/404, archived/disabled issues, valid permissions, real-mutation guard).
   - `getWorkItem` (200 with provenance & content hash, 404 -> `undefined`, 401/403/500 throwing for fail-closed handling).
   - `findWorkItemByMarker` (pagination across pages, PR skipping, marker match across successor baseline).
   - `createWorkItem` ambiguous 503/network timeout reconciling via `findWorkItemByMarker` without creating duplicates.
3. **Use-Case & Failure/Recovery Tests (`apps/orchestrator/test/unit/epic-compilation/EpicExportUseCase.test.ts` & `EvaluateExportStalenessUseCase.test.ts`)**:
   - **Preflight rejections (0 provider mutations + blocked `EpicExportRun` persisted)**: unauthorized actor / non-human actor, unapproved or stale candidate, candidate/disclosure digest mismatch, wrong `targetContainer`, denied target permissions, incomplete epic, unseeded greenfield, vacuous/unverified greenfield seed, stale/conflicting architecture policy or exception, unavailable/mismatched required external design asset, non-404 `getWorkItem` error during remote inspection.
   - **Happy paths & v4 idempotency**: approved seeded greenfield and preserve-existing brownfield export implementation stories + `finalIntegrationStory` in dependency order with `#N` references; repeated `previewEpicExport`/`executeEpicExport` and `EvaluateExportStalenessUseCase` (both with and without `candidateId`) classify v4 mappings as `CURRENT`/`unchanged` with 0 mutations and 0 duplicates.
   - **Interrupted & ambiguous recovery**: mid-run 503 failure halts dependents (`blocked-unmapped-prereq`), persists `partial` run with `allRequiredMappingsVerified: false`; resume re-previews updated disclosure digest, reconciles committed-but-unpersisted issue via marker without duplicates, exports remaining stories + final integration story, and reaches `allRequiredMappingsVerified: true`.
   - **Lost-ack + external edit before retry**: issue committed on `POST` (503 lost ack), edited externally on GitHub while keeping provenance comment intact, then retried: reconciliation detects `observedRenderedDigest !== parsedProvenance.renderedContentHash` and classifies as `CONFLICTED` (`EXTERNAL_ISSUE_EDITED`), refusing silent overwrite.
   - **Staleness & external edits**: successor baseline, `GreenfieldSeedEvidence` supersession (`GREENFIELD_SEED_EVIDENCE_CHANGED`), approved design revision change, architecture policy change, and external GitHub issue edit are flagged `STALE`/`CONFLICTED` and never silently overwritten; explicit `authorized-update` with rationale, `expectedConflictPreviewDigest`, and `acknowledgeExternalConflicts` updates cleanly and appends history.
4. **Persistence & Backup/Restore Tests (`apps/orchestrator/test/unit/persistence/`)**:
   - Postgres (PGlite) + Filesystem parity for `BacklogExportMapping` (including `finalIntegrationStory` without a `stories` row, `targetRepositoryId`, `exportMarker`, and `epicExportLineage` with `seedEvidenceId`/`seedEvidenceDigest`) and `EpicExportRun`.
   - Migration `036` idempotency and backup/restore round-trip verifying preservation of `target_repository_id`, `epic_export_lineage`, `export_marker`, and `epic_export_runs`.
5. **HTTP Route & Web Component / Browser Tests**:
   - Scoped HTTP route tests (auth, cross-product isolation, preview, execute, runs, remote staleness).
   - Vitest component tests for `EpicGitHubExportPanel` (blocked state, preview/authorize, partial resume, conflict update flow).
   - Playwright browser test (mocked/fixture backend) exercising preview -> authorize -> partial failure -> resume -> remote external edit conflict display.

---

## 3. Validation & Quality Gates

Run and report actual results for all repository quality gates:
- `pnpm typecheck`
- `pnpm lint`
- `pnpm boundaries` (verify Clean Architecture rules in `.dependency-cruiser.cjs`)
- `pnpm format`
- `pnpm test`
- `pnpm test:integration` (including Postgres/PGlite migration and persistence tests)
- `pnpm test:browser` (applicable Playwright spec)

Report actual test counts, pass/fail outcomes, and explicit limitations (automated validation uses fake/stub providers with zero real GitHub mutations; real human operator authorization and live pilot validation remain explicitly unclaimed).

Accumulated review findings ledger:

```
### UNRESOLVED BLOCKING FINDINGS:
- **[AC-1] [HIGH]** Failed requirement: [AC-1] Unauthorized, stale or conflicting architecture policy and unseeded or unverified greenfield target fail before GitHub mutation; approved ready greenfield and preserve-existing brownfield export idempotently.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-1] Unauthorized, stale or conflicting architecture policy and unseeded or unverified greenfield target fail before GitHub mutation; approved ready greenfield and preserve-existing brownfield export idempotently.
  Source: spec-review (iteration 0)

- **[AC-2] [HIGH]** Failed requirement: [AC-2] Export refuses unavailable or mismatched required design assets before issue mutation; approved design revision changes mark mappings stale rather than silently rewrite issues.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-2] Export refuses unavailable or mismatched required design assets before issue mutation; approved design revision changes mark mappings stale rather than silently rewrite issues.
  Source: spec-review (iteration 0)

- **[AC-3] [HIGH]** Failed requirement: [AC-3] Unauthorized, stale, unapproved, wrong target or incomplete epic fails before mutations; exact candidate/target/actor recorded.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-3] Unauthorized, stale, unapproved, wrong target or incomplete epic fails before mutations; exact candidate/target/actor recorded.
  Source: spec-review (iteration 0)

- **[AC-4] [HIGH]** Failed requirement: [AC-4] Successful export creates mapped issues in dependency order and preserves content hash/remote identifiers; repeated same export makes no duplicate issues.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [AC-4] Successful export creates mapped issues in dependency order and preserves content hash/remote identifiers; repeated same export makes no duplicate issues.
  Source: spec-review (iteration 0)

- **[AC-5] [HIGH]** Failed requirement: [REQ-DESIGN-1] Preflight verifies all applicable approved design artifact locators/hashes and disclosure permissions before external issue creation; preserve refs in content hashes/mappings, stale changed design, and block partial/invalid visual handoff. Keep GitHub issue mutation only; no automatic repository asset writes.
  Evidence: Hard-gate requirement missing required counterexample_considered disposition
  Required Fix: Implement requirement to satisfy: [REQ-DESIGN-1] Preflight verifies all applicable approved design artifact locators/hashes and disclosure permissions before external issue creation; preserve refs in content hashes/mappings, stale changed design, and block partial/invalid visual handoff. Keep GitHub issue mutation only; no automatic repository asset writes.
  Source: spec-review (iteration 0)

- **[AC-6] [HIGH]** Failed requirement: [DESIGN-1] Decision 1: Extend Existing Primitives (No Parallel Export Engine)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-1] Decision 1: Extend Existing Primitives (No Parallel Export Engine)
  Source: spec-review (iteration 0)

- **[AC-7] [HIGH]** Failed requirement: [DESIGN-2] We extend the existing domain, port, application, and adapter primitives rather than introducing a parallel export subsystem:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-2] We extend the existing domain, port, application, and adapter primitives rather than introducing a parallel export subsystem:
  Source: spec-review (iteration 0)

- **[AC-8] [HIGH]** Failed requirement: [DESIGN-3] **Domain (`packages/domain`)**: Extend `BacklogExportMapping`, `BacklogExportHistoryEntry`, `ExportStaleness`, `SdlcGitHubIssue`, and `SdlcGitHubIssueRenderer`; add pure `EpicExportRun` value objects and `EpicExport*` errors.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-3] **Domain (`packages/domain`)**: Extend `BacklogExportMapping`, `BacklogExportHistoryEntry`, `ExportStaleness`, `SdlcGitHubIssue`, and `SdlcGitHubIssueRenderer`; add pure `EpicExportRun` value objects and `EpicExport*` errors.
  Source: spec-review (iteration 0)

- **[AC-9] [HIGH]** Failed requirement: [DESIGN-4] **Application (`apps/orchestrator/src/application`)**: Extend `IBacklogExportGateway`, `computeStoryContentHash` (`matchesStoryContentHash`), `ExportBacklogUseCase` (adding `previewEpicExport` and `executeEpicExport` while preserving legacy `execute`), and `EvaluateExportStalenessUseCase` (adding optional epic-lineage, v4 hash evaluation, and remote-issue inspection).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-4] **Application (`apps/orchestrator/src/application`)**: Extend `IBacklogExportGateway`, `computeStoryContentHash` (`matchesStoryContentHash`), `ExportBacklogUseCase` (adding `previewEpicExport` and `executeEpicExport` while preserving legacy `execute`), and `EvaluateExportStalenessUseCase` (adding optional epic-lineage, v4 hash evaluation, and remote-issue inspection).
  Source: spec-review (iteration 0)

- **[AC-10] [HIGH]** Failed requirement: [DESIGN-5] **Infrastructure (`apps/orchestrator/src/infrastructure`)**: Extend `GitHubIssuesBacklogExportAdapter`, `PostgresRequirementsRepository`, `FilesystemRequirementsRepository`, `PostgresEpicCompilationRepository`, `FilesystemEpicCompilationRepository`, and `BackupService`/`RestoreService`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-5] **Infrastructure (`apps/orchestrator/src/infrastructure`)**: Extend `GitHubIssuesBacklogExportAdapter`, `PostgresRequirementsRepository`, `FilesystemRequirementsRepository`, `PostgresEpicCompilationRepository`, `FilesystemEpicCompilationRepository`, and `BackupService`/`RestoreService`.
  Source: spec-review (iteration 0)

- **[AC-11] [HIGH]** Failed requirement: [DESIGN-6] **Backwards compatibility**: All new constructor dependencies on `ExportBacklogUseCase` and `EvaluateExportStalenessUseCase` and new methods on `IBacklogExportGateway` remain optional so existing Phase 1–4 unit and integration tests continue to pass without regression.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-6] **Backwards compatibility**: All new constructor dependencies on `ExportBacklogUseCase` and `EvaluateExportStalenessUseCase` and new methods on `IBacklogExportGateway` remain optional so existing Phase 1–4 unit and integration tests continue to pass without regression.
  Source: spec-review (iteration 0)

- **[AC-12] [HIGH]** Failed requirement: [DESIGN-7] Decision 2: Stable Cross-Baseline Export Marker, Complete Lineage & v4 Hash Conservation
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-7] Decision 2: Stable Cross-Baseline Export Marker, Complete Lineage & v4 Hash Conservation
  Source: spec-review (iteration 0)

- **[AC-13] [HIGH]** Failed requirement: [DESIGN-8] To guarantee idempotent recovery across retries, lost acknowledgements, partial failures, and successor baselines:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-8] To guarantee idempotent recovery across retries, lost acknowledgements, partial failures, and successor baselines:
  Source: spec-review (iteration 0)

- **[AC-14] [HIGH]** Failed requirement: [DESIGN-9] Define a deterministic, cross-baseline export marker in `packages/domain/src/backlog/BacklogExportMapping.ts`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-9] Define a deterministic, cross-baseline export marker in `packages/domain/src/backlog/BacklogExportMapping.ts`:
  Source: spec-review (iteration 0)

- **[AC-15] [HIGH]** Failed requirement: [DESIGN-10] `solutions-studio:export:v1:<productId>:<initiativeId>:<storyId>`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-10] `solutions-studio:export:v1:<productId>:<initiativeId>:<storyId>`
  Source: spec-review (iteration 0)

- **[AC-16] [HIGH]** Failed requirement: [DESIGN-11] Embed `exportMarker`, `seedEvidenceId` (for greenfield-seeded targets), and `seedEvidenceDigest` (for greenfield-seeded targets) inside `SdlcGitHubIssueContext` and the `solutions-studio-provenance:start ... solutions-studio-provenance:end` JSON block rendered by `SdlcGitHubIssueRenderer`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-11] Embed `exportMarker`, `seedEvidenceId` (for greenfield-seeded targets), and `seedEvidenceDigest` (for greenfield-seeded targets) inside `SdlcGitHubIssueContext` and the `solutions-studio-provenance:start ... solutions-studio-provenance:end` JSON block rendered by `SdlcGitHubIssueRenderer`.
  Source: spec-review (iteration 0)

- **[AC-17] [HIGH]** Failed requirement: [DESIGN-12] Define `computeRemoteIssueContentHash(title, body)` (pure domain helper using `sha256Hex` over normalized `title + "\n" + body` with `\r\n` normalized to `\n`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-12] Define `computeRemoteIssueContentHash(title, body)` (pure domain helper using `sha256Hex` over normalized `title + "\n" + body` with `\r\n` normalized to `\n`).
  Source: spec-review (iteration 0)

- **[AC-18] [HIGH]** Failed requirement: [DESIGN-13] Persist `EpicExportMappingLineage` on `BacklogExportMapping` (and `BacklogExportHistoryEntry`), capturing:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-13] Persist `EpicExportMappingLineage` on `BacklogExportMapping` (and `BacklogExportHistoryEntry`), capturing:
  Source: spec-review (iteration 0)

- **[AC-19] [HIGH]** Failed requirement: [DESIGN-14] `candidateId`, `candidateVersion`, `candidateDigest`, `handoffPackageDigest`, `targetCommitSha`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-14] `candidateId`, `candidateVersion`, `candidateDigest`, `handoffPackageDigest`, `targetCommitSha`
  Source: spec-review (iteration 0)

- **[AC-20] [HIGH]** Failed requirement: [DESIGN-15] `seedEvidenceId?`, `seedEvidenceDigest?` (conditionally required whenever `candidate.inputManifest.target.architectureOrigin === 'greenfield-seeded'`, populated from `verifiedSeedEvidenceRef`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-15] `seedEvidenceId?`, `seedEvidenceDigest?` (conditionally required whenever `candidate.inputManifest.target.architectureOrigin === 'greenfield-seeded'`, populated from `verifiedSeedEvidenceRef`)
  Source: spec-review (iteration 0)

- **[AC-21] [HIGH]** Failed requirement: [DESIGN-16] `policyRevisionId`, `effectivePolicyDigest`, `architectureFoundationRevisionId`, `architectureFoundationContentDigest`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-16] `policyRevisionId`, `effectivePolicyDigest`, `architectureFoundationRevisionId`, `architectureFoundationContentDigest`
  Source: spec-review (iteration 0)

- **[AC-22] [HIGH]** Failed requirement: [DESIGN-17] `visualIntentContractRevisionId`, `visualIntentContractDigest`, `designAssetRefs` (each asset's `designArtifactId`, `designRevisionId`, `assetRelativePath`, `contentHash`, `locatorRef`)
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-17] `visualIntentContractRevisionId`, `visualIntentContractDigest`, `designAssetRefs` (each asset's `designArtifactId`, `designRevisionId`, `assetRelativePath`, `contentHash`, `locatorRef`)
  Source: spec-review (iteration 0)

- **[AC-23] [HIGH]** Failed requirement: [DESIGN-18] `storyContentHash`, `renderedContentHash`, `remoteContentSha256?`, `exportMarker`, `isFinalIntegrationStory`
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-18] `storyContentHash`, `renderedContentHash`, `remoteContentSha256?`, `exportMarker`, `isFinalIntegrationStory`
  Source: spec-review (iteration 0)

- **[AC-24] [HIGH]** Failed requirement: [DESIGN-19] Use `exportContentHash = renderedContentHash` with `exportContentHashVersion = 4` for epic-exported mappings so all normative content, design refs, architecture policy/seed digests, and resolved prerequisite issue numbers are cryptographically bound.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-19] Use `exportContentHash = renderedContentHash` with `exportContentHashVersion = 4` for epic-exported mappings so all normative content, design refs, architecture policy/seed digests, and resolved prerequisite issue numbers are cryptographically bound.
  Source: spec-review (iteration 0)

- **[AC-25] [HIGH]** Failed requirement: [DESIGN-20] **Explicit v4 Hash Evaluation (No Fallback to v2)**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-20] **Explicit v4 Hash Evaluation (No Fallback to v2)**:
  Source: spec-review (iteration 0)

- **[AC-26] [HIGH]** Failed requirement: [DESIGN-21] In `EvaluateExportStalenessUseCase`, when `candidateId` is provided, compute the expected v4 `renderedContentHash` via `renderSdlcGitHubIssue` (in `'preview'` mode with current mapped prerequisite issue numbers) for each implementation story and `finalIntegrationStory`, and compare it directly against `mapping.exportContentHash` (and `mapping.epicExportLineage?.renderedContentHash`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-21] In `EvaluateExportStalenessUseCase`, when `candidateId` is provided, compute the expected v4 `renderedContentHash` via `renderSdlcGitHubIssue` (in `'preview'` mode with current mapped prerequisite issue numbers) for each implementation story and `finalIntegrationStory`, and compare it directly against `mapping.exportContentHash` (and `mapping.epicExportLineage?.renderedContentHash`).
  Source: spec-review (iteration 0)

- **[AC-27] [HIGH]** Failed requirement: [DESIGN-22] In `computeStoryContentHash.ts` (`matchesStoryContentHash`), handle `mappingHashVersion === 4` explicitly instead of falling back to v2: accept an optional `expectedV4RenderedContentHash` for exact v4 comparison when available; when `expectedV4RenderedContentHash` is omitted (e.g., baseline-only callers such as `GetEngineeringHandoffBundleUseCase` or `EvaluateExportStalenessUseCase` without `candidateId`), compare `mapping.epicExportLineage?.storyContentHash` (if present) or `currentStory.normativeContentHash` rather than computing a v2 story projection hash, preventing false-positive `CONTENT_HASH_MISMATCH` on v4 epic-exported mappings.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-22] In `computeStoryContentHash.ts` (`matchesStoryContentHash`), handle `mappingHashVersion === 4` explicitly instead of falling back to v2: accept an optional `expectedV4RenderedContentHash` for exact v4 comparison when available; when `expectedV4RenderedContentHash` is omitted (e.g., baseline-only callers such as `GetEngineeringHandoffBundleUseCase` or `EvaluateExportStalenessUseCase` without `candidateId`), compare `mapping.epicExportLineage?.storyContentHash` (if present) or `currentStory.normativeContentHash` rather than computing a v2 story projection hash, preventing false-positive `CONTENT_HASH_MISMATCH` on v4 epic-exported mappings.
  Source: spec-review (iteration 0)

- **[AC-28] [HIGH]** Failed requirement: [DESIGN-23] Decision 3: Fail-Closed Whole-Epic Preflight & Explicit Authorization Binding
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-23] Decision 3: Fail-Closed Whole-Epic Preflight & Explicit Authorization Binding
  Source: spec-review (iteration 0)

- **[AC-29] [HIGH]** Failed requirement: [DESIGN-24] Before any GitHub mutation (`POST` or `PATCH`), `previewEpicExport` and `executeEpicExport` execute a deterministic, side-effect-free preflight:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-24] Before any GitHub mutation (`POST` or `PATCH`), `previewEpicExport` and `executeEpicExport` execute a deterministic, side-effect-free preflight:
  Source: spec-review (iteration 0)

- **[AC-30] [HIGH]** Failed requirement: [DESIGN-25] **Human & Capability Authority**: Require authenticated actor with `actor.actorType === 'human'`, not anonymous fallback, and `'backlog:export'` capability.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-25] **Human & Capability Authority**: Require authenticated actor with `actor.actorType === 'human'`, not anonymous fallback, and `'backlog:export'` capability.
  Source: spec-review (iteration 0)

- **[AC-31] [HIGH]** Failed requirement: [DESIGN-26] **Scoped Candidate & Single-Target Verification**: Load candidate in `(productId, initiativeId)`. Reject `greenfield-planning-only` candidates (`UNSEEDED_GREENFIELD_TARGET`). Require `targetContainer` to match `candidate.inputManifest.target.repositorySlug` exactly (`TARGET_REPOSITORY_MISMATCH`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-26] **Scoped Candidate & Single-Target Verification**: Load candidate in `(productId, initiativeId)`. Reject `greenfield-planning-only` candidates (`UNSEEDED_GREENFIELD_TARGET`). Require `targetContainer` to match `candidate.inputManifest.target.repositorySlug` exactly (`TARGET_REPOSITORY_MISMATCH`).
  Source: spec-review (iteration 0)

- **[AC-32] [HIGH]** Failed requirement: [DESIGN-27] **Authoritative Handoff & Readiness Assembly**: Delegate to `assembleEpicHandoffPackage({ requestedPackageKind: 'executable-handoff-package', ... })`, which already enforces:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-27] **Authoritative Handoff & Readiness Assembly**: Delegate to `assembleEpicHandoffPackage({ requestedPackageKind: 'executable-handoff-package', ... })`, which already enforces:
  Source: spec-review (iteration 0)

- **[AC-33] [HIGH]** Failed requirement: [DESIGN-28] Live candidate readiness (`evaluateLiveCandidateReadiness`), including approved product architecture policy & compatible exceptions, approved epic architecture foundation, brownfield preserve-existing grounding, and greenfield registered verified target + pinned real commit + non-vacuous `GreenfieldSeedEvidence` + authenticated human attestation.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-28] Live candidate readiness (`evaluateLiveCandidateReadiness`), including approved product architecture policy & compatible exceptions, approved epic architecture foundation, brownfield preserve-existing grounding, and greenfield registered verified target + pinned real commit + non-vacuous `GreenfieldSeedEvidence` + authenticated human attestation.
  Source: spec-review (iteration 0)

- **[AC-34] [HIGH]** Failed requirement: [DESIGN-29] Approved, non-stale candidate approval matching live `candidateDigest`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-29] Approved, non-stale candidate approval matching live `candidateDigest`.
  Source: spec-review (iteration 0)

- **[AC-35] [HIGH]** Failed requirement: [DESIGN-30] Complete story set + `finalIntegrationStory` + engineering handoff bundle readiness + valid DAG + normative content hash integrity.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-30] Complete story set + `finalIntegrationStory` + engineering handoff bundle readiness + valid DAG + normative content hash integrity.
  Source: spec-review (iteration 0)

- **[AC-36] [HIGH]** Failed requirement: [DESIGN-31] Verified approved external design asset locators, accessibility, inertness, and exact SHA-256 hashes via `IExternalArtifactVerifierPort`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-31] Verified approved external design asset locators, accessibility, inertness, and exact SHA-256 hashes via `IExternalArtifactVerifierPort`.
  Source: spec-review (iteration 0)

- **[AC-37] [HIGH]** Failed requirement: [DESIGN-32] Zero unapproved raw source disclosure and zero secret scan findings.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-32] Zero unapproved raw source disclosure and zero secret scan findings.
  Source: spec-review (iteration 0)

- **[AC-38] [HIGH]** Failed requirement: [DESIGN-33] **Provider Target & Export Permission Check**: Call `gateway.verifyTargetPermissions({ targetContainer, credentials })` to verify safe endpoint / real-mutation policy, dedicated export credential (never falling back to `GITHUB_READ_TOKEN`), repository accessibility, and issue write permission (`TARGET_PERMISSION_DENIED` / `EXPORT_CREDENTIALS_UNCONFIGURED` / `REAL_MUTATION_FORBIDDEN`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-33] **Provider Target & Export Permission Check**: Call `gateway.verifyTargetPermissions({ targetContainer, credentials })` to verify safe endpoint / real-mutation policy, dedicated export credential (never falling back to `GITHUB_READ_TOKEN`), repository accessibility, and issue write permission (`TARGET_PERMISSION_DENIED` / `EXPORT_CREDENTIALS_UNCONFIGURED` / `REAL_MUTATION_FORBIDDEN`).
  Source: spec-review (iteration 0)

- **[AC-39] [HIGH]** Failed requirement: [DESIGN-34] **Remote Staleness & External Edit Inspection (Fail-Closed)**: Evaluate staleness via `EvaluateExportStalenessUseCase` with `inspectRemote: true` to classify every story (`UNEXPORTED`, `CURRENT`, `STALE`, `IMPACTED`, `CONFLICTED`) and compute a deterministic `conflictPreviewDigest`. In `getWorkItem`, HTTP `404` maps to `undefined` (`EXTERNAL_ISSUE_MISSING`), whereas **any non-404 error** (network timeout, `401`/`403` auth error, `5xx` server error, or unparseable response) **fails closed** and blocks `previewEpicExport` / `executeEpicExport` with zero GitHub mutations rather than falling back to local-only staleness.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-34] **Remote Staleness & External Edit Inspection (Fail-Closed)**: Evaluate staleness via `EvaluateExportStalenessUseCase` with `inspectRemote: true` to classify every story (`UNEXPORTED`, `CURRENT`, `STALE`, `IMPACTED`, `CONFLICTED`) and compute a deterministic `conflictPreviewDigest`. In `getWorkItem`, HTTP `404` maps to `undefined` (`EXTERNAL_ISSUE_MISSING`), whereas **any non-404 error** (network timeout, `401`/`403` auth error, `5xx` server error, or unparseable response) **fails closed** and blocks `previewEpicExport` / `executeEpicExport` with zero GitHub mutations rather than falling back to local-only staleness.
  Source: spec-review (iteration 0)

- **[AC-40] [HIGH]** Failed requirement: [DESIGN-35] **Explicit Composite Disclosure & Conflict Digest Binding on Execute**:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-35] **Explicit Composite Disclosure & Conflict Digest Binding on Execute**:
  Source: spec-review (iteration 0)

- **[AC-41] [HIGH]** Failed requirement: [DESIGN-36] `previewEpicExport` computes a deterministic composite `disclosurePreviewDigest` as `sha256Hex(canonicalJsonStringify({ targetContainer, packageDisclosurePreviewDigest: handoffPackage.disclosurePreviewDigest, issueSetDisclosurePreviewDigest: issueSetRender.disclosurePreviewDigest }))`, binding both handoff package disclosure/excluded items/external design verifications and the target container + rendered SDLC issue set.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-36] `previewEpicExport` computes a deterministic composite `disclosurePreviewDigest` as `sha256Hex(canonicalJsonStringify({ targetContainer, packageDisclosurePreviewDigest: handoffPackage.disclosurePreviewDigest, issueSetDisclosurePreviewDigest: issueSetRender.disclosurePreviewDigest }))`, binding both handoff package disclosure/excluded items/external design verifications and the target container + rendered SDLC issue set.
  Source: spec-review (iteration 0)

- **[AC-42] [HIGH]** Failed requirement: [DESIGN-37] `executeEpicExport` requires `expectedCandidateDigest` and `expectedDisclosurePreviewDigest` to match live preflight. When `operationMode === 'authorized-update'`, it additionally requires non-empty `updateRationale`, matching `expectedConflictPreviewDigest`, and explicit `acknowledgeExternalConflicts: true` before updating any `CONFLICTED` issue. When resuming a partial export after prerequisite issue numbers were newly mapped, the operator re-runs `previewEpicExport` to bind the updated `expectedDisclosurePreviewDigest` reflecting downstream rendered issue bodies. Any preflight or binding failure records a `blocked` `EpicExportRun` (capturing exact candidate, target, actor, and blockers) and exits with zero GitHub mutations.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-37] `executeEpicExport` requires `expectedCandidateDigest` and `expectedDisclosurePreviewDigest` to match live preflight. When `operationMode === 'authorized-update'`, it additionally requires non-empty `updateRationale`, matching `expectedConflictPreviewDigest`, and explicit `acknowledgeExternalConflicts: true` before updating any `CONFLICTED` issue. When resuming a partial export after prerequisite issue numbers were newly mapped, the operator re-runs `previewEpicExport` to bind the updated `expectedDisclosurePreviewDigest` reflecting downstream rendered issue bodies. Any preflight or binding failure records a `blocked` `EpicExportRun` (capturing exact candidate, target, actor, and blockers) and exits with zero GitHub mutations.
  Source: spec-review (iteration 0)

- **[AC-43] [HIGH]** Failed requirement: [DESIGN-38] Decision 4: Dependency-Ordered Execution, Prerequisite Gate & Provenance-Safe Partial Recovery
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-38] Decision 4: Dependency-Ordered Execution, Prerequisite Gate & Provenance-Safe Partial Recovery
  Source: spec-review (iteration 0)

- **[AC-44] [HIGH]** Failed requirement: [DESIGN-39] During `executeEpicExport` (held under `withBaselineLock` and per-story `withBacklogExportLock`):
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-39] During `executeEpicExport` (held under `withBaselineLock` and per-story `withBacklogExportLock`):
  Source: spec-review (iteration 0)

- **[AC-45] [HIGH]** Failed requirement: [DESIGN-40] **Order**: Implementation stories in topological `executionOrder`, followed by `finalIntegrationStory` (which depends on `terminalPrerequisiteStoryIds`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-40] **Order**: Implementation stories in topological `executionOrder`, followed by `finalIntegrationStory` (which depends on `terminalPrerequisiteStoryIds`).
  Source: spec-review (iteration 0)

- **[AC-46] [HIGH]** Failed requirement: [DESIGN-41] **Strict Prerequisite Gate**: Before exporting story `S`, verify every prerequisite `P` has a persisted mapping in `(provider, targetContainer)`. If any `P` is unmapped (e.g., failed earlier in the run), `S` is immediately recorded as `blocked-unmapped-prereq` with zero GitHub calls.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-41] **Strict Prerequisite Gate**: Before exporting story `S`, verify every prerequisite `P` has a persisted mapping in `(provider, targetContainer)`. If any `P` is unmapped (e.g., failed earlier in the run), `S` is immediately recorded as `blocked-unmapped-prereq` with zero GitHub calls.
  Source: spec-review (iteration 0)

- **[AC-47] [HIGH]** Failed requirement: [DESIGN-42] **Provenance-Verified Remote Marker Reconciliation**: When no local mapping exists, call `gateway.findWorkItemByMarker` before `createWorkItem`. If a remote issue is found, verify remote body integrity before treating it as clean (never conflating observed remote state with originally exported state):
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-42] **Provenance-Verified Remote Marker Reconciliation**: When no local mapping exists, call `gateway.findWorkItemByMarker` before `createWorkItem`. If a remote issue is found, verify remote body integrity before treating it as clean (never conflating observed remote state with originally exported state):
  Source: spec-review (iteration 0)

- **[AC-48] [HIGH]** Failed requirement: [DESIGN-43] Strip the `<!-- solutions-studio-provenance:start ... solutions-studio-provenance:end -->` HTML comment from the remote issue's `body` to obtain `bodyWithoutProvenance`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-43] Strip the `<!-- solutions-studio-provenance:start ... solutions-studio-provenance:end -->` HTML comment from the remote issue's `body` to obtain `bodyWithoutProvenance`.
  Source: spec-review (iteration 0)

- **[AC-49] [HIGH]** Failed requirement: [DESIGN-44] Recompute `observedRenderedDigest = computeRenderedSdlcIssueDigest({ rendererVersion: parsedProvenance.rendererVersion ?? SDLC_ISSUE_RENDERER_VERSION, storyId: parsedProvenance.storyId, targetContainer: parsedProvenance.targetContainer, title: remoteSnapshot.title, canonicalBodyWithoutHash: bodyWithoutProvenance })`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-44] Recompute `observedRenderedDigest = computeRenderedSdlcIssueDigest({ rendererVersion: parsedProvenance.rendererVersion ?? SDLC_ISSUE_RENDERER_VERSION, storyId: parsedProvenance.storyId, targetContainer: parsedProvenance.targetContainer, title: remoteSnapshot.title, canonicalBodyWithoutHash: bodyWithoutProvenance })`.
  Source: spec-review (iteration 0)

- **[AC-50] [HIGH]** Failed requirement: [DESIGN-45] **If `parsedProvenance` is missing/unparseable OR `observedRenderedDigest !== parsedProvenance.renderedContentHash`**: The remote issue was externally edited (or corrupted) after creation (e.g., between a lost-ack `POST` and retry). Persist the reconciled mapping with `epicExportLineage.renderedContentHash = parsedProvenance?.renderedContentHash ?? ''` and `epicExportLineage.remoteContentSha256 = undefined` (never storing the observed edited body hash as a clean exported baseline), classify the item as `CONFLICTED` (`EXTERNAL_ISSUE_EDITED`), and record `skipped-conflicted` unless `operationMode === 'authorized-update'` AND `acknowledgeExternalConflicts === true`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-45] **If `parsedProvenance` is missing/unparseable OR `observedRenderedDigest !== parsedProvenance.renderedContentHash`**: The remote issue was externally edited (or corrupted) after creation (e.g., between a lost-ack `POST` and retry). Persist the reconciled mapping with `epicExportLineage.renderedContentHash = parsedProvenance?.renderedContentHash ?? ''` and `epicExportLineage.remoteContentSha256 = undefined` (never storing the observed edited body hash as a clean exported baseline), classify the item as `CONFLICTED` (`EXTERNAL_ISSUE_EDITED`), and record `skipped-conflicted` unless `operationMode === 'authorized-update'` AND `acknowledgeExternalConflicts === true`.
  Source: spec-review (iteration 0)

- **[AC-51] [HIGH]** Failed requirement: [DESIGN-46] **If `parsedProvenance` is valid AND `observedRenderedDigest === parsedProvenance.renderedContentHash`**: The observed remote body matches its exported provenance; persist `epicExportLineage.remoteContentSha256 = remoteSnapshot.remoteContentSha256` and `epicExportLineage.renderedContentHash = parsedProvenance.renderedContentHash`, then evaluate whether it is `reconciled`/`unchanged` or `skipped-stale` (or updated under `authorized-update`).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-46] **If `parsedProvenance` is valid AND `observedRenderedDigest === parsedProvenance.renderedContentHash`**: The observed remote body matches its exported provenance; persist `epicExportLineage.remoteContentSha256 = remoteSnapshot.remoteContentSha256` and `epicExportLineage.renderedContentHash = parsedProvenance.renderedContentHash`, then evaluate whether it is `reconciled`/`unchanged` or `skipped-stale` (or updated under `authorized-update`).
  Source: spec-review (iteration 0)

- **[AC-52] [HIGH]** Failed requirement: [DESIGN-47] **Executable SDLC Rendering**: Render each story via `renderSdlcGitHubIssue(..., { mode: 'executable' })` with real mapped prerequisite issue numbers (`#N`), guaranteeing parser validation and zero placeholder dependencies.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-47] **Executable SDLC Rendering**: Render each story via `renderSdlcGitHubIssue(..., { mode: 'executable' })` with real mapped prerequisite issue numbers (`#N`), guaranteeing parser validation and zero placeholder dependencies.
  Source: spec-review (iteration 0)

- **[AC-53] [HIGH]** Failed requirement: [DESIGN-48] **Immutability by Default**: Existing `CURRENT` mappings with matching `renderedContentHash` produce `unchanged` (0 provider writes). Existing `STALE`/`IMPACTED` mappings produce `skipped-stale` unless `operationMode === 'authorized-update'`. Existing `CONFLICTED` mappings produce `skipped-conflicted` unless `operationMode === 'authorized-update'` AND `acknowledgeExternalConflicts === true`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-48] **Immutability by Default**: Existing `CURRENT` mappings with matching `renderedContentHash` produce `unchanged` (0 provider writes). Existing `STALE`/`IMPACTED` mappings produce `skipped-stale` unless `operationMode === 'authorized-update'`. Existing `CONFLICTED` mappings produce `skipped-conflicted` unless `operationMode === 'authorized-update'` AND `acknowledgeExternalConflicts === true`.
  Source: spec-review (iteration 0)

- **[AC-54] [HIGH]** Failed requirement: [DESIGN-49] **Ambiguous Provider Response Recovery**: In `GitHubIssuesBacklogExportAdapter.createWorkItem`, 5xx/network errors on `POST` are never blindly retried; instead, the adapter calls `findWorkItemByMarker` to detect whether GitHub committed the issue before the failure. If still unconfirmed, the story is marked `failed` (`retryable: true`), its dependents are marked `blocked-unmapped-prereq`, and the persisted `EpicExportRun` records `status: 'partial'` and `allRequiredMappingsVerified: false` so the operator can inspect and resume safely.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-49] **Ambiguous Provider Response Recovery**: In `GitHubIssuesBacklogExportAdapter.createWorkItem`, 5xx/network errors on `POST` are never blindly retried; instead, the adapter calls `findWorkItemByMarker` to detect whether GitHub committed the issue before the failure. If still unconfirmed, the story is marked `failed` (`retryable: true`), its dependents are marked `blocked-unmapped-prereq`, and the persisted `EpicExportRun` records `status: 'partial'` and `allRequiredMappingsVerified: false` so the operator can inspect and resume safely.
  Source: spec-review (iteration 0)

- **[AC-55] [HIGH]** Failed requirement: [DESIGN-50] Decision 5: First-Class `CONFLICTED` Classification & Extended Staleness Causes
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-50] Decision 5: First-Class `CONFLICTED` Classification & Extended Staleness Causes
  Source: spec-review (iteration 0)

- **[AC-56] [HIGH]** Failed requirement: [DESIGN-51] In `packages/domain/src/backlog/ExportStaleness.ts`:
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-51] In `packages/domain/src/backlog/ExportStaleness.ts`:
  Source: spec-review (iteration 0)

- **[AC-57] [HIGH]** Failed requirement: [DESIGN-52] Extend `ExportStalenessClassification` with `'CONFLICTED'` and add `conflictedCount` (default `0` in DTOs) to `BaselineExportStalenessReport`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-52] Extend `ExportStalenessClassification` with `'CONFLICTED'` and add `conflictedCount` (default `0` in DTOs) to `BaselineExportStalenessReport`.
  Source: spec-review (iteration 0)

- **[AC-58] [HIGH]** Failed requirement: [DESIGN-53] Add explicit `StalenessCauseCategory` values: `CANDIDATE_SUPERSEDED`, `ARCHITECTURE_POLICY_CHANGED`, `ARCHITECTURE_FOUNDATION_CHANGED`, `GREENFIELD_SEED_EVIDENCE_CHANGED`, `DESIGN_REVISION_CHANGED`, `EXTERNAL_ISSUE_EDITED`, `EXTERNAL_ISSUE_MISSING`, and `EXTERNAL_ISSUE_CLOSED`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-53] Add explicit `StalenessCauseCategory` values: `CANDIDATE_SUPERSEDED`, `ARCHITECTURE_POLICY_CHANGED`, `ARCHITECTURE_FOUNDATION_CHANGED`, `GREENFIELD_SEED_EVIDENCE_CHANGED`, `DESIGN_REVISION_CHANGED`, `EXTERNAL_ISSUE_EDITED`, `EXTERNAL_ISSUE_MISSING`, and `EXTERNAL_ISSUE_CLOSED`.
  Source: spec-review (iteration 0)

- **[AC-59] [HIGH]** Failed requirement: [DESIGN-54] Emit `BASELINE_SUPERSEDED` when `mapping.baselineId !== baseline.id`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-54] Emit `BASELINE_SUPERSEDED` when `mapping.baselineId !== baseline.id`.
  Source: spec-review (iteration 0)

- **[AC-60] [HIGH]** Failed requirement: [DESIGN-55] Emit `GREENFIELD_SEED_EVIDENCE_CHANGED` when `epicContext.seedEvidenceId` or `epicContext.seedEvidenceDigest` differs from `mapping.epicExportLineage?.seedEvidenceId` or `mapping.epicExportLineage?.seedEvidenceDigest` (or when seed evidence presence changes).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-55] Emit `GREENFIELD_SEED_EVIDENCE_CHANGED` when `epicContext.seedEvidenceId` or `epicContext.seedEvidenceDigest` differs from `mapping.epicExportLineage?.seedEvidenceId` or `mapping.epicExportLineage?.seedEvidenceDigest` (or when seed evidence presence changes).
  Source: spec-review (iteration 0)

- **[AC-61] [HIGH]** Failed requirement: [DESIGN-56] Compare v4 `renderedContentHash` directly when `epicContext` provides expected rendered hashes (from `renderSdlcGitHubIssue` in preview mode).
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-56] Compare v4 `renderedContentHash` directly when `epicContext` provides expected rendered hashes (from `renderSdlcGitHubIssue` in preview mode).
  Source: spec-review (iteration 0)

- **[AC-62] [HIGH]** Failed requirement: [DESIGN-57] Propagate both `STALE` and `CONFLICTED` downstream through the dependency DAG as `IMPACTED`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-57] Propagate both `STALE` and `CONFLICTED` downstream through the dependency DAG as `IMPACTED`.
  Source: spec-review (iteration 0)

- **[AC-63] [HIGH]** Failed requirement: [DESIGN-58] Decision 6: Durable `EpicExportRun` Audit Trail & Batch-Eligibility Gate
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-58] Decision 6: Durable `EpicExportRun` Audit Trail & Batch-Eligibility Gate
  Source: spec-review (iteration 0)

- **[AC-64] [HIGH]** Failed requirement: [DESIGN-59] Persist an append-only `EpicExportRun` record in `epic_export_runs` (migration `036`) and filesystem storage (with backup/restore support). Every run—including preflight-blocked, partial, failed, and completed runs—records exact `candidateId`, `candidateVersion`, `candidateDigest`, `handoffPackageDigest`, `disclosurePreviewDigest`, `targetRepositoryId`, `targetContainer`, `targetCommitSha`, `seedEvidenceId?`, `seedEvidenceDigest?`, `authorizedBy`, `authorizedAt`, per-story outcomes, blockers, and `allRequiredMappingsVerified`.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-59] Persist an append-only `EpicExportRun` record in `epic_export_runs` (migration `036`) and filesystem storage (with backup/restore support). Every run—including preflight-blocked, partial, failed, and completed runs—records exact `candidateId`, `candidateVersion`, `candidateDigest`, `handoffPackageDigest`, `disclosurePreviewDigest`, `targetRepositoryId`, `targetContainer`, `targetCommitSha`, `seedEvidenceId?`, `seedEvidenceDigest?`, `authorizedBy`, `authorizedAt`, per-story outcomes, blockers, and `allRequiredMappingsVerified`.
  Source: spec-review (iteration 0)

- **[AC-65] [HIGH]** Failed requirement: [DESIGN-60] `allRequiredMappingsVerified` is `true` **if and only if** every required implementation story AND the `finalIntegrationStory` have verified, current, non-conflicted mappings in the single target repository.
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-60] `allRequiredMappingsVerified` is `true` **if and only if** every required implementation story AND the `finalIntegrationStory` have verified, current, non-conflicted mappings in the single target repository.
  Source: spec-review (iteration 0)

- **[AC-66] [HIGH]** Failed requirement: [DESIGN-61] ---
  Evidence: Requirement was omitted from review disposition (Source: design.md)
  Required Fix: Implement requirement to satisfy: [DESIGN-61] ---
  Source: spec-review (iteration 0)

- **[F-945c4110] [LOW]** If a corrupted remote issue is reconciled with missing parsedProvenance.renderedContentHash, passing an empty string to top-level exportContentHash would throw InvalidBacklogMappingError instead of persisting the reconciled CONFLICTED mapping.
  Evidence: Design Decision 4 states that when findWorkItemByMarker reconciles a remote issue with missing/unparseable parsedProvenance, it persists the mapping with epicExportLineage.renderedContentHash = parsedProvenance?.renderedContentHash ?? ''. However, createBacklogExportMapping in packages/domain/src/backlog/BacklogExportMapping.ts (lines 139-146) requires top-level exportContentHash to match /^[a-f0-9]{64}$/i.
  Required Fix: During implementation, ensure top-level exportContentHash uses a deterministic 64-char hex sentinel hash (e.g., sha256Hex('unverified-remote-provenance:' + externalWorkItemId)) whenever parsedProvenance.renderedContentHash is absent or invalid, while keeping epicExportLineage.renderedContentHash empty/unverified and epicExportLineage.remoteContentSha256 undefined so staleness always flags CONFLICTED.
  Source: spec-review (iteration 0)

- **[F-95b115a1] [LOW]** Non-blocking path clarification for implementers.
  Evidence: Plan Phase 4.3 references FakeBacklogExportGateway.ts and GitHubHttpStubServer.ts without full paths; in the repository they live at apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts and apps/orchestrator/test/support/GitHubHttpStubServer.ts.
  Required Fix: Use the verified paths apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts and apps/orchestrator/test/support/GitHubHttpStubServer.ts during Phase 4 implementation.
  Source: spec-review (iteration 0)

```

Deterministic validation evidence:

```
Validation result: passed (fingerprint: e03eecf9bf1f)
```



Complete branch diff against base:

```diff
diff --git a/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts b/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts
index f1bf81e..ad3e651 100644
--- a/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts
+++ b/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts
@@ -43,9 +43,33 @@ export interface ExportWorkItemParams {
 export interface ExportWorkItemResult {
   readonly externalWorkItemId: string;
   readonly externalUrl?: string;
+  readonly title?: string;
+  readonly body?: string;
+  readonly remoteContentSha256?: string;
   readonly metadata?: Readonly<Record<string, unknown>>;
 }
 
+export interface RemoteWorkItemSnapshot {
+  readonly externalWorkItemId: string;
+  readonly externalUrl?: string;
+  readonly state: 'open' | 'closed';
+  readonly title: string;
+  readonly body: string;
+  readonly remoteContentSha256: string;
+  readonly parsedProvenance?: Readonly<Record<string, unknown>>;
+}
+
+export interface TargetPermissionCheckResult {
+  readonly permitted: boolean;
+  readonly reason?: string;
+  readonly blockerCode?:
+    | 'EXPORT_CREDENTIALS_UNCONFIGURED'
+    | 'REAL_MUTATION_FORBIDDEN'
+    | 'TARGET_PERMISSION_DENIED';
+  readonly repositorySlug: string;
+  readonly permissions?: Readonly<Record<string, boolean>>;
+}
+
 export interface BacklogHealthReport {
   readonly status: 'healthy' | 'unhealthy' | 'degraded' | 'unconfigured';
   readonly provider?: string;
@@ -69,5 +93,21 @@ export interface IBacklogExportGateway {
     params: ExportWorkItemParams & { readonly existingMapping: BacklogExportMapping }
   ): Promise<ExportWorkItemResult>;
   findWorkItem?(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined>;
+  getWorkItem?(params: {
+    readonly targetContainer: string;
+    readonly externalWorkItemId: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined>;
+  findWorkItemByMarker?(params: {
+    readonly targetContainer: string;
+    readonly exportMarker: string;
+    readonly storyId?: string;
+    readonly baselineId?: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined>;
+  verifyTargetPermissions?(params: {
+    readonly targetContainer: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<TargetPermissionCheckResult>;
   checkHealth?(): Promise<BacklogHealthReport>;
 }
diff --git a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
index d991778..5fbc768 100644
--- a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
+++ b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
@@ -244,8 +244,30 @@ export function matchesStoryContentHash(params: {
     readonly externalWorkItemId?: string;
     readonly title?: string;
   }[];
+  readonly expectedV4RenderedContentHash?: string;
+  readonly storyContentHash?: string;
 }): boolean {
   const version = params.mappingHashVersion ?? 1;
+  if (version === 4) {
+    if (params.expectedV4RenderedContentHash) {
+      return (
+        params.expectedV4RenderedContentHash.toLowerCase() === params.mappingHash.toLowerCase()
+      );
+    }
+    if (params.storyContentHash && params.currentStory.normativeContentHash) {
+      return (
+        params.storyContentHash.toLowerCase() ===
+        params.currentStory.normativeContentHash.toLowerCase()
+      );
+    }
+    if (params.currentStory.normativeContentHash) {
+      return (
+        params.currentStory.normativeContentHash.toLowerCase() ===
+        params.mappingHash.toLowerCase()
+      );
+    }
+    return true;
+  }
   if (version === 3) {
     const v3Hash = computeStoryContentHash(
       {
diff --git a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
index bda4e77..7df9e25 100644
--- a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
@@ -21,6 +21,8 @@ import type {
   EpicDesignBriefRevisionId,
   EpicHandoffPackageId,
   EpicHandoffPackageRecord,
+  EpicExportRun,
+  EpicExportRunId,
   EpicSharedSolutionDesignRevision,
   EpicSharedSolutionDesignRevisionId,
   EpicVisualIntentContractRevision,
@@ -556,4 +558,16 @@ export interface IEpicCompilationRepository {
     candidateId: EpicCompilationCandidateId,
     productId: ProductId
   ): Promise<number>;
+
+  saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun>;
+
+  getEpicExportRun(
+    runId: EpicExportRunId,
+    productId: ProductId
+  ): Promise<EpicExportRun | undefined>;
+
+  listEpicExportRuns(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicExportRun[]>;
 }
diff --git a/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts b/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts
index 128ba0b..5204572 100644
--- a/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts
@@ -1,10 +1,27 @@
 import {
+  buildStableExportMarker,
+  canonicalJsonStringify,
+  computeConflictPreviewDigest,
+  computeRenderedSdlcIssueDigest,
+  createEpicCompilationCandidateId,
   createRequirementsBaselineId,
   createRequirementRevisionId,
   createPolicyConstraintRevisionId,
   evaluateExportStaleness,
+  formatExternalDesignLocatorRef,
+  renderSdlcGitHubIssue,
+  SDLC_ISSUE_RENDERER_VERSION,
+  sha256Hex,
+  stripSdlcProvenanceComment,
   type AuthenticatedActor,
+  type EpicStalenessEvaluationContext,
   type InitiativeScope,
+  type ProductId,
+  type RemoteIssueStalenessState,
+  type SdlcArchitectureContextInput,
+  type SdlcEmbeddedContractInput,
+  type SdlcGitHubIssueContext,
+  type SdlcVisualContextInput,
   type Story,
   type BacklogExportMapping,
   type RequirementRevision,
@@ -13,18 +30,29 @@ import {
 } from '@solutions-studio/domain';
 import type { BaselineExportStalenessReportDto } from '@solutions-studio/contracts';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
 import type { IAuthorizationPolicy } from '../ports/identity/IAuthorizationPolicy.js';
+import type { IBacklogExportGateway } from '../ports/backlog/IBacklogExportGateway.js';
 import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
 import type { ISemanticImpactAdvisor } from '../ports/backlog/ISemanticImpactAdvisor.js';
 import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
 import { mapStoryRecordToDomainStory } from './storyMappers.js';
+import {
+  buildLiveCandidateDigestManifest,
+  loadLiveEpicAcceptanceInputs
+} from './epic-compilation/resolveAcceptanceContractLiveState.js';
 import {
   computeStoryContentHash,
   matchesStoryContentHash
 } from '../ports/backlog/computeStoryContentHash.js';
 import { type ITelemetryRegistry, TelemetryProvider } from '../ports/observability/index.js';
 
+export type StalenessGatewayResolver =
+  | IBacklogExportGateway
+  | ((providerId: string) => IBacklogExportGateway);
+
 export interface EvaluateExportStalenessInput {
   readonly baselineId: string;
   readonly provider?: string;
@@ -32,6 +60,10 @@ export interface EvaluateExportStalenessInput {
   readonly storyIds?: readonly string[];
   readonly actor?: AuthenticatedActor;
   readonly scope?: InitiativeScope;
+  readonly candidateId?: string;
+  readonly productId?: ProductId;
+  readonly inspectRemote?: boolean;
+  readonly trackingIssueNumber?: number;
 }
 
 export class EvaluateExportStalenessUseCase {
@@ -41,9 +73,19 @@ export class EvaluateExportStalenessUseCase {
     private readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase,
     private readonly authorizer?: IAuthorizationPolicy,
     private readonly semanticImpactAdvisor?: ISemanticImpactAdvisor,
-    private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default
+    private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
+    private readonly gatewayResolver?: StalenessGatewayResolver
   ) {}
 
+  private resolveGateway(providerId: string): IBacklogExportGateway | undefined {
+    if (!this.gatewayResolver) return undefined;
+    return typeof this.gatewayResolver === 'function'
+      ? this.gatewayResolver(providerId)
+      : this.gatewayResolver;
+  }
+
   async execute(input: EvaluateExportStalenessInput): Promise<BaselineExportStalenessReportDto> {
     if (input.actor && this.authorizer) {
       this.authorizer.authorize(input.actor, 'backlog:export');
@@ -95,6 +137,238 @@ export class EvaluateExportStalenessUseCase {
           return true;
         });
 
+        const mappingByStoryId = new Map<string, BacklogExportMapping>();
+        for (const m of relevantMappings) {
+          mappingByStoryId.set(m.storyId, m);
+        }
+
+        // Optional epic compilation context for v4 rendered hash, policy/seed/design drift, and finalIntegrationStory
+        let epicContext: EpicStalenessEvaluationContext | undefined;
+        const expectedRenderedContentHashes = new Map<string, string>();
+        if (input.candidateId && this.epicCompilationRepo) {
+          const productId = input.productId ?? input.scope?.productId;
+          if (productId) {
+            const candidate = await this.epicCompilationRepo.getCandidate(
+              createEpicCompilationCandidateId(input.candidateId),
+              productId
+            );
+            if (candidate) {
+              const [live, approvedExcerpts, externalLocators] = await Promise.all([
+                loadLiveEpicAcceptanceInputs({
+                  candidate,
+                  requirementsRepo: this.repository,
+                  epicCompilationRepo: this.epicCompilationRepo,
+                  architecturePolicyRepo: this.architecturePolicyRepo
+                }),
+                this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
+                  candidate.id,
+                  candidate.productId
+                ),
+                this.epicCompilationRepo.listExternalDesignAssetLocators(
+                  candidate.id,
+                  candidate.productId
+                )
+              ]);
+
+              const target = candidate.inputManifest.target;
+              let seedEvidenceId: string | undefined;
+              let seedEvidenceDigest: string | undefined;
+              if (
+                target.mode === 'registered-execution' &&
+                target.architectureOrigin === 'greenfield-seeded'
+              ) {
+                const latestSeed = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+                  candidateId: candidate.id,
+                  productId: candidate.productId,
+                  repositoryId: target.repositoryId
+                });
+                seedEvidenceId = latestSeed?.id ?? target.verifiedSeedEvidenceRef?.seedEvidenceId;
+                seedEvidenceDigest =
+                  latestSeed?.seedEvidenceDigest ??
+                  target.verifiedSeedEvidenceRef?.seedEvidenceDigest;
+              }
+
+              const finalStory = live.latestAcceptanceContract?.finalIntegrationStory;
+              if (finalStory?.story && !allStories.some((s) => s.id === finalStory.story.id)) {
+                allStories.push({
+                  ...finalStory.story,
+                  dependencies: [...finalStory.terminalPrerequisiteStoryIds]
+                });
+              }
+
+              const targetContainer =
+                input.targetContainer ??
+                (target.mode === 'registered-execution'
+                  ? target.repositorySlug
+                  : target.prospectiveRepositorySlug);
+              const targetCommitSha =
+                target.mode === 'registered-execution' ? target.commitSha : undefined;
+
+              const policy = live.architecturePolicy;
+              const foundation = live.architectureFoundation;
+              const architectureContext: SdlcArchitectureContextInput | undefined =
+                policy || foundation
+                  ? {
+                      policyId: policy?.policyId,
+                      policyRevisionId: policy?.id,
+                      policyRevisionNumber: policy?.revisionNumber,
+                      policyProfileKind: policy?.profileKind,
+                      policyDigest: policy?.policyDigest,
+                      effectivePolicyDigest: live.effectivePolicyDigest,
+                      architectureFoundationRevisionId: foundation?.id,
+                      architectureFoundationContentDigest: foundation?.foundationContentDigest,
+                      modelingProfile: foundation?.modelingProfile,
+                      dependencyDirectionSummary: policy?.specification.dependencyDirection.summary,
+                      allowedDirections: policy?.specification.dependencyDirection.allowedDirections,
+                      forbiddenDirections: policy?.specification.dependencyDirection.forbiddenDirections,
+                      domainPuritySummary: policy?.specification.domainPurity.summary,
+                      testObligationsSummary:
+                        policy?.specification.testAndValidationObligations.summary,
+                      boundaryVerificationRequired:
+                        policy?.specification.testAndValidationObligations
+                          .boundaryVerificationRequired,
+                      requiredChecks:
+                        policy?.specification.testAndValidationObligations.requiredChecks,
+                      appliedExceptions: live.activePolicyExceptions.map((ex) => ({
+                        exceptionId: ex.id,
+                        exceptionDigest: ex.exceptionDigest,
+                        status: ex.status,
+                        ruleKeys: ex.overrides.map((o) => o.ruleKey),
+                        rationale: ex.rationale,
+                        expiresAt: ex.expiresAt
+                      })),
+                      relevantAdrs: foundation?.adrDrafts.map((adr) => ({
+                        adrKey: adr.adrKey,
+                        title: adr.title,
+                        decision: adr.decision,
+                        consequences: adr.consequences.join('; ')
+                      })),
+                      brownfieldPreservationRules:
+                        foundation?.brownfieldDelta?.observedConventions.map(
+                          (c) => `${c.conventionKey}: ${c.summary}`
+                        )
+                    }
+                  : undefined;
+
+              const sharedContracts: readonly SdlcEmbeddedContractInput[] = (
+                live.sharedSolutionDesign?.integrationContracts ?? []
+              ).map((ic) => ({
+                contractKey: ic.contractKey,
+                kind: ic.kind,
+                normativeText: ic.contractSummary,
+                versioningRule: ic.versioningAndCompatibilityRule
+              }));
+
+              const visualContext: SdlcVisualContextInput | undefined = live.visualIntentContract
+                ? {
+                    visualIntentContractRevisionId: live.visualIntentContract.id,
+                    visualIntentContractDigest: live.visualIntentContract.contractContentDigest,
+                    productDesignSystemRevisionId:
+                      live.visualIntentContract.pinnedInputs.productDesignSystem?.revisionId,
+                    productDesignSystemDigest: live.productDesignSystemDigest,
+                    initiativeDesignPackageRevisionId:
+                      live.visualIntentContract.pinnedInputs.initiativeDesignPackage?.revisionId,
+                    initiativeDesignPackageDigest: live.initiativeDesignPackageDigest
+                  }
+                : undefined;
+
+              const candidateDigestResult = live.latestAcceptanceContract
+                ? buildLiveCandidateDigestManifest({
+                    live,
+                    acceptanceContract: live.latestAcceptanceContract
+                  })
+                : undefined;
+              const candidateDigest =
+                candidateDigestResult?.candidateDigest ?? candidate.candidateDigest ?? '';
+
+              const storiesById = new Map(allStories.map((s) => [s.id, s]));
+              for (const story of allStories) {
+                const isFinal = finalStory?.story.id === story.id;
+                const prereqIds = isFinal
+                  ? finalStory.terminalPrerequisiteStoryIds
+                  : (story.dependencies ?? []);
+                const prerequisites = prereqIds.map((prereqId) => {
+                  const mapped = mappingByStoryId.get(prereqId);
+                  const prereqStory = storiesById.get(prereqId);
+                  return {
+                    storyId: prereqId,
+                    externalWorkItemId: mapped?.externalWorkItemId,
+                    externalContainer: mapped?.externalContainer,
+                    title: prereqStory?.title
+                  };
+                });
+                const storyContentHash =
+                  story.normativeContentHash ?? sha256Hex(canonicalJsonStringify(story));
+                const sdlcContext: SdlcGitHubIssueContext = {
+                  targetMode: target.mode,
+                  targetCommitSha,
+                  seedEvidenceId,
+                  seedEvidenceDigest,
+                  exportMarker: buildStableExportMarker({
+                    productId: candidate.productId,
+                    initiativeId: candidate.initiativeId,
+                    storyId: story.id
+                  }),
+                  productId: candidate.productId,
+                  initiativeId: candidate.initiativeId,
+                  candidateId: candidate.id,
+                  candidateVersion: candidate.candidateVersion,
+                  candidateDigest,
+                  trackingIssueNumber: input.trackingIssueNumber,
+                  isFinalIntegrationStory: isFinal,
+                  excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
+                  architectureContext,
+                  sharedContracts,
+                  visualContext,
+                  approvedSourceExcerpts: approvedExcerpts
+                };
+                try {
+                  const rendered = renderSdlcGitHubIssue(
+                    {
+                      targetContainer,
+                      story,
+                      baseline,
+                      requirements: live.requirementRevisions,
+                      policyConstraints: authorityBundle.policyConstraints,
+                      engineeringDecisions,
+                      prerequisites,
+                      storyContentHash,
+                      sdlcContext
+                    },
+                    { mode: 'preview', targetContainer }
+                  );
+                  expectedRenderedContentHashes.set(story.id, rendered.renderedContentHash);
+                } catch {
+                  // Preview mode should not throw; fallback if unexpected
+                }
+              }
+
+              epicContext = {
+                candidateId: candidate.id,
+                candidateVersion: candidate.candidateVersion,
+                candidateDigest,
+                targetCommitSha,
+                seedEvidenceId,
+                seedEvidenceDigest,
+                policyRevisionId: policy?.id,
+                effectivePolicyDigest: live.effectivePolicyDigest,
+                architectureFoundationRevisionId: foundation?.id,
+                architectureFoundationContentDigest: foundation?.foundationContentDigest,
+                visualIntentContractRevisionId: live.visualIntentContract?.id,
+                visualIntentContractDigest: live.visualIntentContract?.contractContentDigest,
+                designAssets: externalLocators.map((loc) => ({
+                  designArtifactId: loc.designArtifactId,
+                  designRevisionId: loc.designRevisionId,
+                  assetRelativePath: loc.assetRelativePath,
+                  contentHash: loc.expectedContentHash,
+                  locatorRef: formatExternalDesignLocatorRef(loc.target)
+                })),
+                expectedRenderedContentHashes
+              };
+            }
+          }
+        }
+
         const reqRevisionCache = new Map<string, RequirementRevision>();
         for (const req of authorityBundle.requirements) {
           reqRevisionCache.set(req.id, req);
@@ -137,9 +411,53 @@ export class EvaluateExportStalenessUseCase {
           scope: input.scope
         });
 
-        const mappingByStoryId = new Map<string, BacklogExportMapping>();
-        for (const m of relevantMappings) {
-          mappingByStoryId.set(m.storyId, m);
+        // Optional remote inspection (fail-closed on non-404 errors)
+        const remoteIssueStates = new Map<string, RemoteIssueStalenessState>();
+        if (input.inspectRemote) {
+          const gateway = this.resolveGateway(input.provider ?? 'github-issues');
+          if (gateway?.getWorkItem) {
+            for (const m of relevantMappings) {
+              const snapshot = await gateway.getWorkItem({
+                targetContainer: m.externalContainer,
+                externalWorkItemId: m.externalWorkItemId
+              });
+              if (!snapshot) {
+                remoteIssueStates.set(m.storyId, {
+                  exists: false,
+                  state: 'missing'
+                });
+              } else {
+                const parsedProv = snapshot.parsedProvenance;
+                const parsedRenderedHash =
+                  typeof parsedProv?.renderedContentHash === 'string'
+                    ? parsedProv.renderedContentHash
+                    : undefined;
+                let observedRenderedHash: string | undefined;
+                let provenanceValid = false;
+                if (parsedProv && parsedRenderedHash) {
+                  const bodyWithoutProv = stripSdlcProvenanceComment(snapshot.body);
+                  observedRenderedHash = computeRenderedSdlcIssueDigest({
+                    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
+                    storyId: String(parsedProv.storyId ?? m.storyId),
+                    targetContainer: String(parsedProv.targetContainer ?? m.externalContainer),
+                    title: snapshot.title,
+                    canonicalBodyWithoutHash: bodyWithoutProv
+                  });
+                  provenanceValid = observedRenderedHash === parsedRenderedHash;
+                }
+                remoteIssueStates.set(m.storyId, {
+                  exists: true,
+                  state: snapshot.state,
+                  title: snapshot.title,
+                  body: snapshot.body,
+                  remoteContentSha256: snapshot.remoteContentSha256,
+                  parsedRenderedContentHash: parsedRenderedHash,
+                  observedRenderedContentHash: observedRenderedHash,
+                  provenanceValid
+                });
+              }
+            }
+          }
         }
 
         const lookupRequirementRevision = (revId: string) => {
@@ -194,7 +512,9 @@ export class EvaluateExportStalenessUseCase {
             mappingBaselineId: mapping.baselineId,
             currentBaselineId: baseline.id,
             engineeringDecisionIds,
-            prerequisites
+            prerequisites,
+            expectedV4RenderedContentHash: expectedRenderedContentHashes.get(story.id),
+            storyContentHash: mapping.epicExportLineage?.storyContentHash
           });
         };
 
@@ -222,9 +542,20 @@ export class EvaluateExportStalenessUseCase {
           computeStoryHash,
           matchesStoryHash,
           advisorySemanticImpacts,
-          targetStoryIds: input.storyIds
+          targetStoryIds: input.storyIds,
+          epicContext,
+          remoteIssueStates: input.inspectRemote ? remoteIssueStates : undefined
         });
 
+        const conflictPreviewDigest = computeConflictPreviewDigest(
+          report.stories.map((s) => ({
+            storyId: s.storyId,
+            classification: s.classification,
+            causes: s.causes,
+            externalWorkItemId: s.exportedLineage?.externalWorkItemId
+          }))
+        );
+
         this.telemetryRegistry.setGauge(
           'solutions_studio_export_staleness_count',
           report.currentCount,
@@ -253,6 +584,8 @@ export class EvaluateExportStalenessUseCase {
           staleCount: report.staleCount,
           impactedCount: report.impactedCount,
           unexportedCount: report.unexportedCount,
+          conflictedCount: report.conflictedCount,
+          conflictPreviewDigest,
           stories: report.stories.map((s) => ({
             storyId: s.storyId,
             classification: s.classification,
@@ -275,7 +608,17 @@ export class EvaluateExportStalenessUseCase {
                     : undefined,
                   exportedAt: s.exportedLineage.exportedAt,
                   externalWorkItemId: s.exportedLineage.externalWorkItemId,
-                  externalUrl: s.exportedLineage.externalUrl
+                  externalUrl: s.exportedLineage.externalUrl,
+                  ...(s.exportedLineage.epicExportLineage !== undefined
+                    ? {
+                        epicExportLineage: {
+                          ...s.exportedLineage.epicExportLineage,
+                          designAssetRefs: s.exportedLineage.epicExportLineage.designAssetRefs
+                            ? [...s.exportedLineage.epicExportLineage.designAssetRefs]
+                            : undefined
+                        }
+                      }
+                    : {})
                 }
               : undefined,
             impactedByPrerequisiteStoryIds: [...s.impactedByPrerequisiteStoryIds],
@@ -298,7 +641,17 @@ export class EvaluateExportStalenessUseCase {
                   exportedBy: h.exportedBy,
                   externalWorkItemId: h.externalWorkItemId,
                   externalUrl: h.externalUrl,
-                  updateRationale: h.updateRationale
+                  updateRationale: h.updateRationale,
+                  ...(h.epicExportLineage !== undefined
+                    ? {
+                        epicExportLineage: {
+                          ...h.epicExportLineage,
+                          designAssetRefs: h.epicExportLineage.designAssetRefs
+                            ? [...h.epicExportLineage.designAssetRefs]
+                            : undefined
+                        }
+                      }
+                    : {})
                 }))
               : [],
             advisorySemanticImpact: s.advisorySemanticImpact
diff --git a/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts b/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts
index 1efb8f9..7be942b 100644
--- a/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts
@@ -1,26 +1,66 @@
 import { randomUUID } from 'node:crypto';
 import {
+  buildStableExportMarker,
+  canonicalJsonStringify,
+  computeConflictPreviewDigest,
+  computeRenderedSdlcIssueDigest,
   createRequirementsBaselineId,
   createStoryId,
   createBacklogExportMapping,
   createBacklogExportMappingId,
+  createEpicCompilationCandidateId,
+  createEpicExportRun,
+  createEpicExportRunId,
+  EpicCompilationCandidateNotFoundError,
+  EpicExportAuthorizationMismatchError,
+  EpicExportBlockedError,
+  formatExternalDesignLocatorRef,
+  renderSdlcGitHubIssue,
+  renderSdlcGitHubIssueSet,
+  SDLC_ISSUE_RENDERER_VERSION,
+  sha256Hex,
   StoryNotReadyForExportError,
+  stripSdlcProvenanceComment,
   now,
   type AuthenticatedActor,
+  type EpicCompilationCandidateId,
+  type EpicExportBlocker,
+  type EpicExportBlockerCode,
+  type EpicExportMappingLineage,
+  type EpicExportOperationMode,
+  type EpicExportRun,
+  type EpicExportStoryItemResult,
+  type InitiativeId,
   type InitiativeScope,
+  type ProductId,
+  type SdlcArchitectureContextInput,
+  type SdlcEmbeddedContractInput,
+  type SdlcGitHubIssueRenderInput,
+  type SdlcPrerequisiteInput,
+  type SdlcVisualContextInput,
   type Story,
   type BacklogExportMapping,
   type BacklogExportHistoryEntry
 } from '@solutions-studio/domain';
 import type {
+  BaselineExportStalenessReportDto,
   ExportBacklogResponseDto,
-  ExportStoryItemResultDto
+  ExportStoryItemResultDto,
+  PreviewEpicExportResponseDto
 } from '@solutions-studio/contracts';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
 import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
 import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
+import type { IObjectStore } from '../ports/persistence/IObjectStore.js';
+import type { IExternalArtifactVerifierPort } from '../ports/epic-compilation/IExternalArtifactVerifierPort.js';
 import type { IAuthorizationPolicy } from '../ports/identity/IAuthorizationPolicy.js';
+import type { GetEngineeringHandoffBundleUseCase } from './GetEngineeringHandoffBundleUseCase.js';
+import { assembleEpicHandoffPackage } from './epic-compilation/assembleEpicHandoffPackage.js';
 import { assertCandidateApprovedForExport } from './epic-compilation/assertCandidateApprovedForExport.js';
+import {
+  buildLiveCandidateDigestManifest,
+  loadLiveEpicAcceptanceInputs
+} from './epic-compilation/resolveAcceptanceContractLiveState.js';
 import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
 import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
@@ -61,6 +101,32 @@ export interface ExportBacklogInput {
   readonly scope?: InitiativeScope;
 }
 
+export interface PreviewEpicExportInput {
+  readonly productId: ProductId;
+  readonly initiativeId: InitiativeId;
+  readonly candidateId: EpicCompilationCandidateId | string;
+  readonly targetContainer?: string;
+  readonly trackingIssueNumber?: number;
+  readonly credentials?: { readonly token?: string };
+  readonly actor: AuthenticatedActor;
+}
+
+export interface ExecuteEpicExportInput {
+  readonly productId: ProductId;
+  readonly initiativeId: InitiativeId;
+  readonly candidateId: EpicCompilationCandidateId | string;
+  readonly targetContainer?: string;
+  readonly expectedCandidateDigest: string;
+  readonly expectedDisclosurePreviewDigest: string;
+  readonly operationMode?: EpicExportOperationMode;
+  readonly updateRationale?: string;
+  readonly expectedConflictPreviewDigest?: string;
+  readonly acknowledgeExternalConflicts?: boolean;
+  readonly trackingIssueNumber?: number;
+  readonly credentials?: { readonly token?: string };
+  readonly actor: AuthenticatedActor;
+}
+
 export type BacklogGatewayResolver =
   IBacklogExportGateway | ((providerId: string) => IBacklogExportGateway);
 
@@ -71,6 +137,22 @@ function isRetryableError(error: unknown): boolean {
   return false;
 }
 
+function mapHandoffBlockerCodeToEpicExportCode(code: string): EpicExportBlockerCode {
+  if (code === 'UNSEEDED_GREENFIELD_TARGET') return 'UNSEEDED_GREENFIELD_TARGET';
+  if (code.startsWith('GREENFIELD_SEED')) return 'GREENFIELD_SEED_EVIDENCE_INVALID';
+  if (code.startsWith('ARCHITECTURE_') || code.includes('POLICY')) {
+    return 'ARCHITECTURE_POLICY_BLOCKED';
+  }
+  if (code.startsWith('EXTERNAL_DESIGN') || code.startsWith('VISUAL_')) {
+    return 'DESIGN_ASSET_VERIFICATION_FAILED';
+  }
+  if (code === 'CANDIDATE_APPROVAL_STALE' || code === 'STALE_APPROVAL') {
+    return 'CANDIDATE_APPROVAL_STALE';
+  }
+  if (code.includes('APPROVAL')) return 'CANDIDATE_NOT_APPROVED';
+  return 'HANDOFF_PACKAGE_BLOCKED';
+}
+
 export class ExportBacklogUseCase {
   private readonly evaluateExportStalenessUseCase: EvaluateExportStalenessUseCase;
 
@@ -84,7 +166,12 @@ export class ExportBacklogUseCase {
     evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase,
     private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default,
     private readonly epicCompilationRepo?: IEpicCompilationRepository,
-    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
+    private readonly objectStore?: IObjectStore,
+    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase,
+    private readonly externalArtifactVerifier?: IExternalArtifactVerifierPort,
+    private readonly allowedArtifactRepositories: readonly string[] = [],
+    private readonly allowedArtifactOrigins: readonly string[] = []
   ) {
     this.evaluateExportStalenessUseCase =
       evaluateExportStalenessUseCase ??
@@ -92,7 +179,12 @@ export class ExportBacklogUseCase {
         repository,
         getAuthorityBundleUseCase,
         buildStoryDependencyGraphUseCase,
-        authorizer
+        authorizer,
+        undefined,
+        telemetryRegistry,
+        epicCompilationRepo,
+        architecturePolicyRepo,
+        gatewayResolver
       );
   }
 
@@ -642,4 +734,1276 @@ export class ExportBacklogUseCase {
       input.scope
     );
   }
+
+  private async runEpicExportPreflight(input: {
+    readonly productId: ProductId;
+    readonly initiativeId: InitiativeId;
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly targetContainer?: string;
+    readonly trackingIssueNumber?: number;
+    readonly credentials?: { readonly token?: string };
+    readonly actor: AuthenticatedActor;
+  }) {
+    if (!this.epicCompilationRepo) {
+      throw new Error('epicCompilationRepo is required for epic export');
+    }
+
+    const blockers: EpicExportBlocker[] = [];
+    if (input.actor.actorType !== 'human') {
+      blockers.push({
+        code: 'UNAUTHORIZED_ACTOR',
+        message: 'Authenticated human operator is required to authorize epic export'
+      });
+    }
+
+    const candidate = await this.epicCompilationRepo.getCandidate(
+      input.candidateId,
+      input.productId
+    );
+    if (!candidate || candidate.initiativeId !== input.initiativeId) {
+      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
+    }
+
+    const scope: InitiativeScope = {
+      kind: 'initiative',
+      productId: candidate.productId,
+      initiativeId: candidate.initiativeId
+    };
+
+    const target = candidate.inputManifest.target;
+    const defaultTargetContainer =
+      target.mode === 'registered-execution'
+        ? target.repositorySlug
+        : target.prospectiveRepositorySlug;
+    const targetContainer = input.targetContainer?.trim() || defaultTargetContainer;
+    const targetRepositoryId =
+      target.mode === 'registered-execution' ? target.repositoryId : undefined;
+
+    if (target.mode !== 'registered-execution') {
+      blockers.push({
+        code: 'UNSEEDED_GREENFIELD_TARGET',
+        message:
+          'Greenfield target is not yet seeded and registered; seed repository and pin commit SHA before GitHub export'
+      });
+    } else if (targetContainer !== target.repositorySlug) {
+      blockers.push({
+        code: 'TARGET_REPOSITORY_MISMATCH',
+        message: `Requested target container '${targetContainer}' does not match candidate registered repository '${target.repositorySlug}'`
+      });
+    }
+
+    const gateway = this.resolveGateway('github-issues');
+
+    const [assembled, live, approvedExcerpts, externalLocators, existingMappings] =
+      await Promise.all([
+        assembleEpicHandoffPackage({
+          candidate,
+          requestedPackageKind: 'executable-handoff-package',
+          epicCompilationRepo: this.epicCompilationRepo,
+          requirementsRepo: this.repository,
+          architecturePolicyRepo: this.architecturePolicyRepo,
+          objectStore: this.objectStore,
+          getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
+          externalArtifactVerifier: this.externalArtifactVerifier,
+          allowedArtifactRepositories: this.allowedArtifactRepositories,
+          allowedArtifactOrigins: this.allowedArtifactOrigins
+        }),
+        loadLiveEpicAcceptanceInputs({
+          candidate,
+          requirementsRepo: this.repository,
+          epicCompilationRepo: this.epicCompilationRepo,
+          architecturePolicyRepo: this.architecturePolicyRepo
+        }),
+        this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
+          candidate.id,
+          candidate.productId
+        ),
+        this.epicCompilationRepo.listExternalDesignAssetLocators(
+          candidate.id,
+          candidate.productId
+        ),
+        this.repository.listBacklogExportMappings({
+          scope,
+          provider: gateway.providerId,
+          externalContainer: targetContainer
+        })
+      ]);
+
+    for (const b of assembled.blockers) {
+      blockers.push({
+        code: mapHandoffBlockerCodeToEpicExportCode(b.code),
+        message: b.message,
+        ...(b.refId !== undefined ? { entityId: b.refId } : {})
+      });
+    }
+
+    if (gateway.verifyTargetPermissions) {
+      const perm = await gateway.verifyTargetPermissions({
+        targetContainer,
+        credentials: input.credentials
+      });
+      if (!perm.permitted) {
+        blockers.push({
+          code: perm.blockerCode ?? 'TARGET_PERMISSION_DENIED',
+          message: perm.reason ?? `Export permission denied for '${targetContainer}'`,
+          entityId: targetContainer
+        });
+      }
+    }
+
+    let seedEvidenceId: string | undefined;
+    let seedEvidenceDigest: string | undefined;
+    if (
+      target.mode === 'registered-execution' &&
+      target.architectureOrigin === 'greenfield-seeded'
+    ) {
+      const latestSeed = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+        candidateId: candidate.id,
+        productId: candidate.productId,
+        repositoryId: target.repositoryId
+      });
+      seedEvidenceId = latestSeed?.id ?? target.verifiedSeedEvidenceRef?.seedEvidenceId;
+      seedEvidenceDigest =
+        latestSeed?.seedEvidenceDigest ?? target.verifiedSeedEvidenceRef?.seedEvidenceDigest;
+    }
+
+    const targetCommitSha =
+      target.mode === 'registered-execution'
+        ? target.commitSha
+        : assembled.manifest.targetRepo.commitSha;
+
+    const baseline = live.baseline;
+    let stalenessReport: BaselineExportStalenessReportDto | undefined;
+    if (baseline) {
+      try {
+        stalenessReport = await this.evaluateExportStalenessUseCase.execute({
+          baselineId: baseline.id,
+          provider: gateway.providerId,
+          targetContainer,
+          actor: input.actor,
+          scope,
+          candidateId: candidate.id,
+          productId: candidate.productId,
+          inspectRemote: true,
+          trackingIssueNumber: input.trackingIssueNumber
+        });
+      } catch (err) {
+        blockers.push({
+          code: 'REMOTE_INSPECTION_FAILED',
+          message: `Remote GitHub issue inspection failed (fail-closed): ${err instanceof Error ? err.message : String(err)}`,
+          entityId: targetContainer
+        });
+      }
+    }
+
+    const [policyConstraintsRaw, engineeringDecisions] = baseline
+      ? await Promise.all([
+          Promise.all(
+            baseline.policyConstraintRevisions.map((pcId) =>
+              this.repository.getPolicyConstraintRevision(pcId, scope)
+            )
+          ),
+          this.repository.listEngineeringDecisions({ baselineId: baseline.id, scope })
+        ])
+      : [[], []];
+    const policyConstraints = policyConstraintsRaw.filter(
+      (pc): pc is NonNullable<typeof pc> => pc !== undefined
+    );
+
+    const implStories: readonly Story[] =
+      live.implementationStories.length > 0
+        ? live.implementationStories
+        : baseline
+          ? (await this.repository.listStories(baseline.id, scope)).map(mapStoryRecordToDomainStory)
+          : [];
+
+    const dependencyGraph =
+      baseline && implStories.length > 0
+        ? await this.buildStoryDependencyGraphUseCase.execute({
+            baselineId: baseline.id,
+            scope
+          })
+        : undefined;
+    const orderMap = new Map<string, number>();
+    dependencyGraph?.executionOrder?.forEach((id, idx) => orderMap.set(id, idx));
+
+    const sortedImpl = [...implStories].sort((a, b) => {
+      const oa = orderMap.has(a.id) ? orderMap.get(a.id)! : 999999;
+      const ob = orderMap.has(b.id) ? orderMap.get(b.id)! : 999999;
+      return oa - ob || a.id.localeCompare(b.id);
+    });
+
+    const orderedStories: Array<{
+      readonly story: Story;
+      readonly isFinal: boolean;
+      readonly prereqIds: readonly string[];
+    }> = sortedImpl.map((s) => ({
+      story: s,
+      isFinal: false,
+      prereqIds: s.dependencies ?? []
+    }));
+
+    if (live.latestAcceptanceContract?.finalIntegrationStory.story) {
+      orderedStories.push({
+        story: live.latestAcceptanceContract.finalIntegrationStory.story,
+        isFinal: true,
+        prereqIds: live.latestAcceptanceContract.finalIntegrationStory.terminalPrerequisiteStoryIds
+      });
+    }
+
+    const mappingByStoryId = new Map<string, BacklogExportMapping>(
+      existingMappings.map((m) => [m.storyId, m])
+    );
+
+    const policy = live.architecturePolicy;
+    const foundation = live.architectureFoundation;
+    const architectureContext: SdlcArchitectureContextInput | undefined =
+      policy || foundation
+        ? {
+            policyId: policy?.policyId,
+            policyRevisionId: policy?.id,
+            policyRevisionNumber: policy?.revisionNumber,
+            policyProfileKind: policy?.profileKind,
+            policyDigest: policy?.policyDigest,
+            effectivePolicyDigest: live.effectivePolicyDigest,
+            architectureFoundationRevisionId: foundation?.id,
+            architectureFoundationContentDigest: foundation?.foundationContentDigest,
+            modelingProfile: foundation?.modelingProfile,
+            dependencyDirectionSummary: policy?.specification.dependencyDirection.summary,
+            allowedDirections: policy?.specification.dependencyDirection.allowedDirections,
+            forbiddenDirections: policy?.specification.dependencyDirection.forbiddenDirections,
+            domainPuritySummary: policy?.specification.domainPurity.summary,
+            testObligationsSummary: policy?.specification.testAndValidationObligations.summary,
+            boundaryVerificationRequired:
+              policy?.specification.testAndValidationObligations.boundaryVerificationRequired,
+            requiredChecks: policy?.specification.testAndValidationObligations.requiredChecks,
+            appliedExceptions: live.activePolicyExceptions.map((ex) => ({
+              exceptionId: ex.id,
+              exceptionDigest: ex.exceptionDigest,
+              status: ex.status,
+              ruleKeys: ex.overrides.map((o) => o.ruleKey),
+              rationale: ex.rationale,
+              expiresAt: ex.expiresAt
+            })),
+            relevantAdrs: foundation?.adrDrafts.map((adr) => ({
+              adrKey: adr.adrKey,
+              title: adr.title,
+              decision: adr.decision,
+              consequences: adr.consequences.join('; ')
+            })),
+            brownfieldPreservationRules: foundation?.brownfieldDelta?.observedConventions.map(
+              (c) => `${c.conventionKey}: ${c.summary}`
+            )
+          }
+        : undefined;
+
+    const sharedContracts: readonly SdlcEmbeddedContractInput[] = (
+      live.sharedSolutionDesign?.integrationContracts ?? []
+    ).map((ic) => ({
+      contractKey: ic.contractKey,
+      kind: ic.kind,
+      normativeText: ic.contractSummary,
+      versioningRule: ic.versioningAndCompatibilityRule
+    }));
+
+    const visualContext: SdlcVisualContextInput | undefined = live.visualIntentContract
+      ? {
+          visualIntentContractRevisionId: live.visualIntentContract.id,
+          visualIntentContractDigest: live.visualIntentContract.contractContentDigest,
+          productDesignSystemRevisionId:
+            live.visualIntentContract.pinnedInputs.productDesignSystem?.revisionId,
+          productDesignSystemDigest: live.productDesignSystemDigest,
+          initiativeDesignPackageRevisionId:
+            live.visualIntentContract.pinnedInputs.initiativeDesignPackage?.revisionId,
+          initiativeDesignPackageDigest: live.initiativeDesignPackageDigest,
+          externalDesignVerifications: assembled.externalDesignVerifications
+        }
+      : undefined;
+
+    const storiesById = new Map<string, Story>(orderedStories.map((o) => [o.story.id, o.story]));
+    const buildRenderInput = (
+      item: {
+        readonly story: Story;
+        readonly isFinal: boolean;
+        readonly prereqIds: readonly string[];
+      },
+      currentMappings: ReadonlyMap<string, BacklogExportMapping>,
+      exportVersion?: number
+    ): SdlcGitHubIssueRenderInput => {
+      const prerequisites: SdlcPrerequisiteInput[] = item.prereqIds.map((prereqId) => {
+        const mapped = currentMappings.get(prereqId);
+        const prereqStory = storiesById.get(prereqId);
+        return {
+          storyId: prereqId,
+          externalWorkItemId: mapped?.externalWorkItemId,
+          externalContainer: mapped?.externalContainer,
+          title: prereqStory?.title
+        };
+      });
+      const storyContentHash =
+        item.story.normativeContentHash ?? sha256Hex(canonicalJsonStringify(item.story));
+      const exportMarker = buildStableExportMarker({
+        productId: candidate.productId,
+        initiativeId: candidate.initiativeId,
+        storyId: item.story.id
+      });
+      return {
+        targetContainer,
+        story: item.story,
+        baseline: baseline!,
+        requirements: live.requirementRevisions,
+        policyConstraints,
+        engineeringDecisions,
+        prerequisites,
+        storyContentHash,
+        sdlcContext: {
+          targetMode: target.mode,
+          targetCommitSha,
+          seedEvidenceId,
+          seedEvidenceDigest,
+          exportMarker,
+          ...(exportVersion !== undefined ? { exportVersion } : {}),
+          productId: candidate.productId,
+          initiativeId: candidate.initiativeId,
+          candidateId: candidate.id,
+          candidateVersion: candidate.candidateVersion,
+          candidateDigest: assembled.candidateDigest,
+          baselineDigest: assembled.manifest.baselineRef.approvedBaselineDigest,
+          handoffPackageDigest: assembled.packageDigest,
+          trackingIssueNumber: input.trackingIssueNumber,
+          isFinalIntegrationStory: item.isFinal,
+          excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
+          architectureContext,
+          sharedContracts,
+          visualContext,
+          approvedSourceExcerpts: approvedExcerpts,
+          sourceProvenanceRefs: assembled.manifest.sourceProvenanceRefs,
+          acceptanceContractOutcomes: live.latestAcceptanceContract?.measurableOutcomes.map(
+            (o) => ({
+              outcomeId: o.outcomeId,
+              title: o.title,
+              measurableTarget: o.measurableTarget,
+              verificationMethod: o.verificationMethod
+            })
+          ),
+          acceptanceContractJourneys: live.latestAcceptanceContract?.endToEndJourneys.map(
+            (j) => ({
+              journeyId: j.journeyId,
+              title: j.title,
+              expectedEndToEndOutcome: j.expectedEndToEndOutcome,
+              verificationMethod: j.verificationMethod
+            })
+          )
+        }
+      };
+    };
+
+    const previewIssuesSet = baseline
+      ? renderSdlcGitHubIssueSet(
+          orderedStories.map((o) => buildRenderInput(o, mappingByStoryId)),
+          { mode: 'preview', targetContainer }
+        )
+      : {
+          rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
+          targetContainer,
+          isRenderableForExport: false,
+          disclosurePreviewDigest: sha256Hex(canonicalJsonStringify({ targetContainer, issues: [] })),
+          issues: [],
+          blockers: []
+        };
+
+    for (const b of previewIssuesSet.blockers) {
+      blockers.push({
+        code: 'SDLC_RENDER_BLOCKED',
+        message: `${b.code}: ${b.message}`,
+        ...(b.refId !== undefined ? { entityId: b.refId } : {})
+      });
+    }
+
+    const disclosurePreviewDigest = sha256Hex(
+      canonicalJsonStringify({
+        targetContainer,
+        packageDisclosurePreviewDigest: assembled.disclosurePreviewDigest,
+        issueSetDisclosurePreviewDigest: previewIssuesSet.disclosurePreviewDigest
+      })
+    );
+
+    const conflictPreviewDigest =
+      stalenessReport?.conflictPreviewDigest ?? computeConflictPreviewDigest([]);
+
+    const candidateDigestResult =
+      baseline && live.latestAcceptanceContract
+        ? buildLiveCandidateDigestManifest({
+            live,
+            acceptanceContract: live.latestAcceptanceContract
+          })
+        : undefined;
+    const candidateDigest = candidateDigestResult?.candidateDigest ?? assembled.candidateDigest;
+
+    return {
+      candidate,
+      scope,
+      gateway,
+      baseline,
+      live,
+      assembled,
+      externalLocators,
+      existingMappings,
+      orderedStories,
+      buildRenderInput,
+      previewIssuesSet,
+      stalenessReport,
+      blockers,
+      candidateDigest,
+      disclosurePreviewDigest,
+      conflictPreviewDigest,
+      targetRepositoryId,
+      targetContainer,
+      targetCommitSha,
+      seedEvidenceId,
+      seedEvidenceDigest,
+      engineeringDecisions,
+      policyConstraints
+    };
+  }
+
+  async previewEpicExport(input: PreviewEpicExportInput): Promise<PreviewEpicExportResponseDto> {
+    this.authorizer.authorize(input.actor, 'backlog:export');
+    const candidateId = createEpicCompilationCandidateId(input.candidateId);
+    const preflight = await this.runEpicExportPreflight({
+      productId: input.productId,
+      initiativeId: input.initiativeId,
+      candidateId,
+      targetContainer: input.targetContainer,
+      trackingIssueNumber: input.trackingIssueNumber,
+      credentials: input.credentials,
+      actor: input.actor
+    });
+
+    return {
+      productId: preflight.candidate.productId,
+      initiativeId: preflight.candidate.initiativeId,
+      candidateId: preflight.candidate.id,
+      candidateVersion: preflight.candidate.candidateVersion,
+      candidateDigest: preflight.candidateDigest,
+      handoffPackageDigest: preflight.assembled.packageDigest,
+      disclosurePreviewDigest: preflight.disclosurePreviewDigest,
+      conflictPreviewDigest: preflight.conflictPreviewDigest,
+      targetRepositoryId: preflight.targetRepositoryId,
+      targetContainer: preflight.targetContainer,
+      targetCommitSha: preflight.targetCommitSha,
+      seedEvidenceId: preflight.seedEvidenceId,
+      seedEvidenceDigest: preflight.seedEvidenceDigest,
+      isReadyToExport: preflight.blockers.length === 0,
+      blockers: preflight.blockers,
+      issues: preflight.previewIssuesSet.issues.map((i) => ({
+        ...i,
+        mappedDependencyIssueNumbers: [...i.mappedDependencyIssueNumbers],
+        unmappedPrerequisiteStoryIds: [...i.unmappedPrerequisiteStoryIds],
+        blockers: [...i.blockers],
+        privacyPreview: {
+          includedSections: [...i.privacyPreview.includedSections],
+          approvedSourceExcerptIds: [...i.privacyPreview.approvedSourceExcerptIds],
+          sourceProvenanceIds: [...i.privacyPreview.sourceProvenanceIds],
+          verifiedExternalDesignRefs: [...i.privacyPreview.verifiedExternalDesignRefs],
+          excludedRawPrivateSourcesCount: i.privacyPreview.excludedRawPrivateSourcesCount,
+          secretFindings: [...i.privacyPreview.secretFindings]
+        }
+      })),
+      stalenessReport: preflight.stalenessReport,
+      existingMappings: preflight.existingMappings.map((m) => ({
+        ...m,
+        exportContentHashVersion: m.exportContentHashVersion ?? 1,
+        requirementRevisionIds: [...m.requirementRevisionIds],
+        policyConstraintRevisionIds: m.policyConstraintRevisionIds
+          ? [...m.policyConstraintRevisionIds]
+          : undefined,
+        history: (m.history ?? []).map((h) => ({
+          ...h,
+          exportContentHashVersion: h.exportContentHashVersion ?? 1,
+          requirementRevisionIds: [...h.requirementRevisionIds],
+          policyConstraintRevisionIds: h.policyConstraintRevisionIds
+            ? [...h.policyConstraintRevisionIds]
+            : undefined,
+          epicExportLineage: h.epicExportLineage
+            ? {
+                ...h.epicExportLineage,
+                designAssetRefs: h.epicExportLineage.designAssetRefs
+                  ? [...h.epicExportLineage.designAssetRefs]
+                  : undefined
+              }
+            : undefined
+        })),
+        epicExportLineage: m.epicExportLineage
+          ? {
+              ...m.epicExportLineage,
+              designAssetRefs: m.epicExportLineage.designAssetRefs
+                ? [...m.epicExportLineage.designAssetRefs]
+                : undefined
+            }
+          : undefined
+      }))
+    };
+  }
+
+  async executeEpicExport(input: ExecuteEpicExportInput): Promise<EpicExportRun> {
+    this.authorizer.authorize(input.actor, 'backlog:export');
+    if (!this.epicCompilationRepo) {
+      throw new Error('epicCompilationRepo is required for epic export');
+    }
+    const candidateId = createEpicCompilationCandidateId(input.candidateId);
+    const candidateRecord = await this.epicCompilationRepo.getCandidate(
+      candidateId,
+      input.productId
+    );
+    if (!candidateRecord || candidateRecord.initiativeId !== input.initiativeId) {
+      throw new EpicCompilationCandidateNotFoundError(candidateId, input.productId);
+    }
+
+    const baselineId = candidateRecord.inputManifest.approvedBaselineId
+      ? createRequirementsBaselineId(candidateRecord.inputManifest.approvedBaselineId)
+      : createRequirementsBaselineId('unbaselined');
+    const lockScope: InitiativeScope = {
+      kind: 'initiative',
+      productId: candidateRecord.productId,
+      initiativeId: candidateRecord.initiativeId
+    };
+
+    return this.repository.withBaselineLock(
+      baselineId,
+      async () => {
+        const preflight = await this.runEpicExportPreflight({
+          productId: input.productId,
+          initiativeId: input.initiativeId,
+          candidateId,
+          targetContainer: input.targetContainer,
+          trackingIssueNumber: input.trackingIssueNumber,
+          credentials: input.credentials,
+          actor: input.actor
+        });
+
+        const operationMode: EpicExportOperationMode = input.operationMode ?? 'initial-or-resume';
+        const acknowledgeExternalConflicts = input.acknowledgeExternalConflicts ?? false;
+        const authorizedAt = now();
+        const runId = createEpicExportRunId(`export-run-${randomUUID()}`);
+
+        const recordBlockedRun = async (blockers: readonly EpicExportBlocker[]) => {
+          const blockedRun = createEpicExportRun({
+            id: runId,
+            scope: preflight.scope,
+            candidateId: preflight.candidate.id,
+            candidateVersion: preflight.candidate.candidateVersion,
+            candidateDigest: preflight.candidateDigest,
+            handoffPackageDigest: preflight.assembled.packageDigest,
+            disclosurePreviewDigest: preflight.disclosurePreviewDigest,
+            conflictPreviewDigest: preflight.conflictPreviewDigest,
+            operationMode,
+            status: 'blocked',
+            targetRepositoryId: preflight.targetRepositoryId,
+            targetContainer: preflight.targetContainer,
+            targetCommitSha: preflight.targetCommitSha,
+            seedEvidenceId: preflight.seedEvidenceId,
+            seedEvidenceDigest: preflight.seedEvidenceDigest,
+            authorizedBy: input.actor.id,
+            authorizedAt,
+            updateRationale: input.updateRationale,
+            acknowledgeExternalConflicts,
+            allRequiredMappingsVerified: false,
+            blockers,
+            items: []
+          });
+          await this.epicCompilationRepo!.saveEpicExportRun(blockedRun);
+          return blockedRun;
+        };
+
+        if (input.expectedCandidateDigest !== preflight.candidateDigest) {
+          await recordBlockedRun([
+            {
+              code: 'CANDIDATE_DIGEST_MISMATCH',
+              message: `Expected candidateDigest '${input.expectedCandidateDigest}' does not match live '${preflight.candidateDigest}'`
+            }
+          ]);
+          throw new EpicExportAuthorizationMismatchError(
+            'expectedCandidateDigest',
+            preflight.candidateDigest,
+            input.expectedCandidateDigest,
+            runId
+          );
+        }
+
+        if (input.expectedDisclosurePreviewDigest !== preflight.disclosurePreviewDigest) {
+          await recordBlockedRun([
+            {
+              code: 'DISCLOSURE_DIGEST_MISMATCH',
+              message: `Expected disclosurePreviewDigest '${input.expectedDisclosurePreviewDigest}' does not match live '${preflight.disclosurePreviewDigest}'`
+            }
+          ]);
+          throw new EpicExportAuthorizationMismatchError(
+            'expectedDisclosurePreviewDigest',
+            preflight.disclosurePreviewDigest,
+            input.expectedDisclosurePreviewDigest,
+            runId
+          );
+        }
+
+        if (operationMode === 'authorized-update') {
+          if (!input.updateRationale || input.updateRationale.trim().length === 0) {
+            const blockers: EpicExportBlocker[] = [
+              {
+                code: 'UPDATE_RATIONALE_REQUIRED',
+                message: 'updateRationale is required for authorized-update mode'
+              }
+            ];
+            await recordBlockedRun(blockers);
+            throw new EpicExportBlockedError(preflight.candidate.id, blockers, runId);
+          }
+
+          if (input.expectedConflictPreviewDigest !== preflight.conflictPreviewDigest) {
+            await recordBlockedRun([
+              {
+                code: 'CONFLICT_PREVIEW_DIGEST_MISMATCH',
+                message: `Expected conflictPreviewDigest '${input.expectedConflictPreviewDigest ?? 'missing'}' does not match live '${preflight.conflictPreviewDigest}'`
+              }
+            ]);
+            throw new EpicExportAuthorizationMismatchError(
+              'expectedConflictPreviewDigest',
+              preflight.conflictPreviewDigest,
+              input.expectedConflictPreviewDigest ?? '',
+              runId
+            );
+          }
+
+          const hasConflicts = (preflight.stalenessReport?.conflictedCount ?? 0) > 0;
+          if (hasConflicts && !acknowledgeExternalConflicts) {
+            const blockers: EpicExportBlocker[] = [
+              {
+                code: 'CONFLICT_ACKNOWLEDGMENT_REQUIRED',
+                message:
+                  'acknowledgeExternalConflicts=true is required to overwrite externally edited or conflicted GitHub issues'
+              }
+            ];
+            await recordBlockedRun(blockers);
+            throw new EpicExportBlockedError(preflight.candidate.id, blockers, runId);
+          }
+        }
+
+        if (preflight.blockers.length > 0 || !preflight.baseline) {
+          const effectiveBlockers: EpicExportBlocker[] =
+            preflight.blockers.length > 0
+              ? preflight.blockers
+              : [
+                  {
+                    code: 'HANDOFF_PACKAGE_BLOCKED',
+                    message: 'Approved requirements baseline is missing'
+                  }
+                ];
+          await recordBlockedRun(effectiveBlockers);
+          throw new EpicExportBlockedError(preflight.candidate.id, effectiveBlockers, runId);
+        }
+
+        const currentMappings = new Map<string, BacklogExportMapping>(
+          preflight.existingMappings.map((m) => [m.storyId, m])
+        );
+        const stalenessByStoryId = new Map(
+          (preflight.stalenessReport?.stories ?? []).map((s) => [s.storyId, s])
+        );
+
+        const buildLineage = (params: {
+          readonly storyId: string;
+          readonly storyContentHash: string;
+          readonly renderedContentHash: string;
+          readonly remoteContentSha256?: string;
+          readonly exportMarker: string;
+          readonly isFinalIntegrationStory: boolean;
+        }): EpicExportMappingLineage => ({
+          candidateId: preflight.candidate.id,
+          candidateVersion: preflight.candidate.candidateVersion,
+          candidateDigest: preflight.candidateDigest,
+          handoffPackageDigest: preflight.assembled.packageDigest,
+          ...(preflight.targetCommitSha ? { targetCommitSha: preflight.targetCommitSha } : {}),
+          ...(preflight.seedEvidenceId && preflight.seedEvidenceDigest
+            ? {
+                seedEvidenceId: preflight.seedEvidenceId,
+                seedEvidenceDigest: preflight.seedEvidenceDigest
+              }
+            : {}),
+          ...(preflight.live.architecturePolicy?.id
+            ? { policyRevisionId: preflight.live.architecturePolicy.id }
+            : {}),
+          ...(preflight.live.effectivePolicyDigest
+            ? { effectivePolicyDigest: preflight.live.effectivePolicyDigest }
+            : {}),
+          ...(preflight.live.architectureFoundation?.id
+            ? { architectureFoundationRevisionId: preflight.live.architectureFoundation.id }
+            : {}),
+          ...(preflight.live.architectureFoundation?.foundationContentDigest
+            ? {
+                architectureFoundationContentDigest:
+                  preflight.live.architectureFoundation.foundationContentDigest
+              }
+            : {}),
+          ...(preflight.live.visualIntentContract?.id
+            ? { visualIntentContractRevisionId: preflight.live.visualIntentContract.id }
+            : {}),
+          ...(preflight.live.visualIntentContract?.contractContentDigest
+            ? {
+                visualIntentContractDigest:
+                  preflight.live.visualIntentContract.contractContentDigest
+              }
+            : {}),
+          ...(preflight.externalLocators.length > 0
+            ? {
+                designAssetRefs: preflight.externalLocators.map((loc) => ({
+                  designArtifactId: loc.designArtifactId,
+                  designRevisionId: loc.designRevisionId,
+                  assetRelativePath: loc.assetRelativePath,
+                  contentHash: loc.expectedContentHash,
+                  locatorRef: formatExternalDesignLocatorRef(loc.target)
+                }))
+              }
+            : {}),
+          storyContentHash: params.storyContentHash,
+          renderedContentHash: params.renderedContentHash,
+          ...(params.remoteContentSha256 !== undefined
+            ? { remoteContentSha256: params.remoteContentSha256 }
+            : {}),
+          exportMarker: params.exportMarker,
+          isFinalIntegrationStory: params.isFinalIntegrationStory
+        });
+
+        const itemResults: EpicExportStoryItemResult[] = [];
+
+        for (const ordered of preflight.orderedStories) {
+          const { story, isFinal, prereqIds } = ordered;
+          const exportMarker = buildStableExportMarker({
+            productId: preflight.candidate.productId,
+            initiativeId: preflight.candidate.initiativeId,
+            storyId: story.id
+          });
+
+          const missingPrereqs = prereqIds.filter((pid) => !currentMappings.has(pid));
+          if (missingPrereqs.length > 0) {
+            itemResults.push({
+              storyId: story.id,
+              isFinalIntegrationStory: isFinal,
+              status: 'blocked-unmapped-prereq',
+              stalenessClassification:
+                stalenessByStoryId.get(story.id)?.classification ?? 'UNEXPORTED',
+              exportMarker,
+              retryable: true,
+              reason: `Missing mapped prerequisite(s): ${missingPrereqs.join(', ')}`
+            });
+            continue;
+          }
+
+          const executeWithStoryLock = this.repository.withBacklogExportLock
+            ? (fn: () => Promise<void>) =>
+                this.repository.withBacklogExportLock!(
+                  {
+                    provider: preflight.gateway.providerId,
+                    externalContainer: preflight.targetContainer,
+                    storyId: story.id,
+                    scope: preflight.scope
+                  },
+                  fn
+                )
+            : (fn: () => Promise<void>) => fn();
+
+          await executeWithStoryLock(
+            async () => {
+              const existingMapping = currentMappings.get(story.id);
+              const nextVersion = (existingMapping?.exportVersion ?? 0) + 1;
+              const renderInput = preflight.buildRenderInput(
+                ordered,
+                currentMappings,
+                existingMapping ? nextVersion : 1
+              );
+              const renderedPreview = renderSdlcGitHubIssue(renderInput, {
+                mode: 'executable',
+                targetContainer: preflight.targetContainer
+              });
+              const prereqRefs: BacklogExportPrerequisiteRef[] = prereqIds.map((pid) => ({
+                storyId: createStoryId(pid),
+                externalWorkItemId: currentMappings.get(pid)?.externalWorkItemId,
+                externalContainer: currentMappings.get(pid)?.externalContainer
+              }));
+              const prereqVersions: Record<string, number> = {};
+              for (const pid of prereqIds) {
+                const pm = currentMappings.get(pid);
+                if (pm) prereqVersions[pid] = pm.exportVersion;
+              }
+
+              const payload: BacklogExportPayload = {
+                story,
+                baseline: preflight.baseline!,
+                requirements: preflight.live.requirementRevisions,
+                policyConstraints: preflight.policyConstraints,
+                engineeringDecisions: preflight.engineeringDecisions,
+                contentHash: renderInput.storyContentHash,
+                targetContainer: preflight.targetContainer,
+                prerequisites: prereqRefs,
+                exportVersion: existingMapping ? nextVersion : 1,
+                history: existingMapping?.history ?? [],
+                sdlcContext: renderInput.sdlcContext
+              };
+
+              if (!existingMapping) {
+                // Check remote marker first to avoid duplicate creation
+                const remoteMatch = preflight.gateway.findWorkItemByMarker
+                  ? await preflight.gateway.findWorkItemByMarker({
+                      targetContainer: preflight.targetContainer,
+                      exportMarker,
+                      storyId: story.id,
+                      baselineId: preflight.baseline!.id,
+                      credentials: input.credentials
+                    })
+                  : undefined;
+
+                if (remoteMatch) {
+                  const bodyWithoutProv = stripSdlcProvenanceComment(remoteMatch.body);
+                  const parsedProv = remoteMatch.parsedProvenance;
+                  const rawParsedRenderedHash =
+                    typeof parsedProv?.renderedContentHash === 'string'
+                      ? parsedProv.renderedContentHash.trim()
+                      : undefined;
+                  const parsedRenderedHash =
+                    rawParsedRenderedHash && /^[a-f0-9]{64}$/i.test(rawParsedRenderedHash)
+                      ? rawParsedRenderedHash
+                      : undefined;
+                  const observedDigest = parsedProv
+                    ? computeRenderedSdlcIssueDigest({
+                        rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
+                        storyId: String(parsedProv.storyId ?? story.id),
+                        targetContainer: String(
+                          parsedProv.targetContainer ?? preflight.targetContainer
+                        ),
+                        title: remoteMatch.title,
+                        canonicalBodyWithoutHash: bodyWithoutProv
+                      })
+                    : undefined;
+                  const isCleanRemote = Boolean(
+                    parsedProv && parsedRenderedHash && observedDigest === parsedRenderedHash
+                  );
+                  const unverifiedSentinelHash = sha256Hex(
+                    `unverified-remote-provenance:${remoteMatch.externalWorkItemId}`
+                  );
+
+                  const reconciledMapping = createBacklogExportMapping({
+                    id: createBacklogExportMappingId(`map-${randomUUID()}`),
+                    storyId: story.id,
+                    storyVersion: story.version ?? 1,
+                    exportVersion: 1,
+                    exportContentHashVersion: 4,
+                    baselineId: preflight.baseline!.id,
+                    requirementRevisionIds: story.requirementRevisionIds,
+                    policyConstraintRevisionIds: story.policyConstraintRevisionIds,
+                    prerequisiteExportVersions: prereqVersions,
+                    provider: preflight.gateway.providerId,
+                    externalContainer: preflight.targetContainer,
+                    externalWorkItemId: remoteMatch.externalWorkItemId,
+                    externalUrl: remoteMatch.externalUrl,
+                    exportContentHash: parsedRenderedHash ?? unverifiedSentinelHash,
+                    exportedAt: authorizedAt,
+                    exportedBy: input.actor.id,
+                    scope: preflight.scope,
+                    targetRepositoryId: preflight.targetRepositoryId,
+                    epicExportLineage: buildLineage({
+                      storyId: story.id,
+                      storyContentHash: renderInput.storyContentHash,
+                      renderedContentHash: parsedRenderedHash ?? '',
+                      remoteContentSha256: isCleanRemote
+                        ? remoteMatch.remoteContentSha256
+                        : undefined,
+                      exportMarker,
+                      isFinalIntegrationStory: isFinal
+                    })
+                  });
+                  await this.repository.saveBacklogExportMapping(reconciledMapping);
+                  currentMappings.set(story.id, reconciledMapping);
+
+                  if (!isCleanRemote) {
+                    if (operationMode === 'authorized-update' && acknowledgeExternalConflicts) {
+                      try {
+                        const updated = await preflight.gateway.updateWorkItem({
+                          targetContainer: preflight.targetContainer,
+                          payload,
+                          existingMapping: reconciledMapping,
+                          credentials: input.credentials
+                        });
+                        const historyEntry: BacklogExportHistoryEntry = {
+                          exportVersion: reconciledMapping.exportVersion,
+                          baselineId: reconciledMapping.baselineId,
+                          storyVersion: reconciledMapping.storyVersion,
+                          requirementRevisionIds: reconciledMapping.requirementRevisionIds,
+                          policyConstraintRevisionIds: reconciledMapping.policyConstraintRevisionIds,
+                          exportContentHash: reconciledMapping.exportContentHash,
+                          exportContentHashVersion: 4,
+                          prerequisiteExportVersions: reconciledMapping.prerequisiteExportVersions,
+                          exportedAt: reconciledMapping.exportedAt,
+                          exportedBy: reconciledMapping.exportedBy,
+                          externalWorkItemId: reconciledMapping.externalWorkItemId,
+                          externalUrl: reconciledMapping.externalUrl,
+                          updateRationale: input.updateRationale,
+                          epicExportLineage: reconciledMapping.epicExportLineage
+                        };
+                        const updatedMapping = createBacklogExportMapping({
+                          ...reconciledMapping,
+                          exportVersion: 2,
+                          exportContentHash: renderedPreview.renderedContentHash,
+                          exportedAt: now(),
+                          exportedBy: input.actor.id,
+                          history: [historyEntry],
+                          epicExportLineage: buildLineage({
+                            storyId: story.id,
+                            storyContentHash: renderInput.storyContentHash,
+                            renderedContentHash: renderedPreview.renderedContentHash,
+                            remoteContentSha256: updated.remoteContentSha256,
+                            exportMarker,
+                            isFinalIntegrationStory: isFinal
+                          })
+                        });
+                        await this.repository.updateBacklogExportMapping(updatedMapping);
+                        currentMappings.set(story.id, updatedMapping);
+                        itemResults.push({
+                          storyId: story.id,
+                          isFinalIntegrationStory: isFinal,
+                          status: 'updated',
+                          stalenessClassification: 'CONFLICTED',
+                          externalWorkItemId: updatedMapping.externalWorkItemId,
+                          externalUrl: updatedMapping.externalUrl,
+                          exportVersion: updatedMapping.exportVersion,
+                          exportMarker,
+                          renderedContentHash: renderedPreview.renderedContentHash,
+                          retryable: false
+                        });
+                        return;
+                      } catch (err) {
+                        itemResults.push({
+                          storyId: story.id,
+                          isFinalIntegrationStory: isFinal,
+                          status: 'failed',
+                          stalenessClassification: 'CONFLICTED',
+                          externalWorkItemId: reconciledMapping.externalWorkItemId,
+                          exportMarker,
+                          retryable: isRetryableError(err),
+                          reason: err instanceof Error ? err.message : String(err)
+                        });
+                        return;
+                      }
+                    }
+
+                    itemResults.push({
+                      storyId: story.id,
+                      isFinalIntegrationStory: isFinal,
+                      status: 'skipped-conflicted',
+                      stalenessClassification: 'CONFLICTED',
+                      externalWorkItemId: reconciledMapping.externalWorkItemId,
+                      externalUrl: reconciledMapping.externalUrl,
+                      exportVersion: reconciledMapping.exportVersion,
+                      exportMarker,
+                      retryable: false,
+                      reason:
+                        'Reconciled remote GitHub issue has external edits or invalid provenance; requires authorized-update with acknowledgeExternalConflicts=true',
+                      causes: [
+                        {
+                          category: 'EXTERNAL_ISSUE_EDITED',
+                          message: `External work item '${reconciledMapping.externalWorkItemId}' was edited externally before reconciliation`,
+                          entityId: reconciledMapping.externalWorkItemId
+                        }
+                      ]
+                    });
+                    return;
+                  }
+
+                  if (parsedRenderedHash === renderedPreview.renderedContentHash) {
+                    itemResults.push({
+                      storyId: story.id,
+                      isFinalIntegrationStory: isFinal,
+                      status: 'reconciled',
+                      stalenessClassification: 'CURRENT',
+                      externalWorkItemId: reconciledMapping.externalWorkItemId,
+                      externalUrl: reconciledMapping.externalUrl,
+                      exportVersion: reconciledMapping.exportVersion,
+                      exportMarker,
+                      renderedContentHash: parsedRenderedHash,
+                      retryable: false
+                    });
+                    return;
+                  }
+
+                  itemResults.push({
+                    storyId: story.id,
+                    isFinalIntegrationStory: isFinal,
+                    status: 'skipped-stale',
+                    stalenessClassification: 'STALE',
+                    externalWorkItemId: reconciledMapping.externalWorkItemId,
+                    externalUrl: reconciledMapping.externalUrl,
+                    exportVersion: reconciledMapping.exportVersion,
+                    exportMarker,
+                    renderedContentHash: parsedRenderedHash,
+                    retryable: false,
+                    reason: 'Reconciled remote issue has stale content hash; requires authorized-update'
+                  });
+                  return;
+                }
+
+                // Create new issue
+                try {
+                  const created = await preflight.gateway.createWorkItem({
+                    targetContainer: preflight.targetContainer,
+                    payload,
+                    credentials: input.credentials
+                  });
+                  const newMapping = createBacklogExportMapping({
+                    id: createBacklogExportMappingId(`map-${randomUUID()}`),
+                    storyId: story.id,
+                    storyVersion: story.version ?? 1,
+                    exportVersion: 1,
+                    exportContentHashVersion: 4,
+                    baselineId: preflight.baseline!.id,
+                    requirementRevisionIds: story.requirementRevisionIds,
+                    policyConstraintRevisionIds: story.policyConstraintRevisionIds,
+                    prerequisiteExportVersions: prereqVersions,
+                    provider: preflight.gateway.providerId,
+                    externalContainer: preflight.targetContainer,
+                    externalWorkItemId: created.externalWorkItemId,
+                    externalUrl: created.externalUrl,
+                    exportContentHash: renderedPreview.renderedContentHash,
+                    exportedAt: now(),
+                    exportedBy: input.actor.id,
+                    scope: preflight.scope,
+                    targetRepositoryId: preflight.targetRepositoryId,
+                    epicExportLineage: buildLineage({
+                      storyId: story.id,
+                      storyContentHash: renderInput.storyContentHash,
+                      renderedContentHash: renderedPreview.renderedContentHash,
+                      remoteContentSha256: created.remoteContentSha256,
+                      exportMarker,
+                      isFinalIntegrationStory: isFinal
+                    })
+                  });
+                  await this.repository.saveBacklogExportMapping(newMapping);
+                  currentMappings.set(story.id, newMapping);
+                  itemResults.push({
+                    storyId: story.id,
+                    isFinalIntegrationStory: isFinal,
+                    status: 'created',
+                    stalenessClassification: 'CURRENT',
+                    externalWorkItemId: newMapping.externalWorkItemId,
+                    externalUrl: newMapping.externalUrl,
+                    exportVersion: newMapping.exportVersion,
+                    exportMarker,
+                    renderedContentHash: renderedPreview.renderedContentHash,
+                    retryable: false
+                  });
+                } catch (err) {
+                  if (err instanceof RealBacklogMutationForbiddenError) throw err;
+                  itemResults.push({
+                    storyId: story.id,
+                    isFinalIntegrationStory: isFinal,
+                    status: 'failed',
+                    stalenessClassification: 'UNEXPORTED',
+                    exportMarker,
+                    retryable: isRetryableError(err),
+                    reason: err instanceof Error ? err.message : String(err)
+                  });
+                }
+                return;
+              }
+
+              // Existing local mapping
+              const staleness = stalenessByStoryId.get(story.id);
+              const classification = staleness?.classification ?? 'CURRENT';
+              if (
+                classification === 'CURRENT' &&
+                existingMapping.exportContentHash === renderedPreview.renderedContentHash
+              ) {
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'unchanged',
+                  stalenessClassification: 'CURRENT',
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  exportVersion: existingMapping.exportVersion,
+                  exportMarker,
+                  renderedContentHash: existingMapping.exportContentHash,
+                  retryable: false
+                });
+                return;
+              }
+
+              if (
+                classification === 'CONFLICTED' &&
+                (operationMode !== 'authorized-update' || !acknowledgeExternalConflicts)
+              ) {
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'skipped-conflicted',
+                  stalenessClassification: 'CONFLICTED',
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  exportVersion: existingMapping.exportVersion,
+                  exportMarker,
+                  retryable: false,
+                  reason: 'External GitHub issue is conflicted; requires authorized-update with acknowledgeExternalConflicts=true',
+                  causes: staleness?.causes
+                });
+                return;
+              }
+
+              if (
+                (classification === 'STALE' || classification === 'IMPACTED') &&
+                operationMode !== 'authorized-update'
+              ) {
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'skipped-stale',
+                  stalenessClassification: classification,
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  exportVersion: existingMapping.exportVersion,
+                  exportMarker,
+                  retryable: false,
+                  reason: 'Existing exported issue is stale/impacted; requires authorized-update',
+                  causes: staleness?.causes
+                });
+                return;
+              }
+
+              try {
+                const updated = await preflight.gateway.updateWorkItem({
+                  targetContainer: preflight.targetContainer,
+                  payload,
+                  existingMapping,
+                  credentials: input.credentials
+                });
+                const historyEntry: BacklogExportHistoryEntry = {
+                  exportVersion: existingMapping.exportVersion,
+                  baselineId: existingMapping.baselineId,
+                  storyVersion: existingMapping.storyVersion,
+                  requirementRevisionIds: existingMapping.requirementRevisionIds,
+                  policyConstraintRevisionIds: existingMapping.policyConstraintRevisionIds,
+                  exportContentHash: existingMapping.exportContentHash,
+                  exportContentHashVersion: existingMapping.exportContentHashVersion ?? 4,
+                  prerequisiteExportVersions: existingMapping.prerequisiteExportVersions,
+                  exportedAt: existingMapping.exportedAt,
+                  exportedBy: existingMapping.exportedBy,
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  updateRationale: input.updateRationale,
+                  epicExportLineage: existingMapping.epicExportLineage
+                };
+                const updatedMapping = createBacklogExportMapping({
+                  id: existingMapping.id,
+                  storyId: existingMapping.storyId,
+                  storyVersion: story.version ?? 1,
+                  exportVersion: nextVersion,
+                  exportContentHashVersion: 4,
+                  baselineId: preflight.baseline!.id,
+                  requirementRevisionIds: story.requirementRevisionIds,
+                  policyConstraintRevisionIds: story.policyConstraintRevisionIds,
+                  prerequisiteExportVersions: prereqVersions,
+                  provider: existingMapping.provider,
+                  externalContainer: existingMapping.externalContainer,
+                  externalWorkItemId: updated.externalWorkItemId,
+                  externalUrl: updated.externalUrl ?? existingMapping.externalUrl,
+                  exportContentHash: renderedPreview.renderedContentHash,
+                  exportedAt: now(),
+                  exportedBy: input.actor.id,
+                  history: [...(existingMapping.history ?? []), historyEntry],
+                  scope: preflight.scope,
+                  targetRepositoryId: preflight.targetRepositoryId,
+                  epicExportLineage: buildLineage({
+                    storyId: story.id,
+                    storyContentHash: renderInput.storyContentHash,
+                    renderedContentHash: renderedPreview.renderedContentHash,
+                    remoteContentSha256: updated.remoteContentSha256,
+                    exportMarker,
+                    isFinalIntegrationStory: isFinal
+                  })
+                });
+                await this.repository.updateBacklogExportMapping(updatedMapping);
+                currentMappings.set(story.id, updatedMapping);
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'updated',
+                  stalenessClassification: classification,
+                  externalWorkItemId: updatedMapping.externalWorkItemId,
+                  externalUrl: updatedMapping.externalUrl,
+                  exportVersion: updatedMapping.exportVersion,
+                  exportMarker,
+                  renderedContentHash: renderedPreview.renderedContentHash,
+                  retryable: false
+                });
+              } catch (err) {
+                if (err instanceof RealBacklogMutationForbiddenError) throw err;
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'failed',
+                  stalenessClassification: classification,
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  exportMarker,
+                  retryable: isRetryableError(err),
+                  reason: err instanceof Error ? err.message : String(err)
+                });
+              }
+            }
+          );
+        }
+
+        const verifiedStatuses = new Set(['created', 'updated', 'reconciled', 'unchanged']);
+        const allRequiredMappingsVerified =
+          preflight.orderedStories.length > 0 &&
+          preflight.orderedStories.every((o) => {
+            const m = currentMappings.get(o.story.id);
+            const r = itemResults.find((ir) => ir.storyId === o.story.id);
+            return Boolean(m && r && verifiedStatuses.has(r.status));
+          });
+
+        const hasFailureOrBlock = itemResults.some(
+          (i) =>
+            i.status === 'failed' ||
+            i.status === 'blocked-unmapped-prereq' ||
+            i.status === 'skipped-stale' ||
+            i.status === 'skipped-conflicted'
+        );
+        const hasSuccess = itemResults.some((i) => verifiedStatuses.has(i.status));
+        const status = !hasFailureOrBlock ? 'completed' : hasSuccess ? 'partial' : 'failed';
+
+        const run = createEpicExportRun({
+          id: runId,
+          scope: preflight.scope,
+          candidateId: preflight.candidate.id,
+          candidateVersion: preflight.candidate.candidateVersion,
+          candidateDigest: preflight.candidateDigest,
+          handoffPackageDigest: preflight.assembled.packageDigest,
+          disclosurePreviewDigest: preflight.disclosurePreviewDigest,
+          conflictPreviewDigest: preflight.conflictPreviewDigest,
+          operationMode,
+          status,
+          targetRepositoryId: preflight.targetRepositoryId,
+          targetContainer: preflight.targetContainer,
+          targetCommitSha: preflight.targetCommitSha,
+          seedEvidenceId: preflight.seedEvidenceId,
+          seedEvidenceDigest: preflight.seedEvidenceDigest,
+          authorizedBy: input.actor.id,
+          authorizedAt,
+          updateRationale: input.updateRationale,
+          acknowledgeExternalConflicts,
+          allRequiredMappingsVerified,
+          blockers: [],
+          items: itemResults
+        });
+
+        await this.epicCompilationRepo!.saveEpicExportRun(run);
+        return run;
+      },
+      lockScope
+    );
+  }
 }
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index f9e60d0..4169693 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -799,6 +799,8 @@ export function composeOrchestratorHttpServer(
 
   const authorizer = options.authorizer ?? new DefaultAuthorizationPolicy(telemetryRegistry);
 
+  const backlogGatewayFactory = options.backlogGatewayFactory ?? new BacklogExportGatewayFactory();
+
   const evaluateExportStalenessUseCase =
     options.evaluateExportStalenessUseCase ??
     new EvaluateExportStalenessUseCase(
@@ -807,7 +809,10 @@ export function composeOrchestratorHttpServer(
       buildStoryDependencyGraphUseCase,
       authorizer,
       undefined,
-      telemetryRegistry
+      telemetryRegistry,
+      epicCompilationRepository,
+      architecturePolicyRepository,
+      (providerId) => backlogGatewayFactory.getGateway(providerId)
     );
 
   const getEngineeringHandoffBundleUseCase =
@@ -899,22 +904,6 @@ export function composeOrchestratorHttpServer(
     options.exportGovernanceAuditUseCase ??
     new ExportGovernanceAuditUseCase(repository, evaluateCandidatePromotionStatusUseCase);
 
-  const backlogGatewayFactory = options.backlogGatewayFactory ?? new BacklogExportGatewayFactory();
-  const exportBacklogUseCase =
-    options.exportBacklogUseCase ??
-    new ExportBacklogUseCase(
-      repository,
-      (providerId) => backlogGatewayFactory.getGateway(providerId),
-      authorizer,
-      getAuthorityBundleUseCase,
-      evaluateStoryReadinessUseCase,
-      buildStoryDependencyGraphUseCase,
-      evaluateExportStalenessUseCase,
-      telemetryRegistry,
-      epicCompilationRepository,
-      architecturePolicyRepository
-    );
-
   const getBacklogExportMappingsUseCase =
     options.getBacklogExportMappingsUseCase ?? new GetBacklogExportMappingsUseCase(repository);
 
@@ -1352,6 +1341,25 @@ export function composeOrchestratorHttpServer(
     allowedArtifactRepositories,
     allowedArtifactOrigins
   );
+  const exportBacklogUseCase =
+    options.exportBacklogUseCase ??
+    new ExportBacklogUseCase(
+      repository,
+      (providerId) => backlogGatewayFactory.getGateway(providerId),
+      authorizer,
+      getAuthorityBundleUseCase,
+      evaluateStoryReadinessUseCase,
+      buildStoryDependencyGraphUseCase,
+      evaluateExportStalenessUseCase,
+      telemetryRegistry,
+      epicCompilationRepository,
+      architecturePolicyRepository,
+      handoffObjectStore,
+      getEngineeringHandoffBundleUseCase,
+      externalArtifactVerifier,
+      allowedArtifactRepositories,
+      allowedArtifactOrigins
+    );
   const renderEpicHandoffPackageUseCase = new RenderEpicHandoffPackageUseCase(
     epicCompilationRepository,
     repository,
@@ -2063,6 +2071,7 @@ export function composeOrchestratorHttpServer(
       renderEpicHandoffPackageUseCase,
       getEpicHandoffPackageUseCase,
       exportPlanningOnlyPackageUseCase,
+      epicCompilationRepository,
       listArchitecturePolicyProfilesUseCase,
       listArchitecturePoliciesUseCase,
       getArchitecturePolicyUseCase,
diff --git a/apps/orchestrator/src/http/dto-mappers.ts b/apps/orchestrator/src/http/dto-mappers.ts
index dba5856..aec6adc 100644
--- a/apps/orchestrator/src/http/dto-mappers.ts
+++ b/apps/orchestrator/src/http/dto-mappers.ts
@@ -531,6 +531,7 @@ export function mapBaselineExportStalenessReportToDto(
     staleCount: report.staleCount,
     impactedCount: report.impactedCount,
     unexportedCount: report.unexportedCount,
+    conflictedCount: report.conflictedCount ?? 0,
     stories: report.stories.map((s) => ({
       storyId: s.storyId,
       classification: s.classification,
diff --git a/apps/orchestrator/src/http/errorMapper.ts b/apps/orchestrator/src/http/errorMapper.ts
index 1a192b8..18f3fcf 100644
--- a/apps/orchestrator/src/http/errorMapper.ts
+++ b/apps/orchestrator/src/http/errorMapper.ts
@@ -118,6 +118,9 @@ import {
   ExternalDesignAssetVerificationError,
   HandoffPackageDisclosureMismatchError,
   SdlcIssueRenderBlockedError,
+  EpicExportBlockedError,
+  EpicExportAuthorizationMismatchError,
+  EpicExportRunNotFoundError,
   VisualInspectionConsentRequiredError,
   VisualInspectionUnsupportedProviderError,
   VisualInspectionBoundsExceededError,
@@ -2680,6 +2683,48 @@ export function mapErrorToResponse(error: unknown): MappedErrorResponse {
       }
     };
   }
+  if (error instanceof EpicExportBlockedError) {
+    return {
+      statusCode: 409,
+      body: {
+        code: 'EPIC_EXPORT_BLOCKED',
+        message: error.message,
+        details: {
+          candidateId: error.candidateId,
+          blockers: error.blockers,
+          ...(error.runId ? { runId: error.runId } : {})
+        }
+      }
+    };
+  }
+  if (error instanceof EpicExportAuthorizationMismatchError) {
+    return {
+      statusCode: 409,
+      body: {
+        code: 'EPIC_EXPORT_AUTHORIZATION_MISMATCH',
+        message: error.message,
+        details: {
+          field: error.field,
+          expectedValue: error.expectedValue,
+          actualValue: error.actualValue,
+          ...(error.runId ? { runId: error.runId } : {})
+        }
+      }
+    };
+  }
+  if (error instanceof EpicExportRunNotFoundError) {
+    return {
+      statusCode: 404,
+      body: {
+        code: 'EPIC_EXPORT_RUN_NOT_FOUND',
+        message: error.message,
+        details: {
+          runId: error.runId,
+          ...(error.candidateId ? { candidateId: error.candidateId } : {})
+        }
+      }
+    };
+  }
   if (error instanceof ExternalDesignAssetLocatorValidationError) {
     return {
       statusCode: 400,
diff --git a/apps/orchestrator/src/http/routes/epicCompilation.ts b/apps/orchestrator/src/http/routes/epicCompilation.ts
index 58b9435..e780477 100644
--- a/apps/orchestrator/src/http/routes/epicCompilation.ts
+++ b/apps/orchestrator/src/http/routes/epicCompilation.ts
@@ -10,8 +10,11 @@ import {
   createEpicVisualIntentContractRevisionId,
   createEpicAcceptanceContractRevisionId,
   createEpicHandoffPackageId,
+  createEpicExportRunId,
   createInitiativeId,
   createProductId,
+  EpicCompilationCandidateNotFoundError,
+  EpicExportRunNotFoundError,
   InvalidScopeError
 } from '@solutions-studio/domain';
 import {
@@ -34,6 +37,9 @@ import {
   ApproveSourceDisclosureExcerptRequestDtoSchema,
   PinExternalDesignAssetLocatorsRequestDtoSchema,
   PreviewSdlcGitHubIssuesRequestDtoSchema,
+  PreviewEpicExportRequestDtoSchema,
+  ExecuteEpicExportRequestDtoSchema,
+  GetEpicExportStalenessQueryDtoSchema,
   RenderEpicHandoffPackageRequestDtoSchema,
   RevokeEpicCandidateApprovalRequestDtoSchema,
   CompileEpicSharedSolutionDesignRequestDtoSchema,
@@ -94,6 +100,9 @@ import type {
   StartEpicCompilationUseCase,
   UpsertCandidateDesignObservationsUseCase
 } from '../../application/use-cases/epic-compilation/index.js';
+import type { ExportBacklogUseCase } from '../../application/use-cases/ExportBacklogUseCase.js';
+import type { EvaluateExportStalenessUseCase } from '../../application/use-cases/EvaluateExportStalenessUseCase.js';
+import type { IEpicCompilationRepository } from '../../application/ports/persistence/IEpicCompilationRepository.js';
 
 export interface EpicCompilationRoutesOptions {
   readonly startEpicCompilationUseCase: StartEpicCompilationUseCase;
@@ -142,6 +151,9 @@ export interface EpicCompilationRoutesOptions {
   readonly renderEpicHandoffPackageUseCase?: RenderEpicHandoffPackageUseCase;
   readonly getEpicHandoffPackageUseCase?: GetEpicHandoffPackageUseCase;
   readonly exportPlanningOnlyPackageUseCase?: ExportPlanningOnlyPackageUseCase;
+  readonly exportBacklogUseCase?: ExportBacklogUseCase;
+  readonly evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase;
+  readonly epicCompilationRepo?: IEpicCompilationRepository;
 }
 
 const InitiativeParamsSchema = z.object({
@@ -1426,4 +1438,138 @@ export async function epicCompilationRoutes(
       }
     );
   }
+
+  if (options.exportBacklogUseCase) {
+    const exportBacklog = options.exportBacklogUseCase;
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/preview',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = PreviewEpicExportRequestDtoSchema.parse(request.body ?? {});
+        return exportBacklog.previewEpicExport({
+          productId: createProductId(productId),
+          initiativeId: createInitiativeId(initiativeId),
+          candidateId: createEpicCompilationCandidateId(candidateId),
+          targetContainer: body.targetContainer,
+          trackingIssueNumber: body.trackingIssueNumber,
+          actor: request.actor!
+        });
+      }
+    );
+
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/execute',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = ExecuteEpicExportRequestDtoSchema.parse(request.body ?? {});
+        return exportBacklog.executeEpicExport({
+          productId: createProductId(productId),
+          initiativeId: createInitiativeId(initiativeId),
+          candidateId: createEpicCompilationCandidateId(candidateId),
+          targetContainer: body.targetContainer,
+          expectedCandidateDigest: body.expectedCandidateDigest,
+          expectedDisclosurePreviewDigest: body.expectedDisclosurePreviewDigest,
+          operationMode: body.operationMode,
+          updateRationale: body.updateRationale,
+          expectedConflictPreviewDigest: body.expectedConflictPreviewDigest,
+          acknowledgeExternalConflicts: body.acknowledgeExternalConflicts,
+          trackingIssueNumber: body.trackingIssueNumber,
+          actor: request.actor!
+        });
+      }
+    );
+  }
+
+  if (options.epicCompilationRepo) {
+    const repo = options.epicCompilationRepo;
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/runs',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const prodId = createProductId(productId);
+        const candId = createEpicCompilationCandidateId(candidateId);
+        const candidate = await repo.getCandidate(candId, prodId);
+        if (!candidate || candidate.initiativeId !== initiativeId) {
+          throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
+        }
+        const runs = await repo.listEpicExportRuns(candId, prodId);
+        return { runs };
+      }
+    );
+
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/runs/:runId',
+      async (request) => {
+        const { productId, initiativeId, candidateId, runId } = z
+          .object({
+            productId: z.string().min(1),
+            initiativeId: z.string().min(1),
+            candidateId: z.string().min(1),
+            runId: z.string().min(1)
+          })
+          .parse(request.params);
+        assertHeaderProductMatchesPath(request, productId);
+        const prodId = createProductId(productId);
+        const candId = createEpicCompilationCandidateId(candidateId);
+        const candidate = await repo.getCandidate(candId, prodId);
+        if (!candidate || candidate.initiativeId !== initiativeId) {
+          throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
+        }
+        const run = await repo.getEpicExportRun(createEpicExportRunId(runId), prodId);
+        if (!run || run.candidateId !== candId) {
+          throw new EpicExportRunNotFoundError(runId, candidateId);
+        }
+        return run;
+      }
+    );
+
+    if (options.evaluateExportStalenessUseCase) {
+      const evalStaleness = options.evaluateExportStalenessUseCase;
+      app.get(
+        '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/staleness',
+        async (request) => {
+          const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+            request.params
+          );
+          assertHeaderProductMatchesPath(request, productId);
+          const query = GetEpicExportStalenessQueryDtoSchema.parse(request.query ?? {});
+          const prodId = createProductId(productId);
+          const initId = createInitiativeId(initiativeId);
+          const candId = createEpicCompilationCandidateId(candidateId);
+          const candidate = await repo.getCandidate(candId, prodId);
+          if (!candidate || candidate.initiativeId !== initId) {
+            throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
+          }
+          const target = candidate.inputManifest.target;
+          const targetContainer =
+            target.mode === 'registered-execution'
+              ? target.repositorySlug
+              : target.prospectiveRepositorySlug;
+          return evalStaleness.execute({
+            baselineId: candidate.inputManifest.approvedBaselineId ?? 'unbaselined',
+            provider: 'github-issues',
+            targetContainer,
+            actor: request.actor,
+            scope: {
+              kind: 'initiative',
+              productId: prodId,
+              initiativeId: initId
+            },
+            candidateId: candId,
+            productId: prodId,
+            inspectRemote: query.inspectRemote
+          });
+        }
+      );
+    }
+  }
 }
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index eb5bb80..538a38b 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -1,4 +1,5 @@
 import fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
+import type { IEpicCompilationRepository } from '../application/ports/persistence/IEpicCompilationRepository.js';
 import cors from '@fastify/cors';
 import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
 import type { AuthenticatedActor } from '@solutions-studio/domain';
@@ -507,6 +508,7 @@ export interface OrchestratorServerDependencies {
   readonly renderEpicHandoffPackageUseCase?: RenderEpicHandoffPackageUseCase;
   readonly getEpicHandoffPackageUseCase?: GetEpicHandoffPackageUseCase;
   readonly exportPlanningOnlyPackageUseCase?: ExportPlanningOnlyPackageUseCase;
+  readonly epicCompilationRepository?: IEpicCompilationRepository;
   readonly listArchitecturePolicyProfilesUseCase?: ListArchitecturePolicyProfilesUseCase;
   readonly listArchitecturePoliciesUseCase?: ListArchitecturePoliciesUseCase;
   readonly getArchitecturePolicyUseCase?: GetArchitecturePolicyUseCase;
@@ -1489,7 +1491,12 @@ export function buildServer(
         : {}),
       ...(deps.exportPlanningOnlyPackageUseCase
         ? { exportPlanningOnlyPackageUseCase: deps.exportPlanningOnlyPackageUseCase }
-        : {})
+        : {}),
+      ...(deps.exportBacklogUseCase ? { exportBacklogUseCase: deps.exportBacklogUseCase } : {}),
+      ...(deps.evaluateExportStalenessUseCase
+        ? { evaluateExportStalenessUseCase: deps.evaluateExportStalenessUseCase }
+        : {}),
+      ...(deps.epicCompilationRepository ? { epicCompilationRepo: deps.epicCompilationRepository } : {})
     });
   }
 
diff --git a/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts b/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts
index d3eee9a..ac5bf07 100644
--- a/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts
+++ b/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts
@@ -1,5 +1,7 @@
 import { z } from 'zod';
 import {
+  buildStableExportMarker,
+  computeRemoteIssueContentHash,
   escapeMarkdownHeadingText,
   now,
   renderSdlcGitHubIssue,
@@ -9,6 +11,8 @@ import {
   type IBacklogExportGateway,
   type ExportWorkItemParams,
   type ExportWorkItemResult,
+  type RemoteWorkItemSnapshot,
+  type TargetPermissionCheckResult,
   type BacklogExportPayload,
   type BacklogHealthReport,
   ProviderAuthenticationError,
@@ -40,6 +44,20 @@ const GitHubIssueResponseSchema = z.object({
   state: z.string().optional()
 });
 
+function parseProvenanceFromBody(body: string): Record<string, unknown> | undefined {
+  const match =
+    /<!--\s*solutions-studio-provenance:start\s*([\s\S]*?)\s*solutions-studio-provenance:end\s*-->/.exec(
+      body
+    );
+  if (!match?.[1]) return undefined;
+  try {
+    const parsed = JSON.parse(match[1]);
+    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
+  } catch {
+    return undefined;
+  }
+}
+
 export function formatGitHubIssueBody(
   payload: BacklogExportPayload,
   targetContainer: string
@@ -441,12 +459,414 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
     };
   }
 
+  async getWorkItem(params: {
+    readonly targetContainer: string;
+    readonly externalWorkItemId: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    this.assertSafeEndpoint();
+    const token = this.resolveReadToken(params.credentials);
+    const { owner, repo } = this.parseTargetContainer(params.targetContainer);
+    const url = `${this.baseUrl}/repos/${owner}/${repo}/issues/${params.externalWorkItemId}`;
+
+    const controller = new AbortController();
+    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
+
+    let res: Response;
+    try {
+      res = await this.fetchFn(url, {
+        method: 'GET',
+        headers: {
+          Authorization: `Bearer ${token}`,
+          Accept: 'application/vnd.github+json',
+          'X-GitHub-Api-Version': '2022-11-28',
+          'User-Agent': 'Solutions-Studio-Backlog-Export/1.0'
+        },
+        redirect: 'manual',
+        signal: controller.signal
+      });
+    } catch (err) {
+      throw new ProviderNetworkError(
+        `GitHub API network request failed: ${(err as Error).message}`
+      );
+    } finally {
+      clearTimeout(timeoutId);
+    }
+
+    if (res.status === 404) {
+      return undefined;
+    }
+
+    if (res.status >= 300 && res.status < 400) {
+      throw new ProviderValidationError(
+        `Unexpected HTTP redirect returned from GitHub API (${res.status}): redirects are disabled for safety`
+      );
+    }
+
+    if (res.status === 401 || res.status === 403) {
+      throw new ProviderAuthenticationError(
+        `GitHub API error (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (res.status === 429) {
+      throw new ProviderRateLimitError(
+        `GitHub API rate limit exceeded (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (res.status >= 500) {
+      throw new ProviderServerUnavailableError(
+        `GitHub API server unavailable (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (!res.ok) {
+      throw new ProviderValidationError(
+        `Unexpected GitHub API status (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    let issueJson: unknown;
+    try {
+      issueJson = await res.json();
+    } catch {
+      throw new ProviderValidationError(
+        `Invalid JSON returned from GitHub API reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (!issueJson || typeof issueJson !== 'object') {
+      throw new ProviderValidationError('Invalid issue object returned from GitHub API');
+    }
+
+    const item = issueJson as {
+      number?: number;
+      title?: string;
+      body?: string | null;
+      html_url?: string;
+      state?: string;
+    };
+    if (typeof item.number !== 'number' || typeof item.title !== 'string') {
+      throw new ProviderValidationError('GitHub issue response missing required number or title');
+    }
+
+    const title = item.title;
+    const body = typeof item.body === 'string' ? item.body : '';
+    const parsedProvenance = parseProvenanceFromBody(body);
+
+    return {
+      externalWorkItemId: String(item.number),
+      externalUrl: item.html_url,
+      state: item.state === 'closed' ? 'closed' : 'open',
+      title,
+      body,
+      remoteContentSha256: computeRemoteIssueContentHash(title, body),
+      ...(parsedProvenance !== undefined ? { parsedProvenance } : {})
+    };
+  }
+
+  async findWorkItemByMarker(params: {
+    readonly targetContainer: string;
+    readonly exportMarker: string;
+    readonly storyId?: string;
+    readonly baselineId?: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    this.assertSafeEndpoint();
+    const token = this.resolveReadToken(params.credentials);
+    const { owner, repo } = this.parseTargetContainer(params.targetContainer);
+
+    const maxPages = 20;
+    const perPage = 100;
+    let fallbackMatch: RemoteWorkItemSnapshot | undefined;
+
+    for (let page = 1; page <= maxPages; page++) {
+      const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=all&per_page=${perPage}&page=${page}`;
+      const controller = new AbortController();
+      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
+
+      let res: Response;
+      try {
+        res = await this.fetchFn(url, {
+          method: 'GET',
+          headers: {
+            Authorization: `Bearer ${token}`,
+            Accept: 'application/vnd.github+json',
+            'X-GitHub-Api-Version': '2022-11-28',
+            'User-Agent': 'Solutions-Studio-Backlog-Export/1.0'
+          },
+          redirect: 'manual',
+          signal: controller.signal
+        });
+      } catch (err) {
+        throw new ProviderNetworkError(
+          `GitHub API network request failed: ${(err as Error).message}`
+        );
+      } finally {
+        clearTimeout(timeoutId);
+      }
+
+      if (res.status === 404) {
+        return undefined;
+      }
+      if (!res.ok) {
+        if (res.status === 401 || res.status === 403) {
+          throw new ProviderAuthenticationError(
+            `GitHub API error (${res.status}) listing issues in '${params.targetContainer}'`
+          );
+        }
+        if (res.status >= 500) {
+          throw new ProviderServerUnavailableError(
+            `GitHub API server unavailable (${res.status}) listing issues`
+          );
+        }
+        return undefined;
+      }
+
+      let issues: unknown[];
+      try {
+        issues = (await res.json()) as unknown[];
+      } catch {
+        return undefined;
+      }
+      if (!Array.isArray(issues)) {
+        return undefined;
+      }
+
+      for (const raw of issues) {
+        if (!raw || typeof raw !== 'object') continue;
+        const item = raw as {
+          number?: number;
+          id?: number;
+          title?: string;
+          body?: string | null;
+          html_url?: string;
+          state?: string;
+          pull_request?: unknown;
+        };
+        if (item.pull_request !== undefined) continue;
+        if (typeof item.number !== 'number' || typeof item.title !== 'string') continue;
+
+        const title = item.title;
+        const body = typeof item.body === 'string' ? item.body : '';
+        const parsedProvenance = parseProvenanceFromBody(body);
+
+        if (parsedProvenance?.exportMarker === params.exportMarker) {
+          return {
+            externalWorkItemId: String(item.number),
+            externalUrl: item.html_url,
+            state: item.state === 'closed' ? 'closed' : 'open',
+            title,
+            body,
+            remoteContentSha256: computeRemoteIssueContentHash(title, body),
+            parsedProvenance
+          };
+        }
+
+        if (!fallbackMatch && params.storyId) {
+          const expectedTitlePrefix = `[${params.storyId}]`;
+          const provenanceStoryMatch =
+            parsedProvenance?.storyId === params.storyId &&
+            (!params.baselineId || parsedProvenance?.baselineId === params.baselineId);
+          if (provenanceStoryMatch || title.startsWith(expectedTitlePrefix)) {
+            fallbackMatch = {
+              externalWorkItemId: String(item.number),
+              externalUrl: item.html_url,
+              state: item.state === 'closed' ? 'closed' : 'open',
+              title,
+              body,
+              remoteContentSha256: computeRemoteIssueContentHash(title, body),
+              ...(parsedProvenance !== undefined ? { parsedProvenance } : {})
+            };
+          }
+        }
+      }
+
+      if (issues.length < perPage) {
+        break;
+      }
+    }
+
+    return fallbackMatch;
+  }
+
+  async verifyTargetPermissions(params: {
+    readonly targetContainer: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<TargetPermissionCheckResult> {
+    try {
+      this.assertSafeEndpoint();
+    } catch (err) {
+      return {
+        permitted: false,
+        blockerCode: 'REAL_MUTATION_FORBIDDEN',
+        reason: err instanceof Error ? err.message : String(err),
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    const token = this.resolveOptionalExportToken(params.credentials);
+    if (!token) {
+      return {
+        permitted: false,
+        blockerCode: 'EXPORT_CREDENTIALS_UNCONFIGURED',
+        reason:
+          'GitHub export token (GITHUB_EXPORT_TOKEN or GITHUB_TOKEN) is required; read-only tokens cannot authorize export mutations',
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    let owner: string;
+    let repo: string;
+    try {
+      ({ owner, repo } = this.parseTargetContainer(params.targetContainer));
+    } catch (err) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: err instanceof Error ? err.message : String(err),
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    const controller = new AbortController();
+    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
+    let res: Response;
+    try {
+      res = await this.fetchFn(`${this.baseUrl}/repos/${owner}/${repo}`, {
+        method: 'GET',
+        headers: {
+          Authorization: `Bearer ${token}`,
+          Accept: 'application/vnd.github+json',
+          'X-GitHub-Api-Version': '2022-11-28',
+          'User-Agent': 'Solutions-Studio-Backlog-Export/1.0'
+        },
+        redirect: 'manual',
+        signal: controller.signal
+      });
+    } catch (err) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Failed to verify repository '${params.targetContainer}': ${(err as Error).message}`,
+        repositorySlug: params.targetContainer
+      };
+    } finally {
+      clearTimeout(timeoutId);
+    }
+
+    if (!res.ok) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Repository '${params.targetContainer}' returned HTTP ${res.status} for export token`,
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    let repoJson: unknown;
+    try {
+      repoJson = await res.json();
+    } catch {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Invalid repository metadata response for '${params.targetContainer}'`,
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    const repoData = (repoJson ?? {}) as {
+      archived?: boolean;
+      has_issues?: boolean;
+      permissions?: Record<string, boolean>;
+    };
+
+    if (repoData.archived === true) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Target repository '${params.targetContainer}' is archived`,
+        repositorySlug: params.targetContainer,
+        permissions: repoData.permissions
+      };
+    }
+
+    if (repoData.has_issues === false) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Target repository '${params.targetContainer}' has GitHub Issues disabled`,
+        repositorySlug: params.targetContainer,
+        permissions: repoData.permissions
+      };
+    }
+
+    if (repoData.permissions) {
+      const canWriteIssues = Boolean(
+        repoData.permissions.admin ||
+          repoData.permissions.maintain ||
+          repoData.permissions.push ||
+          repoData.permissions.triage
+      );
+      if (!canWriteIssues) {
+        return {
+          permitted: false,
+          blockerCode: 'TARGET_PERMISSION_DENIED',
+          reason: `Export token lacks write/triage/push permissions on '${params.targetContainer}'`,
+          repositorySlug: params.targetContainer,
+          permissions: repoData.permissions
+        };
+      }
+    }
+
+    return {
+      permitted: true,
+      repositorySlug: params.targetContainer,
+      ...(repoData.permissions ? { permissions: repoData.permissions } : {})
+    };
+  }
+
   async findWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined> {
+    const sdlcCtx = params.payload.sdlcContext;
+    const exportMarker =
+      sdlcCtx?.exportMarker ??
+      (sdlcCtx?.productId && sdlcCtx?.initiativeId
+        ? buildStableExportMarker({
+            productId: sdlcCtx.productId,
+            initiativeId: sdlcCtx.initiativeId,
+            storyId: params.payload.story.id
+          })
+        : undefined);
+
+    if (exportMarker) {
+      const found = await this.findWorkItemByMarker({
+        targetContainer: params.targetContainer,
+        exportMarker,
+        storyId: params.payload.story.id,
+        baselineId: params.payload.baseline.id,
+        credentials: params.credentials
+      });
+      if (!found) return undefined;
+      return {
+        externalWorkItemId: found.externalWorkItemId,
+        externalUrl: found.externalUrl,
+        title: found.title,
+        body: found.body,
+        remoteContentSha256: found.remoteContentSha256,
+        metadata: {
+          issueNumber: Number(found.externalWorkItemId),
+          state: found.state
+        }
+      };
+    }
+
     this.assertSafeEndpoint();
     const token = this.resolveReadToken(params.credentials);
     const { owner, repo } = this.parseTargetContainer(params.targetContainer);
 
-    const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=all`;
+    const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=all&per_page=100`;
     const controller = new AbortController();
     const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
 
@@ -499,7 +919,9 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
           body?: string;
           html_url?: string;
           state?: string;
+          pull_request?: unknown;
         };
+        if (item.pull_request !== undefined) continue;
         const titleMatch = item.title?.startsWith(expectedTitlePrefix);
         const bodyMatch =
           item.body?.includes('solutions-studio-provenance:start') &&
@@ -508,9 +930,14 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
 
         if (titleMatch || bodyMatch) {
           if (typeof item.number === 'number' && typeof item.id === 'number') {
+            const title = item.title ?? '';
+            const body = item.body ?? '';
             return {
               externalWorkItemId: String(item.number),
               externalUrl: item.html_url,
+              title,
+              body,
+              remoteContentSha256: computeRemoteIssueContentHash(title, body),
               metadata: {
                 issueNumber: item.number,
                 id: item.id,
@@ -541,7 +968,7 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
     // Rate limits can be retried (as request was rejected before processing),
     // but server errors (5xx) must NOT be blindly repeated on POST without reconciliation!
     try {
-      return await this.executeWithRetry(
+      const created = await this.executeWithRetry(
         () =>
           this.doFetch(url, 'POST', token, {
             title,
@@ -550,6 +977,12 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
           }),
         false // do NOT blindly retry 5xx on POST
       );
+      return {
+        ...created,
+        title,
+        body,
+        remoteContentSha256: computeRemoteIssueContentHash(title, body)
+      };
     } catch (err) {
       if (err instanceof ProviderServerUnavailableError || err instanceof ProviderNetworkError) {
         // Ambiguous outcome / lost acknowledgement:
@@ -582,7 +1015,7 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
     const issueNumber = params.existingMapping.externalWorkItemId;
     const url = `${this.baseUrl}/repos/${owner}/${repo}/issues/${issueNumber}`;
 
-    return this.executeWithRetry(
+    const updated = await this.executeWithRetry(
       () =>
         this.doFetch(url, 'PATCH', token, {
           title,
@@ -590,6 +1023,12 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
         }),
       true
     );
+    return {
+      ...updated,
+      title,
+      body,
+      remoteContentSha256: computeRemoteIssueContentHash(title, body)
+    };
   }
 
   async checkHealth(): Promise<BacklogHealthReport> {
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
index 89fc71a..619b8eb 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
@@ -109,6 +109,7 @@ export const BACKUP_TABLES = [
   'epic_external_design_asset_locators',
   'epic_approved_source_excerpts',
   'epic_handoff_packages',
+  'epic_export_runs',
   'product_architecture_policies',
   'architecture_policy_revisions',
   'architecture_policy_exceptions',
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index a1b2b4a..4eb14d8 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -159,6 +159,7 @@ export class RestoreService {
         DELETE FROM architecture_policy_exceptions;
         DELETE FROM architecture_policy_revisions;
         DELETE FROM product_architecture_policies;
+        DELETE FROM epic_export_runs;
         DELETE FROM epic_handoff_packages;
         DELETE FROM epic_approved_source_excerpts;
         DELETE FROM epic_external_design_asset_locators;
@@ -1242,8 +1243,9 @@ export class RestoreService {
              exported_at, exported_by, metadata, export_version, story_version,
              requirement_revision_ids, policy_constraint_revision_ids, history,
              export_content_hash_version, prerequisite_export_versions,
+             target_repository_id, epic_export_lineage, export_marker,
              product_id, initiative_id, created_at, updated_at
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25);`,
           [
             row.id,
             row.story_id,
@@ -1263,6 +1265,9 @@ export class RestoreService {
             jsonCol(row.history ?? []),
             row.export_content_hash_version ?? 1,
             jsonCol(row.prerequisite_export_versions ?? {}),
+            row.target_repository_id ?? null,
+            row.epic_export_lineage ? jsonCol(row.epic_export_lineage) : null,
+            row.export_marker ?? null,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID,
             row.created_at ?? new Date().toISOString(),
@@ -1279,8 +1284,9 @@ export class RestoreService {
              story_version, requirement_revision_ids, policy_constraint_revision_ids,
              export_content_hash, exported_at, exported_by, external_work_item_id,
              external_url, update_rationale, export_content_hash_version,
-             prerequisite_export_versions, product_id, initiative_id, created_at
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);`,
+             prerequisite_export_versions, target_repository_id, epic_export_lineage, export_marker,
+             product_id, initiative_id, created_at
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
           [
             row.id,
             row.mapping_id,
@@ -1298,6 +1304,9 @@ export class RestoreService {
             row.update_rationale ?? null,
             row.export_content_hash_version ?? 1,
             jsonCol(row.prerequisite_export_versions ?? {}),
+            row.target_repository_id ?? null,
+            row.epic_export_lineage ? jsonCol(row.epic_export_lineage) : null,
+            row.export_marker ?? null,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID,
             row.created_at ?? new Date().toISOString()
@@ -3101,6 +3110,42 @@ export class RestoreService {
           ]
         );
       }
+
+      // 61. epic_export_runs
+      for (const row of await loadRows('epic_export_runs')) {
+        await tx.query(
+          `INSERT INTO epic_export_runs (
+             id, product_id, initiative_id, candidate_id, candidate_version,
+             candidate_digest, handoff_package_digest, disclosure_preview_digest,
+             conflict_preview_digest, operation_mode, status,
+             target_repository_id, target_container, target_commit_sha,
+             seed_evidence_id, seed_evidence_digest,
+             authorized_by, authorized_at, all_required_mappings_verified, payload_json
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb);`,
+          [
+            row.id,
+            row.product_id,
+            row.initiative_id,
+            row.candidate_id,
+            row.candidate_version,
+            row.candidate_digest,
+            row.handoff_package_digest,
+            row.disclosure_preview_digest,
+            row.conflict_preview_digest ?? null,
+            row.operation_mode,
+            row.status,
+            row.target_repository_id ?? null,
+            row.target_container,
+            row.target_commit_sha ?? null,
+            row.seed_evidence_id ?? null,
+            row.seed_evidence_digest ?? null,
+            row.authorized_by,
+            row.authorized_at,
+            row.all_required_mappings_verified,
+            jsonCol(row.payload_json)
+          ]
+        );
+      }
     });
 
     // Step 4: Post-Restore Verification
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
index 42fd4e0..6d2b094 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
@@ -39,6 +39,8 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type EpicExportRun,
+  type EpicExportRunId,
   type EpicDesignBriefRevision,
   type EpicDesignBriefRevisionId,
   type EpicSharedSolutionDesignRevision,
@@ -1886,4 +1888,44 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
     if (existing.length === 0) return 1;
     return Math.max(...existing.map((p) => p.packageVersion)) + 1;
   }
+
+  private epicExportRunsFilePath(candidateId: string): string {
+    return path.join(this.candidateApprovalsDir, `epic-export-runs-${candidateId}.json`);
+  }
+
+  async saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun> {
+    return this.withMutex(async () => {
+      const filePath = this.epicExportRunsFilePath(run.candidateId);
+      const existing = (await readJson<EpicExportRun[]>(filePath)) ?? [];
+      const next = [run, ...existing];
+      await writeJsonAtomic(filePath, next);
+      return run;
+    });
+  }
+
+  async getEpicExportRun(
+    runId: EpicExportRunId,
+    productId: ProductId
+  ): Promise<EpicExportRun | undefined> {
+    const files = await fs.readdir(this.candidateApprovalsDir).catch(() => [] as string[]);
+    for (const file of files) {
+      if (!file.startsWith('epic-export-runs-') || !file.endsWith('.json')) continue;
+      const list =
+        (await readJson<EpicExportRun[]>(path.join(this.candidateApprovalsDir, file))) ?? [];
+      const found = list.find((r) => r.id === runId && r.scope.productId === productId);
+      if (found) return found;
+    }
+    return undefined;
+  }
+
+  async listEpicExportRuns(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicExportRun[]> {
+    const existing =
+      (await readJson<EpicExportRun[]>(this.epicExportRunsFilePath(candidateId))) ?? [];
+    return existing
+      .filter((r) => r.scope.productId === productId && r.candidateId === candidateId)
+      .sort((a, b) => b.authorizedAt.localeCompare(a.authorizedAt) || b.id.localeCompare(a.id));
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
index 458ec01..3207319 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
@@ -4691,8 +4691,29 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
           exportedBy: h.exportedBy,
           externalWorkItemId: h.externalWorkItemId,
           externalUrl: h.externalUrl,
-          updateRationale: h.updateRationale
+          updateRationale: h.updateRationale,
+          ...(h.epicExportLineage
+            ? {
+                epicExportLineage: {
+                  ...h.epicExportLineage,
+                  designAssetRefs: h.epicExportLineage.designAssetRefs
+                    ? [...h.epicExportLineage.designAssetRefs]
+                    : undefined
+                }
+              }
+            : {})
         })),
+        targetRepositoryId: mapping.targetRepositoryId,
+        ...(mapping.epicExportLineage
+          ? {
+              epicExportLineage: {
+                ...mapping.epicExportLineage,
+                designAssetRefs: mapping.epicExportLineage.designAssetRefs
+                  ? [...mapping.epicExportLineage.designAssetRefs]
+                  : undefined
+              }
+            }
+          : {}),
         scope: effectiveScope
       };
       await writeJsonExclusive(filePath, payload);
@@ -4752,9 +4773,12 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
             exportedBy: createActorId(h.exportedBy),
             externalWorkItemId: h.externalWorkItemId,
             externalUrl: h.externalUrl,
-            updateRationale: h.updateRationale
+            updateRationale: h.updateRationale,
+            epicExportLineage: h.epicExportLineage
           }))
         : undefined,
+      targetRepositoryId: record.targetRepositoryId,
+      epicExportLineage: record.epicExportLineage,
       scope: recordScope
     });
   }
@@ -4863,8 +4887,29 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
         exportedBy: h.exportedBy,
         externalWorkItemId: h.externalWorkItemId,
         externalUrl: h.externalUrl,
-        updateRationale: h.updateRationale
+        updateRationale: h.updateRationale,
+        ...(h.epicExportLineage
+          ? {
+              epicExportLineage: {
+                ...h.epicExportLineage,
+                designAssetRefs: h.epicExportLineage.designAssetRefs
+                  ? [...h.epicExportLineage.designAssetRefs]
+                  : undefined
+              }
+            }
+          : {})
       })),
+      targetRepositoryId: mapping.targetRepositoryId,
+      ...(mapping.epicExportLineage
+        ? {
+            epicExportLineage: {
+              ...mapping.epicExportLineage,
+              designAssetRefs: mapping.epicExportLineage.designAssetRefs
+                ? [...mapping.epicExportLineage.designAssetRefs]
+                : undefined
+            }
+          }
+        : {}),
       scope: effectiveScope
     };
     await writeJsonAtomic(filePath, payload);
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
index 93c9ef6..cec615a 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
@@ -41,6 +41,8 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type EpicExportRun,
+  type EpicExportRunId,
   type EpicDesignBriefRevision,
   type EpicDesignBriefRevisionId,
   type EpicSharedSolutionDesignRevision,
@@ -2829,4 +2831,66 @@ export class PostgresEpicCompilationRepository implements IEpicCompilationReposi
     const maxVer = res.rows[0]?.max_ver ?? 0;
     return Number(maxVer) + 1;
   }
+
+  async saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun> {
+    await this.db.query(
+      `INSERT INTO epic_export_runs (
+         id, product_id, initiative_id, candidate_id, candidate_version,
+         candidate_digest, handoff_package_digest, disclosure_preview_digest,
+         conflict_preview_digest, operation_mode, status,
+         target_repository_id, target_container, target_commit_sha,
+         seed_evidence_id, seed_evidence_digest,
+         authorized_by, authorized_at, all_required_mappings_verified, payload_json
+       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb)`,
+      [
+        run.id,
+        run.scope.productId,
+        run.scope.initiativeId,
+        run.candidateId,
+        run.candidateVersion,
+        run.candidateDigest,
+        run.handoffPackageDigest,
+        run.disclosurePreviewDigest,
+        run.conflictPreviewDigest ?? null,
+        run.operationMode,
+        run.status,
+        run.targetRepositoryId ?? null,
+        run.targetContainer,
+        run.targetCommitSha ?? null,
+        run.seedEvidenceId ?? null,
+        run.seedEvidenceDigest ?? null,
+        run.authorizedBy,
+        run.authorizedAt,
+        run.allRequiredMappingsVerified,
+        JSON.stringify(run)
+      ]
+    );
+    return run;
+  }
+
+  async getEpicExportRun(
+    runId: EpicExportRunId,
+    productId: ProductId
+  ): Promise<EpicExportRun | undefined> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_export_runs
+       WHERE id = $1 AND product_id = $2`,
+      [runId, productId]
+    );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<EpicExportRun>(res.rows[0].payload_json);
+  }
+
+  async listEpicExportRuns(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicExportRun[]> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_export_runs
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY authorized_at DESC, id DESC`,
+      [candidateId, productId]
+    );
+    return res.rows.map((r) => parsePayload<EpicExportRun>(r.payload_json));
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
index 60c40f3..8225c54 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
@@ -6411,8 +6411,9 @@ export class PostgresRequirementsRepository
          exported_at, exported_by, metadata, export_version, story_version,
          requirement_revision_ids, policy_constraint_revision_ids, history,
          export_content_hash_version, prerequisite_export_versions,
+         target_repository_id, epic_export_lineage, export_marker,
          product_id, initiative_id, created_at, updated_at
-       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, NOW(), NOW());`,
+       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, NOW(), NOW());`,
       [
         mapping.id,
         mapping.storyId,
@@ -6434,6 +6435,9 @@ export class PostgresRequirementsRepository
         JSON.stringify(mapping.history ?? []),
         mapping.exportContentHashVersion ?? 1,
         JSON.stringify(mapping.prerequisiteExportVersions ?? {}),
+        mapping.targetRepositoryId ?? null,
+        mapping.epicExportLineage ? JSON.stringify(mapping.epicExportLineage) : null,
+        mapping.epicExportLineage?.exportMarker ?? null,
         scope.productId,
         scope.initiativeId
       ]
@@ -6466,6 +6470,8 @@ export class PostgresRequirementsRepository
       history?: BacklogExportHistoryEntry[];
       export_content_hash_version?: number;
       prerequisite_export_versions?: Record<string, number> | null;
+      target_repository_id?: string | null;
+      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -6474,6 +6480,7 @@ export class PostgresRequirementsRepository
               exported_at, exported_by, metadata, export_version, story_version,
               requirement_revision_ids, policy_constraint_revision_ids, history,
               export_content_hash_version, prerequisite_export_versions,
+              target_repository_id, epic_export_lineage,
               product_id, initiative_id
        FROM backlog_export_mappings WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
       [id, effectiveScope.productId, effectiveScope.initiativeId]
@@ -6511,6 +6518,8 @@ export class PostgresRequirementsRepository
         Object.keys(row.prerequisite_export_versions).length > 0
           ? (row.prerequisite_export_versions as Record<string, number>)
           : undefined,
+      targetRepositoryId: row.target_repository_id ?? undefined,
+      epicExportLineage: row.epic_export_lineage ?? undefined,
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
@@ -6545,6 +6554,8 @@ export class PostgresRequirementsRepository
       history?: BacklogExportHistoryEntry[];
       export_content_hash_version?: number;
       prerequisite_export_versions?: Record<string, number> | null;
+      target_repository_id?: string | null;
+      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -6553,6 +6564,7 @@ export class PostgresRequirementsRepository
               exported_at, exported_by, metadata, export_version, story_version,
               requirement_revision_ids, policy_constraint_revision_ids, history,
               export_content_hash_version, prerequisite_export_versions,
+              target_repository_id, epic_export_lineage,
               product_id, initiative_id
        FROM backlog_export_mappings
        WHERE provider = $1 AND external_container = $2 AND story_id = $3 AND product_id = $4 AND initiative_id = $5;`,
@@ -6597,6 +6609,8 @@ export class PostgresRequirementsRepository
         Object.keys(row.prerequisite_export_versions).length > 0
           ? (row.prerequisite_export_versions as Record<string, number>)
           : undefined,
+      targetRepositoryId: row.target_repository_id ?? undefined,
+      epicExportLineage: row.epic_export_lineage ?? undefined,
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
@@ -6653,6 +6667,8 @@ export class PostgresRequirementsRepository
       history?: BacklogExportHistoryEntry[];
       export_content_hash_version?: number;
       prerequisite_export_versions?: Record<string, number> | null;
+      target_repository_id?: string | null;
+      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -6661,6 +6677,7 @@ export class PostgresRequirementsRepository
               exported_at, exported_by, metadata, export_version, story_version,
               requirement_revision_ids, policy_constraint_revision_ids, history,
               export_content_hash_version, prerequisite_export_versions,
+              target_repository_id, epic_export_lineage,
               product_id, initiative_id
        FROM backlog_export_mappings
        ${whereClause}
@@ -6701,6 +6718,8 @@ export class PostgresRequirementsRepository
             Object.keys(row.prerequisite_export_versions).length > 0
               ? (row.prerequisite_export_versions as Record<string, number>)
               : undefined,
+          targetRepositoryId: row.target_repository_id ?? undefined,
+          epicExportLineage: row.epic_export_lineage ?? undefined,
           scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
         })
       )
@@ -6737,8 +6756,9 @@ export class PostgresRequirementsRepository
                story_version, requirement_revision_ids, policy_constraint_revision_ids,
                export_content_hash, exported_at, exported_by, external_work_item_id,
                external_url, update_rationale, export_content_hash_version,
-               prerequisite_export_versions, product_id, initiative_id, created_at
-             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW());`,
+               prerequisite_export_versions, target_repository_id, epic_export_lineage, export_marker,
+               product_id, initiative_id, created_at
+             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, NOW());`,
             [
               `${mapping.id}-v${snapshot.exportVersion}`,
               mapping.id,
@@ -6758,6 +6778,9 @@ export class PostgresRequirementsRepository
               snapshot.updateRationale ?? null,
               snapshot.exportContentHashVersion ?? 1,
               JSON.stringify(snapshot.prerequisiteExportVersions ?? {}),
+              mapping.targetRepositoryId ?? null,
+              snapshot.epicExportLineage ? JSON.stringify(snapshot.epicExportLineage) : null,
+              snapshot.epicExportLineage?.exportMarker ?? null,
               scope.productId,
               scope.initiativeId
             ]
@@ -6781,8 +6804,11 @@ export class PostgresRequirementsRepository
              history = $12,
              export_content_hash_version = $13,
              prerequisite_export_versions = $14,
+             target_repository_id = $15,
+             epic_export_lineage = $16,
+             export_marker = $17,
              updated_at = NOW()
-         WHERE id = $15 AND product_id = $16 AND initiative_id = $17;`,
+         WHERE id = $18 AND product_id = $19 AND initiative_id = $20;`,
         [
           mapping.baselineId,
           mapping.externalWorkItemId,
@@ -6800,6 +6826,9 @@ export class PostgresRequirementsRepository
           JSON.stringify(mapping.history ?? []),
           mapping.exportContentHashVersion ?? 1,
           JSON.stringify(mapping.prerequisiteExportVersions ?? {}),
+          mapping.targetRepositoryId ?? null,
+          mapping.epicExportLineage ? JSON.stringify(mapping.epicExportLineage) : null,
+          mapping.epicExportLineage?.exportMarker ?? null,
           mapping.id,
           scope.productId,
           scope.initiativeId
diff --git a/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts b/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts
index 03403f5..4960247 100644
--- a/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts
+++ b/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts
@@ -1,18 +1,46 @@
 import type {
   IBacklogExportGateway,
   ExportWorkItemParams,
-  ExportWorkItemResult
+  ExportWorkItemResult,
+  RemoteWorkItemSnapshot,
+  TargetPermissionCheckResult
 } from '../../src/application/ports/backlog/IBacklogExportGateway.js';
-import type { BacklogExportMapping } from '@solutions-studio/domain';
+import {
+  buildStableExportMarker,
+  computeRemoteIssueContentHash,
+  escapeMarkdownHeadingText,
+  renderSdlcGitHubIssue,
+  type BacklogExportMapping
+} from '@solutions-studio/domain';
+
+function parseProvenance(body: string): Record<string, unknown> | undefined {
+  const match =
+    /<!--\s*solutions-studio-provenance:start\s*([\s\S]*?)\s*solutions-studio-provenance:end\s*-->/.exec(
+      body
+    );
+  if (!match?.[1]) return undefined;
+  try {
+    const parsed = JSON.parse(match[1]);
+    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
+  } catch {
+    return undefined;
+  }
+}
 
 export class FakeBacklogExportGateway implements IBacklogExportGateway {
   public readonly providerId: string;
   public createCalls: ExportWorkItemParams[] = [];
   public updateCalls: (ExportWorkItemParams & { existingMapping: BacklogExportMapping })[] = [];
+  public existingRemoteItems = new Map<string, ExportWorkItemResult>();
 
   private nextWorkItemId = 100;
   private queuedErrors: Error[] = [];
   private cannedResults = new Map<string, ExportWorkItemResult>();
+  private remoteSnapshots = new Map<string, RemoteWorkItemSnapshot>();
+  private remoteByMarker = new Map<string, string>();
+  private targetPermissionOverride: TargetPermissionCheckResult | undefined;
+  private getWorkItemError: Error | undefined;
+  private commitThenFailMap = new Map<string, Error>();
 
   constructor(providerId = 'fake') {
     this.providerId = providerId;
@@ -22,10 +50,107 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
     this.queuedErrors.push(error);
   }
 
+  queueCommitThenFailCreate(storyId: string, error: Error): void {
+    this.commitThenFailMap.set(storyId, error);
+  }
+
   setResultForStory(storyId: string, result: ExportWorkItemResult): void {
     this.cannedResults.set(storyId, result);
   }
 
+  setTargetPermissions(result: TargetPermissionCheckResult | undefined): void {
+    this.targetPermissionOverride = result;
+  }
+
+  setGetWorkItemError(error: Error | undefined): void {
+    this.getWorkItemError = error;
+  }
+
+  editRemoteIssue(
+    externalWorkItemId: string,
+    patch: { readonly title?: string; readonly body?: string; readonly state?: 'open' | 'closed' }
+  ): void {
+    const existing = this.remoteSnapshots.get(externalWorkItemId);
+    if (!existing) {
+      throw new Error(`No fake remote issue '${externalWorkItemId}' to edit`);
+    }
+    const title = patch.title ?? existing.title;
+    const body = patch.body ?? existing.body;
+    const state = patch.state ?? existing.state;
+    this.remoteSnapshots.set(externalWorkItemId, {
+      ...existing,
+      title,
+      body,
+      state,
+      remoteContentSha256: computeRemoteIssueContentHash(title, body),
+      parsedProvenance: parseProvenance(body)
+    });
+  }
+
+  deleteRemoteIssue(externalWorkItemId: string): void {
+    this.remoteSnapshots.delete(externalWorkItemId);
+  }
+
+  seedRemoteIssue(snapshot: RemoteWorkItemSnapshot, exportMarker?: string): void {
+    this.remoteSnapshots.set(snapshot.externalWorkItemId, snapshot);
+    const marker =
+      exportMarker ??
+      (typeof snapshot.parsedProvenance?.exportMarker === 'string'
+        ? snapshot.parsedProvenance.exportMarker
+        : undefined);
+    if (marker) {
+      this.remoteByMarker.set(marker, snapshot.externalWorkItemId);
+    }
+  }
+
+  private renderTitleAndBody(params: ExportWorkItemParams): {
+    title: string;
+    body: string;
+    exportMarker?: string;
+  } {
+    const sdlc = params.payload.sdlcContext;
+    if (sdlc) {
+      const rendered = renderSdlcGitHubIssue(
+        {
+          targetContainer: params.targetContainer,
+          story: params.payload.story,
+          baseline: params.payload.baseline,
+          requirements: params.payload.requirements,
+          policyConstraints: params.payload.policyConstraints,
+          engineeringDecisions: params.payload.engineeringDecisions,
+          prerequisites: params.payload.prerequisites.map((p) => ({
+            storyId: p.storyId,
+            externalWorkItemId: p.externalWorkItemId,
+            externalContainer: p.externalContainer,
+            isHumanGateOrTracker: p.isHumanGateOrTracker,
+            title: p.title
+          })),
+          storyContentHash: params.payload.contentHash,
+          sdlcContext: sdlc
+        },
+        { mode: 'executable' }
+      );
+      const marker =
+        sdlc.exportMarker ??
+        (sdlc.productId && sdlc.initiativeId
+          ? buildStableExportMarker({
+              productId: sdlc.productId,
+              initiativeId: sdlc.initiativeId,
+              storyId: params.payload.story.id
+            })
+          : undefined);
+      return {
+        title: rendered.title,
+        body: rendered.body,
+        exportMarker: marker
+      };
+    }
+
+    const title = `[${params.payload.story.id}] ${escapeMarkdownHeadingText(params.payload.story.title)}`;
+    const body = `${params.payload.story.gherkinText}\n<!-- contentHash:${params.payload.contentHash} -->`;
+    return { title, body };
+  }
+
   async createWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult> {
     this.createCalls.push(params);
 
@@ -34,20 +159,63 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
       throw error;
     }
 
+    const { title, body, exportMarker } = this.renderTitleAndBody(params);
+
+    if (this.commitThenFailMap.has(params.payload.story.id)) {
+      const idNum = ++this.nextWorkItemId;
+      const extId = String(idNum);
+      const url = `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`;
+      const sha = computeRemoteIssueContentHash(title, body);
+      this.seedRemoteIssue(
+        {
+          externalWorkItemId: extId,
+          externalUrl: url,
+          state: 'open',
+          title,
+          body,
+          remoteContentSha256: sha,
+          parsedProvenance: parseProvenance(body)
+        },
+        exportMarker
+      );
+      const err = this.commitThenFailMap.get(params.payload.story.id)!;
+      this.commitThenFailMap.delete(params.payload.story.id);
+      throw err;
+    }
+
     if (this.cannedResults.has(params.payload.story.id)) {
       return this.cannedResults.get(params.payload.story.id)!;
     }
 
     const idNum = ++this.nextWorkItemId;
+    const extId = String(idNum);
+    const url = `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`;
+    const sha = computeRemoteIssueContentHash(title, body);
+    this.seedRemoteIssue(
+      {
+        externalWorkItemId: extId,
+        externalUrl: url,
+        state: 'open',
+        title,
+        body,
+        remoteContentSha256: sha,
+        parsedProvenance: parseProvenance(body)
+      },
+      exportMarker
+    );
+
     return {
-      externalWorkItemId: String(idNum),
-      externalUrl: `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`,
+      externalWorkItemId: extId,
+      externalUrl: url,
+      title,
+      body,
+      remoteContentSha256: sha,
       metadata: { issueNumber: idNum }
     };
   }
 
   async updateWorkItem(
-    params: ExportWorkItemParams & { existingMapping: BacklogExportMapping }
+    params: ExportWorkItemParams & { readonly existingMapping: BacklogExportMapping }
   ): Promise<ExportWorkItemResult> {
     this.updateCalls.push(params);
 
@@ -60,21 +228,108 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
       return this.cannedResults.get(params.payload.story.id)!;
     }
 
+    const { title, body, exportMarker } = this.renderTitleAndBody(params);
+    const extId = params.existingMapping.externalWorkItemId;
+    const url =
+      params.existingMapping.externalUrl ??
+      `https://fake-backlog.test/${params.targetContainer}/items/${extId}`;
+    const sha = computeRemoteIssueContentHash(title, body);
+    this.seedRemoteIssue(
+      {
+        externalWorkItemId: extId,
+        externalUrl: url,
+        state: 'open',
+        title,
+        body,
+        remoteContentSha256: sha,
+        parsedProvenance: parseProvenance(body)
+      },
+      exportMarker
+    );
+
     return {
-      externalWorkItemId: params.existingMapping.externalWorkItemId,
-      externalUrl:
-        params.existingMapping.externalUrl ??
-        `https://fake-backlog.test/${params.targetContainer}/items/${params.existingMapping.externalWorkItemId}`,
+      externalWorkItemId: extId,
+      externalUrl: url,
+      title,
+      body,
+      remoteContentSha256: sha,
       metadata: { updated: true }
     };
   }
 
-  public existingRemoteItems = new Map<string, ExportWorkItemResult>();
-
   async findWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined> {
+    const sdlc = params.payload.sdlcContext;
+    const marker =
+      sdlc?.exportMarker ??
+      (sdlc?.productId && sdlc?.initiativeId
+        ? buildStableExportMarker({
+            productId: sdlc.productId,
+            initiativeId: sdlc.initiativeId,
+            storyId: params.payload.story.id
+          })
+        : undefined);
+    if (marker) {
+      const found = await this.findWorkItemByMarker({
+        targetContainer: params.targetContainer,
+        exportMarker: marker,
+        storyId: params.payload.story.id,
+        baselineId: params.payload.baseline.id
+      });
+      if (found) {
+        return {
+          externalWorkItemId: found.externalWorkItemId,
+          externalUrl: found.externalUrl,
+          title: found.title,
+          body: found.body,
+          remoteContentSha256: found.remoteContentSha256,
+          metadata: { issueNumber: Number(found.externalWorkItemId), state: found.state }
+        };
+      }
+    }
     return this.existingRemoteItems.get(params.payload.story.id);
   }
 
+  async getWorkItem(params: {
+    readonly targetContainer: string;
+    readonly externalWorkItemId: string;
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    if (this.getWorkItemError) {
+      throw this.getWorkItemError;
+    }
+    return this.remoteSnapshots.get(params.externalWorkItemId);
+  }
+
+  async findWorkItemByMarker(params: {
+    readonly targetContainer: string;
+    readonly exportMarker: string;
+    readonly storyId?: string;
+    readonly baselineId?: string;
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    const id = this.remoteByMarker.get(params.exportMarker);
+    if (id) {
+      return this.remoteSnapshots.get(id);
+    }
+    for (const snapshot of this.remoteSnapshots.values()) {
+      if (snapshot.parsedProvenance?.exportMarker === params.exportMarker) {
+        return snapshot;
+      }
+    }
+    return undefined;
+  }
+
+  async verifyTargetPermissions(params: {
+    readonly targetContainer: string;
+  }): Promise<TargetPermissionCheckResult> {
+    if (this.targetPermissionOverride) {
+      return this.targetPermissionOverride;
+    }
+    return {
+      permitted: true,
+      repositorySlug: params.targetContainer,
+      permissions: { push: true, triage: true, maintain: true, admin: false }
+    };
+  }
+
   async checkHealth(): Promise<{
     status: 'healthy' | 'degraded' | 'unhealthy';
     provider: string;
@@ -93,5 +348,10 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
     this.queuedErrors = [];
     this.cannedResults.clear();
     this.existingRemoteItems.clear();
+    this.remoteSnapshots.clear();
+    this.remoteByMarker.clear();
+    this.targetPermissionOverride = undefined;
+    this.getWorkItemError = undefined;
+    this.commitThenFailMap.clear();
   }
 }
diff --git a/apps/orchestrator/test/support/GitHubHttpStubServer.ts b/apps/orchestrator/test/support/GitHubHttpStubServer.ts
index a45c77f..429e2cf 100644
--- a/apps/orchestrator/test/support/GitHubHttpStubServer.ts
+++ b/apps/orchestrator/test/support/GitHubHttpStubServer.ts
@@ -93,6 +93,43 @@ export class GitHubHttpStubServer {
 
           // 3. Default GitHub REST API emulation
           const url = req.url || '';
+          const pathOnly = url.split('?')[0];
+          if (req.method === 'GET' && /^\/repos\/[^/]+\/[^/]+$/.test(pathOnly)) {
+            const parts = pathOnly.split('/');
+            const fullName = `${parts[2]}/${parts[3]}`;
+            this.sendResponse(res, {
+              status: 200,
+              headers: { 'content-type': 'application/json' },
+              body: {
+                full_name: fullName,
+                archived: false,
+                has_issues: true,
+                permissions: { push: true, triage: true, maintain: false, admin: false }
+              }
+            });
+            return;
+          }
+
+          if (req.method === 'GET' && /\/issues\/\d+$/.test(pathOnly)) {
+            const parts = pathOnly.split('/');
+            const issueNum = parseInt(parts[parts.length - 1], 10);
+            const found = this.issues.find((i) => i.number === issueNum);
+            if (!found) {
+              this.sendResponse(res, {
+                status: 404,
+                headers: { 'content-type': 'application/json' },
+                body: { message: 'Not Found' }
+              });
+              return;
+            }
+            this.sendResponse(res, {
+              status: 200,
+              headers: { 'content-type': 'application/json' },
+              body: found
+            });
+            return;
+          }
+
           if (req.method === 'GET' && url.includes('/issues')) {
             this.sendResponse(res, {
               status: 200,
diff --git a/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts b/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts
index 3195d67..f2a3706 100644
--- a/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts
+++ b/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts
@@ -602,4 +602,118 @@ describe('GitHubIssuesBacklogExportAdapter Contract & Protocol Tests', () => {
       SdlcIssueRenderBlockedError
     );
   });
+
+  it('verifies target permissions with dedicated export token without falling back to readToken', async () => {
+    const adapterMissingExport = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_only_token'
+    });
+    const missingRes = await adapterMissingExport.verifyTargetPermissions({
+      targetContainer: 'acme/security-app'
+    });
+    expect(missingRes.permitted).toBe(false);
+    expect(missingRes.blockerCode).toBe('EXPORT_CREDENTIALS_UNCONFIGURED');
+
+    stubServer.on('GET', '/repos/acme/archived-repo', () => ({
+      status: 200,
+      body: {
+        full_name: 'acme/archived-repo',
+        archived: true,
+        has_issues: true,
+        permissions: { push: true }
+      }
+    }));
+
+    const adapterWithExport = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_only_token',
+      exportToken: 'ghp_export_write_token'
+    });
+
+    const archivedRes = await adapterWithExport.verifyTargetPermissions({
+      targetContainer: 'acme/archived-repo'
+    });
+    expect(archivedRes.permitted).toBe(false);
+    expect(archivedRes.blockerCode).toBe('TARGET_PERMISSION_DENIED');
+
+    const okRes = await adapterWithExport.verifyTargetPermissions({
+      targetContainer: 'acme/security-app'
+    });
+    expect(okRes.permitted).toBe(true);
+  });
+
+  it('getWorkItem returns snapshot on 200, undefined on 404, and throws on 500 (fail-closed)', async () => {
+    stubServer.issues.push({
+      id: 901,
+      number: 77,
+      title: '[STORY-1] Test',
+      body: 'Body content\n<!-- solutions-studio-provenance:start\n{"storyId":"STORY-1","renderedContentHash":"' + 'a'.repeat(64) + '"}\nsolutions-studio-provenance:end -->',
+      html_url: 'https://github.com/acme/security-app/issues/77',
+      state: 'open'
+    });
+
+    const adapter = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_token'
+    });
+
+    const found = await adapter.getWorkItem({
+      targetContainer: 'acme/security-app',
+      externalWorkItemId: '77'
+    });
+    expect(found?.externalWorkItemId).toBe('77');
+    expect(found?.parsedProvenance?.storyId).toBe('STORY-1');
+    expect(found?.remoteContentSha256).toMatch(/^[a-f0-9]{64}$/);
+
+    const missing = await adapter.getWorkItem({
+      targetContainer: 'acme/security-app',
+      externalWorkItemId: '9999'
+    });
+    expect(missing).toBeUndefined();
+
+    stubServer.queueResponse(500, { message: 'Internal Server Error' });
+    await expect(
+      adapter.getWorkItem({
+        targetContainer: 'acme/security-app',
+        externalWorkItemId: '77'
+      })
+    ).rejects.toThrow(/500/);
+  });
+
+  it('findWorkItemByMarker skips pull requests and matches exact exportMarker', async () => {
+    const marker = 'solutions-studio:export:v1:prod-1:init-1:STORY-1';
+    stubServer.on('GET', '/repos/acme/security-app/issues', () => ({
+      status: 200,
+      body: [
+        {
+          id: 1,
+          number: 10,
+          title: '[STORY-1] PR',
+          body: `<!-- solutions-studio-provenance:start\n{"exportMarker":"${marker}"}\nsolutions-studio-provenance:end -->`,
+          html_url: 'https://github.com/acme/security-app/pull/10',
+          state: 'open',
+          pull_request: { url: 'https://api.github.com/repos/acme/security-app/pulls/10' }
+        },
+        {
+          id: 2,
+          number: 11,
+          title: '[STORY-1] Real Issue',
+          body: `<!-- solutions-studio-provenance:start\n{"exportMarker":"${marker}","renderedContentHash":"${'b'.repeat(64)}"}\nsolutions-studio-provenance:end -->`,
+          html_url: 'https://github.com/acme/security-app/issues/11',
+          state: 'open'
+        }
+      ]
+    }));
+
+    const adapter = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_token'
+    });
+
+    const found = await adapter.findWorkItemByMarker({
+      targetContainer: 'acme/security-app',
+      exportMarker: marker
+    });
+    expect(found?.externalWorkItemId).toBe('11');
+  });
 });
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index fa0e22e..ef56499 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(35);
+        expect(status.currentVersion).toBe(36);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(35);
+        expect(readyBody.database?.details?.currentMigration).toBe(36);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 2e5e2c7..ad22774 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(35);
+    expect(statusAfter.currentVersion).toBe(36);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
@@ -65,6 +65,7 @@ describe('SchemaMigrationRunner', () => {
     expect(tableNames).toContain('governance_approvals');
     expect(tableNames).toContain('backlog_export_mappings');
     expect(tableNames).toContain('backlog_export_history');
+    expect(tableNames).toContain('epic_export_runs');
     expect(tableNames).toContain('schema_migrations');
   }, 30000);
 
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index 7ec94e0..3008a21 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(35);
+      expect(readyBody.database?.details?.currentMigration).toBe(36);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/epic/api/epicCompilationApi.ts b/apps/web/src/features/epic/api/epicCompilationApi.ts
index 002f25c..001e4ee 100644
--- a/apps/web/src/features/epic/api/epicCompilationApi.ts
+++ b/apps/web/src/features/epic/api/epicCompilationApi.ts
@@ -74,7 +74,13 @@ import type {
   ApproveSourceDisclosureExcerptResponseDto,
   ListApprovedSourceDisclosureExcerptsResponseDto,
   PreviewSdlcGitHubIssuesRequestDto,
-  PreviewSdlcGitHubIssuesResponseDto
+  PreviewSdlcGitHubIssuesResponseDto,
+  PreviewEpicExportRequestDto,
+  PreviewEpicExportResponseDto,
+  ExecuteEpicExportRequestDto,
+  EpicExportRunDto,
+  ListEpicExportRunsResponseDto,
+  BaselineExportStalenessReportDto
 } from '@solutions-studio/contracts';
 import { apiClient, apiFetchBlob, apiFetchText } from '../../review/api/client';
 
@@ -877,3 +883,65 @@ export async function previewSdlcGitHubIssues(
     }
   );
 }
+
+export async function previewEpicExport(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: PreviewEpicExportRequestDto = {}
+): Promise<PreviewEpicExportResponseDto> {
+  return apiClient<PreviewEpicExportResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/preview`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function executeEpicExport(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: ExecuteEpicExportRequestDto
+): Promise<EpicExportRunDto> {
+  return apiClient<EpicExportRunDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/execute`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function listEpicExportRuns(
+  productId: string,
+  initiativeId: string,
+  candidateId: string
+): Promise<ListEpicExportRunsResponseDto> {
+  return apiClient<ListEpicExportRunsResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/runs`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
+
+export async function getEpicExportStaleness(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  options: { readonly inspectRemote?: boolean } = {}
+): Promise<BaselineExportStalenessReportDto> {
+  const qs = options.inspectRemote ? '?inspectRemote=true' : '';
+  return apiClient<BaselineExportStalenessReportDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/staleness${qs}`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
diff --git a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
index ad2ba49..28728a9 100644
--- a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
+++ b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
@@ -24,6 +24,7 @@ import { StorySetPanel } from './StorySetPanel';
 import { IndependentReviewPanel } from './IndependentReviewPanel';
 import { EpicAcceptanceContractPanel } from './EpicAcceptanceContractPanel';
 import { EpicHandoffPackagePanel } from './EpicHandoffPackagePanel';
+import { EpicGitHubExportPanel } from './EpicGitHubExportPanel';
 
 export interface EpicCompilationWorkspaceProps {
   readonly productId?: string;
@@ -538,6 +539,12 @@ export function EpicCompilationWorkspace({
                   candidate={detail.candidate}
                   onUpdated={() => refreshList(detail.candidate.id)}
                 />
+                <EpicGitHubExportPanel
+                  productId={productId}
+                  initiativeId={initiativeId}
+                  candidate={detail.candidate}
+                  onUpdated={() => refreshList(detail.candidate.id)}
+                />
               </>
             )}
           </section>
diff --git a/apps/web/test/unit/handoffApi.test.ts b/apps/web/test/unit/handoffApi.test.ts
index 0fc817b..ceec288 100644
--- a/apps/web/test/unit/handoffApi.test.ts
+++ b/apps/web/test/unit/handoffApi.test.ts
@@ -438,6 +438,7 @@ describe('handoffApi', () => {
       staleCount: 1,
       impactedCount: 0,
       unexportedCount: 0,
+      conflictedCount: 0,
       stories: [
         {
           storyId: 'STORY-1',
diff --git a/apps/web/test/unit/useHandoffState.test.ts b/apps/web/test/unit/useHandoffState.test.ts
index 0d2dbdf..6add7f2 100644
--- a/apps/web/test/unit/useHandoffState.test.ts
+++ b/apps/web/test/unit/useHandoffState.test.ts
@@ -499,6 +499,7 @@ describe('useHandoffState', () => {
       staleCount: 0,
       impactedCount: 0,
       unexportedCount: 0,
+      conflictedCount: 0,
       stories: [
         {
           storyId: 'STORY-BASE-001-1',
diff --git a/packages/contracts/src/backlog/dto.ts b/packages/contracts/src/backlog/dto.ts
index f74a82f..9206028 100644
--- a/packages/contracts/src/backlog/dto.ts
+++ b/packages/contracts/src/backlog/dto.ts
@@ -1,5 +1,7 @@
 import type { z } from 'zod';
 import type {
+  EpicExportDesignAssetRefDtoSchema,
+  EpicExportMappingLineageDtoSchema,
   BacklogExportHistoryEntryDtoSchema,
   BacklogExportMappingDtoSchema,
   ExportStalenessClassificationDtoSchema,
@@ -22,6 +24,8 @@ import type {
   BacklogExportMappingListResponseDtoSchema
 } from './schemas.js';
 
+export type EpicExportDesignAssetRefDto = z.infer<typeof EpicExportDesignAssetRefDtoSchema>;
+export type EpicExportMappingLineageDto = z.infer<typeof EpicExportMappingLineageDtoSchema>;
 export type BacklogExportHistoryEntryDto = z.infer<typeof BacklogExportHistoryEntryDtoSchema>;
 export type BacklogExportMappingDto = z.infer<typeof BacklogExportMappingDtoSchema>;
 export type ExportStalenessClassificationDto = z.infer<
diff --git a/packages/contracts/src/backlog/schemas.ts b/packages/contracts/src/backlog/schemas.ts
index 4e102cc..4a784dc 100644
--- a/packages/contracts/src/backlog/schemas.ts
+++ b/packages/contracts/src/backlog/schemas.ts
@@ -6,6 +6,36 @@ const InstantDtoSchema = z.string().refine(isValidInstant, {
   message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
 });
 
+export const EpicExportDesignAssetRefDtoSchema = z.object({
+  designArtifactId: z.string().min(1),
+  designRevisionId: z.string().min(1),
+  assetRelativePath: z.string().min(1),
+  contentHash: z.string().min(1),
+  locatorRef: z.string().min(1)
+});
+
+export const EpicExportMappingLineageDtoSchema = z.object({
+  candidateId: z.string().min(1),
+  candidateVersion: z.number().int().positive(),
+  candidateDigest: z.string().min(1),
+  handoffPackageDigest: z.string().min(1),
+  targetCommitSha: z.string().min(1).optional(),
+  seedEvidenceId: z.string().min(1).optional(),
+  seedEvidenceDigest: z.string().min(1).optional(),
+  policyRevisionId: z.string().min(1).optional(),
+  effectivePolicyDigest: z.string().min(1).optional(),
+  architectureFoundationRevisionId: z.string().min(1).optional(),
+  architectureFoundationContentDigest: z.string().min(1).optional(),
+  visualIntentContractRevisionId: z.string().min(1).optional(),
+  visualIntentContractDigest: z.string().min(1).optional(),
+  designAssetRefs: z.array(EpicExportDesignAssetRefDtoSchema).optional(),
+  storyContentHash: z.string().min(1),
+  renderedContentHash: z.string(),
+  remoteContentSha256: z.string().min(1).optional(),
+  exportMarker: z.string().min(1),
+  isFinalIntegrationStory: z.boolean()
+});
+
 export const BacklogExportHistoryEntryDtoSchema = z.object({
   exportVersion: z.number().int().positive(),
   baselineId: z.string().min(1),
@@ -19,7 +49,8 @@ export const BacklogExportHistoryEntryDtoSchema = z.object({
   exportedBy: z.string().min(1),
   externalWorkItemId: z.string().min(1),
   externalUrl: z.string().url().optional(),
-  updateRationale: z.string().optional()
+  updateRationale: z.string().optional(),
+  epicExportLineage: EpicExportMappingLineageDtoSchema.optional()
 });
 
 export const BacklogExportMappingDtoSchema = z.object({
@@ -42,14 +73,16 @@ export const BacklogExportMappingDtoSchema = z.object({
   metadata: z.record(z.unknown()).optional(),
   history: z.array(BacklogExportHistoryEntryDtoSchema).optional().default([]),
   scope: InitiativeScopeDtoSchema.optional(),
-  targetRepositoryId: z.string().min(1).optional()
+  targetRepositoryId: z.string().min(1).optional(),
+  epicExportLineage: EpicExportMappingLineageDtoSchema.optional()
 });
 
 export const ExportStalenessClassificationDtoSchema = z.enum([
   'CURRENT',
   'STALE',
   'IMPACTED',
-  'UNEXPORTED'
+  'UNEXPORTED',
+  'CONFLICTED'
 ]);
 
 export const StalenessCauseCategoryDtoSchema = z.enum([
@@ -61,7 +94,15 @@ export const StalenessCauseCategoryDtoSchema = z.enum([
   'STORY_VERSION_SUPERSEDED',
   'CONTENT_HASH_MISMATCH',
   'PREREQUISITE_STALE',
-  'PREREQUISITE_VERSION_SUPERSEDED'
+  'PREREQUISITE_VERSION_SUPERSEDED',
+  'CANDIDATE_SUPERSEDED',
+  'ARCHITECTURE_POLICY_CHANGED',
+  'ARCHITECTURE_FOUNDATION_CHANGED',
+  'GREENFIELD_SEED_EVIDENCE_CHANGED',
+  'DESIGN_REVISION_CHANGED',
+  'EXTERNAL_ISSUE_EDITED',
+  'EXTERNAL_ISSUE_MISSING',
+  'EXTERNAL_ISSUE_CLOSED'
 ]);
 
 export const StalenessCauseDtoSchema = z.object({
@@ -81,7 +122,8 @@ export const ExportedStoryLineageDtoSchema = z.object({
   prerequisiteExportVersions: z.record(z.number().int().positive()).optional(),
   exportedAt: InstantDtoSchema,
   externalWorkItemId: z.string().min(1),
-  externalUrl: z.string().url().optional()
+  externalUrl: z.string().url().optional(),
+  epicExportLineage: EpicExportMappingLineageDtoSchema.optional()
 });
 
 export const AdvisorySemanticImpactResultDtoSchema = z.object({
@@ -111,6 +153,8 @@ export const BaselineExportStalenessReportDtoSchema = z.object({
   staleCount: z.number().int().nonnegative(),
   impactedCount: z.number().int().nonnegative(),
   unexportedCount: z.number().int().nonnegative(),
+  conflictedCount: z.number().int().nonnegative().optional().default(0),
+  conflictPreviewDigest: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
   stories: z.array(StoryExportStalenessReportDtoSchema)
 });
 
diff --git a/packages/contracts/src/epic-compilation/dto.ts b/packages/contracts/src/epic-compilation/dto.ts
index eac94b2..f88ebee 100644
--- a/packages/contracts/src/epic-compilation/dto.ts
+++ b/packages/contracts/src/epic-compilation/dto.ts
@@ -206,7 +206,18 @@ import type {
   SdlcGitHubIssueBlockerDtoSchema,
   SdlcGitHubIssuePrivacyPreviewDtoSchema,
   RenderedSdlcGitHubIssueDtoSchema,
-  PreviewSdlcGitHubIssuesResponseDtoSchema
+  PreviewSdlcGitHubIssuesResponseDtoSchema,
+  EpicExportBlockerDtoSchema,
+  EpicExportOperationModeDtoSchema,
+  EpicExportRunStatusDtoSchema,
+  EpicExportStoryItemStatusDtoSchema,
+  EpicExportStoryItemResultDtoSchema,
+  EpicExportRunDtoSchema,
+  PreviewEpicExportRequestDtoSchema,
+  PreviewEpicExportResponseDtoSchema,
+  ExecuteEpicExportRequestDtoSchema,
+  ListEpicExportRunsResponseDtoSchema,
+  GetEpicExportStalenessQueryDtoSchema
 } from './schemas.js';
 
 export type EpicCompilationStageKeyDto = z.infer<typeof EpicCompilationStageKeySchema>;
@@ -607,3 +618,14 @@ export type RenderedSdlcGitHubIssueDto = z.infer<typeof RenderedSdlcGitHubIssueD
 export type PreviewSdlcGitHubIssuesResponseDto = z.infer<
   typeof PreviewSdlcGitHubIssuesResponseDtoSchema
 >;
+export type EpicExportBlockerDto = z.infer<typeof EpicExportBlockerDtoSchema>;
+export type EpicExportOperationModeDto = z.infer<typeof EpicExportOperationModeDtoSchema>;
+export type EpicExportRunStatusDto = z.infer<typeof EpicExportRunStatusDtoSchema>;
+export type EpicExportStoryItemStatusDto = z.infer<typeof EpicExportStoryItemStatusDtoSchema>;
+export type EpicExportStoryItemResultDto = z.infer<typeof EpicExportStoryItemResultDtoSchema>;
+export type EpicExportRunDto = z.infer<typeof EpicExportRunDtoSchema>;
+export type PreviewEpicExportRequestDto = z.input<typeof PreviewEpicExportRequestDtoSchema>;
+export type PreviewEpicExportResponseDto = z.infer<typeof PreviewEpicExportResponseDtoSchema>;
+export type ExecuteEpicExportRequestDto = z.input<typeof ExecuteEpicExportRequestDtoSchema>;
+export type ListEpicExportRunsResponseDto = z.infer<typeof ListEpicExportRunsResponseDtoSchema>;
+export type GetEpicExportStalenessQueryDto = z.input<typeof GetEpicExportStalenessQueryDtoSchema>;
diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
index 4c35bd1..753a12a 100644
--- a/packages/contracts/src/epic-compilation/schemas.ts
+++ b/packages/contracts/src/epic-compilation/schemas.ts
@@ -1,4 +1,11 @@
 import { z } from 'zod';
+import {
+  BacklogExportMappingDtoSchema,
+  BaselineExportStalenessReportDtoSchema,
+  ExportStalenessClassificationDtoSchema,
+  StalenessCauseDtoSchema
+} from '../backlog/schemas.js';
+import { InitiativeScopeDtoSchema } from '../product/schemas.js';
 import {
   ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
   ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
@@ -3677,3 +3684,127 @@ export const PreviewSdlcGitHubIssuesResponseDtoSchema = z.object({
   issues: z.array(RenderedSdlcGitHubIssueDtoSchema),
   blockers: z.array(SdlcGitHubIssueBlockerDtoSchema)
 });
+
+export const EpicExportBlockerDtoSchema = z.object({
+  code: z.string().min(1),
+  message: z.string().min(1),
+  entityId: z.string().optional()
+});
+
+export const EpicExportOperationModeDtoSchema = z.enum([
+  'initial-or-resume',
+  'authorized-update'
+]);
+
+export const EpicExportRunStatusDtoSchema = z.enum([
+  'blocked',
+  'completed',
+  'partial',
+  'failed'
+]);
+
+export const EpicExportStoryItemStatusDtoSchema = z.enum([
+  'created',
+  'updated',
+  'reconciled',
+  'unchanged',
+  'skipped-stale',
+  'skipped-conflicted',
+  'blocked-unmapped-prereq',
+  'failed'
+]);
+
+export const EpicExportStoryItemResultDtoSchema = z.object({
+  storyId: NonEmptyIdSchema,
+  isFinalIntegrationStory: z.boolean(),
+  status: EpicExportStoryItemStatusDtoSchema,
+  stalenessClassification: ExportStalenessClassificationDtoSchema,
+  externalWorkItemId: z.string().min(1).optional(),
+  externalUrl: z.string().url().optional(),
+  exportVersion: z.number().int().positive().optional(),
+  exportMarker: z.string().min(1),
+  renderedContentHash: Sha256DtoSchema.optional(),
+  retryable: z.boolean(),
+  reason: z.string().optional(),
+  causes: z.array(StalenessCauseDtoSchema).optional()
+});
+
+export const EpicExportRunDtoSchema = z.object({
+  id: NonEmptyIdSchema,
+  scope: InitiativeScopeDtoSchema,
+  candidateId: NonEmptyIdSchema,
+  candidateVersion: z.number().int().positive(),
+  candidateDigest: z.string(),
+  handoffPackageDigest: z.string(),
+  disclosurePreviewDigest: z.string(),
+  conflictPreviewDigest: z.string().optional(),
+  operationMode: EpicExportOperationModeDtoSchema,
+  status: EpicExportRunStatusDtoSchema,
+  targetRepositoryId: NonEmptyIdSchema.optional(),
+  targetContainer: z.string().min(1),
+  targetCommitSha: z.string().optional(),
+  seedEvidenceId: NonEmptyIdSchema.optional(),
+  seedEvidenceDigest: z.string().optional(),
+  authorizedBy: NonEmptyIdSchema,
+  authorizedAt: InstantDtoSchema,
+  updateRationale: z.string().optional(),
+  acknowledgeExternalConflicts: z.boolean(),
+  allRequiredMappingsVerified: z.boolean(),
+  blockers: z.array(EpicExportBlockerDtoSchema),
+  items: z.array(EpicExportStoryItemResultDtoSchema),
+  createdCount: z.number().int().nonnegative(),
+  updatedCount: z.number().int().nonnegative(),
+  reconciledCount: z.number().int().nonnegative(),
+  unchangedCount: z.number().int().nonnegative(),
+  skippedCount: z.number().int().nonnegative(),
+  blockedCount: z.number().int().nonnegative(),
+  failedCount: z.number().int().nonnegative()
+});
+
+export const PreviewEpicExportRequestDtoSchema = z.object({
+  targetContainer: z.string().trim().min(1).optional(),
+  trackingIssueNumber: z.number().int().positive().optional()
+});
+
+export const PreviewEpicExportResponseDtoSchema = z.object({
+  productId: NonEmptyIdSchema,
+  initiativeId: NonEmptyIdSchema,
+  candidateId: NonEmptyIdSchema,
+  candidateVersion: z.number().int().positive(),
+  candidateDigest: Sha256DtoSchema,
+  handoffPackageDigest: Sha256DtoSchema.optional(),
+  disclosurePreviewDigest: Sha256DtoSchema,
+  conflictPreviewDigest: Sha256DtoSchema,
+  targetRepositoryId: NonEmptyIdSchema.optional(),
+  targetContainer: z.string().min(1),
+  targetCommitSha: z.string().optional(),
+  seedEvidenceId: NonEmptyIdSchema.optional(),
+  seedEvidenceDigest: z.string().optional(),
+  isReadyToExport: z.boolean(),
+  blockers: z.array(EpicExportBlockerDtoSchema),
+  issues: z.array(RenderedSdlcGitHubIssueDtoSchema),
+  stalenessReport: BaselineExportStalenessReportDtoSchema.optional(),
+  existingMappings: z.array(BacklogExportMappingDtoSchema)
+});
+
+export const ExecuteEpicExportRequestDtoSchema = z.object({
+  targetContainer: z.string().trim().min(1).optional(),
+  expectedCandidateDigest: Sha256DtoSchema,
+  expectedDisclosurePreviewDigest: Sha256DtoSchema,
+  operationMode: EpicExportOperationModeDtoSchema.optional().default('initial-or-resume'),
+  updateRationale: z.string().optional(),
+  expectedConflictPreviewDigest: Sha256DtoSchema.optional(),
+  acknowledgeExternalConflicts: z.boolean().optional().default(false),
+  trackingIssueNumber: z.number().int().positive().optional()
+});
+
+export const ListEpicExportRunsResponseDtoSchema = z.object({
+  runs: z.array(EpicExportRunDtoSchema)
+});
+
+export const GetEpicExportStalenessQueryDtoSchema = z.object({
+  inspectRemote: z
+    .union([z.boolean(), z.enum(['true', 'false'])])
+    .optional()
+    .transform((v) => v === true || v === 'true')
+});
diff --git a/packages/contracts/src/http/errors.ts b/packages/contracts/src/http/errors.ts
index c05db43..dc7fe4c 100644
--- a/packages/contracts/src/http/errors.ts
+++ b/packages/contracts/src/http/errors.ts
@@ -197,6 +197,9 @@ export const API_ERROR_CODES = [
   'EXTERNAL_DESIGN_ASSET_VERIFICATION_FAILED',
   'HANDOFF_PACKAGE_DISCLOSURE_MISMATCH',
   'SDLC_ISSUE_RENDER_BLOCKED',
+  'EPIC_EXPORT_BLOCKED',
+  'EPIC_EXPORT_AUTHORIZATION_MISMATCH',
+  'EPIC_EXPORT_RUN_NOT_FOUND',
   'VISUAL_INSPECTION_CONSENT_REQUIRED',
   'VISUAL_INSPECTION_UNSUPPORTED_PROVIDER',
   'VISUAL_INSPECTION_BOUNDS_EXCEEDED',
diff --git a/packages/domain/src/backlog/BacklogExportMapping.ts b/packages/domain/src/backlog/BacklogExportMapping.ts
index 8c9a64b..b4415ed 100644
--- a/packages/domain/src/backlog/BacklogExportMapping.ts
+++ b/packages/domain/src/backlog/BacklogExportMapping.ts
@@ -21,6 +21,37 @@ import type { InitiativeScope } from '../product/Scope.js';
 import { resolveInitiativeScope } from '../product/Scope.js';
 import type { RegisteredRepositoryId } from '../product/ids.js';
 import { createRegisteredRepositoryId } from '../product/ids.js';
+import { sha256Hex } from '../roadmap/sha256.js';
+
+export interface EpicExportDesignAssetRef {
+  readonly designArtifactId: string;
+  readonly designRevisionId: string;
+  readonly assetRelativePath: string;
+  readonly contentHash: string;
+  readonly locatorRef: string;
+}
+
+export interface EpicExportMappingLineage {
+  readonly candidateId: string;
+  readonly candidateVersion: number;
+  readonly candidateDigest: string;
+  readonly handoffPackageDigest: string;
+  readonly targetCommitSha?: string;
+  readonly seedEvidenceId?: string;
+  readonly seedEvidenceDigest?: string;
+  readonly policyRevisionId?: string;
+  readonly effectivePolicyDigest?: string;
+  readonly architectureFoundationRevisionId?: string;
+  readonly architectureFoundationContentDigest?: string;
+  readonly visualIntentContractRevisionId?: string;
+  readonly visualIntentContractDigest?: string;
+  readonly designAssetRefs?: readonly EpicExportDesignAssetRef[];
+  readonly storyContentHash: string;
+  readonly renderedContentHash: string;
+  readonly remoteContentSha256?: string;
+  readonly exportMarker: string;
+  readonly isFinalIntegrationStory: boolean;
+}
 
 export interface BacklogExportHistoryEntry {
   readonly exportVersion: number;
@@ -36,6 +67,7 @@ export interface BacklogExportHistoryEntry {
   readonly externalWorkItemId: string;
   readonly externalUrl?: string;
   readonly updateRationale?: string;
+  readonly epicExportLineage?: EpicExportMappingLineage;
 }
 
 export interface BacklogExportMapping {
@@ -59,6 +91,7 @@ export interface BacklogExportMapping {
   readonly history?: readonly BacklogExportHistoryEntry[];
   readonly scope?: InitiativeScope;
   readonly targetRepositoryId?: RegisteredRepositoryId;
+  readonly epicExportLineage?: EpicExportMappingLineage;
 }
 
 export interface CreateBacklogExportMappingParams {
@@ -82,6 +115,175 @@ export interface CreateBacklogExportMappingParams {
   readonly history?: readonly BacklogExportHistoryEntry[];
   readonly scope?: InitiativeScope;
   readonly targetRepositoryId?: RegisteredRepositoryId | string;
+  readonly epicExportLineage?: EpicExportMappingLineage;
+}
+
+export function buildStableExportMarker(params: {
+  readonly productId: string;
+  readonly initiativeId: string;
+  readonly storyId: string;
+}): string {
+  const productId = params.productId?.trim();
+  const initiativeId = params.initiativeId?.trim();
+  const storyId = params.storyId?.trim();
+  if (!productId || !initiativeId || !storyId) {
+    throw new InvalidBacklogMappingError(
+      'productId, initiativeId, and storyId must be non-empty to build export marker'
+    );
+  }
+  return `solutions-studio:export:v1:${productId}:${initiativeId}:${storyId}`;
+}
+
+export function computeRemoteIssueContentHash(title: string, body: string): string {
+  const normalizedTitle = title.replace(/\r\n/g, '\n').trimEnd();
+  const normalizedBody = body.replace(/\r\n/g, '\n').trimEnd();
+  return sha256Hex(`${normalizedTitle}\n${normalizedBody}`);
+}
+
+function validateAndFreezeEpicExportLineage(
+  lineage: EpicExportMappingLineage
+): EpicExportMappingLineage {
+  if (!lineage || typeof lineage !== 'object') {
+    throw new InvalidBacklogMappingError('epicExportLineage must be an object');
+  }
+  const requireNonEmpty = (value: unknown, field: string): string => {
+    if (typeof value !== 'string' || value.trim().length === 0) {
+      throw new InvalidBacklogMappingError(`epicExportLineage.${field} must be a non-empty string`);
+    }
+    return value.trim();
+  };
+  const optionalNonEmpty = (value: unknown, field: string): string | undefined => {
+    if (value === undefined || value === null) return undefined;
+    if (typeof value !== 'string' || value.trim().length === 0) {
+      throw new InvalidBacklogMappingError(
+        `epicExportLineage.${field} must be a non-empty string if provided`
+      );
+    }
+    return value.trim();
+  };
+
+  if (
+    typeof lineage.candidateVersion !== 'number' ||
+    !Number.isInteger(lineage.candidateVersion) ||
+    lineage.candidateVersion < 1
+  ) {
+    throw new InvalidBacklogMappingError(
+      'epicExportLineage.candidateVersion must be an integer >= 1'
+    );
+  }
+  if (typeof lineage.renderedContentHash !== 'string') {
+    throw new InvalidBacklogMappingError('epicExportLineage.renderedContentHash must be a string');
+  }
+  if (typeof lineage.isFinalIntegrationStory !== 'boolean') {
+    throw new InvalidBacklogMappingError(
+      'epicExportLineage.isFinalIntegrationStory must be a boolean'
+    );
+  }
+
+  const seedEvidenceId = optionalNonEmpty(lineage.seedEvidenceId, 'seedEvidenceId');
+  const seedEvidenceDigest = optionalNonEmpty(lineage.seedEvidenceDigest, 'seedEvidenceDigest');
+  if ((seedEvidenceId !== undefined) !== (seedEvidenceDigest !== undefined)) {
+    throw new InvalidBacklogMappingError(
+      'epicExportLineage.seedEvidenceId and seedEvidenceDigest must both be provided together'
+    );
+  }
+
+  let designAssetRefs: readonly EpicExportDesignAssetRef[] | undefined;
+  if (lineage.designAssetRefs !== undefined) {
+    if (!Array.isArray(lineage.designAssetRefs)) {
+      throw new InvalidBacklogMappingError('epicExportLineage.designAssetRefs must be an array');
+    }
+    designAssetRefs = Object.freeze(
+      lineage.designAssetRefs.map((ref, idx) => {
+        if (!ref || typeof ref !== 'object') {
+          throw new InvalidBacklogMappingError(
+            `epicExportLineage.designAssetRefs[${idx}] must be an object`
+          );
+        }
+        return Object.freeze({
+          designArtifactId: requireNonEmpty(
+            ref.designArtifactId,
+            `designAssetRefs[${idx}].designArtifactId`
+          ),
+          designRevisionId: requireNonEmpty(
+            ref.designRevisionId,
+            `designAssetRefs[${idx}].designRevisionId`
+          ),
+          assetRelativePath: requireNonEmpty(
+            ref.assetRelativePath,
+            `designAssetRefs[${idx}].assetRelativePath`
+          ),
+          contentHash: requireNonEmpty(ref.contentHash, `designAssetRefs[${idx}].contentHash`),
+          locatorRef: requireNonEmpty(ref.locatorRef, `designAssetRefs[${idx}].locatorRef`)
+        });
+      })
+    );
+  }
+
+  return Object.freeze({
+    candidateId: requireNonEmpty(lineage.candidateId, 'candidateId'),
+    candidateVersion: lineage.candidateVersion,
+    candidateDigest: requireNonEmpty(lineage.candidateDigest, 'candidateDigest'),
+    handoffPackageDigest: requireNonEmpty(lineage.handoffPackageDigest, 'handoffPackageDigest'),
+    ...(lineage.targetCommitSha !== undefined
+      ? { targetCommitSha: optionalNonEmpty(lineage.targetCommitSha, 'targetCommitSha') }
+      : {}),
+    ...(seedEvidenceId !== undefined ? { seedEvidenceId } : {}),
+    ...(seedEvidenceDigest !== undefined ? { seedEvidenceDigest } : {}),
+    ...(lineage.policyRevisionId !== undefined
+      ? { policyRevisionId: optionalNonEmpty(lineage.policyRevisionId, 'policyRevisionId') }
+      : {}),
+    ...(lineage.effectivePolicyDigest !== undefined
+      ? {
+          effectivePolicyDigest: optionalNonEmpty(
+            lineage.effectivePolicyDigest,
+            'effectivePolicyDigest'
+          )
+        }
+      : {}),
+    ...(lineage.architectureFoundationRevisionId !== undefined
+      ? {
+          architectureFoundationRevisionId: optionalNonEmpty(
+            lineage.architectureFoundationRevisionId,
+            'architectureFoundationRevisionId'
+          )
+        }
+      : {}),
+    ...(lineage.architectureFoundationContentDigest !== undefined
+      ? {
+          architectureFoundationContentDigest: optionalNonEmpty(
+            lineage.architectureFoundationContentDigest,
+            'architectureFoundationContentDigest'
+          )
+        }
+      : {}),
+    ...(lineage.visualIntentContractRevisionId !== undefined
+      ? {
+          visualIntentContractRevisionId: optionalNonEmpty(
+            lineage.visualIntentContractRevisionId,
+            'visualIntentContractRevisionId'
+          )
+        }
+      : {}),
+    ...(lineage.visualIntentContractDigest !== undefined
+      ? {
+          visualIntentContractDigest: optionalNonEmpty(
+            lineage.visualIntentContractDigest,
+            'visualIntentContractDigest'
+          )
+        }
+      : {}),
+    ...(designAssetRefs !== undefined ? { designAssetRefs } : {}),
+    storyContentHash: requireNonEmpty(lineage.storyContentHash, 'storyContentHash'),
+    renderedContentHash: lineage.renderedContentHash.trim(),
+    ...(lineage.remoteContentSha256 !== undefined
+      ? {
+          remoteContentSha256: optionalNonEmpty(lineage.remoteContentSha256, 'remoteContentSha256')
+        }
+      : {}),
+    exportMarker: requireNonEmpty(lineage.exportMarker, 'exportMarker'),
+    isFinalIntegrationStory: lineage.isFinalIntegrationStory
+  });
 }
 
 const SHA256_REGEX = /^[a-f0-9]{64}$/i;
@@ -357,7 +559,10 @@ export function createBacklogExportMapping(
           exportedBy: createActorId(entry.exportedBy),
           externalWorkItemId: entry.externalWorkItemId.trim(),
           externalUrl: entry.externalUrl?.trim(),
-          updateRationale: entry.updateRationale
+          updateRationale: entry.updateRationale,
+          ...(entry.epicExportLineage !== undefined
+            ? { epicExportLineage: validateAndFreezeEpicExportLineage(entry.epicExportLineage) }
+            : {})
         })
       );
     }
@@ -377,6 +582,10 @@ export function createBacklogExportMapping(
     params.targetRepositoryId !== undefined
       ? createRegisteredRepositoryId(params.targetRepositoryId)
       : undefined;
+  const epicExportLineage =
+    params.epicExportLineage !== undefined
+      ? validateAndFreezeEpicExportLineage(params.epicExportLineage)
+      : undefined;
 
   return Object.freeze({
     id,
@@ -398,6 +607,7 @@ export function createBacklogExportMapping(
     metadata,
     history: frozenHistory,
     ...(scope !== undefined ? { scope } : {}),
-    ...(targetRepositoryId !== undefined ? { targetRepositoryId } : {})
+    ...(targetRepositoryId !== undefined ? { targetRepositoryId } : {}),
+    ...(epicExportLineage !== undefined ? { epicExportLineage } : {})
   });
 }
diff --git a/packages/domain/src/backlog/ExportStaleness.ts b/packages/domain/src/backlog/ExportStaleness.ts
index 5875563..eb58e02 100644
--- a/packages/domain/src/backlog/ExportStaleness.ts
+++ b/packages/domain/src/backlog/ExportStaleness.ts
@@ -2,9 +2,18 @@ import type { StoryId, RequirementsBaselineId, Instant } from '../requirements/i
 import type { Story } from '../requirements/Story.js';
 import type { RequirementsBaseline } from '../requirements/RequirementsBaseline.js';
 import type { StoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
-import type { BacklogExportMapping, BacklogExportHistoryEntry } from './BacklogExportMapping.js';
-
-export type ExportStalenessClassification = 'CURRENT' | 'STALE' | 'IMPACTED' | 'UNEXPORTED';
+import type {
+  BacklogExportMapping,
+  BacklogExportHistoryEntry,
+  EpicExportMappingLineage
+} from './BacklogExportMapping.js';
+
+export type ExportStalenessClassification =
+  | 'CURRENT'
+  | 'STALE'
+  | 'IMPACTED'
+  | 'UNEXPORTED'
+  | 'CONFLICTED';
 
 export type StalenessCauseCategory =
   | 'BASELINE_SUPERSEDED'
@@ -15,7 +24,15 @@ export type StalenessCauseCategory =
   | 'STORY_VERSION_SUPERSEDED'
   | 'CONTENT_HASH_MISMATCH'
   | 'PREREQUISITE_STALE'
-  | 'PREREQUISITE_VERSION_SUPERSEDED';
+  | 'PREREQUISITE_VERSION_SUPERSEDED'
+  | 'CANDIDATE_SUPERSEDED'
+  | 'ARCHITECTURE_POLICY_CHANGED'
+  | 'ARCHITECTURE_FOUNDATION_CHANGED'
+  | 'GREENFIELD_SEED_EVIDENCE_CHANGED'
+  | 'DESIGN_REVISION_CHANGED'
+  | 'EXTERNAL_ISSUE_EDITED'
+  | 'EXTERNAL_ISSUE_MISSING'
+  | 'EXTERNAL_ISSUE_CLOSED';
 
 export interface StalenessCause {
   readonly category: StalenessCauseCategory;
@@ -35,6 +52,7 @@ export interface ExportedStoryLineage {
   readonly exportedAt: Instant;
   readonly externalWorkItemId: string;
   readonly externalUrl?: string;
+  readonly epicExportLineage?: EpicExportMappingLineage;
 }
 
 export interface StoryExportStalenessReport {
@@ -55,6 +73,7 @@ export interface BaselineExportStalenessReport {
   readonly staleCount: number;
   readonly impactedCount: number;
   readonly unexportedCount: number;
+  readonly conflictedCount: number;
   readonly stories: readonly StoryExportStalenessReport[];
 }
 
@@ -67,6 +86,42 @@ export interface AdvisorySemanticImpactResult {
   readonly modelAssisted: boolean;
 }
 
+export interface EpicStalenessDesignAssetExpectation {
+  readonly designArtifactId: string;
+  readonly designRevisionId: string;
+  readonly assetRelativePath: string;
+  readonly contentHash: string;
+  readonly locatorRef: string;
+}
+
+export interface EpicStalenessEvaluationContext {
+  readonly candidateId: string;
+  readonly candidateVersion: number;
+  readonly candidateDigest: string;
+  readonly targetCommitSha?: string;
+  readonly seedEvidenceId?: string;
+  readonly seedEvidenceDigest?: string;
+  readonly policyRevisionId?: string;
+  readonly effectivePolicyDigest?: string;
+  readonly architectureFoundationRevisionId?: string;
+  readonly architectureFoundationContentDigest?: string;
+  readonly visualIntentContractRevisionId?: string;
+  readonly visualIntentContractDigest?: string;
+  readonly designAssets?: readonly EpicStalenessDesignAssetExpectation[];
+  readonly expectedRenderedContentHashes?: ReadonlyMap<string, string>;
+}
+
+export interface RemoteIssueStalenessState {
+  readonly exists: boolean;
+  readonly state: 'open' | 'closed' | 'missing';
+  readonly title?: string;
+  readonly body?: string;
+  readonly remoteContentSha256?: string;
+  readonly parsedRenderedContentHash?: string;
+  readonly observedRenderedContentHash?: string;
+  readonly provenanceValid?: boolean;
+}
+
 export interface EvaluateExportStalenessParams {
   readonly baseline: RequirementsBaseline;
   readonly stories: readonly Story[];
@@ -84,6 +139,8 @@ export interface EvaluateExportStalenessParams {
   readonly matchesStoryHash?: (mapping: BacklogExportMapping, story: Story) => boolean;
   readonly advisorySemanticImpacts?: ReadonlyMap<string, AdvisorySemanticImpactResult>;
   readonly targetStoryIds?: readonly (StoryId | string)[];
+  readonly epicContext?: EpicStalenessEvaluationContext;
+  readonly remoteIssueStates?: ReadonlyMap<string, RemoteIssueStalenessState>;
 }
 
 interface MutableStoryEvaluation {
@@ -130,11 +187,27 @@ export function evaluateExportStaleness(
       prerequisiteExportVersions: mapping.prerequisiteExportVersions,
       exportedAt: mapping.exportedAt,
       externalWorkItemId: mapping.externalWorkItemId,
-      externalUrl: mapping.externalUrl
+      externalUrl: mapping.externalUrl,
+      ...(mapping.epicExportLineage !== undefined
+        ? { epicExportLineage: mapping.epicExportLineage }
+        : {})
     });
 
     const causes: StalenessCause[] = [];
 
+    // 0. Baseline supersession
+    if (mapping.baselineId !== params.baseline.id) {
+      causes.push(
+        Object.freeze({
+          category: 'BASELINE_SUPERSEDED',
+          message: `Mapping baseline '${mapping.baselineId}' is superseded by target baseline '${params.baseline.id}'`,
+          entityId: story.id,
+          exportedRevision: mapping.baselineId,
+          currentRevision: params.baseline.id
+        })
+      );
+    }
+
     // 1. Story version supersession
     if (story.version !== undefined && story.version > (mapping.storyVersion ?? 1)) {
       causes.push(
@@ -223,7 +296,183 @@ export function evaluateExportStaleness(
       }
     }
 
-    const classification: ExportStalenessClassification = causes.length > 0 ? 'STALE' : 'CURRENT';
+    // 5. Epic compilation lineage drift (candidate, architecture policy/foundation, seed evidence, design)
+    if (params.epicContext && mapping.epicExportLineage) {
+      const ctx = params.epicContext;
+      const lin = mapping.epicExportLineage;
+
+      if (
+        lin.candidateId !== ctx.candidateId ||
+        lin.candidateVersion !== ctx.candidateVersion ||
+        lin.candidateDigest !== ctx.candidateDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'CANDIDATE_SUPERSEDED',
+            message: `Epic candidate '${lin.candidateId}@v${lin.candidateVersion}' is superseded by '${ctx.candidateId}@v${ctx.candidateVersion}'`,
+            entityId: ctx.candidateId,
+            exportedRevision: `${lin.candidateId}@v${lin.candidateVersion}:${lin.candidateDigest}`,
+            currentRevision: `${ctx.candidateId}@v${ctx.candidateVersion}:${ctx.candidateDigest}`
+          })
+        );
+      }
+
+      if (
+        lin.policyRevisionId !== ctx.policyRevisionId ||
+        lin.effectivePolicyDigest !== ctx.effectivePolicyDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'ARCHITECTURE_POLICY_CHANGED',
+            message: `Architecture policy revision or effective digest changed since export`,
+            entityId: ctx.policyRevisionId ?? lin.policyRevisionId ?? story.id,
+            exportedRevision: `${lin.policyRevisionId ?? 'none'}:${lin.effectivePolicyDigest ?? 'none'}`,
+            currentRevision: `${ctx.policyRevisionId ?? 'none'}:${ctx.effectivePolicyDigest ?? 'none'}`
+          })
+        );
+      }
+
+      if (
+        lin.architectureFoundationRevisionId !== ctx.architectureFoundationRevisionId ||
+        lin.architectureFoundationContentDigest !== ctx.architectureFoundationContentDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'ARCHITECTURE_FOUNDATION_CHANGED',
+            message: `Epic architecture foundation revision or digest changed since export`,
+            entityId:
+              ctx.architectureFoundationRevisionId ??
+              lin.architectureFoundationRevisionId ??
+              story.id,
+            exportedRevision: `${lin.architectureFoundationRevisionId ?? 'none'}:${lin.architectureFoundationContentDigest ?? 'none'}`,
+            currentRevision: `${ctx.architectureFoundationRevisionId ?? 'none'}:${ctx.architectureFoundationContentDigest ?? 'none'}`
+          })
+        );
+      }
+
+      if (
+        lin.seedEvidenceId !== ctx.seedEvidenceId ||
+        lin.seedEvidenceDigest !== ctx.seedEvidenceDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'GREENFIELD_SEED_EVIDENCE_CHANGED',
+            message: `Greenfield seed evidence changed since export`,
+            entityId: ctx.seedEvidenceId ?? lin.seedEvidenceId ?? story.id,
+            exportedRevision: `${lin.seedEvidenceId ?? 'none'}:${lin.seedEvidenceDigest ?? 'none'}`,
+            currentRevision: `${ctx.seedEvidenceId ?? 'none'}:${ctx.seedEvidenceDigest ?? 'none'}`
+          })
+        );
+      }
+
+      const designContractChanged =
+        lin.visualIntentContractRevisionId !== ctx.visualIntentContractRevisionId ||
+        lin.visualIntentContractDigest !== ctx.visualIntentContractDigest;
+
+      const exportedAssets = lin.designAssetRefs ?? [];
+      const currentAssets = ctx.designAssets ?? [];
+      const assetKey = (a: { designArtifactId: string; assetRelativePath: string }) =>
+        `${a.designArtifactId}:${a.assetRelativePath}`;
+      const exportedAssetMap = new Map(exportedAssets.map((a) => [assetKey(a), a]));
+      const currentAssetMap = new Map(currentAssets.map((a) => [assetKey(a), a]));
+      let designAssetsChanged = exportedAssetMap.size !== currentAssetMap.size;
+      if (!designAssetsChanged) {
+        for (const [k, cur] of currentAssetMap) {
+          const exp = exportedAssetMap.get(k);
+          if (
+            !exp ||
+            exp.designRevisionId !== cur.designRevisionId ||
+            exp.contentHash !== cur.contentHash ||
+            exp.locatorRef !== cur.locatorRef
+          ) {
+            designAssetsChanged = true;
+            break;
+          }
+        }
+      }
+
+      if (designContractChanged || designAssetsChanged) {
+        causes.push(
+          Object.freeze({
+            category: 'DESIGN_REVISION_CHANGED',
+            message: `Approved design contract or external design asset revision/hash changed since export`,
+            entityId:
+              ctx.visualIntentContractRevisionId ?? lin.visualIntentContractRevisionId ?? story.id,
+            exportedRevision: `${lin.visualIntentContractRevisionId ?? 'none'}:${lin.visualIntentContractDigest ?? 'none'}`,
+            currentRevision: `${ctx.visualIntentContractRevisionId ?? 'none'}:${ctx.visualIntentContractDigest ?? 'none'}`
+          })
+        );
+      }
+    }
+
+    // 6. Remote GitHub issue state / external edit detection
+    let hasExternalConflict = false;
+    const remoteState = params.remoteIssueStates?.get(story.id);
+    if (remoteState) {
+      if (!remoteState.exists || remoteState.state === 'missing') {
+        hasExternalConflict = true;
+        causes.push(
+          Object.freeze({
+            category: 'EXTERNAL_ISSUE_MISSING',
+            message: `External work item '${mapping.externalWorkItemId}' is missing or deleted in '${mapping.externalContainer}'`,
+            entityId: mapping.externalWorkItemId
+          })
+        );
+      } else if (remoteState.state === 'closed') {
+        hasExternalConflict = true;
+        causes.push(
+          Object.freeze({
+            category: 'EXTERNAL_ISSUE_CLOSED',
+            message: `External work item '${mapping.externalWorkItemId}' was closed externally`,
+            entityId: mapping.externalWorkItemId,
+            exportedRevision: 'open',
+            currentRevision: 'closed'
+          })
+        );
+      } else {
+        const provenanceInvalid = remoteState.provenanceValid === false;
+        const renderedMismatch =
+          remoteState.observedRenderedContentHash !== undefined &&
+          remoteState.parsedRenderedContentHash !== undefined &&
+          remoteState.observedRenderedContentHash !== remoteState.parsedRenderedContentHash;
+        const remoteShaMismatch =
+          mapping.epicExportLineage?.remoteContentSha256 !== undefined &&
+          remoteState.remoteContentSha256 !== undefined &&
+          remoteState.remoteContentSha256 !== mapping.epicExportLineage.remoteContentSha256;
+        const reconciledCorruptLineage =
+          mapping.epicExportLineage !== undefined &&
+          mapping.epicExportLineage.remoteContentSha256 === undefined &&
+          mapping.epicExportLineage.renderedContentHash === '';
+
+        if (
+          provenanceInvalid ||
+          renderedMismatch ||
+          remoteShaMismatch ||
+          reconciledCorruptLineage
+        ) {
+          hasExternalConflict = true;
+          causes.push(
+            Object.freeze({
+              category: 'EXTERNAL_ISSUE_EDITED',
+              message: `External work item '${mapping.externalWorkItemId}' was edited externally after export`,
+              entityId: mapping.externalWorkItemId,
+              exportedRevision:
+                mapping.epicExportLineage?.remoteContentSha256 ??
+                mapping.epicExportLineage?.renderedContentHash ??
+                mapping.exportContentHash,
+              currentRevision:
+                remoteState.remoteContentSha256 ?? remoteState.observedRenderedContentHash
+            })
+          );
+        }
+      }
+    }
+
+    const classification: ExportStalenessClassification = hasExternalConflict
+      ? 'CONFLICTED'
+      : causes.length > 0
+        ? 'STALE'
+        : 'CURRENT';
 
     evaluations.set(story.id, {
       story,
@@ -256,7 +505,12 @@ export function evaluateExportStaleness(
 
       for (const depId of dependencies) {
         const depEv = evaluations.get(depId);
-        if (depEv && (depEv.classification === 'STALE' || depEv.classification === 'IMPACTED')) {
+        if (
+          depEv &&
+          (depEv.classification === 'STALE' ||
+            depEv.classification === 'IMPACTED' ||
+            depEv.classification === 'CONFLICTED')
+        ) {
           stalePrereqs.push(depId);
         }
 
@@ -344,6 +598,7 @@ export function evaluateExportStaleness(
   const staleCount = resultStories.filter((s) => s.classification === 'STALE').length;
   const impactedCount = resultStories.filter((s) => s.classification === 'IMPACTED').length;
   const unexportedCount = resultStories.filter((s) => s.classification === 'UNEXPORTED').length;
+  const conflictedCount = resultStories.filter((s) => s.classification === 'CONFLICTED').length;
 
   return Object.freeze({
     baselineId: params.baseline.id,
@@ -352,6 +607,7 @@ export function evaluateExportStaleness(
     staleCount,
     impactedCount,
     unexportedCount,
+    conflictedCount,
     stories: Object.freeze(resultStories)
   });
 }
diff --git a/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts b/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts
index b81fa17..9414d91 100644
--- a/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts
+++ b/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts
@@ -127,6 +127,10 @@ export interface SdlcAcceptanceJourneyInput {
 export interface SdlcGitHubIssueContext {
   readonly targetMode?: string;
   readonly targetCommitSha?: string;
+  readonly seedEvidenceId?: string;
+  readonly seedEvidenceDigest?: string;
+  readonly exportMarker?: string;
+  readonly exportVersion?: number;
   readonly productId?: string;
   readonly initiativeId?: string;
   readonly epicSummary?: string;
diff --git a/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts b/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts
index 10983b0..863115a 100644
--- a/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts
+++ b/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts
@@ -1,4 +1,5 @@
 import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
+import { buildStableExportMarker } from '../backlog/BacklogExportMapping.js';
 import { sha256Hex } from '../roadmap/sha256.js';
 import {
   formatExternalDesignLocatorRef,
@@ -79,6 +80,14 @@ function isBrownfieldPolicy(profileKind?: string): boolean {
   return profileKind === 'preserve-existing' || profileKind === 'brownfield-delta';
 }
 
+export function stripSdlcProvenanceComment(body: string): string {
+  const normalized = body.replace(/\r\n/g, '\n');
+  return normalized.replace(
+    /\n?<!--\s*solutions-studio-provenance:start[\s\S]*?solutions-studio-provenance:end\s*-->\s*$/i,
+    ''
+  );
+}
+
 export interface RenderSdlcGitHubIssueOptions {
   readonly mode?: SdlcGitHubIssueRenderMode;
   readonly targetContainer?: string;
@@ -909,6 +918,16 @@ export function renderSdlcGitHubIssue(
     canonicalBodyWithoutHash: bodyWithoutProvenance
   });
 
+  const exportMarker =
+    sdlcContext.exportMarker ??
+    (sdlcContext.productId && sdlcContext.initiativeId
+      ? buildStableExportMarker({
+          productId: sdlcContext.productId,
+          initiativeId: sdlcContext.initiativeId,
+          storyId: story.id
+        })
+      : null);
+
   const machineProvenance = {
     rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
     storyId: story.id,
@@ -921,6 +940,10 @@ export function renderSdlcGitHubIssue(
     handoffPackageDigest: sdlcContext.handoffPackageDigest ?? null,
     targetContainer,
     targetCommitSha: sdlcContext.targetCommitSha ?? null,
+    seedEvidenceId: sdlcContext.seedEvidenceId ?? null,
+    seedEvidenceDigest: sdlcContext.seedEvidenceDigest ?? null,
+    exportMarker,
+    exportVersion: sdlcContext.exportVersion ?? null,
     policyRevisionId: archAc?.policyRevisionId ?? archCtx?.policyRevisionId ?? null,
     policyDigest: archAc?.policyDigest ?? archCtx?.policyDigest ?? null,
     architectureFoundationRevisionId:
diff --git a/packages/domain/src/epic-compilation/errors.ts b/packages/domain/src/epic-compilation/errors.ts
index 4c68547..d428f8a 100644
--- a/packages/domain/src/epic-compilation/errors.ts
+++ b/packages/domain/src/epic-compilation/errors.ts
@@ -508,3 +508,44 @@ export class SdlcIssueRenderBlockedError extends DomainError {
     super(`SDLC GitHub issue rendering for story '${storyId}' is blocked: ${reasons.join('; ')}`);
   }
 }
+
+export class EpicExportBlockedError extends DomainError {
+  constructor(
+    public readonly candidateId: string,
+    public readonly blockers: readonly {
+      readonly code: string;
+      readonly message: string;
+      readonly entityId?: string;
+    }[],
+    public readonly runId?: string
+  ) {
+    super(
+      `Epic export for candidate '${candidateId}' is blocked: ${blockers.map((b) => b.message).join('; ')}`
+    );
+  }
+}
+
+export class EpicExportAuthorizationMismatchError extends DomainError {
+  constructor(
+    public readonly field: string,
+    public readonly expectedValue: string,
+    public readonly actualValue: string,
+    public readonly runId?: string
+  ) {
+    super(
+      `Epic export authorization mismatch for '${field}': expected '${expectedValue}', got '${actualValue}'`
+    );
+  }
+}
+
+export class EpicExportRunNotFoundError extends DomainError {
+  constructor(
+    public readonly runId: string,
+    public readonly candidateId?: string
+  ) {
+    super(
+      `Epic export run '${runId}' not found` +
+        (candidateId ? ` for candidate '${candidateId}'` : '')
+    );
+  }
+}
diff --git a/packages/domain/src/epic-compilation/index.ts b/packages/domain/src/epic-compilation/index.ts
index 54b7461..c23feb8 100644
--- a/packages/domain/src/epic-compilation/index.ts
+++ b/packages/domain/src/epic-compilation/index.ts
@@ -33,3 +33,4 @@ export * from './SdlcMarkdownEscaping.js';
 export * from './SdlcGitHubIssue.js';
 export * from './SdlcDependencyParser.js';
 export * from './SdlcGitHubIssueRenderer.js';
+export * from './EpicExportRun.js';
```

Fix diff since previous review:

```diff
diff --git a/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts b/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts
index f1bf81e..ad3e651 100644
--- a/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts
+++ b/apps/orchestrator/src/application/ports/backlog/IBacklogExportGateway.ts
@@ -43,9 +43,33 @@ export interface ExportWorkItemParams {
 export interface ExportWorkItemResult {
   readonly externalWorkItemId: string;
   readonly externalUrl?: string;
+  readonly title?: string;
+  readonly body?: string;
+  readonly remoteContentSha256?: string;
   readonly metadata?: Readonly<Record<string, unknown>>;
 }
 
+export interface RemoteWorkItemSnapshot {
+  readonly externalWorkItemId: string;
+  readonly externalUrl?: string;
+  readonly state: 'open' | 'closed';
+  readonly title: string;
+  readonly body: string;
+  readonly remoteContentSha256: string;
+  readonly parsedProvenance?: Readonly<Record<string, unknown>>;
+}
+
+export interface TargetPermissionCheckResult {
+  readonly permitted: boolean;
+  readonly reason?: string;
+  readonly blockerCode?:
+    | 'EXPORT_CREDENTIALS_UNCONFIGURED'
+    | 'REAL_MUTATION_FORBIDDEN'
+    | 'TARGET_PERMISSION_DENIED';
+  readonly repositorySlug: string;
+  readonly permissions?: Readonly<Record<string, boolean>>;
+}
+
 export interface BacklogHealthReport {
   readonly status: 'healthy' | 'unhealthy' | 'degraded' | 'unconfigured';
   readonly provider?: string;
@@ -69,5 +93,21 @@ export interface IBacklogExportGateway {
     params: ExportWorkItemParams & { readonly existingMapping: BacklogExportMapping }
   ): Promise<ExportWorkItemResult>;
   findWorkItem?(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined>;
+  getWorkItem?(params: {
+    readonly targetContainer: string;
+    readonly externalWorkItemId: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined>;
+  findWorkItemByMarker?(params: {
+    readonly targetContainer: string;
+    readonly exportMarker: string;
+    readonly storyId?: string;
+    readonly baselineId?: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined>;
+  verifyTargetPermissions?(params: {
+    readonly targetContainer: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<TargetPermissionCheckResult>;
   checkHealth?(): Promise<BacklogHealthReport>;
 }
diff --git a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
index d991778..5fbc768 100644
--- a/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
+++ b/apps/orchestrator/src/application/ports/backlog/computeStoryContentHash.ts
@@ -244,8 +244,30 @@ export function matchesStoryContentHash(params: {
     readonly externalWorkItemId?: string;
     readonly title?: string;
   }[];
+  readonly expectedV4RenderedContentHash?: string;
+  readonly storyContentHash?: string;
 }): boolean {
   const version = params.mappingHashVersion ?? 1;
+  if (version === 4) {
+    if (params.expectedV4RenderedContentHash) {
+      return (
+        params.expectedV4RenderedContentHash.toLowerCase() === params.mappingHash.toLowerCase()
+      );
+    }
+    if (params.storyContentHash && params.currentStory.normativeContentHash) {
+      return (
+        params.storyContentHash.toLowerCase() ===
+        params.currentStory.normativeContentHash.toLowerCase()
+      );
+    }
+    if (params.currentStory.normativeContentHash) {
+      return (
+        params.currentStory.normativeContentHash.toLowerCase() ===
+        params.mappingHash.toLowerCase()
+      );
+    }
+    return true;
+  }
   if (version === 3) {
     const v3Hash = computeStoryContentHash(
       {
diff --git a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
index bda4e77..7df9e25 100644
--- a/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/application/ports/persistence/IEpicCompilationRepository.ts
@@ -21,6 +21,8 @@ import type {
   EpicDesignBriefRevisionId,
   EpicHandoffPackageId,
   EpicHandoffPackageRecord,
+  EpicExportRun,
+  EpicExportRunId,
   EpicSharedSolutionDesignRevision,
   EpicSharedSolutionDesignRevisionId,
   EpicVisualIntentContractRevision,
@@ -556,4 +558,16 @@ export interface IEpicCompilationRepository {
     candidateId: EpicCompilationCandidateId,
     productId: ProductId
   ): Promise<number>;
+
+  saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun>;
+
+  getEpicExportRun(
+    runId: EpicExportRunId,
+    productId: ProductId
+  ): Promise<EpicExportRun | undefined>;
+
+  listEpicExportRuns(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicExportRun[]>;
 }
diff --git a/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts b/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts
index 128ba0b..5204572 100644
--- a/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/EvaluateExportStalenessUseCase.ts
@@ -1,10 +1,27 @@
 import {
+  buildStableExportMarker,
+  canonicalJsonStringify,
+  computeConflictPreviewDigest,
+  computeRenderedSdlcIssueDigest,
+  createEpicCompilationCandidateId,
   createRequirementsBaselineId,
   createRequirementRevisionId,
   createPolicyConstraintRevisionId,
   evaluateExportStaleness,
+  formatExternalDesignLocatorRef,
+  renderSdlcGitHubIssue,
+  SDLC_ISSUE_RENDERER_VERSION,
+  sha256Hex,
+  stripSdlcProvenanceComment,
   type AuthenticatedActor,
+  type EpicStalenessEvaluationContext,
   type InitiativeScope,
+  type ProductId,
+  type RemoteIssueStalenessState,
+  type SdlcArchitectureContextInput,
+  type SdlcEmbeddedContractInput,
+  type SdlcGitHubIssueContext,
+  type SdlcVisualContextInput,
   type Story,
   type BacklogExportMapping,
   type RequirementRevision,
@@ -13,18 +30,29 @@ import {
 } from '@solutions-studio/domain';
 import type { BaselineExportStalenessReportDto } from '@solutions-studio/contracts';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
+import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
+import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
 import type { IAuthorizationPolicy } from '../ports/identity/IAuthorizationPolicy.js';
+import type { IBacklogExportGateway } from '../ports/backlog/IBacklogExportGateway.js';
 import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
 import type { ISemanticImpactAdvisor } from '../ports/backlog/ISemanticImpactAdvisor.js';
 import { UnknownRequirementsBaselineError } from './ReconciliationErrors.js';
 import { mapStoryRecordToDomainStory } from './storyMappers.js';
+import {
+  buildLiveCandidateDigestManifest,
+  loadLiveEpicAcceptanceInputs
+} from './epic-compilation/resolveAcceptanceContractLiveState.js';
 import {
   computeStoryContentHash,
   matchesStoryContentHash
 } from '../ports/backlog/computeStoryContentHash.js';
 import { type ITelemetryRegistry, TelemetryProvider } from '../ports/observability/index.js';
 
+export type StalenessGatewayResolver =
+  | IBacklogExportGateway
+  | ((providerId: string) => IBacklogExportGateway);
+
 export interface EvaluateExportStalenessInput {
   readonly baselineId: string;
   readonly provider?: string;
@@ -32,6 +60,10 @@ export interface EvaluateExportStalenessInput {
   readonly storyIds?: readonly string[];
   readonly actor?: AuthenticatedActor;
   readonly scope?: InitiativeScope;
+  readonly candidateId?: string;
+  readonly productId?: ProductId;
+  readonly inspectRemote?: boolean;
+  readonly trackingIssueNumber?: number;
 }
 
 export class EvaluateExportStalenessUseCase {
@@ -41,9 +73,19 @@ export class EvaluateExportStalenessUseCase {
     private readonly buildStoryDependencyGraphUseCase: BuildStoryDependencyGraphUseCase,
     private readonly authorizer?: IAuthorizationPolicy,
     private readonly semanticImpactAdvisor?: ISemanticImpactAdvisor,
-    private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default
+    private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default,
+    private readonly epicCompilationRepo?: IEpicCompilationRepository,
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
+    private readonly gatewayResolver?: StalenessGatewayResolver
   ) {}
 
+  private resolveGateway(providerId: string): IBacklogExportGateway | undefined {
+    if (!this.gatewayResolver) return undefined;
+    return typeof this.gatewayResolver === 'function'
+      ? this.gatewayResolver(providerId)
+      : this.gatewayResolver;
+  }
+
   async execute(input: EvaluateExportStalenessInput): Promise<BaselineExportStalenessReportDto> {
     if (input.actor && this.authorizer) {
       this.authorizer.authorize(input.actor, 'backlog:export');
@@ -95,6 +137,238 @@ export class EvaluateExportStalenessUseCase {
           return true;
         });
 
+        const mappingByStoryId = new Map<string, BacklogExportMapping>();
+        for (const m of relevantMappings) {
+          mappingByStoryId.set(m.storyId, m);
+        }
+
+        // Optional epic compilation context for v4 rendered hash, policy/seed/design drift, and finalIntegrationStory
+        let epicContext: EpicStalenessEvaluationContext | undefined;
+        const expectedRenderedContentHashes = new Map<string, string>();
+        if (input.candidateId && this.epicCompilationRepo) {
+          const productId = input.productId ?? input.scope?.productId;
+          if (productId) {
+            const candidate = await this.epicCompilationRepo.getCandidate(
+              createEpicCompilationCandidateId(input.candidateId),
+              productId
+            );
+            if (candidate) {
+              const [live, approvedExcerpts, externalLocators] = await Promise.all([
+                loadLiveEpicAcceptanceInputs({
+                  candidate,
+                  requirementsRepo: this.repository,
+                  epicCompilationRepo: this.epicCompilationRepo,
+                  architecturePolicyRepo: this.architecturePolicyRepo
+                }),
+                this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
+                  candidate.id,
+                  candidate.productId
+                ),
+                this.epicCompilationRepo.listExternalDesignAssetLocators(
+                  candidate.id,
+                  candidate.productId
+                )
+              ]);
+
+              const target = candidate.inputManifest.target;
+              let seedEvidenceId: string | undefined;
+              let seedEvidenceDigest: string | undefined;
+              if (
+                target.mode === 'registered-execution' &&
+                target.architectureOrigin === 'greenfield-seeded'
+              ) {
+                const latestSeed = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+                  candidateId: candidate.id,
+                  productId: candidate.productId,
+                  repositoryId: target.repositoryId
+                });
+                seedEvidenceId = latestSeed?.id ?? target.verifiedSeedEvidenceRef?.seedEvidenceId;
+                seedEvidenceDigest =
+                  latestSeed?.seedEvidenceDigest ??
+                  target.verifiedSeedEvidenceRef?.seedEvidenceDigest;
+              }
+
+              const finalStory = live.latestAcceptanceContract?.finalIntegrationStory;
+              if (finalStory?.story && !allStories.some((s) => s.id === finalStory.story.id)) {
+                allStories.push({
+                  ...finalStory.story,
+                  dependencies: [...finalStory.terminalPrerequisiteStoryIds]
+                });
+              }
+
+              const targetContainer =
+                input.targetContainer ??
+                (target.mode === 'registered-execution'
+                  ? target.repositorySlug
+                  : target.prospectiveRepositorySlug);
+              const targetCommitSha =
+                target.mode === 'registered-execution' ? target.commitSha : undefined;
+
+              const policy = live.architecturePolicy;
+              const foundation = live.architectureFoundation;
+              const architectureContext: SdlcArchitectureContextInput | undefined =
+                policy || foundation
+                  ? {
+                      policyId: policy?.policyId,
+                      policyRevisionId: policy?.id,
+                      policyRevisionNumber: policy?.revisionNumber,
+                      policyProfileKind: policy?.profileKind,
+                      policyDigest: policy?.policyDigest,
+                      effectivePolicyDigest: live.effectivePolicyDigest,
+                      architectureFoundationRevisionId: foundation?.id,
+                      architectureFoundationContentDigest: foundation?.foundationContentDigest,
+                      modelingProfile: foundation?.modelingProfile,
+                      dependencyDirectionSummary: policy?.specification.dependencyDirection.summary,
+                      allowedDirections: policy?.specification.dependencyDirection.allowedDirections,
+                      forbiddenDirections: policy?.specification.dependencyDirection.forbiddenDirections,
+                      domainPuritySummary: policy?.specification.domainPurity.summary,
+                      testObligationsSummary:
+                        policy?.specification.testAndValidationObligations.summary,
+                      boundaryVerificationRequired:
+                        policy?.specification.testAndValidationObligations
+                          .boundaryVerificationRequired,
+                      requiredChecks:
+                        policy?.specification.testAndValidationObligations.requiredChecks,
+                      appliedExceptions: live.activePolicyExceptions.map((ex) => ({
+                        exceptionId: ex.id,
+                        exceptionDigest: ex.exceptionDigest,
+                        status: ex.status,
+                        ruleKeys: ex.overrides.map((o) => o.ruleKey),
+                        rationale: ex.rationale,
+                        expiresAt: ex.expiresAt
+                      })),
+                      relevantAdrs: foundation?.adrDrafts.map((adr) => ({
+                        adrKey: adr.adrKey,
+                        title: adr.title,
+                        decision: adr.decision,
+                        consequences: adr.consequences.join('; ')
+                      })),
+                      brownfieldPreservationRules:
+                        foundation?.brownfieldDelta?.observedConventions.map(
+                          (c) => `${c.conventionKey}: ${c.summary}`
+                        )
+                    }
+                  : undefined;
+
+              const sharedContracts: readonly SdlcEmbeddedContractInput[] = (
+                live.sharedSolutionDesign?.integrationContracts ?? []
+              ).map((ic) => ({
+                contractKey: ic.contractKey,
+                kind: ic.kind,
+                normativeText: ic.contractSummary,
+                versioningRule: ic.versioningAndCompatibilityRule
+              }));
+
+              const visualContext: SdlcVisualContextInput | undefined = live.visualIntentContract
+                ? {
+                    visualIntentContractRevisionId: live.visualIntentContract.id,
+                    visualIntentContractDigest: live.visualIntentContract.contractContentDigest,
+                    productDesignSystemRevisionId:
+                      live.visualIntentContract.pinnedInputs.productDesignSystem?.revisionId,
+                    productDesignSystemDigest: live.productDesignSystemDigest,
+                    initiativeDesignPackageRevisionId:
+                      live.visualIntentContract.pinnedInputs.initiativeDesignPackage?.revisionId,
+                    initiativeDesignPackageDigest: live.initiativeDesignPackageDigest
+                  }
+                : undefined;
+
+              const candidateDigestResult = live.latestAcceptanceContract
+                ? buildLiveCandidateDigestManifest({
+                    live,
+                    acceptanceContract: live.latestAcceptanceContract
+                  })
+                : undefined;
+              const candidateDigest =
+                candidateDigestResult?.candidateDigest ?? candidate.candidateDigest ?? '';
+
+              const storiesById = new Map(allStories.map((s) => [s.id, s]));
+              for (const story of allStories) {
+                const isFinal = finalStory?.story.id === story.id;
+                const prereqIds = isFinal
+                  ? finalStory.terminalPrerequisiteStoryIds
+                  : (story.dependencies ?? []);
+                const prerequisites = prereqIds.map((prereqId) => {
+                  const mapped = mappingByStoryId.get(prereqId);
+                  const prereqStory = storiesById.get(prereqId);
+                  return {
+                    storyId: prereqId,
+                    externalWorkItemId: mapped?.externalWorkItemId,
+                    externalContainer: mapped?.externalContainer,
+                    title: prereqStory?.title
+                  };
+                });
+                const storyContentHash =
+                  story.normativeContentHash ?? sha256Hex(canonicalJsonStringify(story));
+                const sdlcContext: SdlcGitHubIssueContext = {
+                  targetMode: target.mode,
+                  targetCommitSha,
+                  seedEvidenceId,
+                  seedEvidenceDigest,
+                  exportMarker: buildStableExportMarker({
+                    productId: candidate.productId,
+                    initiativeId: candidate.initiativeId,
+                    storyId: story.id
+                  }),
+                  productId: candidate.productId,
+                  initiativeId: candidate.initiativeId,
+                  candidateId: candidate.id,
+                  candidateVersion: candidate.candidateVersion,
+                  candidateDigest,
+                  trackingIssueNumber: input.trackingIssueNumber,
+                  isFinalIntegrationStory: isFinal,
+                  excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
+                  architectureContext,
+                  sharedContracts,
+                  visualContext,
+                  approvedSourceExcerpts: approvedExcerpts
+                };
+                try {
+                  const rendered = renderSdlcGitHubIssue(
+                    {
+                      targetContainer,
+                      story,
+                      baseline,
+                      requirements: live.requirementRevisions,
+                      policyConstraints: authorityBundle.policyConstraints,
+                      engineeringDecisions,
+                      prerequisites,
+                      storyContentHash,
+                      sdlcContext
+                    },
+                    { mode: 'preview', targetContainer }
+                  );
+                  expectedRenderedContentHashes.set(story.id, rendered.renderedContentHash);
+                } catch {
+                  // Preview mode should not throw; fallback if unexpected
+                }
+              }
+
+              epicContext = {
+                candidateId: candidate.id,
+                candidateVersion: candidate.candidateVersion,
+                candidateDigest,
+                targetCommitSha,
+                seedEvidenceId,
+                seedEvidenceDigest,
+                policyRevisionId: policy?.id,
+                effectivePolicyDigest: live.effectivePolicyDigest,
+                architectureFoundationRevisionId: foundation?.id,
+                architectureFoundationContentDigest: foundation?.foundationContentDigest,
+                visualIntentContractRevisionId: live.visualIntentContract?.id,
+                visualIntentContractDigest: live.visualIntentContract?.contractContentDigest,
+                designAssets: externalLocators.map((loc) => ({
+                  designArtifactId: loc.designArtifactId,
+                  designRevisionId: loc.designRevisionId,
+                  assetRelativePath: loc.assetRelativePath,
+                  contentHash: loc.expectedContentHash,
+                  locatorRef: formatExternalDesignLocatorRef(loc.target)
+                })),
+                expectedRenderedContentHashes
+              };
+            }
+          }
+        }
+
         const reqRevisionCache = new Map<string, RequirementRevision>();
         for (const req of authorityBundle.requirements) {
           reqRevisionCache.set(req.id, req);
@@ -137,9 +411,53 @@ export class EvaluateExportStalenessUseCase {
           scope: input.scope
         });
 
-        const mappingByStoryId = new Map<string, BacklogExportMapping>();
-        for (const m of relevantMappings) {
-          mappingByStoryId.set(m.storyId, m);
+        // Optional remote inspection (fail-closed on non-404 errors)
+        const remoteIssueStates = new Map<string, RemoteIssueStalenessState>();
+        if (input.inspectRemote) {
+          const gateway = this.resolveGateway(input.provider ?? 'github-issues');
+          if (gateway?.getWorkItem) {
+            for (const m of relevantMappings) {
+              const snapshot = await gateway.getWorkItem({
+                targetContainer: m.externalContainer,
+                externalWorkItemId: m.externalWorkItemId
+              });
+              if (!snapshot) {
+                remoteIssueStates.set(m.storyId, {
+                  exists: false,
+                  state: 'missing'
+                });
+              } else {
+                const parsedProv = snapshot.parsedProvenance;
+                const parsedRenderedHash =
+                  typeof parsedProv?.renderedContentHash === 'string'
+                    ? parsedProv.renderedContentHash
+                    : undefined;
+                let observedRenderedHash: string | undefined;
+                let provenanceValid = false;
+                if (parsedProv && parsedRenderedHash) {
+                  const bodyWithoutProv = stripSdlcProvenanceComment(snapshot.body);
+                  observedRenderedHash = computeRenderedSdlcIssueDigest({
+                    rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
+                    storyId: String(parsedProv.storyId ?? m.storyId),
+                    targetContainer: String(parsedProv.targetContainer ?? m.externalContainer),
+                    title: snapshot.title,
+                    canonicalBodyWithoutHash: bodyWithoutProv
+                  });
+                  provenanceValid = observedRenderedHash === parsedRenderedHash;
+                }
+                remoteIssueStates.set(m.storyId, {
+                  exists: true,
+                  state: snapshot.state,
+                  title: snapshot.title,
+                  body: snapshot.body,
+                  remoteContentSha256: snapshot.remoteContentSha256,
+                  parsedRenderedContentHash: parsedRenderedHash,
+                  observedRenderedContentHash: observedRenderedHash,
+                  provenanceValid
+                });
+              }
+            }
+          }
         }
 
         const lookupRequirementRevision = (revId: string) => {
@@ -194,7 +512,9 @@ export class EvaluateExportStalenessUseCase {
             mappingBaselineId: mapping.baselineId,
             currentBaselineId: baseline.id,
             engineeringDecisionIds,
-            prerequisites
+            prerequisites,
+            expectedV4RenderedContentHash: expectedRenderedContentHashes.get(story.id),
+            storyContentHash: mapping.epicExportLineage?.storyContentHash
           });
         };
 
@@ -222,9 +542,20 @@ export class EvaluateExportStalenessUseCase {
           computeStoryHash,
           matchesStoryHash,
           advisorySemanticImpacts,
-          targetStoryIds: input.storyIds
+          targetStoryIds: input.storyIds,
+          epicContext,
+          remoteIssueStates: input.inspectRemote ? remoteIssueStates : undefined
         });
 
+        const conflictPreviewDigest = computeConflictPreviewDigest(
+          report.stories.map((s) => ({
+            storyId: s.storyId,
+            classification: s.classification,
+            causes: s.causes,
+            externalWorkItemId: s.exportedLineage?.externalWorkItemId
+          }))
+        );
+
         this.telemetryRegistry.setGauge(
           'solutions_studio_export_staleness_count',
           report.currentCount,
@@ -253,6 +584,8 @@ export class EvaluateExportStalenessUseCase {
           staleCount: report.staleCount,
           impactedCount: report.impactedCount,
           unexportedCount: report.unexportedCount,
+          conflictedCount: report.conflictedCount,
+          conflictPreviewDigest,
           stories: report.stories.map((s) => ({
             storyId: s.storyId,
             classification: s.classification,
@@ -275,7 +608,17 @@ export class EvaluateExportStalenessUseCase {
                     : undefined,
                   exportedAt: s.exportedLineage.exportedAt,
                   externalWorkItemId: s.exportedLineage.externalWorkItemId,
-                  externalUrl: s.exportedLineage.externalUrl
+                  externalUrl: s.exportedLineage.externalUrl,
+                  ...(s.exportedLineage.epicExportLineage !== undefined
+                    ? {
+                        epicExportLineage: {
+                          ...s.exportedLineage.epicExportLineage,
+                          designAssetRefs: s.exportedLineage.epicExportLineage.designAssetRefs
+                            ? [...s.exportedLineage.epicExportLineage.designAssetRefs]
+                            : undefined
+                        }
+                      }
+                    : {})
                 }
               : undefined,
             impactedByPrerequisiteStoryIds: [...s.impactedByPrerequisiteStoryIds],
@@ -298,7 +641,17 @@ export class EvaluateExportStalenessUseCase {
                   exportedBy: h.exportedBy,
                   externalWorkItemId: h.externalWorkItemId,
                   externalUrl: h.externalUrl,
-                  updateRationale: h.updateRationale
+                  updateRationale: h.updateRationale,
+                  ...(h.epicExportLineage !== undefined
+                    ? {
+                        epicExportLineage: {
+                          ...h.epicExportLineage,
+                          designAssetRefs: h.epicExportLineage.designAssetRefs
+                            ? [...h.epicExportLineage.designAssetRefs]
+                            : undefined
+                        }
+                      }
+                    : {})
                 }))
               : [],
             advisorySemanticImpact: s.advisorySemanticImpact
diff --git a/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts b/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts
index 1efb8f9..7be942b 100644
--- a/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts
+++ b/apps/orchestrator/src/application/use-cases/ExportBacklogUseCase.ts
@@ -1,26 +1,66 @@
 import { randomUUID } from 'node:crypto';
 import {
+  buildStableExportMarker,
+  canonicalJsonStringify,
+  computeConflictPreviewDigest,
+  computeRenderedSdlcIssueDigest,
   createRequirementsBaselineId,
   createStoryId,
   createBacklogExportMapping,
   createBacklogExportMappingId,
+  createEpicCompilationCandidateId,
+  createEpicExportRun,
+  createEpicExportRunId,
+  EpicCompilationCandidateNotFoundError,
+  EpicExportAuthorizationMismatchError,
+  EpicExportBlockedError,
+  formatExternalDesignLocatorRef,
+  renderSdlcGitHubIssue,
+  renderSdlcGitHubIssueSet,
+  SDLC_ISSUE_RENDERER_VERSION,
+  sha256Hex,
   StoryNotReadyForExportError,
+  stripSdlcProvenanceComment,
   now,
   type AuthenticatedActor,
+  type EpicCompilationCandidateId,
+  type EpicExportBlocker,
+  type EpicExportBlockerCode,
+  type EpicExportMappingLineage,
+  type EpicExportOperationMode,
+  type EpicExportRun,
+  type EpicExportStoryItemResult,
+  type InitiativeId,
   type InitiativeScope,
+  type ProductId,
+  type SdlcArchitectureContextInput,
+  type SdlcEmbeddedContractInput,
+  type SdlcGitHubIssueRenderInput,
+  type SdlcPrerequisiteInput,
+  type SdlcVisualContextInput,
   type Story,
   type BacklogExportMapping,
   type BacklogExportHistoryEntry
 } from '@solutions-studio/domain';
 import type {
+  BaselineExportStalenessReportDto,
   ExportBacklogResponseDto,
-  ExportStoryItemResultDto
+  ExportStoryItemResultDto,
+  PreviewEpicExportResponseDto
 } from '@solutions-studio/contracts';
 import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
 import type { IEpicCompilationRepository } from '../ports/persistence/IEpicCompilationRepository.js';
 import type { IArchitecturePolicyRepository } from '../ports/persistence/IArchitecturePolicyRepository.js';
+import type { IObjectStore } from '../ports/persistence/IObjectStore.js';
+import type { IExternalArtifactVerifierPort } from '../ports/epic-compilation/IExternalArtifactVerifierPort.js';
 import type { IAuthorizationPolicy } from '../ports/identity/IAuthorizationPolicy.js';
+import type { GetEngineeringHandoffBundleUseCase } from './GetEngineeringHandoffBundleUseCase.js';
+import { assembleEpicHandoffPackage } from './epic-compilation/assembleEpicHandoffPackage.js';
 import { assertCandidateApprovedForExport } from './epic-compilation/assertCandidateApprovedForExport.js';
+import {
+  buildLiveCandidateDigestManifest,
+  loadLiveEpicAcceptanceInputs
+} from './epic-compilation/resolveAcceptanceContractLiveState.js';
 import type { GetAuthorityBundleUseCase } from './GetAuthorityBundleUseCase.js';
 import type { EvaluateStoryReadinessUseCase } from './EvaluateStoryReadinessUseCase.js';
 import type { BuildStoryDependencyGraphUseCase } from './BuildStoryDependencyGraphUseCase.js';
@@ -61,6 +101,32 @@ export interface ExportBacklogInput {
   readonly scope?: InitiativeScope;
 }
 
+export interface PreviewEpicExportInput {
+  readonly productId: ProductId;
+  readonly initiativeId: InitiativeId;
+  readonly candidateId: EpicCompilationCandidateId | string;
+  readonly targetContainer?: string;
+  readonly trackingIssueNumber?: number;
+  readonly credentials?: { readonly token?: string };
+  readonly actor: AuthenticatedActor;
+}
+
+export interface ExecuteEpicExportInput {
+  readonly productId: ProductId;
+  readonly initiativeId: InitiativeId;
+  readonly candidateId: EpicCompilationCandidateId | string;
+  readonly targetContainer?: string;
+  readonly expectedCandidateDigest: string;
+  readonly expectedDisclosurePreviewDigest: string;
+  readonly operationMode?: EpicExportOperationMode;
+  readonly updateRationale?: string;
+  readonly expectedConflictPreviewDigest?: string;
+  readonly acknowledgeExternalConflicts?: boolean;
+  readonly trackingIssueNumber?: number;
+  readonly credentials?: { readonly token?: string };
+  readonly actor: AuthenticatedActor;
+}
+
 export type BacklogGatewayResolver =
   IBacklogExportGateway | ((providerId: string) => IBacklogExportGateway);
 
@@ -71,6 +137,22 @@ function isRetryableError(error: unknown): boolean {
   return false;
 }
 
+function mapHandoffBlockerCodeToEpicExportCode(code: string): EpicExportBlockerCode {
+  if (code === 'UNSEEDED_GREENFIELD_TARGET') return 'UNSEEDED_GREENFIELD_TARGET';
+  if (code.startsWith('GREENFIELD_SEED')) return 'GREENFIELD_SEED_EVIDENCE_INVALID';
+  if (code.startsWith('ARCHITECTURE_') || code.includes('POLICY')) {
+    return 'ARCHITECTURE_POLICY_BLOCKED';
+  }
+  if (code.startsWith('EXTERNAL_DESIGN') || code.startsWith('VISUAL_')) {
+    return 'DESIGN_ASSET_VERIFICATION_FAILED';
+  }
+  if (code === 'CANDIDATE_APPROVAL_STALE' || code === 'STALE_APPROVAL') {
+    return 'CANDIDATE_APPROVAL_STALE';
+  }
+  if (code.includes('APPROVAL')) return 'CANDIDATE_NOT_APPROVED';
+  return 'HANDOFF_PACKAGE_BLOCKED';
+}
+
 export class ExportBacklogUseCase {
   private readonly evaluateExportStalenessUseCase: EvaluateExportStalenessUseCase;
 
@@ -84,7 +166,12 @@ export class ExportBacklogUseCase {
     evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase,
     private readonly telemetryRegistry: ITelemetryRegistry = TelemetryProvider.default,
     private readonly epicCompilationRepo?: IEpicCompilationRepository,
-    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
+    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository,
+    private readonly objectStore?: IObjectStore,
+    private readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase,
+    private readonly externalArtifactVerifier?: IExternalArtifactVerifierPort,
+    private readonly allowedArtifactRepositories: readonly string[] = [],
+    private readonly allowedArtifactOrigins: readonly string[] = []
   ) {
     this.evaluateExportStalenessUseCase =
       evaluateExportStalenessUseCase ??
@@ -92,7 +179,12 @@ export class ExportBacklogUseCase {
         repository,
         getAuthorityBundleUseCase,
         buildStoryDependencyGraphUseCase,
-        authorizer
+        authorizer,
+        undefined,
+        telemetryRegistry,
+        epicCompilationRepo,
+        architecturePolicyRepo,
+        gatewayResolver
       );
   }
 
@@ -642,4 +734,1276 @@ export class ExportBacklogUseCase {
       input.scope
     );
   }
+
+  private async runEpicExportPreflight(input: {
+    readonly productId: ProductId;
+    readonly initiativeId: InitiativeId;
+    readonly candidateId: EpicCompilationCandidateId;
+    readonly targetContainer?: string;
+    readonly trackingIssueNumber?: number;
+    readonly credentials?: { readonly token?: string };
+    readonly actor: AuthenticatedActor;
+  }) {
+    if (!this.epicCompilationRepo) {
+      throw new Error('epicCompilationRepo is required for epic export');
+    }
+
+    const blockers: EpicExportBlocker[] = [];
+    if (input.actor.actorType !== 'human') {
+      blockers.push({
+        code: 'UNAUTHORIZED_ACTOR',
+        message: 'Authenticated human operator is required to authorize epic export'
+      });
+    }
+
+    const candidate = await this.epicCompilationRepo.getCandidate(
+      input.candidateId,
+      input.productId
+    );
+    if (!candidate || candidate.initiativeId !== input.initiativeId) {
+      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
+    }
+
+    const scope: InitiativeScope = {
+      kind: 'initiative',
+      productId: candidate.productId,
+      initiativeId: candidate.initiativeId
+    };
+
+    const target = candidate.inputManifest.target;
+    const defaultTargetContainer =
+      target.mode === 'registered-execution'
+        ? target.repositorySlug
+        : target.prospectiveRepositorySlug;
+    const targetContainer = input.targetContainer?.trim() || defaultTargetContainer;
+    const targetRepositoryId =
+      target.mode === 'registered-execution' ? target.repositoryId : undefined;
+
+    if (target.mode !== 'registered-execution') {
+      blockers.push({
+        code: 'UNSEEDED_GREENFIELD_TARGET',
+        message:
+          'Greenfield target is not yet seeded and registered; seed repository and pin commit SHA before GitHub export'
+      });
+    } else if (targetContainer !== target.repositorySlug) {
+      blockers.push({
+        code: 'TARGET_REPOSITORY_MISMATCH',
+        message: `Requested target container '${targetContainer}' does not match candidate registered repository '${target.repositorySlug}'`
+      });
+    }
+
+    const gateway = this.resolveGateway('github-issues');
+
+    const [assembled, live, approvedExcerpts, externalLocators, existingMappings] =
+      await Promise.all([
+        assembleEpicHandoffPackage({
+          candidate,
+          requestedPackageKind: 'executable-handoff-package',
+          epicCompilationRepo: this.epicCompilationRepo,
+          requirementsRepo: this.repository,
+          architecturePolicyRepo: this.architecturePolicyRepo,
+          objectStore: this.objectStore,
+          getEngineeringHandoffBundleUseCase: this.getEngineeringHandoffBundleUseCase,
+          externalArtifactVerifier: this.externalArtifactVerifier,
+          allowedArtifactRepositories: this.allowedArtifactRepositories,
+          allowedArtifactOrigins: this.allowedArtifactOrigins
+        }),
+        loadLiveEpicAcceptanceInputs({
+          candidate,
+          requirementsRepo: this.repository,
+          epicCompilationRepo: this.epicCompilationRepo,
+          architecturePolicyRepo: this.architecturePolicyRepo
+        }),
+        this.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
+          candidate.id,
+          candidate.productId
+        ),
+        this.epicCompilationRepo.listExternalDesignAssetLocators(
+          candidate.id,
+          candidate.productId
+        ),
+        this.repository.listBacklogExportMappings({
+          scope,
+          provider: gateway.providerId,
+          externalContainer: targetContainer
+        })
+      ]);
+
+    for (const b of assembled.blockers) {
+      blockers.push({
+        code: mapHandoffBlockerCodeToEpicExportCode(b.code),
+        message: b.message,
+        ...(b.refId !== undefined ? { entityId: b.refId } : {})
+      });
+    }
+
+    if (gateway.verifyTargetPermissions) {
+      const perm = await gateway.verifyTargetPermissions({
+        targetContainer,
+        credentials: input.credentials
+      });
+      if (!perm.permitted) {
+        blockers.push({
+          code: perm.blockerCode ?? 'TARGET_PERMISSION_DENIED',
+          message: perm.reason ?? `Export permission denied for '${targetContainer}'`,
+          entityId: targetContainer
+        });
+      }
+    }
+
+    let seedEvidenceId: string | undefined;
+    let seedEvidenceDigest: string | undefined;
+    if (
+      target.mode === 'registered-execution' &&
+      target.architectureOrigin === 'greenfield-seeded'
+    ) {
+      const latestSeed = await this.epicCompilationRepo.getLatestGreenfieldSeedEvidence({
+        candidateId: candidate.id,
+        productId: candidate.productId,
+        repositoryId: target.repositoryId
+      });
+      seedEvidenceId = latestSeed?.id ?? target.verifiedSeedEvidenceRef?.seedEvidenceId;
+      seedEvidenceDigest =
+        latestSeed?.seedEvidenceDigest ?? target.verifiedSeedEvidenceRef?.seedEvidenceDigest;
+    }
+
+    const targetCommitSha =
+      target.mode === 'registered-execution'
+        ? target.commitSha
+        : assembled.manifest.targetRepo.commitSha;
+
+    const baseline = live.baseline;
+    let stalenessReport: BaselineExportStalenessReportDto | undefined;
+    if (baseline) {
+      try {
+        stalenessReport = await this.evaluateExportStalenessUseCase.execute({
+          baselineId: baseline.id,
+          provider: gateway.providerId,
+          targetContainer,
+          actor: input.actor,
+          scope,
+          candidateId: candidate.id,
+          productId: candidate.productId,
+          inspectRemote: true,
+          trackingIssueNumber: input.trackingIssueNumber
+        });
+      } catch (err) {
+        blockers.push({
+          code: 'REMOTE_INSPECTION_FAILED',
+          message: `Remote GitHub issue inspection failed (fail-closed): ${err instanceof Error ? err.message : String(err)}`,
+          entityId: targetContainer
+        });
+      }
+    }
+
+    const [policyConstraintsRaw, engineeringDecisions] = baseline
+      ? await Promise.all([
+          Promise.all(
+            baseline.policyConstraintRevisions.map((pcId) =>
+              this.repository.getPolicyConstraintRevision(pcId, scope)
+            )
+          ),
+          this.repository.listEngineeringDecisions({ baselineId: baseline.id, scope })
+        ])
+      : [[], []];
+    const policyConstraints = policyConstraintsRaw.filter(
+      (pc): pc is NonNullable<typeof pc> => pc !== undefined
+    );
+
+    const implStories: readonly Story[] =
+      live.implementationStories.length > 0
+        ? live.implementationStories
+        : baseline
+          ? (await this.repository.listStories(baseline.id, scope)).map(mapStoryRecordToDomainStory)
+          : [];
+
+    const dependencyGraph =
+      baseline && implStories.length > 0
+        ? await this.buildStoryDependencyGraphUseCase.execute({
+            baselineId: baseline.id,
+            scope
+          })
+        : undefined;
+    const orderMap = new Map<string, number>();
+    dependencyGraph?.executionOrder?.forEach((id, idx) => orderMap.set(id, idx));
+
+    const sortedImpl = [...implStories].sort((a, b) => {
+      const oa = orderMap.has(a.id) ? orderMap.get(a.id)! : 999999;
+      const ob = orderMap.has(b.id) ? orderMap.get(b.id)! : 999999;
+      return oa - ob || a.id.localeCompare(b.id);
+    });
+
+    const orderedStories: Array<{
+      readonly story: Story;
+      readonly isFinal: boolean;
+      readonly prereqIds: readonly string[];
+    }> = sortedImpl.map((s) => ({
+      story: s,
+      isFinal: false,
+      prereqIds: s.dependencies ?? []
+    }));
+
+    if (live.latestAcceptanceContract?.finalIntegrationStory.story) {
+      orderedStories.push({
+        story: live.latestAcceptanceContract.finalIntegrationStory.story,
+        isFinal: true,
+        prereqIds: live.latestAcceptanceContract.finalIntegrationStory.terminalPrerequisiteStoryIds
+      });
+    }
+
+    const mappingByStoryId = new Map<string, BacklogExportMapping>(
+      existingMappings.map((m) => [m.storyId, m])
+    );
+
+    const policy = live.architecturePolicy;
+    const foundation = live.architectureFoundation;
+    const architectureContext: SdlcArchitectureContextInput | undefined =
+      policy || foundation
+        ? {
+            policyId: policy?.policyId,
+            policyRevisionId: policy?.id,
+            policyRevisionNumber: policy?.revisionNumber,
+            policyProfileKind: policy?.profileKind,
+            policyDigest: policy?.policyDigest,
+            effectivePolicyDigest: live.effectivePolicyDigest,
+            architectureFoundationRevisionId: foundation?.id,
+            architectureFoundationContentDigest: foundation?.foundationContentDigest,
+            modelingProfile: foundation?.modelingProfile,
+            dependencyDirectionSummary: policy?.specification.dependencyDirection.summary,
+            allowedDirections: policy?.specification.dependencyDirection.allowedDirections,
+            forbiddenDirections: policy?.specification.dependencyDirection.forbiddenDirections,
+            domainPuritySummary: policy?.specification.domainPurity.summary,
+            testObligationsSummary: policy?.specification.testAndValidationObligations.summary,
+            boundaryVerificationRequired:
+              policy?.specification.testAndValidationObligations.boundaryVerificationRequired,
+            requiredChecks: policy?.specification.testAndValidationObligations.requiredChecks,
+            appliedExceptions: live.activePolicyExceptions.map((ex) => ({
+              exceptionId: ex.id,
+              exceptionDigest: ex.exceptionDigest,
+              status: ex.status,
+              ruleKeys: ex.overrides.map((o) => o.ruleKey),
+              rationale: ex.rationale,
+              expiresAt: ex.expiresAt
+            })),
+            relevantAdrs: foundation?.adrDrafts.map((adr) => ({
+              adrKey: adr.adrKey,
+              title: adr.title,
+              decision: adr.decision,
+              consequences: adr.consequences.join('; ')
+            })),
+            brownfieldPreservationRules: foundation?.brownfieldDelta?.observedConventions.map(
+              (c) => `${c.conventionKey}: ${c.summary}`
+            )
+          }
+        : undefined;
+
+    const sharedContracts: readonly SdlcEmbeddedContractInput[] = (
+      live.sharedSolutionDesign?.integrationContracts ?? []
+    ).map((ic) => ({
+      contractKey: ic.contractKey,
+      kind: ic.kind,
+      normativeText: ic.contractSummary,
+      versioningRule: ic.versioningAndCompatibilityRule
+    }));
+
+    const visualContext: SdlcVisualContextInput | undefined = live.visualIntentContract
+      ? {
+          visualIntentContractRevisionId: live.visualIntentContract.id,
+          visualIntentContractDigest: live.visualIntentContract.contractContentDigest,
+          productDesignSystemRevisionId:
+            live.visualIntentContract.pinnedInputs.productDesignSystem?.revisionId,
+          productDesignSystemDigest: live.productDesignSystemDigest,
+          initiativeDesignPackageRevisionId:
+            live.visualIntentContract.pinnedInputs.initiativeDesignPackage?.revisionId,
+          initiativeDesignPackageDigest: live.initiativeDesignPackageDigest,
+          externalDesignVerifications: assembled.externalDesignVerifications
+        }
+      : undefined;
+
+    const storiesById = new Map<string, Story>(orderedStories.map((o) => [o.story.id, o.story]));
+    const buildRenderInput = (
+      item: {
+        readonly story: Story;
+        readonly isFinal: boolean;
+        readonly prereqIds: readonly string[];
+      },
+      currentMappings: ReadonlyMap<string, BacklogExportMapping>,
+      exportVersion?: number
+    ): SdlcGitHubIssueRenderInput => {
+      const prerequisites: SdlcPrerequisiteInput[] = item.prereqIds.map((prereqId) => {
+        const mapped = currentMappings.get(prereqId);
+        const prereqStory = storiesById.get(prereqId);
+        return {
+          storyId: prereqId,
+          externalWorkItemId: mapped?.externalWorkItemId,
+          externalContainer: mapped?.externalContainer,
+          title: prereqStory?.title
+        };
+      });
+      const storyContentHash =
+        item.story.normativeContentHash ?? sha256Hex(canonicalJsonStringify(item.story));
+      const exportMarker = buildStableExportMarker({
+        productId: candidate.productId,
+        initiativeId: candidate.initiativeId,
+        storyId: item.story.id
+      });
+      return {
+        targetContainer,
+        story: item.story,
+        baseline: baseline!,
+        requirements: live.requirementRevisions,
+        policyConstraints,
+        engineeringDecisions,
+        prerequisites,
+        storyContentHash,
+        sdlcContext: {
+          targetMode: target.mode,
+          targetCommitSha,
+          seedEvidenceId,
+          seedEvidenceDigest,
+          exportMarker,
+          ...(exportVersion !== undefined ? { exportVersion } : {}),
+          productId: candidate.productId,
+          initiativeId: candidate.initiativeId,
+          candidateId: candidate.id,
+          candidateVersion: candidate.candidateVersion,
+          candidateDigest: assembled.candidateDigest,
+          baselineDigest: assembled.manifest.baselineRef.approvedBaselineDigest,
+          handoffPackageDigest: assembled.packageDigest,
+          trackingIssueNumber: input.trackingIssueNumber,
+          isFinalIntegrationStory: item.isFinal,
+          excludedOperatorSeedTaskIds: live.excludedOperatorSeedTaskIds,
+          architectureContext,
+          sharedContracts,
+          visualContext,
+          approvedSourceExcerpts: approvedExcerpts,
+          sourceProvenanceRefs: assembled.manifest.sourceProvenanceRefs,
+          acceptanceContractOutcomes: live.latestAcceptanceContract?.measurableOutcomes.map(
+            (o) => ({
+              outcomeId: o.outcomeId,
+              title: o.title,
+              measurableTarget: o.measurableTarget,
+              verificationMethod: o.verificationMethod
+            })
+          ),
+          acceptanceContractJourneys: live.latestAcceptanceContract?.endToEndJourneys.map(
+            (j) => ({
+              journeyId: j.journeyId,
+              title: j.title,
+              expectedEndToEndOutcome: j.expectedEndToEndOutcome,
+              verificationMethod: j.verificationMethod
+            })
+          )
+        }
+      };
+    };
+
+    const previewIssuesSet = baseline
+      ? renderSdlcGitHubIssueSet(
+          orderedStories.map((o) => buildRenderInput(o, mappingByStoryId)),
+          { mode: 'preview', targetContainer }
+        )
+      : {
+          rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
+          targetContainer,
+          isRenderableForExport: false,
+          disclosurePreviewDigest: sha256Hex(canonicalJsonStringify({ targetContainer, issues: [] })),
+          issues: [],
+          blockers: []
+        };
+
+    for (const b of previewIssuesSet.blockers) {
+      blockers.push({
+        code: 'SDLC_RENDER_BLOCKED',
+        message: `${b.code}: ${b.message}`,
+        ...(b.refId !== undefined ? { entityId: b.refId } : {})
+      });
+    }
+
+    const disclosurePreviewDigest = sha256Hex(
+      canonicalJsonStringify({
+        targetContainer,
+        packageDisclosurePreviewDigest: assembled.disclosurePreviewDigest,
+        issueSetDisclosurePreviewDigest: previewIssuesSet.disclosurePreviewDigest
+      })
+    );
+
+    const conflictPreviewDigest =
+      stalenessReport?.conflictPreviewDigest ?? computeConflictPreviewDigest([]);
+
+    const candidateDigestResult =
+      baseline && live.latestAcceptanceContract
+        ? buildLiveCandidateDigestManifest({
+            live,
+            acceptanceContract: live.latestAcceptanceContract
+          })
+        : undefined;
+    const candidateDigest = candidateDigestResult?.candidateDigest ?? assembled.candidateDigest;
+
+    return {
+      candidate,
+      scope,
+      gateway,
+      baseline,
+      live,
+      assembled,
+      externalLocators,
+      existingMappings,
+      orderedStories,
+      buildRenderInput,
+      previewIssuesSet,
+      stalenessReport,
+      blockers,
+      candidateDigest,
+      disclosurePreviewDigest,
+      conflictPreviewDigest,
+      targetRepositoryId,
+      targetContainer,
+      targetCommitSha,
+      seedEvidenceId,
+      seedEvidenceDigest,
+      engineeringDecisions,
+      policyConstraints
+    };
+  }
+
+  async previewEpicExport(input: PreviewEpicExportInput): Promise<PreviewEpicExportResponseDto> {
+    this.authorizer.authorize(input.actor, 'backlog:export');
+    const candidateId = createEpicCompilationCandidateId(input.candidateId);
+    const preflight = await this.runEpicExportPreflight({
+      productId: input.productId,
+      initiativeId: input.initiativeId,
+      candidateId,
+      targetContainer: input.targetContainer,
+      trackingIssueNumber: input.trackingIssueNumber,
+      credentials: input.credentials,
+      actor: input.actor
+    });
+
+    return {
+      productId: preflight.candidate.productId,
+      initiativeId: preflight.candidate.initiativeId,
+      candidateId: preflight.candidate.id,
+      candidateVersion: preflight.candidate.candidateVersion,
+      candidateDigest: preflight.candidateDigest,
+      handoffPackageDigest: preflight.assembled.packageDigest,
+      disclosurePreviewDigest: preflight.disclosurePreviewDigest,
+      conflictPreviewDigest: preflight.conflictPreviewDigest,
+      targetRepositoryId: preflight.targetRepositoryId,
+      targetContainer: preflight.targetContainer,
+      targetCommitSha: preflight.targetCommitSha,
+      seedEvidenceId: preflight.seedEvidenceId,
+      seedEvidenceDigest: preflight.seedEvidenceDigest,
+      isReadyToExport: preflight.blockers.length === 0,
+      blockers: preflight.blockers,
+      issues: preflight.previewIssuesSet.issues.map((i) => ({
+        ...i,
+        mappedDependencyIssueNumbers: [...i.mappedDependencyIssueNumbers],
+        unmappedPrerequisiteStoryIds: [...i.unmappedPrerequisiteStoryIds],
+        blockers: [...i.blockers],
+        privacyPreview: {
+          includedSections: [...i.privacyPreview.includedSections],
+          approvedSourceExcerptIds: [...i.privacyPreview.approvedSourceExcerptIds],
+          sourceProvenanceIds: [...i.privacyPreview.sourceProvenanceIds],
+          verifiedExternalDesignRefs: [...i.privacyPreview.verifiedExternalDesignRefs],
+          excludedRawPrivateSourcesCount: i.privacyPreview.excludedRawPrivateSourcesCount,
+          secretFindings: [...i.privacyPreview.secretFindings]
+        }
+      })),
+      stalenessReport: preflight.stalenessReport,
+      existingMappings: preflight.existingMappings.map((m) => ({
+        ...m,
+        exportContentHashVersion: m.exportContentHashVersion ?? 1,
+        requirementRevisionIds: [...m.requirementRevisionIds],
+        policyConstraintRevisionIds: m.policyConstraintRevisionIds
+          ? [...m.policyConstraintRevisionIds]
+          : undefined,
+        history: (m.history ?? []).map((h) => ({
+          ...h,
+          exportContentHashVersion: h.exportContentHashVersion ?? 1,
+          requirementRevisionIds: [...h.requirementRevisionIds],
+          policyConstraintRevisionIds: h.policyConstraintRevisionIds
+            ? [...h.policyConstraintRevisionIds]
+            : undefined,
+          epicExportLineage: h.epicExportLineage
+            ? {
+                ...h.epicExportLineage,
+                designAssetRefs: h.epicExportLineage.designAssetRefs
+                  ? [...h.epicExportLineage.designAssetRefs]
+                  : undefined
+              }
+            : undefined
+        })),
+        epicExportLineage: m.epicExportLineage
+          ? {
+              ...m.epicExportLineage,
+              designAssetRefs: m.epicExportLineage.designAssetRefs
+                ? [...m.epicExportLineage.designAssetRefs]
+                : undefined
+            }
+          : undefined
+      }))
+    };
+  }
+
+  async executeEpicExport(input: ExecuteEpicExportInput): Promise<EpicExportRun> {
+    this.authorizer.authorize(input.actor, 'backlog:export');
+    if (!this.epicCompilationRepo) {
+      throw new Error('epicCompilationRepo is required for epic export');
+    }
+    const candidateId = createEpicCompilationCandidateId(input.candidateId);
+    const candidateRecord = await this.epicCompilationRepo.getCandidate(
+      candidateId,
+      input.productId
+    );
+    if (!candidateRecord || candidateRecord.initiativeId !== input.initiativeId) {
+      throw new EpicCompilationCandidateNotFoundError(candidateId, input.productId);
+    }
+
+    const baselineId = candidateRecord.inputManifest.approvedBaselineId
+      ? createRequirementsBaselineId(candidateRecord.inputManifest.approvedBaselineId)
+      : createRequirementsBaselineId('unbaselined');
+    const lockScope: InitiativeScope = {
+      kind: 'initiative',
+      productId: candidateRecord.productId,
+      initiativeId: candidateRecord.initiativeId
+    };
+
+    return this.repository.withBaselineLock(
+      baselineId,
+      async () => {
+        const preflight = await this.runEpicExportPreflight({
+          productId: input.productId,
+          initiativeId: input.initiativeId,
+          candidateId,
+          targetContainer: input.targetContainer,
+          trackingIssueNumber: input.trackingIssueNumber,
+          credentials: input.credentials,
+          actor: input.actor
+        });
+
+        const operationMode: EpicExportOperationMode = input.operationMode ?? 'initial-or-resume';
+        const acknowledgeExternalConflicts = input.acknowledgeExternalConflicts ?? false;
+        const authorizedAt = now();
+        const runId = createEpicExportRunId(`export-run-${randomUUID()}`);
+
+        const recordBlockedRun = async (blockers: readonly EpicExportBlocker[]) => {
+          const blockedRun = createEpicExportRun({
+            id: runId,
+            scope: preflight.scope,
+            candidateId: preflight.candidate.id,
+            candidateVersion: preflight.candidate.candidateVersion,
+            candidateDigest: preflight.candidateDigest,
+            handoffPackageDigest: preflight.assembled.packageDigest,
+            disclosurePreviewDigest: preflight.disclosurePreviewDigest,
+            conflictPreviewDigest: preflight.conflictPreviewDigest,
+            operationMode,
+            status: 'blocked',
+            targetRepositoryId: preflight.targetRepositoryId,
+            targetContainer: preflight.targetContainer,
+            targetCommitSha: preflight.targetCommitSha,
+            seedEvidenceId: preflight.seedEvidenceId,
+            seedEvidenceDigest: preflight.seedEvidenceDigest,
+            authorizedBy: input.actor.id,
+            authorizedAt,
+            updateRationale: input.updateRationale,
+            acknowledgeExternalConflicts,
+            allRequiredMappingsVerified: false,
+            blockers,
+            items: []
+          });
+          await this.epicCompilationRepo!.saveEpicExportRun(blockedRun);
+          return blockedRun;
+        };
+
+        if (input.expectedCandidateDigest !== preflight.candidateDigest) {
+          await recordBlockedRun([
+            {
+              code: 'CANDIDATE_DIGEST_MISMATCH',
+              message: `Expected candidateDigest '${input.expectedCandidateDigest}' does not match live '${preflight.candidateDigest}'`
+            }
+          ]);
+          throw new EpicExportAuthorizationMismatchError(
+            'expectedCandidateDigest',
+            preflight.candidateDigest,
+            input.expectedCandidateDigest,
+            runId
+          );
+        }
+
+        if (input.expectedDisclosurePreviewDigest !== preflight.disclosurePreviewDigest) {
+          await recordBlockedRun([
+            {
+              code: 'DISCLOSURE_DIGEST_MISMATCH',
+              message: `Expected disclosurePreviewDigest '${input.expectedDisclosurePreviewDigest}' does not match live '${preflight.disclosurePreviewDigest}'`
+            }
+          ]);
+          throw new EpicExportAuthorizationMismatchError(
+            'expectedDisclosurePreviewDigest',
+            preflight.disclosurePreviewDigest,
+            input.expectedDisclosurePreviewDigest,
+            runId
+          );
+        }
+
+        if (operationMode === 'authorized-update') {
+          if (!input.updateRationale || input.updateRationale.trim().length === 0) {
+            const blockers: EpicExportBlocker[] = [
+              {
+                code: 'UPDATE_RATIONALE_REQUIRED',
+                message: 'updateRationale is required for authorized-update mode'
+              }
+            ];
+            await recordBlockedRun(blockers);
+            throw new EpicExportBlockedError(preflight.candidate.id, blockers, runId);
+          }
+
+          if (input.expectedConflictPreviewDigest !== preflight.conflictPreviewDigest) {
+            await recordBlockedRun([
+              {
+                code: 'CONFLICT_PREVIEW_DIGEST_MISMATCH',
+                message: `Expected conflictPreviewDigest '${input.expectedConflictPreviewDigest ?? 'missing'}' does not match live '${preflight.conflictPreviewDigest}'`
+              }
+            ]);
+            throw new EpicExportAuthorizationMismatchError(
+              'expectedConflictPreviewDigest',
+              preflight.conflictPreviewDigest,
+              input.expectedConflictPreviewDigest ?? '',
+              runId
+            );
+          }
+
+          const hasConflicts = (preflight.stalenessReport?.conflictedCount ?? 0) > 0;
+          if (hasConflicts && !acknowledgeExternalConflicts) {
+            const blockers: EpicExportBlocker[] = [
+              {
+                code: 'CONFLICT_ACKNOWLEDGMENT_REQUIRED',
+                message:
+                  'acknowledgeExternalConflicts=true is required to overwrite externally edited or conflicted GitHub issues'
+              }
+            ];
+            await recordBlockedRun(blockers);
+            throw new EpicExportBlockedError(preflight.candidate.id, blockers, runId);
+          }
+        }
+
+        if (preflight.blockers.length > 0 || !preflight.baseline) {
+          const effectiveBlockers: EpicExportBlocker[] =
+            preflight.blockers.length > 0
+              ? preflight.blockers
+              : [
+                  {
+                    code: 'HANDOFF_PACKAGE_BLOCKED',
+                    message: 'Approved requirements baseline is missing'
+                  }
+                ];
+          await recordBlockedRun(effectiveBlockers);
+          throw new EpicExportBlockedError(preflight.candidate.id, effectiveBlockers, runId);
+        }
+
+        const currentMappings = new Map<string, BacklogExportMapping>(
+          preflight.existingMappings.map((m) => [m.storyId, m])
+        );
+        const stalenessByStoryId = new Map(
+          (preflight.stalenessReport?.stories ?? []).map((s) => [s.storyId, s])
+        );
+
+        const buildLineage = (params: {
+          readonly storyId: string;
+          readonly storyContentHash: string;
+          readonly renderedContentHash: string;
+          readonly remoteContentSha256?: string;
+          readonly exportMarker: string;
+          readonly isFinalIntegrationStory: boolean;
+        }): EpicExportMappingLineage => ({
+          candidateId: preflight.candidate.id,
+          candidateVersion: preflight.candidate.candidateVersion,
+          candidateDigest: preflight.candidateDigest,
+          handoffPackageDigest: preflight.assembled.packageDigest,
+          ...(preflight.targetCommitSha ? { targetCommitSha: preflight.targetCommitSha } : {}),
+          ...(preflight.seedEvidenceId && preflight.seedEvidenceDigest
+            ? {
+                seedEvidenceId: preflight.seedEvidenceId,
+                seedEvidenceDigest: preflight.seedEvidenceDigest
+              }
+            : {}),
+          ...(preflight.live.architecturePolicy?.id
+            ? { policyRevisionId: preflight.live.architecturePolicy.id }
+            : {}),
+          ...(preflight.live.effectivePolicyDigest
+            ? { effectivePolicyDigest: preflight.live.effectivePolicyDigest }
+            : {}),
+          ...(preflight.live.architectureFoundation?.id
+            ? { architectureFoundationRevisionId: preflight.live.architectureFoundation.id }
+            : {}),
+          ...(preflight.live.architectureFoundation?.foundationContentDigest
+            ? {
+                architectureFoundationContentDigest:
+                  preflight.live.architectureFoundation.foundationContentDigest
+              }
+            : {}),
+          ...(preflight.live.visualIntentContract?.id
+            ? { visualIntentContractRevisionId: preflight.live.visualIntentContract.id }
+            : {}),
+          ...(preflight.live.visualIntentContract?.contractContentDigest
+            ? {
+                visualIntentContractDigest:
+                  preflight.live.visualIntentContract.contractContentDigest
+              }
+            : {}),
+          ...(preflight.externalLocators.length > 0
+            ? {
+                designAssetRefs: preflight.externalLocators.map((loc) => ({
+                  designArtifactId: loc.designArtifactId,
+                  designRevisionId: loc.designRevisionId,
+                  assetRelativePath: loc.assetRelativePath,
+                  contentHash: loc.expectedContentHash,
+                  locatorRef: formatExternalDesignLocatorRef(loc.target)
+                }))
+              }
+            : {}),
+          storyContentHash: params.storyContentHash,
+          renderedContentHash: params.renderedContentHash,
+          ...(params.remoteContentSha256 !== undefined
+            ? { remoteContentSha256: params.remoteContentSha256 }
+            : {}),
+          exportMarker: params.exportMarker,
+          isFinalIntegrationStory: params.isFinalIntegrationStory
+        });
+
+        const itemResults: EpicExportStoryItemResult[] = [];
+
+        for (const ordered of preflight.orderedStories) {
+          const { story, isFinal, prereqIds } = ordered;
+          const exportMarker = buildStableExportMarker({
+            productId: preflight.candidate.productId,
+            initiativeId: preflight.candidate.initiativeId,
+            storyId: story.id
+          });
+
+          const missingPrereqs = prereqIds.filter((pid) => !currentMappings.has(pid));
+          if (missingPrereqs.length > 0) {
+            itemResults.push({
+              storyId: story.id,
+              isFinalIntegrationStory: isFinal,
+              status: 'blocked-unmapped-prereq',
+              stalenessClassification:
+                stalenessByStoryId.get(story.id)?.classification ?? 'UNEXPORTED',
+              exportMarker,
+              retryable: true,
+              reason: `Missing mapped prerequisite(s): ${missingPrereqs.join(', ')}`
+            });
+            continue;
+          }
+
+          const executeWithStoryLock = this.repository.withBacklogExportLock
+            ? (fn: () => Promise<void>) =>
+                this.repository.withBacklogExportLock!(
+                  {
+                    provider: preflight.gateway.providerId,
+                    externalContainer: preflight.targetContainer,
+                    storyId: story.id,
+                    scope: preflight.scope
+                  },
+                  fn
+                )
+            : (fn: () => Promise<void>) => fn();
+
+          await executeWithStoryLock(
+            async () => {
+              const existingMapping = currentMappings.get(story.id);
+              const nextVersion = (existingMapping?.exportVersion ?? 0) + 1;
+              const renderInput = preflight.buildRenderInput(
+                ordered,
+                currentMappings,
+                existingMapping ? nextVersion : 1
+              );
+              const renderedPreview = renderSdlcGitHubIssue(renderInput, {
+                mode: 'executable',
+                targetContainer: preflight.targetContainer
+              });
+              const prereqRefs: BacklogExportPrerequisiteRef[] = prereqIds.map((pid) => ({
+                storyId: createStoryId(pid),
+                externalWorkItemId: currentMappings.get(pid)?.externalWorkItemId,
+                externalContainer: currentMappings.get(pid)?.externalContainer
+              }));
+              const prereqVersions: Record<string, number> = {};
+              for (const pid of prereqIds) {
+                const pm = currentMappings.get(pid);
+                if (pm) prereqVersions[pid] = pm.exportVersion;
+              }
+
+              const payload: BacklogExportPayload = {
+                story,
+                baseline: preflight.baseline!,
+                requirements: preflight.live.requirementRevisions,
+                policyConstraints: preflight.policyConstraints,
+                engineeringDecisions: preflight.engineeringDecisions,
+                contentHash: renderInput.storyContentHash,
+                targetContainer: preflight.targetContainer,
+                prerequisites: prereqRefs,
+                exportVersion: existingMapping ? nextVersion : 1,
+                history: existingMapping?.history ?? [],
+                sdlcContext: renderInput.sdlcContext
+              };
+
+              if (!existingMapping) {
+                // Check remote marker first to avoid duplicate creation
+                const remoteMatch = preflight.gateway.findWorkItemByMarker
+                  ? await preflight.gateway.findWorkItemByMarker({
+                      targetContainer: preflight.targetContainer,
+                      exportMarker,
+                      storyId: story.id,
+                      baselineId: preflight.baseline!.id,
+                      credentials: input.credentials
+                    })
+                  : undefined;
+
+                if (remoteMatch) {
+                  const bodyWithoutProv = stripSdlcProvenanceComment(remoteMatch.body);
+                  const parsedProv = remoteMatch.parsedProvenance;
+                  const rawParsedRenderedHash =
+                    typeof parsedProv?.renderedContentHash === 'string'
+                      ? parsedProv.renderedContentHash.trim()
+                      : undefined;
+                  const parsedRenderedHash =
+                    rawParsedRenderedHash && /^[a-f0-9]{64}$/i.test(rawParsedRenderedHash)
+                      ? rawParsedRenderedHash
+                      : undefined;
+                  const observedDigest = parsedProv
+                    ? computeRenderedSdlcIssueDigest({
+                        rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
+                        storyId: String(parsedProv.storyId ?? story.id),
+                        targetContainer: String(
+                          parsedProv.targetContainer ?? preflight.targetContainer
+                        ),
+                        title: remoteMatch.title,
+                        canonicalBodyWithoutHash: bodyWithoutProv
+                      })
+                    : undefined;
+                  const isCleanRemote = Boolean(
+                    parsedProv && parsedRenderedHash && observedDigest === parsedRenderedHash
+                  );
+                  const unverifiedSentinelHash = sha256Hex(
+                    `unverified-remote-provenance:${remoteMatch.externalWorkItemId}`
+                  );
+
+                  const reconciledMapping = createBacklogExportMapping({
+                    id: createBacklogExportMappingId(`map-${randomUUID()}`),
+                    storyId: story.id,
+                    storyVersion: story.version ?? 1,
+                    exportVersion: 1,
+                    exportContentHashVersion: 4,
+                    baselineId: preflight.baseline!.id,
+                    requirementRevisionIds: story.requirementRevisionIds,
+                    policyConstraintRevisionIds: story.policyConstraintRevisionIds,
+                    prerequisiteExportVersions: prereqVersions,
+                    provider: preflight.gateway.providerId,
+                    externalContainer: preflight.targetContainer,
+                    externalWorkItemId: remoteMatch.externalWorkItemId,
+                    externalUrl: remoteMatch.externalUrl,
+                    exportContentHash: parsedRenderedHash ?? unverifiedSentinelHash,
+                    exportedAt: authorizedAt,
+                    exportedBy: input.actor.id,
+                    scope: preflight.scope,
+                    targetRepositoryId: preflight.targetRepositoryId,
+                    epicExportLineage: buildLineage({
+                      storyId: story.id,
+                      storyContentHash: renderInput.storyContentHash,
+                      renderedContentHash: parsedRenderedHash ?? '',
+                      remoteContentSha256: isCleanRemote
+                        ? remoteMatch.remoteContentSha256
+                        : undefined,
+                      exportMarker,
+                      isFinalIntegrationStory: isFinal
+                    })
+                  });
+                  await this.repository.saveBacklogExportMapping(reconciledMapping);
+                  currentMappings.set(story.id, reconciledMapping);
+
+                  if (!isCleanRemote) {
+                    if (operationMode === 'authorized-update' && acknowledgeExternalConflicts) {
+                      try {
+                        const updated = await preflight.gateway.updateWorkItem({
+                          targetContainer: preflight.targetContainer,
+                          payload,
+                          existingMapping: reconciledMapping,
+                          credentials: input.credentials
+                        });
+                        const historyEntry: BacklogExportHistoryEntry = {
+                          exportVersion: reconciledMapping.exportVersion,
+                          baselineId: reconciledMapping.baselineId,
+                          storyVersion: reconciledMapping.storyVersion,
+                          requirementRevisionIds: reconciledMapping.requirementRevisionIds,
+                          policyConstraintRevisionIds: reconciledMapping.policyConstraintRevisionIds,
+                          exportContentHash: reconciledMapping.exportContentHash,
+                          exportContentHashVersion: 4,
+                          prerequisiteExportVersions: reconciledMapping.prerequisiteExportVersions,
+                          exportedAt: reconciledMapping.exportedAt,
+                          exportedBy: reconciledMapping.exportedBy,
+                          externalWorkItemId: reconciledMapping.externalWorkItemId,
+                          externalUrl: reconciledMapping.externalUrl,
+                          updateRationale: input.updateRationale,
+                          epicExportLineage: reconciledMapping.epicExportLineage
+                        };
+                        const updatedMapping = createBacklogExportMapping({
+                          ...reconciledMapping,
+                          exportVersion: 2,
+                          exportContentHash: renderedPreview.renderedContentHash,
+                          exportedAt: now(),
+                          exportedBy: input.actor.id,
+                          history: [historyEntry],
+                          epicExportLineage: buildLineage({
+                            storyId: story.id,
+                            storyContentHash: renderInput.storyContentHash,
+                            renderedContentHash: renderedPreview.renderedContentHash,
+                            remoteContentSha256: updated.remoteContentSha256,
+                            exportMarker,
+                            isFinalIntegrationStory: isFinal
+                          })
+                        });
+                        await this.repository.updateBacklogExportMapping(updatedMapping);
+                        currentMappings.set(story.id, updatedMapping);
+                        itemResults.push({
+                          storyId: story.id,
+                          isFinalIntegrationStory: isFinal,
+                          status: 'updated',
+                          stalenessClassification: 'CONFLICTED',
+                          externalWorkItemId: updatedMapping.externalWorkItemId,
+                          externalUrl: updatedMapping.externalUrl,
+                          exportVersion: updatedMapping.exportVersion,
+                          exportMarker,
+                          renderedContentHash: renderedPreview.renderedContentHash,
+                          retryable: false
+                        });
+                        return;
+                      } catch (err) {
+                        itemResults.push({
+                          storyId: story.id,
+                          isFinalIntegrationStory: isFinal,
+                          status: 'failed',
+                          stalenessClassification: 'CONFLICTED',
+                          externalWorkItemId: reconciledMapping.externalWorkItemId,
+                          exportMarker,
+                          retryable: isRetryableError(err),
+                          reason: err instanceof Error ? err.message : String(err)
+                        });
+                        return;
+                      }
+                    }
+
+                    itemResults.push({
+                      storyId: story.id,
+                      isFinalIntegrationStory: isFinal,
+                      status: 'skipped-conflicted',
+                      stalenessClassification: 'CONFLICTED',
+                      externalWorkItemId: reconciledMapping.externalWorkItemId,
+                      externalUrl: reconciledMapping.externalUrl,
+                      exportVersion: reconciledMapping.exportVersion,
+                      exportMarker,
+                      retryable: false,
+                      reason:
+                        'Reconciled remote GitHub issue has external edits or invalid provenance; requires authorized-update with acknowledgeExternalConflicts=true',
+                      causes: [
+                        {
+                          category: 'EXTERNAL_ISSUE_EDITED',
+                          message: `External work item '${reconciledMapping.externalWorkItemId}' was edited externally before reconciliation`,
+                          entityId: reconciledMapping.externalWorkItemId
+                        }
+                      ]
+                    });
+                    return;
+                  }
+
+                  if (parsedRenderedHash === renderedPreview.renderedContentHash) {
+                    itemResults.push({
+                      storyId: story.id,
+                      isFinalIntegrationStory: isFinal,
+                      status: 'reconciled',
+                      stalenessClassification: 'CURRENT',
+                      externalWorkItemId: reconciledMapping.externalWorkItemId,
+                      externalUrl: reconciledMapping.externalUrl,
+                      exportVersion: reconciledMapping.exportVersion,
+                      exportMarker,
+                      renderedContentHash: parsedRenderedHash,
+                      retryable: false
+                    });
+                    return;
+                  }
+
+                  itemResults.push({
+                    storyId: story.id,
+                    isFinalIntegrationStory: isFinal,
+                    status: 'skipped-stale',
+                    stalenessClassification: 'STALE',
+                    externalWorkItemId: reconciledMapping.externalWorkItemId,
+                    externalUrl: reconciledMapping.externalUrl,
+                    exportVersion: reconciledMapping.exportVersion,
+                    exportMarker,
+                    renderedContentHash: parsedRenderedHash,
+                    retryable: false,
+                    reason: 'Reconciled remote issue has stale content hash; requires authorized-update'
+                  });
+                  return;
+                }
+
+                // Create new issue
+                try {
+                  const created = await preflight.gateway.createWorkItem({
+                    targetContainer: preflight.targetContainer,
+                    payload,
+                    credentials: input.credentials
+                  });
+                  const newMapping = createBacklogExportMapping({
+                    id: createBacklogExportMappingId(`map-${randomUUID()}`),
+                    storyId: story.id,
+                    storyVersion: story.version ?? 1,
+                    exportVersion: 1,
+                    exportContentHashVersion: 4,
+                    baselineId: preflight.baseline!.id,
+                    requirementRevisionIds: story.requirementRevisionIds,
+                    policyConstraintRevisionIds: story.policyConstraintRevisionIds,
+                    prerequisiteExportVersions: prereqVersions,
+                    provider: preflight.gateway.providerId,
+                    externalContainer: preflight.targetContainer,
+                    externalWorkItemId: created.externalWorkItemId,
+                    externalUrl: created.externalUrl,
+                    exportContentHash: renderedPreview.renderedContentHash,
+                    exportedAt: now(),
+                    exportedBy: input.actor.id,
+                    scope: preflight.scope,
+                    targetRepositoryId: preflight.targetRepositoryId,
+                    epicExportLineage: buildLineage({
+                      storyId: story.id,
+                      storyContentHash: renderInput.storyContentHash,
+                      renderedContentHash: renderedPreview.renderedContentHash,
+                      remoteContentSha256: created.remoteContentSha256,
+                      exportMarker,
+                      isFinalIntegrationStory: isFinal
+                    })
+                  });
+                  await this.repository.saveBacklogExportMapping(newMapping);
+                  currentMappings.set(story.id, newMapping);
+                  itemResults.push({
+                    storyId: story.id,
+                    isFinalIntegrationStory: isFinal,
+                    status: 'created',
+                    stalenessClassification: 'CURRENT',
+                    externalWorkItemId: newMapping.externalWorkItemId,
+                    externalUrl: newMapping.externalUrl,
+                    exportVersion: newMapping.exportVersion,
+                    exportMarker,
+                    renderedContentHash: renderedPreview.renderedContentHash,
+                    retryable: false
+                  });
+                } catch (err) {
+                  if (err instanceof RealBacklogMutationForbiddenError) throw err;
+                  itemResults.push({
+                    storyId: story.id,
+                    isFinalIntegrationStory: isFinal,
+                    status: 'failed',
+                    stalenessClassification: 'UNEXPORTED',
+                    exportMarker,
+                    retryable: isRetryableError(err),
+                    reason: err instanceof Error ? err.message : String(err)
+                  });
+                }
+                return;
+              }
+
+              // Existing local mapping
+              const staleness = stalenessByStoryId.get(story.id);
+              const classification = staleness?.classification ?? 'CURRENT';
+              if (
+                classification === 'CURRENT' &&
+                existingMapping.exportContentHash === renderedPreview.renderedContentHash
+              ) {
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'unchanged',
+                  stalenessClassification: 'CURRENT',
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  exportVersion: existingMapping.exportVersion,
+                  exportMarker,
+                  renderedContentHash: existingMapping.exportContentHash,
+                  retryable: false
+                });
+                return;
+              }
+
+              if (
+                classification === 'CONFLICTED' &&
+                (operationMode !== 'authorized-update' || !acknowledgeExternalConflicts)
+              ) {
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'skipped-conflicted',
+                  stalenessClassification: 'CONFLICTED',
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  exportVersion: existingMapping.exportVersion,
+                  exportMarker,
+                  retryable: false,
+                  reason: 'External GitHub issue is conflicted; requires authorized-update with acknowledgeExternalConflicts=true',
+                  causes: staleness?.causes
+                });
+                return;
+              }
+
+              if (
+                (classification === 'STALE' || classification === 'IMPACTED') &&
+                operationMode !== 'authorized-update'
+              ) {
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'skipped-stale',
+                  stalenessClassification: classification,
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  exportVersion: existingMapping.exportVersion,
+                  exportMarker,
+                  retryable: false,
+                  reason: 'Existing exported issue is stale/impacted; requires authorized-update',
+                  causes: staleness?.causes
+                });
+                return;
+              }
+
+              try {
+                const updated = await preflight.gateway.updateWorkItem({
+                  targetContainer: preflight.targetContainer,
+                  payload,
+                  existingMapping,
+                  credentials: input.credentials
+                });
+                const historyEntry: BacklogExportHistoryEntry = {
+                  exportVersion: existingMapping.exportVersion,
+                  baselineId: existingMapping.baselineId,
+                  storyVersion: existingMapping.storyVersion,
+                  requirementRevisionIds: existingMapping.requirementRevisionIds,
+                  policyConstraintRevisionIds: existingMapping.policyConstraintRevisionIds,
+                  exportContentHash: existingMapping.exportContentHash,
+                  exportContentHashVersion: existingMapping.exportContentHashVersion ?? 4,
+                  prerequisiteExportVersions: existingMapping.prerequisiteExportVersions,
+                  exportedAt: existingMapping.exportedAt,
+                  exportedBy: existingMapping.exportedBy,
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  externalUrl: existingMapping.externalUrl,
+                  updateRationale: input.updateRationale,
+                  epicExportLineage: existingMapping.epicExportLineage
+                };
+                const updatedMapping = createBacklogExportMapping({
+                  id: existingMapping.id,
+                  storyId: existingMapping.storyId,
+                  storyVersion: story.version ?? 1,
+                  exportVersion: nextVersion,
+                  exportContentHashVersion: 4,
+                  baselineId: preflight.baseline!.id,
+                  requirementRevisionIds: story.requirementRevisionIds,
+                  policyConstraintRevisionIds: story.policyConstraintRevisionIds,
+                  prerequisiteExportVersions: prereqVersions,
+                  provider: existingMapping.provider,
+                  externalContainer: existingMapping.externalContainer,
+                  externalWorkItemId: updated.externalWorkItemId,
+                  externalUrl: updated.externalUrl ?? existingMapping.externalUrl,
+                  exportContentHash: renderedPreview.renderedContentHash,
+                  exportedAt: now(),
+                  exportedBy: input.actor.id,
+                  history: [...(existingMapping.history ?? []), historyEntry],
+                  scope: preflight.scope,
+                  targetRepositoryId: preflight.targetRepositoryId,
+                  epicExportLineage: buildLineage({
+                    storyId: story.id,
+                    storyContentHash: renderInput.storyContentHash,
+                    renderedContentHash: renderedPreview.renderedContentHash,
+                    remoteContentSha256: updated.remoteContentSha256,
+                    exportMarker,
+                    isFinalIntegrationStory: isFinal
+                  })
+                });
+                await this.repository.updateBacklogExportMapping(updatedMapping);
+                currentMappings.set(story.id, updatedMapping);
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'updated',
+                  stalenessClassification: classification,
+                  externalWorkItemId: updatedMapping.externalWorkItemId,
+                  externalUrl: updatedMapping.externalUrl,
+                  exportVersion: updatedMapping.exportVersion,
+                  exportMarker,
+                  renderedContentHash: renderedPreview.renderedContentHash,
+                  retryable: false
+                });
+              } catch (err) {
+                if (err instanceof RealBacklogMutationForbiddenError) throw err;
+                itemResults.push({
+                  storyId: story.id,
+                  isFinalIntegrationStory: isFinal,
+                  status: 'failed',
+                  stalenessClassification: classification,
+                  externalWorkItemId: existingMapping.externalWorkItemId,
+                  exportMarker,
+                  retryable: isRetryableError(err),
+                  reason: err instanceof Error ? err.message : String(err)
+                });
+              }
+            }
+          );
+        }
+
+        const verifiedStatuses = new Set(['created', 'updated', 'reconciled', 'unchanged']);
+        const allRequiredMappingsVerified =
+          preflight.orderedStories.length > 0 &&
+          preflight.orderedStories.every((o) => {
+            const m = currentMappings.get(o.story.id);
+            const r = itemResults.find((ir) => ir.storyId === o.story.id);
+            return Boolean(m && r && verifiedStatuses.has(r.status));
+          });
+
+        const hasFailureOrBlock = itemResults.some(
+          (i) =>
+            i.status === 'failed' ||
+            i.status === 'blocked-unmapped-prereq' ||
+            i.status === 'skipped-stale' ||
+            i.status === 'skipped-conflicted'
+        );
+        const hasSuccess = itemResults.some((i) => verifiedStatuses.has(i.status));
+        const status = !hasFailureOrBlock ? 'completed' : hasSuccess ? 'partial' : 'failed';
+
+        const run = createEpicExportRun({
+          id: runId,
+          scope: preflight.scope,
+          candidateId: preflight.candidate.id,
+          candidateVersion: preflight.candidate.candidateVersion,
+          candidateDigest: preflight.candidateDigest,
+          handoffPackageDigest: preflight.assembled.packageDigest,
+          disclosurePreviewDigest: preflight.disclosurePreviewDigest,
+          conflictPreviewDigest: preflight.conflictPreviewDigest,
+          operationMode,
+          status,
+          targetRepositoryId: preflight.targetRepositoryId,
+          targetContainer: preflight.targetContainer,
+          targetCommitSha: preflight.targetCommitSha,
+          seedEvidenceId: preflight.seedEvidenceId,
+          seedEvidenceDigest: preflight.seedEvidenceDigest,
+          authorizedBy: input.actor.id,
+          authorizedAt,
+          updateRationale: input.updateRationale,
+          acknowledgeExternalConflicts,
+          allRequiredMappingsVerified,
+          blockers: [],
+          items: itemResults
+        });
+
+        await this.epicCompilationRepo!.saveEpicExportRun(run);
+        return run;
+      },
+      lockScope
+    );
+  }
 }
diff --git a/apps/orchestrator/src/http/composition.ts b/apps/orchestrator/src/http/composition.ts
index f9e60d0..4169693 100644
--- a/apps/orchestrator/src/http/composition.ts
+++ b/apps/orchestrator/src/http/composition.ts
@@ -799,6 +799,8 @@ export function composeOrchestratorHttpServer(
 
   const authorizer = options.authorizer ?? new DefaultAuthorizationPolicy(telemetryRegistry);
 
+  const backlogGatewayFactory = options.backlogGatewayFactory ?? new BacklogExportGatewayFactory();
+
   const evaluateExportStalenessUseCase =
     options.evaluateExportStalenessUseCase ??
     new EvaluateExportStalenessUseCase(
@@ -807,7 +809,10 @@ export function composeOrchestratorHttpServer(
       buildStoryDependencyGraphUseCase,
       authorizer,
       undefined,
-      telemetryRegistry
+      telemetryRegistry,
+      epicCompilationRepository,
+      architecturePolicyRepository,
+      (providerId) => backlogGatewayFactory.getGateway(providerId)
     );
 
   const getEngineeringHandoffBundleUseCase =
@@ -899,22 +904,6 @@ export function composeOrchestratorHttpServer(
     options.exportGovernanceAuditUseCase ??
     new ExportGovernanceAuditUseCase(repository, evaluateCandidatePromotionStatusUseCase);
 
-  const backlogGatewayFactory = options.backlogGatewayFactory ?? new BacklogExportGatewayFactory();
-  const exportBacklogUseCase =
-    options.exportBacklogUseCase ??
-    new ExportBacklogUseCase(
-      repository,
-      (providerId) => backlogGatewayFactory.getGateway(providerId),
-      authorizer,
-      getAuthorityBundleUseCase,
-      evaluateStoryReadinessUseCase,
-      buildStoryDependencyGraphUseCase,
-      evaluateExportStalenessUseCase,
-      telemetryRegistry,
-      epicCompilationRepository,
-      architecturePolicyRepository
-    );
-
   const getBacklogExportMappingsUseCase =
     options.getBacklogExportMappingsUseCase ?? new GetBacklogExportMappingsUseCase(repository);
 
@@ -1352,6 +1341,25 @@ export function composeOrchestratorHttpServer(
     allowedArtifactRepositories,
     allowedArtifactOrigins
   );
+  const exportBacklogUseCase =
+    options.exportBacklogUseCase ??
+    new ExportBacklogUseCase(
+      repository,
+      (providerId) => backlogGatewayFactory.getGateway(providerId),
+      authorizer,
+      getAuthorityBundleUseCase,
+      evaluateStoryReadinessUseCase,
+      buildStoryDependencyGraphUseCase,
+      evaluateExportStalenessUseCase,
+      telemetryRegistry,
+      epicCompilationRepository,
+      architecturePolicyRepository,
+      handoffObjectStore,
+      getEngineeringHandoffBundleUseCase,
+      externalArtifactVerifier,
+      allowedArtifactRepositories,
+      allowedArtifactOrigins
+    );
   const renderEpicHandoffPackageUseCase = new RenderEpicHandoffPackageUseCase(
     epicCompilationRepository,
     repository,
@@ -2063,6 +2071,7 @@ export function composeOrchestratorHttpServer(
       renderEpicHandoffPackageUseCase,
       getEpicHandoffPackageUseCase,
       exportPlanningOnlyPackageUseCase,
+      epicCompilationRepository,
       listArchitecturePolicyProfilesUseCase,
       listArchitecturePoliciesUseCase,
       getArchitecturePolicyUseCase,
diff --git a/apps/orchestrator/src/http/dto-mappers.ts b/apps/orchestrator/src/http/dto-mappers.ts
index dba5856..aec6adc 100644
--- a/apps/orchestrator/src/http/dto-mappers.ts
+++ b/apps/orchestrator/src/http/dto-mappers.ts
@@ -531,6 +531,7 @@ export function mapBaselineExportStalenessReportToDto(
     staleCount: report.staleCount,
     impactedCount: report.impactedCount,
     unexportedCount: report.unexportedCount,
+    conflictedCount: report.conflictedCount ?? 0,
     stories: report.stories.map((s) => ({
       storyId: s.storyId,
       classification: s.classification,
diff --git a/apps/orchestrator/src/http/errorMapper.ts b/apps/orchestrator/src/http/errorMapper.ts
index 1a192b8..18f3fcf 100644
--- a/apps/orchestrator/src/http/errorMapper.ts
+++ b/apps/orchestrator/src/http/errorMapper.ts
@@ -118,6 +118,9 @@ import {
   ExternalDesignAssetVerificationError,
   HandoffPackageDisclosureMismatchError,
   SdlcIssueRenderBlockedError,
+  EpicExportBlockedError,
+  EpicExportAuthorizationMismatchError,
+  EpicExportRunNotFoundError,
   VisualInspectionConsentRequiredError,
   VisualInspectionUnsupportedProviderError,
   VisualInspectionBoundsExceededError,
@@ -2680,6 +2683,48 @@ export function mapErrorToResponse(error: unknown): MappedErrorResponse {
       }
     };
   }
+  if (error instanceof EpicExportBlockedError) {
+    return {
+      statusCode: 409,
+      body: {
+        code: 'EPIC_EXPORT_BLOCKED',
+        message: error.message,
+        details: {
+          candidateId: error.candidateId,
+          blockers: error.blockers,
+          ...(error.runId ? { runId: error.runId } : {})
+        }
+      }
+    };
+  }
+  if (error instanceof EpicExportAuthorizationMismatchError) {
+    return {
+      statusCode: 409,
+      body: {
+        code: 'EPIC_EXPORT_AUTHORIZATION_MISMATCH',
+        message: error.message,
+        details: {
+          field: error.field,
+          expectedValue: error.expectedValue,
+          actualValue: error.actualValue,
+          ...(error.runId ? { runId: error.runId } : {})
+        }
+      }
+    };
+  }
+  if (error instanceof EpicExportRunNotFoundError) {
+    return {
+      statusCode: 404,
+      body: {
+        code: 'EPIC_EXPORT_RUN_NOT_FOUND',
+        message: error.message,
+        details: {
+          runId: error.runId,
+          ...(error.candidateId ? { candidateId: error.candidateId } : {})
+        }
+      }
+    };
+  }
   if (error instanceof ExternalDesignAssetLocatorValidationError) {
     return {
       statusCode: 400,
diff --git a/apps/orchestrator/src/http/routes/epicCompilation.ts b/apps/orchestrator/src/http/routes/epicCompilation.ts
index 58b9435..e780477 100644
--- a/apps/orchestrator/src/http/routes/epicCompilation.ts
+++ b/apps/orchestrator/src/http/routes/epicCompilation.ts
@@ -10,8 +10,11 @@ import {
   createEpicVisualIntentContractRevisionId,
   createEpicAcceptanceContractRevisionId,
   createEpicHandoffPackageId,
+  createEpicExportRunId,
   createInitiativeId,
   createProductId,
+  EpicCompilationCandidateNotFoundError,
+  EpicExportRunNotFoundError,
   InvalidScopeError
 } from '@solutions-studio/domain';
 import {
@@ -34,6 +37,9 @@ import {
   ApproveSourceDisclosureExcerptRequestDtoSchema,
   PinExternalDesignAssetLocatorsRequestDtoSchema,
   PreviewSdlcGitHubIssuesRequestDtoSchema,
+  PreviewEpicExportRequestDtoSchema,
+  ExecuteEpicExportRequestDtoSchema,
+  GetEpicExportStalenessQueryDtoSchema,
   RenderEpicHandoffPackageRequestDtoSchema,
   RevokeEpicCandidateApprovalRequestDtoSchema,
   CompileEpicSharedSolutionDesignRequestDtoSchema,
@@ -94,6 +100,9 @@ import type {
   StartEpicCompilationUseCase,
   UpsertCandidateDesignObservationsUseCase
 } from '../../application/use-cases/epic-compilation/index.js';
+import type { ExportBacklogUseCase } from '../../application/use-cases/ExportBacklogUseCase.js';
+import type { EvaluateExportStalenessUseCase } from '../../application/use-cases/EvaluateExportStalenessUseCase.js';
+import type { IEpicCompilationRepository } from '../../application/ports/persistence/IEpicCompilationRepository.js';
 
 export interface EpicCompilationRoutesOptions {
   readonly startEpicCompilationUseCase: StartEpicCompilationUseCase;
@@ -142,6 +151,9 @@ export interface EpicCompilationRoutesOptions {
   readonly renderEpicHandoffPackageUseCase?: RenderEpicHandoffPackageUseCase;
   readonly getEpicHandoffPackageUseCase?: GetEpicHandoffPackageUseCase;
   readonly exportPlanningOnlyPackageUseCase?: ExportPlanningOnlyPackageUseCase;
+  readonly exportBacklogUseCase?: ExportBacklogUseCase;
+  readonly evaluateExportStalenessUseCase?: EvaluateExportStalenessUseCase;
+  readonly epicCompilationRepo?: IEpicCompilationRepository;
 }
 
 const InitiativeParamsSchema = z.object({
@@ -1426,4 +1438,138 @@ export async function epicCompilationRoutes(
       }
     );
   }
+
+  if (options.exportBacklogUseCase) {
+    const exportBacklog = options.exportBacklogUseCase;
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/preview',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = PreviewEpicExportRequestDtoSchema.parse(request.body ?? {});
+        return exportBacklog.previewEpicExport({
+          productId: createProductId(productId),
+          initiativeId: createInitiativeId(initiativeId),
+          candidateId: createEpicCompilationCandidateId(candidateId),
+          targetContainer: body.targetContainer,
+          trackingIssueNumber: body.trackingIssueNumber,
+          actor: request.actor!
+        });
+      }
+    );
+
+    app.post(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/execute',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const body = ExecuteEpicExportRequestDtoSchema.parse(request.body ?? {});
+        return exportBacklog.executeEpicExport({
+          productId: createProductId(productId),
+          initiativeId: createInitiativeId(initiativeId),
+          candidateId: createEpicCompilationCandidateId(candidateId),
+          targetContainer: body.targetContainer,
+          expectedCandidateDigest: body.expectedCandidateDigest,
+          expectedDisclosurePreviewDigest: body.expectedDisclosurePreviewDigest,
+          operationMode: body.operationMode,
+          updateRationale: body.updateRationale,
+          expectedConflictPreviewDigest: body.expectedConflictPreviewDigest,
+          acknowledgeExternalConflicts: body.acknowledgeExternalConflicts,
+          trackingIssueNumber: body.trackingIssueNumber,
+          actor: request.actor!
+        });
+      }
+    );
+  }
+
+  if (options.epicCompilationRepo) {
+    const repo = options.epicCompilationRepo;
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/runs',
+      async (request) => {
+        const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+          request.params
+        );
+        assertHeaderProductMatchesPath(request, productId);
+        const prodId = createProductId(productId);
+        const candId = createEpicCompilationCandidateId(candidateId);
+        const candidate = await repo.getCandidate(candId, prodId);
+        if (!candidate || candidate.initiativeId !== initiativeId) {
+          throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
+        }
+        const runs = await repo.listEpicExportRuns(candId, prodId);
+        return { runs };
+      }
+    );
+
+    app.get(
+      '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/runs/:runId',
+      async (request) => {
+        const { productId, initiativeId, candidateId, runId } = z
+          .object({
+            productId: z.string().min(1),
+            initiativeId: z.string().min(1),
+            candidateId: z.string().min(1),
+            runId: z.string().min(1)
+          })
+          .parse(request.params);
+        assertHeaderProductMatchesPath(request, productId);
+        const prodId = createProductId(productId);
+        const candId = createEpicCompilationCandidateId(candidateId);
+        const candidate = await repo.getCandidate(candId, prodId);
+        if (!candidate || candidate.initiativeId !== initiativeId) {
+          throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
+        }
+        const run = await repo.getEpicExportRun(createEpicExportRunId(runId), prodId);
+        if (!run || run.candidateId !== candId) {
+          throw new EpicExportRunNotFoundError(runId, candidateId);
+        }
+        return run;
+      }
+    );
+
+    if (options.evaluateExportStalenessUseCase) {
+      const evalStaleness = options.evaluateExportStalenessUseCase;
+      app.get(
+        '/api/products/:productId/initiatives/:initiativeId/epic-compilation/candidates/:candidateId/export/staleness',
+        async (request) => {
+          const { productId, initiativeId, candidateId } = CandidateParamsSchema.parse(
+            request.params
+          );
+          assertHeaderProductMatchesPath(request, productId);
+          const query = GetEpicExportStalenessQueryDtoSchema.parse(request.query ?? {});
+          const prodId = createProductId(productId);
+          const initId = createInitiativeId(initiativeId);
+          const candId = createEpicCompilationCandidateId(candidateId);
+          const candidate = await repo.getCandidate(candId, prodId);
+          if (!candidate || candidate.initiativeId !== initId) {
+            throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
+          }
+          const target = candidate.inputManifest.target;
+          const targetContainer =
+            target.mode === 'registered-execution'
+              ? target.repositorySlug
+              : target.prospectiveRepositorySlug;
+          return evalStaleness.execute({
+            baselineId: candidate.inputManifest.approvedBaselineId ?? 'unbaselined',
+            provider: 'github-issues',
+            targetContainer,
+            actor: request.actor,
+            scope: {
+              kind: 'initiative',
+              productId: prodId,
+              initiativeId: initId
+            },
+            candidateId: candId,
+            productId: prodId,
+            inspectRemote: query.inspectRemote
+          });
+        }
+      );
+    }
+  }
 }
diff --git a/apps/orchestrator/src/http/server.ts b/apps/orchestrator/src/http/server.ts
index eb5bb80..538a38b 100644
--- a/apps/orchestrator/src/http/server.ts
+++ b/apps/orchestrator/src/http/server.ts
@@ -1,4 +1,5 @@
 import fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
+import type { IEpicCompilationRepository } from '../application/ports/persistence/IEpicCompilationRepository.js';
 import cors from '@fastify/cors';
 import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
 import type { AuthenticatedActor } from '@solutions-studio/domain';
@@ -507,6 +508,7 @@ export interface OrchestratorServerDependencies {
   readonly renderEpicHandoffPackageUseCase?: RenderEpicHandoffPackageUseCase;
   readonly getEpicHandoffPackageUseCase?: GetEpicHandoffPackageUseCase;
   readonly exportPlanningOnlyPackageUseCase?: ExportPlanningOnlyPackageUseCase;
+  readonly epicCompilationRepository?: IEpicCompilationRepository;
   readonly listArchitecturePolicyProfilesUseCase?: ListArchitecturePolicyProfilesUseCase;
   readonly listArchitecturePoliciesUseCase?: ListArchitecturePoliciesUseCase;
   readonly getArchitecturePolicyUseCase?: GetArchitecturePolicyUseCase;
@@ -1489,7 +1491,12 @@ export function buildServer(
         : {}),
       ...(deps.exportPlanningOnlyPackageUseCase
         ? { exportPlanningOnlyPackageUseCase: deps.exportPlanningOnlyPackageUseCase }
-        : {})
+        : {}),
+      ...(deps.exportBacklogUseCase ? { exportBacklogUseCase: deps.exportBacklogUseCase } : {}),
+      ...(deps.evaluateExportStalenessUseCase
+        ? { evaluateExportStalenessUseCase: deps.evaluateExportStalenessUseCase }
+        : {}),
+      ...(deps.epicCompilationRepository ? { epicCompilationRepo: deps.epicCompilationRepository } : {})
     });
   }
 
diff --git a/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts b/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts
index d3eee9a..ac5bf07 100644
--- a/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts
+++ b/apps/orchestrator/src/infrastructure/backlog/GitHubIssuesBacklogExportAdapter.ts
@@ -1,5 +1,7 @@
 import { z } from 'zod';
 import {
+  buildStableExportMarker,
+  computeRemoteIssueContentHash,
   escapeMarkdownHeadingText,
   now,
   renderSdlcGitHubIssue,
@@ -9,6 +11,8 @@ import {
   type IBacklogExportGateway,
   type ExportWorkItemParams,
   type ExportWorkItemResult,
+  type RemoteWorkItemSnapshot,
+  type TargetPermissionCheckResult,
   type BacklogExportPayload,
   type BacklogHealthReport,
   ProviderAuthenticationError,
@@ -40,6 +44,20 @@ const GitHubIssueResponseSchema = z.object({
   state: z.string().optional()
 });
 
+function parseProvenanceFromBody(body: string): Record<string, unknown> | undefined {
+  const match =
+    /<!--\s*solutions-studio-provenance:start\s*([\s\S]*?)\s*solutions-studio-provenance:end\s*-->/.exec(
+      body
+    );
+  if (!match?.[1]) return undefined;
+  try {
+    const parsed = JSON.parse(match[1]);
+    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
+  } catch {
+    return undefined;
+  }
+}
+
 export function formatGitHubIssueBody(
   payload: BacklogExportPayload,
   targetContainer: string
@@ -441,12 +459,414 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
     };
   }
 
+  async getWorkItem(params: {
+    readonly targetContainer: string;
+    readonly externalWorkItemId: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    this.assertSafeEndpoint();
+    const token = this.resolveReadToken(params.credentials);
+    const { owner, repo } = this.parseTargetContainer(params.targetContainer);
+    const url = `${this.baseUrl}/repos/${owner}/${repo}/issues/${params.externalWorkItemId}`;
+
+    const controller = new AbortController();
+    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
+
+    let res: Response;
+    try {
+      res = await this.fetchFn(url, {
+        method: 'GET',
+        headers: {
+          Authorization: `Bearer ${token}`,
+          Accept: 'application/vnd.github+json',
+          'X-GitHub-Api-Version': '2022-11-28',
+          'User-Agent': 'Solutions-Studio-Backlog-Export/1.0'
+        },
+        redirect: 'manual',
+        signal: controller.signal
+      });
+    } catch (err) {
+      throw new ProviderNetworkError(
+        `GitHub API network request failed: ${(err as Error).message}`
+      );
+    } finally {
+      clearTimeout(timeoutId);
+    }
+
+    if (res.status === 404) {
+      return undefined;
+    }
+
+    if (res.status >= 300 && res.status < 400) {
+      throw new ProviderValidationError(
+        `Unexpected HTTP redirect returned from GitHub API (${res.status}): redirects are disabled for safety`
+      );
+    }
+
+    if (res.status === 401 || res.status === 403) {
+      throw new ProviderAuthenticationError(
+        `GitHub API error (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (res.status === 429) {
+      throw new ProviderRateLimitError(
+        `GitHub API rate limit exceeded (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (res.status >= 500) {
+      throw new ProviderServerUnavailableError(
+        `GitHub API server unavailable (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (!res.ok) {
+      throw new ProviderValidationError(
+        `Unexpected GitHub API status (${res.status}) reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    let issueJson: unknown;
+    try {
+      issueJson = await res.json();
+    } catch {
+      throw new ProviderValidationError(
+        `Invalid JSON returned from GitHub API reading issue #${params.externalWorkItemId}`
+      );
+    }
+
+    if (!issueJson || typeof issueJson !== 'object') {
+      throw new ProviderValidationError('Invalid issue object returned from GitHub API');
+    }
+
+    const item = issueJson as {
+      number?: number;
+      title?: string;
+      body?: string | null;
+      html_url?: string;
+      state?: string;
+    };
+    if (typeof item.number !== 'number' || typeof item.title !== 'string') {
+      throw new ProviderValidationError('GitHub issue response missing required number or title');
+    }
+
+    const title = item.title;
+    const body = typeof item.body === 'string' ? item.body : '';
+    const parsedProvenance = parseProvenanceFromBody(body);
+
+    return {
+      externalWorkItemId: String(item.number),
+      externalUrl: item.html_url,
+      state: item.state === 'closed' ? 'closed' : 'open',
+      title,
+      body,
+      remoteContentSha256: computeRemoteIssueContentHash(title, body),
+      ...(parsedProvenance !== undefined ? { parsedProvenance } : {})
+    };
+  }
+
+  async findWorkItemByMarker(params: {
+    readonly targetContainer: string;
+    readonly exportMarker: string;
+    readonly storyId?: string;
+    readonly baselineId?: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    this.assertSafeEndpoint();
+    const token = this.resolveReadToken(params.credentials);
+    const { owner, repo } = this.parseTargetContainer(params.targetContainer);
+
+    const maxPages = 20;
+    const perPage = 100;
+    let fallbackMatch: RemoteWorkItemSnapshot | undefined;
+
+    for (let page = 1; page <= maxPages; page++) {
+      const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=all&per_page=${perPage}&page=${page}`;
+      const controller = new AbortController();
+      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
+
+      let res: Response;
+      try {
+        res = await this.fetchFn(url, {
+          method: 'GET',
+          headers: {
+            Authorization: `Bearer ${token}`,
+            Accept: 'application/vnd.github+json',
+            'X-GitHub-Api-Version': '2022-11-28',
+            'User-Agent': 'Solutions-Studio-Backlog-Export/1.0'
+          },
+          redirect: 'manual',
+          signal: controller.signal
+        });
+      } catch (err) {
+        throw new ProviderNetworkError(
+          `GitHub API network request failed: ${(err as Error).message}`
+        );
+      } finally {
+        clearTimeout(timeoutId);
+      }
+
+      if (res.status === 404) {
+        return undefined;
+      }
+      if (!res.ok) {
+        if (res.status === 401 || res.status === 403) {
+          throw new ProviderAuthenticationError(
+            `GitHub API error (${res.status}) listing issues in '${params.targetContainer}'`
+          );
+        }
+        if (res.status >= 500) {
+          throw new ProviderServerUnavailableError(
+            `GitHub API server unavailable (${res.status}) listing issues`
+          );
+        }
+        return undefined;
+      }
+
+      let issues: unknown[];
+      try {
+        issues = (await res.json()) as unknown[];
+      } catch {
+        return undefined;
+      }
+      if (!Array.isArray(issues)) {
+        return undefined;
+      }
+
+      for (const raw of issues) {
+        if (!raw || typeof raw !== 'object') continue;
+        const item = raw as {
+          number?: number;
+          id?: number;
+          title?: string;
+          body?: string | null;
+          html_url?: string;
+          state?: string;
+          pull_request?: unknown;
+        };
+        if (item.pull_request !== undefined) continue;
+        if (typeof item.number !== 'number' || typeof item.title !== 'string') continue;
+
+        const title = item.title;
+        const body = typeof item.body === 'string' ? item.body : '';
+        const parsedProvenance = parseProvenanceFromBody(body);
+
+        if (parsedProvenance?.exportMarker === params.exportMarker) {
+          return {
+            externalWorkItemId: String(item.number),
+            externalUrl: item.html_url,
+            state: item.state === 'closed' ? 'closed' : 'open',
+            title,
+            body,
+            remoteContentSha256: computeRemoteIssueContentHash(title, body),
+            parsedProvenance
+          };
+        }
+
+        if (!fallbackMatch && params.storyId) {
+          const expectedTitlePrefix = `[${params.storyId}]`;
+          const provenanceStoryMatch =
+            parsedProvenance?.storyId === params.storyId &&
+            (!params.baselineId || parsedProvenance?.baselineId === params.baselineId);
+          if (provenanceStoryMatch || title.startsWith(expectedTitlePrefix)) {
+            fallbackMatch = {
+              externalWorkItemId: String(item.number),
+              externalUrl: item.html_url,
+              state: item.state === 'closed' ? 'closed' : 'open',
+              title,
+              body,
+              remoteContentSha256: computeRemoteIssueContentHash(title, body),
+              ...(parsedProvenance !== undefined ? { parsedProvenance } : {})
+            };
+          }
+        }
+      }
+
+      if (issues.length < perPage) {
+        break;
+      }
+    }
+
+    return fallbackMatch;
+  }
+
+  async verifyTargetPermissions(params: {
+    readonly targetContainer: string;
+    readonly credentials?: { readonly token?: string };
+  }): Promise<TargetPermissionCheckResult> {
+    try {
+      this.assertSafeEndpoint();
+    } catch (err) {
+      return {
+        permitted: false,
+        blockerCode: 'REAL_MUTATION_FORBIDDEN',
+        reason: err instanceof Error ? err.message : String(err),
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    const token = this.resolveOptionalExportToken(params.credentials);
+    if (!token) {
+      return {
+        permitted: false,
+        blockerCode: 'EXPORT_CREDENTIALS_UNCONFIGURED',
+        reason:
+          'GitHub export token (GITHUB_EXPORT_TOKEN or GITHUB_TOKEN) is required; read-only tokens cannot authorize export mutations',
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    let owner: string;
+    let repo: string;
+    try {
+      ({ owner, repo } = this.parseTargetContainer(params.targetContainer));
+    } catch (err) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: err instanceof Error ? err.message : String(err),
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    const controller = new AbortController();
+    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
+    let res: Response;
+    try {
+      res = await this.fetchFn(`${this.baseUrl}/repos/${owner}/${repo}`, {
+        method: 'GET',
+        headers: {
+          Authorization: `Bearer ${token}`,
+          Accept: 'application/vnd.github+json',
+          'X-GitHub-Api-Version': '2022-11-28',
+          'User-Agent': 'Solutions-Studio-Backlog-Export/1.0'
+        },
+        redirect: 'manual',
+        signal: controller.signal
+      });
+    } catch (err) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Failed to verify repository '${params.targetContainer}': ${(err as Error).message}`,
+        repositorySlug: params.targetContainer
+      };
+    } finally {
+      clearTimeout(timeoutId);
+    }
+
+    if (!res.ok) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Repository '${params.targetContainer}' returned HTTP ${res.status} for export token`,
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    let repoJson: unknown;
+    try {
+      repoJson = await res.json();
+    } catch {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Invalid repository metadata response for '${params.targetContainer}'`,
+        repositorySlug: params.targetContainer
+      };
+    }
+
+    const repoData = (repoJson ?? {}) as {
+      archived?: boolean;
+      has_issues?: boolean;
+      permissions?: Record<string, boolean>;
+    };
+
+    if (repoData.archived === true) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Target repository '${params.targetContainer}' is archived`,
+        repositorySlug: params.targetContainer,
+        permissions: repoData.permissions
+      };
+    }
+
+    if (repoData.has_issues === false) {
+      return {
+        permitted: false,
+        blockerCode: 'TARGET_PERMISSION_DENIED',
+        reason: `Target repository '${params.targetContainer}' has GitHub Issues disabled`,
+        repositorySlug: params.targetContainer,
+        permissions: repoData.permissions
+      };
+    }
+
+    if (repoData.permissions) {
+      const canWriteIssues = Boolean(
+        repoData.permissions.admin ||
+          repoData.permissions.maintain ||
+          repoData.permissions.push ||
+          repoData.permissions.triage
+      );
+      if (!canWriteIssues) {
+        return {
+          permitted: false,
+          blockerCode: 'TARGET_PERMISSION_DENIED',
+          reason: `Export token lacks write/triage/push permissions on '${params.targetContainer}'`,
+          repositorySlug: params.targetContainer,
+          permissions: repoData.permissions
+        };
+      }
+    }
+
+    return {
+      permitted: true,
+      repositorySlug: params.targetContainer,
+      ...(repoData.permissions ? { permissions: repoData.permissions } : {})
+    };
+  }
+
   async findWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined> {
+    const sdlcCtx = params.payload.sdlcContext;
+    const exportMarker =
+      sdlcCtx?.exportMarker ??
+      (sdlcCtx?.productId && sdlcCtx?.initiativeId
+        ? buildStableExportMarker({
+            productId: sdlcCtx.productId,
+            initiativeId: sdlcCtx.initiativeId,
+            storyId: params.payload.story.id
+          })
+        : undefined);
+
+    if (exportMarker) {
+      const found = await this.findWorkItemByMarker({
+        targetContainer: params.targetContainer,
+        exportMarker,
+        storyId: params.payload.story.id,
+        baselineId: params.payload.baseline.id,
+        credentials: params.credentials
+      });
+      if (!found) return undefined;
+      return {
+        externalWorkItemId: found.externalWorkItemId,
+        externalUrl: found.externalUrl,
+        title: found.title,
+        body: found.body,
+        remoteContentSha256: found.remoteContentSha256,
+        metadata: {
+          issueNumber: Number(found.externalWorkItemId),
+          state: found.state
+        }
+      };
+    }
+
     this.assertSafeEndpoint();
     const token = this.resolveReadToken(params.credentials);
     const { owner, repo } = this.parseTargetContainer(params.targetContainer);
 
-    const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=all`;
+    const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=all&per_page=100`;
     const controller = new AbortController();
     const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
 
@@ -499,7 +919,9 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
           body?: string;
           html_url?: string;
           state?: string;
+          pull_request?: unknown;
         };
+        if (item.pull_request !== undefined) continue;
         const titleMatch = item.title?.startsWith(expectedTitlePrefix);
         const bodyMatch =
           item.body?.includes('solutions-studio-provenance:start') &&
@@ -508,9 +930,14 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
 
         if (titleMatch || bodyMatch) {
           if (typeof item.number === 'number' && typeof item.id === 'number') {
+            const title = item.title ?? '';
+            const body = item.body ?? '';
             return {
               externalWorkItemId: String(item.number),
               externalUrl: item.html_url,
+              title,
+              body,
+              remoteContentSha256: computeRemoteIssueContentHash(title, body),
               metadata: {
                 issueNumber: item.number,
                 id: item.id,
@@ -541,7 +968,7 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
     // Rate limits can be retried (as request was rejected before processing),
     // but server errors (5xx) must NOT be blindly repeated on POST without reconciliation!
     try {
-      return await this.executeWithRetry(
+      const created = await this.executeWithRetry(
         () =>
           this.doFetch(url, 'POST', token, {
             title,
@@ -550,6 +977,12 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
           }),
         false // do NOT blindly retry 5xx on POST
       );
+      return {
+        ...created,
+        title,
+        body,
+        remoteContentSha256: computeRemoteIssueContentHash(title, body)
+      };
     } catch (err) {
       if (err instanceof ProviderServerUnavailableError || err instanceof ProviderNetworkError) {
         // Ambiguous outcome / lost acknowledgement:
@@ -582,7 +1015,7 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
     const issueNumber = params.existingMapping.externalWorkItemId;
     const url = `${this.baseUrl}/repos/${owner}/${repo}/issues/${issueNumber}`;
 
-    return this.executeWithRetry(
+    const updated = await this.executeWithRetry(
       () =>
         this.doFetch(url, 'PATCH', token, {
           title,
@@ -590,6 +1023,12 @@ export class GitHubIssuesBacklogExportAdapter implements IBacklogExportGateway {
         }),
       true
     );
+    return {
+      ...updated,
+      title,
+      body,
+      remoteContentSha256: computeRemoteIssueContentHash(title, body)
+    };
   }
 
   async checkHealth(): Promise<BacklogHealthReport> {
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
index 89fc71a..619b8eb 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/BackupService.ts
@@ -109,6 +109,7 @@ export const BACKUP_TABLES = [
   'epic_external_design_asset_locators',
   'epic_approved_source_excerpts',
   'epic_handoff_packages',
+  'epic_export_runs',
   'product_architecture_policies',
   'architecture_policy_revisions',
   'architecture_policy_exceptions',
diff --git a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
index a1b2b4a..4eb14d8 100644
--- a/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/backup/RestoreService.ts
@@ -159,6 +159,7 @@ export class RestoreService {
         DELETE FROM architecture_policy_exceptions;
         DELETE FROM architecture_policy_revisions;
         DELETE FROM product_architecture_policies;
+        DELETE FROM epic_export_runs;
         DELETE FROM epic_handoff_packages;
         DELETE FROM epic_approved_source_excerpts;
         DELETE FROM epic_external_design_asset_locators;
@@ -1242,8 +1243,9 @@ export class RestoreService {
              exported_at, exported_by, metadata, export_version, story_version,
              requirement_revision_ids, policy_constraint_revision_ids, history,
              export_content_hash_version, prerequisite_export_versions,
+             target_repository_id, epic_export_lineage, export_marker,
              product_id, initiative_id, created_at, updated_at
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25);`,
           [
             row.id,
             row.story_id,
@@ -1263,6 +1265,9 @@ export class RestoreService {
             jsonCol(row.history ?? []),
             row.export_content_hash_version ?? 1,
             jsonCol(row.prerequisite_export_versions ?? {}),
+            row.target_repository_id ?? null,
+            row.epic_export_lineage ? jsonCol(row.epic_export_lineage) : null,
+            row.export_marker ?? null,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID,
             row.created_at ?? new Date().toISOString(),
@@ -1279,8 +1284,9 @@ export class RestoreService {
              story_version, requirement_revision_ids, policy_constraint_revision_ids,
              export_content_hash, exported_at, exported_by, external_work_item_id,
              external_url, update_rationale, export_content_hash_version,
-             prerequisite_export_versions, product_id, initiative_id, created_at
-           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19);`,
+             prerequisite_export_versions, target_repository_id, epic_export_lineage, export_marker,
+             product_id, initiative_id, created_at
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22);`,
           [
             row.id,
             row.mapping_id,
@@ -1298,6 +1304,9 @@ export class RestoreService {
             row.update_rationale ?? null,
             row.export_content_hash_version ?? 1,
             jsonCol(row.prerequisite_export_versions ?? {}),
+            row.target_repository_id ?? null,
+            row.epic_export_lineage ? jsonCol(row.epic_export_lineage) : null,
+            row.export_marker ?? null,
             row.product_id ?? LEGACY_PRODUCT_ID,
             row.initiative_id ?? LEGACY_INITIATIVE_ID,
             row.created_at ?? new Date().toISOString()
@@ -3101,6 +3110,42 @@ export class RestoreService {
           ]
         );
       }
+
+      // 61. epic_export_runs
+      for (const row of await loadRows('epic_export_runs')) {
+        await tx.query(
+          `INSERT INTO epic_export_runs (
+             id, product_id, initiative_id, candidate_id, candidate_version,
+             candidate_digest, handoff_package_digest, disclosure_preview_digest,
+             conflict_preview_digest, operation_mode, status,
+             target_repository_id, target_container, target_commit_sha,
+             seed_evidence_id, seed_evidence_digest,
+             authorized_by, authorized_at, all_required_mappings_verified, payload_json
+           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb);`,
+          [
+            row.id,
+            row.product_id,
+            row.initiative_id,
+            row.candidate_id,
+            row.candidate_version,
+            row.candidate_digest,
+            row.handoff_package_digest,
+            row.disclosure_preview_digest,
+            row.conflict_preview_digest ?? null,
+            row.operation_mode,
+            row.status,
+            row.target_repository_id ?? null,
+            row.target_container,
+            row.target_commit_sha ?? null,
+            row.seed_evidence_id ?? null,
+            row.seed_evidence_digest ?? null,
+            row.authorized_by,
+            row.authorized_at,
+            row.all_required_mappings_verified,
+            jsonCol(row.payload_json)
+          ]
+        );
+      }
     });
 
     // Step 4: Post-Restore Verification
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
index 42fd4e0..6d2b094 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemEpicCompilationRepository.ts
@@ -39,6 +39,8 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type EpicExportRun,
+  type EpicExportRunId,
   type EpicDesignBriefRevision,
   type EpicDesignBriefRevisionId,
   type EpicSharedSolutionDesignRevision,
@@ -1886,4 +1888,44 @@ export class FilesystemEpicCompilationRepository implements IEpicCompilationRepo
     if (existing.length === 0) return 1;
     return Math.max(...existing.map((p) => p.packageVersion)) + 1;
   }
+
+  private epicExportRunsFilePath(candidateId: string): string {
+    return path.join(this.candidateApprovalsDir, `epic-export-runs-${candidateId}.json`);
+  }
+
+  async saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun> {
+    return this.withMutex(async () => {
+      const filePath = this.epicExportRunsFilePath(run.candidateId);
+      const existing = (await readJson<EpicExportRun[]>(filePath)) ?? [];
+      const next = [run, ...existing];
+      await writeJsonAtomic(filePath, next);
+      return run;
+    });
+  }
+
+  async getEpicExportRun(
+    runId: EpicExportRunId,
+    productId: ProductId
+  ): Promise<EpicExportRun | undefined> {
+    const files = await fs.readdir(this.candidateApprovalsDir).catch(() => [] as string[]);
+    for (const file of files) {
+      if (!file.startsWith('epic-export-runs-') || !file.endsWith('.json')) continue;
+      const list =
+        (await readJson<EpicExportRun[]>(path.join(this.candidateApprovalsDir, file))) ?? [];
+      const found = list.find((r) => r.id === runId && r.scope.productId === productId);
+      if (found) return found;
+    }
+    return undefined;
+  }
+
+  async listEpicExportRuns(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicExportRun[]> {
+    const existing =
+      (await readJson<EpicExportRun[]>(this.epicExportRunsFilePath(candidateId))) ?? [];
+    return existing
+      .filter((r) => r.scope.productId === productId && r.candidateId === candidateId)
+      .sort((a, b) => b.authorizedAt.localeCompare(a.authorizedAt) || b.id.localeCompare(a.id));
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
index 458ec01..3207319 100644
--- a/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.ts
@@ -4691,8 +4691,29 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
           exportedBy: h.exportedBy,
           externalWorkItemId: h.externalWorkItemId,
           externalUrl: h.externalUrl,
-          updateRationale: h.updateRationale
+          updateRationale: h.updateRationale,
+          ...(h.epicExportLineage
+            ? {
+                epicExportLineage: {
+                  ...h.epicExportLineage,
+                  designAssetRefs: h.epicExportLineage.designAssetRefs
+                    ? [...h.epicExportLineage.designAssetRefs]
+                    : undefined
+                }
+              }
+            : {})
         })),
+        targetRepositoryId: mapping.targetRepositoryId,
+        ...(mapping.epicExportLineage
+          ? {
+              epicExportLineage: {
+                ...mapping.epicExportLineage,
+                designAssetRefs: mapping.epicExportLineage.designAssetRefs
+                  ? [...mapping.epicExportLineage.designAssetRefs]
+                  : undefined
+              }
+            }
+          : {}),
         scope: effectiveScope
       };
       await writeJsonExclusive(filePath, payload);
@@ -4752,9 +4773,12 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
             exportedBy: createActorId(h.exportedBy),
             externalWorkItemId: h.externalWorkItemId,
             externalUrl: h.externalUrl,
-            updateRationale: h.updateRationale
+            updateRationale: h.updateRationale,
+            epicExportLineage: h.epicExportLineage
           }))
         : undefined,
+      targetRepositoryId: record.targetRepositoryId,
+      epicExportLineage: record.epicExportLineage,
       scope: recordScope
     });
   }
@@ -4863,8 +4887,29 @@ export class FilesystemRequirementsRepository implements IRequirementsRepository
         exportedBy: h.exportedBy,
         externalWorkItemId: h.externalWorkItemId,
         externalUrl: h.externalUrl,
-        updateRationale: h.updateRationale
+        updateRationale: h.updateRationale,
+        ...(h.epicExportLineage
+          ? {
+              epicExportLineage: {
+                ...h.epicExportLineage,
+                designAssetRefs: h.epicExportLineage.designAssetRefs
+                  ? [...h.epicExportLineage.designAssetRefs]
+                  : undefined
+              }
+            }
+          : {})
       })),
+      targetRepositoryId: mapping.targetRepositoryId,
+      ...(mapping.epicExportLineage
+        ? {
+            epicExportLineage: {
+              ...mapping.epicExportLineage,
+              designAssetRefs: mapping.epicExportLineage.designAssetRefs
+                ? [...mapping.epicExportLineage.designAssetRefs]
+                : undefined
+            }
+          }
+        : {}),
       scope: effectiveScope
     };
     await writeJsonAtomic(filePath, payload);
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
index 93c9ef6..cec615a 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.ts
@@ -41,6 +41,8 @@ import {
   type EpicCompilationReadinessReport,
   type EpicCompilationStageKey,
   type EpicCompilationStageOutputRecord,
+  type EpicExportRun,
+  type EpicExportRunId,
   type EpicDesignBriefRevision,
   type EpicDesignBriefRevisionId,
   type EpicSharedSolutionDesignRevision,
@@ -2829,4 +2831,66 @@ export class PostgresEpicCompilationRepository implements IEpicCompilationReposi
     const maxVer = res.rows[0]?.max_ver ?? 0;
     return Number(maxVer) + 1;
   }
+
+  async saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun> {
+    await this.db.query(
+      `INSERT INTO epic_export_runs (
+         id, product_id, initiative_id, candidate_id, candidate_version,
+         candidate_digest, handoff_package_digest, disclosure_preview_digest,
+         conflict_preview_digest, operation_mode, status,
+         target_repository_id, target_container, target_commit_sha,
+         seed_evidence_id, seed_evidence_digest,
+         authorized_by, authorized_at, all_required_mappings_verified, payload_json
+       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20::jsonb)`,
+      [
+        run.id,
+        run.scope.productId,
+        run.scope.initiativeId,
+        run.candidateId,
+        run.candidateVersion,
+        run.candidateDigest,
+        run.handoffPackageDigest,
+        run.disclosurePreviewDigest,
+        run.conflictPreviewDigest ?? null,
+        run.operationMode,
+        run.status,
+        run.targetRepositoryId ?? null,
+        run.targetContainer,
+        run.targetCommitSha ?? null,
+        run.seedEvidenceId ?? null,
+        run.seedEvidenceDigest ?? null,
+        run.authorizedBy,
+        run.authorizedAt,
+        run.allRequiredMappingsVerified,
+        JSON.stringify(run)
+      ]
+    );
+    return run;
+  }
+
+  async getEpicExportRun(
+    runId: EpicExportRunId,
+    productId: ProductId
+  ): Promise<EpicExportRun | undefined> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_export_runs
+       WHERE id = $1 AND product_id = $2`,
+      [runId, productId]
+    );
+    if (res.rows.length === 0) return undefined;
+    return parsePayload<EpicExportRun>(res.rows[0].payload_json);
+  }
+
+  async listEpicExportRuns(
+    candidateId: EpicCompilationCandidateId,
+    productId: ProductId
+  ): Promise<readonly EpicExportRun[]> {
+    const res = await this.db.query<PayloadRow>(
+      `SELECT payload_json FROM epic_export_runs
+       WHERE candidate_id = $1 AND product_id = $2
+       ORDER BY authorized_at DESC, id DESC`,
+      [candidateId, productId]
+    );
+    return res.rows.map((r) => parsePayload<EpicExportRun>(r.payload_json));
+  }
 }
diff --git a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
index 60c40f3..8225c54 100644
--- a/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
+++ b/apps/orchestrator/src/infrastructure/persistence/postgres/PostgresRequirementsRepository.ts
@@ -6411,8 +6411,9 @@ export class PostgresRequirementsRepository
          exported_at, exported_by, metadata, export_version, story_version,
          requirement_revision_ids, policy_constraint_revision_ids, history,
          export_content_hash_version, prerequisite_export_versions,
+         target_repository_id, epic_export_lineage, export_marker,
          product_id, initiative_id, created_at, updated_at
-       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, NOW(), NOW());`,
+       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, NOW(), NOW());`,
       [
         mapping.id,
         mapping.storyId,
@@ -6434,6 +6435,9 @@ export class PostgresRequirementsRepository
         JSON.stringify(mapping.history ?? []),
         mapping.exportContentHashVersion ?? 1,
         JSON.stringify(mapping.prerequisiteExportVersions ?? {}),
+        mapping.targetRepositoryId ?? null,
+        mapping.epicExportLineage ? JSON.stringify(mapping.epicExportLineage) : null,
+        mapping.epicExportLineage?.exportMarker ?? null,
         scope.productId,
         scope.initiativeId
       ]
@@ -6466,6 +6470,8 @@ export class PostgresRequirementsRepository
       history?: BacklogExportHistoryEntry[];
       export_content_hash_version?: number;
       prerequisite_export_versions?: Record<string, number> | null;
+      target_repository_id?: string | null;
+      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -6474,6 +6480,7 @@ export class PostgresRequirementsRepository
               exported_at, exported_by, metadata, export_version, story_version,
               requirement_revision_ids, policy_constraint_revision_ids, history,
               export_content_hash_version, prerequisite_export_versions,
+              target_repository_id, epic_export_lineage,
               product_id, initiative_id
        FROM backlog_export_mappings WHERE id = $1 AND product_id = $2 AND initiative_id = $3;`,
       [id, effectiveScope.productId, effectiveScope.initiativeId]
@@ -6511,6 +6518,8 @@ export class PostgresRequirementsRepository
         Object.keys(row.prerequisite_export_versions).length > 0
           ? (row.prerequisite_export_versions as Record<string, number>)
           : undefined,
+      targetRepositoryId: row.target_repository_id ?? undefined,
+      epicExportLineage: row.epic_export_lineage ?? undefined,
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
@@ -6545,6 +6554,8 @@ export class PostgresRequirementsRepository
       history?: BacklogExportHistoryEntry[];
       export_content_hash_version?: number;
       prerequisite_export_versions?: Record<string, number> | null;
+      target_repository_id?: string | null;
+      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -6553,6 +6564,7 @@ export class PostgresRequirementsRepository
               exported_at, exported_by, metadata, export_version, story_version,
               requirement_revision_ids, policy_constraint_revision_ids, history,
               export_content_hash_version, prerequisite_export_versions,
+              target_repository_id, epic_export_lineage,
               product_id, initiative_id
        FROM backlog_export_mappings
        WHERE provider = $1 AND external_container = $2 AND story_id = $3 AND product_id = $4 AND initiative_id = $5;`,
@@ -6597,6 +6609,8 @@ export class PostgresRequirementsRepository
         Object.keys(row.prerequisite_export_versions).length > 0
           ? (row.prerequisite_export_versions as Record<string, number>)
           : undefined,
+      targetRepositoryId: row.target_repository_id ?? undefined,
+      epicExportLineage: row.epic_export_lineage ?? undefined,
       scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
     });
   }
@@ -6653,6 +6667,8 @@ export class PostgresRequirementsRepository
       history?: BacklogExportHistoryEntry[];
       export_content_hash_version?: number;
       prerequisite_export_versions?: Record<string, number> | null;
+      target_repository_id?: string | null;
+      epic_export_lineage?: BacklogExportMapping['epicExportLineage'] | null;
       product_id: string;
       initiative_id: string;
     }>(
@@ -6661,6 +6677,7 @@ export class PostgresRequirementsRepository
               exported_at, exported_by, metadata, export_version, story_version,
               requirement_revision_ids, policy_constraint_revision_ids, history,
               export_content_hash_version, prerequisite_export_versions,
+              target_repository_id, epic_export_lineage,
               product_id, initiative_id
        FROM backlog_export_mappings
        ${whereClause}
@@ -6701,6 +6718,8 @@ export class PostgresRequirementsRepository
             Object.keys(row.prerequisite_export_versions).length > 0
               ? (row.prerequisite_export_versions as Record<string, number>)
               : undefined,
+          targetRepositoryId: row.target_repository_id ?? undefined,
+          epicExportLineage: row.epic_export_lineage ?? undefined,
           scope: columnsToInitiativeScope(row.product_id, row.initiative_id)
         })
       )
@@ -6737,8 +6756,9 @@ export class PostgresRequirementsRepository
                story_version, requirement_revision_ids, policy_constraint_revision_ids,
                export_content_hash, exported_at, exported_by, external_work_item_id,
                external_url, update_rationale, export_content_hash_version,
-               prerequisite_export_versions, product_id, initiative_id, created_at
-             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW());`,
+               prerequisite_export_versions, target_repository_id, epic_export_lineage, export_marker,
+               product_id, initiative_id, created_at
+             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, NOW());`,
             [
               `${mapping.id}-v${snapshot.exportVersion}`,
               mapping.id,
@@ -6758,6 +6778,9 @@ export class PostgresRequirementsRepository
               snapshot.updateRationale ?? null,
               snapshot.exportContentHashVersion ?? 1,
               JSON.stringify(snapshot.prerequisiteExportVersions ?? {}),
+              mapping.targetRepositoryId ?? null,
+              snapshot.epicExportLineage ? JSON.stringify(snapshot.epicExportLineage) : null,
+              snapshot.epicExportLineage?.exportMarker ?? null,
               scope.productId,
               scope.initiativeId
             ]
@@ -6781,8 +6804,11 @@ export class PostgresRequirementsRepository
              history = $12,
              export_content_hash_version = $13,
              prerequisite_export_versions = $14,
+             target_repository_id = $15,
+             epic_export_lineage = $16,
+             export_marker = $17,
              updated_at = NOW()
-         WHERE id = $15 AND product_id = $16 AND initiative_id = $17;`,
+         WHERE id = $18 AND product_id = $19 AND initiative_id = $20;`,
         [
           mapping.baselineId,
           mapping.externalWorkItemId,
@@ -6800,6 +6826,9 @@ export class PostgresRequirementsRepository
           JSON.stringify(mapping.history ?? []),
           mapping.exportContentHashVersion ?? 1,
           JSON.stringify(mapping.prerequisiteExportVersions ?? {}),
+          mapping.targetRepositoryId ?? null,
+          mapping.epicExportLineage ? JSON.stringify(mapping.epicExportLineage) : null,
+          mapping.epicExportLineage?.exportMarker ?? null,
           mapping.id,
           scope.productId,
           scope.initiativeId
diff --git a/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts b/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts
index 03403f5..4960247 100644
--- a/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts
+++ b/apps/orchestrator/test/fakes/FakeBacklogExportGateway.ts
@@ -1,18 +1,46 @@
 import type {
   IBacklogExportGateway,
   ExportWorkItemParams,
-  ExportWorkItemResult
+  ExportWorkItemResult,
+  RemoteWorkItemSnapshot,
+  TargetPermissionCheckResult
 } from '../../src/application/ports/backlog/IBacklogExportGateway.js';
-import type { BacklogExportMapping } from '@solutions-studio/domain';
+import {
+  buildStableExportMarker,
+  computeRemoteIssueContentHash,
+  escapeMarkdownHeadingText,
+  renderSdlcGitHubIssue,
+  type BacklogExportMapping
+} from '@solutions-studio/domain';
+
+function parseProvenance(body: string): Record<string, unknown> | undefined {
+  const match =
+    /<!--\s*solutions-studio-provenance:start\s*([\s\S]*?)\s*solutions-studio-provenance:end\s*-->/.exec(
+      body
+    );
+  if (!match?.[1]) return undefined;
+  try {
+    const parsed = JSON.parse(match[1]);
+    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
+  } catch {
+    return undefined;
+  }
+}
 
 export class FakeBacklogExportGateway implements IBacklogExportGateway {
   public readonly providerId: string;
   public createCalls: ExportWorkItemParams[] = [];
   public updateCalls: (ExportWorkItemParams & { existingMapping: BacklogExportMapping })[] = [];
+  public existingRemoteItems = new Map<string, ExportWorkItemResult>();
 
   private nextWorkItemId = 100;
   private queuedErrors: Error[] = [];
   private cannedResults = new Map<string, ExportWorkItemResult>();
+  private remoteSnapshots = new Map<string, RemoteWorkItemSnapshot>();
+  private remoteByMarker = new Map<string, string>();
+  private targetPermissionOverride: TargetPermissionCheckResult | undefined;
+  private getWorkItemError: Error | undefined;
+  private commitThenFailMap = new Map<string, Error>();
 
   constructor(providerId = 'fake') {
     this.providerId = providerId;
@@ -22,10 +50,107 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
     this.queuedErrors.push(error);
   }
 
+  queueCommitThenFailCreate(storyId: string, error: Error): void {
+    this.commitThenFailMap.set(storyId, error);
+  }
+
   setResultForStory(storyId: string, result: ExportWorkItemResult): void {
     this.cannedResults.set(storyId, result);
   }
 
+  setTargetPermissions(result: TargetPermissionCheckResult | undefined): void {
+    this.targetPermissionOverride = result;
+  }
+
+  setGetWorkItemError(error: Error | undefined): void {
+    this.getWorkItemError = error;
+  }
+
+  editRemoteIssue(
+    externalWorkItemId: string,
+    patch: { readonly title?: string; readonly body?: string; readonly state?: 'open' | 'closed' }
+  ): void {
+    const existing = this.remoteSnapshots.get(externalWorkItemId);
+    if (!existing) {
+      throw new Error(`No fake remote issue '${externalWorkItemId}' to edit`);
+    }
+    const title = patch.title ?? existing.title;
+    const body = patch.body ?? existing.body;
+    const state = patch.state ?? existing.state;
+    this.remoteSnapshots.set(externalWorkItemId, {
+      ...existing,
+      title,
+      body,
+      state,
+      remoteContentSha256: computeRemoteIssueContentHash(title, body),
+      parsedProvenance: parseProvenance(body)
+    });
+  }
+
+  deleteRemoteIssue(externalWorkItemId: string): void {
+    this.remoteSnapshots.delete(externalWorkItemId);
+  }
+
+  seedRemoteIssue(snapshot: RemoteWorkItemSnapshot, exportMarker?: string): void {
+    this.remoteSnapshots.set(snapshot.externalWorkItemId, snapshot);
+    const marker =
+      exportMarker ??
+      (typeof snapshot.parsedProvenance?.exportMarker === 'string'
+        ? snapshot.parsedProvenance.exportMarker
+        : undefined);
+    if (marker) {
+      this.remoteByMarker.set(marker, snapshot.externalWorkItemId);
+    }
+  }
+
+  private renderTitleAndBody(params: ExportWorkItemParams): {
+    title: string;
+    body: string;
+    exportMarker?: string;
+  } {
+    const sdlc = params.payload.sdlcContext;
+    if (sdlc) {
+      const rendered = renderSdlcGitHubIssue(
+        {
+          targetContainer: params.targetContainer,
+          story: params.payload.story,
+          baseline: params.payload.baseline,
+          requirements: params.payload.requirements,
+          policyConstraints: params.payload.policyConstraints,
+          engineeringDecisions: params.payload.engineeringDecisions,
+          prerequisites: params.payload.prerequisites.map((p) => ({
+            storyId: p.storyId,
+            externalWorkItemId: p.externalWorkItemId,
+            externalContainer: p.externalContainer,
+            isHumanGateOrTracker: p.isHumanGateOrTracker,
+            title: p.title
+          })),
+          storyContentHash: params.payload.contentHash,
+          sdlcContext: sdlc
+        },
+        { mode: 'executable' }
+      );
+      const marker =
+        sdlc.exportMarker ??
+        (sdlc.productId && sdlc.initiativeId
+          ? buildStableExportMarker({
+              productId: sdlc.productId,
+              initiativeId: sdlc.initiativeId,
+              storyId: params.payload.story.id
+            })
+          : undefined);
+      return {
+        title: rendered.title,
+        body: rendered.body,
+        exportMarker: marker
+      };
+    }
+
+    const title = `[${params.payload.story.id}] ${escapeMarkdownHeadingText(params.payload.story.title)}`;
+    const body = `${params.payload.story.gherkinText}\n<!-- contentHash:${params.payload.contentHash} -->`;
+    return { title, body };
+  }
+
   async createWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult> {
     this.createCalls.push(params);
 
@@ -34,20 +159,63 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
       throw error;
     }
 
+    const { title, body, exportMarker } = this.renderTitleAndBody(params);
+
+    if (this.commitThenFailMap.has(params.payload.story.id)) {
+      const idNum = ++this.nextWorkItemId;
+      const extId = String(idNum);
+      const url = `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`;
+      const sha = computeRemoteIssueContentHash(title, body);
+      this.seedRemoteIssue(
+        {
+          externalWorkItemId: extId,
+          externalUrl: url,
+          state: 'open',
+          title,
+          body,
+          remoteContentSha256: sha,
+          parsedProvenance: parseProvenance(body)
+        },
+        exportMarker
+      );
+      const err = this.commitThenFailMap.get(params.payload.story.id)!;
+      this.commitThenFailMap.delete(params.payload.story.id);
+      throw err;
+    }
+
     if (this.cannedResults.has(params.payload.story.id)) {
       return this.cannedResults.get(params.payload.story.id)!;
     }
 
     const idNum = ++this.nextWorkItemId;
+    const extId = String(idNum);
+    const url = `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`;
+    const sha = computeRemoteIssueContentHash(title, body);
+    this.seedRemoteIssue(
+      {
+        externalWorkItemId: extId,
+        externalUrl: url,
+        state: 'open',
+        title,
+        body,
+        remoteContentSha256: sha,
+        parsedProvenance: parseProvenance(body)
+      },
+      exportMarker
+    );
+
     return {
-      externalWorkItemId: String(idNum),
-      externalUrl: `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`,
+      externalWorkItemId: extId,
+      externalUrl: url,
+      title,
+      body,
+      remoteContentSha256: sha,
       metadata: { issueNumber: idNum }
     };
   }
 
   async updateWorkItem(
-    params: ExportWorkItemParams & { existingMapping: BacklogExportMapping }
+    params: ExportWorkItemParams & { readonly existingMapping: BacklogExportMapping }
   ): Promise<ExportWorkItemResult> {
     this.updateCalls.push(params);
 
@@ -60,21 +228,108 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
       return this.cannedResults.get(params.payload.story.id)!;
     }
 
+    const { title, body, exportMarker } = this.renderTitleAndBody(params);
+    const extId = params.existingMapping.externalWorkItemId;
+    const url =
+      params.existingMapping.externalUrl ??
+      `https://fake-backlog.test/${params.targetContainer}/items/${extId}`;
+    const sha = computeRemoteIssueContentHash(title, body);
+    this.seedRemoteIssue(
+      {
+        externalWorkItemId: extId,
+        externalUrl: url,
+        state: 'open',
+        title,
+        body,
+        remoteContentSha256: sha,
+        parsedProvenance: parseProvenance(body)
+      },
+      exportMarker
+    );
+
     return {
-      externalWorkItemId: params.existingMapping.externalWorkItemId,
-      externalUrl:
-        params.existingMapping.externalUrl ??
-        `https://fake-backlog.test/${params.targetContainer}/items/${params.existingMapping.externalWorkItemId}`,
+      externalWorkItemId: extId,
+      externalUrl: url,
+      title,
+      body,
+      remoteContentSha256: sha,
       metadata: { updated: true }
     };
   }
 
-  public existingRemoteItems = new Map<string, ExportWorkItemResult>();
-
   async findWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined> {
+    const sdlc = params.payload.sdlcContext;
+    const marker =
+      sdlc?.exportMarker ??
+      (sdlc?.productId && sdlc?.initiativeId
+        ? buildStableExportMarker({
+            productId: sdlc.productId,
+            initiativeId: sdlc.initiativeId,
+            storyId: params.payload.story.id
+          })
+        : undefined);
+    if (marker) {
+      const found = await this.findWorkItemByMarker({
+        targetContainer: params.targetContainer,
+        exportMarker: marker,
+        storyId: params.payload.story.id,
+        baselineId: params.payload.baseline.id
+      });
+      if (found) {
+        return {
+          externalWorkItemId: found.externalWorkItemId,
+          externalUrl: found.externalUrl,
+          title: found.title,
+          body: found.body,
+          remoteContentSha256: found.remoteContentSha256,
+          metadata: { issueNumber: Number(found.externalWorkItemId), state: found.state }
+        };
+      }
+    }
     return this.existingRemoteItems.get(params.payload.story.id);
   }
 
+  async getWorkItem(params: {
+    readonly targetContainer: string;
+    readonly externalWorkItemId: string;
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    if (this.getWorkItemError) {
+      throw this.getWorkItemError;
+    }
+    return this.remoteSnapshots.get(params.externalWorkItemId);
+  }
+
+  async findWorkItemByMarker(params: {
+    readonly targetContainer: string;
+    readonly exportMarker: string;
+    readonly storyId?: string;
+    readonly baselineId?: string;
+  }): Promise<RemoteWorkItemSnapshot | undefined> {
+    const id = this.remoteByMarker.get(params.exportMarker);
+    if (id) {
+      return this.remoteSnapshots.get(id);
+    }
+    for (const snapshot of this.remoteSnapshots.values()) {
+      if (snapshot.parsedProvenance?.exportMarker === params.exportMarker) {
+        return snapshot;
+      }
+    }
+    return undefined;
+  }
+
+  async verifyTargetPermissions(params: {
+    readonly targetContainer: string;
+  }): Promise<TargetPermissionCheckResult> {
+    if (this.targetPermissionOverride) {
+      return this.targetPermissionOverride;
+    }
+    return {
+      permitted: true,
+      repositorySlug: params.targetContainer,
+      permissions: { push: true, triage: true, maintain: true, admin: false }
+    };
+  }
+
   async checkHealth(): Promise<{
     status: 'healthy' | 'degraded' | 'unhealthy';
     provider: string;
@@ -93,5 +348,10 @@ export class FakeBacklogExportGateway implements IBacklogExportGateway {
     this.queuedErrors = [];
     this.cannedResults.clear();
     this.existingRemoteItems.clear();
+    this.remoteSnapshots.clear();
+    this.remoteByMarker.clear();
+    this.targetPermissionOverride = undefined;
+    this.getWorkItemError = undefined;
+    this.commitThenFailMap.clear();
   }
 }
diff --git a/apps/orchestrator/test/support/GitHubHttpStubServer.ts b/apps/orchestrator/test/support/GitHubHttpStubServer.ts
index a45c77f..429e2cf 100644
--- a/apps/orchestrator/test/support/GitHubHttpStubServer.ts
+++ b/apps/orchestrator/test/support/GitHubHttpStubServer.ts
@@ -93,6 +93,43 @@ export class GitHubHttpStubServer {
 
           // 3. Default GitHub REST API emulation
           const url = req.url || '';
+          const pathOnly = url.split('?')[0];
+          if (req.method === 'GET' && /^\/repos\/[^/]+\/[^/]+$/.test(pathOnly)) {
+            const parts = pathOnly.split('/');
+            const fullName = `${parts[2]}/${parts[3]}`;
+            this.sendResponse(res, {
+              status: 200,
+              headers: { 'content-type': 'application/json' },
+              body: {
+                full_name: fullName,
+                archived: false,
+                has_issues: true,
+                permissions: { push: true, triage: true, maintain: false, admin: false }
+              }
+            });
+            return;
+          }
+
+          if (req.method === 'GET' && /\/issues\/\d+$/.test(pathOnly)) {
+            const parts = pathOnly.split('/');
+            const issueNum = parseInt(parts[parts.length - 1], 10);
+            const found = this.issues.find((i) => i.number === issueNum);
+            if (!found) {
+              this.sendResponse(res, {
+                status: 404,
+                headers: { 'content-type': 'application/json' },
+                body: { message: 'Not Found' }
+              });
+              return;
+            }
+            this.sendResponse(res, {
+              status: 200,
+              headers: { 'content-type': 'application/json' },
+              body: found
+            });
+            return;
+          }
+
           if (req.method === 'GET' && url.includes('/issues')) {
             this.sendResponse(res, {
               status: 200,
diff --git a/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts b/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts
index 3195d67..f2a3706 100644
--- a/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts
+++ b/apps/orchestrator/test/unit/GitHubIssuesBacklogExportAdapter.test.ts
@@ -602,4 +602,118 @@ describe('GitHubIssuesBacklogExportAdapter Contract & Protocol Tests', () => {
       SdlcIssueRenderBlockedError
     );
   });
+
+  it('verifies target permissions with dedicated export token without falling back to readToken', async () => {
+    const adapterMissingExport = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_only_token'
+    });
+    const missingRes = await adapterMissingExport.verifyTargetPermissions({
+      targetContainer: 'acme/security-app'
+    });
+    expect(missingRes.permitted).toBe(false);
+    expect(missingRes.blockerCode).toBe('EXPORT_CREDENTIALS_UNCONFIGURED');
+
+    stubServer.on('GET', '/repos/acme/archived-repo', () => ({
+      status: 200,
+      body: {
+        full_name: 'acme/archived-repo',
+        archived: true,
+        has_issues: true,
+        permissions: { push: true }
+      }
+    }));
+
+    const adapterWithExport = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_only_token',
+      exportToken: 'ghp_export_write_token'
+    });
+
+    const archivedRes = await adapterWithExport.verifyTargetPermissions({
+      targetContainer: 'acme/archived-repo'
+    });
+    expect(archivedRes.permitted).toBe(false);
+    expect(archivedRes.blockerCode).toBe('TARGET_PERMISSION_DENIED');
+
+    const okRes = await adapterWithExport.verifyTargetPermissions({
+      targetContainer: 'acme/security-app'
+    });
+    expect(okRes.permitted).toBe(true);
+  });
+
+  it('getWorkItem returns snapshot on 200, undefined on 404, and throws on 500 (fail-closed)', async () => {
+    stubServer.issues.push({
+      id: 901,
+      number: 77,
+      title: '[STORY-1] Test',
+      body: 'Body content\n<!-- solutions-studio-provenance:start\n{"storyId":"STORY-1","renderedContentHash":"' + 'a'.repeat(64) + '"}\nsolutions-studio-provenance:end -->',
+      html_url: 'https://github.com/acme/security-app/issues/77',
+      state: 'open'
+    });
+
+    const adapter = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_token'
+    });
+
+    const found = await adapter.getWorkItem({
+      targetContainer: 'acme/security-app',
+      externalWorkItemId: '77'
+    });
+    expect(found?.externalWorkItemId).toBe('77');
+    expect(found?.parsedProvenance?.storyId).toBe('STORY-1');
+    expect(found?.remoteContentSha256).toMatch(/^[a-f0-9]{64}$/);
+
+    const missing = await adapter.getWorkItem({
+      targetContainer: 'acme/security-app',
+      externalWorkItemId: '9999'
+    });
+    expect(missing).toBeUndefined();
+
+    stubServer.queueResponse(500, { message: 'Internal Server Error' });
+    await expect(
+      adapter.getWorkItem({
+        targetContainer: 'acme/security-app',
+        externalWorkItemId: '77'
+      })
+    ).rejects.toThrow(/500/);
+  });
+
+  it('findWorkItemByMarker skips pull requests and matches exact exportMarker', async () => {
+    const marker = 'solutions-studio:export:v1:prod-1:init-1:STORY-1';
+    stubServer.on('GET', '/repos/acme/security-app/issues', () => ({
+      status: 200,
+      body: [
+        {
+          id: 1,
+          number: 10,
+          title: '[STORY-1] PR',
+          body: `<!-- solutions-studio-provenance:start\n{"exportMarker":"${marker}"}\nsolutions-studio-provenance:end -->`,
+          html_url: 'https://github.com/acme/security-app/pull/10',
+          state: 'open',
+          pull_request: { url: 'https://api.github.com/repos/acme/security-app/pulls/10' }
+        },
+        {
+          id: 2,
+          number: 11,
+          title: '[STORY-1] Real Issue',
+          body: `<!-- solutions-studio-provenance:start\n{"exportMarker":"${marker}","renderedContentHash":"${'b'.repeat(64)}"}\nsolutions-studio-provenance:end -->`,
+          html_url: 'https://github.com/acme/security-app/issues/11',
+          state: 'open'
+        }
+      ]
+    }));
+
+    const adapter = new GitHubIssuesBacklogExportAdapter({
+      baseUrl: stubServer.url,
+      readToken: 'ghp_read_token'
+    });
+
+    const found = await adapter.findWorkItemByMarker({
+      targetContainer: 'acme/security-app',
+      exportMarker: marker
+    });
+    expect(found?.externalWorkItemId).toBe('11');
+  });
 });
diff --git a/apps/orchestrator/test/unit/http/composition.test.ts b/apps/orchestrator/test/unit/http/composition.test.ts
index fa0e22e..ef56499 100644
--- a/apps/orchestrator/test/unit/http/composition.test.ts
+++ b/apps/orchestrator/test/unit/http/composition.test.ts
@@ -237,7 +237,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         // Verify migrations ran automatically on startup
         const runner = new SchemaMigrationRunner({ db: underlyingClient });
         const status = await runner.status();
-        expect(status.currentVersion).toBe(35);
+        expect(status.currentVersion).toBe(36);
         expect(status.pendingCount).toBe(0);
 
         // Test operational probes
@@ -251,7 +251,7 @@ describe('HTTP Boundary: Composition Root & Server CLI', () => {
         expect(['healthy', 'degraded']).toContain(readyBody.status);
         expect(readyBody.database?.status).toBe('healthy');
         expect(readyBody.database?.details?.dialect).toBe('postgresql');
-        expect(readyBody.database?.details?.currentMigration).toBe(35);
+        expect(readyBody.database?.details?.currentMigration).toBe(36);
 
         const healthRes = await composed.app.inject({ method: 'GET', url: '/api/health' });
         expect(healthRes.statusCode).toBe(200);
diff --git a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
index 2e5e2c7..ad22774 100644
--- a/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
+++ b/apps/orchestrator/test/unit/persistence/SchemaMigrationRunner.test.ts
@@ -38,7 +38,7 @@ describe('SchemaMigrationRunner', () => {
 
     const statusAfter = await runner.status();
     expect(statusAfter.pendingCount).toBe(0);
-    expect(statusAfter.currentVersion).toBe(35);
+    expect(statusAfter.currentVersion).toBe(36);
 
     // Verify tables exist
     const tables = await db.query<{ tablename: string }>(
@@ -65,6 +65,7 @@ describe('SchemaMigrationRunner', () => {
     expect(tableNames).toContain('governance_approvals');
     expect(tableNames).toContain('backlog_export_mappings');
     expect(tableNames).toContain('backlog_export_history');
+    expect(tableNames).toContain('epic_export_runs');
     expect(tableNames).toContain('schema_migrations');
   }, 30000);
 
diff --git a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
index 7ec94e0..3008a21 100644
--- a/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
+++ b/apps/orchestrator/test/unit/persistence/StorageHealthCheck.test.ts
@@ -168,7 +168,7 @@ describe('Storage Health Checks and Health API Surface', () => {
       expect(['healthy', 'degraded']).toContain(readyBody.status);
       expect(readyBody.database?.status).toBe('healthy');
       expect(readyBody.database?.details?.dialect).toBe('postgresql');
-      expect(readyBody.database?.details?.currentMigration).toBe(35);
+      expect(readyBody.database?.details?.currentMigration).toBe(36);
       expect(readyBody.objectStore?.status).toBe('healthy');
     });
 
diff --git a/apps/web/src/features/epic/api/epicCompilationApi.ts b/apps/web/src/features/epic/api/epicCompilationApi.ts
index 002f25c..001e4ee 100644
--- a/apps/web/src/features/epic/api/epicCompilationApi.ts
+++ b/apps/web/src/features/epic/api/epicCompilationApi.ts
@@ -74,7 +74,13 @@ import type {
   ApproveSourceDisclosureExcerptResponseDto,
   ListApprovedSourceDisclosureExcerptsResponseDto,
   PreviewSdlcGitHubIssuesRequestDto,
-  PreviewSdlcGitHubIssuesResponseDto
+  PreviewSdlcGitHubIssuesResponseDto,
+  PreviewEpicExportRequestDto,
+  PreviewEpicExportResponseDto,
+  ExecuteEpicExportRequestDto,
+  EpicExportRunDto,
+  ListEpicExportRunsResponseDto,
+  BaselineExportStalenessReportDto
 } from '@solutions-studio/contracts';
 import { apiClient, apiFetchBlob, apiFetchText } from '../../review/api/client';
 
@@ -877,3 +883,65 @@ export async function previewSdlcGitHubIssues(
     }
   );
 }
+
+export async function previewEpicExport(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: PreviewEpicExportRequestDto = {}
+): Promise<PreviewEpicExportResponseDto> {
+  return apiClient<PreviewEpicExportResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/preview`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function executeEpicExport(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  input: ExecuteEpicExportRequestDto
+): Promise<EpicExportRunDto> {
+  return apiClient<EpicExportRunDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/execute`,
+    {
+      method: 'POST',
+      body: JSON.stringify(input),
+      scope: { productId }
+    }
+  );
+}
+
+export async function listEpicExportRuns(
+  productId: string,
+  initiativeId: string,
+  candidateId: string
+): Promise<ListEpicExportRunsResponseDto> {
+  return apiClient<ListEpicExportRunsResponseDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/runs`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
+
+export async function getEpicExportStaleness(
+  productId: string,
+  initiativeId: string,
+  candidateId: string,
+  options: { readonly inspectRemote?: boolean } = {}
+): Promise<BaselineExportStalenessReportDto> {
+  const qs = options.inspectRemote ? '?inspectRemote=true' : '';
+  return apiClient<BaselineExportStalenessReportDto>(
+    `/api/products/${encodeURIComponent(productId)}/initiatives/${encodeURIComponent(initiativeId)}/epic-compilation/candidates/${encodeURIComponent(candidateId)}/export/staleness${qs}`,
+    {
+      method: 'GET',
+      scope: { productId }
+    }
+  );
+}
diff --git a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
index ad2ba49..28728a9 100644
--- a/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
+++ b/apps/web/src/features/epic/components/EpicCompilationWorkspace.tsx
@@ -24,6 +24,7 @@ import { StorySetPanel } from './StorySetPanel';
 import { IndependentReviewPanel } from './IndependentReviewPanel';
 import { EpicAcceptanceContractPanel } from './EpicAcceptanceContractPanel';
 import { EpicHandoffPackagePanel } from './EpicHandoffPackagePanel';
+import { EpicGitHubExportPanel } from './EpicGitHubExportPanel';
 
 export interface EpicCompilationWorkspaceProps {
   readonly productId?: string;
@@ -538,6 +539,12 @@ export function EpicCompilationWorkspace({
                   candidate={detail.candidate}
                   onUpdated={() => refreshList(detail.candidate.id)}
                 />
+                <EpicGitHubExportPanel
+                  productId={productId}
+                  initiativeId={initiativeId}
+                  candidate={detail.candidate}
+                  onUpdated={() => refreshList(detail.candidate.id)}
+                />
               </>
             )}
           </section>
diff --git a/apps/web/test/unit/handoffApi.test.ts b/apps/web/test/unit/handoffApi.test.ts
index 0fc817b..ceec288 100644
--- a/apps/web/test/unit/handoffApi.test.ts
+++ b/apps/web/test/unit/handoffApi.test.ts
@@ -438,6 +438,7 @@ describe('handoffApi', () => {
       staleCount: 1,
       impactedCount: 0,
       unexportedCount: 0,
+      conflictedCount: 0,
       stories: [
         {
           storyId: 'STORY-1',
diff --git a/apps/web/test/unit/useHandoffState.test.ts b/apps/web/test/unit/useHandoffState.test.ts
index 0d2dbdf..6add7f2 100644
--- a/apps/web/test/unit/useHandoffState.test.ts
+++ b/apps/web/test/unit/useHandoffState.test.ts
@@ -499,6 +499,7 @@ describe('useHandoffState', () => {
       staleCount: 0,
       impactedCount: 0,
       unexportedCount: 0,
+      conflictedCount: 0,
       stories: [
         {
           storyId: 'STORY-BASE-001-1',
diff --git a/packages/contracts/src/backlog/dto.ts b/packages/contracts/src/backlog/dto.ts
index f74a82f..9206028 100644
--- a/packages/contracts/src/backlog/dto.ts
+++ b/packages/contracts/src/backlog/dto.ts
@@ -1,5 +1,7 @@
 import type { z } from 'zod';
 import type {
+  EpicExportDesignAssetRefDtoSchema,
+  EpicExportMappingLineageDtoSchema,
   BacklogExportHistoryEntryDtoSchema,
   BacklogExportMappingDtoSchema,
   ExportStalenessClassificationDtoSchema,
@@ -22,6 +24,8 @@ import type {
   BacklogExportMappingListResponseDtoSchema
 } from './schemas.js';
 
+export type EpicExportDesignAssetRefDto = z.infer<typeof EpicExportDesignAssetRefDtoSchema>;
+export type EpicExportMappingLineageDto = z.infer<typeof EpicExportMappingLineageDtoSchema>;
 export type BacklogExportHistoryEntryDto = z.infer<typeof BacklogExportHistoryEntryDtoSchema>;
 export type BacklogExportMappingDto = z.infer<typeof BacklogExportMappingDtoSchema>;
 export type ExportStalenessClassificationDto = z.infer<
diff --git a/packages/contracts/src/backlog/schemas.ts b/packages/contracts/src/backlog/schemas.ts
index 4e102cc..4a784dc 100644
--- a/packages/contracts/src/backlog/schemas.ts
+++ b/packages/contracts/src/backlog/schemas.ts
@@ -6,6 +6,36 @@ const InstantDtoSchema = z.string().refine(isValidInstant, {
   message: 'Invalid RFC 3339/ISO-8601 instant string with timezone and calendar validity'
 });
 
+export const EpicExportDesignAssetRefDtoSchema = z.object({
+  designArtifactId: z.string().min(1),
+  designRevisionId: z.string().min(1),
+  assetRelativePath: z.string().min(1),
+  contentHash: z.string().min(1),
+  locatorRef: z.string().min(1)
+});
+
+export const EpicExportMappingLineageDtoSchema = z.object({
+  candidateId: z.string().min(1),
+  candidateVersion: z.number().int().positive(),
+  candidateDigest: z.string().min(1),
+  handoffPackageDigest: z.string().min(1),
+  targetCommitSha: z.string().min(1).optional(),
+  seedEvidenceId: z.string().min(1).optional(),
+  seedEvidenceDigest: z.string().min(1).optional(),
+  policyRevisionId: z.string().min(1).optional(),
+  effectivePolicyDigest: z.string().min(1).optional(),
+  architectureFoundationRevisionId: z.string().min(1).optional(),
+  architectureFoundationContentDigest: z.string().min(1).optional(),
+  visualIntentContractRevisionId: z.string().min(1).optional(),
+  visualIntentContractDigest: z.string().min(1).optional(),
+  designAssetRefs: z.array(EpicExportDesignAssetRefDtoSchema).optional(),
+  storyContentHash: z.string().min(1),
+  renderedContentHash: z.string(),
+  remoteContentSha256: z.string().min(1).optional(),
+  exportMarker: z.string().min(1),
+  isFinalIntegrationStory: z.boolean()
+});
+
 export const BacklogExportHistoryEntryDtoSchema = z.object({
   exportVersion: z.number().int().positive(),
   baselineId: z.string().min(1),
@@ -19,7 +49,8 @@ export const BacklogExportHistoryEntryDtoSchema = z.object({
   exportedBy: z.string().min(1),
   externalWorkItemId: z.string().min(1),
   externalUrl: z.string().url().optional(),
-  updateRationale: z.string().optional()
+  updateRationale: z.string().optional(),
+  epicExportLineage: EpicExportMappingLineageDtoSchema.optional()
 });
 
 export const BacklogExportMappingDtoSchema = z.object({
@@ -42,14 +73,16 @@ export const BacklogExportMappingDtoSchema = z.object({
   metadata: z.record(z.unknown()).optional(),
   history: z.array(BacklogExportHistoryEntryDtoSchema).optional().default([]),
   scope: InitiativeScopeDtoSchema.optional(),
-  targetRepositoryId: z.string().min(1).optional()
+  targetRepositoryId: z.string().min(1).optional(),
+  epicExportLineage: EpicExportMappingLineageDtoSchema.optional()
 });
 
 export const ExportStalenessClassificationDtoSchema = z.enum([
   'CURRENT',
   'STALE',
   'IMPACTED',
-  'UNEXPORTED'
+  'UNEXPORTED',
+  'CONFLICTED'
 ]);
 
 export const StalenessCauseCategoryDtoSchema = z.enum([
@@ -61,7 +94,15 @@ export const StalenessCauseCategoryDtoSchema = z.enum([
   'STORY_VERSION_SUPERSEDED',
   'CONTENT_HASH_MISMATCH',
   'PREREQUISITE_STALE',
-  'PREREQUISITE_VERSION_SUPERSEDED'
+  'PREREQUISITE_VERSION_SUPERSEDED',
+  'CANDIDATE_SUPERSEDED',
+  'ARCHITECTURE_POLICY_CHANGED',
+  'ARCHITECTURE_FOUNDATION_CHANGED',
+  'GREENFIELD_SEED_EVIDENCE_CHANGED',
+  'DESIGN_REVISION_CHANGED',
+  'EXTERNAL_ISSUE_EDITED',
+  'EXTERNAL_ISSUE_MISSING',
+  'EXTERNAL_ISSUE_CLOSED'
 ]);
 
 export const StalenessCauseDtoSchema = z.object({
@@ -81,7 +122,8 @@ export const ExportedStoryLineageDtoSchema = z.object({
   prerequisiteExportVersions: z.record(z.number().int().positive()).optional(),
   exportedAt: InstantDtoSchema,
   externalWorkItemId: z.string().min(1),
-  externalUrl: z.string().url().optional()
+  externalUrl: z.string().url().optional(),
+  epicExportLineage: EpicExportMappingLineageDtoSchema.optional()
 });
 
 export const AdvisorySemanticImpactResultDtoSchema = z.object({
@@ -111,6 +153,8 @@ export const BaselineExportStalenessReportDtoSchema = z.object({
   staleCount: z.number().int().nonnegative(),
   impactedCount: z.number().int().nonnegative(),
   unexportedCount: z.number().int().nonnegative(),
+  conflictedCount: z.number().int().nonnegative().optional().default(0),
+  conflictPreviewDigest: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
   stories: z.array(StoryExportStalenessReportDtoSchema)
 });
 
diff --git a/packages/contracts/src/epic-compilation/dto.ts b/packages/contracts/src/epic-compilation/dto.ts
index eac94b2..f88ebee 100644
--- a/packages/contracts/src/epic-compilation/dto.ts
+++ b/packages/contracts/src/epic-compilation/dto.ts
@@ -206,7 +206,18 @@ import type {
   SdlcGitHubIssueBlockerDtoSchema,
   SdlcGitHubIssuePrivacyPreviewDtoSchema,
   RenderedSdlcGitHubIssueDtoSchema,
-  PreviewSdlcGitHubIssuesResponseDtoSchema
+  PreviewSdlcGitHubIssuesResponseDtoSchema,
+  EpicExportBlockerDtoSchema,
+  EpicExportOperationModeDtoSchema,
+  EpicExportRunStatusDtoSchema,
+  EpicExportStoryItemStatusDtoSchema,
+  EpicExportStoryItemResultDtoSchema,
+  EpicExportRunDtoSchema,
+  PreviewEpicExportRequestDtoSchema,
+  PreviewEpicExportResponseDtoSchema,
+  ExecuteEpicExportRequestDtoSchema,
+  ListEpicExportRunsResponseDtoSchema,
+  GetEpicExportStalenessQueryDtoSchema
 } from './schemas.js';
 
 export type EpicCompilationStageKeyDto = z.infer<typeof EpicCompilationStageKeySchema>;
@@ -607,3 +618,14 @@ export type RenderedSdlcGitHubIssueDto = z.infer<typeof RenderedSdlcGitHubIssueD
 export type PreviewSdlcGitHubIssuesResponseDto = z.infer<
   typeof PreviewSdlcGitHubIssuesResponseDtoSchema
 >;
+export type EpicExportBlockerDto = z.infer<typeof EpicExportBlockerDtoSchema>;
+export type EpicExportOperationModeDto = z.infer<typeof EpicExportOperationModeDtoSchema>;
+export type EpicExportRunStatusDto = z.infer<typeof EpicExportRunStatusDtoSchema>;
+export type EpicExportStoryItemStatusDto = z.infer<typeof EpicExportStoryItemStatusDtoSchema>;
+export type EpicExportStoryItemResultDto = z.infer<typeof EpicExportStoryItemResultDtoSchema>;
+export type EpicExportRunDto = z.infer<typeof EpicExportRunDtoSchema>;
+export type PreviewEpicExportRequestDto = z.input<typeof PreviewEpicExportRequestDtoSchema>;
+export type PreviewEpicExportResponseDto = z.infer<typeof PreviewEpicExportResponseDtoSchema>;
+export type ExecuteEpicExportRequestDto = z.input<typeof ExecuteEpicExportRequestDtoSchema>;
+export type ListEpicExportRunsResponseDto = z.infer<typeof ListEpicExportRunsResponseDtoSchema>;
+export type GetEpicExportStalenessQueryDto = z.input<typeof GetEpicExportStalenessQueryDtoSchema>;
diff --git a/packages/contracts/src/epic-compilation/schemas.ts b/packages/contracts/src/epic-compilation/schemas.ts
index 4c35bd1..753a12a 100644
--- a/packages/contracts/src/epic-compilation/schemas.ts
+++ b/packages/contracts/src/epic-compilation/schemas.ts
@@ -1,4 +1,11 @@
 import { z } from 'zod';
+import {
+  BacklogExportMappingDtoSchema,
+  BaselineExportStalenessReportDtoSchema,
+  ExportStalenessClassificationDtoSchema,
+  StalenessCauseDtoSchema
+} from '../backlog/schemas.js';
+import { InitiativeScopeDtoSchema } from '../product/schemas.js';
 import {
   ARCHITECTURE_FOUNDATION_AUTHORITY_CLASSIFICATIONS,
   ARCHITECTURE_FOUNDATION_MODELING_PROFILES,
@@ -3677,3 +3684,127 @@ export const PreviewSdlcGitHubIssuesResponseDtoSchema = z.object({
   issues: z.array(RenderedSdlcGitHubIssueDtoSchema),
   blockers: z.array(SdlcGitHubIssueBlockerDtoSchema)
 });
+
+export const EpicExportBlockerDtoSchema = z.object({
+  code: z.string().min(1),
+  message: z.string().min(1),
+  entityId: z.string().optional()
+});
+
+export const EpicExportOperationModeDtoSchema = z.enum([
+  'initial-or-resume',
+  'authorized-update'
+]);
+
+export const EpicExportRunStatusDtoSchema = z.enum([
+  'blocked',
+  'completed',
+  'partial',
+  'failed'
+]);
+
+export const EpicExportStoryItemStatusDtoSchema = z.enum([
+  'created',
+  'updated',
+  'reconciled',
+  'unchanged',
+  'skipped-stale',
+  'skipped-conflicted',
+  'blocked-unmapped-prereq',
+  'failed'
+]);
+
+export const EpicExportStoryItemResultDtoSchema = z.object({
+  storyId: NonEmptyIdSchema,
+  isFinalIntegrationStory: z.boolean(),
+  status: EpicExportStoryItemStatusDtoSchema,
+  stalenessClassification: ExportStalenessClassificationDtoSchema,
+  externalWorkItemId: z.string().min(1).optional(),
+  externalUrl: z.string().url().optional(),
+  exportVersion: z.number().int().positive().optional(),
+  exportMarker: z.string().min(1),
+  renderedContentHash: Sha256DtoSchema.optional(),
+  retryable: z.boolean(),
+  reason: z.string().optional(),
+  causes: z.array(StalenessCauseDtoSchema).optional()
+});
+
+export const EpicExportRunDtoSchema = z.object({
+  id: NonEmptyIdSchema,
+  scope: InitiativeScopeDtoSchema,
+  candidateId: NonEmptyIdSchema,
+  candidateVersion: z.number().int().positive(),
+  candidateDigest: z.string(),
+  handoffPackageDigest: z.string(),
+  disclosurePreviewDigest: z.string(),
+  conflictPreviewDigest: z.string().optional(),
+  operationMode: EpicExportOperationModeDtoSchema,
+  status: EpicExportRunStatusDtoSchema,
+  targetRepositoryId: NonEmptyIdSchema.optional(),
+  targetContainer: z.string().min(1),
+  targetCommitSha: z.string().optional(),
+  seedEvidenceId: NonEmptyIdSchema.optional(),
+  seedEvidenceDigest: z.string().optional(),
+  authorizedBy: NonEmptyIdSchema,
+  authorizedAt: InstantDtoSchema,
+  updateRationale: z.string().optional(),
+  acknowledgeExternalConflicts: z.boolean(),
+  allRequiredMappingsVerified: z.boolean(),
+  blockers: z.array(EpicExportBlockerDtoSchema),
+  items: z.array(EpicExportStoryItemResultDtoSchema),
+  createdCount: z.number().int().nonnegative(),
+  updatedCount: z.number().int().nonnegative(),
+  reconciledCount: z.number().int().nonnegative(),
+  unchangedCount: z.number().int().nonnegative(),
+  skippedCount: z.number().int().nonnegative(),
+  blockedCount: z.number().int().nonnegative(),
+  failedCount: z.number().int().nonnegative()
+});
+
+export const PreviewEpicExportRequestDtoSchema = z.object({
+  targetContainer: z.string().trim().min(1).optional(),
+  trackingIssueNumber: z.number().int().positive().optional()
+});
+
+export const PreviewEpicExportResponseDtoSchema = z.object({
+  productId: NonEmptyIdSchema,
+  initiativeId: NonEmptyIdSchema,
+  candidateId: NonEmptyIdSchema,
+  candidateVersion: z.number().int().positive(),
+  candidateDigest: Sha256DtoSchema,
+  handoffPackageDigest: Sha256DtoSchema.optional(),
+  disclosurePreviewDigest: Sha256DtoSchema,
+  conflictPreviewDigest: Sha256DtoSchema,
+  targetRepositoryId: NonEmptyIdSchema.optional(),
+  targetContainer: z.string().min(1),
+  targetCommitSha: z.string().optional(),
+  seedEvidenceId: NonEmptyIdSchema.optional(),
+  seedEvidenceDigest: z.string().optional(),
+  isReadyToExport: z.boolean(),
+  blockers: z.array(EpicExportBlockerDtoSchema),
+  issues: z.array(RenderedSdlcGitHubIssueDtoSchema),
+  stalenessReport: BaselineExportStalenessReportDtoSchema.optional(),
+  existingMappings: z.array(BacklogExportMappingDtoSchema)
+});
+
+export const ExecuteEpicExportRequestDtoSchema = z.object({
+  targetContainer: z.string().trim().min(1).optional(),
+  expectedCandidateDigest: Sha256DtoSchema,
+  expectedDisclosurePreviewDigest: Sha256DtoSchema,
+  operationMode: EpicExportOperationModeDtoSchema.optional().default('initial-or-resume'),
+  updateRationale: z.string().optional(),
+  expectedConflictPreviewDigest: Sha256DtoSchema.optional(),
+  acknowledgeExternalConflicts: z.boolean().optional().default(false),
+  trackingIssueNumber: z.number().int().positive().optional()
+});
+
+export const ListEpicExportRunsResponseDtoSchema = z.object({
+  runs: z.array(EpicExportRunDtoSchema)
+});
+
+export const GetEpicExportStalenessQueryDtoSchema = z.object({
+  inspectRemote: z
+    .union([z.boolean(), z.enum(['true', 'false'])])
+    .optional()
+    .transform((v) => v === true || v === 'true')
+});
diff --git a/packages/contracts/src/http/errors.ts b/packages/contracts/src/http/errors.ts
index c05db43..dc7fe4c 100644
--- a/packages/contracts/src/http/errors.ts
+++ b/packages/contracts/src/http/errors.ts
@@ -197,6 +197,9 @@ export const API_ERROR_CODES = [
   'EXTERNAL_DESIGN_ASSET_VERIFICATION_FAILED',
   'HANDOFF_PACKAGE_DISCLOSURE_MISMATCH',
   'SDLC_ISSUE_RENDER_BLOCKED',
+  'EPIC_EXPORT_BLOCKED',
+  'EPIC_EXPORT_AUTHORIZATION_MISMATCH',
+  'EPIC_EXPORT_RUN_NOT_FOUND',
   'VISUAL_INSPECTION_CONSENT_REQUIRED',
   'VISUAL_INSPECTION_UNSUPPORTED_PROVIDER',
   'VISUAL_INSPECTION_BOUNDS_EXCEEDED',
diff --git a/packages/domain/src/backlog/BacklogExportMapping.ts b/packages/domain/src/backlog/BacklogExportMapping.ts
index 8c9a64b..b4415ed 100644
--- a/packages/domain/src/backlog/BacklogExportMapping.ts
+++ b/packages/domain/src/backlog/BacklogExportMapping.ts
@@ -21,6 +21,37 @@ import type { InitiativeScope } from '../product/Scope.js';
 import { resolveInitiativeScope } from '../product/Scope.js';
 import type { RegisteredRepositoryId } from '../product/ids.js';
 import { createRegisteredRepositoryId } from '../product/ids.js';
+import { sha256Hex } from '../roadmap/sha256.js';
+
+export interface EpicExportDesignAssetRef {
+  readonly designArtifactId: string;
+  readonly designRevisionId: string;
+  readonly assetRelativePath: string;
+  readonly contentHash: string;
+  readonly locatorRef: string;
+}
+
+export interface EpicExportMappingLineage {
+  readonly candidateId: string;
+  readonly candidateVersion: number;
+  readonly candidateDigest: string;
+  readonly handoffPackageDigest: string;
+  readonly targetCommitSha?: string;
+  readonly seedEvidenceId?: string;
+  readonly seedEvidenceDigest?: string;
+  readonly policyRevisionId?: string;
+  readonly effectivePolicyDigest?: string;
+  readonly architectureFoundationRevisionId?: string;
+  readonly architectureFoundationContentDigest?: string;
+  readonly visualIntentContractRevisionId?: string;
+  readonly visualIntentContractDigest?: string;
+  readonly designAssetRefs?: readonly EpicExportDesignAssetRef[];
+  readonly storyContentHash: string;
+  readonly renderedContentHash: string;
+  readonly remoteContentSha256?: string;
+  readonly exportMarker: string;
+  readonly isFinalIntegrationStory: boolean;
+}
 
 export interface BacklogExportHistoryEntry {
   readonly exportVersion: number;
@@ -36,6 +67,7 @@ export interface BacklogExportHistoryEntry {
   readonly externalWorkItemId: string;
   readonly externalUrl?: string;
   readonly updateRationale?: string;
+  readonly epicExportLineage?: EpicExportMappingLineage;
 }
 
 export interface BacklogExportMapping {
@@ -59,6 +91,7 @@ export interface BacklogExportMapping {
   readonly history?: readonly BacklogExportHistoryEntry[];
   readonly scope?: InitiativeScope;
   readonly targetRepositoryId?: RegisteredRepositoryId;
+  readonly epicExportLineage?: EpicExportMappingLineage;
 }
 
 export interface CreateBacklogExportMappingParams {
@@ -82,6 +115,175 @@ export interface CreateBacklogExportMappingParams {
   readonly history?: readonly BacklogExportHistoryEntry[];
   readonly scope?: InitiativeScope;
   readonly targetRepositoryId?: RegisteredRepositoryId | string;
+  readonly epicExportLineage?: EpicExportMappingLineage;
+}
+
+export function buildStableExportMarker(params: {
+  readonly productId: string;
+  readonly initiativeId: string;
+  readonly storyId: string;
+}): string {
+  const productId = params.productId?.trim();
+  const initiativeId = params.initiativeId?.trim();
+  const storyId = params.storyId?.trim();
+  if (!productId || !initiativeId || !storyId) {
+    throw new InvalidBacklogMappingError(
+      'productId, initiativeId, and storyId must be non-empty to build export marker'
+    );
+  }
+  return `solutions-studio:export:v1:${productId}:${initiativeId}:${storyId}`;
+}
+
+export function computeRemoteIssueContentHash(title: string, body: string): string {
+  const normalizedTitle = title.replace(/\r\n/g, '\n').trimEnd();
+  const normalizedBody = body.replace(/\r\n/g, '\n').trimEnd();
+  return sha256Hex(`${normalizedTitle}\n${normalizedBody}`);
+}
+
+function validateAndFreezeEpicExportLineage(
+  lineage: EpicExportMappingLineage
+): EpicExportMappingLineage {
+  if (!lineage || typeof lineage !== 'object') {
+    throw new InvalidBacklogMappingError('epicExportLineage must be an object');
+  }
+  const requireNonEmpty = (value: unknown, field: string): string => {
+    if (typeof value !== 'string' || value.trim().length === 0) {
+      throw new InvalidBacklogMappingError(`epicExportLineage.${field} must be a non-empty string`);
+    }
+    return value.trim();
+  };
+  const optionalNonEmpty = (value: unknown, field: string): string | undefined => {
+    if (value === undefined || value === null) return undefined;
+    if (typeof value !== 'string' || value.trim().length === 0) {
+      throw new InvalidBacklogMappingError(
+        `epicExportLineage.${field} must be a non-empty string if provided`
+      );
+    }
+    return value.trim();
+  };
+
+  if (
+    typeof lineage.candidateVersion !== 'number' ||
+    !Number.isInteger(lineage.candidateVersion) ||
+    lineage.candidateVersion < 1
+  ) {
+    throw new InvalidBacklogMappingError(
+      'epicExportLineage.candidateVersion must be an integer >= 1'
+    );
+  }
+  if (typeof lineage.renderedContentHash !== 'string') {
+    throw new InvalidBacklogMappingError('epicExportLineage.renderedContentHash must be a string');
+  }
+  if (typeof lineage.isFinalIntegrationStory !== 'boolean') {
+    throw new InvalidBacklogMappingError(
+      'epicExportLineage.isFinalIntegrationStory must be a boolean'
+    );
+  }
+
+  const seedEvidenceId = optionalNonEmpty(lineage.seedEvidenceId, 'seedEvidenceId');
+  const seedEvidenceDigest = optionalNonEmpty(lineage.seedEvidenceDigest, 'seedEvidenceDigest');
+  if ((seedEvidenceId !== undefined) !== (seedEvidenceDigest !== undefined)) {
+    throw new InvalidBacklogMappingError(
+      'epicExportLineage.seedEvidenceId and seedEvidenceDigest must both be provided together'
+    );
+  }
+
+  let designAssetRefs: readonly EpicExportDesignAssetRef[] | undefined;
+  if (lineage.designAssetRefs !== undefined) {
+    if (!Array.isArray(lineage.designAssetRefs)) {
+      throw new InvalidBacklogMappingError('epicExportLineage.designAssetRefs must be an array');
+    }
+    designAssetRefs = Object.freeze(
+      lineage.designAssetRefs.map((ref, idx) => {
+        if (!ref || typeof ref !== 'object') {
+          throw new InvalidBacklogMappingError(
+            `epicExportLineage.designAssetRefs[${idx}] must be an object`
+          );
+        }
+        return Object.freeze({
+          designArtifactId: requireNonEmpty(
+            ref.designArtifactId,
+            `designAssetRefs[${idx}].designArtifactId`
+          ),
+          designRevisionId: requireNonEmpty(
+            ref.designRevisionId,
+            `designAssetRefs[${idx}].designRevisionId`
+          ),
+          assetRelativePath: requireNonEmpty(
+            ref.assetRelativePath,
+            `designAssetRefs[${idx}].assetRelativePath`
+          ),
+          contentHash: requireNonEmpty(ref.contentHash, `designAssetRefs[${idx}].contentHash`),
+          locatorRef: requireNonEmpty(ref.locatorRef, `designAssetRefs[${idx}].locatorRef`)
+        });
+      })
+    );
+  }
+
+  return Object.freeze({
+    candidateId: requireNonEmpty(lineage.candidateId, 'candidateId'),
+    candidateVersion: lineage.candidateVersion,
+    candidateDigest: requireNonEmpty(lineage.candidateDigest, 'candidateDigest'),
+    handoffPackageDigest: requireNonEmpty(lineage.handoffPackageDigest, 'handoffPackageDigest'),
+    ...(lineage.targetCommitSha !== undefined
+      ? { targetCommitSha: optionalNonEmpty(lineage.targetCommitSha, 'targetCommitSha') }
+      : {}),
+    ...(seedEvidenceId !== undefined ? { seedEvidenceId } : {}),
+    ...(seedEvidenceDigest !== undefined ? { seedEvidenceDigest } : {}),
+    ...(lineage.policyRevisionId !== undefined
+      ? { policyRevisionId: optionalNonEmpty(lineage.policyRevisionId, 'policyRevisionId') }
+      : {}),
+    ...(lineage.effectivePolicyDigest !== undefined
+      ? {
+          effectivePolicyDigest: optionalNonEmpty(
+            lineage.effectivePolicyDigest,
+            'effectivePolicyDigest'
+          )
+        }
+      : {}),
+    ...(lineage.architectureFoundationRevisionId !== undefined
+      ? {
+          architectureFoundationRevisionId: optionalNonEmpty(
+            lineage.architectureFoundationRevisionId,
+            'architectureFoundationRevisionId'
+          )
+        }
+      : {}),
+    ...(lineage.architectureFoundationContentDigest !== undefined
+      ? {
+          architectureFoundationContentDigest: optionalNonEmpty(
+            lineage.architectureFoundationContentDigest,
+            'architectureFoundationContentDigest'
+          )
+        }
+      : {}),
+    ...(lineage.visualIntentContractRevisionId !== undefined
+      ? {
+          visualIntentContractRevisionId: optionalNonEmpty(
+            lineage.visualIntentContractRevisionId,
+            'visualIntentContractRevisionId'
+          )
+        }
+      : {}),
+    ...(lineage.visualIntentContractDigest !== undefined
+      ? {
+          visualIntentContractDigest: optionalNonEmpty(
+            lineage.visualIntentContractDigest,
+            'visualIntentContractDigest'
+          )
+        }
+      : {}),
+    ...(designAssetRefs !== undefined ? { designAssetRefs } : {}),
+    storyContentHash: requireNonEmpty(lineage.storyContentHash, 'storyContentHash'),
+    renderedContentHash: lineage.renderedContentHash.trim(),
+    ...(lineage.remoteContentSha256 !== undefined
+      ? {
+          remoteContentSha256: optionalNonEmpty(lineage.remoteContentSha256, 'remoteContentSha256')
+        }
+      : {}),
+    exportMarker: requireNonEmpty(lineage.exportMarker, 'exportMarker'),
+    isFinalIntegrationStory: lineage.isFinalIntegrationStory
+  });
 }
 
 const SHA256_REGEX = /^[a-f0-9]{64}$/i;
@@ -357,7 +559,10 @@ export function createBacklogExportMapping(
           exportedBy: createActorId(entry.exportedBy),
           externalWorkItemId: entry.externalWorkItemId.trim(),
           externalUrl: entry.externalUrl?.trim(),
-          updateRationale: entry.updateRationale
+          updateRationale: entry.updateRationale,
+          ...(entry.epicExportLineage !== undefined
+            ? { epicExportLineage: validateAndFreezeEpicExportLineage(entry.epicExportLineage) }
+            : {})
         })
       );
     }
@@ -377,6 +582,10 @@ export function createBacklogExportMapping(
     params.targetRepositoryId !== undefined
       ? createRegisteredRepositoryId(params.targetRepositoryId)
       : undefined;
+  const epicExportLineage =
+    params.epicExportLineage !== undefined
+      ? validateAndFreezeEpicExportLineage(params.epicExportLineage)
+      : undefined;
 
   return Object.freeze({
     id,
@@ -398,6 +607,7 @@ export function createBacklogExportMapping(
     metadata,
     history: frozenHistory,
     ...(scope !== undefined ? { scope } : {}),
-    ...(targetRepositoryId !== undefined ? { targetRepositoryId } : {})
+    ...(targetRepositoryId !== undefined ? { targetRepositoryId } : {}),
+    ...(epicExportLineage !== undefined ? { epicExportLineage } : {})
   });
 }
diff --git a/packages/domain/src/backlog/ExportStaleness.ts b/packages/domain/src/backlog/ExportStaleness.ts
index 5875563..eb58e02 100644
--- a/packages/domain/src/backlog/ExportStaleness.ts
+++ b/packages/domain/src/backlog/ExportStaleness.ts
@@ -2,9 +2,18 @@ import type { StoryId, RequirementsBaselineId, Instant } from '../requirements/i
 import type { Story } from '../requirements/Story.js';
 import type { RequirementsBaseline } from '../requirements/RequirementsBaseline.js';
 import type { StoryDependencyGraph } from '../requirements/StoryDependencyGraph.js';
-import type { BacklogExportMapping, BacklogExportHistoryEntry } from './BacklogExportMapping.js';
-
-export type ExportStalenessClassification = 'CURRENT' | 'STALE' | 'IMPACTED' | 'UNEXPORTED';
+import type {
+  BacklogExportMapping,
+  BacklogExportHistoryEntry,
+  EpicExportMappingLineage
+} from './BacklogExportMapping.js';
+
+export type ExportStalenessClassification =
+  | 'CURRENT'
+  | 'STALE'
+  | 'IMPACTED'
+  | 'UNEXPORTED'
+  | 'CONFLICTED';
 
 export type StalenessCauseCategory =
   | 'BASELINE_SUPERSEDED'
@@ -15,7 +24,15 @@ export type StalenessCauseCategory =
   | 'STORY_VERSION_SUPERSEDED'
   | 'CONTENT_HASH_MISMATCH'
   | 'PREREQUISITE_STALE'
-  | 'PREREQUISITE_VERSION_SUPERSEDED';
+  | 'PREREQUISITE_VERSION_SUPERSEDED'
+  | 'CANDIDATE_SUPERSEDED'
+  | 'ARCHITECTURE_POLICY_CHANGED'
+  | 'ARCHITECTURE_FOUNDATION_CHANGED'
+  | 'GREENFIELD_SEED_EVIDENCE_CHANGED'
+  | 'DESIGN_REVISION_CHANGED'
+  | 'EXTERNAL_ISSUE_EDITED'
+  | 'EXTERNAL_ISSUE_MISSING'
+  | 'EXTERNAL_ISSUE_CLOSED';
 
 export interface StalenessCause {
   readonly category: StalenessCauseCategory;
@@ -35,6 +52,7 @@ export interface ExportedStoryLineage {
   readonly exportedAt: Instant;
   readonly externalWorkItemId: string;
   readonly externalUrl?: string;
+  readonly epicExportLineage?: EpicExportMappingLineage;
 }
 
 export interface StoryExportStalenessReport {
@@ -55,6 +73,7 @@ export interface BaselineExportStalenessReport {
   readonly staleCount: number;
   readonly impactedCount: number;
   readonly unexportedCount: number;
+  readonly conflictedCount: number;
   readonly stories: readonly StoryExportStalenessReport[];
 }
 
@@ -67,6 +86,42 @@ export interface AdvisorySemanticImpactResult {
   readonly modelAssisted: boolean;
 }
 
+export interface EpicStalenessDesignAssetExpectation {
+  readonly designArtifactId: string;
+  readonly designRevisionId: string;
+  readonly assetRelativePath: string;
+  readonly contentHash: string;
+  readonly locatorRef: string;
+}
+
+export interface EpicStalenessEvaluationContext {
+  readonly candidateId: string;
+  readonly candidateVersion: number;
+  readonly candidateDigest: string;
+  readonly targetCommitSha?: string;
+  readonly seedEvidenceId?: string;
+  readonly seedEvidenceDigest?: string;
+  readonly policyRevisionId?: string;
+  readonly effectivePolicyDigest?: string;
+  readonly architectureFoundationRevisionId?: string;
+  readonly architectureFoundationContentDigest?: string;
+  readonly visualIntentContractRevisionId?: string;
+  readonly visualIntentContractDigest?: string;
+  readonly designAssets?: readonly EpicStalenessDesignAssetExpectation[];
+  readonly expectedRenderedContentHashes?: ReadonlyMap<string, string>;
+}
+
+export interface RemoteIssueStalenessState {
+  readonly exists: boolean;
+  readonly state: 'open' | 'closed' | 'missing';
+  readonly title?: string;
+  readonly body?: string;
+  readonly remoteContentSha256?: string;
+  readonly parsedRenderedContentHash?: string;
+  readonly observedRenderedContentHash?: string;
+  readonly provenanceValid?: boolean;
+}
+
 export interface EvaluateExportStalenessParams {
   readonly baseline: RequirementsBaseline;
   readonly stories: readonly Story[];
@@ -84,6 +139,8 @@ export interface EvaluateExportStalenessParams {
   readonly matchesStoryHash?: (mapping: BacklogExportMapping, story: Story) => boolean;
   readonly advisorySemanticImpacts?: ReadonlyMap<string, AdvisorySemanticImpactResult>;
   readonly targetStoryIds?: readonly (StoryId | string)[];
+  readonly epicContext?: EpicStalenessEvaluationContext;
+  readonly remoteIssueStates?: ReadonlyMap<string, RemoteIssueStalenessState>;
 }
 
 interface MutableStoryEvaluation {
@@ -130,11 +187,27 @@ export function evaluateExportStaleness(
       prerequisiteExportVersions: mapping.prerequisiteExportVersions,
       exportedAt: mapping.exportedAt,
       externalWorkItemId: mapping.externalWorkItemId,
-      externalUrl: mapping.externalUrl
+      externalUrl: mapping.externalUrl,
+      ...(mapping.epicExportLineage !== undefined
+        ? { epicExportLineage: mapping.epicExportLineage }
+        : {})
     });
 
     const causes: StalenessCause[] = [];
 
+    // 0. Baseline supersession
+    if (mapping.baselineId !== params.baseline.id) {
+      causes.push(
+        Object.freeze({
+          category: 'BASELINE_SUPERSEDED',
+          message: `Mapping baseline '${mapping.baselineId}' is superseded by target baseline '${params.baseline.id}'`,
+          entityId: story.id,
+          exportedRevision: mapping.baselineId,
+          currentRevision: params.baseline.id
+        })
+      );
+    }
+
     // 1. Story version supersession
     if (story.version !== undefined && story.version > (mapping.storyVersion ?? 1)) {
       causes.push(
@@ -223,7 +296,183 @@ export function evaluateExportStaleness(
       }
     }
 
-    const classification: ExportStalenessClassification = causes.length > 0 ? 'STALE' : 'CURRENT';
+    // 5. Epic compilation lineage drift (candidate, architecture policy/foundation, seed evidence, design)
+    if (params.epicContext && mapping.epicExportLineage) {
+      const ctx = params.epicContext;
+      const lin = mapping.epicExportLineage;
+
+      if (
+        lin.candidateId !== ctx.candidateId ||
+        lin.candidateVersion !== ctx.candidateVersion ||
+        lin.candidateDigest !== ctx.candidateDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'CANDIDATE_SUPERSEDED',
+            message: `Epic candidate '${lin.candidateId}@v${lin.candidateVersion}' is superseded by '${ctx.candidateId}@v${ctx.candidateVersion}'`,
+            entityId: ctx.candidateId,
+            exportedRevision: `${lin.candidateId}@v${lin.candidateVersion}:${lin.candidateDigest}`,
+            currentRevision: `${ctx.candidateId}@v${ctx.candidateVersion}:${ctx.candidateDigest}`
+          })
+        );
+      }
+
+      if (
+        lin.policyRevisionId !== ctx.policyRevisionId ||
+        lin.effectivePolicyDigest !== ctx.effectivePolicyDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'ARCHITECTURE_POLICY_CHANGED',
+            message: `Architecture policy revision or effective digest changed since export`,
+            entityId: ctx.policyRevisionId ?? lin.policyRevisionId ?? story.id,
+            exportedRevision: `${lin.policyRevisionId ?? 'none'}:${lin.effectivePolicyDigest ?? 'none'}`,
+            currentRevision: `${ctx.policyRevisionId ?? 'none'}:${ctx.effectivePolicyDigest ?? 'none'}`
+          })
+        );
+      }
+
+      if (
+        lin.architectureFoundationRevisionId !== ctx.architectureFoundationRevisionId ||
+        lin.architectureFoundationContentDigest !== ctx.architectureFoundationContentDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'ARCHITECTURE_FOUNDATION_CHANGED',
+            message: `Epic architecture foundation revision or digest changed since export`,
+            entityId:
+              ctx.architectureFoundationRevisionId ??
+              lin.architectureFoundationRevisionId ??
+              story.id,
+            exportedRevision: `${lin.architectureFoundationRevisionId ?? 'none'}:${lin.architectureFoundationContentDigest ?? 'none'}`,
+            currentRevision: `${ctx.architectureFoundationRevisionId ?? 'none'}:${ctx.architectureFoundationContentDigest ?? 'none'}`
+          })
+        );
+      }
+
+      if (
+        lin.seedEvidenceId !== ctx.seedEvidenceId ||
+        lin.seedEvidenceDigest !== ctx.seedEvidenceDigest
+      ) {
+        causes.push(
+          Object.freeze({
+            category: 'GREENFIELD_SEED_EVIDENCE_CHANGED',
+            message: `Greenfield seed evidence changed since export`,
+            entityId: ctx.seedEvidenceId ?? lin.seedEvidenceId ?? story.id,
+            exportedRevision: `${lin.seedEvidenceId ?? 'none'}:${lin.seedEvidenceDigest ?? 'none'}`,
+            currentRevision: `${ctx.seedEvidenceId ?? 'none'}:${ctx.seedEvidenceDigest ?? 'none'}`
+          })
+        );
+      }
+
+      const designContractChanged =
+        lin.visualIntentContractRevisionId !== ctx.visualIntentContractRevisionId ||
+        lin.visualIntentContractDigest !== ctx.visualIntentContractDigest;
+
+      const exportedAssets = lin.designAssetRefs ?? [];
+      const currentAssets = ctx.designAssets ?? [];
+      const assetKey = (a: { designArtifactId: string; assetRelativePath: string }) =>
+        `${a.designArtifactId}:${a.assetRelativePath}`;
+      const exportedAssetMap = new Map(exportedAssets.map((a) => [assetKey(a), a]));
+      const currentAssetMap = new Map(currentAssets.map((a) => [assetKey(a), a]));
+      let designAssetsChanged = exportedAssetMap.size !== currentAssetMap.size;
+      if (!designAssetsChanged) {
+        for (const [k, cur] of currentAssetMap) {
+          const exp = exportedAssetMap.get(k);
+          if (
+            !exp ||
+            exp.designRevisionId !== cur.designRevisionId ||
+            exp.contentHash !== cur.contentHash ||
+            exp.locatorRef !== cur.locatorRef
+          ) {
+            designAssetsChanged = true;
+            break;
+          }
+        }
+      }
+
+      if (designContractChanged || designAssetsChanged) {
+        causes.push(
+          Object.freeze({
+            category: 'DESIGN_REVISION_CHANGED',
+            message: `Approved design contract or external design asset revision/hash changed since export`,
+            entityId:
+              ctx.visualIntentContractRevisionId ?? lin.visualIntentContractRevisionId ?? story.id,
+            exportedRevision: `${lin.visualIntentContractRevisionId ?? 'none'}:${lin.visualIntentContractDigest ?? 'none'}`,
+            currentRevision: `${ctx.visualIntentContractRevisionId ?? 'none'}:${ctx.visualIntentContractDigest ?? 'none'}`
+          })
+        );
+      }
+    }
+
+    // 6. Remote GitHub issue state / external edit detection
+    let hasExternalConflict = false;
+    const remoteState = params.remoteIssueStates?.get(story.id);
+    if (remoteState) {
+      if (!remoteState.exists || remoteState.state === 'missing') {
+        hasExternalConflict = true;
+        causes.push(
+          Object.freeze({
+            category: 'EXTERNAL_ISSUE_MISSING',
+            message: `External work item '${mapping.externalWorkItemId}' is missing or deleted in '${mapping.externalContainer}'`,
+            entityId: mapping.externalWorkItemId
+          })
+        );
+      } else if (remoteState.state === 'closed') {
+        hasExternalConflict = true;
+        causes.push(
+          Object.freeze({
+            category: 'EXTERNAL_ISSUE_CLOSED',
+            message: `External work item '${mapping.externalWorkItemId}' was closed externally`,
+            entityId: mapping.externalWorkItemId,
+            exportedRevision: 'open',
+            currentRevision: 'closed'
+          })
+        );
+      } else {
+        const provenanceInvalid = remoteState.provenanceValid === false;
+        const renderedMismatch =
+          remoteState.observedRenderedContentHash !== undefined &&
+          remoteState.parsedRenderedContentHash !== undefined &&
+          remoteState.observedRenderedContentHash !== remoteState.parsedRenderedContentHash;
+        const remoteShaMismatch =
+          mapping.epicExportLineage?.remoteContentSha256 !== undefined &&
+          remoteState.remoteContentSha256 !== undefined &&
+          remoteState.remoteContentSha256 !== mapping.epicExportLineage.remoteContentSha256;
+        const reconciledCorruptLineage =
+          mapping.epicExportLineage !== undefined &&
+          mapping.epicExportLineage.remoteContentSha256 === undefined &&
+          mapping.epicExportLineage.renderedContentHash === '';
+
+        if (
+          provenanceInvalid ||
+          renderedMismatch ||
+          remoteShaMismatch ||
+          reconciledCorruptLineage
+        ) {
+          hasExternalConflict = true;
+          causes.push(
+            Object.freeze({
+              category: 'EXTERNAL_ISSUE_EDITED',
+              message: `External work item '${mapping.externalWorkItemId}' was edited externally after export`,
+              entityId: mapping.externalWorkItemId,
+              exportedRevision:
+                mapping.epicExportLineage?.remoteContentSha256 ??
+                mapping.epicExportLineage?.renderedContentHash ??
+                mapping.exportContentHash,
+              currentRevision:
+                remoteState.remoteContentSha256 ?? remoteState.observedRenderedContentHash
+            })
+          );
+        }
+      }
+    }
+
+    const classification: ExportStalenessClassification = hasExternalConflict
+      ? 'CONFLICTED'
+      : causes.length > 0
+        ? 'STALE'
+        : 'CURRENT';
 
     evaluations.set(story.id, {
       story,
@@ -256,7 +505,12 @@ export function evaluateExportStaleness(
 
       for (const depId of dependencies) {
         const depEv = evaluations.get(depId);
-        if (depEv && (depEv.classification === 'STALE' || depEv.classification === 'IMPACTED')) {
+        if (
+          depEv &&
+          (depEv.classification === 'STALE' ||
+            depEv.classification === 'IMPACTED' ||
+            depEv.classification === 'CONFLICTED')
+        ) {
           stalePrereqs.push(depId);
         }
 
@@ -344,6 +598,7 @@ export function evaluateExportStaleness(
   const staleCount = resultStories.filter((s) => s.classification === 'STALE').length;
   const impactedCount = resultStories.filter((s) => s.classification === 'IMPACTED').length;
   const unexportedCount = resultStories.filter((s) => s.classification === 'UNEXPORTED').length;
+  const conflictedCount = resultStories.filter((s) => s.classification === 'CONFLICTED').length;
 
   return Object.freeze({
     baselineId: params.baseline.id,
@@ -352,6 +607,7 @@ export function evaluateExportStaleness(
     staleCount,
     impactedCount,
     unexportedCount,
+    conflictedCount,
     stories: Object.freeze(resultStories)
   });
 }
diff --git a/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts b/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts
index b81fa17..9414d91 100644
--- a/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts
+++ b/packages/domain/src/epic-compilation/SdlcGitHubIssue.ts
@@ -127,6 +127,10 @@ export interface SdlcAcceptanceJourneyInput {
 export interface SdlcGitHubIssueContext {
   readonly targetMode?: string;
   readonly targetCommitSha?: string;
+  readonly seedEvidenceId?: string;
+  readonly seedEvidenceDigest?: string;
+  readonly exportMarker?: string;
+  readonly exportVersion?: number;
   readonly productId?: string;
   readonly initiativeId?: string;
   readonly epicSummary?: string;
diff --git a/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts b/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts
index 10983b0..863115a 100644
--- a/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts
+++ b/packages/domain/src/epic-compilation/SdlcGitHubIssueRenderer.ts
@@ -1,4 +1,5 @@
 import { canonicalJsonStringify } from '../architecture-policy/ArchitecturePolicy.js';
+import { buildStableExportMarker } from '../backlog/BacklogExportMapping.js';
 import { sha256Hex } from '../roadmap/sha256.js';
 import {
   formatExternalDesignLocatorRef,
@@ -79,6 +80,14 @@ function isBrownfieldPolicy(profileKind?: string): boolean {
   return profileKind === 'preserve-existing' || profileKind === 'brownfield-delta';
 }
 
+export function stripSdlcProvenanceComment(body: string): string {
+  const normalized = body.replace(/\r\n/g, '\n');
+  return normalized.replace(
+    /\n?<!--\s*solutions-studio-provenance:start[\s\S]*?solutions-studio-provenance:end\s*-->\s*$/i,
+    ''
+  );
+}
+
 export interface RenderSdlcGitHubIssueOptions {
   readonly mode?: SdlcGitHubIssueRenderMode;
   readonly targetContainer?: string;
@@ -909,6 +918,16 @@ export function renderSdlcGitHubIssue(
     canonicalBodyWithoutHash: bodyWithoutProvenance
   });
 
+  const exportMarker =
+    sdlcContext.exportMarker ??
+    (sdlcContext.productId && sdlcContext.initiativeId
+      ? buildStableExportMarker({
+          productId: sdlcContext.productId,
+          initiativeId: sdlcContext.initiativeId,
+          storyId: story.id
+        })
+      : null);
+
   const machineProvenance = {
     rendererVersion: SDLC_ISSUE_RENDERER_VERSION,
     storyId: story.id,
@@ -921,6 +940,10 @@ export function renderSdlcGitHubIssue(
     handoffPackageDigest: sdlcContext.handoffPackageDigest ?? null,
     targetContainer,
     targetCommitSha: sdlcContext.targetCommitSha ?? null,
+    seedEvidenceId: sdlcContext.seedEvidenceId ?? null,
+    seedEvidenceDigest: sdlcContext.seedEvidenceDigest ?? null,
+    exportMarker,
+    exportVersion: sdlcContext.exportVersion ?? null,
     policyRevisionId: archAc?.policyRevisionId ?? archCtx?.policyRevisionId ?? null,
     policyDigest: archAc?.policyDigest ?? archCtx?.policyDigest ?? null,
     architectureFoundationRevisionId:
diff --git a/packages/domain/src/epic-compilation/errors.ts b/packages/domain/src/epic-compilation/errors.ts
index 4c68547..d428f8a 100644
--- a/packages/domain/src/epic-compilation/errors.ts
+++ b/packages/domain/src/epic-compilation/errors.ts
@@ -508,3 +508,44 @@ export class SdlcIssueRenderBlockedError extends DomainError {
     super(`SDLC GitHub issue rendering for story '${storyId}' is blocked: ${reasons.join('; ')}`);
   }
 }
+
+export class EpicExportBlockedError extends DomainError {
+  constructor(
+    public readonly candidateId: string,
+    public readonly blockers: readonly {
+      readonly code: string;
+      readonly message: string;
+      readonly entityId?: string;
+    }[],
+    public readonly runId?: string
+  ) {
+    super(
+      `Epic export for candidate '${candidateId}' is blocked: ${blockers.map((b) => b.message).join('; ')}`
+    );
+  }
+}
+
+export class EpicExportAuthorizationMismatchError extends DomainError {
+  constructor(
+    public readonly field: string,
+    public readonly expectedValue: string,
+    public readonly actualValue: string,
+    public readonly runId?: string
+  ) {
+    super(
+      `Epic export authorization mismatch for '${field}': expected '${expectedValue}', got '${actualValue}'`
+    );
+  }
+}
+
+export class EpicExportRunNotFoundError extends DomainError {
+  constructor(
+    public readonly runId: string,
+    public readonly candidateId?: string
+  ) {
+    super(
+      `Epic export run '${runId}' not found` +
+        (candidateId ? ` for candidate '${candidateId}'` : '')
+    );
+  }
+}
diff --git a/packages/domain/src/epic-compilation/index.ts b/packages/domain/src/epic-compilation/index.ts
index 54b7461..c23feb8 100644
--- a/packages/domain/src/epic-compilation/index.ts
+++ b/packages/domain/src/epic-compilation/index.ts
@@ -33,3 +33,4 @@ export * from './SdlcMarkdownEscaping.js';
 export * from './SdlcGitHubIssue.js';
 export * from './SdlcDependencyParser.js';
 export * from './SdlcGitHubIssueRenderer.js';
+export * from './EpicExportRun.js';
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

- This is a read-only review of source code — do not modify source code or create scratch files in the worktree; your ONLY permitted file write is creating `./follow-up-review-result.json` in `/home/gary/.openclaw/workspace/solutions-studio/.ai-worktrees/issue-149`.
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
  },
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
      1,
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
      1,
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
      1,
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
