import { demoWedding, uid } from '../lib/defaults';
import { templateKey } from './registry';
import { listAssets } from '../assets/registry';
import { templates as source } from './store';
import type { SourceData } from './bind';
const templateAsset = (id: string, path: string) => listAssets().find(a => a.sourceUrl.includes(`/tpl/${id}/${path}.webp`))?.localUrl || '';

/** Source demo values are used only for preview, never for a created wedding. Mẫu phải nạp xong trước (useReferenceTemplate). */
export function referenceDemo(id: string) {
  const w = demoWedding(templateKey(id));
  const fields = ((source as unknown as Record<string, { preview: Record<string, string> }>)[id]?.preview || {});
  const val = (key: string, fallback = '') => fields[key] || fallback;
  // Object dữ liệu demo thật của trang nguồn (bộ sinh trích từ payload); cách hiển thị (tên gọi, buổi…) do bind.ts suy ra.
  const data = ((source as unknown as Record<string, { data?: SourceData & { rsvpDeadline?: string } }>)[id]?.data || {}) as SourceData & { rsvpDeadline?: string };
  for (const side of ['groom', 'bride'] as const) {
    const person = w[side], d = data[side] || {};
    person.name = d.shortName || (side === 'groom' ? 'Văn Hoàng' : 'Thị Lan');
    person.fullName = d.fullName || (side === 'groom' ? 'Nguyễn Văn Hoàng' : 'Trần Thị Lan');
    person.father = d.father ?? '';
    person.mother = d.mother ?? '';
    person.address = d.address ?? '';
    person.role = d.role ?? '';
    person.bio = '';
    person.photo = templateAsset(id, `demo/${side === 'groom' ? 'chu-re' : 'co-dau'}`);
  }
  const mainEvent = (data.events || []).find(e => (e as { main?: boolean }).main) || data.events?.[data.events.length - 1];
  w.mainDate = mainEvent?.date || '2026-12-12'; w.mainTime = mainEvent?.time || '18:00';
  if (data.rsvpDeadline) w.rsvp.deadline = data.rsvpDeadline;
  const generatedTemplate = (source as unknown as Record<string, { shellCover?: string }>)[id];
  const byPath = (path: string) => { if (!path) return ''; const pathname = path.replace(/\?.*$/, ''); return listAssets().find(a => { try { return new URL(a.sourceUrl).pathname === pathname; } catch { return false; } })?.localUrl || ''; };
  // Ảnh bìa demo: ảnh riêng của mẫu, nếu không có thì đúng ảnh chung mà khung nguồn dùng.
  w.cover = templateAsset(id, 'demo/bia') || byPath(generatedTemplate?.shellCover || '');
  // Mọi ảnh demo nguồn (chung /demo/shared/… và riêng /tpl/<id>/demo/…) theo đúng tên tệp, chỉ dùng cho bản xem mẫu.
  const demoImages: Record<string, string> = {};
  for (const a of listAssets()) {
    if (a.replacementFor) continue;
    let pathname = ''; try { pathname = new URL(a.sourceUrl).pathname; } catch { continue; }
    if (pathname.startsWith('/demo/')) demoImages[pathname.slice(6)] = a.localUrl;
    else if (pathname.startsWith(`/tpl/${id}/demo/`)) demoImages[pathname.slice(`/tpl/${id}/demo/`.length)] = a.localUrl;
  }
  (w as typeof w & { demoImages?: Record<string, string> }).demoImages = demoImages;
  w.gallery = Array.from({ length: 8 }, (_, i) => templateAsset(id, `demo/album-0${i + 1}`)).filter(Boolean);
  w.inviteText = data.invitationText || val('invitationText', 'Trân trọng kính mời bạn đến chung vui cùng gia đình chúng tôi trong ngày trọng đại.');
  w.thanks = data.footerText || val('footerText', 'Sự hiện diện của bạn là niềm vinh hạnh của gia đình chúng tôi');
  const strings=(node:unknown):string[]=>typeof node==='string'?[node]:node&&typeof node==='object'&&'c' in node?(node as {c:unknown[]}).c.flatMap(strings):[];
  const layout=(source as unknown as Record<string,{layout?:{node?:unknown}[]}>)[id]?.layout||[];
  const observedQuote=layout.flatMap(item=>strings(item.node)).find(text=>/^Như sen nở|^Yêu nhau không phải/.test(text.trim()));
  w.quote = observedQuote || data.quote || val('quote', w.quote);
  // Giữ đúng chỉ số theo khóa nguồn (ev:eN → events[N-1]) để phần nội dung nguồn gắn đúng mục; số mục = chỉ số lớn nhất nguồn dùng.
  const maxIndex = (prefix: string, fallback: number) => Math.max(0, ...Object.keys(fields).map(k => k.match(new RegExp(`^${prefix}(\\d+)\\.`))?.[1]).filter(Boolean).map(Number)) || fallback;
  w.events = Array.from({ length: maxIndex('ev:e', 3) }, (_, i) => i + 1).map(n => { const e = data.events?.[n - 1] || {}; return { id: uid(), title: e.title || '', side: n === 1 ? 'bride' as const : n === 2 ? 'groom' as const : 'both' as const, date: e.date || w.mainDate, time: e.time || '', venue: e.venue || '', hall: '', address: e.address || '', mapQuery: [e.venue, e.address].filter(Boolean).join(', ') }; });
  w.story = Array.from({ length: maxIndex('story:s', 0) }, (_, i) => i + 1).map(n => { const s = data.story?.[n - 1] || {}; return { id: uid(), date: s.year || '', title: s.title || '', text: s.text || '', photo: '' }; });
  w.schedule = Array.from({ length: maxIndex('program:p', 0) }, (_, i) => i + 1).map(n => { const s = data.program?.[n - 1] || {}; return { id: uid(), time: s.time || val(`program:p${n}.time`), title: s.title || val(`program:p${n}.title`), desc: s.text || val(`program:p${n}.text`) }; });
  // Dữ liệu demo nguồn để trống lịch trình/ghi chú trang phục; mẫu nguồn khi đó hiện nội dung mặc định (đã quan sát).
  w.dressCode.text = data.dressCode?.note || val('dressCode.note');
  // Bản xem mẫu hiện cả phần quà mừng của nguồn (ô QR mẫu), không có số tài khoản giả.
  w.sections.gift = true;
  return w;
}
