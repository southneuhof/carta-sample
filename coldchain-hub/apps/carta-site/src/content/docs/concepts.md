---
title: Architecture
description: Trace a product search through Loom, the HTTP API, and Sprindle.
---
A Carta project includes a TypeScript app, framework packages, and instructions for coding agents. You own the app and its business rules. You can replace the starter's role-based access control template.

[Loom](/docs/loom/) builds the Vue pages. [Sprindle](/docs/sprindle/) handles API requests. Carta generates the web client's request and response types from the API's OpenAPI document.

## Product search

An editor enters `A-100` in the [product catalog](/docs/products/).

1. A Loom list loads products through a resource. The resource defines the record ID, columns, and list operation.
2. The generated client sends the search term to the API.
3. Sprindle checks access. The query limits results to matching products the editor can see, then counts and pages them.
4. Loom displays the records in `data` and uses `meta` for pagination.

If a search finds the product by name but misses its SKU, ask your agent to trace the request.

```text
Trace how Products search handles A-100. Compare the web query,
the OpenAPI contract, and the columns the API searches.
Show the first point where the observed behavior differs from
plans/products/design.md. Cite file paths. Do not edit anything.
```

For a request you can trace in a fresh checkout, see the [Users example](/docs/users/).

## Project files

| Location | Responsibility |
| --- | --- |
| `AGENTS.md`, `.agents/skills/` | Project rules and procedures for agents |
| `CONTEXT.md`, `plans/<module>/design.md` | Shared terms and decisions about one module |
| `apps/api/src/routes/` | API scopes, tables, entities, schemas, and operations |
| `apps/api/src/authorization/` | The starter's permission catalog and access rules |
| `apps/api/.carta/openapi.json` | Generated API contract |
| `apps/web/carta.api.json`, `apps/web/src/api/` | Contract source setting and generated client files |
| `apps/web/src/routes/` | Vue pages, layouts, resources, and form schemas |
| `apps/web/src/framework/`, `apps/web/src/manifest/` | Client adapters, route access, and navigation |
| `packages/` | Reusable framework packages |
| `apps/carta-site/` | This documentation site |

Keep product rules in the module that uses them. For example, the Products module defines the format of its SKU.

## Frameworks

| Guide | Scope |
| --- | --- |
| [Sprindle](/docs/sprindle/) | API routes, data, and access rules |
| [Loom](/docs/loom/) | Vue resources, lists, and forms |
| [Loom M3](https://loom-m3.southneuhof.tech/) | Controls such as date pickers and menus |
| [Spool](/docs/loom/exports/) | Print layouts and Excel workbooks |

To connect another backend, follow the [HTTP protocol](/docs/http/).
