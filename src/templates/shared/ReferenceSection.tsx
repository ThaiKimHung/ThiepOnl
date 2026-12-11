import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useCard } from '../../card/ctx';
import { api } from '../../lib/api';
import {configureRsvpForm} from '../rsvp';
import { dotDate, mapsLink, monthGrid, parseISO, parts } from '../../lib/date';
import type { GiftAccount, Side as PersonSide, WeddingData, Wish } from '../../lib/types';
import type { CardMode } from '../../card/ctx';
import { templates, useReferenceRenderer, type RefNode, type RenderState } from './ReferenceHero';
import { bindDemoEvent, bindDemoNames, bindEventLabel, bindEventText, bindText, dateBits, eventIndex, hasDemoDeadline, hourLabel, mainEventIndex, replaceDemoDates, sourceMainIndex, sourceView, weddingView, type EventBranch, type SourceData, type View } from '../bind';
import { canChiYear, lunarText, solarToLunar } from '../../lib/lunar';
import { albumHook, albumPhotos } from './ReferenceAlbum';
import { albumVisible, isAlbumContainer, isAlbumSection, isDemo, isStorySlot, mapPhotoSlots } from './album';
import { rotationHook } from './rotation';
import { RefCountdown, isDashCountdown } from './ReferenceCountdown';

/*
 * Phần nội dung của mẫu tham chiếu: dựng đúng DOM/CSS nguồn rồi gắn dữ liệu thiệp thật.
 * Bước 1 `prepare` (thuần dữ liệu): ẩn phần đã tắt, gắn chữ theo data-edit, nhân/ẩn mục danh sách,
 * dựng lại lịch tháng, link bản đồ/lịch, đánh dấu ô QR và danh sách lời chúc.
 * Bước 2 dựng React: móc `hook` thay form, đếm ngược, tab quà, nút mở bảng trượt… bằng component có trạng thái.
 */

type Side = 'groom' | 'bride';
export type SheetKind = 'rsvp' | 'wishes' | 'gift';
type RenderFn = (node: RefNode | string, key: string, st: RenderState) => ReactNode;
/** Nút ảo gom nhiều phần tử anh em: dựng các con, không thêm thẻ. */
const GROUP = '#group';

// ───────────── Trạng thái dùng chung: lời chúc, bảng trượt ─────────────
interface RefInteractive {
  wishes: Wish[];
  added: Wish[];
  addWish: (wish: Wish) => void;
  sheet: SheetKind | null;
  openSheet: (kind: SheetKind) => void;
  closeSheet: () => void;
}
const RefCtx = createContext<RefInteractive | null>(null);

export function ReferenceProvider({ children }: { children: ReactNode }) {
  const { w, mode } = useCard();
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [added, setAdded] = useState<Wish[]>([]);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  useEffect(() => {
    if (mode !== 'live' || !w.wishes.enabled) return;
    let alive = true;
    api.wishes(w.slug).then((list) => alive && setWishes(list)).catch(() => {});
    return () => { alive = false; };
  }, [mode, w.slug, w.wishes.enabled]);
  const value = useMemo<RefInteractive>(() => ({
    wishes, added, sheet,
    addWish: (wish) => setAdded((l) => [wish, ...l]),
    openSheet: setSheet,
    closeSheet: () => setSheet(null),
  }), [wishes, added, sheet]);
  return <RefCtx.Provider value={value}>{children}</RefCtx.Provider>;
}
const useRef_ = () => useContext(RefCtx);
export const useReferenceInteractive = useRef_;

// ───────────── Tiện ích cây nút ─────────────
const isEl = (n: RefNode | string): n is RefNode => typeof n !== 'string';
const classes = (n: RefNode) => (n.a.class || '').split(/\s+/).filter(Boolean);
const hasClass = (n: RefNode, c: string) => classes(n).includes(c);
const textOf = (n: RefNode | string): string => (typeof n === 'string' ? n : n.c.map(textOf).join(' '));
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const raw = (v: string): RefNode => ({ t: '#raw', a: {}, c: [v] });
const LIST_RE = /^(ev:e|story:s|program:p)(\d+)\./;
const giftHas = (a?: GiftAccount) => !!a && !!(a.qrImage || a.accountNumber || a.bankCode || a.accountName);
const QR_TEXT = /Tải ảnh QR ngân hàng/i;
const sideOfText = (t: string): Side | '' => (/nhà trai|chú rể/i.test(t) ? 'groom' : /nhà gái|cô dâu/i.test(t) ? 'bride' : '');

/** Khóa danh sách (ev:e2, story:s1…) xuất hiện trong nhánh. */
function listIds(n: RefNode | string, out = new Set<string>()): Set<string> {
  if (typeof n === 'string') return out;
  const m = n.a['data-edit']?.match(LIST_RE);
  if (m) out.add(`${m[1]}${m[2]}`);
  n.c.forEach((c) => listIds(c, out));
  return out;
}
/** Đổi khoá của một mục danh sách từ chỉ số nguồn `from` sang chỉ số của thiệp `to`; `origin` nhớ chỉ số nguồn của nút đã đổi. */
function remapKeys(n: RefNode | string, prefix: string, from: number, to: number, origin: WeakMap<RefNode, number>): RefNode | string {
  if (typeof n === 'string') return n;
  const a = { ...n.a };
  const mine = a['data-edit']?.startsWith(`${prefix}${from}.`);
  if (mine) a['data-edit'] = `${prefix}${to}.${a['data-edit'].slice(`${prefix}${from}.`.length)}`;
  const out = { ...n, a, c: n.c.map((c) => remapKeys(c, prefix, from, to, origin)) };
  if (mine) origin.set(out, from);
  return out;
}
/** Thay các đoạn chữ của phần tử (bỏ qua nhánh con có data-edit riêng). */
function mapRuns(n: RefNode, fn: (s: string, index: number) => RefNode | string): RefNode {
  let i = 0;
  const walk = (x: RefNode): RefNode => ({ ...x, c: x.c.map((c) => (typeof c === 'string' ? (c.trim() ? fn(c, i++) : c) : c.t === '#raw' || c.a['data-edit'] ? c : walk(c))) });
  return walk(n);
}
function ownRuns(n: RefNode): string[] {
  const out: string[] = [];
  const walk = (x: RefNode) => x.c.forEach((c) => (typeof c === 'string' ? c.trim() && out.push(c.trim()) : c.t !== '#raw' && !c.a['data-edit'] && walk(c)));
  walk(n);
  return out;
}

// ───────────── Gắn dữ liệu ─────────────
interface Env {
  w: WeddingData;
  mode: CardMode;
  names: { groom: string; bride: string };
  /** Dạng tên gọi: bản xem mẫu rút về từ cuối như nguồn, thiệp thật giữ nguyên. */
  given: (name: string) => string;
  preview: Record<string, string>;
  guestName: string;
  /** Dữ liệu demo nguồn và dữ liệu thiệp theo khoá data-edit (bind.ts). */
  src: View;
  user: View;
  /** Dữ liệu demo nguồn thô (để nhận ra chữ demo không gắn khoá). */
  data: SourceData;
}
const eventAt = (w: WeddingData, n: number) => w.events[n - 1] ?? (w.events.length ? w.events[w.events.length - 1] : undefined);
function bindValue(env: Env, key: string): string | undefined {
  const { w, names } = env;
  let m = key.match(/^(groom|bride)\.(shortName|fullName|father|mother|address|role)$/);
  if (m) {
    const side = m[1] as Side;
    if (m[2] === 'shortName') return names[side];
    const p = w[side];
    return m[2] === 'fullName' ? p.fullName || p.name : (p as unknown as Record<string, string>)[m[2]] || '';
  }
  m = key.match(/^ev:e(\d+)\.(title|time|venue|address)$/);
  if (m) return (eventAt(w, Number(m[1])) as unknown as Record<string, string> | undefined)?.[m[2]] || '';
  m = key.match(/^story:s(\d+)\.(year|title|text)$/);
  if (m) { const s = w.story[Number(m[1]) - 1]; return !s ? '' : m[2] === 'year' ? s.date : m[2] === 'title' ? s.title : s.text; }
  m = key.match(/^program:p(\d+)\.(time|title|text)$/);
  if (m) { const s = w.schedule[Number(m[1]) - 1]; return !s ? '' : m[2] === 'text' ? s.desc : m[2] === 'time' ? s.time : s.title; }
  switch (key) {
    case 'invitationText': return w.inviteText;
    case 'footerText': return w.thanks;
    case 'quote': return w.quote;
    case 'dressCode.note': return w.dressCode.text;
  }
  return undefined;
}
function roleHidden(role: string, env: Env, node?: RefNode): boolean {
  const { w, mode } = env;
  switch (role) {
    case 'rsvp': return !w.rsvp.enabled || w.sections.rsvp === false;
    case 'wishes': return !w.wishes.enabled || w.sections.wishes === false;
    case 'gift': return w.sections.gift === false || (mode === 'live' && !giftHas(w.gift?.groom) && !giftHas(w.gift?.bride));
    case 'gallery': return !albumVisible(w);
    case 'story': {
      // Ẩn vì thiếu dữ liệu chỉ khi phần đó dùng story:sN; phần "câu chuyện" chỉ có ảnh/lịch vẫn hiện như nguồn.
      if (w.sections.story === false) return true;
      return node && ![...listIds(node)].some((x) => x.startsWith('story:s')) ? false : !w.story.length;
    }
    case 'schedule': {
      // Nhiều mẫu nguồn liệt kê sự kiện (ev:eN) trong phần "Lịch trình"; chỉ ẩn vì thiếu dữ liệu khi phần đó dùng program:pN.
      if (w.sections.schedule === false) return true;
      const ids = node ? [...listIds(node)] : [];
      const usesProgram = ids.some((x) => x.startsWith('program:p')), usesEvents = ids.some((x) => x.startsWith('ev:e'));
      return usesProgram ? !w.schedule.length : usesEvents ? !w.events.length : !w.schedule.length;
    }
    case 'map': case 'events': case 'couple': case 'thanks': return w.sections[role] === false;
    default: return false;
  }
}
const calStamp = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;

const WEEKDAY_HEAD = /^(T[2-7]|CN|MON|TUE|WED|THU|FRI|SAT|SUN)$/;
/** Lưới lịch tháng của nguồn: 7 ô tiêu đề thứ rồi tới các ô ngày (lx-cal, tx-cal và lưới riêng của từng mẫu). */
const isCalendar = (n: RefNode) => { const kids = n.c.filter(isEl); return kids.length >= 35 && kids.slice(0, 7).every((k) => WEEKDAY_HEAD.test(norm(textOf(k)))); };
/** Lưới lịch tháng của ngày cưới, dựng từ ô mẫu của nguồn (giữ class, trang trí ở ô ngày cưới). */
function buildCalendar(grid: RefNode, iso: string): RefNode {
  const p = parts(iso);
  if (!p.year) return grid;
  const kids = grid.c.filter(isEl);
  const head = kids.slice(0, 7).map((k) => ({ ...k, c: k.c.map((c) => (typeof c === 'string' ? raw(c) : c)) }));
  const days = kids.slice(7);
  const numberOf = (k: RefNode) => norm(textOf(k)).match(/\d+/)?.[0] || '';
  const out = (k: RefNode) => /calOut/.test(k.a.class || '');
  // Ngày cưới demo là 12: ô đó mang lớp/trang trí "ngày cưới".
  const on = days.find((k) => numberOf(k) === '12' && !out(k));
  const sample = days.find((k) => numberOf(k) && k !== on && !out(k));
  if (!sample) return grid;
  const blank = days.find((k) => !numberOf(k)) || { ...sample, c: [] };
  // hong-phan: ô ngoài tháng hiện số của tháng trước/sau.
  const outside = days.find(out);
  const withDay = (k: RefNode, d: number): RefNode => ({ ...k, c: k.c.map((c) => (typeof c === 'string' ? (/^\s*\d{1,2}\s*$/.test(c) ? raw(String(d)) : c) : c.t === '#raw' ? c : withDay(c, d))) });
  const month = monthGrid(p.year, p.month);
  // Nguồn không đệm ô trống cuối tháng (nhung-hy, vang-do) thì cũng không đệm.
  if (days.length % 7) while (month[month.length - 1] === null) month.pop();
  const first = month.findIndex((d) => d !== null), count = month.filter((d) => d !== null).length;
  const previous = new Date(p.year, p.month - 1, 0).getDate();
  const cells = month.map((d, i): RefNode => {
    if (d === null) return outside ? withDay(outside, i < first ? previous - first + i + 1 : i - first - count + 1) : blank;
    return withDay(d === p.day && on ? on : sample, d);
  });
  const a = { ...grid.a };
  if (/^Lịch tháng \d/.test(a['aria-label'] || '')) a['aria-label'] = `Lịch tháng ${p.month} năm ${p.year}, ngày cưới ${p.day}`;
  return { ...grid, a, c: [...head, ...cells] };
}

/** Dải 7 ngày quanh ngày cưới (o-liu): mỗi ô là thứ + ngày, ô giữa là ngày cưới. */
const isWeek = (n: RefNode) => { const kids = n.c.filter(isEl); return kids.length === 7 && kids.every((k) => { const [wd, day, more] = ownRuns(k); return !more && WEEKDAY_HEAD.test(wd || '') && /^\d{1,2}$/.test(day || ''); }); };
function buildWeek(strip: RefNode, iso: string): RefNode {
  const date = parseISO(iso);
  if (!date) return strip;
  let i = 0;
  return { ...strip, c: strip.c.map((cell) => {
    if (!isEl(cell)) return cell;
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i++ - 3);
    const values = [d.getDay() ? `T${d.getDay() + 1}` : 'CN', String(d.getDate()).padStart(2, '0')];
    let k = 0;
    return mapRuns(cell, () => raw(values[k++]));
  }) };
}
const CLOCK = /^(\d{1,2}):(\d{2})$/;
const minutes = (t: string) => { const m = t.match(CLOCK); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const clock = (n: number) => { const v = ((n % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };
/**
 * Khối "Đón khách hh:mm · Khai tiệc hh:mm": nguồn tính giờ đón khách từ giờ tiệc (huong-cang trước 90', nhung-do 60', moc-thu 30').
 * Trả undefined nếu không phải khối đó, null nếu sự kiện không có giờ (nguồn ẩn cả khối).
 */
function bindWelcome(n: RefNode, time: string): RefNode | null | undefined {
  const runs = ownRuns(n);
  const [a, from, b, to] = runs;
  if (runs.length !== 4 || a !== 'Đón khách' || b !== 'Khai tiệc' || !CLOCK.test(from) || !CLOCK.test(to)) return undefined;
  if (!CLOCK.test(time)) return null;
  return mapRuns(n, (r) => (r.trim() === from ? raw(clock(minutes(time) + minutes(from) - minutes(to))) : r.trim() === to ? raw(time) : r));
}

const LUNAR_MONTHS = ['Giêng', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười', 'Mười Một', 'Chạp'];
/**
 * Âm lịch viết cứng trong chữ nguồn, tính theo ngày của sự kiện (hoặc ngày cưới). Các cách viết:
 * "Tức ngày 4 tháng 11 năm Bính Ngọ" · "(Nhằm ngày " "4 tháng 11" " âm lịch)" · "4 tháng Mười Một năm Bính Ngọ" · " · Âm lịch " "4" "/" "11".
 * Trả null khi tắt âm lịch mà cả phần tử chỉ nói về âm lịch.
 */
function bindLunar(node: RefNode, iso: string, show: boolean): RefNode | null {
  const isLunar = node.a['data-edit'] === 'lunarDate' || node.c.some((c) => typeof c === 'string' && /(Tức|Nhằm) ngày|âm lịch/i.test(c));
  if (!isLunar) return node;
  // Dạng "d/m" nằm chung dòng với ngày dương (dong-co): chỉ bỏ/thay đúng đoạn âm lịch.
  const at = node.c.findIndex((c, i) => typeof c === 'string' && /âm lịch\s*$/i.test(c) && /^\d{1,2}$/.test(String(node.c[i + 1]).trim()));
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!show || !y || !m || !d) return at < 0 ? null : { ...node, c: node.c.filter((_, i) => i < at || i > at + 3) };
  const l = solarToLunar(d, m, y);
  return { ...node, c: node.c.map((c, i) => {
    if (typeof c !== 'string') return c;
    if (at >= 0 && (i === at + 1 || i === at + 3)) return raw(String(i === at + 1 ? l.day : l.month));
    if (/^\s*Tức ngày.*năm/i.test(c)) return raw(`Tức ${lunarText(iso).replace(/^Ngày/, 'ngày').replace(/(ngày|tháng) 0(\d)/g, '$1 $2')}`);
    if (/^\s*\d{1,2} tháng \d{1,2}\s*$/.test(c)) return raw(`${l.day} tháng ${l.month}`);
    if (/^\s*\d{1,2} tháng \D+ năm /.test(c)) return raw(`${l.day} tháng ${LUNAR_MONTHS[l.month - 1]} năm ${canChiYear(l.year)}`);
    return c;
  }) };
}

interface Scan { qr: Map<RefNode, Side | 'tab'>; block: Map<RefNode, Side>; tabs: Set<RefNode>; wishlist: Set<RefNode>; wishRun: Map<RefNode, RefNode[]>; roleHasQr: Set<RefNode> }
/** Quét cây gốc (trước khi sao chép) để biết ô QR thuộc bên nào và danh sách lời chúc mẫu nằm đâu. */
function scan(root: RefNode): Scan {
  const s: Scan = { qr: new Map(), block: new Map(), tabs: new Set(), wishlist: new Set(), wishRun: new Map(), roleHasQr: new Set() };
  const visit = (n: RefNode, anc: RefNode[]) => {
    if (n.c.some((c) => typeof c === 'string' && QR_TEXT.test(c))) {
      for (const a of anc) if (a.a['data-ref-role']) s.roleHasQr.add(a);
      for (let i = anc.length - 1; i >= 0; i--) {
        const t = textOf(anc[i]).toLowerCase();
        const g = /chú rể|nhà trai/.test(t), b = /cô dâu|nhà gái/.test(t);
        if (g && b) { s.qr.set(n, 'tab'); s.tabs.add(anc[i]); break; }
        if (g || b) { const side: Side = g ? 'groom' : 'bride'; s.block.set(anc[i], side); s.qr.set(n, side); break; }
      }
    }
    // "mixed": phần gộp nhiều thứ (vuon-xuan, anh-dao, ngoc-bich, vom-dat để danh sách lời chúc ở đây).
    const role = n.a['data-ref-role'];
    if (role === 'wishes' || (role === 'mixed' && wishForm(n))) {
      const list = findWishList(n);
      if (list) s.wishlist.add(list);
      else { const items = wishItems(n); if (items.length >= 2) s.wishRun.set(n, items); }
    }
    n.c.forEach((c) => isEl(c) && visit(c, [...anc, n]));
  };
  visit(root, []);
  return s;
}
const wishForm = (n: RefNode): boolean => (n.t === 'textarea' && /^(text|msg)$/.test(n.a.name || '')) || n.c.some((c) => isEl(c) && wishForm(c));
const hasForm = (n: RefNode): boolean => n.t === 'form' || n.c.some((c) => isEl(c) && hasForm(c));
/** Danh sách lời chúc mẫu: khối (ngoài form) có ≥2 con cùng thẻ/lớp, mỗi con có tên + lời. */
function findList(root: RefNode, afterForm: boolean): RefNode | null {
  let passedForm = !afterForm || !hasForm(root);
  let found: RefNode | null = null;
  const visit = (n: RefNode) => {
    if (found) return;
    if (n.t === 'form') { passedForm = true; return; }
    const kids = n.c.filter(isEl);
    if (passedForm && kids.length >= 2 && n.t !== 'select') {
      const sig = (k: RefNode) => `${k.t}.${k.a.class || ''}`;
      if (kids.every((k) => sig(k) === sig(kids[0])) && kids.every((k) => ownRuns(k).length >= 2)) { found = n; return; }
    }
    kids.forEach(visit);
  };
  visit(root);
  return found;
}
/** Ưu tiên danh sách đứng sau form; nhiều mẫu (sen-hong, dem-sao, vom-dat) đặt danh sách trước form. */
const findWishList = (root: RefNode) => findList(root, true) || findList(root, false);
/** vom-dat: lời chúc mẫu là các khối .wish nằm thẳng trong phần, không có khung bọc riêng. */
const wishItems = (n: RefNode) => n.c.filter((c): c is RefNode => isEl(c) && /(^|_)wish__/.test(c.a.class || '') && ownRuns(c).length >= 2);

const IDS: Record<string, string> = { rsvp: 'rsvp', wishes: 'wishes', gift: 'gift' };
const assigned = new Set<string>();
/** Gắn id #rsvp/#wishes/#gift cho phần đầu tiên có vai trò tương ứng (một lần cho mỗi mẫu). */
function assignIds(id: string) {
  if (assigned.has(id)) return;
  assigned.add(id);
  const used = new Set<string>();
  const visit = (n: RefNode | string) => {
    if (typeof n === 'string') return;
    const role = n.a['data-ref-role'];
    if (role && IDS[role] && !used.has(role) && !n.a.id) { n.a.id = IDS[role]; used.add(role); }
    n.c.forEach(visit);
  };
  for (const l of templates[id]?.layout || []) if (l.k === 'section' && l.node) visit(l.node);
}

/** Bước 1: biến cây nguồn thành cây đã gắn dữ liệu thiệp. */
export function prepare(root: RefNode, env: Env): RefNode | null {
  const s = scan(root);
  const { w } = env;
  /** Nút đã được đổi khoá theo danh sách → chỉ số sự kiện nguồn của nó (khoá hiện tại là chỉ số của thiệp). */
  const origin = new WeakMap<RefNode, number>();
  const srcEvents = env.data.events?.length || 0, srcMain = sourceMainIndex(env.data);
  /** Sự kiện mà phần tử mang khoá ev:eN hiển thị: sự kiện nguồn nào, lấy dữ liệu sự kiện thứ mấy của thiệp. */
  const branchOf = (n: RefNode): EventBranch | undefined => {
    const m = n.a['data-edit']?.match(/^ev:e(\d+)\./);
    if (!m) return undefined;
    const k = Number(m[1]), from = origin.get(n);
    return from === undefined ? { src: k, user: eventIndex(w, env.data, k) } : { src: from, user: k };
  };
  const branchesIn = (n: RefNode, out = new Map<number, EventBranch>()) => {
    const b = branchOf(n);
    if (b && !out.has(b.user)) out.set(b.user, b);
    n.c.forEach((c) => isEl(c) && branchesIn(c, out));
    return out;
  };
  const count = (g: string) => (g === 'ev:e' ? w.events.length : g === 'story:s' ? w.story.length : w.schedule.length);
  const listChildren = (children: (RefNode | string)[]): (RefNode | string)[] => {
    const ids = children.map((c) => { if (!isEl(c) || /^(section|main|footer|header)$/.test(c.t)) return null; const set = listIds(c); return set.size === 1 ? [...set][0] : null; });
    const distinct = new Set(ids.filter(Boolean));
    if (distinct.size < 2) return children;
    const tags = new Set(children.filter((c, i) => ids[i]).map((c) => (c as RefNode).t));
    if (tags.size > 1) return children;
    const out: (RefNode | string)[] = [];
    // Chỉ số đích cho từng nhóm: mặc định 1..số mục của thiệp. Danh sách sự kiện mà nguồn bỏ sự kiện chính
    // (vd "Thông tin lễ cưới" chỉ có vu quy, thành hôn; tiệc cưới ở phần riêng) → các sự kiện không phải sự kiện chính.
    const localMain = mainEventIndex(w, srcMain);
    const targets = (g: string, shown: number[]): number[] => {
      const all = Array.from({ length: count(g) }, (_, j) => j + 1);
      const nonMain = Array.from({ length: srcEvents }, (_, j) => j + 1).filter((j) => j !== srcMain);
      if (g === 'ev:e' && srcMain && shown.length > 0 && shown.join() === nonMain.join()) return all.filter((j) => j !== localMain);
      // Danh sách liên tục 1..m: theo số mục của thiệp. Danh sách chọn riêng (vd e3 rồi e2): giữ đúng vai trò từng mục, không nhân thêm.
      if (shown.every((k, i) => k === i + 1)) return all;
      if (g === 'ev:e') return [...new Set(shown.map((k) => eventIndex(w, env.data, k)))].filter((k) => k <= count(g));
      return shown.filter((k) => k <= count(g));
    };
    const plan = new Map<string, number[]>();
    for (const g of ['ev:e', 'story:s', 'program:p']) {
      const shown = ids.filter((x): x is string => !!x && x.startsWith(g)).map((x) => Number(x.slice(g.length)));
      if (shown.length) plan.set(g, targets(g, shown));
    }
    const ordinal = new Map<string, number>();
    children.forEach((c, i) => {
      const id = ids[i];
      if (!id) { out.push(c); return; }
      const [, g, k] = id.match(/^(ev:e|story:s|program:p)(\d+)$/)!;
      const T = plan.get(g)!, t = ordinal.get(g) || 0;
      ordinal.set(g, t + 1);
      if (t < T.length) out.push(remapKeys(c, g, Number(k), T[t], origin));
      const group = ids.map((x, j) => (x?.startsWith(g) ? j : -1)).filter((j) => j >= 0);
      if (i === group[group.length - 1]) for (let e = t + 1; e < T.length; e++) out.push(remapKeys(c, g, Number(k), T[e], origin));
    });
    return out;
  };
  /** Mục chuyện tình duy nhất trong nhánh (chỉ số nguồn và chỉ số của thiệp). */
  const storyIn = (n: RefNode): EventBranch | undefined => {
    const found = new Map<number, number>();
    const visit = (x: RefNode) => {
      const k = Number(x.a['data-edit']?.match(/^story:s(\d+)\./)?.[1]);
      if (k) found.set(k, origin.get(x) ?? k);
      x.c.forEach((c) => isEl(c) && visit(c));
    };
    visit(n);
    if (found.size !== 1) return undefined;
    const [[user, src]] = found;
    return { src, user };
  };
  /** `branch`: sự kiện của nhánh đang xét; `iso`: ngày áp cho chữ trong nhánh; `story`: mục chuyện tình của nhánh. */
  const prep = (n: RefNode, branch: EventBranch | undefined, iso: string, story?: EventBranch): RefNode | null => {
    if (n.t === '#raw') return n;
    const role = n.a['data-ref-role'];
    // Phần album theo công tắc album và số ảnh, kể cả khi nguồn gắn vai trò khác (tap-chi: "story").
    const albumSection = isAlbumSection(n);
    if ((albumSection || isAlbumContainer(n)) && !albumVisible(w)) return null;
    if (!albumSection && role && roleHidden(role, env, n)) return null;
    const side = s.block.get(n);
    if (side && (w.sections.gift === false || (env.mode === 'live' && !giftHas(w.gift?.[side])))) return null;
    let a = { ...n.a };
    if (role && s.roleHasQr.has(n)) a['data-ref-hasqr'] = '';
    if (side) a['data-ref-gift-side'] = side;
    const qr = s.qr.get(n);
    if (qr) a['data-ref-qr'] = qr;
    if (s.tabs.has(n)) a['data-ref-gifttabs'] = '';
    if (s.wishlist.has(n)) return { ...n, a: { ...a, 'data-ref-wishlist': '' } };
    // Lịch có tiêu đề gắn sự kiện: cả khối lịch theo sự kiện đó.
    if (hasClass(n, 'lx-cal')) {
      const head = n.c.find((c): c is RefNode => typeof c !== 'string' && hasClass(c, 'lx-cal-head'));
      branch = (head && branchOf(head)) || branch;
    }
    // Sự kiện của nhánh: khóa của chính nút, hoặc khóa ev:eN duy nhất trong nhánh, nếu không thì kế thừa.
    const inside = branchesIn(n);
    const own = branchOf(n);
    if (own) {
      branch = own;
      a['data-edit'] = a['data-edit'].replace(/^ev:e\d+/, `ev:e${own.user}`);
    } else if (inside.size === 1) branch = [...inside.values()][0];
    const event = branch ? w.events[branch.user - 1] : undefined;
    const date = event?.date || iso;
    if (date !== iso) a['data-ref-date'] = date;
    // Lưới lịch theo cùng ngày với tiêu đề lịch (ev:eN.date của nguồn), mặc định ngày cưới chính.
    if (isCalendar(n)) return buildCalendar({ ...n, a: hasClass(n, 'lx-cal-grid') ? { ...a, 'data-ref-date': date } : a }, date);
    if (isWeek(n)) return buildWeek({ ...n, a }, date);
    // Sở thích: bản xem mẫu giữ nguyên nguồn; thiệp thật hiện đúng những gì đã điền, không điền thì bỏ cả khối.
    const liker = a['data-edit']?.match(/^(groom|bride)\.likes$/)?.[1] as Side | undefined;
    if (liker && !isDemo(w)) {
      const likes = (w[liker].likes || '').split(/[,;\n]/).map((v) => v.trim()).filter(Boolean);
      const [label, item] = n.c.filter(isEl);
      if (!likes.length || !item) return null;
      return { ...n, a, c: [label, ...likes.map((v): RefNode => ({ ...item, c: [raw(v)] }))] };
    }
    // Nhãn trợ năng và chữ thay ảnh mang dữ liệu demo.
    for (const name of ['aria-label', 'alt']) if (a[name]) a[name] = bindDemoNames(a[name], env.names, env.given) ?? bindEventLabel(a[name], env.data, w, branch);
    const link = event ?? w.events[mainEventIndex(w, srcMain) - 1];
    // Link bản đồ / thêm vào lịch → link thật theo sự kiện; link khác giữ dạng chữ.
    if (a['data-href']) {
      const href = a['data-href'];
      delete a['data-href'];
      if (/calendar\.google\.com/.test(href)) {
        const start = parseISO(link?.date || w.mainDate, link?.time || w.mainTime);
        if (start) {
          const end = new Date(start.getTime() + 3 * 36e5);
          const q = new URLSearchParams({ action: 'TEMPLATE', text: `Lễ cưới ${env.names.groom} & ${env.names.bride}`, dates: `${calStamp(start)}/${calStamp(end)}`, location: [link?.venue, link?.address].filter(Boolean).join(', ') });
          a = { ...a, href: `https://calendar.google.com/calendar/render?${q}`, target: '_blank', rel: 'noopener noreferrer' };
        }
      } else {
        const q = link?.mapQuery || link?.address || link?.venue || '';
        if (q) a = { ...a, href: mapsLink(q), target: '_blank', rel: 'noopener noreferrer' };
      }
      if (a.href) n = { ...n, t: 'a' };
    }
    story = storyIn(n) || story;
    // Ô ảnh của mốc chuyện tình: ảnh riêng của mốc nếu có; mục nhân thêm thì lấy ảnh album kế tiếp.
    if (story && !isDemo(w) && isStorySlot(n)) {
      const { user, src } = story;
      const own = w.story[user - 1]?.photo;
      n = mapPhotoSlots({ ...n, a }, (slot) => (own ? `story.${user - 1}` : slot.replace(/^album\.(\d+)$/, (_, k: string) => `album.${Number(k) + user - src}`)));
      a = { ...n.a };
    }
    const welcome = bindWelcome({ ...n, a }, (event ?? link)?.time || '');
    if (welcome === null) return null;
    if (welcome) n = welcome;
    const key = a['data-edit'];
    // Sự kiện không có địa chỉ: bỏ cả phần tử (kể cả ngoặc bao quanh của nguồn).
    if (own && event && !event.address && key.endsWith('.address')) return null;
    const lunar = bindLunar({ ...n, a }, date, w.showLunar);
    if (!lunar) return null;
    let node: RefNode = lunar;
    // Không đặt hạn phản hồi: bỏ dòng chỉ có ngày hạn viết cứng.
    if (!w.rsvp.deadline && node.c.some((c) => typeof c === 'string' && hasDemoDeadline(c) && /^\s*[\d./\s]+$/.test(c))) return null;
    // Thứ tách đôi hai dòng "Thứ" / "Bảy" (hong-phan).
    if (node.c.includes('Thứ') && node.c.includes('Bảy')) {
      const [first, ...rest] = dateBits(date).weekday.split(' ');
      node = { ...node, c: node.c.map((c) => (c === 'Thứ' ? raw(first || '') : c === 'Bảy' ? raw(rest.join(' ')) : c)) };
    }
    const runs = ownRuns(node);
    // Âm lịch đã gắn ở trên. Dòng ngày viết thư ("<thành phố>, ngày D tháng M năm Y"): nguồn dùng ngày hôm nay.
    if (key && /\.address$/.test(key) && runs.some((r) => /^,?\s*ngày$/i.test(r.trim()))) {
      const today = new Date(), now = [String(today.getDate()), String(today.getMonth() + 1), String(today.getFullYear())];
      let k = 0;
      node = mapRuns(node, (r) => { if (/^\d{1,4}$/.test(r.trim()) && k < 3) return raw(now[k++]); const b = bindText(key, r, env.src, env.user); return b !== undefined ? raw(b) : raw(r); });
    } else if (key === 'rsvpDeadline') {
      if (!w.rsvp.deadline) return null;
      node = mapRuns(node, (r) => { const m = r.match(/\d{1,2}(\s*[./-]\s*)\d{1,2}\s*[./-]\s*\d{2,4}/); return m ? raw(r.replace(m[0], dotDate(w.rsvp.deadline, m[1]))) : r; });
    } else if (key && !key.endsWith('.date')) {
      // Ưu tiên gắn theo đúng cách trình bày của nguồn (tên gọi, buổi, "địa điểm · địa chỉ"…).
      let bound = false;
      const src: View = own ? () => env.src(`ev:e${own.src}.`) : env.src;
      const viaSource = mapRuns(node, (r) => { const b = own ? bindEventText(key, r, src, env.user, date) : bindText(key, r, src, env.user); if (b === undefined) return r; bound = true; return raw(b); });
      const value = bound ? undefined : bindValue(env, key);
      if (bound) node = viaSource;
      else if (value !== undefined) {
        const demo = env.preview[own ? key.replace(/^ev:e\d+/, `ev:e${own.src}`) : key];
        if (runs.length === 1) node = mapRuns(node, () => raw(value));
        else if (demo && runs.includes(norm(demo))) node = mapRuns(node, (r) => (norm(r) === norm(demo) ? raw(value) : r));
      }
    }
    if (key?.endsWith('.date')) {
      // Dòng ngày của nghi lễ "08h00 · Thứ Bảy" (o-liu, chunk 2076: [S(e.time), thứ].filter(Boolean).join(" · ")): giờ lấy theo sự kiện, thứ do luật ngày xử lý.
      const hour = hourLabel(event?.time || '');
      node = mapRuns(node, (r) => (/^\s*\d{1,2}h\d{2}(\s·\s|\s*$)/.test(r) ? r.replace(/\d{1,2}h\d{2}(\s·\s)?/, (_, sep?: string) => (hour ? `${hour}${sep || ''}` : '')) : r));
      node = { ...node, a: { ...node.a, 'data-ref-date': event?.date || w.mainDate } };
    }
    // Chữ demo của sự kiện không gắn khoá riêng (tên lễ in hoa, địa điểm trong bản đồ vẽ, dòng "địa điểm · địa chỉ").
    if (branch) node = { ...node, c: node.c.map((c) => { if (typeof c !== 'string' || !c.trim()) return c; const b = bindDemoEvent(replaceDemoDates(c, date), env.data, w, branch); return b === undefined ? c : raw(b); }) };
    // Năm của mục chuyện tình viết ngoài phần tử gắn khoá (chấm mốc của anh-dao).
    const year = story && env.data.story?.[story.src - 1]?.year;
    if (year) node = { ...node, c: node.c.map((c) => (typeof c === 'string' && c.trim() === year ? raw(w.story[story!.user - 1]?.date || '') : c)) };
    const run = s.wishRun.get(n);
    if (run) {
      // Gom các lời chúc mẫu vào một nhóm ảo (dựng không thêm thẻ) để thay bằng lời chúc thật.
      const group: RefNode = { t: GROUP, a: {}, c: run };
      s.wishlist.add(group);
      node = { ...node, c: node.c.flatMap((c) => (c === run[0] ? [group] : run.includes(c as RefNode) ? [] : [c])) };
    }
    const children = listChildren(node.c).map((c) => (isEl(c) ? prep(c, branch, date, story) : c)).filter((c): c is RefNode | string => c !== null);
    return { ...node, c: children };
  };
  return prep(root, undefined, w.mainDate);
}

// ───────────── Bước 2: dựng React ─────────────
const actionKeys = (fn: () => void) => ({ role: 'button', tabIndex: 0, onClick: fn, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } } });
const scrollToId = (target: string) => {
  const el = document.querySelector(`.card-shell #${target}`);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
};

/** Bộ móc phần nội dung: trả về hàm dựng một cây đã chuẩn bị. */
function useSectionRenderer(id = '', playing = false, vinylOn = false) {
  const { w, mode } = useCard();
  const ref = useRef_();
  const { render, propsOf, demoImage } = useReferenceRenderer(playing, false, '', playing || vinylOn, id);
  const hook = (node: RefNode, key: string, st: RenderState): ReactNode | undefined => {
    const scope = st.scope || {};
    if (scope.skip === node) return undefined;
    const sub = (extra: Record<string, unknown>): RenderState => ({ ...st, scope: { ...scope, ...extra, skip: node } });
    const a = node.a;
    const albumCtx = { id, w, mode, render, propsOf, demoImage };
    const album = albumHook(node, key, st, albumCtx);
    if (album !== undefined) return album;
    // Quạt ảnh/album xoay của nhung-hy và o-liu.
    const rotating = rotationHook(node, key, st, { w, mode, render, propsOf, photos: () => albumPhotos(albumCtx) });
    if (rotating !== undefined) return rotating;
    // Vai trò của nhánh (để biết nút "mở hộp quà" thuộc phần quà) và ngày của sự kiện trong nhánh.
    if (a['data-ref-role'] && scope.role !== a['data-ref-role']) return render(node, key, { ...st, scope: { ...scope, role: a['data-ref-role'], hasQr: 'data-ref-hasqr' in a } });
    if (a['data-ref-date'] && st.dateISO !== a['data-ref-date']) return render(node, key, { ...st, dateISO: a['data-ref-date'] });
    if (node.t === 'form') return <RefForm key={key} node={node} st={st} render={render} propsOf={propsOf} />;
    if (scope.form) return formHook(node, key, st, scope.form as FormScope, render, propsOf);
    if ('data-ref-wishlist' in a) return <WishList key={key} node={node} st={sub({})} render={render} />;
    if ('data-ref-gifttabs' in a) return <GiftTabs key={key} node={node} st={sub({})} render={render} />;
    if (a.role === 'timer' || hasClass(node, 'lx-cd') || isDashCountdown(node)) return <RefCountdown key={key} node={node} st={sub({})} render={render} />;
    if (a['data-ref-qr']) return <GiftQr key={key} node={node} st={st} render={render} propsOf={propsOf} />;
    if (scope.giftSide !== undefined) {
      const g = scope as { giftSide: Side; setGiftSide: (s: Side) => void; copied: boolean; setCopied: (v: boolean) => void };
      const account = w.gift?.[g.giftSide];
      if (a.role === 'tab') {
        const side = sideOfText(textOf(node));
        if (side && mode === 'live' && !giftHas(w.gift?.[side])) return null;
        const props = propsOf(node, key) || {};
        const base = classes(node).filter((c) => c !== 'on').join(' ');
        return createElement(node.t === 'button' || node.a['data-src-tag'] === 'button' ? 'button' : 'span', { ...props, ...actionKeys(() => side && g.setGiftSide(side)), ...(node.t === 'button' || node.a['data-src-tag'] === 'button' ? { type: 'button' } : {}), role: 'tab', 'aria-selected': side === g.giftSide, className: `${base} ${side === g.giftSide ? 'on' : ''}`.trim() }, ...node.c.map((c, i) => render(c, `${key}-${i}`, sub({}))));
      }
      if (hasClass(node, 'lx-qr') && !account?.qrImage && (mode === 'live' || giftHas(account))) return null;
      if (node.t === 'dl') {
        let label = '';
        const kids = node.c.map((c, i) => {
          if (!isEl(c)) return c;
          if (c.t === 'dt') { label = norm(textOf(c)).toLowerCase(); return render(c, `${key}-${i}`, sub({})); }
          if (c.t !== 'dd') return render(c, `${key}-${i}`, sub({}));
          const value = !account ? '' : /số tài khoản|stk/.test(label) ? account.accountNumber : /chủ/.test(label) ? account.accountName : /ngân hàng/.test(label) ? account.bankCode : '';
          return render({ ...c, c: [raw(value || (giftHas(account) || mode === 'live' ? '—' : norm(textOf(c))))] }, `${key}-${i}`, sub({}));
        });
        return createElement('dl', propsOf(node, key), ...kids);
      }
      if (hasClass(node, 'lx-copy')) {
        if (!account?.accountNumber) return mode === 'live' ? null : undefined;
        const props = propsOf(node, key) || {};
        const copy = () => { void navigator.clipboard?.writeText(account.accountNumber).then(() => { g.setCopied(true); setTimeout(() => g.setCopied(false), 1800); }).catch(() => {}); };
        return createElement(node.t === 'button' ? 'button' : 'span', { ...props, ...actionKeys(copy) }, g.copied ? 'Đã sao chép' : 'Sao chép số tài khoản');
      }
    }
    if (a['data-src-tag'] === 'button' && ref) {
      const label = norm(`${a['aria-label'] || ''} ${textOf(node)}`);
      let action: (() => void) | null = null;
      if (hasClass(node, 'lx-write')) action = w.wishes.enabled ? () => ref.openSheet('wishes') : null;
      else if (hasClass(node, 'lx-sheet-open')) action = () => ref.openSheet(scope.role === 'wishes' ? 'wishes' : 'rsvp');
      else if (scope.role === 'gift' && !scope.hasQr && a.role !== 'tab' && /quà|QR|mừng/i.test(label)) action = () => ref.openSheet('gift');
      else if (/xác nhận tham dự|^xác nhận$|^rsvp$/i.test(label.trim()) && scope.role !== 'rsvp' && w.rsvp.enabled) action = () => { if (!scrollToId('rsvp')) ref.openSheet('rsvp'); };
      if (action) {
        const props = propsOf(node, key) || {};
        return createElement(node.t === 'button' ? 'button' : 'span', { ...props, ...actionKeys(action) }, ...node.c.map((c, i) => render(c, `${key}-${i}`, sub({}))));
      }
    }
    return undefined;
  };
  const run = (node: RefNode, key: string) => render(node, key, { parentClass: '', slot: '', section: true, hook });
  return { run, render, hook };
}

/** Một phần nội dung cấp đầu (main/section/footer) của mẫu. */
export function ReferenceSection({ id, index, playing = false, vinylOn = false }: { id: string; index: number; playing?: boolean; vinylOn?: boolean }) {
  const { w, mode, guest } = useCard();
  const { run } = useSectionRenderer(id, playing, vinylOn);
  assignIds(id);
  const template = templates[id];
  const source = template?.layout?.[index]?.node;
  const names = w.brideFirst ? { groom: w.bride.name || '', bride: w.groom.name || '' } : { groom: w.groom.name || '', bride: w.bride.name || '' };
  const srcData = (template as { data?: SourceData } | undefined)?.data || {};
  const given = (name: string) => (mode === 'live' ? name : name.trim().split(/\s+/).pop() || '');
  const node = useMemo(() => (source ? prepare({ ...source, a: { ...source.a, 'data-ref-part': 'section' } }, { w, mode, names, given, preview: template?.preview || {}, guestName: guest?.name || '', src: sourceView(srcData), user: weddingView(w, names, mode !== 'live'), data: srcData }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, w, mode, guest?.name]);
  if (!node) return null;
  return <>{run(node, `${id}-s${index}`)}</>;
}

// ───────────── Danh sách lời chúc ─────────────
function fillWish(template: RefNode, wish: Wish): RefNode {
  type Run = { text: string; tag: string; cls: string };
  const runs: Run[] = [];
  const collect = (n: RefNode) => n.c.forEach((c) => (typeof c === 'string' ? c.trim() && runs.push({ text: c.trim(), tag: n.t, cls: n.a.class || '' }) : collect(c)));
  collect(template);
  const longest = runs.reduce((m, r, i) => (r.text.length > (runs[m]?.text.length || 0) ? i : m), 0);
  let nameIdx = runs.findIndex((r, i) => i !== longest && r.text.length > 1 && (/^(b|strong|cite)$/.test(r.tag) || /name|who|author|from/i.test(r.cls)));
  if (nameIdx < 0) nameIdx = runs.reduce((m, r, i) => (i !== longest && r.text.length > 1 && (m < 0 || r.text.length < runs[m].text.length) ? i : m), -1);
  let i = 0;
  const walk = (n: RefNode): RefNode => ({ ...n, c: n.c.map((c) => {
    if (typeof c !== 'string') return walk(c);
    if (!c.trim()) return c;
    const idx = i++;
    if (idx === longest) return raw(wish.message);
    if (idx === nameIdx) return raw(wish.name);
    if (runs[idx].text.length === 1) return raw((wish.name.trim().split(/\s+/).pop() || '').charAt(0).toUpperCase());
    return c;
  }) });
  return walk(template);
}
function WishList({ node, st, render }: { node: RefNode; st: RenderState; render: RenderFn }) {
  const { mode } = useCard();
  const ref = useRef_();
  const kids = node.c.filter(isEl);
  if (!ref || !kids.length) return <>{kids.map((x, i) => render(x, `wl-${i}`, st))}</>;
  const seen = new Set<string>();
  const list = (mode === 'live' ? [...ref.added, ...ref.wishes] : ref.added).filter((x) => !seen.has(x.id) && !!seen.add(x.id));
  list.sort((x, y) => Number(!!y.pinned) - Number(!!x.pinned));
  // Link thật: chỉ lời chúc thật (chưa có thì không hiện gì); bản xem thử giữ lời chúc mẫu của nguồn.
  if (mode === 'live' && !list.length) return null;
  const items = list.map((x) => fillWish(kids[0], x));
  const shown = mode === 'live' ? items : [...items, ...kids];
  if (node.t === GROUP) return <>{shown.map((x, i) => render(x, `wl-${i}`, st))}</>;
  const a = { ...node.a };
  delete a['data-ref-wishlist'];
  return <>{render({ ...node, a, c: shown }, 'wl', st)}</>;
}

// ───────────── Quà mừng ─────────────
function GiftTabs({ node, st, render }: { node: RefNode; st: RenderState; render: RenderFn }) {
  const { w } = useCard();
  const [giftSide, setGiftSide] = useState<Side>(giftHas(w.gift?.groom) || !giftHas(w.gift?.bride) ? 'groom' : 'bride');
  const [copied, setCopied] = useState(false);
  return <>{render(node, 'gt', { ...st, scope: { ...st.scope, giftSide, setGiftSide, copied, setCopied } })}</>;
}
function GiftQr({ node, st, render, propsOf }: { node: RefNode; st: RenderState; render: RenderFn; propsOf: (n: RefNode, k: string) => Record<string, unknown> | null }) {
  const { w, mode } = useCard();
  const marked = node.a['data-ref-qr'];
  const side = (marked === 'tab' ? (st.scope?.giftSide as Side) || 'groom' : marked) as Side;
  const account = w.gift?.[side];
  const props = propsOf(node, 'qr') || {};
  const label = `QR mừng cưới ${side === 'groom' ? 'nhà trai' : 'nhà gái'}`;
  if (account?.qrImage) return createElement(node.t, props, <img src={account.qrImage} alt={label} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />);
  if (marked !== 'tab' && account?.accountNumber) {
    const lines = [account.bankCode, account.accountNumber, account.accountName].filter(Boolean);
    return createElement(node.t, { ...props, 'aria-label': `Tài khoản mừng cưới ${side === 'groom' ? 'nhà trai' : 'nhà gái'}` }, ...lines.map((l, i) => <span key={i} style={{ display: 'block' }}>{l}</span>));
  }
  if (mode === 'live') return null;
  return <>{render(node, 'qr', { ...st, scope: { ...st.scope, skip: node } })}</>;
}

// ───────────── Form xác nhận / lời chúc ─────────────
interface FormScope {
  kind: 'rsvp' | 'wishes';
  attending: 'yes' | 'no';
  setAttending: (v: 'yes' | 'no') => void;
  seats: number;
  setSeats: (v: number) => void;
  side: string;
  setSide: (v: string) => void;
  status: { text: string; error: boolean } | null;
  busy: boolean;
  info: FormInfo;
  guestName: string;
}
interface FormInfo { attButtons: RefNode[]; seatButtons: RefNode[]; attChecks: RefNode[]; submits: RefNode[]; statusEl: RefNode | null; alertEl: RefNode | null; selects: Map<RefNode, { name: string; label: string; special: boolean }>; labels: Map<RefNode, string>; initial: 'yes' | 'no' }
const isSeat = (n: RefNode) => n.t === 'button' && n.a.role === 'radio' && /^\d+$/.test(norm(textOf(n)).trim());
function analyzeForm(form: RefNode): FormInfo {
  const info: FormInfo = { attButtons: [], seatButtons: [], attChecks: [], submits: [], statusEl: null, alertEl: null, selects: new Map(), labels: new Map(), initial: 'yes' };
  const visit = (n: RefNode, label: RefNode | null) => {
    if (n.t === 'label') label = n;
    // Nút số vé (lx-seats của thuoc-phim): chọn số người, không phải có/không tham dự.
    if (isSeat(n)) info.seatButtons.push(n);
    else if (n.t === 'button' && n.a.role === 'radio' && !sideOfText(textOf(n))) { info.attButtons.push(n); if (hasClass(n, 'on') && info.attButtons.length === 2) info.initial = 'no'; }
    if (n.t === 'button' && n.a.type === 'submit') info.submits.push(n);
    if (n.t === 'input' && n.a.type === 'checkbox' && !n.a.name) info.attChecks.push(n);
    if (n.t === 'input' && n.a.type === 'radio' && n.a.name === 'att' && 'checked' in n.a && n.a.value === 'no') info.initial = 'no';
    if (n.a.role === 'status' && !info.statusEl) info.statusEl = n;
    if (n.a.role === 'alert' && !info.alertEl) info.alertEl = n;
    if (label && n !== label && /^(input|textarea|select)$/.test(n.t)) info.labels.set(n, norm(label.c.filter((c): c is string => typeof c === 'string').join(' ')));
    if (n.t === 'select') {
      // Select không tên của nguồn được hiểu theo giá trị: có/không → tham dự, số → số người, nhà trai/gái → bên.
      const values = n.c.filter(isEl).map((o) => o.a.value ?? norm(textOf(o))).filter(Boolean);
      const role = n.a.name ? '' : values.every((v) => v === 'yes' || v === 'no') ? 'att' : values.every((v) => /^\d+$/.test(v)) ? 'count' : values.every((v) => v === 'groom' || v === 'bride') ? 'side' : '';
      const text = label ? norm(label.c.filter((c): c is string => typeof c === 'string').join(' ')) || n.a['aria-label'] || '' : n.a['aria-label'] || '';
      info.selects.set(n, { name: n.a.name || role || `chon-${info.selects.size + 1}`, label: text, special: !!role });
    }
    n.c.forEach((c) => isEl(c) && visit(c, label));
  };
  visit(form, null);
  if (info.attChecks.length !== 2) info.attChecks = [];
  return info;
}
const HONEYPOT = { position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 } as const;

function formHook(node: RefNode, key: string, st: RenderState, f: FormScope, render: RenderFn, propsOf: (n: RefNode, k: string) => Record<string, unknown> | null): ReactNode | undefined {
  const a = node.a;
  const props = () => propsOf(node, key) || {};
  const kids = () => node.c.map((c, i) => render(c, `${key}-${i}`, st));
  const label = f.info.labels.get(node) || '';
  if (node.t === 'input') {
    if (a.name === 'website') return createElement('input', { ...props(), style: HONEYPOT });
    if (a.type === 'radio') return createElement('input', { ...props(), value: a.value, defaultChecked: 'checked' in a });
    if (a.type === 'checkbox' && f.info.attChecks.includes(node)) {
      const val = f.info.attChecks.indexOf(node) === 0 ? 'yes' : 'no';
      return createElement('input', { ...props(), checked: f.attending === val, onChange: () => f.setAttending(val) });
    }
    if (a.name === 'name' || a.name === 'from') return createElement('input', { ...props(), defaultValue: f.guestName, ...(/tên của bạn/i.test(label || a['aria-label'] || '') ? {} : { 'aria-label': 'Tên của bạn' }) });
    if (a.name === 'count') return createElement('input', { ...props(), defaultValue: '1' });
    return createElement('input', { ...props(), defaultValue: a.type === 'checkbox' || a.type === 'radio' ? undefined : '' });
  }
  if (node.t === 'textarea') {
    const wish = a.name === 'text' || a.name === 'msg';
    return createElement('textarea', { ...props(), defaultValue: '', ...(wish && !/^lời chúc$/i.test(label || a['aria-label'] || '') ? { 'aria-label': 'Lời chúc' } : {}) });
  }
  if (node.t === 'select') {
    const meta = f.info.selects.get(node);
    const options = node.c.filter(isEl).filter((o) => o.t === 'option');
    const selected = options.find((o) => 'selected' in o.a) || options[0];
    const valueOf = (o: RefNode) => o.a.value ?? norm(textOf(o));
    const onPick = st.scope?.onPick as ((text: string) => void) | undefined;
    return createElement('select', { ...props(), name: meta?.name, defaultValue: selected ? valueOf(selected) : undefined, onChange: onPick ? (e: { target: HTMLSelectElement }) => onPick(e.target.selectedOptions[0]?.text || '') : undefined }, ...options.map((o, i) => <option key={i} value={valueOf(o)}>{norm(textOf(o))}</option>));
  }
  // Nhãn chọn kiểu nguồn: select trong suốt phủ lên chữ hiển thị giá trị → cập nhật chữ khi chọn.
  if (node.t === 'label' && !st.scope?.onPick) {
    const select = node.c.find((c): c is RefNode => isEl(c) && c.t === 'select');
    if (select) return <PickLabel key={key} node={node} select={select} st={st} render={render} propsOf={propsOf} />;
  }
  // Như nguồn: bận không đến thì ẩn phần chọn số vé.
  if (hasClass(node, 'lx-seats') && f.attending === 'no') return null;
  if (isSeat(node)) {
    const n = Number(norm(textOf(node))), on = f.seats === n;
    return createElement('button', { ...props(), type: 'button', className: on ? 'on' : '', 'aria-checked': on, onClick: () => f.setSeats(n) }, ...kids());
  }
  if (node.t === 'button' && a.role === 'radio') {
    const side = sideOfText(textOf(node));
    const base = classes(node).filter((c) => c !== 'on').join(' ');
    const on = side ? f.side === side : f.attending === (f.info.attButtons.indexOf(node) === 1 ? 'no' : 'yes');
    const click = () => (side ? f.setSide(side) : f.setAttending(f.info.attButtons.indexOf(node) === 1 ? 'no' : 'yes'));
    return createElement('button', { ...props(), type: 'button', className: `${base} ${on ? 'on' : ''}`.trim(), 'aria-checked': on, onClick: click }, ...kids());
  }
  if (node.t === 'button' && a.type === 'submit') {
    const att = f.info.submits.length >= 2 ? (f.info.submits.indexOf(node) === 1 ? 'no' : 'yes') : undefined;
    return createElement('button', { ...props(), type: 'submit', disabled: f.busy, 'data-ref-att': att }, ...kids());
  }
  const statusTarget = f.status?.error ? f.info.alertEl || f.info.statusEl : f.info.statusEl || f.info.alertEl;
  if (node === f.info.statusEl || node === f.info.alertEl) return createElement(node.t, props(), node === statusTarget ? f.status?.text || '' : '');
  return undefined;
}

function PickLabel({ node, select, st, render, propsOf }: { node: RefNode; select: RefNode; st: RenderState; render: RenderFn; propsOf: (n: RefNode, k: string) => Record<string, unknown> | null }) {
  const options = select.c.filter(isEl).filter((o) => o.t === 'option');
  const first = options.find((o) => 'selected' in o.a) || options[0];
  const initial = first ? norm(textOf(first)) : '';
  const [text, setText] = useState(initial);
  const inner: RenderState = { ...st, scope: { ...st.scope, onPick: setText } };
  const children = node.c.map((c, i) => {
    if (isEl(c) && c !== select && initial && norm(textOf(c)).startsWith(initial)) {
      return render({ ...c, c: c.c.map((x) => (typeof x === 'string' && norm(x) === initial ? raw(text) : x)) }, `p-${i}`, inner);
    }
    return render(c, `p-${i}`, inner);
  });
  return createElement('label', propsOf(node, 'pick'), ...children);
}

function RefForm({ node, st, render, propsOf }: { node: RefNode; st: RenderState; render: RenderFn; propsOf: (n: RefNode, k: string) => Record<string, unknown> | null }) {
  const { w, mode, guest } = useCard();
  const ref = useRef_();
  const formNode=useMemo(()=>configureRsvpForm(node,w.rsvp,!isDemo(w)),[node,w.rsvp.askPhone,w.rsvp.askCount]);
  const info = useMemo(() => analyzeForm(formNode), [formNode]);
  const isWish = (n: RefNode): boolean => (n.t === 'textarea' && /^(text|msg)$/.test(n.a.name || '')) || n.c.some((c) => isEl(c) && isWish(c));
  const kind: FormScope['kind'] = isWish(node) ? 'wishes' : 'rsvp';
  const [attending, setAttending] = useState<'yes' | 'no'>(info.initial);
  const [seats, setSeats] = useState(1);
  const [side, setSide] = useState<string>(guest?.side || '');
  const [status, setStatus] = useState<FormScope['status']>(null);
  const [busy, setBusy] = useState(false);
  const say = (text: string, error = false) => setStatus({ text, error });
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) ?? '').trim();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    // Ô bẫy chống spam: có chữ thì bỏ qua lặng lẽ.
    if (get('website')) { say(kind === 'wishes' ? 'Cảm ơn bạn! Lời chúc đã được gửi.' : 'Cảm ơn bạn! Hẹn gặp bạn trong ngày vui nhé.'); return; }
    const name = get('name') || get('from');
    if (kind === 'wishes') {
      const message = get('text') || get('msg');
      if (!name || !message) return say('Bạn nhập tên và lời chúc giúp mình nhé', true);
      const clear = () => form.querySelectorAll('textarea').forEach((t) => (t.value = ''));
      if (mode !== 'live') {
        ref?.addWish({ id: `xem-thu-${Date.now()}`, wedding: w.slug, name, message, side: (guest?.side || '') as PersonSide, createdAt: new Date().toISOString(), approved: true, hidden: false });
        clear();
        return say('Bản xem thử — lời chúc không được lưu.');
      }
      setBusy(true);
      try {
        const wish = await api.wish(w.slug, { name, message, side: guest?.side || side || undefined });
        clear();
        if (wish.approved) { ref?.addWish(wish); say('Cảm ơn bạn! Lời chúc đã được gửi tới cô dâu chú rể.'); }
        else say('Đã gửi! Lời chúc sẽ hiện sau khi cô dâu chú rể duyệt.');
      } catch (err) { say((err as Error).message, true); } finally { setBusy(false); }
      return;
    }
    if (!name) return say('Bạn nhập tên giúp mình nhé', true);
    const viaButton = submitter?.getAttribute('data-ref-att') as 'yes' | 'no' | null;
    const att: 'yes' | 'no' = viaButton || (fd.has('att') ? (get('att') === 'no' ? 'no' : 'yes') : attending);
    const count = att === 'yes' ? Math.max(1, Math.min(20, Math.round(info.seatButtons.length ? seats : Number(get('count')) || 1))) : 0;
    const extras = [...info.selects.values()].filter((s) => !s.special).map(({ name: n, label }) => (get(n) ? `${label || n}: ${get(n)}` : '')).filter(Boolean);
    const message = [get('note'), ...extras].filter(Boolean).join(' · ');
    if (mode !== 'live') return say('Cảm ơn bạn! Bản xem thử — phản hồi sẽ không được lưu.');
    setBusy(true);
    try {
      await api.rsvp(w.slug, { name, phone:get('phone'), side: (get('side') || side || guest?.side || '') as PersonSide, attending: att, count, message, guestCode: guest?.code });
      say(att === 'yes' ? 'Cảm ơn bạn! Hẹn gặp bạn trong ngày vui nhé.' : 'Cảm ơn bạn! Tiếc quá, hẹn gặp bạn dịp khác nhé.');
    } catch (err) { say((err as Error).message, true); } finally { setBusy(false); }
  };
  const scope: FormScope = { kind, attending, setAttending, seats, setSeats, side, setSide, status, busy, info, guestName: guest?.name || '' };
  const inner: RenderState = { ...st, scope: { ...st.scope, form: scope, skip: node } };
  const children = formNode.c.map((c, i) => render(c, `f-${i}`, inner));
  // Form nguồn không có ô trạng thái thì thêm một dòng để báo kết quả.
  const extra = !info.statusEl && !info.alertEl ? <p key="msg" className="lx-msg" role="status" aria-live="polite">{status?.text || ''}</p> : null;
  return createElement('form', { ...(propsOf(node, 'form') || {}), noValidate: true, onSubmit: submit, 'data-ref-form': kind }, ...children, extra);
}

// ───────────── Bảng trượt (viết lời chúc, xác nhận, hộp quà) theo markup lx-sheet nguồn ─────────────
const el = (t: string, a: Record<string, string>, ...c: (RefNode | string)[]): RefNode => ({ t, a, c });
function sheetNode(kind: SheetKind, w: WeddingData, hasGuestSide: boolean): RefNode {
  if (kind === 'wishes') return el('form', { class: 'lx-form' },
    el('label', {}, 'Tên của bạn', el('input', { type: 'text', name: 'name', maxlength: '60', autocomplete: 'name', placeholder: 'Ví dụ: Minh Phạm' })),
    el('label', {}, 'Lời chúc', el('textarea', { name: 'text', rows: '3', maxlength: '300', placeholder: 'Đôi lời chúc gửi cô dâu chú rể…' })),
    el('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }),
    el('button', { class: 'lx-btn lx-submit', type: 'submit' }, 'Gửi lời chúc'),
    el('p', { class: 'lx-msg', role: 'status', 'aria-live': 'polite' }));
  if (kind === 'rsvp') return el('form', { class: 'lx-form' },
    ...(w.rsvp.deadline ? [el('p', { class: 'lx-note' }, raw(`Vui lòng phản hồi trước ngày ${dotDate(w.rsvp.deadline, '.')}`))] : []),
    el('label', {}, 'Họ và tên', el('input', { type: 'text', name: 'name', maxlength: '60', autocomplete: 'name', placeholder: 'Ví dụ: Minh Phạm' })),
    el('div', { class: 'lx-choice', role: 'radiogroup', 'aria-label': 'Bạn có tham dự không' },
      el('button', { class: 'on', type: 'button', role: 'radio' }, 'Sẽ đến'), el('button', { type: 'button', role: 'radio' }, 'Rất tiếc')),
    ...(w.rsvp.askCount ? [el('label', {}, 'Số người tham dự (tính cả bạn)', el('input', { type: 'number', name: 'count', min: '1', max: '20', inputmode: 'numeric', value: '1' }))] : []),
    el('label', {}, 'Lời nhắn', el('textarea', { name: 'note', rows: '2', maxlength: '200' })),
    ...(hasGuestSide ? [] : [el('div', { class: 'tx-side', role: 'radiogroup', 'aria-label': 'Bạn là khách của' }, el('span', {}, 'Bạn là khách của'),
      el('div', {}, el('button', { class: 'tx-side-b', type: 'button', role: 'radio' }, 'Nhà trai'), el('button', { class: 'tx-side-b', type: 'button', role: 'radio' }, 'Nhà gái')))]),
    el('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }),
    el('button', { class: 'lx-btn lx-submit', type: 'submit' }, 'Gửi xác nhận'),
    el('p', { class: 'lx-msg', role: 'status', 'aria-live': 'polite' }));
  return el('div', { class: 'lx-gift', 'data-ref-gifttabs': '' },
    el('div', { class: 'lx-tabs', role: 'tablist', 'aria-label': 'Chọn nhà' }, el('button', { type: 'button', role: 'tab', 'data-src-tag': 'button' }, 'Nhà trai'), el('button', { type: 'button', role: 'tab', 'data-src-tag': 'button' }, 'Nhà gái')),
    el('div', { class: 'lx-gift-card', role: 'tabpanel' },
      el('div', { class: 'lx-qr' }, el('div', { 'data-ref-qr': 'tab' }, 'Tải ảnh QR ngân hàng hoặc nhập số tài khoản')),
      el('dl', {}, el('dt', {}, 'Ngân hàng'), el('dd', {}, '—'), el('dt', {}, 'Số tài khoản'), el('dd', { class: 'lx-acc' }, '—'), el('dt', {}, 'Chủ tài khoản'), el('dd', {}, '—')),
      el('span', { class: 'lx-btn lx-copy', 'data-src-tag': 'button' }, 'Sao chép số tài khoản')));
}
const SHEET_TITLE: Record<SheetKind, string> = { rsvp: 'Xác nhận tham dự', wishes: 'Gửi lời chúc', gift: 'Mừng cưới' };

export function ReferenceSheet() {
  const { w, guest } = useCard();
  const ref = useRef_();
  const { run } = useSectionRenderer();
  const kind = ref?.sheet;
  useEffect(() => {
    if (!kind) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && ref?.closeSheet();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind, ref]);
  if (!kind || !ref) return null;
  return (
    <div className="lx-sheet is-open ref-sheet" role="dialog" aria-modal="true" aria-label={SHEET_TITLE[kind]}>
      <span className="lx-sheet-bg" aria-hidden="true" onClick={ref.closeSheet} />
      <div className="lx-sheet-in">
        <span className="lx-sheet-grip" aria-hidden="true" />
        <button type="button" className="lx-sheet-x" aria-label="Đóng" onClick={ref.closeSheet}>✕</button>
        <h3>{SHEET_TITLE[kind]}</h3>
        {run(sheetNode(kind, w, !!guest?.side), `sheet-${kind}`)}
      </div>
    </div>
  );
}
