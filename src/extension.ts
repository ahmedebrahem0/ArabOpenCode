import * as vscode from 'vscode';
import { ChatProvider, ORIGINAL_SCHEME } from './chatProvider.js';

let provider: ChatProvider | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel('ArabiCode');
  const chat = provider = new ChatProvider(context, output);
  const focus = () => vscode.commands.executeCommand('arabicode.chat.focus');
  context.subscriptions.push(
    output, chat,
    vscode.window.registerWebviewViewProvider('arabicode.chat', chat, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.workspace.registerTextDocumentContentProvider(ORIGINAL_SCHEME, chat),
    vscode.commands.registerCommand('arabicode.openChat', focus),
    vscode.commands.registerCommand('arabicode.addToChat', (resource?: vscode.Uri) => chat.addToChat(resource)),
    vscode.commands.registerCommand('arabicode.newSession', async () => { await focus(); chat.controller.newSession(); }),
    vscode.commands.registerCommand('arabicode.selectModel', async () => { await focus(); await chat.controller.showModels(); }),
    vscode.commands.registerCommand('arabicode.retryConnection', async () => { await focus(); await chat.controller.connect(); }),
    vscode.commands.registerCommand('arabicode.showLogs', () => output.show())
  );
}

export async function deactivate(): Promise<void> { await provider?.dispose(); provider = undefined; }
