// Drives the real OpenCode binary against a scripted local provider. No account or network model is used.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'vitest';
import { canonicalPath } from '../../src/server.js';
import { ChatController, StoreKey } from '../../src/chatController.js';
import type { HostMessage } from '../../src/protocol.js';
import { detectOpenCode } from '../../src/server.js';
import { startMockProvider } from './mockProvider.mjs';

const installed = await detectOpenCode().then(() => true, () => false);
type Of<T> = Extract<HostMessage, { type: T }>;

class Harness {
  messages: HostMessage[] = [];
  readonly store = new Map<StoreKey, string>();
  chat: ChatController;
  executablePath = '';
  private constructor(readonly cwd: string, readonly mock: Awaited<ReturnType<typeof startMockProvider>>) { this.chat = this.controller(); }
  static async create(): Promise<Harness> {
    const cwd = mkdtempSync(join(tmpdir(), 'arabicode test '));
    const mock = await startMockProvider(canonicalPath(cwd).replace(/\\/g, '/'));
    writeFileSync(join(cwd, 'README.md'), '# demo\n'); writeFileSync(join(cwd, 'opencode.json'), JSON.stringify(mock.config));
    return new Harness(cwd, mock);
  }
  controller(): ChatController {
    return new ChatController({
      environment: { XDG_DATA_HOME: join(this.cwd, '.data'), XDG_CONFIG_HOME: join(this.cwd, '.config'), XDG_STATE_HOME: join(this.cwd, '.state') },
      post: m => this.messages.push(m), log: () => {}, folder: async () => ({ name: 'مشروع', path: this.cwd }), settings: () => ({ executablePath: this.executablePath, startupTimeout: 60_000 }),
      store: { get: key => this.store.get(key), set: (key, value) => { if (value === undefined) this.store.delete(key); else this.store.set(key, value); } }
    });
  }
  of<T extends HostMessage['type']>(type: T): Of<T>[] { return this.messages.filter((m): m is Of<T> => m.type === type); }
  async until<T extends HostMessage['type']>(type: T, match: (m: Of<T>) => boolean = () => true, ms = 40_000): Promise<Of<T>> {
    const deadline = Date.now() + ms;
    for (;;) {
      const found = this.of(type).find(match); if (found) return found;
      const failed = this.of('state').find(s => s.connection === 'error');
      if (Date.now() > deadline || (failed && type !== 'state')) throw new Error(`No ${type}; got ${JSON.stringify(this.messages).slice(-1500)}`);
      await new Promise(r => setTimeout(r, 25));
    }
  }
  async close(): Promise<void> { await this.chat.dispose(); await this.mock.close(); rmSync(this.cwd, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
}
const scenario = (name: string, run: (h: Harness, expect: import('vitest').ExpectStatic) => Promise<void>) =>
  it.concurrent(name, async ({ expect }) => { const h = await Harness.create(); try { await run(h, expect); } finally { await h.close(); } }, 90_000);

describe.skipIf(!installed)('real OpenCode', () => {
  scenario('edits a file, streams the reply, keeps the exact prompt, and restores the chat', async (h, expect) => {
    const prompt = '[[edit]] عدل README.md وخليه أوضح باستخدام Markdown';
    void h.chat.send(prompt);
    const permission = await h.until('permission'); expect(permission).toMatchObject({ permission: 'edit', child: false, details: 'README.md' }); expect(permission.diff).toContain('+سطر جديد');
    await h.chat.permission(permission.id, 'once'); await h.until('complete');
    expect(readFileSync(join(h.cwd, 'README.md'), 'utf8')).toContain('سطر جديد');
    expect(h.of('tool').filter(t => t.status === 'completed').map(t => [t.tool, t.path])).toEqual([['read', 'README.md'], ['edit', 'README.md']]);
    expect(h.of('delta').length).toBeGreaterThan(1); expect(h.of('text').at(-1)!.text).toContain('تم تعديل');
    expect(h.mock.requests.some(r => JSON.stringify(r).includes(JSON.stringify(prompt).slice(1, -1)))).toBe(true);
    expect(h.of('state').at(-1)!.busy).toBe(false);

    await h.chat.dispose(); h.messages = []; h.chat = h.controller(); await h.chat.ready();
    const history = await h.until('history', m => m.items.length > 0);
    expect(history.items.map(i => i.type)).toEqual(['user', 'tool', 'tool', 'text']); expect(history.items[0]).toMatchObject({ text: prompt });
  });
  scenario('undoes and restores file edits in a Git project', async (h, expect) => {
    const git = (...args: string[]) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: h.cwd });
    writeFileSync(join(h.cwd, '.gitignore'), '.data\n.config\n.state\n'); git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'start');
    const readme = () => readFileSync(join(h.cwd, 'README.md'), 'utf8').replace(/\r/g, '');
    void h.chat.send('[[edit]] عدل', [{ type: 'file', path: 'README.md', start: 1, end: 1 }]); await h.chat.permission((await h.until('permission')).id, 'once'); await h.until('complete');
    expect(await h.until('changes', c => c.files.length > 0)).toMatchObject({ files: [{ file: 'README.md', additions: 2, status: 'modified' }] });
    expect(h.chat.originalContent('README.md')!.before).toBe('# demo\n');
    await h.chat.undo(h.of('userMessage')[0]!.messageId);
    expect(readme()).toBe('# demo\n'); expect(h.of('notice').at(-1)!.text).toContain('والملفات'); expect(h.of('state').at(-1)!.canRedo).toBe(true); expect(h.of('history').at(-1)!.items).toEqual([]); expect(h.of('restoreDraft').at(-1)!.text).toBe('[[edit]] عدل');
    expect(h.of('restoreDraft').at(-1)!.attachments).toEqual([{ type: 'file', path: 'README.md', start: 1, end: 1 }]); expect(h.of('changes').at(-1)!.files).toEqual([]);
    await h.chat.redo(); expect(h.of('changes').at(-1)!.files).toHaveLength(1); expect(readme()).toContain('سطر جديد'); expect(h.of('state').at(-1)!.canRedo).toBe(false); expect(h.of('history').at(-1)!.items.length).toBeGreaterThan(2);
  });
  scenario('says so when files cannot be restored without Git', async (h, expect) => {
    void h.chat.send('[[edit]]'); await h.chat.permission((await h.until('permission')).id, 'once'); await h.until('complete');
    await h.chat.undo(h.of('userMessage')[0]!.messageId); expect(h.of('notice').at(-1)!.text).toContain('الملفات ماتغيرتش'); expect(readFileSync(join(h.cwd, 'README.md'), 'utf8')).toContain('سطر جديد');
  });
  scenario('sends plan mode, file ranges, and images', async (h, expect) => {
    writeFileSync(join(h.cwd, 'مكون.ts'), 'const a = 1;\nconst b = 2;\n'); await h.chat.connect(); await h.until('agents', a => a.agents.length > 0);
    expect(h.of('agents').at(-1)!.agents.map(a => a.name)).toEqual(['build', 'plan']); h.chat.selectAgent('plan');
    const image = { type: 'image' as const, name: 'a.png', mime: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' };
    await h.chat.send('شوف', [{ type: 'file', path: 'مكون.ts', start: 2, end: 2 }, image]); await h.until('complete');
    const sent = JSON.stringify(h.mock.requests.filter(r => r.tools?.length).at(-1)); expect(sent).toContain('const b = 2;'); expect(sent).not.toContain('const a = 1;'); expect(sent).toContain(image.data); expect(sent).toContain('Plan');
    h.messages = []; await h.chat.selectModel('mock/paid'); await h.chat.send('شوف', [image]); expect(h.of('error')[0]!.error.title).toContain('صور'); expect(h.of('restoreDraft')[0]!.attachments).toEqual([image]);
    h.messages = []; await h.chat.send('شوف', [{ type: 'file', path: '../secret' }]); expect(h.of('error')).toHaveLength(1); expect(h.of('user')).toEqual([]);
  });
  scenario('answers a model question', async (h, expect) => {
    void h.chat.send('[[ask]]'); const q = await h.until('question'); expect(q.questions[0]!.options.map(o => o.label)).toEqual(['أحمر', 'أزرق']);
    await h.chat.answer(q.id, [['أزرق']]); await h.until('complete');
    expect(JSON.stringify(h.mock.requests.at(-1))).toContain('أزرق'); expect(h.of('resolved').map(r => r.id)).toContain(q.id);
  });
  scenario('surfaces a subagent permission instead of hanging', async (h, expect) => {
    void h.chat.send('[[task]]'); const p = await h.until('permission'); expect(p).toMatchObject({ child: true, permission: 'bash', details: 'node -v' });
    await h.chat.permission(p.id, 'once'); await h.until('complete');
    expect(h.of('tool').some(t => t.child && t.tool === 'bash' && t.status === 'completed')).toBe(true);
  });
  scenario('explains an expired key and recovers', async (h, expect) => {
    void h.chat.send('[[fail]]'); expect((await h.until('error')).error.actions).toContain('login'); await h.until('complete');
    h.chat.newSession(); h.messages = []; await h.chat.send('مرحبا'); await h.until('complete'); expect(h.of('error')).toEqual([]);
  });
  scenario('cancels for real, then accepts a new prompt', async (h, expect) => {
    void h.chat.send('[[slow]]'); await h.until('delta'); await h.chat.cancel(); expect(h.of('state').at(-1)!.busy).toBe(false);
    h.messages = []; await h.chat.send('مرحبا'); await h.until('complete'); expect(h.of('text').at(-1)!.text).toContain('تم تعديل');
  });
  scenario('detects a dead server and reconnects to the same session', async (h, expect) => {
    await h.chat.send('مرحبا'); await h.until('complete'); const session = h.store.get('session');
    const pid = h.chat.serverPid!;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/t', '/f']); else process.kill(-pid, 'SIGKILL');
    expect((await h.until('state', s => s.connection === 'error')).error!.actions).toContain('retry');
    h.messages = []; expect(await h.chat.connect()).toBe(true); expect(h.of('state').at(-1)).toMatchObject({ connection: 'connected', sessionId: session }); expect(h.of('history').at(-1)!.items.length).toBeGreaterThan(1);
  });
  it.concurrent('explains a missing executable', async ({ expect }) => {
    const h = await Harness.create();
    try {
      h.executablePath = join(h.cwd, 'missing', 'opencode.exe'); expect(await h.chat.connect()).toBe(false);
      expect(h.of('state').at(-1)!.error!.actions).toContain('choosePath');
    } finally { await h.close(); }
  }, 60_000);
  scenario('remembers the model, lists and deletes sessions', async (h, expect) => {
    await h.chat.showModels(); expect(h.of('models').at(-1)!.models.filter(m => m.providerId === 'mock').map(m => [m.modelId, m.free])).toEqual([['free', true], ['paid', false]]);
    await h.chat.selectModel('mock/paid'); expect(h.store.get('model')).toBe('mock/paid');
    await h.chat.send('مرحبا'); await h.until('complete'); expect(h.mock.requests.some(r => r.model === 'paid')).toBe(true);
    await h.chat.listSessions(); const { sessions, currentId } = h.of('sessions').at(-1)!; expect(sessions.map(s => s.id)).toContain(currentId);
    await h.chat.deleteSession(currentId!); expect(h.of('sessions').at(-1)!.sessions.map(s => s.id)).not.toContain(currentId); expect(h.store.has('session')).toBe(false);
  });
});
