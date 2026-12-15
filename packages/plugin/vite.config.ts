import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@opentiny/next-sdk/dist/runtime.es.js': fileURLToPath(
        new URL(
          '../plugin-opentiny-adapter/node_modules/@opentiny/next-sdk/dist/runtime.es.js',
          import.meta.url
        )
      )
    }
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    target: 'es2022',
    lib: {
      entry: 'src/index.tsx',
      name: 'WebAgentPlugin',
      formats: ['es', 'umd'],
      fileName: (format) =>
        format === 'umd' ? 'web-agent-plugin.umd.js' : 'web-agent-plugin.js'
    },
    cssCodeSplit: false,
    emptyOutDir: true
  }
})
