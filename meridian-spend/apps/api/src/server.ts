import { serve } from '@hono/node-server'
import { app } from './app'
import { closeDb, getDatabaseTarget, getDb } from './db'

const port = Number(process.env.API_PORT)
if (!port) throw new Error('API_PORT is not set.')

getDb()
const target = getDatabaseTarget()
if (target.kind === 'pglite') {
  console.log(`Using embedded PGlite at ${target.directory} for local development. Switch DATABASE_URL to PostgreSQL before deploying.`)
}
const server = serve({ fetch: app.fetch, port }, () => console.log(`Listening on port ${port}`))

let stopping = false
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (stopping) return
    stopping = true
    server.close((error) => {
      if (error) {
        console.error(error)
        process.exitCode = 1
      }
      void closeDb().catch((error) => {
        console.error(error)
        process.exitCode = 1
      })
    })
  })
}
