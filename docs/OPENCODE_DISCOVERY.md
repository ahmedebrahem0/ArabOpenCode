# OpenCode discovery

## Verified environment

- Windows, Node.js `v22.17.0`, OpenCode `1.2.25`, npm package `opencode-ai@1.2.25`.
- Command shim: `%APPDATA%\\npm\\opencode.ps1` / `opencode.cmd`; native binary is supplied by `opencode-windows-x64`.
- `opencode serve --help` confirms `--hostname` default `127.0.0.1`, `--port` default `0`, mDNS off, and optional CORS origins.
- In the observed run, passing port `0` reported port `4096`; the extension therefore selects a free ephemeral loopback port explicitly and detects collision/startup failure.

## Verified server and API

The local server exposes its 142 KB OpenAPI 3 document at `GET /doc`. The following were read from that installed schema and exercised where noted:

- `GET /global/health` → `{ healthy, version }` (exercised).
- `POST /session?directory=...` with optional JSON session settings → `Session` (exercised; returned the requested directory).
- `POST /session/{sessionID}/prompt_async?directory=...` with `{ parts: [{ type: "text", text }] }` → 204.
- `GET /event?directory=...` → `text/event-stream`, schema `Event`.
- `POST /session/{sessionID}/abort?directory=...` → boolean (exercised).
- `POST /permission/{requestID}/reply?directory=...` with reply `once`, `always`, or `reject` → boolean.
- Events include `message.part.delta`, `message.updated`, `session.idle`, `session.error`, `permission.asked`, and `permission.replied`; their installed component schemas are authoritative.
- Provider and agent discovery exist at `GET /provider` and `GET /agent`, but selectors are deferred.

`prompt_async` is selected so the command returns immediately while normalized results arrive over SSE. The exact user text is placed directly in a text part without mutation. Cancellation and permission replies use their native endpoints.

## Authentication and lifecycle

An unsecured start prints `OPENCODE_SERVER_PASSWORD is not set; server is unsecured`. The managed server sets a random per-start password and uses HTTP Basic with username `opencode`. Credentials remain in extension-host memory. It binds explicitly to loopback, polls authenticated health, observes crashes, aborts SSE, and terminates only its owned process tree (required for the Windows command shim).

## Rejected alternatives and fallback

Terminal screen scraping, PTY parsing, visual-order Arabic, direct Webview HTTP, and attaching blindly to an existing server were rejected. They are less structured or weaken isolation. If a future OpenCode version changes the API, startup health/schema compatibility should fail visibly; the configured executable override is the supported fallback while the adapter is updated.
