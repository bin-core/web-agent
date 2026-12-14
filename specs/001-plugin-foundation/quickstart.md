# Quickstart Validation

## Prerequisites

- Node.js 22+
- pnpm 10+

## Build and Test

```bash
pnpm install
pnpm check
pnpm build
```

Expected outcome: formatting, linting, type checking, tests, and all workspace
builds pass.

## Run the Host Fixture

```bash
pnpm dev
```

Open the URL printed by Vite. The floating launcher appears at the bottom-right
of the page.

## Validate Local UI Tools

1. Register the demonstration article adapter through the host API.
2. Open the widget and send `Fill the title with West Lake`.
3. Verify the local tool list contains `ui.list_targets` and `ui.apply_patch`.
4. Verify the article title changes and only the article title changes.
5. Send a prompt that resolves to the body or image target and verify the mapped
   value type.
6. Try an unknown target and verify the host UI remains unchanged.

## Validate Lifecycle

1. Call `plugin.destroy()`.
2. Verify the launcher disappears and no resize/keyboard/document listeners
   remain.
3. Call `init` twice and verify one instance is returned.

## Validate Tenant Manifests

1. Serve the fixture manifest from `apps/playground/public/manifests`.
2. Start with an available manifest and verify the widget reports ready.
3. Stop the fixture server, reload, and verify the cached manifest is used.
4. Change the tenant ID and verify the previous tenant cache is not reused.

## References

- [Public API](contracts/public-api.md)
- [UI Adapter](contracts/ui-adapter.md)
- [Agent Transport](contracts/agent-transport.md)
- [Capability Manifest](contracts/capability-manifest.md)
- [Data Model](data-model.md)
