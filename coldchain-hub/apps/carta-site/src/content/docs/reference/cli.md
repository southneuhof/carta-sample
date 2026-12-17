---
title: Commands
description: Set up Carta, select databases, sync the client, and run checks.
---
Run commands at the project root. Ask your agent to identify the target databases before migrations or seeds. Keep credentials in local files.

## Project setup

| Command | Effect |
|---|---|
| `npx --yes create-carta-app@latest my-app` | Create a new project. Add `--remote <private-repo-url>` to set its remote. |
| `pnpm install` | Install dependencies for an existing checkout. Use the pnpm version in the root `package.json`. |
| `pnpm setup:local` | Create missing local files from templates. Existing settings stay in place. |
| `pnpm module:preflight -- --needs api,web,test,browser` | Check local services, test targets, and the browser. Add `,storage` for file workflows. |
| `pnpm --filter @southneuhof/api db:migrate` | Apply migrations to the development database. |
| `pnpm --filter @southneuhof/api db:seed` | Apply the starter seed, including the initial administrator. |
| `pnpm dev` | Start the API and web app. Use `pnpm dev:api` or `pnpm dev:web` to start one service. |

## Local files

| File | Settings |
|---|---|
| `apps/api/.env` | Set `DATABASE_URL`, `API_PORT`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `APP_ORIGIN`. Set `CARTA_ADMIN_EMAIL` and `CARTA_ADMIN_PASSWORD` before seeding. |
| `apps/web/.env` | Set `WEB_PORT` and point `VITE_API_URL` at the API address the browser can reach. |
| `apps/api/.env.test` | Use a separate disposable database. Set `DATABASE_URL`, `CARTA_DATABASE_PURPOSE`, and `CARTA_TEST_DATABASE_NAME` as the template specifies. |
| `apps/api/.env.e2e` | Set a separate browser test database, purpose, `CARTA_E2E_DATABASE_NAME`, and isolated `S3_BUCKET`. |

For uploads, set `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, and `S3_SECRET_KEY` in the API environment. The browser test suite can clear its storage bucket and reset its database. Never point those settings at shared data.

If sign-in fails, compare the browser origin with `APP_ORIGIN`. Check the host and port in `VITE_API_URL`. Client generation does not test that URL.

## Module sync

Each command rebuilds OpenAPI and refreshes the web API and route types. Choose the command by its effect on the database.

| Command | Database effect |
|---|---|
| `pnpm module:sync` | None. Use for a contract change alone. |
| `pnpm module:sync --db` | Apply existing migrations and seeds to development and test databases. |
| `pnpm module:sync --generate products` | Generate a migration named products, then apply migrations and seeds to both databases. |

For another backend, see [OpenAPI](/docs/sprindle/openapi/).

## Verification

| Command | When to use it |
|---|---|
| `pnpm verify:module --scope api --fast` | Check backend edits during development. Use `--api-test <path>` to select a test. |
| `pnpm verify:module --scope web --fast` | Check web edits. Add `--web-test <path>` to include a specific web test. |
| `pnpm verify:module` | Run the final code checks. Logs go to `.local/verification/verify-module/`. |
| `pnpm verify:ui --config .local/login.json` | Capture selected browser states with a [local configuration](/docs/workflow/verify/#browser-captures). |
| `pnpm catalog:check` | Compare the checked-in Sprindle and Loom catalogs with public exports. |

Run checks that share a database one at a time. See [Package updates](/docs/workflow/update/) for package pulls and project patches.
