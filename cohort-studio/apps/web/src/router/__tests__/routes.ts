import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import type { Component } from 'vue'
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'
import { createRoutesContext, resolveOptions, type EditableTreeNode } from 'vue-router/unplugin'
import { afterEach } from 'vitest'
import type { NavigationModule } from '@/manifest'
import { fileRouteOptions } from '../file-routing'

const fixtures: string[] = []
afterEach(async () => Promise.all(fixtures.splice(0).map((fixture) => rm(fixture, { recursive: true, force: true }))))

export async function scan(files: Record<string, string>, entries: readonly NavigationModule[] = [], components?: Record<string, Component>) {
  const root = await mkdtemp(join(tmpdir(), 'carta-routes-'))
  fixtures.push(root)
  for (const [relative, source] of Object.entries(files)) {
    const file = join(root, 'src/routes', relative)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, source)
  }
  return readRoutes(root, entries, components)
}

export async function readRoutes(root: string, entries: readonly NavigationModule[], components: Record<string, Component> = {}) {
  let routes: RouteRecordRaw[] = []
  const options = fileRouteOptions(entries)
  const context = createRoutesContext(
    resolveOptions({
      ...options,
      root,
      dts: false,
      watch: false,
      async beforeWriteFiles(tree) {
        await options.beforeWriteFiles?.(tree)
        const record = (node: EditableTreeNode): RouteRecordRaw => {
          const path = node.component?.slice(join(root, 'src/routes').length + 1)
          return {
            path: node.path,
            ...(node.name ? { name: node.name } : {}),
            ...(path ? { component: components[path] ?? { name: path, render: () => null } } : {}),
            meta: Object.fromEntries(Object.entries(node.meta)),
            children: node.children.map(record),
          }
        }
        routes = tree.children.map(record)
      },
    })
  )
  try {
    await context.scanPages(false)
  } finally {
    context.stopWatcher()
  }
  return createRouter({ history: createMemoryHistory(), routes })
}
