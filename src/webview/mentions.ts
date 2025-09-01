import { button, el } from './dom.js';

/** The `@query` being typed at the caret. Emails such as `a@b.com` do not count. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | undefined {
  const match = /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, caret));
  return match ? { start: caret - match[1]!.length - 1, query: match[1]! } : undefined;
}

export class MentionMenu {
  readonly node = el('div', { class: 'mentions', role: 'listbox', 'aria-label': 'ملفات المشروع' });
  /** Latest query; undefined while closed. Late answers for older queries are ignored. */
  query?: string;
  private files: string[] = [];
  private index = 0;

  constructor(private readonly choose: (path: string) => void) { this.node.hidden = true; }

  show(query: string, files: string[]): void {
    if (query !== this.query) return;
    this.files = files; this.index = 0; this.node.hidden = !files.length; this.render();
  }
  close(): void { this.query = undefined; this.files = []; this.node.hidden = true; }

  /** Returns true when the key belonged to the menu. */
  handle(event: KeyboardEvent): boolean {
    if (this.node.hidden) return false;
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step) { this.index = (this.index + step + this.files.length) % this.files.length; this.render(); }
    else if (event.key === 'Enter' || event.key === 'Tab') this.pick(this.files[this.index]!);
    else if (event.key === 'Escape') this.close();
    else return false;
    event.preventDefault(); return true;
  }
  private pick(path: string): void { this.choose(path); this.close(); }
  private render(): void {
    this.node.replaceChildren(...this.files.map((path, index) => {
      const row = button(path, () => this.pick(path), `row${index === this.index ? ' current' : ''}`);
      row.setAttribute('role', 'option'); row.setAttribute('aria-selected', String(index === this.index)); row.tabIndex = -1;
      // Keep the caret in the textarea; blur would close the menu before the click.
      row.addEventListener('mousedown', event => event.preventDefault());
      return row;
    }));
    this.node.querySelector('.current')?.scrollIntoView?.({ block: 'nearest' });
  }
}
