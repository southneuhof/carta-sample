# Carta

Carta is a TypeScript workspace for application modules. It includes a Hono
and Drizzle API, a Vue web app, and reusable framework packages. The web app
uses an OpenAPI 3.1 contract and can connect to another backend that implements
the [Carta HTTP wire protocol](docs/architecture/carta-wire-protocol.md).

Read the [Carta docs](https://carta.southneuhof.tech/docs/) to set up your
project with a coding agent and [build your first module](https://carta.southneuhof.tech/docs/products/).

## Quickstart

Install Node.js 24 or newer, Git, and PostgreSQL. Use the pnpm version in
[package.json](package.json). Start S3-compatible storage for asset flows.

Create a project with the Carta history.

```sh
npx --yes create-carta-app@latest my-app
cd my-app
```

Pass `--remote <private-repo-url>` to configure the project remote. In an
existing checkout, run `pnpm install` from the workspace root.

### Configure local services

```sh
pnpm setup:local
```

This command creates missing files from templates. Set the values for your
local services before running preflight.

| File | Settings |
|---|---|
| `apps/api/.env` | API port and origin, database, Better Auth, administrator, storage |
| `apps/web/.env` | Web port and runtime API URL |
| `apps/api/.env.test` | Isolated Vitest database |
| `apps/api/.env.e2e` | Isolated E2E database and storage overrides |

```sh
pnpm module:preflight -- --needs api,web,test,browser,storage
pnpm --filter @southneuhof/api db:migrate
pnpm --filter @southneuhof/api db:seed
pnpm dev
```

The seed uses `CARTA_ADMIN_EMAIL` and `CARTA_ADMIN_PASSWORD`. Open the web
port from `apps/web/.env`. Keep `VITE_API_URL` and the API origin settings
consistent with the local ports.

### Check changes

Run workspace checks from the root.

```sh
pnpm verify:module
pnpm test
pnpm type-check
```

Run browser proof for selected routes with a local configuration.

```sh
pnpm verify:ui --config <path.json>
```

See [module verification](.agents/skills/carta-verify/SKILL.md) for
focused checks, browser configuration, and test database recovery.

## Workspace

| Path | Owner |
|---|---|
| [apps/api](apps/api/README.md) | API routes, schemas, storage, and permissions |
| [apps/web](apps/web/README.md) | Web routes, resources, and application adapters |
| [packages/sprindle](packages/sprindle/README.md) | Backend routes and operations |
| [packages/loom](packages/loom/README.md) | Vue resources, views, and inputs |
| [packages/spool](packages/spool/README.md) | Print and XLSX exports |
| [plans](plans/README.md) | Active module designs |

## Work on a module

- Start with [AGENTS.md](AGENTS.md) and the [Carta glossary](CONTEXT.md).
- Use [API conventions](.agents/skills/carta-api/SKILL.md) for backend work.
- Use [web architecture](docs/architecture/web-application-architecture.md) for OpenAPI clients and resources.
- Use [file routing](docs/architecture/file-routing.md) for navigation and access.
- Use [DESIGN.md](DESIGN.md) for visual rules and [web surfaces](.agents/skills/carta-web/SKILL.md) for component APIs.
- Follow [framework sync](docs/framework-sync.md#update-carta-packages-in-a-project) for upstream updates.
