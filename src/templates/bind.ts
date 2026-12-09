import type { WeddingData } from '../lib/types';

/*
 * Gắn dữ liệu thiệp vào chữ của DOM nguồn theo đúng cách trình bày của nguồn.
 * Trang nguồn dựng từ một object dữ liệu demo (trích trong bộ sinh, `data`). Với mỗi phần tử data-edit,
 * tìm phép biến đổi f sao cho f(dữ liệu demo) xuất hiện trong chữ nguồn (vd giá trị gốc, tên gọi = từ cuối,
 * buổi SÁNG/TRƯA/CHIỀU/TỐI suy từ giờ, "địa điểm · địa chỉ"), rồi thay đoạn đó bằng f(dữ liệu thiệp).
 * Ngày tháng không xử lý ở đây (đã có luật riêng giữ dấu phân cách của nguồn).
 */
export interface SourcePerson { shortName?: string; fullName?: string; role?: string; father?: string; mother?: string; address?: string }
export interface SourceEvent { title?: string; date?: string; time?: string; venue?: string; address?: string }
export interface SourceData {
  groom?: SourcePerson; bride?: SourcePerson; events?: SourceEvent[];
  story?: { year?: string; title?: string; text?: string }[];
  program?: { time?: string; title?: string; text?: string }[];
  invitationText?: string; footerText?: string; quote?: string; dressCode?: { note?: string };
}

/** Một nguồn giá trị theo khoá data-edit (không gồm ngày). */
export type View = (key: string) => Record<string, string> | string | undefined;

const lastWord = (v: string) => v.trim().split(/\s+/).pop() || '';
/** Hàm buổi của nguồn (chunk 6636/8247): <11 SÁNG, <14 TRƯA, <18 CHIỀU, còn lại TỐI. */
export const periodOf = (time: string) => { if (!time) return ''; const h = Number(time.split(':')[0]); return h < 11 ? 'SÁNG' : h < 14 ? 'TRƯA' : h < 18 ? 'CHIỀU' : 'TỐI'; };

/** Buổi dạng chữ thường như nguồn bien-ngoc/…: "Buổi sáng". */
export const periodLabel = (time: string) => { const p = periodOf(time); return p ? `Buổi ${p.toLocaleLowerCase('vi')}` : ''; };
/** Giờ kiểu o-liu/nhung-hy/ky-vat: "18:00" → "18h00" (chunk 2076: e.replace(":", "h")). */
export const hourLabel = (time: string) => (time ? time.replace(':', 'h') : '');
const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
/** Thứ trong tuần của ngày ISO (chunk 9255: mảng P). */
export const weekdayOf = (iso: string) => { const d = /^\d{4}-\d{2}-\d{2}/.test(iso || '') ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null; return d && !Number.isNaN(d.getTime()) ? WEEKDAYS[d.getDay()] : ''; };

export function sourceView(d: SourceData): View {
  return (key) => {
    let m = key.match(/^(groom|bride)\.(\w+)$/);
    if (m) return (d[m[1] as 'groom' | 'bride'] || {}) as Record<string, string>;
    m = key.match(/^ev:e(\d+)\./); if (m) return (d.events?.[Number(m[1]) - 1] || {}) as Record<string, string>;
    m = key.match(/^story:s(\d+)\./); if (m) return (d.story?.[Number(m[1]) - 1] || {}) as Record<string, string>;
    m = key.match(/^program:p(\d+)\./); if (m) return (d.program?.[Number(m[1]) - 1] || {}) as Record<string, string>;
    if (key === 'invitationText') return d.invitationText;
    if (key === 'footerText') return d.footerText;
    if (key === 'quote') return d.quote;
    if (key === 'dressCode.note') return d.dressCode?.note;
    return undefined;
  };
}

/** givenOnly: bản xem mẫu rút tên về tên gọi như nguồn; thiệp thật giữ nguyên tên người dùng chọn hiển thị. */
export function weddingView(w: WeddingData, names: { groom: string; bride: string }, givenOnly = true): View {
  const eventAt = (n: number) => w.events[n - 1] ?? (w.events.length ? w.events[w.events.length - 1] : undefined);
  return (key): Record<string, string> | string | undefined => {
    let m = key.match(/^(groom|bride)\.(\w+)$/);
    if (m) {
      const side = m[1] as 'groom' | 'bride', p = w[side];
      return { shortName: names[side], given: givenOnly ? lastWord(names[side]) : names[side], fullName: p.fullName || p.name, role: p.role, father: p.father, mother: p.mother, address: p.address };
    }
    m = key.match(/^ev:e(\d+)\./);
    if (m) { const e = eventAt(Number(m[1])); return e ? { title: e.title, time: e.time, venue: e.venue, address: e.address, date: e.date } : {} as Record<string, string>; }
    m = key.match(/^story:s(\d+)\./);
    if (m) { const s = w.story[Number(m[1]) - 1]; return s ? { year: s.date, title: s.title, text: s.text } : {} as Record<string, string>; }
    m = key.match(/^program:p(\d+)\./);
    if (m) { const s = w.schedule[Number(m[1]) - 1]; return s ? { time: s.time, title: s.title, text: s.desc } : {} as Record<string, string>; }
    if (key === 'invitationText') return w.inviteText;
    if (key === 'footerText') return w.thanks;
    if (key === 'quote') return w.quote;
    if (key === 'dressCode.note') return w.dressCode.text;
    return undefined;
  };
}

type Fmt = (view: View) => string;
function candidates(key: string): Fmt[] {
  const field = key.includes('.') ? key.slice(key.lastIndexOf('.') + 1) : '';
  const get = (v: View, f: string) => { const o = v(key); return typeof o === 'object' && o ? (o[f] || '') : ''; };
  const scalar = (v: View) => { const o = v(key); return typeof o === 'string' ? o : ''; };
  const base: Fmt[] = [];
  if (/^(groom|bride|ev:e\d+|story:s\d+|program:p\d+)\./.test(key)) {
    base.push(v => get(v, field));
    if (field === 'shortName') base.push(v => get(v, 'given') || lastWord(get(v, field)));
    if (field === 'fullName') base.push(v => lastWord(get(v, field)));
    // Địa chỉ rút gọn về phần cuối (thành phố), vd "Ba Đình, Hà Nội" → "Hà Nội".
    if (field === 'address') base.push(v => get(v, field).split(',').slice(-1)[0]?.trim() || '');
    if (key.startsWith('ev:e') && field === 'time') {
      base.push(v => periodOf(get(v, 'time')));
      base.push(v => periodLabel(get(v, 'time')));
      base.push(v => hourLabel(get(v, 'time')));
      // "18h00 · Thứ Bảy": giờ + thứ của ngày sự kiện.
      base.push(v => [hourLabel(get(v, 'time')), weekdayOf(get(v, 'date'))].filter(Boolean).join(' · '));
    }
    if (key.startsWith('ev:e') && (field === 'venue' || field === 'address'))
      for (const sep of [' · ', ', ', ' – ', ' - ', ' • ']) base.push(v => { const a = get(v, 'venue'), b = get(v, 'address'); return a && b ? `${a}${sep}${b}` : ''; });
  } else base.push(scalar);
  // Một số mẫu viết hoa sẵn trong chữ (không qua CSS).
  return [...base, ...base.map(f => (v: View) => f(v).toLocaleUpperCase('vi'))];
}

/**
 * Dòng "địa điểm · địa chỉ" của sự kiện nhưng nguồn không gắn data-edit (hy-su-vintage dựng
 * `[venue, address].filter(Boolean).join(" · ")` trong chunk 532): nhận ra theo dữ liệu demo của từng sự kiện.
 */
export function bindEventLine(text: string, src: SourceData | undefined, user: View): string | undefined {
  const events = src?.events;
  if (!events?.length) return undefined;
  const norm = text.replace(/\s+/g, ' ');
  let best: { from: string; to: string } | null = null;
  events.forEach((e, i) => {
    if (!e.venue || !e.address) return;
    const o = user(`ev:e${i + 1}.venue`); const u = typeof o === 'object' && o ? o : {};
    for (const sep of [' · ', ', ', ' – ', ' - ', ' • ']) {
      const from = `${e.venue}${sep}${e.address}`;
      if (norm.includes(from) && (!best || from.length > best.from.length)) best = { from, to: [u.venue, u.address].filter(Boolean).join(sep) };
    }
  });
  if (!best) return undefined;
  const { from, to } = best as { from: string; to: string };
  const lead = text.match(/^\s*/)![0], trail = text.match(/\s*$/)![0];
  return lead + norm.trim().replace(from, to) + trail;
}

/** Trả về chữ đã gắn dữ liệu thiệp, hoặc undefined nếu không nhận ra cách trình bày của nguồn. */
export function bindText(key: string, text: string, src: View, user: View): string | undefined {
  if (!key || key.endsWith('.date')) return undefined;
  const norm = text.replace(/\s+/g, ' ');
  let best: { from: string; f: Fmt } | null = null;
  for (const f of candidates(key)) {
    const from = f(src).replace(/\s+/g, ' ').trim();
    if (from && norm.includes(from) && (!best || from.length > best.from.length)) best = { from, f };
  }
  if (!best) return undefined;
  const lead = text.match(/^\s*/)![0], trail = text.match(/\s*$/)![0];
  return lead + norm.trim().replace(best.from, best.f(user)) + trail;
}
