# Founder MVP decision register

Date: 2026-12-20

## Explicit founder decisions (accepted)

| ID   | Decision                                                       |
| ---- | -------------------------------------------------------------- |
| D-01 | Single founder first; enterprise later.                        |
| D-02 | Self-hosted, single operator.                                  |
| D-03 | Initial knowledge ingestion: Markdown, text and GitHub.        |
| D-04 | Autonomous analysis; founder approves material decisions.      |
| D-05 | GitHub export and batch manifest as SDLC integration boundary. |

## Adopted planning defaults (derived from approved direction; reviewable)

These are implementation/planning choices, not additional claims of explicit founder sign-off. Material scope changes must be recorded and approved before execution.

| ID   | Default                                                                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-06 | Retain existing TypeScript, Next.js/React, Fastify clean architecture, PostgreSQL/object storage and OIDC boundary; simplify deployment for one operator.                             |
| D-07 | Multiple isolated products and reference repositories; one target implementation repo per executable epic.                                                                            |
| D-08 | Read-only repository planning with exact commit snapshot; tracker snapshots separately versioned. GitHub external mutations only after explicit preview/approval.                     |
| D-09 | Provider-neutral generation, at least one existing real adapter usable; configurable strong model, no mandatory new adapter or granular routing.                                      |
| D-10 | Durable single-host scoped jobs, bounded retries, resume/cancel; do not build distributed scheduler.                                                                                  |
| D-11 | Grouped material decision approval with exact revisions; routine proposals and reversible engineering defaults can be analyzed autonomously, not misrepresented as founder decisions. |
| D-12 | Progressive roadmap elaboration and direct epic path; only selected epic gets full specification.                                                                                     |
| D-13 | Mandatory spec/story/acceptance/readiness/manifest; conditional validated projections.                                                                                                |
| D-14 | Solutions Studio owns shared solution constraints and story sequencing; SDLC owns detailed implementation and delivery.                                                               |
| D-15 | Six release batches with candidate-specific technical gates, followed by real human pilot. Parent trackers and pilots never execute.                                                  |
| D-16 | Preserve historical enterprise requirements, audit and approvals; enterprise pilot #99 deferred.                                                                                      |

## Delegated engineering choices

Exact schema and migration strategy, API shapes, UI components, adapter packaging, dependency versions, retry budgets and context-selection implementation are decided by implementation agents inside the stated constraints and verified against acceptance criteria. Any decision changing product behavior, authority, disclosure, architecture boundary or committed scope must be surfaced; no silent scope changes.

## External design amendment (2026-12-20)

Founder authorized adding design artifacts to the existing roadmap after E1 promotion. The following are adopted planning defaults for this amendment, not separate claims of explicit founder approval.

| ID   | Default                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D-17 | Provider-neutral manual design imports and brief export; direct Claude Design/Stitch integrations deferred.                                                                    |
| D-18 | Exact product design-system and initiative-package revisions, optional applicable visual approval distinct from canonical business requirements.                               |
| D-19 | Capability-aware visual inspection with explicit disclosure or founder-confirmed observations; no fabricated screenshot analysis.                                              |
| D-20 | Actual approved design bytes in portable package; operator publishes or supplies immutable accessible references verified before issue export. No automatic repository writes. |
| D-21 | Add #160 to E2 before #126, #161 to E5 before #142; retain six epics, 39 implementation issues total, human-only pilots excluded.                                              |

## Product architecture amendment (2026-12-21)

Founder authorized extending E5 and amending E6. Adopted planning defaults, not separate claims of explicit founder approval:

| ID   | Default                                                                                                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-22 | Recommend Clean Architecture + pragmatic DDD + modular monolith together for substantial greenfield applications; preserve simpler alternatives and existing brownfield architecture.   |
| D-23 | Persistent product policy revision, explicitly approved compatible scoped exceptions, and exact effective policy in compiler/candidate authority.                                       |
| D-24 | Appropriate domain model, bounded contexts, interaction contracts, ADR and manual bootstrap specification; no universal pattern mandates.                                               |
| D-25 | Planning-only greenfield may be unseeded; executable export requires registered pinned real target and verified non-vacuous onboarding evidence, with explicit operator responsibility. |
| D-26 | Architecture rules and testable AC travel through exact approved handoff; SDLC remains architecture-agnostic.                                                                           |
| D-27 | #181 then #182 before #141; six epics and 41 implementation stories total. Automatic repository initialization is post-MVP.                                                             |
