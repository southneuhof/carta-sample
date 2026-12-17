import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import vue from '@astrojs/vue'
import { docsIntegrations } from '@southneuhof/loom-m3-docs-kit/integrations'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://carta.southneuhof.tech',
  trailingSlash: 'always',
  vite: {
    build: { cssMinify: 'lightningcss' },
    ssr: { noExternal: ['@southneuhof/loom-m3-core', '@southneuhof/loom-m3-astro', '@southneuhof/loom-m3-web'] },
  },
  integrations: [
    ...docsIntegrations({ wrap: true, glob: 'docs/**/*.html' }),
    mdx(),
    vue(),
    sitemap({ customPages: ['https://carta.southneuhof.tech/'] }),
  ],
})
