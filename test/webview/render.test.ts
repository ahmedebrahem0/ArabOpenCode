// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { errorCard, permissionCard, questionCard, toolCard } from '../../src/webview/cards.js';
import { changesBar } from '../../src/webview/changes.js';
import { mentionAt, MentionMenu } from '../../src/webview/mentions.js';
import { directionOf } from '../../src/webview/dom.js';
import { renderMarkdown } from '../../src/webview/markdown.js';
import { filterModels, modelsPanel } from '../../src/webview/panels.js';
import type { AvailableModel } from '../../src/models.js';

const render = (source: string) => { const node = document.createElement('div'); node.append(renderMarkdown(source)); return node; };
const click = (node: HTMLElement, label: string) => { const target = [...node.querySelectorAll('button')].find(b => b.textContent === label); expect(target, label).toBeDefined(); target!.click(); };

describe('markdown', () => {
  it('keeps Arabic prose RTL and code LTR', () => {
    const node = render('Navbar اتعدل في `src/app/page.tsx` وشغل `npm run dev`.\n\n```ts\nconst userId = 123;\n```');
    expect(node.querySelector('p')!.dir).toBe('rtl');
    expect([...node.querySelectorAll('p code')].map(c => [c.textContent, c.getAttribute('dir')])).toEqual([['src/app/page.tsx', 'ltr'], ['npm run dev', 'ltr']]);
    expect(node.querySelector('.code')!.getAttribute('dir')).toBe('ltr');
    expect(node.querySelector('.code pre')!.textContent).toBe('const userId = 123;');
    expect(node.querySelector('.hljs-keyword')!.textContent).toBe('const');
  });
  it.each(['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', 'نص <b onclick="x()">خطر</b>', '![x](https://evil.test/a.png)', '[x](javascript:alert(1))', '[x](command:workbench.action.quit)', '```html\n<script>alert(1)</script>\n```'])('renders %s inert', source => {
    const node = render(source);
    expect(node.querySelectorAll('script,img,b,iframe,[onclick],[onerror]')).toHaveLength(0);
    expect(node.querySelectorAll('a')).toHaveLength(0);
  });
  it('shows JSX, generics, entities, lists, and tables faithfully', () => {
    expect(render('استخدم `<UserCard />` هنا').querySelector('code')!.textContent).toBe('<UserCard />');
    expect(render('خلي النوع Promise<User[]> بدل any').textContent).toContain('Promise<User[]>');
    expect(render('a &amp; b < c').textContent!.trim()).toBe('a & b < c');
    expect(render('- أول\n- **تاني**').querySelectorAll('li')).toHaveLength(2);
    expect(render('| ا | ب |\n|---|---|\n| 1 | 2 |').querySelectorAll('td')).toHaveLength(2);
  });
  it('survives unfinished streaming markdown', () => { expect(render('شوف:\n```ts\nconst a =').querySelector('.code pre')!.textContent).toBe('const a ='); });
});

describe('direction', () => {
  it.each([['مرحبا', 'rtl'], ['عدّل زي @src/components/Navbar.tsx', 'rtl'], ['عدل C:\\Projects\\my-app\\src\\page.tsx', 'rtl'], ['راجع https://localhost:3000/api/users', 'rtl'], ['خلي النوع Promise<User[]> بدل any', 'rtl'], ['src/app/page.tsx', 'ltr'], ['Rename the variable called مستخدم in this file', 'ltr'], ['Navbar جديد باستخدام React', 'rtl'], ['Fix the bug', 'ltr'], ['npm run dev', 'ltr'], ['123', 'ltr']])('%s is %s', (text, direction) => { expect(directionOf(text)).toBe(direction); });
});

describe('cards', () => {
  it('sends the chosen permission decision once', () => {
    const post = vi.fn(), node = permissionCard({ type: 'permission', id: 'per_1', permission: 'bash', details: 'node -v', always: ['node *'], child: true }, post);
    expect(node.textContent).toContain('node -v'); expect(node.textContent).toContain('node *');
    click(node, 'اسمح مرة'); click(node, 'ارفض');
    expect(post.mock.calls).toEqual([[{ type: 'permission', id: 'per_1', decision: 'once' }]]);
  });
  it('requires an answer and accepts a choice or custom text', () => {
    const post = vi.fn(), node = questionCard({ type: 'question', id: 'q', questions: [{ question: 'لون؟', header: '', multiple: false, custom: true, options: [{ label: 'أحمر', description: '' }] }] }, post);
    click(node, 'ابعت الإجابة'); expect(post).not.toHaveBeenCalled();
    const custom = node.querySelector<HTMLInputElement>('.custom')!; custom.value = 'أخضر'; custom.dispatchEvent(new Event('input'));
    click(node, 'ابعت الإجابة'); expect(post).toHaveBeenCalledWith({ type: 'answer', id: 'q', answers: [['أخضر']] });
  });
  it('opens files from activity rows', () => { const post = vi.fn(); click(toolCard({ type: 'tool', id: 't', tool: 'edit', status: 'completed', child: false, path: 'src/a.ts' }, post), 'src/a.ts'); expect(post).toHaveBeenCalledWith({ type: 'openFile', path: 'src/a.ts' }); });
  it('offers retry on errors', () => { const post = vi.fn(); click(errorCard({ title: 'خطأ', hint: '', actions: ['retry'] }, post), 'أعد الاتصال'); expect(post).toHaveBeenCalledWith({ type: 'retry' }); });
});

describe('model picker', () => {
  const model = (id: string, free: boolean, tools = true): AvailableModel => ({ id, providerId: id.split('/')[0]!, providerName: 'P', modelId: id, displayName: id, free, tools });
  const models = [model('a/free', true), model('a/paid', false), model('b/music', true, false)];
  it('filters by price, search, and tool support', () => {
    expect(filterModels(models, { query: '', freeOnly: true }).map(m => m.id)).toEqual(['a/free']);
    expect(filterModels(models, { query: 'PAID', freeOnly: false }).map(m => m.id)).toEqual(['a/paid']);
  });
  it('selects a model and closes', () => {
    const post = vi.fn(), close = vi.fn(), node = modelsPanel(models, undefined, post, close);
    [...node.querySelectorAll<HTMLButtonElement>('.row')].at(-1)!.click();
    expect(post).toHaveBeenCalledWith({ type: 'selectModel', id: 'a/free' }); expect(close).toHaveBeenCalled();
  });
});

describe('mentions', () => {
  it.each([['عدل @nav', 'nav'], ['@', ''], ['سطر\n@src/a', 'src/a'], ['a@b.com', undefined], ['@a b', undefined]])('finds the query in %j', (text, query) => { expect(mentionAt(text, text.length)?.query).toBe(query); });
  it('ignores late answers and chooses with the keyboard', () => {
    const choose = vi.fn(), menu = new MentionMenu(choose), key = (name: string) => menu.handle(new KeyboardEvent('keydown', { key: name }));
    menu.query = 'b'; menu.show('a', ['old.ts']); expect(menu.node.hidden).toBe(true); expect(key('Enter')).toBe(false);
    menu.show('b', ['one.ts', 'two.ts']); key('ArrowDown'); expect(key('Enter')).toBe(true); expect(choose).toHaveBeenCalledWith('two.ts'); expect(menu.node.hidden).toBe(true);
  });
});
describe('changed files', () => {
  it('opens a diff per file and hides when empty', () => {
    const post = vi.fn(), node = document.createElement('div'); expect(changesBar([], post)).toEqual([]);
    node.append(...changesBar([{ file: 'src/a.ts', additions: 2, deletions: 1, status: 'modified' }], post)); click(node, 'src/a.ts'); expect(post).toHaveBeenCalledWith({ type: 'openDiff', path: 'src/a.ts' });
  });
});
