import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { pendingProfile, profile } from '@/test/identity'
import { allowsPermission, clearIdentity, identity, identityStatus, loadIdentity, refreshIdentity } from './identity'

const meGet = vi.fn<typeof fetch>()

describe('browser identity', () => {
  beforeEach(() => {
    meGet.mockReset()
    vi.stubGlobal('fetch', meGet)
  })

  afterEach(() => {
    clearIdentity()
    vi.unstubAllGlobals()
  })

  it('shares one in-flight /me request and builds memory permissions', async () => {
    const { promise, resolve } = pendingProfile()
    meGet.mockReturnValue(promise)
    const first = refreshIdentity()
    const second = loadIdentity()
    expect(meGet).toHaveBeenCalledOnce()

    resolve(profile('user-1', ['view-users', 'create-rtm']))
    await expect(first).resolves.toMatchObject({ userId: 'user-1' })
    await expect(second).resolves.toMatchObject({ userId: 'user-1' })
    expect(identityStatus.value).toBe('authenticated')
    expect(allowsPermission('view-users')).toBe(true)
    expect(allowsPermission('create-rtm')).toBe(true)
    expect(allowsPermission('update-users')).toBe(false)
  })

  it('refreshes identity and replaces the permission set', async () => {
    meGet.mockResolvedValueOnce(profile('user-1', ['create-users'])).mockResolvedValueOnce(profile('user-2', []))
    const canCreate = computed(() => allowsPermission('create-users'))

    expect(canCreate.value).toBe(false)
    await refreshIdentity()
    expect(canCreate.value).toBe(true)
    const refreshed = await refreshIdentity()

    expect(refreshed?.userId).toBe('user-2')
    expect(canCreate.value).toBe(false)
  })

  it('ignores an older response after a new session or logout', async () => {
    const old = pendingProfile()
    const latest = pendingProfile()
    meGet.mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise)
    const first = refreshIdentity()
    const second = refreshIdentity()
    old.resolve(profile('stale', ['admin']))
    await first
    expect(allowsPermission('admin')).toBe(false)
    const shared = loadIdentity()
    clearIdentity()
    latest.resolve(profile('signed-out', ['edit']))
    await expect(Promise.all([second, shared])).resolves.toEqual([null, null])
    expect(identityStatus.value).toBe('anonymous')
    expect(allowsPermission('edit')).toBe(false)
  })

  it('clears identity and permissions on logout', async () => {
    meGet.mockResolvedValue(profile('user-1', ['view-users']))
    await refreshIdentity()
    const canView = computed(() => allowsPermission('view-users'))
    expect(canView.value).toBe(true)

    clearIdentity()

    expect(identity.value).toBeNull()
    expect(identityStatus.value).toBe('anonymous')
    expect(canView.value).toBe(false)
  })

  it('maps a 401 to anonymous without marking the load failed', async () => {
    meGet.mockResolvedValue(Response.json({ error: 'unauthorized' }, { status: 401 }))

    await expect(refreshIdentity()).resolves.toBeNull()

    expect(identityStatus.value).toBe('anonymous')
  })

  it('keeps non-401 failures distinct from anonymous state', async () => {
    const error = new Error('network failure')
    meGet.mockRejectedValue(error)

    await expect(refreshIdentity()).rejects.toBe(error)

    expect(identityStatus.value).toBe('failed')
    expect(identity.value).toBeNull()
    await expect(loadIdentity()).rejects.toBe(error)
    expect(meGet).toHaveBeenCalledOnce()
  })
})
