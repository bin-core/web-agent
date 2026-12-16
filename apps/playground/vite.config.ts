import basicSsl from '@vitejs/plugin-basic-ssl'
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
    host: '0.0.0.0',
    port: 8345,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.AGENT_SERVER_PORT ?? '8245'}`,
        changeOrigin: true
      }
    }
  },
  plugins: [basicSsl(), tailwindcss()]
})
