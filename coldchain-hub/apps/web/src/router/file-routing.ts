import { readFileSync } from 'node:fs'
import { parse } from 'vue/compiler-sfc'
import type { EditableTreeNode, Options, TreeNode } from 'vue-router/unplugin'
import type { NavigationModule } from '../manifest'

function staticRouteName(node: TreeNode): string {
  const segments: string[] = []
  for (let current: TreeNode | undefined = node; current; current = current.parent) {
    if (current.value.rawSegment === 'index' || current.value.rawSegment.startsWith('(')) continue
    const parts = (current.value.subSegments ?? [current.value.rawSegment])
      .flatMap((segment) => (typeof segment === 'string' ? segment.split('/') : []))
      .filter((segment) => segment && !segment.includes('['))
    segments.unshift(...parts)
  }
  return segments.join('-')
}

function source(node: EditableTreeNode): string {
  return node.component ?? [...node.components.values()][0] ?? '<componentless route>'
}

function hasOutlet(component: string): boolean {
  const template = parse(readFileSync(component, 'utf8'), { filename: component }).descriptor.template?.ast
  if (!template) return false
  const pending = [...template.children]
  while (pending.length) {
    const node = pending.pop()!
    if (!('tag' in node)) continue
    if (node.tag === 'AppRouterView' || node.tag === 'RouterView' || node.tag === 'router-view') return true
    pending.push(...node.children)
  }
  return false
}

function isAllowedSharedPath(first: EditableTreeNode, second: EditableTreeNode): boolean {
  const same = (a: EditableTreeNode | undefined, b: EditableTreeNode) => a === b || a?.components === b.components
  return (first.path === '' && same(first.parent, second)) || (second.path === '' && same(second.parent, first))
}

function applyFileRouteConventions(root: EditableTreeNode, isRoutesRoot = true): void {
  const layouts = root.children.filter((node) => node.component?.endsWith('.layout.vue') && node.path !== '' && node.path !== '/')
  if (layouts.length) {
    if (isRoutesRoot) throw new Error(`Route layout must be below routes root: ${layouts[0].component}`)
    if (layouts.length > 1) throw new Error(`Route group has multiple layouts: ${layouts.map((layout) => layout.component).join(', ')}`)
    const layout = layouts[0]
    if (root.component && root.component !== layout.component) throw new Error(`Route layout ${layout.component} would overwrite parent component ${root.component}`)
    const group = layout.component?.split('/').at(-2)
    root.components.set('default', layout.component!)
    root.meta = { ...layout.meta, ...(group === '(authenticated)' ? { requiresAuth: true } : {}) }
    if (layout.children.length) layout.components.clear()
    else layout.delete()
  }

  for (const child of root.children) applyFileRouteConventions(child, false)
  if (!root.component) (root as { name: string | false }).name = false
}

function validateRoutes(root: EditableTreeNode): void {
  const names = new Map<string, EditableTreeNode>()
  const paths = new Map<string, EditableTreeNode>()

  for (const node of root) {
    if (node.path === '' && node.parent?.component && node.name === node.parent.name) (node.parent as { name: string | false }).name = false
    if (node.component && node.children.some((child) => child.component || [...child].some((descendant) => descendant.component)) && !hasOutlet(node.component)) {
      throw new Error(`Rendered route parent has no RouterView outlet: ${node.component}`)
    }
    if (!node.component) continue
    if (node.name) {
      const named = names.get(node.name)
      if (named && named !== node && !isAllowedSharedPath(named, node)) throw new Error(`Duplicate route name "${node.name}": ${source(named)} and ${source(node)}`)
      names.set(node.name, node)
    }
    if (!node.component.endsWith('.layout.vue')) {
      const patterned = paths.get(node.fullPath)
      if (patterned && patterned !== node && !isAllowedSharedPath(patterned, node)) throw new Error(`Duplicate route path "${node.fullPath}": ${source(patterned)} and ${source(node)}`)
      paths.set(node.fullPath, node)
    }
  }
}

function validateNavigationRoutes(root: EditableTreeNode, navigation: readonly NavigationModule[]): void {
  const names = new Map([...root].filter((node) => node.name).map((node) => [node.name, node]))
  for (const module of navigation) {
    const prefix = (module.kind === 'module' ? (module.pathPrefix ?? module.name) : module.name).replace(/^\/+|\/+$/g, '')
    for (const { to } of module.routes) {
      const node = names.get(to.name)
      if (!node) throw new Error(`Unknown navigation route "${to.name}" in "${module.name}".`)
      const segments = node.fullPath.split('/').filter(Boolean)
      const valid = module.kind === 'standalone' ? node.fullPath === `/${prefix}` : segments.length === 2 && segments[0] === prefix && !segments[1].includes(':')
      if (!valid) {
        const expected = module.kind === 'standalone' ? `/${prefix}` : `/${prefix}/<submodule>`
        throw new Error(`Invalid module entry: ${source(node)}. Actual URL: ${node.fullPath}. Expected structure: ${expected}`)
      }
    }
  }
}

export function fileRouteOptions(navigation: readonly NavigationModule[]): Options {
  return {
    routesFolder: 'src/routes',
    extensions: ['.route.vue', '.layout.vue'],
    importMode: (file) => (file.includes('/(public)/') ? 'sync' : 'async'),
    dts: 'src/route-map.d.ts',
    getRouteName: staticRouteName,
    beforeWriteFiles(root) {
      applyFileRouteConventions(root)
      validateRoutes(root)
      validateNavigationRoutes(root, navigation)
    },
  }
}
