---
title: Entities
description: Connect a Drizzle table to Zod schemas and enforce unique product codes in PostgreSQL.
---

A Sprindle entity connects a Drizzle table to the Zod schemas for creating, updating, and reading records. The table defines what PostgreSQL can store. The schemas define what the API accepts and returns.

## Unique product codes

In [Products](/docs/products/), two editors can try to save the same SKU at once. Ask your agent where the design prevents duplicates.

```text
Use $carta-build-module to review plans/products/design.md.
Show how the table, schemas, and entity enforce each rule.
What prevents two editors from saving A-100 and a-100?
Which fields can an editor change? Which does the server set?
Report any decisions the design leaves open. Do not edit files.
```

A unique index on `lower(sku)` treats `A-100` and `a-100` as equal. A case-sensitive index on `sku` permits both. Check for existing duplicates before applying the migration.

## Roles example

The starter defines roles in `apps/api/src/routes/(authenticated)/roles/` as part of its optional access template.

| File | What to check |
| --- | --- |
| `roles.table.ts` | The database sets the default for `active` and requires a unique `roleCode`. |
| `schema.ts` | Create requires `roleCode` and `name`. Update accepts a subset of writable fields. Select defines the public record. |
| `roles.entity.ts` | The entity binds those schemas to the Drizzle table. |
| `+scope.ts` | Child routes inherit the entity. |

`roles.entity.ts` imports `defineEntity` from `@southneuhof/sprindle/entity`.

```ts
export const role = defineEntity('roles', {
	table: roles,
	schemas: {
		create: roleCreateSchema,
		update: roleUpdateSchema,
		select: roleSelectSchema,
	},
})
```

Clients can read `createdAt`. Only the server sets it. The starter uses `auditStamp()` in `apps/api/src/create-app.ts` for standard writes. Custom writes must preserve those audit values.

## Migration review

Drizzle Kit reads `apps/api/src/routes/**/*.table.ts` and writes migrations to `apps/api/drizzle/`. Review the SQL and check existing rows before applying a migration.

To review the SQL first, generate the migration separately.

```sh
pnpm --filter @southneuhof/api db:generate --name products
```

Check `apps/api/.env` and `apps/api/.env.test`. The next command applies pending migrations and runs seeds on both databases. Use isolated development and test databases.

```sh
pnpm module:sync --db
```

To generate and apply the migration in one step, use `pnpm module:sync --generate products` instead. Both workflows refresh the [API contract and web types](/docs/sprindle/openapi/).

## Duplicate check

Have the agent submit both SKUs to an isolated database. Expect one success and one rejection. Read the table again to confirm that it contains one product. If the form needs a field error, check the [API response](/docs/sprindle/routes/#error-responses).
