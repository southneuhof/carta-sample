import { defineRoute, errorEnvelopeSchema } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { authResponse } from '../../../auth/auth'
import { authSessionSchema } from '../../../auth/schema'

export const GET = defineRoute({
  query: z.object({
    disableCookieCache: z.coerce.boolean().optional(),
    disableRefresh: z.coerce.boolean().optional(),
  }),
  response: { schema: authSessionSchema, headers: { 'Set-Cookie': z.string() } },
  errors: { 429: errorEnvelopeSchema },
  action: ({ c }) => authResponse(c.req.raw),
})
