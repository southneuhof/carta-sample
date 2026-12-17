import { afterAll, describe, expect, it } from 'vitest'
import { hashPassword } from 'better-auth/crypto'
import { eq, inArray } from 'drizzle-orm'
import { app } from '../../app'
import { closeDb, getDb } from '../../db'
import { users } from '../(authenticated)/users/schema'
import { accounts, authSessionSchema, sessions } from './schema'

const id = (prefix: string) => `auth-route-test-${prefix}-${crypto.randomUUID()}`
const credentialIds: string[] = []

async function credentialUser(statusCode: 'active' | 'non_active') {
  const db = getDb()
  const userId = id(statusCode)
  credentialIds.push(userId)
  const email = `${userId}@example.invalid`
  await db.insert(users).values({ id: userId, name: 'Auth Test User', email, statusCode })
  await db.insert(accounts).values({ id: id('account'), accountId: userId, providerId: 'credential', userId, password: await hashPassword('test-password') })
  return { userId, email }
}

describe('authentication session admission', () => {
  afterAll(async () => {
    if (credentialIds.length) await getDb().delete(users).where(inArray(users.id, credentialIds))
    await closeDb()
  })

  it('creates sessions for active credentials and rejects inactive credentials', async () => {
    const active = await credentialUser('active')
    const inactive = await credentialUser('non_active')
    const origin = 'http://frontend.example:4173'
    const signIn = (email: string) => app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ email, password: 'test-password' }),
    })

    const activeRes = await signIn(active.email)
    expect(activeRes.status).toBe(200)
    expect(activeRes.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, active.userId))).toHaveLength(1)

    const inactiveRes = await signIn(inactive.email)
    expect(inactiveRes.status).toBe(401)
    expect(await inactiveRes.json()).toMatchObject({ error: 'FAILED_TO_CREATE_SESSION' })
    expect(await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, inactive.userId))).toHaveLength(0)
  })

  it('rejects replay of a warm session after sign-out', async () => {
    const user = await credentialUser('active')
    const origin = new URL(process.env.BETTER_AUTH_URL!).origin
    const signedIn = await app.request(new URL('/api/auth/sign-in/email', origin), {
      method: 'POST',
      headers: { Origin: origin },
      body: new URLSearchParams({ email: user.email, password: 'test-password' }),
    })
    expect(signedIn.status).toBe(200)
    const headers = { Cookie: signedIn.headers.getSetCookie().map((v) => v.split(';')[0]).join('; ') }
    const session = await app.request('/api/auth/get-session', { headers })
    expect(authSessionSchema.parse(await session.json())?.user.id).toBe(user.userId)
    expect((await app.request('/me', { headers })).status).toBe(200)
    expect((await app.request('/api/auth/sign-out', { method: 'POST', headers: { ...headers, 'Content-Length': '0' }, body: new Uint8Array() })).status).toBe(200)
    expect((await app.request('/files/object', { headers })).status).toBe(401)
  })
})
