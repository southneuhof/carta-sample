import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { app } from '../../../app'
import { closeDb, getDb } from '../../../db'
import { cleanupSessions, createSystemSession, testId as id } from '../../../testing/session'
import { getAuth, getSignUpAuth } from '../../auth/auth'
import { accounts, sessions } from '../../auth/schema'
import { roleAssignments, roles } from '../roles/schema'
import { users } from './schema'

const postCreate = (body: unknown, cookie = '') => app.request('/users/create', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
  body: JSON.stringify(body),
})

describe('user routes', () => {
  const createdEmails: string[] = []
  const extraRoles: string[] = []

  afterEach(async () => {
    vi.restoreAllMocks()
    if (createdEmails.length) await getDb().delete(users).where(inArray(users.email, createdEmails.splice(0)))
    if (extraRoles.length) await getDb().delete(roles).where(inArray(roles.id, extraRoles.splice(0)))
    await cleanupSessions()
  })
  afterAll(closeDb)

  it('creates users with roles, rejects duplicates, enforces permissions, and rejects invalid roles', async () => {
    const admin = await createSystemSession(['create-users'])
    const unprivileged = await createSystemSession([])
    const secondRoleId = id('second-role')
    const inactiveRoleId = id('inactive-role')
    extraRoles.push(secondRoleId, inactiveRoleId)
    await getDb().insert(roles).values([
      { id: secondRoleId, roleCode: id('second-role-code'), name: 'Second Role' },
      { id: inactiveRoleId, roleCode: id('inactive-role-code'), name: 'Inactive Role', active: false },
    ])

    const email = `${id('created')}@example.invalid`
    createdEmails.push(email)
    const payload = { name: 'Created User', email, password: 'password-123', roleIds: [admin.roleId, secondRoleId] }
    expect((await postCreate(payload)).status).toBe(401)
    expect((await postCreate(payload, unprivileged.cookie)).status).toBe(403)

    const created = await postCreate(payload, admin.cookie)
    expect(created.status).toBe(201)
    const user = (await created.json()).data
    expect(await getDb().select({ roleId: roleAssignments.roleId }).from(roleAssignments).where(eq(roleAssignments.userId, user.id))).toHaveLength(2)
    expect((await postCreate(payload, admin.cookie)).status).toBe(409)

    for (const [roleIds, status] of [[[admin.roleId, admin.roleId], 400], [[id('missing-role')], 422], [[inactiveRoleId], 422]] as const) {
      const badEmail = `${id('rejected')}@example.invalid`
      createdEmails.push(badEmail)
      expect((await postCreate({ name: 'Rejected', email: badEmail, password: 'password-123', roleIds }, admin.cookie)).status).toBe(status)
      expect(await getDb().select({ id: users.id }).from(users).where(eq(users.email, badEmail))).toHaveLength(0)
    }
  })

  it('compensates by removing Better Auth rows when role assignment fails post-signup', async () => {
    const db = getDb()
    const admin = await createSystemSession(['create-users'])
    const roleId = id('target-role')
    extraRoles.push(roleId)
    await db.insert(roles).values({ id: roleId, roleCode: id('target-role-code'), name: 'Target Role' })
    const api = getSignUpAuth().api
    const original = api.signUpEmail.bind(api)
    let createdUserId: string | undefined
    vi.spyOn(api, 'signUpEmail').mockImplementation(async (...args) => {
      const result = await original(...args)
      createdUserId = result.user?.id
      await db.update(roles).set({ active: false }).where(eq(roles.id, roleId))
      return result
    })

    const res = await postCreate({ name: 'Rolled Back', email: `${id('comp')}@example.invalid`, password: 'password-123', roleIds: [roleId] }, admin.cookie)
    expect(res.status).toBe(422)
    expect((await res.json()).error).toBe('roles_required')
    expect(createdUserId).toBeTruthy()
    expect(await db.select({ id: users.id }).from(users).where(eq(users.id, createdUserId!))).toHaveLength(0)
    expect(await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.userId, createdUserId!))).toHaveLength(0)
    expect(await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, createdUserId!))).toHaveLength(0)
  })

  it('deletes all sessions and invalidates cached identity when disabling an active user', async () => {
    const session = await createSystemSession(['update-users'])
    const second = await getAuth().api.signInEmail({ body: { email: session.email, password: 'test-password' }, returnHeaders: true })
    const secondCookie = second.headers.get('set-cookie')?.split(';')[0] ?? ''
    expect((await app.request('/me', { headers: { Cookie: session.cookie } })).status).toBe(200)
    expect(await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, session.userId))).toHaveLength(2)

    const res = await app.request(`/users/update/${session.userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: session.cookie },
      body: JSON.stringify({ statusCode: 'non_active' }),
    })
    expect(res.status).toBe(200)
    expect(await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, session.userId))).toHaveLength(0)
    expect((await app.request('/me', { headers: { Cookie: session.cookie } })).status).toBe(401)
    expect((await app.request('/files/object', { headers: { Cookie: secondCookie } })).status).toBe(401)
  })

  it('paginates users matching search and status filter', async () => {
    const { cookie } = await createSystemSession(['list-users'], 'user-list')
    const term = id('search')
    const rows = [
      { id: id('email-match'), name: 'B User', email: `${term}@example.invalid`, statusCode: 'active' },
      { id: id('name-match'), name: `A ${term}`, email: `${id('email')}@example.invalid`, statusCode: 'active' },
      { id: id('inactive'), name: `A ${term}`, email: `${id('email')}@example.invalid`, statusCode: 'non_active' },
      { id: term, name: 'Unmatched', email: `${id('email')}@example.invalid`, statusCode: 'active' },
    ] as const
    await getDb().insert(users).values([...rows])
    try {
      const list = (page: number, order = 'asc') => app.request(`/users/list?search=${term}&statusCode=active&pageSize=1&page=${page}&order=${order}`, { headers: { Cookie: cookie } })
      expect(await (await list(1)).json()).toMatchObject({ data: [{ id: rows[1].id }], meta: { page: 1, pageSize: 1, total: 2 } })
      expect(await (await list(2)).json()).toMatchObject({ data: [{ id: rows[0].id }], meta: { page: 2, pageSize: 1, total: 2 } })
      expect(await (await list(1, 'desc')).json()).toMatchObject({ data: [{ id: rows[0].id }], meta: { page: 1, pageSize: 1, total: 2 } })
    } finally {
      await getDb().delete(users).where(inArray(users.id, rows.map((row) => row.id)))
    }
  })
})
