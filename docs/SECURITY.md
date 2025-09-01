# Security

This document covers ArabiCode. OpenCode and configured AI providers have their own security boundaries and policies.

The server binds only `127.0.0.1`, mDNS is never enabled, and every managed process receives a random 256-bit `OPENCODE_SERVER_PASSWORD`. Basic credentials stay in extension-host memory, never enter Webview messages or logs, and are lost at shutdown. A short race exists between releasing the port probe and binding; startup fails safely on collision.

The Webview has `default-src 'none'`, one nonce-protected script, styles only from the extension folder, no HTTP access, no Node APIs, and a discriminated/validated inbound protocol with prompt length bounds. Markdown is parsed to tokens and built as DOM nodes; `innerHTML` is never used, raw HTML is shown as text, images are not loaded, and only `http`, `https`, and `mailto` links are active. Native OpenCode permissions are never automatically accepted; the UI offers OpenCode's own once, always (with the pattern it covers), and reject replies. The extension runs OpenCode only within the selected workspace and kills only its owned child.

Executable override is powerful: users must configure only a trusted absolute executable. The setting has machine scope, so a repository cannot change it, and the extension is disabled in untrusted workspaces. Logs omit the generated password but may contain OpenCode-provided workspace data; users should inspect before sharing. Provider secrets remain managed by OpenCode.

## Reporting a vulnerability

Do not disclose suspected vulnerabilities in a public issue. GitHub Security Advisories are preferred once the repository exists. A private contact or advisory URL has not yet been supplied; the owner must add it before publication. Until then, retain the report privately and contact the owner through an agreed private channel.
