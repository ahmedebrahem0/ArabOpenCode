# Product specification

## Problem and users

Terminal TUIs often render Arabic and mixed developer text poorly even when its Unicode is correct. Arabic-speaking VS Code developers need a graphical OpenCode client that preserves their prompt exactly.

## Goals

- Native-feeling sidebar chat for one selected workspace.
- Unchanged Unicode prompts, readable Arabic prose, isolated LTR code and paths.
- Real sessions, streamed output, cancellation, and explicit permissions.
- Owned local server with a secure Webview boundary.

## Non-goals

No terminal emulator, prompt reordering, other coding agents, permanent transcript browser, diff UI, or branding work.

## Journey and requirements

Open project → open Activity Bar view → see connection/workspace → type prompt → receive streamed response → approve or deny a requested action → follow up in the same session or start a new one → cancel when needed. Missing OpenCode, workspace, startup, and connection errors must be actionable.

## Acceptance

The extension activates and packages; the OpenCode 1.2.25 verified HTTP/SSE API creates a workspace-scoped session; exact mixed Arabic reaches the server; streamed text renders safely; cancellation and permission replies call native APIs; tests/typecheck/build pass. Visual RTL and a live provider-backed edit are manual acceptance tests.
