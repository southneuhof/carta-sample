import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileOpenApi } from '@southneuhof/sprindle'
import { generateRoutes, writeOpenApiFile } from '@southneuhof/sprindle/tooling'

const root = fileURLToPath(new URL('../', import.meta.url))
await generateRoutes({ root, routesDir: 'src/routes' })
const { manifest } = await import('../.sprindle/routes.js')
await writeOpenApiFile(join(root, '.carta/openapi.json'), compileOpenApi(manifest, { title: 'Carta API', version: '0.0.0' }))
