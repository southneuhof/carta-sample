import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'vue/compiler-sfc'

const webRoot = fileURLToPath(new URL('../', import.meta.url))
const builtins = new Set(['component', 'slot', 'template', 'transition', 'transition-group', 'keep-alive', 'teleport', 'suspense'])
const rawColor = /(^|\s)((bg|text)-(white|black)|(bg|text|border)-(gray|slate|zinc|neutral|stone)-\d+)(\s|$)/
const darkVariant = /(^|\s)([^:\s[\]]+:|\[\S+\]:)*dark:\S/
const reviewSlots = new Set(['header-actions', 'row-actions', 'row-view-action', 'row-edit-action', 'row-delete-action', 'form-actions'])

function collectVueFiles(targets) {
  const files = []
  const walk = (target) => {
    if (!existsSync(target)) return
    const stat = statSync(target)
    if (stat.isFile()) {
      if (target.endsWith('.vue')) files.push(target)
      return
    }
    for (const entry of readdirSync(target, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (['node_modules', 'dist', 'build', 'coverage', '.turbo'].includes(entry.name)) continue
      walk(join(target, entry.name))
    }
  }
  for (const t of targets.length ? targets : ['src']) walk(resolve(webRoot, t))
  return files
}

function checkNode(node, isRoute, report) {
  if (!node || typeof node !== 'object') return
  if (node.type === 1) {
    const tag = node.tag
    const loc = node.loc?.start ?? { line: 1, column: 1 }
    if (node.tagType === 1 && !builtins.has(tag) && !/^[A-Z][A-Za-z0-9]*$/.test(tag)) {
      report('error', loc, `Component name "${tag}" must be PascalCase.`, 'vue/component-name-in-template-casing')
    }
    if (tag === 'button' || tag === 'select' || tag === 'textarea') {
      report('warning', loc, 'Review this native control against DESIGN.md#controls-and-values.', 'vue/no-restricted-syntax')
    } else if (tag === 'input') {
      const hidden = node.props?.some((p) => p.type === 6 && p.name === 'type' && p.value?.content === 'hidden')
      if (!hidden) report('warning', loc, 'Review this native control against DESIGN.md#controls-and-values.', 'vue/no-restricted-syntax')
    } else if (tag === 'table') {
      report('warning', loc, 'Review this native control against DESIGN.md#controls-and-values. Use Loom ListView, Table, TreeTable, or TableInput.', 'vue/no-restricted-syntax')
    } else if (tag === 'form') {
      report('warning', loc, 'Review this native control against DESIGN.md#controls-and-values. Use Loom FormView or Form with defineForm.', 'vue/no-restricted-syntax')
    }
    for (const prop of node.props ?? []) {
      const ploc = prop.loc?.start ?? loc
      if (prop.type === 6 && prop.name === 'class' && isRoute && prop.value?.content) {
        if (rawColor.test(prop.value.content) && !darkVariant.test(prop.value.content)) {
          report('error', ploc, 'Use theme color classes or add a dark variant.', 'vue/no-restricted-syntax')
        }
      } else if (prop.type === 7 && prop.name === 'slot' && prop.arg?.type === 4 && reviewSlots.has(prop.arg.content)) {
        report('warning', ploc, 'Review this standard-control replacement against DESIGN.md#controls-and-values.', 'vue/no-restricted-syntax')
      } else if (prop.type === 7 && prop.name === 'for' && !node.props.some((p) => (p.type === 6 && p.name === 'key') || (p.type === 7 && p.name === 'bind' && p.arg?.content === 'key'))) {
        report('error', ploc, "Elements in iteration expect to have 'v-bind:key' directives.", 'vue/require-v-for-key')
      } else if (prop.type === 7 && prop.name === 'if' && node.props.some((p) => p.type === 7 && p.name === 'for')) {
        report('error', ploc, "Avoid using 'v-if' with 'v-for' on the same element.", 'vue/no-use-v-if-with-v-for')
      }
    }
  }
  for (const child of node.children ?? []) checkNode(child, isRoute, report)
  for (const branch of node.branches ?? []) checkNode(branch, isRoute, report)
}

export function checkTemplates(targets = []) {
  let errors = 0
  for (const file of collectVueFiles(targets)) {
    const source = readFileSync(file, 'utf8')
    const rel = relative(webRoot, file).replaceAll('\\', '/')
    const isRoute = rel.startsWith('src/routes/')
    const { descriptor, errors: parseErrors } = parse(source, { filename: file })
    const issues = []
    for (const err of parseErrors) {
      errors++
      issues.push(`  1:1  error  ${err.message}  vue/parse-error`)
    }
    if (descriptor.template?.ast) {
      checkNode(descriptor.template.ast, isRoute, (level, loc, message, rule) => {
        if (level === 'error') errors++
        issues.push(`  ${loc.line}:${loc.column}  ${level}  ${message}  ${rule}`)
      })
    }
    if (issues.length) {
      console.log(`\n${file}`)
      for (const line of issues) console.log(line)
    }
  }
  return errors
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = checkTemplates(process.argv.slice(2))
  if (errors > 0) process.exitCode = 1
}
