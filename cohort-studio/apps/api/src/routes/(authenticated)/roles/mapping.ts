import { HttpError, notFound } from '@southneuhof/sprindle'
import { and, eq, or, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb, type Tx } from '../../../db'
import { invalidateIdentityCache } from '../../../identity'
import { roleAssignments, rolePermissions, roles, roleSelectSchema } from './schema'

const roleAssignmentSchema = roleSelectSchema.pick({ id: true, roleCode: true, name: true, description: true, active: true })
  .extend({ assigned: z.boolean() })
export const roleAssignmentsResponse = z.object({ data: z.array(roleAssignmentSchema) })

export function listRoleAssignments(userId: string) {
  return getDb().select({
    id: roles.id,
    roleCode: roles.roleCode,
    name: roles.name,
    description: roles.description,
    active: roles.active,
    assigned: sql<boolean>`coalesce(${roleAssignments.active}, false)`,
  })
    .from(roles)
    .leftJoin(roleAssignments, and(eq(roleAssignments.roleId, roles.id), eq(roleAssignments.userId, userId)))
    .where(or(eq(roles.active, true), eq(roleAssignments.active, true)))
    .orderBy(roles.roleCode)
}

export async function toggleMapping<T extends { active: boolean }>(options: {
  active: boolean
  actor: string
  inactiveError: string
  cacheUserId?: string
  load: (tx: Tx) => Promise<T | undefined>
  target: { kind: 'permission'; roleId: string; permissionId: string } | { kind: 'assignment'; userId: string; roleId: string }
}): Promise<T> {
  const { active, actor, inactiveError, cacheUserId, load, target } = options
  const record = await getDb().transaction(async (tx) => {
    const found = await load(tx)
    if (!found) throw notFound()
    if (active && !found.active) throw new HttpError(422, inactiveError)
    const update = { active, updatedAt: new Date().toISOString(), updatedByUserId: actor }
    const audit = { active, createdByUserId: actor, updatedByUserId: actor }
    if (target.kind === 'permission') {
      const { roleId, permissionId } = target
      await (active
        ? tx.insert(rolePermissions).values({ roleId, permissionId, ...audit })
          .onConflictDoUpdate({ target: [rolePermissions.roleId, rolePermissions.permissionId], set: update, setWhere: eq(rolePermissions.active, false) })
        : tx.update(rolePermissions).set(update)
          .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionId, permissionId), eq(rolePermissions.active, true))))
    } else {
      const { userId, roleId } = target
      await (active
        ? tx.insert(roleAssignments).values({ userId, roleId, ...audit })
          .onConflictDoUpdate({ target: [roleAssignments.userId, roleAssignments.roleId], set: update, setWhere: eq(roleAssignments.active, false) })
        : tx.update(roleAssignments).set(update)
          .where(and(eq(roleAssignments.userId, userId), eq(roleAssignments.roleId, roleId), eq(roleAssignments.active, true))))
    }
    return found
  })
  invalidateIdentityCache(cacheUserId)
  return record
}
