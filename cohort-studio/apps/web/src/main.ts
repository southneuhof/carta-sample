import { createApp } from 'vue'
import { createPinia } from 'pinia'
import type { NavigationGuard } from 'vue-router'
import { createPageReadiness } from '@southneuhof/loom'
import App from './App.vue'
import router from './router'
import './assets/main.css'
import 'vue-sonner/style.css'
import 'remixicon/fonts/remixicon.css'

const readiness = createPageReadiness(document.documentElement)
const app = createApp(App, { readiness })
readiness.begin()
router.beforeEach(readiness.begin)
router.afterEach(readiness.settle)
router.onError(readiness.fail)
document.addEventListener('DOMContentLoaded', async () => {
  app.use(createPinia())
  let authenticated: Promise<NavigationGuard> | undefined
  router.beforeEach(async (to) => {
    if (to.name === 'auth-login') return
    authenticated ??= import('./framework/authenticated').then(({ installAuthenticatedApp }) => installAuthenticatedApp(app, router, readiness))
    await authenticated
  })
  router.beforeResolve(async (to, ...args) => {
    if (to.meta.requiresAuth && authenticated) return (await authenticated)(to, ...args)
  })
  app.use(router)

  app.config.errorHandler = (err) => {
    console.error('Global error handler :: ', err)
  }

  await router.isReady()
  app.mount('#app')
})
