import { sourceLayout } from './renderers/source-layout';
import { drawSourceScene } from './renderers/source-draw';
import { sourceFonts } from './renderers/source-fonts';
import { SourceDynamicSurface, sourceDynamicTimeline } from './renderers/source-dynamic';
// Bộ máy vẽ trình chiếu trên canvas 2D — thuần theo thời gian (cùng t → cùng hình) để xuất video chính xác.
import { listAssets } from '../assets/registry';
import { BACKGROUND_CATALOG, EFFECT_PACK_CATALOG, PRESET_CATALOG, TRANSITION_CATALOG } from './catalog.generated';
import type { WeddingData } from '../lib/types';
import type { MotionId, Scene, SlideshowConfig, TransitionId, BgStyle } from './types';
import { layoutMeta, presetOf, resolveSrc, transitionMs } from './types';

type Ctx = CanvasRenderingContext2D;
type Img = HTMLImageElement;
export type ImageMap = Map<string, Img>;

const SCRIPT = '"Great Vibes", "Pinyon Script", cursive';
const SERIF = '"Cormorant Garamond", Georgia, serif';
const SANS = '"Be Vietnam Pro", system-ui, sans-serif';
const TAU = Math.PI * 2;

/* ================= Tiện ích ================= */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeBack = (t: number) => {
  const c = 1.5;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
/** 0..1 theo thời gian cục bộ, bắt đầu sau `delay` ms, kéo dài `dur` ms */
const appear = (t: number, delay: number, dur = 700) => easeOut(clamp((t - delay) / dur));
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const strHash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

function hexRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [250, 245, 240];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
const luminance = (hex: string) => {
  const [r, g, b] = hexRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
const shade = (hex: string, k: number) => {
  const [r, g, b] = hexRgb(hex);
  const f = (c: number) => Math.round(clamp(k < 0 ? c * (1 + k) : c + (255 - c) * k, 0, 255));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};

/* Canvas tạm dùng lại (theo khoá + kích thước) */
const buffers = new Map<string, HTMLCanvasElement>();
function buffer(key: string, w: number, h: number): HTMLCanvasElement {
  const k = `${key}:${w}x${h}`;
  let c = buffers.get(k);
  if (!c) {
    if (buffers.size > 10) buffers.clear();
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    buffers.set(k, c);
  }
  return c;
}
function bctx(c: HTMLCanvasElement): Ctx {
  const x = c.getContext('2d')!;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  x.filter = 'none';
  return x;
}

const imgOk = (img: Img | undefined): img is Img => !!img && img.complete && (img.naturalWidth || img.width) > 0;

/** Vẽ ảnh kiểu object-fit: cover, có zoom và lia (px, py ∈ [-1,1]) */
export function drawCover(ctx: Ctx, img: CanvasImageSource & { width: number; height: number }, dx: number, dy: number, dw: number, dh: number, zoom = 1, px = 0, py = 0) {
  const iw = (img as Img).naturalWidth || (img as HTMLVideoElement).videoWidth || img.width;
  const ih = (img as Img).naturalHeight || (img as HTMLVideoElement).videoHeight || img.height;
  if (!iw || !ih || dw <= 0 || dh <= 0) return;
  const scale = Math.max(dw / iw, dh / ih) * Math.max(1, zoom);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = ((iw - sw) / 2) * (1 + clamp(px, -1, 1));
  const sy = ((ih - sh) / 2) * (1 + clamp(py, -1, 1));
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

/* Ảnh mờ (thu nhỏ rồi phóng to) — rẻ, chạy mọi trình duyệt */
const blurCache = new WeakMap<Img, HTMLCanvasElement>();
function blurredOf(img: Img): HTMLCanvasElement {
  let c = blurCache.get(img);
  if (!c) {
    c = document.createElement('canvas');
    const r = (img.naturalWidth || 1) / (img.naturalHeight || 1);
    c.width = 48;
    c.height = Math.max(8, Math.round(48 / r));
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0, c.width, c.height);
    blurCache.set(img, c);
  }
  return c;
}

/** Làm nhoè cả khung (cho chuyển cảnh): thu nhỏ theo bán kính rồi phóng lại */
const filterOk = typeof document !== 'undefined' && 'filter' in (document.createElement('canvas').getContext('2d') || {});
function drawBlurred(ctx: Ctx, src: HTMLCanvasElement, radius: number, W: number, H: number) {
  if (radius < 0.5) {
    ctx.drawImage(src, 0, 0, W, H);
    return;
  }
  // canvas tạm cố định W/2 × H/2, chỉ dùng một vùng con → không cấp phát lại mỗi khung
  const f = clamp(1 / (1 + radius / 4), 0.04, 0.5);
  const sw = Math.max(2, Math.round(W * f));
  const sh = Math.max(2, Math.round(H * f));
  const tmp = buffer('blur', Math.ceil(W / 2), Math.ceil(H / 2));
  const x = bctx(tmp);
  x.clearRect(0, 0, sw + 2, sh + 2);
  const br = Math.max(0.5, radius * f * 0.6);
  if (filterOk) x.filter = `blur(${br.toFixed(2)}px)`;
  x.imageSmoothingQuality = 'high';
  // vẽ tràn mép một chút để rìa không bị nhạt do làm mờ với vùng trong suốt
  const m = filterOk ? Math.ceil(br * 2) : 0;
  x.drawImage(src, -m, -m, sw + m * 2, sh + m * 2);
  x.filter = 'none';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(tmp, 0, 0, sw, sh, 0, 0, W, H);
}

/* ================= Đường path ================= */
function heartPath(ctx: Ctx, cx: number, cy: number, size: number) {
  // size = chiều rộng; tâm hình học
  const s = size / 2;
  const P = (x: number, y: number): [number, number] => [cx + x * s, cy + (y + 0.02) * s];
  ctx.beginPath();
  ctx.moveTo(...P(0, -0.52));
  ctx.bezierCurveTo(...P(-0.2, -1.02), ...P(-1.02, -0.92), ...P(-1, -0.3));
  ctx.bezierCurveTo(...P(-0.98, 0.22), ...P(-0.42, 0.52), ...P(0, 0.92));
  ctx.bezierCurveTo(...P(0.42, 0.52), ...P(0.98, 0.22), ...P(1, -0.3));
  ctx.bezierCurveTo(...P(1.02, -0.92), ...P(0.2, -1.02), ...P(0, -0.52));
  ctx.closePath();
}

function archPath(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Hoạ tiết dây leo đối xứng, vẽ dần theo `p` */
function flourish(ctx: Ctx, cx: number, cy: number, width: number, color: string, p: number, lw: number) {
  if (p <= 0) return;
  const s = width / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  const L = width * 1.1;
  ctx.setLineDash([L, L]);
  ctx.lineDashOffset = L * (1 - easeInOut(p));
  for (const dir of [-1, 1]) {
    const X = (v: number) => cx + dir * v * s;
    ctx.beginPath();
    ctx.moveTo(X(0.06), cy);
    ctx.bezierCurveTo(X(0.25), cy - s * 0.16, X(0.42), cy + s * 0.14, X(0.6), cy);
    ctx.bezierCurveTo(X(0.72), cy - s * 0.1, X(0.86), cy - s * 0.06, X(1), cy + s * 0.02);
    ctx.stroke();
    // nhánh xoắn
    ctx.beginPath();
    ctx.moveTo(X(0.6), cy);
    ctx.bezierCurveTo(X(0.66), cy + s * 0.12, X(0.52), cy + s * 0.16, X(0.5), cy + s * 0.08);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // lá + nụ
  const a = clamp((p - 0.45) / 0.55);
  ctx.globalAlpha *= a;
  for (const dir of [-1, 1]) {
    for (const [px, py, rot, len] of [
      [0.3, -0.05, -0.7, 0.09],
      [0.42, 0.06, 0.6, 0.08],
      [0.78, -0.06, -0.5, 0.07],
    ]) {
      ctx.save();
      ctx.translate(cx + dir * px * s, cy + py * s);
      ctx.rotate(dir * rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, len * s * a, len * s * 0.36 * a, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx + dir * s * 1.03, cy + s * 0.02, lw * 1.6, 0, TAU);
    ctx.fill();
  }
  // tim nhỏ ở giữa
  heartPath(ctx, cx, cy, s * 0.1 * a + 0.01);
  ctx.fill();
  ctx.restore();
}

/* ================= Chữ ================= */
function font(ctx: Ctx, size: number, family: string, weight = 400, italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${Math.max(1, size).toFixed(1)}px ${family}`;
}

function spacedWidth(ctx: Ctx, s: string, sp: number) {
  let w = 0;
  for (const ch of s) w += ctx.measureText(ch).width + sp;
  return w - sp;
}
/** Chữ giãn cách (tự tính từng ký tự để chạy mọi trình duyệt) */
function spacedText(ctx: Ctx, s: string, x: number, y: number, sp: number, align: 'center' | 'left' = 'center') {
  const total = spacedWidth(ctx, s, sp);
  let cx = align === 'center' ? x - total / 2 : x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of s) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + sp;
  }
  ctx.textAlign = prev;
}

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const wd of words) {
      const test = line ? line + ' ' + wd : wd;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = wd;
      } else line = test;
    }
    if (line) out.push(line);
  }
  return out;
}

/** Cỡ chữ lớn nhất ≤ size sao cho dòng vừa maxW */
function fitSize(ctx: Ctx, text: string, size: number, maxW: number, family: string, weight = 400, italic = false) {
  font(ctx, size, family, weight, italic);
  const w = ctx.measureText(text).width;
  if (w <= maxW) return size;
  return Math.max(size * 0.35, (size * maxW) / w);
}

/** Đoạn văn ngắt dòng, tự thu nhỏ để vừa khung; trả về chiều cao thực */
function paragraph(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  size: number,
  family: string,
  opts: { italic?: boolean; weight?: number; lh?: number; align?: 'center' | 'left'; t?: number; delay?: number; measure?: boolean } = {},
): number {
  const lh = opts.lh ?? 1.35;
  let s = size;
  let lines: string[] = [];
  for (let k = 0; k < 12; k++) {
    font(ctx, s, family, opts.weight ?? 400, opts.italic);
    lines = wrap(ctx, text, maxW);
    if (lines.length * s * lh <= maxH || s < size * 0.4) break;
    s *= 0.9;
  }
  const h = lines.length * s * lh;
  if (opts.measure) return h;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  const base = ctx.globalAlpha;
  lines.forEach((ln, i) => {
    const a = opts.t === undefined ? 1 : appear(opts.t, (opts.delay ?? 0) + i * 180, 800);
    ctx.globalAlpha = base * a;
    ctx.fillText(ln, x, y + s * lh * (i + 0.5) + (1 - a) * s * 0.4);
  });
  ctx.globalAlpha = base;
  return h;
}

/* ================= Bảng màu ================= */
interface Pal {
  bg: string;
  ink: string;
  mute: string;
  accent: string;
  paper: string;
  dark: boolean;
  style: BgStyle;
}
function palette(cfg: SlideshowConfig): Pal {
  const P = presetOf(cfg.preset);
  const dark = luminance(cfg.bg) < 0.42;
  return {
    bg: cfg.bg,
    ink: dark ? '#F6EFE4' : '#2D2630',
    mute: dark ? 'rgba(246,239,228,.74)' : 'rgba(45,38,48,.68)',
    accent: cfg.accent || P.accent,
    paper: dark ? '#F7F1E6' : '#FFFFFF',
    dark,
    style: P.bgStyle,
  };
}

/* ================= Dòng thời gian ================= */
export interface SceneSpan {
  start: number;
  dur: number;
  /** thời lượng chuyển cảnh VÀO cảnh này (ms) */
  tr: number;
}
export function timeline(cfg: SlideshowConfig): SceneSpan[] {
  let acc = 0;
  return cfg.scenes.map((s, i) => {
    const dur = Math.max(1000, s.duration * 1000);
    const prev = i > 0 ? cfg.scenes[i - 1].duration * 1000 : dur;
    const tr = Math.min(transitionMs(s.transition), dur * 0.45, prev * 0.45);
    const span = { start: acc, dur, tr };
    acc += dur;
    return span;
  });
}
export const totalDuration = (cfg: SlideshowConfig | import('./schema').SlideshowConfigV2) => cfg.scenes.reduce((a, s) => a + ('hidden' in s ? (s.hidden ? 0 : Math.max(0, s.duration * 1000)) : Math.max(1000, s.duration * 1000)), 0);
export function sceneIndexAt(cfg: SlideshowConfig, t: number): number {
  const tl = timeline(cfg);
  for (let i = tl.length - 1; i >= 0; i--) if (t >= tl[i].start) return i;
  return 0;
}
export const sceneStart = (cfg: SlideshowConfig, i: number) => timeline(cfg)[i]?.start ?? 0;

/* ================= Tải ảnh & font ================= */
const imgCache = new Map<string, Promise<Img | null>>();
function loadOne(src: string): Promise<Img | null> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise<Img | null>((resolve) => {
      const url = resolveSrc(src);
      const img = new Image();
      img.decoding = 'async';
      try {
        const u = new URL(url, location.href);
        if (/^https?:$/.test(u.protocol) && u.origin !== location.origin) img.crossOrigin = 'anonymous';
      } catch {
        /* data: hoặc blob: */
      }
      img.onload = () => {
        (img.decode ? img.decode().catch(() => undefined) : Promise.resolve()).then(() => resolve(img));
      };
      img.onerror = () => {
        imgCache.delete(src);
        resolve(null);
      };
      img.src = url;
    });
    imgCache.set(src, p);
  }
  return p;
}
export async function loadImages(urls: string[]): Promise<Map<string, HTMLImageElement>> {
  const list = [...new Set(urls.filter(Boolean))];
  const res = await Promise.all(list.map((u) => loadOne(u)));
  const map = new Map<string, Img>();
  list.forEach((u, i) => {
    const im = res[i];
    if (im) map.set(u, im);
  });
  return map;
}

const FONT_SAMPLE = 'Save the date Thank you Đặng Quốc Bảo & Thu Hà ăâđêôơư ÀÁẢÃẠ ềếểễệ ờớởỡợ 0123456789 · “”';
// Font nguồn của trình chiếu (đổi tên "<họ> Ref" trong _base.css để không trộn với @fontsource của app).
export const SCENE_FONTS: Record<string,{family:string;weight:number;italic?:boolean}> = {
 cormorant:{family:'Cormorant Garamond Ref',weight:600,italic:true},playfair:{family:'Playfair Display Ref',weight:500,italic:true},garamond:{family:'EB Garamond Ref',weight:500,italic:true},fraunces:{family:'Fraunces Ref',weight:600,italic:true},noto:{family:'Noto Serif Ref',weight:400},corsc:{family:'Cormorant SC Ref',weight:500},vibes:{family:'Great Vibes Ref',weight:400},dancing:{family:'Dancing Script Ref',weight:700},pinyon:{family:'Pinyon Script Ref',weight:400},patrick:{family:'Patrick Hand Ref',weight:400},baloo:{family:'Baloo 2 Ref',weight:500},bvp:{family:'Be Vietnam Pro Ref',weight:400},inter:{family:'Inter Ref',weight:400},montserrat:{family:'Montserrat Ref',weight:400},quicksand:{family:'Quicksand Ref',weight:500},nunito:{family:'Nunito Ref',weight:400},lora:{family:'Lora Ref',weight:400},oswald:{family:'Oswald Ref',weight:300},hy:{family:'notoHy Ref',weight:900},
};
// WebKit có thể không bao giờ hoàn tất FontFaceSet.load với một số chuỗi tiếng Việt: giới hạn thời gian rồi
// báo lỗi rõ nếu không thể xác nhận font đã tải trước khi vẽ.
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<'timeout'>(r => setTimeout(() => r('timeout'), ms))]);
// A declared face can cover a range (including CSS wildcards such as U+00??).
function coversCodePoint(range:string, code:number):boolean {
 return range.split(',').some(part=>{const value=part.trim().replace(/^u\+/i,'');if(!value)return false;const [first,last]=value.split('-');const lo=parseInt(first.replace(/\?/g,'0'),16),hi=parseInt((last || first.replace(/\?/g,'F')),16);return Number.isFinite(lo)&&Number.isFinite(hi)&&code>=lo&&code<=hi;});
}
function weightRank(value:string, requested:number):number {
 const parts=value.trim().split(/\s+/).map(v=>v==='normal'?400:v==='bold'?700:Number(v));
 const low=parts[0],high=parts[1] ?? low;if(!Number.isFinite(low)||!Number.isFinite(high))return Infinity;
 if(requested>=low && requested<=high)return 0;
 const candidate=requested<low?low:high;
 if(requested>=400 && requested<=500){if(candidate>requested && candidate<=500)return candidate-requested;if(candidate<requested)return 1000+requested-candidate;return 2000+candidate-requested;}
 if(requested<400)return candidate<requested?requested-candidate:1000+candidate-requested;
 return candidate>requested?candidate-requested:1000+requested-candidate;
}
// Việc dò phạm vi ký tự của mọi tệp font tốn vài chục ms và chạy lại ở mỗi lần sửa cảnh: font đã nạp xong thì nhớ, lỗi thì lần sau thử lại.
const loadedFaces=new WeakMap<FontFaceSet,Map<string,Promise<void>>>();
function loadFontFace(meta:{family:string;italic?:boolean}, weight:number, fonts:FontFaceSet, sample=FONT_SAMPLE):Promise<void> {
 let known=loadedFaces.get(fonts);if(!known)loadedFaces.set(fonts,known=new Map());
 const key=[meta.family,weight,!!meta.italic,sample].join('|');
 let job=known.get(key);
 if(!job){job=checkFontFace(meta,weight,fonts,sample);known.set(key,job);job.catch(()=>known.delete(key));}
 return job;
}
async function checkFontFace(meta:{family:string;italic?:boolean}, weight:number, fonts:FontFaceSet, sample:string):Promise<void> {
 const spec=`${meta.italic?'italic ':''}${weight} 40px "${meta.family}"`, fail=()=>new Error(`Không tải được kiểu chữ: ${meta.family}`);
 try {
  if(typeof fonts[Symbol.iterator] !== 'function') {const loaded=await withTimeout(fonts.load(spec,sample),8000);if(loaded==='timeout' || !loaded.length)throw fail();return;}
  const matches=Array.from(fonts).filter(face=>face.family.replace(/^["']|["']$/g,'').toLowerCase()===meta.family.toLowerCase() && (face.style || 'normal')===(meta.italic?'italic':'normal'));
  if(!matches.length)throw fail();
  const needed=new Set<FontFace>();
  for(const character of sample){const code=character.codePointAt(0)!;const candidates=matches.filter(face=>coversCodePoint(face.unicodeRange || 'U+0-10FFFF',code));if(!candidates.length)throw fail();const best=Math.min(...candidates.map(face=>weightRank(face.weight || '400',weight)));if(!Number.isFinite(best))throw fail();for(const face of candidates)if(weightRank(face.weight || '400',weight)===best)needed.add(face);}
  const loaded=await withTimeout(Promise.all([...needed].map(face=>face.status==='loaded'?Promise.resolve(face):face.load())),8000);
  if(loaded==='timeout' || loaded.some(face=>face.status!=='loaded') || !fonts.check(spec,sample))throw fail();
 } catch {throw fail();}
}
async function loadSceneFont(id:string, weight:number, fonts:FontFaceSet):Promise<void> {
 const meta=SCENE_FONTS[id];if(!meta)throw new Error(`Không tìm thấy kiểu chữ: ${id}`);
 await loadFontFace(meta,weight,fonts,id==='hy'?'囍':FONT_SAMPLE);
}
/** Prepare each face used by the legacy canvas renderer, including italic variants. */
export async function ensureLegacyFonts(fonts:FontFaceSet=document.fonts):Promise<void> {
 for(const [family,weight,italic] of [['Great Vibes',400,false],['Cormorant Garamond',500,false],['Cormorant Garamond',600,false],['Cormorant Garamond',400,true],['Cormorant Garamond',500,true],['Be Vietnam Pro',500,false],['Be Vietnam Pro',600,false]] as const) await loadFontFace({family,italic},weight,fonts);
}
export async function ensureSceneFonts(ids:string[], fonts:FontFaceSet=document.fonts):Promise<void> {
 for(const id of new Set(ids)){const meta=SCENE_FONTS[id];if(!meta)throw new Error(`Không tìm thấy kiểu chữ: ${id}`);await loadSceneFont(id,meta.weight,fonts);}
 await withTimeout(fonts.ready,8000);
}
/** Source defaults and implicit font roles used by the extracted core. */
export function sourceFontRegistry() {
 const byId=Object.fromEntries(Object.entries(sourceFonts).map(([id,source])=>{const face=SCENE_FONTS[id];if(!face)throw new Error(`Không tìm thấy kiểu chữ nguồn: ${id}`);return [id,{...source,family:`"${face.family}"`}];}));
 return {display:byId.vibes,body:byId.lora,byId,scale:1.3};
}
export async function ensureSourceFonts(fonts:FontFaceSet=document.fonts):Promise<void> {
 const ids=['vibes','lora','dancing','corsc'];
 for(const id of ids){const meta=sourceFonts[id];await loadSceneFont(id,meta.weight,fonts);if(meta.bold!==meta.weight)await loadSceneFont(id,meta.bold,fonts);}
}

let fontsP: Promise<void> | null = null;
/** Nạp đủ font dùng bởi renderer cũ; lỗi tải font không bị bỏ qua. */
export function ensureFonts(): Promise<void> {
 if(!fontsP) fontsP=import('../templates/generated/templates/_base.css').then(async()=>{await ensureLegacyFonts();await ensureSceneFonts(['vibes','cormorant','bvp']);}).catch(error=>{fontsP=null;throw error;});
 return fontsP;
}

/* ================= Nền ================= */
function drawBg(d: D) {
  const { ctx, W, H, u, pal, gt } = d;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);
  switch (pal.style) {
    case 'linen': {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(255,255,255,.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case 'paper': {
      ctx.strokeStyle = rgba('#7C9CB8', 0.22);
      ctx.lineWidth = Math.max(1, u * 1.2);
      const step = u * 46;
      for (let y = step * 1.6; y < H; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(200,80,80,.28)';
      ctx.beginPath();
      ctx.moveTo(u * 90, 0);
      ctx.lineTo(u * 90, H);
      ctx.stroke();
      break;
    }
    case 'dots': {
      ctx.fillStyle = 'rgba(120,90,70,.12)';
      const step = u * 34;
      for (let y = step / 2, r = 0; y < H; y += step, r++)
        for (let x = (r % 2) * (step / 2); x < W; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, u * 2.4, 0, TAU);
          ctx.fill();
        }
      break;
    }
    case 'glow': {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      g.addColorStop(0, rgba(d.pal.accent, 0.16 + 0.04 * Math.sin(gt / 1400)));
      g.addColorStop(0.5, rgba('#4A2E5C', 0.18));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case 'film': {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,.25)');
      g.addColorStop(0.5, 'rgba(255,220,170,.05)');
      g.addColorStop(1, 'rgba(0,0,0,.3)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case 'magazine': {
      ctx.strokeStyle = rgba(pal.accent, 0.12);
      ctx.lineWidth = Math.max(1, u);
      const m = u * 28;
      ctx.strokeRect(m, m, W - m * 2, H - m * 2);
      break;
    }
    default:
  }
}

/* ================= Cảnh ================= */
interface D {
  ctx: Ctx;
  W: number;
  H: number;
  u: number;
  land: boolean;
  pal: Pal;
  t: number; // ms cục bộ của cảnh
  p: number; // tiến độ 0..1 trong suốt vòng đời cảnh
  gt: number; // thời gian toàn cục
  scene: Scene;
  motion: MotionId;
  img: (i: number) => Img | undefined;
  w: WeddingData;
}

const AUTO: MotionId[] = ['zoom-in', 'pan-right', 'zoom-out', 'pan-left'];
function kb(motion: MotionId, p: number, k = 1): { zoom: number; px: number; py: number } {
  const e = easeInOut(clamp(p));
  switch (motion) {
    case 'zoom-in':
      return { zoom: 1 + 0.16 * k * e, px: 0, py: -0.15 * e };
    case 'zoom-out':
      return { zoom: 1 + 0.16 * k * (1 - e), px: 0, py: -0.15 * (1 - e) };
    case 'pan-left':
      return { zoom: 1 + 0.14 * k, px: lerp(0.85, -0.85, e), py: 0 };
    case 'pan-right':
      return { zoom: 1 + 0.14 * k, px: lerp(-0.85, 0.85, e), py: 0 };
    default:
      return { zoom: 1, px: 0, py: 0 };
  }
}

/** Ảnh trong hộp (đã clip sẵn hoặc chữ nhật) với Ken Burns; thiếu ảnh → ô màu nhạt */
function photo(d: D, i: number, x: number, y: number, w: number, h: number, k = 1, offset = 0) {
  const { ctx } = d;
  const im = d.img(i);
  if (!imgOk(im)) {
    ctx.fillStyle = d.pal.dark ? '#3A3340' : '#E9DFDA';
    ctx.fillRect(x, y, w, h);
    return;
  }
  const m = d.motion === 'still' ? 'still' : d.motion;
  const mm = offset ? AUTO[(AUTO.indexOf(m) + offset + 4) % 4] || m : m;
  const { zoom, px, py } = kb(mm, d.p, k);
  drawCover(ctx, im, x, y, w, h, zoom, px, py);
}

function shadowOn(ctx: Ctx, u: number, blur = 30, oy = 12, a = 0.28) {
  ctx.shadowColor = `rgba(20,10,10,${a})`;
  ctx.shadowBlur = blur * u;
  ctx.shadowOffsetY = oy * u;
  ctx.shadowOffsetX = 0;
}
function shadowOff(ctx: Ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/** Ảnh nền mờ + lớp màu nền phủ (cho thẻ mở đầu / kết / cảnh chữ) */
function veilPhoto(d: D, alpha: number) {
  const im = d.img(0);
  if (!imgOk(im)) return;
  const { ctx, W, H } = d;
  const { zoom, px, py } = kb(d.motion === 'still' ? 'still' : 'zoom-in', d.p, 0.6);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawCover(ctx, blurredOf(im), 0, 0, W, H, zoom, px, py);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = d.pal.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function caption(d: D, text: string | undefined, cx: number, cy: number, maxW: number, size: number, delay = 500, color?: string) {
  if (!text) return;
  const { ctx } = d;
  const s = fitSize(ctx, text, size, maxW, SCRIPT);
  font(ctx, s, SCRIPT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const a = appear(d.t, delay, 900);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = color || d.pal.accent;
  ctx.fillText(text, cx, cy + (1 - a) * size * 0.3);
  ctx.restore();
}

function kickerText(d: D, text: string | undefined, cx: number, cy: number, size: number, delay: number, color?: string, align: 'center' | 'left' = 'center', maxW = Infinity) {
  if (!text) return;
  const { ctx } = d;
  const up = text.toUpperCase();
  let s = size;
  font(ctx, s, SANS, 500);
  const sw = spacedWidth(ctx, up, s * 0.32);
  if (sw > maxW) {
    s *= maxW / sw;
    font(ctx, s, SANS, 500);
  }
  const a = appear(d.t, delay);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = color || d.pal.accent;
  ctx.textBaseline = 'middle';
  spacedText(ctx, up, cx, cy + (1 - a) * s, s * 0.32, align);
  ctx.restore();
}

/* ---- 'intro' & 'outro' ---- */
function cardFrame(d: D) {
  const { ctx, W, H, u, pal } = d;
  const m = u * 34;
  const pr = appear(d.t, 0, 1600);
  ctx.save();
  ctx.strokeStyle = rgba(pal.accent, 0.55);
  ctx.lineWidth = Math.max(1, u * 1.4);
  const per = 2 * (W + H);
  ctx.setLineDash([per, per]);
  ctx.lineDashOffset = per * (1 - pr);
  ctx.strokeRect(m, m, W - m * 2, H - m * 2);
  ctx.lineWidth = Math.max(1, u * 0.8);
  ctx.strokeRect(m + u * 9, m + u * 9, W - (m + u * 9) * 2, H - (m + u * 9) * 2);
  ctx.setLineDash([]);
  // góc trang trí
  ctx.globalAlpha *= pr;
  ctx.fillStyle = pal.accent;
  for (const [x, y] of [
    [m, m],
    [W - m, m],
    [m, H - m],
    [W - m, H - m],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-u * 5, -u * 5, u * 10, u * 10);
    ctx.restore();
  }
  ctx.restore();
}

function drawIntro(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  veilPhoto(d, pal.dark ? 0.72 : 0.84);
  cardFrame(d);
  const tx = scene.text || {};
  const cx = W / 2;
  const names = (tx.title || '').split('&').map((s) => s.trim()).filter(Boolean);
  const big = u * (d.land ? 150 : 140);
  const maxW = W - u * 160;
  // tên: một dòng nếu vừa, không thì 3 dòng
  const one = names.join(' & ');
  font(ctx, big, SCRIPT);
  const fitsOne = ctx.measureText(one).width <= maxW && d.land;
  const blockH = fitsOne ? big * 1.1 : names.length > 1 ? big * 2.55 : big * 1.1;
  const top = H / 2 - blockH / 2;
  flourish(ctx, cx, top - u * 120, Math.min(W * 0.5, u * 420), pal.accent, appear(d.t, 200, 1600), Math.max(1, u * 2));
  kickerText(d, tx.kicker, cx, top - u * 58, u * 24, 350, pal.accent, 'center', maxW);
  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameA = appear(d.t, 650, 1100);
  ctx.save();
  ctx.globalAlpha *= nameA;
  if (fitsOne || names.length < 2) {
    font(ctx, fitSize(ctx, one, big, maxW, SCRIPT), SCRIPT);
    ctx.fillText(one, cx, top + big * 0.55 + (1 - nameA) * u * 20);
  } else {
    const s1 = fitSize(ctx, names[0], big, maxW, SCRIPT);
    const s2 = fitSize(ctx, names[1], big, maxW, SCRIPT);
    font(ctx, s1, SCRIPT);
    ctx.fillText(names[0], cx, top + big * 0.5 + (1 - nameA) * u * 20);
    font(ctx, big * 0.5, SERIF, 400, true);
    ctx.fillStyle = pal.accent;
    ctx.fillText('&', cx, top + big * 1.27);
    ctx.fillStyle = pal.ink;
    font(ctx, s2, SCRIPT);
    ctx.fillText(names[1], cx, top + big * 2.05 + (1 - nameA) * u * 20);
  }
  ctx.restore();
  if (tx.body) {
    const a = appear(d.t, 1300, 900);
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.fillStyle = pal.ink;
    font(ctx, u * 34, SERIF, 500);
    ctx.textBaseline = 'middle';
    spacedText(ctx, tx.body, cx, top + blockH + u * 62, u * 3);
    ctx.restore();
  }
  flourish(ctx, cx, top + blockH + u * 130, Math.min(W * 0.36, u * 300), pal.accent, appear(d.t, 1500, 1500), Math.max(1, u * 1.6));
}

function drawOutro(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  veilPhoto(d, pal.dark ? 0.7 : 0.82);
  cardFrame(d);
  const tx = scene.text || {};
  const cx = W / 2;
  const maxW = W - u * 180;
  const big = u * (d.land ? 190 : 170);
  const bodyH = tx.body ? paragraph(ctx, tx.body, cx, 0, Math.min(maxW, u * 820), u * 170, u * 38, SERIF, { italic: true, measure: true }) : 0;
  const total = u * 60 + big + u * 40 + bodyH + u * 90;
  let y = H / 2 - total / 2;
  kickerText(d, tx.kicker, cx, y + u * 20, u * 24, 200, pal.accent, 'center', maxW);
  y += u * 60;
  const a = appear(d.t, 400, 1200);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const s = fitSize(ctx, tx.title || '', big, maxW, SCRIPT);
  font(ctx, s, SCRIPT);
  ctx.fillText(tx.title || '', cx, y + big * 0.5 + (1 - a) * u * 24);
  ctx.restore();
  y += big + u * 40;
  if (tx.body) {
    ctx.fillStyle = pal.mute;
    paragraph(ctx, tx.body, cx, y, Math.min(maxW, u * 820), u * 170, u * 38, SERIF, { italic: true, t: d.t, delay: 1000 });
    y += bodyH;
  }
  // tim đập nhẹ
  const ha = appear(d.t, 1600, 800);
  const beat = 1 + 0.08 * Math.max(0, Math.sin(d.t / 260)) * ha;
  ctx.save();
  ctx.globalAlpha *= ha;
  ctx.fillStyle = pal.accent;
  heartPath(ctx, cx, y + u * 55, u * 34 * beat);
  ctx.fill();
  ctx.strokeStyle = rgba(pal.accent, 0.5);
  ctx.lineWidth = Math.max(1, u * 1.2);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * u * 34, y + u * 55);
    ctx.lineTo(cx + dir * u * 150, y + u * 55);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---- 'single-frame' ---- */
function drawSingle(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  const im = d.img(0);
  const ar = imgOk(im) ? clamp(im.naturalWidth / im.naturalHeight, 0.72, 1.5) : 0.8;
  const hasCap = !!scene.text?.title;
  const maxH = H * (d.land ? (hasCap ? 0.7 : 0.8) : hasCap ? 0.6 : 0.68);
  const maxW = W * (d.land ? 0.72 : 0.82);
  let h = maxH;
  let w = h * ar;
  if (w > maxW) {
    w = maxW;
    h = w / ar;
  }
  const b = Math.max(u * 14, Math.min(w, h) * 0.035);
  const capH = hasCap ? u * 120 : 0;
  const cx = W / 2;
  const cy = (H - capH) / 2 + (hasCap ? u * 10 : 0);
  const a = appear(d.t, 0, 900);
  const sc = lerp(0.94, 1, a);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(lerp(-0.02, 0, a) + (pal.style === 'paper' || pal.style === 'dots' ? -0.012 : 0));
  ctx.scale(sc, sc);
  ctx.globalAlpha *= a;
  shadowOn(ctx, u, 40, 16, pal.dark ? 0.55 : 0.25);
  ctx.fillStyle = pal.paper;
  ctx.fillRect(-w / 2 - b, -h / 2 - b, w + b * 2, h + b * 2);
  shadowOff(ctx);
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  photo(d, 0, -w / 2, -h / 2, w, h, 0.7);
  ctx.restore();
  if (pal.style === 'paper') tape(ctx, cx, cy - h / 2 - b, u, -0.05);
  caption(d, scene.text?.title, cx, cy + h / 2 + b + capH * 0.55, W * 0.8, u * 72);
}

function tape(ctx: Ctx, x: number, y: number, u: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(236,222,190,.78)';
  ctx.fillRect(-u * 60, -u * 16, u * 120, u * 32);
  ctx.strokeStyle = 'rgba(180,160,120,.35)';
  ctx.lineWidth = Math.max(1, u);
  ctx.strokeRect(-u * 60, -u * 16, u * 120, u * 32);
  ctx.restore();
}

/* ---- 'full' ---- */
function drawFull(d: D) {
  const { ctx, W, H, u, scene } = d;
  photo(d, 0, 0, 0, W, H, 1);
  const tx = scene.text || {};
  if (!tx.title && !tx.body) return;
  const g = ctx.createLinearGradient(0, H * 0.5, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.6)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.5, W, H * 0.5);
  const left = d.land;
  const x = left ? u * 90 : W / 2;
  const align = left ? 'left' : 'center';
  let y = H - u * (tx.body ? 150 : 100);
  const a = appear(d.t, 500, 1000);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = '#fff';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (tx.title) {
    const s = fitSize(ctx, tx.title, u * 96, W - u * 180, SCRIPT);
    font(ctx, s, SCRIPT);
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = u * 12;
    ctx.fillText(tx.title, x + (left ? (1 - a) * -u * 30 : 0), y);
    shadowOff(ctx);
  }
  if (tx.body) {
    y += u * 78;
    font(ctx, u * 24, SANS, 500);
    ctx.fillStyle = 'rgba(255,255,255,.88)';
    spacedText(ctx, tx.body.toUpperCase(), x, y, u * 5, left ? 'left' : 'center');
  }
  ctx.restore();
}

/* ---- 'arch' ---- */
function sideText(d: D, x: number, y: number, maxW: number, maxH: number, align: 'center' | 'left') {
  const { ctx, u, pal, scene } = d;
  const tx = scene.text || {};
  const titleS = tx.title ? fitSize(ctx, tx.title, u * 96, maxW, SCRIPT) : 0;
  const bodyMaxH = Math.max(u * 80, maxH - (tx.kicker ? u * 60 : 0) - titleS * 1.3);
  const bodyH = tx.body ? paragraph(ctx, tx.body, x, 0, maxW, bodyMaxH, u * 36, SERIF, { italic: true, measure: true }) : 0;
  const total = (tx.kicker ? u * 60 : 0) + (tx.title ? titleS * 1.3 : 0) + bodyH;
  let cy = y - total / 2;
  if (tx.kicker) {
    kickerText(d, tx.kicker, x, cy + u * 18, u * 22, 300, pal.accent, align, maxW);
    cy += u * 60;
  }
  if (tx.title) {
    const a = appear(d.t, 500, 900);
    ctx.save();
    ctx.globalAlpha *= a;
    font(ctx, titleS, SCRIPT);
    ctx.fillStyle = pal.ink;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(tx.title, x + (align === 'left' ? -(1 - a) * u * 30 : 0), cy + titleS * 0.62);
    ctx.restore();
    cy += titleS * 1.3;
  }
  if (tx.body) {
    ctx.fillStyle = pal.mute;
    paragraph(ctx, tx.body, x, cy, maxW, bodyMaxH, u * 36, SERIF, { italic: true, t: d.t, delay: 800, align });
  }
}

function drawArch(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  const tx = scene.text || {};
  const hasText = !!(tx.title || tx.body || tx.kicker);
  const flip = strHash(scene.id) % 2 === 1; // đổi bên xen kẽ
  let aw: number, ah: number, ax: number, ay: number;
  if (d.land) {
    ah = H * 0.8;
    aw = Math.min(ah * 0.68, W * 0.42);
    ax = hasText ? (flip ? W * 0.69 : W * 0.31) - aw / 2 : W / 2 - aw / 2;
    ay = (H - ah) / 2 + u * 10;
  } else {
    aw = W * (hasText ? 0.66 : 0.76);
    ah = Math.min(aw * 1.42, H * (hasText ? 0.56 : 0.72));
    ax = (W - aw) / 2;
    ay = hasText ? H * 0.08 : (H - ah) / 2;
  }
  const a = appear(d.t, 0, 1000);
  // khung viền lệch
  const off = u * 16;
  ctx.save();
  ctx.strokeStyle = rgba(pal.accent, 0.8);
  ctx.lineWidth = Math.max(1, u * 2);
  archPath(ctx, ax - off, ay - off, aw + off * 2, ah + off * 2);
  const per = (aw + ah) * 3;
  ctx.setLineDash([per, per]);
  ctx.lineDashOffset = per * (1 - appear(d.t, 200, 1600));
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= a;
  shadowOn(ctx, u, 36, 14, pal.dark ? 0.5 : 0.2);
  archPath(ctx, ax, ay + (1 - a) * u * 30, aw, ah);
  ctx.fillStyle = pal.paper;
  ctx.fill();
  shadowOff(ctx);
  ctx.clip();
  photo(d, 0, ax, ay + (1 - a) * u * 30, aw, ah, 0.8);
  ctx.restore();
  if (!hasText) return;
  if (d.land) sideText(d, flip ? W * 0.28 : W * 0.72, H / 2, W * 0.4, H * 0.7, 'center');
  else sideText(d, W / 2, ay + ah + (H - ay - ah) / 2, W * 0.84, H - ay - ah - u * 60, 'center');
}

/* ---- 'polaroid-3' ---- */
function drawPolaroids(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  const cw = d.land ? Math.min(W * 0.27, H * 0.56) : Math.min(W * 0.54, H * 0.3);
  const ch = cw * 1.2;
  const pos = d.land
    ? [
        [W * 0.3, H * 0.52, -0.13],
        [W * 0.5, H * 0.47, 0.06],
        [W * 0.7, H * 0.53, -0.05],
      ]
    : [
        [W * 0.4, H * 0.27, -0.1],
        [W * 0.6, H * 0.5, 0.07],
        [W * 0.42, H * 0.73, -0.04],
      ];
  pos.forEach(([x, y, r], i) => {
    const a = appear(d.t, 150 + i * 420, 800);
    if (a <= 0) return;
    const sc = lerp(1.25, 1, easeBack(clamp((d.t - 150 - i * 420) / 800)));
    ctx.save();
    ctx.translate(x, y - (1 - a) * u * 80);
    ctx.rotate(r + (1 - a) * 0.2 * (i % 2 ? 1 : -1));
    ctx.scale(sc, sc);
    ctx.globalAlpha *= a;
    shadowOn(ctx, u, 28, 12, pal.dark ? 0.5 : 0.28);
    ctx.fillStyle = '#FFFEFB';
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    shadowOff(ctx);
    const m = cw * 0.06;
    const ps = cw - m * 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-cw / 2 + m, -ch / 2 + m, ps, ps);
    ctx.clip();
    photo(d, i, -cw / 2 + m, -ch / 2 + m, ps, ps, 0.5, i);
    ctx.restore();
    if (i === 2 && scene.text?.title) {
      const s = fitSize(ctx, scene.text.title, cw * 0.11, ps, SCRIPT);
      font(ctx, s, SCRIPT);
      ctx.fillStyle = '#4A3B3F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scene.text.title, 0, ch / 2 - (ch - cw) / 2 - m * 0.2 + m * 0.4);
    }
    ctx.restore();
    if (a > 0.9 && (pal.style === 'paper' || i === 1)) tape(ctx, x + Math.sin(r) * ch * 0.5, y - Math.cos(r) * ch * 0.5, u, r * 1.5 + (i - 1) * 0.1);
  });
}

/* ---- 'heart' ---- */
function drawHeart(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  const hasCap = !!scene.text?.title;
  const size = d.land ? Math.min(H * 0.86, W * 0.5) : Math.min(W * 0.84, H * 0.52);
  const cx = d.land && hasCap ? W * 0.38 : W / 2;
  const cy = d.land ? H / 2 + u * 4 : hasCap ? H * 0.42 : H / 2;
  // tim bay lên
  for (let i = 0; i < 14; i++) {
    const sp = 0.035 + hash(i + 3) * 0.04;
    const y = H - ((((d.gt * sp) / 1000) * u * 100 + hash(i) * H * 1.3) % (H * 1.3)) + u * 40;
    const x = hash(i + 9) * W + Math.sin(d.gt / 900 + i) * u * 20;
    const s = u * (12 + hash(i + 5) * 22);
    ctx.save();
    ctx.globalAlpha *= 0.18 + hash(i + 2) * 0.25;
    ctx.fillStyle = pal.accent;
    heartPath(ctx, x, y, s);
    ctx.fill();
    ctx.restore();
  }
  const a = appear(d.t, 0, 900);
  const sc = lerp(0.82, 1, easeBack(clamp(d.t / 900)));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sc, sc);
  ctx.globalAlpha *= a;
  ctx.strokeStyle = rgba(pal.accent, 0.5);
  ctx.lineWidth = Math.max(1, u * 1.6);
  heartPath(ctx, 0, 0, size * 1.1);
  ctx.stroke();
  shadowOn(ctx, u, 36, 14, pal.dark ? 0.5 : 0.22);
  heartPath(ctx, 0, 0, size);
  ctx.fillStyle = pal.paper;
  ctx.fill();
  shadowOff(ctx);
  heartPath(ctx, 0, 0, size * 0.96);
  ctx.clip();
  photo(d, 0, -size / 2, -size / 2, size, size, 0.7);
  ctx.restore();
  if (hasCap) {
    if (d.land) caption(d, scene.text?.title, W * 0.78, H / 2, W * 0.36, u * 96, 600);
    else caption(d, scene.text?.title, W / 2, cy + size * 0.6 + u * 70, W * 0.86, u * 90, 600);
  }
}

/* ---- 'pair' ---- */
function drawPair(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  const hasCap = !!scene.text?.title;
  const capH = hasCap ? u * 130 : 0;
  const gap = u * 56;
  const b = u * 12;
  const boxes: [number, number, number, number][] = [];
  if (d.land) {
    const h = (H - capH) * 0.8;
    const w = Math.min((W * 0.84 - gap) / 2, h * 0.82);
    const x0 = W / 2 - w - gap / 2;
    const y0 = (H - capH - h) / 2 + (hasCap ? u * 20 : 0);
    boxes.push([x0, y0, w, h], [W / 2 + gap / 2, y0, w, h]);
  } else {
    const w = W * 0.82;
    const h = Math.min((H - capH) * 0.42, w * 0.9);
    const y0 = (H - capH) / 2 - h - gap / 2 + (hasCap ? u * 20 : 0);
    boxes.push([(W - w) / 2, y0, w, h], [(W - w) / 2, y0 + h + gap, w, h]);
  }
  boxes.forEach(([x, y, w, h], i) => {
    const a = appear(d.t, i * 250, 1000);
    const dx = (1 - a) * (d.land ? (i ? 1 : -1) * u * 120 : 0);
    const dy = (1 - a) * (d.land ? 0 : (i ? 1 : -1) * u * 120);
    ctx.save();
    ctx.globalAlpha *= a;
    shadowOn(ctx, u, 30, 12, pal.dark ? 0.5 : 0.2);
    ctx.fillStyle = pal.paper;
    ctx.fillRect(x + dx - b, y + dy - b, w + b * 2, h + b * 2);
    shadowOff(ctx);
    ctx.beginPath();
    ctx.rect(x + dx, y + dy, w, h);
    ctx.clip();
    photo(d, i, x + dx, y + dy, w, h, 0.6, i ? 2 : 0);
    ctx.restore();
  });
  if (hasCap) {
    const last = boxes[boxes.length - 1];
    caption(d, scene.text?.title, W / 2, last[1] + last[3] + b + capH * 0.5, W * 0.86, u * 76, 700);
  }
}

/* ---- 'text' ---- */
function drawTextScene(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  veilPhoto(d, pal.dark ? 0.8 : 0.88);
  const tx = scene.text || {};
  const cx = W / 2;
  const maxW = d.land ? W * 0.64 : W * 0.82;
  const bodyMax = H * (d.land ? 0.42 : 0.5);
  const bodyH = tx.body ? paragraph(ctx, tx.body, cx, 0, maxW, bodyMax, u * (d.land ? 54 : 50), SERIF, { italic: true, weight: 500, lh: 1.3, measure: true }) : 0;
  const total = u * 130 + (tx.kicker ? u * 50 : 0) + bodyH + (tx.title ? u * 120 : 0);
  let y = H / 2 - total / 2;
  // dấu ngoặc kép lớn
  const qa = appear(d.t, 0, 900);
  ctx.save();
  ctx.globalAlpha *= qa * 0.85;
  ctx.fillStyle = pal.accent;
  font(ctx, u * 220, SERIF, 600);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('“', cx, y + u * 110);
  ctx.restore();
  y += u * 130;
  if (tx.kicker) {
    kickerText(d, tx.kicker, cx, y + u * 10, u * 22, 250, pal.accent, 'center', maxW);
    y += u * 50;
  }
  if (tx.body) {
    ctx.fillStyle = pal.ink;
    paragraph(ctx, tx.body, cx, y, maxW, bodyMax, u * (d.land ? 54 : 50), SERIF, { italic: true, weight: 500, lh: 1.3, t: d.t, delay: 450 });
    y += bodyH;
  }
  if (tx.title) {
    const la = appear(d.t, 1400, 900);
    ctx.save();
    ctx.globalAlpha *= la;
    ctx.strokeStyle = rgba(pal.accent, 0.6);
    ctx.lineWidth = Math.max(1, u * 1.4);
    ctx.beginPath();
    ctx.moveTo(cx - u * 40 * la, y + u * 36);
    ctx.lineTo(cx + u * 40 * la, y + u * 36);
    ctx.stroke();
    ctx.restore();
    caption(d, tx.title, cx, y + u * 92, maxW, u * 64, 1500);
  }
}

/* ---- 'filmstrip' ---- */
function drawFilm(d: D) {
  const { ctx, W, H, u, pal, scene } = d;
  const hasCap = !!scene.text?.title;
  const horiz = W >= H;
  const film = '#15110F';
  const cross = horiz ? H : W;
  const along = horiz ? W : H;
  const bandT = cross * (horiz ? 0.52 : 0.66);
  const frameT = bandT * 0.72;
  const frameL = frameT * (horiz ? 1.42 : 0.8);
  const gap = frameL * 0.08;
  const capOff = hasCap ? u * 50 : 0;
  const bandC = cross / 2 - (horiz ? capOff : 0);
  const a = appear(d.t, 0, 900);
  const slide = lerp(0.55, -0.55, easeInOut(d.p)) * (frameL + gap) + (1 - a) * along * 0.25;
  ctx.save();
  if (!horiz) {
    // xoay hệ trục: vẽ như dải ngang rồi xoay 90°
    ctx.translate(W, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.globalAlpha *= a;
  shadowOn(ctx, u, 40, 16, 0.4);
  ctx.fillStyle = film;
  ctx.fillRect(-10, bandC - bandT / 2, along + 20, bandT);
  shadowOff(ctx);
  // lỗ răng cưa
  const hole = bandT * 0.07;
  const step = hole * 2.2;
  const off = ((slide % step) + step) % step;
  ctx.fillStyle = 'rgba(240,232,220,.85)';
  for (const yy of [bandC - bandT / 2 + bandT * 0.07, bandC + bandT / 2 - bandT * 0.07 - hole]) {
    for (let x = off - step; x < along + step; x += step) {
      roundRect(ctx, x, yy, hole * 1.2, hole, hole * 0.25);
      ctx.fill();
    }
  }
  const startX = along / 2 - (frameL * 3 + gap * 2) / 2 + slide;
  for (let i = -2; i < 5; i++) {
    const x = startX + i * (frameL + gap);
    if (x > along || x + frameL < 0) continue;
    const idx = ((i % 3) + 3) % 3;
    const y = bandC - frameT / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, frameL, frameT);
    ctx.clip();
    if (!horiz) {
      // ảnh trong khung phải đứng thẳng
      ctx.translate(x + frameL / 2, y + frameT / 2);
      ctx.rotate(-Math.PI / 2);
      const im = d.img(idx);
      if (imgOk(im)) drawCover(ctx, im, -frameT / 2, -frameL / 2, frameT, frameL, 1.05);
    } else {
      const im = d.img(idx);
      if (imgOk(im)) drawCover(ctx, im, x, y, frameL, frameT, 1.05);
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(230,180,90,.55)';
    font(ctx, hole * 0.8, SANS, 600);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${(i + 13) % 36}A`, x + hole, bandC + bandT / 2 - bandT * 0.15 + hole * 0.6);
  }
  ctx.restore();
  if (hasCap) {
    if (horiz) caption(d, scene.text?.title, W / 2, bandC + bandT / 2 + (H - bandC - bandT / 2) / 2, W * 0.8, u * 76, 600);
    else caption(d, scene.text?.title, W / 2, H - u * 70, W * 0.86, u * 60, 600, pal.dark ? pal.ink : pal.accent);
  }
}

const LAYOUT_DRAW: Record<string, (d: D) => void> = {
  intro: drawIntro,
  outro: drawOutro,
  'single-frame': drawSingle,
  full: drawFull,
  arch: drawArch,
  'polaroid-3': drawPolaroids,
  heart: drawHeart,
  pair: drawPair,
  text: drawTextScene,
  filmstrip: drawFilm,
};

/** Vẽ một cảnh tại thời điểm cục bộ (dùng cho thumbnail và trong renderFrame) */
export function renderScene(ctx: Ctx, cfg: SlideshowConfig, index: number, localMs: number, images: ImageMap, w: WeddingData, globalMs = localMs) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const scene = cfg.scenes[index];
  const pal = palette(cfg);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (!scene) {
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return;
  }
  const life = scene.duration * 1000 + 1200;
  const motion: MotionId = scene.motion === 'auto' ? AUTO[strHash(scene.id) % 4] : scene.motion;
  const d: D = {
    ctx,
    W,
    H,
    u: Math.min(W, H) / 1000,
    land: W / H > 1.15,
    pal,
    t: localMs,
    p: clamp(localMs / life),
    gt: globalMs,
    scene,
    motion,
    img: (i) => {
      const src = scene.photos[i] ?? (layoutMeta(scene.layout).optional ? undefined : scene.photos[i % Math.max(1, scene.photos.length)]);
      return src ? images.get(src) : undefined;
    },
    w,
  };
  drawBg(d);
  (LAYOUT_DRAW[scene.layout] || drawFull)(d);
  ctx.restore();
}

/* ================= Chuyển cảnh ================= */
type TransFn = (ctx: Ctx, A: HTMLCanvasElement, B: HTMLCanvasElement, p: number, W: number, H: number, pal: Pal) => void;

function drawAt(ctx: Ctx, src: HTMLCanvasElement, W: number, H: number, scale: number, rot = 0, alpha = 1, dx = 0, dy = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2 + dx, H / 2 + dy);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.drawImage(src, -W / 2, -H / 2, W, H);
  ctx.restore();
}

const TRANS: Record<TransitionId, TransFn> = {
  cut: (ctx, _A, B, _p, W, H) => ctx.drawImage(B, 0, 0, W, H),
  fade: (ctx, A, B, p, W, H) => {
    ctx.drawImage(A, 0, 0, W, H);
    ctx.globalAlpha = easeInOut(p);
    ctx.drawImage(B, 0, 0, W, H);
    ctx.globalAlpha = 1;
  },
  'fade-black': (ctx, A, B, p, W, H) => {
    const first = p < 0.5;
    ctx.drawImage(first ? A : B, 0, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${first ? easeIn(p * 2) : easeIn((1 - p) * 2)})`;
    ctx.fillRect(0, 0, W, H);
  },
  'slide-left': (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    ctx.drawImage(A, -e * W * 0.35, 0, W, H);
    ctx.fillStyle = `rgba(0,0,0,${0.35 * e})`;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = W * 0.03;
    ctx.drawImage(B, (1 - e) * W, 0, W, H);
    ctx.restore();
  },
  'slide-up': (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    ctx.drawImage(A, 0, -e * H, W, H);
    ctx.drawImage(B, 0, (1 - e) * H, W, H);
  },
  zoom: (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    drawAt(ctx, A, W, H, 1 + e * 0.35, 0, 1);
    drawAt(ctx, B, W, H, 0.82 + 0.18 * easeOut(p), 0, easeOut(clamp(p * 1.4)));
  },
  blur: (ctx, A, B, p, W, H) => {
    const r = Math.sin(Math.PI * p) * Math.min(W, H) * 0.03;
    ctx.globalAlpha = 1;
    drawBlurred(ctx, A, r, W, H);
    ctx.globalAlpha = easeInOut(p);
    drawBlurred(ctx, B, r, W, H);
    ctx.globalAlpha = 1;
  },
  'wipe-diagonal': (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    ctx.drawImage(A, 0, 0, W, H);
    const k = (W + H) * 1.05;
    const off = e * k;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-H, 0);
    ctx.lineTo(off - H * 0.5, 0);
    ctx.lineTo(off - H * 1.5, H);
    ctx.lineTo(-H * 2, H);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(B, 0, 0, W, H);
    ctx.restore();
    // vệt sáng mép quét
    ctx.save();
    ctx.globalAlpha = Math.sin(Math.PI * p) * 0.8;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.min(W, H) * 0.006;
    ctx.beginPath();
    ctx.moveTo(off - H * 0.5, 0);
    ctx.lineTo(off - H * 1.5, H);
    ctx.stroke();
    ctx.restore();
  },
  'iris-circle': (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    ctx.drawImage(A, 0, 0, W, H);
    const R = Math.hypot(W, H) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.max(0.1, e * R), 0, TAU);
    ctx.clip();
    ctx.drawImage(B, 0, 0, W, H);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = Math.sin(Math.PI * p) * 0.9;
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = Math.min(W, H) * 0.005;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.max(0.1, e * R), 0, TAU);
    ctx.stroke();
    ctx.restore();
  },
  'heart-wipe': (ctx, A, B, p, W, H, pal) => {
    const e = easeIn(clamp(p * 1.05)) * 0.4 + easeInOut(p) * 0.6;
    ctx.drawImage(A, 0, 0, W, H);
    const size = Math.max(1, e * Math.max(W, H) * 3.2);
    ctx.save();
    heartPath(ctx, W / 2, H / 2 + size * 0.05, size);
    ctx.clip();
    ctx.drawImage(B, 0, 0, W, H);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = Math.sin(Math.PI * p) * 0.9;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = Math.min(W, H) * 0.008;
    heartPath(ctx, W / 2, H / 2 + size * 0.05, size);
    ctx.stroke();
    ctx.restore();
  },
  curtain: (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    ctx.drawImage(B, 0, 0, W, H);
    // hai nửa ảnh cũ kéo sang hai bên, co nếp như rèm
    for (const side of [0, 1]) {
      const sx = side * (W / 2);
      const w = (W / 2) * (1 - e * 0.85);
      const x = side ? W - w : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, w, H);
      ctx.clip();
      ctx.drawImage(A, sx, 0, W / 2, H, x, 0, w, H);
      // nếp rèm
      const folds = 6;
      for (let i = 0; i < folds; i++) {
        const gx = x + (w / folds) * i;
        const g = ctx.createLinearGradient(gx, 0, gx + w / folds, 0);
        g.addColorStop(0, `rgba(0,0,0,${0.32 * e})`);
        g.addColorStop(0.5, `rgba(255,255,255,${0.12 * e})`);
        g.addColorStop(1, `rgba(0,0,0,${0.32 * e})`);
        ctx.fillStyle = g;
        ctx.fillRect(gx, 0, w / folds + 1, H);
      }
      ctx.restore();
    }
  },
  'book-flip': (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    const half = W / 2;
    // nền: trái là A, phải là B
    ctx.drawImage(A, 0, 0, half, H, 0, 0, half, H);
    ctx.drawImage(B, half, 0, half, H, half, 0, half, H);
    const c = Math.cos(Math.PI * e);
    ctx.save();
    if (c > 0) {
      // nửa phải của A gập về gáy
      const w = half * c;
      ctx.drawImage(A, half, 0, half, H, half, 0, w, H);
      const g = ctx.createLinearGradient(half, 0, half + w, 0);
      g.addColorStop(0, `rgba(0,0,0,${0.35 * (1 - c)})`);
      g.addColorStop(1, `rgba(0,0,0,${0.1 * (1 - c)})`);
      ctx.fillStyle = g;
      ctx.fillRect(half, 0, w, H);
    } else {
      // nửa trái của B mở ra từ gáy
      const w = half * -c;
      ctx.drawImage(B, 0, 0, half, H, half - w, 0, w, H);
      const g = ctx.createLinearGradient(half - w, 0, half, 0);
      g.addColorStop(0, `rgba(255,255,255,${0.15 * (1 + c)})`);
      g.addColorStop(1, `rgba(0,0,0,${0.35 * (1 + c)})`);
      ctx.fillStyle = g;
      ctx.fillRect(half - w, 0, w, H);
    }
    // bóng gáy sách
    const s = ctx.createLinearGradient(half - W * 0.03, 0, half + W * 0.03, 0);
    s.addColorStop(0, 'rgba(0,0,0,0)');
    s.addColorStop(0.5, `rgba(0,0,0,${0.25 * Math.sin(Math.PI * p)})`);
    s.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = s;
    ctx.fillRect(half - W * 0.03, 0, W * 0.06, H);
    ctx.restore();
  },
  'flash-white': (ctx, A, B, p, W, H) => {
    const first = p < 0.45;
    ctx.drawImage(first ? A : B, 0, 0, W, H);
    const a = first ? easeIn(p / 0.45) : 1 - easeOut((p - 0.45) / 0.55);
    ctx.fillStyle = `rgba(255,252,246,${a})`;
    ctx.fillRect(0, 0, W, H);
  },
  'film-burn': (ctx, A, B, p, W, H) => {
    ctx.drawImage(A, 0, 0, W, H);
    ctx.globalAlpha = clamp((p - 0.35) / 0.4);
    ctx.drawImage(B, 0, 0, W, H);
    ctx.globalAlpha = 1;
    const k = Math.sin(Math.PI * p);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const M = Math.max(W, H);
    for (let i = 0; i < 5; i++) {
      const x = W * (hash(i + 1) * 0.8 + 0.1) + Math.sin(p * 3 + i) * W * 0.1;
      const y = H * (hash(i + 11) * 0.8 + 0.1) + Math.cos(p * 2 + i) * H * 0.1;
      const r = M * (0.25 + hash(i + 21) * 0.35) * (0.5 + k);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,236,190,${0.9 * k})`);
      g.addColorStop(0.35, `rgba(255,150,40,${0.6 * k})`);
      g.addColorStop(0.7, `rgba(190,40,10,${0.3 * k})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  },
  shutter: (ctx, A, B, p, W, H) => {
    ctx.drawImage(A, 0, 0, W, H);
    const n = 9;
    const sh = H / n;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const lp = easeInOut(clamp(p * 1.6 - (i / n) * 0.6));
      const h = sh * lp;
      ctx.rect(0, i * sh + (sh - h) / 2, W, h + 0.5);
    }
    ctx.clip();
    ctx.drawImage(B, 0, 0, W, H);
    ctx.restore();
  },
  dreamy: (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    const r = Math.sin(Math.PI * p) * Math.min(W, H) * 0.018;
    drawBlurred(ctx, A, r, W, H);
    ctx.globalAlpha = e;
    drawBlurred(ctx, B, r, W, H);
    // quầng sáng
    ctx.globalAlpha = Math.sin(Math.PI * p) * 0.35;
    ctx.globalCompositeOperation = 'screen';
    drawBlurred(ctx, p < 0.5 ? A : B, Math.min(W, H) * 0.05, W, H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(255,248,240,${Math.sin(Math.PI * p) * 0.18})`;
    ctx.globalAlpha = 1;
    ctx.fillRect(0, 0, W, H);
  },
  'spin-zoom': (ctx, A, B, p, W, H) => {
    const e = easeInOut(p);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    drawAt(ctx, A, W, H, 1 + e * 0.9, e * 0.6, 1 - easeIn(p));
    drawAt(ctx, B, W, H, 0.4 + 0.6 * easeOut(p), -(1 - easeOut(p)) * 0.6, easeOut(clamp(p * 1.5)));
  },
};

/* ================= Hiệu ứng phủ ================= */
let grainTile: HTMLCanvasElement | null = null;
function grain(): HTMLCanvasElement {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 256;
    const x = grainTile.getContext('2d')!;
    const im = x.createImageData(256, 256);
    let s = 1234567;
    for (let i = 0; i < im.data.length; i += 4) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const v = (s >> 16) & 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
  }
  return grainTile;
}

let sparkSprite: HTMLCanvasElement | null = null;
function spark(): HTMLCanvasElement {
  if (!sparkSprite) {
    sparkSprite = document.createElement('canvas');
    sparkSprite.width = sparkSprite.height = 64;
    const x = sparkSprite.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,250,235,1)');
    g.addColorStop(0.18, 'rgba(255,230,170,.85)');
    g.addColorStop(0.5, 'rgba(255,200,120,.2)');
    g.addColorStop(1, 'rgba(255,200,120,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    x.strokeStyle = 'rgba(255,245,220,.8)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(32, 4);
    x.lineTo(32, 60);
    x.moveTo(4, 32);
    x.lineTo(60, 32);
    x.stroke();
  }
  return sparkSprite;
}

function overlays(ctx: Ctx, cfg: SlideshowConfig, t: number, W: number, H: number) {
  const ov = new Set(cfg.overlays);
  const u = Math.min(W, H) / 1000;
  const frame = Math.floor(t / 42);
  if (ov.has('sepia')) {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = '#8C6A43';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#F2DDB4';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (ov.has('grain')) {
    const tile = grain();
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = ov.has('sepia') ? 0.2 : 0.12;
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      const k = Math.max(1, W / 1400);
      ctx.translate(-hash(frame) * 256 * k, -hash(frame + 99) * 256 * k);
      ctx.scale(k, k);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W / k + 512, H / k + 512);
    }
    ctx.restore();
    if (ov.has('sepia')) {
      // nhấp nháy + vết xước phim
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${0.05 * hash(frame + 7)})`;
      ctx.fillRect(0, 0, W, H);
      if (hash(frame * 3) > 0.55) {
        ctx.strokeStyle = 'rgba(255,245,225,.28)';
        ctx.lineWidth = Math.max(1, u * 1.5);
        const x = hash(frame + 5) * W;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (hash(frame + 6) - 0.5) * u * 30, H);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  if (ov.has('sparkles')) {
    const sp = spark();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const n = 70;
    for (let i = 0; i < n; i++) {
      const speed = 8 + hash(i + 1) * 22;
      const y = (((hash(i + 2) * (H + u * 60) - (t / 1000) * speed * u) % (H + u * 60)) + (H + u * 60)) % (H + u * 60) - u * 30;
      const x = hash(i + 3) * W + Math.sin(t / 1700 + i * 1.7) * u * 18;
      const tw = Math.max(0, Math.sin(t / (380 + hash(i + 4) * 900) + i * 2.3));
      const s = u * (10 + hash(i + 5) * 26) * (0.6 + tw * 0.6);
      ctx.globalAlpha = 0.15 + tw * 0.75;
      ctx.drawImage(sp, x - s / 2, y - s / 2, s, s);
    }
    ctx.restore();
  }
  if (ov.has('vignette')) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.58);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(20,10,10,.38)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

/* ================= Khung hình ================= */
/**
 * Vẽ toàn bộ khung hình tại thời điểm tMs (ms). Thuần theo thời gian:
 * cùng cfg + tMs + ảnh → cùng kết quả (dùng cho xem trước và xuất video).
 */
export function renderFrame(ctx: Ctx, cfg: SlideshowConfig, tMs: number, images: Map<string, HTMLImageElement>, w: WeddingData) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const pal = palette(cfg);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const tl = timeline(cfg);
  const total = totalDuration(cfg);
  if (!tl.length) {
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pal.mute;
    font(ctx, Math.min(W, H) * 0.04, SERIF, 500, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Chưa có cảnh nào', W / 2, H / 2);
    ctx.restore();
    return;
  }
  const t = clamp(tMs, 0, total);
  let i = tl.length - 1;
  while (i > 0 && t < tl[i].start) i--;
  const span = tl[i];
  const local = t - span.start;
  const tr = span.tr;
  if (tr > 0 && local < tr) {
    const A = buffer('A', W, H);
    const B = buffer('B', W, H);
    const actx = bctx(A);
    if (i > 0) renderScene(actx, cfg, i - 1, tl[i - 1].dur + local, images, w, t);
    else {
      actx.fillStyle = pal.bg;
      actx.fillRect(0, 0, W, H);
    }
    renderScene(bctx(B), cfg, i, local, images, w, t);
    ctx.clearRect(0, 0, W, H);
    (TRANS[cfg.scenes[i].transition] || TRANS.fade)(ctx, A, B, clamp(local / tr), W, H, pal);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  } else {
    renderScene(ctx, cfg, i, local, images, w, t);
  }
  overlays(ctx, cfg, t, W, H);
  // mờ về nền ở cuối
  const tail = total - t;
  if (tail < 700) {
    ctx.globalAlpha = 1 - tail / 700;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Màu chữ tương phản (cho UI) */
export const inkOn = (bg: string) => (luminance(bg) < 0.42 ? '#F6EFE4' : '#2D2630');
export { shade };

/** Renderer dùng chung cho preview và bộ xuất theo từng khung hình. */
export function createSlideshowRenderer(canvas: HTMLCanvasElement, config: SlideshowConfig | import('./schema').SlideshowConfigV2, wedding: WeddingData) {
  const v2 = 'schemaVersion' in config ? config : null;
  const legacy: SlideshowConfig = v2 ? {
    ...((v2.legacy || {}) as unknown as SlideshowConfig),
    preset: (v2.presetId as SlideshowConfig['preset']) || 'album',
    scenes: v2.scenes.filter(s => !s.hidden).map(s => ({
      id:s.id, layout: ({single:'full',framed:'single-frame',duo:'pair',polaroid3:'polaroid-3',textcard:'text'} as Record<string, Scene['layout']>)[s.layoutId] || s.layoutId as Scene['layout'],
      photos:s.photos.map(p=>p.src), text:Object.fromEntries(s.textLayers.map(t=>[t.key,t.text])), duration:s.duration,
      transition:s.transition.id as TransitionId, motion:s.motion as MotionId,
    })), music:v2.music, resolution:v2.resolution, aspect:v2.aspect,
    bg:typeof v2.legacy?.bg === 'string' ? v2.legacy.bg : '#FBF3EE', accent:typeof v2.legacy?.accent === 'string' ? v2.legacy.accent : '#B4566A',
    overlays:Array.isArray(v2.legacy?.overlays) ? v2.legacy.overlays as SlideshowConfig['overlays'] : [], uploads:v2.uploads,
  } : config as SlideshowConfig;
  let images: ImageMap = new Map(); let disposed = false; let video: HTMLVideoElement | null = null;
  const waitVideo = (event: string) => new Promise<void>((resolve,reject)=>{ if (!video) return resolve(); const v=video; const timeout=window.setTimeout(()=>{cleanup();reject(new Error('Không giải mã được video nền'));},10000); const cleanup=()=>{clearTimeout(timeout);v.removeEventListener(event,done);v.removeEventListener('error',fail)}; const done=()=>{cleanup();resolve()}; const fail=()=>{cleanup();reject(new Error('Không tải được video nền'))};v.addEventListener(event,done,{once:true});v.addEventListener('error',fail,{once:true}); });
  return {
    async prepare() { await ensureFonts(); if(v2){await ensureSceneFonts(v2.scenes.flatMap(s=>s.textLayers.filter(l=>l.text).map(l=>l.fontId)));await ensureSourceFonts();} const stickerUrls=v2 ? v2.scenes.flatMap(s=>s.stickers.map(st=>listAssets().find(a=>a.id===st.assetId)?.localUrl || st.assetId)) : []; const urls=[...legacy.scenes.flatMap(s=>s.photos),...stickerUrls].filter(Boolean); images=await loadImages(urls); const failed=urls.filter(url=>!images.has(url)); if(failed.length) throw new Error(`Không tải được ảnh: ${failed[0]}`); if(v2?.backgroundId){const bg=BACKGROUND_CATALOG.find(b=>b.id===v2.backgroundId); const asset=bg && listAssets({kind:'video'}).find(a=>a.sourceUrl.endsWith(bg.videoFile)); if(!asset) throw new Error(`Không tìm thấy video nền: ${v2.backgroundId}`); video=document.createElement('video');video.muted=true;video.preload='auto';video.src=asset.localUrl;const ready=waitVideo('loadeddata');video.load();await ready;} },
    async prepareFrame(tMs: number) { if(disposed) throw new Error('Renderer đã được đóng'); if(video && Number.isFinite(video.duration) && video.duration>0){const t=(Math.max(0,tMs)/1000)%video.duration;if(Math.abs(video.currentTime-t)>.001){const ready=waitVideo('seeked');video.currentTime=t;await ready;}} },
    draw(tMs: number) { if(disposed) throw new Error('Renderer đã được đóng'); const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('Không mở được canvas'); if(v2 && (!v2.legacy || v2.backgroundId || v2.effectPackId !== 'khong' || v2.scenes.some(s=>s.hidden || s.stickers.length || (s.transition.id !== 'fade' && TRANSITION_CATALOG.some(t=>t.id===s.transition.id)) || s.textLayers.some((l,i)=>l.x!==.1 || l.y!==.35+i*.1 || l.width!==.8 || l.rotation!==0 || l.opacity!==1 || l.fontId!=='cormorant' || l.fontSize!==60 || l.color!=='#2d2630') || !['single','framed','duo','polaroid3','textcard','intro','outro','arch','heart','filmstrip'].includes(s.layoutId) || s.photos.some(p=>p.zoom!==1 || p.rotation!==0 || p.focal.x!==.5 || p.focal.y!==.5)))) drawV2Frame(ctx,v2,tMs,images,video); else renderFrame(ctx,legacy,tMs,images,wedding); },
    dispose() { disposed=true; disposeV2Surface(canvas); images.clear(); if(video){video.pause();video.removeAttribute('src');video.load();video=null;} },
  };
}

/** Render one source scene without global motion, transition or post effects. */
export function drawV2SceneRaster(ctx:Ctx,cfg:import('./schema').SlideshowConfigV2,s:import('./schema').SlideSceneV2,images:ImageMap,localMs=0,video:HTMLVideoElement|null=null) {
 const width=ctx.canvas.width,height=ctx.canvas.height;
ctx.save();ctx.globalAlpha=1;ctx.clearRect(0,0,width,height);
 const layout=sourceLayout(s.layoutId,width,height), unit=Math.min(width,height);
 const effect=EFFECT_PACK_CATALOG.find(e=>e.id===cfg.effectPackId) || EFFECT_PACK_CATALOG[0];
 const card=effect.card, legacyBg=cfg.effectPackId==='khong' && typeof cfg.legacy?.bg==='string' ? cfg.legacy.bg : null, legacyAccent=cfg.effectPackId==='khong' && typeof cfg.legacy?.accent==='string' ? cfg.legacy.accent : null, bg=legacyBg?[legacyBg,legacyBg]:card.bg, sourcePalette={bg,accent:legacyAccent || card.accent,ink:legacyBg?inkOn(legacyBg):card.ink,dark:luminance(bg[0])<.42,theme:PRESET_CATALOG.find(p=>p.id===cfg.presetId)?.backdrop,clear:!!video};
 const fontRegistry=sourceFontRegistry();
 const defaultLayer=(l:import('./schema').TextLayer,i:number)=>!!layout.texts.find((t:{key:string})=>t.key===l.key) && l.x===.1 && l.y===.35+i*.1 && l.width===.8 && l.height===.1 && l.fontId==='cormorant' && l.fontSize===60 && l.color==='#2d2630' && l.rotation===0 && l.opacity===1 && l.align==='center';
 const sourceTexts=Object.fromEntries(s.textLayers.flatMap((l,i)=>defaultLayer(l,i)?[[l.key,l.text]]:[]));
 const sourceImages=new Map<string,CanvasImageSource>();
 const photos=s.photos.map((p,i)=>{const img=images.get(p.src);if(!img)return '';const key=`${i}:${p.src}`;const box=layout.photos[i];
 if(box && (p.zoom!==1 || p.rotation!==0 || p.focal.x!==.5 || p.focal.y!==.5)){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(box.w));c.height=Math.max(1,Math.round(box.h));const x=c.getContext('2d')!;x.translate(c.width/2,c.height/2);x.rotate(p.rotation*Math.PI/180);drawCover(x,img,-c.width/2,-c.height/2,c.width,c.height,p.zoom,(p.focal.x-.5)*2,(p.focal.y-.5)*2);sourceImages.set(key,c);}else sourceImages.set(key,img);return key;});
 // The source preview displays single photos directly with a centered cover crop.
 // Other layouts are first rendered into a separate canvas, as in the source H path.
 if(s.layoutId==='single' && photos[0] && sourceImages.has(photos[0])){const image=sourceImages.get(photos[0])! as CanvasImageSource & {width:number;height:number};ctx.fillStyle='#1A1416';ctx.fillRect(0,0,width,height);drawCover(ctx,image,0,0,width,height);}
 else {const layer=buffer('source-scene',width,height), layerCtx=bctx(layer);layerCtx.clearRect(0,0,width,height);drawSourceScene(layerCtx,{layout:s.layoutId,photos,texts:sourceTexts},width,height,sourcePalette,fontRegistry,(key:string)=>sourceImages.get(key) || null);ctx.drawImage(layer,0,0);}

 for(const st of s.stickers){const url=listAssets().find(a=>a.id===st.assetId)?.localUrl || st.assetId;const img=images.get(url);if(img){ctx.save();ctx.globalAlpha*=st.opacity;ctx.translate((st.x+st.width/2)*width,(st.y+st.height/2)*height);ctx.rotate(st.rotation*Math.PI/180);ctx.drawImage(img,-st.width*width/2,-st.height*height/2,st.width*width,st.height*height);ctx.restore();}}
 for(const [li,layer] of s.textLayers.entries()){if(defaultLayer(layer,li))continue;const base=layout.texts.find((t: {key:string})=>t.key===layer.key);const untouched=layer.x===.1 && layer.y===.35+li*.1 && layer.width===.8 && layer.height===.1 && layer.fontId==='cormorant' && layer.fontSize===60 && layer.color==='#2d2630';const l=base && untouched?{...layer,x:base.x/width,y:base.y/height,width:base.w/width,height:base.h/height,fontSize:base.size*1080/height,align:base.align,color:base.color==='light'?'#fff8f2':base.color==='gold'?'#e8c67e':base.color==='accent'?'#b4566a':'#2b1a15'}:layer;ctx.save();ctx.globalAlpha*=l.opacity;ctx.translate((l.x+l.width/2)*width,(l.y+l.height/2)*height);ctx.rotate(l.rotation*Math.PI/180);ctx.fillStyle=l.color;const face=SCENE_FONTS[l.fontId] || SCENE_FONTS.cormorant;ctx.font=`${face.italic?'italic ':''}${face.weight} ${l.fontSize*height/1080}px "${face.family}", serif`;ctx.textAlign=l.align;ctx.textBaseline='middle';const x=l.align==='left'?-l.width*width/2:l.align==='right'?l.width*width/2:0;ctx.fillText(l.text,x,0,l.width*width);ctx.restore();}ctx.restore();
}

const dynamicSurfaces=new WeakMap<HTMLCanvasElement,SourceDynamicSurface>();
export function disposeV2Surface(canvas:HTMLCanvasElement){const surface=dynamicSurfaces.get(canvas);if(surface){surface.dispose();dynamicSurfaces.delete(canvas);}}

/** Shared frame path: source raster, motion, transition and post-processing. */
export function drawV2Frame(ctx:Ctx,cfg:import('./schema').SlideshowConfigV2,tMs:number,images:ImageMap,video:HTMLVideoElement|null) {
 const scenes=cfg.scenes.filter(s=>!s.hidden),width=ctx.canvas.width,height=ctx.canvas.height;
 if(!scenes.length){ctx.clearRect(0,0,width,height);return;}
 const timeline=sourceDynamicTimeline(scenes), time=Math.min(Math.max(0,tMs/1000),timeline.total);
 let index=scenes.length-1;while(index>0 && time<timeline.starts[index])index--;
 const inTransition=index>0 && timeline.tr[index]>0 && time<timeline.starts[index]+timeline.tr[index];
 const active=inTransition?[index-1,index]:[index],rasters=new Map<number,{image:CanvasImageSource & {width:number;height:number};kind:'photo'|'card'}>();
 for(const i of active){const scene=scenes[i],p=scene.photos[0],image=p && images.get(p.src);const raw=scene.layoutId==='single' && image && p.zoom===1 && p.rotation===0 && p.focal.x===.5 && p.focal.y===.5 && !scene.stickers.length && !scene.textLayers.some(l=>l.text);
  if(raw)rasters.set(i,{image,kind:'photo'});
  else {const raster=buffer(`source-dynamic-${i}`,width,height),x=bctx(raster);drawV2SceneRaster(x,cfg,scene,images,Math.max(0,(time-timeline.starts[i])*1000),video);rasters.set(i,{image:raster,kind:scene.layoutId==='single'?'photo':'card'});}
 }
 let surface=dynamicSurfaces.get(ctx.canvas);if(!surface){surface=new SourceDynamicSurface(width,height);dynamicSurfaces.set(ctx.canvas,surface);}
 const bg=cfg.backgroundId ? BACKGROUND_CATALOG.find(item=>item.id===cfg.backgroundId) : null;
 surface.draw(ctx,scenes,tMs,rasters,cfg.effectPackId,video,bg?.dim ?? 1);
 if(cfg.effectPackId==='khong' && Array.isArray(cfg.legacy?.overlays))overlays(ctx,{overlays:cfg.legacy.overlays} as SlideshowConfig,tMs,width,height);
}
