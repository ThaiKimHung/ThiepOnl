import { useEffect, useState, type ReactNode } from 'react';
import { useCard } from '../../card/ctx';
import { parseISO } from '../../lib/date';
import type { RefNode, RenderState } from './ReferenceHero';

type RenderFn = (node: RefNode | string, key: string, st: RenderState) => ReactNode;

// ───────────── Đếm ngược ─────────────
const isPlaceholder = (v: string) => v.trim() === '--' || v.trim() === '…';
export const dashCount = (n: RefNode): number => n.c.reduce((k, c) => k + (typeof c === 'string' ? (c.trim() === '--' ? 1 : 0) : dashCount(c)), 0);
const placeholderCount = (n: RefNode): number => n.c.reduce((k, c) => k + (typeof c === 'string' ? (isPlaceholder(c) ? 1 : 0) : placeholderCount(c)), 0);
const hasEllipsis = (n: RefNode): boolean => n.c.some((c) => (typeof c === 'string' ? c.trim() === '…' : hasEllipsis(c)));
/** Đếm ngược không có role=timer: phần tử thấp nhất chứa ≥4 ô "--" theo bội số 4 (ngày giờ phút giây). */
export const isDashCountdown = (n: RefNode) => { const k = dashCount(n); return k >= 4 && k % 4 === 0 && !n.c.some((c) => typeof c !== 'string' && dashCount(c) >= 4); };
export function RefCountdown({ node, st, render }: { node: RefNode; st: RenderState; render: RenderFn }) {
  const { w, mode } = useCard();
  const target = parseISO(w.mainDate, w.mainTime)?.getTime() || 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (mode === 'thumb') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mode]);
  const diff = Math.max(0, target - now);
  const values = [Math.floor(diff / 864e5), Math.floor((diff / 36e5) % 24), Math.floor((diff / 6e4) % 60), Math.floor((diff / 1e3) % 60)];
  let i = 0;
  // Một số mẫu tách mỗi ô thành nhiều chữ số/lớp lật (vd hy-su-vintage 3 phần mỗi ô).
  const per = Math.max(1, Math.floor(dashCount(node) / 4));
  // Dòng chữ có "…" thay cho số (tinh-khoi, chunk 9038: n = String(Number(x)||0), hết hạn → câu "Hôm nay là ngày chung đôi…"): số không đệm.
  const sentence = placeholderCount(node) > 0 && hasEllipsis(node);
  if (sentence && diff === 0) return <>{render({ ...node, c: ['Hôm nay là ngày chung đôi của chúng mình.'] }, 'cd', st)}</>;
  // data-ref-nopad: dòng chữ đếm ngược dùng số không đệm (nguồn: Number(d)); hết hạn thì nguồn không hiện dòng này.
  const nopad = node.a['data-ref-nopad'] !== undefined || sentence;
  if (nopad && diff === 0) return null;
  return <>{render(node, 'cd', { ...st, text: (v) => (isPlaceholder(v) ? (nopad ? String(values[Math.floor(i++ / per)] ?? 0) : String(values[Math.floor(i++ / per)] ?? 0).padStart(2, '0')) : undefined) })}</>;
}

