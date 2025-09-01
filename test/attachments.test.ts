import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { fromFilePart, insideWorkspace, toFilePart } from '../src/attachments.js';
import { rankFiles } from '../src/files.js';

const root = mkdtempSync(join(tmpdir(), 'arabicode att '));
mkdirSync(join(root, 'src')); writeFileSync(join(root, 'src', 'مكون #1.ts'), 'x');
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('attachments', () => {
  it('builds a file URL with a line range for Arabic names and special characters', () => {
    const part = toFilePart({ type: 'file', path: 'src/مكون #1.ts', start: 2, end: 4 }, root)!, url = new URL(part.url);
    expect(part).toMatchObject({ type: 'file', mime: 'text/plain', filename: 'src/مكون #1.ts:2-4' });
    expect([url.searchParams.get('start'), url.searchParams.get('end')]).toEqual(['2', '4']); url.search = '';
    expect(fileURLToPath(url)).toBe(join(root, 'src', 'مكون #1.ts'));
  });
  it('refuses files that are missing, folders, or outside the workspace', () => { for (const path of ['nope.ts', 'src', '../secret', tmpdir(), '']) expect(toFilePart({ type: 'file', path }, root), path).toBeUndefined(); });
  it('restores attachments from stored parts', () => {
    for (const item of [{ type: 'file' as const, path: 'src/مكون #1.ts', start: 2, end: 4 }, { type: 'file' as const, path: 'src/مكون #1.ts' }, { type: 'image' as const, name: 'a.png', mime: 'image/png', data: 'AAAA' }]) expect(fromFilePart({ ...toFilePart(item, root)! }, root)).toEqual(item);
    expect(fromFilePart({ type: 'file', url: 'https://x.test/a' }, root)).toBeUndefined();
  });
  it('allows names that merely start with two dots', () => { expect(insideWorkspace(root, '..env')).toBe(join(root, '..env')); });
});
describe('file ranking', () => {
  const files = ['src/components/Navbar.tsx', 'src/navbar/index.ts', 'docs/old-navbar.md', 'package.json'];
  it('prefers file names, then shorter paths', () => { expect(rankFiles(files, 'navbar')).toEqual(['src/components/Navbar.tsx', 'docs/old-navbar.md', 'src/navbar/index.ts']); });
  it('matches folder and name together, and lists files for an empty query', () => { expect(rankFiles(files, 'comp/nav')).toEqual(['src/components/Navbar.tsx']); expect(rankFiles(files, '', 2)).toHaveLength(2); });
});
