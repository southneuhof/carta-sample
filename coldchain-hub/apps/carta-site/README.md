# Carta website

The homepage and the docs share one static build. Install the workspace dependencies with pnpm and Node.js 24 or later.

```sh
pnpm --filter @southneuhof/carta-site dev
pnpm --filter @southneuhof/carta-site type-check
pnpm --filter @southneuhof/carta-site build
pnpm --filter @southneuhof/carta-site preview
```

Open `/docs/` on the URL that Astro prints. Use the production preview to check Pagefind search. The development server does not build the search index.

## Update the shared docs kit

The private `@southneuhof/loom-m3-docs-kit` package owns the Astro shell, navigation, search, article components, and motion. Carta installs a versioned archive from `vendor/`. A clean checkout needs no Loom M3 checkout or npm publication.

Edit the package in `packages/loom-m3-docs-kit` in the Loom M3 repository. Follow its README to pack a new version. Update the file dependency and lockfile together. Keep the Carta mark, guide order, reference filter, and examples here.

## Edit the site

- Edit the homepage in `public/index.html`. Its styles and scripts stay separate from the docs.
- Add a Markdown or MDX page under `src/content/docs/`. Give it a title and description in the frontmatter. Add its extensionless path to `src/navigation.ts` to set the sidebar and reading order. The start page maps to `/docs/`.
- Use MDX for interactive examples. The Products tutorial mounts a Vue catalog in the browser. It keeps edits in memory.
- Edit the reference generator in `reference.mjs`. The site commands rebuild the starter OpenAPI contract and generate the endpoint and package references before Astro reads the collection. They use workspace sources and do not run migrations. Restart the dev server after a package or API change.

## Publish

Check the build at `/`, `/docs/`, and `/docs/products/`. Try a search and a direct link to a guide. Cloudflare Workers Static Assets serves `dist` with the domain and worker in `wrangler.jsonc`. Run Wrangler from this directory after approval.

The Carta mark matches `apps/web/public/carta.svg`. Google Sans Flex and Google Sans Code use the SIL Open Font License. See the licenses under `public/assets/`.
