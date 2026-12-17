# Carta module context

| Term | Meaning |
|---|---|
| Module | One application responsibility and the implementation that owns it. |
| Table | A module-owned Drizzle definition of storage, constraints, defaults, indexes, and foreign keys. |
| Schema | An executable parser or converter at one boundary. A module's `schema.ts` owns table-derived and operation schemas. |
| Entity | Sprindle configuration that binds a table, its create, update, and select schemas, and persistence behavior. |
| Resource | A Loom declaration of record identity, shared fields, and operations. |
| Operation | One application read or write action. |
| Route | The HTTP method and URL for an operation. |
| Scope | Inherited request context, access, entity, and hooks for a route subtree. |
| Wire Protocol | The [Carta HTTP contract](docs/architecture/carta-wire-protocol.md) between the web app and API. OpenAPI 3.1 supplies client types and permissions. |
| Workflow | A business process or sequence of operations. |
| Contract | An agreement at a boundary. Schemas describe its values. |
| Department | An organizational unit with a unique code, cost center, annual budget, and optional manager. |
| Committed Spend | The sum of `totalAmountCents` on purchase requests in `submitted` or `approved` status for a department. |
| Actual Spend | The sum of `amountCents` on vendor bills in `posted` or `paid` status for a department. |
| Vendor | A supplier categorized by spend type with payment terms in days and billing contact details. |
| Purchase Request | A requisition with itemized line items that transitions through `draft`, `submitted`, `approved`, `rejected`, and `billed`. |
| High-Value Threshold | Requests above \$5,000.00 (500,000 cents) require the `approve-high-value-requests` permission to approve. |
| Vendor Bill | An accounts-payable invoice that transitions through `draft`, `posted`, and `paid`. Posting locks edits and deletes. |
