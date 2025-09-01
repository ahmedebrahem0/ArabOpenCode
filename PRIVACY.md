# Privacy

ArabiCode does not operate its own AI model or hosted AI service. It communicates over local loopback with the OpenCode installation running on the user's computer.

OpenCode may send prompts, source code, file contents, or other project context to the AI provider selected in the user's OpenCode configuration. Provider retention, training, processing location, and other data practices depend on OpenCode configuration and the provider's terms. ArabiCode therefore does not claim that all data remains on-device.

ArabiCode does not enable prompt logging by default and is designed not to log credentials or generated server passwords. Diagnostic logs may include OpenCode-provided workspace information; inspect and redact logs before sharing them.

The generated server credential remains in the VS Code Extension Host and OpenCode process environment. It is not sent to the Webview. Provider credentials remain managed by OpenCode.

Users should review their OpenCode configuration and AI provider privacy terms before sending sensitive code or data.
