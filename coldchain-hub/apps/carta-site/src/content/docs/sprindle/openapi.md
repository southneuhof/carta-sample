---
title: OpenAPI
description: Generate web types from OpenAPI 3.1 and connect the browser to the right server.
---

Carta generates web types from an OpenAPI 3.1 document. The generator reads the source in `apps/web/carta.api.json`. The browser calls `VITE_API_URL`. If a page compiles but calls the wrong API, compare those settings.

## Sync changes

For a route or schema change without a database migration, give your agent this task.

```text
Use $carta-build-module to sync the changed API contract.
Show the operation before and after the change, including its
permission, input, and public response. Check the web callers.
Report which contract source and runtime URL the project uses.
```

Run `pnpm module:sync` from the project root.

1. The API generates the route manifest and writes `apps/api/.carta/openapi.json`. The running API also serves `GET /openapi.json`.
2. The web generator reads `apps/web/carta.api.json`. Its default source is `../api/.carta/openapi.json`, relative to `apps/web`.
3. The generator writes request and response types to `apps/web/src/api/schema.d.ts` and permissions and runtime schemas to `apps/web/src/api/meta.ts`. The `routes:generate` command creates route types.

Edit the source schema and run the sync again. Each sync overwrites generated files. For stored data changes, [check the migration](/docs/sprindle/overview/#migration-review) first.

## Permission lookup

After the sync, check the Roles list permission from the starter project root.

```sh
node -p "require('./apps/api/.carta/openapi.json').paths['/roles/list'].get['x-permission']"
```

Expect `list-roles`. The web app calls `permission('GET', '/roles/list')` in `apps/web/src/framework/routeAccess.ts`. If the permission is missing, check the route metadata and contract source.

## Other backends

The web client works with any server that follows the [Carta HTTP protocol](/docs/http/). Before switching servers, have the agent compare the new contract with the operations your pages call.

1. Publish the server's OpenAPI 3.1 JSON document with all external references bundled.
2. Set `source` in `apps/web/carta.api.json` to the document's path or URL.
3. Set `VITE_API_URL` in `apps/web/.env` to the server's base URL, such as `http://localhost:8080`. Restart the web dev server.
4. Run `pnpm --filter @southneuhof/framework-web api:sync` to generate the client using that contract. Update resource paths and permission lookups if they changed.

```json
{ "source": "http://localhost:8080/openapi.json" }
```

If the generator still reads the old document, check `CARTA_OPENAPI_SOURCE`. It overrides the file setting.

## Browser checks

Verify sign-in, `GET /me`, a protected list, and sign-out. Inspect the request origin and response body. If the web app and API have different origins, the server must allow the web origin and credentials. Adapt the sign-in pages if the server uses a different session flow.
