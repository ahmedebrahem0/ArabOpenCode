import { describe, expect, it } from 'vitest';
import { consumeSse } from '../src/sse.js';
describe('SSE parser',()=>{it('handles split UTF-8 frames without changing Arabic',async()=>{const encoded=new TextEncoder().encode('data: {"type":"x","text":"مرحبا"}\n\n');const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(encoded.slice(0,17));c.enqueue(encoded.slice(17));c.close();}});const values:unknown[]=[];await consumeSse(stream,new AbortController().signal,v=>values.push(v));expect(values).toEqual([{type:'x',text:'مرحبا'}]);});});
