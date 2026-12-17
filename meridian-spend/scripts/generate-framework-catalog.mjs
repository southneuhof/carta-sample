import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const ts = createRequire(new URL('../packages/loom/package.json', import.meta.url))('typescript')

function compact(text, max = 96) {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`
}

function propNamesFromTypeNode(node, sf) {
  if (!node) return []
  if (ts.isTypeLiteralNode(node)) {
    return node.members.flatMap((m) => {
      if (ts.isPropertySignature(m) && m.name) return [m.name.getText(sf).replace(/^['"]|['"]$/g, '')]
      if (ts.isIndexSignatureDeclaration(m)) {
        const param = m.parameters[0]?.type?.getText(sf)
        return param ? [param === 'string' ? '*' : param.replace(/`/g, '').replace(/\$\{string\}/g, '*')] : []
      }
      return []
    })
  }
  if (ts.isIntersectionTypeNode(node)) return node.types.flatMap((t) => propNamesFromTypeNode(t, sf))
  if (ts.isParenthesizedTypeNode(node)) return propNamesFromTypeNode(node.type, sf)
  return []
}

function propNamesFromObjectLiteral(node, sf) {
  if (!node || !ts.isObjectLiteralExpression(node)) return []
  return node.properties.flatMap((p) => {
    if ((ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && p.name) {
      return [p.name.getText(sf).replace(/^['"]|['"]$/g, '')]
    }
    if (ts.isSpreadAssignment(p)) return [`...${p.expression.getText(sf)}`]
    return []
  })
}

function emitNamesFromTypeNode(node, sf) {
  if (!node || !ts.isTypeLiteralNode(node)) return []
  const names = []
  for (const m of node.members) {
    if (ts.isPropertySignature(m) && m.name) names.push(m.name.getText(sf).replace(/^['"]|['"]$/g, ''))
    else if (ts.isCallSignatureDeclaration(m) && m.parameters[0]?.type) {
      const lit = m.parameters[0].type.getText(sf).replace(/^['"]|['"]$/g, '')
      if (lit) names.push(lit)
    }
  }
  return names
}

function parseVueComponent(file) {
  const source = readFileSync(file, 'utf8')
  const match = source.match(/<script\b[^>]*\bsetup\b[^>]*>([\s\S]*?)<\/script>/)
  if (!match) return { props: [], slots: [], emits: [] }
  const sf = ts.createSourceFile(file, match[1], ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const props = []
  const slots = []
  const emits = []
  const propsTypeRefs = []

  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fn = node.expression.text
      if (fn === 'defineProps') {
        const typeArg = node.typeArguments?.[0]
        if (typeArg) {
          const names = propNamesFromTypeNode(typeArg, sf)
          if (names.length) props.push(...names)
          else if (ts.isTypeReferenceNode(typeArg)) propsTypeRefs.push(typeArg.typeName.getText(sf))
        } else if (node.arguments[0]) {
          props.push(...propNamesFromObjectLiteral(node.arguments[0], sf))
        }
      } else if (fn === 'defineModel') {
        const first = node.arguments[0]
        const name = first && ts.isStringLiteral(first) ? first.text : 'modelValue'
        if (!props.includes(name)) props.push(name)
      } else if (fn === 'defineSlots' && node.typeArguments?.[0]) {
        slots.push(...propNamesFromTypeNode(node.typeArguments[0], sf))
      } else if (fn === 'defineEmits') {
        const typeArg = node.typeArguments?.[0]
        if (typeArg) emits.push(...emitNamesFromTypeNode(typeArg, sf))
        else if (node.arguments[0] && ts.isArrayLiteralExpression(node.arguments[0])) {
          for (const el of node.arguments[0].elements) {
            if (ts.isStringLiteral(el)) emits.push(el.text)
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return {
    props: [...new Set(props)],
    propsType: propsTypeRefs[0],
    slots: [...new Set(slots)],
    emits: [...new Set(emits)],
  }
}

function functionSignature(decl, origin) {
  if (!decl) return undefined
  if (ts.isFunctionDeclaration(decl)) {
    const params = decl.parameters.map((p) => compact(p.getText(origin), 40)).join(', ')
    return `(${compact(params, 84)})`
  }
  if (ts.isVariableDeclaration(decl) && decl.initializer && (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
    const params = decl.initializer.parameters.map((p) => compact(p.getText(origin), 40)).join(', ')
    return `(${compact(params, 84)})`
  }
  return undefined
}

function resolveVueExportFile(symbol, source) {
  for (const decl of symbol.declarations ?? []) {
    if (ts.isExportSpecifier(decl) && !decl.isTypeOnly) {
      const exported = decl.propertyName?.text ?? decl.name.text
      const mod = decl.parent?.parent?.moduleSpecifier
      if (exported === 'default' && mod && ts.isStringLiteral(mod) && mod.text.endsWith('.vue')) {
        const full = resolve(dirname(source.fileName), mod.text)
        if (existsSync(full)) return full
      }
    }
  }
  return undefined
}

export function packageExports(root) {
  const { name, exports } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const buildPath = join(root, 'tsconfig.build.json')
  const build = existsSync(buildPath) ? ts.getParsedCommandLineOfConfigFile(buildPath, {}, { ...ts.sys, readDirectory: () => [], onUnRecoverableConfigFileDiagnostic: () => {} }) : undefined
  const entries = Object.entries(exports).map(([subpath, target]) => {
    const published = resolve(root, typeof target === 'string' ? target : target.types ?? target.default)
    const file = build?.options.outDir && published.startsWith(`${build.options.outDir}/`)
      ? join(build.options.rootDir, relative(build.options.outDir, published).replace(/\.d\.ts$/, '.ts'))
      : published
    return { specifier: subpath === '.' ? name : name + subpath.slice(1), file }
  })
  const opts = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: [], noLib: true }
  const host = ts.createCompilerHost(opts)
  host.resolveModuleNames = (names, importer) => names.map((s) => (s.startsWith('.') ? ts.resolveModuleName(s, importer, opts, host).resolvedModule : undefined))
  const program = ts.createProgram(entries.map(({ file }) => file), opts, host)
  const checker = program.getTypeChecker()
  return entries.map(({ specifier, file }) => {
    const source = program.getSourceFile(file)
    const module = source && checker.getSymbolAtLocation(source)
    if (!module) throw new Error(`Cannot read exports for ${specifier} at ${file}.`)
    const symbols = checker.getExportsOfModule(module).map((symbol) => {
      const vueFile = resolveVueExportFile(symbol, source)
      if (vueFile) {
        return {
          name: symbol.getName(),
          kind: 'component',
          type: false,
          path: relative(root, vueFile).replaceAll('\\', '/'),
          line: 1,
          component: parseVueComponent(vueFile),
        }
      }
      const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
      const decl = target.declarations?.[0] ?? symbol.declarations?.[0]
      const origin = decl?.getSourceFile() ?? source
      const line = decl ? origin.getLineAndCharacterOfPosition(decl.getStart()).line + 1 : 1
      const type = Boolean(symbol.declarations?.some(ts.isTypeOnlyExportDeclaration) || (target.flags & ts.SymbolFlags.Type && !(target.flags & ts.SymbolFlags.Value)))
      const signature = type ? undefined : functionSignature(decl, origin)
      return {
        name: symbol.getName(),
        kind: type ? 'type' : 'value',
        type,
        path: relative(root, origin.fileName).replaceAll('\\', '/'),
        line,
        signature,
      }
    })
    return { specifier, path: relative(root, file).replaceAll('\\', '/'), symbols }
  })
}

function formatComponentLine({ name, path, component }) {
  const parts = []
  if (component.props.length) parts.push(`props: ${component.props.map((p) => `\`${p}\``).join(', ')}`)
  else if (component.propsType) parts.push(`props: \`${component.propsType}\``)
  if (component.slots.length) parts.push(`slots: ${component.slots.map((s) => `\`${s}\``).join(', ')}`)
  if (component.emits.length) parts.push(`emits: ${component.emits.map((e) => `\`${e}\``).join(', ')}`)
  const detail = parts.length ? ` | ${parts.join(' | ')}` : ''
  return `- \`${name}\` ([${path}](${path}))${detail}`
}

function formatValueLine({ name, path, line, signature }) {
  const sig = signature ? ` \`${signature}\`` : ''
  return `- \`${name}\`${sig} ([${path}#L${line}](${path}#L${line}))`
}

export function buildFrameworkCatalogs(root = workspace) {
  return ['Loom', 'Sprindle'].map((title) => {
    const pkgRoot = join(root, 'packages', title.toLowerCase())
    const lines = [`# ${title} catalog`, '', 'Generated from the public package exports. Run `pnpm run catalog:generate` to update.', '']
    for (const { specifier, path, symbols } of packageExports(pkgRoot)) {
      const components = symbols.filter((s) => s.kind === 'component').sort((a, b) => a.name.localeCompare(b.name))
      const values = symbols.filter((s) => s.kind === 'value').sort((a, b) => a.name.localeCompare(b.name))
      const types = symbols.filter((s) => s.kind === 'type').map((s) => s.name).sort()
      lines.push(`## \`${specifier}\``, '', `[Source exports](${path})`, '')
      if (components.length) {
        lines.push('### Components', '')
        for (const item of components) lines.push(formatComponentLine(item))
        lines.push('')
      }
      if (values.length) {
        lines.push('### Functions and values', '')
        for (const item of values) lines.push(formatValueLine(item))
        lines.push('')
      }
      if (types.length) {
        lines.push('### Types', '')
        for (let i = 0; i < types.length; i += 6) lines.push(types.slice(i, i + 6).map((n) => `\`${n}\``).join(', ') + (i + 6 < types.length ? ',' : ''))
        lines.push('')
      }
    }
    return { path: join(pkgRoot, 'CATALOG.md'), content: lines.join('\n') }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  for (const { path, content } of buildFrameworkCatalogs()) {
    const label = relative(workspace, path)
    if (!check) { writeFileSync(path, content); console.log(`Wrote ${label}`) }
    else if (!existsSync(path) || readFileSync(path, 'utf8') !== content) {
      console.error(`Framework catalog is out of date: ${label}. Run pnpm run catalog:generate.`)
      process.exitCode = 1
    }
  }
  if (check && !process.exitCode) console.log('Framework catalogs are up to date.')
}
