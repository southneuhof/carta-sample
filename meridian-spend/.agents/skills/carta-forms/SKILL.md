---
name: carta-forms
description: Build or review Carta forms, value conversion, relation sources, and submission.
---

# Build resource forms

Use [DESIGN.md](../../../DESIGN.md#surfaces-toolbars-and-actions) for layout, the [Loom catalog](../../../packages/loom/CATALOG.md) for renderers and props, and [$carta-web](../carta-web/SKILL.md) for `@/framework/api` transport.

## Schema and fields

- Use `z.strictObject(...)`, `.strict()`, or `api.bodySchema(method, path)` (`z` from `zod/v4`) for every `defineForm`, resource `create`, and resource `update` object schema; Loom throws `FORM_SCHEMA_INPUT_UNSUPPORTED` if unknown keys are allowed.
- Define shared fields on `defineResource` and select ordered `fields` per operation (still required when `sections` group them). On `update`, map loaded records to schema input in `toDraft`.
- Drafts and input models use schema input; transforms may reshape parsed output for `submit`. Use paired `read`/`write` when one control edits multiple keys.
- `initialData` overrides `initialValue` as a `FormDraft` object prop on `<Form>` or `<DialogForm>` (not on `defineForm(...)`, and never a factory function); only field-level `initialValue` accepts a zero-argument factory `() => value` for session-time defaults.
- Configure dynamic fields with `(ctx) => ({ ... })`, pairing conditional `required` with `.superRefine()`. Ordinary requiredness comes from the schema.
- Every field declares a `renderer` and flat `props` (schema metadata supplies neither). Group fields with `sections: [{ title, description?, fields }]`; empty hidden sections collapse.

## Renderers, relations, and files

- Option inputs (`select`, `radio`, `checkbox-group`) take static arrays in `props.data` (not `options`) with `pick` (default `'id'`) and `view` (default `'name'`), or dynamic loaders in `props.source`.
- Keep stored IDs separate from display labels. For relation pickers, `LookupInput` (`renderer: 'lookup'`) requires `props: { source: { key, operation, load }, table, pick, view }` (pass a `defineTable(...)` for `table`). Hydrate selected IDs outside the current lookup page on edit and validate identity and membership on the server.
- Use `renderer: 'date'` (`DateInput`), `'datetime'` (`DateInput` with time picker), `'daterange'`, or `'time'` for date and timestamp fields rather than raw `text` inputs; `DateInput` models a string (`yyyy-MM-dd` or `yyyy-MM-dd HH:mm:ss`), so convert explicitly when the API expects ISO timestamps.
- `TableInput` inline mode (`mode: 'inline'`) takes `createRow` and `fields` (no `table`, `form`, or `toDraft`); dialog mode takes `table`, a submit-free row `form`, and `toDraft`.
- Opt-in inputs from `@southneuhof/loom/inputs/*` must be registered in `FrameworkPlugin.renderers.form` with required peers installed in `apps/web/package.json` (`tinymce`, `@tinymce/tinymce-vue`, `@vuepic/vue-datepicker`, `leaflet`, or `vue3-google-map`).
- In `#input:<key>`, bind `controlBindings` to native or custom focusable controls; for Loom inputs pass `disabled`, `field.required`, and `error` directly (plus `field.key` as `field` for inline `TableInput`). Form owns label, error, help text, and span.
- For reusable custom renderers, augment `FormRendererComponents` from `@southneuhof/loom/renderers` and register the matching key.
- File inputs default to canonical `AssetValue` (`adapters.assets` in `FrameworkPlugin`); set `mode: 'file'` for raw `File` objects with no storage adapter. Set `maxSize` in megabytes (MB), not bytes. Pending `transform` and `upload` hooks block submit.

## Submission and dialogs

- Bind `defineForm(...)` definitions via `<Form v-bind="form" />` or `<DialogForm v-bind="form" />` (not `:form="..."`), or `:form="form"` on standalone `FormView`. Use `#form-actions` for custom submit/cancel bars (`Form`, `FormView`, `DialogForm`), `#trigger` / `#before-form` / `#after-form` on `DialogForm`, `#trailing` on text/number/textarea inputs, `#add-action` on `TableInput`, and `#loading` / `#error` for load states.
- Key each `DialogForm` by record identity. Let its trigger own open state unless an external control requires `v-model:open`. Failed submission preserves the draft; successful submission closes the dialog before emitting `submitted`.
- Emit `validation:error` for invalid local text and `undefined` to clear it; active errors block submit.
- Keep writes in `submit` and trigger extra refreshes from `submitted`. Report stale data if post-write refresh fails and allow refresh retry without repeating the write.

Use [$carta-api](../carta-api/SKILL.md) for backend changes and [$carta-verify](../carta-verify/SKILL.md) to select proof.
