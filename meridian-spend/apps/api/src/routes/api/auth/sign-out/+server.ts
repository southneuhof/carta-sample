import { defineRoute, errorEnvelopeSchema } from '@southneuhof/sprindle'
import type { TypedResponse } from 'hono'
import { z } from 'zod/v4'
import { authResponse } from '../../../auth/auth'

export const POST = defineRoute({
  response: { schema: z.object({ success: z.literal(true) }), headers: { 'Set-Cookie': z.string() } },
  errors: { 429: errorEnvelopeSchema },
  action: async ({ c }) => {
    const raw = c.req.raw
    const request = raw.headers.get('Content-Length') === '0'
      ? new Request(raw.url, { method: raw.method, headers: raw.headers, signal: raw.signal })
      : raw
    return await authResponse(request) as Response & TypedResponse<{ success: boolean }, 200, 'json'>
  },
})
