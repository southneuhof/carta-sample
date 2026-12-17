import { eq } from 'drizzle-orm'
import { hashPassword } from 'better-auth/crypto'
import { closeDb, getDb } from '../db'
import { getAuth } from '../routes/auth/auth'
import { accounts } from '../routes/auth/schema'
import { permissions } from '../routes/(authenticated)/permissions/schema'
import { roleAssignments, rolePermissions, roles } from '../routes/(authenticated)/roles/schema'
import { users } from '../routes/(authenticated)/users/schema'

export type TestSession = { userId: string; roleId: string; email: string; cookie: string }

const fixtures: Array<{ userId: string; roleId: string }> = []
const PASSWORD = 'test-password'

export const testId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`

export async function createSystemSession(permissionCodes: readonly string[], label = 'test'): Promise<TestSession> {
  const db = getDb()
  const userId = testId(`${label}-user`)
  const roleId = testId(`${label}-role`)
  const email = `${userId}@example.invalid`

  fixtures.push({ userId, roleId })
  await db.insert(users).values({ id: userId, name: `${label} Test User`, email })
  await db.insert(accounts).values({ id: testId(`${label}-account`), accountId: userId, providerId: 'credential', userId, password: await hashPassword(PASSWORD) })
  await db.insert(roles).values({ id: roleId, roleCode: testId(`${label}-role-code`), name: `${label} Test Role` })
  for (const code of permissionCodes) {
    await db.insert(permissions).values({ id: testId('permission'), permissionCode: code, name: code }).onConflictDoNothing()
    const [row] = await db.select({ id: permissions.id }).from(permissions).where(eq(permissions.permissionCode, code)).limit(1)
    if (!row) throw new Error(`Permission fixture is missing: ${code}`)
    await db.insert(rolePermissions).values({ roleId, permissionId: row.id })
  }
  await db.insert(roleAssignments).values({ userId, roleId })

  const signedIn = await getAuth().api.signInEmail({ body: { email, password: PASSWORD }, returnHeaders: true })
  return { userId, roleId, email, cookie: signedIn.headers.get('set-cookie')?.split(';')[0] ?? '' }
}

export async function cleanupSessions() {
  while (fixtures.length) {
    const { userId, roleId } = fixtures.pop()!
    await getDb().delete(users).where(eq(users.id, userId))
    await getDb().delete(roles).where(eq(roles.id, roleId))
  }
}

export async function closeTestDb() {
  try { await cleanupSessions() } finally { await closeDb() }
}
