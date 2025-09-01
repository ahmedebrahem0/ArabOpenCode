# ArabiCode

**Code naturally in Arabic.**

ArabiCode is an Arabic and RTL-friendly AI coding interface for OpenCode inside VS Code.

## What is ArabiCode?

ArabiCode is an independent VS Code extension providing a natural Arabic interface for a locally installed OpenCode instance. It preserves logical Unicode text while browser BiDi rendering handles Arabic prose and mixed developer content.

> ArabiCode is an independent, unofficial VS Code extension. It is not affiliated with, sponsored by, or endorsed by the OpenCode project.

## Why does it exist?

OpenCode understands Arabic, while terminal and TUI rendering may make Arabic mixed with English, code, paths, commands, and URLs difficult to read. ArabiCode moves presentation into a VS Code Webview designed for mixed RTL/LTR work.

## How it works

`ArabiCode Webview → VS Code Extension Host → local OpenCode server → configured AI provider`

The Extension Host starts and authenticates the loopback server. The Webview handles presentation and never receives server credentials or direct OpenCode network access.

## Features

- Natural Arabic chat and mixed Arabic/English coding prompts
- LTR handling for code, paths, commands, and URLs
- SSE streaming and OpenCode session continuity
- New Session and real cancellation
- Permission cards with the exact command or diff: allow once, always, or reject, including requests from subagents
- Question cards when the model needs a decision
- Model picker with search and a zero-cost filter; your choice is remembered
- Markdown replies with highlighted code and a copy button
- Live agent activity (reading, editing, running) with inline diffs
- Plan mode (read and propose) and Build mode (edit and run)
- `@file` mentions, editor selections (`Ctrl+Alt+A` or right-click), and pasted images
- Changed-files bar that opens the VS Code diff editor
- Undo to before any message and restore; restoring files needs a Git project
- Session history: reopen, continue, or delete chats, restored after restarting VS Code
- Clear Arabic explanations for expired keys, rate limits, and lost connections
- OpenCode-driven file modifications
- Authenticated local OpenCode connection
- VS Code dark, light, and high-contrast theme compatibility

## Requirements

- VS Code 1.95 or newer
- OpenCode installed (`opencode --version` must work)
- OpenCode configured with a working provider/model
- An open workspace

## Installation

For a local package, open **Extensions: Install from VSIX…** in VS Code and select `arabicode-0.3.0.vsix`.

After Marketplace publication, search for **ArabiCode** in VS Code Extensions and choose **Install**. This option is not available until publication is complete.

## Usage

1. Open a project.
2. Choose **ArabiCode** in the Activity Bar.
3. Wait until status reads **متصل**.
4. Write normally in Arabic and press Enter.
5. Continue in the same session or choose **جلسة جديدة**.

Example:

> بص على المشروع وعدل الـ Navbar وخليه responsive باستخدام Tailwind ومتغيرش التصميم الحالي

Shift+Enter inserts a newline. Configure `arabicode.executablePath` only when automatic PATH detection fails.

Use the model button under the message box, or `/models`, to open the model picker. Models marked «مجاني» have a zero price in OpenCode's data; providers may still require a key or apply usage limits. Use `/model` to show ArabiCode's active selection, or `/model provider/model-id` for exact discovered ID. ArabiCode reports `OpenCode default` until you choose a model; it does not guess OpenCode's internal default.

## Platform support

- **Windows:** Real VS Code GUI and end-to-end validation completed.
- **macOS:** Code-reviewed and eligible for CI checks; real GUI validation pending.
- **Linux:** Code-reviewed and eligible for CI checks; real GUI validation pending.

## Known limitations

- macOS/Linux GUI validation is pending.
- Undo restores files only from OpenCode's own snapshots, which require Git.
- Some zero-cost models have per-minute token limits smaller than one OpenCode request.
- You cannot switch chats while a request is running.
- AI speed and availability depend on the configured provider/model.

## Privacy

ArabiCode does not operate an AI model or cloud service. It communicates locally with the user's OpenCode installation. OpenCode may send prompts, code, or project context to the AI provider configured by the user, so data handling depends on that configuration and provider. Full details are in the packaged `PRIVACY.md`.

## Security

The managed server binds to `127.0.0.1` and uses a random authentication credential. Credentials stay outside Webview messages. The Webview uses a restrictive CSP, validates messages, builds responses as DOM nodes without `innerHTML`, and exposes native OpenCode permission decisions. These measures reduce attack surface but do not guarantee absence of vulnerabilities. Full details are in packaged security documentation.

## Development

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run package
```

Press F5 to launch an Extension Development Host. Contributor guidance is included in `CONTRIBUTING.md`.
