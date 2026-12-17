import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, type Component } from 'vue'
import { RouterView } from 'vue-router'
import { expect, it } from 'vitest'
import { defineResource, DetailView, FrameworkPlugin } from '@southneuhof/loom'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { z } from 'zod/v4'
import { scan } from './routes'

function role(userId: string) {
  const schema = z.object({ id: z.string() })
  const resource = defineResource({
    key: 'roles',
    identity: (record: z.output<typeof schema>) => record.id,
    list: { permission: null, route: { name: 'settings-users-detail-role-assignments', params: { userId } }, schema, columns: {}, load: () => ({ data: [] }) },
    detail: { permission: null, route: { name: 'settings-users-detail', params: () => ({ userId }) }, schema, fields: {}, load: ({ id }) => ({ id: String(id) }) },
  })
  return h(DetailView as Component, { resource, id: 'r1', title: 'Role' })
}

it('scopes Back to each parent on direct entry and restores the nested list', async () => {
  const parent = 'users/[userId]/detail.route.vue'
  const list = 'users/[userId]/detail/roles/index.route.vue'
  const flat = 'users/[userId]/detail.roles.[roleId].detail.route.vue'
  const router = await scan(
    {
      [parent]: '<template><RouterView /></template>',
      [list]: '<route>{ "name": "settings-users-detail-role-assignments" }</route><template><div /></template>',
      [flat]: '<route>{ "name": "settings-users-detail" }</route><template><div /></template>',
    },
    [],
    {
      [parent]: defineComponent(() => () => h('div', ['user-detail', h(AppRouterView)])),
      [list]: { render: () => h('div', 'role-list') },
      [flat]: defineComponent(() => () => h('div', [role('u1'), role('u2')])),
    }
  )
  await router.push('/users/u1/detail/roles/r1/detail')
  const view = mount(RouterView, { global: { plugins: [router, FrameworkPlugin] } })
  await flushPromises()
  const links = view.findAll('a[aria-label="Back"]')
  expect(links.map((link) => link.attributes('href'))).toEqual(['/users/u1/detail/roles', '/users/u2/detail/roles'])
  expect(view.text()).not.toContain('user-detail')
  await links[0].trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/users/u1/detail/roles')
  expect(view.text()).toContain('user-detailrole-list')
})
