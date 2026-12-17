import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createConnection } from 'node:net'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('..', import.meta.url))
const typeCheckScript = resolve(root, 'apps/web/scripts/type-check.mjs')

function stopDaemon(socketPath) {
  return new Promise((done) => {
    const socket = createConnection(socketPath)
    socket.once('error', () => done())
    socket.once('connect', () => socket.end('STOP\n', () => done()))
  })
}

test('pull-on-request vue-tsc daemon catches template errors with zero staleness across edits', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'vue-tsc-daemon-'))
  const socketPath = join(dir, 'daemon.sock')
  const probeFile = resolve(root, 'apps/web/src/__daemon_staleness_test__.vue')
  t.after(async () => {
    rmSync(probeFile, { force: true })
    await stopDaemon(socketPath)
    rmSync(dir, { recursive: true, force: true })
  })

  const runCheck = async () => {
    try {
      const { stdout, stderr } = await exec(process.execPath, [typeCheckScript], {
        cwd: root,
        env: { ...process.env, CI: '', CARTA_VUE_TSC_SOCKET: socketPath, CARTA_VUE_TSC_IDLE_MS: '60000' },
        timeout: 90_000,
      })
      return { code: 0, output: stdout + stderr }
    } catch (error) {
      return { code: error.code ?? 1, output: String(error.stdout ?? '') + String(error.stderr ?? '') }
    }
  }

  const warm = await runCheck()
  assert.equal(warm.code, 0, warm.output)

  writeFileSync(
    probeFile,
    `<script setup lang="ts">\nimport { Icon, ListView } from '@southneuhof/loom'\nconst n: number = 'bad'\nvoid n\n</script>\n<template>\n  <Icon name="plus" />\n  <ListView :unknownProp="123"><template #bad-slot /></ListView>\n</template>\n`,
  )
  const broken = await runCheck()
  assert.equal(broken.code, 2)
  assert.match(broken.output, /TS2322.*'string' is not assignable to type 'number'/)
  assert.match(broken.output, /TS2322.*'"plus"' is not assignable to type 'RemixIconName'/)
  assert.match(broken.output, /TS2353.*'unknownProp'/)
  assert.match(broken.output, /TS2339.*'bad-slot'/)

  writeFileSync(
    probeFile,
    `<script setup lang="ts">\nimport { Icon } from '@southneuhof/loom'\nconst n: number = 1\nvoid n\n</script>\n<template>\n  <Icon name="add" />\n</template>\n`,
  )
  const fixed = await runCheck()
  assert.equal(fixed.code, 0, fixed.output)

  rmSync(probeFile, { force: true })
  const cleaned = await runCheck()
  assert.equal(cleaned.code, 0, cleaned.output)
})
