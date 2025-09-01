You are the lead software engineer, product engineer, VS Code extension engineer, and technical architect for this project.

You are working inside a NEW EMPTY WRITABLE FOLDER.

Your responsibility is to take this repository from zero to a working, production-oriented MVP of a VS Code extension that allows developers to use OpenCode naturally in Arabic without relying on terminal Arabic/RTL rendering.

Do not merely write a plan.

Actually inspect the environment, create the project, write the code, run commands, test it, debug failures, package the extension, and keep working incrementally until a usable MVP exists or a genuine external blocker prevents progress.

Do not ask me for approval for normal engineering decisions.

You may improve the architecture when you discover a safer, simpler, more maintainable, or more official solution.

==================================================
PROJECT WORKING NAME
==================================================

Temporary working name:

ArabiCode

The name is temporary and should be easy to change later.

Do not spend significant time on branding.

==================================================
WHY THIS PROJECT EXISTS
==================================================

OpenCode itself can understand Arabic prompts.

The problem is primarily the terminal/TUI rendering experience.

Arabic inside terminal-based TUIs may render incorrectly because of:

- Arabic shaping
- RTL layout
- Unicode BiDi behavior
- Arabic mixed with English
- Arabic mixed with source code
- Arabic mixed with file paths
- Arabic mixed with commands
- Arabic mixed with URLs
- cursor behavior
- terminal cell rendering

Example developer prompt:

اعمل Navbar جديد باستخدام React و Tailwind وعدل الملف src/app/page.tsx

The logical Unicode content is valid.

The problem is how the terminal interface displays it.

We DO NOT want to fix this by mutating the prompt.

Never solve this by:

- reversing Arabic strings
- manually reordering characters
- adding spaces between Arabic letters
- transliteration
- converting text to visual order before sending
- screenshots
- OCR
- terminal screen scraping
- rebuilding OpenCode
- implementing a terminal emulator unless absolutely unavoidable

The exact logical UTF-8/Unicode Arabic text written by the user should reach OpenCode unchanged.

==================================================
PRODUCT VISION
==================================================

Build a graphical OpenCode client inside VS Code.

Expected experience:

1. User installs the extension.
2. User opens a project in VS Code.
3. Extension detects OpenCode automatically.
4. Extension starts or connects to OpenCode safely.
5. User opens "ArabiCode" from the Activity Bar or Command Palette.
6. A chat sidebar appears.
7. User types naturally in Arabic.
8. Arabic renders correctly.
9. English/code/commands/paths/URLs remain readable LTR.
10. Prompt reaches OpenCode unchanged.
11. OpenCode works on the currently selected workspace.
12. Responses stream back into the sidebar.
13. OpenCode can inspect/create/edit files according to its normal capabilities.
14. Permission requests are shown clearly.
15. User can approve or deny permissions.
16. Conversation context continues through the same OpenCode session.
17. User can cancel an active request.
18. The user should not need to use OpenCode's terminal TUI.

The final product should eventually be usable by ordinary developers, not only by the original developer of this repository.

==================================================
IMPORTANT PREVIOUS DISCOVERY
==================================================

A previous technical discovery on this machine reported:

- Node.js: v22.17.0
- OpenCode: 1.2.25
- installed package: opencode-ai
- OpenCode supports managed `opencode serve`
- OpenCode exposes HTTP APIs
- OpenCode exposes SSE/event streaming
- sessions are supported
- cancellation is supported
- permission responses are supported

Treat these findings as useful prior evidence, NOT as permission to invent API details.

Before depending on any exact integration detail, re-verify it locally.

You MUST NOT invent:

- endpoint paths
- ports
- request schemas
- response schemas
- SSE event names
- permission payloads
- session payloads
- authentication behavior
- host binding behavior
- model APIs
- agent APIs
- server shutdown behavior

Inspect the real installed OpenCode 1.2.25 environment.

==================================================
FIRST ACTION: VERIFY WORKSPACE
==================================================

Before doing substantial work:

1. Confirm the current folder is writable.
2. Create a harmless temporary file.
3. Read it back if useful.
4. Delete it.
5. Continue only if normal file operations work.

If this workspace is unexpectedly not writable, report the exact path and exact write error.

Otherwise continue automatically.

==================================================
TECHNICAL DISCOVERY
==================================================

Perform a focused re-verification of OpenCode.

Use safe local inspection such as:

opencode --version
opencode --help
opencode serve --help

and any other relevant safe help/introspection commands.

Inspect the locally installed package, source, type declarations, documentation, generated API definitions, or SDK code where useful.

If internet access exists, official OpenCode documentation may be consulted, but local installed behavior is authoritative for compatibility with this machine.

Determine concretely:

- executable location
- executable invocation on this OS
- serve command
- server host configuration
- server port configuration
- whether port 0/random port is supported
- startup logs
- readiness detection
- authentication options
- password/token options
- local-only binding behavior
- server shutdown behavior
- HTTP API structure
- session creation
- session continuation
- sending prompts
- asynchronous vs synchronous prompt APIs
- SSE/event endpoint
- event structures
- message identifiers
- session identifiers
- tool events
- file modification events
- permission request events
- permission response API
- cancellation API
- model listing
- agent listing
- configuration handling
- workspace/directory handling
- errors
- process exit behavior

Record verified findings.

==================================================
PREFERRED ARCHITECTURE
==================================================

Based on previous discovery, the currently preferred architecture is:

VS Code Webview
      ↓
typed message protocol
      ↓
VS Code Extension Host / Application Layer
      ↓
OpenCode adapter/client
      ↓
managed local `opencode serve`
      ↓
HTTP commands + SSE event stream
      ↓
OpenCode

This is a preferred direction, not an unchangeable command.

If actual discovery reveals an official SDK or other supported mechanism that is materially cleaner while preserving the same product goals, you may use it.

Document the reason.

==================================================
STRICT ARCHITECTURE RULE
==================================================

The Webview MUST NOT communicate directly with OpenCode.

Correct:

Webview
   ↓
Extension Host
   ↓
OpenCode

Incorrect:

Webview
   ↓
http://localhost:xxxx
   ↓
OpenCode

The Extension Host owns privileged capabilities.

==================================================
RESPONSIBILITIES
==================================================

The Extension Host should own:

- OpenCode detection
- executable path
- OpenCode server lifecycle
- process spawning
- HTTP communication
- SSE connection
- session lifecycle
- permission handling
- cancellation
- workspace selection
- filesystem-sensitive state
- authentication credentials
- logs
- error normalization
- cleanup/disposal

The Webview should own:

- visual chat UI
- Arabic input
- RTL/LTR rendering
- Markdown presentation
- streaming presentation
- buttons
- forms
- status presentation
- user interactions

Never expose unrestricted Node.js/system APIs to the Webview.

==================================================
TRANSPORT ABSTRACTION
==================================================

Do not spread raw OpenCode HTTP implementation details throughout the codebase.

Create a focused transport/application boundary.

Conceptually something like:

interface OpenCodeClient {
  detect(): Promise<DetectionResult>;

  start(): Promise<void>;

  stop(): Promise<void>;

  getCapabilities(): Promise<Capabilities>;

  createSession(options: SessionOptions): Promise<Session>;

  resumeSession?(sessionId: string): Promise<Session>;

  sendMessage(
    sessionId: string,
    content: string
  ): Promise<SendMessageResult> | AsyncIterable<AppEvent>;

  cancel(sessionId: string): Promise<void>;

  respondToPermission?(
    requestId: string,
    decision: PermissionDecision
  ): Promise<void>;

  dispose(): Promise<void>;
}

This is conceptual.

Change it based on the actual OpenCode APIs.

Do not create fake abstraction for imaginary transports.

The important requirement is:

UI code should not depend on raw OpenCode API schemas.

==================================================
APPLICATION EVENT MODEL
==================================================

Normalize OpenCode-specific events before exposing them to the UI.

Possible application-level event concepts:

- connection.changed
- session.started
- session.changed
- message.started
- message.delta
- message.completed
- tool.started
- tool.updated
- tool.completed
- file.changed
- permission.requested
- permission.resolved
- request.cancelled
- error

These are examples.

Use actual OpenCode events as the source of truth.

Do not invent unsupported semantics.

==================================================
OPENCODE SERVER MANAGEMENT
==================================================

If `opencode serve` is confirmed as the integration mechanism, implement server lifecycle carefully.

Requirements:

- bind to loopback/localhost only where supported
- never intentionally expose it to LAN/public interfaces
- prefer an available/random port where supported
- avoid unnecessary fixed-port conflicts
- safely discover readiness
- use authentication if OpenCode supports or recommends it
- keep credentials inside Extension Host
- never send server credentials to Webview
- detect startup failure
- detect server crash
- handle connection loss
- implement startup timeout
- implement cleanup
- kill only processes started/owned by this extension
- do not accidentally kill unrelated OpenCode processes

Do not blindly attach to arbitrary localhost servers.

If connecting to an existing server is supported, establish a safe ownership/trust model.

For MVP, owning a dedicated server process per VS Code window/workspace may be preferable if practical.

Choose based on verified behavior.

==================================================
PORT MANAGEMENT
==================================================

Do not hardcode one global port unless OpenCode requires it.

If OpenCode supports automatic/random ports, prefer that.

Otherwise:

- find an available loopback port safely
- handle collisions
- make server ownership clear
- avoid exposing it externally

Document the strategy.

==================================================
AUTHENTICATION
==================================================

Investigate how OpenCode secures `opencode serve`.

If authentication is supported, use it appropriately.

Do not:

- expose passwords to Webview
- log credentials
- put secrets in repository files
- display secret values unnecessarily

If the installed OpenCode server is unauthenticated, it MUST remain loopback-only.

Document the risk and mitigation in SECURITY.md.

==================================================
WORKSPACE HANDLING
==================================================

OpenCode must operate on the correct VS Code workspace.

Start with reliable single-folder support.

Use:

vscode.workspace.workspaceFolders

or the correct VS Code API.

If no workspace is open:

show a useful message rather than running against an arbitrary directory.

If multiple workspace folders exist:

do not silently choose the wrong one.

Either:

- safely determine the active relevant workspace, or
- prompt/select explicitly

depending on what is practical.

OpenCode's working directory must correspond to the selected project.

==================================================
ARABIC TEXT PRINCIPLE
==================================================

The outgoing logical prompt must remain normal Unicode.

Example:

const prompt =
  "عدل الملف src/app/page.tsx وخليه responsive باستخدام Tailwind";

The string sent to OpenCode must remain exactly that logical content.

Never:

prompt.split("").reverse().join("")

Never manually shape Arabic for transmission.

The browser/Webview is responsible for VISUAL presentation.

==================================================
RTL / BIDI REQUIREMENTS
==================================================

The Webview must correctly handle mixed-direction developer content.

Test at minimum:

مرحبا

اعمل Navbar جديد

اعمل Navbar باستخدام React و Tailwind

عدل الملف src/app/page.tsx

عدل src/app/page.tsx وخلي الـ layout responsive

شغل npm run dev على port 3000

استخدم const userId = 123 وخليه ييجي من params

المشكلة في https://example.com/api/users

اعمل component اسمه UserCard.tsx داخل src/components

شغل:
npm install axios
وبعدها:
npm run dev

Use native browser Unicode/BiDi behavior wherever possible.

Consider:

dir="auto"

and:

unicode-bidi: plaintext;

where appropriate.

Do NOT write a custom BiDi engine unless actual browser behavior demonstrates a real requirement.

==================================================
CODE AND TECHNICAL CONTENT
==================================================

Code must remain LTR.

Ensure at minimum:

pre,
code

use LTR presentation.

Also appropriately present:

- terminal commands
- stack traces
- diffs
- URLs
- file paths

Mixed Arabic prose surrounding inline code must remain readable.

Example:

تم تعديل `src/app/page.tsx` وتشغيل `npm run dev`.

The Arabic should read correctly.

The inline code should remain LTR.

==================================================
INPUT UX
==================================================

The chat input should support normal editing using browser behavior.

Test:

- Arabic typing
- English typing
- mixed Arabic/English
- copy/paste
- multiline
- selection
- Backspace
- Delete
- Home
- End
- Arrow keys
- Ctrl/Cmd+A
- Enter
- Shift+Enter
- long prompts

Suggested behavior:

Enter = send
Shift+Enter = newline

unless accessibility or platform convention suggests a better choice.

==================================================
WEBVIEW UI
==================================================

Build a polished but focused VS Code-native sidebar.

MVP should include:

- connection/status header
- current workspace
- conversation area
- user messages
- assistant/OpenCode messages
- streaming updates
- input textarea
- Send button
- Stop button while generating
- New Session
- clear error state
- setup state when OpenCode is missing

Potential later controls:

- model selector
- agent selector
- reconnect
- show logs

Only expose model/agent selectors if the installed OpenCode API genuinely supports discovering/choosing them.

==================================================
ACTIVITY BAR / COMMANDS
==================================================

Provide appropriate VS Code contribution points.

Suggested commands:

ArabiCode: Open Chat
ArabiCode: New Session
ArabiCode: Retry Connection
ArabiCode: Show Logs

Potential commands if supported:

ArabiCode: Select Model
ArabiCode: Select Agent

Use sensible identifiers that can be renamed later.

==================================================
THEMING
==================================================

Use VS Code theme variables.

Support:

- dark themes
- light themes
- high contrast where practical

Do not hardcode a full custom visual theme.

The extension should feel native to VS Code.

==================================================
MARKDOWN RENDERING
==================================================

OpenCode responses may contain Markdown.

Support practical Markdown features:

- paragraphs
- headings
- lists
- emphasis
- links
- inline code
- fenced code blocks
- tables if practical
- diffs where useful

Security is critical.

Never inject unsanitized OpenCode output as arbitrary HTML.

Choose a safe Markdown strategy.

Sanitize output where required.

Do not enable arbitrary HTML unless there is a very strong reason.

==================================================
WEBVIEW SECURITY
==================================================

Use a strong Webview Content Security Policy.

Prefer nonce-based scripts where applicable.

Only load required local resources.

Do not enable unsafe remote script access.

Treat all messages from the Webview as untrusted.

Validate message shapes.

Use typed/discriminated message unions.

Example concepts:

Webview → Extension

sendMessage
cancelRequest
newSession
retryConnection
approvePermission
denyPermission
selectModel
selectAgent

Extension → Webview

initialState
connectionState
sessionChanged
messageStarted
messageDelta
messageCompleted
toolEvent
permissionRequest
requestCancelled
error

Change names if better.

==================================================
PERMISSIONS
==================================================

Use OpenCode's native permission system.

Do not implement an unrestricted shell execution mechanism.

When OpenCode asks for permission, surface it clearly.

Example UX:

OpenCode wants to run:

npm install axios

[Allow]
[Deny]

Display enough context for the user to make an informed choice.

Support:

- allow
- deny

and additional native OpenCode permission choices only if they genuinely exist.

Do not automatically approve dangerous commands.

Do not silently approve:

- destructive deletes
- privilege escalation
- system modifications
- commands outside the intended workspace
- credential access

If OpenCode already performs risk classification or permission scoping, preserve it.

==================================================
SESSIONS
==================================================

Conversation continuity is required.

Example:

User:
اعمل Dashboard

then:

خلي الـ Sidebar collapsible

The second message should belong to the same OpenCode session.

Implement the actual OpenCode session lifecycle.

Handle where supported:

- create
- resume
- current session
- cancel current task
- start new conversation
- stale session
- server restart
- VS Code reload

For MVP, persist only what is safe and justified.

Do not store full conversations permanently unless necessary.

==================================================
STREAMING
==================================================

Use OpenCode SSE/event streaming if verified.

The UI should progressively show the response.

Do not wait for the entire task to finish if streaming is available.

Do not necessarily post every single character into the Webview.

Batch small deltas if needed for performance.

Handle:

- event parsing
- disconnect
- malformed event
- cancellation
- completion
- errors
- session filtering

Ensure events from one session do not accidentally appear in another conversation.

==================================================
TOOLS AND ACTION PRESENTATION
==================================================

When useful, expose OpenCode activity such as:

Reading:
src/components/Navbar.tsx

Editing:
src/components/Navbar.tsx

Running:
npm run test

Do not fabricate tool events.

Only show activity derived from actual OpenCode events.

Keep this secondary to the main conversation.

==================================================
CANCELLATION
==================================================

The Stop button must perform real cancellation.

Do not merely stop rendering output.

If OpenCode supports a cancel/abort API:

invoke it.

Verify behavior.

Update UI state correctly after cancellation.

==================================================
ERROR HANDLING
==================================================

Normalize errors into user-friendly categories.

Examples:

- OpenCode executable not found
- invalid custom executable path
- OpenCode failed to start
- server startup timeout
- authentication/configuration missing
- workspace missing
- server connection failed
- SSE disconnected
- session creation failed
- request failed
- permission denied
- request cancelled
- OpenCode crashed
- unsupported API behavior

The normal UI should not dump giant internal stack traces.

Detailed errors should go to the diagnostic OutputChannel.

==================================================
LOGGING
==================================================

Create a VS Code OutputChannel.

Suggested name:

ArabiCode

Log useful lifecycle information such as:

- extension activation
- OpenCode detection result
- server startup
- selected port
- connection state
- session ID where safe
- failures
- cleanup

Do NOT log:

- authentication secrets
- environment secrets
- passwords
- tokens

Avoid logging full user prompts by default.

Support debug logging if useful.

==================================================
SETTINGS
==================================================

Consider settings such as:

arabicode.executablePath
arabicode.autoStart
arabicode.debugLogging

Potentially:

preferredModel
preferredAgent

only if useful and supported.

Do not create excessive configuration.

Defaults should work for ordinary users.

==================================================
OPENCODE DETECTION
==================================================

Automatically locate OpenCode when practical.

Support:

Windows
macOS
Linux

Do not hardcode:

C:\Users\SomeUser\...

Use platform-appropriate executable resolution.

Allow users to configure an explicit executable path if auto-detection fails.

Friendly missing state:

OpenCode was not detected.

[Retry Detection]
[Configure Path]
[Setup Instructions]

Do not silently install system software.

==================================================
CROSS-PLATFORM PROCESS HANDLING
==================================================

Avoid POSIX-only assumptions.

Correctly handle:

- Windows executable resolution
- Windows paths
- spaces in paths
- macOS
- Linux
- argument passing
- process spawning
- quoting

Prefer spawn with argument arrays over building shell command strings.

Avoid shell=true unless absolutely required and justified.

==================================================
PROCESS CLEANUP
==================================================

Prevent leaked OpenCode server processes.

Track ownership.

On extension deactivation:

- close SSE connections
- cancel or finish resources safely
- stop only extension-owned server processes
- dispose OutputChannel/listeners
- dispose Webview-related resources

Handle VS Code reload/restart appropriately.

==================================================
DEPENDENCIES
==================================================

Prefer minimal dependencies.

Do not introduce React/Vue/Svelte automatically.

Choose the simplest frontend architecture that can cleanly support the UI.

Vanilla TypeScript/DOM is acceptable and may be preferable for the MVP.

If using a framework provides a clear maintainability advantage, document the decision.

Do not use Next.js inside the Webview.

This is a VS Code extension, not a web application.

==================================================
STATE MANAGEMENT
==================================================

Keep state straightforward.

Likely state includes:

- OpenCode detection
- server status
- workspace
- current session
- messages
- current streaming state
- permission request
- error state
- optional selected model
- optional selected agent

Do not add Redux or another complex state library without evidence it is necessary.

==================================================
PROJECT STRUCTURE
==================================================

Choose a structure appropriate for the actual complexity.

A simple single-extension repository is preferred for MVP unless there is a concrete reason for a monorepo.

Example conceptual structure:

src/
  extension.ts

  application/
    OpenCodeController.ts
    SessionController.ts

  opencode/
    OpenCodeClient.ts
    OpenCodeDetector.ts
    OpenCodeServer.ts
    OpenCodeEvents.ts
    types.ts

  webview/
    ChatViewProvider.ts
    messages.ts

webview/
  main.ts
  styles.css

docs/
  PRODUCT_SPEC.md
  OPENCODE_DISCOVERY.md
  ARCHITECTURE.md
  SECURITY.md
  TESTING.md
  RELEASE.md
  IMPLEMENTATION_STATUS.md

test/

package.json
tsconfig.json
README.md
CONTRIBUTING.md
.gitignore

This is a suggestion.

Improve it if needed.

Do NOT build a monorepo just because a previous idea mentioned packages.

==================================================
DOCUMENTATION REQUIRED
==================================================

Create and maintain:

docs/PRODUCT_SPEC.md

Include:

- problem
- target users
- goals
- non-goals
- user journey
- functional requirements
- technical constraints
- acceptance criteria


docs/OPENCODE_DISCOVERY.md

Include:

- environment
- Node version
- OpenCode version
- installation information
- verified commands
- verified serve behavior
- verified API mechanisms
- actual session behavior
- actual streaming behavior
- cancellation
- permissions
- authentication
- selected integration
- rejected alternatives
- fallback strategy


docs/ARCHITECTURE.md

Include:

- system overview
- components
- data flow
- server lifecycle
- message flow
- SSE flow
- session flow
- permission flow
- workspace flow
- security boundaries
- architecture decisions


docs/SECURITY.md

Include:

- localhost server threat model
- authentication
- Webview security
- CSP
- message validation
- permission model
- secrets
- logs
- executable path risk
- workspace boundaries


docs/TESTING.md

Include:

- automated testing
- integration testing
- RTL testing
- manual testing
- platform matrix


docs/RELEASE.md

Include:

- build
- package
- install VSIX
- release checklist


docs/IMPLEMENTATION_STATUS.md

Keep this updated throughout development.

Include:

- current phase
- completed
- in progress
- remaining
- blockers
- known limitations
- test status
- packaging status

==================================================
PHASE 1 — DISCOVERY + FOUNDATION
==================================================

Immediately:

1. Verify folder write access.
2. Inspect environment.
3. Re-verify OpenCode serve/API details.
4. Create documentation.
5. Choose architecture.
6. Initialize repository.
7. Create package.json.
8. Configure TypeScript.
9. Configure build.
10. Configure linting if useful.
11. Configure tests.
12. Configure VS Code extension manifest.
13. Configure Extension Development Host launch.

Run:

- install
- typecheck
- build
- tests

Fix failures.

Do not stop here.

==================================================
PHASE 2 — OPENCODE DETECTION
==================================================

Implement:

- executable detection
- configured executable override
- version detection
- capability verification where practical
- useful errors

Test it.

==================================================
PHASE 3 — MANAGED OPENCODE SERVER
==================================================

Implement:

- server process ownership
- localhost binding
- port strategy
- authentication strategy
- startup
- readiness
- crash detection
- stop
- cleanup

Test it independently from the final UI where possible.

Do not continue with a fake/mock-only implementation if the real OpenCode installation is available.

==================================================
PHASE 4 — HTTP CLIENT + SSE
==================================================

Implement real communication.

Prove:

- server reachable
- session can be created
- prompt can be sent
- response can be received
- events can be subscribed to
- cancellation works
- permission responses can be sent if available

Use actual API schemas.

==================================================
PHASE 5 — FIRST VERTICAL SLICE
==================================================

Before building optional polish, complete this exact flow:

1. Start Extension Development Host.
2. Open a normal workspace.
3. Open ArabiCode sidebar.
4. Extension detects OpenCode.
5. Extension starts/connects to OpenCode.
6. Session is created.
7. User enters:

عدل الملف src/app/page.tsx وخليه responsive باستخدام Tailwind

8. Verify the logical text reaches OpenCode unchanged.
9. Receive OpenCode response.
10. Show streamed response.
11. Ensure Arabic is visually readable.
12. Ensure src/app/page.tsx remains visually LTR.
13. Stop button can cancel an active request.
14. Extension shuts down cleanly.

This vertical slice is the highest priority.

==================================================
PHASE 6 — CHAT UI
==================================================

Improve UI after vertical slice works.

Implement:

- empty state
- connected state
- disconnected state
- streaming state
- error state
- chat messages
- multiline input
- send
- stop
- new session
- workspace name
- OpenCode status

Keep UX focused.

==================================================
PHASE 7 — RTL / MIXED LANGUAGE HARDENING
==================================================

Test all required strings.

Also test:

Arabic + JSX

استخدم <UserCard /> هنا

Arabic + generic TypeScript:

خلي النوع Promise<User[]> بدل any

Arabic + CSS:

غير display: flex إلى grid

Arabic + Windows path:

عدل C:\Projects\my-app\src\app\page.tsx

Arabic + POSIX path:

عدل /home/user/project/src/app/page.tsx

Arabic + URL:

راجع https://localhost:3000/api/users

Arabic + command:

شغل npm run build وبعدها npm test

Arabic + punctuation:

هل المشكلة في getUser(id: number)، ولا في الـ API؟

Arabic + numbers:

اعرض أول 10 عناصر وخلي limit = 10

Do visual/manual tests where automated tests cannot fully validate browser BiDi rendering.

==================================================
PHASE 8 — PERMISSIONS
==================================================

Implement OpenCode-native permission UX.

Prove:

- permission appears
- command/details appear correctly
- allow works
- deny works
- UI updates
- no accidental auto-approval

==================================================
PHASE 9 — SESSION UX
==================================================

Prove this sequence works:

User:
اعمل Navbar responsive

Then:

خليه collapsible على الموبايل

Then:

تمام، عدل الـ spacing بس ومتغيرش الألوان

The conversation must continue through the same OpenCode session.

New Session should intentionally start fresh context.

==================================================
PHASE 10 — ONBOARDING + ERROR UX
==================================================

Handle:

OpenCode installed
OpenCode missing
invalid executable path
server startup failure
workspace missing
connection loss
authentication/configuration issue

Make messages understandable to ordinary developers.

==================================================
PHASE 11 — SECURITY REVIEW
==================================================

Review:

- localhost exposure
- server authentication
- server ownership
- process execution
- executable configuration
- Webview CSP
- XSS
- Markdown
- Webview message validation
- permissions
- environment variables
- logs
- file/workspace scope

Fix important issues.

==================================================
PHASE 12 — TESTING
==================================================

Create practical automated tests.

Test particularly:

- message serialization preserves Arabic
- Arabic prompt round-trip is unchanged
- Webview typed messages
- event normalization
- session routing
- server lifecycle logic
- error mapping
- permissions
- cancellation
- configuration
- executable detection where feasible

Do not pretend automated DOM tests prove all visual RTL behavior.

Document manual RTL validation separately.

==================================================
PHASE 13 — PACKAGING
==================================================

Set up VS Code extension packaging.

Produce a local .vsix.

Run the actual packaging command.

Verify the resulting file exists.

If possible, install/test the VSIX locally.

Do not claim packaging success without producing the file.

==================================================
README
==================================================

Create a professional README.

Include:

- what the extension does
- why it exists
- current status
- screenshots section/placeholders
- features
- requirements
- installation
- OpenCode requirement
- local VSIX installation
- usage
- Arabic/RTL behavior
- development setup
- testing
- build
- packaging
- troubleshooting
- security notes
- limitations
- contributing

Do not make unsupported marketing claims.

==================================================
CONTRIBUTING
==================================================

Create CONTRIBUTING.md.

Include:

- setup
- architecture overview
- coding conventions
- test expectations
- RTL testing
- PR expectations
- bug reports

==================================================
ACCESSIBILITY
==================================================

Use semantic HTML.

Support keyboard navigation.

Provide labels for buttons.

Manage focus reasonably.

Do not depend only on icons without accessible names.

==================================================
QUALITY RULES
==================================================

Use strict TypeScript.

Avoid `any` unless unavoidable and justified.

Avoid giant files.

Avoid unnecessary abstraction.

Avoid duplicate logic.

Avoid hardcoded machine paths.

Avoid hidden assumptions.

Prefer typed domain models.

Validate external data where useful.

Dispose resources correctly.

Do not silence errors merely to make builds pass.

==================================================
QUALITY GATES
==================================================

At the end of every significant phase run relevant:

- build
- typecheck
- lint
- unit tests
- integration tests

If something fails:

investigate it.

Fix it when possible.

Do not declare the phase complete while known important tests are failing.

Update:

docs/IMPLEMENTATION_STATUS.md

after significant milestones.

==================================================
SELF-REVIEW
==================================================

After each major component, inspect your own work for:

- OpenCode API assumptions
- race conditions
- process leaks
- SSE leaks
- session cross-talk
- bad cancellation
- wrong workspace
- hardcoded ports
- hardcoded paths
- security issues
- XSS
- weak CSP
- accidental prompt transformation
- bad RTL behavior
- inaccessible controls
- over-engineering
- unnecessary dependencies

Fix discovered issues.

==================================================
IMPORTANT: DO NOT BUILD A TERMINAL EMULATOR
==================================================

Because OpenCode has previously been discovered to support serve/HTTP/SSE, there should normally be no reason to implement:

- PTY interception
- VT100 parser
- ANSI virtual terminal
- terminal cursor remapping
- Arabic terminal shaping engine

Do not implement these unless focused discovery proves the structured server integration is unusable.

If you believe PTY is necessary:

STOP before implementing it.

Write an ADR explaining:

- what structured approaches were tested
- why each failed
- evidence
- proposed PTY design
- complexity/risk

Then report the blocker.

==================================================
MVP DEFINITION OF DONE
==================================================

Do not call the MVP complete until all practical items below are true:

[ ] Extension activates successfully.

[ ] Sidebar can open.

[ ] OpenCode is detected automatically or configured manually.

[ ] OpenCode server integration uses verified APIs.

[ ] Server remains local and safely managed.

[ ] Correct workspace is used.

[ ] Session is created.

[ ] User can type Arabic normally.

[ ] Arabic + English mixed input is readable.

[ ] Arabic + code mixed input is readable.

[ ] Logical outgoing Arabic text is unchanged.

[ ] Prompt reaches OpenCode.

[ ] Response is received.

[ ] Response streams when supported.

[ ] Arabic responses render correctly.

[ ] Inline code renders LTR.

[ ] Code blocks render LTR.

[ ] Paths are readable.

[ ] Commands are readable.

[ ] URLs are readable.

[ ] Same-session follow-up works.

[ ] New Session works.

[ ] Cancellation performs real OpenCode cancellation.

[ ] Permission requests can be surfaced.

[ ] Allow/Deny works where supported.

[ ] Errors are understandable.

[ ] No dangerous auto-approval behavior.

[ ] Webview has appropriate CSP/security.

[ ] Server/process cleanup works.

[ ] TypeScript passes.

[ ] Build passes.

[ ] Tests pass.

[ ] Documentation exists.

[ ] VSIX package is successfully created.

==================================================
PRIMARY ACCEPTANCE TEST
==================================================

The final experience should allow this scenario:

User opens a Next.js project.

User opens ArabiCode.

Status shows something equivalent to:

OpenCode Connected
Workspace: my-next-app

User types:

بص على المشروع الأول وبعد كده عدل الـ Navbar وخليه responsive باستخدام Tailwind ومتغيرش التصميم الحالي

The Arabic displays correctly.

The exact logical prompt reaches OpenCode unchanged.

OpenCode inspects the workspace.

The sidebar streams useful progress/response.

Any displayed paths such as:

src/components/Navbar.tsx

remain LTR.

Any code such as:

export function Navbar() {
  return <nav>...</nav>;
}

remains LTR.

Then user types:

تمام، دلوقتي عدل src/app/page.tsx وخلي الـ spacing أحسن على الموبايل

OpenCode understands this is the same conversation.

If OpenCode needs permission to execute:

npm run build

the extension shows the permission request.

User can allow or deny it.

The entire workflow should happen without requiring the user to interact with the OpenCode TUI.

==================================================
PRODUCT EXTENSIBILITY
==================================================

Design cleanly enough that future versions might support other coding agents.

However:

DO NOT build Aider support now.
DO NOT build Claude CLI support now.
DO NOT build generic terminal-agent support now.

OpenCode is the only MVP target.

Generalize only where abstraction naturally improves current OpenCode code.

==================================================
FUTURE POSSIBILITIES — NOT MVP
==================================================

Potential later features:

- conversation history browser
- file/tool activity timeline
- diff previews
- richer permission UI
- model management
- agent management
- context attachments
- selected-file context
- editor selection context
- multiple workspaces
- multiple concurrent sessions
- standalone desktop client
- other AI coding agents
- extracted reusable BiDi developer-chat UI package

Do not let these delay the MVP.

==================================================
AUTONOMY
==================================================

You have authority to make normal engineering decisions.

You may:

- change proposed folder structure
- choose libraries
- remove unnecessary libraries
- improve interfaces
- change internal event models
- change build tooling
- improve server lifecycle
- improve UX
- refactor architecture

provided that:

1. The core product requirements remain intact.
2. Arabic prompts remain logically unchanged.
3. OpenCode uses a supported structured integration.
4. Security is not weakened.
5. Significant decisions are documented.
6. You do not over-engineer the MVP.

Do not interrupt implementation for minor preference questions.

==================================================
WHEN TO ASK THE USER
==================================================

Only ask me when there is a genuine external blocker such as:

- interactive authentication only I can complete
- operating-system permission only I can grant
- missing software requiring explicit permission to install
- a product/legal decision that cannot reasonably be inferred
- a sandbox restriction you cannot work around

Before asking:

attempt reasonable debugging.

When reporting a blocker include:

BLOCKER:
exact issue

EVIDENCE:
actual error/output

ATTEMPTS:
what you tried

REQUIRED USER ACTION:
the minimum thing I need to do

NEXT STEP AFTER ACTION:
what you will continue with

==================================================
DO NOT STOP AT A PLAN
==================================================

Do not respond after creating architecture documents with:

"Here is the proposed plan."

Continue implementing.

Do not stop after scaffolding.

Do not stop after creating the Webview.

Do not stop after creating mocks.

Continue until the MVP is genuinely runnable or an external blocker prevents progress.

==================================================
FINAL REVIEW
==================================================

Before declaring completion, perform a final engineering review.

Verify:

- Is OpenCode integration based on real verified APIs?
- Does the extension avoid TUI parsing?
- Is OpenCode server local-only?
- Is authentication handled correctly if available?
- Are credentials protected?
- Does Arabic remain unchanged logically?
- Does Arabic render correctly?
- Is code LTR?
- Are file paths LTR/readable?
- Does streaming actually work?
- Does cancellation actually cancel OpenCode?
- Does session continuity actually work?
- Are permission requests actually wired to OpenCode?
- Is Webview input validated?
- Is CSP adequate?
- Can OpenCode crash without breaking VS Code?
- Are child processes cleaned up?
- Are SSE resources cleaned up?
- Are platform assumptions documented?
- Is the project understandable to another developer?
- Does build pass?
- Do tests pass?
- Does VSIX packaging actually succeed?

Fix important failures before finishing.

==================================================
FINAL REPORT
==================================================

When the MVP is complete, give me a concise report containing:

1. Architecture selected.
2. Exact verified OpenCode integration mechanism.
3. OpenCode server lifecycle strategy.
4. Main modules/files created.
5. Arabic/RTL strategy.
6. Session implementation.
7. Streaming implementation.
8. Permission implementation.
9. Security implementation.
10. Test results.
11. Build result.
12. VSIX file path.
13. What was manually tested.
14. What was automatically tested.
15. Known limitations.
16. Recommended next improvements.

Clearly label anything that is:

- implemented and tested
- implemented but partially tested
- not implemented
- future work

Do not exaggerate completion status.

==================================================
START NOW
==================================================

Begin now.

Your immediate sequence should be:

1. Verify workspace write access.
2. Inspect repository/environment.
3. Re-verify OpenCode 1.2.25 serve/API details.
4. Create the initial documentation.
5. Initialize the VS Code extension project.
6. Implement the OpenCode integration foundation.
7. Build the first real end-to-end vertical slice.
8. Test it.
9. Fix failures.
10. Continue through MVP hardening and packaging.

Do the work using the tools available to you.

Do not wait for further instructions unless genuinely blocked.