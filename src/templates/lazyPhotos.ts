import { useEffect, type RefObject } from 'react';

/** Nạp trước khi còn cách khung nhìn chừng này màn hình, để khách cuộn tới là ảnh đã có. */
const AHEAD = 1;

/** Khung của ảnh, hoặc của tổ tiên gần nhất đang hiển thị khi ảnh bị ẩn (display: none). */
function boxOf(img: Element): DOMRect | null {
  for (let el: Element | null = img; el; el = el.parentElement) if (el.getClientRects().length) return el.getBoundingClientRect();
  return null;
}

/**
 * Ảnh cưới trong phần nội dung được dựng với loading="lazy"; trình duyệt chỉ nạp khi ảnh đã lọt vào vùng cuộn bên trong
 * (.ref-shell) nên sẽ trống một lúc. Ở đây chuyển sang nạp ngay khi ảnh tới gần. Chỉ xét chiều dọc: các ảnh kế tiếp của
 * băng chuyền nằm ngoài mép ngang cũng phải sẵn sàng.
 */
export function useLazyPhotos(rootRef: RefObject<HTMLElement>, enabled: boolean, deps: unknown[]) {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const view = window.innerHeight;
      const near = Array.from(root.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')).filter((img) => {
        const r = boxOf(img);
        return r && r.top < view * (1 + AHEAD) && r.bottom > -view * AHEAD;
      });
      near.forEach((img) => { img.loading = 'eager'; });
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    // scroll không nổi bọt: bắt ở pha capture để nhận từ mọi vùng cuộn.
    document.addEventListener('scroll', queue, { passive: true, capture: true });
    window.addEventListener('resize', queue);
    const mo = new MutationObserver(queue);
    mo.observe(root, { childList: true, subtree: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queue); // ảnh tải xong làm nội dung dịch chuyển
    ro?.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', queue, { capture: true });
      window.removeEventListener('resize', queue);
      mo.disconnect();
      ro?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}
