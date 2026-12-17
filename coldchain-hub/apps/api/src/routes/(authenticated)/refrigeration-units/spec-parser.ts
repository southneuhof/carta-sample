import { HttpError } from '@southneuhof/sprindle'

const MAX_SPEC_BYTES = 262_144
const MAX_SUMMARY_LENGTH = 1000
const PRIORITY_KEYS = [
  'manufacturer',
  'model',
  'refrigerant',
  'minTempC',
  'maxTempC',
  'capacityKw',
  'voltage',
  'compressor',
  'defrostType',
]

function specError(message: string): never {
  throw new HttpError(422, 'validation_error', {
    message,
    issues: [{ path: ['specFileContent'], message }],
  })
}

function formatKey(key: string): string {
  if (!key) return key
  return key.charAt(0).toUpperCase() + key.slice(1)
}

export function parseSpecFileContent(raw: string): string {
  const byteLength = Buffer.byteLength(raw, 'utf8')
  if (byteLength === 0) specError('Specification file is empty.')
  if (byteLength > MAX_SPEC_BYTES) specError('Specification file exceeds the 256 KB limit.')

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    specError('Specification file must contain valid JSON.')
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    specError('Specification file must be a JSON object.')
  }

  const record = parsed as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length === 0) {
    specError('Specification JSON object cannot be empty.')
  }

  const orderedKeys: string[] = []
  const seen = new Set<string>()
  for (const key of PRIORITY_KEYS) {
    if (key in record) {
      orderedKeys.push(key)
      seen.add(key)
    }
  }
  for (const key of keys.sort()) {
    if (!seen.has(key)) orderedKeys.push(key)
  }

  const parts: string[] = []
  for (const key of orderedKeys) {
    const value = record[key]
    if (value === null || value === undefined) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      const text = String(value).trim()
      if (text.length > 0) parts.push(`${formatKey(key)}: ${text}`)
    }
  }

  if (parts.length === 0) {
    specError('Specification JSON object must include at least one scalar field.')
  }

  const summary = parts.join(' | ')
  return summary.length <= MAX_SUMMARY_LENGTH ? summary : `${summary.slice(0, MAX_SUMMARY_LENGTH - 3)}...`
}
