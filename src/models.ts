export interface AvailableModel {
  id: string; providerId: string; providerName: string; modelId: string; displayName: string;
  /** Zero input and output price in OpenCode's data. Provider limits may still apply. */
  free: boolean;
  /** Required for reading and editing files. Undefined when OpenCode does not say. */
  tools?: boolean;
  images?: boolean; contextLength?: number;
}
export interface ModelMapping { models: AvailableModel[]; providerIds: string[]; connectedIds: string[]; excluded: string[]; }
export type SlashCommand = { type: 'models' } | { type: 'model' } | { type: 'selectModel'; id: string };

export function parseSlashCommand(text: string): SlashCommand | undefined {
  const value = text.trim();
  if (value === '/models') return { type: 'models' };
  if (value === '/model') return { type: 'model' };
  const id = /^\/model\s+(\S+)$/.exec(value)?.[1];
  return id ? { type: 'selectModel', id } : undefined;
}

type RawModel = { id?: unknown; name?: unknown; status?: unknown; cost?: { input?: unknown; output?: unknown }; limit?: { context?: unknown }; capabilities?: { toolcall?: unknown; input?: { image?: unknown } } };
type RawProvider = { id?: unknown; name?: unknown; models?: unknown };
const flag = (value: unknown): boolean | undefined => typeof value === 'boolean' ? value : undefined;

export function mapModelsDetailed(payload: unknown): ModelMapping {
  if (!payload || typeof payload !== 'object') throw new Error('OpenCode returned invalid provider data: expected object');
  const root = payload as { all?: unknown; connected?: unknown };
  if (!Array.isArray(root.all)) throw new Error('OpenCode returned invalid provider data: missing providers array');
  if (root.connected !== undefined && !Array.isArray(root.connected)) throw new Error('OpenCode returned invalid provider data: connected must be an array');
  const connectedIds = (root.connected ?? []).filter((id): id is string => typeof id === 'string');
  const mapping: ModelMapping = { models: [], providerIds: [], connectedIds, excluded: [] };

  for (const provider of root.all as RawProvider[]) {
    if (typeof provider?.id !== 'string') { mapping.excluded.push('provider missing id'); continue; }
    mapping.providerIds.push(provider.id);
    if (!provider.models || typeof provider.models !== 'object' || Array.isArray(provider.models)) { mapping.excluded.push(`${provider.id}: models missing or not object`); continue; }
    if (root.connected && !connectedIds.includes(provider.id)) { mapping.excluded.push(`${provider.id}: not connected`); continue; }
    for (const model of Object.values(provider.models as Record<string, RawModel>)) {
      if (typeof model?.id !== 'string') { mapping.excluded.push(`${provider.id}: model missing id`); continue; }
      const id = `${provider.id}/${model.id}`;
      if (model.status === 'deprecated') { mapping.excluded.push(`${id}: deprecated`); continue; }
      mapping.models.push({
        id, providerId: provider.id, providerName: typeof provider.name === 'string' ? provider.name : provider.id,
        modelId: model.id, displayName: typeof model.name === 'string' ? model.name : model.id,
        free: model.cost?.input === 0 && model.cost.output === 0,
        tools: flag(model.capabilities?.toolcall), images: flag(model.capabilities?.input?.image),
        contextLength: typeof model.limit?.context === 'number' && model.limit.context > 0 ? model.limit.context : undefined
      });
    }
  }
  mapping.models.sort((a, b) => a.id.localeCompare(b.id));
  return mapping;
}
export function mapModels(payload: unknown): AvailableModel[] { return mapModelsDetailed(payload).models; }
