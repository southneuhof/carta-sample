import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib'

const compressibleExtensions = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.json', '.webmanifest', '.txt'])

function walkFiles(dir) {
  const results = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) results.push(...walkFiles(full))
    else results.push(full)
  }
  return results
}

export function vitePrecompress() {
  let outDir = 'dist'
  return {
    name: 'carta:precompress',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      for (const file of walkFiles(outDir)) {
        if (file.endsWith('.br') || file.endsWith('.gz')) continue
        const ext = extname(file).toLowerCase()
        if (!compressibleExtensions.has(ext)) continue
        const raw = readFileSync(file)
        if (raw.length === 0) continue

        const br = brotliCompressSync(raw, {
          params: {
            [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
            [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
            [zlibConstants.BROTLI_PARAM_SIZE_HINT]: raw.length,
          },
        })
        if (br.length < raw.length) writeFileSync(`${file}.br`, br)

        const gz = gzipSync(raw, { level: 9 })
        if (gz.length < raw.length) writeFileSync(`${file}.gz`, gz)
      }
    },
  }
}
