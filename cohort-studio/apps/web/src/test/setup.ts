import { setActivePinia } from 'pinia'
import { afterAll, afterEach } from 'vitest'
import { disableAutoUnmount, enableAutoUnmount } from '@vue/test-utils'
import type {} from 'vitest/jsdom'
import { transformVNodeArgs } from 'vue'

globalThis.localStorage = jsdom.window.localStorage
globalThis.sessionStorage = jsdom.window.sessionStorage

jsdom.virtualConsole.removeAllListeners('jsdomError')
jsdom.virtualConsole.on('jsdomError', (error: Error & { type?: string; detail?: unknown }) => {
  if (error.type === 'css parsing' && typeof error.detail === 'string' && error.detail.startsWith('@layer ui-sdk {')) return
  console.error(error.stack, error.detail)
})

if (!Element.prototype.getAnimations) {
  Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] })
}

enableAutoUnmount(afterEach)
afterAll(disableAutoUnmount)

afterEach(() => {
  transformVNodeArgs()
  setActivePinia(undefined)
  globalThis.localStorage.clear()
  globalThis.sessionStorage.clear()
})
