import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { inspections, inspectionSelectSchema, inspectionStatusChangeSchema } from '../../schema'

export const POST = defineRoute({
  ...requirePermission('write-inspections'),
  params: z.object({ id: z.string().min(1) }),
  input: inspectionStatusChangeSchema,
  response: z.object({ data: inspectionSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(inspections)
        .where(eq(inspections.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Inspection not found.')

      if (existing.status !== 'scheduled') {
        throw new HttpError(409, 'INSPECTION_LOCKED', { message: 'Completed or cancelled inspections cannot be changed.' })
      }

      const [row] = await tx
        .update(inspections)
        .set({
          status: input.status,
          updatedByUserId: actor.userId,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(inspections.id, existing.id))
        .returning()

      return row
    })

    return { data: updated }
  },
})
