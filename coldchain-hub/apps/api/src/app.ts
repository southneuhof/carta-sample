import { getTableColumns } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import { isZodError, validationError, zodErrorIssues, type DataWriteHook } from '@southneuhof/sprindle'
import { consoleLogger, installSprindle, requestContext, sprindleNotFound, sprindleOnError, type FileRouteManifest } from '@southneuhof/sprindle/hono'
import { pgAdapter } from '@southneuhof/sprindle/pg'
import { manifest } from '../.sprindle/routes.js'
import { getDb } from './db'
import { requireOrgIdentity } from './identity'
import { runWithAssetRequestUrl } from './storage/assets'

export { runWithAssetRequestUrl, storedAsset } from './storage/assets'

function findUniqueViolation(error: unknown): { constraint?: string } | undefined {
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    if ((current as { code?: unknown }).code === '23505') return current as { constraint?: string }
  }
  return undefined
}

async function onError(error: Error, c: Context) {
  const violation = findUniqueViolation(error)
  if (violation) {
    const column = (violation.constraint ?? '').replace(/_(?:unique|key)$/, '').split('_').pop()
    return sprindleOnError(validationError(column ? `${column} must be unique.` : 'The value already exists.'), c)
  }
  return sprindleOnError(isZodError(error) ? validationError(zodErrorIssues(error)) : error, c)
}

const auditStamp: DataWriteHook = async ({ c, entity, identity, operation }) => {
  const { userId } = await requireOrgIdentity({ c, identity })
  const columns = getTableColumns(entity.table as PgTable)
  const timestamp = new Date().toISOString()
  const values: Record<string, unknown> = {}
  if ('updatedByUserId' in columns) values.updatedByUserId = userId
  if ('updatedAt' in columns) values.updatedAt = timestamp
  if (operation === 'create') {
    if ('createdByUserId' in columns) values.createdByUserId = userId
    if ('createdAt' in columns) values.createdAt = timestamp
  }
  return values
}

export function createApp(routes: FileRouteManifest) {
  return installSprindle(
    new Hono()
      .onError(onError)
      .notFound(sprindleNotFound)
      .use('*', requestContext())
      .use('*', async (c, next) => { await runWithAssetRequestUrl(c.req.url, next) })
      .use('*', cors({
        origin: (origin) => origin,
        allowHeaders: ['Content-Type', 'Authorization'],
        allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        exposeHeaders: ['Set-Cookie', 'Content-Disposition'],
        credentials: true,
        maxAge: 86400,
      })),
    routes,
    { adapter: pgAdapter(getDb), context: { manifest: routes }, logger: consoleLogger, dataWrite: auditStamp },
  )
}

export const routeManifest = manifest
export const app = createApp(manifest)
export type AppType = typeof app
export default app
