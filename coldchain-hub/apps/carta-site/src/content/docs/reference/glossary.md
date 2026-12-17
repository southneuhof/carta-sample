---
title: Glossary
description: Terms for Carta modules, API routes, and Vue pages.
---
When you [design a module](/docs/workflow/design/), record project-specific terms in `CONTEXT.md`.

## Module design

| Term | Meaning | Products example |
|---|---|---|
| Module | The code and rules for one part of the app | The product catalog |
| Workflow | The steps a user takes to complete a task | Find a product, edit its name, and save it |
| Operation | One read or write action | Search for products |
| Contract | The inputs and outputs two parts of the app agree on | A search result contains records and a total |
| Skill | Instructions the agent reads for a specific type of task | `$carta-design` describes how to draft the catalog rules |

## Data and API

| Term | Meaning |
|---|---|
| Table | A Drizzle definition of storage, defaults, constraints, indexes, and relationships |
| Schema | Code that parses or converts values at a boundary |
| Entity | Sprindle configuration that connects a table, schemas, and persistence behavior |
| API route | An HTTP method and path for an operation |
| Scope | Context, access, entity, and hooks that a group of API routes inherits |
| Wire protocol | The [HTTP rules](/docs/http/) for requests and responses |
| OpenAPI | A machine-readable description of operations and their inputs and outputs |

## Web app

| Term | Meaning |
|---|---|
| Resource | A Loom declaration of record identity, shared fields, and operations |
| View | A list, detail, or form that uses a resource |
| Web route | A browser path and the page it opens |
| Adapter | Application code that connects the framework to a service such as storage or access control |
| Draft | Editable form values before submission. In a design file, `Design: Draft` instead means the decisions await approval. |
