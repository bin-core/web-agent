import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

function resolveProxyTarget(mode: string, env: Record<string, string>): string {
  const configuredTarget =
    process.env.AGENT_SERVER_PROXY_TARGET?.trim() || env.AGENT_SERVER_PROXY_TARGET?.trim()
  if (configuredTarget) return new URL(configuredTarget).origin

  const webAgentUrl = process.env.WEB_AGENT_URL?.trim() || env.WEB_AGENT_URL?.trim()
  if (webAgentUrl) return new URL(webAgentUrl).origin

  const pluginEndpoint =
    process.env.VITE_PLUGIN_WEB_AGENT_ENDPOINT?.trim() ||
    env.VITE_PLUGIN_WEB_AGENT_ENDPOINT?.trim()
  if (pluginEndpoint) return new URL(pluginEndpoint).origin

  throw new Error(`缺少 ${mode} 环境的 AGENT_SERVER_PROXY_TARGET 或 WEB_AGENT_URL 配置`)
}

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../..', import.meta.url))
  const env = loadEnv(mode, envDir, '')

  return {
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
          target: resolveProxyTarget(mode, env),
          changeOrigin: true
        }
      }
    },
    plugins: [basicSsl(), tailwindcss()]
  }
})
