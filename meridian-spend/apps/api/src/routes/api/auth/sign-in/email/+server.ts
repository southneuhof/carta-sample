import { defineRoute, errorEnvelopeSchema } from '@southneuhof/sprindle'
import type { TypedResponse } from 'hono'
import { cloneRawRequest } from 'hono/request'
import { z } from 'zod/v4'
import { authResponse } from '../../../../auth/auth'
import { authUserSchema } from '../../../../auth/schema'

const signInOutput = z.object({
  redirect: z.boolean(),
  token: z.string(),
  url: z.string().optional(),
  user: authUserSchema,
})

const signInInput = z.object({
  email: z.string(),
  password: z.string(),
  callbackURL: z.string().optional(),
  rememberMe: z.boolean().optional(),
})

export const POST = defineRoute({
  input: signInInput,
  form: signInInput,
  response: { schema: signInOutput, headers: { Location: z.string(), 'Set-Cookie': z.string() } },
  errors: { 429: errorEnvelopeSchema },
  middleware: [async (c, next) => {
    const mediaType = c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase()
    if (mediaType === 'application/x-www-form-urlencoded') return authResponse(c.req.raw)
    await next()
  }],
  action: async ({ c }) => await authResponse(await cloneRawRequest(c.req)) as Response & TypedResponse<z.output<typeof signInOutput>, 200, 'json'>,
})
