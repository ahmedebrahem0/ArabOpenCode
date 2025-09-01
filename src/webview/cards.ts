import type { ErrorAction, FriendlyError } from '../errors.js';
import type { HostMessage, ToolItem, ViewMessage } from '../protocol.js';
import { button, directionOf, el } from './dom.js';
import { codeBlock } from './markdown.js';

type Post = (message: ViewMessage) => void;

const TOOLS: Record<string, [running: string, done: string]> = {
  read: ['بيقرا', 'قرا'], edit: ['بيعدّل', 'عدّل'], write: ['بيكتب', 'كتب'], apply_patch: ['بيعدّل ملفات', 'عدّل ملفات'], bash: ['بيشغّل', 'شغّل'],
  grep: ['بيدوّر على', 'دوّر على'], glob: ['بيدوّر على ملفات', 'دوّر على ملفات'], list: ['بيستعرض', 'استعرض'], webfetch: ['بيفتح', 'فتح'], websearch: ['بيبحث عن', 'بحث عن'],
  task: ['مساعد فرعي شغال', 'مساعد فرعي خلّص'], todowrite: ['بيرتب المهام', 'رتّب المهام'], skill: ['بيستخدم مهارة', 'استخدم مهارة']
};

export function toolCard(item: ToolItem, post: Post): HTMLElement {
  const [running, done] = TOOLS[item.tool] ?? [`بيستخدم ${item.tool}`, `استخدم ${item.tool}`];
  const label = item.status === 'completed' ? done : item.status === 'error' ? `ماكملش: ${running}` : running;
  const subject = item.path !== undefined
    ? button(item.path, () => post({ type: 'openFile', path: item.path! }), 'link path', `افتح ${item.path}`)
    : item.target ? el('code', { dir: item.tool === 'task' ? 'auto' : 'ltr', title: item.target }, item.target) : undefined;
  if (subject instanceof HTMLButtonElement) subject.dir = 'ltr';
  const node = el('div', { class: `tool ${item.status}${item.child ? ' child' : ''}` }, el('div', { class: 'tool-row' }, el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', {}, label), subject));
  if (item.diff) node.append(el('details', {}, el('summary', {}, 'عرض التعديل'), diffView(item.diff)));
  if (item.error) {
    const text = /user rejected permission/i.test(item.error) ? 'إنت رفضت الخطوة دي.' : item.error;
    node.append(el('div', { class: 'tool-error', dir: directionOf(text) }, text));
  }
  return node;
}

export function diffView(diff: string): HTMLElement {
  const lines = diff.replace(/\n$/, '').split('\n').map(line => el('span', { class: line.startsWith('+') ? 'add' : line.startsWith('-') ? 'remove' : line.startsWith('@@') ? 'hunk' : '' }, `${line}\n`));
  return el('pre', { class: 'diff', dir: 'ltr' }, ...lines);
}

const ACTION_LABELS: Record<ErrorAction, string> = { retry: 'أعد الاتصال', changeModel: 'غيّر الموديل', login: 'سجّل مفتاح جديد', install: 'تعليمات التثبيت', choosePath: 'حدد المسار', logs: 'السجلات', newSession: 'جلسة جديدة' };

export function errorCard(error: FriendlyError, post: Post): HTMLElement {
  const run = (action: ErrorAction) => {
    if (action === 'retry') post({ type: 'retry' });
    else if (action === 'changeModel') post({ type: 'listModels' });
    else if (action === 'newSession') post({ type: 'newSession' });
    else post({ type: 'action', action });
  };
  return el('section', { class: 'card error', role: 'alert' },
    el('strong', {}, error.title), el('p', {}, error.hint),
    error.actions.includes('install') ? codeBlock('npm install -g opencode-ai', 'bash') : undefined,
    error.detail ? el('details', {}, el('summary', {}, 'التفاصيل التقنية'), el('pre', { dir: 'ltr' }, error.detail)) : undefined,
    el('div', { class: 'actions' }, ...error.actions.map((action, index) => button(ACTION_LABELS[action], () => run(action), index === 0 ? 'primary' : 'secondary'))));
}

const PERMISSIONS: Record<string, string> = {
  bash: 'OpenCode عايز يشغّل أمر', edit: 'OpenCode عايز يعدّل ملف', read: 'OpenCode عايز يقرا ملف', webfetch: 'OpenCode عايز يفتح رابط',
  external_directory: 'OpenCode عايز يوصل لفولدر بره المشروع', task: 'OpenCode عايز يشغّل مساعد فرعي', doom_loop: 'OpenCode بيكرر نفس الخطوة. يكمّل؟'
};

export function permissionCard(request: Extract<HostMessage, { type: 'permission' }>, post: Post): HTMLElement {
  const decide = (decision: 'once' | 'always' | 'reject') => { disable(node); post({ type: 'permission', id: request.id, decision }); };
  const node = el('section', { class: 'card permission', role: 'group', 'aria-label': 'طلب صلاحية' },
    el('strong', {}, PERMISSIONS[request.permission] ?? `OpenCode محتاج صلاحية: ${request.permission}`),
    request.child ? el('small', {}, 'الطلب من مساعد فرعي') : undefined,
    el('pre', { dir: 'ltr' }, request.details), request.diff ? diffView(request.diff) : undefined,
    request.always.length ? el('small', {}, '«اسمح دايمًا» هيشمل: ', request.always.includes('*') ? 'كل الطلبات من النوع ده' : el('code', { dir: 'ltr' }, request.always.join(' , '))) : undefined,
    el('div', { class: 'actions' }, button('اسمح مرة', () => decide('once'), 'primary'), request.always.length ? button('اسمح دايمًا', () => decide('always')) : undefined, button('ارفض', () => decide('reject'))));
  return node;
}

export function questionCard(request: Extract<HostMessage, { type: 'question' }>, post: Post): HTMLElement {
  const readers: (() => string[])[] = [];
  const submit = button('ابعت الإجابة', () => { const answers = readers.map(read => read()); if (answers.some(a => !a.length)) return; disable(node); post({ type: 'answer', id: request.id, answers }); }, 'primary');
  const update = () => { submit.disabled = readers.some(read => !read().length); };
  const groups = request.questions.map((question, index) => {
    const inputs = question.options.map(option => {
      const input = el('input'); input.type = question.multiple ? 'checkbox' : 'radio'; input.name = `${request.id}-${index}`; input.value = option.label; input.addEventListener('change', update);
      return { input, row: el('label', {}, input, el('span', { dir: 'auto' }, option.label, option.description ? el('small', {}, option.description) : undefined)) };
    });
    const custom = el('input', { class: 'custom', dir: 'rtl', 'aria-label': 'إجابة تانية' }); custom.type = 'text'; custom.placeholder = 'أو اكتب إجابتك…';
    custom.addEventListener('input', () => { if (!question.multiple && custom.value.trim()) for (const { input } of inputs) input.checked = false; update(); });
    for (const { input } of inputs) input.addEventListener('change', () => { if (!question.multiple) { custom.value = ''; update(); } });
    readers.push(() => [...inputs.filter(i => i.input.checked).map(i => i.input.value), ...(question.custom && custom.value.trim() ? [custom.value.trim()] : [])]);
    return el('fieldset', {}, el('legend', { dir: directionOf(question.question) }, question.question), ...inputs.map(i => i.row), question.custom ? custom : undefined);
  });
  const node = el('section', { class: 'card question', role: 'group', 'aria-label': 'سؤال من الموديل' }, ...groups,
    el('div', { class: 'actions' }, submit, button('تخطّى', () => { disable(node); post({ type: 'rejectQuestion', id: request.id }); })));
  update();
  return node;
}

function disable(node: HTMLElement): void { for (const control of node.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button,input')) control.disabled = true; }
