# Web file routing

## Module navigation

- Declare `kind: 'module' | 'standalone'` in `apps/web/src/manifest/navigation.ts`.
- Module targets use static `/<name>/<submodule>` URLs with a landing page at `<name>/<submodule>/index.route.vue`; record routes extend that path. Set `pathPrefix` on a `module` group when multiple navigation groups share one URL prefix.
- Standalone targets map to direct `/<name>` pages. Public routes and pages outside navigation are exempt. Type checks, builds, and Vite generation verify resolved paths and overrides.

## Page placement and nested layouts

- Ordinary folders add URL segments. Sibling files next to `index.route.vue` render at the same level rather than nesting under `index.route.vue`.
- A `<name>.route.vue` file paired with a matching `<name>/` folder keeps `<name>.route.vue` mounted as a parent layout. Render `AppRouterView` or `RouterView` inside the parent (conditional outlets are allowed).

```text
users/[userId]/detail.route.vue
users/[userId]/detail/roles/index.route.vue
users/[userId]/detail/roles/[roleId]/detail.route.vue
```

- Use dotted segments to preserve the URL while escaping a rendered parent layout (for example, `users/[userId]/detail.roles.[roleId].detail.route.vue` leaves User Detail while keeping higher ancestor folders).
- Keep one route definition per URL. Route generation rejects duplicates, layout collisions, and parents missing an outlet. An empty index child may share its parent's URL.
- `AppRouterView` renders its default slot when no child matches at that depth. Matched children own loading, error, and access feedback; keep persistent chrome beside the outlet. Use an index child when default content needs its own URL identity for direct links, reload, or Back. The parent owns any default redirect.
- Changing a parent ID remounts its subtree; changing child ID, query, or hash keeps unchanged parents mounted.
- Use Loom `ViewTabs` with named `RoutedTabItem` targets and explicit params. A tab stays active across deeper pages in its section and carries dotted query keys (target values first). Page Back uses `backTo` or an explicit workflow target; Browser Back uses router history.

## Route access

- Register resource route keys and operations in `apps/web/src/framework/routeAccess.ts`.
- Standard operations require a permission code or explicit `null` to skip the code check.
- Commands with argument-dependent permissions require a static `routePermission` for route entry; execution checks arguments and row context.
- Use `meta.permission` for non-resource routes. The API enforces access independently of frontend file ancestry.
