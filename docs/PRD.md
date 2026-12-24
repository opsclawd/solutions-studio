# Solutions Studio — Founder MVP Product Requirements

Version: 2.2-founder-MVP | Direction approved: 2026-12-20 | Status: approved product direction; E1–E6 implemented and promoted; human MVP validation outstanding

This PRD supersedes the previous enterprise-first MVP scope ([archived v1.4](archive/PRD-enterprise-v1.4.md)). It does not revoke historical technical evidence or remove existing enterprise capabilities. The [decision register](decision-register.md), [architecture](architecture.md), [MVP scope](mvp-scope.md) and [roadmap](mvp-roadmap.md) define the implementation contract.

## 1. Problem and objective

A single startup owner can identify valuable features but spends disproportionate time converting business goals, unstructured ideas and existing software constraints into detailed requirements, priorities, designs and coherent engineering backlogs. Faster coding agents amplify incorrect or incomplete intent. Solutions Studio minimizes founder planning and coordination effort while preserving human authority and objective delivery criteria.

**Product promise:** supply extensive business and product context, select a valuable capability, resolve material decisions, approve a coherent epic, and export an ordered set of self-contained GitHub issues that the existing SDLC factory can execute as one release batch. The validated outcome is a delivered real feature, not generated documents.

Primary persona: one technically competent founder/operator managing one or more software products and GitHub repositories. Deployment: self-hosted single operator. Enterprise collaboration is a later milestone.

## 2. Core concepts and authority

- Product: persistent knowledge, strategy, registered repositories, feature inventory and roadmap.
- Initiative/epic: scoped coherent capability with one target implementation repository; a roadmap entry or direct founder intent can create it.
- Knowledge: original immutable source revisions, locators, content hashes, categories and optional initiative association; repository snapshots include exact commit SHA, paths/hashes and separate timestamped issue/PR evidence.
- Requirement: canonical revision with independent origin, review and resolution state; an accepted assumption remains an assumption. Findings identify possible conflicts and missing decisions.
- Baseline: immutable membership of exact accepted requirement/policy revisions, source context and authority. Successors preserve history.
- Epic candidate: exact approved scope, design, optional artifacts, complete story-set revision, review evidence, epic acceptance contract, dependency graph and digest.
- Story: independently verifiable implementation slice with objective, scope, business rules, relevant contracts, testable AC, negative paths, direct prerequisites and traceability.
- Handoff: immutable approved package, verified external issue mappings and ordered execution manifest.

Business requirements and material product decisions are established by the founder, policy constraints by applicable authority, and engineering choices by legitimate engineering rationale. AI may extract, recommend, challenge and propose engineering defaults; it may not fabricate provenance or establish material business authority. Authenticated approval binds to exact revision/digest and is invalidated by changes. Advisory discovery is probabilistic; deterministic controls enforce known structured conditions. Passing readiness is not proof of complete semantic discovery.

## 3. Functional requirements

### FR-1 — Product and knowledge workspace

Create/select/archive products and initiatives; isolate all persistence/API/job/export paths by scope, including legacy records. Intake Markdown, text and pasted content with source category, original content, immutable revisions, history and provenance. No required source checklist; use supplied context and identify gaps. A founder can start from empty storage without development scripts.

Optional provider-neutral design packages include DESIGN.md, design/interaction notes, screenshots, reference HTML/CSS and approved raster assets. Store exact immutable product-wide design system and initiative-specific revisions with screen/asset manifest, provenance and authenticated visual approval. See [external design artifacts](external-design-artifacts.md).

### FR-2 — Repository intelligence and context assembly

Register approved GitHub repositories read-only; pin exact source commit and snapshot mutable tracker metadata separately. Inspect relevant docs, code, tests, schema, contracts and open work; distinguish observed implementation, intended behavior, planned work and unknowns. Assemble bounded context with explicit source/revision/locator manifest, hash, omissions and model metadata; never silently omit required evidence or expose secrets. Refresh explicitly or before planning; stale inputs block or trigger reconciliation, not silent rewrites. No execution of repository code.

### FR-3 — Autonomous discovery and decisions

Persist durable scoped discovery sessions/jobs with progress, cancellation, recovery and bounded retries. Compile feature intent and product evidence into candidate requirements and findings; detect gaps, contradictions, missing rules, state/permission/data/failure/NFR ambiguity and capability overlap. Propose consolidated material questions, alternatives, recommendations and rationale; founder accepts/modifies/rejects/defers explicitly, including grouped approval of exact proposals. Capture decisions as evidence, reconcile affected requirements and freeze successor baselines. No known unresolved material finding at approval.

Use applicable external design text and actual available visual observations as evidence. Distinguish visible controls from inferred behavior, flag conflicting visual intent, missing interactions/states and permission ambiguity; material business decisions require existing founder approval. Never infer that a screenshot was inspected merely because it was imported.

### FR-4 — Feature inventory and roadmap

Extract/deduplicate features from wish lists; map against existing implementation and tracker work. Propose priorities, grouping, dependencies and coherent epic/release sequence based on stated goals, uncertainty and evidence. Validate dependency integrity; expose deferred/unassigned items. Founder can revise/approve roadmap and select a single-repo initiative. Direct one-off epic remains available; only selected epics receive full specification. No invented business metrics or calendar commitments.

### FR-5 — Epic compiler and design

A persisted compilation lifecycle loads exact context and verified scope, generates a behavioral delta specification (outcome, actors, journeys, business rules, scope/exclusions, functional/NFR assessment, state/data/auth/error/recovery, risks), and proposes shared design/contracts grounded in repository constraints. Route material discoveries back to founder. Generate prototypes, diagrams, SQL/ERD and OpenAPI only where applicable, with rationale and existing sandbox/validators; validate structural consistency and bounded repair. Preserve canonical authority; no competing artifact truths or file-level implementation planning.

Support optional design-first or design-brief round trip. Generate a portable brief from exact scope and product design system; founder creates/imports design outside Solutions Studio, then resumes. Reconcile actual design evidence against requirements and repository UI conventions; use capability-aware image inspection with disclosure or explicit founder-confirmed observations. Produce exact approved visual intent contract; external design can replace generated prototype where applicable. No-design workflow remains valid.

**Product architecture policies and greenfield foundation:** persistent, reusable, versioned founder-approved architecture policies with explicit repository exceptions; recommend Clean Architecture + pragmatic DDD + modular monolith together for substantial greenfield business applications, lighter layering for simple projects, preserve observed brownfield architecture unless change is approved. Generate an appropriate domain model, ubiquitous language, bounded contexts/interaction contracts, invariants, shared ports and dependency/test constraints, architecture decisions and a manual bootstrap specification. Greenfield planning may proceed with a declared prospective or unseeded target and no invented commit; unavailable brownfield evidence is unknown, not greenfield. Require actual registered target, pinned real commit and verified applicable non-vacuous onboarding evidence before executable readiness. See [architecture policies](architecture-policies.md).

### FR-6 — Whole-epic backlog and verification

Generate a coordinated versioned story set, reuse existing per-story Gherkin generation, ensure scope separation, full mapped coverage, explicit AC and relevant positive/negative paths, and stable acyclic dependency order. Independent review checks semantic coverage, conflicting behavior, duplicated scope, unsupported assumptions, prerequisites and contracts; structured findings and bounded fixes escalate nonconvergence. Produce measurable epic-level acceptance outcomes and final integration story that tests complete feature behavior. Require all relevant deterministic readiness checks and no known blocking finding; exact founder approval of candidate before export. Never claim semantic correctness merely from mapping coverage.

For applicable UI work, include exact visual contract, screen/state/viewport references, component reuse, responsive, interaction and accessibility AC plus objective fidelity checks. Review visual/behavioral consistency, include design revisions/hashes in candidate digest, and verify relevant screens in final integration story. Design changes invalidate affected approval.

Bind exact effective architecture policy/model/decision revisions and applicable onboarding evidence to candidate digest. Foundation implementation stories precede consumers; operator seed actions stay out of executable dependencies. Applicable story AC includes substantive architecture constraints and boundary/invariant tests; independent review checks consistency and unauthorized exceptions. Planning-ready is distinct from execution-ready.

### FR-7 — GitHub export and SDLC handoff

Render a self-contained versioned package with actual normative text and relevant shared artifacts, traceability and disclosure preview. Use existing GitHub adapter and current SDLC issue format (Objective, Context, Depends On, Scope, Architecture, Acceptance Criteria, validation, exclusions, exit gate). Only immediate implementation prerequisite issue numbers belong in dependencies. Operator authorizes exact target/candidate and external mutation; preflight whole epic, export in dependency order, persist and verify mappings, resume safely after partial failures, prevent duplicates and detect external edits/staleness. No silent overwrite. Emit ordered manifest and copyable existing SDLC release command only after complete verified export. Operator starts, monitors and promotes SDLC separately.

UI handoff contains actual approved images/assets and normative design rules; operator provides verified immutable, agent-accessible artifact locations (e.g. GitHub commit/path). Preflight checks access, hashes and disclosure. Internal IDs, descriptions alone or mutable tool sharing URLs are insufficient. Solutions Studio does not automatically write repository files.

Export actual approved architectural constraints, domain model, ADRs and boundary verification obligations as normative text or verified immutable accessible references. Provide a clearly labeled planning-only bootstrap download; no GitHub issue export or batch command for unseeded/unverified target. No automatic repository creation, source scaffolding, CI configuration, branch protection or SDLC registration.

### FR-8 — Unified founder experience

One coherent browser journey through product knowledge, discovery, decisions, roadmap/direct epic, compilation, approval, export and recovery. Progress, errors, known blockers, stale inputs and next available actions are visible. Preserve existing review/handoff as contextual detail with provenance on demand; avoid exposing internal phase machinery as mandatory UX. Browser refresh and service restart retain job/state. Support manual repository refresh after delivery; automated feedback is later.

## 4. Non-functional requirements

- Provider-neutral typed ports, existing clean architecture, PostgreSQL/object store and OIDC capabilities; no mandatory cloud dependency. Initial Antigravity/OpenCode support, at least one configured real provider; other adapters only if justified.
- Secrets stay server-side, explicit allowlists and minimal permissions; planning inputs are untrusted evidence, not executable instructions. Preserve prototype sandbox; no credential exposure to generation, logs, exports or client.
- Deterministic validation and immutable provenance; bounded operations, typed failures, resumable checkpoints, idempotency, audit and migration/recovery. No fabricated approval, telemetry or business outcomes.
- Explicitly distinguish demo/fixture mode from live; maintain current security/support versions and reproducible builds. Scope-aware data isolation even for a single operator.
- Accessible, coherent UI, useful progress and actionable failures; context budget and provider limitations visible. No arbitrary performance targets without measurement.

## 5. Mandatory vs conditional artifacts

Mandatory: approved epic spec, scope/exclusions, applicable business rules and NFR assessment, exact provenance, story set and AC, dependency graph, epic AC/final integration story, candidate digest and export manifest. Shared solution design is required where relevant. Prototype, external design package/visual intent contract, process/state diagrams, SQL/ERD and OpenAPI are conditional. Missing necessary artifact blocks readiness; an explicitly inapplicable one does not.

## 6. Non-goals

No hosted multi-tenant SaaS, enterprise collaboration expansion, Azure dependency, native PDF/Office parsing, external web research, vector store, generic agent orchestration framework, automatic SDLC control or implementation, cross-repository batch, automatic roadmap changes after delivery, additional tracker providers, mandatory artifact checklist, speculative model routing, or direct design-tool APIs/MCP/synchronization and internal visual design generation. Preserve existing enterprise infrastructure and #99 for later.

## 7. Success and delivery

The six [roadmap batches](mvp-roadmap.md) were implemented and promoted by 2026-12-24. Retain cumulative technical verification and exact candidate promotion for subsequent changes. A passing synthetic gate establishes technical readiness only. The [human pilot #153](https://github.com/opsclawd/solutions-studio/issues/153) must use a real upcoming feature, real decisions, real authorized export, actual SDLC batch and independently verified epic behavior. Compare founder preparation/intervention time and requirement-driven rework to a comparable manual baseline when available. Record actual evidence, unavailable measurements and GO/DESIGN_CHANGE. A real UI-relevant pilot must additionally use actual approved external design references and independently verify visual and behavioral acceptance; if a non-UI pilot runs first, design validation remains outstanding. Do not claim validated MVP until the real pilot succeeds.
