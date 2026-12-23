import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

function requiredAbsoluteUrl(name: string, value: string | undefined): string {
  const normalized = value?.trim()
  if (!normalized) throw new Error(`${name} 未配置`)
  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    throw new Error(`${name} 必须是绝对地址`)
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${name} 必须使用 http 或 https`)
  }
  return normalized
}

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../..', import.meta.url))
  const env = loadEnv(mode, envDir, '')
  const buildEndpoint = requiredAbsoluteUrl(
    'VITE_PLUGIN_WEB_AGENT_ENDPOINT',
    process.env.VITE_PLUGIN_WEB_AGENT_ENDPOINT ?? env.VITE_PLUGIN_WEB_AGENT_ENDPOINT
  )
  const buildBffBaseUrl = requiredAbsoluteUrl(
    'VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL',
    process.env.VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL ??
      env.VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL
  )

  return {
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
      'process.env.NODE_ENV': JSON.stringify('production'),
      __WEB_AGENT_BUILD_ENDPOINT__: JSON.stringify(buildEndpoint),
      __WEB_AGENT_BUILD_BFF_BASE_URL__: JSON.stringify(buildBffBaseUrl)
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
  }
})
