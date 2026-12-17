import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { navigation, type NavigationModule } from '@/manifest'
import { readRoutes, scan } from './routes'

function group(name: string, target: 'settings-users' | 'settings-roles', pathPrefix?: string): NavigationModule {
  return { kind: 'module', name, pathPrefix, title: name, icon: 'folder', description: '', routes: [{ to: { name: target }, permission: null, title: target, icon: 'folder' }] }
}

const outlet = '<template><div><RouterView /></div></template>\n'
const page = '<template><div>page</div></template>\n'

describe('native file routing', () => {
  it('marks the public login and authenticated settings routes correctly', async () => {
    const router = await readRoutes(fileURLToPath(new URL('../../..', import.meta.url)), navigation)
    expect(router.resolve('/settings/users')).toMatchObject({ name: 'settings-users', meta: { requiresAuth: true } })
    expect(router.resolve('/auth/login')).toMatchObject({ name: 'auth-login', meta: {} })
  })

  it('resolves nested layouts, dotted flat routes, and group auth metadata', async () => {
    const router = await scan({
      '(authenticated)/authenticated.layout.vue': '<route>{ "meta": { "requiresAuth": false, "title": "Accounts" } }</route>' + outlet,
      '(authenticated)/users/[userId]/detail.route.vue': outlet,
      '(authenticated)/users/[userId]/detail/index.route.vue': page,
      '(authenticated)/users/[userId]/detail/roles/[roleId]/detail.route.vue': outlet,
      '(authenticated)/users/[userId]/detail/roles/[roleId]/detail.permissions.[permissionId].detail.route.vue': page,
    })
    const nested = router.resolve('/users/u1/detail/roles/r1/detail/permissions/p1/detail')
    expect(nested.name).toBe('users-detail-roles-detail-permissions-detail')
    expect(nested.params).toEqual({ userId: 'u1', roleId: 'r1', permissionId: 'p1' })
    expect(nested.meta).toMatchObject({ requiresAuth: true, title: 'Accounts' })
    expect(nested.matched.flatMap((match) => match.components?.default.name ?? [])).toEqual([
      '(authenticated)/authenticated.layout.vue',
      '(authenticated)/users/[userId]/detail.route.vue',
      '(authenticated)/users/[userId]/detail/roles/[roleId]/detail.permissions.[permissionId].detail.route.vue',
    ])
    expect(router.resolve('/users/7/detail').name).toBe('users-detail')
  })

  it('rejects competing layouts, missing outlets, and duplicate route paths', async () => {
    await expect(scan({ '(public)/first.layout.vue': outlet, '(public)/second.layout.vue': outlet })).rejects.toThrow(/multiple layouts/)
    await expect(scan({ '(public).route.vue': outlet, '(public)/first.layout.vue': outlet })).rejects.toThrow(/overwrite parent component/)
    await expect(
      scan({ 'users/[userId]/detail.route.vue': '<script setup>const t = `<RouterView />`</script><template><!-- <RouterView /> --><div /></template>', 'users/[userId]/detail/index.route.vue': page })
    ).rejects.toThrow(/detail\.route\.vue/)
    await expect(
      scan({
        'one.route.vue': '<route>{ "path": "/same", "name": "one" }</route>' + page,
        'two.route.vue': '<route>{ "path": "/same", "name": "two" }</route>' + page,
      })
    ).rejects.toThrow(/Duplicate route path/)
    await expect(
      scan({
        'users/[userId]/detail.route.vue': outlet,
        'users/[userId]/detail/roles/[roleId]/detail.route.vue': page,
        'users/[userId]/detail.roles.[roleId].detail.route.vue': page,
      })
    ).rejects.toThrow(/Duplicate route (?:name|path)/)
  })

  it('validates module navigation prefixes and rejects invalid depths', async () => {
    const router = await scan({ 'settings/users.route.vue': page, 'settings/roles.route.vue': page }, [group('accounts', 'settings-users', 'settings'), group('access', 'settings-roles', 'settings')])
    expect(router.resolve({ name: 'settings-users' }).path).toBe('/settings/users')
    await expect(scan({ 'settings/users.route.vue': page }, [group('settings', 'settings-users', 'accounts')])).rejects.toThrow(/Expected structure: \/accounts\/<submodule>/)
    for (const file of ['settings/index.route.vue', 'settings/users/archive.route.vue', 'other/users.route.vue', 'settings/[section].route.vue']) {
      await expect(scan({ [file]: '<route>{ "name": "settings-users" }</route>' + page }, [group('settings', 'settings-users')])).rejects.toThrow(/Expected structure: \/settings\/<submodule>/)
    }
  })
})
