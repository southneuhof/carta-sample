import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { h, type Component } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createFrameworkQueryClient, DetailView, FrameworkPlugin } from '@southneuhof/loom'
import { appDisplayRenderers } from '@/framework/display/renderers'
import { users } from '../users.resource'
import EditRoute from './edit.route.vue'

const fetch = vi.fn<typeof globalThis.fetch>()

afterEach(() => vi.unstubAllGlobals())

async function openEditor(allowDisable: boolean) {
  const requests: string[] = []
  const user = { id: 'u1', name: 'Original user', email: 'user@example.com', statusCode: 'active', emailVerified: true, image: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' }
  const confirm = vi.fn(() => allowDisable)
  vi.stubGlobal('confirm', confirm)
  vi.stubGlobal('fetch', fetch)
  fetch.mockImplementation(async (input, init) => {
    const request = new Request(input, init)
    const { pathname } = new URL(request.url)
    requests.push(`${request.method} ${pathname}`)
    if (request.method === 'PATCH' && pathname === '/users/update/u1') Object.assign(user, await request.json())
    if (pathname === '/users/detail/u1' || pathname === '/users/update/u1') return Response.json({ data: user })
    return new Response(null, { status: 404 })
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/users', name: 'settings-users', component: { render: () => null } },
      { path: '/users/:userId/edit', name: 'settings-users-edit', component: EditRoute },
      {
        path: '/users/:userId',
        name: 'settings-users-detail',
        component: {
          render: () => h(DetailView as Component, { resource: users, id: 'u1' }),
        },
      },
    ],
  })
  await router.push('/users/u1/edit')
  const queryClient = createFrameworkQueryClient({ retry: 0 })
  const wrapper = mount(RouterView, { global: { plugins: [router, [FrameworkPlugin, { queryClient, renderers: { display: appDisplayRenderers } }]] } })
  await vi.waitFor(() => expect(wrapper.get<HTMLInputElement>('input[type="text"]').element.value).toBe('Original user'))
  return { wrapper, router, user, requests, confirm }
}

describe('user edit status confirmation', () => {
  it('keeps the user active when disabling is cancelled', async () => {
    const { wrapper, user, requests, confirm } = await openEditor(false)
    await wrapper.findAll('[role="radio"]')[1]!.trigger('click')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce())
    expect(user.statusCode).toBe('active')
    expect(requests).toEqual(['GET /users/detail/u1'])
  })

  it.each([true, false])('saves and opens detail with one GET on each page (disabling=%s)', async (disable) => {
    const { wrapper, router, user, requests, confirm } = await openEditor(true)
    await wrapper.get('input[type="text"]').setValue('Updated user')
    if (disable) await wrapper.findAll('[role="radio"]')[1]!.trigger('click')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() => {
      expect(router.currentRoute.value.name).toBe('settings-users-detail')
      expect(wrapper.text()).toContain('Updated user')
    })
    expect(confirm).toHaveBeenCalledTimes(disable ? 1 : 0)
    expect(user.statusCode).toBe(disable ? 'non_active' : 'active')
    expect(requests).toEqual(['GET /users/detail/u1', 'PATCH /users/update/u1', 'GET /users/detail/u1'])
  })
})
