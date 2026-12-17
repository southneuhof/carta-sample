import { vi } from 'vitest'
import { refreshIdentity } from '@/framework/identity'

export function profile(userId: string, permissions: string[]) {
  return Response.json({ data: { userId, user: { id: userId, name: 'User', email: 'user@example.com', statusCode: 'active' }, roleCodes: [], permissions } })
}

export async function signInWith(...permissions: string[]) {
  vi.stubGlobal('fetch', () => Promise.resolve(profile('user-1', permissions)))
  await refreshIdentity()
}

export function pendingProfile() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((accept) => {
    resolve = accept
  })
  return { promise, resolve }
}
