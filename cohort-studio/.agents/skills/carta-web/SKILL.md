---
name: carta-web
description: Build or review Carta web pages, Loom resources and views, filters, dialogs, routes, and navigation.
---

# Web UI surfaces

Read [DESIGN.md](../../../DESIGN.md) for visual, layout, and copy rules. Use [users.resource.ts](../../../apps/web/src/routes/%28authenticated%29/settings/users/users.resource.ts) as the standard template, [Loom catalog](../../../packages/loom/CATALOG.md) for exported props and slots, and [file routing](../../../docs/architecture/file-routing.md) for advanced nested layouts.

## API client and file routes

| Need | `@/framework/api` |
|---|---|
| Load collection / record | `api.collection(path)` / `api.record(path)` |
| Call typed operation / download blob | `api.call(method, path, options)` / `api.download(path, options)` |
| Write with uncertain outcome | `api.mutate(method, path)(options)` |
| Body or record schema / type | `api.bodySchema(method, path)`, `api.recordSchema(path)`, `ApiBody<Method, Path>` |
| Operation permission code | `api.permission(method, path)` |

- Route files under `apps/web/src/routes/(authenticated)/<group>/<module>/`: `index.route.vue`, `create.route.vue`, `[id]/detail.route.vue` (never `[id]/index.route.vue`), and `[id]/edit.route.vue`. Read typed path params with `useRoute('<route-name>')`. Public pages live under `apps/web/src/routes/(public)/`.
- Register resource operations in `apps/web/src/framework/routeAccess.ts` and navigation entries in `apps/web/src/manifest/index.ts` (set `pathPrefix` on a `module` group when its route URLs share a prefix different from `name`).

## Imports and control gotchas

- M3 controls (`@southneuhof/loom-m3-vue`): `Button`, `Card`, `Chip`, `ChipGroup`, `Dialog`, `IconButton`, `ListItem`, `Menu`, `Popover`, `Sheet`, `Tooltip`.
- Loom (`@southneuhof/loom`): `ListView`, `DetailView`, `FormView`, `PageHeader`, `FilterPopover`, `Table`, `TreeTable`, `Detail`, `Form`, `DialogForm`, `ConfirmationDialog`, `ViewTabs`, `SearchBox`, `StatusChip`, `Icon`, `Loader`, `TableInput`, and inputs. Import `LocationInput` from `@southneuhof/loom/inputs/location`. Install `chart.js` on demand for charts.

| Control | Required contract |
|---|---|
| `Icon` | Typed `RemixIconName` (`add`, not `plus`). |
| `StatusChip` | `:value` + `:options` (`Record<string, { label, color, variant? }>`), or `color`/`variant`/`label` (never `tone`). |
| `IconButton` / `SearchBar` | Set `ariaLabel` (not `aria-label`). Use `Button tone="error"` for destructive buttons. |
| `Tooltip` / `Menu` / popups | Wrap `Tooltip` in `TooltipProvider`; use `*Trigger as-child`; handle `MenuItem` via `@select`. |
| `ListItem` (selectable) | Set `as="button"` and `:selected`; omit explicit `type` and `aria-pressed` under `checkUnknownProps`. |
| `Sheet` | `SheetContent` wraps `SheetHeader`, scrollable `flex-1 overflow-y-auto px-6 py-3` body, and `SheetFooter`. |
| `ChipGroup` | `selection="single"` uses `string \| undefined` and `selection="multiple"` uses `string[]`, with `Chip variant="filter"`. Prefer Loom inputs (`RadioGroupInput`, `CheckboxGroupInput`, `CheckboxInput` with `variant="chip"`) for filters instead of raw `ChipGroup`. |

## Standard view slots

| Slot | Placement (`PageHeader`, `ListView`, `DetailView`, `FormView`) |
|---|---|
| `#header-actions` | Custom top-right primary or workflow triggers |
| `#title` / `#description` / `#header` | Title block overrides |
| `#toolbar` | Utility tools and view switches (`Table`/`Cards` `ViewTabs`) beside `SearchBox` |
| `#inline-filters` | Compact inline filters only (never action buttons or view switches) |
| `#above-body` | Summary or contextual strip above the body card |
| `#body` / `#collection` | Custom body or ready non-empty collection (`records`, `rowActions`); `body-variant="plain"` drops the outer card |
| `#row-actions` | Append row action buttons (renders before built-in Delete) |
| Singular built-in overrides | `#export-action`, `#edit-action`, `#delete-action`, `#row-view-action`, `#row-edit-action`, `#row-delete-action` |
| Async states | `#loading`, `#error`, `#refresh-error`, `#empty` |

## Resources, tables, filters, and workspaces

- Define one `defineResource` per domain with shared `fields`, loaders, and writes (type `identity`'s parameter with the full list record type so resource fields infer cleanly; `create.route` and `update.route` wire `ListView` Create and row Edit automatically; `FormView` uses `mode="create"` or `mode="edit"`, never `mode="update"`; `create.submit` and `update.submit` accept partial rows carrying the record identity, and `update.submit` also accepts `void`; `delete` with optional `confirmTitle` and `confirmMessage` wires built-in delete confirmation on `ListView` and `DetailView`).
- Keep `defineTable.columns` and `defineDetail.fields` independent and share field configs by spread.
- Table columns take display keys (`label`, `read: (record, context)`, `renderer`, `props`, `format`, `cell`, `align: 'start' | 'center' | 'end'`, `sortable`), never `type`. Put `align` and `sortable` on `list.columns`, not on shared `fields.<k>.display`.
- Use built-in display `format` (`'date'`, `'datetime'`, `'time'`, `'currency'`, `'number'`) rather than raw ISO date strings.
- Put `footerRows` on `resource.list` (or `table`), never as a `<ListView>` prop. Rows use `{ key, cells: { colKey: { text } } }` or `{ key, fullWidth: { text } }`.
- Hierarchical CRUD lists use `<ListView :resource :tree="{ rowKey, children, treeColumn, subtreeFooterRows: ({ record }) => [...], expandOnSearch: true }">` and nest flat API rows in `resource.list.load`. Set a column renderer on `treeColumn` to preserve indentation and expansion.
- Non-CRUD custom workspaces (split queues, triage desks, dashboards) use an unboxed `<header>`, `useCollection(() => ({ source }))` (exposes `.records`, `.loading`, `.error`, `.empty`, `.query`, `.refresh`, `.updateQuery`, `.replaceQuery` — not `.data`), `SearchBox`, and standalone `<FilterPopover :filters :query="collection.query.value" @update:query="collection.replaceQuery" />` (or default slot inputs with `:active-count`, `@apply`, `@reset`).
- Bind standalone tables with `<Table v-bind="table" :data="rows" />` (never `:definition="..."`; neither `Table` nor `TreeTable` accepts `:loading`).
- Configure `ListView` filters via `:filters` (`ListFilters<TQuery, TInput>` with `z` from `zod/v4`, schema output matching query params directly). Declare every `TQuery` key in `queryKeys` (never `page`), list inline keys in `inlineKeys`, validate raw URL values in `toDraft`, and use `variant: 'chip'` on `radio`, `checkbox-group`, or `checkbox` fields. Inside `#inline-filters="{ field }"`, bind declared inline fields with Loom inputs (`<RadioGroupInput v-bind="field('status').input" />`, `<CheckboxGroupInput v-bind="field('tags').input" />`, `<CheckboxInput v-bind="field('flag').input" />`).
- Omit `:query` on `ListView` so it owns namespaced URL state and browser Back restoration; bind `:query` and `@update:query` only when an ancestor must own query state.
- Configure exports in `exports.list` (`permission` at list level; custom `downloads` take `{ label, run }` only).
- Use `ViewTabs` with parent `v-model` for local switches or `RoutedTabItem` with `AppRouterView` for child routes.
- Call `useResource(resource)` in setup and `command.withContext({ record })` for row commands (`command.can(...)` combines permission with server `allowedOperations`).
- Refresh related resources via `invalidates: ['other-key']` on `defineResource` writes or `invalidateResourceData(useFrameworkQueryClient(), { resource, related })` (never `queryClient.invalidate(...)` or `@tanstack/vue-query`). `delete.run` receives the record.
