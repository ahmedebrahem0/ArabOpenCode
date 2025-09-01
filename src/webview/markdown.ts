import { common, createLowlight } from 'lowlight';
import { lexer, type Token, type Tokens } from 'marked';
import { button, directionOf, el } from './dom.js';

const lowlight = createLowlight(common);
const MAX_HIGHLIGHT = 20_000;
type HastNode = ReturnType<typeof lowlight.highlight>['children'][number];

/** Builds DOM nodes from Markdown tokens. Raw HTML in the source is displayed as text. */
export function renderMarkdown(source: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  fragment.append(...blocks(lexer(source, { gfm: true, breaks: true })));
  return fragment;
}

export function codeBlock(code: string, language = ''): HTMLElement {
  const name = language.trim().split(/\s+/)[0] ?? '';
  const body = el('code');
  if (name && code.length <= MAX_HIGHLIGHT && lowlight.registered(name)) body.append(...lowlight.highlight(name, code).children.map(fromHast));
  else body.textContent = code;
  const copy = button('نسخ', () => {
    void navigator.clipboard.writeText(code).then(() => 'اتنسخ', () => 'تعذر النسخ').then(label => { copy.textContent = label; setTimeout(() => { copy.textContent = 'نسخ'; }, 1500); });
  }, 'link');
  return el('div', { class: 'code', dir: 'ltr' }, el('div', { class: 'code-head' }, el('span', {}, name || 'text'), copy), el('pre', {}, body));
}

function blocks(tokens: Token[]): Node[] {
  return tokens.flatMap((token): Node[] => {
    switch (token.type) {
      case 'space': case 'def': return [];
      case 'code': return [codeBlock((token as Tokens.Code).text, (token as Tokens.Code).lang)];
      case 'heading': { const t = token as Tokens.Heading; return [el(`h${Math.min(t.depth, 6)}` as 'h1', { dir: proseDirection(t.tokens) }, ...inline(t.tokens))]; }
      case 'paragraph': { const t = token as Tokens.Paragraph; return [el('p', { dir: proseDirection(t.tokens) }, ...inline(t.tokens))]; }
      case 'blockquote': return [el('blockquote', { dir: directionOf(token.raw) }, ...blocks((token as Tokens.Blockquote).tokens))];
      case 'hr': return [el('hr')];
      case 'list': return [list(token as Tokens.List)];
      case 'table': return [table(token as Tokens.Table)];
      case 'text': { const t = token as Tokens.Text; return t.tokens ? inline(t.tokens) : [document.createTextNode(decode(t.text))]; }
      default: return [el('p', { dir: directionOf(token.raw) }, token.raw)];
    }
  });
}

function list(token: Tokens.List): HTMLElement {
  const node = el(token.ordered ? 'ol' : 'ul', { dir: directionOf(token.raw) });
  if (token.ordered && typeof token.start === 'number') node.setAttribute('start', String(token.start));
  for (const item of token.items) {
    const content = blocks(item.tokens.filter(t => (t as { type: string }).type !== 'checkbox'));
    node.append(el('li', {}, ...(item.task ? [item.checked ? '☑ ' : '☐ '] : []), ...content));
  }
  return node;
}

function table(token: Tokens.Table): HTMLElement {
  const row = (cells: Tokens.TableCell[], tag: 'th' | 'td') => el('tr', {}, ...cells.map(cell => el(tag, { dir: directionOf(cell.text) }, ...inline(cell.tokens))));
  return el('div', { class: 'table' }, el('table', { dir: directionOf(token.raw) }, el('thead', {}, row(token.header, 'th')), el('tbody', {}, ...token.rows.map(cells => row(cells, 'td')))));
}

function inline(tokens: Token[]): Node[] {
  return tokens.flatMap((token): Node[] => {
    switch (token.type) {
      case 'strong': return [el('strong', {}, ...inline((token as Tokens.Strong).tokens))];
      case 'em': return [el('em', {}, ...inline((token as Tokens.Em).tokens))];
      case 'del': return [el('del', {}, ...inline((token as Tokens.Del).tokens))];
      case 'codespan': return [el('code', { dir: 'ltr' }, (token as Tokens.Codespan).text)];
      case 'br': return [el('br')];
      case 'link': return [link(token as Tokens.Link)];
      case 'image': return [document.createTextNode((token as Tokens.Image).text || (token as Tokens.Image).href)];
      case 'escape': return [document.createTextNode((token as Tokens.Escape).text)];
      case 'text': { const t = token as Tokens.Text; return t.tokens ? inline(t.tokens) : [document.createTextNode(decode(t.text))]; }
      default: return [document.createTextNode(token.raw)];
    }
  });
}

function link(token: Tokens.Link): Node {
  const label = inline(token.tokens);
  if (!/^(?:https?:|mailto:)/i.test(token.href)) return el('span', {}, ...label);
  const node = el('a', { title: token.href }, ...label);
  node.href = token.href;
  if (token.text === token.href) node.dir = 'ltr';
  return node;
}

/** Inline code and links do not influence whether the sentence itself is Arabic. */
function proseDirection(tokens: Token[]): 'rtl' | 'ltr' {
  const prose = tokens.filter(t => t.type !== 'codespan' && t.type !== 'link').map(t => t.raw).join('');
  return directionOf(prose.trim() ? prose : tokens.map(t => t.raw).join(''));
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': '\u00a0' };
function decode(text: string): string { return text.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, entity => ENTITIES[entity] ?? entity); }

function fromHast(node: HastNode): Node {
  if (node.type === 'text') return document.createTextNode(node.value);
  if (node.type !== 'element') return document.createTextNode('');
  const classes = node.properties.className;
  return el('span', { class: Array.isArray(classes) ? classes.join(' ') : '' }, ...node.children.map(child => fromHast(child as HastNode)));
}
