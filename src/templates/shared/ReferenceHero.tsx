import { cloneElement, createElement, isValidElement, useContext, useEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { listAssets } from '../../assets/registry';
import { FullscreenCtx, useCard } from '../../card/ctx';
import { dotDate } from '../../lib/date';
import {referenceStyle} from '../style';
import { bindDemoEvent, bindDemoNames, bindEventText, bindText, dateBits, eventIndex, hasDemoDeadline, markOwnNames, ownNameNode, replaceDemoDates, replaceDemoDeadline, sourceView, weddingView, type SourceData } from '../bind';
import generated from '../generated/heroes.json';
import '../generated/heroes.css';
import './reference.css';
import { RefCountdown, isDashCountdown } from './ReferenceCountdown';
import { userPhotos } from './album';
import { plainText, splitText, type SplitKind } from './splitText';

/** Nút DOM nguồn đã làm sạch. `#raw`: chữ đã gắn dữ liệu, dựng nguyên văn (không thay chữ mẫu nữa). */
export type RefNode = { t: string; a: Record<string, string>; c: (RefNode | string)[] };
export type LayoutKind = 'gate' | 'hero' | 'section' | 'extra';
type LayoutEntry = { k: LayoutKind; node?: RefNode };
export type RefTemplate = {
  rootClass: string; rootStyle?: string; layout?: LayoutEntry[]; hero: RefNode; heroOpen?: RefNode | null; gateOpen?: RefNode | null; gate: RefNode | null;
  sectionClasses: Record<string, string>; preview?: Record<string, string>; revealPairs?: [string, string][];
};
export const templates = generated as unknown as Record<string, RefTemplate>;
for (const t of Object.values(templates)) {
  const { gate, hero, heroOpen, gateOpen, layout } = t;
  for (const root of [gate, hero, heroOpen, gateOpen, ...(layout || []).map((l) => l.node)]) if (root) markOwnNames(root);
}
export const hasReferenceHero = (id: string) => !!templates[id];
export const referenceRootClass = (id: string) => templates[id]?.rootClass || '';
/** Biến CSS inline của tpl-root nguồn (đã đổi URL sang file cục bộ khi sinh). */
export const referenceRootStyle = (id: string): CSSProperties => {
  const style: Record<string, string> = {};
  for (const decl of (templates[id]?.rootStyle || '').split(/;(?![^(]*\))/)) {
    const i = decl.indexOf(':');
    if (i > 0) style[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
  }
  return style as CSSProperties;
};
export const referenceSectionClass = (id: string, section: string) => templates[id]?.sectionClasses[section] || '';
export const hasReferenceGate = (id: string) => !!templates[id]?.gate;
/** Bìa có nút mở nằm ngay trong bìa ([data-opener]); sau khi bấm dựng trạng thái đã mở của nguồn. */
export const hasHeroOpener = (id: string) => !!templates[id]?.heroOpen;
/** Màn mở không bị gỡ sau khi mở (vd vintage-1: màn mở là bìa) — dựng trạng thái đã mở quan sát từ nguồn. */
export const hasGateOpen = (id: string) => !!templates[id]?.gateOpen;
/** Cặp [lớp phần tử, lớp trạng thái] mà runtime nguồn thêm khi phần tử cuộn tới. */
export const referenceRevealPairs = (id: string) => templates[id]?.revealPairs || [];
/** Thứ tự phần tử cấp đầu dưới tpl-root của nguồn: màn mở, bìa, từng phần nội dung, phần trang trí xen giữa. */
export function referenceLayout(id: string): { k: LayoutKind; index: number; dock: boolean; node?: RefNode }[] {
  const layout = templates[id]?.layout || [{ k: 'hero' as const }];
  return layout.map((l, index) => ({ k: l.k, index, node: l.node, dock: l.k === 'extra' && /(^|\s)dk(\s|$)/.test(l.node?.a.class || '') }));
}
/** Tập vai trò (rsvp, wishes, gift…) có trong phần nội dung nguồn. */
export function referenceRoles(id: string): Set<string> {
  const roles = new Set<string>();
  const text = (n: RefNode | string): string => (typeof n === 'string' ? n : n.c.map(text).join(' '));
  const visit = (n: RefNode | string) => {
    if (typeof n === 'string') return;
    if (n.a['data-ref-role']) roles.add(n.a['data-ref-role']);
    // Nút mở bảng trượt của nguồn (vd "Xác nhận tham dự" aria-haspopup=dialog) cũng là chỗ khách RSVP/chúc/mừng.
    if (n.t === 'button' || n.a['data-src-tag'] === 'button') {
      const label = `${n.a['aria-label'] || ''} ${text(n)}`.toLowerCase();
      if (/xác nhận tham dự|^\s*xác nhận\s*$|^\s*rsvp\s*$/.test(label)) roles.add('rsvp');
      if (/viết lời chúc|gửi lời chúc/.test(label) || /(^|\s)lx-write(\s|$)/.test(n.a.class || '')) roles.add('wishes');
      if (/mừng cưới|hộp quà|gửi quà/.test(label)) roles.add('gift');
    }
    n.c.forEach(visit);
  };
  for (const l of templates[id]?.layout || []) if (l.k === 'section' && l.node) visit(l.node);
  return roles;
}

const firstClass = (n: RefNode) => (n.a.class || '').split(/\s+/)[0];
/**
 * Trạng thái đã mở chỉ đổi thuộc tính hoặc bớt tối đa một phần tử ở mỗi nút (vang-do, vintage-1): trả cây đã mở
 * giữ đúng vị trí phần tử cũ ('' chỗ đã bớt) để React giữ nguyên DOM — chuyển tiếp CSS của nguồn chạy được.
 * Cấu trúc khác hẳn (nhung-hy, o-liu) trả null: dựng lại cây mới.
 */
function alignOpen(closed: RefNode | string, open: RefNode | string): RefNode | string | null {
  if (typeof closed === 'string' || typeof open === 'string') return typeof closed === typeof open ? open : null;
  if (closed.t !== open.t || firstClass(closed) !== firstClass(open)) return null;
  const children: (RefNode | string)[] = [];
  let next = 0, removed = 0;
  for (const child of closed.c) {
    const match = next < open.c.length ? alignOpen(child, open.c[next]) : null;
    if (match !== null) { children.push(match); next++; }
    else if (++removed > 1) return null;
    else children.push('');
  }
  return next === open.c.length ? { t: open.t, a: open.a, c: children } : null;
}
/** Lớp nguồn thêm trễ sau khi mở (vang-do: stage thêm "grow" sau 2,3 giây). */
const LATE_OPEN: Record<string, { cls: string; ms: number }> = { 'vang-do': { cls: 'style_grow__Xyass', ms: 2300 } };
/**
 * Nút đĩa than có data-music-toggle (hong-phan, chunk 9972 component A): khi đang phát đĩa thêm lớp quay (spin), cần gạt thêm armOn,
 * thêm khối nốt nhạc (notes) trước dòng gợi ý và dòng gợi ý đổi chữ. Khoá là lớp đầu của phần tử nguồn.
 */
const VINYL_TOGGLE: Record<string, { on: Record<string, string>; notes: string; hint: string }> = {
  'hong-phan': { on: { style_vinyl__KXTgZ: 'style_spin__9uvGJ', style_arm__ndjQY: 'style_armOn__aZnYU' }, notes: 'style_notes__aUURL', hint: 'style_vinylHint__riNvD' },
};
/** Nút có data-music-toggle mà không phải nút mở thiệp (data-opener) là nút bật/tắt nhạc. */
export const isMusicToggle = (a: Record<string, string>) => a['data-music-toggle'] !== undefined && a['data-opener'] === undefined;
const hasToggle = (n: RefNode | string): boolean => typeof n !== 'string' && (isMusicToggle(n.a) || n.c.some(hasToggle));
/** Phần nội dung thứ index có nút bật/tắt nhạc (chỉ phần này cần biết trạng thái phát để dựng lại). */
export const sectionHasMusicToggle = (id: string, index: number) => { const node = templates[id]?.layout?.[index]?.node; return !!node && hasToggle(node); };
const withoutClass = (node: RefNode | string, cls: string): RefNode | string => typeof node === 'string' ? node
  : { t: node.t, a: node.a.class?.includes(cls) ? { ...node.a, class: node.a.class.split(/\s+/).filter((c) => c !== cls).join(' ') } : node.a, c: node.c.map((c) => withoutClass(c, cls)) };

const textCount = (node: RefNode | string): number => typeof node === 'string' ? (node.trim() ? 1 : 0) : node.c.reduce((n, c) => n + textCount(c), 0);
// Ảnh thay thế (bốn file 404 ở nguồn) không được dựng: trang nguồn thật cũng không hiển thị gì ở đó.
const assetByPath = new Map(listAssets().filter(a => !a.replacementFor).map(a => { try { return [new URL(a.sourceUrl).pathname, a.localUrl] as const; } catch { return ['', ''] as const; } }));
const tagAllow = new Set(('div section header footer main article aside nav span p h1 h2 h3 h4 h5 h6 small b strong em i u s q sup sub mark time label ul ol li dl dt dd blockquote cite figure figcaption img br hr a ' +
  'form input textarea select option button fieldset legend ' +
  'svg path circle ellipse rect line polyline polygon g defs symbol use clippath mask pattern lineargradient radialgradient stop text tspan textpath filter fedropshadow fegaussianblur feoffset feflood fecomposite feblend femerge femergenode fecolormatrix').split(' '));
const VOID_TAGS = new Set(['img', 'br', 'hr', 'input']);
// HTMLParser hạ chữ thường; SVG phân biệt hoa thường nên phải trả lại đúng tên.
const tagNames: Record<string, string> = { clippath: 'clipPath', lineargradient: 'linearGradient', radialgradient: 'radialGradient', textpath: 'textPath', fedropshadow: 'feDropShadow', fegaussianblur: 'feGaussianBlur', feoffset: 'feOffset', feflood: 'feFlood', fecomposite: 'feComposite', feblend: 'feBlend', femerge: 'feMerge', femergenode: 'feMergeNode', fecolormatrix: 'feColorMatrix' };
const attributeNames: Record<string, string> = { class: 'className', viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio', pathlength: 'pathLength', patternunits: 'patternUnits', patterntransform: 'patternTransform', patterncontentunits: 'patternContentUnits', gradientunits: 'gradientUnits', gradienttransform: 'gradientTransform', spreadmethod: 'spreadMethod', stddeviation: 'stdDeviation', startoffset: 'startOffset', textlength: 'textLength', lengthadjust: 'lengthAdjust', maskunits: 'maskUnits', clippathunits: 'clipPathUnits', maxlength: 'maxLength', tabindex: 'tabIndex', inputmode: 'inputMode', autocomplete: 'autoComplete', novalidate: 'noValidate', readonly: 'readOnly', enterkeyhint: 'enterKeyHint', for: 'htmlFor' };
const reactAttr = (name: string) => attributeNames[name] || (name.startsWith('aria-') || name.startsWith('data-') ? name : name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()));

/** Đếm các số "12" của một khối ngày: số đầu là ngày (monthFirst: là tháng); đã gặp "Tháng 12" thì số còn lại là ngày. */
export type DateParts = { index: number; monthFirst?: boolean; monthDone?: boolean };
const dateGroups = new WeakMap<RefNode, DateParts | null>();
const textRuns = (n: RefNode | string): string[] => (typeof n === 'string' ? (n.trim() ? [n.trim()] : []) : n.c.flatMap(textRuns));
/** Khối không gắn .date nhưng chỉ gồm các số ngày/tháng/năm demo ("12 12 2026", "'26 12 12", "12.12"): đếm như phần tử ngày. */
function dateGroup(node: RefNode): DateParts | undefined {
  let found = dateGroups.get(node);
  if (found === undefined) {
    const runs = textRuns(node).filter((r) => !/^[.·/'’—-]+$/.test(r));
    found = runs.filter((r) => r === '12').length === 2 && runs.every((r) => r === '12' || r === '2026' || r === '26') ? { index: 0, monthFirst: runs[0] !== '12' } : null;
    dateGroups.set(node, found);
  }
  return found ? { ...found } : undefined;
}

/** Trạng thái truyền xuống khi dựng cây nguồn. */
export interface RenderState {
  parentClass: string;
  slot: string;
  dateParts?: DateParts;
  /** Ngày (YYYY-MM-DD) cho chữ ngày tháng trong nhánh này; mặc định ngày cưới chính. */
  dateISO?: string;
  /** Chữ liền trước trong cùng phần tử cha ("Tháng" + "12" → tháng). */
  prev?: string;
  /** Dựng phần nội dung: bật các quy tắc riêng của section. */
  section?: boolean;
  /** Móc cho phần tử đặc biệt (form, đếm ngược, quà…); trả undefined để dựng mặc định. */
  hook?: (node: RefNode, key: string, st: RenderState) => ReactNode | undefined;
  /** Móc cho chữ (vd số đếm ngược); trả undefined để dùng quy tắc thay chữ mẫu. */
  text?: (value: string, st: RenderState) => string | undefined;
  /** Dữ liệu riêng của móc (form, tab quà, vai trò section…). */
  scope?: Record<string, unknown>;
  /** Đang dựng trạng thái trước khi mở thiệp (màn mở, hoặc bìa có nút mở chưa bấm). */
  gate?: boolean;
  /** Đã mở nhưng chưa tới lúc nguồn bật hoa lá (LATE_OPEN): data-on vẫn "0". */
  dormant?: boolean;
  /** Bên trong nút nhạc nguồn (.lx-music). */
  music?: boolean;
  /** Bên trong phần tử data-fx-split: chữ được tách thành mảnh để chạy hiệu ứng. */
  split?: SplitKind;
  /** Bên trong nút bật/tắt nhạc có data-music-toggle (đĩa than). */
  toggle?: boolean;
  /** Vị trí ảnh của nhánh này theo data-edit-photo nguồn: cover, album.N, groom, bride. */
  photo?: string;
}

// Nguồn đặt --k = min(1, chiều cao bìa / chiều cao "màn" thiết kế) bằng ResizeObserver (nhung-hy, o-liu).
const fitObservers = new WeakMap<HTMLElement, ResizeObserver>();
const fitScale = (el: HTMLElement | null) => {
  if (!el || fitObservers.has(el) || typeof ResizeObserver === 'undefined') return;
  const screen = Array.from(el.children).find(c => /(^|\s)style_screen__/.test(String(c.className))) as HTMLElement | undefined;
  if (!screen) return;
  const update = () => { const h = screen.offsetHeight; if (h) el.style.setProperty('--k', String(Math.min(1, el.clientHeight / h))); };
  const ro = new ResizeObserver(update); ro.observe(el); fitObservers.set(el, ro); update();
};

/** Nút và biểu tượng lấy từ DOM nguồn; vòng tròn theo tỷ lệ chiều dài đã cuộn. */
function DockTop({ node, render, st }: { node: RefNode; render: (node: RefNode | string, key: string, st: RenderState) => ReactNode; st: RenderState }) {
  const button = useRef<HTMLButtonElement>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const el = button.current;
    if (!el) return;
    const scroller = (el.closest('.ref-shell') || el.closest('.card-scroll')) as HTMLElement | null;
    const target = scroller || window;
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = scroller ? scroller.scrollTop : window.scrollY;
      const max = scroller ? scroller.scrollHeight - scroller.clientHeight : document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, top / max) : 0);
    };
    const scroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    target.addEventListener('scroll', scroll, { passive: true });
    return () => { target.removeEventListener('scroll', scroll); cancelAnimationFrame(frame); };
  }, []);
  const ring = node.c[0];
  const adjusted = typeof ring === 'object' ? { ...ring, c: ring.c.map((c, i) => typeof c === 'object' && i === 1 ? { ...c, a: { ...c.a, 'stroke-dashoffset': String(2 * Math.PI * 26 * (1 - progress)) } } : c) } : ring;
  const scrollTop = () => {
    const scroller = button.current?.closest('.ref-shell') || button.current?.closest('.card-scroll');
    (scroller || window).scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return <button ref={button} type="button" className={`dk-btn dk-top${progress > .06 ? ' show' : ''}`} aria-label="Lên đầu thiệp" tabIndex={progress > .06 ? 0 : -1} onClick={scrollTop}>
    {render(adjusted, 'dock-ring', st)}{node.c.slice(1).map((child, i) => render(child, `dock-icon-${i}`, st))}
  </button>;
}

/** Bộ dựng cây DOM nguồn gắn dữ liệu thiệp; dùng chung cho bìa, màn mở và các phần nội dung. */
/** toggleId: mẫu có nút đĩa than ở phần nội dung (templateId để trống nên bộ dựng phần không gắn dữ liệu theo nguồn). */
export function useReferenceRenderer(playing = false, musicHint = false, templateId = '', toggleOn = playing, toggleId = templateId) {
  const { w, guest, lunar } = useCard();
  const canSplit = useContext(FullscreenCtx) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const names = w.brideFirst ? { groom: w.bride.name || '', bride: w.groom.name || '' } : { groom: w.groom.name || '', bride: w.bride.name || '' };
  // Tên Việt: chữ lồng lấy chữ cái của tên gọi (từ cuối), "Văn Hoàng" → H.
  const lastInitial = (name: string) => name.trim().split(/\s+/).pop()?.charAt(0) || '';
  const lastWord = (name: string) => name.trim().split(/\s+/).pop() || '';
  const sourceData = (templates[templateId] as (RefTemplate & { data?: SourceData }) | undefined)?.data;
  const srcView = sourceData ? sourceView(sourceData) : null;
  // Phần nội dung dựng với templateId trống: dữ liệu demo (để nhận ra chữ demo không gắn khoá) lấy theo toggleId.
  const demoData = (templates[toggleId] as (RefTemplate & { data?: SourceData }) | undefined)?.data;
  const { mode } = useCard();
  const userView = weddingView(w, names, mode !== 'live');
  const given = (v: string) => (mode === 'live' ? v : lastWord(v));
  const initials = `${lastInitial(names.groom)}${lastInitial(names.bride)}`;
  // Ảnh demo của nguồn → ảnh tương ứng của thiệp (bìa, album, ảnh hai bên); bản xem mẫu có thêm ảnh chung của nguồn.
  const demoImages = (w as typeof w & { demoImages?: Record<string, string> }).demoImages || {};
  const demoImage = (file: string, slot = '') => {
    // Bản xem mẫu: đúng ảnh nguồn của vị trí đó.
    if (demoImages[file]) return demoImages[file];
    // Thiệp thật: theo vị trí ảnh nguồn đánh dấu.
    if (slot === 'cover') return w.cover;
    const gallery = userPhotos(w);
    const albumSlot = slot.match(/^album\.(\d+)$/);
    if (albumSlot) return gallery.length ? gallery[Number(albumSlot[1]) % gallery.length] : w.cover;
    const storySlot = slot.match(/^story\.(\d+)$/);
    if (storySlot) return w.story[Number(storySlot[1])]?.photo || w.cover;
    if (slot === 'groom') return w.groom.photo || w.cover;
    if (slot === 'bride') return w.bride.photo || w.cover;
    if (file === 'bia.webp') return w.cover;
    const album = file.match(/^album-0?(\d+)\.webp$/);
    if (album) return gallery.length ? gallery[(Number(album[1]) - 1) % gallery.length] : w.cover;
    if (file === 'shared/chong.webp') return demoImages[file] || w.groom.photo || w.cover;
    if (file === 'shared/vo.webp') return demoImages[file] || w.bride.photo || w.cover;
    return demoImages[file] || w.cover || gallery[0] || '';
  };
  const replaceText = (value: string, st: RenderState): string => {
    const out = replaceTextCore(value, st);
    // Giữ khoảng trắng đầu/cuối của đoạn chữ nguồn (vd "Văn Hoàng " <em>&</em> " Thị Lan" ở thẻ phong bì o-liu): mất khoảng trắng làm xuống dòng sai.
    if (!out || out === value) return out;
    const lead = value.match(/^\s*/)![0], trail = value.match(/\s*$/)![0];
    return (/^\s/.test(out) ? '' : lead) + out + (/\s$/.test(out) ? '' : trail);
  };
  const replaceTextCore = (value: string, st: RenderState): string => {
    const { parentClass, slot, dateParts } = st;
    const iso = st.dateISO || w.mainDate;
    const { day, month, year, weekday, weekdayEn } = dateBits(iso);
    const trimmed = value.trim();
    if (!trimmed) return value;
    if (/invio/i.test(trimmed)) return '';
    // Khoá ev:eN ở bìa/màn mở là chỉ số của nguồn; phần nội dung đã đổi sang chỉ số của thiệp ở bước prepare.
    const eventKey = slot.match(/^ev:e(\d+)\./);
    const userSlot = eventKey && !st.section ? slot.replace(/^ev:e\d+/, `ev:e${eventIndex(w, demoData, Number(eventKey[1]))}`) : slot;
    // Gắn theo cách trình bày của nguồn (bind.ts): "Văn Hoàng" → tên ngắn, "Hoàng" → tên gọi, "SÁNG" → buổi…
    if (slot && srcView) {
      const bound = eventKey ? bindEventText(userSlot, value, () => srcView(slot), userView, iso) : bindText(slot, value, srcView, userView);
      if (bound !== undefined) return bound;
    }
    if (slot === 'groom.shortName') return names.groom;
    if (slot === 'bride.shortName') return names.bride;
    const eventSlot=userSlot.match(/^ev:e(\d+)\.(title|time|venue|address)$/);
    if(eventSlot){const event=w.events[Number(eventSlot[1])-1]||w.events[w.events.length-1];return event?.[eventSlot[2] as 'title'|'time'|'venue'|'address']||'';}
    // Tên khách demo: link chung không có tên khách thì gọi "Quý khách" (để trống sẽ thành "Kính mời:", " ơi, tụi mình cưới rồi"); giữa câu thì nói "bạn" như nguồn.
    if (trimmed === 'Anh Minh') return guest?.name || 'Quý khách';
    if (value.includes('Anh Minh')) return value.replace(/Anh Minh/g, () => guest?.name || 'bạn');
    // Chữ không gắn khoá: dữ liệu demo nguồn là "Văn Hoàng"/"Thị Lan"; dạng một từ là tên gọi (từ cuối).
    if (trimmed === 'Văn Hoàng') return names.groom;
    if (trimmed === 'Hoàng') return given(names.groom);
    if (trimmed === 'Thị Lan') return names.bride;
    if (trimmed === 'Lan') return given(names.bride);
    if (trimmed === 'HL') return initials;
    if (trimmed === 'H') return initials[0] || '';
    if (trimmed === 'L') return initials[1] || '';
    { const named = bindDemoNames(value, names, given); if (named !== undefined) return named; }
    if (/như sen nở giữa đầm/i.test(trimmed)) return w.quote;
    if (/^Tức ngày/i.test(trimmed)) return lunar ? `Tức ${lunar.replace(/^Ngày/, 'ngày').replace(/(ngày|tháng) 0(\d)/g, '$1 $2')}` : '';
    if (hasDemoDeadline(value)) return replaceDemoDeadline(value, w.rsvp.deadline);
    // Địa điểm / "địa điểm · địa chỉ" / thành phố của sự kiện demo mà không gắn data-edit.
    { const line = bindDemoEvent(replaceDemoDates(value, iso), demoData, w); if (line !== undefined) return line; }
    if (trimmed === '18:00') return w.mainTime || '';
    // Số hiệu chuyến bay của sao-bang: chữ lồng + ngày tháng.
    if (trimmed === 'HL-1212') return `${initials}-${day}${month}`;
    if (/^thứ bảy$/i.test(trimmed)) return trimmed === trimmed.toUpperCase() ? weekday.toUpperCase() : weekday;
    if (trimmed === 'SAT') return weekdayEn;
    if (trimmed === '2026') return year;
    if (trimmed === '26') return year.slice(-2);
    if (trimmed === '12') {
      if (st.prev && /^tháng$/i.test(st.prev)) { if (dateParts) dateParts.monthDone = true; return month; }
      if (st.prev && /^ngày$/i.test(st.prev)) return day;
      if (!dateParts) return /month|thang/i.test(parentClass) ? month : day;
      if (dateParts.monthDone) return day;
      return (++dateParts.index === 1) !== !!dateParts.monthFirst ? day : month;
    }
    return replaceDemoDates(value, iso).replace(/18:00/g, () => w.mainTime || '');
  };
  /** Thuộc tính React từ thuộc tính nguồn; trả null khi ảnh không có bản cục bộ (không dựng phần tử). */
  const propsOf = (node: RefNode, key: string, photo = ''): Record<string, unknown> | null => {
    const slot = node.a['data-edit-photo'] || photo;
    const props: Record<string, unknown> = { key };
    for (const [name, value] of Object.entries(node.a)) {
      if (name === 'src') {
        if (/^(\/uploads\/|\/reference\/|data:|blob:)/.test(value)) { props.src = value; continue; }
        let pathname = ''; try { pathname = new URL(value, 'https://invio.click').pathname; } catch { /* ignore invalid path */ }
        props.src = pathname.includes('/demo/') ? demoImage(pathname.replace(/.*\/demo\//, ''), slot) : assetByPath.get(pathname) || '';
        if (!props.src) return null;
      } else if (name === 'style') {
        props.style=referenceStyle(value,url=>{
          let path='';try{path=new URL(url,'https://invio.click').pathname;}catch{return undefined;}
          return path.includes('/demo/')?demoImage(path.replace(/.*\/demo\//,''),slot):assetByPath.get(path);
        }) as CSSProperties;
      } else if (name === 'hidden') props.hidden = true;
      else if (name === 'href') { if (/^(#|https:\/\/)/.test(value)) props.href = value; }
      else if (name === 'checked' || name === 'selected' || name === 'value' || name === 'data-ref-own') continue; // form do móc quản lý; dấu nội bộ
      else if (name !== 'xmlns') props[reactAttr(name)] = value;
    }
    return props;
  };
  const render = (node: RefNode | string, key: string, st: RenderState): ReactNode => {
    if (typeof node === 'string' || node.t === '#raw') {
      const value = typeof node === 'string' ? st.text?.(node, st) ?? replaceText(node, st) : node.c.join('');
      return st.split ? splitText(value, st.split, key) : value;
    }
    if (w.brideFirst && 'data-ref-own' in node.a) node = ownNameNode(node, w, mode);
    if (st.hook) { const hooked = st.hook(node, key, st); if (hooked !== undefined) return hooked; }
    if (!tagAllow.has(node.t)) return null;
    const props = propsOf(node, key, st.photo);
    if (!props) return null;
    const cls = node.a.class || '';
    if (/(^|\s)dk-top(\s|$)/.test(cls)) return <DockTop key={key} node={node} render={render} st={st} />;
    if (/(^|\s)dk-music(\s|$)/.test(cls)) {
      Object.assign(props, { className: `${cls} ${playing ? 'on' : ''}`, role: 'button', tabIndex: 0, 'aria-pressed': playing, 'aria-label': playing ? 'Tắt nhạc' : 'Bật nhạc' });
    }
    if (playing && /(^|\s)dk-slash(\s|$)/.test(cls)) return null;
    const isLx = /(^|\s)lx-music(\s|$)/.test(cls);
    // Nguồn chỉ thêm lớp musicOn (biểu tượng quay) khi đang phát; DOM lưu trữ chụp lúc đang phát nên lớp này nằm sẵn trong cây.
    if (isLx) Object.assign(props, { className: `${playing ? cls : cls.replace(/\s*style_musicOn__[\w-]+/, '')} ${playing ? 'on' : ''}`.trim(), 'aria-pressed': playing, 'aria-label': playing ? 'Tắt nhạc' : 'Bật nhạc' });
    // Nút đĩa than: aria-pressed theo trạng thái phát, lớp quay/cần gạt/nốt nhạc/chữ gợi ý như nguồn.
    const vinyl = VINYL_TOGGLE[toggleId];
    const toggleBtn = node.t === 'button' && isMusicToggle(node.a);
    if (toggleBtn) Object.assign(props, { 'aria-pressed': toggleOn, 'aria-label': toggleOn ? 'Tắt nhạc' : 'Bật nhạc' });
    const vinylOn = st.toggle && toggleOn && vinyl?.on[firstClass(node)];
    if (vinylOn) props.className = `${cls.trim()} ${vinylOn}`;
    // Icon nhạc nguồn bỏ nét gạch chéo khi đang phát.
    if (playing && st.music && node.t === 'path' && node.a.d === 'M3 3l18 18') return null;
    if (node.t === 'button') {
      if (!props.type) props.type = 'button';
      // Nút trang trí ở bìa/màn mở: cả màn mở đã là nút nên bỏ khỏi thứ tự Tab (trừ nút nhạc).
      if (node.a['data-opener'] !== undefined) Object.assign(props, { 'aria-label': 'Mở thiệp' });
      else if (st.gate && templates[templateId]?.gateOpen && !isLx) Object.assign(props, { tabIndex: 0, 'aria-label': 'Mở phong bì thư mời' });
      else if (!st.section && !isLx && !/(^|\s)dk-/.test(cls)) props.tabIndex = -1;
    }
    // data-on="0" của nguồn chỉ giữ khi thiệp còn đóng; sau khi mở nguồn chuyển thành "1".
    if (props['data-on'] !== undefined && !st.gate) props['data-on'] = st.dormant ? '0' : '1';
    if (props.style && typeof props.style === 'object' && '--k' in (props.style as Record<string, unknown>)) props.ref = fitScale;
    // Slot tên chỉ áp khi phần tử có đúng một đoạn chữ; phần tử bọc "Hoàng & Lan" thay theo từng đoạn.
    const ownSlot = node.a['data-edit'] && textCount(node) === 1 ? node.a['data-edit'] : '';
    const edit = node.a['data-edit'] ? ownSlot : st.slot;
    const parts = node.a['data-edit']?.endsWith('.date') ? { index: 0 } : dateGroup(node) || st.dateParts;
    // Bìa/màn mở: nhãn trợ năng mang tên demo; khoá sự kiện trỏ sang sự kiện khác chỉ số thì ghi lại (phần nội dung đã làm ở prepare).
    if (!st.section) {
      // Chỉ ghi đè khi thật sự có dữ liệu demo: nhãn của nút nhạc/nút mở đã được đặt theo trạng thái ở trên.
      for (const name of ['aria-label', 'alt']) { const label = node.a[name]; const bound = label ? bindDemoNames(label, names, given) ?? bindDemoEvent(label, demoData, w) : undefined; if (bound !== undefined) props[name] = bound; }
      const k = node.a['data-edit']?.match(/^ev:e(\d+)\./)?.[1];
      if (k && eventIndex(w, demoData, Number(k)) !== Number(k)) props['data-ref-ev'] = String(eventIndex(w, demoData, Number(k)));
    }
    const ownSplit = canSplit ? node.a['data-fx-split'] as SplitKind | undefined : undefined;
    let prev = '';
    let children = node.c.map((child, i) => {
      const out = render(child, `${key}-${i}`, { ...st, parentClass: cls, slot: edit, dateParts: parts, prev, split: ownSplit || st.split, music: st.music || isLx, toggle: st.toggle || toggleBtn, photo: node.a['data-edit-photo'] || st.photo });
      if (typeof child === 'string' && child.trim()) prev = child.trim();
      return out;
    });
    if (st.toggle && toggleOn && vinyl && firstClass(node) === vinyl.hint) children = ['Chạm đĩa để tắt nhạc'];
    if (toggleBtn && toggleOn && vinyl) {
      const at = node.c.findIndex((c) => typeof c !== 'string' && firstClass(c) === vinyl.hint);
      if (at >= 0) children.splice(at, 0, createElement('span', { key: 'vinyl-notes', className: vinyl.notes, 'aria-hidden': 'true' }, ...['♪', '♫', '♪'].map((n, i) => createElement('i', { key: i }, n))));
    }
    if (musicHint && /(^|\s)dk-in(\s|$)/.test(cls)) children.unshift(createElement('span', { key: 'dk-hint', className: 'dk-hint', 'aria-hidden': 'true' }, 'Chạm để bật nhạc ♪'));
    if (ownSplit) props['aria-label'] = plainText(children).replace(/\s+/g, ' ').trim();
    return createElement(tagNames[node.t] || node.t, props, ...(VOID_TAGS.has(node.t) ? [] : children));
  };
  return { render, replaceText, propsOf, names, demoImage };
}

export function ReferenceHero({ id, gate = false, part, playing = false, heroOpened = false, musicHint = false, leaving = false, gateOpened = false, vinylOn = false }: { id: string; gate?: boolean; part?: 'hero' | 'gate' | number; playing?: boolean; heroOpened?: boolean; musicHint?: boolean; leaving?: boolean; gateOpened?: boolean; vinylOn?: boolean }) {
  // vinylOn: thiệp không bật nhạc → nguồn không có nút nhạc ở dock, nút đĩa chỉ đổi trạng thái hiển thị (state O của chunk 9972).
  const { render } = useReferenceRenderer(playing, musicHint, id, playing || vinylOn);
  const template = templates[id];
  const late = LATE_OPEN[id];
  const [lateDone, setLateDone] = useState(false);
  useEffect(() => {
    setLateDone(false);
    if (!late || !heroOpened || (part ?? (gate ? 'gate' : 'hero')) !== 'hero') return;
    const timer = window.setTimeout(() => setLateDone(true), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : late.ms);
    return () => clearTimeout(timer);
  }, [late, heroOpened, part, gate]);
  if (!template) return null;
  const which = part ?? (gate ? 'gate' : 'hero');
  const openable = which === 'hero' && !!template.heroOpen;
  if (which === 'gate' && gateOpened && template.gateOpen) {
    const kept = template.gate && alignOpen(template.gate, template.gateOpen);
    return <>{kept ? render(kept, `${id}-gate`, { parentClass: '', slot: '' }) : render(template.gateOpen, `${id}-gate-open`, { parentClass: '', slot: '' })}</>;
  }
  const opened = openable && heroOpened;
  const kept = opened ? alignOpen(template.hero, template.heroOpen!) : null;
  const openNode = kept && late && !lateDone ? withoutClass(kept, late.cls) : kept;
  const node = which === 'gate' ? template.gate : which === 'hero' ? (opened ? (openNode as RefNode | null) || template.heroOpen! : template.hero) : template.layout?.[which]?.node;
  if (!node) return null;
  // Khối chen giữa (extra) có đếm ngược "--" (tu-dang): cùng móc đếm ngược như phần nội dung.
  const extraHook: RenderState['hook'] = typeof which === 'number' ? (n, key, st) => {
    if (st.scope?.skip === n || !isDashCountdown(n)) return undefined;
    return <RefCountdown key={key} node={n} st={{ ...st, scope: { ...st.scope, skip: n } }} render={render} />;
  } : undefined;
  const element = render(node, `${id}-${which}${opened && !openNode ? '-open' : ''}`, { parentClass: '', slot: '', gate: which === 'gate' || (openable && !heroOpened), dormant: !!(openNode && late && !lateDone), hook: extraHook });
  if (which !== 'gate' || !element || typeof element !== 'object') return <>{element}</>;
  if (template.gateOpen) return isValidElement(element) ? cloneElement(element as ReactElement<Record<string, unknown>>, { 'data-reference-gate': '' }) : null;
  // Màn mở là nút mở thiệp: thêm vai trò cho bàn phím/trình đọc màn hình, giữ nguyên DOM nguồn.
  return isValidElement(element) ? cloneElement(element as ReactElement<Record<string, unknown>>, { role: 'button', tabIndex: 0, 'aria-label': 'Mở thiệp', 'data-reference-gate': '', className: `${String((element as ReactElement<{ className?: string }>).props.className || '')}${leaving ? ' is-leaving' : ''}`.trim(), 'aria-busy': leaving || undefined }) : null;
}
