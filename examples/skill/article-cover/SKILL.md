---
name: article-cover
description: Generate or replace an article cover when the user asks for a cover image or visual.
---

# Article Cover Skill

1. Call `ui.list_targets` and find the writable target whose kind is `image`.
2. Use the remote image MCP tool to generate the requested asset.
3. Apply the returned asset ID to the registered cover target with `ui.apply_patch`.
4. Never provide a CSS selector or raw HTML.
5. If the article changes while generation is running, stop and ask the user.
