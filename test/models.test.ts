import { describe, expect, it } from 'vitest';
import { mapModels, mapModelsDetailed, parseSlashCommand } from '../src/models.js';

describe('model commands', () => {
  it('intercepts only exact supported slash commands', () => {
    expect(parseSlashCommand('/models')).toEqual({ type: 'models' });
    expect(parseSlashCommand('/model')).toEqual({ type: 'model' });
    expect(parseSlashCommand('/model opencode/test')).toEqual({ type: 'selectModel', id: 'opencode/test' });
    expect(parseSlashCommand('اشرحلي /models')).toBeUndefined();
    expect(parseSlashCommand('/models please')).toBeUndefined();
  });
  it('maps connected models with price and capabilities', () => {
    const result = mapModels({ connected: ['opencode'], all: [
      { id: 'opencode', name: 'OpenCode', models: { free: { id: 'free', name: 'Free model', status: 'active', cost: { input: 0, output: 0 }, limit: { context: 1000 }, capabilities: { toolcall: true, input: { image: false } } } } },
      { id: 'offline', models: { x: { id: 'x' } } }
    ] });
    expect(result).toEqual([{ id: 'opencode/free', providerId: 'opencode', providerName: 'OpenCode', modelId: 'free', displayName: 'Free model', free: true, tools: true, images: false, contextLength: 1000 }]);
  });
  it('never calls a model free when the price is unknown or partly paid', () => {
    const models = mapModels({ all: [{ id: 'a', models: { unknown: { id: 'unknown' }, half: { id: 'half', cost: { input: 0, output: 2 } } } }] });
    expect(models.map(m => m.free)).toEqual([false, false]);
  });
  it('rejects invalid provider payloads', () => {
    expect(() => mapModels({ connected: [] })).toThrow('invalid provider data');
    expect(() => mapModels({ all: [], connected: {} })).toThrow('connected must be an array');
  });
  it('keeps models when optional connected and status fields are absent', () => { expect(mapModels({ all: [{ id: 'local', models: { one: { id: 'one', name: 'One' } } }] }).map(x => x.id)).toEqual(['local/one']); });
  it('maps multiple connected providers', () => { expect(mapModels({ connected: ['a', 'b'], all: [{ id: 'a', models: { one: { id: 'one' } } }, { id: 'b', models: { two: { id: 'two' } } }] }).map(x => x.id)).toEqual(['a/one', 'b/two']); });
  it('excludes only clearly deprecated models', () => { expect(mapModels({ connected: ['a'], all: [{ id: 'a', models: { one: { id: 'one' }, old: { id: 'old', status: 'deprecated' } } }] }).map(x => x.id)).toEqual(['a/one']); });
  it('reports why connected filtering produced an empty result', () => { const mapped = mapModelsDetailed({ connected: [], all: [{ id: 'a', models: { one: { id: 'one' } } }] }); expect(mapped.models).toEqual([]); expect(mapped.excluded).toContain('a: not connected'); });
  it('rejects malformed models shapes with diagnostics', () => { const mapped = mapModelsDetailed({ connected: ['a'], all: [{ id: 'a', models: [] }] }); expect(mapped.models).toEqual([]); expect(mapped.excluded[0]).toContain('models missing'); });
});
