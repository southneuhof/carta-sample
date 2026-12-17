import { defineRoute } from '@southneuhof/sprindle'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { users } from '../../users/schema'
import { instructorOptionSchema } from '../schema'

export const GET = defineRoute({
  ...requirePermission('read-cohorts'),
  response: z.object({ data: z.array(instructorOptionSchema) }),
  action: async () => {
    const rows = await getDb()
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.statusCode, 'active'))
      .orderBy(asc(users.name), asc(users.email))

    return { data: rows }
  },
})
