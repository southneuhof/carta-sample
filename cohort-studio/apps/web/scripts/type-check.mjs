import { spawn, spawnSync } from 'node:child_process'
import { existsSync, rmSync, statSync } from 'node:fs'
import { createConnection } from 'node:net'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { syncApiContract } from './sync-api-contract.mjs'

const webRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const vueTscBin = join(webRoot, 'node_modules/.bin/vue-tsc')
const daemonScript = join(webRoot, 'scripts/type-check-daemon.mjs')
const expectedVersion = statSync(daemonScript, { bigint: true }).mtimeNs.toString()
const socketPath = process.env.CARTA_VUE_TSC_SOCKET || join(webRoot, 'node_modules/.cache/vue-tsc-daemon.sock')
const useDaemon = !process.env.CI && !process.argv.includes('--no-daemon')

function queryDaemon(command, timeoutMs = 120_000) {
  return new Promise((resolveQuery, rejectQuery) => {
    const socket = createConnection(socketPath)
    let data = ''
    const timer = setTimeout(() => {
      socket.destroy()
      rejectQuery(new Error('Daemon request timed out.'))
    }, timeoutMs)
    socket.once('error', (err) => {
      clearTimeout(timer)
      rejectQuery(err)
    })
    socket.once('connect', () => {
      socket.write(`${command}\n`)
    })
    socket.on('data', (chunk) => {
      data += chunk.toString('utf8')
    })
    socket.once('end', () => {
      clearTimeout(timer)
      try {
        resolveQuery(JSON.parse(data))
      } catch (err) {
        rejectQuery(err)
      }
    })
  })
}

async function ensureDaemon() {
  try {
    const ping = await queryDaemon('PING', 1_000)
    if (ping.version === expectedVersion) return true
    await queryDaemon('STOP', 1_000).catch(() => {})
    await new Promise((r) => setTimeout(r, 100))
  } catch {
    if (existsSync(socketPath)) rmSync(socketPath, { force: true })
  }
  const child = spawn(process.execPath, [daemonScript], {
    cwd: webRoot,
    env: { ...process.env, CARTA_VUE_TSC_SOCKET: socketPath },
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    try {
      const ping = await queryDaemon('PING', 500)
      if (ping.version === expectedVersion) return true
    } catch {
      await new Promise((r) => setTimeout(r, 50))
    }
  }
  return false
}

function runOneShot() {
  const check = spawnSync(vueTscBin, ['--noEmit', '--incremental', '-p', 'tsconfig.vitest.json'], { cwd: webRoot, stdio: 'inherit' })
  if (check.error) throw check.error
  process.exit(check.status ?? 0)
}

await syncApiContract()
const routes = spawnSync(process.execPath, [join(webRoot, 'scripts/generate-route-types.mjs')], { cwd: webRoot, stdio: 'inherit' })
if (routes.status !== 0) process.exit(routes.status ?? 1)

if (!useDaemon) runOneShot()

try {
  if (!(await ensureDaemon())) runOneShot()
  const res = await queryDaemon('CHECK')
  if (res.fatal) runOneShot()
  if (res.output) process.stdout.write(res.output)
  process.exit(res.code ?? 0)
} catch {
  runOneShot()
}
