# Local testing

## Extension Development Host

```powershell
npm ci
npm run check
```

Open repository in VS Code and press F5. Use disposable or real project in Extension Development Host. Open **ArabiCode: Show Logs** for startup, OpenCode, model, and transport diagnostics.

## Local VSIX

```powershell
npm run package:local
code --install-extension .\arabicode-0.3.0.vsix --force
```

Run **Developer: Reload Window** in target VS Code window. Confirm **ArabiCode** appears under installed extensions and version is 0.3.0. Re-run same two commands after changes; `--force` replaces local build.

Before replacing a known-good build, copy its VSIX to a versioned local backup outside repository. To roll back, uninstall ArabiCode, install backup using **Extensions: Install from VSIX…**, then reload VS Code. VSIX files are ignored by Git and never published by these scripts.
