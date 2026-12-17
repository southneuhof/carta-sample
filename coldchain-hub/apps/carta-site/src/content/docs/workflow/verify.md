---
title: Verification
description: Check saved records, test results, and browser captures against the approved design.
---

In [Products](/docs/products/), a duplicate SKU must leave the original product unchanged. A screenshot shows the error. Read the product again to check what the API saved.

## Evidence for each rule

```text
Use $carta-verify to review the Products changes against
plans/products/design.md. For each rule, give the observed result
and point to the check or capture that supports it.
Identify any migration, seed, or environment changes.
List failed, skipped, and unverified cases separately.
Use isolated local data. Keep credentials out of the report.
```

| Question | Evidence to inspect |
| --- | --- |
| Does the editor see which field needs attention? | A browser capture after the failed submission. |
| Does `a-100` conflict with `A-100`? | An API test against PostgreSQL. Check that a different SKU succeeds and the original record stays unchanged. |
| Can a viewer change a product through the API? | A rejected write with otherwise valid data. A fresh read must show no change. |
| Can the client read the new field? | The generated OpenAPI contract, synchronized web types, and the affected page. |

Reuse checks that cover the rule. Ask the agent to use `$carta-verify` before changing tests. For a bug fix, ask which failure it reproduced.

## Module report

The agent can run focused checks while it edits. After the last change, run the full check at the project root.

```sh
pnpm module:preflight -- --needs api,web,test
pnpm verify:module
```

The default run builds the API, tests and lints the API and web app, checks web types, and checks the project architecture. Read the first failed step's log in `.local/verification/verify-module/`. If the API build fails, API tests may never start.

## Browser captures

Capture the route and state you changed. This configuration captures the starter's public sign-in page at two widths without credentials.

```json
{
	"startServers": true,
	"viewports": ["desktop", "mobile"],
	"routes": [
		{
			"name": "login",
			"path": "/auth/login",
			"auth": false,
			"selector": "form"
		}
	]
}
```

Save this file as `.local/login.json`. After the module checks finish, run the capture.

```sh
pnpm verify:ui --config .local/login.json
```

For a protected route, remove `auth: false` and put a local test account in `login`. When the command starts the API, it uses `apps/api/.env` even in preview mode. Check the database target before any write. Use an isolated database for actions that change data.

Check each route, viewport, and result in `.local/verification/verify-ui/report.json`. Open the PNG files or `contact-sheet.png` for multiple captures. If the rule depends on a sequence of edits, ask the agent to perform those edits and check the saved record.

## Missing evidence

| Symptom | Next step |
| --- | --- |
| Preflight cannot connect to the test database. | Check the isolated database in `apps/api/.env.test` and confirm that it exists. Keep local development data intact. |
| A migration conflicts with existing tables. | Stop writes. Compare the target and migration history before deciding how to reconcile them. |
| A protected page redirects to sign-in. | Check the account, API origin, and access settings for the selected route. |
| A capture times out before the page is ready. | Check the local server logs and the selector first. Set the route's `waitTimeout` in milliseconds if the correct element needs longer. |

Rerun the [affected checks](/docs/reference/cli/) after a fix. Keep the implementation open until the code and browser checks pass.
