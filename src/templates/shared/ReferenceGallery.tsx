import { createElement, useEffect, useRef, useState, type CSSProperties, type TouchEvent } from 'react';
import type { RefNode, RenderState } from './ReferenceHero';
import { mapPhotoSlots } from './album';
import type { AlbumProps } from './ReferenceAlbum';
import { useLightbox } from './ReferenceLightbox';

const has = (node: RefNode, name: string) => (node.a.class || '').split(/\s+/).some(c => c.startsWith(`style_${name}__`));
const elements = (node: RefNode) => node.c.filter((c): c is RefNode => typeof c !== 'string');
const find = (node: RefNode, name: string): RefNode | undefined => has(node, name) ? node : elements(node).map(c => find(c, name)).find(Boolean);

// Preserve the captured source markup and replace only its photo slot.
function photoNode(node: RefNode, index: number, decorative = false): RefNode {
  const swap = (n: RefNode): RefNode => ({ ...n, a: n.t === 'img' ? { ...n.a, alt: decorative ? '' : `Ảnh album ${index + 1}` } : n.a, c: n.c.map(c => typeof c === 'string' ? c : swap(c)) });
  return swap(mapPhotoSlots(node, () => `album.${index}`));
}
/** Gắn đúng ảnh cho <img> trong ô (bản xem mẫu không đổi ảnh theo data-edit-photo). */
function withSrc(node: RefNode, src: string): RefNode {
  return { ...node, a: node.t === 'img' ? { ...node.a, src } : node.a, c: node.c.map(c => typeof c === 'string' ? c : withSrc(c, src)) };
}

/** Băng chuyền 3D của huong-cang và moc-thu (moc-thu thêm ba ảnh dây phơi), chunk 344/5298. */
export function ReferenceGallery({ node, st, render, propsOf, nodeKey, photos, demo, still }: AlbumProps) {
  const count = photos.length;
  const [current, setCurrent] = useState(0);
  const [lines, setLines] = useState([0, 1, 2]);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLElement>(null);
  const lastInteraction = useRef(0);
  const touchX = useRef(0);
  const { open, lightbox, isOpen } = useLightbox(photos);
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .15 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (still || !visible || isOpen || count < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timers: number[] = [];
    const interval = window.setInterval(() => {
      if (Date.now() - lastInteraction.current > 6000) setCurrent(i => (i + 1) % count);
      if (count > 3) [0, 1, 2].forEach(i => timers.push(window.setTimeout(() => setLines(old => old.map((n, j) => j === i ? (n + 3) % count : n)), 260 * i)));
    }, 3000);
    return () => { clearInterval(interval); timers.forEach(clearTimeout); };
  }, [still, visible, isOpen, count]);
  const touch = () => { lastInteraction.current = Date.now(); };
  const move = (delta: number) => { touch(); setCurrent(i => (i + delta + count) % count); };
  const sourceItem = find(node, 'carItem');
  const line = find(node, 'line');
  const sourceLines = line ? elements(line).filter(n => has(n, 'lineItem')) : [];
  const live = demo ? {} : { 'data-ref-live': '' };
  const previousHook = st.hook;
  const galleryHook: NonNullable<RenderState['hook']> = (part, key, state) => {
    const props = () => propsOf(part, key) || {};
    const kids = () => part.c.map((c, i) => render(c, `${key}-${i}`, state));
    // Dây phơi vẽ sẵn ba khung: ít hơn ba ảnh thì bỏ cả dây (băng chuyền bên dưới vẫn đủ ảnh), không lặp ảnh.
    if (part === line) return count < sourceLines.length ? null : createElement('div', { ...props(), 'data-ref-album': '', ...live }, ...kids());
    if (has(part, 'lineItem')) {
      const slot = sourceLines.indexOf(part);
      const index = lines[Math.max(0, slot)] % count;
      const child = withSrc(photoNode(part, index, true), photos[index]);
      return createElement('button', { ...props(), type: 'button', 'aria-label': `Xem ảnh ${index + 1}`, 'data-ref-photo': index, 'data-ref-open': index, onClick: (e: { currentTarget: HTMLElement }) => open(index, e.currentTarget) }, ...child.c.map((c, i) => render(c, `${key}-${index}-${i}`, state)));
    }
    if (has(part, 'carStage') && sourceItem) return createElement('div', { ...props(), 'data-ref-album': '', ...live }, ...photos.map((src, index) => {
      let delta = index - current;
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      const distance = Math.abs(delta);
      const style = { '--x': `${118 * delta}px`, '--z': `${-110 * distance}px`, '--ry': `${delta === 0 ? 0 : delta < 0 ? 35 : -35}deg`, zIndex: 10 - distance, opacity: distance > 2 ? 0 : distance === 2 ? .45 : 1, pointerEvents: distance > 1 ? 'none' : undefined } as CSSProperties;
      const item = withSrc(photoNode(sourceItem, index), src);
      return createElement('button', { ...propsOf(sourceItem, `photo-${index}`), type: 'button', style, 'aria-label': `${delta === 0 ? 'Mở' : 'Chuyển tới'} ảnh ${index + 1}`, 'aria-hidden': distance > 1 || undefined, tabIndex: distance > 1 ? -1 : undefined, 'data-ref-photo': index, 'data-ref-open': delta === 0 ? index : undefined, onClick: (e: { currentTarget: HTMLElement }) => delta === 0 ? open(index, e.currentTarget) : move(delta) }, ...item.c.map((c, i) => render(c, `${key}-${index}-${i}`, state)));
    }));
    if (has(part, 'car')) return createElement('div', { ...props(), onPointerEnter: touch, onTouchStart: (e: TouchEvent) => { touch(); touchX.current = e.touches[0].clientX; }, onTouchEnd: (e: TouchEvent) => { const delta = e.changedTouches[0].clientX - touchX.current; if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1); } }, ...kids());
    if (has(part, 'carPrev') || has(part, 'carNext')) return count > 1 ? createElement('button', { ...props(), type: 'button', onClick: () => move(has(part, 'carPrev') ? -1 : 1) }, ...kids()) : null;
    if (has(part, 'count')) return createElement('p', props(), `${current + 1} / ${count}`);
    return previousHook?.(part, key, state);
  };
  const state = { ...st, scope: { ...st.scope, inAlbum: true }, hook: galleryHook };
  return <>
    {createElement(node.t, { ...(propsOf(node, nodeKey) || {}), ref: root }, ...node.c.map((c, i) => render(c, `gallery-${i}`, state)))}
    {lightbox}
  </>;
}
