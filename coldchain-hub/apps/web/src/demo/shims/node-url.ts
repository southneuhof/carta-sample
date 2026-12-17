export function pathToFileURL(path: string): URL {
  return new URL(`file://${path}`)
}

export default { pathToFileURL }
