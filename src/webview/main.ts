import { Attachment, attachmentLabel, IMAGE_TYPES, MAX_ATTACHMENTS, MAX_IMAGE_CHARS } from '../attachmentTypes.js';
import type { AvailableModel } from '../models.js';
import type { HostMessage, TimelineItem, ViewMessage } from '../protocol.js';
import { errorCard, permissionCard, questionCard, toolCard } from './cards.js';
import { changesBar } from './changes.js';
import { button, directionOf, el } from './dom.js';
import { renderMarkdown } from './markdown.js';
import { mentionAt, MentionMenu } from './mentions.js';
import { modelsPanel, sessionsPanel } from './panels.js';
import './styles.css';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void; getState(): { draft?: string } | undefined; setState(state: { draft: string }): void };
const vscode = acquireVsCodeApi();
const post = (message: ViewMessage) => vscode.postMessage(message);

/** Build edits and runs commands; Plan only reads and proposes. */
const AGENTS: Record<string, string> = { build: 'تنفيذ', plan: 'تخطيط' };
const RENDER_INTERVAL_MS = 80;
const SUGGESTIONS = ['اشرحلي المشروع ده بيعمل إيه', 'راجع الكود وقولّي أهم المشاكل', 'اكتب tests للملفات الأساسية'];

// ── Layout ────────────────────────────────────────────────────
const status = el('span', { class: 'status', role: 'status' });
const heading = el('strong', { class: 'title', dir: 'auto' }, 'ArabiCode');
const historyButton = button('السجل', () => post({ type: 'listSessions' }), 'link');
const newButton = button('+ جديدة', () => post({ type: 'newSession' }), 'link', 'جلسة جديدة');
const timeline = el('main', { 'aria-live': 'polite' });
const cards = el('div', { class: 'cards' });
const prompt = el('textarea', { dir: 'rtl', 'aria-label': 'الرسالة' });
const modelButton = button('', () => post({ type: 'listModels' }), 'link model', 'اختيار الموديل');
const send = button('إرسال', submit, 'primary');
const stop = button('إيقاف', () => { stop.disabled = true; post({ type: 'cancel' }); }, 'secondary');
const chips = el('div', { class: 'chips' });
const changes = el('div', { class: 'changes' });
const mode = el('select', { 'aria-label': 'وضع العمل', title: 'وضع العمل' });
const picker = el('input', { 'aria-label': 'إرفاق صورة' }); picker.type = 'file'; picker.accept = IMAGE_TYPES.join(','); picker.multiple = true; picker.hidden = true;
const attachButton = button('+ صورة', () => picker.click(), 'link', 'إرفاق صورة');
const redo = el('div', { class: 'redo' }, el('span', {}, 'تم التراجع عن آخر جزء.'), button('استرجعه', () => post({ type: 'redo' }), 'link')); redo.hidden = true;
prompt.rows = 3; prompt.placeholder = 'اكتب طلبك بالعربي…'; prompt.id = 'prompt';
document.querySelector('#app')!.append(
  el('header', {}, heading, el('div', { class: 'head-actions' }, historyButton, newButton), status), timeline, cards, redo, changes,
  el('footer', {}, chips, prompt, picker, el('div', { class: 'composer' }, mode, modelButton, attachButton, el('span', { class: 'grow' }), stop, send)));

// ── State ─────────────────────────────────────────────────────
const nodes = new Map<string, HTMLElement>();
const texts = new Map<string, string>();
const dirty = new Set<string>();
let renderTimer: number | undefined;
let panel: HTMLElement | undefined;
let connectionError: HTMLElement | undefined;
let models: AvailableModel[] = [];
let attachments: Attachment[] = [];

// ── Timeline ──────────────────────────────────────────────────
/** Follows new output only while the reader is already at the bottom. */
function keepScroll(change: () => void, force = false): void {
  const follow = force || timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 60;
  change();
  if (follow) timeline.scrollTop = timeline.scrollHeight;
}
function place(id: string, node: HTMLElement): void {
  timeline.querySelector('.welcome')?.remove();
  const previous = nodes.get(id);
  if (previous) { if (previous.querySelector('details[open]')) node.querySelector('details')?.setAttribute('open', ''); previous.replaceWith(node); }
  else timeline.append(node);
  nodes.set(id, node);
}
function flush(): void {
  window.clearTimeout(renderTimer); renderTimer = undefined;
  if (!dirty.size) return;
  keepScroll(() => { for (const id of dirty) nodes.get(id)?.replaceChildren(renderMarkdown(texts.get(id) ?? '')); });
  dirty.clear();
}
function setText(id: string, text: string): void {
  texts.set(id, text);
  if (!nodes.has(id)) place(id, el('article', { class: 'assistant' }));
  dirty.add(id);
  renderTimer ??= window.setTimeout(flush, RENDER_INTERVAL_MS);
}
function addItem(item: TimelineItem): void {
  if (item.type === 'text') { setText(item.id, item.text); return; }
  // Keep text that streamed before this item in its final position and form.
  flush();
  keepScroll(() => {
    if (item.type === 'user') place(item.id, userNode(item));
    else if (item.type === 'tool') place(item.id, toolCard(item, post));
    else place(`error-${nodes.size}`, errorCard(item.error, post));
  }, item.type === 'user');
}
function userNode(item: Extract<TimelineItem, { type: 'user' }>): HTMLElement {
  const undo = button('تراجع لقبلها', () => post({ type: 'undo', messageId: node.dataset.messageId! }), 'link undo');
  const node = el('article', { class: 'user', dir: directionOf(item.text) }, item.text,
    item.attachments.length ? el('div', { class: 'chips' }, ...item.attachments.map(name => el('span', { class: 'chip', dir: 'ltr' }, name))) : undefined, undo);
  if (item.messageId) node.dataset.messageId = item.messageId;
  return node;
}
function reset(items: TimelineItem[]): void {
  nodes.clear(); texts.clear(); dirty.clear(); timeline.replaceChildren(); cards.replaceChildren();
  if (items.length) { items.forEach(addItem); flush(); timeline.scrollTop = timeline.scrollHeight; return; }
  timeline.append(el('section', { class: 'welcome' }, el('h2', {}, 'أهلًا، نشتغل على إيه؟'), el('p', {}, 'اكتب بالعربي عادي، وامزج معاه كود وأسماء ملفات.'),
    ...SUGGESTIONS.map(text => button(text, () => { setDraft(text); prompt.focus(); }, 'suggestion'))));
}

// ── Composer ──────────────────────────────────────────────────
function setDraft(text: string): void { prompt.value = text; prompt.dir = text.trim() ? directionOf(text) : 'rtl'; vscode.setState({ draft: text }); }
function submit(): void {
  if (send.disabled || !prompt.value.trim()) return;
  post({ type: 'send', text: prompt.value, attachments });
  menu.close(); setDraft(''); setAttachments([]);
}
function attach(item: Attachment): void {
  if (attachments.some(a => attachmentLabel(a) === attachmentLabel(item) && a.type === item.type)) return;
  if (attachments.length >= MAX_ATTACHMENTS) { notice(`أقصى عدد مرفقات ${MAX_ATTACHMENTS}.`); return; }
  setAttachments([...attachments, item]);
}
function setAttachments(items: Attachment[]): void {
  attachments = items;
  chips.replaceChildren(...items.map(item => el('span', { class: 'chip', dir: 'ltr' }, attachmentLabel(item), button('×', () => { setAttachments(attachments.filter(a => a !== item)); prompt.focus(); }, 'link', `شيل ${attachmentLabel(item)}`))));
}
function addImages(files: Iterable<File>): void {
  for (const file of files) {
    if (!IMAGE_TYPES.includes(file.type)) { notice('النوع ده مش مدعوم. استخدم PNG أو JPEG أو WebP أو GIF.'); continue; }
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result).split(',')[1] ?? '';
      if (!data || data.length > MAX_IMAGE_CHARS) { notice('الصورة أكبر من 5 ميجا.'); return; }
      // Pasted screenshots are all called image.png; the time keeps them apart.
      attach({ type: 'image', mime: file.type, name: file.name && file.name !== 'image.png' ? file.name : `screenshot-${Date.now() % 100000}.png`, data });
    };
    reader.readAsDataURL(file);
  }
}
const menu = new MentionMenu(path => {
  const mention = mentionAt(prompt.value, prompt.selectionStart);
  if (!mention) return;
  const before = `${prompt.value.slice(0, mention.start)}@${path} `;
  setDraft(before + prompt.value.slice(prompt.selectionStart));
  prompt.setSelectionRange(before.length, before.length); prompt.focus();
  attach({ type: 'file', path });
});
prompt.before(menu.node);
function updateMention(): void { const mention = mentionAt(prompt.value, prompt.selectionStart); if (mention) { menu.query = mention.query; post({ type: 'findFiles', query: mention.query }); } else menu.close(); }
picker.addEventListener('change', () => { addImages(picker.files ?? []); picker.value = ''; });
prompt.addEventListener('paste', event => { const files = [...event.clipboardData?.files ?? []]; if (files.length) { event.preventDefault(); addImages(files); } });
prompt.addEventListener('blur', () => menu.close());
mode.addEventListener('change', () => post({ type: 'selectAgent', name: mode.value }));
prompt.addEventListener('input', () => { setDraft(prompt.value); updateMention(); });
prompt.addEventListener('keydown', event => { if (menu.handle(event)) return; if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit(); } });

function notice(text: string, key?: string): void {
  flush();
  const node = el('p', { class: 'notice', dir: directionOf(text) }, text);
  if (key) { timeline.querySelector(`.notice[data-key="${CSS.escape(key)}"]`)?.remove(); node.dataset.key = key; }
  keepScroll(() => timeline.append(node));
}

// ── Panels ────────────────────────────────────────────────────
function closePanel(): void { if (!panel) return; panel.remove(); panel = undefined; prompt.focus(); }
function openPanel(node: HTMLElement): void { panel?.remove(); panel = node; document.body.append(node); (node.querySelector<HTMLElement>('input[type=search]') ?? node.querySelector<HTMLElement>('.row,button'))?.focus(); }

// ── Host messages ─────────────────────────────────────────────
function onState(m: Extract<HostMessage, { type: 'state' }>): void {
  status.textContent = [{ connected: 'متصل', connecting: 'جارٍ الاتصال…', error: 'غير متصل', idle: 'غير متصل' }[m.connection], m.workspace].filter(Boolean).join(' · ');
  status.dataset.connection = m.connection;
  document.body.dataset.sessionId = m.sessionId ?? '';
  document.body.dataset.busy = String(m.busy);
  heading.textContent = m.title && m.sessionId ? m.title : 'ArabiCode';
  send.disabled = m.busy || m.connection === 'connecting';
  stop.hidden = !m.busy; stop.disabled = false;
  historyButton.disabled = newButton.disabled = m.busy;
  redo.hidden = !m.canRedo;
  connectionError?.remove(); connectionError = undefined;
  if (m.error) keepScroll(() => { connectionError = errorCard(m.error!, post); timeline.append(connectionError); }, true);
}
window.addEventListener('message', ({ data }: MessageEvent<HostMessage>) => {
  const m = data;
  switch (m.type) {
    case 'state': onState(m); break;
    case 'user': case 'text': case 'tool': case 'error': addItem(m); break;
    case 'delta': setText(m.id, (texts.get(m.id) ?? '') + m.text); break;
    case 'complete': flush(); for (const node of timeline.querySelectorAll('.tool.running,.tool.pending')) node.classList.replace('running', 'stopped') || node.classList.replace('pending', 'stopped'); break;
    case 'history': reset(m.items); break;
    case 'permission': case 'question': {
      cards.querySelector(`[data-id="${CSS.escape(m.id)}"]`)?.remove();
      const card = m.type === 'permission' ? permissionCard(m, post) : questionCard(m, post);
      card.dataset.id = m.id; cards.append(card); break;
    }
    case 'resolved': cards.querySelector(`[data-id="${CSS.escape(m.id)}"]`)?.remove(); break;
    case 'title': heading.textContent = m.text; break;
    case 'notice': notice(m.text, m.key); break;
    case 'restoreDraft': if (!prompt.value) { setDraft(m.text); setAttachments(m.attachments); } break;
    case 'attach': attach(m.attachment); prompt.focus(); break;
    case 'files': menu.show(m.query, m.files); break;
    case 'userMessage': { const node = [...timeline.querySelectorAll<HTMLElement>('.user:not([data-message-id])')].at(-1); if (node) node.dataset.messageId = m.messageId; break; }
    case 'changes': changes.replaceChildren(...changesBar(m.files, post)); break;
    case 'agents': mode.replaceChildren(...m.agents.map(agent => { const option = el('option', { title: agent.description }, AGENTS[agent.name] ?? agent.name); option.value = agent.name; option.selected = agent.name === m.current; return option; })); mode.hidden = m.agents.length < 2; break;
    case 'models': {
      models = m.models;
      const current = models.find(x => x.id === m.currentId);
      modelButton.textContent = `${current?.displayName ?? m.currentId ?? 'الموديل الافتراضي'} ▾`;
      if (m.open) openPanel(modelsPanel(models, m.currentId, post, closePanel));
      break;
    }
    case 'sessions': openPanel(sessionsPanel(m.sessions, m.currentId, post, closePanel)); break;
  }
});

reset([]);
setDraft(vscode.getState()?.draft ?? '');
post({ type: 'ready' });
