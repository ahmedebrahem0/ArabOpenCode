# ArabiCode roadmap

Every item has a cause and an acceptance check. A phase is marked done only after its checks passed.

## Phase 1: Reliability (done in 0.2.0)

| # | Problem | Cause | Fix | Acceptance check |
|---|---|---|---|---|
| 1.1 | Chat hangs when a subagent needs permission | Request arrives under the child session ID and was filtered out | Track child sessions through `parentID` | Integration: `task` scenario |
| 1.2 | Chat hangs when the model asks a question | `question.asked` was ignored | Question card, native reply/reject endpoints | Integration: `ask` scenario |
| 1.3 | UI stays "connected" after OpenCode dies | A cleanly ended SSE stream was not treated as a loss | Resubscribe when healthy, otherwise error state | Integration: server killed |
| 1.4 | No way to reconnect from the UI | `retry` existed without a button | Error card with Retry | GUI |
| 1.5 | Raw JSON errors (expired key, rate limit, credits) | No error mapping | Arabic explanation, next step, action buttons | Unit + `fail` scenario |
| 1.6 | Executable path containing spaces fails on Windows | Unquoted shell command | Quote wrapper paths | Unit |
| 1.7 | Spawn failure can crash the extension host | No `error` listener | Listener, async detection | Unit |
| 1.8 | A repository could set the executable path | Setting had window scope | `machine` scope; disabled in untrusted workspaces | Manifest |
| 1.10 | Two VS Code windows can fail with `database is locked` | OpenCode processes share one database | Retry reads, never prompts | Unit |
| 1.11 | Differently written paths hide sessions and make files look external | OpenCode compares paths as text | Canonical workspace path | Integration |
| 1.9 | Test profiles could be committed | `.gitignore` gaps | Ignore all generated profiles | `git check-ignore` |

## Phase 2: Core chat experience (done in 0.2.0; 2.5 still needs a GUI check)

| # | Feature | Acceptance check |
|---|---|---|
| 2.1 | Model picker: search, zero-cost filter, remembered choice | Unit + GUI |
| 2.2 | Markdown, highlighted LTR code, copy button, no `innerHTML` | Unit (including XSS) + GUI |
| 2.3 | Agent activity (read, edit, run) with edit diffs | Integration + GUI |
| 2.4 | Session history: list, open, delete, restore after restart | Integration + GUI |
| 2.5 | First-run screen when OpenCode is missing | GUI |

## Phase 3: Editor integration (done in 0.3.0)

| # | Feature | OpenCode API |
|---|---|---|
| 3.1 | Plan / Build switch | `agent` in `prompt_async`, `GET /agent` |
| 3.2 | `@file` mentions | VS Code file search (OpenCode search is empty until its index loads), file parts |
| 3.3 | Send editor selection (context menu, shortcut) | text part with path and lines |
| 3.4 | Image attachments, only for models that accept images | file parts |
| 3.5 | Review changes in the VS Code diff editor | `GET /session/{id}/diff` |
| 3.6 | Undo / redo a turn | `revert`, `unrevert` |

## Phase 4: Release

Owner input required: Marketplace publisher ID, GitHub repository, icon approval, private security contact.

- Screenshots and a short demo recorded from a disposable workspace
- macOS and Linux GUI validation
- Marketplace publication, tag `v0.3.0`, LinkedIn post
