# Carta Web

Carta template admin: dashboard plus settings users/roles/permissions.
Run `pnpm setup:local` from the repository root, then edit `apps/web/.env`.
Check readiness with `pnpm module:preflight -- --needs web,browser`.
Change `WEB_PORT` and `VITE_API_URL` only in `apps/web/.env`; the sample values
in `.env.example` are templates. The API port and URLs live in `apps/api/.env`.

The current web and resource architecture is documented in
[`docs/architecture/web-application-architecture.md`](../../docs/architecture/web-application-architecture.md).
The approved Loom resource contract is in
[`docs/resource_system_overhaul/ARCHITECTURE.md`](../../docs/resource_system_overhaul/ARCHITECTURE.md).
Declare shared `fields` and operations in one `defineResource` object.
Pass the object to the view with `:resource`.

## Tech Stack

- Vue 3 (`script setup`, async components)
- Vite
- TypeScript
- Vue Router (HTML5 history)
- Pinia
- Tailwind CSS + PostCSS
- Vitest + Vue Test Utils
- Oxlint + ESLint fallback + Oxfmt

## Static hosting

The app is fully static and client-side, but it uses HTML5 history, so the host
must serve `index.html` for any unknown path (SPA fallback). Vite's dev server
and `vite preview` do this by default; on other hosts configure the equivalent
rewrite (for example `try_files $uri /index.html;` on nginx).

## Requirements

- Node.js 24+
- pnpm at the monorepo root

## Getting Started

From the monorepo root:

```sh
pnpm dev
```

Or run the web app directly from `apps/web` with the package scripts defined in this package.

## Available Scripts

- `dev` - start Vite dev server
- `build` - sync the API contract, run the type check, and build for production
- `build-only` - sync the API contract and build the Vite bundle
- `preview` - preview production build with the port from `apps/web/.env`
- `test` - sync the API contract and run unit tests with Vitest
- `test:unit` - same as `test`
- `api:sync` - generate client types and runtime schemas from OpenAPI
- `type-check` - sync the API contract, generate file-route types, and run `vue-tsc`
- `lint` - run Oxlint, the ESLint fallback, and Oxfmt
- `format:check` - check formatting with Oxfmt

## API contract

Set `source` in `carta.api.json` to an OpenAPI 3.1 JSON document. Use a path
relative to `apps/web` or an HTTP(S) URL. Set `CARTA_OPENAPI_SOURCE` to override
it for a command. The default source is `../api/.carta/openapi.json`. The sync
command builds the default contract if the API package is present and the file
is missing. Vite reads the contract at startup and watches local sources in
development. Remote sources refresh when a command starts. See the
[Carta HTTP wire protocol](../../docs/architecture/carta-wire-protocol.md) to
pair this app with a different backend.

## Environment Variables

- `VITE_API_URL`: API base URL for browser requests
- `WEB_PORT`: local Vite dev/preview port

## Module checks

Run the affected API or web tests, type checks, lint, and the module source
checker. Run browser parity when a change affects browser-rendered component
contracts. The repository architecture document lists the current verification
commands.
