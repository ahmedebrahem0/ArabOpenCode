import { Attachment, IMAGE_TYPES, MAX_ATTACHMENTS, MAX_IMAGE_CHARS } from './attachmentTypes.js';
import type { ErrorAction, FriendlyError } from './errors.js';
import type { AvailableModel } from './models.js';

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';
export type ToolStatus = 'pending' | 'running' | 'completed' | 'error';
export interface ToolItem {
  type: 'tool'; id: string; tool: string; status: ToolStatus;
  /** Workspace-relative path when the tool targets a file. */
  path?: string;
  /** Command, search pattern, URL, or task description. */
  target?: string;
  diff?: string; error?: string;
  /** Belongs to a subagent. */
  child: boolean;
}
export interface QuestionInfo { question: string; header: string; options: { label: string; description: string }[]; multiple: boolean; custom: boolean; }
export interface SessionSummary { id: string; title: string; updated: number; }
export type TimelineItem = { type: 'user'; id: string; text: string; attachments: string[]; messageId?: string } | { type: 'text'; id: string; text: string } | ToolItem | { type: 'error'; error: FriendlyError };

export interface FileChange { file: string; additions: number; deletions: number; status: 'added' | 'deleted' | 'modified'; }
export interface AgentInfo { name: string; description: string; }

export type HostMessage =
  | { type: 'state'; connection: ConnectionState; workspace?: string; sessionId?: string; title?: string; busy: boolean; canRedo: boolean; error?: FriendlyError }
  | TimelineItem
  | { type: 'delta'; id: string; text: string }
  | { type: 'complete' }
  | { type: 'history'; items: TimelineItem[] }
  | { type: 'permission'; id: string; permission: string; details: string; diff?: string; always: string[]; child: boolean }
  | { type: 'question'; id: string; questions: QuestionInfo[] }
  | { type: 'resolved'; id: string }
  | { type: 'title'; text: string }
  /** A notice with a key replaces the previous one with the same key. */
  | { type: 'notice'; text: string; key?: string }
  | { type: 'restoreDraft'; text: string; attachments: Attachment[] }
  | { type: 'attach'; attachment: Attachment }
  | { type: 'files'; query: string; files: string[] }
  | { type: 'userMessage'; messageId: string }
  | { type: 'changes'; files: FileChange[] }
  | { type: 'agents'; agents: AgentInfo[]; current?: string }
  | { type: 'models'; models: AvailableModel[]; currentId?: string; open: boolean }
  | { type: 'sessions'; sessions: SessionSummary[]; currentId?: string };

export type ViewMessage =
  | { type: 'ready' } | { type: 'cancel' } | { type: 'newSession' } | { type: 'retry' } | { type: 'listSessions' } | { type: 'listModels' } | { type: 'redo' }
  | { type: 'send'; text: string; attachments: Attachment[] }
  | { type: 'findFiles'; query: string }
  | { type: 'selectAgent'; name: string }
  | { type: 'undo'; messageId: string }
  | { type: 'openDiff'; path: string }
  | { type: 'permission'; id: string; decision: 'once' | 'always' | 'reject' }
  | { type: 'answer'; id: string; answers: string[][] }
  | { type: 'rejectQuestion'; id: string }
  | { type: 'selectModel'; id?: string }
  | { type: 'openSession'; id: string } | { type: 'deleteSession'; id: string }
  | { type: 'openFile'; path: string }
  | { type: 'action'; action: ErrorAction };

const PLAIN = ['ready', 'cancel', 'newSession', 'retry', 'listSessions', 'listModels', 'redo'] as const;
const DECISIONS = ['once', 'always', 'reject'] as const;
const ACTIONS = ['login', 'install', 'choosePath', 'logs'] as const;
const short = (value: unknown, max = 500): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
const member = <T extends string>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);

const line = (value: unknown): value is number | undefined => value === undefined || (Number.isInteger(value) && Number(value) > 0);
function parseAttachments(value: unknown): Attachment[] | undefined {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ATTACHMENTS) return;
  const result: Attachment[] = [];
  for (const item of value as Record<string, unknown>[]) {
    if (item?.type === 'file' && short(item.path, 2000) && line(item.start) && line(item.end)) result.push({ type: 'file', path: item.path, ...(item.start ? { start: item.start } : {}), ...(item.end ? { end: item.end } : {}) });
    else if (item?.type === 'image' && short(item.name, 300) && member(IMAGE_TYPES, item.mime) && short(item.data, MAX_IMAGE_CHARS) && /^[A-Za-z0-9+/]+={0,2}$/.test(item.data)) result.push({ type: 'image', name: item.name, mime: item.mime, data: item.data });
    else return;
  }
  return result;
}

/** Webview input is untrusted: anything that does not match exactly is dropped. */
export function parseViewMessage(value: unknown): ViewMessage | undefined {
  if (!value || typeof value !== 'object') return;
  const v = value as Record<string, unknown>;
  if (member(PLAIN, v.type)) return { type: v.type };
  switch (v.type) {
    case 'send': { const attachments = parseAttachments(v.attachments); return attachments && short(v.text, 200_000) && v.text.trim() ? { type: 'send', text: v.text, attachments } : undefined; }
    case 'findFiles': return typeof v.query === 'string' && v.query.length <= 200 ? { type: 'findFiles', query: v.query } : undefined;
    case 'selectAgent': return short(v.name) ? { type: 'selectAgent', name: v.name } : undefined;
    case 'undo': return short(v.messageId) ? { type: 'undo', messageId: v.messageId } : undefined;
    case 'permission': return short(v.id) && member(DECISIONS, v.decision) ? { type: 'permission', id: v.id, decision: v.decision } : undefined;
    case 'answer': return short(v.id) && Array.isArray(v.answers) && v.answers.length <= 20 && v.answers.every(a => Array.isArray(a) && a.length <= 50 && a.every(x => short(x, 5000)))
      ? { type: 'answer', id: v.id, answers: v.answers as string[][] } : undefined;
    case 'selectModel': return v.id === undefined ? { type: 'selectModel' } : short(v.id) ? { type: 'selectModel', id: v.id } : undefined;
    case 'rejectQuestion': case 'openSession': case 'deleteSession': return short(v.id) ? { type: v.type, id: v.id } : undefined;
    case 'openFile': case 'openDiff': return short(v.path, 2000) ? { type: v.type, path: v.path } : undefined;
    case 'action': return member(ACTIONS, v.action) ? { type: 'action', action: v.action } : undefined;
    default: return;
  }
}
