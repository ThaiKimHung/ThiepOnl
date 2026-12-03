/*
 * Bộ vẽ nền chuyển động cho màn hình LED — canvas 2D thuần, vẽ procedural.
 * - Một vòng requestAnimationFrame dùng chung cho mọi canvas đang chạy.
 * - Vẽ theo kích thước thật (devicePixelRatio), giới hạn ~8.3 triệu điểm ảnh (4K).
 * - Tự dừng khi tab ẩn / canvas ra khỏi màn hình; destroy() gỡ sạch RAF + observer.
 */
import type { SceneId } from './types';

export type RGB = [number, number, number];

export interface SceneInfo {
  id: SceneId;
  name: string;
  desc: string;
  /** Màu nhấn mặc định */
  accent: string;
  /** Màu chữ chính */
  ink: string;
  /** Nền tối hay sáng (quyết định bóng chữ) */
  dark: boolean;
  /** Nền CSS dự phòng khi canvas chưa vẽ */
  base: string;
}

export const SCENES: SceneInfo[] = [
  { id: 'sao-roi', name: 'Sao rơi mặt hồ', desc: 'Sao tụ rồi bung ra, rơi xuống mặt hồ phản chiếu', accent: '#a9c1ff', ink: '#f6f5ff', dark: true, base: '#060a24' },
  { id: 'ho-sao', name: 'Sân khấu kim tuyến', desc: 'Trần & sàn lấp lánh, đèn rọi, sao rơi gợn sàn', accent: '#e0a8ff', ink: '#fff6fd', dark: true, base: '#12071f' },
  { id: 'sao-bang', name: 'Ngân hà sao băng', desc: 'Dải ngân hà, sao băng, tim nhỏ rơi', accent: '#ff8fb8', ink: '#fff5fa', dark: true, base: '#05061a' },
  { id: 'tuyet', name: 'Tuyết rơi', desc: 'Tuyết nhiều lớp và ánh bokeh', accent: '#bfe3ff', ink: '#ffffff', dark: true, base: '#0c2547' },
  { id: 'anh-vang', name: 'Ánh vàng', desc: 'Kim tuyến vàng bay lên, bokeh ấm', accent: '#f3c969', ink: '#fff4dc', dark: true, base: '#1a1007' },
  { id: 'hoa-roi', name: 'Hoa rơi', desc: 'Nền hồng kem, cánh hoa rơi xoay', accent: '#c94f74', ink: '#6a2341', dark: false, base: '#fbe3e4' },
  { id: 'den-troi', name: 'Đèn trời', desc: 'Đèn trời bay lên trên đồi đêm', accent: '#ffb35c', ink: '#fff3e4', dark: true, base: '#140f2c' },
  { id: 'phao-hoa', name: 'Pháo hoa', desc: 'Pháo hoa nổ tròn, vòng và hình tim', accent: '#ffcf6e', ink: '#fffaf0', dark: true, base: '#04040e' },
];
export const sceneInfo = (id: SceneId) => SCENES.find((s) => s.id === id) || SCENES[0];

/* ---------------- tiện ích ---------------- */
export function hexRgb(h: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0 ? 0 : a > 1 ? 1 : a.toFixed(3)})`;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const WHITE: RGB = [255, 255, 255];
const R = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[(Math.random() * arr.length) | 0];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const outCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(x)));
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 2; // ~[-1,1]
const TAU = Math.PI * 2;

function mk(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
}

/* Sprite vẽ sẵn, lưu theo khoá (màu + loại) */
const cache = new Map<string, HTMLCanvasElement>();
function cached(key: string, make: () => HTMLCanvasElement) {
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 240) cache.clear();
    c = make();
    cache.set(key, c);
  }
  return c;
}
/** Đốm sáng tròn: lõi trắng → màu → trong suốt */
function glowSprite(c: RGB, hard = 0.14) {
  return cached(`g${c.map((x) => x | 0)}${hard}`, () => {
    const [cv, g] = mk(128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, rgba(mix(c, WHITE, 0.85), 1));
    gr.addColorStop(hard, rgba(mix(c, WHITE, 0.3), 0.85));
    gr.addColorStop(0.36, rgba(c, 0.26));
    gr.addColorStop(0.7, rgba(c, 0.06));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return cv;
  });
}
/** Đĩa bokeh: lòng đều, viền sáng nhẹ, mép mềm */
function bokehSprite(c: RGB) {
  return cached(`b${c.map((x) => x | 0)}`, () => {
    const [cv, g] = mk(128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, rgba(c, 0.5));
    gr.addColorStop(0.72, rgba(c, 0.58));
    gr.addColorStop(0.88, rgba(mix(c, WHITE, 0.25), 0.75));
    gr.addColorStop(0.96, rgba(c, 0.25));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return cv;
  });
}
/** Sao 4 cánh lấp lánh */
function sparkSprite(c: RGB) {
  return cached(`s${c.map((x) => x | 0)}`, () => {
    const [cv, g] = mk(128);
    g.drawImage(glowSprite(c, 0.08), 32, 32, 64, 64);
    g.globalCompositeOperation = 'lighter';
    const ray = (horiz: boolean) => {
      const gr = horiz ? g.createLinearGradient(0, 64, 128, 64) : g.createLinearGradient(64, 0, 64, 128);
      gr.addColorStop(0, rgba(c, 0));
      gr.addColorStop(0.5, rgba(mix(c, WHITE, 0.8), 1));
      gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr;
      g.beginPath();
      if (horiz) {
        g.moveTo(0, 64);
        g.quadraticCurveTo(64, 61, 128, 64);
        g.quadraticCurveTo(64, 67, 0, 64);
      } else {
        g.moveTo(64, 0);
        g.quadraticCurveTo(61, 64, 64, 128);
        g.quadraticCurveTo(67, 64, 64, 0);
      }
      g.fill();
    };
    ray(true);
    ray(false);
    return cv;
  });
}
function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.beginPath();
  g.moveTo(cx, cy + s * 0.32);
  g.bezierCurveTo(cx - s * 0.62, cy - s * 0.05, cx - s * 0.38, cy - s * 0.62, cx, cy - s * 0.28);
  g.bezierCurveTo(cx + s * 0.38, cy - s * 0.62, cx + s * 0.62, cy - s * 0.05, cx, cy + s * 0.32);
  g.closePath();
}
function heartSprite(c: RGB) {
  return cached(`h${c.map((x) => x | 0)}`, () => {
    const [cv, g] = mk(128);
    g.drawImage(glowSprite(c, 0.05), 0, 0, 128, 128);
    g.shadowColor = rgba(c, 1);
    g.shadowBlur = 14;
    const gr = g.createLinearGradient(40, 30, 88, 96);
    gr.addColorStop(0, rgba(mix(c, WHITE, 0.75), 1));
    gr.addColorStop(1, rgba(c, 1));
    g.fillStyle = gr;
    heartPath(g, 64, 66, 64);
    g.fill();
    return cv;
  });
}
/** Cánh hoa (hướng lên trên), có khía ở đầu */
function petalSprite(c: RGB, v: number) {
  return cached(`p${c.map((x) => x | 0)}${v}`, () => {
    const [cv, g] = mk(96);
    const gr = g.createLinearGradient(48, 8, 48, 92);
    gr.addColorStop(0, rgba(mix(c, WHITE, 0.55), 1));
    gr.addColorStop(0.6, rgba(c, 1));
    gr.addColorStop(1, rgba(mix(c, [120, 30, 60], 0.25), 1));
    g.fillStyle = gr;
    g.beginPath();
    const notch = v % 2 === 0;
    g.moveTo(48, 92);
    g.bezierCurveTo(10, 70, 8, 26, 30, 10);
    if (notch) {
      g.quadraticCurveTo(40, 6, 48, 18);
      g.quadraticCurveTo(56, 6, 66, 10);
    } else g.quadraticCurveTo(48, 0, 66, 10);
    g.bezierCurveTo(88, 26, 86, 70, 48, 92);
    g.fill();
    g.strokeStyle = rgba(mix(c, WHITE, 0.6), 0.35);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(48, 88);
    g.quadraticCurveTo(46, 50, 48, 24);
    g.stroke();
    return cv;
  });
}
/** Mảnh kim tuyến hình thoi */
function flakeSprite(c: RGB) {
  return cached(`f${c.map((x) => x | 0)}`, () => {
    const [cv, g] = mk(64);
    const gr = g.createLinearGradient(16, 4, 48, 60);
    gr.addColorStop(0, rgba(mix(c, WHITE, 0.7), 1));
    gr.addColorStop(0.5, rgba(c, 1));
    gr.addColorStop(1, rgba(mix(c, [80, 40, 0], 0.35), 1));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(32, 2);
    g.lineTo(58, 32);
    g.lineTo(32, 62);
    g.lineTo(6, 32);
    g.closePath();
    g.fill();
    return cv;
  });
}
function lanternSprite(c: RGB) {
  return cached(`l${c.map((x) => x | 0)}`, () => {
    const [cv, g] = mk(128, 160);
    // quầng sáng nằm trọn trong sprite (tránh bị cắt vuông)
    g.globalAlpha = 0.8;
    g.drawImage(glowSprite(c, 0.04), 0, 16, 128, 128);
    g.globalAlpha = 1;
    const gr = g.createLinearGradient(0, 46, 0, 118);
    gr.addColorStop(0, rgba(mix(c, [140, 40, 10], 0.35), 1));
    gr.addColorStop(0.65, rgba(c, 1));
    gr.addColorStop(1, rgba(mix(c, WHITE, 0.8), 1));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(46, 44);
    g.quadraticCurveTo(64, 38, 82, 44);
    g.lineTo(88, 112);
    g.quadraticCurveTo(64, 120, 40, 112);
    g.closePath();
    g.fill();
    g.fillStyle = rgba(mix(c, WHITE, 0.9), 0.95);
    g.beginPath();
    g.ellipse(64, 114, 14, 3.5, 0, 0, TAU);
    g.fill();
    return cv;
  });
}

const spr = (g: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, r: number) => g.drawImage(img, x - r, y - r, r * 2, r * 2);

/* ---------------- khung cảnh ---------------- */
interface Frame {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  /** đơn vị = cạnh ngắn */
  u: number;
  /** giây (đã nhân tốc độ) */
  t: number;
  dt: number;
  acc: RGB;
  /** hệ số mật độ hạt */
  af: number;
}
interface Scene {
  init(f: Frame): void;
  draw(f: Frame): void;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  max: number;
  flat: number;
}
function drawRipples(f: Frame, list: Ripple[], color: RGB) {
  const { ctx: g, u, dt } = f;
  g.lineWidth = Math.max(1, u * 0.0022);
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i];
    r.age += dt;
    const k = r.age / r.life;
    if (k >= 1) {
      list.splice(i, 1);
      continue;
    }
    if (k < 0.25) {
      g.globalAlpha = (1 - k / 0.25) * 0.9;
      spr(g, glowSprite(color), r.x, r.y, u * 0.03 * (0.5 + r.flat));
      g.globalAlpha = 1;
    }
    for (let j = 0; j < 3; j++) {
      const kk = k - j * 0.13;
      if (kk <= 0) continue;
      const rx = r.max * outCubic(kk);
      g.strokeStyle = rgba(mix(color, WHITE, 0.5), (1 - k) * (0.55 - j * 0.14));
      g.beginPath();
      g.ellipse(r.x, r.y, rx, rx * r.flat, 0, 0, TAU);
      g.stroke();
    }
  }
}

interface Faller {
  x: number;
  y: number;
  vy: number;
  vx: number;
  r: number;
  land: number;
  ph: number;
}

/* 1. Sao rơi mặt hồ */
function saoRoi(): Scene {
  let hz = 0;
  let stars: { tx: number; ty: number; a: number; rr: number; r: number; ph: number; tw: number; d: number; b: number }[] = [];
  let falls: Faller[] = [];
  let rips: Ripple[] = [];
  let glints: { x: number; y: number; w: number; ph: number; tw: number }[] = [];
  let buf = mk(1)[0];
  let bctx = buf.getContext('2d')!;
  const BURST = 1.4;
  const spawn = (f: Frame, s: Faller, first: boolean) => {
    s.x = R(0.04, 0.96) * f.W;
    s.y = first ? -R(0.05, 1.4) * f.H : -R(0.02, 0.2) * f.H;
    s.vy = f.u * R(0.05, 0.11);
    s.vx = f.u * R(-0.008, 0.008);
    s.r = f.u * R(0.004, 0.009);
    s.land = hz + (f.H - hz) * Math.pow(R(0.06, 1), 1.3) * 0.94;
    s.ph = R(0, TAU);
  };
  return {
    init(f) {
      const { W, H, u, af } = f;
      hz = Math.round(H * (H > W ? 0.7 : 0.63));
      stars = Array.from({ length: Math.round(280 * af) }, () => ({
        tx: R(0, W),
        ty: hz * Math.pow(Math.random(), 1.15) * 0.98,
        a: R(0, TAU),
        rr: u * 0.07 * Math.sqrt(Math.random()),
        r: u * (Math.random() < 0.12 ? R(0.006, 0.011) : R(0.0018, 0.004)),
        ph: R(0, TAU),
        tw: R(0.8, 3),
        d: R(0, 0.3),
        b: R(0.45, 1),
      }));
      falls = Array.from({ length: Math.round(26 * af) }, () => {
        const s = {} as Faller;
        spawn(f, s, true);
        return s;
      });
      rips = [];
      glints = Array.from({ length: Math.round(40 * af) }, () => ({
        x: R(0, W),
        y: hz + (H - hz) * Math.pow(Math.random(), 0.8),
        w: u * R(0.008, 0.03),
        ph: R(0, TAU),
        tw: R(0.6, 2),
      }));
      buf.width = Math.max(1, Math.round(W / 2));
      buf.height = Math.max(1, Math.round(hz / 2));
      bctx = buf.getContext('2d')!;
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      const cx = W / 2;
      const cy = hz * 0.52;
      // bầu trời
      const sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#02030c');
      sky.addColorStop(0.55, '#0a1238');
      sky.addColorStop(1, rgba(mix([24, 36, 98], acc, 0.25), 1));
      g.fillStyle = sky;
      g.fillRect(0, 0, W, hz + 2);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.45;
      g.drawImage(glowSprite(acc, 0.02), cx - W * 0.7, hz - u * 0.35, W * 1.4, u * 0.7);
      g.globalAlpha = 1;
      // sao nền: tụ giữa → bung ra
      const spark = sparkSprite(mix(acc, WHITE, 0.6));
      const dot = glowSprite(mix(acc, WHITE, 0.7));
      const gather = clamp01(t / 1.1);
      for (const s of stars) {
        const ang = s.a + Math.min(t, BURST) * 2.2;
        const sx = cx + Math.cos(ang) * s.rr * (0.35 + 0.65 * gather);
        const sy = cy + Math.sin(ang) * s.rr * 0.8 * (0.35 + 0.65 * gather);
        const p = t < BURST ? 0 : outExpo((t - BURST - s.d) / 1.8);
        const x = sx + (s.tx - sx) * p;
        const y = sy + (s.ty - sy) * p;
        const tw = 0.55 + 0.45 * Math.sin(t * s.tw + s.ph);
        g.globalAlpha = s.b * tw * (t < BURST ? gather : 1);
        if (s.r > u * 0.005) spr(g, spark, x, y, s.r * 4);
        else spr(g, dot, x, y, s.r * 3);
      }
      // chớp sáng lúc bung
      if (t < BURST + 1.6) {
        const k = t < BURST ? t / BURST : 1 - (t - BURST) / 1.6;
        const rad = t < BURST ? u * (0.05 + 0.08 * k) : u * (0.13 + 0.6 * (1 - k));
        g.globalAlpha = clamp01(k) * 0.9;
        spr(g, glowSprite(mix(acc, WHITE, 0.4)), cx, cy, rad);
      }
      // sao rơi (phần trên mặt nước)
      const fs = sparkSprite(mix(acc, WHITE, 0.75));
      const run = t > BURST + 0.4;
      const drawFall = (s: Faller) => {
        const tail = g.createLinearGradient(s.x, s.y, s.x - s.vx * 0.5, s.y - u * 0.06);
        tail.addColorStop(0, rgba(mix(acc, WHITE, 0.6), 0.5));
        tail.addColorStop(1, rgba(acc, 0));
        g.globalAlpha = 1;
        g.strokeStyle = tail;
        g.lineWidth = s.r * 0.9;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x - s.vx * 0.5, s.y - u * 0.06);
        g.stroke();
        g.globalAlpha = 0.75 + 0.25 * Math.sin(t * 6 + s.ph);
        spr(g, fs, s.x, s.y, s.r * 4.2);
      };
      for (const s of falls) {
        if (run) {
          s.y += s.vy * dt;
          s.x += s.vx * dt + Math.sin(t * 0.8 + s.ph) * u * 0.004 * dt;
          if (s.y >= s.land) {
            const depth = (s.land - hz) / (H - hz);
            rips.push({ x: s.x, y: s.land, age: 0, life: 2.8, max: u * (0.05 + 0.13 * depth), flat: 0.1 + 0.22 * depth });
            spawn(f, s, false);
          }
        }
        if (s.y < hz) drawFall(s);
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      // mặt hồ: chép nửa trên (độ phân giải 1/2) rồi lật dọc theo từng dải có gợn
      bctx.drawImage(f.canvas, 0, 0, W, hz, 0, 0, buf.width, buf.height);
      g.fillStyle = '#03061a';
      g.fillRect(0, hz, W, H - hz);
      const wh = H - hz;
      const step = Math.max(2, Math.round(H / 300));
      const sc = buf.height / hz;
      for (let d = 0; d < wh; d += step) {
        const src = hz - d - step;
        if (src < 0) break;
        const k = d / wh;
        const dx = (Math.sin((d / u) * 70 - t * 1.7) * 0.0035 + Math.sin((d / u) * 23 + t * 0.9) * 0.0025) * u * (0.25 + k * 1.4);
        // dải chồng 1px, vẽ đục để không lộ vạch
        g.drawImage(buf, 0, src * sc, buf.width, step * sc, Math.round(dx - u * 0.02), hz + d, Math.round(W + u * 0.04), step + 1);
      }
      const water = g.createLinearGradient(0, hz, 0, H);
      water.addColorStop(0, 'rgba(3,6,26,0.22)');
      water.addColorStop(1, 'rgba(2,4,16,0.68)');
      g.fillStyle = water;
      g.fillRect(0, hz, W, wh);
      // đường chân trời
      g.globalCompositeOperation = 'lighter';
      const line = g.createLinearGradient(0, 0, W, 0);
      line.addColorStop(0, rgba(acc, 0));
      line.addColorStop(0.5, rgba(mix(acc, WHITE, 0.5), 0.55));
      line.addColorStop(1, rgba(acc, 0));
      g.fillStyle = line;
      g.fillRect(0, hz - Math.max(1, u * 0.0012), W, Math.max(1, u * 0.0024));
      // ánh lấp lánh trên mặt nước
      const gl = glowSprite(mix(acc, WHITE, 0.6));
      for (const p of glints) {
        const a = Math.pow(0.5 + 0.5 * Math.sin(t * p.tw + p.ph), 6);
        if (a < 0.02) continue;
        g.globalAlpha = a * 0.7 * clamp01(t - BURST);
        const k = (p.y - hz) / wh;
        g.drawImage(gl, p.x - p.w * (0.5 + k), p.y - u * 0.003, p.w * (1 + 2 * k), u * 0.006);
      }
      g.globalAlpha = 1;
      drawRipples(f, rips, acc);
      for (const s of falls) if (s.y >= hz) drawFall(s);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    },
  };
}

/* 2. Sân khấu kim tuyến */
function hoSao(): Scene {
  let fy = 0;
  let strands: { x: number; len: number; ph: number; n: number; seed: number }[] = [];
  let floor: { x: number; y: number; r: number; ph: number; tw: number }[] = [];
  let beams: { x: number; w: number; ph: number; sp: number }[] = [];
  let falls: Faller[] = [];
  let rips: Ripple[] = [];
  const spawn = (f: Frame, s: Faller, first: boolean) => {
    s.x = R(0.05, 0.95) * f.W;
    s.y = first ? -R(0.1, 1.3) * f.H : -R(0.02, 0.15) * f.H;
    s.vy = f.u * R(0.07, 0.13);
    s.vx = 0;
    s.r = f.u * R(0.004, 0.008);
    s.land = fy + (f.H - fy) * R(0.08, 0.92);
    s.ph = R(0, TAU);
  };
  return {
    init(f) {
      const { W, H, u, af } = f;
      fy = Math.round(H * (H > W ? 0.78 : 0.74));
      const ns = Math.round(56 * af);
      strands = Array.from({ length: ns }, (_, i) => {
        const len = H * (0.05 + 0.24 * Math.pow(Math.random(), 1.6));
        return { x: ((i + R(0.1, 0.9)) / ns) * W, len, ph: R(0, TAU), n: Math.max(3, Math.round(len / (u * 0.016))), seed: R(0, 100) };
      });
      floor = Array.from({ length: Math.round(320 * af) }, () => {
        const k = Math.pow(Math.random(), 0.7);
        return { x: R(-0.05, 1.05) * W, y: fy + (H - fy) * k, r: u * (0.0012 + 0.0045 * k), ph: R(0, TAU), tw: R(1, 4) };
      });
      const nb = H > W ? 3 : W / H > 2.2 ? 9 : 6;
      beams = Array.from({ length: nb }, (_, i) => ({ x: ((i + 0.5) / nb) * W, w: W * R(0.06, 0.11), ph: R(0, TAU), sp: R(0.15, 0.35) }));
      falls = Array.from({ length: Math.round(16 * af) }, () => {
        const s = {} as Faller;
        spawn(f, s, true);
        return s;
      });
      rips = [];
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      const intro = clamp01(t / 2.2);
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0b0418');
      bg.addColorStop(fy / H, rgba(mix([30, 12, 52], acc, 0.12), 1));
      bg.addColorStop(Math.min(1, fy / H + 0.01), '#0d0619');
      bg.addColorStop(1, '#06030c');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      // vệt đèn rọi dọc
      for (const b of beams) {
        const x = b.x + Math.sin(t * b.sp + b.ph) * W * 0.04;
        const pulse = (0.55 + 0.45 * Math.sin(t * b.sp * 2.3 + b.ph)) * intro;
        const gr = g.createLinearGradient(0, 0, 0, fy);
        gr.addColorStop(0, rgba(mix(acc, WHITE, 0.6), 0.28 * pulse));
        gr.addColorStop(0.6, rgba(acc, 0.1 * pulse));
        gr.addColorStop(1, rgba(acc, 0.04 * pulse));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - b.w * 0.12, 0);
        g.lineTo(x + b.w * 0.12, 0);
        g.lineTo(x + b.w * 0.5, fy);
        g.lineTo(x - b.w * 0.5, fy);
        g.closePath();
        g.fill();
        g.globalAlpha = 0.5 * pulse;
        g.drawImage(glowSprite(acc, 0.02), x - b.w * 0.9, fy - u * 0.04, b.w * 1.8, u * 0.12);
        // phản chiếu xuống sàn
        const rf = g.createLinearGradient(0, fy, 0, H);
        rf.addColorStop(0, rgba(acc, 0.14 * pulse));
        rf.addColorStop(1, rgba(acc, 0));
        g.globalAlpha = 1;
        g.fillStyle = rf;
        g.fillRect(x - b.w * 0.35, fy, b.w * 0.7, H - fy);
      }
      // dải sáng trần
      const top = g.createLinearGradient(0, 0, 0, H * 0.3);
      top.addColorStop(0, rgba(acc, 0.22 * intro));
      top.addColorStop(1, rgba(acc, 0));
      g.fillStyle = top;
      g.fillRect(0, 0, W, H * 0.3);
      // dây kim tuyến treo trần
      const dot = glowSprite(mix(acc, WHITE, 0.7));
      const sp = sparkSprite(mix(acc, WHITE, 0.6));
      g.lineWidth = Math.max(1, u * 0.0008);
      for (const s of strands) {
        const shown = s.len * outCubic((t - (s.seed % 1) * 0.8) / 1.6);
        if (shown <= 0) continue;
        const sway = Math.sin(t * 0.7 + s.ph) * u * 0.006;
        g.strokeStyle = rgba(acc, 0.16);
        g.beginPath();
        g.moveTo(s.x, 0);
        g.quadraticCurveTo(s.x, shown * 0.5, s.x + sway, shown);
        g.stroke();
        const n = Math.round((s.n * shown) / s.len);
        for (let k = 1; k <= n; k++) {
          const q = k / s.n;
          const y = s.len * q;
          const x = s.x + sway * q * q;
          const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + s.seed + k * 1.7), 5);
          g.globalAlpha = 0.35 + 0.65 * tw;
          if (tw > 0.85) spr(g, sp, x, y, u * 0.012);
          else spr(g, dot, x, y, u * 0.004);
        }
        g.globalAlpha = 1;
      }
      // sàn kim tuyến
      const fl = g.createLinearGradient(0, fy, 0, H);
      fl.addColorStop(0, rgba(acc, 0.18 * intro));
      fl.addColorStop(0.3, rgba(acc, 0.04));
      fl.addColorStop(1, rgba(acc, 0));
      g.fillStyle = fl;
      g.fillRect(0, fy, W, H - fy);
      for (const p of floor) {
        const tw = Math.pow(0.5 + 0.5 * Math.sin(t * p.tw + p.ph), 4);
        g.globalAlpha = (0.25 + 0.75 * tw) * intro;
        if (tw > 0.9 && p.r > u * 0.003) spr(g, sp, p.x, p.y, p.r * 4);
        else spr(g, dot, p.x, p.y, p.r * 2.4);
      }
      g.globalAlpha = 1;
      // sao rơi xuống sàn
      const fs = sparkSprite(mix(acc, WHITE, 0.75));
      for (const s of falls) {
        if (t > 1.2) {
          s.y += s.vy * dt;
          if (s.y >= s.land) {
            const depth = (s.land - fy) / (H - fy);
            rips.push({ x: s.x, y: s.land, age: 0, life: 2.4, max: u * (0.05 + 0.12 * depth), flat: 0.12 + 0.2 * depth });
            spawn(f, s, false);
          }
        }
        if (s.y < -u * 0.05) continue;
        const tail = g.createLinearGradient(s.x, s.y - u * 0.08, s.x, s.y);
        tail.addColorStop(0, rgba(acc, 0));
        tail.addColorStop(1, rgba(mix(acc, WHITE, 0.6), 0.5));
        g.fillStyle = tail;
        g.fillRect(s.x - s.r * 0.35, s.y - u * 0.08, s.r * 0.7, u * 0.08);
        g.globalAlpha = 0.8 + 0.2 * Math.sin(t * 7 + s.ph);
        spr(g, fs, s.x, s.y, s.r * 4.5);
        g.globalAlpha = 1;
      }
      drawRipples(f, rips, acc);
      g.globalCompositeOperation = 'source-over';
    },
  };
}

/* 3. Ngân hà, sao băng, tim rơi */
function saoBang(): Scene {
  let sky = mk(1)[0];
  let skyAcc = '';
  let tw: { x: number; y: number; r: number; ph: number; s: number }[] = [];
  let hearts: { x: number; y: number; vy: number; r: number; ph: number; d: number }[] = [];
  let shots: { x: number; y: number; vx: number; vy: number; age: number; life: number; len: number }[] = [];
  let next = 2.2;
  const build = (f: Frame) => {
    const { W, H, u, acc } = f;
    const [c, g] = mk(W, H);
    const bg = g.createLinearGradient(0, 0, W * 0.3, H);
    bg.addColorStop(0, '#03030d');
    bg.addColorStop(0.5, '#080b26');
    bg.addColorStop(1, '#140a2a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // trục dải ngân hà: chéo từ dưới trái lên trên phải
    const ang = H > W ? -1.15 : -0.42;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const L = Math.hypot(W, H) * 0.65;
    const cols: RGB[] = [acc, [110, 90, 220], [70, 120, 210], [200, 110, 150], [240, 200, 170]];
    g.globalCompositeOperation = 'lighter';
    const nCloud = Math.round(260 * f.af);
    for (let i = 0; i < nCloud; i++) {
      const s = R(-1, 1) * L;
      const o = gauss() * u * 0.16;
      const x = W / 2 + ca * s - sa * o;
      const y = H / 2 + sa * s + ca * o;
      g.globalAlpha = R(0.04, 0.1);
      spr(g, glowSprite(pick(cols), 0.01), x, y, u * R(0.08, 0.26));
    }
    // vệt bụi tối
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 90 * f.af; i++) {
      const s = R(-1, 1) * L;
      const o = gauss() * u * 0.03 + u * 0.015;
      g.globalAlpha = R(0.05, 0.12);
      spr(g, glowSprite([4, 4, 14], 0.3), W / 2 + ca * s - sa * o, H / 2 + sa * s + ca * o, u * R(0.04, 0.1));
    }
    // bụi sao
    g.globalCompositeOperation = 'lighter';
    const n = Math.round(2600 * f.af);
    for (let i = 0; i < n; i++) {
      let x: number;
      let y: number;
      if (i % 3 === 0) {
        x = R(0, W);
        y = R(0, H);
      } else {
        const s = R(-1, 1) * L;
        const o = gauss() * u * 0.2;
        x = W / 2 + ca * s - sa * o;
        y = H / 2 + sa * s + ca * o;
      }
      g.globalAlpha = R(0.25, 0.9);
      g.fillStyle = Math.random() < 0.2 ? rgba(mix(acc, WHITE, 0.6), 1) : '#fff';
      const r = u * R(0.0006, 0.0018);
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    sky = c;
    skyAcc = `${acc}`;
  };
  return {
    init(f) {
      const { W, H, u, af } = f;
      build(f);
      tw = Array.from({ length: Math.round(110 * af) }, () => ({ x: R(0, W), y: R(0, H), r: u * R(0.004, 0.011), ph: R(0, TAU), s: R(0.6, 2.2) }));
      hearts = Array.from({ length: Math.round(16 * af) }, () => ({ x: R(0, W), y: R(-1.2, 1) * H, vy: u * R(0.02, 0.05), r: u * R(0.012, 0.028), ph: R(0, TAU), d: R(0.4, 1) }));
      shots = [];
      next = 2.2;
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      if (skyAcc !== `${acc}`) build(f);
      g.globalAlpha = 1;
      g.fillStyle = '#02020a';
      g.fillRect(0, 0, W, H);
      g.globalAlpha = clamp01(t / 2.5);
      const drift = Math.sin(t * 0.05) * u * 0.01;
      g.drawImage(sky, drift - u * 0.012, -u * 0.012, W + u * 0.024, H + u * 0.024);
      g.globalCompositeOperation = 'lighter';
      const sp = sparkSprite(mix(acc, WHITE, 0.7));
      for (const s of tw) {
        g.globalAlpha = Math.pow(0.5 + 0.5 * Math.sin(t * s.s + s.ph), 3) * clamp01(t / 2);
        spr(g, sp, s.x, s.y, s.r * 3);
      }
      // sao băng
      next -= dt;
      if (next <= 0) {
        next = R(1.2, 3.4) / Math.max(0.6, f.af);
        const dir = Math.random() < 0.5 ? -1 : 1;
        const sp2 = u * R(0.9, 1.5);
        const a = R(0.35, 0.75);
        shots.push({ x: dir > 0 ? R(-0.1, 0.6) * W : R(0.4, 1.1) * W, y: R(-0.05, 0.35) * H, vx: Math.cos(a) * sp2 * dir, vy: Math.sin(a) * sp2, age: 0, life: R(0.7, 1.3), len: u * R(0.22, 0.4) });
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.age += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const k = s.age / s.life;
        if (k >= 1) {
          shots.splice(i, 1);
          continue;
        }
        const a = Math.sin(k * Math.PI);
        const v = Math.hypot(s.vx, s.vy);
        const tx = s.x - (s.vx / v) * s.len;
        const ty = s.y - (s.vy / v) * s.len;
        const gr = g.createLinearGradient(s.x, s.y, tx, ty);
        gr.addColorStop(0, rgba(WHITE, 0.95 * a));
        gr.addColorStop(0.25, rgba(mix(acc, WHITE, 0.5), 0.5 * a));
        gr.addColorStop(1, rgba(acc, 0));
        g.globalAlpha = 1;
        g.strokeStyle = gr;
        g.lineCap = 'round';
        g.lineWidth = u * 0.0035;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(tx, ty);
        g.stroke();
        g.globalAlpha = a;
        spr(g, glowSprite(mix(acc, WHITE, 0.6)), s.x, s.y, u * 0.018);
      }
      // tim nhỏ rơi chậm
      const hs = heartSprite(acc);
      g.globalCompositeOperation = 'source-over';
      for (const h of hearts) {
        if (t > 1.5) h.y += h.vy * dt;
        if (h.y > H + h.r * 3) {
          h.y = -h.r * 3;
          h.x = R(0, W);
        }
        const x = h.x + Math.sin(t * 0.7 + h.ph) * u * 0.03;
        const rot = Math.sin(t * 0.9 + h.ph) * 0.35;
        const s = h.r * 2.4 * (1 + 0.08 * Math.sin(t * 3 + h.ph));
        g.globalAlpha = h.d * (0.7 + 0.3 * Math.sin(t * 2 + h.ph)) * clamp01((t - 1) / 2);
        g.setTransform(Math.cos(rot), Math.sin(rot), -Math.sin(rot), Math.cos(rot), x, h.y);
        g.drawImage(hs, -s, -s, s * 2, s * 2);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
    },
  };
}

/* 4. Tuyết rơi + bokeh */
function tuyet(): Scene {
  type Flake = { x: number; y: number; vy: number; r: number; ph: number; a: number; layer: number };
  let flakes: Flake[] = [];
  let bokeh: { x: number; y: number; r: number; ph: number; c: number; vx: number; vy: number }[] = [];
  return {
    init(f) {
      const { W, H, u, af } = f;
      flakes = [];
      const layers = [
        { n: 240, r: [0.0014, 0.003], v: [0.025, 0.045], a: 0.55 },
        { n: 120, r: [0.0035, 0.006], v: [0.05, 0.09], a: 0.85 },
        { n: 26, r: [0.011, 0.022], v: [0.11, 0.18], a: 0.45 },
      ];
      layers.forEach((L, li) => {
        for (let i = 0; i < Math.round(L.n * af); i++)
          flakes.push({ x: R(0, W), y: R(0, H), vy: u * R(L.v[0], L.v[1]), r: u * R(L.r[0], L.r[1]), ph: R(0, TAU), a: L.a * R(0.6, 1), layer: li });
      });
      bokeh = Array.from({ length: Math.round(18 * af) }, () => ({ x: R(0, W), y: R(0, H), r: u * R(0.035, 0.11), ph: R(0, TAU), c: (Math.random() * 3) | 0, vx: u * R(-0.01, 0.01), vy: -u * R(0.003, 0.012) }));
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#050f26');
      bg.addColorStop(0.55, rgba(mix([18, 55, 100], acc, 0.12), 1));
      bg.addColorStop(1, '#2a5a86');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      const intro = clamp01(t / 1.8);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.35 * intro;
      spr(g, glowSprite(mix(acc, WHITE, 0.5), 0.02), W * 0.78, H * 0.12, u * 0.5);
      // bokeh
      const cols: RGB[] = [acc, [170, 210, 255], WHITE];
      for (const b of bokeh) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < -b.r) b.y = H + b.r;
        if (b.x < -b.r) b.x = W + b.r;
        if (b.x > W + b.r) b.x = -b.r;
        g.globalAlpha = (0.12 + 0.1 * Math.sin(t * 0.6 + b.ph)) * intro;
        spr(g, bokehSprite(cols[b.c]), b.x, b.y, b.r);
      }
      // sương dưới đáy
      const mist = g.createLinearGradient(0, H * 0.7, 0, H);
      mist.addColorStop(0, 'rgba(255,255,255,0)');
      mist.addColorStop(1, 'rgba(220,235,255,0.16)');
      g.globalAlpha = 1;
      g.fillStyle = mist;
      g.fillRect(0, H * 0.7, W, H * 0.3);
      // tuyết 3 lớp
      const wind = Math.sin(t * 0.25) * u * 0.03;
      const hard = glowSprite([235, 245, 255], 0.35);
      const soft = glowSprite([220, 236, 255], 0.05);
      for (const p of flakes) {
        p.y += p.vy * dt;
        p.x += (wind * (0.5 + p.layer * 0.5) + Math.sin(t * 0.9 + p.ph) * u * 0.012) * dt;
        if (p.y > H + p.r * 3) {
          p.y = -p.r * 3;
          p.x = R(0, W);
        }
        if (p.x > W + p.r * 3) p.x -= W + p.r * 6;
        if (p.x < -p.r * 3) p.x += W + p.r * 6;
        g.globalAlpha = p.a * intro;
        spr(g, p.layer === 2 ? soft : hard, p.x, p.y, p.r * (p.layer === 2 ? 2.2 : 1.8));
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    },
  };
}

/* 5. Kim tuyến vàng bay lên + bokeh ấm */
function anhVang(): Scene {
  type P = { x: number; y: number; vy: number; r: number; rot: number; rs: number; ph: number; c: number };
  let ps: P[] = [];
  let bokeh: { x: number; y: number; r: number; ph: number; c: number; vy: number }[] = [];
  let burst: { x: number; y: number; vx: number; vy: number; r: number; c: number; ph: number }[] = [];
  const golds = (acc: RGB): RGB[] => [[255, 214, 120], [245, 190, 70], [255, 240, 196], acc, [230, 160, 60]];
  return {
    init(f) {
      const { W, H, u, af } = f;
      ps = Array.from({ length: Math.round(240 * af) }, () => ({ x: R(0, W), y: R(0, H * 1.2), vy: u * R(0.03, 0.12), r: u * R(0.003, 0.009), rot: R(0, TAU), rs: R(1, 4), ph: R(0, TAU), c: (Math.random() * 5) | 0 }));
      bokeh = Array.from({ length: Math.round(22 * af) }, () => ({ x: R(0, W), y: R(0, H), r: u * R(0.03, 0.1), ph: R(0, TAU), c: (Math.random() * 3) | 0, vy: u * R(0.006, 0.02) }));
      burst = Array.from({ length: Math.round(140 * af) }, () => {
        const a = -Math.PI / 2 + R(-0.75, 0.75);
        const v = u * R(0.35, 1.1);
        return { x: W / 2, y: H * 0.98, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: u * R(0.003, 0.008), c: (Math.random() * 5) | 0, ph: R(0, TAU) };
      });
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      const bg = g.createRadialGradient(W / 2, H * 1.05, 0, W / 2, H * 1.05, Math.hypot(W, H) * 0.85);
      bg.addColorStop(0, rgba(mix([110, 70, 20], acc, 0.25), 1));
      bg.addColorStop(0.45, '#2a1a0a');
      bg.addColorStop(1, '#070402');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      const intro = clamp01(t / 1.5);
      g.globalCompositeOperation = 'lighter';
      // quầng sáng đáy
      g.globalAlpha = (0.35 + 0.1 * Math.sin(t * 0.8)) * intro;
      g.drawImage(glowSprite(acc, 0.02), W * 0.5 - W * 0.6, H * 0.8, W * 1.2, H * 0.5);
      const gc = golds(acc);
      const fsp = gc.map((c) => flakeSprite(c));
      const ssp = gc.map((c) => sparkSprite(c));
      const bc: RGB[] = [[255, 170, 70], [255, 210, 120], acc];
      for (const b of bokeh) {
        b.y -= b.vy * dt;
        if (b.y < -b.r) {
          b.y = H + b.r;
          b.x = R(0, W);
        }
        g.globalAlpha = (0.1 + 0.08 * Math.sin(t * 0.7 + b.ph)) * intro;
        spr(g, bokehSprite(bc[b.c]), b.x + Math.sin(t * 0.3 + b.ph) * u * 0.02, b.y, b.r);
      }
      // kim tuyến lật mặt khi bay lên
      for (const p of ps) {
        p.y -= p.vy * dt;
        p.rot += p.rs * dt;
        if (p.y < -p.r * 4) {
          p.y = H + p.r * 4;
          p.x = R(0, W);
        }
        const x = p.x + Math.sin(t * 0.8 + p.ph) * u * 0.02;
        const face = Math.abs(Math.cos(p.rot));
        g.globalAlpha = (0.55 + 0.45 * face) * intro;
        g.drawImage(fsp[p.c], x - p.r * face, p.y - p.r, p.r * 2 * face + 0.5, p.r * 2);
        if (face > 0.93) {
          g.globalAlpha = (face - 0.93) * 12 * intro;
          spr(g, ssp[p.c], x, p.y, p.r * 4.5);
        }
      }
      // pháo kim tuyến mở màn
      if (t < 4) {
        const k = t / 4;
        for (const b of burst) {
          b.vy += u * 0.5 * dt;
          b.vx *= Math.exp(-1.2 * dt);
          b.vy *= Math.exp(-1.2 * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          g.globalAlpha = (1 - k) * (0.6 + 0.4 * Math.sin(t * 9 + b.ph));
          spr(g, ssp[b.c], b.x, b.y, b.r * 3.5);
        }
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    },
  };
}

/* 6. Hoa rơi nền hồng kem */
function hoaRoi(): Scene {
  type P = { x: number; y: number; vy: number; vx: number; s: number; rot: number; rs: number; fl: number; fs: number; ph: number; v: number; c: number; d: number };
  let ps: P[] = [];
  let bokeh: { x: number; y: number; r: number; ph: number; vy: number }[] = [];
  const pinks = (acc: RGB): RGB[] => [[247, 161, 181], [244, 182, 194], [255, 209, 220], [232, 135, 159], mix(acc, WHITE, 0.25)];
  const spawn = (f: Frame, p: P, first: boolean) => {
    const d = Math.random();
    p.d = d;
    p.s = f.u * (0.014 + 0.03 * d * d);
    p.x = R(-0.05, 1.05) * f.W;
    p.y = first ? R(-1, 1) * f.H : -p.s * 2;
    p.vy = f.u * (0.04 + 0.08 * d);
    p.vx = f.u * R(0.005, 0.03);
    p.rot = R(0, TAU);
    p.rs = R(-1.2, 1.2);
    p.fl = R(0, TAU);
    p.fs = R(0.8, 2.4);
    p.ph = R(0, TAU);
    p.v = (Math.random() * 2) | 0;
    p.c = (Math.random() * 5) | 0;
  };
  return {
    init(f) {
      const { W, H, u, af } = f;
      ps = Array.from({ length: Math.round(80 * af) }, () => {
        const p = {} as P;
        spawn(f, p, true);
        return p;
      });
      ps.sort((a, b) => a.d - b.d);
      bokeh = Array.from({ length: Math.round(16 * af) }, () => ({ x: R(0, W), y: R(0, H), r: u * R(0.03, 0.09), ph: R(0, TAU), vy: u * R(0.004, 0.012) }));
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      const bg = g.createLinearGradient(0, 0, W * 0.2, H);
      bg.addColorStop(0, '#fff7f2');
      bg.addColorStop(0.5, rgba(mix([253, 230, 230], acc, 0.06), 1));
      bg.addColorStop(1, rgba(mix([244, 196, 206], acc, 0.12), 1));
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      // vùng sáng giữa cho chữ dễ đọc
      g.globalAlpha = 0.75;
      g.drawImage(glowSprite([255, 252, 248], 0.3), W * 0.5 - W * 0.55, H * 0.5 - H * 0.6, W * 1.1, H * 1.2);
      // tia nắng chéo
      g.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) {
        const x0 = W * (0.05 + i * 0.16) + Math.sin(t * 0.15 + i) * W * 0.02;
        const gr = g.createLinearGradient(x0, 0, x0 + H * 0.5, H);
        gr.addColorStop(0, 'rgba(255,255,255,0.35)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x0, 0);
        g.lineTo(x0 + W * 0.05, 0);
        g.lineTo(x0 + W * 0.05 + H * 0.6, H);
        g.lineTo(x0 + H * 0.45, H);
        g.closePath();
        g.fill();
      }
      for (const b of bokeh) {
        b.y -= b.vy * dt;
        if (b.y < -b.r) {
          b.y = H + b.r;
          b.x = R(0, W);
        }
        g.globalAlpha = 0.28 + 0.15 * Math.sin(t * 0.6 + b.ph);
        spr(g, bokehSprite([255, 255, 255]), b.x, b.y, b.r);
      }
      const intro = clamp01(t / 1.6);
      const cols = pinks(acc);
      for (const p of ps) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(t * 0.8 + p.ph) * f.u * 0.03) * dt;
        p.rot += p.rs * dt;
        p.fl += p.fs * dt;
        if (p.y > H + p.s * 2 || p.x > W + p.s * 3) spawn(f, p, false);
        const sx = Math.cos(p.fl);
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        g.globalAlpha = (0.5 + 0.5 * p.d) * intro;
        g.setTransform(c * sx, s * sx, -s, c, p.x, p.y);
        g.drawImage(petalSprite(cols[p.c], p.v), -p.s / 2, -p.s / 2, p.s, p.s);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
    },
  };
}

/* 7. Đèn trời */
function denTroi(): Scene {
  let stars: { x: number; y: number; r: number; ph: number }[] = [];
  let ls: { x: number; y: number; vy: number; s: number; ph: number; d: number }[] = [];
  let hills = mk(1)[0];
  const build = (f: Frame) => {
    const { W, H } = f;
    const [c, g] = mk(W, H);
    const layers: [number, string, number][] = [
      [0.8, '#1c1433', 0.03],
      [0.86, '#130d24', 0.045],
      [0.92, '#0a0716', 0.03],
    ];
    for (const [base, col, amp] of layers) {
      const ph = R(0, 10);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) {
        const k = x / W;
        const y = H * (base - amp * (Math.sin(k * 5 + ph) * 0.6 + Math.sin(k * 13 + ph * 2) * 0.3 + Math.sin(k * 29 + ph) * 0.1));
        g.lineTo(x, y);
      }
      g.lineTo(W, H);
      g.closePath();
      g.fill();
    }
    hills = c;
  };
  const spawn = (f: Frame, l: (typeof ls)[number], first: boolean) => {
    const d = Math.pow(Math.random(), 1.4);
    l.d = d;
    l.s = f.u * (0.012 + 0.04 * d);
    l.x = R(0.03, 0.97) * f.W;
    l.y = first ? f.H * R(0.15, 1.25) : f.H * R(0.85, 1.05) + l.s * 2;
    l.vy = f.u * (0.015 + 0.05 * d);
    l.ph = R(0, TAU);
  };
  return {
    init(f) {
      const { W, H, u, af } = f;
      build(f);
      stars = Array.from({ length: Math.round(140 * af) }, () => ({ x: R(0, W), y: R(0, H * 0.7), r: u * R(0.0015, 0.004), ph: R(0, TAU) }));
      ls = Array.from({ length: Math.round(42 * af) }, () => {
        const l = { x: 0, y: 0, vy: 0, s: 0, ph: 0, d: 0 };
        spawn(f, l, true);
        return l;
      });
      ls.sort((a, b) => a.d - b.d);
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt, acc } = f;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#05061a');
      bg.addColorStop(0.45, '#161340');
      bg.addColorStop(0.75, rgba(mix([70, 30, 70], acc, 0.15), 1));
      bg.addColorStop(1, rgba(mix([120, 55, 50], acc, 0.25), 1));
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const dot = glowSprite([230, 230, 255]);
      for (const s of stars) {
        g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 1.3 + s.ph);
        spr(g, dot, s.x, s.y, s.r * 3);
      }
      g.globalAlpha = 0.35;
      g.drawImage(glowSprite(acc, 0.02), -W * 0.2, H * 0.62, W * 1.4, H * 0.5);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(hills, 0, 0);
      const sp = lanternSprite(acc);
      const intro = clamp01(t / 2);
      for (const l of ls) {
        l.y -= l.vy * dt * (0.4 + 0.6 * intro);
        if (l.y < -l.s * 3) spawn(f, l, false);
        const x = l.x + Math.sin(t * 0.5 + l.ph) * u * 0.02 * (0.5 + l.d);
        const fl = 0.85 + 0.15 * Math.sin(t * 7 + l.ph) * Math.sin(t * 3.1 + l.ph);
        const fade = clamp01((l.y / H - 0.02) * 6);
        g.globalAlpha = (0.45 + 0.55 * l.d) * fl * fade * intro;
        g.drawImage(sp, x - l.s, l.y - l.s * 1.25, l.s * 2, l.s * 2.5);
      }
      g.globalAlpha = 1;
    },
  };
}

/* 8. Pháo hoa */
function phaoHoa(): Scene {
  type Rocket = { x: number; y0: number; y1: number; age: number; dur: number; c: RGB; kind: number };
  type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; c: RGB; r: number; img: HTMLCanvasElement };
  let rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let next = 0.6;
  let city: { x: number; w: number; h: number }[] = [];
  const launch = (f: Frame) => {
    const { W, H, acc } = f;
    const cols: RGB[] = [acc, [255, 214, 120], [255, 140, 180], [255, 255, 255], [140, 220, 255], [200, 160, 255]];
    const portrait = H > W;
    const x = portrait ? R(0.15, 0.85) * W : (Math.random() < 0.5 ? R(0.08, 0.36) : R(0.64, 0.92)) * W;
    rockets.push({ x, y0: H * 1.02, y1: H * (portrait ? R(0.08, 0.22) : R(0.14, 0.42)), age: 0, dur: R(0.9, 1.4), c: pick(cols), kind: Math.random() < 0.22 ? 2 : Math.random() < 0.3 ? 1 : 0 });
  };
  const explode = (f: Frame, r: Rocket) => {
    const { u } = f;
    const n = Math.round(R(70, 110) * Math.min(1.3, Math.max(0.6, f.af)));
    const sp = u * R(0.25, 0.42);
    for (let i = 0; i < n; i++) {
      let vx: number;
      let vy: number;
      const a = (i / n) * TAU;
      if (r.kind === 2) {
        // hình trái tim
        const hx = 16 * Math.pow(Math.sin(a), 3);
        const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
        vx = (hx / 17) * sp;
        vy = (hy / 17) * sp;
      } else if (r.kind === 1) {
        vx = Math.cos(a) * sp;
        vy = Math.sin(a) * sp;
      } else {
        const m = Math.sqrt(Math.random());
        const b = R(0, TAU);
        vx = Math.cos(b) * sp * m;
        vy = Math.sin(b) * sp * m;
      }
      const c = Math.random() < 0.15 ? WHITE : r.c;
      sparks.push({ x: r.x, y: r.y1, vx, vy, age: 0, life: R(1.4, 2.2), c, r: u * R(0.003, 0.006), img: glowSprite(c) });
    }
  };
  return {
    init(f) {
      const { W, H, u } = f;
      rockets = [];
      sparks = [];
      next = 0.6;
      city = [];
      for (let x = 0; x < W; ) {
        const w = u * R(0.02, 0.06);
        city.push({ x, w, h: H * R(0.02, 0.09) });
        x += w;
      }
    },
    draw(f) {
      const { ctx: g, W, H, u, t, dt } = f;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#020208');
      bg.addColorStop(0.7, '#0a0a22');
      bg.addColorStop(1, '#18122e');
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      next -= dt;
      if (next <= 0) {
        launch(f);
        if (Math.random() < 0.3) launch(f);
        next = R(0.5, 1.4) / Math.max(0.6, Math.min(1.6, f.af));
      }
      g.globalCompositeOperation = 'lighter';
      // ánh sáng hắt lên trời từ pháo đang nổ
      const lit = Math.min(1, sparks.length / 300);
      g.globalAlpha = 0.25 * lit;
      g.drawImage(glowSprite(f.acc, 0.02), -W * 0.2, H * 0.6, W * 1.4, H * 0.6);
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.age += dt;
        const k = r.age / r.dur;
        if (k >= 1) {
          explode(f, r);
          rockets.splice(i, 1);
          continue;
        }
        const y = r.y0 + (r.y1 - r.y0) * outCubic(k);
        for (let j = 0; j < 6; j++) {
          const yy = r.y0 + (r.y1 - r.y0) * outCubic(Math.max(0, k - j * 0.025));
          g.globalAlpha = (1 - j / 6) * 0.7;
          spr(g, glowSprite([255, 200, 140]), r.x + Math.sin(yy * 0.05) * u * 0.002, yy, u * 0.006);
        }
        g.globalAlpha = 1;
        spr(g, glowSprite(mix(r.c, WHITE, 0.6)), r.x, y, u * 0.01);
      }
      const drag = Math.exp(-1.5 * dt);
      const grav = u * 0.11;
      g.lineCap = 'round';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        const k = s.age / s.life;
        if (k >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= drag;
        s.vy = s.vy * drag + grav * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const a = (1 - k) * (k > 0.6 ? 0.6 + 0.4 * Math.sin(s.age * 30 + i) : 1);
        g.globalAlpha = a;
        g.strokeStyle = rgba(s.c, 0.6);
        g.lineWidth = s.r * 0.8;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x - s.vx * 0.08, s.y - s.vy * 0.08);
        g.stroke();
        spr(g, s.img, s.x, s.y, s.r * 3);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      // dãy nhà phía xa
      g.fillStyle = '#05040c';
      for (const b of city) g.fillRect(b.x, H - b.h, b.w + 1, b.h);
      void t;
    },
  };
}

const FACTORY: Record<SceneId, () => Scene> = {
  'sao-roi': saoRoi,
  'ho-sao': hoSao,
  'sao-bang': saoBang,
  tuyet,
  'anh-vang': anhVang,
  'hoa-roi': hoaRoi,
  'den-troi': denTroi,
  'phao-hoa': phaoHoa,
};

/* ---------------- vòng lặp chung ---------------- */
const active = new Set<LedRenderer>();
let raf = 0;
function loop(now: number) {
  raf = requestAnimationFrame(loop);
  active.forEach((r) => r.tick(now));
}
function ensureLoop() {
  if (!raf && active.size && !document.hidden) raf = requestAnimationFrame(loop);
}
function stopLoop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}
let visBound = false;
function bindVisibility() {
  if (visBound || typeof document === 'undefined') return;
  visBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  });
}

export interface RenderOpts {
  scene: SceneId;
  /** '' = màu cảnh */
  accent: string;
  speed: number;
  /** hệ số mật độ hạt (thu nhỏ cho ảnh xem trước) */
  quality: number;
  maxDpr: number;
  /** bắt đầu từ giây thứ mấy (bỏ qua mở màn cho ảnh nhỏ) */
  startAt: number;
}

export class LedRenderer {
  private ctx: CanvasRenderingContext2D;
  private scene: Scene;
  private opts: RenderOpts;
  private t = 0;
  private last = 0;
  private cssW = 0;
  private cssH = 0;
  private dirty = true;
  private playing = true;
  private onScreen = true;
  private ro: ResizeObserver;
  private io: IntersectionObserver | null = null;
  private f: Frame;

  constructor(private canvas: HTMLCanvasElement, opts: Partial<RenderOpts>) {
    this.opts = { scene: 'sao-roi', accent: '', speed: 1, quality: 1, maxDpr: 2, startAt: 0, ...opts };
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.scene = FACTORY[this.opts.scene]();
    this.t = this.opts.startAt;
    this.f = { canvas, ctx: this.ctx, W: 1, H: 1, u: 1, t: 0, dt: 0, acc: this.accentRgb(), af: 1 };
    this.ro = new ResizeObserver((es) => {
      const r = es[0].contentRect;
      this.cssW = r.width;
      this.cssH = r.height;
      this.dirty = true;
    });
    this.ro.observe(canvas);
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver((es) => {
        this.onScreen = es[es.length - 1].isIntersecting;
      });
      this.io.observe(canvas);
    }
    bindVisibility();
    active.add(this);
    ensureLoop();
  }

  private accentRgb(): RGB {
    return hexRgb(this.opts.accent || sceneInfo(this.opts.scene).accent);
  }

  update(o: Partial<RenderOpts>) {
    const prev = this.opts;
    this.opts = { ...prev, ...o };
    this.f.acc = this.accentRgb();
    if (o.scene && o.scene !== prev.scene) {
      this.scene = FACTORY[o.scene]();
      this.t = this.opts.startAt;
      this.dirty = true;
    } else if (o.quality !== undefined && o.quality !== prev.quality) this.dirty = true;
    if (!this.playing) this.dirty = true; // vẽ lại 1 khung khi đang dừng
  }

  /** Chạy lại từ đầu (mở màn) */
  restart() {
    this.t = this.opts.startAt;
    this.dirty = true;
  }

  setPlaying(p: boolean) {
    this.playing = p;
    if (p) this.last = 0;
  }

  destroy() {
    active.delete(this);
    this.ro.disconnect();
    this.io?.disconnect();
    if (!active.size) stopLoop();
  }

  tick(now: number) {
    if (!this.onScreen) {
      this.last = 0;
      return;
    }
    if (!this.playing && !this.dirty) return;
    const f = this.f;
    if (this.dirty) {
      const cw = this.cssW || this.canvas.clientWidth;
      const ch = this.cssH || this.canvas.clientHeight;
      if (cw < 2 || ch < 2) return;
      this.dirty = false;
      let dpr = Math.min(window.devicePixelRatio || 1, this.opts.maxDpr);
      const MAX = 3840 * 2160 * 1.0;
      if (cw * ch * dpr * dpr > MAX) dpr = Math.sqrt(MAX / (cw * ch));
      const W = Math.round(cw * dpr);
      const H = Math.round(ch * dpr);
      if (W !== this.canvas.width || H !== this.canvas.height) {
        this.canvas.width = W;
        this.canvas.height = H;
      }
      f.W = W;
      f.H = H;
      f.u = Math.min(W, H);
      const aspect = Math.max(W / H, H / W);
      f.af = Math.max(0.3, Math.min(2.2, (this.opts.quality * aspect) / 1.78));
      f.acc = this.accentRgb();
      this.scene.init(f);
      this.last = 0;
      if (!this.playing) {
        this.render(0);
        return;
      }
    }
    const dtReal = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    if (this.playing) this.render(dtReal * this.opts.speed);
  }

  private render(dt: number) {
    const f = this.f;
    this.t += dt;
    f.t = this.t;
    f.dt = dt;
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    this.scene.draw(f);
  }
}
