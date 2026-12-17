---
title: About
description: Loom connects Vue lists, detail pages, and forms to your API.
---

Loom is Carta's framework for building Vue pages. Define a product's fields once, then use them in a list, a detail page, and an edit form.

## Resources and views

A resource identifies a record and defines its fields and operations. In the [product catalog](/docs/products/), each product has a name and a stock keeping unit (SKU). Its ID stays the same when an editor renames it.

A view uses the resource to display or edit records. Your app decides which URL opens each view.

| View | The resource supplies |
| --- | --- |
| List | Columns and a function that loads matching products |
| Detail | Fields and a function that loads one product by ID |
| Edit form | Editable fields, validation rules, and a function that saves changes |

## Saving a draft

An editor changes a product's SKU to `A-100`. The form holds the new value in a draft. The saved record still has its original code.

When the editor selects **Save**, the form checks the draft and passes the parsed values to the update operation. The starter calls the API through a client with types generated from OpenAPI.

The server decides whether to accept the change. If `A-100` already exists, the [Sprindle API](/docs/sprindle/) can return an error for `sku`. Loom can show that error beside the field.

## Loom and Loom M3

Loom defines which fields a form shows and how it loads and saves records. [Loom M3](https://loom-m3.southneuhof.tech/) supplies the controls, such as the text field for the SKU.

## Shared labels

Before changing a label, check which pages use it.

```text
Use $carta-build-module to trace the SKU field in Products.
Show where the list displays it, where the form edits it, and
how an API error reaches that field. If I change the label to
"Product code", which pages will pick up the change?
Show me the files first. Make no edits.
```

See [Resources](/docs/loom/resources/) for an example from the starter.
