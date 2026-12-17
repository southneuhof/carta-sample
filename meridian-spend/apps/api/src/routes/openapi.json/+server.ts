import { compileOpenApi, forScope, type ScopeView } from '@southneuhof/sprindle'
import type { FileRouteManifest } from '@southneuhof/sprindle/hono'
import { etag } from 'hono/etag'
import { z } from 'zod/v4'

const { defineRoute } = forScope<ScopeView<{ manifest: FileRouteManifest }>>()
const documents = new WeakMap<FileRouteManifest, string>()

export const GET = defineRoute({
  response: {
    schema: z.object({
      openapi: z.literal('3.1.0'),
      info: z.object({ title: z.string(), version: z.string() }),
      paths: z.record(z.string(), z.record(z.string(), z.unknown())),
      components: z.object({ schemas: z.record(z.string(), z.record(z.string(), z.unknown())) }),
    }),
    headers: { ETag: z.string(), 'Cache-Control': z.string() },
  },
  errors: { 304: z.void() },
  middleware: [etag()],
  action: ({ context: { manifest } }): Response => {
    let body = documents.get(manifest)
    if (!body) {
      body = JSON.stringify(compileOpenApi(manifest, { title: 'Carta API', version: '0.0.0' }))
      documents.set(manifest, body)
    }
    return new Response(body, {
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
        'Content-Type': 'application/json; charset=utf-8',
      },
    })
  },
})
