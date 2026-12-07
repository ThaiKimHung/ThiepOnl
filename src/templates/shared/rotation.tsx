import { createElement, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CardMode } from '../../card/ctx';
import type { WeddingData } from '../../lib/types';
import { templates, type RefNode, type RenderState } from './ReferenceHero';

/*
 * Widget xoay ảnh của hai mẫu nguồn, chép hành vi theo chunk (chỉ đọc, không chạy):
 * - nhung-hy (chunk 6652, hook D): quạt 4 ảnh (2600ms) và album 4 ô (3400ms), cả khối dùng chung một nhịp.
 * - o-liu (chunk 2076, component Z): 5 ô album, mỗi ô hẹn giờ riêng.
 * Giữ nguyên DOM/class nguồn; ảnh chỉ đổi data-edit-photo/src để đi qua cùng bộ ánh xạ ảnh của bộ dựng.
 */

/** Nháy: đổi ảnh sau 280ms (lúc lớp phủ đậm nhất), tắt sau 560ms. */
const SWAP_MS = 280;
const OFF_MS = 560;

const FAN = { box: 'style_fan__nefzy', item: 'style_fanPh__V0M9H', ms: 2600, init: [0, 2, 4, 1], initFew: [0, 2, 3, 1] };
const ALBUM = { box: 'style_album__Guguj', init: [0, 1, 2, 3], ms: 3400 };
const HY_FLASH = { base: 'style_flash__kk2ej', on: 'style_flashOn__W1ALK' };
const OLIU_FLASH = { base: 'style_flash__2Qzkw', on: 'style_flashOn__OkCR3' };
/** o-liu: độ trễ lần đầu theo ảnh bắt đầu của ô (album.N). */
const OLIU_DELAY: Record<number, number> = { 1: 1400, 2: 3200, 3: 2300, 4: 4100, 5: 5900 };
const OLIU_PERIOD = 5200;
const OLIU_STEP = 5;

type Render = (node: RefNode | string, key: string, st: RenderState) => ReactNode;
type PropsOf = (node: RefNode, key: string) => Record<string, unknown> | null;
type Base = { node: RefNode; st: RenderState; render: Render; propsOf: PropsOf; nodeKey: string; still: boolean };
/** Một ảnh trong vòng xoay: tệp demo nguồn + vị trí data-edit-photo để ánh xạ sang ảnh của thiệp. */
type Photo = { file: string; slot: string; alt?: string };
type SourcePhotos = { groom?: string; bride?: string; album: string[] };

const isEl = (n: RefNode | string): n is RefNode => typeof n !== 'string';
const hasClass = (n: RefNode, c: string) => (n.a.class || '').split(/\s+/).includes(c);
const sourcePhotos = (id: string) => (templates[id] as unknown as { data: { photos: SourcePhotos } }).data.photos;

/** Album trong vòng xoay: bản xem mẫu là đúng album demo nguồn, thiệp thật là các ảnh người dùng đã chọn. */
function albumPool(source: SourcePhotos, w: WeddingData): Photo[] {
  const demo = !!(w as WeddingData & { demoImages?: unknown }).demoImages;
  const indices = demo ? source.album.map((_, i) => i) : w.gallery.flatMap((src, i) => (src ? [i] : []));
  return indices.map((i) => ({ file: source.album[i % source.album.length], slot: `album.${i}` }));
}

function withPhoto(n: RefNode, photo: Photo): RefNode {
  const a = { ...n.a };
  if (a['data-edit-photo']) a['data-edit-photo'] = photo.slot;
  if (n.t === 'img') { a.src = photo.file; if (photo.alt !== undefined) a.alt = photo.alt; }
  return { ...n, a, c: n.c.map((c) => (isEl(c) ? withPhoto(c, photo) : c)) };
}

/** Các con của một ô: khối ảnh .lx-ph mang ảnh hiện tại, lớp phủ nháy bật/tắt lớp flashOn như nguồn. */
function tileChildren(tile: RefNode, photo: Photo, flash: typeof HY_FLASH, on: boolean): (RefNode | string)[] {
  return tile.c.map((c) => {
    if (!isEl(c)) return c;
    if (hasClass(c, flash.base)) return { ...c, a: { ...c.a, class: `${flash.base} ${on ? flash.on : ''}` } };
    return withPhoto(c, photo);
  });
}

const canRotate = () => typeof IntersectionObserver !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Như nguồn: IntersectionObserver ngưỡng 0,2, kiểm isIntersecting; trả bộ hẹn giờ tự dọn. */
function watch(el: Element) {
  let visible = false;
  const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.2 });
  io.observe(el);
  const timers = new Set<number>();
  return {
    active: () => visible && document.visibilityState === 'visible',
    later: (fn: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); },
    stop: () => { io.disconnect(); timers.forEach(clearTimeout); },
  };
}

/** Hook D của nguồn: mỗi nhịp một ô (lần lượt) nháy và nhận ảnh kế tiếp trong pool chưa có ô nào đang hiện. */
function useSlotRotation(size: number, init: number[], ms: number, still: boolean) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState(() => ({ idx: init.map((i) => i % size), flash: -1, front: init.map(() => 0) }));
  const shown = useRef(state.idx);
  const slots = init.length;
  useEffect(() => {
    const el = ref.current;
    if (still || !el || size <= slots || !canRotate()) return;
    const view = watch(el);
    let turn = 0, next = slots, depth = 0;
    const interval = window.setInterval(() => {
      if (!view.active()) return;
      const slot = turn++ % slots;
      setState((s) => ({ ...s, flash: slot }));
      view.later(() => {
        const used = new Set(shown.current);
        let pick = next % size;
        while (used.has(pick)) pick = (pick + 1) % size;
        next = pick + 1;
        const idx = shown.current.map((v, i) => (i === slot ? pick : v));
        shown.current = idx;
        const z = ++depth;
        setState((s) => ({ idx, flash: slot, front: s.front.map((v, i) => (i === slot ? z : v)) }));
      }, SWAP_MS);
      view.later(() => setState((s) => ({ ...s, flash: -1 })), OFF_MS);
    }, ms);
    return () => { clearInterval(interval); view.stop(); setState((s) => ({ ...s, flash: -1 })); };
  }, [size, slots, ms, still]);
  return { ref, ...state };
}

function PhotoFan({ node, st, render, propsOf, nodeKey, still, pool }: Base & { pool: Photo[] }) {
  // Nguồn: pool gồm 2 ảnh hai bên + album; album dưới 3 ảnh dùng thứ tự đầu khác.
  const { ref, idx, flash, front } = useSlotRotation(pool.length, pool.length - 2 >= 3 ? FAN.init : FAN.initFew, FAN.ms, still);
  let slot = 0;
  const children = node.c.map((c, i) => {
    if (!isEl(c) || !hasClass(c, FAN.item)) return render(c, `${nodeKey}-${i}`, st);
    const n = slot++;
    const style = (c.a.style || '').replace(/z-index:\s*\d+/, `z-index:${front[n]}`);
    return render({ ...c, a: { ...c.a, style }, c: tileChildren(c, pool[idx[n] % pool.length], HY_FLASH, flash === n) }, `${nodeKey}-${i}`, st);
  });
  return createElement(node.t, { ...propsOf(node, nodeKey), ref }, ...children);
}

function PhotoAlbum({ node, st, render, propsOf, nodeKey, still, pool }: Base & { pool: Photo[] }) {
  const { ref, idx, flash } = useSlotRotation(pool.length, ALBUM.init, ALBUM.ms, still);
  let slot = 0;
  const children = node.c.map((c, i) => {
    if (!isEl(c) || c.t !== 'figure') return render(c, `${nodeKey}-${i}`, st);
    const n = slot++;
    return render({ ...c, c: tileChildren(c, pool[idx[n] % pool.length], HY_FLASH, flash === n) }, `${nodeKey}-${i}`, st);
  });
  return createElement(node.t, { ...propsOf(node, nodeKey), ref }, ...children);
}

/** Component Z của nguồn: ô tự hẹn giờ từ lúc dựng, mỗi 5,2s nhảy 5 ảnh trong album. */
function PhotoTile({ node, st, render, propsOf, nodeKey, still, pool, start }: Base & { pool: Photo[]; start: number }) {
  const ref = useRef<HTMLElement>(null);
  const size = pool.length;
  const [index, setIndex] = useState(() => start % size);
  const [flash, setFlash] = useState(false);
  const delay = OLIU_DELAY[start];
  useEffect(() => {
    const el = ref.current;
    // Nguồn chỉ dừng khi album có dưới hai ảnh.
    if (still || !el || size < 2 || !canRotate()) return;
    const view = watch(el);
    let interval = 0;
    const tick = () => {
      if (!view.active()) return;
      setFlash(true);
      view.later(() => setIndex((i) => (i + OLIU_STEP) % size), SWAP_MS);
      view.later(() => setFlash(false), OFF_MS);
    };
    view.later(() => { tick(); interval = window.setInterval(tick, OLIU_PERIOD); }, delay);
    return () => { clearInterval(interval); view.stop(); setFlash(false); };
  }, [size, delay, still]);
  const children = tileChildren(node, pool[index % size], OLIU_FLASH, flash).map((c, i) => render(c, `${nodeKey}-${i}`, st));
  return createElement(node.t, { ...propsOf(node, nodeKey), ref }, ...children);
}

/** Móc phần nội dung: thay đúng các khối xoay ảnh của nguồn; trả undefined để dựng mặc định (kể cả khi không có ảnh album). */
export function rotationHook(node: RefNode, key: string, st: RenderState, ctx: { w: WeddingData; mode: CardMode; render: Render; propsOf: PropsOf }): ReactNode | undefined {
  const { w, mode, render, propsOf } = ctx;
  const base = { node, st, render, propsOf, nodeKey: key, still: mode === 'thumb' };
  if (hasClass(node, FAN.box) || hasClass(node, ALBUM.box)) {
    const source = sourcePhotos('nhung-hy');
    const album = albumPool(source, w);
    if (!album.length) return undefined;
    // Đổi số ảnh thì dựng lại để trạng thái xoay bắt đầu đúng như nguồn.
    if (hasClass(node, ALBUM.box)) return <PhotoAlbum key={`${key}-${album.length}`} {...base} pool={album} />;
    const pool: Photo[] = [
      { file: source.groom || '', slot: 'groom', alt: 'Chú rể' },
      { file: source.bride || '', slot: 'bride', alt: 'Cô dâu' },
      ...album.map((p, i) => ({ ...p, alt: `Ảnh ${i + 1}` })),
    ];
    return <PhotoFan key={`${key}-${pool.length}`} {...base} pool={pool} />;
  }
  if (node.t === 'figure' && node.c.some((c) => isEl(c) && hasClass(c, OLIU_FLASH.base))) {
    const photo = node.c.find((c): c is RefNode => isEl(c) && !!c.a['data-edit-photo']);
    const start = Number(photo?.a['data-edit-photo']?.match(/^album\.(\d+)$/)?.[1]);
    const pool = albumPool(sourcePhotos('o-liu'), w);
    if (!(start in OLIU_DELAY) || !pool.length) return undefined;
    return <PhotoTile key={`${key}-${pool.length}`} {...base} pool={pool} start={start} />;
  }
  return undefined;
}
