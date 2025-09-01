# Implementation status

Version 0.3.0, checked on 2026-12-28 on Windows with VS Code 1.151.1 and OpenCode 1.2.25. Phases 1 to 3 of `ROADMAP.md` are implemented.

## Verified

- Strict typecheck (host and webview), 105 unit/DOM tests, bundle, VSIX packaging, production dependency audit (0 vulnerabilities).
- 11 integration scenarios against the real OpenCode binary with a scripted local provider: file edit with permission and diff, exact Arabic prompt, chat restore, question, subagent permission, expired key and recovery, cancellation, killed server and reconnect, model choice, session list/delete, missing executable, undo/restore of real files, undo without Git, Plan mode with file ranges and images.
- Real VS Code windows in dark and light themes: welcome, permission, reply, model picker, history, question, subagent, and error screens (0.2.0); `@file`, editor selection, changed files, diff editor, undo, and restore (0.3.0).

## Not verified

- A completed reply from a real AI provider. On the test machine the OpenCode key had expired (HTTP 401), the free Gemma tier rejected requests above 16,000 input tokens per minute, and the local Ollama model does not support chat.
- Pasting an image through the GUI (the transport is covered by integration tests).
- First-run screen on a machine without OpenCode (the mapping is tested, the screen was not opened in VS Code).
- macOS and Linux GUI; high-contrast theme for the new interface.

## Notes

- Integration tests isolate OpenCode's data directories. GUI checks use the normal ones.
- Provider speed, limits, and availability are outside ArabiCode's control.
