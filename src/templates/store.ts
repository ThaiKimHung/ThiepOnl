import { useEffect, useReducer, useState } from 'react';
import { markOwnNames } from './bind';
import type { RefTemplate } from './shared/ReferenceHero';

/*
 * Dữ liệu từng mẫu tham chiếu (JSON + CSS) nạp riêng khi cần: khách chỉ tải mẫu của thiệp đang mở.
 * `templates` chỉ có mẫu đã nạp xong; nơi dựng thiệp phải chờ useReferenceTemplate / loadReferenceTemplate.
 */
const data = import.meta.glob<{ default: unknown }>('./generated/templates/*.json');
const styles = import.meta.glob<string>(['./generated/templates/*.css', '!./generated/templates/_base.css'], { query: '?url', import: 'default', eager: true });
const file = (id: string, ext: string) => `./generated/templates/${id}.${ext}`;

export const templates: Record<string, RefTemplate> = {};
export const hasReferenceHero = (id: string) => file(id, 'json') in data;

/**
 * CSS mẫu phải đứng TRƯỚC CSS của app: nhiều luật của app (băng chuyền ảnh, nút…) có cùng độ ưu tiên và cố ý đè lên mẫu.
 * import() CSS của Vite luôn chèn ở cuối <head> nên ở đây tự gắn thẻ <link>.
 */
function loadStyle(href: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.crossOrigin = ''; // khớp thẻ preload của máy chủ, không tải hai lần
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => { link.remove(); reject(new Error(`Không tải được ${href}`)); };
    document.head.insertBefore(link, document.head.querySelector('link[rel="stylesheet"], style'));
  });
}

const loading = new Map<string, Promise<void>>();
export function loadReferenceTemplate(id: string): Promise<void> {
  if (!hasReferenceHero(id) || templates[id]) return Promise.resolve();
  let job = loading.get(id);
  if (!job) {
    job = Promise.all([data[file(id, 'json')](), loadStyle(styles[file(id, 'css')])])
      .then(([m]) => {
        const t = m.default as RefTemplate;
        for (const root of [t.gate, t.hero, t.heroOpen, t.gateOpen, ...(t.layout || []).map((l) => l.node)]) if (root) markOwnNames(root);
        templates[id] = t;
      })
      .finally(() => loading.delete(id)); // lỗi mạng: lần gọi sau được thử lại
    loading.set(id, job);
  }
  return job;
}

export type TemplateState = 'ready' | 'loading' | 'error';
/** Nạp mẫu tham chiếu rồi dựng lại; id trống hoặc không có bản dựng thì 'ready' ngay. */
export function useReferenceTemplate(id: string): TemplateState {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [failed, setFailed] = useState('');
  const missing = !!id && hasReferenceHero(id) && !templates[id];
  useEffect(() => {
    if (!missing) return;
    let live = true;
    setFailed('');
    loadReferenceTemplate(id).then(() => live && refresh(), () => live && setFailed(id));
    return () => { live = false; };
  }, [id, missing]);
  return !missing ? 'ready' : failed === id ? 'error' : 'loading';
}
