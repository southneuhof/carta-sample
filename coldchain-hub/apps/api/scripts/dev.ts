import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { watch } from 'chokidar'

const root = fileURLToPath(new URL('../', import.meta.url))
const sprindleSrc = join(root, '../../packages/sprindle/src')
const source = watch([join(root, 'src'), join(root, '.env'), sprindleSrc], { ignoreInitial: true })
let server: { child: ChildProcess; closed: Promise<void> } | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let restart = Promise.resolve()
let stopping = false

function startServer() {
  const child = spawn(process.execPath, ['--import', 'tsx', '--env-file-if-exists=.env', 'src/server.ts'], {
    cwd: root,
    stdio: 'inherit',
  })
  const closed = new Promise<void>((resolve) => {
    child.once('error', console.error)
    child.once('close', () => {
      if (server?.child === child) server = undefined
      resolve()
    })
  })
  server = { child, closed }
}

async function stopServer() {
  if (!server) return
  const { child, closed } = server
  child.kill('SIGTERM')
  const timeout = setTimeout(() => child.kill('SIGKILL'), 2000)
  await closed
  clearTimeout(timeout)
}

function buildContract() {
  return new Promise<boolean>((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/build-contract.ts'], { cwd: root, stdio: 'inherit' })
    child.once('error', reject)
    child.once('close', (code) => resolve(code === 0))
  })
}

function scheduleRestart() {
  if (stopping) return
  clearTimeout(timer)
  timer = setTimeout(() => {
    restart = restart.then(async () => {
      if (stopping) return
      const built = await buildContract()
      if (stopping || !built) return
      await stopServer()
      if (!stopping) startServer()
    }).catch(console.error)
  }, 100)
}

source.on('all', scheduleRestart)
source.on('ready', scheduleRestart)
source.on('error', console.error)

async function stop(code: number) {
  if (stopping) return
  stopping = true
  clearTimeout(timer)
  await source.close()
  await restart
  await stopServer()
  process.exitCode = code
}

process.on('SIGINT', () => void stop(130))
process.on('SIGTERM', () => void stop(143))
