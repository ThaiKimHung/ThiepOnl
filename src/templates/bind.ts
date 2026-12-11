import { viTime } from '../lib/date';
import type { WeddingData } from '../lib/types';

/*
 * Gắn dữ liệu thiệp vào chữ của DOM nguồn theo đúng cách trình bày của nguồn.
 * Trang nguồn dựng từ một object dữ liệu demo (trích trong bộ sinh, `data`). Với mỗi phần tử data-edit,
 * tìm phép biến đổi f sao cho f(dữ liệu demo) xuất hiện trong chữ nguồn (vd giá trị gốc, tên gọi = từ cuối,
 * buổi SÁNG/TRƯA/CHIỀU/TỐI suy từ giờ, "địa điểm · địa chỉ"), rồi thay đoạn đó bằng f(dữ liệu thiệp).
 * Ngày tháng không xử lý ở đây (đã có luật riêng giữ dấu phân cách của nguồn).
 */
export interface SourcePerson { shortName?: string; fullName?: string; role?: string; father?: string; mother?: string; address?: string }
export interface SourceEvent { title?: string; date?: string; time?: string; venue?: string; address?: string; main?: boolean }
export interface SourceData {
  groom?: SourcePerson; bride?: SourcePerson; events?: SourceEvent[];
  story?: { year?: string; title?: string; text?: string }[];
  program?: { time?: string; title?: string; text?: string }[];
  invitationText?: string; footerText?: string; quote?: string; dressCode?: { note?: string }; rsvpDeadline?: string;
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
/** Giờ 12 tiếng như dong-co: "18:00" → "06:00 PM". */
export const time12 = (time: string) => { const t = (time || '').match(/^(\d{1,2}):(\d{2})/); if (!t) return ''; const h = Number(t[1]); return `${String(h % 12 || 12).padStart(2, '0')}:${t[2]} ${h < 12 ? 'AM' : 'PM'}`; };

// ───────────── Sự kiện: khoá ev:eN của nguồn ↔ sự kiện của thiệp ─────────────
/** Chỉ số (1-based) sự kiện chính của thiệp: sự kiện trùng ngày giờ cưới (ưu tiên đúng vị trí `prefer`), nếu không có thì sự kiện cuối. */
export function mainEventIndex(w: WeddingData, prefer = 0): number {
  const isMain = (e?: { date: string; time: string }) => !!e && e.date === w.mainDate && e.time === w.mainTime;
  if (isMain(w.events[prefer - 1])) return prefer;
  const i = w.events.findIndex(isMain);
  return i >= 0 ? i + 1 : w.events.length;
}
export const sourceMainIndex = (src?: SourceData) => (src?.events || []).findIndex((e) => e.main) + 1;
/**
 * Chỉ số sự kiện của thiệp ứng với sự kiện thứ n của dữ liệu demo nguồn: sự kiện chính ↔ sự kiện chính,
 * các sự kiện còn lại ghép lần lượt theo thứ tự; thiệp ít sự kiện hơn thì dùng sự kiện chính. Không có sự kiện → n.
 */
export function eventIndex(w: WeddingData, src: SourceData | undefined, n: number): number {
  const total = w.events.length;
  if (!total) return n;
  const srcMain = sourceMainIndex(src);
  if (!srcMain) return Math.min(n, total);
  const main = mainEventIndex(w, srcMain);
  if (n === srcMain) return main;
  const k = (src!.events || []).map((_, i) => i + 1).filter((i) => i !== srcMain).indexOf(n);
  if (k < 0) return n <= total ? n : main;
  return w.events.map((_, i) => i + 1).filter((i) => i !== main)[k] ?? main;
}

// ───────────── Ngày tháng viết cứng trong chữ nguồn ─────────────
const EN_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export function dateBits(iso: string) {
  const d = /^\d{4}-\d{2}-\d{2}/.test(iso || '') ? new Date(`${iso.slice(0, 10)}T12:00:00`) : null;
  if (!d || Number.isNaN(d.getTime())) return { day: '', month: '', year: '', weekday: '', weekdayEn: '' };
  return { day: String(d.getDate()).padStart(2, '0'), month: String(d.getMonth() + 1).padStart(2, '0'), year: String(d.getFullYear()), weekday: WEEKDAYS[d.getDay()], weekdayEn: EN_DAYS[d.getDay()] };
}
const sameCase = (sample: string, value: string) => (sample === sample.toLocaleUpperCase('vi') ? value.toLocaleUpperCase('vi') : value);
/*
 * Không dùng lookbehind (?<!…) trong regex: Safari trước 16.4 báo lỗi cú pháp ngay khi nạp tệp, cả thiệp trắng trang.
 * Thay vào đó mỗi luật khớp tại đúng vị trí (cờ y) và tự kiểm ký tự đứng trước.
 */
type Bits = ReturnType<typeof dateBits>;
type DateRule = [re: RegExp, notAfter: RegExp | null, to: (m: RegExpExecArray, d: Bits) => string];
const SEP = '(\\s*[.·—/-]\\s*)';
/** Ngày demo nguồn là 12/12/2026 (Thứ Bảy). Một lượt thay duy nhất để giá trị vừa chèn không bị thay lần nữa. */
const DEMO_DATE: DateRule[] = [
  [/2026(\.\s*)12(\.\s*)12 SAT/iy, null, (m, d) => `${d.year}${m[1]}${d.month}${m[2]}${d.day} ${d.weekdayEn}`],
  [new RegExp(`12${SEP}12${SEP}(2026|26)(?!\\d)`, 'iy'), /[\d:]/, (m, d) => `${d.day}${m[1]}${d.month}${m[2]}${m[3].length === 2 ? d.year.slice(2) : d.year}`],
  [/12(\s+tháng\s+)12(?!\d)/iy, /\d/, (m, d) => `${d.day}${m[1]}${d.month}`],
  // "12 · 2026": tháng và năm (thẻ ngày hy-su-vintage).
  [new RegExp(`12${SEP}2026(?!\\d)`, 'iy'), /[\d:.]/, (m, d) => `${d.month}${m[1]}${d.year}`],
  [new RegExp(`12${SEP}12(?![\\d:])`, 'iy'), /[\d:.]/, (m, d) => `${d.day}${m[1]}${d.month}`],
  [/(tháng\s*)12(?!\d)/iy, null, (m, d) => `${m[1]}${d.month}`],
  [/2026/y, null, (_, d) => d.year],
  [/thứ bảy/iy, null, (m, d) => sameCase(m[0], d.weekday)],
  [/SAT(?![A-Za-z])/y, /[A-Za-z]/, (_, d) => d.weekdayEn],
];
export function replaceDemoDates(text: string, iso: string): string {
  const bits = dateBits(iso);
  let out = '', i = 0;
  scan: while (i < text.length) {
    for (const [re, notAfter, to] of DEMO_DATE) {
      if (i > 0 && notAfter?.test(text[i - 1])) continue;
      re.lastIndex = i;
      const m = re.exec(text);
      if (m) { out += to(m, bits); i += m[0].length; continue scan; }
    }
    out += text[i++];
  }
  return out;
}
/** Hạn phản hồi viết cứng trong chữ nguồn ("TRƯỚC 01.12", "01.12.2026"). */
const DEMO_DEADLINE = '(^|[^\\d.])01(\\s*[./]\\s*)12(?:(\\s*[./]\\s*)2026)?(?!\\d)';
export const hasDemoDeadline = (text: string) => new RegExp(DEMO_DEADLINE).test(text);
export function replaceDemoDeadline(text: string, iso: string): string {
  const { day, month, year } = dateBits(iso);
  // Không đặt hạn: bỏ cả cụm "trước <ngày>".
  if (!day) return text.replace(new RegExp(`\\s*(?:trước)?${DEMO_DEADLINE}`, 'gi'), (_, lead: string) => lead.trim());
  return text.replace(new RegExp(DEMO_DEADLINE, 'g'), (_, lead: string, a: string, b?: string) => `${lead}${day}${a}${month}${b ? `${b}${year}` : ''}`);
}

// ───────────── "Tên cô dâu trước" ─────────────
/*
 * Đổi thứ tự chỉ áp cho chỗ hai tên đi cùng nhau (tiêu đề, bìa). Tên nằm trong khối riêng của một người
 * (nhãn Chú rể/Cô dâu, vai vế, cha mẹ) phải đúng người đó, nếu không sẽ hiện tên cô dâu cạnh cha mẹ chú rể.
 */
type Tree = { a: Record<string, string>; c: (Tree | string)[] };
const SHORT = /^(groom|bride)\.shortName$/;
const OWN_LABEL = /chú rể|cô dâu|nhà trai|nhà gái|trưởng|út /i;
const treeText = (n: Tree | string): string => (typeof n === 'string' ? n : n.c.map(treeText).join(' '));
const treeKeys = (n: Tree | string, out: string[] = []): string[] => {
  if (typeof n === 'string') return out;
  if (n.a['data-edit']) out.push(n.a['data-edit']);
  n.c.forEach((c) => treeKeys(c, out));
  return out;
};
/** Đánh dấu `data-ref-own` lên các phần tử tên thuộc khối riêng của một người. */
export function markOwnNames(root: Tree, path: Tree[] = []) {
  if (SHORT.test(root.a['data-edit'] || '')) {
    for (let i = path.length - 1; i >= 0; i--) {
      const keys = treeKeys(path[i]);
      if (keys.includes('groom.shortName') && keys.includes('bride.shortName')) break;
      if (keys.some((k) => /^(groom|bride)\.(?!shortName)/.test(k)) || OWN_LABEL.test(treeText(path[i]))) { root.a['data-ref-own'] = ''; break; }
    }
  }
  for (const c of root.c) if (typeof c !== 'string') markOwnNames(c, [...path, root]);
}
/** Phần tử tên đã đánh dấu: điền đúng tên người đó (bỏ qua việc đổi thứ tự). */
export function ownNameNode<T extends { t: string; a: Record<string, string>; c: (T | string)[] }>(node: T, w: WeddingData, mode: string): T {
  const side = node.a['data-edit']?.match(SHORT)?.[1] as 'groom' | 'bride' | undefined;
  if (!side) return node;
  const name = w[side].name || '';
  const fill = (n: T): T => ({ ...n, c: n.c.map((c) => {
    if (typeof c !== 'string') return c.t === '#raw' ? ({ ...c, c: [mode === 'live' ? name : lastWord(name)] } as T) : fill(c);
    if (!c.trim()) return c;
    // Bản xem trước giữ cách viết của nguồn: "Hoàng" (một từ) là tên gọi.
    return { t: '#raw', a: {}, c: [mode === 'live' || c.trim().includes(' ') ? name : lastWord(name)] } as unknown as T;
  }) });
  const a = { ...node.a };
  delete a['data-ref-own'];
  return fill({ ...node, a });
}

// ───────────── Chữ demo không gắn data-edit ─────────────
const escapeRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cityOf = (address: string) => address.split(',').pop()?.trim() || '';
const SEPS = [' · ', ', ', ' – ', ' - ', ' • '];
/**
 * Tên demo trong chữ không gắn khoá (alt, aria-label, vòng chữ đĩa than, chữ in hoa viết sẵn).
 * Chỉ nhận các cụm đủ rõ là tên để không đụng chữ thường ("hoàng hôn"). Trả undefined nếu không có.
 */
export function bindDemoNames(text: string, names: { groom: string; bride: string }, given: (name: string) => string): string | undefined {
  // Vòng chữ quanh đĩa than (hong-phan): ("♥ Our Love Song ♥ " + tên + " ").repeat(2).slice(0, 64) như nguồn.
  if (text.startsWith('♥ Our Love Song ♥ ')) return `♥ Our Love Song ♥ ${names.groom} & ${names.bride} `.repeat(2).slice(0, 64);
  const g = given(names.groom), b = given(names.bride);
  const map: Record<string, string> = {
    'Văn Hoàng & Thị Lan': `${names.groom} & ${names.bride}`, 'Văn Hoàng và Thị Lan': `${names.groom} và ${names.bride}`,
    'Thị Lan': names.bride, 'Văn Hoàng': names.groom,
    'Hoàng & Lan': `${g} & ${b}`, 'Hoàng và Lan': `${g} và ${b}`, 'HOÀNG & LAN': `${g} & ${b}`.toLocaleUpperCase('vi'),
    'Chú rể Hoàng': `Chú rể ${g}`, 'Cô dâu Lan': `Cô dâu ${b}`,
  };
  const re = new RegExp(Object.keys(map).map(escapeRe).join('|'), 'g');
  return re.test(text) ? text.replace(re, (m) => map[m]) : undefined;
}
/**
 * Chữ không gắn data-edit nhưng là dữ liệu demo của một sự kiện: dòng "địa điểm · địa chỉ" (hy-su-vintage),
 * địa điểm (chữ trong bản đồ SVG), và khi nằm trong thẻ của một sự kiện (`branch`) thì cả tên lễ, giờ.
 * `branch`: sự kiện nguồn `src` đang hiển thị dữ liệu của sự kiện thứ `user` trên thiệp.
 */
export function bindDemoEvent(text: string, src: SourceData | undefined, w: WeddingData, branch?: EventBranch): string | undefined {
  const events = src?.events;
  if (!events?.length) return undefined;
  const norm = text.replace(/\s+/g, ' ').trim();
  const lead = text.match(/^\s*/)![0], trail = text.match(/\s*$/)![0];
  const done = (v: string) => lead + v + trail;
  const mine = (n: number) => w.events[(branch?.src === n ? branch.user : eventIndex(w, src, n)) - 1];
  let best: { from: string; to: string } | null = null;
  events.forEach((e, i) => {
    if (!e.venue) return;
    const u = mine(i + 1);
    const candidates = [{ from: e.venue, to: u?.venue || '' }];
    if (e.address) for (const sep of SEPS) candidates.push({ from: `${e.venue}${sep}${e.address}`, to: [u?.venue, u?.address].filter(Boolean).join(sep) });
    for (const c of candidates) if (norm.includes(c.from) && (!best || c.from.length > best.from.length)) best = c;
  });
  if (best) { const { from, to } = best as { from: string; to: string }; return done(norm.replace(from, () => to)); }
  // Thành phố của tiệc chính viết cứng, in hoa (bìa hy-su-vintage "HÀ NỘI · "): theo địa chỉ tiệc chính, không có thì bỏ.
  const srcMain = sourceMainIndex(src);
  const city = cityOf(events[srcMain - 1]?.address || '').toLocaleUpperCase('vi');
  if (city && norm === `${city} ·`) {
    const own = cityOf(mine(srcMain)?.address || '').toLocaleUpperCase('vi');
    return own ? `${lead}${own} · ` : '';
  }
  const e = branch && events[branch.src - 1], u = branch && w.events[branch.user - 1];
  if (!e || !u) return undefined;
  if (e.title && norm === e.title) return done(u.title);
  if (e.title && norm === e.title.toLocaleUpperCase('vi')) return done(u.title.toLocaleUpperCase('vi'));
  if (e.time && norm === e.time) return done(u.time);
  return undefined;
}
/** Thay tên lễ demo trong nhãn trợ năng ("Chỉ đường Lễ vu quy"). */
export function bindEventLabel(label: string, src: SourceData | undefined, w: WeddingData, branch?: EventBranch): string {
  const e = branch && src?.events?.[branch.src - 1], u = branch && w.events[branch.user - 1];
  if (e?.title && u && label.includes(e.title)) return label.replace(e.title, () => u.title);
  return bindDemoEvent(label, src, w, branch) ?? label;
}

/** Mẫu nguồn nào cũng tự ghi "Ông"/"Bà" trước tên cha mẹ; ô nhập lại gợi ý "Ông …" nên bỏ phần trùng ("Ông Ông Nguyễn…"). */
export const plainParent = (name: string) => (name || '').replace(/^\s*(ông|bà)[\s:.]+(?=\S)/i, '');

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
      return { shortName: names[side], given: givenOnly ? lastWord(names[side]) : names[side], fullName: p.fullName || p.name, role: p.role, father: plainParent(p.father), mother: plainParent(p.mother), address: p.address };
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
      base.push(v => (get(v, 'time') ? viTime(get(v, 'time')) : ''));
      base.push(v => time12(get(v, 'time')));
      // "18h00 · Thứ Bảy": giờ + thứ của ngày sự kiện.
      base.push(v => [hourLabel(get(v, 'time')), weekdayOf(get(v, 'date'))].filter(Boolean).join(' · '));
    }
    if (key.startsWith('ev:e') && (field === 'venue' || field === 'address'))
      for (const sep of SEPS) base.push(v => { const a = get(v, 'venue'), b = get(v, 'address'); return a ? [a, b].filter(Boolean).join(sep) : ''; });
  } else base.push(scalar);
  // Một số mẫu viết hoa sẵn trong chữ (không qua CSS).
  return [...base, ...base.map(f => (v: View) => f(v).toLocaleUpperCase('vi'))];
}

/** Sự kiện nguồn thứ `src` đang hiển thị dữ liệu sự kiện thứ `user` của thiệp. */
export interface EventBranch { src: number; user: number }
/**
 * Như bindText cho phần tử gắn sự kiện: thay luôn ngày/thứ viết cứng trong cùng đoạn ("08:00 · 12.12.2026")
 * và tên lễ đứng đầu ("Tiệc cưới · 18:00 · 12.12.2026"). `src` trả dữ liệu demo của đúng sự kiện nguồn.
 */
export function bindEventText(key: string, text: string, src: View, user: View, iso: string): string | undefined {
  let rest = replaceDemoDates(text, iso), head = '';
  const from = src(key), to = user(key);
  const title = typeof from === 'object' ? from.title : '';
  if (!key.endsWith('.title') && title && rest.trim().startsWith(`${title} · `)) {
    const own = typeof to === 'object' ? to.title : '';
    head = own ? `${own} · ` : '';
    rest = rest.trim().slice(title.length + 3);
  }
  const bound = bindText(key, rest, src, user);
  return bound === undefined ? (head ? head + rest : undefined) : head + bound;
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
  const to = best.f(user);
  return lead + norm.trim().replace(best.from, () => to) + trail;
}
