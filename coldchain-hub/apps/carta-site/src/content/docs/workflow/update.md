---
title: Package updates
description: Update Carta packages without losing local changes.
---

Carta uses Git subtrees to update framework code under `packages/`. These steps require Carta's Git history. Your project controls the apps, root tools, plans, and environment files.

## Package sources

Ask the agent which packages have updates before it changes any files.

```text
Read docs/framework-sync.md, package.json, and scripts/package-repos.mjs.
Run pnpm packages:status. Report the branch and last local commit
for each package, any local changes, and any missing source.
Do not pull or change files yet.
```

The status command reads remote branches without changing your Git remotes. The `last` field shows the most recent local commit that changed each package. Record the project commit and package revisions so you can compare them after the update.

| Package | Source branch |
| --- | --- |
| `packages/loom` | `main` or the remote default |
| `packages/sprindle` | `main` or the remote default |
| `packages/spool` | `carta`. Spool uses `main` for its standalone release. |
| `packages/utilities` | `main` or the remote default |

## Local merge

An update lets the agent merge packages, resolve conflicts, and adapt your app to API changes. Specify the behavior you need to preserve.

```text
Update all Carta framework packages in this project.
Follow docs/framework-sync.md. Protect my local work and keep
the recovery references. Preserve the Products search and our
existing rules for who can edit a product.
Report each package revision before and after the update.
Keep the changes local. Do not push, publish, or deploy.
```

Before the first pull, check for a local backup branch and a clean working tree. The agent saves tracked and untracked changes in a named stash and records its commit ID. It leaves ignored files in place.

`pnpm carta:update` pulls packages, installs dependencies, checks types, then runs tests. If a merge stops, the agent resolves the conflict, finishes the merge, and reruns the command for the remaining packages. Check the report for skipped packages. A missing source branch can cause a skip.

## Restored changes

1. Review migration notes and changes to the packages and your app.
2. If the agent saved a stash, confirm it ran `git stash apply --index <recorded-id>`. Compare the restored changes with the stash. Keep the stash.
3. Check that the agent ran `pnpm install`, `pnpm type-check`, and `pnpm test` again after restoring your work.
4. Review results for the affected packages and routes. If the API changed, check that the agent synced the [web client](/docs/http/).
5. Review `git diff --check`, Git status, the backup branch, the stash ID, and any checks the agent could not run.

If an API change conflicts with a business rule, ask how each option affects your users. The agent can run unrelated checks while you decide.
