---
name: web-agent-doc
description: Answer Web Agent plugin integration questions using bundled third-party guides, framework examples, security guidance, backend setup, API behavior, and troubleshooting references. Use for documentation lookup and implementation advice, not for modifying a project.
---

# Web Agent Documentation

## Scope

Use this skill to answer questions about integrating the Web Agent UMD plugin,
its page-control modes, configuration, framework adapters, authentication,
backend setup, MCP behavior, and common failures.

This skill is read-only with respect to the user's project. If the user also asks
to apply the integration, hand off the installation work to
`web-agent-install`.

## Read the relevant reference

The complete documentation is bundled in `references/`. Read only the files
needed for the question:

- Start with [references/third-party-integration.md](references/third-party-integration.md)
  for configuration, page modes, adapter contracts, BFF setup, end-to-end flow,
  troubleshooting, and pre-release checks.
- Read [references/integration-frameworks.md](references/integration-frameworks.md)
  for static HTML, React, Vue, Angular, and micro-frontend integration patterns.
- Read [references/security.md](references/security.md) for credential handling,
  token boundaries, page permissions, and production security requirements.
- Read [references/real-api-setup.md](references/real-api-setup.md) when the
  question involves BFF environment variables, Cloud Agent wiring, or local and
  production endpoint setup.
- Read [references/web-agent-api-compatibility.md](references/web-agent-api-compatibility.md)
  when the question involves OpenTiny WebAgent/MCP compatibility, tool behavior,
  session routing, or protocol details.

## Answering rules

1. Use the actual names and shapes from the bundled references. Do not invent
   configuration fields, methods, MCP tool names, or environment variables.
2. State whether the recommendation applies to `generic`, `adapter`, or
   `hybrid` mode. Do not mix adapter-only behavior into `generic` mode.
3. Keep the Cloud Agent bearer token on the server. Browser code should use a
   host-provided short-lived credential through `auth.tokenProvider`.
4. For controlled React/Vue/Angular fields, write through the application's
   state setter or store in `apply(patch)`; do not recommend changing only the
   DOM input value.
5. For API design questions, identify the relevant MCP tool
   (`page-agent-tool`, `rich_text.*`, `ui.list_targets`, or `ui.apply_patch`)
   and explain the call path through WebAgent, BFF, and Cloud Agent.
6. For partial rich-text formatting, explain the editor-independent
   `rich_text.list_editors` / `rich_text.select_text` / `rich_text.format`
   flow using browser Selection and Range. Do not tie the answer to Tiptap or
   another specific editor unless the user explicitly asks for an adapter.
7. For UI-adapter visual feedback, describe the optional
   `UiAdapter.resolveElement(targetId)` contract and note that it works for any
   DOM element, not only article fields.
8. When the bundled references do not answer a question, say so explicitly and
   distinguish verified facts from recommendations.

Include the relevant reference filename in the answer so the user knows which
packaged document supports the guidance.
