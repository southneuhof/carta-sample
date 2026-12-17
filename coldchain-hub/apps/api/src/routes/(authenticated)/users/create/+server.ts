import { defineRoute, errorEnvelopeSchema, HttpError, isHttpError } from '@southneuhof/sprindle'
import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb, type DbOrTx } from '../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../identity'
import { projectImage } from '../../../../storage/assets'
import { getSignUpAuth } from '../../../auth/auth'
import { roleAssignments, roles } from '../../roles/schema'
import { createUserSchema, users, userSelectSchema } from '../schema'

async function requireActiveRoles(db: DbOrTx, roleIds: string[]) {
  const active = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.id, roleIds), eq(roles.active, true)))
  if (active.length !== roleIds.length) throw new HttpError(422, 'roles_required')
}

export const POST = defineRoute({
  input: createUserSchema,
  response: { status: 201, schema: z.object({ data: userSelectSchema }) },
  errors: {
    409: errorEnvelopeSchema.extend({ error: z.enum(['email_exists', 'user_create_failed']) }),
    422: errorEnvelopeSchema.extend({ error: z.enum(['roles_required', 'user_create_failed']) }),
  },
  ...requirePermission('create-users'),
  action: async (args) => {
    const { c, input } = args
    const { userId: actor } = await requireOrgIdentity(args)
    if ((await getDb().select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1))[0]) {
      return c.json({ error: 'email_exists' }, 409)
    }

    let userId: string | undefined
    try {
      await requireActiveRoles(getDb(), input.roleIds)
      const result = await getSignUpAuth().api.signUpEmail({
        body: { name: input.name, email: input.email, password: input.password },
      })
      userId = result.user?.id
      if (!userId) return c.json({ error: 'user_create_failed' }, 422)
      const [created] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1)
      if (!created) throw new HttpError(422, 'user_create_failed')
      const targetUserId = userId
      await getDb().transaction(async (tx) => {
        await requireActiveRoles(tx, input.roleIds)
        await tx.insert(roleAssignments).values(input.roleIds.map((roleId) => ({
          userId: targetUserId, roleId, active: true, createdByUserId: actor, updatedByUserId: actor,
        })))
      })
      return c.json({ data: userSelectSchema.parse(projectImage(created)) }, 201)
    } catch (error) {
      if (userId) await getDb().delete(users).where(eq(users.id, userId))
      if (isHttpError(error)) throw error
      return c.json({ error: 'user_create_failed' }, 409)
    }
  },
})
