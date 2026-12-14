import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
