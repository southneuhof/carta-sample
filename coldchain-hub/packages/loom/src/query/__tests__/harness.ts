import { createApp } from 'vue'
import { FrameworkPlugin, type FrameworkPluginOptions } from '../../plugin'

export function withApp<T>(setup: () => T, options: FrameworkPluginOptions = {}) {
  let result!: T
  const app = createApp({
    setup() {
      result = setup()
      return () => null
    },
  }).use(FrameworkPlugin, options)
  app.mount(document.createElement('div'))
  return { result, app }
}
