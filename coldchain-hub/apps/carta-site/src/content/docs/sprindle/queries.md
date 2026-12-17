---
title: Queries
description: Combine search, filters, and sorting without counting records the caller cannot see.
---

`meta.total` counts all matching records the caller can see, even when the current page contains only one row.

## Search and filters

Trace a search in the starter's Users module.

```text
Use $carta-build-module to review GET /users/list.
Trace search, statusCode, and sort through the scope and route.
Which columns does search use? How does the API calculate total?
Check the query parameters against OpenAPI. Make no edits.
```

In `apps/api/src/routes/(authenticated)/users/`, `+scope.ts` sets the search columns and default sort order.

```ts
export default defineScope({
	entity: user,
	read: {
		searchColumns: [users.name, users.email],
		defaultSort: { column: users.name, order: 'asc' },
	},
	enrich: { schema: userSelectSchema, run: projectImage },
})
```

`list/+server.ts` adds the status filter.

```ts
export const GET = list({
	...requirePermission('list-users'),
	query: { enumFilters: { statusCode: userStatusCodeSchema.options } },
})
```

`schema.ts` defines the status options. Sprindle includes them in OpenAPI.

## Pagination

The caller can read these three accounts.

| Name | Email | Status |
| --- | --- | --- |
| Ada | ada@example.com | `active` |
| Ben | team-ada@example.com | `active` |
| Cara | ada-office@example.com | `expired` |

```http
GET /users/list?search=ada&statusCode=active&sort=name&order=asc&pageSize=1&page=2
```

The PostgreSQL adapter looks for `ada` anywhere in the name or email, ignoring case. The status filter excludes Cara. Ada comes first, so page two contains Ben.

```json
{ "page": 2, "pageSize": 1, "total": 2 }
```

Page three has no rows. The total stays at `2`. If the caller loses access to Ben, the total falls to `1`.

## Adding a filter

- Declare the filter in OpenAPI. Use the schema options for an enum. For a range, declare `read.query` and apply the predicate in `read.listWhere`.
- Sort by a declared key such as `name`. The PostgreSQL adapter breaks ties with primary keys. Give custom queries a stable order too.
- Reset to page 1 when the filter changes. Sprindle defaults to 10 rows per page and accepts 1 to 200.
- Apply the same [access rules](/docs/sprindle/access/) to rows and totals. A custom `run` must enforce them in both queries.

Test with a visible match, a hidden match, and a row outside the filter. Expect one row and a total of one.
