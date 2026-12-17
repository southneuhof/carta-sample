---
title: Navigation
description: Connect Vue routes to menu items and access rules.
---
A page can open by URL even when the menu has no link to it. The starter defines routes, access rules, and menu entries separately.

```text
Use $carta-build-module to connect the approved
Products pages under Catalog. Trace each menu entry to its
route file, access check, and API operation. Show which links
a viewer and an editor can follow. Include a direct visit
to the edit URL and a browser Back check.
```

## Route files

Put the Products pages under `apps/web/src/routes/(authenticated)/`. The `(authenticated)` folder selects the signed-in layout without adding a URL segment.

| File | Example URL |
|---|---|
| `catalog/products/index.route.vue` | `/catalog/products` |
| `catalog/products/create.route.vue` | `/catalog/products/create` |
| `catalog/products/[productId]/detail.route.vue` | `/catalog/products/p42/detail` |
| `catalog/products/[productId]/edit.route.vue` | `/catalog/products/p42/edit` |

A sibling page replaces the list. To keep the detail page visible while switching child pages, pair `detail.route.vue` with a `detail/` directory. Add `AppRouterView` to the parent. Use `detail/index.route.vue` if the default child needs a separate route name.

Run `pnpm --filter @southneuhof/framework-web routes:generate` after changing route files. Check the generated route names in `apps/web/src/route-map.d.ts`.

## Menu access

1. In `apps/web/src/framework/routeAccess.ts`, register the [resource](/docs/loom/resources/) and its routes. Map each record ID to the parameter name that the route file declares.
2. Use the permission for the API operation behind each page. The starter derives it from the HTTP method and OpenAPI path. A custom page outside a resource can use `meta.permission`.
3. In `apps/web/src/manifest/navigation.ts`, add the landing page to a `kind: 'module'` group. Use `kind: 'standalone'` for a direct page such as `/dashboard`.
4. Check [server access](/docs/sprindle/access/) separately. A hidden link cannot prevent a direct API call.

The starter's Users template maps the edit page to the update operation. In `routeAccess.ts`, `recordRoute` maps the record ID to `userId` in the browser URL. The API path calls it `id`.

```ts
recordRoute(
	'settings-users-edit',
	permission('PATCH', '/users/update/{id}'),
	id => ({ userId: id }),
)
```

If you replaced the starter's role-based access control template, check your project's rules before changing the route.

## Custom pages

Use [ListView](/docs/loom/views/) for a different record layout. For a queue with a separate selection panel, use `useCollection` for the queue and `useRecord` for the selected item. Show an empty state when the queue has no records.

Use `ViewTabs` with a local `v-model` for tabs on one page. Use named `RoutedTabItem` targets for tabs with their own URLs. [Loom M3](https://loom-m3.southneuhof.tech/) supplies buttons, dialogs, and other controls.

Reload a deep link and check the active menu item. Switch records and check that the child page shows data for the new parent ID.
