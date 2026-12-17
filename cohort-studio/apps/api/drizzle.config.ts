import { defineConfig } from 'drizzle-kit'
import { parseDatabaseTarget } from './src/db-target'

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for Drizzle commands.')
}

const target = parseDatabaseTarget(process.env.DATABASE_URL)

export default defineConfig(
  target.kind === 'pglite'
    ? {
        schema: './src/routes/**/schema.ts',
        out: './drizzle',
        dialect: 'postgresql',
        driver: 'pglite',
        dbCredentials: { url: target.directory },
      }
    : {
        schema: './src/routes/**/schema.ts',
        out: './drizzle',
        dialect: 'postgresql',
        dbCredentials: { url: target.connectionString },
      },
)
