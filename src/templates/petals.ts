import { useEffect, type RefObject } from 'react';

/*
 * Cánh hoa rơi trên bìa vintage-1 (chunk 8247, component _: PixiJS trong <div> đầu tiên của màn mở), dựng lại bằng canvas 2D.
 * 18 cánh lúc đầu; mở thiệp thì bung thêm 20 cánh quanh con dấu; tối đa 34 cánh. Chỉ chạy khi bìa trong khung nhìn.
 * prefers-reduced-motion: 7 cánh đứng yên.
 */
const COLORS = ['#f3c6b5', '#d98d85', '#e7b7a1', '#c8a45d'];
type Petal = { x: number; y: number; rx: number; ry: number; color: string; alpha: number; rot: number; speed: number; drift: number };

export function useCoverPetals(rootRef: RefObject<HTMLElement>, enabled: boolean, deps: unknown[]) {
  useEffect(() => {
    const root = rootRef.current;
    const find = () => root?.querySelector<HTMLElement>('section[class*="style_gate__"] > div:first-child') || null;
    let host = find();
    if (!enabled || !root || !host) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    const c = canvas.getContext('2d');
    if (!c) return;
    host.appendChild(canvas);
    const size = () => ({ width: Math.max(1, host?.clientWidth || 0), height: Math.max(1, host?.clientHeight || 0) });
    const petals: Petal[] = [];
    const add = (atX?: number, atY?: number) => {
      const { width, height } = size();
      const rx = 3 + 2.5 * Math.random(), ry = 1.7 + Math.random(), color = COLORS[Math.floor(4 * Math.random())], alpha = 0.55 + 0.35 * Math.random();
      const p: Petal = { rx, ry, color, alpha, x: atX ?? Math.random() * width, y: atY ?? -12, rot: Math.random() * Math.PI, speed: 0.45 + 0.8 * Math.random(), drift: (Math.random() - 0.5) * 0.45 };
      petals.push(p);
      if (petals.length > 34) petals.shift();
      if (atY === undefined && Math.random() < 0.18) p.y = Math.random() * height;
    };
    const draw = () => {
      const { width, height } = size(), ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, width, height);
      for (const p of petals) {
        c.globalAlpha = p.alpha; c.fillStyle = p.color;
        c.beginPath(); c.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, Math.PI * 2); c.fill();
      }
    };
    for (let i = 0; i < (reduced ? 7 : 18); i++) add();
    draw();
    if (reduced) return () => canvas.remove();

    let raf = 0, last = 0, burst = false, visible = false;
    const tick = (now: number) => {
      // React có thể dựng lại bìa khi mở thiệp: gắn canvas vào phần tử mới.
      if (!canvas.isConnected) { host = find(); if (!host) { raf = 0; return; } host.appendChild(canvas); }
      const dt = Math.min(6, (now - last) / (1000 / 60)); last = now; // như ticker của Pixi: tối thiểu 10 khung/giây
      const { width, height } = size();
      if (!burst && /(^|\s)style_open__/.test(host?.parentElement?.className || '')) {
        burst = true;
        for (let i = 0; i < 20; i++) add(width / 2 + (Math.random() - 0.5) * 70, 0.48 * height + (Math.random() - 0.5) * 46);
      }
      for (const p of petals) {
        p.y += p.speed * dt; p.x += p.drift * dt + 0.16 * Math.sin(p.y / 37); p.rot += 0.004 * dt;
        if (p.y > height + 12) { p.y = -12; p.x = Math.random() * width; }
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    const start = () => { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); }, { threshold: 0 });
    io.observe(canvas);
    return () => { stop(); io.disconnect(); canvas.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}
