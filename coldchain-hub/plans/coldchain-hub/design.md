# ColdChain Hub

Design: Approved
Implementation: Current

## Purpose and scope

ColdChain Hub manages cold-storage facility structure, refrigeration assets, maintenance work, compliance temperature logs, public excursion alarms, and scheduled inspections inside the Carta web and API applications.

### Included scope

1. **Storage Zones**: Nested warehouse zone hierarchy with pallet capacity, direct and rolled-up active unit counts, cycle-safe hierarchy edits, and guarded deletion.
2. **Refrigeration Units**: Unit registry with local JSON specification sheet parsing (no cloud storage), sensor tags, lifecycle state transitions, table/card browsing, filtering, and detail summary metrics.
3. **Maintenance Tickets**: Itemized service tickets with server-calculated cent totals, automatic refrigeration unit status synchronization, terminal lockout, and filtered CSV export.
4. **Temperature Readings**: Append-only manual spot-check log with automatic excursion flagging, strictly sequential gap-free per-unit numbering, voiding with reason, and live summary counts.
5. **Excursion Alarms and Triage Desk**: Unauthenticated public alarm submission with immediate tracking reference code, paired with an authenticated split-pane triage desk for dismissal or conversion to draft maintenance tickets.
6. **Inspections**: UTC-window inspection scheduling with double-booking prevention across both inspectors and units, plus an in-place side-sheet detail view.
7. **Access, Navigation, and Sample Data**: `Facility` and `Response` navigation groups beside existing `Settings`, separate read/write/export/triage permissions with full grants on the seeded `administrator` role, and idempotent sample data across all six areas.

### Verified repository baseline

- API routes use Hono, Sprindle, and Drizzle on PostgreSQL (`apps/api/src/routes/`), with root optional identity and authenticated routes under `src/routes/(authenticated)/`.
- `apps/api/src/app.ts` applies `auditStamp` to canonical `create` and `update` routes and exposes `Content-Disposition` in CORS headers.
- `apps/api/src/identity.ts` owns `permissionCatalog` and `requirePermission(code)`; `oxlint` `carta(route-authorization)` requires `requirePermission(...)` on authenticated routes or `authorize: []` on public routes.
- `apps/api/scripts/seed.ts` upserts all `permissionCatalog` entries, grants every catalog permission to the `administrator` role, and seeds the default administrator user.
- Web routes use file-based routing (`apps/web/src/router/file-routing.ts`) with `NavigationModule` groups in `apps/web/src/manifest/index.ts`. Every `kind: 'module'` entry must resolve to `/<name>/<submodule>`.
- Unauthenticated pages under `apps/web/src/routes/(public)/` render inside `public.layout.vue` without requiring a session while still mounting `FrameworkPlugin` for Loom forms.
- Standard CRUD pages use Loom `ListView` (including `:tree`, `:filters`, `#inline-filters`, `#collection`, and `exports.list`), `DetailView`, `FormView`, `DialogForm`, `ConfirmationDialog`, and `Sheet`.

### Explicit exclusions

- Live IoT sensor streaming or automated telemetry ingestion.
- External cloud object storage (S3 or presigned uploads) for refrigeration unit specification files.
- Outbound notification emails (alarm receipts, escalations, or inspection reminders).
- Hard deletion of refrigeration units, maintenance tickets, temperature readings, excursion alarms, or inspections.
- Changes to framework packages (`packages/sprindle`, `packages/loom`, `packages/spool`).

### Operational assumptions and defaults

Review and confirm these standard defaults during design approval:

- **Active refrigeration unit definition**: Units in `online` or `in_service` status count as active for storage zone rollups and zone deletion guards. Units in `retired` status do not count as active.
- **Cold-chain temperature excursion thresholds**: Acceptable manual spot-check temperatures are `-25.0 °C` through `+8.0 °C` inclusive. Readings strictly below `-25.0 °C` or strictly above `+8.0 °C` set `isExcursion = true`.
- **JSON specification file size limit**: Uploaded JSON specification sheets are capped at `256 KB` (`262,144` bytes) of UTF-8 text and must parse to a non-empty JSON object.
- **Alarm conversion permission scope**: `triage-excursion-alarms` authorizes converting a `new` alarm into a `draft` maintenance ticket without requiring `write-maintenance-tickets`. Opening or editing the resulting ticket still requires `write-maintenance-tickets`.
- **Storage zone hierarchy rollups**: Parent subtotals and facility totals sum all zones present in the hierarchy (with inactive zones visually badged `Inactive`) so visible child rows always reconcile with their parent subtotal and facility total.
- **Inspection time window boundary**: Windows are half-open intervals `[startsAt, endsAt)`. Back-to-back bookings (`09:00–10:00` and `10:00–11:00`) do not overlap.

## Requirements

### Functional capabilities

| Capability | Actor and access | Observable result |
|---|---|---|
| Browse storage zone hierarchy and totals | Operations staff (`read-storage-zones`) | Tree table displays nested zones with own pallet capacity, direct active unit count, rolled-up subtotals per parent zone, and a facility-wide total footer. |
| Create, edit, and delete storage zones | Operations staff (`write-storage-zones`) | Staff create and edit zones with optional parent and delete leaf zones after confirmation. Self-parenting, ancestor cycles (including concurrent reparents), and deleting zones with active sub-zones or active units are rejected with HTTP 409. |
| Browse and filter refrigeration units | Facility staff (`read-refrigeration-units`) | List page switches between `Table` and `Cards`, filters inline by status and via popover by storage zone and calibration due date range, and searches by code, model, and sensor tags. |
| Create and edit refrigeration units with JSON spec upload | Technicians (`write-refrigeration-units`) | Technicians create or edit units with unique code, model, active zone, calibration due date, sensor tags, and optional JSON file upload. Server parses valid JSON into `specSummary`, rejects invalid JSON with HTTP 422, and preserves existing `specSummary` when editing without a new file. |
| View unit detail and change lifecycle status | Read: `read-refrigeration-units`; Status write: `write-refrigeration-units` | Detail view shows unit profile, spec summary, sensor tags, open ticket count, total ticket count, and scheduled inspection count. Status changes execute from the detail page; retiring a unit with an open maintenance ticket fails with HTTP 409. |
| Create, edit, and transition maintenance tickets | Read: `read-maintenance-tickets`; Write: `write-maintenance-tickets` | Tickets store unique ticket number, unit, title, status, optional notes, and itemized work/parts lines whose cent totals sum on the server. Opening a ticket sets its unit to `in_service`; completing or cancelling the last open ticket returns the unit to `online`. Completed and cancelled tickets cannot be edited or reopened. |
| Export filtered maintenance tickets as CSV | Accounting (`export-maintenance-tickets`) | Downloads an RFC 4180 CSV file matching the currently active search, filters, and sort order without page truncation. |
| Log and void temperature spot-check readings | Read: `read-temperature-readings`; Write: `write-temperature-readings` | Each new reading on a unit gets a strictly sequential, gap-free `sequenceNumber` starting at `1` (safe under concurrent writes) and an automatic `isExcursion` flag. Readings cannot be deleted; voiding requires a reason and recalculates active reading and active excursion summary counts. |
| Submit public excursion alarm | Unauthenticated floor worker or driver (`authorize: []`) | Public page submits reporter name, email, unit code, severity (`advisory` or `critical`), summary, and optional phone and bay location (required when `critical`). Response immediately displays a generated tracking reference code (`ALM-...`). |
| Triage excursion alarms | Read: `read-excursion-alarms`; Triage: `triage-excursion-alarms` | Split-pane triage desk searches and filters alarms by status and severity, displays full alarm details beside the queue with a default selection, dismisses `new` alarms with confirmation, and converts `new` alarms into linked `draft` maintenance tickets. |
| Schedule, inspect, and close inspections | Read: `read-inspections`; Write: `write-inspections` | Coordinators schedule UTC start/end inspection windows assigning an active inspector to a non-retired unit, view full details in a side sheet without leaving the list, edit or close `scheduled` inspections, and cannot double-book either an inspector or a unit even concurrently. |
| Navigate role-scoped areas and seed sample data | Authenticated users; `administrator` role | Navigation shows `Facility` and `Response` groups beside `Settings`, hiding groups with no granted entries. Idempotent seed populates all permissions, grants all to `administrator`, and loads realistic data across all six areas. |

### Permission catalog

Add the following permission codes to `permissionCatalog` in `apps/api/src/identity.ts`:

| Permission code | Name | Granted operations |
|---|---|---|
| `read-storage-zones` | Read Storage Zones | List and view storage zones and hierarchy rollups. |
| `write-storage-zones` | Write Storage Zones | Create, update, and delete storage zones. |
| `read-refrigeration-units` | Read Refrigeration Units | List and view refrigeration units and summary counts. |
| `write-refrigeration-units` | Write Refrigeration Units | Create, update, and change status of refrigeration units. |
| `read-maintenance-tickets` | Read Maintenance Tickets | List and view maintenance tickets and itemized lines. |
| `write-maintenance-tickets` | Write Maintenance Tickets | Create, update, and transition maintenance tickets. |
| `export-maintenance-tickets` | Export Maintenance Tickets | Export filtered maintenance tickets as CSV. |
| `read-temperature-readings` | Read Temperature Readings | List, view, and summarize temperature readings. |
| `write-temperature-readings` | Write Temperature Readings | Log new temperature readings and void existing readings. |
| `read-excursion-alarms` | Read Excursion Alarms | View and filter incoming excursion alarms on the triage desk. |
| `triage-excursion-alarms` | Triage Excursion Alarms | Dismiss alarms and convert alarms into draft maintenance tickets. |
| `read-inspections` | Read Inspections | List and view scheduled inspections and available inspectors. |
| `write-inspections` | Write Inspections | Create, update, complete, and cancel inspections. |

The seeded `administrator` role receives all existing and ColdChain Hub permissions automatically via `seedAuthorization()`.

### Navigation and web surfaces

| Area | Route path | Route name | Gate permission | Primary Loom surface |
|---|---|---|---|---|
| Facility | `/facility/storage-zones` | `facility-storage-zones` | `read-storage-zones` | `ListView` with `:tree`, `subtreeFooterRows`, and facility `footerRows`; `FormView` for create/edit; `DetailView` for detail. |
| Facility | `/facility/refrigeration-units` | `facility-refrigeration-units` | `read-refrigeration-units` | `ListView` with inline status `ChipGroup`, `Table`/`Cards` `ViewTabs`, `:filters` popover; `FormView` for create/edit; `DetailView` with `DialogForm` status action. |
| Facility | `/facility/temperature-readings` | `facility-temperature-readings` | `read-temperature-readings` | `ListView` with `#above-body` active/excursion summary strip, inline filters, `FormView` create, and `DialogForm` void action in `#row-actions`. |
| Facility | `/facility/inspections` | `facility-inspections` | `read-inspections` | `ListView` with inline status chips, `:filters` popover, `FormView` create/edit, and `Sheet` (`SheetContent`) triggered from row view action for in-place inspection detail and status actions. |
| Response | `/response/maintenance-tickets` | `response-maintenance-tickets` | `read-maintenance-tickets` | `ListView` with inline status chips, `:filters` popover, `exports.list` CSV download (`export-maintenance-tickets`); `FormView` with inline `TableInput` for lines; `DetailView` with itemized lines `Card` and status actions. |
| Response | `/response/alarm-triage` | `response-alarm-triage` | `read-excursion-alarms` | Unboxed `<header>`, `useCollection`, `SearchBox`, standalone `FilterPopover`, and two-pane split workspace (`ListItem` queue beside dominant detail pane, `ConfirmationDialog` dismiss, `DialogForm` convert). |
| Public | `/report-alarm` | `report-alarm` | None (public) | Public `public.layout.vue` shell with Loom `Form` (`defineForm`) and post-submit confirmation `Card` displaying tracking reference code. |

## Data and business rules

All authenticated tables reuse `auditFields` (`createdByUserId`, `updatedByUserId`, `createdAt`, `updatedAt`) from `apps/api/src/routes/(authenticated)/users/schema.ts`. Standard list, detail, create, update, delete, and error envelopes follow `docs/architecture/carta-wire-protocol.md`. All primary keys are UUID `text` columns unless noted.

### 1. Storage Zones (`storage_zones`)

Owner: `apps/api/src/routes/(authenticated)/storage-zones/schema.ts`

- `id`: `text` PK
- `code`: `text` NOT NULL (trimmed uppercase, `1..32` chars, unique index on `code`)
- `name`: `text` NOT NULL (trimmed, `1..160` chars)
- `parentZoneId`: `text` NULLABLE FK → `storage_zones.id` (`onDelete: 'set null'`, indexed)
- `palletCapacity`: `integer` NOT NULL (`>= 0`, CHECK `pallet_capacity >= 0`)
- `active`: `boolean` NOT NULL DEFAULT `true`
- `...auditFields`
- CHECK constraint: `parent_zone_id IS NULL OR parent_zone_id <> id`.

Business rules:

- **Hierarchy write serialization**: Every create, update, and delete on `storage_zones` runs inside a DB transaction holding `pg_advisory_xact_lock(hashtext('coldchain_storage_zones_hierarchy'))`.
- **Cycle prevention**: On create or update with non-null `parentZoneId`, verify the parent exists (HTTP 404/422), is active when newly assigned (HTTP 409 `PARENT_ZONE_INACTIVE`), is not `id` itself, and does not list `id` anywhere in its ancestor chain (recursive CTE walk inside the locked transaction). Reject cycles with HTTP 409 `ZONE_HIERARCHY_CYCLE`.
- **Guarded deletion**: Inside the locked transaction, reject `DELETE` with HTTP 409 `ZONE_HAS_ACTIVE_CHILDREN` if any child zone has `parentZoneId = id AND active = true`, or HTTP 409 `ZONE_HAS_ACTIVE_UNITS` if any refrigeration unit has `storageZoneId = id AND status <> 'retired'`. If only inactive sub-zones or retired units reference the deleted zone, `onDelete: 'set null'` preserves those historical records cleanly.
- **Rollup computation**: `GET /storage-zones/list` returns each matching zone (plus ancestor chains when `search` is active so the tree remains connected) enriched with:
  - `directActiveUnitCount`: count of `refrigeration_units` in that zone with `status <> 'retired'`
  - `rolledUpPalletCapacity`: zone `palletCapacity` plus sum of all descendants' `palletCapacity`
  - `rolledUpActiveUnitCount`: zone `directActiveUnitCount` plus sum of all descendants' `directActiveUnitCount`
  - List `context`: `{ totalPalletCapacity, totalActiveUnitCount }` for the facility-wide footer row.

### 2. Refrigeration Units (`refrigeration_units`)

Owner: `apps/api/src/routes/(authenticated)/refrigeration-units/schema.ts`

- `id`: `text` PK
- `code`: `text` NOT NULL (trimmed uppercase, `1..32` chars, unique index on `code`)
- `modelName`: `text` NOT NULL (trimmed, `1..160` chars)
- `storageZoneId`: `text` NULLABLE FK → `storage_zones.id` (`onDelete: 'set null'`, indexed; required non-null on create and on update for non-retired units)
- `nextCalibrationDueDate`: `date` (`YYYY-MM-DD`) NOT NULL (indexed)
- `sensorTags`: `text[]` NOT NULL DEFAULT `'{}'` (normalized trimmed non-empty deduplicated strings, max 30 tags, each `1..48` chars)
- `specSummary`: `text` NULLABLE (max 2,000 chars)
- `status`: `text` NOT NULL DEFAULT `'online'` (CHECK `status in ('online', 'in_service', 'retired')`, indexed)
- `...auditFields`

Business rules:

- **Local JSON specification upload (no cloud storage)**:
  - Create and update accept optional `specFileContent?: string` (raw UTF-8 text read from Loom `FileInput` with `mode: 'file'`, `accept: ['application/json', '.json']`, `maxSize: 0.25`) alongside optional `specSummary?: string | null`.
  - Server validates `specFileContent` byte length (`<= 262,144` bytes), parses with `JSON.parse`, and requires a non-null, non-array, non-empty JSON object. Invalid syntax, non-object JSON, empty `{}` objects, or oversized payloads fail with HTTP 422 (`issues: [{ path: ['specFileContent'], message }]`).
  - Valid JSON is converted deterministically on the server into a concise readable `specSummary` string (prioritizing common technical fields such as `manufacturer`, `model`, `refrigerant`, `minTempC`, `maxTempC`, `capacityKw`, `voltage`, `compressor`, `defrostType`, followed by remaining scalar fields formatted as `Key: Value` pairs, truncated cleanly to 1,000 characters).
  - On update, when `specFileContent` is omitted and `specSummary` is unchanged/omitted, the existing `specSummary` is preserved. When `specFileContent` is supplied, its parsed summary replaces `specSummary`.
- **Zone assignment validation**: On create or when changing `storageZoneId`, verify the target zone exists and has `active = true` (HTTP 409 `STORAGE_ZONE_INACTIVE` if inactive).
- **Lifecycle status transitions (`POST /refrigeration-units/:id/status`)**:
  - Locks the unit row `FOR UPDATE`.
  - Transitioning to `retired`: checks for any `maintenance_tickets` with `unitId = id AND status = 'open'`. If any exist, rejects with HTTP 409 `UNIT_HAS_OPEN_TICKETS`.
  - Transitioning from `retired` back to `online` or `in_service`: requires a non-null active `storageZoneId` (HTTP 409 `STORAGE_ZONE_REQUIRED` if missing/inactive).
- **Detail enrichment**: `GET /refrigeration-units/detail/:id` returns `storageZoneCode`, `storageZoneName`, `openTicketCount`, `totalTicketCount`, and `scheduledInspectionCount`.
- **List filtering**: Supports `search` (`code`, `modelName`, `sensorTags`), `status`, `storageZoneId`, `calibrationDueFrom`, `calibrationDueTo`, and `sort` (`code`, `modelName`, `status`, `nextCalibrationDueDate`, `createdAt`).

### 3. Maintenance Tickets (`maintenance_tickets` and `maintenance_ticket_lines`)

Owner: `apps/api/src/routes/(authenticated)/maintenance-tickets/schema.ts`

Table `maintenance_tickets`:

- `id`: `text` PK
- `ticketNumber`: `text` NOT NULL (trimmed uppercase, `1..32` chars, unique index on `ticket_number`)
- `unitId`: `text` NOT NULL FK → `refrigeration_units.id` (`onDelete: 'restrict'`, indexed)
- `title`: `text` NOT NULL (trimmed, `1..200` chars)
- `status`: `text` NOT NULL DEFAULT `'draft'` (CHECK `status in ('draft', 'open', 'completed', 'cancelled')`, indexed)
- `notes`: `text` NULLABLE (max 4,000 chars)
- `totalCostCents`: `bigint` (`mode: 'number'`) NOT NULL DEFAULT `0` (CHECK `total_cost_cents >= 0`)
- `sourceAlarmId`: `text` NULLABLE FK → `excursion_alarms.id` (`onDelete: 'set null'`, unique partial index where `source_alarm_id IS NOT NULL`)
- `closedAt`: `timestamp` NULLABLE
- `...auditFields`
- Composite index on `(unit_id, status)`.

Table `maintenance_ticket_lines`:

- `id`: `text` PK
- `ticketId`: `text` NOT NULL FK → `maintenance_tickets.id` (`onDelete: 'cascade'`, indexed)
- `sortOrder`: `integer` NOT NULL DEFAULT `0`
- `description`: `text` NOT NULL (trimmed, `1..240` chars)
- `quantity`: `integer` NOT NULL (CHECK `quantity > 0`, schema bounds `1..100000`)
- `unitPriceCents`: `integer` NOT NULL (CHECK `unit_price_cents >= 0`, schema bounds `0..100000000`)
- `lineTotalCents`: `bigint` (`mode: 'number'`) NOT NULL (CHECK `line_total_cents = quantity::bigint * unit_price_cents::bigint`)
- `...auditFields`

Business rules:

- **Server-calculated totals**: On create and update, the server computes `lineTotalCents = quantity * unitPriceCents` for every line and `totalCostCents = sum(lineTotalCents)`. Client-supplied totals are ignored/disallowed by strict schemas.
- **Allowed lifecycle transitions**:
  - New tickets start in `draft` (default) or `open`. Creating directly in `completed` or `cancelled` fails with HTTP 422.
  - `draft` → `open` or `cancelled`
  - `open` → `completed` or `cancelled`
  - `completed` and `cancelled` are terminal: any edit (`PATCH /maintenance-tickets/update/:id`) or status transition (`POST /maintenance-tickets/:id/status`) fails with HTTP 409 `TICKET_LOCKED`.
  - Any other transition (such as `open` → `draft` or `draft` → `completed`) fails with HTTP 409 `INVALID_TICKET_TRANSITION`.
  - Once a ticket is `open`, changing its `unitId` fails with HTTP 409 `TICKET_UNIT_IMMUTABLE`.
- **Canonical lock ordering and automatic unit synchronization**:
  - Every write affecting ticket status or unit assignment locks the target `refrigeration_units` row `FOR UPDATE` first, then locks the `maintenance_tickets` row `FOR UPDATE` (matching the unit status endpoint lock order to eliminate deadlocks).
  - Entering `open` (on create or `draft` → `open`): rejects if the unit is `retired` (HTTP 409 `UNIT_RETIRED`); otherwise sets the unit's `status = 'in_service'`.
  - Leaving `open` (`open` → `completed` or `cancelled`): sets `closedAt = now()`, counts remaining `maintenance_tickets` with `unitId = ticket.unitId AND status = 'open'` (excluding this ticket), and if `0` while the unit is `in_service`, sets the unit's `status = 'online'`.
- **CSV export (`GET /maintenance-tickets/export`)**:
  - Guarded by `export-maintenance-tickets`.
  - Applies the exact same `search`, `status`, `unitId`, `sort`, and `order` query parameters as `GET /maintenance-tickets/list` across all matching rows.
  - Returns `200 OK`, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="maintenance-tickets.csv"`.
  - Columns: `Ticket Number,Title,Unit Code,Unit Model,Status,Line Count,Total Cost (USD),Total Cost (Cents),Created At,Closed At,Notes`.
  - Applies RFC 4180 quoting and neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) with a leading `'`.

### 4. Temperature Readings (`temperature_readings`)

Owner: `apps/api/src/routes/(authenticated)/temperature-readings/schema.ts`

- `id`: `text` PK
- `unitId`: `text` NOT NULL FK → `refrigeration_units.id` (`onDelete: 'restrict'`, indexed)
- `sequenceNumber`: `integer` NOT NULL (CHECK `sequence_number >= 1`)
- `temperatureC`: `numeric(6, 2)` NOT NULL (schema range `-100.00` to `100.00`)
- `isExcursion`: `boolean` NOT NULL
- `notes`: `text` NULLABLE (max 1,000 chars)
- `recordedAt`: `timestamp` NOT NULL DEFAULT NOW()
- `voidedAt`: `timestamp` NULLABLE
- `voidedByUserId`: `text` NULLABLE FK → `users.id`
- `voidReason`: `text` NULLABLE (max 500 chars)
- `...auditFields`
- Unique index on `(unit_id, sequence_number)`.
- CHECK constraint: `(voided_at IS NULL AND voided_by_user_id IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)`.

Business rules:

- **Gap-free per-unit sequencing**: `POST /temperature-readings/create` runs in a transaction that locks the parent `refrigeration_units` row `FOR UPDATE`, verifies the unit exists (HTTP 404) and is not `retired` (HTTP 409 `UNIT_RETIRED`), computes `COALESCE(MAX(sequence_number), 0) + 1` for that `unitId`, calculates `isExcursion = temperatureC < -25.0 || temperatureC > 8.0`, and inserts the row. Concurrent writes for the same unit serialize on the unit row lock, guaranteeing strictly sequential, gap-free numbering starting at `1`.
- **Immutability and voiding**: No `DELETE` or general `PATCH` route exists. `POST /temperature-readings/:id/void` requires a non-empty trimmed `reason`, locks the reading row `FOR UPDATE`, rejects already-voided readings with HTTP 409 `READING_ALREADY_VOIDED`, and stamps `voidedAt`, `voidedByUserId`, and `voidReason`. The `sequenceNumber` remains intact in the audit trail.
- **Summary counts**: `GET /temperature-readings/list` accepts `search`, `unitId`, `status` (`active | voided`), `excursionOnly` (`true | false`), `sort`, and `order` (default `recordedAt desc`). Its response `context` returns `{ activeReadingCount, activeExcursionCount, voidedReadingCount }` computed over the current `unitId` and `search` scope so voiding a reading immediately updates active and excursion counts accurately.

### 5. Excursion Alarms (`excursion_alarms`)

Owner: `apps/api/src/routes/(authenticated)/excursion-alarms/schema.ts` (table and schemas shared by public submission route under `apps/api/src/routes/public/excursion-alarms/`)

- `id`: `text` PK
- `referenceCode`: `text` NOT NULL UNIQUE (`ALM-` + 6 uppercase non-ambiguous alphanumeric characters `A-HJ-NP-Z2-9`)
- `reporterName`: `text` NOT NULL (trimmed, `1..160` chars)
- `reporterEmail`: `text` NOT NULL (trimmed valid email, max 254 chars)
- `reporterPhone`: `text` NULLABLE (trimmed, max 40 chars)
- `unitCode`: `text` NOT NULL (trimmed uppercase, `1..32` chars)
- `resolvedUnitId`: `text` NULLABLE FK → `refrigeration_units.id` (`onDelete: 'set null'`, indexed)
- `bayLocation`: `text` NULLABLE (trimmed, max 120 chars)
- `severity`: `text` NOT NULL (CHECK `severity in ('advisory', 'critical')`, indexed)
- `summary`: `text` NOT NULL (trimmed, `1..2000` chars)
- `status`: `text` NOT NULL DEFAULT `'new'` (CHECK `status in ('new', 'converted', 'dismissed')`, indexed)
- `triagedByUserId`: `text` NULLABLE FK → `users.id`
- `triagedAt`: `timestamp` NULLABLE
- `dismissReason`: `text` NULLABLE (max 500 chars)
- `convertedTicketId`: `text` NULLABLE FK → `maintenance_tickets.id` (`onDelete: 'set null'`)
- `createdAt`: `timestamp` NOT NULL DEFAULT NOW()
- `updatedAt`: `timestamp` NOT NULL DEFAULT NOW()
- CHECK constraint: `severity <> 'critical' OR (reporter_phone IS NOT NULL AND length(trim(reporter_phone)) > 0 AND bay_location IS NOT NULL AND length(trim(bay_location)) > 0)`.

Business rules:

- **Public submission (`POST /public/excursion-alarms`, `authorize: []`)**:
  - Validates payload with `.superRefine`: when `severity === 'critical'`, requires non-empty `reporterPhone` and `bayLocation` with field-level issues.
  - Attempts an exact uppercase lookup on `refrigeration_units.code` to populate `resolvedUnitId` when matched; never fails or reveals unit existence to unauthenticated callers.
  - Generates a collision-checked `referenceCode` (`ALM-XXXXXX`) and returns HTTP 201 `{ data: { referenceCode, status: 'new', severity, createdAt } }`.
- **Dismissal (`POST /excursion-alarms/:id/dismiss`, `triage-excursion-alarms`)**:
  - Locks the alarm row `FOR UPDATE`. Rejects non-`new` alarms with HTTP 409 `ALARM_ALREADY_TRIAGED`.
  - Sets `status = 'dismissed'`, optional `dismissReason`, `triagedByUserId`, and `triagedAt`.
- **Conversion to draft ticket (`POST /excursion-alarms/:id/convert`, `triage-excursion-alarms`)**:
  - Accepts optional `{ unitId?, title?, notes? }`.
  - Inside a transaction, resolves target unit (`input.unitId ?? alarm.resolvedUnitId`), locks target `refrigeration_units` row `FOR UPDATE` then locks the `excursion_alarms` row `FOR UPDATE`.
  - Rejects if alarm is not `new` (HTTP 409 `ALARM_ALREADY_TRIAGED`), if no unit is resolved or selected (HTTP 422 `UNIT_REQUIRED`), if target unit does not exist (HTTP 404), or if target unit is `retired` (HTTP 409 `UNIT_RETIRED`).
  - Inserts a `draft` row in `maintenance_tickets` with a generated unique `ticketNumber` (`MT-<YYYY>-<6-char>`), `totalCostCents = 0`, `sourceAlarmId = alarm.id`, default title `[Alarm <referenceCode>] <unitCode> (<severity>)`, and notes capturing reporter details, bay location, and alarm summary.
  - Updates alarm `status = 'converted'`, `resolvedUnitId = targetUnit.id`, `convertedTicketId = ticket.id`, `triagedByUserId`, and `triagedAt`.
  - Returns HTTP 201 `{ data: { alarm, ticket } }`. Because the ticket is `draft`, the refrigeration unit status does not change until a technician opens the ticket.

### 6. Inspections (`inspections`)

Owner: `apps/api/src/routes/(authenticated)/inspections/schema.ts`

- `id`: `text` PK
- `unitId`: `text` NOT NULL FK → `refrigeration_units.id` (`onDelete: 'restrict'`, indexed)
- `inspectorUserId`: `text` NOT NULL FK → `users.id` (`onDelete: 'restrict'`, indexed)
- `startsAt`: `timestamp` (`withTimezone: true`, ISO-8601 UTC string) NOT NULL (indexed)
- `endsAt`: `timestamp` (`withTimezone: true`, ISO-8601 UTC string) NOT NULL
- `checklistNotes`: `text` NULLABLE (max 2,000 chars)
- `status`: `text` NOT NULL DEFAULT `'scheduled'` (CHECK `status in ('scheduled', 'completed', 'cancelled')`, indexed)
- `...auditFields`
- CHECK constraint: `ends_at > starts_at`.
- Partial indexes on `(unit_id, starts_at, ends_at) WHERE status = 'scheduled'` and `(inspector_user_id, starts_at, ends_at) WHERE status = 'scheduled'`.

Business rules:

- **UTC timestamps**: Input schemas require explicit timezone offsets (`z.iso.datetime({ offset: true })`) and normalize stored values to UTC. `endsAt` must be strictly greater than `startsAt` (HTTP 422 otherwise).
- **Concurrency-safe double-booking prevention**:
  - Inside `POST /inspections/create` and `PATCH /inspections/update/:id`, acquire row locks in strict canonical order:
    1. Lock involved `refrigeration_units` row(s) `FOR UPDATE` (ordered by `id` ascending on reassignment).
    2. Lock involved `users` row(s) `FOR UPDATE` (ordered by `id` ascending on reassignment).
    3. On update, lock the `inspections` row `FOR UPDATE`.
  - Verify target unit exists and `status <> 'retired'` (HTTP 409 `UNIT_RETIRED`), and target inspector exists and `statusCode === 'active'` (HTTP 409 `INSPECTOR_INACTIVE`).
  - Query `inspections` where `status = 'scheduled'` (and `id <> currentId` on update) and `starts_at < $endsAt AND ends_at > $startsAt`:
    - If any row matches `unit_id = $unitId` → reject with HTTP 409 `UNIT_SCHEDULE_CONFLICT`.
    - If any row matches `inspector_user_id = $inspectorUserId` → reject with HTTP 409 `INSPECTOR_SCHEDULE_CONFLICT`.
- **Lifecycle rules**:
  - New inspections start in `scheduled`.
  - `scheduled` inspections may be edited (rescheduled, reassigned, notes changed) or transitioned via `POST /inspections/:id/status` to `completed` or `cancelled`.
  - `completed` and `cancelled` inspections are terminal; edits or transitions fail with HTTP 409 `INSPECTION_LOCKED`.
- **Inspector lookup endpoint**: `GET /inspections/inspectors` (`read-inspections`) returns active staff (`{ id, name, email }`) so coordinators do not require Settings `list-users` access to schedule or filter inspections.

### API endpoint summary

| Domain | Endpoints | Auth / permission |
|---|---|---|
| Storage Zones | `GET /storage-zones/list`, `GET /storage-zones/detail/:id`, `POST /storage-zones/create`, `PATCH /storage-zones/update/:id`, `DELETE /storage-zones/delete/:id` | `read-storage-zones`, `write-storage-zones` |
| Refrigeration Units | `GET /refrigeration-units/list`, `GET /refrigeration-units/detail/:id`, `POST /refrigeration-units/create`, `PATCH /refrigeration-units/update/:id`, `POST /refrigeration-units/:id/status` | `read-refrigeration-units`, `write-refrigeration-units` |
| Maintenance Tickets | `GET /maintenance-tickets/list`, `GET /maintenance-tickets/detail/:id`, `POST /maintenance-tickets/create`, `PATCH /maintenance-tickets/update/:id`, `POST /maintenance-tickets/:id/status`, `GET /maintenance-tickets/export` | `read-maintenance-tickets`, `write-maintenance-tickets`, `export-maintenance-tickets` |
| Temperature Readings | `GET /temperature-readings/list`, `GET /temperature-readings/detail/:id`, `POST /temperature-readings/create`, `POST /temperature-readings/:id/void` | `read-temperature-readings`, `write-temperature-readings` |
| Excursion Alarms | `POST /public/excursion-alarms` (public), `GET /excursion-alarms/list`, `GET /excursion-alarms/detail/:id`, `POST /excursion-alarms/:id/dismiss`, `POST /excursion-alarms/:id/convert` | `authorize: []`, `read-excursion-alarms`, `triage-excursion-alarms` |
| Inspections | `GET /inspections/list`, `GET /inspections/detail/:id`, `GET /inspections/inspectors`, `POST /inspections/create`, `PATCH /inspections/update/:id`, `POST /inspections/:id/status` | `read-inspections`, `write-inspections` |

### Idempotent sample data (`apps/api/scripts/seed.ts`)

Every seeded record uses a stable natural key (`code`, `ticketNumber`, `(unitId, sequenceNumber)`, `referenceCode`, `email`, or deterministic ID) with `onConflictDoUpdate` / `onConflictDoNothing` so repeated seed runs are idempotent:

- **Users and roles**: Keep seeded `administrator` role (all permissions) and admin user. Seed three active operational users (`maya.chen@coldchain.local`, `diego.ramos@coldchain.local`, `priya.patel@coldchain.local`) and least-privilege roles (`facility_technician`, `compliance_inspector`, `response_coordinator`) for multi-inspector scheduling and RBAC verification.
- **Storage Zones**: 3-level hierarchy rooted at `HQ` ("Northgate Cold Hub") with `BF-NORTH` (`BF-01`, `BF-02`), `CH-SOUTH` (`CH-01`, `CH-02`), and an empty active leaf `QT-EMPTY` ("Quarantine Annex") ready for delete verification.
- **Refrigeration Units**: `RF-101` (`online`, `BF-01`), `RF-102` (`in_service`, `BF-02`, linked to open ticket), `RF-201` (`online`, `CH-01`), `RF-202` (`online`, `CH-02`), and `RF-099` (`retired`, `CH-02`), each with realistic sensor tags and parsed spec summaries.
- **Maintenance Tickets**: `MT-2026-001` (`open` on `RF-102`, 2 itemized lines), `MT-2026-002` (`draft` on `RF-101`, 1 line), `MT-2026-003` (`completed` on `RF-201`, 2 lines), `MT-2026-004` (`cancelled` on `RF-202`, 1 line), and `MT-2026-005` (`draft` on `RF-102`, converted from `ALM-202603`).
- **Temperature Readings**: Sequential readings starting at `1` on `RF-101` (including one voided reading with reason), `RF-102` (including an active excursion), and `RF-201` (including an active excursion).
- **Excursion Alarms**: `ALM-202601` (`critical`, `new`, matched to `RF-201`), `ALM-202602` (`advisory`, `new`, matched to `RF-101`), `ALM-202603` (`critical`, `converted` to `MT-2026-005`), and `ALM-202604` (`advisory`, `dismissed` with reason).
- **Inspections**: Two `scheduled` inspections (one for Maya Chen on `RF-101`, one for Diego Ramos on `RF-201`), one `completed` inspection (Maya Chen on `RF-202`), and one `cancelled` inspection (Diego Ramos on `RF-102`).

## Workflows

### 1. Storage zone hierarchy management

Start state: Authenticated user with `read-storage-zones` (and `write-storage-zones` for edits) on `/facility/storage-zones`.
Goal: Maintain the zone tree while keeping hierarchy acyclic and protecting active sub-zones and units.

| Trigger | Result and effects | Next step |
|---|---|---|
| Open `/facility/storage-zones` | Loads flat zones with direct and rolled-up counts, builds nested tree in `resource.list.load`, renders `subtreeFooterRows` per parent and facility total in `footerRows`. | User expands/collapses, searches, creates, edits, or deletes a zone. |
| Save create or edit with valid `parentZoneId` | Transaction acquires `pg_advisory_xact_lock`, verifies parent is active and ancestor walk has no cycle, persists zone. | Redirects to list; tree and rollups refresh. |
| Save edit placing zone under itself or any descendant (including concurrent cross-reparent) | Locked ancestor walk detects cycle; transaction rolls back and returns HTTP 409 `ZONE_HIERARCHY_CYCLE`. | Form stays open with draft preserved and displays conflict message. |
| Confirm delete on zone with active child zone or active refrigeration unit | Locked guard check detects active child or non-retired unit; returns HTTP 409 `ZONE_HAS_ACTIVE_CHILDREN` or `ZONE_HAS_ACTIVE_UNITS`. | Confirmation dialog closes or displays error; zone remains intact. |
| Confirm delete on zone with no active children and no active units | Transaction deletes zone (`set null` on any inactive child or retired unit reference) and commits. | List refreshes and facility totals recalculate. |

### 2. Refrigeration unit creation, spec upload, and retirement

Start state: Technician with `write-refrigeration-units` on `/facility/refrigeration-units`.
Goal: Register or update a unit with manufacturer JSON specifications and manage its lifecycle status from the detail page.

| Trigger | Result and effects | Next step |
|---|---|---|
| Submit create or edit with valid `.json` file | Client reads file text via `FileInput mode="file"` and submits `specFileContent`. Server parses JSON object, generates concise `specSummary`, and saves unit. | Navigates to detail/list; `storage-zones` and `refrigeration-units` invalidate. |
| Submit create or edit with malformed, empty, or oversized JSON file | Server rejects payload with HTTP 422 validation issue on `specFileContent`; no record write occurs. | Form retains all entered fields and highlights the file input error. |
| Submit edit without uploading a new JSON file | Server omits spec regeneration and preserves existing `specSummary`. | Unit updates cleanly; detail view displays existing summary. |
| Change status to `retired` on detail page while unit has an open maintenance ticket | Transaction locks unit row `FOR UPDATE`, finds open ticket, returns HTTP 409 `UNIT_HAS_OPEN_TICKETS`. | `DialogForm` displays error; unit remains in current status. |
| Change status to `retired` when unit has zero open tickets | Transaction locks unit row `FOR UPDATE`, updates `status = 'retired'`, commits. | Detail view refreshes and invalidates `refrigeration-units` and `storage-zones`. |

### 3. Maintenance ticket lifecycle and CSV export

Start state: Technician (`write-maintenance-tickets`) or accounting user (`export-maintenance-tickets`) on `/response/maintenance-tickets`.
Goal: Track itemized repair work, keep refrigeration unit availability synchronized, lock finished tickets, and export filtered records.

| Trigger | Result and effects | Next step |
|---|---|---|
| Create or edit `draft` / `open` ticket with itemized lines | Server validates line quantities and cent prices, computes every `lineTotalCents` and `totalCostCents`, and persists lines atomically. | Detail page shows itemized lines and computed total. |
| Transition `draft` → `open` (or create directly as `open`) | Transaction locks unit `FOR UPDATE` then ticket `FOR UPDATE`. Rejects retired units (`UNIT_RETIRED`, HTTP 409). Sets ticket `status = 'open'` and unit `status = 'in_service'`. | Detail refreshes; invalidates `maintenance-tickets` and `refrigeration-units`. |
| Transition `open` → `completed` or `cancelled` when another open ticket still exists on the unit | Transaction locks unit then ticket, sets ticket status and `closedAt`, counts remaining open tickets (`> 0`), keeps unit `in_service`. | Ticket locks; edit and transition actions disappear. |
| Transition `open` → `completed` or `cancelled` when it is the last open ticket on the unit | Transaction locks unit then ticket, sets ticket status and `closedAt`, finds `0` remaining open tickets, and transitions unit from `in_service` to `online`. | Ticket locks; unit shows `Online` across unit list and detail views. |
| Attempt to edit or transition a `completed` or `cancelled` ticket | Server rejects with HTTP 409 `TICKET_LOCKED`. | UI blocks edit/transition controls and surfaces conflict error if invoked directly. |
| Click Export CSV on filtered ticket list | Client calls `GET /maintenance-tickets/export` with active filter/search/sort params. Server streams/returns formula-safe RFC 4180 CSV. | Browser downloads `maintenance-tickets.csv`. |

### 4. Temperature spot-check logging and voiding

Start state: Compliance staff (`write-temperature-readings`) on `/facility/temperature-readings`.
Goal: Record sequential audit-compliant readings and void erroneous entries without deleting history.

| Trigger | Result and effects | Next step |
|---|---|---|
| Submit reading for an active unit (including two simultaneous submissions for the same unit) | Each transaction locks the unit row `FOR UPDATE`, reads `MAX(sequence_number) + 1`, evaluates `-25.0 <= temperatureC <= 8.0`, and inserts with `isExcursion`. | Both commits succeed with consecutive gap-free sequence numbers (`N` and `N + 1`); list and summary counts refresh. |
| Submit reading for a `retired` unit | Locked unit check rejects with HTTP 409 `UNIT_RETIRED`. | Form preserves draft and shows conflict message. |
| Void an active reading with a required reason | Transaction locks reading `FOR UPDATE`, stamps `voidedAt`, `voidedByUserId`, and `voidReason`, keeping `sequenceNumber` intact. | List refreshes; `activeReadingCount` decrements by 1, `activeExcursionCount` decrements by 1 if it was an excursion, and `voidedReadingCount` increments by 1. |
| Attempt to void an already-voided reading | Server rejects with HTTP 409 `READING_ALREADY_VOIDED`. | Void action is hidden on voided rows; direct calls receive conflict error. |

### 5. Public excursion alarm reporting and triage

Start state: Unauthenticated worker on `/report-alarm`, or response coordinator (`read-excursion-alarms`, `triage-excursion-alarms`) on `/response/alarm-triage`.
Goal: Capture floor alarms quickly without login and route valid alarms into draft maintenance tickets.

| Trigger | Result and effects | Next step |
|---|---|---|
| Submit public form with `severity = 'critical'` missing phone or bay | Client dynamic validation and server `.superRefine` block submit with HTTP 422 field issues on `reporterPhone` and/or `bayLocation`. | User completes required fields and resubmits. |
| Submit valid public alarm (`advisory` or `critical`) | Server stores `new` alarm with generated `ALM-XXXXXX` code and optional `resolvedUnitId` match. Returns minimal receipt. | Public page displays tracking reference code prominently with option to report another alarm. |
| Open `/response/alarm-triage` | Loads queue with `useCollection`, preselects first matching alarm, and renders full details in the dominant right-hand pane. | Coordinator searches, filters by status/severity, or selects another queue item. |
| Dismiss a `new` alarm after confirmation | Transaction locks alarm `FOR UPDATE`, sets `status = 'dismissed'`, `dismissReason`, `triagedByUserId`, and `triagedAt`. | Queue and detail pane refresh; triage actions disable. |
| Convert a `new` alarm into a draft ticket | Transaction resolves target unit (matched or coordinator-selected), locks unit then alarm `FOR UPDATE`, rejects retired units (`UNIT_RETIRED`), creates linked `draft` maintenance ticket (`sourceAlarmId`), and sets alarm `status = 'converted'` and `convertedTicketId`. | Queue and detail pane refresh with link to the new draft ticket; `maintenance-tickets` invalidates. |
| Attempt to dismiss or convert an already triaged alarm (including concurrent triage) | Locked alarm check finds `status !== 'new'` and returns HTTP 409 `ALARM_ALREADY_TRIAGED`. | Detail pane shows conflict message and refreshes current triaged state. |

### 6. Inspection scheduling and in-place review

Start state: Compliance coordinator (`read-inspections`, `write-inspections`) on `/facility/inspections`.
Goal: Book non-overlapping UTC inspections and inspect details without leaving the schedule list.

| Trigger | Result and effects | Next step |
|---|---|---|
| Select view action on an inspection row | Opens Loom/M3 `Sheet` (`SheetContent`) on `/facility/inspections` showing unit, inspector, UTC window, status, and checklist notes. | Coordinator closes sheet, edits, completes, or cancels the inspection without losing list scroll or filters. |
| Create or reschedule inspection with valid non-overlapping UTC window | Transaction locks unit(s) `FOR UPDATE` then inspector user(s) `FOR UPDATE`, verifies active inspector and non-retired unit, confirms zero overlapping `scheduled` windows, and persists record. | Schedule list refreshes; `refrigeration-units` scheduled count invalidates. |
| Create or reschedule overlapping an existing `scheduled` window for the same unit or same inspector (including concurrent requests) | Canonical dual row locking serializes conflicting transactions; second transaction detects `starts_at < ends_at AND ends_at > starts_at` and returns HTTP 409 `UNIT_SCHEDULE_CONFLICT` or `INSPECTOR_SCHEDULE_CONFLICT`. | Form preserves draft and highlights the scheduling conflict. |
| Complete or cancel a `scheduled` inspection from the side sheet | Transaction locks inspection `FOR UPDATE`, updates status to `completed` or `cancelled`, freeing the time window for future bookings. | Sheet and list refresh; edit/status actions lock; `refrigeration-units` invalidates. |
| Attempt to edit or reopen a `completed` or `cancelled` inspection | Server returns HTTP 409 `INSPECTION_LOCKED`. | UI hides edit and transition actions for closed inspections. |
