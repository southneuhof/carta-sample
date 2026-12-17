---
name: carta-framework-audit
description: Audit Sprindle and Loom against the Carta quality profile. For application module reviews, use $carta-build-module.
---

# Carta audit

Evaluate the framework profile based on ISO/IEC 25010:2023. Audit one revision of
Sprindle and Loom. Framework owns its primitives, public contracts, defaults,
and extension seams. For shared responsibilities, audit the seam and its
documented guarantees. The consumer owns application policy and deployment.

1. Copy the [worksheet](references/audit-worksheet.md) to
   `audits/YYYY-MM-DD-<short-sha>/CARTA-AW-1.md`. Record baseline and audit
   purpose. Reassess classification when public obligations, consumer boundaries,
   supported platforms, distributions, or usage change.
2. Exercise each worksheet criterion. Use the [wire protocol](../../../docs/architecture/carta-wire-protocol.md)
   and the [Sprindle](../../../packages/sprindle/CATALOG.md) and [Loom](../../../packages/loom/CATALOG.md) catalogs.
   Use real runtime and type fixtures, clean installs, browser/keyboard checks,
   dependency and API diffs, and trace reviews as applicable. Record commands,
   environment, fixture, counters, observed behavior, and relevant source.
3. Run `pnpm install --frozen-lockfile` in a clean checkout. Run package
   `lint`, `type-check`, and `test` for both workspaces with `pnpm --filter`.
   Run `pnpm run check:surface-architecture` and Loom `test:browser`.
   Use the app migration fixture for Sprindle database rows.
4. Record the release policy and fixtures for scaling, capacity, supported
   versions, keyboard/accessibility, and public API changes. Missing evidence,
   required budget, or policy gives NOT VERIFIED. A baseline can propose budgets
   but cannot ratify them.
5. Mark `CAR-IC-REC-01`, `CAR-IC-ENG-01`, and `CAR-FL-REP-01` advisory.
   All other worksheet requirements are gates. PASS requires all applicable
   gates to pass. An approved exception can authorize release without changing
   the technical verdict. Keep framework changes outside the audit.

## Ratified performance budgets

Use Node 24, pnpm 12.1.0, the Ubuntu CI runner class, a clean checkout and
frozen lockfile. Keep fixtures and commands consistent across runs.

| Fixture | Budget |
|---|---|
| Sprindle types, 1–2 resources | Median of 3: ≤ 2048 MiB peak RSS, ≤ 60 s |
| Sprindle types, 25 resources with scopes/relations | Median of 3: ≤ 3072 MiB, ≤ 150 s |
| Loom types, one table and form | Median of 3: ≤ 3072 MiB, ≤ 120 s |
| Loom types, large table and 100 fields | Median of 3: ≤ 4096 MiB, ≤ 240 s |
| Sprindle list/detail/write | p50 ≤ 50 ms, p95 ≤ 150 ms, documented queries and no undocumented N+1. Use 3 warm-up and 5 measured runs of 500 requests. |
| Loom table, 1000 rows | Render p50 ≤ 1000 ms, sort/filter p95 ≤ 500 ms over 3 Chromium runs |
| Loom form, 100 fields | Render p50 ≤ 800 ms, input/validation p95 ≤ 200 ms over 3 Chromium runs |
| Server and browser, 1000 lifecycles | ≤ 10 MiB retained, zero leaked handles/listeners, no upward trend |

Record type instantiations, time, RSS, growth, and clean/incremental build time
where applicable. For security and compatibility gates, require zero unintended
data leaks or scope bypasses, no expired exceptions, and all required matrix
and accessibility cases passing. Keep approved threshold changes reviewable.
