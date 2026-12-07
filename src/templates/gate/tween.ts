/*
 * Bộ chạy timeline tối giản theo đúng ngữ nghĩa GSAP mà màn mở nguồn dùng (không tải GSAP):
 * vị trí ("<", ">", nhãn, "-=…"), to/from/fromTo/set, stagger, yoyo/repeat, keyframes, easing power/sine/back,
 * transform ghép theo thứ tự của GSAP, autoAlpha, filter, box-shadow, màu. Thời gian lấy từ performance.now + rAF.
 */
type Value = number | string | ((index: number) => number);
export type Vars = { duration?: number; ease?: string; delay?: number; stagger?: number; yoyo?: boolean; repeat?: number; immediateRender?: boolean; clearProps?: string; keyframes?: Vars[]; [prop: string]: Value | boolean | Vars[] | undefined };
export type Targets = Element | Element[] | null | undefined;
export type Position = number | string | undefined;

const RESERVED = new Set(['duration', 'ease', 'delay', 'stagger', 'yoyo', 'repeat', 'immediateRender', 'clearProps', 'keyframes']);

export function easing(name = 'power1.out'): (p: number) => number {
  if (name === 'none') return (p) => p;
  const elastic = name.match(/^elastic\.out\(([\d.]+),\s*([\d.]+)\)$/);
  if (elastic) {
    const amplitude = Math.max(1, Number(elastic[1])), period = Number(elastic[2]);
    const shift = (period / (2 * Math.PI)) * Math.asin(1 / amplitude);
    return (p) => (p === 1 ? 1 : amplitude * 2 ** (-10 * p) * Math.sin(((p - shift) * 2 * Math.PI) / period) + 1);
  }
  const m = name.match(/^(power[1-4]|sine|back)\.(in|out|inOut)(?:\(([\d.]+)\))?$/);
  if (!m) return (p) => 1 - (1 - p) ** 2;
  const [, family, dir, arg] = m;
  const s = arg ? Number(arg) : 1.70158;
  const easeIn = family === 'sine' ? (p: number) => (p === 1 ? 1 : 1 - Math.cos((p * Math.PI) / 2))
    : family === 'back' ? (p: number) => p * p * ((s + 1) * p - s)
      : (p: number) => p ** (Number(family.slice(5)) + 1);
  if (dir === 'in') return easeIn;
  if (dir === 'out') return (p) => 1 - easeIn(1 - p);
  return (p) => (p < 0.5 ? easeIn(p * 2) / 2 : 1 - easeIn((1 - p) * 2) / 2);
}

/* ---------- transform ---------- */
type Transform = { x: number; y: number; xPercent: number; yPercent: number; scaleX: number; scaleY: number; rotation: number; rotationX: number; rotationY: number; skewX: number; transformPerspective: number };
const ALIAS: Record<string, (keyof Transform)[]> = {
  x: ['x'], y: ['y'], xPercent: ['xPercent'], yPercent: ['yPercent'], scale: ['scaleX', 'scaleY'], rotate: ['rotation'], rotation: ['rotation'], rotateZ: ['rotation'],
  rotateX: ['rotationX'], rotationX: ['rotationX'], rotateY: ['rotationY'], rotationY: ['rotationY'], transformPerspective: ['transformPerspective'],
};
const cache = new WeakMap<Element, Transform>();

/** Như GSAP: gộp translate/rotate/scale riêng của CSS vào transform, phân rã ma trận đang tính được. */
function transformOf(el: HTMLElement | SVGElement): Transform {
  let t = cache.get(el);
  if (t) return t;
  const style = getComputedStyle(el);
  const parts: string[] = [];
  if (style.translate && style.translate !== 'none') parts.push(`translate(${style.translate.split(' ').join(', ')})`);
  if (style.rotate && style.rotate !== 'none') parts.push(`rotate(${style.rotate})`);
  if (style.scale && style.scale !== 'none') parts.push(`scale(${style.scale.split(' ').join(', ')})`);
  let matrix = style.transform;
  if (parts.length) {
    el.style.translate = el.style.rotate = el.style.scale = 'none';
    el.style.transform = `${parts.join(' ')} ${style.transform !== 'none' ? style.transform : ''}`;
    matrix = getComputedStyle(el).transform;
  }
  const n = matrix.startsWith('matrix') ? matrix.slice(matrix.indexOf('(') + 1, -1).split(',').map(Number) : [1, 0, 0, 1, 0, 0];
  const [a, b, c, d, e, f] = n.length === 16 ? [n[0], n[1], n[4], n[5], n[12], n[13]] : n;
  let scaleX = Math.hypot(a, b);
  const scaleY = Math.hypot(c, d);
  if (a * d - b * c < 0) scaleX = -scaleX;
  const rotation = a || b ? (Math.atan2(b / (scaleX || 1), a / (scaleX || 1)) * 180) / Math.PI : 0;
  const skew = c || d ? (Math.atan2(c, d) * 180) / Math.PI + rotation : 0;
  const box = el as HTMLElement;
  const xPercent = e && Math.round((box.offsetWidth || 0) / 2) === Math.round(-e) ? -50 : 0;
  const yPercent = f && Math.round((box.offsetHeight || 0) / 2) === Math.round(-f) ? -50 : 0;
  t = {
    x: e - (xPercent ? (box.offsetWidth * xPercent) / 100 : 0), y: f - (yPercent ? (box.offsetHeight * yPercent) / 100 : 0), xPercent, yPercent,
    scaleX, scaleY, rotation, rotationX: 0, rotationY: 0, skewX: Math.abs(skew) > 0.001 ? skew : 0, transformPerspective: 0,
  };
  cache.set(el, t);
  return t;
}

const round = (v: number) => Math.round(v * 10000) / 10000;
function writeTransform(el: HTMLElement | SVGElement) {
  const t = transformOf(el);
  const out: string[] = [];
  if (t.transformPerspective) out.push(`perspective(${round(t.transformPerspective)}px)`);
  if (t.xPercent || t.yPercent) out.push(`translate(${round(t.xPercent)}%, ${round(t.yPercent)}%)`);
  out.push(t.rotationX || t.rotationY ? `translate3d(${round(t.x)}px, ${round(t.y)}px, 0px)` : `translate(${round(t.x)}px, ${round(t.y)}px)`);
  if (t.rotation) out.push(`rotate(${round(t.rotation)}deg)`);
  if (t.rotationY) out.push(`rotateY(${round(t.rotationY)}deg)`);
  if (t.rotationX) out.push(`rotateX(${round(t.rotationX)}deg)`);
  if (t.skewX) out.push(`skewX(${round(t.skewX)}deg)`);
  if (t.scaleX !== 1 || t.scaleY !== 1) out.push(`scale(${round(t.scaleX)}, ${round(t.scaleY)})`);
  el.style.translate = el.style.rotate = el.style.scale = 'none';
  el.style.transform = out.join(' ');
}

/* ---------- giá trị CSS phức hợp ---------- */
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
let probe: HTMLElement | null = null;
/** Chuỗi chuẩn hoá do trình duyệt tính (màu thành rgb, bóng đổ theo thứ tự màu → số đo). */
function computedForm(el: Element, prop: 'boxShadow' | 'backgroundColor' | 'filter', value: string): string {
  probe ||= document.createElement('i');
  probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
  probe.style[prop] = value;
  el.appendChild(probe);
  const out = getComputedStyle(probe)[prop];
  probe.remove();
  return out;
}
const color = (s: string) => { const n = (s.match(/-?[\d.]+/g) || ['0', '0', '0', '0']).map(Number); return [n[0], n[1], n[2], n.length > 3 ? n[3] : 1]; };
const mixColor = (a: number[], b: number[], p: number) => {
  // Màu trong suốt hoàn toàn mượn kênh màu của phía còn lại.
  const from = a[3] === 0 ? [b[0], b[1], b[2], 0] : a;
  return `rgba(${[0, 1, 2].map((i) => Math.round(mix(from[i], b[i], p))).join(', ')}, ${round(mix(from[3], b[3], p))})`;
};
const splitTop = (s: string, sep: RegExp) => { const out: string[] = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (!depth && sep.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };

type Shadow = { color: number[]; sizes: number[]; inset: boolean };
const shadows = (s: string): Shadow[] => (s === 'none' || !s ? [] : splitTop(s, /,/).map((item) => {
  const c = item.match(/rgba?\([^)]*\)/)?.[0] || 'rgb(0,0,0)';
  const rest = item.replace(c, '');
  return { color: color(c), sizes: (rest.match(/-?[\d.]+px/g) || []).map(parseFloat), inset: /inset/.test(rest) };
}));
function shadowMix(from: string, to: string) {
  const a = shadows(from), b = shadows(to);
  return (p: number) => b.map((end, i) => {
    const start = a[i] || { color: [0, 0, 0, 0], sizes: [0, 0, 0, 0], inset: end.inset };
    return `${mixColor(start.color, end.color, p)} ${[0, 1, 2, 3].map((k) => `${round(mix(start.sizes[k] || 0, end.sizes[k] || 0, p))}px`).join(' ')}${end.inset ? ' inset' : ''}`;
  }).join(', ');
}

const FILTER_DEFAULT: Record<string, number> = { blur: 0, brightness: 1, grayscale: 0, sepia: 0, saturate: 1, contrast: 1 };
const filters = (s: string) => (s === 'none' || !s ? [] : splitTop(s, / /).map((f) => ({ name: f.slice(0, f.indexOf('(')), body: f.slice(f.indexOf('(') + 1, -1) })));
function filterMix(el: Element, from: string, to: string) {
  const a = filters(from), b = filters(to);
  const names = [...b.map((f) => f.name), ...a.map((f) => f.name).filter((n) => !b.some((f) => f.name === n))];
  const parts = names.map((name) => {
    const start = a.find((f) => f.name === name), end = b.find((f) => f.name === name);
    if (name === 'drop-shadow') {
      const norm = (body?: string) => shadows(body ? computedForm(el, 'boxShadow', body) : 'none')[0] || { color: [0, 0, 0, 0], sizes: [0, 0, 0], inset: false };
      const s = norm(start?.body), e = norm(end?.body);
      return (p: number) => `drop-shadow(${mixColor(s.color, e.color, p)} ${[0, 1, 2].map((k) => `${round(mix(s.sizes[k] || 0, e.sizes[k] || 0, p))}px`).join(' ')})`;
    }
    // Như GSAP: từ "none" thì mọi số bắt đầu bằng 0; hàm thiếu trong chuỗi đầu khác "none" lấy giá trị trung tính.
    const num = (body: string | undefined) => (body === undefined ? (a.length ? FILTER_DEFAULT[name] ?? 0 : 0) : parseFloat(body) / (body.trim().endsWith('%') ? 100 : 1));
    const s = num(start?.body), e = num(end?.body);
    return (p: number) => `${name}(${round(mix(s, e, p))}${name === 'blur' ? 'px' : ''})`;
  });
  return (p: number) => parts.map((f) => f(p)).join(' ');
}

/* ---------- thuộc tính ---------- */
type Setter = (p: number) => void;
const relative = (value: string, base: number) => (/^[+-]=/.test(value) ? base + (value[0] === '-' ? -1 : 1) * parseFloat(value.slice(2)) : parseFloat(value));
const lengthPx = (value: string, size: number) => (value.trim().endsWith('%') ? (parseFloat(value) / 100) * size : parseFloat(value));

function currentValue(el: HTMLElement, prop: string): number | string {
  if (ALIAS[prop]) return transformOf(el)[ALIAS[prop][0]];
  const style = getComputedStyle(el);
  if (prop === 'autoAlpha' || prop === 'opacity') {
    const o = Number(style.opacity);
    return prop === 'autoAlpha' && style.visibility === 'hidden' && o === 1 ? 0 : o;
  }
  return style[prop as 'filter'];
}

/** Tạo hàm đặt giá trị theo tiến độ đã easing cho một thuộc tính, từ `from` tới `to`. */
function propSetter(el: HTMLElement, prop: string, from: Value, to: Value, index: number): Setter {
  const resolve = (v: Value) => (typeof v === 'function' ? v(index) : v);
  const a = resolve(from), b = resolve(to);
  if (ALIAS[prop]) {
    const keys = ALIAS[prop];
    const t = transformOf(el);
    const size = prop === 'y' ? el.offsetHeight : el.offsetWidth;
    const num = (v: number | string, base: number) => (typeof v === 'number' ? v : v.endsWith('%') ? lengthPx(v, size) : relative(v, base));
    const pairs = keys.map((k) => { const start = num(a, t[k]); return [k, start, num(b, start)] as const; });
    return (p) => { for (const [k, s, e] of pairs) t[k] = mix(s, e, p); writeTransform(el); };
  }
  if (prop === 'opacity' || prop === 'autoAlpha') {
    const s = Number(a), e = typeof b === 'string' ? relative(b, s) : b;
    return (p) => {
      const v = mix(s, e, p);
      el.style.opacity = String(round(v));
      if (prop === 'autoAlpha') el.style.visibility = Math.abs(v) < 0.00001 ? 'hidden' : 'inherit';
    };
  }
  if (prop === 'zIndex') return (p) => { el.style.zIndex = String(Math.round(mix(Number(a) || 0, Number(b), p))); };
  if (prop === 'filter') {
    const f = filterMix(el, String(a), String(b));
    return (p) => { el.style.filter = f(p); };
  }
  if (prop === 'boxShadow') {
    const f = shadowMix(String(a), computedForm(el, 'boxShadow', String(b)));
    return (p) => { el.style.boxShadow = f(p); };
  }
  if (prop === 'backgroundColor') {
    const s = color(String(a)), e = color(computedForm(el, 'backgroundColor', String(b)));
    return (p) => { el.style.backgroundColor = mixColor(s, e, p); };
  }
  if (prop === 'borderRadius') {
    const s = lengthPx(String(a), el.offsetWidth), e = lengthPx(String(b), el.offsetWidth);
    return (p) => { el.style.borderRadius = `${round(mix(s, e, p))}px`; };
  }
  if (prop === 'transformOrigin') {
    const point = (v: string) => { const [x, y = '50%'] = v.split(' '); return [lengthPx(x, el.offsetWidth), lengthPx(y, el.offsetHeight)]; };
    const s = point(String(a)), e = point(String(b));
    return (p) => { el.style.transformOrigin = `${round(mix(s[0], e[0], p))}px ${round(mix(s[1], e[1], p))}px`; };
  }
  return () => { el.style.setProperty(prop, String(b)); };
}

/* ---------- timeline ---------- */
type Item = { start: number; duration: number; yoyo: boolean; repeat: number; ease: (p: number) => number; init: () => Setter; setter?: Setter; done: boolean; after?: () => void };

/** Thời điểm khung rAF gần nhất (GSAP đặt mốc bắt đầu timeline mới tại lần tick trước đó của ticker); 0 = không theo dõi. */
let lastFrame = 0;
/** Theo dõi khung rAF để Timeline.play(…, true) bắt đầu từ khung trước; trả hàm dừng. */
export function trackFrames() {
  let id = 0;
  const track = (t: number) => { lastFrame = t; id = requestAnimationFrame(track); };
  id = requestAnimationFrame(track);
  return () => { cancelAnimationFrame(id); lastFrame = 0; };
}

export class Timeline {
  private items: Item[] = [];
  private labels = new Map<string, number>();
  private recent = { start: 0, end: 0 };
  private end = 0;

  get duration() { return this.end; }

  private at(position: Position): number {
    if (position === undefined) return this.end;
    if (typeof position === 'number') return position;
    const m = position.match(/^([<>])(-?[\d.]+)?$/);
    if (m) return (m[1] === '<' ? this.recent.start : this.recent.end) + Number(m[2] || 0);
    const r = position.match(/^([A-Za-z_]\w*)?(?:([+-])=([\d.]+))?$/);
    if (!r) return this.end;
    const base = r[1] ? this.labels.get(r[1]) ?? this.end : this.end;
    return base + (r[2] ? (r[2] === '-' ? -1 : 1) * Number(r[3]) : 0);
  }

  addLabel(name: string, position?: Position) {
    this.labels.set(name, this.at(position));
    return this;
  }

  private commit(start: number, end: number) {
    this.recent = { start, end };
    this.end = Math.max(this.end, end);
    return this;
  }

  private push(start: number, vars: Vars, init: () => Setter, duration: number, after?: () => void) {
    this.items.push({ start, duration, yoyo: !!vars.yoyo, repeat: vars.repeat || 0, ease: easing(vars.ease), init, done: false, after });
  }

  private add(targets: Targets, from: Vars | null, to: Vars | null, position: Position, timing: Vars) {
    const list = (Array.isArray(targets) ? targets : targets ? [targets] : []) as HTMLElement[];
    const duration = timing.duration ?? 0.5;
    const start = this.at(position) + (timing.delay || 0);
    const stagger = timing.stagger || 0;
    const total = duration * ((timing.repeat || 0) + 1);
    const names = Object.keys((to || from) as Vars).filter((k) => !RESERVED.has(k));
    const end = start + total + stagger * Math.max(0, list.length - 1);
    list.forEach((el, index) => {
      // transformOrigin phải đặt trước khi đọc ma trận.
      const make = () => {
        const setters = names.map((prop) => {
          const f = from ? (from[prop] as Value) : currentValue(el, prop);
          const t = to ? (to[prop] as Value) : currentValue(el, prop);
          return propSetter(el, prop, f ?? currentValue(el, prop), t, index);
        });
        return (p: number) => setters.forEach((s) => s(p));
      };
      let prepared: Setter | undefined;
      const immediate = !!from && timing.immediateRender !== false;
      if (immediate) { prepared = make(); prepared(0); }
      const clear = timing.clearProps ? () => timing.clearProps!.split(',').forEach((p) => { el.style.removeProperty(p); if (p === 'transform') { el.style.translate = el.style.rotate = el.style.scale = ''; cache.delete(el); } }) : undefined;
      this.push(start + stagger * index, timing, () => prepared || make(), duration, clear);
    });
    // Không có phần tử đích (tween giữ chỗ) vẫn chiếm thời lượng như GSAP.
    return this.commit(start, list.length ? end : start + total);
  }

  to(targets: Targets, vars: Vars, position?: Position) {
    if (vars.keyframes) {
      const list = (Array.isArray(targets) ? targets : targets ? [targets] : []) as HTMLElement[];
      const start = this.at(position) + (vars.delay || 0);
      let offset = 0;
      for (const frame of vars.keyframes) {
        const d = frame.duration ?? 0.5;
        const names = Object.keys(frame).filter((k) => !RESERVED.has(k));
        list.forEach((el) => this.push(start + offset, frame, () => { const s = names.map((n) => propSetter(el, n, currentValue(el, n), frame[n] as Value, 0)); return (p) => s.forEach((f) => f(p)); }, d));
        offset += d;
      }
      return this.commit(start, start + offset);
    }
    return this.add(targets, null, vars, position, vars);
  }

  from(targets: Targets, vars: Vars, position?: Position) { return this.add(targets, vars, null, position, vars); }

  fromTo(targets: Targets, from: Vars, to: Vars, position?: Position) { return this.add(targets, from, to, position, to); }

  set(targets: Targets, vars: Vars, position?: Position) { return this.add(targets, null, vars, position, { duration: 0 }); }

  /** Tween giá trị phụ (nguồn tween một đối tượng {p} rồi vẽ lại trong onUpdate). */
  progress(update: (p: number) => void, vars: Vars, position?: Position) {
    const start = this.at(position);
    const duration = vars.duration ?? 0.5;
    this.push(start, vars, () => update, duration);
    return this.commit(start, start + duration);
  }

  private render(time: number) {
    const due = this.items.filter((i) => !i.done && i.start <= time + 1e-6).sort((a, b) => a.start - b.start);
    for (const item of due) {
      item.setter ||= item.init();
      const total = item.duration * (item.repeat + 1);
      const local = Math.min(total, Math.max(0, time - item.start));
      let p = 1;
      if (item.duration > 0) {
        const iteration = Math.min(item.repeat, Math.floor(local / item.duration));
        p = Math.min(1, (local - iteration * item.duration) / item.duration);
        if (item.yoyo && iteration % 2) p = 1 - p;
      } else if (item.repeat && item.yoyo && item.repeat % 2) p = 0;
      item.setter(item.ease(p));
      if (local >= total) { item.done = true; item.after?.(); }
    }
  }

  /** Chạy theo rAF; trả hàm huỷ. fromLastFrame: như GSAP, đồng hồ timeline bắt đầu từ khung hình trước đó thay vì lúc gọi. */
  play(onComplete: () => void, fromLastFrame = false) {
    const now = performance.now();
    const begin = fromLastFrame && lastFrame ? Math.max(lastFrame, now - 34) : now; // chặn ≤34ms như lagSmoothing của GSAP (rAF bị ngưng)
    let frame = 0;
    const tick = () => {
      const time = (performance.now() - begin) / 1000;
      this.render(time);
      if (time >= this.end) { onComplete(); return; }
      frame = requestAnimationFrame(tick);
    };
    this.render(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }
}
