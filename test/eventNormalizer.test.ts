import { describe, expect, it } from 'vitest';
import { EventNormalizer, mapHistory } from '../src/eventNormalizer.js';

const part = (value: Record<string, unknown>, sessionID = 'ses_1') => ({ type: 'message.part.updated', properties: { part: { sessionID, messageID: 'msg_1', ...value } } });
const delta = (partID: string, text: string, sessionID = 'ses_1') => ({ type: 'message.part.delta', properties: { sessionID, messageID: 'msg_1', partID, field: 'text', delta: text } });
const assistant = { type: 'message.updated', properties: { info: { id: 'msg_1', role: 'assistant', sessionID: 'ses_1' } } };
const child = { type: 'session.created', properties: { info: { id: 'ses_child', parentID: 'ses_1' } } };
const permission = (sessionID: string) => ({ type: 'permission.asked', properties: { id: 'per_1', sessionID, permission: 'bash', patterns: ['node -v'], metadata: {}, always: ['node *'] } });

describe('EventNormalizer', () => {
  it('streams text parts and hides reasoning and other sessions', () => {
    const n = new EventNormalizer('ses_1');
    n.normalize(part({ id: 'reason', type: 'reasoning' }), true); n.normalize(part({ id: 'text', type: 'text', text: '' }), true);
    expect(n.normalize(delta('reason', 'hidden'), true)).toEqual([]);
    expect(n.normalize(delta('text', 'wrong', 'ses_other'), true)).toEqual([]);
    expect(n.normalize(delta('text', 'مرحبا'), true)).toEqual([{ type: 'delta', id: 'text', text: 'مرحبا' }]);
  });
  it('suppresses late deltas after cancellation', () => { const n = new EventNormalizer('ses_1'); n.normalize(part({ id: 'text', type: 'text' }), true); expect(n.normalize(delta('text', 'late'), false)).toEqual([]); });
  it('repairs assistant text from the final update but never echoes the user prompt', () => {
    const n = new EventNormalizer('ses_1');
    expect(n.normalize(part({ id: 'u', type: 'text', text: 'سؤال' }), true)).toEqual([]);
    n.normalize(assistant, true);
    expect(n.normalize(part({ id: 'a', type: 'text', text: 'الرد كامل' }), true)).toEqual([{ type: 'text', id: 'a', text: 'الرد كامل' }]);
  });
  it('shows permission requests from subagents, and only from known ones', () => {
    const n = new EventNormalizer('ses_1');
    expect(n.normalize(permission('ses_child'), true)).toEqual([]);
    n.normalize(child, true);
    expect(n.normalize(permission('ses_child'), true)).toEqual([{ type: 'permission', id: 'per_1', permission: 'bash', details: 'node -v', always: ['node *'], child: true }]);
    n.normalize({ type: 'session.created', properties: { info: { id: 'ses_grandchild', parentID: 'ses_child' } } }, true);
    expect(n.normalize(permission('ses_grandchild'), true)).toHaveLength(1);
  });
  it('does not finish the conversation when only a subagent is idle', () => {
    const n = new EventNormalizer('ses_1'); n.normalize(child, true);
    expect(n.normalize({ type: 'session.idle', properties: { sessionID: 'ses_child' } }, true)).toEqual([]);
    expect(n.normalize({ type: 'session.idle', properties: { sessionID: 'ses_1' } }, true)).toEqual([{ type: 'complete' }]);
  });
  it('maps questions and their resolution', () => {
    const n = new EventNormalizer('ses_1');
    expect(n.normalize({ type: 'question.asked', properties: { id: 'que_1', sessionID: 'ses_1', questions: [{ question: 'لون؟', header: 'لون', options: [{ label: 'أحمر', description: '' }] }] } }, true))
      .toEqual([{ type: 'question', id: 'que_1', questions: [{ question: 'لون؟', header: 'لون', multiple: false, custom: true, options: [{ label: 'أحمر', description: '' }] }] }]);
    expect(n.normalize({ type: 'question.replied', properties: { sessionID: 'ses_1', requestID: 'que_1' } }, true)).toEqual([{ type: 'resolved', id: 'que_1' }]);
  });
  it('maps tools with relative paths and header-free diffs', () => {
    const root = process.platform === 'win32' ? 'C:\\my app' : '/my app', n = new EventNormalizer('ses_1', root);
    expect(n.normalize(part({ id: 't', type: 'tool', tool: 'edit', state: { status: 'completed', input: { filePath: `${root}/src/a.ts` }, metadata: { diff: `Index: ${root}\n@@ -1 +1 @@\n-a\n+b\n` } } }), true))
      .toEqual([{ type: 'tool', id: 't', tool: 'edit', status: 'completed', child: false, path: 'src/a.ts', diff: '@@ -1 +1 @@\n-a\n+b\n' }]);
  });
  it('announces each user message once so it can be undone', () => {
    const n = new EventNormalizer('ses_1'), event = { type: 'message.updated', properties: { info: { id: 'msg_u', role: 'user', sessionID: 'ses_1' } } };
    expect(n.normalize(event, true)).toEqual([{ type: 'userMessage', messageId: 'msg_u' }]); expect(n.normalize(event, true)).toEqual([]);
  });
  it('hides an undone turn and shows attachment names', () => {
    const user = (id: string) => ({ info: { id, role: 'user' }, parts: [{ id: `${id}_t`, type: 'text', text: id }, { id: `${id}_f`, type: 'file', filename: 'a.ts:2-4' }] });
    expect(mapHistory([user('m1'), user('m2')], '', 'm2')).toEqual([{ type: 'user', id: 'm1_t', text: 'm1', attachments: ['a.ts:2-4'], messageId: 'm1' }]);
  });
  it('maps an expected abort to a friendly notice', () => { expect(new EventNormalizer('ses_1').normalize({ type: 'session.error', properties: { sessionID: 'ses_1', error: { name: 'MessageAbortedError' } } }, false)).toEqual([{ type: 'notice', text: 'تم إيقاف الطلب.' }]); });
  it('rebuilds history without synthetic or reasoning parts', () => {
    expect(mapHistory([
      { info: { role: 'user' }, parts: [{ id: '1', type: 'text', text: 'عدل الملف' }, { id: '2', type: 'text', text: 'internal', synthetic: true }] },
      { info: { role: 'assistant', error: { name: 'MessageAbortedError' } }, parts: [{ id: '3', type: 'reasoning', text: 'hidden' }, { id: '4', type: 'text', text: 'تم' }] }
    ])).toEqual([{ type: 'user', id: '1', text: 'عدل الملف', attachments: [] }, { type: 'text', id: '4', text: 'تم' }]);
  });
});
