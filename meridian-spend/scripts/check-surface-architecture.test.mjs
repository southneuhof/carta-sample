import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { checkWorkspace } from './check-surface-architecture.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'carta-surface-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const write = (path, content) => {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  }
  const vue = { strictTemplates: true, checkUnknownProps: true, checkUnknownSlots: true }
  write('apps/web/tsconfig.app.json', { compilerOptions: { strictNullChecks: true }, vueCompilerOptions: { ...vue, checkUnknownComponents: true } })
  write('apps/web/package.json', {})
  write('apps/api/tsconfig.json', { compilerOptions: { strict: true } })
  write('packages/loom/tsconfig.json', { compilerOptions: { strict: true }, vueCompilerOptions: vue })
  write('packages/sprindle/tsconfig.json', { compilerOptions: { strict: true } })
  write('packages/spool/tsconfig.json', { compilerOptions: { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true } })
  return { root, write }
}

test('permits portable dependency direction and recognizes module names by segment', (t) => {
  const { root, write } = fixture(t)
  write('apps/web/src/main.ts', "import '@southneuhof/loom'; import 'hono-testing'; const label = 'drizzle-orm'")
  write('apps/api/src/main.ts', "import '@southneuhof/sprindle/hono'; import 'drizzle-orm'")
  write('packages/loom/src/index.ts', "export * from '@southneuhof/spool'")
  write('packages/sprindle/src/index.ts', "export * from 'hono'")
  assert.deepEqual(checkWorkspace(root), [])
})

test('reports disabled strict template and TypeScript settings', (t) => {
  const { root, write } = fixture(t)
  write('apps/web/base.json', { compilerOptions: { strictNullChecks: false } })
  write('apps/web/tsconfig.app.json', { extends: './base.json', vueCompilerOptions: { strictTemplates: false, checkUnknownProps: false, checkUnknownSlots: true, checkUnknownComponents: true } })
  write('packages/sprindle/tsconfig.json', { compilerOptions: { strict: false } })
  assert.deepEqual(checkWorkspace(root), [
    'apps/web/tsconfig.app.json:1: checkUnknownProps must be enabled',
    'apps/web/tsconfig.app.json:1: strictNullChecks must be enabled',
    'apps/web/tsconfig.app.json:1: strictTemplates must be enabled',
    'packages/sprindle/tsconfig.json:1: strict must be enabled',
  ])
})

test('reports server dependencies in web code and manifests', (t) => {
  const { root, write } = fixture(t)
  write('apps/web/src/View.vue', '<template><div /></template>\n<script setup lang="ts">\nimport type { Hono } from "hono";\nimport("drizzle-orm/pg-core")\n</script>')
  write('apps/web/src/bridge.ts', 'export * from "../../api/src/app"')
  write('apps/web/package.json', { devDependencies: { '@southneuhof/api': 'workspace:*' }, optionalDependencies: { orm: 'npm:drizzle-orm@latest' } })
  assert.deepEqual(checkWorkspace(root), [
    'apps/web/package.json:1: devDependencies must not include @southneuhof/api',
    'apps/web/package.json:1: optionalDependencies must not include orm',
    'apps/web/src/View.vue:3: apps/web must not import hono',
    'apps/web/src/View.vue:4: apps/web must not import drizzle-orm/pg-core',
    'apps/web/src/bridge.ts:1: apps/web must not import ../../api/src/app',
  ])
})

test('reports cross-framework and app imports in portable packages', (t) => {
  const { root, write } = fixture(t)
  for (const [name, imports] of Object.entries({
    loom: ['@southneuhof/sprindle/pg', 'apps/web/src/main'],
    sprindle: ['../../loom/src/index', '../../../apps/api/src/app'],
    spool: ['@southneuhof/loom', '@southneuhof/sprindle', 'apps/example/main'],
  })) write(`packages/${name}/src/index.cjs`, imports.map((p) => `require('${p}')`).join('\n'))
  assert.deepEqual(checkWorkspace(root), [
    'packages/loom/src/index.cjs:1: packages/loom must not import @southneuhof/sprindle/pg',
    'packages/loom/src/index.cjs:2: packages/loom must not import apps/web/src/main',
    'packages/spool/src/index.cjs:1: packages/spool must not import @southneuhof/loom',
    'packages/spool/src/index.cjs:2: packages/spool must not import @southneuhof/sprindle',
    'packages/spool/src/index.cjs:3: packages/spool must not import apps/example/main',
    'packages/sprindle/src/index.cjs:1: packages/sprindle must not import ../../loom/src/index',
    'packages/sprindle/src/index.cjs:2: packages/sprindle must not import ../../../apps/api/src/app',
  ])
})
