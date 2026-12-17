import { errorEnvelopeSchema, forScope } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { requireOrgIdentity, requirePermission } from '../../../../../../identity'
import { listRoleAssignments, roleAssignmentsResponse, toggleMapping } from '../../../../roles/mapping'
import { roles } from '../../../../roles/schema'
import { users } from '../../../schema'
import type { Scope, RouteArgs } from './$types'

const { defineRoute } = forScope<Scope>()

const change = (active: boolean) => async (args: RouteArgs) => {
  const { userId, roleId } = args.params
  const { userId: actor } = await requireOrgIdentity(args)
  await toggleMapping({
    active,
    actor,
    inactiveError: 'role_inactive',
    cacheUserId: userId,
    target: { kind: 'assignment', userId, roleId },
    load: async (tx) => (await tx.select({ active: roles.active }).from(roles)
      .innerJoin(users, eq(users.id, userId)).where(eq(roles.id, roleId)))[0],
  })
  return { data: await listRoleAssignments(userId) }
}

export const PUT = defineRoute({
  ...requirePermission('create-role-assignments'),
  response: roleAssignmentsResponse,
  errors: { 422: errorEnvelopeSchema.extend({ error: z.literal('role_inactive') }) },
  action: change(true),
})
export const DELETE = defineRoute({
  ...requirePermission('delete-role-assignments'),
  response: roleAssignmentsResponse,
  action: change(false),
})
