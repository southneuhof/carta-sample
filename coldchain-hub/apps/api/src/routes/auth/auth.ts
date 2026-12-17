import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth/minimal'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb, type Db } from '../../db'
import { users } from '../(authenticated)/users/schema'
import { accounts, sessions, verifications } from './schema'

const schema = { users, sessions, accounts, verifications }

function requiredEnv(name: 'BETTER_AUTH_SECRET' | 'BETTER_AUTH_URL') {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is required.`)
  return value
}

function createAuth(db: Db, allowSignUp: boolean) {
  const adapter = drizzleAdapter(db, { provider: 'pg', schema, usePlural: true })
  return betterAuth({
    secret: requiredEnv('BETTER_AUTH_SECRET'),
    baseURL: requiredEnv('BETTER_AUTH_URL'),
    trustedOrigins: process.env.APP_ORIGIN ? [process.env.APP_ORIGIN] : [],
    database: (options) => {
      const database = adapter(options)
      const findOne = database.findOne
      database.findOne = async <T>(args: Parameters<typeof findOne>[0]): Promise<T | null> => {
        const [filter] = args.where
        if (args.model !== 'session' || args.join?.user !== true || args.select ||
          args.where.length !== 1 || filter?.field !== 'token' ||
          (filter.operator && filter.operator !== 'eq') || typeof filter.value !== 'string') return findOne<T>(args)

        const [row] = await db.select({
          session: sessions,
          user: { id: users.id, name: users.name, email: users.email, emailVerified: users.emailVerified, image: users.image, createdAt: users.createdAt, updatedAt: users.updatedAt },
        }).from(sessions)
          .innerJoin(users, and(eq(users.id, sessions.userId), eq(users.statusCode, 'active')))
          .where(eq(sessions.token, filter.value))
        return row ? { ...row.session, user: row.user } as T : null
      }
      return database
    },
    emailAndPassword: { enabled: true, disableSignUp: !allowSignUp },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const [user] = await db.select({ statusCode: users.statusCode }).from(users).where(eq(users.id, session.userId)).limit(1)
            return user?.statusCode === 'active'
          },
        },
      },
    },
  })
}

type AuthInstance = ReturnType<typeof createAuth>
const instances = { standard: new WeakMap<Db, AuthInstance>(), signUp: new WeakMap<Db, AuthInstance>() }

function resolveAuth(allowSignUp: boolean) {
  const db = getDb()
  const cache = allowSignUp ? instances.signUp : instances.standard
  const current = cache.get(db) ?? createAuth(db, allowSignUp)
  cache.set(db, current)
  return current
}

export const getAuth = () => resolveAuth(false)
export const getSignUpAuth = () => resolveAuth(true)

const providerErrorSchema = z.object({ code: z.string().optional(), message: z.string().optional() })

export async function authResponse(request: Request) {
  const response = await getAuth().handler(request)
  if (response.status < 400) return response
  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  headers.delete('Content-Type')
  const options = { status: response.status, headers }
  if (response.status >= 500) return Response.json({ error: 'internal_error' }, options)
  const { data } = providerErrorSchema.safeParse(await response.json().catch(() => undefined))
  return Response.json({ error: data?.code ?? 'auth_error', ...(data?.message ? { message: data.message } : {}) }, options)
}
