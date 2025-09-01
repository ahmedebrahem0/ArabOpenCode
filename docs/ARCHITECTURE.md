# Architecture

```text
src/webview → validated protocol → ChatProvider → ChatController → OpenCodeClient
                                   (VS Code API)   (state, no VS Code)      ↓
                                                   ManagedServer → opencode serve
```

The extension host owns executable detection, a random free loopback port, per-process random password, child lifetime, HTTP Basic credentials, directory query, sessions, Fetch calls, SSE, permissions, logs, and cleanup. The Webview owns only presentation and interaction; CSP prevents network access.

`ManagedServer` reserves an ephemeral port, closes the probe socket, and starts one owned process at that port. Readiness polls authenticated `/global/health`; disposal signals only that child. `OpenCodeClient` is the sole raw API boundary. `EventNormalizer` keeps events of the open session and its subagents and maps them to application messages. `ChatController` owns conversation state and has no VS Code dependency, so integration tests drive it directly.

Single-folder is automatic. For multi-root, the active editor's containing folder is selected; otherwise the user receives a Quick Pick. OpenCode stores conversations; ArabiCode stores only the last session ID (per workspace) and model ID (global). After a reconnect it reloads messages, running state, and unanswered requests. A stream that ends unexpectedly is resubscribed while the server is healthy, otherwise the UI offers Retry.
