---
title: Development skill
description: Use $carta-build-module to build, change, or review a Carta module.
---
Use `$carta-build-module` to build an approved design, fix a bug, or review existing code. The skill tells your agent how to connect database changes to API routes and Vue pages. It also tells the agent which checks to run.

For a [new module](/docs/products/), start with `$carta-design`. You decide the business rules and who can perform each action.

Open the project root so your agent can read `AGENTS.md`. If it cannot find the skill by name, give it `.agents/skills/carta-build-module/SKILL.md`.

## Choosing a task

| Task | Instructions for the agent |
|---|---|
| Review a module | Report findings with file paths. Leave the files unchanged. |
| Design a module | Draft `plans/<module>/design.md` with `$carta-design`. Stop for approval. |
| Build an approved design | Pass the design path to `$carta-build-module`. |
| Fix a bug | Reproduce the failure and restore the approved behavior. |
| Change a rule, stored data, access, or the API | Revise the design and wait for approval before changing code. |

## Supporting skills

The agent checks your local changes and the approved design before it edits files. It selects [supporting skills](/docs/workflow/skills/) for the work.

- `$carta-api` covers tables, routes, permissions, and the OpenAPI contract.
- `$carta-web` and `$carta-forms` cover resources, pages, forms, and navigation.
- `$carta-verify` selects checks for the behavior that changed.

## Verification

Ask which checks ran and what remains unverified. Review migrations and seeds before using a shared database. For an access rule, check the page and the API response. A hidden button alone tells you nothing about whether the server rejects the write.

## Example review

If your project uses the starter's role-based access control template, try this prompt. You can replace the template with your own access rules.

```text
Use $carta-build-module to review the Users list.
Trace the list request from the page to the API.
Which permission does the API require?
Cite the files you inspected. Do not change any files.
```

Compare the answer with the [Users example](/docs/users/). The starter API requires `list-users`. Ask which checks the agent ran and which conclusions it drew from the code.

Your local skill files apply to your checkout. For the latest versions, see [module development](https://github.com/southneuhof/carta/blob/main/.agents/skills/carta-build-module/SKILL.md), [module design](https://github.com/southneuhof/carta/blob/main/.agents/skills/carta-design/SKILL.md), and [verification](https://github.com/southneuhof/carta/blob/main/.agents/skills/carta-verify/SKILL.md).
