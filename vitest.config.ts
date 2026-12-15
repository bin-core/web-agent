import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: [
      'packages/**/tests/**/*.test.ts',
      'packages/**/tests/**/*.test.tsx',
      'apps/agent-server/tests/**/*.test.ts'
    ],
    setupFiles: ['./tests/setup.ts']
  },
  resolve: {
    alias: {
      '@opentiny/next-sdk/dist/runtime.es.js': fileURLToPath(
        new URL(
          './packages/plugin-opentiny-adapter/node_modules/@opentiny/next-sdk/dist/runtime.es.js',
          import.meta.url
        )
      ),
      '@web-agent/plugin-contracts': new URL(
        './packages/plugin-contracts/src/index.ts',
        import.meta.url
      ).pathname,
      '@web-agent/plugin-core': new URL(
        './packages/plugin-core/src/index.ts',
        import.meta.url
      ).pathname,
      '@web-agent/plugin-host-bridge': new URL(
        './packages/plugin-host-bridge/src/index.ts',
        import.meta.url
      ).pathname,
      '@web-agent/plugin-remote-runtime': new URL(
        './packages/plugin-remote-runtime/src/index.ts',
        import.meta.url
      ).pathname,
      '@web-agent/plugin-opentiny-adapter': new URL(
        './packages/plugin-opentiny-adapter/src/index.ts',
        import.meta.url
      ).pathname,
      '@web-agent/plugin-cloud-agent-adapter': new URL(
        './packages/plugin-cloud-agent-adapter/src/index.ts',
        import.meta.url
      ).pathname,
      '@web-agent/plugin-ui-react': new URL(
        './packages/plugin-ui-react/src/index.ts',
        import.meta.url
      ).pathname
    }
  }
})
