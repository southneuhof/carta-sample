import { createHash } from 'node:crypto'
import fs, { existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const webRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const daemonScriptPath = fileURLToPath(import.meta.url)
const daemonVersion = statSync(daemonScriptPath, { bigint: true }).mtimeNs.toString()
const tsconfigPath = join(webRoot, 'tsconfig.vitest.json')
const socketPath = process.env.CARTA_VUE_TSC_SOCKET || join(webRoot, 'node_modules/.cache/vue-tsc-daemon.sock')
const idleMs = Number(process.env.CARTA_VUE_TSC_IDLE_MS || 5 * 60 * 1000)

const webReq = createRequire(join(webRoot, 'package.json'))
const vueTscReq = createRequire(webReq.resolve('vue-tsc/package.json'))
const core = vueTscReq('@vue/language-core')
const runTscPath = vueTscReq.resolve('@volar/typescript/lib/quickstart/runTsc')
const runTscMod = webReq(runTscPath)
const proxyApiPath = vueTscReq.resolve('@volar/typescript/lib/node/proxyCreateProgram')

function loadVolarTypeScript(getPlugins) {
  const tsPath = webReq.resolve('typescript')
  runTscMod.getLanguagePlugins = getPlugins
  const origReadFileSync = fs.readFileSync
  fs.readFileSync = (...args) => {
    if (args[0] === tsPath) {
      return runTscMod.transformTscContent(origReadFileSync(...args), proxyApiPath, ['.vue'], [], runTscPath)
    }
    return origReadFileSync(...args)
  }
  try {
    delete webReq.cache[tsPath]
    return webReq(tsPath)
  } finally {
    fs.readFileSync = origReadFileSync
  }
}

const configWatchFiles = [
  tsconfigPath,
  join(webRoot, 'tsconfig.app.json'),
  resolve(webRoot, '../../tsconfig.base.json'),
  join(webRoot, 'package.json'),
  resolve(webRoot, '../../packages/loom/package.json'),
  resolve(webRoot, '../../pnpm-lock.yaml'),
]

function configSignature() {
  const hash = createHash('sha256')
  for (const file of configWatchFiles) {
    if (!existsSync(file)) continue
    const st = statSync(file, { bigint: true })
    hash.update(`${file}:${st.mtimeNs}:${st.size}\0`)
  }
  return hash.digest('hex')
}

function statKey(fileName) {
  try {
    const st = statSync(fileName, { bigint: true })
    return `${st.mtimeNs}:${st.size}:${st.ino}`
  } catch {
    return undefined
  }
}

function isLibraryFile(fileName) {
  return fileName.includes('/node_modules/') && !fileName.includes('/node_modules/@southneuhof/')
}

const formatHost = {
  getCurrentDirectory: () => webRoot,
  getCanonicalFileName: (f) => f,
  getNewLine: () => '\n',
}

function createChecker() {
  let ts
  let lastConfigSig = ''
  const sourceCache = new Map()
  const textCache = new Map()
  let oldProgram
  let oldBuilder
  let vueOptions

  const configurePlugins = () => {
    vueOptions = core.createParsedCommandLine(ts, ts.sys, tsconfigPath.replace(/\\/g, '/')).vueOptions
  }

  const reset = () => {
    sourceCache.clear()
    textCache.clear()
    oldProgram = undefined
    oldBuilder = undefined
    lastConfigSig = configSignature()
    configurePlugins()
  }

  return function check() {
    if (!ts) {
      ts = loadVolarTypeScript((tsMod, options) => ({
        languagePlugins: [core.createVueLanguagePlugin(tsMod, options.options, vueOptions, (id) => id)],
      }))
      reset()
    } else {
      const sig = configSignature()
      if (sig !== lastConfigSig) reset()
    }

    const configFile = ts.readConfigFile(tsconfigPath, ts.sys.readFile)
    const extraFileExtensions = core.getAllExtensions(vueOptions).map((ext) => ({
      extension: ext.slice(1),
      isMixedContent: true,
      scriptKind: ts.ScriptKind.Deferred,
    }))
    const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, webRoot, { noEmit: true, incremental: true }, tsconfigPath, undefined, extraFileExtensions)
    if (!parsed.fileNames.length) {
      throw new Error(`No input files matched ${tsconfigPath}.`)
    }

    const compilerOptions = { ...parsed.options, noEmit: true }
    const baseHost = ts.createIncrementalCompilerHost(compilerOptions)
    const origReadFile = baseHost.readFile.bind(baseHost)
    const origGetSourceFile = baseHost.getSourceFile.bind(baseHost)

    const host = {
      ...baseHost,
      getCurrentDirectory: () => webRoot,
      readFile(fileName) {
        if (isLibraryFile(fileName)) {
          if (textCache.has(fileName)) return textCache.get(fileName)
          const text = origReadFile(fileName)
          textCache.set(fileName, text)
          return text
        }
        return origReadFile(fileName)
      },
      getSourceFile(fileName, languageVersionOrOptions, onError, shouldCreateNewSourceFile) {
        const key = isLibraryFile(fileName) ? 'lib' : statKey(fileName)
        if (!key) {
          sourceCache.delete(fileName)
          return undefined
        }
        const cached = sourceCache.get(fileName)
        if (!shouldCreateNewSourceFile && cached && cached.key === key) return cached.sf
        const sf = origGetSourceFile(fileName, languageVersionOrOptions, onError, true)
        if (!sf) {
          sourceCache.delete(fileName)
          return undefined
        }
        sourceCache.set(fileName, { key, sf })
        return sf
      },
    }

    const program = ts.createProgram({
      rootNames: parsed.fileNames,
      options: compilerOptions,
      host,
      oldProgram,
      configFileParsingDiagnostics: parsed.errors,
      projectReferences: parsed.projectReferences,
    })
    const builder = ts.createSemanticDiagnosticsBuilderProgram(program, host, oldBuilder)
    oldProgram = program
    oldBuilder = builder

    const diagnostics = ts.sortAndDeduplicateDiagnostics([
      ...parsed.errors,
      ...builder.getConfigFileParsingDiagnostics(),
      ...builder.getOptionsDiagnostics(),
      ...builder.getGlobalDiagnostics(),
      ...builder.getSyntacticDiagnostics(),
      ...builder.getSemanticDiagnostics(),
    ])
    const output = diagnostics.length ? ts.formatDiagnostics(diagnostics, formatHost) : ''
    return { code: diagnostics.length ? 2 : 0, output }
  }
}

mkdirSync(dirname(socketPath), { recursive: true })
rmSync(socketPath, { force: true })

const check = createChecker()
let timer
let running = Promise.resolve()

function resetIdle() {
  clearTimeout(timer)
  timer = setTimeout(() => shutdown(), idleMs)
  timer.unref?.()
}

const server = createServer((socket) => {
  resetIdle()
  let buf = ''
  socket.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    if (!buf.includes('\n')) return
    const cmd = buf.trim()
    if (cmd === 'PING') {
      socket.end(`${JSON.stringify({ ok: true, version: daemonVersion })}\n`)
      return
    }
    if (cmd === 'STOP') {
      socket.end(`${JSON.stringify({ ok: true })}\n`, () => shutdown())
      return
    }
    running = running.then(() => {
      resetIdle()
      const start = performance.now()
      try {
        const res = check()
        socket.end(`${JSON.stringify({ ...res, ms: Math.round(performance.now() - start) })}\n`)
      } catch (error) {
        socket.end(`${JSON.stringify({ code: 1, output: String(error instanceof Error ? (error.stack ?? error.message) : error), fatal: true })}\n`)
      }
    })
  })
})

function shutdown() {
  clearTimeout(timer)
  server.close(() => {
    rmSync(socketPath, { force: true })
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
server.listen(socketPath, () => {
  resetIdle()
})
