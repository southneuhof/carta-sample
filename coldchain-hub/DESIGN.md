# App design

Single source of truth for `apps/web` visual, layout, and copy rules. An explicit user requirement can override a rule; record the exception in the module design.

## Shell and navigation

- Use one authenticated shell with one main content region: persistent sidebar and global toolbar on wide screens, and a bottom-right navigation pill at `375px`.
- On narrow screens, omit the shell header, show the logo and app name at the top of the expanded navigation panel, keep toggle and close controls fixed, and leave bottom clearance for the pill.
- Public and sign-in pages use their own shell.
- On direct entry to any child route, derive the active menu item from the permission-filtered navigation manifest and hide empty groups.

## Page structure

- Use standard `ListView` (including hierarchical tree lists), `DetailView`, and `FormView` layouts for CRUD pages.
- Keep one `DetailView` card with a single section map so label colons align.
- On non-CRUD pages (dashboards, split queues, custom workspaces), use an unboxed `<header>` with `<h1>` and workspace controls instead of card chrome. Reserve `PageHeader` for CRUD views or drill-down pages needing `backTo`. Omit decorative banners, repeated titles, and slogans.
- Frame peer sections below `DetailView` in `Card variant="outlined" class="bg-surface-container p-4 gap-4"`. Keep `ListView`'s default outer `Card` around card grids.
- Never nest two same-tone outlined cards. Step inner cards up to borderless `Card variant="filled" class="bg-surface-container-high p-4 gap-4"` or `bg-surface-container-highest`.
- Inside a list or queue card, use flat `ListItem` rows with `divide-y divide-outline-variant` instead of nested cards.
- In split workspaces, give the primary work pane clear width dominance, preselect a default record so no blank stub appears, and keep comparison context visible.
- Show primary work first and display each field once. Keep detail pages and detail tabs read-first; open dialogs for secondary edits or infrequent reference data.
- Place a single operational child collection in a framed `Card` below `DetailView`. For multiple sections with separate URLs, use routed tabs.
- Spacing: `gap-2` between sections, stacked cards, and panels; `gap-6` horizontally between side-by-side form fields; `gap-1` for compact label-value pairs or icon rows.
- Order scan columns and cards as primary name or reference, status, dates, then amounts. Add a `Table` / `Cards` switch only when both views serve the task.

## Surfaces, toolbars, and actions

- Surface selection: `FormView` (`/create` and `/:id/edit`) for standard resource CRUD, `DialogForm` for any other form inside a module, `ConfirmationDialog` for non-delete yes/no confirmations, `Dialog` for previews or reference utilities, `Form` inside existing containers, and `Sheet` for side inspection.
- Keep default `ListView` Create and compact row actions. Place custom top-right primary or workflow triggers in the header actions area, never in the inline filter row or utility toolbar.
- On `DetailView`, keep automatic Edit (`outlined`) and Delete (`outlined`, `tone="error"`) first. Place custom header actions rightmost, ordered `text` -> `outlined` -> primary `filled`.
- Use round `Button variant="filled"` for primary actions and `outlined`, `tonal`, or `text` for secondary actions. Never repeat form footer actions in the page header.
- Use `IconButton variant="standard"` (`tonal` when active) with an accessible name for familiar utility tools (filter, columns, export, refresh, view, edit, delete, close). Add text labels for domain-specific, ambiguous, or primary actions.
- Use leading or trailing icons on labeled bar actions, reference triggers, and standalone destructive actions (trailing `arrow-right-up` for navigation links, `table` / `layout-grid` for Table/Cards switches). Omit icons on routine form or dialog footer actions, repeated unselected list buttons, inline recovery links, and text-driven domain tabs.
- Keep search visible. Put secondary filters in the filter popover, compact quick filters in the inline filter row, and presentation switches (`Table` / `Cards`) in the utility toolbar beside Filter, Columns, and Export.
- Keep horizontal toolbars and inline filter rows single-line, compact, equal-height, and free of stacked field labels. Reserve stacked labels for vertical forms and filter popovers.
- In multi-section forms, put prerequisite fields before dependent fields. Render computed values with disabled inputs or plain typography, never faux-input boxes.

## Controls, values, and density

- Keep left edges optically aligned. Avoid layout shift on state changes by start-aligning variable-width controls (toggleable filter chips, dynamic counts) rather than right-anchoring them beside sibling controls.
- Use `-` for empty values, one chip style per page, relation names rather than raw IDs, human-readable labels rather than raw enum codes (such as `In Service` instead of `in_service`) in chips and inline text, and previews or named links for attachments.
- Format dates, times, timestamps, and currency for human reading in the application locale with `tabular-nums`. Never display raw ISO `YYYY-MM-DD` or `YYYY-MM-DD HH:mm` strings.
- Keep dense list and queue rows visually quiet: show at most one `StatusChip` per row (render secondary state or metadata in `text-on-surface-variant`) and never stack colored chips vertically inside repeated rows. Reserve multiple inline chips for detail headers.
- Keep clear typography steps, `text-on-surface-variant` for metadata, restrained borders, and readable contrast in light and dark themes.

## Interface copy

- First ask whether a string should exist at all. Delete captions that restate a label or value, hints that pre-empt worries the user never had, and text defending design choices or fixed bugs.
- Never place internal backend or spec invariants (locking, sequence monotonicity, sync guarantees, schema details) in labels, captions, empty states, or table footers.
- Keep copy only when users cannot act without it: real consequences before a destructive action, unseen scope or compatibility constraints, blank-state next steps, and units or formats on bare values.

## Access and feedback

- Use links to navigate and buttons to act. Keep focus visible, headings ordered, icon buttons named, and reduced motion respected.
- Preserve reading order on narrow screens, isolate wide table scroll, and avoid nested scroll traps.
- Keep loading, empty, no-match, forbidden, and error states distinct. Preserve user input on failure, prevent duplicate submits, confirm destructive writes with consequences, and flag stale data when a post-write refresh fails.
