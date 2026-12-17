export const subtle = globalThis.crypto.subtle

export function randomUUID(): string {
  return globalThis.crypto.randomUUID()
}

export function getRandomValues<T extends ArrayBufferView>(array: T): T {
  return globalThis.crypto.getRandomValues(array)
}

export function randomInt(minOrMax: number, maybeMax?: number): number {
  const min = maybeMax === undefined ? 0 : minOrMax
  const max = maybeMax === undefined ? minOrMax : maybeMax
  const range = max - min
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || range <= 0 || range > 0xffffffff) {
    throw new RangeError('Invalid randomInt range.')
  }
  const limit = Math.floor(0x100000000 / range) * range
  const buf = new Uint32Array(1)
  let value = 0
  do {
    globalThis.crypto.getRandomValues(buf)
    value = buf[0]!
  } while (value >= limit)
  return min + (value % range)
}

export default { subtle, randomUUID, getRandomValues, randomInt }
