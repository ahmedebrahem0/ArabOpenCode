import { ChildProcess, execFile, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AppError, messageOf } from './errors.js';
import { OpenCodeClient } from './opencodeClient.js';

export interface Detection { command: string; version: string; }

export function requiresShell(command: string, platform = process.platform): boolean {
  return platform === 'win32' && /\.(?:cmd|bat)$/i.test(command);
}

/** cmd.exe splits an unquoted path at spaces, so wrapper paths must be quoted. Quotes cannot occur in Windows paths. */
export function shellCommand(command: string, platform = process.platform): string {
  if (!requiresShell(command, platform)) return command;
  if (/["%\r\n]/.test(command)) throw new Error('Invalid character in OpenCode executable path');
  return `"${command}"`;
}

export async function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      if (!address || typeof address === 'string') { reject(new Error('No TCP address')); return; }
      probe.close(error => error ? reject(error) : resolve(address.port));
    });
  });
}

export function executableCandidates(configured: string, platform = process.platform, home = homedir()): string[] {
  if (configured.trim()) return [configured.trim()];
  const installed = join(home, '.opencode', 'bin', platform === 'win32' ? 'opencode.exe' : 'opencode');
  return [...(platform === 'win32' ? ['opencode.cmd', 'opencode.exe'] : ['opencode']), ...(existsSync(installed) ? [installed] : [])];
}

/**
 * OpenCode compares directories as text. VS Code may report `d:\\app` or a short 8.3 name for `D:\\app`,
 * which makes project files look external and hides stored sessions.
 */
export function canonicalPath(path: string): string { try { return realpathSync.native(path); } catch { return path; } }

const DETECTION_TIMEOUT_MS = 30_000;
function readVersion(command: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(shellCommand(command), ['--version'], { encoding: 'utf8', shell: requiresShell(command), timeout: DETECTION_TIMEOUT_MS, windowsHide: true },
      (error, stdout) => error ? reject(error) : resolve(stdout.trim()));
  });
}

export async function detectOpenCode(configured = ''): Promise<Detection> {
  const failures: string[] = [];
  let timedOut = false;
  for (const command of executableCandidates(configured)) {
    try { return { command, version: await readVersion(command) }; }
    catch (error) { timedOut ||= (error as { killed?: boolean }).killed === true; failures.push(`${command}: ${messageOf(error).split('\n')[0]}`); }
  }
  const detail = failures.join('\n');
  if (timedOut) throw new AppError({ title: 'OpenCode اتأخر في الرد', hint: 'ممكن يكون الجهاز مشغول. استنى شوية وأعد المحاولة.', detail, actions: ['retry', 'logs'] });
  throw new AppError(configured.trim()
    ? { title: 'مسار OpenCode غير صحيح', hint: 'المسار المكتوب في الإعدادات مش شغال. اختار المسار الصحيح أو امسحه عشان نبحث تلقائيًا.', detail, actions: ['choosePath', 'retry'] }
    : { title: 'OpenCode مش متثبت على جهازك', hint: 'ArabiCode بيشتغل فوق OpenCode. ثبّته بالأمر ده في الـ terminal وبعدها أعد المحاولة.', detail, actions: ['install', 'retry', 'choosePath'] });
}

export class ManagedServer {
  private child?: ChildProcess;

  constructor(private readonly log: (line: string) => void, private readonly environment: Record<string, string> = {}) {}

  get pid(): number | undefined { return this.child?.pid; }

  async start(command: string, directory: string, timeoutMs: number): Promise<OpenCodeClient> {
    if (this.child) throw new Error('OpenCode server is already running');
    const port = await findFreePort();
    const password = randomBytes(32).toString('base64url');
    const child = this.child = spawn(shellCommand(command), ['serve', '--hostname', '127.0.0.1', '--port', String(port), '--print-logs'], {
      cwd: directory, shell: requiresShell(command), windowsHide: true, detached: process.platform !== 'win32',
      env: { ...process.env, ...this.environment, OPENCODE_SERVER_USERNAME: 'opencode', OPENCODE_SERVER_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let spawnError: Error | undefined;
    child.on('error', error => { spawnError = error; this.log(`spawn error: ${error.message}`); });
    child.on('exit', code => this.log(`exited with code ${code}`));
    child.stdout?.on('data', data => this.log(String(data).trim()));
    child.stderr?.on('data', data => this.log(String(data).trim()));

    const client = new OpenCodeClient(`http://127.0.0.1:${port}`, password, directory);
    const deadline = Date.now() + timeoutMs;
    const failed = (detail: string) => new AppError({ title: 'تعذر تشغيل OpenCode', hint: 'أعد المحاولة. لو اتكررت، راجع السجلات.', detail, actions: ['retry', 'logs'] });
    while (Date.now() < deadline) {
      if (this.child !== child) throw failed('Startup was cancelled');
      if (spawnError || child.exitCode !== null) { this.child = undefined; throw failed(spawnError?.message ?? `OpenCode server exited with code ${child.exitCode}`); }
      try { if ((await client.health()).healthy) return client; } catch { /* not ready yet */ }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    await this.stop();
    throw failed(`OpenCode server did not become ready within ${timeoutMs}ms`);
  }

  async stop(): Promise<void> {
    const child = this.child;
    this.child = undefined;
    if (!child || child.exitCode !== null || !child.pid) return;
    if (process.platform === 'win32') {
      // `opencode.cmd` creates a process tree. Target only the PID this instance owns.
      spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
      return;
    }
    // Non-Windows children start in their own process group so wrappers and their
    // descendants are stopped together without touching unrelated processes.
    const signal = (name: NodeJS.Signals) => { try { process.kill(-child.pid!, name); } catch { /* already gone */ } };
    signal('SIGTERM');
    await Promise.race([new Promise<void>(resolve => child.once('exit', () => resolve())), new Promise<void>(resolve => setTimeout(resolve, 2000))]);
    if (child.exitCode === null) signal('SIGKILL');
  }
}
