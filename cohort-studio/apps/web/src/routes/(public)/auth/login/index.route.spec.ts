import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import { clearIdentity, identity } from '@/framework/identity'
import { profile } from '@/test/identity'
import { savePostLoginRedirect } from '@/utils/post-login-redirect'
import Login from './index.route.vue'

afterEach(() => {
  clearIdentity()
  vi.unstubAllGlobals()
})

const email = 'alice@example.com'
const password = 'secret'

async function submit(failure?: 'credentials' | 'network' | 'identity' | 'cleanup' | 'anonymous' | 'navigation') {
  const component = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component },
      { path: '/auth/login', name: 'auth-login', component },
      { path: '/settings/users', name: 'settings-users', component },
      { path: '/dashboard', name: 'dashboard', component },
    ],
  })
  await router.push('/auth/login')
  if (failure === 'navigation') router.removeRoute('dashboard')
  const requests: string[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    requests.push(path)
    if (path === '/api/auth/sign-out') {
      if (failure === 'cleanup') throw new Error('private cleanup details')
      return Response.json({ success: true })
    }
    if (path === '/me') {
      if (failure === 'anonymous') return new Response(null, { status: 401 })
      if (failure === 'cleanup' || failure === 'identity') return new Response(null, { status: 503 })
      return profile('alice', [])
    }
    if (failure === 'network') throw new Error('private network details')
    const body = await request.json()
    if (failure === 'credentials' || body.email !== email || body.password !== password) return new Response(null, { status: 401 })
    return Response.json({ user: { id: 'alice', email } })
  })
  const view = mount(Login, { global: { plugins: [router] } })
  const [name, secret] = view.findAll('input')
  await name.setValue(email)
  await secret.setValue(password)
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(view.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  return { path: router.currentRoute.value.fullPath, text: view.text(), requests }
}

it.each([
  ['/settings/users?tab=active', '/settings/users?tab=active'],
  ['/auth/login', '/dashboard'],
  ['/', '/dashboard'],
  ['', '/dashboard'],
])('restores the protected destination or selects the public dashboard for "%s"', async (redirect, expected) => {
  if (redirect) savePostLoginRedirect(redirect)
  const { path, requests } = await submit()
  expect(path).toBe(expected)
  expect(identity.value?.userId).toBe('alice')
  expect(requests).toEqual(['/api/auth/sign-in/email', '/me'])
})

it.each([
  ['credentials', 'Invalid email or password.', false],
  ['network', 'Unable to connect to the server. Please try again.', false],
  ['anonymous', 'Failed to load application access. Please try again.', true],
  ['identity', 'Failed to load application access. Please try again.', true],
  ['navigation', 'Failed to load application access. Please try again.', true],
  ['cleanup', 'Failed to load application access. Please try again.', true],
] as const)('handles %s failure without leaving a session', async (failure, message, signedIn) => {
  const { path, text, requests } = await submit(failure)
  expect(path).toBe('/auth/login')
  expect(text).toContain(message)
  expect(text).not.toContain('private')
  expect(identity.value).toBeNull()
  expect(requests).toEqual(signedIn ? ['/api/auth/sign-in/email', '/me', '/api/auth/sign-out'] : ['/api/auth/sign-in/email'])
})
