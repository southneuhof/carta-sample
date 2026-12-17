---
title: Access control
description: Check who can call an operation and which records they can read or change.
---

A buyer can list purchase orders, but only for their own branch. The API must check both the buyer's permission and the branch on each order.

Carta includes a role-based access control template. You can change or replace it.

## Permissions

```text
Use $carta-build-module to review how this project grants access.
Trace one list request and one update through the API and web client.
Separate the session check, operation permission, and record limits.
Which checks would still run if a caller bypassed the page?
Report gaps and cite the files. Do not change the project.
```

The starter puts these checks under `apps/api/src/`.

| Question | Where to look |
| --- | --- |
| Who signed in? | `routes/+scope.ts` reads the session. The scope in `routes/(authenticated)/+scope.ts` requires one. |
| What can this user do? | `authorization.ts` resolves the active user, active role assignments, roles, and permissions. |
| Who can call this operation? | `identity.ts` supplies `requirePermission`. The route chooses the permission code from `authorization/catalog.ts`. |
| What does the web app know? | `routes/(authenticated)/me/+server.ts` returns the current identity and effective permissions. |

For example, `GET /roles/list` calls `requirePermission('list-roles')`. The helper checks the caller and adds `x-permission: list-roles` to the OpenAPI operation. The web app reads that value in `apps/web/src/framework/routeAccess.ts`.

## Record access

Derive the branch from the caller's verified identity. A buyer must not be able to select another branch by changing the request.

For standard operations, a `before` hook can add conditions to `state.where`. On writes that support `state.values`, the PostgreSQL adapter applies those server values after the caller's input.

For a custom `run`, check the queries directly. Match both the record ID and branch on detail, update, and delete. Restrict [list rows and totals](/docs/sprindle/queries/) to the same branch. Set the branch on create from server data.

## Access checks

Use two branches in an isolated database. Have the agent record each response and read the affected records again.

| Request | Expected result |
| --- | --- |
| Signed out, open a protected starter route | HTTP 401 |
| Signed in, missing the required starter permission | HTTP 403 |
| Authorized buyer, list orders | Rows and total cover only the buyer's branch. |
| Authorized buyer, request an order in another branch by ID | The server returns no order data. |
| Authorized editor, change an order in another branch | The server refuses the write. A fresh read shows the original order. |

If you replace the template and keep the web client, preserve the [HTTP contract](/docs/http/) for `GET /me` and protected operations.
