import { deleteRoute, errorEnvelopeSchema, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { invalidateIdentityCache, requirePermission } from '../../../../../identity'
import { roleAssignments, roles } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('delete-roles'),
  errors: {
    409: errorEnvelopeSchema.extend({
      error: z.literal('role_in_use'),
      details: z.object({ assignmentCount: z.number().int().positive() }),
    }),
  },
  run: async ({ state }) => {
    const where = and(eq(roles.id, state.id), ...state.where as SQL[])
    await getDb().transaction(async (tx) => {
      const [role] = await tx.select({ id: roles.id }).from(roles).where(where).limit(1).for('update')
      if (!role) throw notFound()
      const [{ assignmentCount }] = await tx
        .select({ assignmentCount: count() })
        .from(roleAssignments)
        .where(and(eq(roleAssignments.roleId, state.id), eq(roleAssignments.active, true)))
      if (assignmentCount) throw new HttpError(409, 'role_in_use', {
        message: 'The role has active assignments.',
        details: { assignmentCount },
      })
      await tx.delete(roleAssignments).where(eq(roleAssignments.roleId, state.id))
      const deleted = await tx.delete(roles).where(where).returning({ id: roles.id })
      if (!deleted[0]) throw notFound()
    })
    invalidateIdentityCache()
  },
})
