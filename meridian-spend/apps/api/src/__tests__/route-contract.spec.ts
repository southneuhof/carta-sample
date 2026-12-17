import { describe, expect, it } from 'vitest'
import type { OpenApiDocument } from '@southneuhof/sprindle'
import { app } from '../app'
import { permissionCatalog } from '../identity'

describe('HTTP route contract', () => {
  it('publishes a catalog permission for each administration operation', async () => {
    const response = await app.request('/openapi.json')
    expect(response.status).toBe(200)
    const etag = response.headers.get('etag')
    expect(etag).toBeTruthy()
    expect((await app.request('/openapi.json', { headers: { 'If-None-Match': etag! } })).status).toBe(304)
    const document: OpenApiDocument = await response.json()
    const grants = new Set<string>(permissionCatalog.map(([code]) => code))
    for (const [path, methods] of Object.entries(document.paths)) {
      if (!/^\/(users|roles|permissions)\//.test(path)) continue
      for (const [method, operation] of Object.entries(methods)) {
        const permission = (operation as Record<string, unknown>)['x-permission']
        expect(grants, `${method} ${path}`).toContain(permission)
      }
    }
  })

  it('keeps public and authenticated access boundaries', async () => {
    expect((await app.request('/health')).status).toBe(200)
    for (const path of ['/me', '/files', '/users/list', '/roles/list', '/permissions/list']) {
      expect((await app.request(path)).status).toBe(401)
    }
  })
})
