# Release

## Local validation artifact

- Filename: `arabicode-0.1.0.vsix`
- Size and SHA-256: record from the final packaged file in the release report; embedding them here would change the artifact itself.
- Version: `0.1.0`
- Temporary extension ID: `local.arabicode`
- Publisher: `local` (placeholder)

Package installed in VS Code on Windows. Stale `local.arabic-opencode` was removed and `local.arabicode@0.1.0` installed from this VSIX. ArabiCode Activity Bar/sidebar loaded, OpenCode connected, `/models` returned live connected-provider models, and `opencode/nemotron-3.5-lightning-free` was selected. Real prompt `رد بكلمة تم فقط` returned `تم`; exported session `ses_f651dfc0affepFpBQ4oa280fGw` proves selected provider/model. Model discovery now tolerates absent optional provider/model status fields, logs safe mapping diagnostics, and reports an actionable empty state. Tests pass 22/22. Full and production dependency audits report zero known vulnerabilities.

While publisher remains `local`, package is local-validation-only and not Marketplace-final.

## Owner blockers

- Replace `local` with real Marketplace Publisher ID, then rebuild and repeat hash/install checks.
- Add real repository, issues, and private security-reporting URLs.
- Approve final original icon.
- Approve sanitized real screenshots.

Do not publish, tag, commit, or create a release without explicit owner authorization. Windows GUI is validated; macOS/Linux remain CI/code-level only until real GUI testing.
