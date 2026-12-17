import { errorEnvelopeSchema, forScope } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireOrgIdentity, requirePermission } from '../../../../../../identity'
import { permissions } from '../../../../permissions/schema'
import { toggleMapping } from '../../../mapping'
import { rolePermissionSchema, roles } from '../../../schema'
import type { Scope, RouteArgs } from './$types'

const { defineRoute } = forScope<Scope>()

const change = (active: boolean) => async (args: RouteArgs) => {
  const { roleId, permissionId } = args.params
  const { userId: actor } = await requireOrgIdentity(args)
  const { id, permissionCode, name, description } = await toggleMapping({
    active,
    actor,
    inactiveError: 'permission_inactive',
    target: { kind: 'permission', roleId, permissionId },
    load: async (tx) => (await tx.select({
      id: permissions.id,
      permissionCode: permissions.permissionCode,
      name: permissions.name,
      description: permissions.description,
      active: permissions.active,
    }).from(permissions).innerJoin(roles, eq(roles.id, roleId)).where(eq(permissions.id, permissionId)))[0],
  })
  return { data: { id, permissionCode, name, description, assigned: active } }
}

const response = z.object({ data: rolePermissionSchema })

export const PUT = defineRoute({
  ...requirePermission('create-role-permissions'),
  response,
  errors: { 422: errorEnvelopeSchema.extend({ error: z.literal('permission_inactive') }) },
  action: change(true),
})
export const DELETE = defineRoute({ ...requirePermission('delete-role-permissions'), response, action: change(false) })
