import { createElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useCard } from '../../card/ctx';
import type { RefNode, RenderState } from './ReferenceHero';
import './ReferenceGallery.css';

type Render = (node: RefNode | string, key: string, state: RenderState) => ReactNode;
type Props = { node: RefNode; st: RenderState; render: Render; propsOf: (node: RefNode, key: string) => Record<string, unknown> | null };
const has = (node: RefNode, name: string) => (node.a.class || '').split(/\s+/).some(c => c.startsWith(`style_${name}__`));
const elements = (node: RefNode) => node.c.filter((c): c is RefNode => typeof c !== 'string');
const find = (node: RefNode, name: string): RefNode | undefined => has(node, name) ? node : elements(node).map(c => find(c, name)).find(Boolean);

// Preserve the captured source markup and replace only its photo slot.
function photoNode(node: RefNode, src: string, index: number, decorative = false): RefNode {
  const a = { ...node.a };
  if (a['data-edit-photo']) a['data-edit-photo'] = `album.${index}`;
  if (node.t === 'img') { a.src = src; a.alt = decorative ? '' : `Ảnh album ${index + 1}`; }
  return { ...node, a, c: node.c.map(c => typeof c === 'string' ? c : photoNode(c, src, index, decorative)) };
}

export function ReferenceGallery({ node, st, render, propsOf }: Props) {
  const { w } = useCard();
  const photos = w.gallery.filter(Boolean);
  const count = photos.length;
  const [current, setCurrent] = useState(0);
  const [lines, setLines] = useState([0, 1, 2]);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLElement>(null);
  const lastInteraction = useRef(0);
  const touchX = useRef(0);
  useEffect(() => {
    setCurrent(0); setLines([0, 1, 2]); setLightbox(null);
  }, [count]);
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .15 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [count]);
  useEffect(() => {
    if (!visible || lightbox !== null || count < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timers: number[] = [];
    const interval = window.setInterval(() => {
      if (Date.now() - lastInteraction.current > 6000) setCurrent(i => (i + 1) % count);
      [0, 1, 2].forEach(i => timers.push(window.setTimeout(() => setLines(old => old.map((n, j) => j === i ? (n + (count > 3 ? 3 : 1)) % count : n)), 260 * i)));
    }, 3000);
    return () => { clearInterval(interval); timers.forEach(clearTimeout); };
  }, [visible, lightbox, count]);
  useEffect(() => {
    if (lightbox === null || !count) return;
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
      if (e.key === 'ArrowLeft') setLightbox(i => i === null ? null : (i - 1 + count) % count);
      if (e.key === 'ArrowRight') setLightbox(i => i === null ? null : (i + 1) % count);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [lightbox, count]);
  if (!count) return null;
  const touch = () => { lastInteraction.current = Date.now(); };
  const move = (delta: number) => { touch(); setCurrent(i => (i + delta + count) % count); };
  const sourceItem = find(node, 'carItem');
  const sourceLines = elements(find(node, 'line')!).filter(n => has(n, 'lineItem'));
  const previousHook = st.hook;
  const galleryHook: NonNullable<RenderState['hook']> = (part, key, state) => {
    const props = () => propsOf(part, key) || {};
    const kids = () => part.c.map((c, i) => render(c, `${key}-${i}`, state));
    if (has(part, 'lineItem')) {
      const slot = sourceLines.indexOf(part);
      const index = lines[Math.max(0, slot)] % count;
      const child = photoNode(part, photos[index], index, true);
      return createElement('button', { ...props(), type: 'button', 'aria-label': `Xem ảnh ${index + 1}`, onClick: () => setLightbox(index) }, ...child.c.map((c, i) => render(c, `${key}-${index}-${i}`, state)));
    }
    if (has(part, 'carStage') && sourceItem) return createElement('div', props(), ...photos.map((src, index) => {
      let delta = index - current;
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      const distance = Math.abs(delta);
      const style = { '--x': `${118 * delta}px`, '--z': `${-110 * distance}px`, '--ry': `${delta === 0 ? 0 : delta < 0 ? 35 : -35}deg`, zIndex: 10 - distance, opacity: distance > 2 ? 0 : distance === 2 ? .45 : 1, pointerEvents: distance > 1 ? 'none' : undefined } as CSSProperties;
      const item = photoNode(sourceItem, src, index);
      return createElement('button', { ...propsOf(sourceItem, `photo-${index}`), type: 'button', style, 'aria-label': `${delta === 0 ? 'Mở' : 'Chuyển tới'} ảnh ${index + 1}`, 'aria-hidden': distance > 1 || undefined, tabIndex: distance > 1 ? -1 : undefined, onClick: () => delta === 0 ? setLightbox(index) : move(delta) }, ...item.c.map((c, i) => render(c, `${key}-${index}-${i}`, state)));
    }));
    if (has(part, 'car')) return createElement('div', { ...props(), onPointerEnter: touch, onTouchStart: (e: React.TouchEvent) => { touch(); touchX.current = e.touches[0].clientX; }, onTouchEnd: (e: React.TouchEvent) => { const delta = e.changedTouches[0].clientX - touchX.current; if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1); } }, ...kids());
    if (has(part, 'carPrev') || has(part, 'carNext')) return count > 1 ? createElement('button', { ...props(), type: 'button', onClick: () => move(has(part, 'carPrev') ? -1 : 1) }, ...kids()) : null;
    if (has(part, 'count')) return createElement('p', props(), `${current + 1} / ${count}`);
    return previousHook?.(part, key, state);
  };
  const state = { ...st, hook: galleryHook };
  return <>
    {createElement(node.t, { ...(propsOf(node, 'gallery') || {}), ref: root }, ...node.c.map((c, i) => render(c, `gallery-${i}`, state)))}
    {lightbox !== null && <div className="ref-gallery-lightbox" role="dialog" aria-modal="true" aria-label="Xem ảnh" onClick={() => setLightbox(null)}>
      <button type="button" className="ref-gallery-close" aria-label="Đóng" onClick={() => setLightbox(null)}>×</button>
      {count > 1 && <button type="button" className="ref-gallery-prev" aria-label="Ảnh trước" onClick={e => { e.stopPropagation(); setLightbox((lightbox - 1 + count) % count); }}>‹</button>}
      <img src={photos[lightbox % count]} alt={`Ảnh album ${lightbox % count + 1}`} onClick={e => e.stopPropagation()} />
      {count > 1 && <button type="button" className="ref-gallery-next" aria-label="Ảnh sau" onClick={e => { e.stopPropagation(); setLightbox((lightbox + 1) % count); }}>›</button>}
      <span className="ref-gallery-count">{lightbox + 1} / {count}</span>
    </div>}
  </>;
}
