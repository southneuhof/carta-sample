import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { invalidateIdentityCache } from '../../../../api/src/identity'
import { users } from '../../../../api/src/routes/(authenticated)/users/schema'

const PERSONA_STORAGE_KEY = 'meridian-spend-demo-persona-v1'
const DEFAULT_PERSONA_EMAIL = 'admin@example.com'

export function getDemoPersonaEmail(): string {
  try {
    return localStorage.getItem(PERSONA_STORAGE_KEY) || DEFAULT_PERSONA_EMAIL
  } catch {
    return DEFAULT_PERSONA_EMAIL
  }
}

export function setDemoPersonaEmail(email: string) {
  try {
    localStorage.setItem(PERSONA_STORAGE_KEY, email)
  } catch (error) {
    console.warn('Unable to save demo persona:', error)
  }
  invalidateIdentityCache()
}

export function clearDemoPersonaEmail() {
  try {
    localStorage.removeItem(PERSONA_STORAGE_KEY)
  } catch (error) {
    console.warn('Unable to clear demo persona:', error)
  }
  invalidateIdentityCache()
}

async function resolveDemoSession() {
  const db = getDb()
  const email = getDemoPersonaEmail()
  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user && email !== DEFAULT_PERSONA_EMAIL) {
    ;[user] = await db.select().from(users).where(eq(users.email, DEFAULT_PERSONA_EMAIL)).limit(1)
  }
  if (!user) return null
  const now = new Date()
  return {
    user,
    session: {
      id: `demo-session-${user.id}`,
      userId: user.id,
      token: `demo-token-${user.id}`,
      expiresAt: new Date(now.getTime() + 86_400_000),
      createdAt: now,
      updatedAt: now,
    },
  }
}

async function createDemoUser(args: { body: { name: string; email: string; password?: string } }) {
  const db = getDb()
  const existing = (await db.select().from(users).where(eq(users.email, args.body.email)).limit(1))[0]
  if (existing) return { user: existing, token: `demo-token-${existing.id}` }
  const id = globalThis.crypto.randomUUID()
  const now = new Date()
  const [created] = await db
    .insert(users)
    .values({
      id,
      name: args.body.name,
      email: args.body.email,
      emailVerified: true,
      statusCode: 'active',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  return { user: created, token: `demo-token-${id}` }
}

const demoAuth = {
  api: {
    getSession: () => resolveDemoSession(),
    signUpEmail: createDemoUser,
  },
  handler: async (request: Request) => {
    const pathname = new URL(request.url).pathname
    if (pathname.endsWith('/sign-in/email') && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { email?: string }
      if (body.email) setDemoPersonaEmail(body.email)
      const session = await resolveDemoSession()
      if (!session) return Response.json({ error: 'invalid_credentials' }, { status: 401 })
      return Response.json({ redirect: false, token: session.session.token, user: session.user })
    }
    if (pathname.endsWith('/sign-out') && request.method === 'POST') {
      return Response.json({ success: true })
    }
    const session = await resolveDemoSession()
    return Response.json(session)
  },
}

export const getAuth = () => demoAuth
export const getSignUpAuth = () => demoAuth
export const authResponse = (request: Request) => demoAuth.handler(request)
