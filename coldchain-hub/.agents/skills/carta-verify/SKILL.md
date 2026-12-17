---
name: carta-verify
description: Select module proof, run module and browser checks, and gate or audit tests across apps and packages.
---

# Module verification and test value

## Exclude module tests

| Excluded purpose | Examples |
|---|---|
| Basic schemas and inventories | Required text, bounds, nulls, enum acceptance, dates, field or export lists |
| Pass-through transport and payloads | URL, method, copied values, display-field omission, request counts |
| Standard assets and forms | Metadata, retained IDs, required state, draft retention, duplicate clicks |
| Standard request lifecycle | Retry, cancellation, stale responses, refresh, navigation, invalidation |
| Standard presentation and aliases | Labels, DOM order, colors, ordinary mobile states, constants |

Classify by purpose even when code is custom. Preserve tests for business security, ownership, calculations, workflow rules, and explicit acceptance cases.

## Select proof

| Changed behavior | Proof |
|---|---|
| Standard CRUD and declarations | Lint, types, and configuration review |
| HTTP contract and operation permission | Build OpenAPI, sync web, check changed route or access |
| Business write, query, scope, or side effect | API test with real database and distinguishing fixtures |
| Business calculation or decision | Focused unit test at the cheapest reliable boundary |
| Custom visual state or client journey | Rendered browser proof when lower layers cannot establish it |
| External integration | Current provider evidence or authorized bounded live proof |

## Test authoring gate and audit

Apply exclusions above first for application tests. Every new or changed test must identify an observable rule, a plausible failure it catches, an existing proof gap at the cheapest reliable boundary, and a production entry point with no test-only hooks.

- Keep one primary test owner per contract; mock only external systems at existing boundaries.
- Derive expected values independently, run the real action against distinguishing fixtures, and verify persisted writes with a fresh read.
- For rejection tests, satisfy all other prerequisites, verify state stayed unchanged, and include a valid control when another error could explain rejection.
- Reject tautologies, copied inventories, assertion-free probes, mock-echo assertions, implementation call-shape checks, duplicate coverage, and `as any` or `as never` casts used solely to test input TypeScript already rejects.
- Keep source or byte assertions only for independent external contracts. New regression tests must fail before the fix and pass after it.
- When auditing existing tests: classify by production owner (retain, repair, consolidate, delete), move distinct assertions before deleting duplicates, verify doubtful proof with a temporary fault if needed, and report retained proof, removals, and gaps.

## Execute and browser proof

- Preflight with `pnpm module:preflight -- --needs api,web,test` (add `,storage` for S3). Recover an out-of-sync test database with `pnpm --filter @southneuhof/api db:refresh:test`.
- Run focused API specs with `pnpm --filter @southneuhof/api test:focused -- <spec paths>` (builds routes, checks and migrates the test DB; use `apps/api/src/testing/session.ts` for sessions and cleanup, and keep shared DB tests serial).
- Stay on `pnpm verify:module --scope <api|web> --fast` during edits until lint and type-check pass (see `--help` for focused filters), format web with `pnpm format`, and run the full `pnpm verify:module` gate once after all edits are green. Inspect failures in `.local/verification/verify-module/`.
- Run `pnpm verify:ui --config <path.json>` with `{ startServers: true, login: { email, password }, routes: [{ name, path, auth?, waitFor?, selector? }], script?, outDir? }` (CLI flags: `--routes name=/path,...`, `--login email:password`, `--out <dir>`, `--viewports desktop,mobile`, `--start-servers`, `--web-url`, `--api-url`, `--script`, `--timeout`, `--concurrency`). Read seeded local admin credentials from `apps/api/.env` (`CARTA_ADMIN_EMAIL`, `CARTA_ADMIN_PASSWORD`). Owned API servers use `apps/api/.env` even in preview mode; use an isolated target for writes.
- Use `--script <path.mjs>` only for interactions that types, API tests, and route clicks cannot prove. Export `default async function ({ browser, newContext, loginContext, webUrl, apiUrl, outDir, assertPageClean })`, navigate to `webUrl` before touching storage, and call `await assertPageClean(page)`.
- `verify:ui` sets `reducedMotion: 'reduce'` by default; override with `reducedMotion: 'no-preference'` when testing motion. Inspect `report.json` and `contact-sheet.png`.
- Run database-sharing and browser commands serially. Run maintained E2E specs only against an authorized isolated target because fixtures reset the database and clear storage.
- Record selected outcomes, failures, and gaps in the delivery report; keep selected assertions when a prerequisite is missing rather than weakening them.
