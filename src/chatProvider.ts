import { randomBytes } from 'node:crypto';
import { relative } from 'node:path';
import * as vscode from 'vscode';
import { insideWorkspace } from './attachments.js';
import type { Attachment } from './attachmentTypes.js';
import { ChatController, Folder } from './chatController.js';
import { rankFiles } from './files.js';
import { canonicalPath } from './server.js';
import { HostMessage, parseViewMessage, ViewMessage } from './protocol.js';

export const ORIGINAL_SCHEME = 'arabicode-original';

/** Connects the controller to the VS Code sidebar. */
export class ChatProvider implements vscode.WebviewViewProvider, vscode.TextDocumentContentProvider, vscode.Disposable {
  private view?: vscode.WebviewView;
  private viewReady = false;
  private readonly waiting: Attachment[] = [];
  private fileList?: { at: number; paths: Promise<string[]> };
  readonly controller: ChatController;

  constructor(private readonly context: vscode.ExtensionContext, private readonly output: vscode.OutputChannel) {
    const { workspaceState, globalState } = context;
    const memento = (key: string) => key === 'model' ? globalState : workspaceState;
    this.controller = new ChatController({
      post: message => void this.view?.webview.postMessage(message),
      log: line => output.appendLine(line),
      folder: selectFolder,
      settings: () => { const config = vscode.workspace.getConfiguration('arabicode'); return { executablePath: config.get('executablePath', ''), startupTimeout: config.get('startupTimeout', 60_000) }; },
      store: { get: key => memento(key).get<string>(`arabicode.${key}`), set: (key, value) => void memento(key).update(`arabicode.${key}`, value) }
    });
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view; this.viewReady = false;
    view.webview.options = { enableScripts: true, localResourceRoots: [this.assets()] };
    view.webview.html = this.html(view.webview);
    view.webview.onDidReceiveMessage(raw => {
      const message = parseViewMessage(raw);
      if (message) void this.onMessage(message); else this.output.appendLine('Rejected invalid webview message');
    });
    view.onDidDispose(() => { if (this.view === view) { this.view = undefined; this.viewReady = false; } });
  }

  dispose(): Promise<void> { return this.controller.dispose(); }

  private async onMessage(message: ViewMessage): Promise<void> {
    const chat = this.controller;
    switch (message.type) {
      case 'ready': this.viewReady = true; for (const attachment of this.waiting.splice(0)) this.attach(attachment); return chat.ready();
      case 'retry': await chat.connect(); return;
      case 'send': return chat.send(message.text, message.attachments);
      case 'findFiles': { const files = rankFiles(await this.files(), message.query); void this.view?.webview.postMessage({ type: 'files', query: message.query, files } satisfies HostMessage); return; }
      case 'selectAgent': return chat.selectAgent(message.name);
      case 'redo': return chat.redo();
      case 'undo': {
        const confirm = 'تراجع';
        if (await vscode.window.showWarningMessage('ترجع لقبل الرسالة دي؟', { modal: true, detail: 'الرسالة وكل اللي بعدها هيختفوا، والملفات اللي OpenCode عدّلها هترجع لحالتها قبلها. لو عدّلت نفس الملفات بإيدك بعدها، تعديلك هيرجع معاهم. تقدر تسترجع قبل ما تبعت رسالة جديدة.' }, confirm) === confirm) await chat.undo(message.messageId);
        return;
      }
      case 'openDiff': return this.openDiff(message.path);
      case 'cancel': return chat.cancel();
      case 'newSession': return chat.newSession();
      case 'listSessions': return chat.listSessions();
      case 'openSession': return chat.openSession(message.id);
      case 'deleteSession': {
        const confirm = 'احذف';
        if (await vscode.window.showWarningMessage('تحذف المحادثة دي نهائيًا؟', { modal: true, detail: 'هتتحذف من OpenCode كمان. ملفات المشروع مش هتتغير.' }, confirm) === confirm) await chat.deleteSession(message.id);
        return;
      }
      case 'listModels': return chat.showModels();
      case 'selectModel': return chat.selectModel(message.id);
      case 'permission': return chat.permission(message.id, message.decision);
      case 'answer': return chat.answer(message.id, message.answers);
      case 'rejectQuestion': return chat.rejectQuestion(message.id);
      case 'openFile': return this.openFile(message.path);
      case 'action': return this.action(message.action);
    }
  }

  private async openFile(path: string): Promise<void> {
    const root = this.controller.workspacePath;
    if (!root) return;
    const target = insideWorkspace(root, path);
    if (!target) { void vscode.window.showWarningMessage('الملف ده بره المشروع المفتوح.'); return; }
    try { await vscode.window.showTextDocument(vscode.Uri.file(target), { preview: true }); }
    catch { void vscode.window.showWarningMessage(`تعذر فتح ${path}`); }
  }

  private async openDiff(path: string): Promise<void> {
    const root = this.controller.workspacePath, change = this.controller.originalContent(path), target = root && insideWorkspace(root, path);
    if (!change || !target) return;
    // The query makes each original unique, so VS Code never shows a cached older version.
    const original = (side: 'before' | 'after') => vscode.Uri.from({ scheme: ORIGINAL_SCHEME, path: `/${path}`, query: JSON.stringify({ side, at: Date.now() }) });
    await vscode.commands.executeCommand('vscode.diff', original('before'), change.status === 'deleted' ? original('after') : vscode.Uri.file(target), `${path} (قبل ↔ بعد)`, { preview: true });
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return (JSON.parse(uri.query) as { side: string }).side === 'before' ? this.controller.originalContent(uri.path.slice(1))?.before ?? '' : '';
  }

  /** Adds the editor selection, or a whole file from the explorer, to the next message. */
  async addToChat(resource?: vscode.Uri): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    const selected = editor && (!resource || resource.toString() === editor.document.uri.toString()) ? editor : undefined;
    const uri = resource ?? selected?.document.uri;
    const folder = uri && vscode.workspace.getWorkspaceFolder(uri);
    if (!uri || !folder || uri.scheme !== 'file') { void vscode.window.showWarningMessage('افتح ملف من المشروع الأول.'); return; }
    if ((await vscode.workspace.fs.stat(uri)).type & vscode.FileType.Directory) { void vscode.window.showWarningMessage('اختار ملف، مش فولدر.'); return; }
    if (selected?.document.isDirty) {
      const save = 'احفظ وأضف';
      if (await vscode.window.showWarningMessage('الملف فيه تعديلات مش محفوظة، والموديل بيقرا النسخة المحفوظة.', save) !== save || !await selected.document.save()) return;
    }
    const selection = selected?.selection;
    // A selection that ends at column 0 does not include that last line.
    const lines = selection && !selection.isEmpty ? { start: selection.start.line + 1, end: Math.max(selection.start.line, selection.end.line - (selection.end.character === 0 ? 1 : 0)) + 1 } : {};
    // With several folders open, the chat works in only one of them.
    const root = this.controller.workspacePath ?? canonicalPath(folder.uri.fsPath), file = canonicalPath(uri.fsPath);
    if (!insideWorkspace(root, file)) { void vscode.window.showWarningMessage('الملف ده بره المشروع اللي الشات شغال عليه.'); return; }
    this.attach({ type: 'file', path: relative(root, file).replace(/\\/g, '/'), ...lines });
    await vscode.commands.executeCommand('arabicode.chat.focus');
  }

  private attach(attachment: Attachment): void {
    if (!this.viewReady) { this.waiting.push(attachment); return; }
    void this.view?.webview.postMessage({ type: 'attach', attachment } satisfies HostMessage);
  }

  /** Listed through VS Code so `files.exclude` applies; cached briefly because every keystroke asks. */
  private files(): Promise<string[]> {
    const root = this.controller.workspacePath;
    if (!root) return Promise.resolve([]);
    if (!this.fileList || Date.now() - this.fileList.at > 10_000) {
      const pattern = new vscode.RelativePattern(vscode.Uri.file(root), '**/*');
      const search = vscode.workspace.findFiles(pattern, '**/{node_modules,.git,dist,build,out,.next,coverage,vendor,__pycache__,.venv}/**', 20_000);
      this.fileList = { at: Date.now(), paths: Promise.resolve(search).then(uris => uris.map(uri => relative(vscode.Uri.file(root).fsPath, uri.fsPath).replace(/\\/g, '/'))) };
    }
    return this.fileList.paths;
  }

  private async action(action: Extract<ViewMessage, { type: 'action' }>['action']): Promise<void> {
    if (action === 'logs') this.output.show();
    else if (action === 'choosePath') await vscode.commands.executeCommand('workbench.action.openSettings', 'arabicode.executablePath');
    else if (action === 'install') await vscode.env.openExternal(vscode.Uri.parse('https://opencode.ai/docs'));
    else { const terminal = vscode.window.createTerminal('OpenCode Login'); terminal.show(); terminal.sendText('opencode auth login'); }
  }

  private assets(): vscode.Uri { return vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview'); }

  private html(webview: vscode.Webview): string {
    const nonce = randomBytes(18).toString('base64url');
    const asset = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(this.assets(), name)).toString();
    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${asset('main.css')}"><title>ArabiCode</title>
</head>
<body><div id="app"></div><script nonce="${nonce}" src="${asset('main.js')}"></script></body>
</html>`;
  }
}

async function selectFolder(): Promise<Folder | undefined> {
  const toFolder = (folder: vscode.WorkspaceFolder): Folder => ({ name: folder.name, path: folder.uri.fsPath });
  const folders = (vscode.workspace.workspaceFolders ?? []).filter(folder => folder.uri.scheme === 'file');
  if (folders.length <= 1) return folders[0] && toFolder(folders[0]);
  const document = vscode.window.activeTextEditor?.document.uri;
  const active = document && vscode.workspace.getWorkspaceFolder(document);
  if (active && active.uri.scheme === 'file') return toFolder(active);
  const pick = await vscode.window.showQuickPick(folders.map(folder => ({ label: folder.name, description: folder.uri.fsPath, folder })), { placeHolder: 'اختر مجلد المشروع الذي سيعمل عليه OpenCode' });
  return pick && toFolder(pick.folder);
}
