import createClient, { type ClientPathsWithMethod, type ParamsOption, type MethodResponse } from 'openapi-fetch'
import type { CollectionLoadContext, CollectionResult, RecordLoadContext, SchemaIssue } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { operationBodySchemas, operationRecordSchemas } from '../../api/meta'
import type { paths } from '../../api/schema'
import { permission } from '../routeAccess'
import { normalizeCollection, normalizeError, unwrapData, type CartaSubmitError } from '../adapters/data/normalize'

const configuredUrl = import.meta.env.VITE_API_URL ?? ''
const baseUrl = globalThis.location ? new URL(configuredUrl || '/', globalThis.location.origin).href : configuredUrl
const client = createClient<paths, 'application/json'>({ baseUrl, credentials: 'include', fetch: (request) => globalThis.fetch(request) })

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
type WriteMethod = Exclude<Method, 'GET'>
type Path<M extends Method> = ClientPathsWithMethod<typeof client, Lowercase<M>>
type Operation<M extends Method, P extends Path<M>> = paths[P][Lowercase<M> & keyof paths[P]]
type JsonBody<T> = T extends { requestBody?: infer B } ? (NonNullable<B> extends { content: infer Content } ? Content['application/json' & keyof Content] : never) : never
type BodyOption<T> = T extends { requestBody: unknown } ? { body: JsonBody<T> } : { body?: JsonBody<T> }
type RequestOptions<M extends Method, P extends Path<M>> = ParamsOption<Operation<M, P>> & BodyOption<Operation<M, P>> & { signal?: AbortSignal }
type RequestArguments<M extends Method, P extends Path<M>> = {} extends RequestOptions<M, P> ? [request?: RequestOptions<M, P>] : [request: RequestOptions<M, P>]

type Data<T> = T extends { data: infer Value } ? Value : T
type Row<T> = T extends (infer Item)[] ? Item : T
type Result<M extends Method, P extends Path<M>> = Data<MethodResponse<typeof client, Lowercase<M>, P>>
type CollectionPath = {
  [P in Path<'GET'>]: Result<'GET', P> extends readonly object[] ? ([Result<'GET', P>] extends [never] ? never : P) : never
}[Path<'GET'>]
type CollectionRow<P extends CollectionPath> = Extract<Row<Result<'GET', P>>, object>
type GetParameters<P extends Path<'GET'>> = NonNullable<RequestOptions<'GET', P>['params']>
type GetParameter<P extends Path<'GET'>, K extends string> = K extends keyof GetParameters<P> ? GetParameters<P>[K] : never

type BodyKey = keyof typeof operationBodySchemas
type RecordKey = keyof typeof operationRecordSchemas
type ObjectSchema<T> = z.ZodObject<{ [K in keyof T]-?: z.ZodType<T[K], T[K]> }>

export type ApiBody<M extends WriteMethod, P extends Path<M>> = NonNullable<RequestOptions<M, P>['body']>

export class ApiError extends Error implements CartaSubmitError {
  declare code?: string
  declare details?: Record<string, unknown>
  declare issues?: SchemaIssue[]
  declare operation?: string
  declare postWrite?: boolean
  declare retryable?: boolean
  declare writeOutcome?: 'uncertain'

  constructor(
    readonly status: number | undefined,
    error: unknown,
    uncertainOperation?: string
  ) {
    const normalized = normalizeError(error)
    super(normalized.message, { cause: error })
    this.name = 'ApiError'
    Object.assign(this, normalized)
    if (uncertainOperation) {
      this.code = 'CARTA_WRITE_OUTCOME_UNCERTAIN'
      this.operation = uncertainOperation
      this.postWrite = true
      this.retryable = false
      this.writeOutcome = 'uncertain'
    }
  }
}

type RuntimeRequest = (method: Lowercase<Method>, path: string, options: object) => Promise<{ response: Response; error?: unknown }>
const request = client.request as RuntimeRequest

async function send(method: Method, path: string, options: object = {}) {
  const { response, error } = await request(method.toLowerCase() as Lowercase<Method>, path, { ...options, parseAs: 'stream' })
  if (!response.ok) throw new ApiError(response.status, error || new Error(`Request failed (HTTP ${response.status}).`))
  return response
}

async function responsePayload(method: Method, path: string, options?: object): Promise<unknown> {
  let response: Response | undefined
  try {
    response = await send(method, path, options)
    return response.status === 204 ? undefined : await response.json()
  } catch (error) {
    const status = error instanceof ApiError ? error.status : response?.status
    if (method !== 'GET' && (status === undefined || status < 400 || status === 408 || status >= 500)) {
      throw new ApiError(status, error, `${method} ${path}`)
    }
    throw error
  }
}

async function call<M extends Method, P extends Path<M>>(method: M, path: P, ...[options]: RequestArguments<M, P>): Promise<Result<M, P>> {
  return unwrapData(await responsePayload(method, path, options)) as Result<M, P>
}

async function download<P extends Path<'GET'>>(path: P, ...[options]: RequestArguments<'GET', P>): Promise<Blob> {
  return (await send('GET', path, options)).blob()
}

function mutate<M extends WriteMethod, P extends Path<M>>(method: M, path: P) {
  return (...options: RequestArguments<M, P>) => call(method, path, ...options)
}

const schemaCache = new Map<string, z.ZodType>()

function cachedSchema(kind: 'record' | 'body', operation: string, schema: unknown) {
  const key = `${kind} ${operation}`
  const cached = schemaCache.get(key)
  if (cached) return cached
  const runtimeSchema = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0])
  const converted = kind === 'body' && runtimeSchema instanceof z.ZodObject ? runtimeSchema.strip() : runtimeSchema
  schemaCache.set(key, converted)
  return converted
}

function bodySchema<M extends WriteMethod, P extends Path<M>>(method: M, path: P & (`${M} ${P}` extends BodyKey ? P : never)): ObjectSchema<ApiBody<M, P>> {
  const key = `${method} ${path}` as BodyKey
  return cachedSchema('body', key, operationBodySchemas[key]) as ObjectSchema<ApiBody<M, P>>
}

function recordSchema<P extends Path<'GET'>>(path: P & (`GET ${P}` extends RecordKey ? P : never)): ObjectSchema<Row<Result<'GET', P>>>
function recordSchema<M extends Method, P extends Path<M>>(path: P & (`${M} ${P}` extends RecordKey ? P : never), method: M): ObjectSchema<Row<Result<M, P>>>
function recordSchema(path: string, method: Method = 'GET') {
  const key = `${method} ${path}` as RecordKey
  return cachedSchema('record', key, operationRecordSchemas[key])
}

export const collectionQueryFields = {
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
  search: z.string().optional(),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional(),
}

interface LoadOptions<P extends Path<'GET'>> {
  params?: GetParameter<P, 'path'>
  query?: GetParameter<P, 'query'>
  signal?: AbortSignal
}

interface CollectionOptions<P extends CollectionPath> extends LoadOptions<P> {
  querySchema?: z.ZodType<object>
}

interface CollectionLoader<TRecord extends object> {
  (context?: CollectionLoadContext<object>): Promise<CollectionResult<TRecord>>
}

function splitParameters(path: string, source: Record<string, unknown>, options: { params?: unknown }) {
  const query = { ...source }
  const params: Record<string, unknown> = {}
  for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
    params[name] = query[name]
    delete query[name]
  }
  if (!options.params && Object.values(params).some((value) => value == null || value === '')) return
  return { path: options.params ?? params, query }
}

function collection<P extends CollectionPath>(path: P, options: CollectionOptions<P> = {}): CollectionLoader<CollectionRow<P>> {
  return async (context) => {
    const params = splitParameters(path, context?.searchParameters ?? {}, options)
    if (!params) return { data: [] }
    const rawQuery = context?.query ?? {}
    const parsed = options.querySchema ? await options.querySchema.parseAsync(rawQuery) : rawQuery
    const payload = await responsePayload('GET', path, {
      params: { path: params.path, query: { ...params.query, ...parsed, ...options.query } },
      signal: context?.signal ?? options.signal,
    })
    const key = `GET ${path}` as RecordKey
    const schema = cachedSchema('record', key, operationRecordSchemas[key])
    return normalizeCollection(payload, schema as z.ZodType<CollectionRow<P>>)
  }
}

function record<P extends Path<'GET'>>(path: P & (`GET ${P}` extends RecordKey ? P : never), options: LoadOptions<P> = {}) {
  return async (context?: Partial<RecordLoadContext>): Promise<Row<Result<'GET', P>> | undefined> => {
    const id = context?.id
    const identity = typeof id === 'object' ? id : id === undefined ? {} : { id }
    const params = splitParameters(path, { ...context?.searchParameters, ...identity }, options)
    if (!params) return undefined
    try {
      const payload = await responsePayload('GET', path, {
        params: { path: params.path, query: { ...params.query, ...options.query } },
        signal: context?.signal ?? options.signal,
      })
      return z.object({ data: recordSchema<P>(path) }).parse(payload).data as Row<Result<'GET', P>>
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined
      throw error
    }
  }
}

export const api = { permission, collection, record, call, download, mutate, bodySchema, recordSchema }
