type Props = { class?: string; dir?: 'rtl' | 'ltr' | 'auto'; title?: string; onclick?: () => void; [attribute: `aria-${string}`]: string | undefined; role?: string };

/** Text always goes through text nodes; nothing in the webview uses innerHTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Node | string | undefined)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') node.addEventListener('click', value);
    else if (value !== undefined) node.setAttribute(key, value);
  }
  node.append(...children.filter((child): child is Node | string => child !== undefined));
  return node;
}

export function button(label: string, onclick: () => void, className = 'secondary', title?: string): HTMLButtonElement {
  const node = el('button', { class: className, onclick, ...(title ? { title, 'aria-label': title } : {}) }, label);
  node.type = 'button';
  return node;
}

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
/**
 * Base direction for a block. The browser still performs all BiDi ordering; this only avoids the
 * first-strong rule flipping an Arabic sentence that happens to start with an English word.
 * Words are counted, not letters, and paths, URLs, mentions, and inline code are ignored, so one
 * long path cannot turn an Arabic request around.
 */
export function directionOf(text: string): 'rtl' | 'ltr' {
  let arabic = 0, latin = 0;
  for (const word of text.replace(/`[^`]*`/g, ' ').split(/\s+/)) {
    if (ARABIC.test(word)) arabic++;
    else if (/[A-Za-z]/.test(word) && !/^@|[\\/_=<>{}[\]()]|\w\.\w/.test(word)) latin++;
  }
  return arabic > 0 && arabic / (arabic + latin) >= 0.25 ? 'rtl' : 'ltr';
}
