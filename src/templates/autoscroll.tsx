import { useEffect, useRef, useState } from 'react';
import './autoscroll.css';

/*
 * Port tính năng tự cuộn của trang xem thiệp nguồn (AutoScroll, app/mau/[id]/xem):
 * - Tự bắt đầu 2 giây sau khi thiệp mở khoá cuộn (màn mở đóng lại / phong bì mở); không tự chạy nếu
 *   thiệp chưa từng khoá cuộn trong 4 giây đầu.
 * - 115 px/giây, tăng tốc mượt (smoothstep) trong 0,8 giây đầu; dừng ở cuối thiệp.
 * - Chạm/lăn chuột/vuốt/bấm phím thì dừng; chạm vào chỗ trống của thiệp thì chạy tiếp.
 * - Viên trạng thái hiện 1,8 giây khi bật/tắt.
 */
const SPEED = 115;
const EASE_S = 0.8;
const START_DELAY = 2000;
const INTERACTIVE = 'a, button, input, textarea, select, label, summary, video, audio, iframe, [role=button], [role=dialog], [aria-modal], [contenteditable], [tabindex]:not([tabindex="-1"]), .lx-sheet, .lx-gate, .ref-sheet';

export function useAutoScroll(getScroller: () => HTMLElement | null, locked: boolean, enabled: boolean) {
  const [status, setStatus] = useState<'on' | 'off' | null>(null);
  const [running, setRunning] = useState(false);
  const api = useRef<{ start: () => void; stop: (notify?: boolean) => void } | null>(null);
  const lockSeen = useRef(false);
  const mountedAt = useRef(performance.now());
  const pending = useRef(0);
  // Như nguồn: thao tác của khách huỷ lượt tự cuộn đang chờ bắt đầu.
  const cancelPending = () => { clearTimeout(pending.current); pending.current = 0; };

  useEffect(() => {
    if (!enabled) return;
    let raf = 0, pos = 0, startedAt = 0, last = 0, active = false, statusTimer = 0;
    let pointerWhileRunning = false;
    const show = (s: 'on' | 'off') => { setStatus(s); clearTimeout(statusTimer); statusTimer = window.setTimeout(() => setStatus(null), 1800); };
    const max = () => { const el = getScroller(); return el ? Math.max(0, el.scrollHeight - el.clientHeight) : 0; };
    const stop = (notify = true) => {
      if (!active) return;
      active = false; cancelAnimationFrame(raf); setRunning(false);
      if (notify) show('off');
    };
    const frame = (now: number) => {
      const el = getScroller();
      if (!active || !el) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const k = Math.min(1, (now - startedAt) / 1000 / EASE_S);
      pos += SPEED * (k < 1 ? k * k * (3 - 2 * k) : 1) * dt;
      const limit = max();
      pos = Math.min(limit, pos);
      el.scrollTo({ top: Math.round(pos), behavior: 'instant' as ScrollBehavior });
      if (pos >= limit - 0.5) return stop(false);
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      const el = getScroller();
      if (!el || active || el.scrollTop >= max() - 1) return;
      active = true; pos = el.scrollTop; startedAt = last = performance.now();
      setRunning(true); show('on'); raf = requestAnimationFrame(frame);
    };
    api.current = { start, stop };
    const onPointerDown = () => { cancelPending(); pointerWhileRunning = active; if (active) stop(); };
    const onClick = (e: MouseEvent) => {
      if (pointerWhileRunning) { pointerWhileRunning = false; return; }
      const target = e.target as Element | null;
      const card = target?.closest('[data-reference-template]');
      if (!card || target?.closest(INTERACTIVE) || getSelection()?.toString()) return;
      start();
    };
    const onWheel = () => { cancelPending(); stop(); };
    const onKey = (e: KeyboardEvent) => { if (!e.repeat) { cancelPending(); stop(); } };
    const onHidden = () => { if (document.hidden) stop(false); };
    addEventListener('pointerdown', onPointerDown, true);
    addEventListener('click', onClick);
    addEventListener('wheel', onWheel, { passive: true });
    addEventListener('touchstart', onWheel, { passive: true });
    addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      stop(false); clearTimeout(statusTimer); api.current = null;
      removeEventListener('pointerdown', onPointerDown, true); removeEventListener('click', onClick);
      removeEventListener('wheel', onWheel); removeEventListener('touchstart', onWheel); removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [enabled, getScroller]);

  // Khoá → mở khoá: tự chạy sau 2 giây (chỉ khi thiệp có khoá trong 4 giây đầu, như nguồn).
  useEffect(() => {
    if (!enabled) return;
    if (locked) { if (performance.now() - mountedAt.current < 4000) lockSeen.current = true; return; }
    if (!lockSeen.current) return;
    lockSeen.current = false;
    pending.current = window.setTimeout(() => { pending.current = 0; api.current?.start(); }, START_DELAY);
    return cancelPending;
  }, [locked, enabled]);

  return { status, running };
}

export function AutoScrollStatus({ status }: { status: 'on' | 'off' | null }) {
  if (!status) return null;
  return (
    <div role="status" className="ref-autoscroll">
      <span>
        {status === 'on' ? (
          <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>Đang tự cuộn · chạm để dừng</>
        ) : 'Đã dừng · chạm vào thiệp để tự cuộn tiếp'}
      </span>
    </div>
  );
}
