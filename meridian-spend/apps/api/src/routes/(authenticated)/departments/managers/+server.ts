import { defineRoute } from '@southneuhof/sprindle'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { users } from '../../users/schema'

const managerOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
})

export const GET = defineRoute({
  ...requirePermission('read-departments'),
  response: z.object({ data: z.array(managerOptionSchema) }),
  action: async () => {
    const rows = await getDb()
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.statusCode, 'active'))
      .orderBy(asc(users.name), asc(users.id))
    return { data: rows }
  },
})
