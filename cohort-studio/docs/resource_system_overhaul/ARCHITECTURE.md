# Loom resource architecture

Use the [Loom catalog](../../packages/loom/CATALOG.md) for public exports and [web architecture](../architecture/web-application-architecture.md) for app integration.

## Direct module authoring

- `defineResource` binds a stable `key`, record `identity`, shared `fields`, and operations.
- Each operation selects fields and declares permission and route targets.
- Standalone surfaces use `defineTable`, `defineDetail`, or `defineForm`. Use a `source` for shared reads.

## Schemas and value ownership

- Forms hold editable schema input and pass parsed output to `submit`. Use `toDraft` to map loaded records into editable input.
- Direct controls edit one schema key; paired `read` and `write` bindings edit multiple keys. Point validation issues to editable paths.

### Submission

- Validate the current draft before every write. `beforeSubmit` can cancel submission.
- Secondary actions call `submit({ run, confirm })` while preserving permission checks and invalidation.
- If post-write refresh or navigation fails after a confirmed write, allow retry without repeating the write.

## Cache ownership

- Install one `FrameworkPlugin` runtime per app.
- Every `source` declares `key` and `load`, with optional `operation`, `scope`, and `querySchema`. Partition identity-sensitive reads by principal.
- Writes invalidate their own resource key and declared `invalidates` keys. Row commands use `withContext({ record })` and `can(...)`.

## Collections and filters

- Loom accepts `{ data, meta? }`. Paged HTTP reads supply `page`, `pageSize`, and `total` in `meta`; local sources may return only `data`.
- One filter session owns `schema`, `fields`, `defaults`, `queryKeys`, and `toDraft`. Valid filter changes reset paging and preserve unowned query keys; invalid input retains the prior query. Passing `:query` with `update:query` gives query ownership to the parent; omitting `:query` lets the list own its query namespace.

## Lookup, option, and location inputs

- Use `source` for loader-backed choices, `scope` for query parameters, and `data` for static choices. Set `pick` for stored IDs and `view` for display labels. Check control types for hydration and field dependencies.

Run `pnpm test:surface-architecture` for compiler and dependency checks, and run Loom and web type checks when changing resource or component contracts.
