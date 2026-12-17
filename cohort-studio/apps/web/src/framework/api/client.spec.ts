import { defineForm, defineResource, Form, FrameworkPlugin } from '@southneuhof/loom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { z } from 'zod/v4'
import { normalizeError } from '../adapters/data/normalize'
import { api, ApiError } from './index'

const deleteRole = api.mutate('DELETE', '/roles/delete/{id}')
const role = { params: { path: { id: 'role-1' } } }

afterEach(() => vi.unstubAllGlobals())

describe('Carta write outcomes', () => {
  it('preserves a definite conflict and the reason for blocking deletion when Loom normalizes the error', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json(
        {
          error: 'role_in_use',
          message: 'The role has active assignments.',
          issues: [{ path: ['roles', 0, 'id'], message: 'Remove the assignment first.' }],
          details: { assignmentCount: 3 },
        },
        { status: 409 }
      )
    )

    const error = await deleteRole(role).catch(normalizeError)
    expect(error).toEqual({
      code: 'role_in_use',
      message: 'The role has active assignments.',
      issues: [{ path: ['roles', 0, 'id'], message: 'Remove the assignment first.' }],
      details: { assignmentCount: 3 },
    })
  })

  it.each([408, 503, 200])('marks the write as unsafe to retry when HTTP %s does not confirm the result', async (status) => {
    vi.stubGlobal('fetch', async () => new Response('Unreadable JSON', { status }))

    await expect(deleteRole(role)).rejects.toMatchObject({
      status,
      retryable: false,
      postWrite: true,
      writeOutcome: 'uncertain',
    })
  })

  it('marks a lost connection as an uncertain write', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('Connection lost')
    })
    await expect(deleteRole(role)).rejects.toMatchObject({ message: 'Connection lost', retryable: false, writeOutcome: 'uncertain' })
  })
})

it('renders a Loom form with the generated role body schema', async () => {
  const form = defineForm({
    schema: api.bodySchema('POST', '/roles/create'),
    fields: { name: { renderer: 'text', label: 'Role name' } },
  })
  const app = createSSRApp({
    render: () => h(Form, { ...form, modelValue: { roleCode: 'viewer', name: 'Viewer' } }),
  }).use(FrameworkPlugin)

  await expect(renderToString(app)).resolves.toContain('value="Viewer"')
})

describe('Carta reads', () => {
  it('downloads a file and reports HTTP failures', async () => {
    const csv = 'name\nAda\n'
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(csv, { headers: { 'Content-Type': 'text/csv' } }))
      .mockResolvedValueOnce(Response.json({ error: 'forbidden' }, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
    vi.stubGlobal('fetch', fetch)

    const download = () => api.download('/files/object', { params: { query: { key: 'report.csv' } } })
    const file = await download()
    expect(file).toBeInstanceOf(Blob)
    expect(file.type).toBe('text/csv')
    await expect(file.text()).resolves.toBe(csv)
    await expect(download()).rejects.toMatchObject({ name: 'ApiError', status: 403, code: 'forbidden' })
    await expect(download()).rejects.toThrow(ApiError)
  })

  it('treats 404 as a missing record and preserves other read errors', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ error: 'forbidden' }, { status: 403 }))
    vi.stubGlobal('fetch', fetch)
    const load = api.record('/roles/detail/{id}', { params: { id: 'role-1' } })

    await expect(load()).resolves.toBeUndefined()
    await expect(load()).rejects.toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('uses named path parameters and Carta pagination on the role-permission list', async () => {
    vi.stubGlobal('fetch', async (request: Request) => {
      const url = new URL(request.url)
      const expected = new URL('/roles/role-1/permissions?page=3&pageSize=25&sort=permissionCode&order=desc', request.url)
      url.searchParams.sort()
      expected.searchParams.sort()
      if (url.href !== expected.href || request.credentials !== 'include') return new Response(null, { status: 400 })
      return Response.json({
        data: [{ id: 'permission-1', permissionCode: 'list-users', name: 'List users', description: null, assigned: true }],
        meta: { page: 3, pageSize: 25, total: 54 },
      })
    })

    interface PermissionsQuery {
      page: number
      pageSize: number
      sort: 'permissionCode' | 'name'
      order: 'asc' | 'desc'
    }
    const queryFields = {
      page: z.number(),
      pageSize: z.number(),
      order: z.enum(['asc', 'desc']),
    }
    const querySchema: z.ZodType<PermissionsQuery, PermissionsQuery> = z.object({ ...queryFields, sort: z.enum(['permissionCode', 'name']) })
    const path = '/roles/{roleId}/permissions'
    const scope = { key: 'role-permissions', identity: (record: { id: string; permissionCode: string }) => record.id }
    const list = { permission: null, columns: ['permissionCode'] as const, querySchema }
    const unparsed = defineResource({ ...scope, list: { ...list, load: api.collection(path) } })
    const parsed = defineResource({
      ...scope,
      list: { ...list, load: api.collection(path, { querySchema: z.object({ ...queryFields, sort: z.literal('permissionCode') }) }) },
    })
    const context = {
      query: querySchema.parse({ page: 3, pageSize: 25, sort: 'permissionCode', order: 'desc' }),
      searchParameters: { roleId: 'role-1' },
    }

    for (const resource of [unparsed, parsed]) {
      const result = await resource.list?.load(context)
      expect(result?.data).toMatchObject([{ id: 'permission-1', assigned: true }])
      expect(result?.meta).toEqual({ page: 3, pageSize: 25, total: 54, totalPage: 3 })
    }
    await expect(parsed.list?.load({ ...context, query: { ...context.query, sort: 'name' } })).rejects.toBeInstanceOf(z.ZodError)
  })
})
