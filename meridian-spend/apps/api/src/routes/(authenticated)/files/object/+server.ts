import { defineRoute } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { createPresignedDownload, deleteObject } from '../../../../storage/s3'
import { uploadKey } from '../../../../storage/assets'

const deleteObjectSchema = z.object({ key: uploadKey })

export const GET = defineRoute({
  query: deleteObjectSchema,
  response: {
    status: 302,
    schema: z.void(),
    headers: { Location: z.string().url(), 'Cache-Control': z.string() },
  },
  action: async ({ c, query }) => {
    const signed = await createPresignedDownload(query.key)
    c.header('Cache-Control', 'private, max-age=600')
    return c.redirect(signed.url)
  },
})

export const DELETE = defineRoute({
  input: deleteObjectSchema,
  response: z.object({ ok: z.literal(true) }),
  action: async ({ input }) => {
    await deleteObject(input.key)
    return { ok: true as const }
  },
})
