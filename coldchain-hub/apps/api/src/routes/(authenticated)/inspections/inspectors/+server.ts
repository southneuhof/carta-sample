import { defineRoute } from '@southneuhof/sprindle'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { users } from '../../users/schema'
import { inspectorOptionSchema } from '../schema'

export const GET = defineRoute({
  ...requirePermission('read-inspections'),
  response: z.object({ data: z.array(inspectorOptionSchema) }),
  action: async () => {
    const rows = await getDb()
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.statusCode, 'active'))
      .orderBy(asc(users.name), asc(users.email))

    return { data: rows }
  },
})
