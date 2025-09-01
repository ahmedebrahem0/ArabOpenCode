const port = process.argv[2];
const expression = Buffer.from(process.argv[3] ?? '', 'base64').toString('utf8');
if (!port || !expression) throw new Error('Usage: node scripts/cdp-eval.mjs <port> <base64-expression>');
const targets = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json());
const target = targets.find(item => item.type === 'iframe' && String(item.url).startsWith('vscode-webview://'));
if (!target?.webSocketDebuggerUrl) throw new Error('VS Code Webview CDP target not found');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
const id = 1;
const result = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('CDP evaluation timed out')), Number(process.argv[4] ?? 10_000));
  socket.addEventListener('message', event => { const value=JSON.parse(String(event.data)); if(value.id===id){clearTimeout(timer);resolve(value);} });
  socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
});
socket.close();
if (result.error || result.result?.exceptionDetails) { console.error(JSON.stringify(result)); process.exitCode=1; }
else console.log(JSON.stringify(result.result?.result?.value, null, 2));
