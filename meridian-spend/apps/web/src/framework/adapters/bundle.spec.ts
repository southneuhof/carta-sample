import { afterEach, describe, expect, it, vi } from 'vitest'
import { signInWith } from '@/test/identity'
import { clearIdentity } from '@/framework/identity'
import { accessAdapter } from './bundle'

afterEach(() => {
  clearIdentity()
  vi.unstubAllGlobals()
})

describe('web access adapter', () => {
  it('uses permission grants for reads and server allowedOperations for row mutations', async () => {
    await signInWith('view-projects', 'manage-projects', 'list-projects')
    const record = { id: 'project-1', allowedOperations: ['update'] }

    expect(accessAdapter.allows({ operation: 'list', permission: 'list-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'detail', permission: 'view-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'detail', permission: 'denied-scope', record: { allowedOperations: ['detail'] } })).toBe(false)
    expect(accessAdapter.allows({ operation: 'update', permission: 'manage-projects', record })).toBe(true)
    expect(accessAdapter.allows({ operation: 'delete', permission: 'manage-projects', record })).toBe(false)
  })

  it.each(['update', 'delete'] as const)('denies %s when allowedOperations is malformed or empty', (operation) => {
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: operation } })).toBe(false)
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: [operation, 7] } })).toBe(false)
    expect(accessAdapter.allows({ operation, permission: null, record: { allowedOperations: [] } })).toBe(false)
    expect(accessAdapter.allows({ operation, permission: null, record: {} })).toBe(true)
  })
})
