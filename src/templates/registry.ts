import { lazy } from 'react';
import { catalog, listAssets } from '../assets/registry';
import { DEFAULT_ORDER } from '../lib/defaults';

const TemplateHost = lazy(() => import('./TemplateHost'));

const categories: Record<string, string> = { trad: 'Truyền thống', floral: 'Hoa & lãng mạn', modern: 'Hiện đại' };
export const templateKey = (id: string) => `invio:${id}`;
export const REFERENCE_TEMPLATES = catalog.templates.items.map(item => {
  const cover = listAssets().find(a => a.sourceUrl.includes(`/tpl/${item.id}/cover.webp`));
  return { ...item, categoryLabel: categories[item.category] || item.category, coverAssetId: cover?.id, coverUrl: cover?.localUrl || '', sections: [...DEFAULT_ORDER], render: TemplateHost };
});
export function getReferenceTemplate(id: string) {
  return REFERENCE_TEMPLATES.find(t => t.id === id.replace(/^invio:/, ''));
}
