---
title: Lists and filters
description: Keep the search, filters, and page number when a buyer returns to a product list.
---
A buyer filters the catalog, opens a product, then goes back to compare prices. Keep the page number and filters in the URL so the buyer can return to the same results.

```text
Use $carta-build-module to connect the Products list
and detail page to the approved resource. Keep search, filters,
and the current page when I return with browser Back.
Show me the results for an empty catalog, a search with
no matches, and a request that fails.
```

## List and detail views

The [resource](/docs/loom/resources/) defines `list.load`, `list.columns`, `detail.load`, and `detail.fields`. Each route renders a view. The starter's Permissions list passes a resource and title to `ListView`.

```vue
<script setup lang="ts">
import { ListView } from '@southneuhof/loom'
import { permissionResource } from './permissions.resource'
</script>

<template>
	<ListView :resource="permissionResource" title="Permissions" />
</template>
```

Pass the current route ID to `DetailView`. Keep it reactive if users can switch records on the same page. Group fields with `sections` and add actions in the `#controls` slot.

## Category filter

The example assumes the API accepts `paper` and `ink` for `category`. Verify that the server filters before it counts and pages records. Add `category` to the resource's `list.querySchema`.

```ts
import type { ListFilters } from '@southneuhof/loom'
import { collectionQueryFields } from '@/framework/api'
import { z } from 'zod/v4'

const category = z.enum(['paper', 'ink'])
const querySchema = z.object({
	...collectionQueryFields,
	category: category.optional(),
})
const schema = z.strictObject({ category: category.nullish() })
	.transform(({ category }) => ({ category: category ?? undefined }))

const filters: ListFilters<z.output<typeof querySchema>, z.input<typeof schema>> = {
	schema,
	fields: {
		category: {
			label: 'Category',
			renderer: 'select',
			props: {
				data: [
					{ id: 'paper', name: 'Paper' },
					{ id: 'ink', name: 'Ink' },
				],
			},
		},
	},
	defaults: {},
	queryKeys: ['category'],
	toDraft(query) {
		const result = category.safeParse(query.category)
		return result.success ? { category: result.data } : {}
	},
}
```

Pass `:filters="filters"` to `ListView`. By default, the view stores filters in the URL. `toDraft` parses URL values. List every key the filter sets or clears in `queryKeys`. Loom manages `page`.

Secondary filters open in a popover. For a filter people use often, add its key to `inlineKeys` and render the control in `#inline-filters`. Both controls share the same draft.

## Saved filters

1. Search for a word that matches products in both categories.
2. Select **Paper**. Check that the rows and total include only paper products.
3. Open a product, go **Back**, and reload. Check that the list keeps the category and search text.
4. Clear the category. Confirm the search now finds products in both categories.

## Other layouts

For a card grid, render the records and their `rowActions` in `#collection`. For a hierarchy, use `tree` with nested records and a stable row key. See [navigation](/docs/loom/navigation/) for custom pages and [exports](/docs/loom/exports/) for reports.
