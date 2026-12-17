# Carta HTTP wire protocol

Publish an OpenAPI 3.1 JSON document for the HTTP boundary.

## Requests and responses

| Collection query | Value |
|---|---|
| `page` | Integer from 1. Sprindle default: 1. |
| `pageSize` | Integer from 1 through 200. Sprindle default: 10. |
| `search` | Optional search text. |
| `sort` | Optional key from the operation's declared sort keys. |
| `order` | `asc` or `desc`. Sprindle default: `asc`. |

Declare extra filters in OpenAPI.

| Result | JSON body |
|---|---|
| Collection | `{ data, meta }` with array `data` and integer `meta.page`, `meta.pageSize`, and `meta.total`. Apply access and filters to the total before paging. |
| Read, create, update | `{ data }` with the public record. |
| Delete | `{ ok: true }` |
| Error | `{ error, message?, issues?, details? }` |

Use an HTTP error status and stable string `error`. Use readable `message` and structured `details`. Issue entries are `{ path, message, code? }`. Paths contain field names and array indexes.

## Identity and access

`GET /me` returns `{ data: { userId, user, roleCodes, permissions } }` or HTTP 401 for an invalid or missing session.
Declare protected operation codes as `x-permission`. The web app uses them with `permissions`. Enforce operation and record access on the server.

## Sync the web client

1. Build paths, methods, and schemas with `pnpm --filter @southneuhof/api contract:build`, or publish the equivalent from another backend. Sprindle writes `apps/api/.carta/openapi.json` and serves `/openapi.json`.
2. Set `source` in [carta.api.json](../../apps/web/carta.api.json) to a path relative to `apps/web` or an HTTP(S) URL. Set `VITE_API_URL` to the runtime base URL.
3. Support the app's sign-in, sign-out, and cookies or adapt its auth screens. Allow the web origin and credentials when origins differ.
4. Run `pnpm --filter @southneuhof/framework-web api:sync` to generate paths, types, schemas, and permissions. Update resource paths if they changed.
