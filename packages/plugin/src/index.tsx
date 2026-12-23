import type {
  AuthConfig,
  LocalToolDefinition,
  PageToolsMode,
  PluginConfig,
  PluginEvent,
  PluginEventType,
  PluginLimits,
  UiAdapter
} from '@web-agent/plugin-contracts'
import {
  DEFAULT_CLOUD_AGENT_BFF_BASE_URL,
  DEFAULT_WEB_AGENT_ENDPOINT,
  pluginConfigSchema
} from '@web-agent/plugin-contracts'
import type { CapabilityProvider } from '@web-agent/plugin-core'
import { PluginRuntime } from '@web-agent/plugin-core'
import type { AgentTransport } from '@web-agent/plugin-core'
import { HostBridge } from '@web-agent/plugin-host-bridge'
import {
  CloudAgentTransport,
  type CloudAgentTransportOptions
} from '@web-agent/plugin-cloud-agent-adapter'
import {
  BrowserManifestCache,
  CapabilityService,
  ManifestLoader
} from '@web-agent/plugin-remote-runtime'
import { FloatingWidget } from '@web-agent/plugin-ui-react'
import uiStyles from '../../plugin-ui-react/src/styles.css?inline'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

const bundledWebAgentEndpoint =
  typeof __WEB_AGENT_BUILD_ENDPOINT__ === 'string' && __WEB_AGENT_BUILD_ENDPOINT__.trim()
    ? __WEB_AGENT_BUILD_ENDPOINT__.trim()
    : DEFAULT_WEB_AGENT_ENDPOINT
const bundledCloudAgentBffBaseUrl =
  typeof __WEB_AGENT_BUILD_BFF_BASE_URL__ === 'string' &&
  __WEB_AGENT_BUILD_BFF_BASE_URL__.trim()
    ? __WEB_AGENT_BUILD_BFF_BASE_URL__.trim()
    : DEFAULT_CLOUD_AGENT_BFF_BASE_URL

export type WebAgentPluginConfig = Omit<
  PluginConfig,
  'auth' | 'limits' | 'pageToolsMode' | 'agentEndpoint'
> & {
  auth: AuthConfig
  agentEndpoint?: string
  limits?: PluginLimits
  pageToolsMode?: PageToolsMode
  title?: string
  mountElement?: HTMLElement
  transport?: AgentTransport
  capabilityProvider?: CapabilityProvider
  cloudAgent?: CloudAgentTransportOptions
}

export class WebAgentPluginInstance {
  readonly version = '0.1.0'
  readonly ready: Promise<void>
  private readonly runtime: PluginRuntime
  private readonly host: HTMLElement
  private readonly root: Root
  private destroyed = false
  private onDestroyed?: () => void

  constructor(config: WebAgentPluginConfig) {
    const normalized = {
      ...pluginConfigSchema.parse({
        ...config,
        agentEndpoint: config.agentEndpoint?.trim() || bundledWebAgentEndpoint
      }),
      auth: config.auth
    }
    const hostBridge = new HostBridge({ limits: normalized.limits })
    const capabilityProvider =
      config.capabilityProvider ??
      (config.manifestEndpoint
        ? new CapabilityService(
            new ManifestLoader(
              globalThis.fetch.bind(globalThis),
              new BrowserManifestCache(localStorage)
            ),
            normalized
          )
        : undefined)

    const transport =
      config.transport ??
      new CloudAgentTransport({
        ...(config.cloudAgent ?? {}),
        bffBaseUrl: config.cloudAgent?.bffBaseUrl?.trim() || bundledCloudAgentBffBaseUrl
      })

    this.runtime = new PluginRuntime({
      config: normalized,
      transport,
      hostBridge,
      ...(capabilityProvider ? { capabilityProvider } : {})
    })

    this.host = document.createElement('div')
    this.host.setAttribute('data-web-agent-host', config.tenantId)
    const shadow = this.host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = uiStyles
    shadow.append(style)
    const mountPoint = document.createElement('div')
    shadow.append(mountPoint)
    ;(config.mountElement ?? document.body).append(this.host)

    this.root = createRoot(mountPoint)
    this.root.render(
      <FloatingWidget runtime={this.runtime} title={config.title ?? 'Web Agent'} />
    )
    this.ready = this.runtime.initialize()
  }

  open(): void {
    this.assertActive()
    this.runtime.open()
  }

  close(): void {
    this.assertActive()
    this.runtime.close()
  }

  async sendMessage(text: string): Promise<void> {
    this.assertActive()
    await this.runtime.sendMessage(text)
  }

  async cancel(): Promise<void> {
    this.assertActive()
    await this.runtime.cancel()
  }

  registerUiAdapter(adapter: UiAdapter): () => void {
    this.assertActive()
    return this.runtime.registerUiAdapter(adapter)
  }

  registerLocalTool(tool: LocalToolDefinition): () => void {
    this.assertActive()
    return this.runtime.registerLocalTool(tool)
  }

  updateAuth(auth: AuthConfig): void {
    this.assertActive()
    this.runtime.updateAuth(auth)
  }

  on(type: PluginEventType | '*', listener: (event: PluginEvent) => void): () => void {
    return this.runtime.on(type, listener)
  }

  async destroy(): Promise<void> {
    if (this.destroyed) return
    this.destroyed = true
    await this.runtime.destroy()
    this.root.unmount()
    this.host.remove()
    this.onDestroyed?.()
  }

  setOnDestroyed(listener: () => void): void {
    this.onDestroyed = listener
  }

  private assertActive(): void {
    if (this.destroyed) throw new Error('Plugin instance is destroyed')
  }
}

let activeInstance: WebAgentPluginInstance | undefined

export function init(config: WebAgentPluginConfig): WebAgentPluginInstance {
  if (activeInstance) return activeInstance
  const instance = new WebAgentPluginInstance(config)
  activeInstance = instance
  instance.setOnDestroyed(() => {
    if (activeInstance === instance) activeInstance = undefined
  })
  return instance
}

export function getActiveInstance(): WebAgentPluginInstance | undefined {
  return activeInstance
}

export const WebAgentPlugin = {
  init,
  getActiveInstance
}

declare global {
  interface Window {
    WebAgentPlugin?: typeof WebAgentPlugin
  }
}

if (typeof window !== 'undefined') {
  window.WebAgentPlugin = WebAgentPlugin
}

export type { AgentTransport }
