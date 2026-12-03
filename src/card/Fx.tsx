import { useEffect, useRef } from 'react';
import type { FxKind } from '../themes';

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  phase: number;
  color: string;
  alpha: number;
  shape: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function drawPetal(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  c.moveTo(0, -r);
  c.bezierCurveTo(r * 0.9, -r * 0.4, r * 0.7, r * 0.7, 0, r);
  c.bezierCurveTo(-r * 0.7, r * 0.7, -r * 0.9, -r * 0.4, 0, -r);
  c.fill();
}
function drawSakura(c: CanvasRenderingContext2D, r: number) {
  // cánh hoa đào có khía ở đầu
  c.beginPath();
  c.moveTo(0, r);
  c.bezierCurveTo(-r * 0.9, r * 0.3, -r * 0.8, -r * 0.7, -r * 0.25, -r);
  c.lineTo(0, -r * 0.7);
  c.lineTo(r * 0.25, -r);
  c.bezierCurveTo(r * 0.8, -r * 0.7, r * 0.9, r * 0.3, 0, r);
  c.fill();
}
function drawLeaf(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * 0.8, 0, 0, r);
  c.quadraticCurveTo(-r * 0.8, 0, 0, -r);
  c.fill();
  c.globalAlpha *= 0.5;
  c.strokeStyle = 'rgba(255,255,255,.7)';
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(0, -r * 0.8);
  c.lineTo(0, r * 0.9);
  c.stroke();
}
function drawHeart(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  c.moveTo(0, r * 0.8);
  c.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.6, -r * 1.1, 0, -r * 0.35);
  c.bezierCurveTo(r * 0.6, -r * 1.1, r * 1.3, -r * 0.1, 0, r * 0.8);
  c.fill();
}
function drawSparkle(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(0, 0, r, 0);
  c.quadraticCurveTo(0, 0, 0, r);
  c.quadraticCurveTo(0, 0, -r, 0);
  c.quadraticCurveTo(0, 0, 0, -r);
  c.fill();
}

const CONFIG: Record<Exclude<FxKind, 'none'>, { n: number; size: [number, number]; fall: [number, number]; sway: number }> = {
  petals: { n: 18, size: [5, 10], fall: [0.35, 0.8], sway: 0.8 },
  sakura: { n: 20, size: [5, 9], fall: [0.3, 0.7], sway: 1 },
  leaves: { n: 12, size: [6, 11], fall: [0.35, 0.75], sway: 1 },
  lavender: { n: 22, size: [2.5, 4.5], fall: [0.25, 0.6], sway: 0.6 },
  hearts: { n: 14, size: [5, 10], fall: [-0.6, -0.3], sway: 0.6 },
  confetti: { n: 26, size: [3, 6], fall: [0.6, 1.3], sway: 0.5 },
  snow: { n: 40, size: [1.2, 3.4], fall: [0.25, 0.7], sway: 0.4 },
  bubbles: { n: 16, size: [3, 10], fall: [-0.5, -0.2], sway: 0.5 },
  gold: { n: 26, size: [1.4, 3.2], fall: [0.12, 0.35], sway: 0.3 },
  stars: { n: 60, size: [0.6, 2], fall: [0, 0], sway: 0 },
};

export function Fx({ kind, colors, density = 1 }: { kind: FxKind; colors: string[]; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (kind === 'none') return;
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const cfg = CONFIG[kind];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0;
    let H = 0;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width;
      H = r.height;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const cols = colors.length ? colors : ['#fff'];
    const make = (initial: boolean): P => {
      const vy = rand(cfg.fall[0], cfg.fall[1]);
      return {
        x: rand(0, W),
        y: initial ? rand(0, H) : vy >= 0 ? rand(-40, -10) : H + rand(10, 40),
        vx: rand(-0.2, 0.2),
        vy,
        r: rand(cfg.size[0], cfg.size[1]),
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.02, 0.02),
        phase: rand(0, Math.PI * 2),
        color: cols[Math.floor(Math.random() * cols.length)],
        alpha: rand(0.55, 0.95),
        shape: Math.floor(Math.random() * 3),
      };
    };
    const count = Math.round(cfg.n * density * (W < 500 ? 1 : 1.4));
    const ps: P[] = Array.from({ length: count }, () => make(true));
    // sao băng cho hiệu ứng "stars"
    let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;

    let raf = 0;
    let t = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      t += dt;
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        if (kind === 'stars') {
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.02 + p.phase));
          ctx.globalAlpha = p.alpha * tw;
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(p.x, p.y);
          if (p.r > 1.6) drawSparkle(ctx, p.r * 2.2);
          else {
            ctx.beginPath();
            ctx.arc(0, 0, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(t * 0.02 + p.phase) * cfg.sway * 0.5) * dt;
        p.rot += p.vr * dt;
        if (p.vy >= 0 ? p.y > H + 20 : p.y < -20) Object.assign(p, make(false));
        if (p.x < -20) p.x = W + 20;
        if (p.x > W + 20) p.x = -20;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        switch (kind) {
          case 'petals':
            ctx.scale(1, 0.75 + 0.25 * Math.sin(t * 0.05 + p.phase));
            drawPetal(ctx, p.r);
            break;
          case 'sakura':
            ctx.scale(1, 0.7 + 0.3 * Math.sin(t * 0.05 + p.phase));
            drawSakura(ctx, p.r);
            break;
          case 'leaves':
            ctx.scale(0.6 + 0.4 * Math.sin(t * 0.04 + p.phase), 1);
            drawLeaf(ctx, p.r);
            break;
          case 'lavender':
            ctx.beginPath();
            ctx.ellipse(0, 0, p.r * 0.6, p.r, 0, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'hearts':
            drawHeart(ctx, p.r);
            break;
          case 'confetti':
            ctx.scale(1, Math.sin(t * 0.08 + p.phase));
            if (p.shape === 0) ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
            else if (p.shape === 1) {
              ctx.beginPath();
              ctx.arc(0, 0, p.r * 0.7, 0, Math.PI * 2);
              ctx.fill();
            } else drawHeart(ctx, p.r);
            break;
          case 'snow':
            ctx.beginPath();
            ctx.arc(0, 0, p.r, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'bubbles':
            ctx.globalAlpha = p.alpha * 0.7;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(0, 0, p.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = p.alpha * 0.5;
            ctx.beginPath();
            ctx.arc(-p.r * 0.35, -p.r * 0.35, p.r * 0.22, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'gold': {
            const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.03 + p.phase));
            ctx.globalAlpha = p.alpha * tw;
            if (p.shape === 0) drawSparkle(ctx, p.r * 2.4);
            else {
              ctx.beginPath();
              ctx.arc(0, 0, p.r * 0.8, 0, Math.PI * 2);
              ctx.fill();
            }
            break;
          }
        }
        ctx.restore();
      }
      if (kind === 'stars') {
        if (!shoot && Math.random() < 0.004 * dt) {
          shoot = { x: rand(W * 0.2, W), y: rand(0, H * 0.4), vx: -rand(5, 8), vy: rand(2.5, 4), life: 1 };
        }
        if (shoot) {
          const s = shoot;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.life -= 0.02 * dt;
          const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 12, s.y - s.vy * 12);
          g.addColorStop(0, `rgba(255,255,255,${Math.max(0, s.life)})`);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = 1;
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 12, s.y - s.vy * 12);
          ctx.stroke();
          if (s.life <= 0) shoot = null;
        }
      }
      ctx.globalAlpha = 1;
      if (!reduce) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', vis);
    };
  }, [kind, colors.join(), density]);

  if (kind === 'none') return null;
  return <canvas ref={ref} className={`fx fx-${kind}`} aria-hidden />;
}
