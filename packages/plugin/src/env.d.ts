/// <reference types="vite/client" />

declare module '*.css?inline' {
  const css: string
  export default css
}

declare const __WEB_AGENT_BUILD_ENDPOINT__: string
declare const __WEB_AGENT_BUILD_BFF_BASE_URL__: string
