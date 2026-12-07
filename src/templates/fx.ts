import { useEffect, type RefObject } from 'react';

/*
 * Port hệ hiệu ứng cuộn của mẫu nguồn (chunk 8978: GSAP + ScrollTrigger) sang Web Animations,
 * không tải GSAP. Giữ nguyên: bảng trạng thái ban đầu, điểm kích hoạt (mép trên phần tử chạm
 * 88% khung nhìn; vẽ nét 92%, chữ ký 90%), thời lượng/độ trễ, stagger 0,12s, và
 * toggleActions "play none none reverse" (cuộn ngược lên trên điểm kích hoạt thì ẩn lại).
 * Lược bớt có chủ ý: tách chữ từng ký tự (SplitText) dùng hiệu ứng thay thế của chính nguồn
 * (y 40px + hiện dần), vẽ nét SVG (DrawSVG) dùng hiện dần. Parallax (scrub) dựng theo vị trí cuộn.
 * prefers-reduced-motion: như nguồn, không áp hiệu ứng nào.
 */

type From = { x?: number; y?: number; scale?: number; scaleY?: number; rotate?: number; rotationX?: number; opacity?: number; filter?: string; clipPath?: string; origin?: string; ease?: string };
const FROM: Record<string, From> = {
  'fade-up': { y: 60, opacity: 0 }, 'fade-down': { y: -50, opacity: 0 }, left: { x: -90, opacity: 0 }, right: { x: 90, opacity: 0 },
  zoom: { scale: 0.82, opacity: 0 }, 'zoom-out': { scale: 1.18, opacity: 0 }, blur: { filter: 'blur(14px)', y: 24, opacity: 0 },
  rotate: { rotate: -10, y: 50, opacity: 0, origin: '0% 100%' }, flip: { rotationX: -85, origin: '50% 0%', opacity: 0 },
  pop: { scale: 0.3, opacity: 0, ease: 'cubic-bezier(.34,1.8,.64,1)' },
  'clip-up': { clipPath: 'inset(100% 0% 0% 0%)' }, 'clip-down': { clipPath: 'inset(0% 0% 100% 0%)' }, 'clip-left': { clipPath: 'inset(0% 100% 0% 0%)' },
  'clip-circle': { clipPath: 'circle(0% at 50% 50%)' }, curtain: { clipPath: 'inset(0% 50% 0% 50%)' }, 'roll-down': { scaleY: 0, origin: '50% 0%', opacity: 0 },
};
const CLIP_TO: Record<string, string> = { 'clip-up': 'inset(0% 0% 0% 0%)', 'clip-down': 'inset(0% 0% 0% 0%)', 'clip-left': 'inset(0% 0% 0% 0%)', 'clip-circle': 'circle(75% at 50% 50%)', curtain: 'inset(0% 0% 0% 0%)' };
const POWER3_OUT = 'cubic-bezier(.215,.61,.355,1)';
const POWER4_OUT = 'cubic-bezier(.165,.84,.44,1)';

const transformOf = (f: From) => {
  const parts: string[] = [];
  if (f.rotationX) parts.push(`perspective(800px) rotateX(${f.rotationX}deg)`);
  if (f.x || f.y) parts.push(`translate(${f.x || 0}px, ${f.y || 0}px)`);
  if (f.rotate) parts.push(`rotate(${f.rotate}deg)`);
  if (f.scale !== undefined) parts.push(`scale(${f.scale})`);
  if (f.scaleY !== undefined) parts.push(`scaleY(${f.scaleY})`);
  return parts.join(' ') || 'none';
};

type Target = { el: HTMLElement; kind: string; start: number; delay: number; duration: number; ease: string; anim?: Animation; shown: boolean; trigger?: HTMLElement; pos?: number };

function keyframes(kind: string): Keyframe[] {
  const f = FROM[kind] || FROM['fade-up'];
  const from: Keyframe = { transform: transformOf(f) };
  const to: Keyframe = { transform: 'none' };
  if (f.opacity !== undefined) { from.opacity = 0; to.opacity = 1; }
  if (f.filter) { from.filter = f.filter; to.filter = 'none'; }
  if (f.clipPath) { from.clipPath = f.clipPath; to.clipPath = CLIP_TO[kind]; }
  if (f.origin) from.transformOrigin = f.origin; // như gsap.from: origin trở về giá trị gốc của phần tử
  return [from, to];
}

function collect(root: HTMLElement): Target[] {
  const out: Target[] = [];
  const add = (el: HTMLElement, kind: string, extra: Partial<Target> = {}) => {
    const f = FROM[kind] || FROM['fade-up'];
    out.push({ el, kind, start: 0.88, delay: Number(el.getAttribute('data-fx-delay') || 0) * 1000, duration: kind.startsWith('clip') || kind === 'curtain' ? 1300 : 1050, ease: f.ease || POWER3_OUT, shown: false, ...extra });
  };
  // clip-*/curtain: nguồn truyền clipPath đích đè lên giá trị đầu nên hiệu ứng không làm gì; giữ đúng như vậy.
  const noop = (kind: string) => kind.startsWith('clip') || kind === 'curtain';
  root.querySelectorAll<HTMLElement>('[data-fx], .tpl-rv').forEach(el => { const kind = el.getAttribute('data-fx') || 'fade-up'; if (!noop(kind)) add(el, kind); });
  root.querySelectorAll<HTMLElement>('[data-fx-stagger]').forEach(group => {
    const kind = group.getAttribute('data-fx-stagger') || 'fade-up';
    Array.from(group.children).forEach((child, i) => { if (child instanceof HTMLElement) add(child, kind, { duration: 900, delay: i * 120, trigger: group }); });
  });
  root.querySelectorAll<HTMLElement>('[data-fx-split]').forEach(el => add(el, 'split', { duration: 1000, ease: POWER4_OUT }));
  root.querySelectorAll<HTMLElement>('[data-fx-draw]').forEach(el => add(el, 'draw', { start: 0.92, duration: 1800 }));
  root.querySelectorAll<HTMLElement>('[data-fx-sign]').forEach(el => add(el, 'draw', { start: 0.9, duration: 2600 }));
  return out;
}
FROM.split = { y: 40, opacity: 0 };
FROM.draw = { opacity: 0 };

/** Ngưỡng kích hoạt (toạ độ cửa sổ): cùng hệ quy chiếu với nguồn (cuộn cả trang) khi thiệp phủ tới đáy cửa sổ. */
function viewport(scroller: HTMLElement) {
  const r = scroller.getBoundingClientRect();
  const full = r.bottom >= window.innerHeight - 1;
  return full ? { top: 0, height: window.innerHeight } : { top: r.top, height: r.height };
}

export function useReferenceFx(rootRef: RefObject<HTMLElement>, scrollerRef: RefObject<HTMLElement>, enabled: boolean, deps: unknown[]) {
  useEffect(() => {
    const root = rootRef.current, scroller = scrollerRef.current;
    if (!enabled || !root || !scroller || typeof window === 'undefined' || !('animate' in HTMLElement.prototype)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let targets = collect(root);
    const set = (t: Target, show: boolean, instant: boolean) => {
      if (t.shown === show && t.anim) return;
      t.shown = show;
      const frames = keyframes(t.kind);
      const hadAnim = !!t.anim;
      t.anim?.cancel();
      // fill both: giữ trạng thái đầu khi chờ delay và trạng thái cuối sau khi chạy.
      const first = !hadAnim;
      const now = instant || (first && !show); // lần đầu chưa tới điểm kích hoạt: ẩn ngay, không mờ dần
      t.anim = t.el.animate(show ? frames : [frames[1], frames[0]], { duration: now ? 0 : show ? t.duration : Math.min(600, t.duration), delay: show && !now ? t.delay : 0, easing: t.ease, fill: 'both' });
    };
    // Mọi vùng cuộn tổ tiên (card-scroll trong khung thiết bị, hoặc khung ref-shell cuộn cả thẻ) và cửa sổ.
    const scrollers: HTMLElement[] = [];
    for (let el: HTMLElement | null = root.parentElement; el; el = el.parentElement) scrollers.push(el);
    const offset = () => scrollers.reduce((sum, el) => sum + el.scrollTop, 0) + window.scrollY;
    // Như ScrollTrigger: vị trí kích hoạt đo một lần sau khi đã áp trạng thái đầu (gồm cả độ dịch y),
    // đo lại khi đổi kích thước.
    const measure = (list: Target[]) => { const off = offset(); for (const t of list) t.pos = (t.trigger || t.el).getBoundingClientRect().top + off; };
    const check = (list: Target[] = targets, instant = false) => {
      const v = viewport(scroller), off = offset();
      for (const t of list) set(t, (t.pos ?? 0) - off < v.top + v.height * t.start, instant);
    };
    const init = (list: Target[]) => {
      // Tách chữ: nguồn chỉ dịch từng ký tự, phần tử kích hoạt đứng yên → đo không kèm độ dịch thay thế (y 40px).
      for (const t of list) { const f = t.kind === 'split' ? { opacity: 0 } : keyframes(t.kind)[0]; t.shown = false; t.anim = t.el.animate([f, f], { duration: 0, fill: 'both' }); }
      measure(list);
      for (const t of list) { t.anim?.cancel(); t.anim = undefined; } // set() lần đầu: ẩn ngay hoặc chạy hiệu ứng vào
      check(list);
    };
    init(targets);
    // Parallax (chunk 8978): yPercent -a/2 → a/2 khi khung cha đi từ "top bottom" tới "bottom top", scrub.
    let plx = Array.from(root.querySelectorAll<HTMLElement>('[data-fx-parallax]'));
    const parallax = () => {
      const v = viewport(scroller);
      for (const el of plx) {
        const a = Number(el.getAttribute('data-fx-parallax') || -15);
        const r = (el.parentElement || el).getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (v.top + v.height - r.top) / (v.height + r.height)));
        el.style.transform = `translate(0px, ${-a / 2 + a * p}%)`;
      }
    };
    parallax();
    let raf = 0;
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; check(); parallax(); }); };
    const onResize = () => { measure(targets.filter(t => !t.shown)); onScroll(); };
    // scroll không nổi bọt: bắt ở pha capture trên document để nhận từ mọi vùng cuộn.
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onResize);
    // Như nguồn (chunk 8978): ResizeObserver trên gốc thiệp → 200ms → ScrollTrigger.refresh(); ảnh/phông tải xong làm dời điểm kích hoạt.
    let refreshTimer = 0;
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { clearTimeout(refreshTimer); refreshTimer = window.setTimeout(onResize, 200); });
    ro?.observe(root);
    // Phần tử mới (mục danh sách nhân bản, lời chúc mới…) cũng được gắn hiệu ứng.
    const mo = new MutationObserver(() => {
      const known = new Set(targets.map(t => t.el));
      const fresh = collect(root).filter(t => !known.has(t.el));
      if (fresh.length) { targets = targets.concat(fresh); init(fresh); }
      plx = Array.from(root.querySelectorAll<HTMLElement>('[data-fx-parallax]')); parallax();
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf); mo.disconnect();
      document.removeEventListener('scroll', onScroll, { capture: true }); window.removeEventListener('resize', onResize);
      ro?.disconnect(); clearTimeout(refreshTimer);
      targets.forEach(t => t.anim?.cancel());
      plx.forEach(el => { el.style.transform = ''; });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}
