import { fileURLToPath, URL } from 'node:url'
import { defineConfig, runnerImport, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import VueRouter from 'vue-router/vite'
import { fileRouteOptions } from './src/router/file-routing'

const remixIconWoff2: Plugin = {
  name: 'carta:remix-icon-woff2',
  enforce: 'pre',
  transform: {
    filter: { id: /\/remixicon\/fonts\/remixicon\.css$/ },
    handler(source) {
      return source.replace(/(@font-face\s*\{[^}]*?)\bsrc:[\s\S]*?\bfont-display:/, '$1src: url("remixicon.woff2") format("woff2");\n  font-display:')
    },
  },
}

const swapMainEntry: Plugin = {
  name: 'carta:demo-entry',
  enforce: 'pre',
  transformIndexHtml(html) {
    return html.replace('<title>Carta</title>', '<title>Cohort Studio | Carta Demo</title>')
  },
}

const mainTsPath = fileURLToPath(new URL('./src/main.ts', import.meta.url))
const demoMainPath = fileURLToPath(new URL('./src/demo/demo-main.ts', import.meta.url))
const profileSegmentPath = fileURLToPath(new URL('./src/components/navigations/layouts/ProfileSegment.vue', import.meta.url))
const demoProfileSegmentPath = fileURLToPath(new URL('./src/demo/DemoProfileSegment.vue', import.meta.url))
const apiDbPath = fileURLToPath(new URL('../api/src/db.ts', import.meta.url))
const demoDbPath = fileURLToPath(new URL('./src/demo/shims/db.ts', import.meta.url))
const apiAuthPath = fileURLToPath(new URL('../api/src/routes/auth/auth.ts', import.meta.url))
const demoAuthPath = fileURLToPath(new URL('./src/demo/shims/auth.ts', import.meta.url))

const aliasApiDb: Plugin = {
  name: 'carta:demo-db-alias',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === '/src/main.ts' || source === mainTsPath) return demoMainPath
    if (source === profileSegmentPath || source.endsWith('/ProfileSegment.vue') || source === './ProfileSegment.vue') {
      return demoProfileSegmentPath
    }
    if (!importer) return null
    if (source === 'drizzle-orm') return fileURLToPath(new URL('../api/node_modules/drizzle-orm/index.js', import.meta.url))
    if (source === 'drizzle-orm/pglite') return fileURLToPath(new URL('../api/node_modules/drizzle-orm/pglite/index.js', import.meta.url))
    if (source === 'node:crypto' || source === 'crypto') return fileURLToPath(new URL('./src/demo/shims/node-crypto.ts', import.meta.url))
    if (source === 'node:async_hooks' || source === 'async_hooks') return fileURLToPath(new URL('./src/demo/shims/node-async-hooks.ts', import.meta.url))
    if (source === 'node:url' || source === 'url') return fileURLToPath(new URL('./src/demo/shims/node-url.ts', import.meta.url))
    const normalized = importer.replace(/\\/g, '/')
    if (normalized.includes('/apps/api/')) {
      if (
        source === '../src/db' ||
        source === './db' ||
        source === '../../db' ||
        source === '../../../db' ||
        source === '../../../../db' ||
        source === '../../../../../db' ||
        source === '../../../../../../db'
      ) {
        return demoDbPath
      }
      if (
        source === './auth/auth' ||
        source === '../auth/auth' ||
        source === '../../auth/auth' ||
        source === '../../../auth/auth' ||
        source === '../../../../auth/auth' ||
        source === '../src/routes/auth/auth'
      ) {
        return demoAuthPath
      }
    }
    if (source === apiDbPath) return demoDbPath
    if (source === apiAuthPath) return demoAuthPath
    return null
  },
}

export default defineConfig(async () => {
  const routePlugin = VueRouter(
    fileRouteOptions(
      (
        await runnerImport<typeof import('./src/manifest')>('./src/manifest/index.ts', {
          root: fileURLToPath(new URL('.', import.meta.url)),
          configFile: false,
        })
      ).module.navigation
    )
  )

  return {
    envPrefix: ['VITE_'],
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify('https://demo.api.local'),
      'process.env': 'globalThis.__cartaDemoEnv',
      'process.argv': '[]',
    },
    plugins: [
      swapMainEntry,
      aliasApiDb,
      remixIconWoff2,
      tailwindcss(),
      routePlugin,
      vue({
        script: {
          defineModel: true,
        },
      }),
    ],
    optimizeDeps: {
      exclude: ['@electric-sql/pglite'],
    },
    build: {
      outDir: 'dist-demo',
      emptyOutDir: true,
      target: 'es2022',
      assetsInlineLimit: 0,
    },
    resolve: {
      dedupe: ['vue', 'vue-router', 'drizzle-orm', 'zod'],
      alias: [
        { find: /^vue$/, replacement: 'vue/dist/vue.runtime.esm-bundler.js' },
        { find: /^exceljs$/, replacement: 'exceljs/dist/exceljs.bare.min.js' },
        { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      ],
    },
  }
})
