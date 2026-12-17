---
name: carta-api
description: Build or review Carta API routes, scopes, entities, permissions, and transactions.
---

# API conventions

Carta API uses Hono, Sprindle, and Drizzle. Use [wire protocol](../../../docs/architecture/carta-wire-protocol.md) for HTTP envelopes, [Sprindle catalog](../../../packages/sprindle/CATALOG.md) for exports and signatures, and [Sprindle reference](../../../packages/sprindle/docs/reference.md) for request lifecycle details.

## Routes and operations

| Factory | Use | Key options |
|---|---|---|
| `defineScope` (`+scope.ts`) | Shared entity, access, read policy, and hooks | `entity`, `adapter`, `read`, `authorize` |
| `list` | Paginated collection (`GET .../list`) | `query: { enumFilters, ... }` or `listQuery({ field: schema })` (`page`, `pageSize`, `search`, `sort`, `order`), `response: z.object({ data: z.array(itemSchema), meta: listMetaSchema, context?: ... })` for joined/computed fields, `run: ({ state }) => ({ data, total, context? })` (Sprindle builds `meta`) |
| `detail` | Single record (`GET .../detail/[id]`) | `response: z.object({ data: detailSchema })` when returning joined/child fields, `run: ({ state }) => record` (Sprindle wraps in `{ data }`) |
| `create` / `update` / `deleteRoute` | Standard mutations | Inherit scope entity `schemas.create` / `schemas.update` and `auditStamp` (no `input` option; use `defineRoute` for custom request body schemas). `response: z.object({ data: recordSchema })` when returning enriched fields; `run: ({ state }) => record` |
| `defineRoute` | Custom contracts, exports, state transitions | `input`, `query`, `params`, `response` (Zod schema or `{ status, schema, contentType }`), `meta: { permission }`, `action: ({ input, query, params, state }) => ...` (not `run`) |

- Every route factory must satisfy `oxlint` `carta(route-authorization)`: spread `...requirePermission('perm-code')` from `apps/api/src/identity.ts` on authenticated routes, or pass `authorize: []` on public routes.
- Place public routes directly under `src/routes/`; routes under `src/routes/(authenticated)/` require a signed-in session.
- Keep each module's `pgTable`, `pgEnum`, Zod schemas, and `defineEntity` together in `src/routes/**/schema.ts` (discovered by Drizzle Kit). Import foreign-key tables from their owning modules.
- Reuse a related entity's `schemas.select` for direct columns; define a separate `response` schema whenever a `list` or `detail` route returns joined or computed fields (base select schemas strip extra properties).
- Declare sortable columns via scope `read.sort` or `sort: z.enum([...]).optional()` in `listQuery(...)`.
- In resource `run` handlers (`list`, `detail`, `create`, `update`, `deleteRoute`), read parsed values from `state` (`state.query` with `pageSize`, `state.id`, `state.input`, `state.values`, `state.where` as `SQL[]`); in `defineRoute` `action` handlers, read `{ input, query, params, state }` directly. Spread `...state.where` into `and(...)` on reads, writes, and list totals, and apply `state.values` after client input. Batch list enrichment because scope `enrich` runs per record.

## Writes, locks, and storage

- Keep transactions inside the owning route; extract shared write helpers only when multiple production callers need them.
- Lock rows with `FOR UPDATE` for mutable state transitions and capacity/balance writes, including liveness and scope in the predicate. Use `pg_advisory_xact_lock` for hierarchy writes.
- Return HTTP 409 conflicts via `new HttpError(409, 'CODE', { message })` (serializes as `{ error, message }`).
- `src/app.ts` applies `dataWrite: auditStamp` to canonical `create` and `update` routes. Supply audit fields explicitly on custom writes and preserve audit nullability and foreign keys.
- Review generated SQL against existing rows, verify the target database, preserve applied migrations, and stop writes on schema or history mismatch. Seed with stable keys so repeat runs are idempotent.
- Resolve selection identity, membership, and current labels on the server, verifying access independently of picker filters.
- Use `storedAssetSchema`, `uploadKey`, `storedAsset`, and `projectImage` from `src/storage/assets.ts` with `src/storage/s3.ts`. Keep signed URLs out of stored identity; database rollback does not undo storage writes.
- Validate uploaded or imported bytes at the server boundary (`nosniff`, content checks, failure cleanup). See [$carta-forms](../carta-forms/SKILL.md#renderers-relations-and-files) for client file inputs.
