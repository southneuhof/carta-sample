# Meridian Spend

Meridian Spend is a Procurement, Budgets, and Payables application built on Carta (Hono, Sprindle, Drizzle, Vue, and Loom).

## Domain modules

- **Dashboard**: Permission-gated KPI summary cards, a Chart.js Spend vs. Budget chart by department, a pending approvals queue, and a recent vendor bills queue.
- **Departments**: Department directory with cost centers, annual budgets, computed committed spend, actual spend, remaining budget, footer totals, and routed multi-tab detail (`Overview`, `Purchase Requests`, `Vendor Bills`).
- **Vendors**: Supplier directory with spend categories, payment terms, billed totals, and routed multi-tab detail (`Overview`, `Requests`, `Bills`).
- **Purchase Requests**: Itemized requisitions with server-computed totals, `draft -> submitted -> approved | rejected -> billed` workflows, and a \$5,000.00 approval threshold enforced on the server.
- **Vendor Bills**: Accounts-payable bills with date-range and status filtering, footer totals, formula-safe CSV export, `draft -> posted -> paid` transitions, and immutability locks after posting.

## Demo personas

| Name | Email | Role | Capabilities |
|---|---|---|---|
| Carta Administrator | `admin@example.com` | Administrator | Full access to all modules and settings |
| Alex Rivera | `alex.rivera@meridian.local` | Requester | Read departments/vendors; create, edit, and submit purchase requests |
| Hannah Brooks | `hannah.brooks@meridian.local` | Department Manager | Create and approve requests up to \$5,000.00; read vendor bills |
| Kenji Sato | `kenji.sato@meridian.local` | Finance Controller | Manage departments and vendors; approve high-value requests; convert, post, pay, and export bills |

## Commands

```sh
pnpm --filter @southneuhof/api type-check
pnpm --filter @southneuhof/api lint
pnpm --filter @southneuhof/framework-web type-check
pnpm --filter @southneuhof/framework-web lint
pnpm --filter @southneuhof/framework-web build
pnpm --filter @southneuhof/framework-web build:demo
```
