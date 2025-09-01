import type { FileChange, ViewMessage } from '../protocol.js';
import { button, el } from './dom.js';

/** Files changed in this conversation; each one opens the VS Code diff editor. */
export function changesBar(files: FileChange[], post: (message: ViewMessage) => void): Node[] {
  if (!files.length) return [];
  const count = (additions: number, deletions: number) => el('span', { dir: 'ltr' }, el('span', { class: 'plus' }, `+${additions}`), ' ', el('span', { class: 'minus' }, `-${deletions}`));
  const total = files.reduce((sum, f) => ({ additions: sum.additions + f.additions, deletions: sum.deletions + f.deletions }), { additions: 0, deletions: 0 });
  const rows = files.map(f => {
    const open = button(f.file, () => post({ type: 'openDiff', path: f.file }), 'link', `راجع تعديلات ${f.file}`); open.dir = 'ltr';
    return el('li', {}, open, count(f.additions, f.deletions));
  });
  return [el('details', {}, el('summary', {}, `الملفات المعدّلة: ${files.length} `, count(total.additions, total.deletions)), el('ul', {}, ...rows))];
}
