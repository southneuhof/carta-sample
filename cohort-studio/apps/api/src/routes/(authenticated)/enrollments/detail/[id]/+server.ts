import { detail, notFound } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { loadEnrichedEnrollment } from '../../helpers'
import { enrollmentItemSchema } from '../../schema'

export const GET = detail({
  ...requirePermission('read-enrollments'),
  response: z.object({ data: enrollmentItemSchema }),
  run: async ({ state }) => {
    const record = await loadEnrichedEnrollment(getDb(), state.id)
    if (!record) throw notFound('Enrollment not found.')
    return record
  },
})
