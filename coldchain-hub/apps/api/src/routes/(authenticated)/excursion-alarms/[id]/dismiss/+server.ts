import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { dismissExcursionAlarmSchema, excursionAlarms, excursionAlarmSelectSchema } from '../../schema'

export const POST = defineRoute({
  ...requirePermission('triage-excursion-alarms'),
  params: z.object({ id: z.string().min(1) }),
  input: dismissExcursionAlarmSchema,
  response: z.object({ data: excursionAlarmSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [alarm] = await tx
        .select()
        .from(excursionAlarms)
        .where(eq(excursionAlarms.id, params.id))
        .limit(1)
        .for('update')
      if (!alarm) throw notFound('Excursion alarm not found.')

      if (alarm.status !== 'new') {
        throw new HttpError(409, 'ALARM_ALREADY_TRIAGED', { message: 'This excursion alarm has already been triaged.' })
      }

      const now = new Date().toISOString()
      const [row] = await tx
        .update(excursionAlarms)
        .set({
          status: 'dismissed',
          dismissReason: input.dismissReason?.trim() || null,
          triagedByUserId: actor.userId,
          triagedAt: now,
          updatedAt: now,
        })
        .where(eq(excursionAlarms.id, alarm.id))
        .returning()

      return row
    })

    return { data: updated }
  },
})
