const encoder = new TextEncoder()

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function digest(salt: string, password: string): Promise<string> {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${password}`))
  return toHex(new Uint8Array(hash))
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16)
  globalThis.crypto.getRandomValues(saltBytes)
  const salt = toHex(saltBytes)
  return `${salt}:${await digest(salt, password)}`
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const sep = hash.indexOf(':')
  if (sep <= 0) return false
  const salt = hash.slice(0, sep)
  const expected = hash.slice(sep + 1)
  return (await digest(salt, password)) === expected
}
