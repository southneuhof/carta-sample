---
title: Module design
description: Draft and approve the rules for a stock count.
---

Ana counts 12 notebooks. Ben counts 10 at the same store. Can Ben replace Ana's count? Decide which counts to keep and who can change them before your agent builds the module.

## Products and store access

If you built [Products](/docs/products/), use that catalog. Ask the agent how the app identifies products and assigns clerks to stores.

```text
Use $carta-design to survey this checkout for a stock count
workflow. Find how we identify a product, a store, and the stores
a clerk may access. Cite the files and flag anything missing.
Separate what you observed from what you inferred.
Return findings only. Do not edit files or query a live database.
```

The catalog identifies products. If the agent finds no store assignments, decide how the app will determine which stores a clerk can access.

## First draft

Describe what a clerk can do, what the app must reject, and which records must stay unchanged.

```text
Use $carta-design to draft plans/stock-counts/design.md.
Clerks can count products at their assigned stores. Save the product,
store, business date, quantity, and the clerk who submitted the count.
Zero is a valid quantity. Reject negative quantities.
Never change inventory balances or create purchase orders.
Flag choices that affect the records we keep or who can edit them.
Recommend an option for each choice. Stop after the draft.
```

Check `plans/stock-counts/design.md` against the [design template](https://github.com/southneuhof/carta/blob/main/.agents/skills/carta-design/assets/design-template.md). A new design starts with `Design: Draft` and `Implementation: Not started`.

## Duplicate counts

If your team needs to preserve the first count, give the agent Ana and Ben's example.

```text
At the same store, Ana records 12 for A-100. Ben submits 10 for
the same product and business date. Keep Ana's count and reject
Ben's submission. Show Ben the saved count. Exclude corrections
from this release. Revise the draft and show the affected rules.
```

Check the revised workflow against these cases.

| Trigger | Result and effects | Next step |
| --- | --- | --- |
| A clerk submits the first count at an assigned store. | Save the count with the signed-in clerk's identity. | Show the saved count. |
| A clerk submits another count for the same store, product, and date. | Reject the duplicate and preserve the first count. | Show the saved count to the authorized clerk. |
| A clerk submits a count for an unassigned store. | Deny access and leave all counts unchanged. | Let the clerk select an assigned store. |

Two clerks may submit at the same time. Ask how the API will keep only the first count. Record the rule in the design and leave the implementation details to the agent.

## Approval

Settle any questions about access, business dates, and ownership. Name the file you approve.

```text
I approve plans/stock-counts/design.md.
Use $carta-build-module to implement the approved design.
Show that a duplicate cannot replace the saved count and that
an unassigned clerk cannot write to the store.
```

The agent sets `Design: Approved` and marks implementation `In progress` when it starts work. [Verify the module](/docs/workflow/verify/) against the approved rules.
