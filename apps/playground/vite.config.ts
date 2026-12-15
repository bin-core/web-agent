import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  envDir: '../../',
  resolve: {
    alias: {
      '@opentiny/next-sdk/dist/runtime.es.js': fileURLToPath(
        new URL(
          '../../packages/plugin-opentiny-adapter/node_modules/@opentiny/next-sdk/dist/runtime.es.js',
          import.meta.url
        )
      )
    }
  },
  server: {
    port: 8345,
    strictPort: true
  },
  plugins: [tailwindcss()]
})
