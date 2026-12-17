---
title: Build with an agent
description: Set up Carta and give your coding agent its first module.
---
Describe a task your users need to do. Your agent drafts a module design. Once you approve it, the agent builds the database tables, API, and pages, then runs the checks.

If Carta already runs locally, [build your first module](/docs/products/).

## Create a project

Install Node.js 24 or later, pnpm, Git, and PostgreSQL. Then run this command.

```sh
npx --yes create-carta-app@latest my-app
```

## Local settings

Open `my-app` in your coding agent and send this prompt.

```text
Read AGENTS.md and inspect this Carta project.
Run pnpm setup:local to create any missing local config files.
Check which services I need to run the app and its tests.
Tell me which settings I need to fill in, without printing secrets.
Stop before you migrate or seed any database.
```

Fill in the [local settings](/docs/reference/cli/#local-files). Use separate databases for development, API tests, and browser tests.

| File | Settings |
| --- | --- |
| `apps/api/.env` | Development database and administrator credentials |
| `apps/api/.env.test` | API test database |
| `apps/api/.env.e2e` | Browser test database and storage bucket |
| `apps/web/.env` | Web port and API URL |

## Start the app

Confirm that the database URLs point to the right local databases before you let the agent run migrations.

```text
Check the local API, web, test, and browser prerequisites.
If a check fails, explain what I need to fix.
Otherwise, migrate and seed the local development database,
start Carta, and give me the local sign-in URL.
```

Sign in with the administrator account you configured. For file uploads, have the agent check your S3-compatible storage.

## First module

In [Your first module](/docs/products/), you decide whether `A-100` and `a-100` can identify different products. The agent records your rule with `$carta-design` and implements it with `$carta-build-module` after you approve the design.

For an existing module, see the [development skill](/docs/agents/).
