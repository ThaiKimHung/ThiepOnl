import { createElement, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, type UIEvent } from 'react';
import type { CardMode } from '../../card/ctx';
import type { WeddingData } from '../../lib/types';
import { templates, type RefNode, type RenderState } from './ReferenceHero';
import { isDemo, mapPhotoSlots, userPhotos } from './album';
import { ReferenceGallery } from './ReferenceGallery';
import { useLightbox } from './ReferenceLightbox';
import './ReferenceAlbum.css';

/*
 * Album của các mẫu tham chiếu, chép hành vi theo chunk nguồn (bảng: docs/reference/albums.md).
 * Thiệp thật: mỗi ảnh của người dùng một ô, lặp lại kiểu khung theo chỉ số như nguồn.
 * Bản xem mẫu: giữ nguyên cây nguồn, chỉ gắn thêm tương tác.
 */

type Render = (node: RefNode | string, key: string, st: RenderState) => ReactNode;
type PropsOf = (node: RefNode, key: string, photo?: string) => Record<string, unknown> | null;
export type AlbumCtx = { id: string; w: WeddingData; mode: CardMode; render: Render; propsOf: PropsOf; demoImage: (file: string, slot?: string) => string };
export type AlbumProps = AlbumCtx & { node: RefNode; st: RenderState; nodeKey: string; photos: string[]; demo: boolean; still: boolean };
type Open = (index: number, opener: HTMLElement | null) => void;
/** Thuộc tính React gắn thêm cho từng nút trong cây. */
export type Extras = Map<RefNode, Record<string, unknown>>;

// ───────────── Tiện ích cây ─────────────
const isEl = (n: RefNode | string): n is RefNode => typeof n !== 'string';
export const kids = (n: RefNode) => n.c.filter(isEl);
const classList = (n: RefNode) => (n.a.class || '').split(/\s+/).filter(Boolean);
export const has = (n: RefNode, c: string) => classList(n).includes(c);
export function find(n: RefNode, test: (x: RefNode) => boolean): RefNode | undefined {
  if (test(n)) return n;
  for (const c of kids(n)) { const found = find(c, test); if (found) return found; }
  return undefined;
}
const byTag = (n: RefNode, tag: string) => find(n, (x) => x.t === tag);
const raw = (v: string): RefNode => ({ t: '#raw', a: {}, c: [v] });
const pad = (v: number) => String(v).padStart(2, '0');
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const withClasses = (n: RefNode, list: string[]): RefNode => ({ ...n, a: { ...n.a, class: list.filter(Boolean).join(' ') } });
const withStyle = (n: RefNode, style: string): RefNode => ({ ...n, a: { ...n.a, style: [n.a.style, style].filter(Boolean).join(';') } });
const replaceChild = (n: RefNode, from: RefNode | undefined, to: RefNode[]): RefNode => ({ ...n, c: n.c.flatMap((c) => (c === from ? to : [c])) });
const text = (n: RefNode, value: string): RefNode => ({ ...n, c: [raw(value)] });

const slotOf = (n: RefNode): number | undefined => {
  const found = find(n, (x) => /^album\.\d+$/.test(x.a['data-edit-photo'] || ''));
  return found ? Number(found.a['data-edit-photo'].slice(6)) : undefined;
};
/** Ô thứ index: bản sao của ô nguồn, trỏ sang ảnh index và đánh số lại nhãn. */
function retarget(source: RefNode, index: number): RefNode {
  const relabel = (n: RefNode): RefNode => {
    const a = { ...n.a };
    for (const name of ['aria-label', 'alt']) if (a[name]) a[name] = a[name].replace(/\d+/, String(index + 1));
    return { ...n, a, c: n.c.map((c) => (isEl(c) ? relabel(c) : c)) };
  };
  const out = relabel(slotOf(source) === undefined ? { ...source, a: { ...source.a, 'data-edit-photo': 'album.0' } } : source);
  return mapPhotoSlots(out, () => `album.${index}`);
}
type Item = { node: RefNode; index: number };
/** Danh sách ô: bản xem mẫu giữ nguyên, thiệp thật đúng `count` ô lặp kiểu của nguồn. */
function itemsOf(p: AlbumProps, source: RefNode[], count = p.photos.length): Item[] {
  if (p.demo) return source.map((node, i) => ({ node, index: slotOf(node) ?? i }));
  return Array.from({ length: count }, (_, i) => ({ node: retarget(source[i % source.length], i), index: i }));
}
const live = (p: AlbumProps) => (p.demo ? {} : { 'data-ref-live': '' });
const album = (p: AlbumProps) => ({ 'data-ref-album': '', ...live(p) });

/** Ô là nút của nguồn: bấm mở trình chiếu. */
export const opens = (open: Open, index: number) => ({ 'data-ref-open': index, onClick: (e: { currentTarget: HTMLElement }) => open(index, e.currentTarget) });
/** Ô không phải <button> (nguồn gắn onClick lên figure/div): thêm vai trò và phím cho bàn phím. */
const actsAsButton = (open: Open, index: number) => ({
  ...opens(open, index), role: 'button', tabIndex: 0, 'aria-label': `Trình chiếu từ ảnh ${index + 1}`, 'aria-hidden': undefined,
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(index, e.currentTarget); } },
});

/** Dựng cây, chèn thuộc tính của `extras` vào đúng nút; nút khác dựng như thường. */
export function draw(p: Pick<AlbumProps, 'render' | 'propsOf' | 'st' | 'nodeKey'>, root: RefNode, extras: Extras, key = p.nodeKey): ReactNode {
  const outer = p.st.hook;
  const hook: RenderState['hook'] = (node, k, state) => {
    const extra = extras.get(node);
    if (!extra) return outer?.(node, k, state);
    const props = p.propsOf(node, k, state.photo);
    if (!props) return null;
    const merged = { ...props, ...(node.t === 'button' ? { type: 'button' } : {}), ...extra };
    if (node.t === 'img') return createElement('img', merged);
    const photo = node.a['data-edit-photo'] || state.photo;
    return createElement(node.t, merged, ...node.c.map((c, i) => p.render(c, `${k}-${i}`, { ...state, parentClass: node.a.class || '', photo })));
  };
  if (!extras.has(root)) extras.set(root, {});
  return p.render(root, key, { ...p.st, scope: { ...p.st.scope, inAlbum: true }, hook });
}

/** Đang nằm trong khung nhìn (để tự chạy như nguồn). */
function useVisible(ref: RefObject<Element>, threshold: number) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, threshold]);
  return visible;
}
/** Vuốt ngang quá `min` px → tiến/lùi; nuốt luôn cú click sinh ra sau khi vuốt. */
function useSwipe(move: (delta: number) => void, min = 40) {
  const start = useRef<number | null>(null);
  const swiped = useRef(false);
  return {
    swiped,
    handlers: {
      onPointerDown: (e: PointerEvent) => { start.current = e.clientX; swiped.current = false; },
      onPointerCancel: () => { start.current = null; },
      onPointerUp: (e: PointerEvent) => {
        if (start.current === null) return;
        const delta = e.clientX - start.current;
        start.current = null;
        if (Math.abs(delta) > min) { swiped.current = true; move(delta < 0 ? 1 : -1); }
      },
    },
  };
}

// ───────────── Lưới/dải ảnh: lx-al, lx-af, tx-gal ─────────────
type ItemRule = (item: RefNode, index: number, count: number, source: RefNode[]) => RefNode;
/** Thay figcaption của ô (có thể nằm sâu trong slide). */
const caption = (item: RefNode, fn: (c: RefNode) => RefNode): RefNode => (item.t === 'figcaption' ? fn(item) : { ...item, c: item.c.map((c) => (isEl(c) ? caption(c, fn) : c)) });
const variant = (item: RefNode, name: string) => withClasses(item, ['lx-af-it', name]);
const HG = { main: 'style_gMain__G6R20', arch: 'style_gArch__rioe7', wide: 'style_gWide__19e0r', mini: 'style_gMini__mUXxr', half: 'style_gHalf__dJ_Vt' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const KEO_CAPTIONS = ['lần đầu hẹn hò', 'cười muốn xỉu', 'đi đâu cũng có nhau', 'cả nhà cùng cười', 'chụp lén nè', 'ngày anh ngỏ lời', 'sắp về chung nhà!'];
const KEO_TILT = ['style_t0__nAPh6', 'style_t1__R1Ppd', 'style_t2__3q3dN', 'style_t3__91ZV1', 'style_t4__QAx0q', 'style_t5__OcF1o', 'style_t6__hewY1'];
const TINH = ['style_aArch__RXscJ', 'style_aRect__NtF8D', 'style_aStrip__WRNnj', 'style_aRect2__DNYaI', 'style_aArch2__XqsXb', 'style_aCircle__FITpX'];
const TAP_CHI_2 = ['style_frame0__lZrXM', 'style_frame1__LvlZQ', 'style_frame2__WHh_l', 'style_frame3__eARtD', 'style_frame4__7r1MF', 'style_frame5__tUzFH'];
/**
 * Kiểu khung theo chỉ số của từng mẫu `lx-af` (hàm item(i) trong chunk nguồn). Nguồn để trống ô lẻ cuối hàng;
 * ở đây ô lẻ cuối được cho chiếm cả hàng/căn giữa.
 */
const ITEM_RULES: Record<string, ItemRule> = {
  // song-hy-kim: ảnh đầu rộng, mỗi ảnh thứ ba cao hai hàng.
  style_album__L4YID: (item, i, n) => {
    const wide = 'style_aWide__JiW32', tall = 'style_aTall__Ejdpn';
    if (i === 0 || (n === 2 && i === 1)) return variant(item, wide);
    if (i % 3 !== 0) return variant(item, '');
    return variant(item, i === n - 1 ? wide : i === n - 2 ? '' : tall);
  },
  // keo-ngot: ảnh đầu cả hàng (CSS), nghiêng theo i % 7.
  style_album__djGg9: (item, i, n) => {
    const out = caption(variant(item, KEO_TILT[i % 7]), (c) => text(c, KEO_CAPTIONS[i % 7]));
    return i === n - 1 && i % 2 === 1 ? withStyle(out, 'grid-column:span 2') : out;
  },
  // hoang-gia: khung chính, vòm, ngang, ba ô nhỏ, còn lại nửa hàng.
  style_gallery__gw72i: (item, i, n, source) => {
    let name = i === 0 ? HG.main : i === 1 ? HG.arch : i === 2 ? HG.wide : i < 6 ? HG.mini : HG.half;
    if ((n === 4 && i === 3) || (i >= 6 && i === n - 1 && (i - 6) % 2 === 0)) name = HG.arch;
    if (n === 5 && i >= 3) name = HG.half;
    const wideNote = source[2] && byTag(source[2], 'em');
    return caption(variant(item, name), (c) => ({ ...c, c: [{ t: 'span', a: {}, c: [raw(`No. ${ROMAN[i] ?? i + 1}`)] }, ...(i === 2 && wideNote ? [wideNote] : [])] }));
  },
  // tinh-khoi: sáu khung lặp lại.
  style_album__67CTc: (item, i, n) => {
    const out = variant(item, TINH[i % 6]);
    return i === n - 1 && (i % 6 === 0 || i % 6 === 3) ? withStyle(out, 'margin-left:auto;margin-right:auto;margin-top:0') : out;
  },
  // tap-chi-2: sáu khung đầu, sau đó frameMore.
  style_album__QtHN4: (item, i, n) => {
    const lone = i === n - 1 && (i === 1 || i === 4 || (i >= 6 && (i - 6) % 2 === 0));
    const out = caption(variant(item, lone ? TAP_CHI_2[3] : i < 6 ? TAP_CHI_2[i] : 'style_frameMore__5gLdk'), (c) => text(c, `${pad(i + 1)} · TẠP CHÍ 2`));
    return { ...out, a: { ...out.a, 'data-fx-delay': String(Math.min(i, 6) / 10) } };
  },
};

/**
 * do-son (lưới 3 cột, ô 1 và 8 của mỗi cụm 12 to gấp đôi): giãn ô cuối cho kín hàng.
 */
function fillGrid3(item: RefNode, index: number, count: number): RefNode {
  const big = (i: number) => i % 12 === 0 || i % 12 === 7;
  const full = 'grid-column:1/-1;grid-row:auto;aspect-ratio:4/3';
  if (count <= 2) return withStyle(item, full);
  // Ô to chỉ còn đúng một ô nhỏ đi sau thì không đủ cao hai hàng: cả hai thành ô ngang.
  if (big(count - 2) && index >= count - 2) return withStyle(item, full);
  if (index !== count - 1) return item;
  if (big(index)) return withStyle(item, full);
  const rest = range(0, count).reduce((cells, i) => cells + (big(i) ? 4 : 1), 0) % 3;
  return rest === 1 ? withStyle(item, 'grid-column:1/-1;aspect-ratio:2/1') : rest === 2 ? withStyle(item, 'grid-column:span 2;aspect-ratio:2/1') : item;
}

function GridAlbum(p: AlbumProps) {
  const strip = has(p.node, 'lx-al') ? kids(p.node).find((c) => has(c, 'lx-al-track'))! : p.node;
  const source = kids(strip);
  const rule = classList(p.node).map((c) => ITEM_RULES[c]).find(Boolean);
  const list = itemsOf(p, source).map(({ node, index }) => {
    if (p.demo) return { node, index };
    if (has(p.node, 'lx-al-grid3')) return { node: fillGrid3(node, index, p.photos.length), index };
    // luc-bao (hai cột so le): một ảnh thì nằm giữa.
    if (has(p.node, 'lx-al-stagger') && p.photos.length === 1) return { node: withStyle(node, 'column-span:all;width:64%;margin-left:auto;margin-right:auto'), index };
    if (has(p.node, 'tx-gal-editorial')) return { node: caption(node, (c) => text(c, pad(index + 1))), index };
    return { node: rule ? rule(node, index, p.photos.length, source) : node, index };
  });
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  for (const { node, index } of list) {
    extras.set(node, { 'data-ref-photo': index });
    const button = byTag(node, 'button');
    if (button) extras.set(button, opens(open, index));
  }
  // kem-sua (lx-al-slides): số đếm theo vị trí cuộn, nút trước/sau cuộn từng ảnh.
  const slides = has(p.node, 'lx-al-slides');
  const track = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(0);
  const total = list.length;
  const go = (to: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(total - 1, to)) * el.clientWidth, behavior: reduced() ? 'auto' : 'smooth' });
  };
  const newStrip = { ...strip, c: list.map((x) => x.node) };
  extras.set(newStrip, { ...album(p), ...(slides ? { ref: track, onScroll: (e: UIEvent<HTMLElement>) => setCurrent(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth || 1))) } : {}) });
  let root: RefNode = newStrip;
  if (strip !== p.node) {
    const nav = kids(p.node).find((c) => has(c, 'lx-al-nav'));
    let newNav: RefNode | undefined;
    if (nav && total > 1) {
      const [prev, label, next] = kids(nav);
      const count = text(label, `${pad(current + 1)} / ${pad(total)}`);
      newNav = { ...nav, c: [prev, count, next] };
      extras.set(prev, { disabled: current <= 0, onClick: () => go(current - 1) });
      extras.set(next, { disabled: current >= total - 1, onClick: () => go(current + 1) });
    }
    root = { ...p.node, c: p.node.c.flatMap((c) => (c === strip ? [newStrip] : c === nav ? (newNav ? [newNav] : []) : [c])) };
  }
  return <>{draw(p, root, extras)}{lightbox}</>;
}

// ───────────── Khung trượt/lật từng ảnh (Swiper ở nguồn): thien-ha, tap-chi, vintage-1 ─────────────
/** Thay lần lượt các số trong chú thích: số thứ nhất là ảnh hiện tại, số thứ hai là tổng. */
function numberCaption(n: RefNode, values: string[]): RefNode {
  let k = 0;
  const walk = (x: RefNode): RefNode => ({ ...x, c: x.c.map((c) => (isEl(c) ? walk(c) : /\d+/.test(c) && k < values.length ? raw(c.replace(/\d+/g, (m) => values[k++] ?? m)) : c)) });
  return walk(n);
}
function SlideAlbum(p: AlbumProps) {
  const flip = has(p.node, 'swiper');
  const swiper = flip ? p.node : find(p.node, (n) => has(n, 'swiper'))!;
  const wrapper = find(swiper, (n) => has(n, 'swiper-wrapper'))!;
  const list = itemsOf(p, kids(wrapper)).map(({ node, index }) => ({ index, node: p.demo ? node : caption(node, (c) => numberCaption(c, [pad(index + 1), pad(p.photos.length)])) }));
  const total = list.length;
  const [current, setCurrent] = useState(0);
  const [turned, setTurned] = useState(false);
  const hover = useRef(false);
  const root = useRef<HTMLElement>(null);
  const visible = useVisible(root, 0.2);
  const { open, lightbox, isOpen } = useLightbox(p.photos);
  const move = (delta: number) => { setTurned(true); setCurrent((i) => (i + delta + total) % total); };
  const { swiped, handlers } = useSwipe(move);
  useEffect(() => {
    if (p.still || !visible || isOpen || total < 2 || reduced()) return;
    const timer = window.setInterval(() => {
      if (hover.current || document.hidden) return;
      setTurned(true);
      setCurrent((i) => (i + 1) % total);
    }, flip ? 4500 : 5200);
    return () => clearInterval(timer);
    // current: bấm/vuốt thì đếm lại từ đầu.
  }, [p.still, visible, isOpen, total, flip, current]);
  const extras: Extras = new Map();
  const slides = list.map(({ node, index }, i) => {
    const on = i === current;
    const slide = { ...node };
    extras.set(slide, {
      'data-ref-photo': index, 'data-ref-current': on, 'aria-hidden': on ? undefined : true,
      ...(flip && turned && on ? { className: `${slide.a.class} ref-flip-in` } : {}),
    });
    const button = byTag(slide, 'button');
    if (button) extras.set(button, {
      ...(on ? { 'data-ref-open': index } : { tabIndex: -1 }),
      onClick: (e: { currentTarget: HTMLElement }) => { if (swiped.current) { swiped.current = false; return; } open(index, e.currentTarget); },
    });
    return slide;
  });
  const newWrapper = { ...wrapper, c: slides };
  extras.set(newWrapper, { ...album(p), ...(current ? { style: { transform: `translate3d(${-100 * current}%,0,0)`, transitionDuration: flip ? '0ms' : '300ms' } } : { style: turned && !flip ? { transitionDuration: '300ms' } : undefined }) });
  const stageProps = { ref: root, ...handlers, onPointerEnter: () => { hover.current = true; }, onPointerLeave: () => { hover.current = false; }, 'data-ref-swipe': '' };
  let tree: RefNode;
  if (flip) {
    tree = replaceChild(p.node, wrapper, [newWrapper]);
    extras.set(tree, stageProps);
  } else {
    const newSwiper = replaceChild(swiper, wrapper, [newWrapper]);
    extras.set(newSwiper, stageProps);
    const controls = find(p.node, (n) => has(n, 'v1-album-controls'));
    let newControls: RefNode[] = [];
    if (controls && total > 1) {
      const [prev, count, next] = kids(controls);
      extras.set(prev, { onClick: () => move(-1) });
      extras.set(next, { onClick: () => move(1) });
      newControls = [{ ...controls, c: [prev, numberCaption(count, [pad(current + 1), pad(total)]), next] }];
    }
    tree = { ...p.node, c: p.node.c.flatMap((c) => (c === swiper ? [newSwiper] : c === controls ? newControls : [c])) };
  }
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

// ───────────── nhung-do: quạt ảnh ─────────────
function FanAlbum(p: AlbumProps) {
  const fan = kids(p.node).find((c) => has(c, 'style_fan__YhKZf'))!;
  const nav = kids(p.node).find((c) => has(c, 'style_fanNav__YYVJE'));
  const source = kids(fan);
  const list = itemsOf(p, source);
  const total = list.length;
  const [current, setCurrent] = useState(() => Math.min(2, Math.max(0, total - 1)));
  const go = (to: number) => setCurrent(Math.max(0, Math.min(total - 1, to)));
  const { swiped, handlers } = useSwipe((d) => go(current + d));
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  const cards = list.map(({ node, index }, i) => {
    const s = i - current, d = Math.abs(s);
    const card = { ...node };
    extras.set(card, {
      'data-ref-photo': index,
      style: { transform: `translateX(calc(-50% + ${40 * s}%)) rotateY(${-24 * s}deg) rotateZ(${3 * s}deg) scale(${1 - 0.13 * Math.min(d, 3)})`, zIndex: 20 - d, opacity: d > 3 ? 0 : 1 - 0.2 * d, filter: d >= 2 ? 'blur(1px) saturate(.8)' : undefined, pointerEvents: d > 3 ? 'none' : undefined },
    });
    const button = byTag(card, 'button');
    if (button) extras.set(button, {
      'aria-label': s === 0 ? `Xem lớn ảnh ${index + 1}` : `Chuyển tới ảnh ${index + 1}`,
      'data-ref-open': s === 0 ? index : undefined,
      tabIndex: d > 3 ? -1 : undefined,
      onClick: (e: { currentTarget: HTMLElement }) => { if (swiped.current) { swiped.current = false; return; } if (s === 0) open(index, e.currentTarget); else go(i); },
    });
    return card;
  });
  const newFan = { ...fan, c: cards };
  extras.set(newFan, { ...album(p), ...handlers });
  let newNav: RefNode[] = [];
  if (nav) {
    const [prev, dots, num, next] = kids(nav);
    const dot = kids(dots)[0];
    const newDots = { ...dots, c: Array.from({ length: total }, (_, i) => withClasses(dot, [i === current ? 'style_on__tdIxj' : ''])) };
    extras.set(prev, { disabled: current === 0, onClick: () => go(current - 1) });
    extras.set(next, { disabled: current >= total - 1, onClick: () => go(current + 1) });
    // Nguồn giới hạn 12 ảnh; nhiều hơn thì các chấm xuống dòng cho khỏi tràn.
    if (total > 12) extras.set(newDots, { 'data-ref-many': '' });
    newNav = [{ ...nav, c: [prev, newDots, text(num, `${pad(current + 1)} / ${pad(total)}`), next] }];
  }
  const tree = { ...p.node, c: p.node.c.flatMap((c) => (c === fan ? [newFan] : c === nav ? newNav : [c])) };
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

// ───────────── ngoc-trai: nhật ký 7 ô + "Xem thêm N ảnh" ─────────────
const DIARY = { w: 'style_dw___TvO_', h: 'style_dh__daTNG', t: 'style_dt__pVlXj', q: 'style_dq__CnV6C' };
const DIARY_PATTERN = ['w', 'h', 'h', 't', 'q', 'q', 'w'] as const;
function DiaryAlbum(p: AlbumProps) {
  const diary = kids(p.node).find((c) => has(c, 'style_diary__0lXXP'))!;
  const more = kids(p.node).find((c) => has(c, 'style_diMore__5_fIN'));
  const shown = Math.min(p.photos.length, DIARY_PATTERN.length);
  const list = itemsOf(p, kids(diary), shown).map(({ node, index }) => {
    if (p.demo) return { node, index };
    // Ô nửa hàng đứng lẻ ở cuối thì cho chiếm cả hàng.
    const kind = index === shown - 1 && (index === 1 || index === 4) ? 'w' : DIARY_PATTERN[index];
    return { index, node: withClasses(node, ['style_di__ZOweG', DIARY[kind]]) };
  });
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  for (const { node, index } of list) {
    extras.set(node, { 'data-ref-photo': index });
    const button = byTag(node, 'button');
    if (button) extras.set(button, opens(open, index));
  }
  const newDiary = { ...diary, c: list.map((x) => x.node) };
  extras.set(newDiary, album(p));
  const rest = p.photos.length - list.length;
  let newMore: RefNode[] = [];
  if (more && rest > 0) {
    const button = p.demo ? { ...more } : text(more, `Xem thêm ${rest} ảnh`);
    extras.set(button, { onClick: (e: { currentTarget: HTMLElement }) => open(list.length, e.currentTarget) });
    newMore = [button];
  }
  const tree = { ...p.node, c: p.node.c.flatMap((c) => (c === diary ? [newDiary] : c === more ? newMore : [c])) };
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

// ───────────── hoai-niem: cuộn phim tự chạy + lưới 5 ảnh ─────────────
function RollAlbum(p: AlbumProps) {
  const list = itemsOf(p, kids(p.node)).map(({ node, index }) => {
    if (p.demo) return { node, index };
    const no = find(node, (n) => has(n, 'style_rollNo__yk_Ac'));
    const replace = (n: RefNode): RefNode => (n === no ? text(n, String(index + 1)) : { ...n, c: n.c.map((c) => (isEl(c) ? replace(c) : c)) });
    return { node: replace(node), index };
  });
  const roll = useRef<HTMLElement>(null);
  const touched = useRef(0);
  const touch = () => { touched.current = Date.now(); };
  const visible = useVisible(roll, 0.3);
  const { open, lightbox, isOpen } = useLightbox(p.photos);
  useEffect(() => {
    if (p.still || !visible || isOpen || reduced()) return;
    const timer = window.setInterval(() => {
      const el = roll.current;
      if (!el || document.hidden || Date.now() - touched.current < 6000) return;
      const width = el.querySelector('button')?.offsetWidth || 250;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: end ? 0 : (Math.round(el.scrollLeft / width) + 1) * width, behavior: 'smooth' });
    }, 2800);
    return () => clearInterval(timer);
  }, [p.still, visible, isOpen]);
  const extras: Extras = new Map();
  for (const { node, index } of list) extras.set(node, { 'data-ref-photo': index, ...opens(open, index) });
  const tree = { ...p.node, c: list.map((x) => x.node) };
  extras.set(tree, { ...album(p), ref: roll, onPointerDown: touch, onTouchStart: touch, onWheel: touch });
  return <>{draw(p, tree, extras)}{lightbox}</>;
}
function FiveGrid(p: AlbumProps) {
  const grid = kids(p.node).find((c) => has(c, 'style_gridIn__QA0MW'))!;
  const source = kids(grid);
  const shown = Math.min(p.photos.length, source.length);
  const list = itemsOf(p, source, shown).map(({ node, index }) => {
    // Số ô chẵn: ô cuối đứng lẻ → cho rộng cả hàng như ô đầu.
    const lone = !p.demo && shown % 2 === 0 && index === shown - 1;
    return { index, node: lone ? withClasses(node, [...classList(node), 'style_wide__EEKp_']) : node };
  });
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  for (const { node, index } of list) extras.set(node, { 'data-ref-photo': index, ...opens(open, index) });
  const newGrid = { ...grid, c: list.map((x) => x.node) };
  extras.set(newGrid, album(p));
  return <>{draw(p, replaceChild(p.node, grid, [newGrid]), extras)}{lightbox}</>;
}

// ───────────── hy-su-vintage: ảnh lớn + dải ảnh nhỏ ─────────────
function ThumbAlbum(p: AlbumProps) {
  const main = kids(p.node).find((c) => c.t === 'button')!;
  const strip = kids(p.node).find((c) => has(c, 'style_thumbs__MabO3'))!;
  const list = itemsOf(p, kids(strip));
  const total = list.length;
  const [current, setCurrent] = useState(0);
  const root = useRef<HTMLElement>(null);
  const thumbs = useRef<HTMLElement>(null);
  const visible = useVisible(root, 0.15);
  const { open, lightbox, isOpen } = useLightbox(p.photos);
  useEffect(() => {
    if (p.still || !visible || isOpen || total < 2 || reduced()) return;
    const timer = window.setInterval(() => setCurrent((i) => (i + 1) % total), 3600);
    return () => clearInterval(timer);
  }, [p.still, visible, isOpen, total]);
  useEffect(() => {
    const el = thumbs.current, item = el?.children[current] as HTMLElement | undefined;
    if (el && item && el.scrollWidth > el.clientWidth) el.scrollTo({ left: el.scrollLeft + item.getBoundingClientRect().left - el.getBoundingClientRect().left, behavior: reduced() ? 'auto' : 'smooth' });
  }, [current]);
  const extras: Extras = new Map();
  const buttons = list.map(({ node, index }, i) => {
    const button = withClasses(node, [i === current ? 'style_thumbActive__vyq_5' : '']);
    extras.set(button, { 'data-ref-photo': index, 'aria-current': i === current, onClick: () => setCurrent(i) });
    return button;
  });
  const newStrip = { ...strip, c: buttons };
  extras.set(newStrip, { ...album(p), ref: thumbs });
  const photo = kids(main).find((c) => find(c, (n) => n.t === 'img'))!;
  const shownPhoto = mapPhotoSlots(photo, () => `album.${current}`);
  const img = byTag(shownPhoto, 'img')!;
  extras.set(img, { src: p.photos[current], alt: `Ảnh album ${current + 1}`, key: `main-${current}` });
  const small = kids(main).find((c) => c.t === 'small');
  const newMain = { ...main, c: main.c.flatMap((c) => (c === photo ? [shownPhoto] : c === small ? [numberCaption(small!, [pad(current + 1), pad(total)])] : [c])) };
  extras.set(newMain, { 'aria-label': `Mở ảnh ${current + 1} trong album`, 'data-ref-open': current, onClick: (e: { currentTarget: HTMLElement }) => open(current, e.currentTarget) });
  const tree = { ...p.node, c: p.node.c.map((c) => (c === main ? newMain : c === strip ? newStrip : c)) };
  extras.set(tree, { ref: root });
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

// ───────────── Ghép ô cố định: lặp lại cả cụm cho đủ số ảnh ─────────────
const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
/** Nhiều cụm thì bọc chung một khối (xếp dọc). */
const stack = (blocks: RefNode[]): RefNode[] => (blocks.length > 1 ? [{ t: 'div', a: { class: 'ref-album-stack' }, c: blocks }] : blocks);
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/** sao-bang: chòm sao 6 vị trí; nguồn chỉ lấy 6 ảnh đầu, ở đây thêm chòm mới cho các ảnh sau. */
function Constellation(p: AlbumProps) {
  const cons = kids(p.node).find((c) => has(c, 'style_cons__8ZXq0'))!;
  const set = kids(cons).find((c) => has(c, 'lx-af'))!;
  const stars = kids(set);
  const lines = kids(cons).find((c) => c.t === 'svg');
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  /** Chiều cao (theo % bề ngang) mà k ngôi sao đầu dùng tới, trong khung cao 130. */
  const HEIGHT = [0, 50, 52, 84, 94, 118, 130];
  const block = (figures: Item[]): RefNode => {
    const k = figures.length;
    const trim = (n: RefNode): RefNode => (n.t === 'polyline' ? { ...n, a: { ...n.a, points: (n.a.points || '').trim().split(/\s+/).slice(0, k).join(' ') } } : { ...n, c: n.c.map((c) => (isEl(c) ? trim(c) : c)) });
    for (const { node, index } of figures) {
      extras.set(node, { 'data-ref-photo': index });
      const button = byTag(node, 'button');
      if (button) extras.set(button, opens(open, index));
    }
    const out = { ...cons, c: cons.c.map((c) => (c === set ? { ...set, c: figures.map((f) => f.node) } : c === lines && !p.demo ? trim(lines!) : c)) };
    if (!p.demo && k < 6) extras.set(out, { style: { marginBottom: `calc(${(HEIGHT[k] - 130) / 100} * min(100%, 400px))` } });
    return out;
  };
  const blocks = p.demo ? [block(itemsOf(p, stars))] : chunks(range(0, p.photos.length), 6).map((indices) => block(indices.map((index, k) => {
    let node = withClasses(retarget(stars[k], index), classList(stars[k]));
    // Chòm chỉ có một sao thì đặt giữa.
    if (indices.length === 1) node = withStyle(node, 'left:29%');
    return { node, index };
  })));
  const tree = replaceChild(p.node, cons, stack(blocks));
  extras.set(tree, album(p));
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

/** hong-phan: ghép 5 ô; cụm cuối thiếu ô thì đổi lưới cho khít. */
const MAG_REST: Record<number, string> = {
  1: 'grid-template-areas:"a a";grid-template-rows:300px',
  2: 'grid-template-areas:"a b";grid-template-rows:260px',
  3: 'grid-template-areas:"a b" "a c";grid-template-rows:150px 150px',
  4: 'grid-template-areas:"a b" "a c" "d c";grid-template-rows:150px 120px 150px',
};
function Magazine(p: AlbumProps) {
  const mag = kids(p.node).find((c) => has(c, 'style_mag__g0zRg'))!;
  const source = kids(mag);
  const word = find(mag, (n) => has(n, 'style_albumWord__aY9_b'));
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  const bind = ({ node, index }: Item) => { extras.set(node, { 'data-ref-photo': index, ...actsAsButton(open, index) }); return node; };
  const blocks = p.demo ? [{ ...mag, c: itemsOf(p, source).map(bind) }] : chunks(range(0, p.photos.length), 5).map((indices, b) => {
    const figures = indices.map((index, k) => {
      const figure = retarget(source[k], index);
      const bare = { ...figure, c: figure.c.filter((c) => !isEl(c) || !has(c, 'style_albumWord__aY9_b')) };
      // Chữ "Album" nằm ở ô cuối của cụm đầu.
      return bind({ node: b === 0 && k === indices.length - 1 && word ? { ...bare, c: [...bare.c, word] } : bare, index });
    });
    const out = { ...mag, c: figures };
    return indices.length < 5 ? withStyle(out, MAG_REST[indices.length]) : out;
  });
  const tree = replaceChild(p.node, mag, stack(blocks));
  extras.set(tree, album(p));
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

/** vang-do: mẫu 5 khung (một ngang, hai dọc, hai vuông) lặp lại. */
const VANG_DO = ['style_al0__6OaGD', 'style_al1__TrKtU', 'style_al2__uu3yF', 'style_al3__RkAl3', 'style_al4__V82mL'];
function WineGrid(p: AlbumProps) {
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  const total = p.photos.length;
  const list = itemsOf(p, kids(p.node)).map(({ node, index }) => {
    let figure = node;
    if (!p.demo) {
      // Khung đôi thiếu bạn ở cuối → khung ngang cả hàng.
      const k = index === total - 1 && (index % 5 === 1 || index % 5 === 3) ? 0 : index % 5;
      figure = withClasses(node, ['style_alItem__gVGLy', VANG_DO[k]]);
    }
    extras.set(figure, { 'data-ref-photo': index, ...actsAsButton(open, index) });
    return figure;
  });
  const tree = { ...p.node, c: list };
  extras.set(tree, album(p));
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

/** sen-hac: ảnh đầu lớn, sau đó lưới 6 ô quanh chữ "of love", lặp lại. */
const CRANE_REST: Record<number, string> = {
  1: 'grid-template-areas:"a a l";grid-template-rows:170px',
  2: 'grid-template-areas:"a l c";grid-template-rows:170px',
  3: 'grid-template-areas:"a l c" "d d c";grid-template-rows:124px 124px',
  4: 'grid-template-areas:"a l c" "d d c" "d d e";grid-template-rows:repeat(3,124px)',
  5: 'grid-template-areas:"a l c" "d d c" "d d e" "f f f";grid-template-rows:repeat(4,124px)',
};
function CraneAlbum(p: AlbumProps) {
  const head = kids(p.node).find((c) => has(c, 'style_albumHead__RBWZG'))!;
  const grid = kids(p.node).find((c) => has(c, 'style_grid___fLlC'))!;
  const cells = kids(grid).filter((c) => !has(c, 'style_ofLove__cGTU3'));
  const love = kids(grid).find((c) => has(c, 'style_ofLove__cGTU3'));
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  const bind = (node: RefNode, index: number) => { extras.set(node, { 'data-ref-photo': index, ...actsAsButton(open, index) }); return node; };
  let newHead: RefNode;
  let grids: RefNode[];
  if (p.demo) {
    newHead = bind(head, slotOf(head) ?? 0);
    cells.forEach((c, i) => bind(c, slotOf(c) ?? i));
    grids = [grid];
  } else {
    newHead = bind(retarget(head, 0), 0);
    grids = chunks(range(1, p.photos.length), 6).map((indices) => {
      const figures = indices.map((index, k) => bind(retarget(cells[k], index), index));
      const out = { ...grid, c: love ? [...figures, love] : figures };
      return indices.length < 6 ? withStyle(out, CRANE_REST[indices.length]) : out;
    });
  }
  const tree = { ...p.node, c: p.node.c.flatMap((c) => (c === head ? [newHead] : c === grid ? stack(grids) : [c])) };
  extras.set(tree, album(p));
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

/** ky-vat: cụm 8 ảnh (ngang lớn, cặp khung, ghép 3, ngang + polaroid), lặp lại. Nguồn không có trình chiếu; thêm cho đồng nhất. */
function KeepsakeAlbum(p: AlbumProps) {
  const [hero, pair, mosaic, wide] = kids(p.node);
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  const bind = (node: RefNode, index: number) => { extras.set(node, { 'data-ref-photo': index, ...actsAsButton(open, index) }); return node; };
  let children: RefNode[];
  if (p.demo) {
    const tiles = [hero, ...kids(pair), ...kids(mosaic), ...kids(wide).filter((c) => slotOf(c) !== undefined)];
    tiles.forEach((t, i) => bind(t, slotOf(t) ?? i));
    children = [hero, pair, mosaic, wide];
  } else {
    const frames = kids(pair), pieces = kids(mosaic);
    const [widePhoto, polaroid, date] = kids(wide);
    const blocks = chunks(range(0, p.photos.length), 8);
    const lastWide = blocks.reduce((m, b, i) => (b.length > 6 ? i : m), -1);
    children = blocks.flatMap((indices, b) => {
      const out: RefNode[] = [];
      const [first, ...rest] = indices;
      const top = retarget(hero, first);
      out.push(bind(b === 0 ? top : { ...top, c: top.c.filter((c) => !isEl(c) || c.t !== 'figcaption') }, first));
      const two = rest.slice(0, 2);
      if (two.length) {
        const row = { ...pair, c: two.map((index, k) => bind(caption(retarget(frames[k], index), (c) => text(c, `No. ${pad(b * 2 + k + 1)}`)), index)) };
        out.push(two.length < 2 ? withStyle(row, 'grid-template-columns:70%;justify-content:center;padding-bottom:0') : row);
      }
      const three = rest.slice(2, 5);
      if (three.length) {
        const tiles = three.map((index, k) => {
          let tile = retarget(pieces[k], index);
          if (three.length === 1) tile = withStyle(tile, 'grid-column:1/-1');
          if (three.length === 2 && k === 1) tile = withStyle(tile, 'grid-row:1/3');
          return bind(tile, index);
        });
        out.push({ ...mosaic, c: tiles });
      }
      const end = rest.slice(5, 7);
      if (end.length) {
        let main = retarget(widePhoto, end[0]);
        if (end.length < 2) main = withStyle(main, 'margin-right:0');
        const row = { ...wide, c: [bind(main, end[0]), ...(end[1] !== undefined ? [bind(retarget(polaroid, end[1]), end[1])] : []), ...(date && b === lastWide && end.length > 1 ? [date] : [])] };
        out.push(end.length < 2 ? withStyle(row, 'padding-bottom:0') : row);
      }
      return out;
    });
  }
  const tree = { ...p.node, c: children };
  extras.set(tree, album(p));
  return <>{draw(p, tree, extras)}{lightbox}</>;
}
/** ky-vat: dải vuốt ngang; thiệp thật hiện toàn bộ album. */
function Rail(p: AlbumProps) {
  const { open, lightbox } = useLightbox(p.photos);
  const extras: Extras = new Map();
  const list = itemsOf(p, kids(p.node)).map(({ node, index }) => { extras.set(node, { 'data-ref-photo': index, ...actsAsButton(open, index) }); return node; });
  const tree = { ...p.node, c: list };
  extras.set(tree, album(p));
  return <>{draw(p, tree, extras)}{lightbox}</>;
}

/** dong-co không có album: ảnh rải trong các phần. Bấm ảnh nào cũng mở trình chiếu toàn bộ album (kể cả ảnh không có ô). */
function ScatteredPhoto(p: Pick<AlbumProps, 'node' | 'st' | 'nodeKey' | 'render' | 'propsOf' | 'photos'>) {
  const { open, lightbox } = useLightbox(p.photos);
  const index = Number(p.node.a['data-edit-photo'].slice(6)) % p.photos.length;
  const extras: Extras = new Map([[p.node, { 'data-ref-photo': index, ...actsAsButton(open, index), style: { ...(p.propsOf(p.node, p.nodeKey)?.style as object), cursor: 'zoom-in' } }]]);
  return <>{draw(p, p.node, extras)}{lightbox}</>;
}

// ───────────── Móc ─────────────
type Kind = (p: AlbumProps) => ReactNode;
const childHas = (n: RefNode, c: string) => n.c.some((x) => isEl(x) && has(x, c));
function kindOf(n: RefNode): Kind | undefined {
  if (has(n, 'style_album__AJZtT') || childHas(n, 'style_car__gYfqu')) return ReferenceGallery;
  if (has(n, 'lx-al') || has(n, 'tx-gal') || (has(n, 'lx-af') && !has(n, 'swiper'))) return GridAlbum;
  if ((has(n, 'swiper') && has(n, 'lx-af')) || has(n, 'style_catalog__luKwh')) return SlideAlbum;
  if (childHas(n, 'style_fan__YhKZf')) return FanAlbum;
  if (childHas(n, 'style_diary__0lXXP')) return DiaryAlbum;
  if (childHas(n, 'style_cons__8ZXq0')) return Constellation;
  if (childHas(n, 'style_mag__g0zRg')) return Magazine;
  if (childHas(n, 'style_albumHead__RBWZG')) return CraneAlbum;
  if (has(n, 'style_roll__zJVHZ')) return RollAlbum;
  if (has(n, 'style_grid__ITEy7')) return FiveGrid;
  if (has(n, 'style_albumFrame__txs5Q')) return ThumbAlbum;
  if (has(n, 'style_album__Hv8qJ')) return WineGrid;
  if (has(n, 'style_album___oIAQ')) return KeepsakeAlbum;
  if (has(n, 'style_rail__c_2MU')) return Rail;
  return undefined;
}

/** Ảnh đầy đủ của album: bản xem mẫu là album demo nguồn, thiệp thật là ảnh người dùng. */
export function albumPhotos({ id, w, demoImage }: Pick<AlbumCtx, 'id' | 'w' | 'demoImage'>): string[] {
  if (!isDemo(w)) return userPhotos(w);
  const files = (templates[id] as unknown as { data?: { photos?: { album?: string[] } } })?.data?.photos?.album || [];
  return files.map((file, i) => demoImage(file.replace(/\?.*$/, '').replace(/.*\/demo\//, ''), `album.${i}`));
}

/** Móc phần nội dung: dựng các khối album có tương tác; trả undefined để dựng mặc định. */
export function albumHook(node: RefNode, key: string, st: RenderState, ctx: AlbumCtx): ReactNode | undefined {
  if (st.scope?.inAlbum) return undefined;
  if (ctx.id === 'dong-co' && /^album\.\d+$/.test(node.a['data-edit-photo'] || '')) {
    const all = ctx.w.sections.gallery === false ? [] : albumPhotos(ctx);
    return all.length ? <ScatteredPhoto key={key} {...ctx} node={node} st={st} nodeKey={key} photos={all} /> : undefined;
  }
  const Album = kindOf(node);
  if (!Album) return undefined;
  const photos = albumPhotos(ctx);
  if (!photos.length) return null;
  // Đổi số ảnh thì dựng lại để vị trí đang xem bắt đầu đúng.
  return <Album key={`${key}-${photos.length}`} {...ctx} node={node} st={st} nodeKey={key} photos={photos} demo={isDemo(ctx.w)} still={ctx.mode === 'thumb'} />;
}
