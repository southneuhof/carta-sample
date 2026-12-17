import { afterAll, expect, it } from 'vitest'
import { and, eq, inArray } from 'drizzle-orm'
import { app } from '../../../app'
import { getDb } from '../../../db'
import { closeTestDb, createSystemSession, testId } from '../../../testing/session'
import { permissions } from '../permissions/schema'
import { roleAssignments, rolePermissions, roles } from './schema'
import { users } from '../users/schema'

afterAll(closeTestDb)

it('paginates active permissions and toggles role-permission mappings with authorization', async () => {
  const db = getDb()
  const admin = await createSystemSession(['list-role-permissions', 'create-role-permissions', 'delete-role-permissions'])
  const reader = await createSystemSession(['list-role-permissions'])
  const roleId = testId('mapping-role')
  const prefix = testId('mapping-permission')
  const fixtures = Array.from({ length: 12 }, (_, i) => ({
    id: `${prefix}-${String(i).padStart(2, '0')}`,
    permissionCode: `${prefix}-${String(i).padStart(2, '0')}`,
    name: 'Same name',
    description: `${prefix} description`,
    active: i < 11,
  }))
  const req = (query = '', cookie = admin.cookie) => app.request(`/roles/${roleId}/permissions${query}`, { headers: { Cookie: cookie } })
  const write = (method: string, cookie = admin.cookie) => app.request(`/roles/${roleId}/permissions/${fixtures[0]!.id}`, { method, headers: { Cookie: cookie } })
  const stored = () => db.select().from(rolePermissions).where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionId, fixtures[0]!.id)))
  try {
    await db.insert(roles).values({ id: roleId, roleCode: roleId, name: 'Mapping role' })
    await db.insert(permissions).values(fixtures)
    expect(await (await req(`?search=${prefix}`)).json()).toMatchObject({ meta: { page: 1, pageSize: 10, total: 11 }, data: fixtures.slice(0, 10).map(({ id }) => ({ id, assigned: false })) })
    expect(await (await req(`?search=${prefix}&page=2&pageSize=10`)).json()).toMatchObject({ meta: { page: 2, pageSize: 10, total: 11 }, data: [{ id: fixtures[10]!.id }] })
    expect(await (await req(`?search=${prefix}&pageSize=2&sort=permissionCode&order=desc`)).json()).toMatchObject({ data: [{ id: fixtures[10]!.id }, { id: fixtures[9]!.id }] })
    expect((await req('?page=0')).status).toBe(400)
    expect((await req('?sort=unknown')).status).toBe(400)
    expect((await req('', '')).status).toBe(401)
    expect((await write('PUT', reader.cookie)).status).toBe(403)
    expect(await stored()).toEqual([])

    expect(await (await write('PUT')).json()).toMatchObject({ data: { id: fixtures[0]!.id, assigned: true } })
    const original = await stored()
    expect(original).toMatchObject([{ active: true, createdByUserId: admin.userId }])
    expect((await write('PUT')).status).toBe(200)
    expect((await write('DELETE', reader.cookie)).status).toBe(403)
    expect(await stored()).toEqual(original)

    expect(await (await write('DELETE')).json()).toMatchObject({ data: { id: fixtures[0]!.id, assigned: false } })
    expect(await stored()).toMatchObject([{ active: false }])
    expect((await write('PUT')).status).toBe(200)
    expect(await stored()).toMatchObject([{ active: true, createdAt: original[0]!.createdAt, createdByUserId: admin.userId }])
  } finally {
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId))
    await db.delete(roles).where(eq(roles.id, roleId))
    await db.delete(permissions).where(inArray(permissions.id, fixtures.map(({ id }) => id)))
  }
}, 60_000)

it('changes role assignments only for the target user and invalidates live permissions', async () => {
  const db = getDb()
  const editor = await createSystemSession(['list-role-assignments', 'create-role-assignments', 'delete-role-assignments'])
  const reader = await createSystemSession(['list-role-assignments'])
  const targetSession = await createSystemSession([], 'assignment-target')
  const target = targetSession.userId
  const other = testId('other-user')
  const roleId = testId('assigned-role')
  const req = (userId: string, method = 'GET', cookie = editor.cookie) =>
    app.request(method === 'GET' ? `/users/${userId}/role-assignments` : `/users/${userId}/role-assignments/${roleId}`, { method, headers: { Cookie: cookie } })
  const stored = () => db.select().from(roleAssignments).where(eq(roleAssignments.roleId, roleId)).orderBy(roleAssignments.userId)
  const listUsers = () => app.request('/users/list', { headers: { Cookie: targetSession.cookie } })

  try {
    await db.insert(users).values({ id: other, name: other, email: `${other}@example.invalid` })
    await db.insert(roles).values({ id: roleId, roleCode: roleId, name: 'Assigned role' })
    await db.insert(permissions).values({ id: testId('perm'), permissionCode: 'list-users', name: 'List users' }).onConflictDoNothing()
    const [perm] = await db.select({ id: permissions.id }).from(permissions).where(eq(permissions.permissionCode, 'list-users'))
    await db.insert(rolePermissions).values({ roleId, permissionId: perm!.id })
    await db.insert(roleAssignments).values({ userId: other, roleId })

    expect((await listUsers()).status).toBe(403)
    expect((await req(target, 'PUT', reader.cookie)).status).toBe(403)
    expect((await (await req(target, 'PUT')).json()).data).toContainEqual(expect.objectContaining({ id: roleId, assigned: true }))
    expect((await listUsers()).status).toBe(200)
    const original = await stored()
    expect(original).toMatchObject([{ userId: target, active: true }, { userId: other, active: true }])

    expect((await req(target, 'DELETE', reader.cookie)).status).toBe(403)
    expect((await (await req(target, 'DELETE')).json()).data).toContainEqual(expect.objectContaining({ id: roleId, assigned: false }))
    expect((await listUsers()).status).toBe(403)
    expect(await stored()).toMatchObject([{ userId: target, active: false }, { userId: other, active: true }])

    expect((await req(target, 'PUT')).status).toBe(200)
    expect(await stored()).toMatchObject([{ id: original[0]!.id, active: true, createdAt: original[0]!.createdAt, createdByUserId: editor.userId }, original[1]])
    expect((await listUsers()).status).toBe(200)
  } finally {
    await db.delete(roleAssignments).where(eq(roleAssignments.roleId, roleId))
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId))
    await db.delete(roles).where(eq(roles.id, roleId))
    await db.delete(users).where(eq(users.id, other))
  }
})

it('blocks deleting a role with active assignments and deletes once deactivated', async () => {
  const db = getDb()
  const actor = await createSystemSession(['delete-roles'], 'role-delete')
  const roleId = testId('role-in-use')
  const del = () => app.request(`/roles/delete/${roleId}`, { method: 'DELETE', headers: { Cookie: actor.cookie } })
  try {
    await db.insert(roles).values({ id: roleId, roleCode: roleId, name: 'Role in use' })
    await db.insert(roleAssignments).values({ userId: actor.userId, roleId })
    const blocked = await del()
    expect(blocked.status).toBe(409)
    expect(await blocked.json()).toEqual({ error: 'role_in_use', message: 'The role has active assignments.', details: { assignmentCount: 1 } })
    await db.update(roleAssignments).set({ active: false }).where(eq(roleAssignments.roleId, roleId))
    expect((await del()).status).toBe(200)
    expect(await db.select({ id: roles.id }).from(roles).where(eq(roles.id, roleId))).toEqual([])
  } finally {
    await db.delete(roleAssignments).where(eq(roleAssignments.roleId, roleId))
    await db.delete(roles).where(eq(roles.id, roleId))
  }
})
