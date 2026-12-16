/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_FIXTURE?: string
  readonly VITE_WEB_AGENT_ENDPOINT?: string
  readonly VITE_WEB_AGENT_TOKEN?: string
  readonly VITE_PLUGIN_TENANT_ID?: string
  readonly VITE_PLUGIN_APP_ID?: string
  readonly VITE_PAGE_TOOLS_MODE?: string
  readonly VITE_CLOUD_AGENT_BFF_BASE_URL?: string
  readonly VITE_PLUGIN_BFF_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
