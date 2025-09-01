import { mkdtempSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppError } from '../src/errors.js';
import { detectOpenCode, executableCandidates, findFreePort, ManagedServer, requiresShell, shellCommand } from '../src/server.js';

describe('server utilities', () => {
  it('allocates a valid loopback port', async () => { const port = await findFreePort(); expect(port).toBeGreaterThan(0); expect(port).toBeLessThan(65536); });
  it('uses a shell only for Windows command wrappers', () => {
    expect(requiresShell('opencode.cmd', 'win32')).toBe(true);
    expect(requiresShell('C:\\Program Files\\OpenCode\\opencode.exe', 'win32')).toBe(false);
    expect(requiresShell('/opt/Open Code/opencode', 'linux')).toBe(false);
  });
  it('quotes wrapper paths and refuses characters that could escape the quotes', () => {
    expect(shellCommand('C:\\Users\\A B\\opencode.cmd', 'win32')).toBe('"C:\\Users\\A B\\opencode.cmd"');
    expect(shellCommand('/opt/Open Code/opencode', 'linux')).toBe('/opt/Open Code/opencode');
    expect(() => shellCommand('C:\\a" & calc & ".cmd', 'win32')).toThrow('Invalid character');
  });
  it('uses only the configured path when there is one', () => { expect(executableCandidates(' /x/opencode ', 'linux')).toEqual(['/x/opencode']); });
  it('detects an executable inside a folder with spaces', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'arabi code '));
    try {
      const windows = process.platform === 'win32', file = join(folder, windows ? 'opencode.cmd' : 'opencode');
      writeFileSync(file, windows ? '@echo 9.9.9\r\n' : '#!/bin/sh\necho 9.9.9\n'); chmodSync(file, 0o755);
      expect(await detectOpenCode(file)).toEqual({ command: file, version: '9.9.9' });
    } finally { rmSync(folder, { recursive: true, force: true }); }
  });
  it('explains a wrong configured path', async () => { await expect(detectOpenCode('/definitely/missing/opencode')).rejects.toSatisfy(e => e instanceof AppError && e.friendly.actions.includes('choosePath')); });
  it('reports a spawn failure instead of crashing', async () => { await expect(new ManagedServer(() => {}).start('/definitely/missing/opencode', process.cwd(), 5000)).rejects.toBeInstanceOf(AppError); });
});
