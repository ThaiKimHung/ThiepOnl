import generated from './reference.generated.json' with { type: 'json' };
import type { AssetRecord } from './types';

const assets = generated.assets as AssetRecord[];
const byId = new Map(assets.map((asset) => [asset.id, asset]));
export const catalog = generated.catalog;
export function resolveAsset(id: string): string {
  const asset = byId.get(id);
  if (!asset) throw new Error(`Không tìm thấy tài nguyên: ${id}`);
  return asset.localUrl;
}
export function listAssets(filter: { kind?: AssetRecord['kind']; role?: string } = {}): AssetRecord[] {
  return assets.filter((asset) => (!filter.kind || asset.kind === filter.kind) && (!filter.role || asset.role === filter.role));
}
