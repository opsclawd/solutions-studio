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
