---
title: HTTP protocol
description: Query parameters, response bodies, and access rules for the Carta web client.
---

Carta generates the web client from an OpenAPI 3.1 document. The [starter endpoints](/docs/reference/endpoints/) list the parameters and response codes for each operation.

## Collection queries

| Collection query | Value |
|---|---|
| `page` | Integer starting at 1. Defaults to 1. |
| `pageSize` | Integer from 1 through 200. Defaults to 10. |
| `search` | Optional search text. |
| `sort` | Optional key from the operation's declared sort keys. |
| `order` | `asc` or `desc`. Defaults to `asc`. |

Sprindle supplies these defaults. Declare additional filters in OpenAPI.

## Responses

| Result | JSON body |
|---|---|
| Collection | `{ data, meta }` with array `data` and integer `meta.page`, `meta.pageSize`, and `meta.total`. Apply access and filters to the total before paging. |
| Read, create, update | `{ data }` with the public record. |
| Delete | `{ ok: true }` |
| Error | `{ error, message?, issues?, details? }` |

For errors, return an HTTP error status and a stable string code in `error`. Use `message` for the reader and `details` for structured data. Each entry in `issues` has the shape `{ path, message, code? }`. The path contains field names and array indexes.

## Identity and access

You can replace the starter's role-based access control template. If you keep the starter web client, supply the identity and permissions it expects.

`GET /me` returns `{ data: { userId, user, roleCodes, permissions } }` or HTTP 401 for an invalid or missing session.

Declare each protected operation's permission code in `x-permission`. The web app checks it against `permissions`. The server must enforce access to each operation and record.

## Web client

After an API change, ask your agent to sync the client. The same steps apply when you connect another backend.

1. Build paths, methods, and schemas with `pnpm --filter @southneuhof/api contract:build`, or publish the equivalent from another backend. Sprindle writes `apps/api/.carta/openapi.json` and serves `/openapi.json`.
2. Set `source` in `carta.api.json` to a path relative to `apps/web` or an HTTP(S) URL. Set `VITE_API_URL` to the runtime base URL.
3. Support the app's sign-in, sign-out, and cookies or adapt its auth screens. Allow the web origin and credentials when origins differ.
4. Run `pnpm --filter @southneuhof/framework-web api:sync` to generate paths, types, schemas, and permissions. Update resource paths if they changed.
