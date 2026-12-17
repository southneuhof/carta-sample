import { fileURLToPath, URL } from 'node:url'

import { loadEnv, runnerImport, type Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import VueRouter from 'vue-router/vite'
import { viteApiSync } from './scripts/vite-api-sync.mjs'
import { fileRouteOptions } from './src/router/file-routing'
import { appPort } from '../../scripts/app-ports.mts'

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

const domSpecs = [
  'components/**/*.spec.ts',
  'framework/adapters/{bundle,data/normalize}.spec.ts',
  'framework/identity.spec.ts',
  'router/__tests__/{guards,nested-navigation}.spec.ts',
  'routes/**/*.spec.ts',
]

const isolatedDomSpecs = ['routes/(public)/auth/login/index.route.spec.ts', 'router/__tests__/guards.spec.ts']
const domEnvironment = {
  environment: 'jsdom',
  setupFiles: [fileURLToPath(new URL('./src/test/setup.ts', import.meta.url))],
}

export default defineConfig(async ({ command, mode }) => {
  const isTest = Boolean(process.env.VITEST)
  const env = loadEnv(mode, process.cwd(), '')
  const port = appPort(env.WEB_PORT)
  if (command === 'serve' && !isTest && port === undefined) {
    throw new Error('WEB_PORT is missing or invalid in apps/web/.env. Set WEB_PORT to a port 1-65535.')
  }
  const apiSync = viteApiSync()
  if (!isTest) await apiSync.start()
  const routePlugin =
    !isTest &&
    VueRouter(
      fileRouteOptions((await runnerImport<typeof import('./src/manifest')>('./src/manifest/index.ts', { root: fileURLToPath(new URL('.', import.meta.url)), configFile: false })).module.navigation)
    )
  return {
    envPrefix: ['VITE_'],
    server: {
      port,
      strictPort: true,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
    preview: {
      port,
      strictPort: true,
    },
    plugins: [
      !isTest && apiSync,
      remixIconWoff2,
      !isTest && tailwindcss(),
      routePlugin,
      vue({
        script: {
          defineModel: true,
        },
      }),
    ],
    build: {
      modulePreload: {
        polyfill: false,
        resolveDependencies: (_filename, dependencies, { hostType }) => (hostType === 'html' ? dependencies.filter((file) => file.startsWith('assets/vendor-')) : dependencies),
      },
      rolldownOptions: {
        treeshake: {
          moduleSideEffects: [
            { test: /\/(?:packages\/loom|node_modules\/@southneuhof\/loom-m3-vue)\/src\/index\.ts$/, sideEffects: false },
            { test: /\/packages\/loom\/src\/(?!components\/inputs\/RichTextInput\.vue$)[^?]+\.vue$/, sideEffects: false },
            { test: /\/packages\/loom\/src\/(?:runtime|plugin|renderers\/form)\.ts$/, sideEffects: false },
            { test: /\/packages\/spool\/src\/vue\.ts$/, sideEffects: false },
            { test: /\/exceljs\/dist\/exceljs\.bare\.min\.js$/, sideEffects: false },
          ],
        },
        output: {
          codeSplitting: {
            groups: [
              { name: 'vendor', test: /\/node_modules\/(?:@vue\/|vue\/|vue-router\/|pinia\/|tailwind-merge\/)/ },
              { name: 'startup', tags: ['$initial'], includeDependenciesRecursively: false },
              {
                name: 'authenticated',
                test: /\/apps\/web\/src\/(?:framework\/authenticated\.ts$|routes\/\(authenticated\)\/authenticated\.layout\.vue(?:\?|$))/,
              },
              {
                name: 'loom-list',
                test: /\/packages\/loom\/src\/components\/views\/ListView\.vue(?:\?|$)/,
              },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      include: ['vue', 'vue-router', 'vue-router/experimental', 'pinia', 'zod', 'zod/v4', 'date-fns', 'openapi-fetch', 'vue-sonner', 'tailwind-merge', '@vueuse/core'],
    },
    resolve: {
      dedupe: ['vue', 'vue-router'],
      alias: [
        { find: /^exceljs$/, replacement: 'exceljs/dist/exceljs.bare.min.js' },
        {
          find: '@',
          replacement: fileURLToPath(new URL('./src', import.meta.url)),
        },
      ],
    },
    esbuild: isTest
      ? undefined
      : {
          jsxFactory: 'h',
          jsxFragment: 'Fragment',
        },
    test: {
      css: false,
      experimental: { fsModuleCache: true },
      env: { VITE_API_URL: 'https://api.test' },
      isolate: false,
      maxWorkers: 2,
      pool: 'threads',
      testTimeout: 30000,
      hookTimeout: 30000,
      teardownTimeout: 10000,
      projects: [
        {
          extends: true,
          test: { name: 'node', exclude: [...configDefaults.exclude, ...domSpecs] },
        },
        {
          extends: true,
          test: {
            ...domEnvironment,
            name: 'dom',
            include: domSpecs,
            exclude: [...configDefaults.exclude, ...isolatedDomSpecs],
          },
        },
        {
          extends: true,
          test: {
            ...domEnvironment,
            name: 'dom-isolated',
            include: isolatedDomSpecs,
            isolate: true,
          },
        },
      ],
    },
  }
})
