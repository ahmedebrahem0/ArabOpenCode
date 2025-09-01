import { describe, expect, it } from 'vitest';
import { parseViewMessage } from '../src/protocol.js';

describe('webview protocol', () => {
  it('preserves Arabic and mixed technical text exactly', () => { const text = ' عدل src/app/page.tsx وخليه responsive باستخدام Tailwind\n'; expect(parseViewMessage({ type: 'send', text })).toEqual({ type: 'send', text, attachments: [] }); });
  it('accepts file ranges and images', () => { const attachments = [{ type: 'file', path: 'src/a.ts', start: 2, end: 4 }, { type: 'image', name: 'a.png', mime: 'image/png', data: 'iVBORw0=' }]; expect(parseViewMessage({ type: 'send', text: 'شوف', attachments })).toEqual({ type: 'send', text: 'شوف', attachments }); });
  it('accepts native permission decisions, answers, and default model selection', () => {
    expect(parseViewMessage({ type: 'permission', id: 'x', decision: 'always' })).toEqual({ type: 'permission', id: 'x', decision: 'always' });
    expect(parseViewMessage({ type: 'answer', id: 'q', answers: [['أحمر']] })).toEqual({ type: 'answer', id: 'q', answers: [['أحمر']] });
    expect(parseViewMessage({ type: 'selectModel' })).toEqual({ type: 'selectModel' });
  });
  it.each([
    null, 'ready', { type: 'unknown' }, { type: 'send', text: 4 }, { type: 'send', text: '  \n' }, { type: 'permission', id: 'x', decision: 'allow' },
    { type: 'answer', id: 'q', answers: ['أحمر'] }, { type: 'answer', id: 'q', answers: [[1]] }, { type: 'action', action: 'exec' }, { type: 'openFile', path: '' }, { type: 'deleteSession' }, { type: 'selectModel', id: 5 }, { type: 'undo' }, { type: 'openDiff' },
    { type: 'send', text: 'x', attachments: [{ type: 'file', path: 'a', start: -1 }] }, { type: 'send', text: 'x', attachments: [{ type: 'image', name: 'a', mime: 'image/svg+xml', data: 'AAAA' }] },
    { type: 'send', text: 'x', attachments: [{ type: 'image', name: 'a', mime: 'image/png', data: 'https://evil.test' }] }, { type: 'send', text: 'x', attachments: Array(11).fill({ type: 'file', path: 'a' }) }
  ])('rejects invalid message %#', message => { expect(parseViewMessage(message)).toBeUndefined(); });
});
