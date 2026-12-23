---
name: web-agent-install
description: Install and configure the Web Agent UMD plugin in a third-party web application, including page-control mode selection, runtime configuration, and token-safe BFF integration.
---

# Web Agent Plugin Installer

## Outcome

Integrate the bundled `assets/web-agent-plugin.umd.js` into the user's web
application so its floating assistant can operate the page through the supplied
Cloud Agent BFF.

Do not refactor the target application around the plugin. Add the smallest
isolated integration layer that matches its framework and lifecycle.

## Choose the page-control mode

Ask only when the intended behavior cannot be inferred from the request:

- `generic`: exposes OpenTiny `page-agent-tool` plus editor-independent
  `rich_text.list_editors`, `rich_text.select_text`, and `rich_text.format`. Do
  not register a UI adapter. Use this when the AI should understand and operate
  the page by itself. The rich-text tools use browser Selection/Range APIs and
  can format an existing text range without mouse dragging.
- `adapter`: exposes `ui.list_targets`, `ui.apply_patch`, and the same
  `rich_text.*` tools. Register a UI adapter whose `apply` updates the
  framework's real state. Use this for controlled forms,
  validation-sensitive fields, and React/Vue/Angular state. Implement the
  optional `resolveElement(targetId)` so adapter writes can show the same cursor
  and target highlight as generic page operations.
- `hybrid`: exposes all three groups: `page-agent-tool`, `rich_text.*`, and
  `ui.*`. Use this when ordinary pages should still work autonomously while
  important fields receive deterministic adapter handling.

The plugin API defaults to `hybrid` when `pageToolsMode` is omitted. Set the
mode explicitly in generated integration code.

## Gather integration values

Reuse deployment values already present in the target project. A third-party
page cannot use its own origin as the plugin backend, so read absolute service
URLs from the target project's build environment:

- `VITE_PLUGIN_WEB_AGENT_ENDPOINT`, for example
  `https://web-agent.example.com/api/v1/webmcp/mcp`
- `VITE_PLUGIN_CLOUD_AGENT_BFF_BASE_URL`, for example
  `https://web-agent.example.com/api/v1/agent`

The UMD build injects these values as defaults. If the target app initializes
the plugin from source code instead, pass the same values as `agentEndpoint`
and `cloudAgent.bffBaseUrl`, or read equivalent host environment variables.
Configure `CORS_ORIGINS=*` on the WebAgent BFF when it must accept arbitrary
third-party page origins.

The host application still provides `tenantId`, `appId`, and the authenticated
endpoint that returns a short-lived BFF token. These are application deployment
settings, not inputs shown to page users.

Never put the Cloud Agent bearer token in browser code. If the page already has
an authenticated endpoint that mints a plugin token, use `auth.tokenProvider`
to call it. `auth.apiKey` is only acceptable for local or internal demos.

## Install the files

Use the bundled copy helper after identifying the target's public static
directory:

```bash
node scripts/install-umd.mjs --target <project-root> --public-dir <public-dir>
```

This copies the UMD asset to `<public-dir>/web-agent-plugin.umd.js`. If the
project uses a different static asset directory, pass that directory relative
to the project root.

Load the copied file before plugin initialization:

```html
<script src="/web-agent-plugin.umd.js"></script>
```

Confirm the file name requested by the target app matches the copied file.
Do not edit the built UMD asset.

## Add the integration layer

Create one application-owned module that:

1. Reads runtime configuration from a host-owned config object or environment
   injection layer.
2. Resolves a short-lived BFF token through `auth.tokenProvider`.
3. Calls `WebAgentPlugin.init(config)` once per document.
4. Awaits `plugin.ready`.
5. Registers UI adapters only for `adapter` or `hybrid`.
6. Implements `resolveElement(targetId)` on adapters when the target has a DOM
   element and visual write feedback is desired.
7. Unregisters adapters and tools when their host component unmounts.
8. Destroys the plugin only when the application shell is torn down.

Use [references/frameworks.md](references/frameworks.md) for static HTML, React,
and Vue patterns. Use [references/configuration.md](references/configuration.md)
for the complete configuration and adapter contract.

## Keep page writes correct

In `generic` mode, do not add fake adapter targets; the Agent uses the page's
actual DOM and accessibility tree. For partial rich-text formatting, tell the
Agent to use `rich_text.format` instead of `page-agent-tool.fill`, which only
replaces the whole editable area.

In `adapter` mode, the adapter is the only page-write path. Its `apply` method
must update the component/store that actually owns the field, not just a DOM
node that will be overwritten on the next render.

In `hybrid` mode, register adapters only for fields that need deterministic
behavior. Leave ordinary pages to `page-agent-tool`.

For visual feedback in `adapter` and `hybrid` modes, return the target DOM
element from `resolveElement(targetId)`:

```js
resolveElement(targetId) {
  return document.querySelector(
    `[data-web-agent-target="${CSS.escape(targetId)}"]`
  )
}
```

The feedback layer is page-agnostic. It works with any DOM element and uses the
OpenTiny cursor mask in `hybrid` mode or the built-in fallback overlay in
`adapter` mode. It does not assume article/editor fields.

Return failures explicitly from `apply` and local tools. Do not report success
when validation fails or a target is unavailable.

## Verify before handing back

Check the integration in the target app:

1. The browser has `window.WebAgentPlugin` after the UMD script loads.
2. The floating launcher appears and no duplicate instance is created.
3. `plugin.ready` resolves without exposing a Cloud Agent token.
4. A test prompt opens the assistant and connects to the BFF.
5. For `generic`, a prompt can inspect and fill an ordinary form field.
6. For `adapter` or `hybrid`, `ui.list_targets` returns the registered targets
   and `ui.apply_patch` updates the application state and UI.
7. If the page has a rich-text editor, `rich_text.list_editors` finds it and
   `rich_text.format` can select and format a text range without dragging.
8. If the adapter implements `resolveElement`, the target element receives the
   cursor/highlight feedback during writes.
9. SPA route changes unregister adapters that no longer belong to the page.

When reporting completion, list the files added or changed, the chosen
`pageToolsMode`, required runtime configuration, and the verification result.
