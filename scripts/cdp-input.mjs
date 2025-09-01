const [port, action, value='', modifiersText='0'] = process.argv.slice(2);
const targets=await fetch(`http://127.0.0.1:${port}/json`).then(r=>r.json());
const target=targets.find(item=>item.type==='iframe'&&String(item.url).startsWith('vscode-webview://'));
if(!target?.webSocketDebuggerUrl)throw new Error('VS Code Webview CDP target not found');
const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
let next=1;const call=(method,params={})=>new Promise((resolve,reject)=>{const id=next++;const timer=setTimeout(()=>reject(new Error(`${method} timed out`)),10000);const listener=event=>{const message=JSON.parse(String(event.data));if(message.id===id){clearTimeout(timer);socket.removeEventListener('message',listener);message.error?reject(new Error(JSON.stringify(message.error))):resolve(message.result);}};socket.addEventListener('message',listener);socket.send(JSON.stringify({id,method,params}));});
await call('Runtime.evaluate',{expression:"document.querySelector('#active-frame').contentDocument.querySelector('#prompt').focus()"});
if(action==='text')await call('Input.insertText',{text:value});
else if(action==='key'){const modifiers=Number(modifiersText);await call('Input.dispatchKeyEvent',{type:'keyDown',key:value,code:value,modifiers});await call('Input.dispatchKeyEvent',{type:'keyUp',key:value,code:value,modifiers});}
else throw new Error('action must be text or key');
socket.close();console.log('ok');
