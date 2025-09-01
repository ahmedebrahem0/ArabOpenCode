# Testing

`npm test` runs unit and DOM tests. `npm run test:integration` drives the installed OpenCode against `test/integration/mockProvider.mjs`, a scripted local provider that needs no account or network; it is skipped when OpenCode is missing. Typecheck and bundle are separate gates.

The Windows interactive pass on 2026-09-13 used VS Code 1.137, OpenCode 1.2.25, a disposable `.e2e-workspace`, and the real configured provider. It verified view launch, real SSE response, session continuation/new session, cancellation/recovery, and an auto-allowed harmless build. The provider later stalled during the final edit scenario; this is recorded rather than treated as a pass.

Manual Extension Development Host checklist:

1. Open a test workspace, open the sidebar, confirm connected status and correct workspace.
2. Send `عدل src/app/page.tsx وخليه responsive باستخدام Tailwind`; verify the OpenCode log/request and UI preserve logical text.
3. Test Arabic, English, JSX, `Promise<User[]>`, Windows/POSIX paths, URLs, commands, punctuation, numbers, multiline paste, selection, Backspace/Delete/Home/End/arrows, Ctrl+A, Enter, and Shift+Enter.
4. Verify follow-up context, New Session, Stop, allow and deny permission flows, and clean shutdown.
5. Repeat on Windows/macOS/Linux where available, with dark/light/high-contrast themes. Automated DOM tests do not prove visual BiDi correctness.
