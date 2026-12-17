---
title: Exports
description: Export a filtered list, print a report, or download an Excel workbook with Spool.
---
Choose which rows to export. A catalog export may need every match across several pages. A packing list may need only the rows the user selected.

```text
Use $carta-build-module to review the approved
Products export. Include every matching row in the current
sort order. Keep hidden columns out of the report.
Show a print preview and an Excel workbook. Check a product
code with leading zeroes and a filter that spans two pages.
```

## List exports

By default, Loom exports every page of the active query with the visible columns. Users can download an Excel workbook or a landscape PDF.

To disable list exports, set `exports: { list: false }` on the resource or `:export="false"` on `ListView`. Enable detail exports with `exports.detail` or the `export` prop.

Set `exports: productExports` on the resource to name the worksheet and enable detail printing.

```ts
const productExports = {
	list: {
		sheetName: 'Products',
		formats: ['xlsx', 'pdf'],
		orientation: 'landscape',
	},
	detail: { formats: ['pdf'], orientation: 'portrait' },
} as const
```

If the report uses another source, check `sourceGuard` and the server's access rules. For custom downloads, define `exports.list.downloads`. Its `run` function receives the current query and an abort signal.

## Custom reports

For a report outside a resource, add `@southneuhof/spool` to the app's direct dependencies with `workspace:^`. This Vue component takes rows the user can read. Only the report element prints, so the action buttons stay off the page.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from '@southneuhof/loom-m3-vue'
import { usePrint, useXlsx, XlsxCell } from '@southneuhof/spool/vue'

defineProps<{ rows: { sku: string; quantity: number }[] }>()
const report = ref<HTMLElement | null>(null)
const { print, state } = usePrint({ target: report })
const { download, pending } = useXlsx({
	target: report,
	filename: 'packing-list.xlsx',
})
const error = ref('')

async function run(action: () => Promise<void>) {
	error.value = ''
	try {
		await action()
	} catch {
		error.value = 'Could not export the packing list.'
	}
}
</script>

<template>
	<section ref="report">
		<h2>Packing list</h2>
		<table>
			<thead><tr><th>SKU</th><th>Quantity</th></tr></thead>
			<tbody>
				<tr v-for="row in rows" :key="row.sku">
					<XlsxCell :value="row.sku" />
					<XlsxCell :value="row.quantity" number-format="#,##0" />
				</tr>
			</tbody>
		</table>
	</section>
	<Button :disabled="state === 'preparing'" @click="run(print)">Print</Button>
	<Button :disabled="pending" @click="run(download)">Excel</Button>
	<p v-if="error" role="alert">{{ error }}</p>
</template>
```

Spool copies the mounted report and waits for styles, fonts, and images. **Print** opens the browser dialog. If the browser offers **Save as PDF**, you can save a copy there. The app cannot tell whether you saved it.

## Excel output

Open the workbook. Check that `0017` keeps its leading zeroes and that quantities work in a sum. The heading outside the table prints but stays out of Excel. Put the title in a table row to include it in the workbook.

See the [Spool API](/docs/reference/spool/) for worksheet helpers and the [Loom API](/docs/reference/loom/) for export controls.
