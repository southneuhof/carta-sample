const DEMO_API_ORIGIN = 'https://demo.api.local'

const demoEnv: Record<string, string> = {
  BETTER_AUTH_SECRET: 'coldchain-demo-secret-0123456789abcdef0123456789abcdef',
  BETTER_AUTH_URL: DEMO_API_ORIGIN,
  APP_ORIGIN: globalThis.location.origin,
  CARTA_ADMIN_EMAIL: 'admin@example.com',
  CARTA_ADMIN_PASSWORD: 'demo-password',
  NODE_ENV: 'development',
}

;(globalThis as Record<string, unknown>).__cartaDemoEnv = demoEnv

export { DEMO_API_ORIGIN }
