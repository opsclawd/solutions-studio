# External design artifacts — founder MVP

Scope amendment: 2026-12-20. Provider-neutral manual import/export; implementation planned. Claude Design, Google Stitch or another tool is an external producer, not a runtime dependency. [PRD](PRD.md), [architecture](architecture.md), [roadmap](mvp-roadmap.md).

## Workflows

1. Design-first: founder imports an existing product design system and/or initiative design package, then starts discovery from actual evidence.
2. Requirements-first: Solutions Studio proposes a portable design brief grounded in approved scope, actors, journeys, states, interactions, design rules, responsive/accessibility expectations, repository constraints and open questions. Founder manually supplies the brief to a specialist tool, imports the result and resumes the same durable initiative. New material decisions reopen reconciliation before successor approval.
3. No external design: ordinary epic proceeds; applicable internal prototype and other projections remain conditional.

## Portable package contract

Recommended convention (not a mandatory filename for every tool):

```text
DESIGN.md
screen-manifest.json
screens/
  dashboard.png
reference/
  dashboard.html
  styles.css
interaction-spec.md
assets/
```

Accept Markdown/plain text, PNG/JPEG/WebP screenshots and selected raster assets, inert HTML/CSS reference markup. Manual selection with screen metadata is sufficient; no archive/executable code/remote fetch required. Use product-wide system revision and optional initiative-specific override referencing exact system revision. Manifest records stable screen IDs, route, viewport, state, file/region references, original filename/safe path, MIME, byte count, SHA-256, source/tool and revision. Product/initiative scope and original bytes are immutable; authenticated operator selects/approves exact visual intent revision. Unsupported formats, malicious paths, oversized or malformed content fail safely. Serve safe scoped previews/downloads; no active markup/script execution or external asset requests. Use existing object store and evidence/revision primitives, not a new authority kernel.

## Authority and visual analysis

Visual intent governs approved presentation, not unseen business behavior. Existing code/README/mockup cannot independently establish business authority. Derive candidate requirements from actual evidence; mark inferred behavior proposed, raise material conflicts, missing loading/empty/error states, permissions, destructive interactions, responsive and accessibility gaps. Founder decides material behavior through existing reconciliation. A change to design or canonical behavior creates a successor candidate and stale markers, not a silent overwrite.

Current generation request is text-only. A provider-supported visual analysis path must explicitly pass bounded approved images with disclosure/consent and record inspected references; otherwise require founder-confirmed structured observations for material visual claims. Do not pretend a filename or markup proves pixels were inspected. CI may use fixtures; real visual analysis and fidelity acceptance require actual evidence. Reference HTML/CSS is not mandatory production implementation; reuse target architecture, components and tokens.

## Story and epic verification

Applicable UI stories contain exact design-system/screen revision and state/viewport references, normative visual rules, functional and negative AC, responsive/interaction/accessibility criteria and meaningful screenshot/visual inspection checks. Avoid arbitrary pixel-perfect comparison. Independent review checks design/behavior consistency, screen/state coverage, asset references and shared UI constraints. Digest binds exact visual intent and approved bytes/hashes to the reviewed story set; required stale or missing designs block readiness. Final integration story verifies complete UI flow against actual approved references. No-design epics have no mandatory design artifacts.

## SDLC delivery

Downloadable package contains actual approved design files and manifest; export preview explicitly controls disclosure. Operator places approved assets at immutable, authorized, agent-accessible locations such as target or approved artifact repository commit/path; Solutions Studio does not automatically write source files or publish assets. Verify access and exact hashes before issue creation, and bind refs to approved candidate/mapping/manifest. Embed normative text and exact retrievable image/file references in applicable GitHub issues; mutable share links, internal IDs, descriptions alone and local-only paths are insufficient. Missing/mismatched assets fail closed; no credentials in exports. Operator verifies execution agent access during pilot. No direct SDLC API.

## Implementation

- E2: [#160](https://github.com/opsclawd/solutions-studio/issues/160) before [#126](https://github.com/opsclawd/solutions-studio/issues/126) — scoped design-system/package intake, revisions, provenance, context.
- E3: existing discovery issues — design-derived candidate requirements and actual available evidence, material decisions.
- E5: [#161](https://github.com/opsclawd/solutions-studio/issues/161) before [#142](https://github.com/opsclawd/solutions-studio/issues/142) — design brief, optional design round trip, reconciled visual intent; [#144](https://github.com/opsclawd/solutions-studio/issues/144)–[#146](https://github.com/opsclawd/solutions-studio/issues/146) visual AC, review and readiness.
- E6: [#147](https://github.com/opsclawd/solutions-studio/issues/147)–[#152](https://github.com/opsclawd/solutions-studio/issues/152) — exact design assets, immutable execution-accessible references, preflight, unified UI and technical gate.
- Human pilot [#153](https://github.com/opsclawd/solutions-studio/issues/153) — actual UI epic and delivered visual/behavioral verification; no synthetic pilot claim.

## Deferred

Direct Claude/Stitch API, MCP or auto-sync; native Figma/PSD import; in-app visual design generator; automatic asset publishing; proprietary formats; autonomous pixel-level fidelity service. No additional epic.

## Visual Inspection & Founder-Confirmed Observation Procedures (#161)

### 1. Text-Only Providers (`agy` / `opencode`) — Founder-Confirmed Structured Observations
1. Generate and download the portable Markdown design brief (`POST .../design-brief/generate`, `GET .../design-brief/:revisionId/markdown`).
2. Take the brief manually to an external design tool (e.g., Claude Design, Google Stitch) and import the resulting design package revision.
3. Because `AntigravityCliAdapter` and `OpenCodeCliAdapter` declare `capabilities.supportsImageInput = false`, no screenshots are transmitted or visually analyzed by the LLM.
4. Record structured `ConfirmedDesignObservation` entries via `PUT .../design-observations` (citing `designArtifactId`, `designRevisionId`, `screenId`, optional `regionRef`, `observedElement`, and `behavioralNote`), then resume/reconcile.

### 2. Visual-Capable Provider Smoke Validation (`providerMode: 'live'`)
1. Confirm the configured `IGenerationGateway` declares `capabilities.supportsImageInput === true` and implements `inspectVisuals`.
2. Review the bounded image limits (max 6 images/request, max 2 MiB/image, max 8 MiB total, `image/png | image/jpeg | image/webp`) and grant explicit human `VisualTransmissionConsent` for exact asset SHA-256 hashes.
3. Run reconciliation (`POST .../design-reconciliation/reconcile`), verify `visualAnalysisDisclosure.providerMode === 'live'`, `consentRecordRef` is persisted, and `inspectedAssets` SHA-256 hashes match the imported package.
4. If bounded inspection omits excess images, combine with `ConfirmedDesignObservation` entries under `hybrid-provider-and-confirmed-observations`.

### 3. CI Fixture Disclaimer (`providerMode: 'fixture'`)
`FixtureVisualInspectionGateway` (`mode: 'fixture'`) provides deterministic CI coverage of consent, bounds, disclosure invariants, and reconciliation wiring only. Fixture runs **do not** constitute real visual validation.
