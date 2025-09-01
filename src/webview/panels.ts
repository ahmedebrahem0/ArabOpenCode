import type { AvailableModel } from '../models.js';
import type { SessionSummary, ViewMessage } from '../protocol.js';
import { button, el } from './dom.js';

type Post = (message: ViewMessage) => void;

export interface ModelFilter { query: string; freeOnly: boolean; }
/** Models known to lack tool support cannot act as a coding agent, so they are left out. */
export function filterModels(models: AvailableModel[], { query, freeOnly }: ModelFilter): AvailableModel[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return models.filter(m => m.tools !== false && (!freeOnly || m.free) && words.every(word => `${m.id} ${m.displayName} ${m.providerName}`.toLowerCase().includes(word)));
}

export function modelsPanel(models: AvailableModel[], currentId: string | undefined, post: Post, close: () => void): HTMLElement {
  const filter: ModelFilter = { query: '', freeOnly: models.some(m => m.free && m.tools !== false) };
  const search = el('input', { dir: 'ltr', 'aria-label': 'ابحث عن موديل' }); search.type = 'search'; search.placeholder = 'Search models';
  const free = el('input'); free.type = 'checkbox'; free.checked = filter.freeOnly;
  const list = el('div', { class: 'list' });
  const choose = (id?: string) => { post({ type: 'selectModel', ...(id ? { id } : {}) }); close(); };
  const row = (label: string, meta: string, current: boolean, pick: () => void) => {
    const node = button('', pick, `row${current ? ' current' : ''}`); node.setAttribute('aria-pressed', String(current));
    node.append(el('span', { dir: 'auto' }, label), el('small', { dir: 'auto' }, meta)); return node;
  };
  const render = () => {
    const visible = filterModels(models, filter);
    const nodes: Node[] = filter.query ? [] : [row('الافتراضي في OpenCode', 'حسب إعداداتك', !currentId, () => choose())];
    let provider = '';
    for (const model of visible) {
      if (model.providerId !== provider) { provider = model.providerId; nodes.push(el('h3', { dir: 'ltr' }, model.providerName)); }
      const meta = [model.free ? 'مجاني' : 'مدفوع', model.contextLength ? `${Math.round(model.contextLength / 1000)}K` : '', model.images ? 'صور' : ''].filter(Boolean).join(' · ');
      nodes.push(row(model.displayName, meta, model.id === currentId, () => choose(model.id)));
    }
    if (!visible.length) nodes.push(el('p', { class: 'empty' }, models.length ? 'مفيش موديل بالمواصفات دي.' : 'مفيش موديلات. سجّل مزود في OpenCode الأول.'));
    list.replaceChildren(...nodes);
  };
  search.addEventListener('input', () => { filter.query = search.value; render(); });
  free.addEventListener('change', () => { filter.freeOnly = free.checked; render(); });
  render();
  return panel('الموديلات', close, search, el('label', { class: 'check' }, free, 'المجاني بس'), list, el('small', { class: 'foot' }, '«مجاني» معناها إن السعر صفر في بيانات OpenCode. المزود ممكن يحط حدود استخدام أو يطلب مفتاح.'));
}

export function sessionsPanel(sessions: SessionSummary[], currentId: string | undefined, post: Post, close: () => void): HTMLElement {
  const format = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
  const rows = sessions.map(session => {
    const open = button('', () => { post({ type: 'openSession', id: session.id }); close(); }, `row${session.id === currentId ? ' current' : ''}`);
    open.append(el('span', { dir: 'auto' }, session.title), el('small', {}, session.updated ? format.format(session.updated) : ''));
    return el('div', { class: 'session' }, open, button('حذف', () => post({ type: 'deleteSession', id: session.id }), 'link', `حذف ${session.title}`));
  });
  return panel('المحادثات', close, el('div', { class: 'list' }, ...(rows.length ? rows : [el('p', { class: 'empty' }, 'لسه مفيش محادثات في المشروع ده.')])));
}

function panel(title: string, close: () => void, ...children: Node[]): HTMLElement {
  const node = el('section', { class: 'panel', role: 'dialog', 'aria-label': title }, el('div', { class: 'panel-head' }, el('strong', {}, title), button('إغلاق', close, 'link')), ...children);
  node.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  return node;
}
