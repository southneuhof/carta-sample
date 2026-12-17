import { closeSync, mkdirSync, openSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export type DatabaseTarget =
  | { kind: 'postgres'; connectionString: string; hostname: string; port: string; database: string; key: string }
  | { kind: 'pglite'; connectionString: string; directory: string; database: string; key: string }

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const targetOverrides = new Set(['host', 'hostaddr', 'port', 'database', 'dbname', 'service'])

export function parseDatabaseTarget(value: string, baseDir: string = workspaceRoot): DatabaseTarget {
  if (value.startsWith('pglite://')) {
    const rawPath = value.slice('pglite://'.length)
    if (!rawPath || !rawPath.trim() || rawPath.startsWith('memory://') || rawPath.includes('?') || rawPath.includes('#')) {
      throw new Error('DATABASE_URL for PGlite must name a local directory path without query or fragment.')
    }
    const rawName = basename(rawPath)
    if (!rawName || rawName === '.' || rawName === '..') {
      throw new Error('DATABASE_URL for PGlite must name a database directory.')
    }
    const directory = resolve(baseDir, rawPath)
    const database = basename(directory)
    if (!database || database === '.' || database === '..') {
      throw new Error('DATABASE_URL for PGlite must name a database directory.')
    }
    return { kind: 'pglite', connectionString: value, directory, database, key: `pglite:${directory}` }
  }

  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('DATABASE_URL must be a PostgreSQL or PGlite URL.')
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error('DATABASE_URL must be a PostgreSQL or PGlite URL.')
  }
  if ([...url.searchParams.keys()].some((key) => targetOverrides.has(key.toLowerCase()))) {
    throw new Error('DATABASE_URL query parameters cannot override the declared test target.')
  }
  const database = decodeURIComponent(url.pathname.slice(1))
  if (!database || database.includes('/')) {
    throw new Error('DATABASE_URL must name one database.')
  }
  const hostname = url.hostname.toLowerCase()
  const port = url.port || '5432'
  const comparisonHost = ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? 'loopback' : hostname
  return { kind: 'postgres', connectionString: value, hostname, port, database, key: `${comparisonHost}:${port}/${database}` }
}

export function assertDatabaseAllowed(target: DatabaseTarget): void {
  if (target.kind === 'pglite' && (process.env.NODE_ENV === 'production' || process.env.CARTA_PRODUCTION_BUNDLE === '1')) {
    throw new Error('Embedded PGlite is not allowed in production. Set DATABASE_URL to a PostgreSQL URL.')
  }
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function writeLockFile(lockPath: string): void {
  const fd = openSync(lockPath, 'wx')
  try {
    writeFileSync(fd, `${process.pid}\n`)
  } finally {
    closeSync(fd)
  }
}

export function acquirePgliteLock(directory: string): () => void {
  const lockPath = `${directory}.carta.lock`
  mkdirSync(dirname(directory), { recursive: true })

  try {
    writeLockFile(lockPath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    let existing = ''
    try {
      existing = readFileSync(lockPath, 'utf8').trim()
    } catch (readError) {
      if ((readError as NodeJS.ErrnoException).code !== 'ENOENT') throw readError
    }
    const pid = /^\d+$/.test(existing) ? Number(existing) : NaN
    if (isPidAlive(pid)) {
      throw new Error(`Embedded PGlite database at ${directory} is in use by process ${pid}. Stop the running process (such as pnpm dev) and retry.`)
    }
    rmSync(lockPath, { force: true })
    try {
      writeLockFile(lockPath)
    } catch (retryError) {
      if ((retryError as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error(`Embedded PGlite database at ${directory} is in use by another process. Stop the running process (such as pnpm dev) and retry.`)
      }
      throw retryError
    }
  }

  let released = false
  const release = () => {
    if (released) return
    released = true
    process.off('exit', release)
    try {
      unlinkSync(lockPath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  process.once('exit', release)
  return release
}
