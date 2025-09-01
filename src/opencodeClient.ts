import type { FilePart } from './attachments.js';
import { AvailableModel, mapModelsDetailed } from './models.js';
import { consumeSse } from './sse.js';

export interface Session { id: string; directory: string; title?: string; parentID?: string; time?: { created: number; updated: number }; revert?: { messageID: string; diff?: string }; }
export interface FileDiff { file: string; before: string; after: string; additions: number; deletions: number; status?: 'added' | 'deleted' | 'modified'; }
export interface PromptOptions { model?: Pick<AvailableModel, 'providerId' | 'modelId'>; agent?: string; files?: FilePart[]; }
export type OpenCodeEvent = { type: string; properties?: Record<string, unknown> };
export interface StoredMessage { info: Record<string, unknown>; parts: Record<string, unknown>[]; }
export type PermissionReply = 'once' | 'always' | 'reject';

export class HttpError extends Error {
  constructor(readonly status: number, body: string) { super(`OpenCode ${status}: ${body.slice(0, 500)}`); }
}

const REQUEST_TIMEOUT_MS = 30_000;
const LOCK_RETRY_DELAYS_MS = [200, 500, 1000, 2000];

/** The only place that knows raw OpenCode HTTP paths and bodies. */
export class OpenCodeClient {
  constructor(private readonly baseUrl: string, private readonly password: string, private readonly directory: string) {}

  /**
   * Every OpenCode process shares one database, so a second VS Code window can briefly lock it.
   * Only reads are repeated: repeating a prompt could run it twice.
   */
  private async request(path: string, init: RequestInit = {}, query: Record<string, string> = {}): Promise<Response> {
    for (const delay of (init.method ?? 'GET') === 'GET' ? LOCK_RETRY_DELAYS_MS : []) {
      try { return await this.fetch(path, init, query); }
      catch (error) { if (!(error instanceof HttpError) || error.status !== 500 || !/database is locked/i.test(error.message)) throw error; }
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    return this.fetch(path, init, query);
  }
  private async fetch(path: string, init: RequestInit, query: Record<string, string>): Promise<Response> {
    const url = new URL(path, this.baseUrl);
    for (const [key, value] of Object.entries({ directory: this.directory, ...query })) url.searchParams.set(key, value);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Basic ${Buffer.from(`opencode:${this.password}`).toString('base64')}`);
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (init.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(url.toString(), { ...init, headers, signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new HttpError(response.status, await response.text());
    return response;
  }
  private async json<T>(path: string, init?: RequestInit, query?: Record<string, string>): Promise<T> { return await (await this.request(path, init, query)).json() as T; }
  private async post(path: string, body?: unknown): Promise<void> { await this.request(path, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); }

  health(): Promise<{ healthy: boolean; version: string }> { return this.json('/global/health', { signal: AbortSignal.timeout(3000) }); }

  createSession(): Promise<Session> { return this.json('/session', { method: 'POST', body: '{}' }); }
  listSessions(limit = 50): Promise<Session[]> { return this.json('/session', undefined, { roots: 'true', limit: String(limit) }); }
  getSession(id: string): Promise<Session> { return this.json(`/session/${encodeURIComponent(id)}`); }
  children(id: string): Promise<Session[]> { return this.json(`/session/${encodeURIComponent(id)}/children`); }
  messages(id: string): Promise<StoredMessage[]> { return this.json(`/session/${encodeURIComponent(id)}/message`); }
  /** Sessions missing from the map are idle. */
  status(): Promise<Record<string, { type: string }>> { return this.json("/session/status"); }
  pendingPermissions(): Promise<Record<string, unknown>[]> { return this.json("/permission"); }
  pendingQuestions(): Promise<Record<string, unknown>[]> { return this.json("/question"); }
  async deleteSession(id: string): Promise<void> { await this.request(`/session/${encodeURIComponent(id)}`, { method: 'DELETE' }); }

  async send(sessionId: string, text: string, { model, agent, files = [] }: PromptOptions = {}): Promise<void> {
    await this.post(`/session/${encodeURIComponent(sessionId)}/prompt_async`, { parts: [{ type: 'text', text }, ...files], ...(agent ? { agent } : {}), ...(model ? { model: { providerID: model.providerId, modelID: model.modelId } } : {}) });
  }
  diff(sessionId: string): Promise<FileDiff[]> { return this.json(`/session/${encodeURIComponent(sessionId)}/diff`); }
  revert(sessionId: string, messageID: string): Promise<Session> { return this.json(`/session/${encodeURIComponent(sessionId)}/revert`, { method: 'POST', body: JSON.stringify({ messageID }) }); }
  unrevert(sessionId: string): Promise<Session> { return this.json(`/session/${encodeURIComponent(sessionId)}/unrevert`, { method: 'POST' }); }
  /** Agents the user can talk to directly, such as `build` and `plan`. */
  async agents(): Promise<{ name: string; description: string }[]> {
    const all = await this.json<{ name: string; description?: string; mode: string; hidden?: boolean }[]>('/agent');
    return all.filter(a => a.mode === 'primary' && !a.hidden).map(a => ({ name: a.name, description: a.description ?? '' }));
  }
  async cancel(sessionId: string): Promise<void> { await this.post(`/session/${encodeURIComponent(sessionId)}/abort`); }
  async permission(id: string, reply: PermissionReply): Promise<void> { await this.post(`/permission/${encodeURIComponent(id)}/reply`, { reply }); }
  async answerQuestion(id: string, answers: string[][]): Promise<void> { await this.post(`/question/${encodeURIComponent(id)}/reply`, { answers }); }
  async rejectQuestion(id: string): Promise<void> { await this.post(`/question/${encodeURIComponent(id)}/reject`); }

  async models(log?: (line: string) => void): Promise<AvailableModel[]> {
    const mapping = mapModelsDetailed(await this.json('/provider'));
    log?.(`providers=${mapping.providerIds.length} connected=${mapping.connectedIds.join(',') || '(none/absent)'} models=${mapping.models.length}`);
    return mapping.models;
  }

  /** Resolves when the stream ends. `onOpen` fires once the server accepted the subscription. */
  async events(signal: AbortSignal, callback: (event: OpenCodeEvent) => void, onOpen?: () => void): Promise<void> {
    const response = await this.request('/event', { signal, headers: { Accept: 'text/event-stream' } });
    if (!response.body) throw new Error('OpenCode returned an empty event stream');
    onOpen?.();
    await consumeSse(response.body, signal, value => { if (value && typeof value === 'object' && typeof (value as OpenCodeEvent).type === 'string') callback(value as OpenCodeEvent); });
  }
}
