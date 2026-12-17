import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
await rm(new URL('../dist', import.meta.url), { recursive: true, force: true })

await build({
  absWorkingDir: root,
  entryPoints: { application: 'src/app.ts', server: 'src/server.ts' },
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  define: { 'process.env.CARTA_PRODUCTION_BUNDLE': '"1"' },
  external: ['pg-native', 'cloudflare:sockets', 'node:*', '@electric-sql/pglite', 'drizzle-orm/pglite'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  minify: true,
  treeShaking: true,
  sourcemap: process.env.SOURCEMAP === '1',
  chunkNames: 'chunks/[name]-[hash]',
  outExtension: { '.js': '.mjs' },
})
