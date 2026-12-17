---
title: Skills
description: Choose a Carta skill and check which version your agent uses.
---

Carta stores each skill in `.agents/skills/<name>/SKILL.md`. The description tells the agent when to use it. The file contains the steps and links to any templates.

Open the project root so the agent can read `AGENTS.md`. If it cannot find a skill by name, give it the path.

```text
Read AGENTS.md and .agents/skills/carta-build-module/SKILL.md.
Review the Products module against plans/products/design.md.
Give me findings with file paths. Leave the checkout unchanged.
```

## Modules

The [development skill](/docs/agents/) selects the other skills it needs.

| Skill | Responsibility |
| --- | --- |
| `$carta-design` | Survey existing behavior, draft or revise `plans/<module>/design.md`, define terms in `CONTEXT.md`, or record ADRs in `docs/adr/`. |
| `$carta-build-module` | Implement, extend, or review a module across data, API, and web. |
| `$carta-api` | Define tables, schemas, Sprindle routes, access checks, and transactions in `apps/api`. |
| `$carta-web` | Choose Loom resources, pages, filters, dialogs, and navigation in `apps/web`. |
| `$carta-forms` | Configure form fields, conversions, related records, file inputs, and submission. |
| `$carta-verify` | Choose evidence for changed behavior, gate or audit tests, and check the delivered result. |

For a change that affects both the API and the web app, describe the task once.

```text
Use $carta-build-module to implement the approved Products
design. Follow our project conventions for forms and access.
Show what an editor can save and what a viewer can read.
```

## Maintenance

| Skill | Responsibility |
| --- | --- |
| `$carta-framework-audit` | Assess Sprindle and Loom against the framework quality profile. Use the development skill for application module reviews. |
| `$writing-for-agents` | Edit instructions such as `AGENTS.md` and skill text. |

## Installation and updates

Your agent uses the files in your checkout. Carta's [sync workflow](https://github.com/southneuhof/carta/blob/main/.github/workflows/sync-skills.yml) copies skills to [southneuhof/skills](https://github.com/southneuhof/skills). Your local files stay unchanged.

To install a missing skill, run this command at the project root.

```sh
pnpm skills:add carta-build-module
```

The script runs `npx skills@latest add southneuhof/skills --skill carta-build-module`. Check the installation path and the other skills the file links to.

Review local changes before you run `pnpm skills:update`. It runs `npx skills update` for skills the installer tracks. Check the diff and linked files afterward. [Update framework packages](/docs/workflow/update/) separately.
