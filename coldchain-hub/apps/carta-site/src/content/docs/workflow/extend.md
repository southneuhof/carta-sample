---
title: Module changes
description: Add a status filter to the Users page or fix one that loses the search text.
---

Check the approved design before you ask for a change. If it calls for a status filter and the Users page has none, ask for a fix. Otherwise, describe the new filter for review.

## Current behavior

The [Users example](/docs/users/) uses the starter's optional access control template. If your project uses it, ask the agent to trace the filter.

```text
Use $carta-build-module to review /settings/users.
Can someone filter the list by account status? Compare the page,
the Loom resource, and GET /users/list. Check any existing design.
Report the evidence for each layer. Do not change files.
```

The starter API accepts a status filter. The page displays each user's status but has no filter control.

| File | What to look for |
| --- | --- |
| `apps/api/src/routes/(authenticated)/users/list/+server.ts` | The list declares `statusCode` in `enumFilters` and requires `list-users`. |
| `apps/api/src/routes/(authenticated)/users/schema.ts` | The status codes are `active`, `non_active`, `expired`, and `expiring_soon`. |
| `apps/web/src/routes/(authenticated)/settings/users/users.resource.ts` | The list displays `statusCode`. |
| `apps/web/src/routes/(authenticated)/settings/users/index.route.vue` | The page passes the resource to `ListView` without a filter definition. |

Compare the files in your project with the starter.

## New filter

Ask the agent to revise the module's design or draft one if it's missing.

```text
Use $carta-design to add a status filter to the Users list.
Start with all accounts the signed-in user may see. Allow one
status at a time. Clearing the filter must preserve the search.
Keep existing access rules and use the current API.
Update plans/users/design.md or draft it if absent.
Show the changed decisions and wait for approval.
```

A new rule changes a completed module's status to `Design: Draft` and `Implementation: Needs update`. A wording correction leaves both unchanged.

Review the new rule before you approve the change.

```text
I approve plans/users/design.md. Use $carta-build-module
to implement the filter. Check a search that matches both an
active and an expired account. Show the filtered list and what
happens when you clear the filter. Keep the change in the app.
```

Select a status and check that the list narrows. Clear the filter. Confirm that both accounts reappear and that the caller sees only the records they can access.

## Bug fix

If the design says clearing the filter must preserve the search text, report the steps that lose it.

```text
Use $carta-build-module to fix the Users list.
Search for "Lee", select Expired, then clear the status.
The list now shows everyone. The approved design says the search
must remain "Lee". Reproduce the issue, fix it, and show the
same sequence afterward. Preserve all other list behavior.
```

Keep the current approval for fixes within scope. If the fix requires a new access rule or API contract, review that decision first. Then [verify the change](/docs/workflow/verify/).
