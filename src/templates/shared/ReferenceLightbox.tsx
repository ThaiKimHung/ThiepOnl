import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import './ReferenceLightbox.css';

/*
 * Trình chiếu toàn màn hình của nguồn (chunk 7066, component Yf): tự chạy 4,5 giây mỗi ảnh theo thanh tiến độ,
 * dừng/chạy (Space), ‹ › và ← →, vuốt quá 50px, dải ảnh nhỏ, Esc/nền để đóng. Giảm chuyển động thì không tự chạy.
 * Trong khung xem thử thiết bị thì nằm gọn trong màn hình thiết bị, ngoài ra phủ cả cửa sổ.
 */
const SLIDE_MS = 4500;
const pad = (v: number) => String(v).padStart(2, '0');
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const icon = (d: string, size = 18, filled = false) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={filled ? 'currentColor' : 'none'} stroke={filled ? undefined : 'currentColor'} strokeWidth={filled ? undefined : 2} strokeLinecap={filled ? undefined : 'round'} aria-hidden="true"><path d={d} /></svg>
);
// Sự kiện trong portal vẫn nổi lên cây React của thiệp (mở thiệp, vuốt album…): chặn lại.
const stop = (e: SyntheticEvent) => e.stopPropagation();

export function ReferenceLightbox({ photos, start, opener, onClose }: { photos: string[]; start: number; opener: HTMLElement | null; onClose: () => void }) {
  const count = photos.length;
  const [current, setCurrent] = useState(() => Math.max(0, Math.min(start, count - 1)));
  const [playing, setPlaying] = useState(() => count > 1 && !reduced());
  const [frame] = useState(() => opener?.closest<HTMLElement>('.device-screen') || null);
  const dialog = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const down = useRef<number | null>(null);
  const done = useRef(onClose);
  done.current = onClose;
  const move = useCallback((delta: number) => setCurrent((i) => (i + delta + count) % count), [count]);

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') done.current();
      else if (e.key === 'ArrowRight') move(1);
      else if (e.key === 'ArrowLeft') move(-1);
      else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => count > 1 && !p); }
    };
    window.addEventListener('keydown', key);
    // Khoá cuộn trang và khung cuộn của thiệp; trả focus về ảnh đã bấm khi đóng.
    const locked = [document.body, opener?.closest<HTMLElement>('.ref-shell, .card-scroll')].filter((el): el is HTMLElement => !!el);
    const before = locked.map((el) => el.style.overflow);
    locked.forEach((el) => { el.style.overflow = 'hidden'; });
    close.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', key);
      locked.forEach((el, i) => { el.style.overflow = before[i]; });
      opener?.focus({ preventScroll: true });
    };
  }, [count, move, opener]);

  useEffect(() => {
    const strip = thumbs.current, item = strip?.children[current] as HTMLElement | undefined;
    if (strip && item) strip.scrollTo({ left: item.offsetLeft - strip.clientWidth / 2 + item.clientWidth / 2, behavior: reduced() ? 'auto' : 'smooth' });
  }, [current]);

  // Không stopPropagation phím: phím nóng nghe ở window.
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button') || []);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    const inside = dialog.current?.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  };

  return createPortal(
    <div ref={dialog} className={`tx-ss ref-ss${frame ? ' in-frame' : ''}${playing ? ' is-playing' : ''}`} role="dialog" aria-modal="true" aria-label="Trình chiếu ảnh cưới"
      onClick={stop} onPointerDown={stop} onPointerUp={stop} onTouchStart={stop} onTouchEnd={stop} onKeyDown={trap}>
      {count > 1 && <div className="tx-ss-bars" aria-hidden="true">
        {photos.map((_, i) => <span key={i} className={i < current ? 'done' : ''}>
          {i === current && <i key={current} style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: playing ? 'running' : 'paused' }} onAnimationEnd={() => move(1)} />}
        </span>)}
      </div>}
      <div className="tx-ss-top">
        <span className="tx-ss-count">{pad(current + 1)} <small>/ {pad(count)}</small></span>
        <div>
          {count > 1 && <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Tạm dừng trình chiếu' : 'Chạy trình chiếu'}>
            {icon(playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5.5v13l10.5-6.5z', 18, true)}
          </button>}
          <button ref={close} type="button" onClick={onClose} aria-label="Đóng trình chiếu">{icon('M6 6l12 12M18 6L6 18')}</button>
        </div>
      </div>
      <div className="tx-ss-stage" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        onPointerDown={(e) => { down.current = e.clientX; }}
        onPointerCancel={() => { down.current = null; }}
        onPointerUp={(e) => {
          if (down.current === null) return;
          const delta = e.clientX - down.current;
          down.current = null;
          if (Math.abs(delta) > 50) move(delta < 0 ? 1 : -1);
        }}>
        {photos.map((src, i) => (i === current || i === (current + 1) % count || i === (current - 1 + count) % count
          ? <figure key={i} className={`tx-ss-slide ${i === current ? 'on' : ''}`} aria-hidden={i !== current}><img src={src} alt={`Ảnh ${i + 1}/${count}`} decoding="async" draggable={false} /></figure>
          : null))}
        {count > 1 && <>
          <button type="button" className="tx-ss-nav prev" onClick={() => move(-1)} aria-label="Ảnh trước">{icon('M15 5l-7 7 7 7', 22)}</button>
          <button type="button" className="tx-ss-nav next" onClick={() => move(1)} aria-label="Ảnh sau">{icon('M9 5l7 7-7 7', 22)}</button>
        </>}
      </div>
      {count > 1 && <div ref={thumbs} className="tx-ss-thumbs">
        {photos.map((src, i) => <button key={i} type="button" className={i === current ? 'on' : ''} onClick={() => setCurrent(i)} aria-label={`Xem ảnh ${i + 1}`} aria-current={i === current}>
          <img src={src} alt="" loading="lazy" decoding="async" />
        </button>)}
      </div>}
    </div>,
    frame || document.body,
  );
}

/** Trạng thái mở trình chiếu dùng chung cho mọi kiểu album: `open(i, phần tử đã bấm)` và phần tử cần dựng. */
export function useLightbox(photos: string[]) {
  const [state, setState] = useState<{ index: number; opener: HTMLElement | null } | null>(null);
  const open = (index: number, opener: HTMLElement | null) => setState({ index, opener });
  const lightbox = state && photos.length ? <ReferenceLightbox key="lightbox" photos={photos} start={state.index} opener={state.opener} onClose={() => setState(null)} /> : null;
  return { open, lightbox, isOpen: !!state };
}
