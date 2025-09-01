export async function consumeSse(body: ReadableStream<Uint8Array>, signal: AbortSignal, onData: (value: unknown) => void): Promise<void> {
  const reader = body.getReader(); const decoder = new TextDecoder(); let buffer = '';
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read(); if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const data = frame.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
        if (data) { try { onData(JSON.parse(data)); } catch { /* ignore malformed/heartbeat frames */ } }
      }
    }
  } finally { reader.releaseLock(); }
}
