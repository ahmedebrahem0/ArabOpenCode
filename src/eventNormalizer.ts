import { isAbsolute, relative } from 'node:path';
import { describeProviderError } from './errors.js';
import type { OpenCodeEvent, StoredMessage } from './opencodeClient.js';
import type { HostMessage, QuestionInfo, TimelineItem, ToolItem, ToolStatus } from './protocol.js';

type Json = Record<string, unknown>;
const MAX_DIFF = 40_000;
const STATUSES: readonly string[] = ['pending', 'running', 'completed', 'error'];
/** Shown as a question card instead of an activity row. */
const HIDDEN_TOOLS = new Set(['question']);

/** Turns raw OpenCode events for one conversation (and its subagents) into UI messages. */
export class EventNormalizer {
  private readonly textParts = new Set<string>();
  private readonly assistantMessages = new Set<string>();
  private readonly userMessages = new Set<string>();
  private readonly children: Set<string>;

  constructor(private readonly sessionId: string, private readonly directory = '', children: Iterable<string> = []) { this.children = new Set(children); }

  normalize(event: OpenCodeEvent, accepting: boolean): HostMessage[] {
    const p = event.properties ?? {};
    if (event.type === 'session.created' || event.type === 'session.updated') return this.session(record(p.info));

    const request = record(p.permission) ?? record(p.request) ?? p;
    const owner = text(p.sessionID) ?? text(record(p.info)?.sessionID) ?? text(record(p.part)?.sessionID) ?? text(request.sessionID);
    const child = owner !== undefined && this.children.has(owner);
    if (owner !== undefined && owner !== this.sessionId && !child) return [];

    switch (event.type) {
      case 'permission.asked': return permission(request, child, this.directory);
      case 'question.asked': return question(p);
      case 'permission.replied': case 'question.replied': case 'question.rejected': { const id = text(p.requestID); return id ? [{ type: 'resolved', id }] : []; }
      case 'message.part.updated': return accepting ? this.part(record(p.part), child) : [];
    }
    if (child) return [];

    switch (event.type) {
      case 'message.updated': { const info = record(p.info); if (info?.role === 'assistant' && typeof info.id === 'string') this.assistantMessages.add(info.id);
        if (info?.role !== 'user' || typeof info.id !== 'string' || this.userMessages.has(info.id)) return [];
        this.userMessages.add(info.id);
        return [{ type: 'userMessage', messageId: info.id }];
      }
      case 'message.part.delta': {
        const id = text(p.partID);
        return accepting && id && this.textParts.has(id) && p.field === 'text' && typeof p.delta === 'string' ? [{ type: 'delta', id, text: p.delta }] : [];
      }
      case 'session.status': {
        const status = record(p.status);
        if (!accepting || status?.type !== 'retry') return [];
        const { title, hint } = describeProviderError(text(status.message));
        return [{ type: 'notice', key: 'retry', text: `${title}. OpenCode بيعيد المحاولة تلقائيًا (رقم ${Number(status.attempt) || 1}). تقدر توقف الطلب. ${hint}` }];
      }
      case 'session.idle': return [{ type: 'complete' }];
      case 'session.error': return record(p.error)?.name === 'MessageAbortedError' ? [{ type: 'notice', text: 'تم إيقاف الطلب.' }] : [{ type: 'error', error: describeProviderError(p.error) }];
      default: return [];
    }
  }

  private session(info: Json | undefined): HostMessage[] {
    const id = text(info?.id), parent = text(info?.parentID);
    if (id && parent && (parent === this.sessionId || this.children.has(parent))) this.children.add(id);
    const title = text(info?.title);
    return id === this.sessionId && title ? [{ type: 'title', text: title }] : [];
  }

  private part(part: Json | undefined, child: boolean): HostMessage[] {
    if (!part || typeof part.id !== 'string') return [];
    if (part.type === 'tool') { const item = toolItem(part, this.directory, child); return item ? [item] : []; }
    if (part.type !== 'text' || child) return [];
    this.textParts.add(part.id);
    // The final update carries the full text, which repairs any delta lost during a reconnect.
    const full = text(part.text);
    return full && this.assistantMessages.has(String(part.messageID)) ? [{ type: 'text', id: part.id, text: full }] : [];
  }
}

/** Rebuilds the visible conversation from stored messages. An undone turn and everything after it stay hidden. */
export function mapHistory(messages: StoredMessage[], directory = '', revertedId?: string): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const { info, parts } of messages) {
    if (revertedId !== undefined && info.id === revertedId) break;
    const user = info.role === 'user';
    const attachments = parts.filter(part => part.type === 'file').map(part => text(part.filename) ?? 'ملف');
    for (const part of parts) {
      const id = text(part.id);
      if (!id) continue;
      const content = text(part.text);
      if (part.type === 'text' && content && part.synthetic !== true) items.push(user ? { type: 'user', id, text: content, attachments, ...(text(info.id) ? { messageId: String(info.id) } : {}) } : { type: 'text', id, text: content });
      else if (part.type === 'tool') { const item = toolItem(part, directory, false); if (item) items.push(item); }
    }
    if (info.error && record(info.error)?.name !== 'MessageAbortedError') items.push({ type: 'error', error: describeProviderError(info.error) });
  }
  return items;
}

function toolItem(part: Json, directory: string, child: boolean): ToolItem | undefined {
  const tool = text(part.tool), id = text(part.id), state = record(part.state);
  if (!tool || !id || !state || HIDDEN_TOOLS.has(tool)) return;
  const input = record(state.input) ?? {}, metadata = record(state.metadata) ?? {};
  const file = text(input.filePath);
  const target = text(input.command) ?? text(input.pattern) ?? text(input.url) ?? text(input.query) ?? text(input.description) ?? text(input.path) ?? text(state.title);
  return {
    type: 'tool', id, tool, child, status: STATUSES.includes(String(state.status)) ? state.status as ToolStatus : 'running',
    ...(file ? { path: relativePath(file, directory) } : {}), ...(target && !file ? { target: target.slice(0, 2000) } : {}),
    ...(text(metadata.diff) ? { diff: cleanDiff(String(metadata.diff)) } : {}), ...(text(state.error) ? { error: String(state.error).slice(0, 1000) } : {})
  };
}

function permission(request: Json, child: boolean, directory: string): HostMessage[] {
  const id = text(request.id);
  if (!id) return [];
  const metadata = record(request.metadata) ?? {};
  const patterns = strings(request.patterns);
  const diff = text(metadata.diff);
  const rest = Object.fromEntries(Object.entries(metadata).filter(([key]) => key !== 'diff' && key !== 'filepath'));
  // Patterns are relative to the Git root, or to the drive when there is none, so prefer the exact file.
  const file = text(metadata.filepath);
  const details = file && request.permission === 'edit' ? relativePath(file, directory) : patterns.length ? patterns.join('\n') : safeJson(Object.keys(rest).length ? rest : { permission: request.permission });
  return [{ type: 'permission', id, permission: text(request.permission) ?? 'unknown', details, always: strings(request.always), child, ...(diff ? { diff: cleanDiff(diff) } : {}) }];
}

function question(p: Json): HostMessage[] {
  const id = text(p.id);
  if (!id || !Array.isArray(p.questions)) return [];
  const questions: QuestionInfo[] = p.questions.map(record).filter((q): q is Json => !!q).map(q => ({
    question: text(q.question) ?? '', header: text(q.header) ?? '', multiple: q.multiple === true, custom: q.custom !== false,
    options: (Array.isArray(q.options) ? q.options : []).map(record).filter((o): o is Json => !!text(o?.label)).map(o => ({ label: String(o.label), description: text(o.description) ?? '' }))
  }));
  return [{ type: 'question', id, questions }];
}

/** Drops the header with absolute paths and keeps the hunks. */
function cleanDiff(diff: string): string {
  const start = diff.indexOf('@@');
  const body = start >= 0 ? diff.slice(start) : diff;
  return body.length > MAX_DIFF ? `${body.slice(0, MAX_DIFF)}\n…` : body;
}
function relativePath(file: string, directory: string): string {
  if (!directory || !isAbsolute(file)) return file;
  const result = relative(directory, file);
  return !result || result.startsWith('..') || isAbsolute(result) ? file : result.replace(/\\/g, '/');
}
function record(value: unknown): Json | undefined { return value && typeof value === 'object' && !Array.isArray(value) ? value as Json : undefined; }
function text(value: unknown): string | undefined { return typeof value === 'string' && value ? value : undefined; }
function strings(value: unknown): string[] { return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []; }
function safeJson(value: unknown): string { try { return JSON.stringify(value, null, 2); } catch { return ''; } }
