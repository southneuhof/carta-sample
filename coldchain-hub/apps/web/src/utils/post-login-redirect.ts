const POST_LOGIN_REDIRECT_KEY = 'carta_post_login_redirect'

function normalizeInternalRoute(path: string): string | null {
  const trimmed = path.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/auth/login')) return null
  return trimmed
}

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function savePostLoginRedirect(path: string): void {
  const normalized = normalizeInternalRoute(path)
  if (normalized) sessionStore()?.setItem(POST_LOGIN_REDIRECT_KEY, normalized)
}

export function consumePostLoginRedirect(): string | null {
  const storage = sessionStore()
  const stored = storage?.getItem(POST_LOGIN_REDIRECT_KEY)
  if (!stored) return null
  storage!.removeItem(POST_LOGIN_REDIRECT_KEY)
  return normalizeInternalRoute(stored)
}
