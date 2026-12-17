---
title: Resources
description: Share fields across Loom views and connect each operation to the web client.
---
A resource describes one kind of record. In [Products](/docs/products/), the list, detail page, and edit form share the name and SKU. Each operation selects the fields it needs and specifies how to load or save them.

Before building the pages, have your agent match each operation to the API.

```text
Use $carta-build-module to map the approved Products
design to the web app. Show the API method, path, record ID,
permission, and fields for each page. Identify any missing
contract details before you implement the resource.
```

## Generated client

`apps/web/carta.api.json` points to the OpenAPI 3.1 document. The browser sends requests to `VITE_API_URL`. If type checks pass but a request fails, check that both describe the same API version.

After a contract change, run `pnpm module:sync` to regenerate client metadata, API types, and route types. Fix missing fields in the source schema. Each sync overwrites `apps/web/src/api`.

## Resource definition

The starter's optional Permissions module shares labels and a record ID between the list and detail page.

```ts
import { defineResource } from '@southneuhof/loom'
import { api } from '@/framework/api'
import { permissionRoutes } from '@/framework/routeAccess'
import type { z } from 'zod/v4'

const schema = api.recordSchema('/permissions/detail/{id}')

export const permissionResource = defineResource({
	key: 'permissions',
	identity: (record: z.output<typeof schema>) => record.id,
	fields: {
		permissionCode: { label: 'Code' },
		name: { label: 'Name' },
		description: { label: 'Description' },
	},
	list: {
		...permissionRoutes.list,
		load: api.collection('/permissions/list'),
		columns: ['permissionCode', 'name'],
	},
	detail: {
		...permissionRoutes.detail,
		load: api.record('/permissions/detail/{id}'),
		fields: ['permissionCode', 'name', 'description'],
	},
})
```

`key` names the collection. `identity` returns a stable record ID, even if the user renames the record. The app supplies [routes and permissions](/docs/loom/navigation/) through `permissionRoutes`.

## Client operations

Import `api` from `@/framework/api` in the web app.

| Task | Client operation |
|---|---|
| Load records and pagination data | `api.collection(path)` returns a list loader. |
| Load a record by ID | `api.record(path)` returns a loader that gives `undefined` on HTTP 404. |
| Build a form | `api.bodySchema(method, path)` reads the generated request schema. |
| Send a typed request | `api.call(method, path, options)` unwraps the response data. |
| Bind a write to a command | `api.mutate(method, path)` returns a function that takes request options. |
| Fetch a file | `api.download(path, options)` returns a blob. |

## Refresh after edits

Open a record in the [list](/docs/loom/views/) and compare its ID with the detail request. Edit a field and return to the list. If another resource shows stale data, check its cache key and the write's `invalidates` list.

See the [HTTP protocol](/docs/http/) for response formats and the [Loom API](/docs/reference/loom/) for exports.
