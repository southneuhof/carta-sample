import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'
import { expect, test } from 'vitest'

const srcRoot = resolve(process.cwd(), 'src')
const ignored = new Set(['__tests__', '__type-tests__', 'test'])

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else if (['.ts', '.vue'].includes(extname(full))) yield full
  }
}

function runtimeImports(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  const scripts = file.endsWith('.vue')
    ? [parse(source).descriptor.script?.content, parse(source).descriptor.scriptSetup?.content].filter((s): s is string => Boolean(s))
    : [source]
  const found: string[] = []
  for (const code of scripts) {
    const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) {
        const clause = node.importClause
        const hasValue = !clause || Boolean(clause.name) || (clause.namedBindings && (ts.isNamespaceImport(clause.namedBindings) || clause.namedBindings.elements.some((e) => !e.isTypeOnly)))
        if (hasValue) found.push(node.moduleSpecifier.text)
      } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
        found.push(node.moduleSpecifier.text)
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return found
}

function resolveLocal(from: string, spec: string): string | undefined {
  if (!spec.startsWith('.')) return undefined
  const base = resolve(dirname(from), spec)
  for (const candidate of [base, `${base}.ts`, `${base}.vue`, join(base, 'index.ts')]) {
    try { if (statSync(candidate).isFile()) return candidate } catch {}
  }
}

test('has no runtime import cycles', () => {
  const files = [...walk(srcRoot)]
  const graph = new Map<string, string[]>()
  for (const file of files) {
    const edges = runtimeImports(file).map((spec) => resolveLocal(file, spec)).filter((x): x is string => Boolean(x))
    graph.set(file, edges)
  }
  const state = new Map<string, 'visiting' | 'done'>()
  const stack: string[] = []
  const cycles: string[] = []
  const visit = (file: string) => {
    state.set(file, 'visiting')
    stack.push(file)
    for (const next of graph.get(file) ?? []) {
      const s = state.get(next)
      if (s === 'visiting') cycles.push([...stack.slice(stack.indexOf(next)), next].map((p) => relative(srcRoot, p)).join(' -> '))
      else if (!s) visit(next)
    }
    stack.pop()
    state.set(file, 'done')
  }
  for (const file of files) if (!state.has(file)) visit(file)
  expect(cycles).toEqual([])
})
