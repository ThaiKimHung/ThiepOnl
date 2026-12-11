import { useEffect, type RefObject } from 'react';

/*
 * Port hệ hiệu ứng cuộn của mẫu nguồn (chunk 8978: GSAP + ScrollTrigger) sang Web Animations,
 * không tải GSAP. Giữ nguyên: bảng trạng thái ban đầu, điểm kích hoạt (mép trên phần tử chạm
 * 88% khung nhìn; vẽ nét 92%, chữ ký 90%), thời lượng/độ trễ, stagger 0,12s, và
 * toggleActions "play none none reverse" (cuộn ngược lên trên điểm kích hoạt thì ẩn lại).
 * Tách chữ (SplitText): xem splitTargets; nơi không tách được dùng hiệu ứng thay thế của chính nguồn (y 40px + hiện dần). Vẽ nét SVG (DrawSVG): dash-offset từng nét + fillOpacity của [data-fill], xem drawTargets. Parallax (scrub) dựng theo vị trí cuộn.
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

type Target = { el: Element; kind: string; start: number; delay: number; duration: number; ease: string; anim?: { cancel(): void }; shown: boolean; trigger?: Element; pos?: number; frames?: Keyframe[]; js?: boolean; shifted?: boolean };

/** cubic-bezier(x1,y1,x2,y2) của CSS → hàm easing JS (chia đôi nghiệm x(t)). */
function bezier(ease: string): (p: number) => number {
  const m = ease.match(/cubic-bezier\(([^)]+)\)/);
  if (!m) return p => p;
  const [x1, y1, x2, y2] = m[1].split(',').map(Number);
  const c = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return p => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let lo = 0, hi = 1, t = p;
    for (let i = 0; i < 30; i++) { const x = c(x1, x2, t); if (Math.abs(x - p) < 1e-5) break; if (x < p) lo = t; else hi = t; t = (lo + hi) / 2; }
    return c(y1, y2, t);
  };
}

/**
 * Tween bằng requestAnimationFrame, ghi style nội tuyến (như GSAP ở nguồn), KHÔNG dùng Web Animations:
 * Playwright `animations: 'disabled'` tua mọi Web Animation hữu hạn tới cuối (finish()), làm timeline vẽ nét (≈2,8–3,1s)
 * hiện đủ phần tô [data-fill] ngay cả khi mới 1,8s như ảnh nguồn (GSAP không bị tua).
 * cancel() trả style về như chưa có hiệu ứng (nét/tô quay về thuộc tính trình bày gốc).
 */
const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?/g;
function tweenStyle(el: Element, frames: Keyframe[], delay: number, duration: number, ease: string): { cancel(): void } {
  const st = (el as SVGElement).style as unknown as Record<string, string>;
  const [a, b] = frames, keys = Object.keys(a), f = bezier(ease);
  const apply = (p: number) => {
    for (const k of keys) {
      const x = String(a[k]), y = String(b[k]);
      // Như GSAP, xong thì chỉ còn translate(0px, 0px): để lại rotate(0deg) làm Chromium vẽ chữ lệch dưới 1px so với nguồn.
      if (p >= 1 || x === y) { st[k] = k === 'transform' && /^translate\(0px, 0%\)/.test(y) ? 'translate(0px, 0px)' : y; continue; }
      // Nội suy lần lượt từng số trong chuỗi ("translate(0px, 60%) rotate(12deg)"); hai chuỗi khác dạng thì đổi ở cuối.
      const to = y.match(NUMBER) || [], from = x.match(NUMBER) || [];
      let i = 0;
      st[k] = from.length && from.length === to.length ? x.replace(NUMBER, (n) => String(Number(n) + (Number(to[i++]) - Number(n)) * p)) : x;
    }
  };
  let raf = 0;
  apply(duration > 0 ? 0 : 1);
  if (duration > 0) {
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / duration));
      apply(f(p));
      raf = p < 1 ? requestAnimationFrame(tick) : 0;
    };
    raf = requestAnimationFrame(tick);
  }
  return { cancel() { cancelAnimationFrame(raf); for (const k of keys) st[k] = ''; } };
}

function keyframes(kind: string): Keyframe[] {
  const f = FROM[kind] || FROM['fade-up'];
  // gsap.from trả về transform đã tính của phần tử (vd rotate(-1deg) trong CSS): keyframe cuối không đặt transform
  // để Web Animations nội suy về giá trị CSS gốc; keyframe đầu chỉ có transform khi hiệu ứng thật sự dịch/xoay.
  const from: Keyframe = {};
  const to: Keyframe = {};
  const tf = transformOf(f);
  if (tf !== 'none') from.transform = tf;
  if (f.opacity !== undefined) { from.opacity = 0; to.opacity = 1; }
  if (f.filter) { from.filter = f.filter; to.filter = 'none'; }
  if (f.clipPath) { from.clipPath = f.clipPath; to.clipPath = CLIP_TO[kind]; }
  if (f.origin) from.transformOrigin = f.origin; // như gsap.from: origin trở về giá trị gốc của phần tử
  return [from, to];
}

/**
 * Chunk 8978, [data-fx-draw]: timeline kích hoạt ở "top 92%": mọi path/circle/ellipse/line/polyline/rect vẽ nét từ 0% (1,8s,
 * power2.inOut, stagger 0,04s), rồi các phần tử [data-fill] hiện fillOpacity từ 0 (0,8s, power1.out, stagger 0,03s, bắt đầu
 * 0,8s trước khi timeline kết thúc). Trước điểm kích hoạt nét và phần tô [data-fill] bị ẩn; hình tô đặc không có data-fill vẫn thấy.
 */
function drawTargets(svg: Element): Target[] {
  const shapes = Array.from(svg.querySelectorAll<SVGGeometryElement>('path, circle, ellipse, line, polyline, rect'));
  const base = { kind: 'draw', start: 0.92, trigger: svg, shown: false, js: true };
  const out: Target[] = [];
  shapes.forEach((el, i) => {
    let len = 0;
    try { len = el.getTotalLength(); } catch { /* phần tử chưa dựng hình */ }
    if (!len) return;
    // Nét 0% = dash 0 → chấm tròn ở đầu nét với linecap round; dùng dash dài bằng đường, khoảng trống dài gấp đôi, dịch đúng một độ dài.
    // Như GSAP DrawSVG: độ dài nét cuối cùng = số đầu tiên của stroke-dasharray tính toán (vd "2 5" → chỉ vẽ 2 đơn vị), tối đa bằng độ dài đường.
    const first = parseFloat(getComputedStyle(el).strokeDasharray);
    const seg = Number.isFinite(first) && first > 0 ? Math.min(first, len) : len;
    const dash = `${seg} ${2 * len + 2}`;
    out.push({ ...base, el, delay: i * 40, duration: 1800, ease: 'cubic-bezier(.455,.03,.515,.955)', frames: [{ strokeDasharray: dash, strokeDashoffset: seg }, { strokeDasharray: dash, strokeDashoffset: 0 }] });
  });
  const total = 1800 + 40 * Math.max(0, shapes.length - 1);
  Array.from(svg.querySelectorAll<SVGElement>('[data-fill]')).forEach((el, j) => {
    const to = getComputedStyle(el).fillOpacity || '1';
    out.push({ ...base, el, delay: total - 800 + j * 30, duration: 800, ease: 'cubic-bezier(.25,.46,.45,.94)', frames: [{ fillOpacity: 0 }, { fillOpacity: to }] });
  });
  return out;
}

/**
 * Chữ đã tách (shared/splitText.tsx). chars: từng ký tự từ dưới 60%, xoay 12°, hiện dần (0,8s, cách nhau 0,035s);
 * words/lines: từng từ/dòng trượt lên 110% trong khung che (1s, cách nhau 0,08s). Kích hoạt theo mép trên của cả phần tử.
 */
function splitTargets(el: HTMLElement): Target[] {
  const kind = el.getAttribute('data-fx-split') || 'chars', chars = kind === 'chars';
  const pieces = Array.from(el.querySelectorAll<HTMLElement>(chars ? 'fx-char' : 'fx-word'));
  const delay = Number(el.getAttribute('data-fx-delay') || 0) * 1000;
  let line = -1, top = -Infinity;
  // Ghi style nội tuyến (js) như GSAP: kết thúc ở translate(0px, 0px) từng mảnh, và thay đổi transform nội tuyến không kích hoạt neo cuộn của trình duyệt.
  // willChange như force3D của GSAP: chạy trên lớp riêng, xong thì gộp lại để chữ được vẽ lại nét (không thì Chromium giữ bản vẽ lúc đang xoay).
  return pieces.flatMap((piece, i) => {
    if (kind === 'lines') { const y = piece.parentElement!.getBoundingClientRect().top; if (y > top + 4) { line++; top = y; } }
    const frames: Keyframe[] = chars ? [{ transform: 'translate(0px, 60%) rotate(12deg)', opacity: 0, willChange: 'transform' }, { transform: 'translate(0px, 0%) rotate(0deg)', opacity: 1, willChange: 'auto' }]
      // Nguồn tách theo dòng nên chữ trong dòng liền nhau: chạy xong thì trả các từ về chữ liền dòng.
      : kind === 'lines' ? [{ transform: 'translate(0px, 110%)', display: 'inline-block' }, { transform: 'translate(0px, 0%)', display: 'inline' }]
        : [{ transform: 'translate(0px, 110%)', willChange: 'transform' }, { transform: 'translate(0px, 0%)', willChange: 'auto' }];
    const target: Target = { el: piece, kind: 'split-piece', js: true, start: 0.88, trigger: el, delay: delay + (kind === 'lines' ? line * 80 : i * (chars ? 35 : 80)), duration: chars ? 800 : 1000, ease: POWER4_OUT, shown: false, frames };
    return kind === 'lines' ? [target, { ...target, el: piece.parentElement!, frames: [{ display: 'inline-block' }, { display: 'inline' }] }] : [target];
  });
}

function collect(root: HTMLElement): Target[] {
  const out: Target[] = [];
  const add = (el: Element, kind: string, extra: Partial<Target> = {}) => {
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
  root.querySelectorAll<HTMLElement>('[data-fx-split]').forEach(el => {
    const pieces = splitTargets(el);
    if (pieces.length) out.push(...pieces);
    else add(el, 'split', { duration: 1000, ease: POWER4_OUT }); // chữ không được tách (khung xem nhỏ): hiệu ứng thay thế của nguồn
  });
  root.querySelectorAll<SVGElement>('[data-fx-draw]').forEach(svg => drawTargets(svg).forEach(t => out.push(t)));
  // Chữ ký: nét chạy 1400 → 0 (2,6s, power1.inOut), rồi tô chữ 0 → 1 (0,8s, power1.out) bắt đầu 0,6s trước khi nét xong.
  root.querySelectorAll('[data-fx-sign]').forEach(el => {
    const base = { el, kind: 'draw', start: 0.9, trigger: el, shown: false, js: true };
    out.push({ ...base, delay: 0, duration: 2600, ease: 'cubic-bezier(.455,.03,.515,.955)', frames: [{ strokeDasharray: 1400, strokeDashoffset: 1400 }, { strokeDasharray: 1400, strokeDashoffset: 0 }] });
    out.push({ ...base, delay: 2000, duration: 800, ease: 'cubic-bezier(.25,.46,.45,.94)', frames: [{ fillOpacity: 0 }, { fillOpacity: 1 }] });
  });
  return out;
}
FROM.split = { y: 40, opacity: 0 };
FROM.draw = { opacity: 0 };

/** Ngưỡng kích hoạt (toạ độ cửa sổ): cùng hệ quy chiếu với nguồn (cuộn cả trang) khi thiệp phủ tới đáy cửa sổ. */
function viewport(scroller: HTMLElement) {
  // Thiệp toàn màn hình: cả trang cuộn. Ở ≥640px thẻ có lề dưới nên cuối trang đáy thẻ không chạm đáy cửa sổ; nếu suy theo khung thẻ thì
  // ngưỡng nhảy lên giữa trang và phần cuối (mừng cưới, chữ ký) bị ẩn lại.
  if (scroller.closest('.ref-shell')) return { top: 0, height: window.innerHeight };
  const r = scroller.getBoundingClientRect();
  const full = r.bottom >= window.innerHeight - 1;
  return full ? { top: 0, height: window.innerHeight } : { top: r.top, height: r.height };
}

/**
 * Chuyển động lặp của nguồn (chunk 8978): float (lên 12px), sway (xoay -4° → 4° quanh mép trên), spin (một vòng 40s), pulse (phóng 1,08).
 * sine.inOut, yoyo, lặp mãi; ghi thuộc tính riêng translate/rotate/scale nên không đụng transform của hiệu ứng hiện dần.
 */
function startLoops(root: HTMLElement) {
  type Loop = { el: HTMLElement; t0: number; apply: (t: number) => void; prop: 'translate' | 'rotate' | 'scale' };
  let loops: Loop[] = [], raf = 0;
  const yoyo = (t: number, dur: number) => { const p = (1 - Math.cos(Math.PI * ((t / dur) % 1))) / 2; return Math.floor(t / dur) % 2 ? 1 - p : p; };
  const tick = (now: number) => { for (const l of loops) l.apply(Math.max(0, now - l.t0)); raf = requestAnimationFrame(tick); };
  const scan = () => {
    loops = loops.filter(l => l.el.isConnected);
    const known = new Set(loops.map(l => l.el)), t0 = performance.now();
    const each = (kind: string, make: (el: HTMLElement, i: number) => Pick<Loop, 'apply' | 'prop'>) =>
      root.querySelectorAll<HTMLElement>(`[data-fx-${kind}]`).forEach((el, i) => { if (!known.has(el)) loops.push({ el, t0, ...make(el, i) }); });
    each('float', (el, i) => {
      const [x = '0px', y = '0px'] = getComputedStyle(el).translate.replace('none', '').split(' ').filter(Boolean);
      return { prop: 'translate', apply: t => { el.style.translate = `${x} calc(${y} - ${(12 * yoyo(t, 2600 + (i % 3) * 400)).toFixed(3)}px)`; } };
    });
    each('sway', (el, i) => { el.style.transformOrigin = '50% 0%'; return { prop: 'rotate', apply: t => { el.style.rotate = `${(8 * yoyo(t, 3000 + (i % 2) * 1000) - 4).toFixed(3)}deg`; } }; });
    each('spin', el => ({ prop: 'rotate', apply: t => { el.style.rotate = `${(t / 40000 * 360 % 360).toFixed(3)}deg`; } }));
    each('pulse', el => ({ prop: 'scale', apply: t => { el.style.scale = (1 + 0.08 * yoyo(t, 1100)).toFixed(4); } }));
    if (loops.length && !raf) raf = requestAnimationFrame(tick);
    if (!loops.length && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  scan();
  return { scan, stop: () => { cancelAnimationFrame(raf); loops.forEach(l => { l.el.style[l.prop] = ''; }); } };
}

export function useReferenceFx(rootRef: RefObject<HTMLElement>, scrollerRef: RefObject<HTMLElement>, enabled: boolean, deps: unknown[]) {
  useEffect(() => {
    const root = rootRef.current, scroller = scrollerRef.current;
    if (!enabled || !root || !scroller || typeof window === 'undefined' || !('animate' in HTMLElement.prototype)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let targets = collect(root);
    const loops = startLoops(root);
    const set = (t: Target, show: boolean, instant: boolean) => {
      if (t.shown === show && t.anim) return;
      t.shown = show;
      t.shifted = t.kind === 'split' && !show; // đang ở trạng thái ẩn có dịch y (xem measure)
      const frames = t.frames || keyframes(t.kind);
      const hadAnim = !!t.anim;
      t.anim?.cancel();
      // fill both: giữ trạng thái đầu khi chờ delay và trạng thái cuối sau khi chạy.
      const first = !hadAnim;
      const now = instant || (first && !show); // lần đầu chưa tới điểm kích hoạt: ẩn ngay, không mờ dần
      const dur = now ? 0 : show ? t.duration : Math.min(600, t.duration), delay = show && !now ? t.delay : 0;
      t.anim = t.js ? tweenStyle(t.el, show ? frames : [frames[1], frames[0]], delay, dur, t.ease)
        : t.el.animate(show ? frames : [frames[1], frames[0]], { duration: dur, delay, easing: t.ease, fill: 'both' });
    };
    // Mọi vùng cuộn tổ tiên (card-scroll trong khung thiết bị, hoặc khung ref-shell cuộn cả thẻ) và cửa sổ.
    const scrollers: HTMLElement[] = [];
    for (let el: HTMLElement | null = root.parentElement; el; el = el.parentElement) scrollers.push(el);
    const offset = () => scrollers.reduce((sum, el) => sum + el.scrollTop, 0) + window.scrollY;
    // Như ScrollTrigger: vị trí kích hoạt đo một lần sau khi đã áp trạng thái đầu (gồm cả độ dịch y),
    // đo lại khi đổi kích thước.
    // Tách chữ: trạng thái ẩn cục bộ dịch cả phần tử xuống y px (thay cho dịch từng ký tự của nguồn) → trừ độ dịch đó khi đo lại.
    const measure = (list: Target[]) => { const off = offset(); for (const t of list) t.pos = (t.trigger || t.el).getBoundingClientRect().top + off - (t.shifted ? FROM.split.y || 0 : 0); };
    const check = (list: Target[] = targets, instant = false) => {
      const v = viewport(scroller), off = offset();
      for (const t of list) { if (t.pos === undefined) continue; set(t, t.pos - off < v.top + v.height * t.start, instant); } // chưa đo (đang chờ phông) thì giữ trạng thái ẩn
    };
    const init = (list: Target[]) => {
      // Tách chữ: nguồn chỉ dịch từng ký tự, phần tử kích hoạt đứng yên → đo không kèm độ dịch thay thế (y 40px).
      for (const t of list) { if (t.js) { t.shown = false; continue; } const f = t.kind === 'split' ? { opacity: 0 } : (t.frames || keyframes(t.kind))[0]; t.shown = false; t.anim = t.el.animate([f, f], { duration: 0, fill: 'both' }); }
      // Như nguồn: ScrollTrigger tạo sau khi chunk GSAP tải xong, lúc phông đã tải nên điểm kích hoạt đo trên bố cục cuối.
      // Đo ngay khi gắn thì bố cục còn dùng phông dự phòng (đo được: hoang-gia 1440x900 "Thị Lan" nằm cao hơn bố cục cuối 9,5px, sao-bang 390x844 câu trích cao hơn 62px)
      // làm phần tử lọt dưới 88% và hiện sớm, về sau không bị ẩn lại. Ép layout để phông bắt đầu tải, chờ tải xong rồi mới đo; trong lúc chờ giữ ẩn.
      void root.offsetHeight;
      const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
      const run = () => {
        measure(list);
        for (const t of list) { t.anim?.cancel(); t.anim = undefined; } // set() lần đầu: ẩn ngay hoặc chạy hiệu ứng vào
        check(list);
      };
      if (fonts?.status === 'loading') {
        for (const t of list) if (t.js) set(t, false, true); // nét vẽ SVG không có trạng thái ẩn qua animate(): ẩn tay trong lúc chờ
        // Mạng chậm hoặc phông treo: chờ tối đa 3 giây rồi đo, không để thiệp trống chữ.
        let started = false;
        const start = () => { clearTimeout(cap); fontWaits.delete(cap); if (alive && !started) { started = true; run(); } };
        const cap = window.setTimeout(start, 3000);
        fontWaits.add(cap);
        // Đợt phông này xong có thể kéo theo đợt khác (chữ mới được dàn trang): chờ tới khi không còn phông đang tải.
        // fonts.ready có lúc báo trước khi bố cục tính lại theo phông mới (đo được ~10% lần tải): chờ thêm hai khung vẽ.
        const wait = () => { void fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (!alive || started) return; if (fonts.status === 'loading') wait(); else start(); }))); };
        wait();
      } else run();
    };
    let alive = true;
    const fontWaits = new Set<number>();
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
    const onResize = () => { measure(targets.filter(t => !t.shown && t.pos !== undefined)); onScroll(); }; // chưa có pos = đang chờ phông, không được đo sớm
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
      loops.scan();
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      loops.stop(); alive = false; fontWaits.forEach(id => clearTimeout(id)); cancelAnimationFrame(raf); mo.disconnect();
      document.removeEventListener('scroll', onScroll, { capture: true }); window.removeEventListener('resize', onResize);
      ro?.disconnect(); clearTimeout(refreshTimer);
      targets.forEach(t => t.anim?.cancel());
      plx.forEach(el => { el.style.transform = ''; });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}
