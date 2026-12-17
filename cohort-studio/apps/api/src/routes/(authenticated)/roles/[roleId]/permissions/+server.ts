import { forScope, listMetaSchema, listQuery, notFound } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { permissions } from '../../../permissions/schema'
import { rolePermissions, rolePermissionSchema, roles } from '../../schema'
import type { Scope } from './$types'

const { defineRoute } = forScope<Scope>()

const querySchema = listQuery().extend({
  search: z.string().trim().optional(),
  sort: z.enum(['permissionCode', 'name', 'description', 'assigned']).default('permissionCode'),
})

export const GET = defineRoute({
  ...requirePermission('list-role-permissions'),
  query: querySchema,
  response: z.object({ data: z.array(rolePermissionSchema), meta: listMetaSchema }),
  action: async (args) => {
    const { query } = args
    const role = (await getDb().select({ id: roles.id }).from(roles).where(eq(roles.id, args.params.roleId)).limit(1))[0]
    if (!role) throw notFound()
    const search = query.search ? `%${query.search}%` : undefined
    const where = and(eq(permissions.active, true), search ? or(
      ilike(permissions.permissionCode, search),
      ilike(permissions.name, search),
      ilike(permissions.description, search),
    ) : undefined)
    const assigned = sql<boolean>`coalesce(${rolePermissions.active}, false)`
    const sortColumn = query.sort === 'assigned' ? assigned : permissions[query.sort]
    const offset = (query.page - 1) * query.pageSize
    const data = await getDb()
      .select({
        id: permissions.id,
        permissionCode: permissions.permissionCode,
        name: permissions.name,
        description: permissions.description,
        assigned,
      })
      .from(permissions)
      .leftJoin(rolePermissions, and(
        eq(rolePermissions.permissionId, permissions.id),
        eq(rolePermissions.roleId, args.params.roleId),
      ))
      .where(where)
      .orderBy(query.order === 'desc' ? desc(sortColumn) : asc(sortColumn), asc(permissions.id))
      .limit(query.pageSize)
      .offset(offset)
    const total = data.length < query.pageSize && (offset === 0 || data.length > 0)
      ? offset + data.length
      : (await getDb().select({ value: count() }).from(permissions).where(where))[0]!.value
    return { data, meta: { page: query.page, pageSize: query.pageSize, total } }
  },
})
