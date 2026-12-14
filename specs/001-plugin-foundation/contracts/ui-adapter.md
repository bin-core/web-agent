# UI Adapter Contract

## Adapter

```ts
interface UiAdapter {
  readonly id: string
  listTargets(context: HostContext): Promise<UiTarget[]>
  apply(patch: UiPatch, context: HostContext): Promise<UiApplyResult>
}
```

## Target Discovery

The Agent receives target metadata only:

```json
{
  "adapterId": "article-editor",
  "targets": [
    {
      "id": "article.title",
      "label": "Article title",
      "description": "Current article title",
      "kinds": ["text"],
      "writable": true
    }
  ]
}
```

## Patch Application

```json
{
  "adapterId": "article-editor",
  "targetId": "article.title",
  "operation": "replace",
  "value": "West Lake travel guide"
}
```

The host adapter owns selector resolution, state mutation, and rendering. The
Agent never receives a selector or DOM reference.

## Errors

`apply` may reject with a message. The runtime maps failures to a structured
`ui-patch` error event and does not retry write operations automatically.
