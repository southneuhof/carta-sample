import { defineRoute } from '@southneuhof/sprindle'
import { z } from 'zod/v4'

export const GET = defineRoute({
  response: z.object({ ok: z.literal(true) }),
  action: () => ({ ok: true as const }),
})
