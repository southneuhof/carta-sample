---
title: Forms
description: Pick a form, validate a draft, and handle a failed save.
---
When an editor enters a duplicate SKU in [Products](/docs/products/), keep the name in the form so the editor only has to fix the SKU.

```text
Use $carta-build-module and $carta-forms
for the approved Products create and edit pages.
Show a duplicate SKU error beside the SKU input.
Keep the entered name and let me correct the SKU.
Check that editing a product without changing its SKU works.
```

## Form components

| Task | Loom component |
|---|---|
| Create a record on its own page | `FormView` with `mode="create"` |
| Edit a record by ID | `FormView` with `mode="edit"` and `:id` |
| Change a few values without leaving a page | `DialogForm` keyed by record ID |
| Edit a draft inside an existing layout | `Form` bound to a `defineForm` definition |

Define shared labels and inputs on the [resource](/docs/loom/resources/). Choose editable fields separately for `create` and `update`. Omit read-only fields from both forms.

## Editing a record

The starter's Users template lets editors change a name and status. The `update` operation in `apps/web/src/routes/(authenticated)/settings/users/users.resource.ts` sends those fields in the body and the ID in the path.

```ts
update: {
	...userRoutes.update,
	schema: userUpdateFormSchema,
	fields: ['name', 'statusCode'],
	load: loadDetail,
	toDraft: ({ name, statusCode }) => ({ name, statusCode }),
	submit: (body: z.output<typeof userUpdateFormSchema>, { id }) =>
		api.call('PATCH', '/users/update/{id}', {
			params: { path: { id } },
			body,
		}),
},
```

1. `load` fetches the original record. `toDraft` selects the values the editor can change.
2. The draft uses the schema's input type. Use `api.bodySchema(method, path)` for an API body or a strict Zod object for a custom draft.
3. A transform can trim text or convert a selection to an ID. Check the parsed output that `submit` receives against `ApiBody<Method, Path>`.
4. The API enforces the business rule. For a duplicate SKU, return an issue with `path: ['sku']` if the form uses `sku` as the field key.

## Inputs

Use `text` for SKUs to keep leading zeroes, `number` for quantities, `switch` for booleans, and `date` for date strings. An `initialValue` factory sets a default for each new draft. A loaded value in `initialData` takes precedence.

When one choice makes another field mandatory, pair `required` with a schema check such as `.superRefine()`. Attach the error to the field the user can fix. See [lookups](/docs/loom/relationships/) and [file uploads](/docs/loom/files/).

## Failed saves

If the save succeeds but the page fails to refresh, retry the refresh. If the connection drops before the server confirms the write, read the record before submitting again.
