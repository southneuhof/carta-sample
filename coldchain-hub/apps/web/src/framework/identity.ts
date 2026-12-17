import { computed, shallowRef } from 'vue'
import { api, ApiError } from '@/framework/api'

const fetchIdentity = api.record('/me')
export type OrgIdentity = NonNullable<Awaited<ReturnType<typeof fetchIdentity>>>

type Session = { status: 'unknown' } | { status: 'authenticated'; profile: OrgIdentity } | { status: 'anonymous' } | { status: 'failed'; error: unknown }

const session = shallowRef<Session>({ status: 'unknown' })
export const identity = computed(() => (session.value.status === 'authenticated' ? session.value.profile : null))
export const identityStatus = computed(() => session.value.status)
export const identityError = computed(() => (session.value.status === 'failed' ? session.value.error : undefined))
const grants = computed(() => new Set(identity.value?.permissions))

export function allowsPermission(permission?: string | null) {
  return !permission || grants.value.has(permission)
}

let current: Promise<OrgIdentity | null> | undefined

export function loadIdentity() {
  return current ?? refreshIdentity()
}

export function refreshIdentity(): Promise<OrgIdentity | null> {
  const request = fetchIdentity()
    .then((profile) => {
      if (!profile) throw new Error('Identity could not be loaded.')
      if (current !== request) return identity.value
      session.value = { status: 'authenticated', profile }
      return profile
    })
    .catch((error) => {
      if (error instanceof ApiError && error.status === 401) {
        if (current === request) session.value = { status: 'anonymous' }
        return null
      }
      if (current === request) session.value = { status: 'failed', error }
      throw error
    })
  current = request
  session.value = { status: 'unknown' }
  return request
}

export function clearIdentity() {
  current = Promise.resolve(null)
  session.value = { status: 'anonymous' }
}
