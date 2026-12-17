import { loadIdentity } from '@/framework/identity'
import { savePostLoginRedirect } from '@/utils/post-login-redirect'
import { getDefaultAuthenticatedRouteLocation } from './navigation'
import { createResourceRouteAccess, type AccessAdapter, type ResourceRouteRequirement, type ResourceRuntime } from '@southneuhof/loom'
import type { NavigationGuard } from 'vue-router'

function allowsExtraordinaryRoute(meta: { permission?: string }, access: AccessAdapter): boolean {
  return !meta.permission || access.allows({ operation: 'detail', permission: meta.permission })
}

export function createResourceAccessGuard({ adapters: { access } }: ResourceRuntime, resources: readonly { readonly routeAccess: readonly ResourceRouteRequirement[] }[]): NavigationGuard {
  const evaluateRoute = createResourceRouteAccess(resources)
  return (to) => {
    const routeAccess = typeof to.name === 'string' ? evaluateRoute(to.name, access) : undefined
    const allowed = routeAccess ?? allowsExtraordinaryRoute(to.meta, access)
    return allowed ? true : (getDefaultAuthenticatedRouteLocation() ?? { path: '/' })
  }
}

export function createAuthGuard(): NavigationGuard {
  return async (to) => {
    const needsIdentity = to.path === '/' || to.name === 'auth-login' || Boolean(to.meta.requiresAuth)
    if (!needsIdentity) return true

    let authenticated = false
    try {
      authenticated = Boolean(await loadIdentity())
    } catch {
      return true
    }

    if (to.path === '/') {
      if (!authenticated) return { name: 'auth-login' }
      return getDefaultAuthenticatedRouteLocation() ?? true
    }

    if (authenticated && to.name === 'auth-login') {
      return getDefaultAuthenticatedRouteLocation() ?? true
    }

    if (to.meta.requiresAuth && !authenticated) {
      savePostLoginRedirect(to.fullPath)
      return { name: 'auth-login' }
    }

    return true
  }
}
