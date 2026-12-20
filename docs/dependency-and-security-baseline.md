# Dependency and Security Baseline (Issue #116)

This document records the dependency inventory, security advisory triage, tooling pinning, and migration notes established for Solutions Studio under Issue #116 (Founder MVP 1.1).

## 1. Tooling and Runtime Pinning

| Component | Baseline                                         | Target / Pinned                              | Source of Truth                                                                                                                                      |
| :-------- | :----------------------------------------------- | :------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js   | `22` (unpinned in `package.json`)                | `>=22.12.0 <23.0.0` (verified on `v22.23.1`) | Root `package.json` (`engines.node`), `.github/workflows/ci.yml`, `node:22-alpine` in Dockerfiles                                                    |
| pnpm      | `9` floating in CI; `pnpm@latest` in Dockerfiles | `pnpm@9.12.3` (`>=9.12.0 <10.0.0`)           | Root `package.json` (`packageManager`, `engines.pnpm`), `.github/workflows/ci.yml` (`pnpm/action-setup@v4`), Dockerfiles (`ARG PNPM_VERSION=9.12.3`) |
| Lockfile  | `lockfileVersion: '9.0'`                         | `lockfileVersion: '9.0'`                     | `pnpm-lock.yaml`                                                                                                                                     |

Both `apps/web/Dockerfile` and `apps/orchestrator/Dockerfile` now copy all four workspace manifests (`packages/domain`, `packages/contracts`, `apps/orchestrator`, `apps/web`) before `pnpm install --frozen-lockfile`.

## 2. Direct Dependency Inventory (Before vs After)

### `apps/web`

| Package                                 | Before                          | After                             | Notes                                                                              |
| :-------------------------------------- | :------------------------------ | :-------------------------------- | :--------------------------------------------------------------------------------- |
| `next`                                  | `^14.2.15` (`14.2.35`)          | `^15.5.31`                        | Resolves EOL Next.js 14 and all 26 Next.js advisories (including 3 Critical RCEs). |
| `react` / `react-dom`                   | `^18.3.1`                       | `^19.1.10`                        | Paired with Next.js 15; `@types/react@^19.3.4` and `@types/react-dom@^19.3.0`.     |
| `mermaid`                               | `^11.4.2`                       | `^11.17.2`                        | Minor/patch update within v11.                                                     |
| `@playwright/test`                      | `^1.48.0`                       | `^1.66.1`                         | Satisfies `next@15.5.31` peer dependency (`^1.51.1`).                              |
| `tailwindcss`                           | `^3.4.14`                       | `^3.4.19`                         | Kept on v3 to avoid Tailwind v4 breaking migration.                                |
| `postcss` / `autoprefixer`              | `^8.4.47` / `^10.4.20`          | `^8.5.35` / `^10.7.1`             | Patch/minor updates within current majors.                                         |
| `vitest` / `typescript` / `@types/node` | `^2.1.2` / `^5.6.3` / `^22.7.5` | `^4.1.12` / `^5.9.3` / `^22.20.8` | Resolves Vitest/Vite/Tinypool/esbuild advisories.                                  |

### `apps/orchestrator`

| Package                                          | Before                                | After                                        | Notes                                                                    |
| :----------------------------------------------- | :------------------------------------ | :------------------------------------------- | :----------------------------------------------------------------------- |
| `fastify`                                        | `^5.0.0` (`5.12.5`)                   | `^5.12.10`                                   | Patch update resolving `GHSA-389g-gv7q-r4x8`.                            |
| `pg`                                             | `^8.23.0`                             | `^8.23.1`                                    | Patch update.                                                            |
| `@fastify/cors`                                  | `^10.0.1`                             | `^10.1.0`                                    | Minor update within v10 (Fastify 5 compatible).                          |
| `@mermaid-js/mermaid-cli`                        | `^11.4.2`                             | `^11.17.1`                                   | Kept on v11.                                                             |
| `yaml`                                           | `^2.6.0`                              | `^2.9.1`                                     | Minor update within v2.                                                  |
| `zod`                                            | `^3.23.8` (`3.25.76`)                 | `^3.25.76`                                   | Kept on v3; see Security Exception Register below.                       |
| `fastify-type-provider-zod`                      | `^4.0.2`                              | `^4.0.2`                                     | Kept on v4 alongside `zod@^3.25.76`.                                     |
| `tsx`                                            | `^4.19.1`                             | `^4.23.16`                                   | Minor update within v4.                                                  |
| `vite` / `vitest` / `typescript` / `@types/node` | `—` / `^2.1.2` / `^5.6.3` / `^22.7.5` | `^6.4.6` / `^4.1.12` / `^5.9.3` / `^22.20.8` | Explicit `vite@^6.4.6` devDep satisfies `vitest@4.1.12` peer dependency. |

### `packages/contracts`, `packages/domain`, and Root

- `packages/domain` remains zero external runtime dependencies (enforced by `pnpm boundaries`).
- `packages/contracts` aligns `zod` to `^3.25.76` and devDependencies to `vitest@^4.1.12`, `typescript@^5.9.3`, `@types/node@^22.20.8`.
- Root devDependencies updated within current majors: `eslint@^9.39.5`, `@eslint/js@^9.39.5`, `typescript-eslint@^8.76.0`, `prettier@^3.10.3`.

## 3. Security Audit Triage (`pnpm audit`)

- **Baseline**: `73` advisories (`8 critical`, `18 high`, `33 moderate`, `14 low`).
- **After Issue #116**: `2` advisories (`0 critical`, `1 high`, `0 moderate`, `1 low`).

### Scoped `pnpm.overrides` Applied in Root `package.json`

Targeted overrides were applied to remediate transitive High/Critical/Moderate advisories without blind major upgrades:

- `vite@^6.4.6` (resolves `vite` and `esbuild` advisories under `vitest`)
- `postcss@^8.5.35` and `source-map-js@^1.3.0` (resolves `postcss` and `source-map-js` under `next` / `tailwindcss`)
- `postcss-selector-parser@^6.1.6` (under `tailwindcss` / `postcss-nested`)
- `dompurify@^3.5.1` and `ws@^8.23.4` (under `@mermaid-js/mermaid-cli` / `mermaid` / `puppeteer`)
- `cross-spawn@^7.1.2` (under `eslint`)
- `semver@^7.8.6` (under `dependency-cruiser`)
- `ajv>fast-uri@^3.1.9`, `@fastify/ajv-compiler>fast-uri@^4.2.4`, `fast-json-stringify>fast-uri@^4.2.4`

### Explicit Security & Tooling Exception Register

| Item                                  | Severity            | Affected Path                                                                                           | Rationale for Deferral                                                                                                                                                                                                                                                                                                    | Mitigation                                                                                                                                                                                                                                                | Follow-Up                                                                               |
| :------------------------------------ | :------------------ | :------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `zod@3.25.76` (`GHSA-mrhx-c7xc-m3w5`) | High                | `packages/contracts`, `apps/orchestrator` (`@mermaid-js/mermaid-cli > puppeteer > chromium-bidi > zod`) | Patch requires `zod >= 4.6.6` (breaking v3 -> v4 schema API & error shape changes across `packages/contracts` and `fastify-type-provider-zod` 4.x -> 6.x/7.x). Violates "no blind major upgrades" and "without changing product behavior".                                                                                | Fastify enforces a bounded `bodyLimit` (default 1 MiB) before JSON parsing and Zod validation, rejecting oversized payloads with `413` (`apps/orchestrator/test/unit/http/body-limit.test.ts`). Non-health routes also require authenticated OIDC actors. | Dedicated story to migrate `packages/contracts` + `fastify-type-provider-zod` to Zod 4. |
| `katex@0.16.47`                       | Low                 | `apps/orchestrator > @mermaid-js/mermaid-cli > @mermaid-js/layout-elk > mermaid > katex`                | Patch requires `katex >= 0.18.2`; transitive dependency of Mermaid v11 CLI diagram linter (no untrusted user-facing KaTeX rendering in orchestrator).                                                                                                                                                                     | Used only for server-side Mermaid diagram syntax linting in headless Chromium.                                                                                                                                                                            | Re-evaluate when upgrading Mermaid beyond v11.                                          |
| `quay.io/keycloak/keycloak:24.0`      | EOL Reference Image | `infra/keycloak/docker-compose.yml`, `infra/pilot/docker-compose.yml`                                   | Docker Engine was unavailable (`DOCKER_AVAILABLE=false`) in the implementation environment; upgrading to Keycloak 26.x changes management healthcheck port (`8080` -> `9000`) and bootstrap admin env vars (`KEYCLOAK_ADMIN` -> `KC_BOOTSTRAP_ADMIN_USERNAME`) and requires live `realm-export.json` import verification. | Reference development/pilot compose only; production uses enterprise OIDC (e.g. Entra ID) per `docs/deployment-and-operations.md`.                                                                                                                        | Verify Keycloak 26.x upgrade, healthchecks, and realm import in Docker under `#118`.    |

## 4. Migration Notes

1. **Next.js 15 Async `searchParams`**:
   - `apps/web/src/app/review/page.tsx` and `apps/web/src/app/handoff/page.tsx` were updated to `async` server components awaiting `searchParams: Promise<...>`.
   - Covered by `apps/web/test/unit/pageSearchParams.test.ts`.
2. **Prototype Sandbox React 18.3.1 UMD Isolation**:
   - React 19 removed official UMD builds. `apps/web/src/features/prototype-sandbox/runtime-assets/react-bundles.ts` retains embedded offline React 18.3.1 UMD strings (`REACT_UMD`, `REACT_DOM_UMD`) executed strictly inside an isolated `sandbox="allow-scripts"` (`null`-origin) iframe with zero runtime coupling to the host Next.js 15 / React 19 bundle.
3. **Keycloak 26.x Upgrade Guidance (Deferred to `#118`)**:
   - When upgrading `quay.io/keycloak/keycloak:24.0` -> `26.x` in `infra/keycloak/docker-compose.yml` and `infra/pilot/docker-compose.yml`:
     - Replace `KEYCLOAK_ADMIN` / `KEYCLOAK_ADMIN_PASSWORD` with `KC_BOOTSTRAP_ADMIN_USERNAME` / `KC_BOOTSTRAP_ADMIN_PASSWORD`.
     - Update the healthcheck target from port `8080` to Keycloak 26's management port `9000` (`http://127.0.0.1:9000/health/ready`).
     - Verify `infra/keycloak/realm-export.json` imports cleanly and OIDC discovery returns `200 OK`.

## 5. Verification Status

- Verified during implementation:
  - `pnpm install` (lockfile regenerated with `pnpm@9.12.3`)
  - `pnpm audit` (`2` remaining advisories: `1 high` (`zod`), `1 low` (`katex`), `0 critical`, `0 moderate`)
  - Workspace builds, `typecheck`, `lint`, `boundaries`, `format`, and targeted unit tests passed.
- Operator / environment-dependent checks not executed here (unclaimed):
  - `docker build -f apps/web/Dockerfile .` and `docker build -f apps/orchestrator/Dockerfile .` (Docker daemon unavailable in this sandbox).
  - Live Keycloak 26.x container startup and `realm-export.json` import verification (deferred to `#118`).
