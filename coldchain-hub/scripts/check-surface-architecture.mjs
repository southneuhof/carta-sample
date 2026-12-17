import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const workspaceRoot = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(new URL('../packages/loom/package.json', import.meta.url))
const ts = require('typescript'), { parse } = require('vue/compiler-sfc')

const webForbidden = ['@southneuhof/api', 'hono', 'drizzle-orm']
const apps = ['apps', '@southneuhof/api', '@southneuhof/framework-web']
const boundaries = {
  'apps/web': webForbidden,
  'packages/loom': ['@southneuhof/sprindle', ...apps],
  'packages/sprindle': ['@southneuhof/loom', ...apps],
  'packages/spool': ['@southneuhof/loom', '@southneuhof/sprindle', ...apps],
}
const packagePaths = { 'apps/api': '@southneuhof/api', 'packages/loom': '@southneuhof/loom', 'packages/sprindle': '@southneuhof/sprindle' }
const tsRequirements = {
  'apps/web/tsconfig.app.json': ['strictNullChecks', 'strictTemplates', 'checkUnknownProps', 'checkUnknownSlots', 'checkUnknownComponents'],
  'packages/loom/tsconfig.json': ['strict', 'strictTemplates', 'checkUnknownProps', 'checkUnknownSlots'],
  'apps/api/tsconfig.json': ['strict'],
  'packages/sprindle/tsconfig.json': ['strict'],
  'packages/spool/tsconfig.json': ['strict', 'noUncheckedIndexedAccess', 'exactOptionalPropertyTypes'],
}
const skipped = new Set(['node_modules', 'dist', 'coverage'])
const isWithin = (p, base) => p === base || p.startsWith(`${base}/`)

function* sourceFiles(root, dir) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || skipped.has(entry.name)) continue
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) yield* sourceFiles(root, path)
    else if (entry.isFile() && /^(?:\.[cm]?[jt]sx?|\.vue)$/.test(extname(path))) yield path
  }
}

function collectImports(source, path, offset = 0) {
  const found = [], script = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  const visit = (node) => {
    const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) ? node.moduleSpecifier
      : ts.isExternalModuleReference(node) ? node.expression
      : ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) ? node.argument.literal
      : ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require')) ? node.arguments[0]
      : undefined
    if (spec && ts.isStringLiteralLike(spec)) found.push([spec.text, offset + script.getLineAndCharacterOfPosition(spec.getStart(script)).line + 1])
    ts.forEachChild(node, visit)
  }
  visit(script)
  return found
}

function moduleImports(source, path) {
  if (!path.endsWith('.vue')) return collectImports(source, path)
  const { script, scriptSetup } = parse(source, { filename: path }).descriptor
  return [script, scriptSetup].filter(Boolean).flatMap((b) =>
    b.src ? [[b.src, b.loc.start.line]] : collectImports(b.content, `${path}.${b.lang ?? 'js'}`, b.loc.start.line - 1))
}

export function checkWorkspace(root = workspaceRoot) {
  const diagnostics = []
  for (const [path, required] of Object.entries(tsRequirements)) {
    const file = join(root, path)
    const { config, error } = ts.readConfigFile(file, ts.sys.readFile)
    const parsed = ts.getParsedCommandLineOfConfigFile(file, {}, { ...ts.sys, readDirectory: () => [], onUnRecoverableConfigFileDiagnostic: () => {} })
    if (error || !parsed) { diagnostics.push(`${path}:1: cannot read TypeScript compiler options`); continue }
    const opts = { ...parsed.options, ...config.vueCompilerOptions }
    for (const key of required) if (opts[key] !== true) diagnostics.push(`${path}:1: ${key} must be enabled`)
    if (opts.strict === true && opts.strictNullChecks === false) diagnostics.push(`${path}:1: strictNullChecks must be enabled`)
  }
  const manifest = JSON.parse(readFileSync(join(root, 'apps/web/package.json'), 'utf8'))
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, version] of Object.entries(manifest[section] ?? {})) {
      if (webForbidden.includes(name) || webForbidden.includes(version.match(/^npm:(.+)@[^@]+$/)?.[1])) diagnostics.push(`apps/web/package.json:1: ${section} must not include ${name}`)
    }
  }
  for (const [dir, forbidden] of Object.entries(boundaries)) {
    for (const path of sourceFiles(root, dir)) {
      for (const [spec, line] of moduleImports(readFileSync(join(root, path), 'utf8'), path)) {
        const target = spec.startsWith('.') ? relative(root, resolve(root, dirname(path), spec)).replaceAll('\\', '/') : spec
        if (forbidden.some((b) => isWithin(target, b)) || Object.entries(packagePaths).some(([d, n]) => forbidden.includes(n) && isWithin(target, d))) {
          diagnostics.push(`${path}:${line}: ${dir} must not import ${spec}`)
        }
      }
    }
  }
  return diagnostics.sort()
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const diagnostics = checkWorkspace()
  if (diagnostics.length) { console.error(diagnostics.join('\n')); process.exitCode = 1 }
  else console.log('Surface architecture checks passed.')
}
