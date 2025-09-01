// Scripted OpenAI-compatible provider: drives the real OpenCode server deterministically, offline and for free.
import { createServer } from 'node:http';

const call = (name, args) => ({ name, args });
const textOf = content => typeof content === 'string' ? content : (content ?? []).map(part => part.text ?? '').join('');

/** Returns the next scripted step: { text } or { tool }. */
function plan(messages, cwd) {
  const lastUser = messages.map(m => m.role).lastIndexOf('user');
  const prompt = textOf(messages[lastUser]?.content);
  const step = messages.slice(lastUser + 1).filter(m => m.role === 'assistant').length;
  const readme = `${cwd}/README.md`;
  const scenarios = {
    '[[edit]]': [call('read', { filePath: readme }), call('edit', { filePath: readme, oldString: '# demo', newString: '# demo\n\nسطر جديد' })],
    '[[bash]]': [call('bash', { command: 'node -v', description: 'Show Node version' })],
    '[[ask]]': [call('question', { questions: [{ question: 'تفضل أنهي لون؟', header: 'اللون', options: [{ label: 'أحمر', description: 'لون دافئ' }, { label: 'أزرق', description: 'لون هادئ' }] }] })],
    '[[task]]': [call('task', { description: 'Check node', prompt: '[[bash]]', subagent_type: 'general' })]
  };
  const steps = scenarios[Object.keys(scenarios).find(key => prompt.includes(key))] ?? [];
  if (steps[step]) return { tool: steps[step], id: `call_${lastUser}_${step}` };
  if (prompt.includes('[[slow]]')) return { text: 'كلمة '.repeat(400), delay: 50 };
  return { text: 'تم تعديل `README.md` بنجاح.\n\n```ts\nconst userId = 123;\n```\n\n- أول نقطة\n- **تاني** نقطة' };
}

export async function startMockProvider(cwd) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || '{}'); requests.push(input);
    if (JSON.stringify(input.messages ?? []).includes('[[fail]]') ) { res.writeHead(401, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: 'This API key has expired.' } })); return; }
    const next = input.tools?.length ? plan(input.messages, cwd) : { text: 'عنوان تجريبي' };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (delta, finish = null) => res.write(`data: ${JSON.stringify({ id: 'mock', object: 'chat.completion.chunk', created: 1, model: input.model, choices: [{ index: 0, delta, finish_reason: finish }], ...(finish ? { usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } } : {}) })}\n\n`);
    if (next.tool) {
      send({ role: 'assistant', content: '' });
      // Real models take time to write a tool call. OpenCode takes its undo snapshot in that gap.
      if (next.tool.name === 'edit') await new Promise(resolve => setTimeout(resolve, 2000));
      send({ role: 'assistant', tool_calls: [{ index: 0, id: next.id, type: 'function', function: { name: next.tool.name, arguments: JSON.stringify(next.tool.args) } }] });
      send({}, 'tool_calls');
    } else {
      for (const piece of next.text.match(/[\s\S]{1,12}/g) ?? []) { if (res.destroyed) return; send({ content: piece }); if (next.delay) await new Promise(r => setTimeout(r, next.delay)); }
      send({}, 'stop');
    }
    res.end('data: [DONE]\n\n');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseURL = `http://127.0.0.1:${server.address().port}/v1`;
  const config = {
    $schema: 'https://opencode.ai/config.json', model: 'mock/free',
    permission: { bash: 'ask', edit: 'ask', question: 'allow' },
    provider: { mock: { npm: '@ai-sdk/openai-compatible', name: 'Mock', options: { baseURL, apiKey: 'mock' }, models: {
      free: { name: 'Mock Free', tool_call: true, modalities: { input: ['text', 'image'], output: ['text'] }, cost: { input: 0, output: 0 }, limit: { context: 100000, output: 4000 } },
      paid: { name: 'Mock Paid', tool_call: true, cost: { input: 1, output: 2 }, limit: { context: 100000, output: 4000 } }
    } } }
  };
  return { baseURL, config, requests, close: () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }) };
}
