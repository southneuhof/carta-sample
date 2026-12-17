import { afterEach, describe, expect, it, vi } from 'vitest'
import { createResourceRuntime } from '@southneuhof/loom'
import { createMemoryHistory, createRouter } from 'vue-router'
import { accessAdapter } from '@/framework/adapters/bundle'
import { clearIdentity, refreshIdentity } from '@/framework/identity'
import { routeAccess } from '@/framework/routeAccess'
import { pendingProfile, signInWith } from '@/test/identity'
import { consumePostLoginRedirect } from '@/utils/post-login-redirect'
import { createAuthGuard, createResourceAccessGuard } from '../guards'

function testRouter() {
  const page = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: page },
      { path: '/auth/login', name: 'auth-login', component: page },
      { path: '/dashboard', name: 'dashboard', component: page },
      { path: '/settings/users/create', name: 'settings-users-create', component: page, meta: { requiresAuth: true } },
      { path: '/settings/users/:userId/edit', name: 'settings-users-edit', component: page, meta: { requiresAuth: true } },
      { path: '/settings/roles/:roleId/detail', name: 'settings-roles-detail', component: async () => page, meta: { requiresAuth: true } },
      { path: '/other', component: page, meta: { requiresAuth: true, permission: 'inspect' } },
    ],
  })
  router.beforeEach(createAuthGuard())
  return router
}

afterEach(() => {
  clearIdentity()
  vi.unstubAllGlobals()
})

describe('session navigation', () => {
  it('saves the full protected URL until login and redirects authenticated visitors to the first accessible page', async () => {
    clearIdentity()
    const router = testRouter()
    await router.push('/settings/users/7/edit?tab=roles')
    expect(router.currentRoute.value.name).toBe('auth-login')
    expect(consumePostLoginRedirect()).toBe('/settings/users/7/edit?tab=roles')
    await signInWith()
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('dashboard')
    await router.push('/auth/login')
    expect(router.currentRoute.value.name).toBe('dashboard')
  })

  it('redirects a protected URL when a pending session returns 401', async () => {
    const { promise, resolve } = pendingProfile()
    vi.stubGlobal('fetch', () => promise)
    const session = refreshIdentity()
    const router = testRouter()
    const navigation = router.push('/settings/users/create')
    resolve(new Response(null, { status: 401 }))
    await Promise.all([session, navigation])
    expect(router.currentRoute.value.name).toBe('auth-login')
    expect(consumePostLoginRedirect()).toBe('/settings/users/create')
  })

  it('preserves a direct URL on an identity service failure', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }))
    await expect(refreshIdentity()).rejects.toMatchObject({ status: 503 })
    const router = testRouter()
    await router.push('/settings/users/create')
    expect(router.currentRoute.value.name).toBe('settings-users-create')
    expect(consumePostLoginRedirect()).toBeNull()
  })
})

describe('resource route access', () => {
  it.each([
    ['/settings/users/create', 'create-users'],
    ['/settings/users/7/edit', 'update-users'],
    ['/settings/roles/7/detail', 'detail-roles'],
    ['/other', 'inspect'],
  ])('checks the effective permission on direct entry to %s', async (path, grant) => {
    const router = testRouter()
    const runtime = createResourceRuntime({ adapters: { access: accessAdapter } })
    router.beforeResolve(createResourceAccessGuard(runtime, [{ routeAccess }]))
    await signInWith('list-users')
    await router.push(path)
    expect(router.currentRoute.value.name).toBe('dashboard')
    await signInWith(grant)
    await router.push(path)
    expect(router.currentRoute.value.path).toBe(path)
  })
})
