import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  envDir: '../../',
  server: {
    port: 8345,
    strictPort: true
  },
  plugins: [tailwindcss()]
})
