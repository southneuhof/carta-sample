export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  if (!error || typeof error !== 'object' || Array.isArray(error) || !('message' in error)) return fallback
  return typeof error.message === 'string' && error.message ? error.message : fallback
}
