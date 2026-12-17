import './env-polyfill'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import type { NavigationGuard } from 'vue-router'
import { createPageReadiness } from '@southneuhof/loom'
import App from '../App.vue'
import router from '../router'
import DemoBar from './DemoBar.vue'
import { bootDemo } from './runtime'
import '../assets/main.css'
import 'vue-sonner/style.css'
import 'remixicon/fonts/remixicon.css'

const readiness = createPageReadiness(document.documentElement)
const app = createApp(App, { readiness })
readiness.begin()
router.beforeEach(readiness.begin)
router.afterEach(readiness.settle)
router.onError(readiness.fail)

async function start() {
  const landedOnRoot = globalThis.location.pathname === '/'
  await bootDemo()
  app.use(createPinia())
  let authenticated: Promise<NavigationGuard> | undefined
  router.beforeEach(async (to) => {
    if (to.path === '/auth/login') return '/facility/refrigeration-units'
    authenticated ??= import('../framework/authenticated').then(({ installAuthenticatedApp }) => installAuthenticatedApp(app, router, readiness))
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
  if ((landedOnRoot && router.currentRoute.value.path === '/dashboard') || router.currentRoute.value.path === '/auth/login') {
    await router.replace('/facility/refrigeration-units')
  }
  app.mount('#app')

  const overlay = document.createElement('div')
  overlay.id = 'carta-demo-controls'
  document.body.appendChild(overlay)
  createApp(DemoBar).mount(overlay)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void start().catch((error) => {
      console.error('Demo boot failed:', error)
      readiness.fail(error)
    })
  })
} else {
  void start().catch((error) => {
    console.error('Demo boot failed:', error)
    readiness.fail(error)
  })
}
