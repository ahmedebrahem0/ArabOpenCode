import { statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Attachment, attachmentLabel } from './attachmentTypes.js';

export interface FilePart { type: 'file'; mime: string; filename: string; url: string; }

/** Absolute path when `path` stays inside `root`, otherwise undefined. */
export function insideWorkspace(root: string, path: string): string | undefined {
  const target = resolve(root, path), inside = relative(root, target);
  return !inside || /^\.\.(?:[\\/]|$)/.test(inside) || isAbsolute(inside) ? undefined : target;
}

/** Returns the OpenCode part, or undefined when the file is missing or outside the workspace. */
export function toFilePart(item: Attachment, root: string): FilePart | undefined {
  if (item.type === 'image') return { type: 'file', mime: item.mime, filename: item.name, url: `data:${item.mime};base64,${item.data}` };
  const target = insideWorkspace(root, item.path);
  if (!target || !statSync(target, { throwIfNoEntry: false })?.isFile()) return;
  const url = pathToFileURL(target);
  if (item.start) { url.searchParams.set('start', String(item.start)); url.searchParams.set('end', String(item.end ?? item.start)); }
  return { type: 'file', mime: 'text/plain', filename: attachmentLabel(item), url: url.href };
}

/** Reverses `toFilePart` for a stored part, so an undone message gets its attachments back. */
export function fromFilePart(part: Record<string, unknown>, root: string): Attachment | undefined {
  if (part.type !== 'file' || typeof part.url !== 'string') return;
  const image = /^data:(image\/[a-z]+);base64,(.+)$/s.exec(part.url);
  if (image) return { type: 'image', name: typeof part.filename === 'string' ? part.filename : 'image', mime: image[1]!, data: image[2]! };
  if (!part.url.startsWith('file:')) return;
  try {
    const url = new URL(part.url), start = Number(url.searchParams.get('start')) || undefined, end = Number(url.searchParams.get('end')) || undefined;
    url.search = '';
    const file = fileURLToPath(url);
    return insideWorkspace(root, file) ? { type: 'file', path: relative(root, file).replace(/\\/g, '/'), ...(start ? { start } : {}), ...(end ? { end } : {}) } : undefined;
  } catch { return; }
}
