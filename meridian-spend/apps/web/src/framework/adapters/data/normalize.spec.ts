import { WriteRefreshError } from '@southneuhof/loom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../api'
import { normalizeError } from './normalize'

describe('collection and record responses', () => {
  const load = api.collection('/roles/list')

  afterEach(() => vi.unstubAllGlobals())

  it.each([null, {}, { data: null }, { data: {} }])('rejects malformed collections: %j', async (payload) => {
    vi.stubGlobal('fetch', async () => Response.json(payload))
    await expect(load()).rejects.toThrow('invalid collection envelope')
  })

  it.each([null, { total: -1 }, { page: 0 }, { pageSize: 1.5 }, { total: Number.MAX_SAFE_INTEGER + 1 }, { page: '1' }])('rejects invalid metadata: %j', async (invalid) => {
    const meta = invalid && { page: 1, pageSize: 10, total: 12, ...invalid }
    vi.stubGlobal('fetch', async () => Response.json({ data: [], meta }))
    await expect(load()).rejects.toThrow('invalid collection metadata')
  })

  it('keeps unpaged lists and the context of empty pages', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ data: [] }))
    await expect(load()).resolves.toEqual({ data: [] })
    const page = { data: [], context: { team: 'sales' }, meta: { page: 1, pageSize: 10, total: 0 } }
    vi.stubGlobal('fetch', async () => Response.json(page))
    await expect(load()).resolves.toEqual({ ...page, meta: { ...page.meta, totalPage: 1 } })
  })

  it('rejects malformed rows and missing record envelopes', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ data: [{ id: 'partial' }] }))
    await expect(load()).rejects.toMatchObject({ name: 'ZodError' })
    vi.stubGlobal('fetch', async () => Response.json({ id: 'unwrapped' }))
    await expect(api.record('/roles/detail/{id}')({ id: '1' })).rejects.toMatchObject({ name: 'ZodError' })
  })
})

describe('web data adapter', () => {
  it('keeps post-write error details when it normalizes the message', () => {
    const error = Object.assign(new Error('The write may have completed.'), {
      code: 'RESOURCE_RESULT_INVALID',
      operation: 'update',
      retryable: false,
      postWrite: true,
    })

    expect(normalizeError(error)).toEqual({
      message: 'The write may have completed.',
      code: 'RESOURCE_RESULT_INVALID',
      operation: 'update',
      retryable: false,
      postWrite: true,
    })
  })

  it('preserves read recovery for a confirmed deletion with no return value', async () => {
    const refresh = vi.fn(async () => {})
    const cause = new Error('Refresh failed.')
    const error = new WriteRefreshError('delete', 'users', undefined, refresh, cause)
    const normalized = normalizeError(error)

    if (!(normalized instanceof WriteRefreshError)) throw new Error('The data adapter discarded the write outcome.')
    expect(normalized.result).toBeUndefined()
    expect(normalized.cause).toBe(cause)
    await normalized.refresh()
    expect(refresh).toHaveBeenCalledOnce()
  })
})
