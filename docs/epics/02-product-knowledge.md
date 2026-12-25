# E2 — Product knowledge and repository intelligence

Status: merged via [#171](https://github.com/opsclawd/solutions-studio/pull/171). Tracking issue [#111](https://github.com/opsclawd/solutions-studio/issues/111) is closed and was never executable. This specification preserves the original implementation contract; promotion is not evidence of human-pilot completion.

## Objective

Create the durable product/initiative scope and knowledge intake/context layer.

## Ordered implementation stories

| Issue                                                                                                                      | Outcome                                                                                                                                                                                                                                                 | Direct prerequisites                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [#120](https://github.com/opsclawd/solutions-studio/issues/120) — Product and initiative domain model                      | Establish durable product and initiative identities and explicit ownership of planning data.                                                                                                                                                            | [#119](https://github.com/opsclawd/solutions-studio/issues/119)                                                                                                                                                                                                    |
| [#121](https://github.com/opsclawd/solutions-studio/issues/121) — Product management and isolated persistence              | Allow an authenticated operator to create, list, open, rename and archive persistent product workspaces and initiatives.                                                                                                                                | [#120](https://github.com/opsclawd/solutions-studio/issues/120)                                                                                                                                                                                                    |
| [#122](https://github.com/opsclawd/solutions-studio/issues/122) — Product knowledge intake and source management           | Capture business plans, feature wish lists, product vision and other Markdown/text evidence through the application.                                                                                                                                    | [#121](https://github.com/opsclawd/solutions-studio/issues/121)                                                                                                                                                                                                    |
| [#123](https://github.com/opsclawd/solutions-studio/issues/123) — Knowledge revision lineage and scope-aware provenance    | Make source edits and supersession traceable while retaining exact historical evidence for planning.                                                                                                                                                    | [#121](https://github.com/opsclawd/solutions-studio/issues/121), [#122](https://github.com/opsclawd/solutions-studio/issues/122)                                                                                                                                   |
| [#124](https://github.com/opsclawd/solutions-studio/issues/124) — Read-only GitHub repository registration                 | Associate one or more approved GitHub repositories with a product without granting planning agents write access.                                                                                                                                        | [#121](https://github.com/opsclawd/solutions-studio/issues/121)                                                                                                                                                                                                    |
| [#125](https://github.com/opsclawd/solutions-studio/issues/125) — Repository context snapshot and capability analysis      | Build a source-grounded representation of what is actually implemented and planned at an exact repository revision.                                                                                                                                     | [#123](https://github.com/opsclawd/solutions-studio/issues/123), [#124](https://github.com/opsclawd/solutions-studio/issues/124)                                                                                                                                   |
| [#160](https://github.com/opsclawd/solutions-studio/issues/160) — Product design system and external design package intake | Allow a founder to import an existing Claude Design, Google Stitch or other design-tool handoff as immutable product design-system and initiative-specific visual evidence. Provider-neutral manual import is the MVP, not a design-generation service. | [#123](https://github.com/opsclawd/solutions-studio/issues/123), [#125](https://github.com/opsclawd/solutions-studio/issues/125)                                                                                                                                   |
| [#126](https://github.com/opsclawd/solutions-studio/issues/126) — Product knowledge workspace and context assembly         | Provide a coherent product knowledge UI and reusable context assembler for planning operations.                                                                                                                                                         | [#122](https://github.com/opsclawd/solutions-studio/issues/122), [#123](https://github.com/opsclawd/solutions-studio/issues/123), [#125](https://github.com/opsclawd/solutions-studio/issues/125), [#160](https://github.com/opsclawd/solutions-studio/issues/160) |

The linked implementation issue bodies are authoritative for detailed scope, AC, validation, exclusions and exit gate. No parent or human-only task is an implementation prerequisite.

## Exit gate

Two isolated products, immutable Markdown/text revisions, read-only registered repository at exact commit, grounded capability snapshot, bounded context manifest and complete browser intake are demonstrable; legacy data survives migration and backup/restore.

Additionally demonstrate safe import of a product design system and initiative design package with exact screenshot/reference bytes, provenance, revision and scoped context; no-design path remains valid.

See [external design artifacts](../external-design-artifacts.md).

## Exclusions

Native document parsing, vector database, arbitrary code execution, cross-repo execution.

## Batch command

From automation checkout (verify registered repo ID):

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 120,121,122,123,124,125,160,126 --source-branch main
```

Verify exact candidate SHA, run cumulative regressions and relevant smoke tests; approve/promote only using SDLC operator policy. No automated agent may fabricate a human sign-off or real pilot evidence.

## Local Knowledge-to-Context Workflow (#126)

1. Start the orchestrator (`pnpm dev:orchestrator`) and web app (`pnpm dev:web`).
2. Open `/products` to create a product and optional initiative, or open `/knowledge?productId=<productId>`.
3. In **Knowledge Sources**, paste or upload Markdown/text evidence (vision, strategy, feature intent, policy).
4. In **Design System & Packages** (optional — the no-design path is also valid), import a `product-design-system` or `initiative-design-package`. HTML/CSS/Markdown references are treated as inert text; binary screenshots are referenced by SHA-256 and dimensions with `imageAnalysisSupported: false`.
5. In **Repositories & Snapshots** (or via the status bar **Refresh Repo Snapshot** button), register a read-only repository and capture a snapshot.
6. In **Context Assembly & Preview**, configure operation type, relevance mode (`deterministic` or `advisory`), required/excluded sources, repository snapshot, design revision pins, and byte budgets, then click **Preview Context** (`POST /api/products/:productId/context/preview`) or **Save Manifest** (`POST /api/products/:productId/context-manifests`).
7. Saved manifests appear in **Saved Context Manifests** (`GET /api/products/:productId/context-manifests`) and can be reopened (`GET /api/products/:productId/context-manifests/:manifestId`) to inspect exact historical evidence and live staleness after source, repository, or design updates.
8. Use the status bar links to navigate to **Requirements Review** (`/review`), **Legacy Review**, or **Engineering Handoff** (`/handoff`).
