import { FilePart, fromFilePart, toFilePart } from './attachments.js';
import { Attachment, attachmentLabel } from './attachmentTypes.js';
import { AppError, FriendlyError, connectionLost, messageOf } from './errors.js';
import { EventNormalizer, mapHistory } from './eventNormalizer.js';
import { AvailableModel, parseSlashCommand, SlashCommand } from './models.js';
import { FileDiff, HttpError, OpenCodeClient, OpenCodeEvent, PermissionReply, StoredMessage } from './opencodeClient.js';
import type { AgentInfo, ConnectionState, HostMessage } from './protocol.js';
import { canonicalPath, detectOpenCode, executableCandidates, ManagedServer } from './server.js';

export interface Folder { name: string; path: string; }
export interface ControllerHost {
  post(message: HostMessage): void;
  log(line: string): void;
  /** Resolves the workspace folder, asking the user when it is ambiguous. */
  folder(): Promise<Folder | undefined>;
  /** Extra variables for the OpenCode process. Tests use this to isolate its data. */
  environment?: Record<string, string>;
  settings(): { executablePath: string; startupTimeout: number };
  store: { get(key: StoreKey): string | undefined; set(key: StoreKey, value: string | undefined): void };
}
export type StoreKey = 'session' | 'model' | 'agent';

const MAX_RECONNECTS = 5;
const CANCEL_GRACE_MS = 3000;
const ERROR_SETTLE_MS = 1500;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Conversation state and OpenCode lifecycle, independent of the VS Code API. */
export class ChatController {
  private readonly server: ManagedServer;
  private client?: OpenCodeClient;
  private folder?: Folder;
  private connection: ConnectionState = 'idle';
  private error?: FriendlyError;
  private connecting?: Promise<boolean>;
  private subscription?: AbortController;
  private sessionId?: string;
  private title?: string;
  private normalizer?: EventNormalizer;
  private busy = false;
  private cancelling = false;
  private models: AvailableModel[] = [];
  private modelId?: string;
  private agents: AgentInfo[] = [];
  private agent?: string;
  private changes: FileDiff[] = [];
  private revertedId?: string;
  /** Unanswered permission and question cards, replayed when the view reloads. */
  private readonly pending = new Map<string, HostMessage>();

  constructor(private readonly host: ControllerHost) {
    this.server = new ManagedServer(line => host.log(`[server] ${line}`), host.environment);
    this.modelId = host.store.get('model');
    this.agent = host.store.get('agent');
  }

  get workspacePath(): string | undefined { return this.folder?.path; }
  /** File content before this conversation changed it. */
  originalContent(path: string): FileDiff | undefined { return this.changes.find(change => change.file === path); }
  get serverPid(): number | undefined { return this.server.pid; }

  // ── Connection ──────────────────────────────────────────────

  async ready(): Promise<void> {
    this.state();
    this.postModels(false); this.postAgents();
    if (this.connection === 'connected') await this.guard(() => this.sync());
    else if (this.connection === 'idle') await this.connect();
  }

  connect(): Promise<boolean> {
    return this.connecting ??= this.open().finally(() => { this.connecting = undefined; });
  }

  private async open(): Promise<boolean> {
    this.connection = 'connecting'; this.error = undefined; this.state();
    try {
      await this.disconnect();
      const folder = await this.host.folder();
      if (!folder) throw new AppError({ title: 'مفيش مشروع مفتوح', hint: 'افتح فولدر المشروع من File ثم Open Folder عشان نقدر نشتغل عليه.', actions: ['retry'] });
      this.folder = { ...folder, path: canonicalPath(folder.path) };
      const { executablePath, startupTimeout } = this.host.settings();
      const client = this.client = await this.startServer(executablePath, this.folder.path, startupTimeout);
      await this.subscribe(client);
      this.connection = 'connected'; this.state();
      void this.loadModels().catch(error => this.host.log(`[models] ${messageOf(error)}`));
      void this.loadAgents().catch(error => this.host.log(`[agents] ${messageOf(error)}`));
      const previous = this.sessionId ?? this.host.store.get('session');
      if (previous) await this.restore(previous);
      return true;
    } catch (error) {
      await this.disconnect();
      this.fail(this.friendly(error));
      return false;
    }
  }

  /** Launching OpenCode can take seconds, so the version check only runs to explain a failed start. */
  private async startServer(configured: string, directory: string, timeout: number): Promise<OpenCodeClient> {
    const [preferred] = executableCandidates(configured);
    try { return await this.server.start(preferred!, directory, timeout); }
    catch (error) {
      this.host.log(`[server] ${messageOf(error)}`);
      const detection = await detectOpenCode(configured);
      this.host.log(`Detected OpenCode ${detection.version} (${detection.command})`);
      if (detection.command === preferred) throw error;
      return this.server.start(detection.command, directory, timeout);
    }
  }

  private subscribe(client: OpenCodeClient): Promise<void> {
    const subscription = this.subscription = new AbortController();
    return new Promise((resolve, reject) => { this.watch(client, subscription.signal, resolve).then(resolve, reject); });
  }

  /** Keeps the event stream alive. A stream that ends without being aborted means the connection was lost. */
  private async watch(client: OpenCodeClient, signal: AbortSignal, onFirstOpen: () => void): Promise<void> {
    let opened = false, attempts = 0;
    while (!signal.aborted) {
      let reason = 'event stream ended';
      try {
        await client.events(signal, event => { attempts = 0; this.event(event); }, () => {
          if (opened) void this.guard(() => this.sync());
          opened = true; onFirstOpen();
        });
      } catch (error) { reason = messageOf(error); if (!opened) throw error; }
      if (signal.aborted) return;
      this.host.log(`[events] ${reason}`);
      const healthy = await client.health().then(h => h.healthy, () => false);
      if (signal.aborted) return;
      if (!healthy || ++attempts > MAX_RECONNECTS) { await this.disconnect(); this.fail(connectionLost(reason)); return; }
      await wait(300 * attempts);
    }
  }

  private async disconnect(): Promise<void> {
    this.subscription?.abort(); this.subscription = undefined;
    this.client = undefined; this.busy = false; this.cancelling = false; this.clearPending();
    await this.server.stop();
  }
  dispose(): Promise<void> { return this.disconnect(); }

  // ── Sessions ────────────────────────────────────────────────

  /** The OpenCode session is created with the first prompt, so unused chats never clutter the history. */
  newSession(): void {
    if (this.blockedByRequest()) return;
    this.setSession(undefined);
    this.host.post({ type: 'history', items: [] });
    this.state();
  }

  async listSessions(): Promise<void> {
    await this.guard(async client => {
      const sessions = (await client.listSessions()).filter(s => !s.parentID)
        .map(s => ({ id: s.id, title: s.title ?? s.id, updated: s.time?.updated ?? 0 })).sort((a, b) => b.updated - a.updated);
      this.host.post({ type: 'sessions', sessions, currentId: this.sessionId });
    });
  }

  async openSession(id: string): Promise<void> {
    if (id === this.sessionId || this.blockedByRequest()) return;
    await this.guard(async client => { const session = await client.getSession(id); this.setSession(id, session.title); await this.sync(); });
  }

  async deleteSession(id: string): Promise<void> {
    if (id === this.sessionId && this.blockedByRequest()) return;
    await this.guard(async client => { await client.deleteSession(id); if (id === this.sessionId) this.newSession(); await this.listSessions(); });
  }

  private async restore(id: string): Promise<void> {
    try { const session = await this.client!.getSession(id); this.setSession(id, session.title); await this.sync(); }
    catch (error) {
      this.host.log(`[session] could not restore: ${messageOf(error)}`);
      if (error instanceof HttpError && error.status === 404) this.setSession(undefined);
    }
  }

  private setSession(id: string | undefined, title?: string): void {
    this.sessionId = id; this.title = title; this.revertedId = undefined; this.clearPending(); this.setChanges([]);
    this.normalizer = id ? new EventNormalizer(id, this.folder?.path) : undefined;
    this.host.store.set('session', id);
  }

  /** Reloads the visible conversation, running state, and unanswered requests from OpenCode. */
  private async sync(rewound = false): Promise<void> {
    const client = this.client, id = this.sessionId;
    if (!client || !id) { this.state(); return; }
    const [session, changes, messages, children, status, permissions, questions] = await Promise.all([client.getSession(id), client.diff(id), client.messages(id), client.children(id), client.status(), client.pendingPermissions(), client.pendingQuestions()]);
    if (client !== this.client || id !== this.sessionId) return;
    this.normalizer = new EventNormalizer(id, this.folder?.path, children.map(c => c.id));
    this.revertedId = session.revert?.messageID;
    for (const { info } of messages) this.normalizer.normalize({ type: 'message.updated', properties: { info: { ...info, sessionID: id } } }, true);
    for (const part of messages.flatMap(m => m.parts)) if (part.type === 'text') this.normalizer.normalize({ type: 'message.part.updated', properties: { part } }, true);
    this.busy = (status[id]?.type ?? 'idle') !== 'idle';
    this.host.post({ type: 'history', items: mapHistory(messages, this.folder?.path, this.revertedId) });
    this.state(); this.setChanges(rewound || this.revertedId ? remainingChanges(messages, this.revertedId) : changes);
    this.pending.clear();
    for (const request of permissions) this.event({ type: 'permission.asked', properties: request });
    for (const request of questions) this.event({ type: 'question.asked', properties: request });
  }

  // ── Prompts ─────────────────────────────────────────────────

  async send(text: string, attachments: Attachment[] = []): Promise<void> {
    const command = parseSlashCommand(text);
    if (command) { await this.slash(command); return; }
    const giveBack = () => this.host.post({ type: 'restoreDraft', text, attachments });
    if (this.blockedByRequest()) { giveBack(); return; }
    if (!this.client && !await this.connect()) { giveBack(); return; }
    const client = this.client;
    if (!client) return;
    this.busy = true; this.state();
    try {
      const model = await this.resolveModel();
      if (model?.images === false && attachments.some(a => a.type === 'image')) throw new AppError({ title: 'الموديل ده مش بيشوف صور', hint: 'اختار موديل مكتوب جنبه «صور»، أو شيل الصورة وابعت تاني.', actions: ['changeModel'] });
      const files = attachments.map(item => this.filePart(item));
      if (!this.sessionId) { const session = await client.createSession(); this.setSession(session.id, session.title); }
      this.revertedId = undefined; this.state();
      this.host.post({ type: 'user', id: `local-${Date.now()}`, text, attachments: attachments.map(attachmentLabel) });
      await client.send(this.sessionId!, text, { model, agent: this.agent, files });
    } catch (error) {
      if (client !== this.client) { giveBack(); return; }
      this.finish();
      this.host.post({ type: 'error', error: this.friendly(error) });
      giveBack();
    }
  }

  private filePart(item: Attachment): FilePart {
    const part = toFilePart(item, this.folder!.path);
    if (!part) throw new AppError({ title: 'تعذر إرفاق ملف', hint: `الملف ${attachmentLabel(item)} مش موجود جوه المشروع. شيله وابعت تاني.`, actions: [] });
    return part;
  }

  /** Hides a turn and everything after it, and restores the files it changed. The prompt returns to the composer. */
  async undo(messageId: string): Promise<void> {
    const id = this.sessionId;
    if (!id || this.blockedByRequest()) return;
    await this.guard(async client => {
      const messages = await client.messages(id), index = messages.findIndex(m => m.info.id === messageId && m.info.role === 'user');
      if (index < 0) throw new Error(`Unknown message ${messageId}`);
      const edited = mapHistory(messages.slice(index), this.folder?.path).some(item => item.type === 'tool' && item.status === 'completed' && item.diff !== undefined);
      const session = await client.revert(id, messageId);
      await this.sync();
      const prompt = mapHistory([messages[index]!]).find(item => item.type === 'user');
      if (prompt?.type === 'user') this.host.post({ type: 'restoreDraft', text: prompt.text, attachments: messages[index]!.parts.map(part => fromFilePart(part, this.folder!.path)).filter((a): a is Attachment => !!a) });
      // OpenCode restores files from Git snapshots. Never claim it did when it had none.
      this.host.post({ type: 'notice', text: !edited ? 'رجّعنا المحادثة.' : session.revert?.diff ? 'رجّعنا المحادثة والملفات.' : 'رجّعنا المحادثة بس. الملفات ماتغيرتش، لأن OpenCode مالقاش نسخة محفوظة منها. التراجع عن الملفات محتاج المشروع يكون Git.' });
    });
  }

  async redo(): Promise<void> {
    const id = this.sessionId;
    if (!id || !this.revertedId || this.blockedByRequest()) return;
    await this.guard(async client => { await client.unrevert(id); await this.sync(true); });
  }

  async cancel(): Promise<void> {
    if (!this.busy || !this.sessionId || this.cancelling) return;
    this.cancelling = true;
    await this.guard(client => client.cancel(this.sessionId!));
    // OpenCode confirms with `session.idle`. Waiting for it stops a late event from ending the next request.
    const deadline = Date.now() + CANCEL_GRACE_MS;
    while (this.cancelling && Date.now() < deadline) await wait(50);
    if (this.cancelling) this.finish();
  }

  async permission(id: string, decision: PermissionReply): Promise<void> { await this.respond(id, client => client.permission(id, decision)); }
  async answer(id: string, answers: string[][]): Promise<void> { await this.respond(id, client => client.answerQuestion(id, answers)); }
  async rejectQuestion(id: string): Promise<void> { await this.respond(id, client => client.rejectQuestion(id)); }

  private async respond(id: string, reply: (client: OpenCodeClient) => Promise<void>): Promise<void> {
    const card = this.pending.get(id);
    if (!card) return;
    // A failed reply puts the card back; otherwise OpenCode would wait for an answer nobody can give.
    if (await this.guard(reply)) this.resolve(id); else if (this.pending.has(id)) this.host.post(card);
  }

  private event(event: OpenCodeEvent): void {
    if (event.type === 'session.diff' && !this.revertedId && event.properties?.sessionID === this.sessionId && Array.isArray(event.properties?.diff)) { this.setChanges(event.properties.diff as FileDiff[]); return; }
    for (const message of this.normalizer?.normalize(event, this.busy && !this.cancelling) ?? []) {
      switch (message.type) {
        case 'complete': this.finish(); break;
        case 'title': this.title = message.text; this.host.post(message); break;
        case 'resolved': this.resolve(message.id); break;
        case 'permission': case 'question': this.pending.set(message.id, message); this.host.post(message); break;
        case 'error': this.host.log(`[provider] ${message.error.detail ?? message.error.title}`); this.host.post(message); void this.settle(); break;
        default: this.host.post(message);
      }
    }
  }

  /** Some failures never emit `session.idle`; ask OpenCode instead of staying busy forever. */
  private async settle(): Promise<void> {
    const client = this.client, id = this.sessionId;
    await wait(ERROR_SETTLE_MS);
    if (!this.busy || !id || client !== this.client || id !== this.sessionId) return;
    const status = await client?.status().catch(() => undefined);
    if (status && (status[id]?.type ?? 'idle') === 'idle') this.finish();
  }

  private finish(): void {
    if (!this.busy) return;
    this.busy = false; this.cancelling = false; this.clearPending();
    this.host.post({ type: 'complete' }); this.state();
  }
  private resolve(id: string): void { if (this.pending.delete(id)) this.host.post({ type: 'resolved', id }); }
  private clearPending(): void { for (const id of [...this.pending.keys()]) this.resolve(id); }

  private setChanges(changes: FileDiff[]): void {
    this.changes = changes;
    this.host.post({ type: 'changes', files: changes.map(({ file, additions, deletions, status = 'modified' }) => ({ file, additions, deletions, status })) });
  }

  // ── Agents ──────────────────────────────────────────────────

  selectAgent(name: string): void {
    if (!this.agents.some(agent => agent.name === name)) return;
    this.agent = name; this.host.store.set('agent', name); this.postAgents();
  }
  private async loadAgents(): Promise<void> {
    this.agents = await this.client?.agents() ?? [];
    if (this.agent && !this.agents.some(agent => agent.name === this.agent)) { this.agent = undefined; this.host.store.set('agent', undefined); }
    this.postAgents();
  }
  private postAgents(): void { this.host.post({ type: 'agents', agents: this.agents, current: this.agent ?? this.agents[0]?.name }); }

  // ── Models ──────────────────────────────────────────────────

  async showModels(): Promise<void> { await this.guard(async () => { await this.loadModels(); this.postModels(true); }); }

  async selectModel(id?: string): Promise<void> {
    if (id !== undefined) {
      if (!this.models.length && !await this.guard(() => this.loadModels())) return;
      if (!this.models.some(m => m.id === id)) { this.host.post({ type: 'notice', text: `الموديل ${id} مش متاح. افتح /models واختار من القائمة.` }); return; }
    }
    this.modelId = id; this.host.store.set('model', id); this.postModels(false);
  }

  private async loadModels(): Promise<void> {
    if (!this.client) throw new AppError(connectionLost());
    this.models = await this.client.models(line => this.host.log(`[models] ${line}`));
    if (this.modelId && this.models.length && !this.models.some(m => m.id === this.modelId)) {
      this.host.post({ type: 'notice', text: `الموديل ${this.modelId} مبقاش متاح، فرجعنا للموديل الافتراضي في OpenCode.` });
      this.modelId = undefined; this.host.store.set('model', undefined);
    }
    this.postModels(false);
  }
  private async resolveModel(): Promise<AvailableModel | undefined> {
    if (this.modelId && !this.models.length) await this.loadModels();
    return this.models.find(m => m.id === this.modelId);
  }
  private postModels(open: boolean): void { this.host.post({ type: 'models', models: this.models, currentId: this.modelId, open }); }

  private async slash(command: SlashCommand): Promise<void> {
    if (command.type === 'models') await this.showModels();
    else if (command.type === 'selectModel') await this.selectModel(command.id);
    else this.host.post({ type: 'notice', text: `الموديل الحالي: ${this.modelId ?? 'الافتراضي في OpenCode'}` });
  }

  // ── Helpers ─────────────────────────────────────────────────

  private blockedByRequest(): boolean {
    if (this.busy) this.host.post({ type: 'notice', text: 'في طلب شغال دلوقتي. أوقفه الأول أو استنى لما يخلص.' });
    return this.busy;
  }
  /** Runs an operation against a live client and reports failures. Returns whether it succeeded. */
  private async guard(operation: (client: OpenCodeClient) => Promise<unknown>): Promise<boolean> {
    if (!this.client && !await this.connect()) return false;
    try { await operation(this.client!); return true; }
    catch (error) { this.host.log(`[error] ${messageOf(error)}`); this.host.post({ type: 'error', error: this.friendly(error) }); return false; }
  }
  private friendly(error: unknown): FriendlyError {
    return error instanceof AppError ? error.friendly : { title: 'حصل خطأ في التواصل مع OpenCode', hint: 'أعد الاتصال وجرب تاني.', detail: messageOf(error), actions: ['retry', 'logs'] };
  }
  private fail(error: FriendlyError): void { this.connection = 'error'; this.error = error; this.host.log(`[error] ${error.title}: ${error.detail ?? ''}`); this.state(); }
  private state(): void { this.host.post({ type: 'state', connection: this.connection, workspace: this.folder?.name, sessionId: this.sessionId, title: this.title, busy: this.busy, canRedo: this.revertedId !== undefined, error: this.error }); }
}

/** After an undo OpenCode's session diff describes the undone part, so the rest is rebuilt from each turn. */
export function remainingChanges(messages: StoredMessage[], revertedId?: string): FileDiff[] {
  const files = new Map<string, FileDiff>();
  for (const { info } of messages) {
    if (revertedId !== undefined && info.id === revertedId) break;
    for (const diff of (info.summary as { diffs?: FileDiff[] } | undefined)?.diffs ?? []) {
      const first = files.get(diff.file);
      files.set(diff.file, first ? { ...diff, before: first.before, additions: first.additions + diff.additions, deletions: first.deletions + diff.deletions, status: first.status === 'added' ? 'added' : diff.status } : diff);
    }
  }
  return [...files.values()].filter(diff => diff.before !== diff.after);
}
