---
title: About
description: Sprindle handles API requests, checks access, and describes the API in OpenAPI.
---

Sprindle is Carta's API framework. You define routes in files. Hono sends each request to the matching route.

In the [product catalog](/docs/products/), editors can add products and viewers can only read them. The web app hides **Save** from viewers. The API enforces the rule even if a viewer sends a request directly.

## Creating a product

An editor enters a name and the SKU `A-100`, then selects **Save**.

1. The route connects a request to an operation. For example, `POST /products/create` runs the `POST` handler in `products/create/+server.ts`.
2. A scope sets rules for a group of routes. A parent folder's `+scope.ts` can require a session. The create operation also checks whether the caller can add products.
3. A schema defines the fields the caller can send. The editor supplies the name and SKU. The server sets the creation time.
4. An entity connects a database table to its read and write schemas. The create operation uses that entity to save the product.

Your project defines the access rules. You can replace the starter's role-based access control template or write a custom operation.

## Concurrent writes

Two editors submit `A-100` and `a-100` at the same time. The catalog treats the codes as equal, but both requests can pass an availability check before either write finishes.

A unique index on `lower(sku)` lets only one write succeed. The API can return a field error for `sku`. [Loom](/docs/loom/) can then show the message beside the SKU input.

## API contract

Sprindle generates an OpenAPI document from the routes and schemas. Carta uses it to generate types for the web client. The client can check request fields without importing database tables.

To see where your project enforces the rule, ask your agent to trace a write.

```text
Use $carta-build-module to trace a product save in this project.
Where does the API check the editor's access? Which fields can
the request set? What prevents two editors from saving the same
code? Show the relevant files and the response for a duplicate.
Flag anything that exists only in the design. Make no edits.
```

See [entities](/docs/sprindle/overview/) for storage and [routes and scopes](/docs/sprindle/routes/) for request handling.
