# Contributing

1. Clone the repository and run `npm ci`.
2. Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.
3. Press F5 in VS Code to launch the ArabiCode Extension Development Host.
4. Open a disposable workspace and perform the RTL cases in `docs/TESTING.md` in dark, light, and high-contrast themes.
5. Build a local package with `npm run package` and install the resulting VSIX for a smoke test.

Keep strict TypeScript, validate external payloads, keep raw OpenCode schemas behind the client boundary, and dispose processes/streams. Never transform outgoing Arabic. PRs should describe behavior, security impact, automated results, and manual RTL checks. Bug reports should include VS Code/OpenCode versions, OS, redacted logs, and reproduction steps.
