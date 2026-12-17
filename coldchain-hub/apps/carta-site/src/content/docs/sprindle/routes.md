---
title: Routes and scopes
description: Define HTTP operations, inherit access rules, and return field errors.
---

A route's directory sets the URL path. The exported handler in `+server.ts` sets the HTTP method. A `+scope.ts` file supplies rules to its directory and all child routes.

## Request path

```text
Use $carta-build-module to trace GET /roles/detail/{id}.
Which scopes run? Where does the route get its entity?
Show the access check and the schema for a successful response.
Cite the source files and compare them with OpenAPI. Make no edits.
```

In `apps/api/src/routes/`, the root `+scope.ts` reads the session. The scope in `(authenticated)/` requires a signed-in user. The scope in `roles/` supplies the role entity.

Sprindle omits folders in parentheses from the URL. A folder named `[id]` captures a path parameter. The detail handler lives in `(authenticated)/roles/detail/[id]/+server.ts`.

```ts
import { detail } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../../identity'

export const GET = detail({ ...requirePermission('detail-roles') })
```

A successful request returns the role under `data`. Check the [access guide](/docs/sprindle/access/) if a valid session still receives HTTP 403.

## Standard operations

The starter's Roles module uses five operations. Replace `{id}` with a record ID when you send a request.

| Request | Sprindle factory | Success |
| --- | --- | --- |
| `GET /roles/list` | `list()` | 200 with `data` and `meta` |
| `GET /roles/detail/{id}` | `detail()` | 200 with `data` |
| `POST /roles/create` | `create()` | 201 with `data` |
| `PATCH /roles/update/{id}` | `update()` | 200 with `data` |
| `DELETE /roles/delete/{id}` | `deleteRoute()` | 200 with `{ "ok": true }` |

Expose only the operations in the design. A read-only catalog may need just `list()` and `detail()`.

## Custom operations

Use `run` to add a transaction or join to a standard operation. Use `defineRoute` for a different HTTP contract.

Declare the `params`, `query`, and `input` schemas the route needs. Sprindle checks access before it parses those values. Declare `response` and any extra `errors` for the client.

## Error responses

The starter locks a role in a transaction and counts its active assignments before deletion. If two assignments remain, the API returns HTTP 409.

```json
{
	"error": "role_in_use",
	"message": "The role has active assignments.",
	"details": { "assignmentCount": 2 }
}
```

The client can use `error` to decide what to do next. For a field error, set the issue path to the field name. For example, a Products handler can report a duplicate SKU with `validationError`.

```ts
throw validationError([{ path: ['sku'], message: 'This SKU is already in use.' }])
```

This returns HTTP 400. Map only the SKU uniqueness violation to this field. Check that the [Loom form](/docs/loom/forms/) shows the message beside the SKU.

After a change, [regenerate OpenAPI](/docs/sprindle/openapi/) and check the method, path, permission, and status code. See the [Sprindle API](/docs/reference/sprindle/) for exports.
