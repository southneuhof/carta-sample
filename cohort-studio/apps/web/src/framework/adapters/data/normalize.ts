import { defaultDataAdapter, WriteRefreshError, type CollectionResult, type DataAdapter, type SubmitError } from '@southneuhof/loom'
import { z } from 'zod/v4'

export interface CartaSubmitError extends SubmitError {
  details?: Record<string, unknown>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const pageMetadata = z.object({
  page: z.int().positive(),
  pageSize: z.int().positive(),
  total: z.int().nonnegative(),
})

function summarizeZodError(error: z.ZodError, prefix: string): string {
  const first = error.issues[0]
  const path = first?.path.length ? ` at ${first.path.join('.')}` : ''
  const extra = error.issues.length > 1 ? ` (+${error.issues.length - 1} more)` : ''
  return `${prefix}${path}: ${first?.message ?? 'validation failed'}${extra}.`
}

export function normalizeCollection<TRecord extends object>(payload: unknown, schema: z.ZodType<TRecord>): CollectionResult<TRecord> {
  if (!isRecord(payload) || !Array.isArray(payload.data)) throw new Error('The server returned an invalid collection envelope.')
  const result: CollectionResult<TRecord> = { data: schema.array().parse(payload.data) }
  if ('context' in payload) result.context = payload.context
  if (payload.meta !== undefined) {
    const parsed = pageMetadata.safeParse(payload.meta)
    if (!parsed.success) throw new Error('The server returned invalid collection metadata.')
    const { total, pageSize } = parsed.data
    result.meta = { ...parsed.data, totalPage: Math.max(1, Math.ceil(total / pageSize)) }
  }
  return result
}

export function unwrapData(payload: unknown): unknown {
  return isRecord(payload) && 'data' in payload ? payload.data : payload
}

export function normalizeError(error: unknown): CartaSubmitError {
  if (error instanceof WriteRefreshError) return error
  if (error instanceof z.ZodError) return { code: 'INVALID_RESPONSE', message: summarizeZodError(error, 'Invalid response data'), retryable: false }
  const wireCode = isRecord(error) && typeof error.error === 'string' ? error.error : undefined
  const input = wireCode && isRecord(error) ? { ...error, code: wireCode, message: typeof error.message === 'string' ? error.message : wireCode } : error
  const normalized = defaultDataAdapter.normalizeError(input)
  return isRecord(error) && isRecord(error.details) ? { ...normalized, details: error.details } : normalized
}

export const dataAdapter: DataAdapter = { normalizeError }
