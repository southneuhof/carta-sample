---
title: Lookups and child rows
description: Select products and save an order with its line items.
---
An order line refers to a product in the catalog. The order owns the line and its quantity. When you delete the line, keep the product.

```text
Use $carta-design to draft an Orders module that
uses the existing Products catalog. Select products by name
and SKU. Require a positive whole quantity for every line.
Save the order and its lines together. If a line fails,
keep the draft and show the error on that line.
Describe what happens if a product becomes unavailable
before save. Stop for review.
```

Decide whether an existing order can keep an unavailable product. Once you approve the rule, ask `$carta-build-module` to implement it with `$carta-forms`.

## Product lookup

For a short, fixed list, use `select` with `props.data`. For a searchable catalog, use `lookup`. Its source loads records the user can access as they search or change pages.

| Lookup option | Purpose |
|---|---|
| `source.key` and `source.operation` | Identify the catalog and the selection operation for caching. |
| `source.scope` | Include values that change the choices, such as the warehouse ID. |
| `source.load` | Load the matching page and its metadata. |
| `table.columns` | Show SKU and name so the editor can distinguish similar products. |
| `pick` and `view` | Use `id` for the saved key and `name` for the visible selection. |
| `loadDetail` | Look up a saved ID even when the current page omits the product. |

A single lookup writes the selected ID. With `multi: true`, it writes records. If the API expects IDs, convert the records when the schema parses the draft. Check availability and access again on the server.

## Order lines

Use Loom's `table` renderer for the `lines` array. This inline example uses `productLookup` with the options above. Each new row starts with no product and a quantity of one.

```ts
const linesInput = {
	renderer: 'table',
	props: {
		mode: 'inline',
		createRow: () => ({ productId: null, quantity: 1 }),
		fields: {
			productId: {
				label: 'Product',
				renderer: 'lookup',
				props: productLookup,
			},
			quantity: { label: 'Quantity', renderer: 'number' },
		},
	},
} as const
```

The [parent form](/docs/loom/forms/) validates the array and submits the order. An error at `['lines', 1, 'quantity']` points to the quantity in the second row.

For a larger editor, use dialog mode with `table`, a row `form`, and `toDraft`. Omit the row's submit operation. The dialog updates the parent draft.

## Order checks

1. Choose a product from the second page of results. Save the order and reopen it. Check that the product label appears without another search.
2. Add a second line with a quantity of zero. Check that the error points to the second quantity. Correct it and save.
3. Make one line fail on the server. Read the order again to confirm the server saved no partial changes.
4. Change a product's availability between selection and save. Compare the result with the rule you approved.
