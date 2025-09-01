# Changelog

## 0.3.0

- Plan and Build modes.
- `@file` mentions, editor selections, and image attachments.
- Changed-files bar with VS Code diff review.
- Undo to before any message, with restore. File restoration requires Git and is reported honestly when unavailable.
- Arabic messages containing long paths stay right-to-left.
- Provider retries show one updating Arabic notice.

## 0.2.0

Added

- Model picker with search, zero-cost filter, and remembered selection.
- Markdown replies, highlighted LTR code, and copy buttons.
- Agent activity with inline diffs, question cards, and "always allow".
- Session history that survives restarts.
- Arabic error explanations with next steps, reconnect button, and first-run guidance.

Fixed

- Chats no longer hang on subagent permissions or model questions.
- A stopped OpenCode server is detected instead of showing "connected".
- Executable paths containing spaces work on Windows.
- A second VS Code window no longer breaks the connection with `database is locked`.
- Slow OpenCode startup is no longer reported as "not installed".
- Differently written workspace paths no longer hide sessions or make project files look external.

Security

- `arabicode.executablePath` can no longer be set by a workspace, and ArabiCode is disabled in untrusted workspaces.

## 0.1.0

Initial public release of ArabiCode.

- Arabic RTL chat and mixed Arabic/English developer prompts.
- LTR handling for code, paths, commands, and URLs.
- Managed authenticated local OpenCode server and SSE streaming.
- OpenCode session continuity, New Session, and cancellation.
- OpenCode permission Allow/Deny UI and file modifications.
- OpenCode model discovery with `/models`, `/model`, and per-prompt selection.
- Secure Webview boundary and VS Code theme compatibility.
- End-to-end validation on Windows.

Known limitations:

- macOS and Linux have not received real VS Code GUI testing.
- Responses use safe plain text rather than rendered Markdown.
- No model/agent selector.
- Sessions do not persist across VS Code restarts.
