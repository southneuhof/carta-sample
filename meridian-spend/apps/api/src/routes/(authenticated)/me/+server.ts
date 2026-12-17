import { defineRoute } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { requireOrgIdentity } from '../../../identity'
import { userStatusCodeSchema } from '../users/schema'

export const GET = defineRoute({
  response: z.object({
    data: z.object({
      userId: z.string(),
      user: z.object({ id: z.string(), name: z.string(), email: z.string(), statusCode: userStatusCodeSchema }),
      roleCodes: z.array(z.string()),
      permissions: z.array(z.string()),
    }),
  }),
  action: async (args) => {
    const identity = await requireOrgIdentity(args)
    return { data: { ...identity, permissions: [...identity.permissions] } }
  },
})
